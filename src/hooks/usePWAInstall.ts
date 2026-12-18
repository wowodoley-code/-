import { useEffect, useState } from 'react';
import { getWebUserId, recordAppInstallationLocally, getAppFirstLaunchDate } from '../data/plansData';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window !== 'undefined' && (window as any).__deferredPWAInstallPrompt) {
      return (window as any).__deferredPWAInstallPrompt;
    }
    return null;
  });
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Detect iframe environment
    const inIframe = typeof window !== 'undefined' && (window.self !== window.top || window.parent !== window);
    setIsInIframe(inIframe);

    // Check pre-stashed prompt from window
    if (typeof window !== 'undefined' && (window as any).__deferredPWAInstallPrompt) {
      setDeferredPrompt((window as any).__deferredPWAInstallPrompt);
    }

    // Detect standalone mode (already installed or launched from home screen / TWA)
    const checkStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://') ||
      window.location.search.includes('source=pwa') ||
      window.location.search.includes('installed=true');

    setIsStandalone(checkStandalone);
    setIsInstalled(checkStandalone);

    // Detect devices
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent) && !(window as any).MSStream;
    const isAndroidDevice = /android/.test(userAgent);
    const isDesktopDevice = !isIOSDevice && !isAndroidDevice && !/mobile|tablet/.test(userAgent);

    setIsIOS(isIOSDevice);
    setIsAndroid(isAndroidDevice);
    setIsDesktop(isDesktopDevice);

    const trackInstallation = (source: string = 'pwa') => {
      try {
        const uId = getWebUserId();
        const installedAtIso = recordAppInstallationLocally();
        const firstSeenIso = getAppFirstLaunchDate();
        fetch('/api/users/track-install', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: uId,
            installSource: source,
            isStandalone: true,
            platform: 'web',
            installedAt: installedAtIso,
            firstSeenIso,
            deviceInfo: navigator.userAgent
          })
        })
          .then((res) => res.json())
          .then((data) => {
            if (data?.userId && typeof localStorage !== 'undefined') {
              try {
                localStorage.setItem('diaba_web_user_id', data.userId);
              } catch {}
            }
          })
          .catch(() => null);
        window.dispatchEvent(new CustomEvent('diaba-pwa-installed', { detail: { source } }));
      } catch (e) {
        // ignore
      }
    };

    if (checkStandalone) {
      trackInstallation('standalone');
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      (window as any).__deferredPWAInstallPrompt = e;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleCustomPrompt = (e: any) => {
      if (e.detail) {
        setDeferredPrompt(e.detail as BeforeInstallPromptEvent);
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      if (typeof window !== 'undefined') {
        (window as any).__deferredPWAInstallPrompt = null;
      }
      trackInstallation('pwa');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa-prompt-available', handleCustomPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('pwa-installed-event', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-prompt-available', handleCustomPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-installed-event', handleAppInstalled);
    };
  }, []);

  const installPWA = async (): Promise<boolean> => {
    const promptEvent = deferredPrompt || (typeof window !== 'undefined' ? (window as any).__deferredPWAInstallPrompt : null);
    if (!promptEvent) {
      return false;
    }
    try {
      await promptEvent.prompt();
      const choiceResult = await promptEvent.userChoice;
      if (choiceResult && choiceResult.outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        if (typeof window !== 'undefined') {
          (window as any).__deferredPWAInstallPrompt = null;
        }
        try {
          const uId = getWebUserId();
          const installedAtIso = recordAppInstallationLocally();
          const firstSeenIso = getAppFirstLaunchDate();
          fetch('/api/users/track-install', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: uId,
              installSource: 'pwa_prompt',
              isStandalone: true,
              platform: 'web',
              installedAt: installedAtIso,
              firstSeenIso,
              deviceInfo: navigator.userAgent
            })
          }).catch(() => null);
        } catch {}
        return true;
      }
    } catch (err) {
      console.warn('[PWA] Prompt error:', err);
    }
    return false;
  };

  return {
    canPromptDirectly: !!deferredPrompt || (typeof window !== 'undefined' && !!(window as any).__deferredPWAInstallPrompt),
    isInstallable: true,
    isInstalled,
    isStandalone,
    isIOS,
    isAndroid,
    isDesktop,
    isInIframe,
    installPWA,
  };
}
