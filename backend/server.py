from fastapi import FastAPI, HTTPException, APIRouter, Depends
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone
import asyncio
import aiohttp
import json
from emergentintegrations.llm.chat import LlmChat, UserMessage
import requests
from solana.rpc.async_api import AsyncClient
from solders.pubkey import Pubkey
import websockets
from contextlib import asynccontextmanager

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Configuration
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
SOLANA_RPC_URL = "https://api.mainnet-beta.solana.com"
JUPITER_API_URL = "https://quote-api.jup.ag/v6"

# Protocol configurations for token discovery
SOLANA_PROTOCOLS = {
    "pump": {
        "name": "Pump",
        "api_endpoint": "https://frontend-api.pump.fun/coins",
        "color": "green"
    },
    "moonshot": {
        "name": "Moonshot", 
        "api_endpoint": "https://api.moonshot.cc/tokens/v1/all",
        "color": "purple"
    },
    "jupiter": {
        "name": "Jupiter Studio",
        "api_endpoint": "https://tokens.jup.ag/tokens",
        "color": "orange"
    },
    "bonk": {
        "name": "Bonk Ecosystem",
        "tokens": ["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"],
        "color": "orange"
    }
}

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client_mongo = AsyncIOMotorClient(mongo_url)
db = client_mongo[os.environ['DB_NAME']]

# Solana client
solana_client = AsyncClient(SOLANA_RPC_URL)

# Global state for price monitoring
active_scalp_positions = {}
price_monitoring_active = False

# Pydantic Models
class WalletInfo(BaseModel):
    publicKey: str
    balance: Optional[float] = None

class CoinSelection(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    wallet_address: str
    input_mint: str  # SOL address
    output_mint: str  # Target token address
    token_symbol: str
    amount: float  # Amount in SOL
    max_loss_percent: float = 75.0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ScalpingPosition(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    wallet_address: str
    coin_selection_id: str
    input_mint: str
    output_mint: str
    token_symbol: str
    entry_price: float
    current_price: float
    amount: float
    pnl_percent: float = 0.0
    status: str = "active"  # active, closed, stopped
    ai_analysis: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class JupiterQuoteRequest(BaseModel):
    inputMint: str
    outputMint: str
    amount: int  # in lamports
    slippageBps: int = 50

class TradeExecution(BaseModel):
    quote_response: Dict[str, Any]
    user_public_key: str
    position_id: str

class AIMarketAnalysis(BaseModel):
    token_symbol: str
    analysis: str
    recommendation: str  # buy, sell, hold
    confidence: float
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Jupiter API Client
class JupiterClient:
    def __init__(self):
        self.base_url = JUPITER_API_URL
        self.session = None
    
    async def __aenter__(self):
        self.session = aiohttp.ClientSession()
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()
    
    async def get_quote(self, input_mint: str, output_mint: str, amount: int, slippage_bps: int = 50):
        """Get Jupiter swap quote"""
        params = {
            "inputMint": input_mint,
            "outputMint": output_mint,
            "amount": str(amount),
            "slippageBps": str(slippage_bps)
        }
        
        async with self.session.get(f"{self.base_url}/quote", params=params) as response:
            if response.status == 200:
                return await response.json()
            else:
                raise HTTPException(status_code=response.status, detail=await response.text())
    
    async def get_swap_transaction(self, quote_response: dict, user_public_key: str):
        """Get swap transaction from Jupiter"""
        swap_request = {
            "quoteResponse": quote_response,
            "userPublicKey": user_public_key,
            "wrapAndUnwrapSol": True
        }
        
        async with self.session.post(f"{self.base_url}/swap", json=swap_request) as response:
            if response.status == 200:
                return await response.json()
            else:
                raise HTTPException(status_code=response.status, detail=await response.text())

# AI Analysis Service
class AIAnalysisService:
    def __init__(self):
        self.llm_chat = None
        if EMERGENT_LLM_KEY:
            self.llm_chat = LlmChat(
                api_key=EMERGENT_LLM_KEY,
                session_id="solana-scalping-ai",
                system_message="""You are an expert cryptocurrency market analyst specializing in Solana ecosystem tokens. 
                Your job is to analyze market conditions and provide scalping recommendations.
                
                For each analysis, provide:
                1. Market sentiment (bullish/bearish/neutral)
                2. Technical analysis insights
                3. Risk assessment
                4. Clear recommendation (BUY/SELL/HOLD)
                5. Confidence level (0-100%)
                
                Keep responses concise and actionable for scalping strategies."""
            ).with_model("openai", "gpt-4o-mini")
    
    async def analyze_token(self, token_symbol: str, current_price: float, price_history: List[float]) -> AIMarketAnalysis:
        """Analyze token for scalping opportunities"""
        if not self.llm_chat:
            # Fallback simple analysis if no LLM
            return AIMarketAnalysis(
                token_symbol=token_symbol,
                analysis="No AI analysis available",
                recommendation="hold",
                confidence=50.0
            )
        
        try:
            # Prepare analysis prompt
            price_change = ((current_price - price_history[0]) / price_history[0] * 100) if price_history else 0
            
            prompt = f"""
            Analyze {token_symbol} for scalping opportunity:
            
            Current Price: ${current_price:.6f}
            Recent Price Change: {price_change:.2f}%
            Price History (last 10 data points): {price_history[-10:] if price_history else 'No history'}
            
            Provide scalping analysis with recommendation and confidence level.
            """
            
            user_message = UserMessage(text=prompt)
            response = await self.llm_chat.send_message(user_message)
            
            # Parse AI response for recommendation
            ai_text = response.lower()
            if "buy" in ai_text:
                recommendation = "buy"
            elif "sell" in ai_text:
                recommendation = "sell"
            else:
                recommendation = "hold"
            
            # Extract confidence (simple parsing)
            confidence = 75.0  # Default
            if "confidence" in ai_text:
                # Try to extract percentage
                import re
                conf_match = re.search(r'(\d+)%', ai_text)
                if conf_match:
                    confidence = float(conf_match.group(1))
            
            return AIMarketAnalysis(
                token_symbol=token_symbol,
                analysis=response,
                recommendation=recommendation,
                confidence=confidence
            )
            
        except Exception as e:
            logging.error(f"AI analysis error: {e}")
            return AIMarketAnalysis(
                token_symbol=token_symbol,
                analysis=f"Analysis error: {str(e)}",
                recommendation="hold",
                confidence=0.0
            )

# Price Monitoring Service
class PriceMonitoringService:
    def __init__(self):
        self.active_positions = {}
        self.jupiter_client = None
        self.ai_service = AIAnalysisService()
    
    async def start_monitoring(self):
        """Start price monitoring for active positions"""
        global price_monitoring_active
        price_monitoring_active = True
        
        while price_monitoring_active:
            try:
                await self.check_all_positions()
                await asyncio.sleep(5)  # Check every 5 seconds
            except Exception as e:
                logging.error(f"Price monitoring error: {e}")
                await asyncio.sleep(10)
    
    async def check_all_positions(self):
        """Check all active scalping positions"""
        try:
            positions = await db.scalping_positions.find({"status": "active"}).to_list(length=None)
            
            for position_data in positions:
                position = ScalpingPosition(**position_data)
                await self.check_position(position)
                
        except Exception as e:
            logging.error(f"Error checking positions: {e}")
    
    async def check_position(self, position: ScalpingPosition):
        """Check individual position and make trading decisions"""
        try:
            async with JupiterClient() as jupiter:
                # Get current price quote
                quote = await jupiter.get_quote(
                    input_mint=position.output_mint,  # Reverse to get current price
                    output_mint=position.input_mint,
                    amount=1000000000  # 1 token equivalent
                )
                
                current_price = float(quote.get("outAmount", 0)) / 1000000000
                pnl_percent = ((current_price - position.entry_price) / position.entry_price) * 100
                
                # Update position
                position.current_price = current_price
                position.pnl_percent = pnl_percent
                position.updated_at = datetime.now(timezone.utc)
                
                # Check if we should exit (loss limit or AI recommendation)
                should_exit = False
                
                # Loss limit check (75% max loss)
                if pnl_percent <= -position.max_loss_percent:
                    should_exit = True
                    logging.info(f"Position {position.id} hit loss limit: {pnl_percent:.2f}%")
                
                # AI analysis for exit decision
                ai_analysis = await self.ai_service.analyze_token(
                    position.token_symbol,
                    current_price,
                    [position.entry_price, current_price]  # Simple price history
                )
                
                position.ai_analysis = ai_analysis.analysis
                
                # If AI recommends sell with high confidence, exit
                if ai_analysis.recommendation == "sell" and ai_analysis.confidence > 70:
                    should_exit = True
                    logging.info(f"Position {position.id} AI recommends exit: {ai_analysis.confidence:.1f}% confidence")
                
                # Update position in database
                await db.scalping_positions.update_one(
                    {"id": position.id},
                    {"$set": position.dict()}
                )
                
                if should_exit:
                    await self.close_position(position)
                    
        except Exception as e:
            logging.error(f"Error checking position {position.id}: {e}")
    
    async def close_position(self, position: ScalpingPosition):
        """Close a scalping position"""
        try:
            position.status = "closed"
            position.updated_at = datetime.now(timezone.utc)
            
            await db.scalping_positions.update_one(
                {"id": position.id},
                {"$set": position.dict()}
            )
            
            logging.info(f"Closed position {position.id} with PnL: {position.pnl_percent:.2f}%")
            
        except Exception as e:
            logging.error(f"Error closing position {position.id}: {e}")

# Global services
price_monitor = PriceMonitoringService()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan management"""
    # Startup
    logging.info("Starting SOL Scalping Bot")
    
    # Start price monitoring task
    monitoring_task = asyncio.create_task(price_monitor.start_monitoring())
    
    yield
    
    # Shutdown
    global price_monitoring_active
    price_monitoring_active = False
    monitoring_task.cancel()
    
    if solana_client:
        await solana_client.close()
    
    logging.info("SOL Scalping Bot shut down")

# Create FastAPI app
app = FastAPI(
    title="SOL Scalping Bot",
    description="AI-powered Solana token scalping bot with Jupiter DEX integration",
    version="1.0.0",
    lifespan=lifespan
)

# Create API router
api_router = APIRouter(prefix="/api")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Endpoints

@api_router.get("/")
async def root():
    return {"message": "SOL Scalping Bot API", "status": "running"}

@api_router.post("/wallet/balance")
async def get_wallet_balance(wallet_info: WalletInfo):
    """Get SOL balance for wallet"""
    try:
        public_key = Pubkey.from_string(wallet_info.publicKey)
        balance_response = await solana_client.get_balance(public_key)
        balance_sol = balance_response.value / 1_000_000_000  # Convert lamports to SOL
        
        return {
            "success": True,
            "balance": balance_sol,
            "address": wallet_info.publicKey
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.post("/jupiter/quote")
async def get_jupiter_quote(quote_request: JupiterQuoteRequest):
    """Get swap quote from Jupiter"""
    try:
        async with JupiterClient() as jupiter:
            quote = await jupiter.get_quote(
                quote_request.inputMint,
                quote_request.outputMint,
                quote_request.amount,
                quote_request.slippageBps
            )
            return quote
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.post("/jupiter/swap-transaction")
async def get_swap_transaction(trade_execution: TradeExecution):
    """Get swap transaction from Jupiter"""
    try:
        async with JupiterClient() as jupiter:
            swap_data = await jupiter.get_swap_transaction(
                trade_execution.quote_response,
                trade_execution.user_public_key
            )
            return swap_data
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.post("/coin/select")
async def select_coin_for_scalping(coin_selection: CoinSelection):
    """Select a coin for AI scalping"""
    try:
        # Save coin selection to database
        await db.coin_selections.insert_one(coin_selection.dict())
        
        # Get initial quote for entry price
        amount_lamports = int(coin_selection.amount * 1_000_000_000)  # Convert SOL to lamports
        
        async with JupiterClient() as jupiter:
            quote = await jupiter.get_quote(
                coin_selection.input_mint,
                coin_selection.output_mint,
                amount_lamports
            )
            
            entry_price = float(quote.get("outAmount", 0)) / amount_lamports
            
            # Create initial scalping position
            position = ScalpingPosition(
                wallet_address=coin_selection.wallet_address,
                coin_selection_id=coin_selection.id,
                input_mint=coin_selection.input_mint,
                output_mint=coin_selection.output_mint,
                token_symbol=coin_selection.token_symbol,
                entry_price=entry_price,
                current_price=entry_price,
                amount=coin_selection.amount
            )
            
            await db.scalping_positions.insert_one(position.dict())
            
        return {
            "success": True,
            "coin_selection_id": coin_selection.id,
            "position_id": position.id,
            "entry_price": entry_price,
            "message": "Coin selected for AI scalping. Monitoring started."
        }
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.get("/positions/{wallet_address}")
async def get_active_positions(wallet_address: str):
    """Get active scalping positions for wallet"""
    try:
        positions = await db.scalping_positions.find({
            "wallet_address": wallet_address,
            "status": "active"
        }).to_list(length=None)
        
        return {
            "success": True,
            "positions": positions,
            "count": len(positions)
        }
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.get("/positions/history/{wallet_address}")
async def get_position_history(wallet_address: str):
    """Get closed position history for wallet"""
    try:
        positions = await db.scalping_positions.find({
            "wallet_address": wallet_address,
            "status": "closed"
        }).sort("updated_at", -1).limit(50).to_list(length=None)
        
        # Calculate total PnL
        total_pnl = sum(pos.get("pnl_percent", 0) for pos in positions)
        
        return {
            "success": True,
            "positions": positions,
            "count": len(positions),
            "total_pnl_percent": total_pnl
        }
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.post("/ai/analyze/{token_symbol}")
async def get_ai_analysis(token_symbol: str, current_price: float = 0.0):
    """Get AI analysis for a token"""
    try:
        ai_service = AIAnalysisService()
        analysis = await ai_service.analyze_token(token_symbol, current_price, [])
        
        return {
            "success": True,
            "analysis": analysis.dict()
        }
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.post("/position/close/{position_id}")
async def close_position_manually(position_id: str):
    """Manually close a scalping position"""
    try:
        position_data = await db.scalping_positions.find_one({"id": position_id})
        if not position_data:
            raise HTTPException(status_code=404, detail="Position not found")
        
        position = ScalpingPosition(**position_data)
        await price_monitor.close_position(position)
        
        return {
            "success": True,
            "message": "Position closed successfully",
            "final_pnl_percent": position.pnl_percent
        }
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.get("/health")
async def health_check():
    """Health check endpoint"""
    try:
        # Check Solana connection with a simple balance call
        try:
            # Use a well-known address for health check
            test_pubkey = Pubkey.from_string("11111111111111111111111111111112")  # System program
            await solana_client.get_balance(test_pubkey)
            solana_ok = True
        except:
            solana_ok = False
        
        # Check Jupiter API
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(f"{JUPITER_API_URL}/quote?inputMint=So11111111111111111111111111111111111111112&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=1000000000&slippageBps=50") as response:
                    jupiter_ok = response.status == 200
        except:
            jupiter_ok = False
        
        return {
            "status": "healthy",
            "solana_rpc": solana_ok,
            "jupiter_api": jupiter_ok,
            "ai_service": EMERGENT_LLM_KEY is not None,
            "price_monitoring": price_monitoring_active,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Service unhealthy: {str(e)}")

# Include router
app.include_router(api_router)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client_mongo.close()
    
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)