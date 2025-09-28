import React from 'react';
import { Button } from '@/components/ui/button';

const WalletConnection = ({ wallet, onConnect, onDisconnect, balance }) => {
  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  const formatBalance = (balance) => {
    return balance?.toFixed(4) || '0.0000';
  };

  if (wallet.connected) {
    return (
      <div className="flex items-center space-x-4" data-testid="wallet-connected">
        <div className="glass rounded-lg px-4 py-2">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-gradient-to-r from-green-400 to-blue-500 rounded-full flex items-center justify-center">
              <span className="text-white text-sm font-bold">✓</span>
            </div>
            <div className="text-right">
              <div className="text-white font-medium" data-testid="wallet-address">
                {formatAddress(wallet.publicKey)}
              </div>
              <div className="text-slate-400 text-sm" data-testid="wallet-balance">
                {formatBalance(balance)} SOL
              </div>
            </div>
          </div>
        </div>
        
        <Button
          onClick={onDisconnect}
          variant="outline"
          className="border-slate-600 text-slate-400 hover:text-white hover:border-slate-500"
          data-testid="disconnect-wallet-btn"
        >
          Disconnect
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center space-x-4">
      <Button
        onClick={onConnect}
        className="bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700 btn-glow font-medium"
        data-testid="connect-wallet-btn"
      >
        <span className="mr-2">👛</span>
        Connect Wallet
      </Button>
    </div>
  );
};

export default WalletConnection;