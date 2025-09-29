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

class TokenDiscoveryService:
    def __init__(self):
        self.ai_service = AIAnalysisService()
        self.session = None
    
    async def __aenter__(self):
        self.session = aiohttp.ClientSession()
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()
    
    async def discover_trending_tokens(self, protocols: List[str] = None, limit: int = 20) -> List[Dict[str, Any]]:
        """Discover trending tokens across specified protocols"""
        if not protocols:
            protocols = list(SOLANA_PROTOCOLS.keys())
        
        discovered_tokens = []
        
        for protocol in protocols:
            if protocol not in SOLANA_PROTOCOLS:
                continue
                
            try:
                tokens = await self.fetch_protocol_tokens(protocol)
                discovered_tokens.extend(tokens[:5])  # Top 5 from each protocol
            except Exception as e:
                logging.error(f"Error fetching tokens from {protocol}: {e}")
        
        # If no tokens were discovered from APIs, return sample tokens for demo
        if not discovered_tokens:
            discovered_tokens = self.get_sample_tokens()
                
        # Sort by market cap or volume if available
        discovered_tokens.sort(key=lambda x: x.get('market_cap', 0), reverse=True)
        
        return discovered_tokens[:limit]
    
    def get_sample_tokens(self) -> List[Dict[str, Any]]:
        """Return sample tokens for demonstration with creation timestamps"""
        from datetime import datetime, timedelta
        import random
        
        now = datetime.now(timezone.utc)
        
        # New coins (last 30 minutes)
        new_tokens = [
            {
                "symbol": "MOON",
                "mint": "Mo0nKjTasdQWKy8VwBzEvyj7BPSnhd3QA2rY7BwQm9eE",
                "name": "MoonShot Token",
                "protocol": "pump",
                "market_cap": 50000,
                "volume_24h": 25000,
                "price_change_24h": 250.5,
                "creation_time": (now - timedelta(minutes=15)).isoformat(),
                "is_new": True
            },
            {
                "symbol": "FLASH",
                "mint": "FLASHkjTasdQWKy8VwBzEvyj7BPSnhd3QA2rY7BwQm9eE",
                "name": "Flash Token",
                "protocol": "moonshot",
                "market_cap": 120000,
                "volume_24h": 80000,
                "price_change_24h": 180.2,
                "creation_time": (now - timedelta(minutes=25)).isoformat(),
                "is_new": True
            },
            {
                "symbol": "NOVA",
                "mint": "NOVAkjTasdQWKy8VwBzEvyj7BPSnhd3QA2rY7BwQm9eE",
                "name": "Nova Coin",
                "protocol": "pump",
                "market_cap": 30000,
                "volume_24h": 15000,
                "price_change_24h": 450.8,
                "creation_time": (now - timedelta(minutes=8)).isoformat(),
                "is_new": True
            }
        ]
        
        # Established coins (up to 1 month)
        established_tokens = [
            {
                "symbol": "BONK",
                "mint": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
                "name": "Bonk",
                "protocol": "bonk",
                "market_cap": 2500000,
                "volume_24h": 150000,
                "price_change_24h": 12.5,
                "creation_time": (now - timedelta(days=20)).isoformat(),
                "is_new": False
            },
            {
                "symbol": "RAY",
                "mint": "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
                "name": "Raydium",
                "protocol": "jupiter",
                "market_cap": 15000000,
                "volume_24h": 500000,
                "price_change_24h": -3.2,
                "creation_time": (now - timedelta(days=12)).isoformat(),
                "is_new": False
            },
            {
                "symbol": "ORCA",
                "mint": "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE",
                "name": "Orca",
                "protocol": "jupiter",
                "market_cap": 8000000,
                "volume_24h": 250000,
                "price_change_24h": 7.8,
                "creation_time": (now - timedelta(days=8)).isoformat(),
                "is_new": False
            },
            {
                "symbol": "SAMO",
                "mint": "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
                "name": "Samoyedcoin",
                "protocol": "pump",
                "market_cap": 1200000,
                "volume_24h": 80000,
                "price_change_24h": 15.3,
                "creation_time": (now - timedelta(days=25)).isoformat(),
                "is_new": False
            }
        ]
        
        return new_tokens + established_tokens
    
    async def fetch_protocol_tokens(self, protocol: str) -> List[Dict[str, Any]]:
        """Fetch tokens from specific protocol"""
        protocol_config = SOLANA_PROTOCOLS.get(protocol)
        if not protocol_config:
            return []
            
        if protocol == "bonk":
            # Return predefined Bonk ecosystem tokens with timestamps
            from datetime import datetime, timedelta
            now = datetime.now(timezone.utc)
            return [{
                "symbol": "BONK",
                "mint": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
                "name": "Bonk",
                "protocol": "bonk",
                "market_cap": 2500000,
                "volume_24h": 150000,
                "price_change_24h": 12.5,
                "creation_time": (now - timedelta(days=20)).isoformat(),
                "is_new": False
            }]
        
        try:
            async with self.session.get(protocol_config["api_endpoint"], timeout=10) as response:
                if response.status == 200:
                    data = await response.json()
                    return self.parse_protocol_response(protocol, data)
                else:
                    logging.warning(f"Failed to fetch from {protocol}: {response.status}")
                    return []
        except Exception as e:
            logging.error(f"Error fetching {protocol} tokens: {e}")
            return []
    
    def parse_protocol_response(self, protocol: str, data: Any) -> List[Dict[str, Any]]:
        """Parse API response based on protocol format"""
        tokens = []
        
        try:
            if protocol == "pump":
                # Pump.fun format
                for item in data.get('data', [])[:10]:
                    tokens.append({
                        "symbol": item.get('symbol', 'UNKNOWN'),
                        "mint": item.get('mint', ''),
                        "name": item.get('name', ''),
                        "protocol": "pump",
                        "market_cap": item.get('market_cap', 0),
                        "volume_24h": item.get('volume_24h', 0),
                        "price_change_24h": item.get('price_change_percentage_24h', 0)
                    })
            
            elif protocol == "moonshot":
                # Moonshot format
                for item in data.get('tokens', [])[:10]:
                    tokens.append({
                        "symbol": item.get('symbol', 'UNKNOWN'),
                        "mint": item.get('address', ''),
                        "name": item.get('name', ''),
                        "protocol": "moonshot", 
                        "market_cap": item.get('marketCap', 0),
                        "volume_24h": item.get('volume24h', 0),
                        "price_change_24h": item.get('priceChange24h', 0)
                    })
                    
            elif protocol == "jupiter":
                # Jupiter tokens format
                for item in data[:10]:
                    if item.get('verified', False):  # Only verified tokens
                        tokens.append({
                            "symbol": item.get('symbol', 'UNKNOWN'),
                            "mint": item.get('address', ''),
                            "name": item.get('name', ''),
                            "protocol": "jupiter",
                            "market_cap": 0,  # Jupiter doesn't provide market cap
                            "volume_24h": 0,
                            "verified": True
                        })
        
        except Exception as e:
            logging.error(f"Error parsing {protocol} response: {e}")
            
        return tokens
    
    async def ai_analyze_tokens(self, tokens: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """AI analysis of discovered tokens"""
        analyzed_tokens = []
        
        for token in tokens:
            try:
                # Get basic token info
                token_symbol = token.get('symbol', 'UNKNOWN')
                market_cap = token.get('market_cap', 0)
                volume_24h = token.get('volume_24h', 0)
                price_change_24h = token.get('price_change_24h', 0)
                
                # AI analysis prompt
                analysis_prompt = f"""
                Analyze this Solana token for scalping potential:
                
                Token: {token_symbol}
                Protocol: {token.get('protocol', 'unknown')}
                Market Cap: ${market_cap:,}
                24h Volume: ${volume_24h:,}
                24h Price Change: {price_change_24h:.2f}%
                
                Rate this token (1-100) for scalping potential and provide reasoning.
                Consider liquidity, volatility, and risk factors.
                """
                
                ai_analysis = await self.ai_service.analyze_token(
                    token_symbol, 
                    0.0,  # Current price will be fetched later
                    []    # Price history
                )
                
                # Enhanced token data with AI analysis
                analyzed_token = {
                    **token,
                    "ai_score": ai_analysis.confidence,
                    "ai_recommendation": ai_analysis.recommendation,
                    "ai_analysis": ai_analysis.analysis,
                    "scalping_potential": self.calculate_scalping_score(token, ai_analysis.confidence)
                }
                
                analyzed_tokens.append(analyzed_token)
                
            except Exception as e:
                logging.error(f"Error analyzing token {token_symbol}: {e}")
                # Add token without AI analysis
                analyzed_tokens.append({
                    **token,
                    "ai_score": 0,
                    "ai_recommendation": "hold",
                    "ai_analysis": "Analysis unavailable",
                    "scalping_potential": "low"
                })
        
        # Sort by AI score
        analyzed_tokens.sort(key=lambda x: x.get('ai_score', 0), reverse=True)
        
        return analyzed_tokens
    
    def calculate_scalping_score(self, token: Dict[str, Any], ai_confidence: float) -> str:
        """Calculate overall scalping potential"""
        score = 0
        
        # Volume factor
        volume = token.get('volume_24h', 0)
        if volume > 100000:
            score += 30
        elif volume > 10000:
            score += 20
        elif volume > 1000:
            score += 10
            
        # Market cap factor
        market_cap = token.get('market_cap', 0)
        if 1000000 < market_cap < 50000000:  # Sweet spot for scalping
            score += 25
        elif market_cap > 0:
            score += 10
            
        # Price volatility
        price_change = abs(token.get('price_change_24h', 0))
        if price_change > 10:
            score += 20
        elif price_change > 5:
            score += 15
            
        # AI confidence
        score += ai_confidence * 0.25
        
        if score > 70:
            return "high"
        elif score > 40:
            return "medium"
        else:
            return "low"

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

@api_router.get("/discover/protocols")
async def get_available_protocols():
    """Get list of available protocols for token discovery"""
    return {
        "success": True,
        "protocols": [
            {
                "id": key,
                "name": config["name"],
                "color": config["color"]
            }
            for key, config in SOLANA_PROTOCOLS.items()
        ]
    }

@api_router.post("/discover/tokens")
async def discover_tokens(request: Dict[str, Any]):
    """Discover and analyze trending tokens from specified protocols"""
    try:
        protocols = request.get("protocols")
        limit = request.get("limit", 20)
        
        async with TokenDiscoveryService() as discovery:
            # Discover tokens
            tokens = await discovery.discover_trending_tokens(protocols, limit)
            
            if not tokens:
                return {
                    "success": True,
                    "tokens": [],
                    "count": 0,
                    "message": "No tokens found on selected protocols"
                }
            
            # AI analyze tokens
            analyzed_tokens = await discovery.ai_analyze_tokens(tokens)
            
            return {
                "success": True,
                "tokens": analyzed_tokens,
                "count": len(analyzed_tokens),
                "protocols_searched": protocols or list(SOLANA_PROTOCOLS.keys())
            }
            
    except Exception as e:
        logging.error(f"Error in discover_tokens: {e}")
        raise HTTPException(status_code=400, detail=str(e))

@api_router.post("/discover/auto-select")
async def auto_select_best_token(wallet_address: str, amount: float = 0.1, min_score: int = 70):
    """Automatically find and select the best token for scalping"""
    try:
        async with TokenDiscoveryService() as discovery:
            # Discover and analyze tokens
            tokens = await discovery.discover_trending_tokens(limit=50)
            analyzed_tokens = await discovery.ai_analyze_tokens(tokens)
            
            # Filter by minimum AI score
            high_potential_tokens = [
                token for token in analyzed_tokens 
                if token.get('ai_score', 0) >= min_score and token.get('scalping_potential') == 'high'
            ]
            
            if not high_potential_tokens:
                return {
                    "success": False,
                    "message": f"No tokens found with AI score >= {min_score}",
                    "analyzed_count": len(analyzed_tokens)
                }
            
            # Select the best token
            best_token = high_potential_tokens[0]
            
            # Automatically start scalping with the best token
            coin_selection = CoinSelection(
                wallet_address=wallet_address,
                input_mint="So11111111111111111111111111111111111111112",  # SOL
                output_mint=best_token['mint'],
                token_symbol=best_token['symbol'],
                amount=amount
            )
            
            # Save coin selection
            await db.coin_selections.insert_one(coin_selection.dict())
            
            # Get quote and create position
            amount_lamports = int(amount * 1_000_000_000)
            
            async with JupiterClient() as jupiter:
                quote = await jupiter.get_quote(
                    coin_selection.input_mint,
                    coin_selection.output_mint,
                    amount_lamports
                )
                
                entry_price = float(quote.get("outAmount", 0)) / amount_lamports
                
                position = ScalpingPosition(
                    wallet_address=wallet_address,
                    coin_selection_id=coin_selection.id,
                    input_mint=coin_selection.input_mint,
                    output_mint=coin_selection.output_mint,
                    token_symbol=coin_selection.token_symbol,
                    entry_price=entry_price,
                    current_price=entry_price,
                    amount=amount
                )
                
                await db.scalping_positions.insert_one(position.dict())
                
            return {
                "success": True,
                "message": f"Auto-selected and started scalping {best_token['symbol']}",
                "selected_token": best_token,
                "position_id": position.id,
                "ai_score": best_token.get('ai_score'),
                "scalping_potential": best_token.get('scalping_potential'),
                "analyzed_tokens_count": len(analyzed_tokens),
                "high_potential_count": len(high_potential_tokens)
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