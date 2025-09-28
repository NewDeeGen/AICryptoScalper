import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Clock, Target } from 'lucide-react';

const PositionHistory = ({ positions, isLoading }) => {
  const formatTime = (timestamp) => {
    return new Date(timestamp).toLocaleString();
  };

  const formatDuration = (startTime, endTime) => {
    const duration = new Date(endTime) - new Date(startTime);
    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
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

  const calculateStats = () => {
    if (positions.length === 0) {
      return {
        totalPnL: 0,
        winRate: 0,
        avgDuration: 0,
        totalTrades: 0
      };
    }

    const totalPnL = positions.reduce((sum, pos) => sum + (pos.pnl_percent || 0), 0);
    const winners = positions.filter(pos => (pos.pnl_percent || 0) > 0).length;
    const winRate = (winners / positions.length) * 100;
    
    const totalDurationMs = positions.reduce((sum, pos) => {
      return sum + (new Date(pos.updated_at) - new Date(pos.created_at));
    }, 0);
    const avgDuration = totalDurationMs / positions.length / (1000 * 60); // in minutes

    return {
      totalPnL,
      winRate,
      avgDuration,
      totalTrades: positions.length
    };
  };

  const stats = calculateStats();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="glass border-slate-700">
              <CardContent className="p-6">
                <div className="skeleton h-16 rounded"></div>
              </CardContent>
            </Card>
          ))}
        </div>
        
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="glass border-slate-700">
              <CardContent className="p-6">
                <div className="skeleton h-32 rounded"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (positions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="text-center py-12">
          <div className="w-20 h-20 bg-gradient-to-r from-slate-700 to-slate-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <span className="text-3xl">📈</span>
          </div>
          <h2 className="text-2xl font-bold text-white mb-4">No Trading History</h2>
          <p className="text-slate-400">
            Your closed positions will appear here once you start trading
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white mb-2">Position History</h2>
        <p className="text-slate-400">
          Review your past scalping trades and analyze performance
        </p>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                stats.totalPnL >= 0 ? 'bg-green-600' : 'bg-red-600'
              }`}>
                {stats.totalPnL >= 0 ? (
                  <TrendingUp className="w-5 h-5 text-white" />
                ) : (
                  <TrendingDown className="w-5 h-5 text-white" />
                )}
              </div>
              <div>
                <div className="text-slate-400 text-sm">Total P&L</div>
                <div className={`text-xl font-bold ${getPnLColor(stats.totalPnL)}`}>
                  {formatPercent(stats.totalPnL)}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                <Target className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="text-slate-400 text-sm">Win Rate</div>
                <div className="text-white text-xl font-bold">
                  {stats.winRate.toFixed(1)}%
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center">
                <Clock className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="text-slate-400 text-sm">Avg Duration</div>
                <div className="text-white text-xl font-bold">
                  {Math.floor(stats.avgDuration)}m
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="glass border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-orange-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">#</span>
              </div>
              <div>
                <div className="text-slate-400 text-sm">Total Trades</div>
                <div className="text-white text-xl font-bold">
                  {stats.totalTrades}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Position History List */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-white">Recent Trades</h3>
        
        <div className="space-y-4">
          {positions.map((position, index) => (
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
                  
                  <div className="flex items-center space-x-3">
                    <Badge className={`${getPnLBadgeColor(position.pnl_percent)} font-medium`}>
                      {formatPercent(position.pnl_percent || 0)}
                    </Badge>
                    <Badge variant="outline" className="border-slate-600 text-slate-400">
                      Closed
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <div className="text-slate-400 text-sm">Entry Price</div>
                    <div className="text-white font-medium">
                      {formatPrice(position.entry_price || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-sm">Exit Price</div>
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
                      {formatDuration(position.created_at, position.updated_at)}
                    </div>
                  </div>
                </div>
                
                <div className="mt-4 pt-4 border-t border-slate-700">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Started: {formatTime(position.created_at)}
                    </span>
                    <span>
                      Closed: {formatTime(position.updated_at)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PositionHistory;