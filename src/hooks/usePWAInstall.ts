import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

const DISMISS_STORAGE_KEY = 'cm_pwa_banner_dismissed_until';
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

let listenersInitialized = false;
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedInstalled = false;
let sharedStandalone = false;
let sharedIOS = false;
let sharedDismissed = false;

const subscribers = new Set<() => void>();

function notify(): void {
  for (const fn of subscribers) {
    fn();
  }
}

function readStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function readIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isTouchMac =
    /Macintosh/.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  return (
    (/iPad|iPhone|iPod/.test(ua) || isTouchMac) &&
    !(window as unknown as { MSStream?: unknown }).MSStream
  );
}

function readDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = Number(window.localStorage.getItem(DISMISS_STORAGE_KEY) || '0');
    return Number.isFinite(raw) && raw > Date.now();
  } catch {
    return false;
  }
}

function ensureGlobalListeners(): void {
  if (typeof window === 'undefined' || listenersInitialized) return;
  listenersInitialized = true;

  sharedStandalone = readStandalone();
  sharedInstalled = sharedStandalone;
  sharedIOS = readIOS();
  sharedDismissed = readDismissed();

  const onBeforeInstall = (event: BeforeInstallPromptEvent) => {
    event.preventDefault();
    sharedDeferredPrompt = event;
    notify();
  };

  const onAppInstalled = () => {
    sharedDeferredPrompt = null;
    sharedInstalled = true;
    sharedStandalone = true;
    notify();
  };

  window.addEventListener('beforeinstallprompt', onBeforeInstall);
  window.addEventListener('appinstalled', onAppInstalled);

  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        sharedStandalone = true;
        sharedInstalled = true;
        sharedDeferredPrompt = null;
        notify();
      }
    };
    mq.addEventListener('change', onDisplayModeChange);
  } catch {
    // older browser fallback
  }
}

// Capture beforeinstallprompt immediately at module load so early events are never missed.
if (typeof window !== 'undefined') {
  ensureGlobalListeners();
}

export function usePWAInstall() {
  ensureGlobalListeners();
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    ensureGlobalListeners();
    const bump = () => forceUpdate((n) => n + 1);
    subscribers.add(bump);
    // Re-check standalone & dismiss state on mount
    const nextStandalone = readStandalone();
    const nextDismissed = readDismissed();
    if (nextStandalone !== sharedStandalone || nextDismissed !== sharedDismissed) {
      sharedStandalone = nextStandalone;
      if (nextStandalone) sharedInstalled = true;
      sharedDismissed = nextDismissed;
      bump();
    }
    return () => {
      subscribers.delete(bump);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = sharedDeferredPrompt;
    if (!promptEvent) return 'unavailable';
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      sharedDeferredPrompt = null;
      if (outcome === 'accepted') {
        sharedInstalled = true;
      }
      notify();
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  const dismissBanner = useCallback(() => {
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now() + DISMISS_DURATION_MS));
    } catch {
      // ignore storage errors
    }
    sharedDismissed = true;
    notify();
  }, []);

  return {
    canInstallPrompt: Boolean(sharedDeferredPrompt),
    isInstalled: sharedInstalled,
    isStandalone: sharedStandalone,
    isIOS: sharedIOS,
    isBannerDismissed: sharedDismissed,
    promptInstall,
    dismissBanner,
  };
}
