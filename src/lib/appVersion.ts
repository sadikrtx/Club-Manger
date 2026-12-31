import {registerSW} from 'virtual:pwa-register';

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const CHECK_THROTTLE_MS = 60_000;
const PERIODIC_CHECK_MS = 10 * 60_000;

let initialized = false;
let checkingVersion = false;
let lastCheckedAt = 0;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | undefined;
let updateAvailable = false;
let versionMismatch = false;
let updateDismissed = false;

const updateListeners = new Set<() => void>();

function notifyUpdateListeners(): void {
  for (const listener of updateListeners) {
    listener();
  }
}

function markUpdateAvailable(fromVersionCheck = false): void {
  if (fromVersionCheck) versionMismatch = true;
  if (updateAvailable) return;
  updateAvailable = true;
  updateDismissed = false;
  notifyUpdateListeners();
}

export function subscribeAppUpdate(listener: () => void): () => void {
  updateListeners.add(listener);
  return () => {
    updateListeners.delete(listener);
  };
}

export function getAppUpdateSnapshot(): {available: boolean; dismissed: boolean} {
  return {available: updateAvailable, dismissed: updateDismissed};
}

export function dismissAppUpdate(): void {
  updateDismissed = true;
  notifyUpdateListeners();
}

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

export async function applyAppUpdate(): Promise<void> {
  try {
    if (updateSWFn && !versionMismatch) {
      await updateSWFn(true);
      return;
    }
    if (updateSWFn) {
      await updateSWFn(false);
    }
    await clearRuntimeCaches();
  } catch {
    // fall through to reload
  }
  window.location.reload();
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
      markUpdateAvailable(true);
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
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      void clearRuntimeCaches();
      return;
    }
    try {
      updateSWFn = registerSW({
        immediate: true,
        onNeedRefresh() {
          markUpdateAvailable(false);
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
