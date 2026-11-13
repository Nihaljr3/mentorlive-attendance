import { useEffect, useRef, useState } from 'react';

/**
 * Standard W3C BeforeInstallPromptEvent definition
 */
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PwaInstallState {
  /**
   * Whether the user can be prompted or guided to install the PWA.
   * True if native prompt is available OR if on iOS Safari, AND the app is not already installed and was not recently dismissed.
   */
  canInstall: boolean;
  /**
   * Whether the application is running in installed / standalone mode.
   */
  isInstalled: boolean;
  /**
   * Whether the user is on an iOS device (iPhone/iPad) where manual Add to Home Screen instructions are required.
   */
  isIos: boolean;
  /**
   * Whether the browser fired beforeinstallprompt and is ready for programmatic installation.
   */
  hasNativePrompt: boolean;
  /**
   * Triggers the native browser installation prompt.
   */
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  /**
   * Dismisses the installation banner and sets a 14-day dismissal cooldown.
   */
  dismissInstall: () => void;
}

const PWA_DISMISS_KEY = 'mentorlive_pwa_install_dismissed';
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const isMediaStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches;

  const isIosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const isAndroidTwa =
    typeof document !== 'undefined' &&
    typeof document.referrer === 'string' &&
    document.referrer.includes('android-app://');

  return Boolean(isMediaStandalone || isIosStandalone || isAndroidTwa);
}

function checkIsIos(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  const isAppleMobile = /iPhone|iPad|iPod/.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleMobile || isIpadOs;
}

function isDismissedRecently(): boolean {
  try {
    const raw = window.localStorage.getItem(PWA_DISMISS_KEY);
    if (!raw) return false;
    const timestamp = parseInt(raw, 10);
    if (isNaN(timestamp)) return false;
    return Date.now() - timestamp < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function recordDismissal(): void {
  try {
    window.localStorage.setItem(PWA_DISMISS_KEY, Date.now().toString());
  } catch {
    // Ignore storage quota/access errors
  }
}

/**
 * Reusable hook to manage Progressive Web App installation across Android, Desktop, and iOS.
 */
export function usePwaInstall(): PwaInstallState {
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [isIos] = useState<boolean>(() => checkIsIos());
  const [hasNativePrompt, setHasNativePrompt] = useState<boolean>(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(() => isDismissedRecently());
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    // If already installed, nothing to listen for
    if (checkIsStandalone()) {
      return;
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      // Prevent automatic browser mini-infobar on Android Chrome
      event.preventDefault();
      deferredPromptRef.current = event as BeforeInstallPromptEvent;
      setHasNativePrompt(true);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      deferredPromptRef.current = null;
      setHasNativePrompt(false);
      try {
        window.localStorage.removeItem(PWA_DISMISS_KEY);
      } catch {
        // Ignore storage errors
      }
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        deferredPromptRef.current = null;
        setHasNativePrompt(false);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener('change', handleDisplayModeChange);
    };
  }, []);

  const dismissInstall = () => {
    recordDismissal();
    setIsDismissed(true);
  };

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = deferredPromptRef.current;
    if (!promptEvent) {
      return 'unavailable';
    }

    try {
      await promptEvent.prompt();
      const choiceResult = await promptEvent.userChoice;

      if (choiceResult.outcome === 'accepted') {
        setIsInstalled(true);
        deferredPromptRef.current = null;
        setHasNativePrompt(false);
        try {
          window.localStorage.removeItem(PWA_DISMISS_KEY);
        } catch {
          // Ignore
        }
        return 'accepted';
      } else {
        dismissInstall();
        return 'dismissed';
      }
    } catch {
      return 'unavailable';
    }
  };

  // User can install if not already installed, not dismissed recently, and
  // either has native prompt (Android/Desktop) or is on iOS Safari.
  const canInstall = !isInstalled && !isDismissed && (hasNativePrompt || isIos);

  return {
    canInstall,
    isInstalled,
    isIos,
    hasNativePrompt,
    promptInstall,
    dismissInstall,
  };
}
