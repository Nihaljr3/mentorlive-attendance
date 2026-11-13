import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';

interface OfflineBannerProps {
  isOnline: boolean;
  reconnected: boolean;
}

/**
 * Global network connectivity banner conforming to Mentor Live brand guidelines.
 * Displays "You are offline. Reconnecting..." during disconnections and
 * "Connection restored." upon recovery with automatic dismissal.
 */
export const OfflineBanner: React.FC<OfflineBannerProps> = ({ isOnline, reconnected }) => {
  // If online and not in a post-reconnection state, hide the banner
  if (isOnline && !reconnected) {
    return null;
  }

  const isOffline = !isOnline;

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label={isOffline ? 'Network offline notification' : 'Network restored notification'}
      className={`sticky top-0 z-[100] w-full px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top,0px))] shadow-md transition-all duration-300 ${
        isOffline
          ? 'bg-[#291448] border-b border-[#54258B] text-white'
          : 'bg-[#291448] border-b border-emerald-500/50 text-emerald-300'
      }`}
      style={{ fontFamily: "'Poppins', sans-serif" }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2.5 text-xs sm:text-sm font-medium">
        {isOffline ? (
          <>
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF6B62] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF6B62]" />
            </span>
            <WifiOff className="h-4 w-4 shrink-0 text-[#FF6B62]" aria-hidden="true" />
            <span className="tracking-wide">You are offline. Reconnecting...</span>
          </>
        ) : (
          <>
            <Wifi className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span className="tracking-wide text-white">Connection restored.</span>
          </>
        )}
      </div>
    </aside>
  );
};

