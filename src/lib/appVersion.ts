import {registerSW} from 'virtual:pwa-register';

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const CHECK_THROTTLE_MS = 60_000;
const PERIODIC_CHECK_MS = 10 * 60_000;

let initialized = false;
let checkingVersion = false;
let lastCheckedAt = 0;
let swRegistration: ServiceWorkerRegistration | undefined;

async function clearRuntimeCaches(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // ignore cache clear errors
  }
}

async function checkServerVersion(force = false): Promise<void> {
  if (!import.meta.env.PROD || checkingVersion) return;
  const now = Date.now();
  if (!force && now - lastCheckedAt < CHECK_THROTTLE_MS) return;

  checkingVersion = true;
  lastCheckedAt = now;

  try {
    if (swRegistration) {
      void swRegistration.update().catch(() => {});
    }
    const res = await fetch(`/version.json?t=${now}`, {
      cache: 'no-store',
      headers: {'Cache-Control': 'no-cache'},
    });
    if (!res.ok) return;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return;
    const payload = (await res.json()) as {buildId?: unknown};
    if (typeof payload?.buildId !== 'string' || !payload.buildId) return;
    if (payload.buildId !== CURRENT_BUILD_ID) {
      await clearRuntimeCaches();
      // Leave current session uninterrupted; new version applies on next open/refresh
    }
  } catch {
    // ignore transient offline/network errors
  } finally {
    checkingVersion = false;
  }
}

export function initAutoUpdateAndVersionCheck(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  if ('serviceWorker' in navigator) {
    if (!import.meta.env.PROD) {
      // Remove any previously registered dev-mode SW that could serve stale routes
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      void clearRuntimeCaches();
      return;
    }
    try {
      registerSW({
        immediate: true,
        onNeedRefresh() {
          // Quiet background update — applies cleanly on next navigation/open
        },
        onRegisteredSW(_swUrl, registration) {
          swRegistration = registration;
          if (registration) {
            window.setTimeout(() => {
              void registration.update().catch(() => {});
            }, 5000);
          }
        },
      });
    } catch {
      // ignore SW registration failure on unsupported browsers
    }
  }

  window.setTimeout(() => {
    void checkServerVersion(true);
  }, 5000);

  window.addEventListener('focus', () => {
    void checkServerVersion(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkServerVersion(false);
    }
  });

  window.setInterval(() => {
    void checkServerVersion(true);
  }, PERIODIC_CHECK_MS);
}
