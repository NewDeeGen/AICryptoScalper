import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Brain, TrendingUp, TrendingDown, Zap, Search, Target, AlertCircle } from 'lucide-react';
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
        limit: 30
      });

      if (response.data.success) {
        setDiscoveredTokens(response.data.tokens);
        setDiscoveryStats({
          total: response.data.count,
          protocols: response.data.protocols_searched
        });
        toast.success(`Discovered ${response.data.count} tokens with AI analysis!`);
      }
    } catch (error) {
      toast.error('Failed to discover tokens: ' + (error.response?.data?.detail || error.message));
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
        onTokenSelected(response.data.selected_token);
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error('Auto-selection failed: ' + (error.response?.data?.detail || error.message));
    } finally {
      setIsAutoSelecting(false);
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
        name: token.name,
        amount: 0.1
      };

      await onTokenSelected(tokenData);
      toast.success(`Started AI scalping for ${token.symbol}!`);
    } catch (error) {
      toast.error('Failed to select token');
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

  const getPotentialColor = (potential) => {
    switch (potential) {
      case 'high': return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'medium': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'low': return 'bg-red-500/20 text-red-400 border-red-500/30';
      default: return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  const getRecommendationIcon = (recommendation) => {
    switch (recommendation?.toLowerCase()) {
      case 'buy': return <TrendingUp className="w-4 h-4 text-green-400" />;
      case 'sell': return <TrendingDown className="w-4 h-4 text-red-400" />;
      default: return <AlertCircle className="w-4 h-4 text-yellow-400" />;
    }
  };

  const formatNumber = (num) => {
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `$${(num / 1000).toFixed(1)}K`;
    return `$${num.toFixed(0)}`;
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
            Token Discovery
          </CardTitle>
          <CardDescription className="text-slate-400">
            Select protocols to search for trending tokens
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {protocols.map((protocol) => (
              <button
                key={protocol.id}
                onClick={() => {
                  setSelectedProtocols(prev => 
                    prev.includes(protocol.id)
                      ? prev.filter(p => p !== protocol.id)
                      : [...prev, protocol.id]
                  );
                }}
                className={`p-3 rounded-lg border transition-all ${
                  selectedProtocols.includes(protocol.id)
                    ? 'border-blue-500 bg-blue-500/20 text-blue-400'
                    : 'border-slate-600 bg-slate-800/50 text-slate-400 hover:border-slate-500'
                }`}
              >
                <div className="text-sm font-medium">{protocol.name}</div>
              </button>
            ))}
          </div>

          <div className="flex space-x-4">
            <Button
              onClick={discoverTokens}
              disabled={isDiscovering || selectedProtocols.length === 0}
              className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700 btn-glow font-medium"
            >
              {isDiscovering ? (
                <span className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                  Discovering & Analyzing...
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
              className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 text-white hover:from-green-700 hover:to-emerald-700 btn-glow-green font-medium"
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

          {discoveryStats && (
            <div className="p-3 bg-slate-800/50 rounded-lg">
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-400">Last Discovery:</span>
                <span className="text-white">
                  {discoveryStats.total} tokens from {discoveryStats.protocols.length} protocols
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {discoveredTokens.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-white">AI-Analyzed Tokens</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {discoveredTokens.map((token, index) => (
              <Card key={`${token.mint}-${index}`} className="position-card border-slate-700 hover:border-slate-600 transition-all">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center">
                        <span className="text-white font-bold text-xs">
                          {token.symbol?.substring(0, 2) || 'TK'}
                        </span>
                      </div>
                      <div>
                        <div className="text-white font-medium text-sm">{token.symbol}</div>
                        <div className="text-slate-400 text-xs">{token.protocol}</div>
                      </div>
                    </div>
                    
                    <Badge className={`text-xs font-medium border ${getScoreBadgeColor(token.ai_score || 0)}`}>
                      {Math.round(token.ai_score || 0)}
                    </Badge>
                  </div>
                </CardHeader>
                
                <CardContent className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">AI Score</span>
                      <span className={`font-medium ${getScoreColor(token.ai_score || 0)}`}>
                        {Math.round(token.ai_score || 0)}/100
                      </span>
                    </div>
                    <Progress 
                      value={token.ai_score || 0} 
                      className="h-1"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-slate-400">Market Cap</div>
                      <div className="text-white font-medium">
                        {token.market_cap ? formatNumber(token.market_cap) : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">24h Volume</div>
                      <div className="text-white font-medium">
                        {token.volume_24h ? formatNumber(token.volume_24h) : 'N/A'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      {getRecommendationIcon(token.ai_recommendation)}
                      <span className="text-xs text-slate-400">
                        {token.ai_recommendation?.toUpperCase()}
                      </span>
                    </div>
                    
                    <Badge className={`text-xs font-medium border ${getPotentialColor(token.scalping_potential)}`}>
                      {token.scalping_potential} potential
                    </Badge>
                  </div>

                  {token.ai_analysis && (
                    <div className="p-2 bg-slate-800/50 rounded text-xs text-slate-300">
                      {token.ai_analysis.substring(0, 100)}...
                    </div>
                  )}

                  <Button
                    onClick={() => selectToken(token)}
                    disabled={!walletAddress || token.ai_score < 40}
                    size="sm"
                    className={`w-full text-xs ${
                      token.ai_score >= 70
                        ? 'bg-green-600 hover:bg-green-700 btn-glow-green'
                        : token.ai_score >= 40
                        ? 'bg-blue-600 hover:bg-blue-700 btn-glow-blue'
                        : 'bg-slate-600 hover:bg-slate-700 cursor-not-allowed'
                    }`}
                  >
                    {!walletAddress ? 'Connect Wallet' : 'Start Scalping'}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <Card className="glass border-slate-700">
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Brain className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">AI-Powered Discovery</h3>
              <p className="text-slate-400 text-sm">
                Advanced algorithms scan multiple Solana protocols to find trending tokens
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Target className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">Smart Analysis</h3>
              <p className="text-slate-400 text-sm">
                Each token gets a comprehensive AI analysis with scalping potential scoring
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Zap className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">Auto-Selection</h3>
              <p className="text-slate-400 text-sm">
                One-click auto-selection of the highest-scoring token for immediate scalping
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default TokenDiscovery;

      {/* Protocol Selection & Discovery Controls */}
      <Card className=\"glass border-slate-700\">
        <CardHeader>
          <CardTitle className=\"text-white flex items-center\">
            <Search className=\"w-5 h-5 mr-2\" />
            Token Discovery
          </CardTitle>
          <CardDescription className=\"text-slate-400\">
            Select protocols to search for trending tokens
          </CardDescription>
        </CardHeader>
        <CardContent className=\"space-y-4\">
          {/* Protocol Grid */}
          <div className=\"grid grid-cols-2 md:grid-cols-4 gap-3\">
            {protocols.map((protocol) => (
              <button
                key={protocol.id}
                onClick={() => {
                  setSelectedProtocols(prev => 
                    prev.includes(protocol.id)
                      ? prev.filter(p => p !== protocol.id)
                      : [...prev, protocol.id]
                  );
                }}
                className={`p-3 rounded-lg border transition-all ${
                  selectedProtocols.includes(protocol.id)
                    ? 'border-blue-500 bg-blue-500/20 text-blue-400'
                    : 'border-slate-600 bg-slate-800/50 text-slate-400 hover:border-slate-500'
                }`}
              >
                <div className=\"text-sm font-medium\">{protocol.name}</div>
              </button>
            ))}
          </div>

          {/* Discovery Actions */}
          <div className=\"flex space-x-4\">
            <Button
              onClick={discoverTokens}
              disabled={isDiscovering || selectedProtocols.length === 0}
              className=\"flex-1 bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700 btn-glow font-medium\"
            >
              {isDiscovering ? (
                <span className=\"flex items-center\">
                  <div className=\"animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2\"></div>
                  Discovering & Analyzing...
                </span>
              ) : (
                <span className=\"flex items-center\">
                  <Search className=\"w-4 h-4 mr-2\" />
                  Discover Tokens
                </span>
              )}
            </Button>

            <Button
              onClick={autoSelectBestToken}
              disabled={isAutoSelecting || !walletAddress}
              className=\"flex-1 bg-gradient-to-r from-green-600 to-emerald-600 text-white hover:from-green-700 hover:to-emerald-700 btn-glow-green font-medium\"
            >
              {isAutoSelecting ? (
                <span className=\"flex items-center\">
                  <div className=\"animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2\"></div>
                  Auto-Selecting...
                </span>
              ) : (
                <span className=\"flex items-center\">
                  <Zap className=\"w-4 h-4 mr-2\" />
                  Auto-Select Best
                </span>
              )}
            </Button>
          </div>

          {discoveryStats && (
            <div className=\"p-3 bg-slate-800/50 rounded-lg\">
              <div className=\"flex justify-between items-center text-sm\">
                <span className=\"text-slate-400\">Last Discovery:</span>
                <span className=\"text-white\">
                  {discoveryStats.total} tokens from {discoveryStats.protocols.length} protocols
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Discovered Tokens */}
      {discoveredTokens.length > 0 && (
        <div className=\"space-y-4\">
          <h3 className=\"text-lg font-semibold text-white\">AI-Analyzed Tokens</h3>
          
          <div className=\"grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4\">
            {discoveredTokens.map((token, index) => (
              <Card key={`${token.mint}-${index}`} className=\"position-card border-slate-700 hover:border-slate-600 transition-all\">
                <CardHeader className=\"pb-3\">
                  <div className=\"flex items-center justify-between\">
                    <div className=\"flex items-center space-x-2\">
                      <div className=\"w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center\">
                        <span className=\"text-white font-bold text-xs\">
                          {token.symbol?.substring(0, 2) || 'TK'}
                        </span>
                      </div>
                      <div>
                        <div className=\"text-white font-medium text-sm\">{token.symbol}</div>
                        <div className=\"text-slate-400 text-xs\">{token.protocol}</div>
                      </div>
                    </div>
                    
                    <Badge className={`text-xs font-medium border ${getScoreBadgeColor(token.ai_score || 0)}`}>
                      {Math.round(token.ai_score || 0)}
                    </Badge>
                  </div>
                </CardHeader>
                
                <CardContent className=\"space-y-3\">
                  {/* AI Analysis */}
                  <div className=\"space-y-2\">
                    <div className=\"flex items-center justify-between text-xs\">
                      <span className=\"text-slate-400\">AI Score</span>
                      <span className={`font-medium ${getScoreColor(token.ai_score || 0)}`}>
                        {Math.round(token.ai_score || 0)}/100
                      </span>
                    </div>
                    <Progress 
                      value={token.ai_score || 0} 
                      className=\"h-1\"
                    />
                  </div>

                  {/* Market Data */}
                  <div className=\"grid grid-cols-2 gap-2 text-xs\">
                    <div>
                      <div className=\"text-slate-400\">Market Cap</div>
                      <div className=\"text-white font-medium\">
                        {token.market_cap ? formatNumber(token.market_cap) : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className=\"text-slate-400\">24h Volume</div>
                      <div className=\"text-white font-medium\">
                        {token.volume_24h ? formatNumber(token.volume_24h) : 'N/A'}
                      </div>
                    </div>
                  </div>

                  {/* Recommendation & Potential */}
                  <div className=\"flex items-center justify-between\">
                    <div className=\"flex items-center space-x-1\">
                      {getRecommendationIcon(token.ai_recommendation)}
                      <span className=\"text-xs text-slate-400\">
                        {token.ai_recommendation?.toUpperCase()}
                      </span>
                    </div>
                    
                    <Badge className={`text-xs font-medium border ${getPotentialColor(token.scalping_potential)}`}>
                      {token.scalping_potential} potential
                    </Badge>
                  </div>

                  {/* AI Analysis Text */}
                  {token.ai_analysis && (
                    <div className=\"p-2 bg-slate-800/50 rounded text-xs text-slate-300\">
                      {token.ai_analysis.substring(0, 100)}...
                    </div>
                  )}

                  {/* Select Button */}
                  <Button
                    onClick={() => selectToken(token)}
                    disabled={!walletAddress || token.ai_score < 40}
                    size=\"sm\"
                    className={`w-full text-xs ${
                      token.ai_score >= 70
                        ? 'bg-green-600 hover:bg-green-700 btn-glow-green'
                        : token.ai_score >= 40
                        ? 'bg-blue-600 hover:bg-blue-700 btn-glow-blue'
                        : 'bg-slate-600 hover:bg-slate-700 cursor-not-allowed'
                    }`}
                  >
                    {!walletAddress ? 'Connect Wallet' : 'Start Scalping'}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Info Section */}
      <Card className=\"glass border-slate-700\">
        <CardContent className=\"p-6\">
          <div className=\"grid grid-cols-1 md:grid-cols-3 gap-6\">
            <div className=\"text-center\">
              <div className=\"w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-3\">
                <Brain className=\"w-6 h-6 text-white\" />
              </div>
              <h3 className=\"text-white font-medium mb-2\">AI-Powered Discovery</h3>
              <p className=\"text-slate-400 text-sm\">
                Advanced algorithms scan multiple Solana protocols to find trending tokens
              </p>
            </div>
            
            <div className=\"text-center\">
              <div className=\"w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full flex items-center justify-center mx-auto mb-3\">
                <Target className=\"w-6 h-6 text-white\" />
              </div>
              <h3 className=\"text-white font-medium mb-2\">Smart Analysis</h3>
              <p className=\"text-slate-400 text-sm\">
                Each token gets a comprehensive AI analysis with scalping potential scoring
              </p>
            </div>
            
            <div className=\"text-center\">
              <div className=\"w-12 h-12 bg-gradient-to-r from-green-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-3\">
                <Zap className=\"w-6 h-6 text-white\" />
              </div>
              <h3 className=\"text-white font-medium mb-2\">Auto-Selection</h3>
              <p className=\"text-slate-400 text-sm\">
                One-click auto-selection of the highest-scoring token for immediate scalping
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default TokenDiscovery;