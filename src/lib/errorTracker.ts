export interface GroupedErrorEntry {
  key: string;
  message: string;
  page: string;
  count: number;
  lastAtIso: string;
  source: 'client' | 'server';
}

const STORAGE_KEY = 'cm_grouped_errors_v1';
const MAX_ENTRIES = 50;

let initialized = false;
let entries: GroupedErrorEntry[] = [];
const listeners = new Set<() => void>();
let lastServerPushAt = 0;

function loadInitial(): GroupedErrorEntry[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GroupedErrorEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_ENTRIES) : [];
  } catch {
    return [];
  }
}

function persistEntries(): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // ignore quota errors
  }
}

function sanitizeErrorMessage(raw: unknown): string {
  const str =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
        ? raw
        : raw && typeof raw === 'object' && 'message' in raw
          ? String((raw as {message?: unknown}).message || '')
          : String(raw || '');
  // Strip any stack-like lines or noisy URLs/tokens
  const firstLine = str.split(/\r?\n/)[0] || '';
  return firstLine
    .replace(/\s+at\s+https?:\/\/\S+/gi, '')
    .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer ***')
    .trim()
    .slice(0, 180);
}

function isIgnorableNoise(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    !message ||
    lower.includes('resizeobserver loop') ||
    lower.includes('websocket') ||
    lower.includes('vite') ||
    lower.includes('script error')
  );
}

function notify(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber failure
    }
  });
}

export function recordPlatformError(rawMessage: unknown, pageOverride?: string): void {
  if (typeof window === 'undefined') return;
  const message = sanitizeErrorMessage(rawMessage);
  if (isIgnorableNoise(message)) return;
  const page = (pageOverride || window.location.pathname || '/').slice(0, 90);
  const key = `${page}::${message}`;
  const nowIso = new Date().toISOString();

  const idx = entries.findIndex((e) => e.key === key);
  if (idx >= 0) {
    const existing = entries[idx];
    const updated: GroupedErrorEntry = {
      ...existing,
      count: existing.count + 1,
      lastAtIso: nowIso,
    };
    entries = [updated, ...entries.filter((_, i) => i !== idx)].slice(0, MAX_ENTRIES);
  } else {
    entries = [
      {key, message, page, count: 1, lastAtIso: nowIso, source: 'client' as const},
      ...entries,
    ].slice(0, MAX_ENTRIES);
  }
  persistEntries();
  notify();

  // Lightweight fire-and-forget report to server buffer (throttled)
  const now = Date.now();
  if (now - lastServerPushAt > 4000) {
    lastServerPushAt = now;
    void fetch('/api/platform/errors', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({message, page}),
    }).catch(() => {});
  }
}

export function getGroupedClientErrors(): GroupedErrorEntry[] {
  if (entries.length === 0 && typeof window !== 'undefined') {
    entries = loadInitial();
  }
  return entries;
}

export function clearGroupedClientErrors(): void {
  entries = [];
  persistEntries();
  notify();
}

export function subscribeClientErrors(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function initErrorTracker(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;
  entries = loadInitial();

  window.addEventListener('error', (event) => {
    recordPlatformError(event.error || event.message || 'অজানা ক্লায়েন্ট ত্রুটি');
  });

  window.addEventListener('unhandledrejection', (event) => {
    recordPlatformError(event.reason || 'অসম্পূর্ণ প্রতিশ্রুতি ত্রুটি');
  });
}
