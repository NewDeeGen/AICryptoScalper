import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Brain, Search, Zap, Target, Copy } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const TokenDiscovery = ({ walletAddress, walletBalance, onTokenSelected }) => {
  const [protocols, setProtocols] = useState([]);
  const [selectedProtocols, setSelectedProtocols] = useState([]);
  const [discoveredTokens, setDiscoveredTokens] = useState([]);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isAutoSelecting, setIsAutoSelecting] = useState(false);
  const [discoveryStats, setDiscoveryStats] = useState(null);

  // TokenCard component for reuse
  const TokenCard = ({ token, onSelect, walletAddress }) => (
    <div className="p-4 rounded-lg border border-slate-600 bg-slate-800/30 hover:border-slate-500 transition-all">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-xs">
              {token.symbol?.substring(0, 2) || 'TK'}
            </span>
          </div>
          <div className="flex-1">
            <div className="flex items-center space-x-2">
              <div className="text-white font-medium text-sm">{token.symbol}</div>
              <button
                onClick={() => copyToClipboard(token.mint, `${token.symbol} Contract Address`)}
                className="p-1 rounded hover:bg-slate-700 transition-colors group"
                title="Copy Contract Address"
                data-testid={`copy-ca-${token.symbol}`}
              >
                <Copy className="w-3 h-3 text-slate-400 group-hover:text-white" />
              </button>
            </div>
            <div className="flex items-center space-x-2 text-xs">
              <span className="text-slate-400">{token.protocol}</span>
              {token.is_new && <Badge className="bg-green-500/20 text-green-400 text-xs px-1 py-0">NEW</Badge>}
            </div>
          </div>
        </div>
        
        <Badge className={`text-xs font-medium border ${getScoreBadgeColor(token.ai_score || 50)}`}>
          {Math.round(token.ai_score || 50)}
        </Badge>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">AI Score</span>
          <span className={`font-medium ${getScoreColor(token.ai_score || 50)}`}>
            {Math.round(token.ai_score || 50)}/100
          </span>
        </div>
        
        <div className="w-full bg-slate-700 rounded-full h-1">
          <div
            className={`h-1 rounded-full transition-all duration-500 ${
              (token.ai_score || 50) >= 80 ? 'bg-green-400' :
              (token.ai_score || 50) >= 60 ? 'bg-yellow-400' : 
              (token.ai_score || 50) >= 40 ? 'bg-orange-400' : 'bg-red-400'
            }`}
            style={{ width: `${token.ai_score || 50}%` }}
          ></div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
        <div>
          <div className="text-slate-400">Market Cap</div>
          <div className="text-white font-medium">
            {token.market_cap ? formatNumber(token.market_cap) : 'N/A'}
          </div>
        </div>
        <div>
          <div className="text-slate-400">
            {token.is_new ? 'Launch Time' : 'Volume 24h'}
          </div>
          <div className="text-white font-medium">
            {token.is_new ? formatTimeAgo(token.creation_time) : (token.volume_24h ? formatNumber(token.volume_24h) : 'N/A')}
          </div>
        </div>
      </div>

      {/* Contract Address */}
      <div className="mt-3">
        <div className="text-slate-400 text-xs mb-1">Contract Address</div>
        <div className="flex items-center space-x-2 p-2 bg-slate-900/50 rounded border">
          <code className="text-white text-xs font-mono flex-1 truncate">
            {token.mint}
          </code>
          <button
            onClick={() => copyToClipboard(token.mint, `${token.symbol} Contract Address`)}
            className="p-1 rounded hover:bg-slate-700 transition-colors group"
            title="Copy Contract Address"
          >
            <Copy className="w-3 h-3 text-slate-400 group-hover:text-green-400" />
          </button>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-700">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-slate-400">Recommendation:</span>
          <span className={`font-medium ${
            token.ai_recommendation === 'buy' ? 'text-green-400' :
            token.ai_recommendation === 'sell' ? 'text-red-400' : 'text-yellow-400'
          }`}>
            {token.ai_recommendation?.toUpperCase() || 'HOLD'}
          </span>
        </div>
        
        {token.is_new && token.price_change_24h && (
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-slate-400">Price Change:</span>
            <span className={`font-medium ${token.price_change_24h > 0 ? 'text-green-400' : 'text-red-400'}`}>
              {token.price_change_24h > 0 ? '+' : ''}{token.price_change_24h.toFixed(1)}%
            </span>
          </div>
        )}
        
        <Button
          onClick={() => onSelect(token)}
          disabled={!walletAddress}
          size="sm"
          className={`w-full text-xs ${
            (token.ai_score || 50) >= 70
              ? 'bg-green-600 hover:bg-green-700 btn-glow-green'
              : (token.ai_score || 50) >= 40
              ? 'bg-blue-600 hover:bg-blue-700 btn-glow-blue'
              : 'bg-slate-600 hover:bg-slate-700'
          }`}
          data-testid={`select-token-${token.symbol}`}
        >
          {!walletAddress ? 'Connect Wallet' : token.is_new ? 'Early Entry' : 'Start Scalping'}
        </Button>
      </div>
    </div>
  );

  useEffect(() => {
    fetchAvailableProtocols();
  }, []);

  const fetchAvailableProtocols = async () => {
    try {
      const response = await axios.get(`${API}/discover/protocols`);
      if (response.data.success) {
        setProtocols(response.data.protocols);
        setSelectedProtocols(response.data.protocols.map(p => p.id));
      }
    } catch (error) {
      console.error('Error fetching protocols:', error);
      toast.error('Failed to load protocols');
    }
  };

  const discoverTokens = async () => {
    if (selectedProtocols.length === 0) {
      toast.error('Please select at least one protocol');
      return;
    }

    setIsDiscovering(true);
    try {
      const response = await axios.post(`${API}/discover/tokens`, {
        protocols: selectedProtocols,
        limit: 20
      });

      if (response.data.success) {
        setDiscoveredTokens(response.data.tokens);
        setDiscoveryStats({
          total: response.data.count,
          protocols: response.data.protocols_searched
        });
        toast.success(`Found ${response.data.count} tokens with AI analysis!`);
      } else {
        toast.error('No tokens found on selected protocols');
        setDiscoveredTokens([]);
      }
    } catch (error) {
      console.error('Discovery error:', error);
      toast.error('Failed to discover tokens: ' + (error.response?.data?.detail || error.message));
      setDiscoveredTokens([]);
    } finally {
      setIsDiscovering(false);
    }
  };

  const autoSelectBestToken = async () => {
    if (!walletAddress) {
      toast.error('Please connect your wallet first');
      return;
    }

    setIsAutoSelecting(true);
    try {
      const response = await axios.post(`${API}/discover/auto-select`, {
        wallet_address: walletAddress,
        amount: 0.1,
        min_score: 65
      });

      if (response.data.success) {
        toast.success(response.data.message);
        onTokenSelected({
          symbol: response.data.selected_token.symbol,
          mint: response.data.selected_token.mint,
          name: response.data.selected_token.name,
          amount: 0.1
        });
      } else {
        toast.error(response.data.message || 'Auto-selection failed');
      }
    } catch (error) {
      toast.error('Auto-selection failed: ' + (error.response?.data?.detail || error.message));
    } finally {
      setIsAutoSelecting(false);
    }
  };

  const copyToClipboard = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard!`);
    } catch (error) {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      toast.success(`${label} copied to clipboard!`);
    }
  };

  const selectToken = async (token) => {
    if (!walletAddress) {
      toast.error('Please connect your wallet first');
      return;
    }

    try {
      const tokenData = {
        symbol: token.symbol,
        mint: token.mint,
        name: token.name || token.symbol,
        amount: 0.1
      };

      await onTokenSelected(tokenData);
      toast.success(`Started AI scalping for ${token.symbol}!`);
    } catch (error) {
      toast.error('Failed to start scalping: ' + (error.message || 'Unknown error'));
    }
  };

  const getScoreColor = (score) => {
    if (score >= 80) return 'text-green-400';
    if (score >= 60) return 'text-yellow-400';
    if (score >= 40) return 'text-orange-400';
    return 'text-red-400';
  };

  const getScoreBadgeColor = (score) => {
    if (score >= 80) return 'bg-green-500/20 text-green-400 border-green-500/30';
    if (score >= 60) return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
    if (score >= 40) return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
    return 'bg-red-500/20 text-red-400 border-red-500/30';
  };

  const formatNumber = (num) => {
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `$${(num / 1000).toFixed(1)}K`;
    return `$${num.toFixed(0)}`;
  };

  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return 'Unknown';
    
    const now = new Date();
    const created = new Date(timestamp);
    const diffMs = now - created;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const toggleProtocol = (protocolId) => {
    setSelectedProtocols(prev => 
      prev.includes(protocolId)
        ? prev.filter(p => p !== protocolId)
        : [...prev, protocolId]
    );
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-white mb-2">AI Token Discovery</h2>
        <p className="text-slate-400">
          Let AI discover and analyze the best Solana tokens for scalping across multiple protocols
        </p>
      </div>

      <Card className="glass border-slate-700">
        <CardHeader>
          <CardTitle className="text-white flex items-center">
            <Search className="w-5 h-5 mr-2" />
            Protocol Selection
          </CardTitle>
          <CardDescription className="text-slate-400">
            Choose protocols to search for trending tokens
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {protocols.map((protocol) => (
              <button
                key={protocol.id}
                onClick={() => toggleProtocol(protocol.id)}
                className={`p-4 rounded-lg border transition-all ${
                  selectedProtocols.includes(protocol.id)
                    ? 'border-blue-500 bg-blue-500/20 text-blue-400'
                    : 'border-slate-600 bg-slate-800/50 text-slate-400 hover:border-slate-500'
                }`}
                data-testid={`protocol-${protocol.id}`}
              >
                <div className="text-sm font-medium">{protocol.name}</div>
                <div className="text-xs opacity-75 mt-1">{protocol.id}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Button
              onClick={discoverTokens}
              disabled={isDiscovering || selectedProtocols.length === 0}
              className="bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700 btn-glow font-medium"
              data-testid="discover-tokens-btn"
            >
              {isDiscovering ? (
                <span className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                  Discovering Tokens...
                </span>
              ) : (
                <span className="flex items-center">
                  <Search className="w-4 h-4 mr-2" />
                  Discover Tokens
                </span>
              )}
            </Button>

            <Button
              onClick={autoSelectBestToken}
              disabled={isAutoSelecting || !walletAddress}
              className="bg-gradient-to-r from-green-600 to-emerald-600 text-white hover:from-green-700 hover:to-emerald-700 btn-glow-green font-medium"
              data-testid="auto-select-btn"
            >
              {isAutoSelecting ? (
                <span className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                  Auto-Selecting...
                </span>
              ) : (
                <span className="flex items-center">
                  <Zap className="w-4 h-4 mr-2" />
                  Auto-Select Best
                </span>
              )}
            </Button>
          </div>

          <div className="p-4 bg-slate-800/50 rounded-lg">
            <div className="text-sm text-slate-400">
              Selected Protocols: {selectedProtocols.length} of {protocols.length}
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {selectedProtocols.map(protocolId => {
                const protocol = protocols.find(p => p.id === protocolId);
                return protocol ? (
                  <Badge key={protocolId} variant="secondary" className="bg-blue-500/20 text-blue-400">
                    {protocol.name}
                  </Badge>
                ) : null;
              })}
            </div>
            {discoveryStats && (
              <div className="mt-3 pt-3 border-t border-slate-600">
                <div className="text-sm text-green-400">
                  Last Discovery: {discoveryStats.total} tokens found
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Discovered Tokens Results */}
      {discoveredTokens.length > 0 && (
        <div className="space-y-6">
          <div className="text-center">
            <h3 className="text-lg font-semibold text-white">Discovered Tokens ({discoveredTokens.length})</h3>
            <p className="text-slate-400 text-sm">AI-analyzed tokens categorized by launch timing</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* New Coins Section */}
            <Card className="glass border-slate-700 border-green-500/30">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <div className="w-3 h-3 bg-green-400 rounded-full mr-2 animate-pulse"></div>
                  New Coins (Last 30 min)
                </CardTitle>
                <CardDescription className="text-slate-400">
                  Fresh launches with high volatility potential
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {discoveredTokens
                    .filter(token => token.is_new)
                    .map((token, index) => (
                      <TokenCard key={`new-${token.mint || index}-${token.symbol}`} token={token} onSelect={selectToken} walletAddress={walletAddress} />
                    ))
                  }
                  {discoveredTokens.filter(token => token.is_new).length === 0 && (
                    <div className="text-center py-8">
                      <div className="w-12 h-12 bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-3">
                        <span className="text-slate-400">🕐</span>
                      </div>
                      <p className="text-slate-400 text-sm">No new coins in the last 30 minutes</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Established Coins Section */}
            <Card className="glass border-slate-700 border-blue-500/30">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <div className="w-3 h-3 bg-blue-400 rounded-full mr-2"></div>
                  Established Coins (Up to 1 month)
                </CardTitle>
                <CardDescription className="text-slate-400">
                  Proven tokens with trading history
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {discoveredTokens
                    .filter(token => !token.is_new)
                    .map((token, index) => (
                      <TokenCard key={`established-${token.mint || index}-${token.symbol}`} token={token} onSelect={selectToken} walletAddress={walletAddress} />
                    ))
                  }
                  {discoveredTokens.filter(token => !token.is_new).length === 0 && (
                    <div className="text-center py-8">
                      <div className="w-12 h-12 bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-3">
                        <span className="text-slate-400">📈</span>
                      </div>
                      <p className="text-slate-400 text-sm">No established coins found</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Show message when discovery is complete but no tokens found */}
      {discoveredTokens.length === 0 && discoveryStats && (
        <Card className="glass border-slate-700 border-yellow-500/30">
          <CardContent className="p-6 text-center">
            <div className="w-16 h-16 bg-yellow-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-yellow-400 text-2xl">🔍</span>
            </div>
            <h3 className="text-white font-medium mb-2">No Tokens Found</h3>
            <p className="text-slate-400 text-sm">
              Try selecting different protocols or check back later for new trending tokens.
            </p>
          </CardContent>
        </Card>
      )}

      {/* How It Works Section */}
      <Card className="glass border-slate-700">
        <CardHeader>
          <CardTitle className="text-white">How AI Discovery Works</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Search className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">Protocol Scanning</h3>
              <p className="text-slate-400 text-sm">
                AI scans selected Solana protocols for trending tokens with high volume and potential
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Brain className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">AI Analysis</h3>
              <p className="text-slate-400 text-sm">
                Each token gets comprehensive AI analysis including market sentiment and scalping potential
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Target className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">Smart Selection</h3>
              <p className="text-slate-400 text-sm">
                Best tokens are automatically selected based on AI scoring and risk assessment
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Instructions */}
      <Card className="glass border-slate-700 border-yellow-500/30">
        <CardContent className="p-4">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-yellow-500/20 rounded-full flex items-center justify-center">
              <span className="text-yellow-400 text-lg">💡</span>
            </div>
            <div>
              <h4 className="text-yellow-400 font-medium">Getting Started</h4>
              <p className="text-slate-400 text-sm">
                Connect your Phantom wallet, select protocols above, and use "Auto-Select Best" for 
                instant AI-powered token selection, or use "Discover Tokens" to see all analyzed options.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default TokenDiscovery;