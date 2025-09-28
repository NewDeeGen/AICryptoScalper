import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle, TrendingUp, TrendingDown, Clock, Target, Brain } from 'lucide-react';

const TradingDashboard = ({ activePositions, onClosePosition, isLoading, walletBalance }) => {
  const [selectedPosition, setSelectedPosition] = useState(null);

  const formatTime = (timestamp) => {
    return new Date(timestamp).toLocaleString();
  };

  const formatPercent = (percent) => {
    const sign = percent >= 0 ? '+' : '';
    return `${sign}${percent?.toFixed(2)}%`;
  };

  const formatPrice = (price) => {
    if (price > 1) {
      return `$${price.toFixed(4)}`;
    }
    return `$${price.toFixed(8)}`;
  };

  const getPnLColor = (pnl) => {
    if (pnl > 0) return 'text-green-400';
    if (pnl < 0) return 'text-red-400';
    return 'text-slate-400';
  };

  const getPnLBadgeColor = (pnl) => {
    if (pnl > 0) return 'pnl-positive';
    if (pnl < 0) return 'pnl-negative';
    return 'pnl-neutral';
  };

  const calculateTotalPnL = () => {
    return activePositions.reduce((total, pos) => total + (pos.pnl_percent || 0), 0);
  };

  const getLossLimitProgress = (pnl) => {
    // Progress towards 75% loss limit
    const progress = Math.abs(pnl) / 75 * 100;
    return Math.min(progress, 100);
  };

  if (activePositions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="text-center py-12">
          <div className="w-20 h-20 bg-gradient-to-r from-slate-700 to-slate-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <span className="text-3xl">📊</span>
          </div>
          <h2 className="text-2xl font-bold text-white mb-4">No Active Positions</h2>
          <p className="text-slate-400 mb-8">
            Start AI scalping by selecting a token from the Coin Selector tab
          </p>
        </div>
        
        {/* Dashboard Stats - Empty State */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card className="glass border-slate-700">
            <CardContent className="p-6">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-slate-700 rounded-lg flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <div className="text-slate-400 text-sm">Active Positions</div>
                  <div className="text-white text-xl font-bold">0</div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="glass border-slate-700">
            <CardContent className="p-6">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-slate-700 rounded-lg flex items-center justify-center">
                  <Target className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <div className="text-slate-400 text-sm">Total P&L</div>
                  <div className="text-white text-xl font-bold">$0.00</div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="glass border-slate-700">
            <CardContent className="p-6">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-slate-700 rounded-lg flex items-center justify-center">
                  <Brain className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <div className="text-slate-400 text-sm">AI Status</div>
                  <div className="text-white text-xl font-bold">Idle</div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="glass border-slate-700">
            <CardContent className="p-6">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-slate-700 rounded-lg flex items-center justify-center">
                  <Clock className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <div className="text-slate-400 text-sm">Uptime</div>
                  <div className="text-white text-xl font-bold">0h 0m</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Trading Dashboard</h2>
          <p className="text-slate-400">
            Monitor your active AI scalping positions in real-time
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
          <span className="text-green-400 text-sm font-medium">Live Monitoring</span>
        </div>
      </div>

      {/* Dashboard Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="text-slate-400 text-sm">Active Positions</div>
                <div className="text-white text-xl font-bold">{activePositions.length}</div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                calculateTotalPnL() >= 0 ? 'bg-green-600' : 'bg-red-600'
              }`}>
                {calculateTotalPnL() >= 0 ? (
                  <TrendingUp className="w-5 h-5 text-white" />
                ) : (
                  <TrendingDown className="w-5 h-5 text-white" />
                )}
              </div>
              <div>
                <div className="text-slate-400 text-sm">Total P&L</div>
                <div className={`text-xl font-bold ${getPnLColor(calculateTotalPnL())}`}>
                  {formatPercent(calculateTotalPnL())}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="text-slate-400 text-sm">AI Status</div>
                <div className="text-green-400 text-xl font-bold">Active</div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-orange-600 rounded-lg flex items-center justify-center">
                <Clock className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="text-slate-400 text-sm">SOL Balance</div>
                <div className="text-white text-xl font-bold">
                  {walletBalance?.toFixed(3)} SOL
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Positions */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-white mb-4">Active Positions</h3>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {activePositions.map((position, index) => (
            <Card key={position.id} className="position-card border-slate-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center">
                      <span className="text-white font-bold text-sm">
                        {position.token_symbol?.substring(0, 2) || 'TK'}
                      </span>
                    </div>
                    <div>
                      <CardTitle className="text-white text-lg">
                        {position.token_symbol || 'Unknown Token'}
                      </CardTitle>
                      <CardDescription className="text-slate-400">
                        SOL → {position.token_symbol}
                      </CardDescription>
                    </div>
                  </div>
                  
                  <Badge className={`${getPnLBadgeColor(position.pnl_percent)} font-medium`}>
                    {formatPercent(position.pnl_percent || 0)}
                  </Badge>
                </div>
              </CardHeader>
              
              <CardContent className="space-y-4">
                {/* Position Details */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-slate-400 text-sm">Entry Price</div>
                    <div className="text-white font-medium">
                      {formatPrice(position.entry_price || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-sm">Current Price</div>
                    <div className="text-white font-medium">
                      {formatPrice(position.current_price || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-sm">Amount</div>
                    <div className="text-white font-medium">
                      {position.amount} SOL
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-sm">Duration</div>
                    <div className="text-white font-medium">
                      {Math.floor((new Date() - new Date(position.created_at)) / (1000 * 60))}m
                    </div>
                  </div>
                </div>

                {/* Loss Limit Progress */}
                {position.pnl_percent < 0 && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">Loss Limit Progress</span>
                      <span className="text-red-400">
                        {Math.abs(position.pnl_percent || 0).toFixed(1)}% / 75%
                      </span>
                    </div>
                    <Progress 
                      value={getLossLimitProgress(position.pnl_percent || 0)} 
                      className="h-2"
                    />
                    {getLossLimitProgress(position.pnl_percent || 0) > 80 && (
                      <div className="flex items-center text-red-400 text-sm">
                        <AlertTriangle className="w-4 h-4 mr-1" />
                        <span>Approaching loss limit</span>
                      </div>
                    )}
                  </div>
                )}

                {/* AI Analysis */}
                {position.ai_analysis && (
                  <div className="p-3 bg-slate-800/50 rounded-lg">
                    <div className="flex items-center text-purple-400 text-sm font-medium mb-1">
                      <Brain className="w-4 h-4 mr-1" />
                      Latest AI Analysis
                    </div>
                    <div className="text-slate-300 text-sm">
                      {position.ai_analysis.substring(0, 120)}...
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex space-x-3 pt-2">
                  <Button
                    onClick={() => onClosePosition(position.id)}
                    disabled={isLoading}
                    variant="destructive"
                    size="sm"
                    className="flex-1 bg-red-600 hover:bg-red-700 btn-glow-red"
                    data-testid={`close-position-${position.id}`}
                  >
                    {isLoading ? 'Closing...' : 'Close Position'}
                  </Button>
                  
                  <Button
                    onClick={() => setSelectedPosition(position)}
                    variant="outline"
                    size="sm"
                    className="border-slate-600 text-slate-400 hover:text-white hover:border-slate-500"
                  >
                    Details
                  </Button>
                </div>
                
                <div className="text-xs text-slate-500">
                  Started: {formatTime(position.created_at)}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default TradingDashboard;