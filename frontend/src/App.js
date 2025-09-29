import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import axios from 'axios';
import { Connection, PublicKey, clusterApiUrl } from '@solana/web3.js';
import './App.css';

// Import components
import WalletConnection from './components/WalletConnection';
import CoinSelector from './components/CoinSelector';
import TradingDashboard from './components/TradingDashboard';
import PositionHistory from './components/PositionHistory';
import AIAnalysis from './components/AIAnalysis';
import TokenDiscovery from './components/TokenDiscovery';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Solana connection
const connection = new Connection(clusterApiUrl('mainnet-beta'));

// Common token addresses
const POPULAR_TOKENS = [
  {
    symbol: 'SOL',
    mint: 'So11111111111111111111111111111111111111112',
    name: 'Solana'
  },
  {
    symbol: 'USDC',
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    name: 'USD Coin'
  },
  {
    symbol: 'USDT',
    mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    name: 'Tether'
  },
  {
    symbol: 'RAY',
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    name: 'Raydium'
  },
  {
    symbol: 'BONK',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    name: 'Bonk'
  }
];

function App() {
  const [wallet, setWallet] = useState({
    connected: false,
    publicKey: null,
    balance: 0
  });
  
  const [activeTab, setActiveTab] = useState('discovery');
  const [activePositions, setActivePositions] = useState([]);
  const [positionHistory, setPositionHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  
  // Initialize wallet connection check
  useEffect(() => {
    checkWalletConnection();
  }, []);
  
  // Fetch data when wallet connects
  useEffect(() => {
    if (wallet.connected && wallet.publicKey) {
      fetchActivePositions();
      fetchPositionHistory();
      fetchWalletBalance();
    }
  }, [wallet.connected, wallet.publicKey]);
  
  // Auto-refresh positions every 10 seconds
  useEffect(() => {
    if (wallet.connected) {
      const interval = setInterval(() => {
        fetchActivePositions();
      }, 10000);
      
      return () => clearInterval(interval);
    }
  }, [wallet.connected]);
  
  const checkWalletConnection = async () => {
    try {
      if (window.solana && window.solana.isPhantom) {
        const response = await window.solana.connect({ onlyIfTrusted: true });
        if (response.publicKey) {
          setWallet({
            connected: true,
            publicKey: response.publicKey.toString(),
            balance: 0
          });
        }
      }
    } catch (error) {
      console.log('Wallet not connected or available');
    }
  };
  
  const connectWallet = async () => {
    try {
      if (!window.solana || !window.solana.isPhantom) {
        toast.error('Phantom wallet not installed!');
        window.open('https://phantom.app/', '_blank');
        return;
      }
      
      const response = await window.solana.connect();
      setWallet({
        connected: true,
        publicKey: response.publicKey.toString(),
        balance: 0
      });
      
      toast.success('Wallet connected successfully!');
    } catch (error) {
      toast.error('Failed to connect wallet: ' + error.message);
    }
  };
  
  const disconnectWallet = async () => {
    try {
      if (window.solana) {
        await window.solana.disconnect();
      }
      setWallet({
        connected: false,
        publicKey: null,
        balance: 0
      });
      setActivePositions([]);
      setPositionHistory([]);
      toast.success('Wallet disconnected');
    } catch (error) {
      toast.error('Failed to disconnect wallet');
    }
  };
  
  const fetchWalletBalance = async () => {
    try {
      const response = await axios.post(`${API}/wallet/balance`, {
        publicKey: wallet.publicKey
      });
      
      if (response.data.success) {
        setWallet(prev => ({
          ...prev,
          balance: response.data.balance
        }));
      }
    } catch (error) {
      console.error('Error fetching balance:', error);
    }
  };
  
  const fetchActivePositions = async () => {
    if (!wallet.publicKey) return;
    
    try {
      const response = await axios.get(`${API}/positions/${wallet.publicKey}`);
      if (response.data.success) {
        setActivePositions(response.data.positions);
      }
    } catch (error) {
      console.error('Error fetching positions:', error);
    }
  };
  
  const fetchPositionHistory = async () => {
    if (!wallet.publicKey) return;
    
    try {
      const response = await axios.get(`${API}/positions/history/${wallet.publicKey}`);
      if (response.data.success) {
        setPositionHistory(response.data.positions);
      }
    } catch (error) {
      console.error('Error fetching position history:', error);
    }
  };
  
  const selectCoinForScalping = async (coinData) => {
    setIsLoading(true);
    try {
      const response = await axios.post(`${API}/coin/select`, {
        wallet_address: wallet.publicKey,
        input_mint: 'So11111111111111111111111111111111111111112', // SOL
        output_mint: coinData.mint,
        token_symbol: coinData.symbol,
        amount: coinData.amount,
        max_loss_percent: 75.0
      });
      
      if (response.data.success) {
        toast.success(`Started AI scalping for ${coinData.symbol}!`);
        await fetchActivePositions();
      }
    } catch (error) {
      toast.error('Failed to start scalping: ' + (error.response?.data?.detail || error.message));
    } finally {
      setIsLoading(false);
    }
  };
  
  const closePosition = async (positionId) => {
    setIsLoading(true);
    try {
      const response = await axios.post(`${API}/position/close/${positionId}`);
      
      if (response.data.success) {
        toast.success(`Position closed with ${response.data.final_pnl_percent?.toFixed(2)}% PnL`);
        await fetchActivePositions();
        await fetchPositionHistory();
      }
    } catch (error) {
      toast.error('Failed to close position: ' + (error.response?.data?.detail || error.message));
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-4">
            <div className="w-10 h-10 bg-gradient-to-r from-purple-500 to-blue-500 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-lg">⚡</span>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">SOL Scalping Bot</h1>
              <p className="text-slate-400">AI-Powered Solana Token Scalping</p>
            </div>
          </div>
          
          <WalletConnection
            wallet={wallet}
            onConnect={connectWallet}
            onDisconnect={disconnectWallet}
            balance={wallet.balance}
          />
        </div>
        
        {wallet.connected ? (
          <>
            {/* Navigation Tabs */}
            <div className="flex space-x-1 mb-8 bg-slate-800/50 p-1 rounded-lg backdrop-blur-sm">
              {[
                { id: 'discovery', label: 'AI Discovery', icon: '🔍' },
                { id: 'trading', label: 'Trading Dashboard', icon: '📊' },
                { id: 'selector', label: 'Coin Selector', icon: '🪙' },
                { id: 'history', label: 'Position History', icon: '📈' },
                { id: 'ai', label: 'AI Analysis', icon: '🤖' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 px-6 py-3 rounded-md font-medium transition-all duration-200 ${
                    activeTab === tab.id
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
                      : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                  }`}
                  data-testid={`tab-${tab.id}`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
            
            {/* Tab Content */}
            <div className="space-y-6">
              {activeTab === 'discovery' && (
                <TokenDiscovery
                  walletAddress={wallet.publicKey}
                  walletBalance={wallet.balance}
                  onTokenSelected={selectCoinForScalping}
                />
              )}
              
              {activeTab === 'trading' && (
                <TradingDashboard
                  activePositions={activePositions}
                  onClosePosition={closePosition}
                  isLoading={isLoading}
                  walletBalance={wallet.balance}
                />
              )}
              
              {activeTab === 'selector' && (
                <CoinSelector
                  popularTokens={POPULAR_TOKENS}
                  onSelectCoin={selectCoinForScalping}
                  isLoading={isLoading}
                  walletBalance={wallet.balance}
                />
              )}
              
              {activeTab === 'history' && (
                <PositionHistory
                  positions={positionHistory}
                  isLoading={isLoading}
                />
              )}
              
              {activeTab === 'ai' && (
                <AIAnalysis
                  popularTokens={POPULAR_TOKENS}
                />
              )}
            </div>
          </>
        ) : (
          <div className="text-center py-20">
            <div className="max-w-md mx-auto">
              <div className="w-20 h-20 bg-gradient-to-r from-purple-500 to-blue-500 rounded-full flex items-center justify-center mx-auto mb-6">
                <span className="text-3xl">👛</span>
              </div>
              <h2 className="text-2xl font-bold text-white mb-4">Connect Your Wallet</h2>
              <p className="text-slate-400 mb-8">
                Connect your Phantom wallet to start AI-powered SOL token scalping
              </p>
              <button
                onClick={connectWallet}
                className="bg-gradient-to-r from-purple-600 to-blue-600 text-white px-8 py-3 rounded-lg font-medium hover:from-purple-700 hover:to-blue-700 transition-all duration-200 shadow-lg"
                data-testid="connect-wallet-btn"
              >
                Connect Phantom Wallet
              </button>
            </div>
          </div>
        )}
      </div>
      
      <Toaster position="top-right" richColors />
    </div>
  );
}

export default App;