/**
 * Per-tab isolated session metadata & non-sensitive saved-accounts list
 * for safe multi-account use across separate browser tabs.
 *
 * SECURITY: Never store passwords, ID tokens, or refresh tokens here.
 * Firebase Auth persists credentials via `browserLocalPersistence`, while per-uid
 * sliding session timestamps live under isolated keys (`cm_session_v1_<uid>`).
 */

const TAB_ID_KEY = 'cm_tab_session_id';
const TAB_ACTIVE_ACCOUNT_KEY = 'cm_tab_active_account';
const SAVED_ACCOUNTS_KEY = 'cm_saved_accounts_v1';
const MAX_SAVED_ACCOUNTS = 6;

export interface SavedAccountSummary {
  uid: string;
  email: string;
  name: string;
  roleLabel?: string;
  clubName?: string;
  lastUsedAt: number;
}

export function getTabSessionId(): string {
  try {
    let existing = sessionStorage.getItem(TAB_ID_KEY);
    if (!existing) {
      const rand = Math.random().toString(36).slice(2, 10);
      existing = `tab_${Date.now().toString(36)}_${rand}`;
      sessionStorage.setItem(TAB_ID_KEY, existing);
    }
    return existing;
  } catch {
    return 'tab_mem';
  }
}

export function setActiveTabAccount(account: SavedAccountSummary | null): void {
  try {
    if (!account) {
      sessionStorage.removeItem(TAB_ACTIVE_ACCOUNT_KEY);
      return;
    }
    sessionStorage.setItem(TAB_ACTIVE_ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // ignore storage errors
  }
}

export function getActiveTabAccount(): SavedAccountSummary | null {
  try {
    const raw = sessionStorage.getItem(TAB_ACTIVE_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAccountSummary>;
    if (!parsed?.uid) return null;
    return {
      uid: String(parsed.uid),
      email: String(parsed.email || ''),
      name: String(parsed.name || 'সদস্য'),
      roleLabel: parsed.roleLabel ? String(parsed.roleLabel) : undefined,
      clubName: parsed.clubName ? String(parsed.clubName) : undefined,
      lastUsedAt: typeof parsed.lastUsedAt === 'number' ? parsed.lastUsedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearActiveTabAccount(): void {
  try {
    sessionStorage.removeItem(TAB_ACTIVE_ACCOUNT_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getSavedAccounts(): SavedAccountSummary[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is SavedAccountSummary => Boolean(x && typeof x.uid === 'string'))
      .map((x) => ({
        uid: x.uid,
        email: String(x.email || '').trim().toLowerCase(),
        name: String(x.name || x.email || 'সদস্য').trim().slice(0, 100),
        roleLabel: x.roleLabel ? String(x.roleLabel).slice(0, 60) : undefined,
        clubName: x.clubName ? String(x.clubName).slice(0, 100) : undefined,
        lastUsedAt: typeof x.lastUsedAt === 'number' ? x.lastUsedAt : 0,
      }))
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
      .slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
}

export function rememberAccount(account: SavedAccountSummary): void {
  if (!account.uid) return;
  try {
    const current = getSavedAccounts().filter((a) => a.uid !== account.uid);
    const next: SavedAccountSummary[] = [
      {
        uid: account.uid,
        email: (account.email || '').trim().toLowerCase(),
        name: (account.name || account.email || 'সদস্য').trim().slice(0, 100),
        roleLabel: account.roleLabel?.slice(0, 60),
        clubName: account.clubName?.slice(0, 100),
        lastUsedAt: Date.now(),
      },
      ...current,
    ].slice(0, MAX_SAVED_ACCOUNTS);
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    setActiveTabAccount(next[0]);
  } catch {
    // ignore storage errors
  }
}

export function removeSavedAccount(uid: string): void {
  if (!uid) return;
  try {
    const next = getSavedAccounts().filter((a) => a.uid !== uid);
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function buildLoginSwitchUrl(email?: string): string {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return '/login?switch=1';
  const params = new URLSearchParams({ switch: '1', email: clean });
  return `/login?${params.toString()}`;
}

/* ── Super Admin isolated metadata (never mixed with club accounts) ── */
const SA_SAVED_ACCOUNTS_KEY = 'cm_sa_saved_accounts_v1';
const SA_NEXT_PATH_KEY = 'cm_sa_next_path';

export function resolveSafeAdminNextPath(raw?: string | null): string {
  const clean = (raw || '').trim();
  if (!clean) return '/admin';
  if (!clean.startsWith('/admin')) return '/admin';
  if (clean.startsWith('/admin-login')) return '/admin';
  if (clean.startsWith('//')) return '/admin';
  return clean;
}

export function saveSuperAdminNextPath(fullPath: string): void {
  try {
    const safe = resolveSafeAdminNextPath(fullPath);
    if (safe === '/admin') {
      sessionStorage.removeItem(SA_NEXT_PATH_KEY);
    } else {
      sessionStorage.setItem(SA_NEXT_PATH_KEY, safe);
    }
  } catch {
    // ignore storage errors
  }
}

export function readSuperAdminNextPath(): string {
  try {
    return resolveSafeAdminNextPath(sessionStorage.getItem(SA_NEXT_PATH_KEY));
  } catch {
    return '/admin';
  }
}

export function clearSuperAdminNextPath(): void {
  try {
    sessionStorage.removeItem(SA_NEXT_PATH_KEY);
  } catch {
    // ignore storage errors
  }
}

export function buildAdminLoginUrl(intendedPath?: string | null, reason?: 'expired'): string {
  const safe = resolveSafeAdminNextPath(intendedPath);
  const params = new URLSearchParams();
  if (safe !== '/admin') params.set('next', safe);
  if (reason) params.set('reason', reason);
  const qs = params.toString();
  return qs ? `/admin-login?${qs}` : '/admin-login';
}

export function getSavedSuperAdminAccounts(): SavedAccountSummary[] {
  try {
    const raw = localStorage.getItem(SA_SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is SavedAccountSummary => Boolean(x && typeof x.uid === 'string'))
      .map((x) => ({
        uid: x.uid,
        email: String(x.email || '').trim().toLowerCase(),
        name: String(x.name || x.email || 'সুপার অ্যাডমিন').trim().slice(0, 100),
        roleLabel: 'সুপার অ্যাডমিন',
        lastUsedAt: typeof x.lastUsedAt === 'number' ? x.lastUsedAt : 0,
      }))
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
      .slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
}

export function rememberSuperAdminAccount(account: {
  uid: string;
  email: string;
  name: string;
}): void {
  if (!account.uid) return;
  try {
    const current = getSavedSuperAdminAccounts().filter((a) => a.uid !== account.uid);
    const next: SavedAccountSummary[] = [
      {
        uid: account.uid,
        email: (account.email || '').trim().toLowerCase(),
        name: (account.name || account.email || 'সুপার অ্যাডমিন').trim().slice(0, 100),
        roleLabel: 'সুপার অ্যাডমিন',
        lastUsedAt: Date.now(),
      },
      ...current,
    ].slice(0, MAX_SAVED_ACCOUNTS);
    localStorage.setItem(SA_SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

