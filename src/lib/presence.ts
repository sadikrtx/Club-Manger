import type { Timestamp } from 'firebase/firestore';
import { toBanglaDigits } from './format';

/** Maximum interval between active-tab heartbeats (60s). */
export const PRESENCE_HEARTBEAT_MS = 60_000;

/** Minimum gap between visibility-triggered writes to avoid rapid-tab spam. */
export const PRESENCE_VISIBILITY_DEBOUNCE_MS = 15_000;

/** Presence is considered offline if no heartbeat arrived within ~2 min. */
export const PRESENCE_STALE_MS = 135_000;

/** Local UI clock tick interval for stale transition & relative labels. */
export const PRESENCE_TICK_MS = 30_000;

export interface PresenceRecord {
  uid: string;
  online: boolean;
  hidden: boolean;
  memberId: string;
  lastActiveAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MemberPresenceInfo {
  online: boolean;
  hidden: boolean;
  lastActiveMs: number | null;
  lastActiveLabel: string;
}

export function timestampToMs(ts?: Timestamp | null): number | null {
  if (!ts) return null;
  try {
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    if (typeof (ts as unknown as { seconds?: number }).seconds === 'number') {
      return (ts as unknown as { seconds: number }).seconds * 1000;
    }
  } catch {
    return null;
  }
  return null;
}

export function isPresenceRecordOnline(
  record: PresenceRecord | null | undefined,
  nowMs: number,
): boolean {
  if (!record || record.hidden || !record.online) return false;
  const lastMs = timestampToMs(record.lastActiveAt) ?? timestampToMs(record.updatedAt);
  // If serverTimestamp hasn't resolved locally yet on an immediate write, treat as online
  if (lastMs === null) return true;
  return nowMs - lastMs <= PRESENCE_STALE_MS;
}

export function formatLastActiveBn(lastMs: number | null, nowMs: number): string {
  if (lastMs === null) return '';
  const diff = Math.max(0, nowMs - lastMs);
  if (diff < 60_000) return 'এইমাত্র';
  if (diff < 3_600_000) {
    const mins = Math.max(1, Math.floor(diff / 60_000));
    return `${toBanglaDigits(mins)} মিনিট আগে`;
  }
  if (diff < 86_400_000) {
    const hours = Math.max(1, Math.floor(diff / 3_600_000));
    return `${toBanglaDigits(hours)} ঘণ্টা আগে`;
  }
  if (diff < 604_800_000) {
    const days = Math.max(1, Math.floor(diff / 86_400_000));
    return `${toBanglaDigits(days)} দিন আগে`;
  }
  try {
    return new Date(lastMs).toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export function resolveMemberPresence(
  record: PresenceRecord | null | undefined,
  nowMs: number,
): MemberPresenceInfo {
  if (!record || record.hidden) {
    return {
      online: false,
      hidden: Boolean(record?.hidden),
      lastActiveMs: null,
      lastActiveLabel: '',
    };
  }
  const online = isPresenceRecordOnline(record, nowMs);
  const lastActiveMs = timestampToMs(record.lastActiveAt) ?? timestampToMs(record.updatedAt);
  return {
    online,
    hidden: false,
    lastActiveMs,
    lastActiveLabel: online ? '' : formatLastActiveBn(lastActiveMs, nowMs),
  };
}

// Module-level logout hook so AuthContext.logout() can mark offline before signOut without circular imports.
type OfflineHandler = () => Promise<void>;
let activeOfflineHandler: OfflineHandler | null = null;

export function registerPresenceOfflineHandler(handler: OfflineHandler | null): void {
  activeOfflineHandler = handler;
}

export async function runPresenceOfflineBeforeLogout(): Promise<void> {
  if (!activeOfflineHandler) return;
  try {
    await Promise.race([
      activeOfflineHandler(),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
    ]);
  } catch {
    // Never block logout on transient network errors
  }
}
