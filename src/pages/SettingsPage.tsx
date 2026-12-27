import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, ChevronRight, CreditCard, DatabaseBackup, Globe, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useSettings, type NotificationPrefs } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { useRoleView } from '../context/RoleViewContext';
import { logClubAudit } from '../lib/audit';
import { formatMemberLimitBn, getPlanNameBn, toBanglaDigits } from '../lib/format';
import { isPresidentOnly } from '../lib/rolePermissions';
import { getDaysRemaining, getEffectiveClubStatus, SUBSCRIPTION_STATUS_LABELS } from '../types/platform';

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
  const { profile, firebaseUser } = useAuth();
  const { effectiveRole } = useRoleView();
  const { activeClub, platformSettings } = usePlatform();
  const sellModeEnabled = Boolean(platformSettings.sellModeEnabled);
  const isPresident = isPresidentOnly(effectiveRole);
  const effectiveStatus = activeClub ? getEffectiveClubStatus(activeClub) : null;
  const daysLeft = activeClub ? getDaysRemaining(activeClub) : null;
  const [pushLoading, setPushLoading] = useState(false);
  const [section, setSection] = useState<'all' | 'appearance' | 'notifications' | 'billing'>('all');
  const [savedNotice, setSavedNotice] = useState(false);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const togglePref = (key: keyof NotificationPrefs) => {
    updateNotifPrefs({ [key]: !notifPrefs[key] });
    flashSaved();
  };

  const handleEnablePush = async () => {
    setPushLoading(true);
    try {
      const res = await requestBrowserPushPermission();
      onToast?.(res.ok ? 'success' : 'error', res.message);
    } finally {
      setPushLoading(false);
    }
  };

  const handleLanguageChange = (next: 'bn' | 'en') => {
    setLanguage(next);
    flashSaved();
    if (firebaseUser && profile) {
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

  const notifItems: Array<{ key: keyof NotificationPrefs; bnTitle: string; enTitle: string; bnSub: string; enSub: string }> = [
    { key: 'notices', bnTitle: 'নোটিশ', enTitle: 'Notices', bnSub: 'নতুন ক্লাব নোটিশ ও ঘোষণা', enSub: 'New club notices and announcements' },
    { key: 'meetings', bnTitle: 'সভা ও RSVP', enTitle: 'Meetings & RSVP', bnSub: 'সভার সময়সূচি ও উপস্থিতি আপডেট', enSub: 'Meeting schedules and attendance updates' },
    { key: 'dues', bnTitle: 'চাঁদা ও বকেয়া', enTitle: 'Dues & Receipts', bnSub: 'মাসিক চাঁদা রিমাইন্ডার ও রসিদ', enSub: 'Monthly dues reminders and receipts' },
    { key: 'events', bnTitle: 'অনুষ্ঠান ও খেলা', enTitle: 'Events & Sports', bnSub: 'নতুন অনুষ্ঠান ও ম্যাচের আপডেট', enSub: 'Upcoming events and match updates' },
    { key: 'blood', bnTitle: 'জরুরি রক্তের ডাক', enTitle: 'Urgent Blood Requests', bnSub: 'আপনার গ্রুপের রক্তের জরুরি অনুরোধ', enSub: 'Urgent requests matching your blood group' },
    { key: 'approvals', bnTitle: 'অনুমোদন ও আবেদন', enTitle: 'Approvals & Applications', bnSub: 'কমিটির জন্য পেন্ডিং অনুমোদন অ্যালার্ট', enSub: 'Pending approval alerts for committee' },
  ];

  return (
    <div className="space-y-5 pb-16 lg:space-y-6">
      <section className="glass-surface rounded-[24px] p-5 space-y-4 lg:p-6">
        <div>
          <h1 className="text-2xl font-bold text-[#10231C]">
            {t('সেটিংস', 'Settings')}
          </h1>
          <p className="mt-1 text-sm text-[#47635A]">
            {t(
              'ভাষা, ডার্ক মোড এবং বিজ্ঞপ্তির পছন্দ — আপনার অ্যাকাউন্টের জন্য সংরক্ষিত থাকে।',
              'Language, dark mode, and notification preferences are saved per user.',
            )}
          </p>
        </div>

        {/* Sub-navigation section tabs */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', bn: 'সব সেটিংস', en: 'All' },
              { id: 'appearance', bn: 'ভাষা ও থিম', en: 'Language & Theme' },
              { id: 'notifications', bn: 'বিজ্ঞপ্তি', en: 'Notifications' },
              ...(isPresident
                ? [
                    sellModeEnabled
                      ? { id: 'billing' as const, bn: 'প্ল্যান ও ব্যাকআপ', en: 'Plan & Backup' }
                      : { id: 'billing' as const, bn: 'ব্যাকআপ ও এক্সপোর্ট', en: 'Backup & Export' },
                  ]
                : []),
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-4 text-xs font-semibold transition-colors ${
                section === item.id
                  ? 'border-[#059669] bg-[#059669] text-white'
                  : 'border-[#10231C]/12 bg-white text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {t(item.bn, item.en)}
            </button>
          ))}
        </div>
      </section>

      {(section === 'all' || section === 'appearance') && (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Language */}
        <section className="list-card rounded-[22px] p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C]">
                {t('ভাষা নির্বাচন', 'Language')}
              </h2>
              <p className="text-xs text-[#47635A]">
                {t('ব্র্যান্ড নাম ও আপনার ডেটা কখনো অনুবাদ হয় না।', 'Brand names and user data are never translated.')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleLanguageChange('bn')}
              className={`tap-scale flex min-h-[52px] items-center justify-center rounded-2xl border px-4 text-sm font-bold transition-colors ${
                language === 'bn'
                  ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                  : 'border-[#10231C]/12 bg-white/80 text-[#10231C] hover:border-[#059669]/50'
              }`}
            >
              বাংলা (Default)
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`tap-scale flex min-h-[52px] items-center justify-center rounded-2xl border px-4 text-sm font-bold transition-colors ${
                language === 'en'
                  ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                  : 'border-[#10231C]/12 bg-white/80 text-[#10231C] hover:border-[#059669]/50'
              }`}
            >
              English
            </button>
          </div>
        </section>

        {/* Theme */}
        <section className="list-card rounded-[22px] p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
              {theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C]">
                {t('থিম ও ডার্ক মোড', 'Appearance & Dark Mode')}
              </h2>
              <p className="text-xs text-[#47635A]">
                {t('রাতে আরামদায়ক ব্যবহারের জন্য ডার্ক মোড বেছে নিন।', 'Choose dark mode for comfortable night reading.')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => { setTheme('light'); flashSaved(); }}
              className={`tap-scale flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-bold transition-colors ${
                theme === 'light'
                  ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                  : 'border-[#10231C]/12 bg-white/80 text-[#10231C] hover:border-[#059669]/50'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>{t('লাইট মোড', 'Light')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setTheme('dark'); flashSaved(); }}
              className={`tap-scale flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-bold transition-colors ${
                theme === 'dark'
                  ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                  : 'border-[#10231C]/12 bg-white/80 text-[#10231C] hover:border-[#059669]/50'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>{t('ডার্ক মোড', 'Dark')}</span>
            </button>
          </div>
        </section>
      </div>
      )}

      {/* Notification Preferences */}
      {(section === 'all' || section === 'notifications') && (
      <section className="list-card rounded-[22px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C]">
                {t('বিজ্ঞপ্তির ধরন', 'Notification Preferences')}
              </h2>
              <p className="text-xs text-[#47635A]">
                {t('কোন কোন আপডেট নোটিফিকেশন সেন্টারে দেখতে চান তা নির্ধারণ করুন।', 'Control which updates appear in your notification centre.')}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={pushLoading || pushSupport === 'unsupported'}
            onClick={() => void handleEnablePush()}
            className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {pushSupport === 'granted'
                ? t('ওয়েব পুশ চালু আছে', 'Web Push Enabled')
                : pushSupport === 'unsupported'
                  ? t('পুশ সাপোর্ট নেই', 'Push Unsupported')
                  : t('ওয়েব পুশ চালু করুন', 'Enable Web Push')}
            </span>
          </button>
        </div>

        <div className="divide-y divide-[#10231C]/8">
          {notifItems.map((item) => {
            const enabled = Boolean(notifPrefs[item.key]);
            return (
              <div
                key={item.key}
                className="flex min-h-[60px] items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#10231C]">
                    {t(item.bnTitle, item.enTitle)}
                  </p>
                  <p className="text-xs text-[#47635A]">
                    {t(item.bnSub, item.enSub)}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => togglePref(item.key)}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${
                    enabled ? 'bg-[#059669]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      enabled ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* Club Plan / Billing Summary & Data Export — President only */}
      {isPresident && (section === 'all' || section === 'billing') && (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {sellModeEnabled && activeClub && effectiveStatus && (
          <section className="list-card rounded-[22px] p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#10231C]">
                  {t('ক্লাব প্ল্যান ও বিলিং', 'Club Plan & Billing')}
                </h2>
                <p className="text-xs text-[#47635A]">
                  {getPlanNameBn(activeClub.planName || activeClub.planId)} · {SUBSCRIPTION_STATUS_LABELS[effectiveStatus]}
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50/75 px-4 py-3 text-sm text-[#065F46]">
              <p className="font-semibold">
                {daysLeft === null
                  ? t('আজীবন ফ্রি অ্যাক্সেস সক্রিয় আছে', 'Lifetime free access is active')
                  : daysLeft > 0
                    ? t(`মেয়াদ বাকি: ${toBanglaDigits(daysLeft)} দিন`, `${daysLeft} days remaining`)
                    : t('মেয়াদ শেষ — প্ল্যান নবায়ন করুন', 'Expired — please renew plan')}
              </p>
              <p className="mt-0.5 text-xs text-[#47635A]">
                {t(`সদস্য সীমা: ${formatMemberLimitBn(activeClub.memberLimit, false)}`, `Member limit: ${activeClub.memberLimit >= 99999 ? 'Unlimited' : activeClub.memberLimit}`)}
              </p>
            </div>
          </section>
        )}

        {isPresident && (
          <Link
            to="/backup"
            className="list-card card-hover flex items-center justify-between gap-4 rounded-[22px] p-5"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
                <DatabaseBackup className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#10231C]">
                  {t('ডেটা ব্যাকআপ ও এক্সপোর্ট', 'Data Backup & Export')}
                </h2>
                <p className="text-xs text-[#47635A]">
                  {t('ক্লাবের সব তথ্য JSON ও CSV হিসেবে ডাউনলোড করুন।', 'Download all club records as JSON or CSV.')}
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
          </Link>
        )}
      </div>
      )}

      {/* Sticky auto-save confirmation bar */}
      <div
        className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 transition-all duration-200 md:bottom-6 ${
          savedNotice
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-3 opacity-0'
        }`}
        aria-live="polite"
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-300" />
          <span>{t('পরিবর্তন স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়েছে', 'Preferences saved automatically')}</span>
        </div>
      </div>
    </div>
  );
}
