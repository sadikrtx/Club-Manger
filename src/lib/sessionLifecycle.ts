/**
 * Sliding 3-day session lifecycle per account (uid).
 *
 * SECURITY: Stores only timestamps (`lastActiveAt`, `sessionExpiresAt`) in localStorage
 * keyed by `uid`. Never stores passwords, ID tokens, or refresh tokens.
 * Each account's entry is isolated so explicit logout only clears that account.
 */

export const SLIDING_SESSION_DAYS = 3;
export const SLIDING_SESSION_TTL_MS = SLIDING_SESSION_DAYS * 24 * 60 * 60 * 1000;
export const SESSION_TOUCH_THROTTLE_MS = 60 * 1000;

const SESSION_KEY_PREFIX = 'cm_session_v1_';
const SESSION_EXPIRED_NOTICE_KEY = 'cm_session_expired_notice_v1';

export interface AccountSlidingSession {
  uid: string;
  lastActiveAt: number;
  sessionExpiresAt: number;
  updatedAt: number;
}

function sessionStorageKey(uid: string): string {
  return `${SESSION_KEY_PREFIX}${uid}`;
}

export function readAccountSession(uid: string): AccountSlidingSession | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(sessionStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AccountSlidingSession> | null;
    if (
      !parsed ||
      parsed.uid !== uid ||
      typeof parsed.lastActiveAt !== 'number' ||
      typeof parsed.sessionExpiresAt !== 'number' ||
      !Number.isFinite(parsed.lastActiveAt) ||
      !Number.isFinite(parsed.sessionExpiresAt)
    ) {
      return null;
    }
    return {
      uid,
      lastActiveAt: parsed.lastActiveAt,
      sessionExpiresAt: parsed.sessionExpiresAt,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : parsed.lastActiveAt,
    };
  } catch {
    return null;
  }
}

export function writeAccountSession(uid: string, now = Date.now()): AccountSlidingSession {
  const entry: AccountSlidingSession = {
    uid,
    lastActiveAt: now,
    sessionExpiresAt: now + SLIDING_SESSION_TTL_MS,
    updatedAt: now,
  };
  if (!uid || typeof window === 'undefined') return entry;
  try {
    window.localStorage.setItem(sessionStorageKey(uid), JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
  return entry;
}

/**
 * Slides the account's expiry forward to `now + 3 days`.
 * Throttled so frequent route changes/interactions do not thrash localStorage.
 */
export function touchAccountSession(
  uid: string,
  options?: { force?: boolean; now?: number },
): AccountSlidingSession | null {
  if (!uid) return null;
  const now = options?.now ?? Date.now();
  const existing = readAccountSession(uid);
  if (
    existing &&
    !options?.force &&
    now >= existing.lastActiveAt &&
    now - existing.lastActiveAt < SESSION_TOUCH_THROTTLE_MS
  ) {
    return existing;
  }
  return writeAccountSession(uid, now);
}

/**
 * Returns true ONLY if an existing sliding session record for `uid` is present
 * and `now >= sessionExpiresAt`. Missing records (e.g. upgrading users) are NOT
 * treated as expired — callers should initialize them via `writeAccountSession`.
 */
export function isAccountSessionExpired(uid: string, now = Date.now()): boolean {
  const existing = readAccountSession(uid);
  if (!existing) return false;
  return now >= existing.sessionExpiresAt;
}

/**
 * Clears ONLY the specified account's sliding session entry.
 * Other accounts stored under different UIDs remain untouched.
 */
export function clearAccountSession(uid: string | null | undefined): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(sessionStorageKey(uid));
  } catch {
    // ignore storage errors
  }
}

export function setSessionExpiredNotice(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_EXPIRED_NOTICE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function hasSessionExpiredNotice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SESSION_EXPIRED_NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

export function clearSessionExpiredNotice(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY);
  } catch {
    // ignore storage errors
  }
}
