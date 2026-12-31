import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Download,
  FileSpreadsheet,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { db } from '../lib/firebase';
import { useSettings, type NotificationPrefs } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useInventory } from '../context/InventoryContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { usePlatform } from '../context/PlatformContext';
import { useRoleView } from '../context/RoleViewContext';
import { logClubAudit } from '../lib/audit';
import { downloadCsv, downloadJson } from '../lib/export';
import { formatMemberLimitBn, getPlanNameBn, toBanglaDigits } from '../lib/format';
import { isPresidentOnly } from '../lib/rolePermissions';
import { matchesAllWords } from '../lib/search';
import {
  getDaysRemaining,
  getEffectiveClubStatus,
  SUBSCRIPTION_STATUS_LABELS,
} from '../types/platform';

export const LAST_BACKUP_STORAGE_KEY = 'clubmanager_last_backup_at';

function readLastBackupDate(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeLastBackupDate(iso: string): void {
  try {
    window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, iso);
  } catch {
    // ignore storage errors
  }
}

function formatBackupDateLabel(iso: string | null, lang: 'bn' | 'en'): string {
  if (!iso) return lang === 'en' ? 'Not backed up yet' : 'এখনও ব্যাকআপ নেওয়া হয়নি';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return lang === 'en' ? 'Not backed up yet' : 'এখনও ব্যাকআপ নেওয়া হয়নি';
  return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

interface SettingsPageProps {
  onToast?: (type: 'success' | 'error', text: string) => void;
}

export function SettingsPage({ onToast }: SettingsPageProps) {
  const {
    language,
    theme,
    notifPrefs,
    setLanguage,
    setTheme,
    updateNotifPrefs,
    requestBrowserPushPermission,
    pushSupport,
    t,
  } = useSettings();
  const { profile, firebaseUser, clubProfile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const { effectiveRole } = useRoleView();
  const { activeClub, platformSettings } = usePlatform();
  const { members } = useMembers();
  const { entries, funds } = useFinance();
  const { notices, meetings, decisions } = useNoticeMeeting();
  const { events } = useEvents();
  const { items: inventoryItems, issues: inventoryIssues } = useInventory();

  const sellModeEnabled = Boolean(platformSettings.sellModeEnabled);
  const isPresident = isPresidentOnly(effectiveRole);
  const effectiveStatus = activeClub ? getEffectiveClubStatus(activeClub) : null;
  const daysLeft = activeClub ? getDaysRemaining(activeClub) : null;

  const [query, setQuery] = useState('');
  const [pushLoading, setPushLoading] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => readLastBackupDate());
  const [savedNotice, setSavedNotice] = useState(false);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const togglePref = (key: keyof NotificationPrefs) => {
    updateNotifPrefs({ [key]: !notifPrefs[key] });
    if (!isDemo) flashSaved();
  };

  const handleEnablePush = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    setPushLoading(true);
    try {
      const res = await requestBrowserPushPermission();
      onToast?.(res.ok ? 'success' : 'error', res.message);
    } finally {
      setPushLoading(false);
    }
  };

  const handleLanguageChange = (next: 'bn' | 'en') => {
    if (next === language) return;
    setLanguage(next);
    flashSaved();
    if (!isDemo && firebaseUser && profile) {
      void logClubAudit({
        action: 'language_changed',
        category: 'settings',
        summary: `ভাষা পরিবর্তন: ${next === 'en' ? 'English' : 'বাংলা'}`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'সদস্য',
        actorRole: profile.role || '',
      });
    }
  };

  const handleThemeChange = (next: 'light' | 'dark') => {
    if (next === theme) return;
    setTheme(next);
    flashSaved();
  };

  const stamp = new Date().toISOString().slice(0, 10);

  const handleQuickJsonBackup = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile) return;
    setBackupBusy(true);
    try {
      const [docsSnap, historySnap] = await Promise.all([
        getDocs(collection(db, 'clubDocuments')).catch(() => null),
        getDocs(collection(db, 'committeeHistory')).catch(() => null),
      ]);
      const nowIso = new Date().toISOString();
      const payload = {
        exportedAt: nowIso,
        clubProfile: clubProfile || null,
        counts: {
          members: members.length,
          funds: funds.length,
          moneyEntries: entries.length,
          notices: notices.length,
          meetings: meetings.length,
          decisions: decisions.length,
          events: events.length,
          inventoryItems: inventoryItems.length,
          inventoryIssues: inventoryIssues.length,
          documents: docsSnap?.size ?? 0,
          committeeHistory: historySnap?.size ?? 0,
        },
        members,
        funds,
        moneyEntries: entries,
        notices,
        meetings,
        decisions,
        events,
        inventoryItems,
        inventoryIssues,
        documents: docsSnap
          ? docsSnap.docs.map((d) => ({ id: d.id, ...d.data(), dataUrl: undefined }))
          : [],
        committeeHistory: historySnap
          ? historySnap.docs.map((d) => ({ id: d.id, ...d.data() }))
          : [],
      };
      downloadJson(`club-full-backup-${stamp}.json`, payload);
      writeLastBackupDate(nowIso);
      setLastBackupAt(nowIso);
      void logClubAudit({
        action: 'full_backup_exported',
        category: 'backup',
        summary: `সম্পূর্ণ ক্লাব ব্যাকআপ (JSON) ডাউনলোড — ${members.length} সদস্য, ${entries.length} লেনদেন`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'সভাপতি',
        actorRole: profile.role || '',
      });
      onToast?.('success', 'JSON ব্যাকআপ ডাউনলোড হয়েছে।');
    } catch {
      onToast?.('error', 'ব্যাকআপ তৈরি করা যায়নি।');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleQuickCsv = (kind: 'members' | 'entries') => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    const nowIso = new Date().toISOString();
    if (kind === 'members') {
      downloadCsv(
        `members-${stamp}.csv`,
        ['memberNumber', 'name', 'role', 'mobile', 'email', 'bloodGroup', 'address', 'status'],
        members.map((m) => [
          m.memberNumber,
          m.name,
          m.role,
          m.mobile,
          m.email || '',
          m.bloodGroup,
          m.address || '',
          m.status,
        ]),
      );
      onToast?.('success', 'সদস্য CSV ডাউনলোড হয়েছে।');
    } else {
      downloadCsv(
        `money-entries-${stamp}.csv`,
        ['date', 'type', 'status', 'amount', 'fundId', 'category', 'personName', 'paymentMethod', 'note'],
        entries.map((e) => [
          e.date,
          e.type,
          e.status,
          e.amount,
          e.fundId,
          e.category,
          e.personName || '',
          e.paymentMethod,
          e.note || '',
        ]),
      );
      onToast?.('success', 'লেনদেন CSV ডাউনলোড হয়েছে।');
    }
    writeLastBackupDate(nowIso);
    setLastBackupAt(nowIso);
  };

  const notifItems: Array<{
    key: keyof NotificationPrefs;
    bn: string;
    en: string;
    keywords: string;
  }> = [
    { key: 'notices', bn: 'নোটিশ', en: 'Notices', keywords: 'notice announcement ঘোষণা' },
    { key: 'meetings', bn: 'সভা ও RSVP', en: 'Meetings & RSVP', keywords: 'meeting rsvp মিটিং' },
    { key: 'dues', bn: 'চাঁদা ও বকেয়া', en: 'Dues & Receipts', keywords: 'dues chanda receipt বকেয়া' },
    { key: 'events', bn: 'অনুষ্ঠান ও খেলা', en: 'Events & Sports', keywords: 'event sports match ম্যাচ' },
    { key: 'blood', bn: 'জরুরি রক্তের ডাক', en: 'Urgent Blood', keywords: 'blood donor রক্ত' },
    { key: 'approvals', bn: 'অনুমোদন ও আবেদন', en: 'Approvals', keywords: 'approval application আবেদন' },
  ];

  const q = query.trim();

  const showLanguage = useMemo(
    () => !q || matchesAllWords(['ভাষা', 'language', 'বাংলা', 'english', 'lang', 'theme'], q),
    [q],
  );
  const showTheme = useMemo(
    () => !q || matchesAllWords(['থিম', 'ডার্ক মোড', 'লাইট', 'theme', 'dark', 'light', 'appearance'], q),
    [q],
  );
  const showAppearanceCard = showLanguage || showTheme;

  const filteredNotifs = useMemo(() => {
    if (!q) return notifItems;
    if (matchesAllWords(['বিজ্ঞপ্তি', 'notification', 'push', 'পুশ', 'alert'], q)) {
      return notifItems;
    }
    return notifItems.filter((item) =>
      matchesAllWords([item.bn, item.en, item.keywords], q),
    );
  }, [q]);

  const showPushInHeader =
    !q || matchesAllWords(['বিজ্ঞপ্তি', 'notification', 'ওয়েব পুশ', 'web push', 'push'], q);
  const showNotifCard = filteredNotifs.length > 0 || showPushInHeader;

  const showBackupCard =
    isPresident &&
    (!q ||
      matchesAllWords(
        ['ব্যাকআপ', 'এক্সপোর্ট', 'backup', 'export', 'json', 'csv', 'download', 'ডাউনলোড'],
        q,
      ));

  const showPlanCard =
    isPresident &&
    sellModeEnabled &&
    Boolean(activeClub && effectiveStatus) &&
    (!q ||
      matchesAllWords(
        ['প্ল্যান', 'বিলিং', 'সাবস্ক্রিপশন', 'plan', 'billing', 'subscription'],
        q,
      ));

  const nothingMatched = !showAppearanceCard && !showNotifCard && !showBackupCard && !showPlanCard;

  return (
    <div className="space-y-4 pb-16">
      {/* Top Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('সেটিংস খুঁজুন…', 'Search settings…')}
          aria-label={t('সেটিংস খুঁজুন', 'Search settings')}
          className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-9 text-sm text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15 dark:border-emerald-200/15 dark:bg-[#0D221B] dark:text-white"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t('খোঁজ মুছুন', 'Clear search')}
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#47635A] hover:bg-[#F3F6F5] dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Language & Theme — compact segmented controls */}
      {showAppearanceCard && (
        <section className="list-card rounded-[20px] p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
            {showLanguage && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-[#10231C] dark:text-white">
                  {t('ভাষা', 'Language')}
                </span>
                <div
                  className="grid w-44 shrink-0 grid-cols-2 gap-1 rounded-xl bg-[#F3F6F5] p-1 dark:bg-white/8"
                  role="group"
                  aria-label={t('ভাষা নির্বাচন', 'Language selection')}
                >
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('bn')}
                    className={`tap-scale min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                      language === 'bn'
                        ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#065F46] dark:text-white'
                        : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/70'
                    }`}
                  >
                    বাংলা
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('en')}
                    className={`tap-scale min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                      language === 'en'
                        ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#065F46] dark:text-white'
                        : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/70'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>
            )}

            {showTheme && (
              <div className="flex items-center justify-between gap-3 sm:border-l sm:border-[#10231C]/8 sm:pl-6 dark:sm:border-emerald-200/12">
                <span className="text-sm font-bold text-[#10231C] dark:text-white">
                  {t('থিম', 'Theme')}
                </span>
                <div
                  className="grid w-44 shrink-0 grid-cols-2 gap-1 rounded-xl bg-[#F3F6F5] p-1 dark:bg-white/8"
                  role="group"
                  aria-label={t('থিম নির্বাচন', 'Theme selection')}
                >
                  <button
                    type="button"
                    onClick={() => handleThemeChange('light')}
                    className={`tap-scale inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold transition-colors ${
                      theme === 'light'
                        ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#065F46] dark:text-white'
                        : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/70'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('লাইট', 'Light')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleThemeChange('dark')}
                    className={`tap-scale inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold transition-colors ${
                      theme === 'dark'
                        ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#065F46] dark:text-white'
                        : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/70'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('ডার্ক', 'Dark')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Notifications — compact 2-column grid */}
      {showNotifCard && (
        <section className="list-card rounded-[20px] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-sm font-bold text-[#10231C] dark:text-white">
              {t('বিজ্ঞপ্তি', 'Notifications')}
            </h2>
            <button
              type="button"
              disabled={pushLoading || pushSupport === 'unsupported'}
              onClick={() => void handleEnablePush()}
              className={`tap-scale inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                pushSupport === 'granted'
                  ? 'border-[#059669]/25 bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200'
                  : 'border-[#059669] bg-[#059669] text-white hover:bg-[#065F46]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {pushSupport === 'granted'
                  ? t('ওয়েব পুশ চালু', 'Web Push On')
                  : pushSupport === 'unsupported'
                    ? t('পুশ সাপোর্ট নেই', 'Unsupported')
                    : t('ওয়েব পুশ চালু করুন', 'Enable Web Push')}
              </span>
            </button>
          </div>

          {filteredNotifs.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
              {filteredNotifs.map((item) => {
                const enabled = Boolean(notifPrefs[item.key]);
                return (
                  <div
                    key={item.key}
                    className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] px-3.5 py-2 dark:border-emerald-200/10 dark:bg-white/5"
                  >
                    <span className="truncate text-sm font-medium text-[#10231C] dark:text-white">
                      {t(item.bn, item.en)}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={t(item.bn, item.en)}
                      onClick={() => togglePref(item.key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        enabled ? 'bg-[#059669]' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          enabled ? 'translate-x-[22px]' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Backup & Export — President only */}
      {showBackupCard && (
        <section className="list-card rounded-[20px] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#10231C] dark:text-white">
              {t('ব্যাকআপ ও এক্সপোর্ট', 'Backup & Export')}
            </h2>
            <span className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">
              {t('শেষ ব্যাকআপ:', 'Last backup:')} {formatBackupDateLabel(lastBackupAt, language)}
            </span>
          </div>

          <div className="grid grid-cols-2 divide-x divide-y divide-[#10231C]/8 overflow-hidden rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] sm:grid-cols-4 sm:divide-y-0 dark:divide-emerald-200/10 dark:border-emerald-200/10 dark:bg-white/5">
            <div className="px-3 py-2.5">
              <p className="text-[11px] font-medium text-[#47635A] dark:text-emerald-100/70">
                {t('সদস্য', 'Members')}
              </p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C] dark:text-white">
                {language === 'en' ? members.length : toBanglaDigits(members.length)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] font-medium text-[#47635A] dark:text-emerald-100/70">
                {t('লেনদেন', 'Transactions')}
              </p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C] dark:text-white">
                {language === 'en' ? entries.length : toBanglaDigits(entries.length)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] font-medium text-[#47635A] dark:text-emerald-100/70">
                {t('তহবিল', 'Funds')}
              </p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C] dark:text-white">
                {language === 'en' ? funds.length : toBanglaDigits(funds.length)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] font-medium text-[#47635A] dark:text-emerald-100/70">
                {t('নোটিশ ও ইভেন্ট', 'Notices & Events')}
              </p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C] dark:text-white">
                {language === 'en'
                  ? notices.length + events.length
                  : toBanglaDigits(notices.length + events.length)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => void handleQuickJsonBackup()}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{backupBusy ? t('প্রস্তুত হচ্ছে…', 'Preparing…') : t('JSON ব্যাকআপ', 'JSON Backup')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickCsv('members')}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/5 dark:text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              <span>{t('সদস্য CSV', 'Members CSV')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickCsv('entries')}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/5 dark:text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              <span>{t('লেনদেন CSV', 'Ledger CSV')}</span>
            </button>
            <Link
              to="/backup"
              className="ml-auto inline-flex min-h-[38px] items-center gap-1 px-2 text-xs font-semibold text-[#065F46] hover:underline dark:text-emerald-300"
            >
              <span>{t('সব এক্সপোর্ট', 'All Exports')}</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* Club Plan & Billing — compact row (President only, when sell mode on) */}
      {showPlanCard && activeClub && effectiveStatus && (
        <section className="list-card flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
              <CreditCard className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#10231C] dark:text-white">
                {getPlanNameBn(activeClub.planName || activeClub.planId)} · {SUBSCRIPTION_STATUS_LABELS[effectiveStatus]}
              </p>
              <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
                {t(
                  `সদস্য সীমা: ${formatMemberLimitBn(activeClub.memberLimit, false)}`,
                  `Member limit: ${activeClub.memberLimit >= 99999 ? 'Unlimited' : activeClub.memberLimit}`,
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-bold tabular-nums text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
              {daysLeft === null
                ? t('আজীবন ফ্রি', 'Lifetime Free')
                : daysLeft > 0
                  ? t(`${toBanglaDigits(daysLeft)} দিন বাকি`, `${daysLeft}d left`)
                  : t('মেয়াদ শেষ', 'Expired')}
            </span>
            <Link
              to="/pricing"
              className="tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5] dark:border-emerald-200/15 dark:bg-white/5 dark:text-emerald-200"
            >
              <span>{t('প্যাকেজ দেখুন', 'View Plans')}</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* App Install — always available when not installed/standalone */}
      <section className="list-card flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt="Club Manager"
            className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#10231C] dark:text-white">
              {t('Club Manager install করুন', 'Install Club Manager')}
            </p>
            <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
              {t('ফোন বা কম্পিউটারের হোম স্ক্রিন থেকে এক ট্যাপে খুলুন', 'Open quickly from your home screen or desktop')}
            </p>
          </div>
        </div>
        <PWAInstallButton compact alwaysShow />
      </section>

      {nothingMatched && (
        <div className="list-card rounded-[16px] px-4 py-6 text-center text-sm font-medium text-[#47635A]">
          {t('কোনো সেটিংস পাওয়া যায়নি', 'No matching settings found')}
        </div>
      )}

      {/* Auto-save confirmation */}
      <div
        className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 transition-all duration-200 md:bottom-6 ${
          savedNotice
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-3 opacity-0'
        }`}
        aria-live="polite"
      >
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#064E3B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span>{t('সংরক্ষিত হয়েছে', 'Saved')}</span>
        </div>
      </div>
    </div>
  );
}
