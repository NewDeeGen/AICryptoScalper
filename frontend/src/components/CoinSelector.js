import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

const CoinSelector = ({ popularTokens, onSelectCoin, isLoading, walletBalance }) => {
  const [selectedToken, setSelectedToken] = useState('');
  const [amount, setAmount] = useState('0.1');
  const [customToken, setCustomToken] = useState({
    symbol: '',
    mint: '',
    name: ''
  });
  const [useCustomToken, setUseCustomToken] = useState(false);

  const handleSelectCoin = async () => {
    try {
      const amountNum = parseFloat(amount);
      
      if (!amountNum || amountNum <= 0) {
        toast.error('Please enter a valid amount');
        return;
      }
      
      if (amountNum > walletBalance) {
        toast.error('Insufficient SOL balance');
        return;
      }
      
      let tokenData;
      
      if (useCustomToken) {
        if (!customToken.symbol || !customToken.mint) {
          toast.error('Please enter token symbol and mint address');
          return;
        }
        tokenData = {
          symbol: customToken.symbol.toUpperCase(),
          mint: customToken.mint,
          name: customToken.name || customToken.symbol,
          amount: amountNum
        };
      } else {
        if (!selectedToken) {
          toast.error('Please select a token');
          return;
        }
        
        const token = popularTokens.find(t => t.symbol === selectedToken);
        if (!token) {
          toast.error('Invalid token selected');
          return;
        }
        
        tokenData = {
          ...token,
          amount: amountNum
        };
      }
      
      await onSelectCoin(tokenData);
      
      // Reset form
      setSelectedToken('');
      setAmount('0.1');
      setCustomToken({ symbol: '', mint: '', name: '' });
      setUseCustomToken(false);
      
    } catch (error) {
      console.error('Error selecting coin:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-white mb-2">Select Token for AI Scalping</h2>
        <p className="text-slate-400">
          Choose a token and amount. AI will monitor and execute scalping trades automatically.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Token Selection */}
        <Card className="glass border-slate-700">
          <CardHeader>
            <CardTitle className="text-white flex items-center">
              <span className="mr-2">🪙</span>
              Token Selection
            </CardTitle>
            <CardDescription className="text-slate-400">
              Choose from popular tokens or add a custom token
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
              <div className="space-y-4">
                <Select value={selectedToken} onValueChange={setSelectedToken}>
                  <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                    <SelectValue placeholder="Select a popular token" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-600">
                    {popularTokens
                      .filter(token => token.symbol !== 'SOL') // Exclude SOL since we trade SOL -> Token
                      .map((token) => (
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

                {selectedToken && (
                  <div className="p-4 bg-slate-800/50 rounded-lg">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Selected:</span>
                      <Badge variant="secondary" className="bg-blue-600 text-white">
                        {selectedToken}
                      </Badge>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-slate-400 text-sm">Token Symbol</label>
                  <Input
                    placeholder="e.g., BONK"
                    value={customToken.symbol}
                    onChange={(e) => setCustomToken(prev => ({ ...prev, symbol: e.target.value.toUpperCase() }))}
                    className="bg-slate-800 border-slate-600 text-white"
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-slate-400 text-sm">Mint Address</label>
                  <Input
                    placeholder="Token mint address"
                    value={customToken.mint}
                    onChange={(e) => setCustomToken(prev => ({ ...prev, mint: e.target.value }))}
                    className="bg-slate-800 border-slate-600 text-white font-mono text-sm"
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-slate-400 text-sm">Token Name (Optional)</label>
                  <Input
                    placeholder="e.g., Bonk Token"
                    value={customToken.name}
                    onChange={(e) => setCustomToken(prev => ({ ...prev, name: e.target.value }))}
                    className="bg-slate-800 border-slate-600 text-white"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Amount and Settings */}
        <Card className="glass border-slate-700">
          <CardHeader>
            <CardTitle className="text-white flex items-center">
              <span className="mr-2">⚙️</span>
              Scalping Settings
            </CardTitle>
            <CardDescription className="text-slate-400">
              Configure your scalping parameters
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <label className="text-slate-400 text-sm">Amount to Trade (SOL)</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={walletBalance}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="bg-slate-800 border-slate-600 text-white"
                placeholder="0.1"
              />
              <div className="flex justify-between text-xs text-slate-400">
                <span>Min: 0.01 SOL</span>
                <span>Available: {walletBalance?.toFixed(4)} SOL</span>
              </div>
              
              {/* Quick amount buttons */}
              <div className="flex space-x-2 mt-2">
                {[0.1, 0.25, 0.5, 1.0].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setAmount(preset.toString())}
                    disabled={preset > walletBalance}
                    className={`px-3 py-1 rounded text-xs font-medium transition-all ${
                      preset <= walletBalance
                        ? 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {preset} SOL
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 bg-slate-800/50 rounded-lg">
              <h4 className="text-white font-medium mb-2">Risk Management</h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Max Loss Limit:</span>
                  <span className="text-red-400 font-medium">75%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">AI Analysis:</span>
                  <span className="text-green-400 font-medium">Enabled</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Auto Exit:</span>
                  <span className="text-blue-400 font-medium">Yes</span>
                </div>
              </div>
            </div>

            <Button
              onClick={handleSelectCoin}
              disabled={isLoading || (!selectedToken && !useCustomToken) || (!customToken.symbol && useCustomToken)}
              className="w-full bg-gradient-to-r from-green-600 to-blue-600 text-white hover:from-green-700 hover:to-blue-700 btn-glow-green font-medium"
              data-testid="start-scalping-btn"
            >
              {isLoading ? (
                <span className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                  Starting AI Scalping...
                </span>
              ) : (
                <span className="flex items-center">
                  <span className="mr-2">🚀</span>
                  Start AI Scalping
                </span>
              )}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Info Section */}
      <Card className="glass border-slate-700">
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-xl">🤖</span>
              </div>
              <h3 className="text-white font-medium mb-2">AI-Powered</h3>
              <p className="text-slate-400 text-sm">
                Advanced LLM analyzes market sentiment and makes intelligent trading decisions
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-xl">⚡</span>
              </div>
              <h3 className="text-white font-medium mb-2">Fast Execution</h3>
              <p className="text-slate-400 text-sm">
                Lightning-fast trades through Jupiter DEX for optimal price discovery
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-xl">🛡️</span>
              </div>
              <h3 className="text-white font-medium mb-2">Risk Managed</h3>
              <p className="text-slate-400 text-sm">
                Built-in 75% loss limit with AI-driven exit strategies for capital protection
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default CoinSelector;