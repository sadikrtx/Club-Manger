/**
 * Lightweight memory + localStorage Stale-While-Revalidate (SWR) cache.
 * Used to render club/member/settings immediately on repeat visits while live
 * Firestore listeners refresh the data in the background.
 */

interface CacheEnvelope<T> {
  v: 1;
  ts: number;
  data: T;
}

const MEMORY_CACHE = new Map<string, CacheEnvelope<unknown>>();
const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const DEFAULT_MAX_BYTES = 260_000; // ~260 KB safety cap per key
const AUTH_HINT_KEY = 'cm_tab_auth_uid_hint';

export function readSwrCache<T>(
  key: string,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
): T | null {
  const now = Date.now();
  const mem = MEMORY_CACHE.get(key) as CacheEnvelope<T> | undefined;
  if (mem) {
    if (now - mem.ts <= maxAgeMs) {
      return mem.data;
    }
    MEMORY_CACHE.delete(key);
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T> | null;
    if (!parsed || parsed.v !== 1 || typeof parsed.ts !== 'number') {
      window.localStorage.removeItem(key);
      return null;
    }
    if (now - parsed.ts > maxAgeMs) {
      window.localStorage.removeItem(key);
      return null;
    }
    MEMORY_CACHE.set(key, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeSwrCache<T>(
  key: string,
  data: T,
  maxBytes = DEFAULT_MAX_BYTES,
): void {
  const envelope: CacheEnvelope<T> = {
    v: 1,
    ts: Date.now(),
    data,
  };
  MEMORY_CACHE.set(key, envelope);
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(envelope);
    if (serialized.length > maxBytes) {
      // Keep in memory for this session without overflowing localStorage quota
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, serialized);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function removeSwrKey(key: string): void {
  MEMORY_CACHE.delete(key);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function removeSwrKeysByPrefix(prefix: string): void {
  for (const k of Array.from(MEMORY_CACHE.keys())) {
    if (k.startsWith(prefix)) MEMORY_CACHE.delete(k);
  }
  if (typeof window === 'undefined') return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) keys.push(k);
    }
    for (const k of keys) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}

export function setAuthSessionHint(uid: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      window.sessionStorage.setItem(AUTH_HINT_KEY, uid);
      window.localStorage.setItem(AUTH_HINT_KEY, uid);
    } else {
      window.sessionStorage.removeItem(AUTH_HINT_KEY);
      window.localStorage.removeItem(AUTH_HINT_KEY);
    }
  } catch {
    // ignore
  }
}

export function hasAuthSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (
      window.localStorage.getItem(AUTH_HINT_KEY) ||
      window.sessionStorage.getItem(AUTH_HINT_KEY)
    ) {
      return true;
    }
    // Check if Firebase persisted a user entry in localStorage or sessionStorage
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('firebase:authUser:')) {
        const val = window.localStorage.getItem(k);
        if (val && val !== 'null') return true;
      }
    }
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith('firebase:authUser:')) {
        const val = window.sessionStorage.getItem(k);
        if (val && val !== 'null') return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}
