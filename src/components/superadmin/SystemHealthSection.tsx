import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  clearServerErrorBuffer,
  fetchPlatformHealthSnapshot,
  type AdminSecurityOverview,
  type PlatformHealthSnapshot,
} from '../../lib/adminSecurityClient';
import { formatTimeBnEn } from '../../lib/datetime';
import {
  clearGroupedClientErrors,
  getGroupedClientErrors,
  subscribeClientErrors,
  type GroupedErrorEntry,
} from '../../lib/errorTracker';
import { auth, db, firebaseProjectId } from '../../lib/firebase';
import { BANGLA_MONTHS, toBanglaDigits } from '../../lib/format';
import type { PlatformAdminRole, PlatformSettings, SuperAdminAuditLog } from '../../types/platform';
import { ADMIN_CARD_CLS, AdminConfirmModal } from './AdminUI';
import type { AuditWriteMeta } from './AdminAuditSecuritySection';

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const CURRENT_BUILD_TIME = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '';

const BACKUP_COLLECTIONS = [
  'clubs',
  'users',
  'clubMemberships',
  'plans',
  'subscriptionPayments',
  'platformCoupons',
  'broadcasts',
  'platformSettings',
  'platformCmsItems',
  'supportTickets',
  'moderationReports',
  'superAdminAuditLogs',
] as const;

const RESTORABLE_COLLECTIONS = new Set<string>(
  BACKUP_COLLECTIONS.filter((c) => c !== 'superAdminAuditLogs'),
);

const COLLECTION_LABELS_BN: Record<string, string> = {
  clubs: 'ক্লাব',
  users: 'ব্যবহারকারী',
  clubMemberships: 'ক্লাব সদস্যপদ',
  plans: 'প্ল্যান',
  subscriptionPayments: 'পেমেন্ট',
  platformCoupons: 'কুপন',
  broadcasts: 'ব্রডকাস্ট',
  platformSettings: 'প্ল্যাটফর্ম সেটিংস',
  platformCmsItems: 'রিভিউ ও জিজ্ঞাসা',
  supportTickets: 'সাপোর্ট টিকিট',
  moderationReports: 'মডারেশন অভিযোগ',
  superAdminAuditLogs: 'অডিট লগ (অপরিবর্তনীয়)',
};

export interface SystemHealthAlertItem {
  id: string;
  severity: 'danger' | 'warning';
  title: string;
  detail: string;
  actionTab?: 'health' | 'security' | 'platform-settings';
}

interface BackupPayload {
  format: 'clubmanager-backup-v1';
  exportedAt: string;
  exportedBy: string;
  collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
  counts: Record<string, number>;
}

interface Props {
  adminRole: PlatformAdminRole;
  adminUid: string;
  adminEmail: string;
  platformSettings: PlatformSettings;
  clubsCount: number;
  usersCount: number;
  paymentsCount: number;
  broadcastsCount: number;
  auditLogsCount: number;
  securityOverview: AdminSecurityOverview | null;
  healthAlerts: SystemHealthAlertItem[];
  onRefreshSecurityOverview: () => Promise<void>;
  onOpenSettings: () => void;
  onOpenSecurity: () => void;
  onWriteAudit: (
    action: string,
    targetType: SuperAdminAuditLog['targetType'],
    targetId: string,
    targetName: string,
    reason: string,
    meta?: AuditWriteMeta,
  ) => Promise<void>;
  onRefreshData: () => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

function serializeFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (val instanceof Timestamp) {
    return { __tsMs: val.toMillis() };
  }
  if (typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return { __tsMs: (val as { toMillis: () => number }).toMillis() };
  }
  if (Array.isArray(val)) {
    return val.map(serializeFirestoreValue);
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function deserializeFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map(deserializeFirestoreValue);
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 1 && keys[0] === '__tsMs' && typeof obj.__tsMs === 'number') {
      return Timestamp.fromMillis(obj.__tsMs);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = deserializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function extractUpdatedMs(data: Record<string, unknown>): number {
  const raw = data.updatedAt ?? data.createdAt;
  if (!raw) return 0;
  if (raw instanceof Timestamp) return raw.toMillis();
  if (typeof raw === 'object' && '__tsMs' in raw && typeof (raw as { __tsMs: unknown }).__tsMs === 'number') {
    return (raw as { __tsMs: number }).__tsMs;
  }
  if (typeof raw === 'object' && 'toMillis' in raw && typeof (raw as { toMillis: unknown }).toMillis === 'function') {
    return (raw as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function formatBnDateIso(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()] || ''} ${toBanglaDigits(d.getFullYear())}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

function formatBytesBn(bytes?: number): string {
  const b = Math.max(0, Number(bytes || 0));
  if (b < 1024) return `${toBanglaDigits(b)} বাইট`;
  if (b < 1024 * 1024) return `${toBanglaDigits(Math.round(b / 1024))} কেবি`;
  return `${toBanglaDigits((b / (1024 * 1024)).toFixed(2))} মে.বা.`;
}

function formatUptimeBn(sec?: number): string {
  if (sec === undefined || sec === null) return '—';
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs > 0) return `${toBanglaDigits(hrs)} ঘ. ${toBanglaDigits(mins)} মি.`;
  return `${toBanglaDigits(mins)} মিনিট`;
}

export function SystemHealthSection({
  adminRole,
  adminUid,
  adminEmail,
  platformSettings,
  clubsCount,
  usersCount,
  paymentsCount,
  broadcastsCount,
  auditLogsCount,
  securityOverview,
  healthAlerts,
  onRefreshSecurityOverview,
  onOpenSettings,
  onOpenSecurity,
  onWriteAudit,
  onRefreshData,
  onToast,
}: Props) {
  const [readMs, setReadMs] = useState<number | null>(null);
  const [writeMs, setWriteMs] = useState<number | null>(null);
  const [storageOk, setStorageOk] = useState<boolean | null>(null);
  const [serverSnap, setServerSnap] = useState<PlatformHealthSnapshot | null>(null);
  const [probing, setProbing] = useState(false);

  const [clientErrors, setClientErrors] = useState<GroupedErrorEntry[]>(() =>
    getGroupedClientErrors(),
  );
  const [clearingErrors, setClearingErrors] = useState(false);

  const [backingUp, setBackingUp] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<BackupPayload | null>(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const runLiveProbes = async () => {
    setProbing(true);
    const tRead = performance.now();
    try {
      await getDocs(query(collection(db, 'plans'), limit(1)));
      setReadMs(Math.max(1, Math.round(performance.now() - tRead)));
    } catch {
      setReadMs(-1);
    }

    const tWrite = performance.now();
    try {
      await setDoc(
        doc(db, 'platformSettings', 'health'),
        {
          lastProbeAt: serverTimestamp(),
          probedBy: adminUid || 'admin',
        },
        { merge: true },
      );
      setWriteMs(Math.max(1, Math.round(performance.now() - tWrite)));
    } catch {
      setWriteMs(-1);
    }

    try {
      const logoSnap = await getDoc(doc(db, 'platformSettings', 'logo'));
      setStorageOk(logoSnap.exists() || !platformSettings.hasLogo);
    } catch {
      setStorageOk(false);
    }

    const srv = await fetchPlatformHealthSnapshot();
    setServerSnap(srv);
    setProbing(false);
  };

  useEffect(() => {
    void runLiveProbes();
    const unsub = subscribeClientErrors(() => {
      setClientErrors([...getGroupedClientErrors()]);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Merge grouped client + server error buffers cleanly (zero stack traces)
  const mergedErrors = useMemo(() => {
    const map = new Map<string, GroupedErrorEntry>();
    for (const c of clientErrors) {
      map.set(c.key, { ...c });
    }
    for (const s of securityOverview?.serverErrors || []) {
      const prev = map.get(s.key);
      if (prev) {
        map.set(s.key, {
          ...prev,
          count: Math.max(prev.count, s.count),
          lastAtIso: prev.lastAtIso > s.lastAtIso ? prev.lastAtIso : s.lastAtIso,
        });
      } else {
        map.set(s.key, { ...s, source: 'server' });
      }
    }
    return Array.from(map.values()).sort((a, b) => (b.lastAtIso > a.lastAtIso ? 1 : -1));
  }, [clientErrors, securityOverview?.serverErrors]);

  const handleClearErrors = async () => {
    setClearingErrors(true);
    try {
      clearGroupedClientErrors();
      await clearServerErrorBuffer();
      await onRefreshSecurityOverview();
      onToast('success', 'ত্রুটি লগ পরিষ্কার করা হয়েছে।');
    } catch {
      onToast('error', 'ত্রুটি লগ পরিষ্কার করা যায়নি।');
    } finally {
      setClearingErrors(false);
    }
  };

  const handleBackupNow = async () => {
    setBackingUp(true);
    try {
      const collectionsOut: BackupPayload['collections'] = {};
      const counts: Record<string, number> = {};

      for (const colName of BACKUP_COLLECTIONS) {
        if (colName === 'superAdminAuditLogs' && adminRole !== 'super_admin') continue;
        try {
          const snap = await getDocs(query(collection(db, colName), limit(1000)));
          const docsList = snap.docs.map((d) => ({
            id: d.id,
            data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
          }));
          collectionsOut[colName] = docsList;
          counts[colName] = docsList.length;
        } catch {
          collectionsOut[colName] = [];
          counts[colName] = 0;
        }
      }

      const exportedAt = new Date().toISOString();
      const payload: BackupPayload = {
        format: 'clubmanager-backup-v1',
        exportedAt,
        exportedBy: adminEmail || adminUid,
        collections: collectionsOut,
        counts,
      };

      const jsonText = JSON.stringify(payload, null, 2);
      const sizeBytes = new Blob([jsonText]).size;
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clubmanager-backup-${exportedAt.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);

      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          lastBackupAt: exportedAt,
          lastBackupSizeBytes: sizeBytes,
          updatedBy: adminUid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      const totalDocs = Object.values(counts).reduce((s, n) => s + n, 0);
      await onWriteAudit(
        'পূর্ণ ডেটাবেস ব্যাকআপ',
        'security',
        'full-backup',
        `${toBanglaDigits(totalDocs)}টি ডকুমেন্ট`,
        `আকার: ${formatBytesBn(sizeBytes)}`,
        { isSecurityEvent: true },
      );
      onToast('success', `${toBanglaDigits(totalDocs)}টি ডকুমেন্টসহ ব্যাকআপ ডাউনলোড হয়েছে।`);
    } catch {
      onToast('error', 'ব্যাকআপ তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setBackingUp(false);
    }
  };

  const handleSelectRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<BackupPayload>;
      if (parsed?.format !== 'clubmanager-backup-v1' || !parsed.collections || typeof parsed.collections !== 'object') {
        onToast('error', 'সঠিক Club Manager ব্যাকআপ JSON ফাইল নির্বাচন করুন।');
        return;
      }
      const counts: Record<string, number> = {};
      for (const [col, list] of Object.entries(parsed.collections)) {
        if (RESTORABLE_COLLECTIONS.has(col) && Array.isArray(list)) {
          counts[col] = list.length;
        }
      }
      if (Object.keys(counts).length === 0) {
        onToast('error', 'এই ব্যাকআপ ফাইলে পুনরুদ্ধারযোগ্য কোনো কালেকশন নেই।');
        return;
      }
      setPendingRestore({
        format: 'clubmanager-backup-v1',
        exportedAt: parsed.exportedAt || '',
        exportedBy: parsed.exportedBy || '',
        collections: parsed.collections,
        counts,
      });
    } catch {
      onToast('error', 'JSON ফাইলটি পড়া যায়নি।');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || adminRole !== 'super_admin') return;
    setRestoring(true);
    let restoredCount = 0;
    let skippedNewerCount = 0;
    let failedCount = 0;
    try {
      for (const [colName, docsList] of Object.entries(pendingRestore.collections)) {
        if (!RESTORABLE_COLLECTIONS.has(colName) || !Array.isArray(docsList)) continue;
        for (const item of docsList) {
          if (!item?.id || !item?.data || typeof item.data !== 'object') continue;
          try {
            const ref = doc(db, colName, item.id);
            const existingSnap = await getDoc(ref).catch(() => null);
            if (existingSnap?.exists()) {
              const existingMs = extractUpdatedMs(existingSnap.data() as Record<string, unknown>);
              const incomingMs = extractUpdatedMs(item.data);
              if (existingMs > 0 && incomingMs > 0 && existingMs > incomingMs) {
                skippedNewerCount += 1;
                continue;
              }
            }
            const cleanPayload = deserializeFirestoreValue(item.data) as Record<string, unknown>;
            await setDoc(ref, cleanPayload, { merge: true });
            restoredCount += 1;
          } catch {
            failedCount += 1;
          }
        }
      }
      await onWriteAudit(
        'ব্যাকআপ থেকে নিরাপদ পুনরুদ্ধার',
        'security',
        'backup-restore',
        `${toBanglaDigits(restoredCount)}টি ডকুমেন্ট`,
        `স্কিপ: ${toBanglaDigits(skippedNewerCount)}টি${failedCount > 0 ? ` · ব্যর্থ: ${toBanglaDigits(failedCount)}টি` : ''}`,
        { isSecurityEvent: true },
      );
      setRestoreConfirmOpen(false);
      setPendingRestore(null);
      await onRefreshData();
      onToast(
        restoredCount > 0 || failedCount === 0 ? 'success' : 'error',
        `পুনরুদ্ধার সম্পন্ন: ${toBanglaDigits(restoredCount)}টি হালনাগাদ, ${toBanglaDigits(skippedNewerCount)}টি স্কিপ${failedCount > 0 ? `, ${toBanglaDigits(failedCount)}টি ব্যর্থ` : ''}।`,
      );
    } catch {
      onToast('error', 'পুনরুদ্ধারের সময় সমস্যা হয়েছে।');
    } finally {
      setRestoring(false);
    }
  };

  const rulesLimit = serverSnap?.rulesLimitBytes || 256000;
  const rulesSourceBytes = serverSnap?.rulesSourceBytes || 126825;
  const rulesPct = Math.min(100, Math.round((rulesSourceBytes / rulesLimit) * 100));
  const scheduleLabel =
    platformSettings.backupSchedule === 'daily'
      ? 'দৈনিক'
      : platformSettings.backupSchedule === 'weekly'
        ? 'সাপ্তাহিক'
        : 'বন্ধ';
  const firebaseConsoleUrl = firebaseProjectId
    ? `https://console.firebase.google.com/project/${encodeURIComponent(firebaseProjectId)}/usage`
    : 'https://console.firebase.google.com/';

  return (
    <div className="space-y-5">
      {/* Top Refresh Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#47635A] tabular-nums dark:text-slate-300">
          <span className="rounded-lg border border-[#10231C]/10 bg-white px-2.5 py-1 font-semibold dark:border-white/10 dark:bg-[#0B1722]">
            বিল্ড: <strong className="font-mono text-[#072B22] dark:text-white">{CURRENT_BUILD_ID}</strong>
          </span>
          {CURRENT_BUILD_TIME && (
            <span className="rounded-lg border border-[#10231C]/10 bg-white px-2.5 py-1 dark:border-white/10 dark:bg-[#0B1722]">
              সময়: {formatBnDateIso(CURRENT_BUILD_TIME)}
            </span>
          )}
          {serverSnap?.uptimeSec !== undefined && (
            <span className="rounded-lg border border-[#10231C]/10 bg-white px-2.5 py-1 dark:border-white/10 dark:bg-[#0B1722]">
              সার্ভার আপটাইম: {formatUptimeBn(serverSnap.uptimeSec)}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={probing}
          onClick={() => void runLiveProbes()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-60 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${probing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>লাইভ পরীক্ষা চালান</span>
        </button>
      </div>

      {/* 1. Active Health Alerts (Synced cleanly with header bell) */}
      {healthAlerts.length > 0 ? (
        <section className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 dark:border-amber-500/35 dark:bg-amber-950/35">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-950 dark:text-amber-100">
            <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <span>সক্রিয় সতর্কতা ({toBanglaDigits(healthAlerts.length)}টি)</span>
          </div>
          <div className="space-y-2">
            {healthAlerts.map((al) => (
              <div
                key={al.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                  al.severity === 'danger'
                    ? 'border-rose-200 bg-white/90 text-rose-900 dark:border-rose-500/30 dark:bg-black/25 dark:text-rose-100'
                    : 'border-amber-200 bg-white/85 text-amber-950 dark:border-amber-500/25 dark:bg-black/20 dark:text-amber-100'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-bold">{al.title}</p>
                  <p className="mt-0.5 opacity-85">{al.detail}</p>
                </div>
                {al.actionTab === 'security' && (
                  <button
                    type="button"
                    onClick={onOpenSecurity}
                    className="shrink-0 font-bold text-[#059669] hover:underline dark:text-emerald-300"
                  >
                    অডিটে দেখুন →
                  </button>
                )}
                {al.actionTab === 'platform-settings' && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="shrink-0 font-bold text-[#059669] hover:underline dark:text-emerald-300"
                  >
                    সেটিংসে যান →
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs font-bold text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-500/12 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>সব সিস্টেম স্বাভাবিক ও সক্রিয় আছে</span>
        </div>
      )}

      {/* 2. Real Live Probes (Read / Write / API / Services) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={`${ADMIN_CARD_CLS} p-4`}>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#47635A] dark:text-slate-400">
            <Database className="h-4 w-4 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <span>ডেটাবেস রিড লেটেন্সি</span>
          </div>
          <p
            className={`mt-2 text-xl font-extrabold tabular-nums ${
              readMs !== null && readMs < 0 ? 'text-rose-600' : 'text-[#072B22] dark:text-white'
            }`}
          >
            {readMs === null ? '…' : readMs < 0 ? 'ত্রুটি' : `${toBanglaDigits(readMs)} মি.সে.`}
          </p>
        </div>

        <div className={`${ADMIN_CARD_CLS} p-4`}>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#47635A] dark:text-slate-400">
            <Activity className="h-4 w-4 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <span>ডেটাবেস রাইট প্রোব</span>
          </div>
          <p
            className={`mt-2 text-xl font-extrabold tabular-nums ${
              writeMs !== null && writeMs < 0 ? 'text-rose-600' : 'text-[#072B22] dark:text-white'
            }`}
          >
            {writeMs === null ? '…' : writeMs < 0 ? 'ত্রুটি' : `${toBanglaDigits(writeMs)} মি.সে.`}
          </p>
        </div>

        <div className={`${ADMIN_CARD_CLS} p-4`}>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#47635A] dark:text-slate-400">
            <Server className="h-4 w-4 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <span>সার্ভার সাড়া</span>
          </div>
          <p
            className={`mt-2 tabular-nums ${
              !probing && !serverSnap?.latencyMs
                ? 'text-sm font-bold text-[#47635A] dark:text-slate-300'
                : 'text-xl font-extrabold text-[#072B22] dark:text-white'
            }`}
          >
            {probing
              ? '…'
              : serverSnap?.latencyMs
                ? `${toBanglaDigits(serverSnap.latencyMs)} মি.সে.`
                : 'সরাসরি অনুপলব্ধ'}
          </p>
        </div>

        <div className={`${ADMIN_CARD_CLS} p-4`}>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#47635A] dark:text-slate-400">
            <HardDrive className="h-4 w-4 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <span>লগইন ও মিডিয়া</span>
          </div>
          <p className="mt-2 text-sm font-bold text-[#065F46] dark:text-emerald-300">
            {auth.currentUser ? 'লগইন সক্রিয়' : 'অফলাইন'} · {storageOk === false ? 'মিডিয়া ত্রুটি' : 'মিডিয়া প্রস্তুত'}
          </p>
        </div>
      </div>

      {/* 3. Firestore Rules Budget + Firebase Quota Link */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className={`${ADMIN_CARD_CLS} space-y-3 p-4 sm:p-5`}>
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span className="flex items-center gap-1.5 text-[#072B22] dark:text-white">
              <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              Firestore রুলস সাইজ
            </span>
            <span className="tabular-nums text-[#065F46] dark:text-emerald-300">
              {formatBytesBn(rulesSourceBytes)} / ২৫৬ কেবি ({toBanglaDigits(rulesPct)}%)
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#EEF3F0] dark:bg-white/10">
            <div
              className={`h-full rounded-full transition-all ${
                rulesPct > 85 ? 'bg-rose-600' : rulesPct > 65 ? 'bg-amber-500' : 'bg-[#059669]'
              }`}
              style={{ width: `${rulesPct}%` }}
            />
          </div>
          <div className="grid grid-cols-5 gap-2 pt-1 text-center text-[11px]">
            {[
              { label: 'ক্লাব', count: clubsCount },
              { label: 'সদস্য', count: usersCount },
              { label: 'পেমেন্ট', count: paymentsCount },
              { label: 'বার্তা', count: broadcastsCount },
              { label: 'অডিট', count: auditLogsCount },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-[#10231C]/8 bg-[#F7FAF8] px-1.5 py-2 dark:border-white/8 dark:bg-white/[0.03]"
              >
                <p className="text-[#47635A] dark:text-slate-400">{item.label}</p>
                <p className="mt-0.5 font-bold tabular-nums text-[#072B22] dark:text-white">
                  {toBanglaDigits(item.count)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className={`${ADMIN_CARD_CLS} flex flex-col justify-between gap-3 p-4 sm:p-5`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
                Firebase কোটা ও চ্যানেল অবস্থা
              </h3>
              <a
                href={firebaseConsoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] hover:underline dark:text-emerald-300"
              >
                <span>Firebase কনসোল</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-[#10231C]/8 bg-[#F7FAF8] p-3 dark:border-white/8 dark:bg-white/[0.03]">
                <p className="text-[#47635A] dark:text-slate-400">এসএমএস গেটওয়ে</p>
                <p className="mt-0.5 font-bold text-[#072B22] dark:text-white">
                  {serverSnap?.smsConfigured ? 'কনফিগার করা আছে' : 'সেট করা নেই'}
                </p>
              </div>
              <div className="rounded-xl border border-[#10231C]/8 bg-[#F7FAF8] p-3 dark:border-white/8 dark:bg-white/[0.03]">
                <p className="text-[#47635A] dark:text-slate-400">ইমেইল গেটওয়ে</p>
                <p className="mt-0.5 font-bold text-[#072B22] dark:text-white">
                  {serverSnap?.emailConfigured ? 'কনফিগার করা আছে' : 'সেট করা নেই'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10231C]/8 bg-[#F7FAF8] px-3 py-2.5 text-xs dark:border-white/8 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2">
              <Wrench className="h-3.5 w-3.5 text-[#47635A] dark:text-slate-400" aria-hidden="true" />
              <span className="font-semibold text-[#072B22] dark:text-white">
                রক্ষণাবেক্ষণ মোড:{' '}
                <strong className={platformSettings.maintenanceMode ? 'text-rose-600' : 'text-[#059669]'}>
                  {platformSettings.maintenanceMode ? 'সক্রিয়' : 'বন্ধ'}
                </strong>
                {' · '}নির্ধারিত ব্যাকআপ: <strong>{scheduleLabel}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 font-bold text-[#059669] hover:underline dark:text-emerald-300"
            >
              <Sliders className="h-3 w-3" aria-hidden="true" />
              <span>সেটিংসে পরিবর্তন</span>
            </button>
          </div>
        </section>
      </div>

      {/* 4. FULL BACKUP NOW + SAFE MERGE RESTORE */}
      <section className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#072B22] dark:text-white">
              পূর্ণ ব্যাকআপ ও নিরাপদ পুনরুদ্ধার
            </h2>
            <p className="mt-0.5 text-xs text-[#47635A] tabular-nums dark:text-slate-400">
              সর্বশেষ ব্যাকআপ:{' '}
              {platformSettings.lastBackupAt
                ? `${formatBnDateIso(platformSettings.lastBackupAt)} (${formatBytesBn(platformSettings.lastBackupSizeBytes)})`
                : 'এখনো কোনো ব্যাকআপ নেওয়া হয়নি'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={backingUp}
              onClick={() => void handleBackupNow()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60 dark:bg-emerald-600"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{backingUp ? 'ব্যাকআপ হচ্ছে…' : 'এখনই ব্যাকআপ নিন'}</span>
            </button>

            {adminRole === 'super_admin' && (
              <>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => void handleSelectRestoreFile(e)}
                />
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-xs font-bold text-[#072B22] hover:bg-[#F3F7F5] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-100"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ব্যাকআপ ফাইল আপলোড</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Restore Preview Panel BEFORE writing anything */}
        {pendingRestore && (
          <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/85 p-4 text-xs text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">
                পুনরুদ্ধার প্রিভিউ · রপ্তানি তারিখ: {formatBnDateIso(pendingRestore.exportedAt)}
              </p>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="font-bold underline"
              >
                বাতিল
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(pendingRestore.counts).map(([col, cnt]) => (
                <div
                  key={col}
                  className="rounded-lg border border-amber-200 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-black/25"
                >
                  <p className="text-[11px] text-[#47635A] dark:text-slate-300">
                    {COLLECTION_LABELS_BN[col] || col}
                  </p>
                  <p className="font-bold tabular-nums text-[#072B22] dark:text-white">
                    {toBanglaDigits(cnt)} টি
                  </p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                নিরাপদ মার্জ মোড: বর্তমান অপেক্ষাকৃত নতুন কোনো রেকর্ড মুছে ফেলা হবে না।
              </span>
              <button
                type="button"
                onClick={() => setRestoreConfirmOpen(true)}
                className="min-h-[38px] rounded-xl bg-amber-700 px-4 font-bold text-white hover:bg-amber-800"
              >
                পুনরুদ্ধার নিশ্চিত করুন
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. GROUPED CLIENT + SERVER ERROR LOG (No Raw Stack Traces) */}
      <section className={`${ADMIN_CARD_CLS} space-y-3 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
            <AlertTriangle
              className={`h-4.5 w-4.5 ${
                mergedErrors.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[#059669]'
              }`}
              aria-hidden="true"
            />
            <span>গ্রুপকৃত ত্রুটি লগ ({toBanglaDigits(mergedErrors.length)})</span>
          </h2>
          {mergedErrors.length > 0 && (
            <button
              type="button"
              disabled={clearingErrors}
              onClick={() => void handleClearErrors()}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#47635A] hover:text-rose-700 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>পরিষ্কার করুন</span>
            </button>
          )}
        </div>

        {mergedErrors.length === 0 ? (
          <p className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-4 py-3 text-xs font-semibold text-[#065F46] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200">
            কোনো গ্রুপকৃত রানটাইম বা সার্ভার ত্রুটি রেকর্ড হয়নি।
          </p>
        ) : (
          <div className="divide-y divide-[#10231C]/8 dark:divide-white/8">
            {mergedErrors.map((err) => (
              <div
                key={err.key}
                className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold text-rose-700 dark:text-rose-300">
                    {err.message}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-slate-400">
                    পৃষ্ঠা: <span className="font-mono">{err.page}</span> · উৎস:{' '}
                    {err.source === 'server' ? 'সার্ভার' : 'ব্রাউজার'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                  <span className="rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-200">
                    {toBanglaDigits(err.count)} বার
                  </span>
                  <span>{formatBnDateIso(err.lastAtIso)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <AdminConfirmModal
        open={restoreConfirmOpen}
        title="ব্যাকআপ থেকে পুনরুদ্ধার করবেন?"
        message="নিরাপদ মার্জ মোডে অনুপস্থিত ও পুরোনো রেকর্ড পুনরুদ্ধার হবে। নিশ্চিত করতে নিচে “পুনরুদ্ধার” লিখুন।"
        confirmText="পুনরুদ্ধার চালান"
        tone="warning"
        busy={restoring}
        requireTypedText="পুনরুদ্ধার"
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setRestoreConfirmOpen(false)}
      />
    </div>
  );
}
