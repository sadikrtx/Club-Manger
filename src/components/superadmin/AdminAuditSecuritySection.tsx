import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Globe,
  KeyRound,
  Lock,
  MailCheck,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import { LoginSecuritySection } from '../LoginSecuritySection';
import { SkeletonCards } from '../SkeletonCards';
import { SuperAdminSessionsSection } from '../SuperAdminSessionsSection';
import {
  disableAdminTwoFactor,
  enableAdminTwoFactor,
  saveAdminIpAllowlist,
  setupAdminTwoFactor,
  type AdminSecurityOverview,
} from '../../lib/adminSecurityClient';
import { formatTimeBnEn } from '../../lib/datetime';
import { BANGLA_MONTHS, toBanglaDigits } from '../../lib/format';
import { downloadCsv } from '../../lib/export';
import {
  maskEmail,
  type PlatformAdminRole,
  type SuperAdminAuditLog,
  type SuperAdminEmailEntry,
  type SuperAdminSession,
} from '../../types/platform';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminCard,
  AdminConfirmModal,
  AdminEmptyState,
  AdminToggleSwitch,
} from './AdminUI';

const CATEGORY_LABELS: Record<string, string> = {
  all: 'সব বিভাগ',
  club: 'ক্লাব',
  user: 'ব্যবহারকারী',
  plan: 'প্ল্যান',
  payment: 'পেমেন্ট',
  broadcast: 'ব্রডকাস্ট',
  settings: 'সেটিংস',
  admin: 'টিম/অ্যাডমিন',
  security: 'নিরাপত্তা',
};

const SECURITY_ACTION_KEYWORDS = [
  'লগইন',
  'সেশন',
  'ভূমিকা',
  'অ্যাডমিন',
  'ভিউ-অ্যাজ',
  'পাসওয়ার্ড',
  '২-ধাপ',
  'ip',
  'ব্যাকআপ',
  'পুনরুদ্ধার',
  'csv',
  'নিরাপত্তা',
];

function isSecuritySensitiveLog(log: SuperAdminAuditLog): boolean {
  if (log.isSecurityEvent || log.targetType === 'security' || log.targetType === 'admin') return true;
  const hay = `${log.action || ''} ${log.reason || ''}`.toLowerCase();
  return SECURITY_ACTION_KEYWORDS.some((kw) => hay.includes(kw));
}

function formatBnTimestamp(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()] || ''} ${toBanglaDigits(d.getFullYear())}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

function formatBnIso(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()] || ''} ${toBanglaDigits(d.getFullYear())}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

export interface AuditWriteMeta {
  beforeValue?: string;
  afterValue?: string;
  isSecurityEvent?: boolean;
}

interface AdminAuditSecuritySectionProps {
  adminRole: PlatformAdminRole;
  firebaseUser: User | null;
  auditLogs: SuperAdminAuditLog[];
  loadingAuditLogs: boolean;
  adminEmails: SuperAdminEmailEntry[];
  sessions: SuperAdminSession[];
  currentSessionId: string;
  loadingSessions: boolean;
  loginHistoryLogs: SuperAdminAuditLog[];
  securityOverview: AdminSecurityOverview | null;
  onRefreshSecurityOverview: () => Promise<void>;
  onRevokeSession: (session: SuperAdminSession) => Promise<void>;
  onRefreshSessions: () => void;
  onSendVerifyEmail: () => Promise<void>;
  onCheckVerifyEmail: () => Promise<void>;
  verifyBusy: boolean;
  verifyCheckBusy: boolean;
  onWriteAudit: (
    action: string,
    targetType: SuperAdminAuditLog['targetType'],
    targetId: string,
    targetName: string,
    reason: string,
    meta?: AuditWriteMeta,
  ) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const PAGE_SIZE = 20;

export function AdminAuditSecuritySection({
  adminRole,
  firebaseUser,
  auditLogs,
  loadingAuditLogs,
  adminEmails,
  sessions,
  currentSessionId,
  loadingSessions,
  loginHistoryLogs,
  securityOverview,
  onRefreshSecurityOverview,
  onRevokeSession,
  onRefreshSessions,
  onSendVerifyEmail,
  onCheckVerifyEmail,
  verifyBusy,
  verifyCheckBusy,
  onWriteAudit,
  onToast,
}: AdminAuditSecuritySectionProps) {
  // Audit filter states
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [adminFilter, setAdminFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  // Security feed filter
  const [secFeedFilter, setSecFeedFilter] = useState<'all' | 'failed' | 'access' | 'export_2fa'>('all');

  // 2FA setup / disable states
  const [setupData, setSetupData] = useState<{
    qrDataUrl: string;
    manualSecret: string;
  } | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);
  const [enableCode, setEnableCode] = useState('');
  const [enableBusy, setEnableBusy] = useState(false);
  const [onceBackupCodes, setOnceBackupCodes] = useState<string[] | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const [disableModalOpen, setDisableModalOpen] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [disableBusy, setDisableBusy] = useState(false);

  // IP allowlist states
  const [ipEnabled, setIpEnabled] = useState<boolean>(
    Boolean(securityOverview?.allowlist?.enabled),
  );
  const [ipList, setIpList] = useState<string[]>(
    Array.isArray(securityOverview?.allowlist?.ips) ? securityOverview.allowlist.ips : [],
  );
  const [newIpInput, setNewIpInput] = useState('');
  const [ipSaving, setIpSaving] = useState(false);
  const [ipSyncedSig, setIpSyncedSig] = useState('');

  // Keep IP local editor synced when upstream overview loads first time
  const upstreamSig = JSON.stringify(securityOverview?.allowlist || null);
  if (securityOverview?.allowlist && upstreamSig !== ipSyncedSig && !ipSaving) {
    setIpSyncedSig(upstreamSig);
    setIpEnabled(Boolean(securityOverview.allowlist.enabled));
    setIpList(Array.isArray(securityOverview.allowlist.ips) ? securityOverview.allowlist.ips : []);
  }

  // Distinct admin options for dropdown filter
  const adminOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const adm of adminEmails) {
      if (adm.email) map.set(adm.email.toLowerCase(), adm.name || adm.email);
    }
    for (const log of auditLogs) {
      const em = (log.adminEmail || '').toLowerCase();
      if (em && !map.has(em)) map.set(em, log.adminName || em);
    }
    return Array.from(map.entries()).map(([email, name]) => ({ email, name }));
  }, [adminEmails, auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : 0;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : 0;

    return auditLogs.filter((log) => {
      if (categoryFilter !== 'all' && log.targetType !== categoryFilter) return false;
      if (adminFilter !== 'all' && (log.adminEmail || '').toLowerCase() !== adminFilter) return false;

      if (fromMs || toMs) {
        const ms = log.createdAt?.toMillis?.() ?? 0;
        if (fromMs && ms > 0 && ms < fromMs) return false;
        if (toMs && ms > 0 && ms > toMs) return false;
      }

      if (!q) return true;
      return (
        (log.action || '').toLowerCase().includes(q) ||
        (log.targetName || '').toLowerCase().includes(q) ||
        (log.targetId || '').toLowerCase().includes(q) ||
        (log.adminEmail || '').toLowerCase().includes(q) ||
        (log.adminName || '').toLowerCase().includes(q) ||
        (log.reason || '').toLowerCase().includes(q) ||
        (log.beforeValue || '').toLowerCase().includes(q) ||
        (log.afterValue || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, categoryFilter, adminFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filteredAuditLogs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedAuditLogs = useMemo(
    () => filteredAuditLogs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredAuditLogs, safePage],
  );

  // Recent failed logins (<= 24h spike check)
  const failedLogins = useMemo(
    () => (Array.isArray(securityOverview?.failedLogins) ? securityOverview.failedLogins : []),
    [securityOverview?.failedLogins],
  );
  const recentFailedCount = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return failedLogins.filter((f) => (f?.createdAt ? new Date(f.createdAt).getTime() : 0) >= cutoff).length;
  }, [failedLogins]);

  // Unified security events feed
  const securityEvents = useMemo(() => {
    type SecItem = {
      id: string;
      kind: 'failed' | 'access' | 'export_2fa';
      title: string;
      actor: string;
      detail: string;
      ip: string;
      timeMs: number;
      timeLabel: string;
      severity: 'high' | 'warn' | 'normal';
    };
    const items: SecItem[] = [];

    for (const f of failedLogins) {
      const ms = (f?.createdAt ? new Date(f.createdAt).getTime() : 0) || 0;
      items.push({
        id: `fail-${f.id}`,
        kind: 'failed',
        title: f.method === 'totp' ? 'ভুল ২-ধাপ কোড' : 'ব্যর্থ লগইন চেষ্টা',
        actor: f.emailMask || 'অজানা',
        detail: f.reason || '—',
        ip: f.ip || '—',
        timeMs: ms,
        timeLabel: formatBnIso(f.createdAt),
        severity: 'high',
      });
    }

    for (const log of auditLogs) {
      if (!isSecuritySensitiveLog(log)) continue;
      const actLower = `${log.action || ''} ${log.reason || ''}`.toLowerCase();
      const isExportOrTwoFa =
        actLower.includes('csv') ||
        actLower.includes('ব্যাকআপ') ||
        actLower.includes('পুনরুদ্ধার') ||
        actLower.includes('২-ধাপ') ||
        actLower.includes('ip');
      items.push({
        id: `audit-${log.id}`,
        kind: isExportOrTwoFa ? 'export_2fa' : 'access',
        title: log.action,
        actor: log.adminEmail ? maskEmail(log.adminEmail) : log.adminName,
        detail:
          log.beforeValue || log.afterValue
            ? `${log.targetName}: ${log.beforeValue || '—'} → ${log.afterValue || '—'}`
            : `${log.targetName}${log.reason ? ` · ${log.reason}` : ''}`,
        ip: log.ipAddress || '—',
        timeMs: log.createdAt?.toMillis?.() ?? 0,
        timeLabel: formatBnTimestamp(log.createdAt),
        severity: actLower.includes('বাতিল') || actLower.includes('বন্ধ') ? 'warn' : 'normal',
      });
    }

    return items
      .filter((item) => secFeedFilter === 'all' || item.kind === secFeedFilter)
      .sort((a, b) => b.timeMs - a.timeMs);
  }, [failedLogins, auditLogs, secFeedFilter]);

  if (adminRole !== 'super_admin') {
    return (
      <AdminCard className="p-6 text-center">
        <Lock className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
        <h2 className="mt-2 text-sm font-bold text-[#072B22] dark:text-white">
          শুধুমাত্র সুপার অ্যাডমিনের জন্য সংরক্ষিত
        </h2>
      </AdminCard>
    );
  }

  const handleExportAudit = async () => {
    if (filteredAuditLogs.length === 0) {
      onToast('error', 'এক্সপোর্ট করার মতো কোনো অডিট লগ নেই।');
      return;
    }
    const headers = [
      'অ্যাকশন',
      'বিভাগ',
      'লক্ষ্য',
      'আগে',
      'পরে',
      'করেছেন',
      'কারণ / বিবরণ',
      'IP',
      'ডিভাইস',
      'তারিখ ও সময়',
    ];
    const rows = filteredAuditLogs.map((log) => [
      log.action,
      CATEGORY_LABELS[log.targetType] || log.targetType,
      log.targetName,
      log.beforeValue || '—',
      log.afterValue || '—',
      log.adminEmail || log.adminName,
      log.reason || '—',
      log.ipAddress || '—',
      log.deviceLabel || '—',
      formatBnTimestamp(log.createdAt),
    ]);
    downloadCsv(`super-admin-audit-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    await onWriteAudit(
      'অডিট লগ CSV রপ্তানি',
      'security',
      'audit-csv',
      'অডিট লগ',
      `${toBanglaDigits(filteredAuditLogs.length)}টি সারি ডাউনলোড`,
      { isSecurityEvent: true },
    );
    onToast('success', `${toBanglaDigits(filteredAuditLogs.length)}টি অডিট লগ CSV ডাউনলোড হয়েছে।`);
  };

  const handleStart2faSetup = async () => {
    setSetupBusy(true);
    try {
      const data = await setupAdminTwoFactor();
      setSetupData({ qrDataUrl: data.qrDataUrl, manualSecret: data.manualSecret });
      setEnableCode('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : '২-ধাপ সেটআপ শুরু করা যায়নি।');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleConfirmEnable2fa = async () => {
    if (!enableCode.trim()) {
      onToast('error', 'অ্যাপ থেকে ৬-অঙ্কের কোড দিন।');
      return;
    }
    setEnableBusy(true);
    try {
      const res = await enableAdminTwoFactor(enableCode.trim());
      setOnceBackupCodes(res.backupCodes);
      setSetupData(null);
      setEnableCode('');
      await onWriteAudit(
        '২-ধাপ যাচাই চালু',
        'security',
        firebaseUser?.uid || 'admin',
        maskEmail(firebaseUser?.email || ''),
        'Authenticator অ্যাপ সক্রিয়',
        { beforeValue: 'বন্ধ', afterValue: 'চালু', isSecurityEvent: true },
      );
      await onRefreshSecurityOverview();
      onToast('success', '২-ধাপ যাচাই সফলভাবে চালু হয়েছে। ব্যাকআপ কোড সংরক্ষণ করুন।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'কোড মেলেনি।');
    } finally {
      setEnableBusy(false);
    }
  };

  const handleConfirmDisable2fa = async () => {
    if (!disableCode.trim()) {
      onToast('error', 'বর্তমান কোড লিখুন।');
      return;
    }
    setDisableBusy(true);
    try {
      await disableAdminTwoFactor(disableCode.trim());
      setDisableModalOpen(false);
      setDisableCode('');
      await onWriteAudit(
        '২-ধাপ যাচাই বন্ধ',
        'security',
        firebaseUser?.uid || 'admin',
        maskEmail(firebaseUser?.email || ''),
        'অ্যাডমিনের সম্মতিতে বন্ধ',
        { beforeValue: 'চালু', afterValue: 'বন্ধ', isSecurityEvent: true },
      );
      await onRefreshSecurityOverview();
      onToast('success', '২-ধাপ যাচাই বন্ধ করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'বন্ধ করা যায়নি।');
    } finally {
      setDisableBusy(false);
    }
  };

  const handleAddIp = () => {
    const clean = newIpInput.trim();
    if (!clean) return;
    if (ipList.includes(clean)) {
      onToast('error', 'এই IP আগে থেকেই তালিকায় আছে।');
      return;
    }
    setIpList((prev) => [...prev, clean]);
    setNewIpInput('');
  };

  const handleSaveAllowlist = async () => {
    setIpSaving(true);
    const prevEnabled = Boolean(securityOverview?.allowlist?.enabled);
    const prevIps = Array.isArray(securityOverview?.allowlist?.ips) ? securityOverview.allowlist.ips : [];
    try {
      await saveAdminIpAllowlist(ipEnabled, ipList);
      await onWriteAudit(
        'অ্যাডমিন IP তালিকা হালনাগাদ',
        'security',
        'ip-allowlist',
        'IP অনুমোদন তালিকা',
        `${toBanglaDigits(ipList.length)}টি IP নির্ধারিত`,
        {
          beforeValue: `${prevEnabled ? 'চালু' : 'বন্ধ'} (${toBanglaDigits(prevIps.length)})`,
          afterValue: `${ipEnabled ? 'চালু' : 'বন্ধ'} (${toBanglaDigits(ipList.length)})`,
          isSecurityEvent: true,
        },
      );
      await onRefreshSecurityOverview();
      onToast('success', 'IP অনুমোদন তালিকা সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'IP তালিকা সংরক্ষণ করা যায়নি।');
    } finally {
      setIpSaving(false);
    }
  };

  const downloadBackupCodesTxt = () => {
    if (!onceBackupCodes?.length) return;
    const content = [
      'Club Manager — সুপার অ্যাডমিন ব্যাকআপ কোড (প্রতিটি একবার ব্যবহারযোগ্য)',
      `অ্যাকাউন্ট: ${firebaseUser?.email || ''}`,
      `তৈরির তারিখ: ${new Date().toLocaleDateString('bn-BD')}`,
      '',
      ...onceBackupCodes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `admin-backup-codes-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setAdminFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    search || categoryFilter !== 'all' || adminFilter !== 'all' || dateFrom || dateTo,
  );

  return (
    <div className="space-y-5">
      {/* 1. IMMUTABLE PLATFORM AUDIT LOG FIRST */}
      <section className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-[#072B22] dark:text-white">
              প্ল্যাটফর্ম অডিট লগ ({loadingAuditLogs ? '…' : toBanglaDigits(filteredAuditLogs.length)})
            </h2>
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Lock className="h-3 w-3" aria-hidden="true" />
              অপরিবর্তনযোগ্য
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleExportAudit()}
            disabled={loadingAuditLogs || filteredAuditLogs.length === 0}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300 dark:hover:bg-white/[0.1]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV ডাউনলোড</span>
          </button>
        </div>

        {/* Multi-criteria Filter Bar */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="অ্যাকশন, ক্লাব, ব্যবহারকারী বা বিবরণ খুঁজুন"
              className={`${ADMIN_INPUT_CLS} !min-h-[38px] !pl-8 !text-xs`}
            />
          </div>

          <select
            aria-label="অ্যাডমিন অনুযায়ী ফিল্টার"
            value={adminFilter}
            onChange={(e) => {
              setAdminFilter(e.target.value);
              setPage(1);
            }}
            className={`${ADMIN_INPUT_CLS} !min-h-[38px] !text-xs font-semibold`}
          >
            <option value="all">সব অ্যাডমিন</option>
            {adminOptions.map((adm) => (
              <option key={adm.email} value={adm.email}>
                {adm.name} ({maskEmail(adm.email)})
              </option>
            ))}
          </select>

          <select
            aria-label="বিভাগ অনুযায়ী ফিল্টার"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className={`${ADMIN_INPUT_CLS} !min-h-[38px] !text-xs font-semibold`}
          >
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              aria-label="শুরুর তারিখ"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className={`${ADMIN_INPUT_CLS} !min-h-[38px] !px-2 !text-[11px] tabular-nums`}
            />
            <input
              type="date"
              aria-label="শেষ তারিখ"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className={`${ADMIN_INPUT_CLS} !min-h-[38px] !px-2 !text-[11px] tabular-nums`}
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#47635A] tabular-nums dark:text-slate-400">
              মিল পাওয়া গেছে: <strong>{toBanglaDigits(filteredAuditLogs.length)}</strong>টি
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-bold text-[#059669] hover:underline dark:text-emerald-400"
            >
              ফিল্টার রিসেট
            </button>
          </div>
        )}

        {loadingAuditLogs ? (
          <SkeletonCards count={4} />
        ) : pagedAuditLogs.length === 0 ? (
          <AdminEmptyState
            icon={FileText}
            title="কোনো অডিট রেকর্ড পাওয়া যায়নি"
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-[#059669] hover:underline dark:text-emerald-400"
                >
                  সব ফিল্টার মুছুন
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop Clean Table (md+) */}
            <div className="hidden overflow-hidden rounded-xl border border-[#10231C]/10 md:block dark:border-white/10">
              <table className="w-full table-fixed border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#10231C]/10 bg-[#F4F8F6] text-[11px] font-bold text-[#47635A] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                    <th className="w-[22%] px-3 py-2.5">কে করেছেন</th>
                    <th className="w-[20%] px-3 py-2.5">কী করেছেন</th>
                    <th className="w-[18%] px-3 py-2.5">লক্ষ্য</th>
                    <th className="w-[24%] px-3 py-2.5">আগে → পরে / বিবরণ</th>
                    <th className="w-[16%] px-3 py-2.5 text-right">সময়</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#10231C]/8 dark:divide-white/8">
                  {pagedAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F7FAF8] dark:hover:bg-white/[0.02]">
                      <td className="px-3 py-2.5 align-top">
                        <p className="truncate font-bold text-[#072B22] dark:text-white">
                          {log.adminName || 'সুপার অ্যাডমিন'}
                        </p>
                        <p className="truncate text-[11px] text-[#47635A] dark:text-slate-400">
                          {log.adminEmail ? maskEmail(log.adminEmail) : '—'}
                        </p>
                        {log.ipAddress && (
                          <p className="mt-0.5 truncate font-mono text-[10px] text-[#47635A] tabular-nums dark:text-slate-400">
                            {log.ipAddress}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <p className="font-bold text-[#10231C] dark:text-white">{log.action}</p>
                        <span className="mt-1 inline-block rounded border border-[#10231C]/10 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#47635A] dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300">
                          {CATEGORY_LABELS[log.targetType] || log.targetType}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <p className="break-words font-semibold text-[#10231C] dark:text-slate-100">
                          {log.targetName || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        {(log.beforeValue || log.afterValue) && (
                          <p className="mb-0.5 break-words font-semibold text-[#065F46] dark:text-emerald-300">
                            {log.beforeValue || '—'} → {log.afterValue || '—'}
                          </p>
                        )}
                        <p className="break-words text-[#47635A] dark:text-slate-400">
                          {log.reason || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right align-top text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                        {formatBnTimestamp(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (390px zero horizontal scroll) */}
            <div className="space-y-2 md:hidden">
              {pagedAuditLogs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-bold text-[#072B22] dark:text-white">{log.action}</span>
                    <span className="rounded border border-[#10231C]/10 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#47635A] dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300">
                      {CATEGORY_LABELS[log.targetType] || log.targetType}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-[#10231C] dark:text-slate-200">
                    লক্ষ্য: {log.targetName || '—'}
                  </p>
                  {(log.beforeValue || log.afterValue) && (
                    <p className="mt-0.5 font-semibold text-[#065F46] dark:text-emerald-300">
                      {log.beforeValue || '—'} → {log.afterValue || '—'}
                    </p>
                  )}
                  <p className="mt-0.5 text-[#47635A] dark:text-slate-400">
                    করেছেন: {log.adminEmail ? maskEmail(log.adminEmail) : log.adminName}
                    {log.reason ? ` · ${log.reason}` : ''}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                    <span>{log.ipAddress ? `IP: ${log.ipAddress}` : ''}</span>
                    <span>{formatBnTimestamp(log.createdAt)}</span>
                  </div>
                </article>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 border-t border-[#10231C]/8 pt-3 text-xs dark:border-white/8">
                <span className="text-[#47635A] tabular-nums dark:text-slate-400">
                  পৃষ্ঠা {toBanglaDigits(safePage)} / {toBanglaDigits(totalPages)}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-white px-3 font-semibold text-[#072B22] disabled:opacity-40 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-200"
                  >
                    আগের
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-white px-3 font-semibold text-[#072B22] disabled:opacity-40 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-200"
                  >
                    পরের
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* 2. SECURITY EVENTS FEED + FAILED LOGIN SPIKE ALERT */}
      <section className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
            <ShieldAlert className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>নিরাপত্তা ইভেন্ট ফিড ({toBanglaDigits(securityEvents.length)})</span>
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'সব' },
                { id: 'failed', label: 'ব্যর্থ লগইন' },
                { id: 'access', label: 'ভূমিকা ও সেশন' },
                { id: 'export_2fa', label: '২-ধাপ ও রপ্তানি' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSecFeedFilter(f.id)}
                className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold transition ${
                  secFeedFilter === f.id
                    ? 'border-[#059669] bg-[#064E3B] text-white dark:border-emerald-500 dark:bg-emerald-600'
                    : 'border-[#10231C]/12 bg-white text-[#47635A] dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {recentFailedCount >= 3 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50/90 p-3.5 text-xs text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden="true" />
            <div>
              <p className="font-bold">
                সতর্কতা: গত ২৪ ঘণ্টায় {toBanglaDigits(recentFailedCount)}টি ব্যর্থ লগইন চেষ্টা শনাক্ত হয়েছে
              </p>
              <p className="mt-0.5 opacity-90">
                প্রয়োজনে নিচ থেকে ২-ধাপ যাচাই বা IP অনুমোদন তালিকা সক্রিয় করুন।
              </p>
            </div>
          </div>
        )}

        {securityEvents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#10231C]/15 p-5 text-center text-xs text-[#47635A] dark:border-white/12 dark:text-slate-400">
            এখনো কোনো নিরাপত্তা ইভেন্ট নেই।
          </p>
        ) : (
          <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
            {securityEvents.slice(0, 40).map((ev) => (
              <div
                key={ev.id}
                className={`flex flex-col gap-1.5 rounded-xl border p-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                  ev.severity === 'high'
                    ? 'border-rose-200 bg-rose-50/70 dark:border-rose-500/30 dark:bg-rose-950/25'
                    : ev.severity === 'warn'
                      ? 'border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-950/25'
                      : 'border-[#10231C]/8 bg-[#F7FAF8] dark:border-white/8 dark:bg-white/[0.03]'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#072B22] dark:text-white">
                    {ev.title} · <span className="font-semibold">{ev.actor}</span>
                  </p>
                  <p className="mt-0.5 text-[#47635A] dark:text-slate-300">{ev.detail}</p>
                </div>
                <div className="shrink-0 text-left text-[11px] text-[#47635A] tabular-nums sm:text-right dark:text-slate-400">
                  <p>{ev.timeLabel}</p>
                  {ev.ip !== '—' && <p className="font-mono">{ev.ip}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. AUTHENTICATOR 2FA + ADMIN IP ALLOWLIST */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 3A. TOTP 2FA */}
        <section className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
              <KeyRound className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
              <span>Authenticator ২-ধাপ যাচাই</span>
            </h2>
            <span
              className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${
                securityOverview?.twoFactor?.enabled
                  ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-slate-100 text-[#47635A] dark:bg-white/10 dark:text-slate-300'
              }`}
            >
              {securityOverview?.twoFactor?.enabled ? 'চালু আছে' : 'বন্ধ'}
            </span>
          </div>

          {onceBackupCodes && (
            <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-100">
              <p className="font-bold">
                জরুরি: নিচের এককালীন ব্যাকআপ কোডগুলো নিরাপদ স্থানে রাখুন (পরে আর দেখাবে না)
              </p>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs font-bold">
                {onceBackupCodes.map((code) => (
                  <div
                    key={code}
                    className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-center text-[#072B22] dark:border-white/15 dark:bg-black/30 dark:text-white"
                  >
                    {code}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(onceBackupCodes.join('\n')).then(() => {
                      setCopiedCodes(true);
                      window.setTimeout(() => setCopiedCodes(false), 2000);
                    });
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-700 px-3 font-bold text-white"
                >
                  {copiedCodes ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCodes ? 'কপি হয়েছে' : 'সব কপি'}</span>
                </button>
                <button
                  type="button"
                  onClick={downloadBackupCodesTxt}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-400 bg-white px-3 font-bold text-amber-950 dark:bg-white/10 dark:text-amber-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>TXT সংরক্ষণ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOnceBackupCodes(null)}
                  className="ml-auto font-bold underline"
                >
                  সংরক্ষণ করেছি
                </button>
              </div>
            </div>
          )}

          {securityOverview?.twoFactor?.enabled ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-500/12 dark:text-emerald-200">
                <p className="font-bold">অ্যাডমিন অ্যাকাউন্ট Authenticator দ্বারা সুরক্ষিত।</p>
                <p className="mt-0.5 tabular-nums">
                  অবশিষ্ট ব্যাকআপ কোড: <strong>{toBanglaDigits(securityOverview.twoFactor?.backupRemaining ?? 0)}টি</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDisableCode('');
                  setDisableModalOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
              >
                ২-ধাপ যাচাই বন্ধ করুন
              </button>
            </div>
          ) : setupData ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 sm:flex-row dark:border-white/10 dark:bg-white/[0.03]">
                <img
                  src={setupData.qrDataUrl}
                  alt="Authenticator QR কোড"
                  className="h-36 w-36 shrink-0 rounded-xl border border-slate-200 bg-white p-1.5"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="font-bold text-[#072B22] dark:text-white">
                    Google বা Microsoft Authenticator দিয়ে স্ক্যান করুন
                  </p>
                  <div className="flex items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-white px-2.5 py-1.5 font-mono text-[11px] dark:border-white/12 dark:bg-black/25 dark:text-slate-200">
                    <span className="truncate">{setupData.manualSecret}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(setupData.manualSecret).then(() => {
                          setCopiedKey(true);
                          window.setTimeout(() => setCopiedKey(false), 2000);
                        });
                      }}
                      className="shrink-0 font-sans font-bold text-[#059669]"
                    >
                      {copiedKey ? 'কপিড' : 'কপি'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={10}
                  value={enableCode}
                  onChange={(e) => setEnableCode(e.target.value)}
                  placeholder="অ্যাপের ৬-অঙ্কের কোড"
                  className={`${ADMIN_INPUT_CLS} !min-h-[38px] max-w-[200px] text-center font-mono font-bold tracking-widest`}
                />
                <button
                  type="button"
                  disabled={enableBusy}
                  onClick={() => void handleConfirmEnable2fa()}
                  className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
                >
                  {enableBusy ? 'যাচাই হচ্ছে…' : 'যাচাই ও চালু করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => setSetupData(null)}
                  className="min-h-[38px] rounded-xl border border-[#10231C]/12 px-3 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:text-slate-300"
                >
                  বাতিল
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={setupBusy}
              onClick={() => void handleStart2faSetup()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60 dark:bg-emerald-600"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{setupBusy ? 'প্রস্তুত হচ্ছে…' : '২-ধাপ যাচাই চালু করুন'}</span>
            </button>
          )}
        </section>

        {/* 3B. Optional Admin IP Allowlist */}
        <section className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
              <Globe className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
              <span>IP অনুমোদন তালিকা</span>
            </h2>
            <AdminToggleSwitch
              checked={ipEnabled}
              tone="emerald"
              ariaLabel="IP অনুমোদন তালিকা চালু বা বন্ধ"
              onChange={(next) => setIpEnabled(next)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10231C]/8 bg-[#F7FAF8] px-3 py-2 text-xs dark:border-white/8 dark:bg-white/[0.03]">
            <span className="text-[#47635A] dark:text-slate-300">
              বর্তমান IP:{' '}
              <strong className="font-mono text-[#072B22] tabular-nums dark:text-white">
                {securityOverview?.callerIp || 'অজানা'}
              </strong>
            </span>
            {securityOverview?.callerIp && !ipList.includes(securityOverview.callerIp) && (
              <button
                type="button"
                onClick={() => setIpList((prev) => [...prev, securityOverview.callerIp])}
                className="font-bold text-[#059669] hover:underline dark:text-emerald-400"
              >
                + বর্তমান IP যোগ করুন
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newIpInput}
              onChange={(e) => setNewIpInput(e.target.value)}
              placeholder="উদাহরণ: 103.10.20.5 বা 103.10.20.0/24"
              className={`${ADMIN_INPUT_CLS} !min-h-[38px] font-mono !text-xs`}
            />
            <button
              type="button"
              onClick={handleAddIp}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>যোগ</span>
            </button>
          </div>

          {ipList.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {ipList.map((ip) => (
                <span
                  key={ip}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-white px-2.5 py-1 font-mono text-xs text-[#072B22] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-100"
                >
                  <span>{ip}</span>
                  <button
                    type="button"
                    aria-label={`${ip} সরান`}
                    onClick={() => setIpList((prev) => prev.filter((item) => item !== ip))}
                    className="text-rose-600 hover:text-rose-800 dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={ipSaving}
            onClick={() => void handleSaveAllowlist()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{ipSaving ? 'সংরক্ষণ হচ্ছে…' : 'IP নীতি সংরক্ষণ'}</span>
          </button>
        </section>
      </div>

      {/* 4. OWN ACCOUNT SECURITY (Cleanly Separated) */}
      <div className="space-y-4 border-t border-[#10231C]/10 pt-4 dark:border-white/10">
        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold">ইমেইল যাচাই বাকি আছে — অ্যাকাউন্ট নিরাপত্তার জন্য যাচাই করুন</p>
                <p className="mt-0.5 text-amber-900">
                  <strong>{maskEmail(firebaseUser.email || '')}</strong> ঠিকানায় যাচাই লিংক পাঠিয়ে “অবস্থা যাচাই” চাপুন।
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void onSendVerifyEmail()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                <MailCheck className="h-3.5 w-3.5" />
                {verifyBusy ? 'পাঠানো হচ্ছে…' : 'যাচাই লিংক পাঠান'}
              </button>
              <button
                type="button"
                disabled={verifyCheckBusy}
                onClick={() => void onCheckVerifyEmail()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${verifyCheckBusy ? 'animate-spin' : ''}`} />
                অবস্থা যাচাই
              </button>
            </div>
          </div>
        )}

        <LoginSecuritySection onToast={onToast} />

        <SuperAdminSessionsSection
          sessions={sessions}
          currentSessionId={currentSessionId}
          loadingSessions={loadingSessions}
          loginLogs={loginHistoryLogs}
          loadingLogs={loadingAuditLogs}
          onRevokeSession={onRevokeSession}
          onRefreshSessions={onRefreshSessions}
        />
      </div>

      {/* Disable 2FA Verification Modal */}
      <AdminConfirmModal
        open={disableModalOpen}
        title="২-ধাপ যাচাই বন্ধ করবেন?"
        message="নিরাপত্তার জন্য আপনার বর্তমান Authenticator কোড বা একটি অব্যবহৃত ব্যাকআপ কোড দিন।"
        confirmText="বন্ধ করুন"
        tone="danger"
        busy={disableBusy}
        onConfirm={() => void handleConfirmDisable2fa()}
        onCancel={() => setDisableModalOpen(false)}
      >
        <input
          type="text"
          value={disableCode}
          onChange={(e) => setDisableCode(e.target.value)}
          placeholder="১২৩৪৫৬ বা ABCD-1234"
          className={`${ADMIN_INPUT_CLS} text-center font-mono font-bold tracking-widest`}
        />
      </AdminConfirmModal>
    </div>
  );
}
