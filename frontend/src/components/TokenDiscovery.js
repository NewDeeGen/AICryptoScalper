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
        // Pre-select all protocols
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
      case 'buy': return <TrendingUp className=\"w-4 h-4 text-green-400\" />;
      case 'sell': return <TrendingDown className=\"w-4 h-4 text-red-400\" />;
      default: return <AlertCircle className=\"w-4 h-4 text-yellow-400\" />;
    }
  };

  const formatNumber = (num) => {
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `$${(num / 1000).toFixed(1)}K`;
    return `$${num.toFixed(0)}`;
  };

  return (
    <div className=\"space-y-6\">
      <div className=\"text-center\">
        <h2 className=\"text-2xl font-bold text-white mb-2\">AI Token Discovery</h2>\n        <p className=\"text-slate-400\">\n          Let AI discover and analyze the best Solana tokens for scalping across multiple protocols\n        </p>\n      </div>\n\n      {/* Protocol Selection & Discovery Controls */}\n      <Card className=\"glass border-slate-700\">\n        <CardHeader>\n          <CardTitle className=\"text-white flex items-center\">\n            <Search className=\"w-5 h-5 mr-2\" />\n            Token Discovery\n          </CardTitle>\n          <CardDescription className=\"text-slate-400\">\n            Select protocols to search for trending tokens\n          </CardDescription>\n        </CardHeader>\n        <CardContent className=\"space-y-4\">\n          {/* Protocol Grid */}\n          <div className=\"grid grid-cols-2 md:grid-cols-4 gap-3\">\n            {protocols.map((protocol) => (\n              <button\n                key={protocol.id}\n                onClick={() => {\n                  setSelectedProtocols(prev => \n                    prev.includes(protocol.id)\n                      ? prev.filter(p => p !== protocol.id)\n                      : [...prev, protocol.id]\n                  );\n                }}\n                className={`p-3 rounded-lg border transition-all ${\n                  selectedProtocols.includes(protocol.id)\n                    ? 'border-blue-500 bg-blue-500/20 text-blue-400'\n                    : 'border-slate-600 bg-slate-800/50 text-slate-400 hover:border-slate-500'\n                }`}\n              >\n                <div className=\"text-sm font-medium\">{protocol.name}</div>\n              </button>\n            ))}\n          </div>\n\n          {/* Discovery Actions */}\n          <div className=\"flex space-x-4\">\n            <Button\n              onClick={discoverTokens}\n              disabled={isDiscovering || selectedProtocols.length === 0}\n              className=\"flex-1 bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700 btn-glow font-medium\"\n            >\n              {isDiscovering ? (\n                <span className=\"flex items-center\">\n                  <div className=\"animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2\"></div>\n                  Discovering & Analyzing...\n                </span>\n              ) : (\n                <span className=\"flex items-center\">\n                  <Search className=\"w-4 h-4 mr-2\" />\n                  Discover Tokens\n                </span>\n              )}\n            </Button>\n\n            <Button\n              onClick={autoSelectBestToken}\n              disabled={isAutoSelecting || !walletAddress}\n              className=\"flex-1 bg-gradient-to-r from-green-600 to-emerald-600 text-white hover:from-green-700 hover:to-emerald-700 btn-glow-green font-medium\"\n            >\n              {isAutoSelecting ? (\n                <span className=\"flex items-center\">\n                  <div className=\"animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2\"></div>\n                  Auto-Selecting...\n                </span>\n              ) : (\n                <span className=\"flex items-center\">\n                  <Zap className=\"w-4 h-4 mr-2\" />\n                  Auto-Select Best\n                </span>\n              )}\n            </Button>\n          </div>\n\n          {discoveryStats && (\n            <div className=\"p-3 bg-slate-800/50 rounded-lg\">\n              <div className=\"flex justify-between items-center text-sm\">\n                <span className=\"text-slate-400\">Last Discovery:</span>\n                <span className=\"text-white\">\n                  {discoveryStats.total} tokens from {discoveryStats.protocols.length} protocols\n                </span>\n              </div>\n            </div>\n          )}\n        </CardContent>\n      </Card>\n\n      {/* Discovered Tokens */}\n      {discoveredTokens.length > 0 && (\n        <div className=\"space-y-4\">\n          <h3 className=\"text-lg font-semibold text-white\">AI-Analyzed Tokens</h3>\n          \n          <div className=\"grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4\">\n            {discoveredTokens.map((token, index) => (\n              <Card key={`${token.mint}-${index}`} className=\"position-card border-slate-700 hover:border-slate-600 transition-all\">\n                <CardHeader className=\"pb-3\">\n                  <div className=\"flex items-center justify-between\">\n                    <div className=\"flex items-center space-x-2\">\n                      <div className=\"w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center\">\n                        <span className=\"text-white font-bold text-xs\">\n                          {token.symbol?.substring(0, 2) || 'TK'}\n                        </span>\n                      </div>\n                      <div>\n                        <div className=\"text-white font-medium text-sm\">{token.symbol}</div>\n                        <div className=\"text-slate-400 text-xs\">{token.protocol}</div>\n                      </div>\n                    </div>\n                    \n                    <Badge className={`text-xs font-medium border ${getScoreBadgeColor(token.ai_score || 0)}`}>\n                      {Math.round(token.ai_score || 0)}\n                    </Badge>\n                  </div>\n                </CardHeader>\n                \n                <CardContent className=\"space-y-3\">\n                  {/* AI Analysis */}\n                  <div className=\"space-y-2\">\n                    <div className=\"flex items-center justify-between text-xs\">\n                      <span className=\"text-slate-400\">AI Score</span>\n                      <span className={`font-medium ${getScoreColor(token.ai_score || 0)}`}>\n                        {Math.round(token.ai_score || 0)}/100\n                      </span>\n                    </div>\n                    <Progress \n                      value={token.ai_score || 0} \n                      className=\"h-1\"\n                    />\n                  </div>\n\n                  {/* Market Data */}\n                  <div className=\"grid grid-cols-2 gap-2 text-xs\">\n                    <div>\n                      <div className=\"text-slate-400\">Market Cap</div>\n                      <div className=\"text-white font-medium\">\n                        {token.market_cap ? formatNumber(token.market_cap) : 'N/A'}\n                      </div>\n                    </div>\n                    <div>\n                      <div className=\"text-slate-400\">24h Volume</div>\n                      <div className=\"text-white font-medium\">\n                        {token.volume_24h ? formatNumber(token.volume_24h) : 'N/A'}\n                      </div>\n                    </div>\n                  </div>\n\n                  {/* Recommendation & Potential */}\n                  <div className=\"flex items-center justify-between\">\n                    <div className=\"flex items-center space-x-1\">\n                      {getRecommendationIcon(token.ai_recommendation)}\n                      <span className=\"text-xs text-slate-400\">\n                        {token.ai_recommendation?.toUpperCase()}\n                      </span>\n                    </div>\n                    \n                    <Badge className={`text-xs font-medium border ${getPotentialColor(token.scalping_potential)}`}>\n                      {token.scalping_potential} potential\n                    </Badge>\n                  </div>\n\n                  {/* AI Analysis Text */}\n                  {token.ai_analysis && (\n                    <div className=\"p-2 bg-slate-800/50 rounded text-xs text-slate-300\">\n                      {token.ai_analysis.substring(0, 100)}...\n                    </div>\n                  )}\n\n                  {/* Select Button */}\n                  <Button\n                    onClick={() => selectToken(token)}\n                    disabled={!walletAddress || token.ai_score < 40}\n                    size=\"sm\"\n                    className={`w-full text-xs ${\n                      token.ai_score >= 70\n                        ? 'bg-green-600 hover:bg-green-700 btn-glow-green'\n                        : token.ai_score >= 40\n                        ? 'bg-blue-600 hover:bg-blue-700 btn-glow-blue'\n                        : 'bg-slate-600 hover:bg-slate-700 cursor-not-allowed'\n                    }`}\n                  >\n                    {!walletAddress ? 'Connect Wallet' : 'Start Scalping'}\n                  </Button>\n                </CardContent>\n              </Card>\n            ))}\n          </div>\n        </div>\n      )}\n\n      {/* Info Section */}\n      <Card className=\"glass border-slate-700\">\n        <CardContent className=\"p-6\">\n          <div className=\"grid grid-cols-1 md:grid-cols-3 gap-6\">\n            <div className=\"text-center\">\n              <div className=\"w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-3\">\n                <Brain className=\"w-6 h-6 text-white\" />\n              </div>\n              <h3 className=\"text-white font-medium mb-2\">AI-Powered Discovery</h3>\n              <p className=\"text-slate-400 text-sm\">\n                Advanced algorithms scan multiple Solana protocols to find trending tokens\n              </p>\n            </div>\n            \n            <div className=\"text-center\">\n              <div className=\"w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full flex items-center justify-center mx-auto mb-3\">\n                <Target className=\"w-6 h-6 text-white\" />\n              </div>\n              <h3 className=\"text-white font-medium mb-2\">Smart Analysis</h3>\n              <p className=\"text-slate-400 text-sm\">\n                Each token gets a comprehensive AI analysis with scalping potential scoring\n              </p>\n            </div>\n            \n            <div className=\"text-center\">\n              <div className=\"w-12 h-12 bg-gradient-to-r from-green-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-3\">\n                <Zap className=\"w-6 h-6 text-white\" />\n              </div>\n              <h3 className=\"text-white font-medium mb-2\">Auto-Selection</h3>\n              <p className=\"text-slate-400 text-sm\">\n                One-click auto-selection of the highest-scoring token for immediate scalping\n              </p>\n            </div>\n          </div>\n        </CardContent>\n      </Card>\n    </div>\n  );\n};\n\nexport default TokenDiscovery;