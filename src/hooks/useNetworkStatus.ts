import { useEffect, useState } from 'react';

export interface NetworkStatus {
  isOnline: boolean;
  wasOffline: boolean;
  reconnected: boolean;
}

/**
 * Custom React hook tracking network connectivity status.
 * Listens to window 'online' and 'offline' events with proper cleanup,
 * provides 'wasOffline' and 'reconnected' flags for reconnection feedback,
 * and handles edge cases such as tab visibility changes on mobile devices.
 */
export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;
  });

  const [wasOffline, setWasOffline] = useState<boolean>(false);
  const [reconnected, setReconnected] = useState<boolean>(false);

  useEffect(() => {
    let dismissTimer: ReturnType<typeof setTimeout> | undefined;

    const handleOnline = () => {
      setIsOnline(true);
      setWasOffline((prevWasOffline) => {
        if (prevWasOffline) {
          setReconnected(true);
          if (dismissTimer) clearTimeout(dismissTimer);
          dismissTimer = setTimeout(() => {
            setReconnected(false);
            setWasOffline(false);
          }, 4000);
        }
        return prevWasOffline;
      });
    };

    const handleOffline = () => {
      if (dismissTimer) clearTimeout(dismissTimer);
      setReconnected(false);
      setIsOnline(false);
      setWasOffline(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const currentOnline =
          typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
            ? navigator.onLine
            : true;

        if (!currentOnline) {
          handleOffline();
        } else if (currentOnline && wasOffline) {
          handleOnline();
        }
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (dismissTimer) clearTimeout(dismissTimer);
    };
  }, [wasOffline]);

  return { isOnline, wasOffline, reconnected };
}

