import {auth} from './firebase';

const PROOF_STORAGE_KEY = 'cm_sa_2fa_proof_v1';

export interface AdminSecurityOverview {
  callerIp: string;
  ipAllowed: boolean;
  allowlist: {
    enabled: boolean;
    ips: string[];
    updatedAt: string | null;
  };
  twoFactor: {
    enabled: boolean;
    enabledAt: string | null;
    backupRemaining: number;
    sessionVerified: boolean;
  };
  failedLogins: PlatformFailedLoginEvent[];
  serverErrors: ServerGroupedErrorSummary[];
}

export interface PlatformFailedLoginEvent {
  id: string;
  emailMask: string;
  method: string;
  reason: string;
  ip: string;
  deviceLabel: string;
  createdAt: string;
}

export interface ServerGroupedErrorSummary {
  key: string;
  message: string;
  page: string;
  count: number;
  lastAtIso: string;
}

export interface PlatformHealthSnapshot {
  ok: boolean;
  buildId: string;
  builtAt: string;
  startedAt?: string;
  uptimeSec?: number;
  rulesSourceBytes?: number;
  rulesLimitBytes?: number;
  emailConfigured?: boolean;
  smsConfigured?: boolean;
  serverTime: string;
  latencyMs?: number;
  source?: 'api' | 'hosting';
}

export function getStoredTwoFactorProof(uid?: string): string {
  if (typeof window === 'undefined' || !uid) return '';
  try {
    const raw = window.sessionStorage.getItem(PROOF_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as {uid?: string; proof?: string};
    return parsed?.uid === uid && typeof parsed.proof === 'string' ? parsed.proof : '';
  } catch {
    return '';
  }
}

export function storeTwoFactorProof(uid: string, proof: string): void {
  if (typeof window === 'undefined' || !uid || !proof) return;
  try {
    window.sessionStorage.setItem(PROOF_STORAGE_KEY, JSON.stringify({uid, proof}));
  } catch {
    // ignore storage errors
  }
}

export function clearTwoFactorProof(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PROOF_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  const proof = getStoredTwoFactorProof(user.uid);
  return {
    Authorization: `Bearer ${token}`,
    ...(proof ? {'x-admin-2fa-proof': proof} : {}),
  };
}

export async function fetchAdminSecurityOverview(): Promise<AdminSecurityOverview | null> {
  try {
    const headers = await getAdminAuthHeaders();
    if (!headers.Authorization) return null;
    const res = await fetch('/api/admin/security/overview', {headers});
    if (!res.ok) return null;
    return (await res.json()) as AdminSecurityOverview;
  } catch {
    return null;
  }
}

export async function reportAdminFailedLogin(input: {
  email: string;
  method: 'password' | 'google' | 'totp' | 'unauthorized_admin';
  reason: string;
  deviceLabel?: string;
}): Promise<void> {
  try {
    await fetch('/api/admin/auth/failed-login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(input),
    });
  } catch {
    // best-effort logging
  }
}

export async function setupAdminTwoFactor(): Promise<{
  qrDataUrl: string;
  manualSecret: string;
  otpauthUrl: string;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/security/2fa/setup', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
  });
  const data = (await res.json()) as {
    qrDataUrl?: string;
    manualSecret?: string;
    otpauthUrl?: string;
    error?: string;
  };
  if (!res.ok || !data.qrDataUrl || !data.manualSecret) {
    throw new Error(data.error || 'QR কোড তৈরি করা যায়নি।');
  }
  return {
    qrDataUrl: data.qrDataUrl,
    manualSecret: data.manualSecret,
    otpauthUrl: data.otpauthUrl || '',
  };
}

export async function enableAdminTwoFactor(
  code: string,
): Promise<{backupCodes: string[]; proof: string}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/security/2fa/enable', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
    body: JSON.stringify({code}),
  });
  const data = (await res.json()) as {backupCodes?: string[]; proof?: string; error?: string};
  if (!res.ok || !Array.isArray(data.backupCodes) || !data.proof) {
    throw new Error(data.error || '২-ধাপ যাচাই চালু করা যায়নি।');
  }
  if (auth.currentUser?.uid) {
    storeTwoFactorProof(auth.currentUser.uid, data.proof);
  }
  return {backupCodes: data.backupCodes, proof: data.proof};
}

export async function verifyAdminTwoFactor(code: string): Promise<{
  usedBackupCode: boolean;
  backupRemaining: number;
  proof: string;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/security/2fa/verify', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
    body: JSON.stringify({code}),
  });
  const data = (await res.json()) as {
    usedBackupCode?: boolean;
    backupRemaining?: number;
    proof?: string;
    error?: string;
  };
  if (!res.ok || !data.proof) {
    throw new Error(data.error || 'কোড যাচাই ব্যর্থ হয়েছে।');
  }
  if (auth.currentUser?.uid) {
    storeTwoFactorProof(auth.currentUser.uid, data.proof);
  }
  return {
    usedBackupCode: Boolean(data.usedBackupCode),
    backupRemaining: Number(data.backupRemaining ?? 0),
    proof: data.proof,
  };
}

export async function disableAdminTwoFactor(code: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/security/2fa/disable', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
    body: JSON.stringify({code}),
  });
  const data = (await res.json()) as {error?: string};
  if (!res.ok) {
    throw new Error(data.error || '২-ধাপ যাচাই বন্ধ করা যায়নি।');
  }
  clearTwoFactorProof();
}

export async function saveAdminIpAllowlist(enabled: boolean, ips: string[]): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/security/allowlist', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
    body: JSON.stringify({enabled, ips}),
  });
  const data = (await res.json()) as {error?: string};
  if (!res.ok) {
    throw new Error(data.error || 'IP তালিকা সংরক্ষণ করা যায়নি।');
  }
}

export async function clearServerErrorBuffer(): Promise<void> {
  const headers = await getAdminAuthHeaders();
  await fetch('/api/admin/security/clear-errors', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
  });
}

export async function fetchPlatformHealthSnapshot(): Promise<PlatformHealthSnapshot | null> {
  const start = performance.now();
  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch('/api/platform/health', {headers, cache: 'no-store'});
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as PlatformHealthSnapshot;
      if (data && typeof data.serverTime === 'string') {
        return {...data, latencyMs, source: 'api'};
      }
    }
  } catch {
    // Fall back to static hosting edge probe
  }

  // Fallback for static Firebase Hosting where /api/* rewrites to index.html
  const hostStart = performance.now();
  try {
    const verRes = await fetch(`/version.json?_=${Date.now()}`, {cache: 'no-store'});
    const hostMs = Math.max(1, Math.round(performance.now() - hostStart));
    const verCt = (verRes.headers.get('content-type') || '').toLowerCase();
    if (verRes.ok && verCt.includes('application/json')) {
      const ver = (await verRes.json()) as {buildId?: string; builtAt?: string};
      return {
        ok: true,
        buildId: ver.buildId || '',
        builtAt: ver.builtAt || '',
        serverTime: new Date().toISOString(),
        latencyMs: hostMs,
        source: 'hosting',
      };
    }

    const headStart = performance.now();
    const headRes = await fetch(`/manifest.webmanifest?_=${Date.now()}`, {
      method: 'HEAD',
      cache: 'no-store',
    });
    const headMs = Math.max(1, Math.round(performance.now() - headStart));
    if (headRes.ok) {
      return {
        ok: true,
        buildId: '',
        builtAt: '',
        serverTime: new Date().toISOString(),
        latencyMs: headMs,
        source: 'hosting',
      };
    }
    return null;
  } catch {
    return null;
  }
}
