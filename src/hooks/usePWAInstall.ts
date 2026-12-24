import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALLED_STORAGE_KEY = 'movie_star_pwa_installed';

export function usePWAInstall(isAdminAllowed: boolean, onInstalled?: () => void) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const remembered = window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
    return standalone || remembered;
  });
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      if (standalone) {
        window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
        setIsInstalled(true);
      }
    };
    checkStandalone();

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      // Always suppress default browser mini-infobar so normal users are never prompted
      e.preventDefault();
      if (window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1') return;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      setIsInstalled(true);
      setDeferredPrompt(null);
      if (isAdminAllowed) {
        onInstalled?.();
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [isAdminAllowed, onInstalled]);

  const install = async (): Promise<boolean> => {
    if (!isAdminAllowed || !deferredPrompt || isInstalled) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      setIsInstalled(true);
      setDeferredPrompt(null);
      onInstalled?.();
      return true;
    }
    return false;
  };

  const markManualInstall = () => {
    if (!isAdminAllowed) return;
    window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    setIsInstalled(true);
    setDeferredPrompt(null);
    onInstalled?.();
  };

  return {
    isInstallable: isAdminAllowed && !!deferredPrompt && !isInstalled,
    isInstalled,
    isIOS,
    install,
    markManualInstall,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
