import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Brain, TrendingUp, TrendingDown, AlertCircle, Target } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const AIAnalysis = ({ popularTokens }) => {
  const [selectedToken, setSelectedToken] = useState('');
  const [customToken, setCustomToken] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [useCustomToken, setUseCustomToken] = useState(false);

  const handleAnalyzeToken = async () => {
    setIsLoading(true);
    try {
      const tokenSymbol = useCustomToken ? customToken : selectedToken;
      
      if (!tokenSymbol) {
        toast.error('Please select or enter a token symbol');
        return;
      }
      
      const price = parseFloat(currentPrice) || 0;
      
      const response = await axios.post(`${API}/ai/analyze/${tokenSymbol}?current_price=${price}`);
      
      if (response.data.success) {
        setAnalysis(response.data.analysis);
        toast.success('AI analysis completed!');
      }
    } catch (error) {
      toast.error('Failed to get AI analysis: ' + (error.response?.data?.detail || error.message));
    } finally {
      setIsLoading(false);
    }
  };

  const getRecommendationColor = (recommendation) => {
    switch (recommendation?.toLowerCase()) {
      case 'buy':
        return 'text-green-400 bg-green-400/20 border-green-400/30';
      case 'sell':
        return 'text-red-400 bg-red-400/20 border-red-400/30';
      case 'hold':
      default:
        return 'text-yellow-400 bg-yellow-400/20 border-yellow-400/30';
    }
  };

  const getRecommendationIcon = (recommendation) => {
    switch (recommendation?.toLowerCase()) {
      case 'buy':
        return <TrendingUp className="w-4 h-4" />;
      case 'sell':
        return <TrendingDown className="w-4 h-4" />;
      case 'hold':
      default:
        return <AlertCircle className="w-4 h-4" />;
    }
  };

  const getConfidenceColor = (confidence) => {
    if (confidence >= 80) return 'text-green-400';
    if (confidence >= 60) return 'text-yellow-400';
    return 'text-red-400';
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-white mb-2">AI Market Analysis</h2>
        <p className="text-slate-400">
          Get AI-powered insights and recommendations for any Solana token
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Analysis Input */}
        <Card className="glass border-slate-700">
          <CardHeader>
            <CardTitle className="text-white flex items-center">
              <Brain className="w-5 h-5 mr-2" />
              Token Analysis
            </CardTitle>
            <CardDescription className="text-slate-400">
              Select a token and get real-time AI market analysis
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center space-x-4 mb-4">
              <button
                onClick={() => setUseCustomToken(false)}
                className={`px-4 py-2 rounded-lg font-medium transition-all ${
                  !useCustomToken
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                }`}
              >
                Popular Tokens
              </button>
              <button
                onClick={() => setUseCustomToken(true)}
                className={`px-4 py-2 rounded-lg font-medium transition-all ${
                  useCustomToken
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                }`}
              >
                Custom Token
              </button>
            </div>

            {!useCustomToken ? (
              <Select value={selectedToken} onValueChange={setSelectedToken}>
                <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                  <SelectValue placeholder="Select a token for analysis" />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-600">
                  {popularTokens.map((token) => (
                    <SelectItem key={token.symbol} value={token.symbol} className="text-white hover:bg-slate-700">
                      <div className="flex items-center space-x-2">
                        <span className="font-medium">{token.symbol}</span>
                        <span className="text-slate-400">-</span>
                        <span className="text-slate-400 text-sm">{token.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="space-y-2">
                <label className="text-slate-400 text-sm">Token Symbol</label>
                <Input
                  placeholder="e.g., BONK, RAY, ORCA"
                  value={customToken}
                  onChange={(e) => setCustomToken(e.target.value.toUpperCase())}
                  className="bg-slate-800 border-slate-600 text-white"
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-slate-400 text-sm">Current Price (Optional)</label>
              <Input
                type="number"
                step="any"
                placeholder="e.g., 0.000025"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
                className="bg-slate-800 border-slate-600 text-white"
              />
            </div>

            <Button
              onClick={handleAnalyzeToken}
              disabled={isLoading || (!selectedToken && !customToken)}
              className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700 btn-glow font-medium"
            >
              {isLoading ? (
                <span className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                  Analyzing...
                </span>
              ) : (
                <span className="flex items-center">
                  <Brain className="w-4 h-4 mr-2" />
                  Get AI Analysis
                </span>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Analysis Results */}
        <Card className="glass border-slate-700">
          <CardHeader>
            <CardTitle className="text-white flex items-center">
              <Target className="w-5 h-5 mr-2" />
              Analysis Results
            </CardTitle>
            <CardDescription className="text-slate-400">
              AI-powered market insights and recommendations
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!analysis ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Brain className="w-8 h-8 text-slate-400" />
                </div>
                <div className="text-slate-400">
                  Select a token and click "Get AI Analysis" to see intelligent market insights
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Analysis Header */}
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-white font-semibold text-lg">
                      {useCustomToken ? customToken : selectedToken}
                    </h3>
                    <div className="text-slate-400 text-sm">
                      Analysis completed at {new Date(analysis.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                  
                  <div className="text-right">
                    <div className={`inline-flex items-center px-3 py-2 rounded-lg border font-medium ${
                      getRecommendationColor(analysis.recommendation)
                    }`}>
                      {getRecommendationIcon(analysis.recommendation)}
                      <span className="ml-2">{analysis.recommendation?.toUpperCase()}</span>
                    </div>
                  </div>
                </div>

                {/* Confidence Score */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 text-sm">Confidence Level</span>
                    <span className={`font-medium ${getConfidenceColor(analysis.confidence)}`}>
                      {analysis.confidence?.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all duration-500 ${
                        analysis.confidence >= 80 ? 'bg-green-400' :
                        analysis.confidence >= 60 ? 'bg-yellow-400' : 'bg-red-400'
                      }`}
                      style={{ width: `${analysis.confidence || 0}%` }}
                    ></div>
                  </div>
                </div>

                {/* Analysis Text */}
                <div className="space-y-3">
                  <h4 className="text-white font-medium">Market Analysis</h4>
                  <div className="p-4 bg-slate-800/50 rounded-lg">
                    <div className="text-slate-300 text-sm leading-relaxed whitespace-pre-line">
                      {analysis.analysis}
                    </div>
                  </div>
                </div>

                {/* Action Recommendation */}
                <div className="p-4 bg-gradient-to-r from-slate-800/50 to-slate-700/50 rounded-lg border border-slate-600">
                  <div className="flex items-center space-x-2 mb-2">
                    <Target className="w-4 h-4 text-blue-400" />
                    <span className="text-white font-medium">Recommended Action</span>
                  </div>
                  <div className="text-slate-300 text-sm">
                    Based on the analysis, the AI recommends a <strong className={getRecommendationColor(analysis.recommendation).split(' ')[0]}>
                      {analysis.recommendation?.toUpperCase()}
                    </strong> position with {analysis.confidence?.toFixed(1)}% confidence.
                  </div>
                </div>

                {/* Disclaimer */}
                <div className="p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                  <div className="flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 text-yellow-400 mt-0.5 flex-shrink-0" />
                    <div className="text-yellow-400 text-xs">
                      <strong>Disclaimer:</strong> This is AI-generated analysis and should not be considered financial advice. 
                      Always conduct your own research and consider your risk tolerance before making any trading decisions.
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* AI Features Info */}
      <Card className="glass border-slate-700">
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Brain className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">Advanced AI</h3>
              <p className="text-slate-400 text-sm">
                Powered by GPT-4 for sophisticated market sentiment and technical analysis
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <TrendingUp className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">Real-time Analysis</h3>
              <p className="text-slate-400 text-sm">
                Get instant market insights and trading recommendations for any Solana token
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Target className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-medium mb-2">Confidence Scoring</h3>
              <p className="text-slate-400 text-sm">
                Each analysis includes a confidence score to help you make informed decisions
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AIAnalysis;