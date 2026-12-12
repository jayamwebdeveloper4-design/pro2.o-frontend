import React from 'react';
import { useNetworkSync } from '../hooks/useNetworkSync';

export default function NetworkStatusBanner() {
  const { isOnline, pendingCount, isSyncing, triggerSync } = useNetworkSync();

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      className={`w-full py-2 px-4 text-xs font-semibold flex items-center justify-between transition-all duration-300 z-50 ${
        !isOnline ? 'bg-amber-600 text-white shadow-md' : 'bg-emerald-600 text-white shadow-md'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <span
          className={`w-2.5 h-2.5 rounded-full ${
            !isOnline ? 'bg-amber-200 animate-ping' : 'bg-emerald-200'
          }`}
        />
        <span>
          {!isOnline
            ? `Offline Mode — ${pendingCount} attendance record(s) stored locally`
            : `Back Online — ${
                isSyncing
                  ? 'Syncing offline records with server...'
                  : `${pendingCount} record(s) ready to sync`
              }`}
        </span>
      </div>
      {isOnline && pendingCount > 0 && (
        <button
          onClick={triggerSync}
          disabled={isSyncing}
          className="bg-white/20 hover:bg-white/30 px-3 py-1 rounded text-white text-xs font-bold transition-colors cursor-pointer"
        >
          {isSyncing ? 'Syncing...' : 'Sync Now'}
        </button>
      )}
    </div>
  );
}
