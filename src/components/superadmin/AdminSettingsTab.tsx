import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  Plug,
  RotateCcw,
  Sliders,
  Upload,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { BrandMark } from '../BrandMark';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import {
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_PLATFORM_SETTINGS,
  type ClubRecord,
  type PlatformPaymentMethod,
  type PlatformSettings,
} from '../../types/platform';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminConfirmModal,
  AdminStickySaveBar,
  AdminToggleSwitch,
} from './AdminUI';
import { PayVerifyGatewayCard } from './PayVerifyGatewayCard';

export type SettingsSectionId = 'switches' | 'payments' | 'gateway' | 'support' | 'identity' | 'counters' | 'legal';

interface SwitchPendingChange {
  key: 'sellModeEnabled' | 'demoEnabled' | 'facebookLoginEnabled' | 'maintenanceMode' | 'newClubsEnabled';
  label: string;
  nextValue: boolean;
  message: string;
  tone: 'emerald' | 'warning' | 'danger';
}

interface AdminSettingsTabProps {
  platformSettings: PlatformSettings;
  platformLogoUrl: string | null;
  platformFaviconUrl: string | null;
  clubs: ClubRecord[];
  usersCount: number;
  adminUid: string;
  focusSection?: { section: SettingsSectionId; nonce: number } | null;
  onUploadLogo: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onWriteAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onInvalidateSeo: () => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

function normalizePaymentMethods(raw?: PlatformPaymentMethod[]): PlatformPaymentMethod[] {
  const byId = new Map<string, PlatformPaymentMethod>();
  if (Array.isArray(raw)) {
    raw.forEach((m) => {
      if (m && m.id) byId.set(m.id, m);
    });
  }
  return DEFAULT_PAYMENT_METHODS.map((def) => {
    const saved = byId.get(def.id);
    if (!saved) return { ...def };
    return {
      ...def,
      enabled: Boolean(saved.enabled),
      number: String(saved.number || ''),
      accountName: String(saved.accountName || ''),
      accountType: String(saved.accountType || def.accountType),
      ...(def.id === 'bank' ? { branchName: String(saved.branchName || '') } : {}),
    };
  });
}

function maskNumber(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 5) return clean ? '***' : '';
  return `${clean.slice(0, 3)}${'*'.repeat(Math.min(5, Math.max(2, clean.length - 6)))}${clean.slice(-3)}`;
}

function buildSnapshot(s: PlatformSettings) {
  return JSON.stringify({
    appName: (s.appName || '').trim(),
    tagline: (s.tagline || '').trim(),
    sellModeEnabled: Boolean(s.sellModeEnabled),
    pricingVisible: Boolean(s.sellModeEnabled && s.pricingVisible),
    demoEnabled: s.demoEnabled !== false,
    facebookLoginEnabled: Boolean(s.facebookLoginEnabled),
    maintenanceMode: Boolean(s.maintenanceMode),
    maintenanceMessage: (s.maintenanceMessage || '').trim(),
    newClubsEnabled: s.newClubsEnabled !== false,
    backupSchedule: s.backupSchedule || 'off',
    supportEmail: (s.supportEmail || '').trim(),
    supportMobile: (s.supportMobile || '').trim(),
    supportWhatsapp: (s.supportWhatsapp || '').trim(),
    supportFacebook: (s.supportFacebook || '').trim(),
    paymentMethods: normalizePaymentMethods(s.paymentMethods),
    privacyText: (s.privacyText || '').trim(),
    termsText: (s.termsText || '').trim(),
    landingStatClubsAuto: s.landingStatClubsAuto !== false,
    landingStatMembersAuto: s.landingStatMembersAuto !== false,
    landingStatDistrictsAuto: s.landingStatDistrictsAuto !== false,
    landingStatClubs: Math.max(0, Math.floor(Number(s.landingStatClubs || 0))),
    landingStatMembers: Math.max(0, Math.floor(Number(s.landingStatMembers || 0))),
    landingStatDistricts: Math.max(0, Math.floor(Number(s.landingStatDistricts || 0))),
  });
}

export function AdminSettingsTab({
  platformSettings,
  platformLogoUrl,
  platformFaviconUrl,
  clubs,
  usersCount,
  adminUid,
  focusSection,
  onUploadLogo,
  onWriteAudit,
  onInvalidateSeo,
  onToast,
}: AdminSettingsTabProps) {
  const [section, setSection] = useState<SettingsSectionId>(focusSection?.section || 'switches');

  useEffect(() => {
    if (focusSection?.section) {
      setSection(focusSection.section);
    }
  }, [focusSection?.nonce, focusSection?.section]);
  const [draft, setDraft] = useState<PlatformSettings>(() => ({
    ...DEFAULT_PLATFORM_SETTINGS,
    ...platformSettings,
    paymentMethods: normalizePaymentMethods(platformSettings.paymentMethods),
    newClubsEnabled: platformSettings.newClubsEnabled !== false,
    landingStatClubsAuto: platformSettings.landingStatClubsAuto !== false,
    landingStatMembersAuto: platformSettings.landingStatMembersAuto !== false,
    landingStatDistrictsAuto: platformSettings.landingStatDistrictsAuto !== false,
    backupSchedule: platformSettings.backupSchedule || 'off',
  }));
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string>('');
  const [pendingSwitch, setPendingSwitch] = useState<SwitchPendingChange | null>(null);
  const [revealedMethods, setRevealedMethods] = useState<Record<string, boolean>>({});
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Real live counts calculated from Firestore clubs/users
  const realStats = useMemo(() => {
    const clubCount = clubs.length;
    const sumMembers = clubs.reduce((acc, c) => acc + Math.max(0, Number(c.memberCount) || 0), 0);
    const memberCount = Math.max(sumMembers, usersCount);
    const districtSet = new Set(
      clubs.map((c) => (c.district || '').trim()).filter(Boolean),
    );
    return {
      clubs: clubCount,
      members: memberCount,
      districts: districtSet.size,
    };
  }, [clubs, usersCount]);

  // Keep draft synced when upstream settings change while clean
  const savedSnapshot = useMemo(() => buildSnapshot(platformSettings), [platformSettings]);
  const draftSnapshot = useMemo(() => buildSnapshot(draft), [draft]);
  const isDirty = savedSnapshot !== draftSnapshot;

  useEffect(() => {
    if (!isDirty) {
      setDraft({
        ...DEFAULT_PLATFORM_SETTINGS,
        ...platformSettings,
        paymentMethods: normalizePaymentMethods(platformSettings.paymentMethods),
        newClubsEnabled: platformSettings.newClubsEnabled !== false,
        landingStatClubsAuto: platformSettings.landingStatClubsAuto !== false,
        landingStatMembersAuto: platformSettings.landingStatMembersAuto !== false,
        landingStatDistrictsAuto: platformSettings.landingStatDistrictsAuto !== false,
        backupSchedule: platformSettings.backupSchedule || 'off',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedSnapshot]);

  const paymentMethods = useMemo(
    () => normalizePaymentMethods(draft.paymentMethods),
    [draft.paymentMethods],
  );

  const updatePaymentMethod = (
    id: PlatformPaymentMethod['id'],
    patch: Partial<PlatformPaymentMethod>,
  ) => {
    setDraft((prev) => {
      const next = normalizePaymentMethods(prev.paymentMethods).map((m) =>
        m.id === id ? { ...m, ...patch } : m,
      );
      return { ...prev, paymentMethods: next };
    });
  };

  const applyConfirmedSwitch = async () => {
    if (!pendingSwitch) return;
    const { key, label, nextValue } = pendingSwitch;
    setSaving(true);
    try {
      const patch: Record<string, unknown> = {
        [key]: nextValue,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      };
      if (key === 'sellModeEnabled' && !nextValue) {
        patch.pricingVisible = false;
      }
      await setDoc(doc(db, 'platformSettings', 'public'), patch, { merge: true });
      setDraft((prev) => ({
        ...prev,
        [key]: nextValue,
        ...(key === 'sellModeEnabled' && !nextValue ? { pricingVisible: false } : {}),
      }));
      await onWriteAudit(
        'মূল সুইচ পরিবর্তন',
        key,
        label,
        `${label}: ${nextValue ? 'চালু' : 'বন্ধ'}`,
      );
      await onInvalidateSeo();
      setLastSavedAt(new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }));
      onToast('success', `${label} এখন ${nextValue ? 'চালু' : 'বন্ধ'} করা হয়েছে।`);
    } catch {
      onToast('error', 'পরিবর্তন সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
      setPendingSwitch(null);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const cleanMethods = normalizePaymentMethods(draft.paymentMethods).map((m) => ({
        id: m.id,
        label: m.label,
        enabled: m.number.trim() ? Boolean(m.enabled) : false,
        number: m.number.trim().slice(0, 60),
        accountName: m.accountName.trim().slice(0, 80),
        accountType: m.accountType.trim().slice(0, 30),
        ...(m.id === 'bank' ? { branchName: (m.branchName || '').trim().slice(0, 80) } : {}),
      }));

      const legalChanged =
        (draft.privacyText || '').trim() !== (platformSettings.privacyText || '').trim() ||
        (draft.termsText || '').trim() !== (platformSettings.termsText || '').trim();
      const legalUpdatedAt = legalChanged
        ? new Date().toISOString().slice(0, 10)
        : (draft.legalUpdatedAt || platformSettings.legalUpdatedAt || '');

      const clubsAuto = draft.landingStatClubsAuto !== false;
      const membersAuto = draft.landingStatMembersAuto !== false;
      const districtsAuto = draft.landingStatDistrictsAuto !== false;

      const payload: Record<string, unknown> = {
        appName: (draft.appName || '').trim().slice(0, 80) || 'Club Manager',
        tagline: (draft.tagline || '').trim().slice(0, 160),
        supportEmail: (draft.supportEmail || '').trim().slice(0, 120),
        supportMobile: (draft.supportMobile || '').trim().slice(0, 30),
        supportWhatsapp: (draft.supportWhatsapp || '').trim().slice(0, 30),
        supportFacebook: (draft.supportFacebook || '').trim().slice(0, 200),
        maintenanceMessage:
          (draft.maintenanceMessage || '').trim().slice(0, 280) ||
          DEFAULT_PLATFORM_SETTINGS.maintenanceMessage,
        backupSchedule: draft.backupSchedule || 'off',
        paymentMethods: cleanMethods,
        privacyText: (draft.privacyText || '').trim().slice(0, 12000),
        termsText: (draft.termsText || '').trim().slice(0, 12000),
        legalUpdatedAt,
        landingStatClubsAuto: clubsAuto,
        landingStatMembersAuto: membersAuto,
        landingStatDistrictsAuto: districtsAuto,
        landingStatClubs: clubsAuto
          ? realStats.clubs
          : Math.max(0, Math.floor(Number(draft.landingStatClubs || 0))),
        landingStatMembers: membersAuto
          ? realStats.members
          : Math.max(0, Math.floor(Number(draft.landingStatMembers || 0))),
        landingStatDistricts: districtsAuto
          ? realStats.districts
          : Math.max(0, Math.floor(Number(draft.landingStatDistricts || 0))),
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      };

      const changedParts: string[] = [];
      if (payload.appName !== platformSettings.appName || payload.tagline !== platformSettings.tagline) {
        changedParts.push('অ্যাপ পরিচিতি');
      }
      if (
        JSON.stringify(cleanMethods) !==
        JSON.stringify(normalizePaymentMethods(platformSettings.paymentMethods))
      ) {
        changedParts.push('পেমেন্ট মাধ্যম');
      }
      if (
        payload.supportEmail !== (platformSettings.supportEmail || '') ||
        payload.supportMobile !== (platformSettings.supportMobile || '') ||
        payload.supportWhatsapp !== (platformSettings.supportWhatsapp || '') ||
        payload.supportFacebook !== (platformSettings.supportFacebook || '')
      ) {
        changedParts.push('সাপোর্ট ও যোগাযোগ');
      }
      if (legalChanged) changedParts.push('আইনি তথ্য');
      if (
        clubsAuto !== (platformSettings.landingStatClubsAuto !== false) ||
        membersAuto !== (platformSettings.landingStatMembersAuto !== false) ||
        districtsAuto !== (platformSettings.landingStatDistrictsAuto !== false) ||
        payload.landingStatClubs !== Number(platformSettings.landingStatClubs || 0) ||
        payload.landingStatMembers !== Number(platformSettings.landingStatMembers || 0) ||
        payload.landingStatDistricts !== Number(platformSettings.landingStatDistricts || 0)
      ) {
        changedParts.push('ল্যান্ডিং কাউন্টার');
      }
      if (payload.maintenanceMessage !== (platformSettings.maintenanceMessage || '')) {
        changedParts.push('রক্ষণাবেক্ষণ বার্তা');
      }
      if (payload.backupSchedule !== (platformSettings.backupSchedule || 'off')) {
        changedParts.push('ব্যাকআপ সময়সূচি');
      }

      await setDoc(doc(db, 'platformSettings', 'public'), payload, { merge: true });
      await onWriteAudit(
        'প্ল্যাটফর্ম সেটিংস হালনাগাদ',
        'platform-settings',
        String(payload.appName),
        changedParts.length > 0 ? `পরিবর্তিত: ${changedParts.join(', ')}` : 'সেটিংস পুনঃসংরক্ষণ',
      );
      await onInvalidateSeo();
      setDraft((prev) => ({
        ...prev,
        paymentMethods: cleanMethods,
        legalUpdatedAt,
        landingStatClubs: Number(payload.landingStatClubs),
        landingStatMembers: Number(payload.landingStatMembers),
        landingStatDistricts: Number(payload.landingStatDistricts),
      }));
      setLastSavedAt(new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }));
      onToast('success', 'সব সেটিংস সংরক্ষিত হয়েছে।');
    } catch {
      onToast('error', 'সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setDraft({
      ...DEFAULT_PLATFORM_SETTINGS,
      ...platformSettings,
      paymentMethods: normalizePaymentMethods(platformSettings.paymentMethods),
      newClubsEnabled: platformSettings.newClubsEnabled !== false,
      landingStatClubsAuto: platformSettings.landingStatClubsAuto !== false,
      landingStatMembersAuto: platformSettings.landingStatMembersAuto !== false,
      landingStatDistrictsAuto: platformSettings.landingStatDistrictsAuto !== false,
      backupSchedule: platformSettings.backupSchedule || 'off',
    });
  };

  const sections: Array<{ id: SettingsSectionId; label: string; icon: typeof Sliders }> = [
    { id: 'switches', label: 'মূল সুইচ', icon: Sliders },
    { id: 'payments', label: 'পেমেন্ট মাধ্যম', icon: CreditCard },
    { id: 'gateway', label: 'পেমেন্ট গেটওয়ে', icon: Plug },
    { id: 'support', label: 'সাপোর্ট ও লিংক', icon: Headphones },
    { id: 'identity', label: 'পরিচিতি ও লোগো', icon: Building2 },
    { id: 'counters', label: 'কাউন্টার', icon: CheckCircle2 },
    { id: 'legal', label: 'আইনি তথ্য', icon: FileText },
  ];

  const masterSwitches: Array<{
    key: SwitchPendingChange['key'];
    label: string;
    active: boolean;
    tone: 'emerald' | 'amber' | 'rose';
    onText: string;
    offText: string;
    confirmOn: string;
    confirmOff: string;
  }> = [
    {
      key: 'sellModeEnabled',
      label: 'বিক্রি ও প্যাকেজ মোড',
      active: Boolean(draft.sellModeEnabled),
      tone: 'amber',
      onText: 'চালু',
      offText: 'বন্ধ (ফ্রি)',
      confirmOn: 'বিক্রি মোড চালু করলে ক্লাব মালিকদের জন্য সাবস্ক্রিপশন ও প্যাকেজ ব্যবস্থা সক্রিয় হবে।',
      confirmOff: 'বিক্রি মোড বন্ধ করলে ল্যান্ডিং পেজ থেকে প্রাইসিং ও ট্রায়াল লুকানো হবে।',
    },
    {
      key: 'demoEnabled',
      label: 'পাবলিক ডেমো',
      active: draft.demoEnabled !== false,
      tone: 'emerald',
      onText: 'চালু',
      offText: 'বন্ধ',
      confirmOn: 'সব দর্শনার্থী আবার পাবলিক ডেমো ক্লাব ঘুরে দেখতে পারবেন।',
      confirmOff: 'ডেমো বন্ধ করলে ল্যান্ডিং পেজ থেকে ডেমো প্রবেশাধিকার লুকানো হবে।',
    },
    {
      key: 'facebookLoginEnabled',
      label: 'Facebook লগইন',
      active: Boolean(draft.facebookLoginEnabled),
      tone: 'emerald',
      onText: 'চালু',
      offText: 'বন্ধ',
      confirmOn: 'লগইন ও নিবন্ধন পাতায় Facebook লগইন বাটন দেখাবে।',
      confirmOff: 'লগইন ও নিবন্ধন পাতা থেকে Facebook বাটন লুকানো থাকবে।',
    },
    {
      key: 'newClubsEnabled',
      label: 'নতুন ক্লাব খোলা',
      active: draft.newClubsEnabled !== false,
      tone: 'emerald',
      onText: 'চালু',
      offText: 'বন্ধ',
      confirmOn: 'নতুন ব্যবহারকারীরা আবার নতুন ক্লাব তৈরি করতে পারবেন।',
      confirmOff: 'নতুন ক্লাব তৈরি সাময়িকভাবে বন্ধ থাকবে; পুরোনো ক্লাবগুলো চালু থাকবে।',
    },
    {
      key: 'maintenanceMode',
      label: 'রক্ষণাবেক্ষণ মোড',
      active: Boolean(draft.maintenanceMode),
      tone: 'rose',
      onText: 'সক্রিয়',
      offText: 'বন্ধ',
      confirmOn: 'চালু করলে সাধারণ দর্শনার্থী ও ক্লাব সদস্যরা রক্ষণাবেক্ষণ পাতা দেখবেন। আপনি সুপার অ্যাডমিনে ঢুকতে পারবেন।',
      confirmOff: 'বন্ধ করলে সবার জন্য অ্যাপ আবার স্বাভাবিক হয়ে যাবে।',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Section Tabs + Unsaved / Saved Status */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {sections.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition ${
                  active
                    ? 'border-[#059669] bg-[#064E3B] text-white dark:border-emerald-500 dark:bg-emerald-600'
                    : 'border-[#10231C]/10 bg-white text-[#47635A] hover:text-[#10231C] dark:border-white/10 dark:bg-[#0B1722] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {section !== 'gateway' && (
          <div className="flex shrink-0 items-center gap-2 text-xs">
            {isDirty ? (
              <>
                <span className="font-semibold text-amber-700 dark:text-amber-300">
                  অসংরক্ষিত পরিবর্তন আছে
                </span>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 font-semibold text-[#47635A] hover:bg-slate-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  পূর্বাবস্থায়
                </button>
              </>
            ) : lastSavedAt ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#059669] dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                সংরক্ষিত ({lastSavedAt})
              </span>
            ) : null}
          </div>
        )}
      </div>

      {/* 1. Master Switches */}
      {section === 'switches' && (
        <div className={`${ADMIN_CARD_CLS} divide-y divide-[#10231C]/8 overflow-hidden dark:divide-white/8`}>
          {masterSwitches.map((sw) => (
            <div key={sw.key} className="space-y-3 px-4 py-4 sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[#072B22] dark:text-white">{sw.label}</p>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      sw.active
                        ? sw.tone === 'rose'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                          : sw.tone === 'amber'
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                            : 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-slate-100 text-[#47635A] dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {sw.active ? sw.onText : sw.offText}
                  </span>
                </div>
                <AdminToggleSwitch
                  checked={sw.active}
                  tone={sw.tone}
                  ariaLabel={sw.label}
                  disabled={saving}
                  onChange={(next) =>
                    setPendingSwitch({
                      key: sw.key,
                      label: sw.label,
                      nextValue: next,
                      message: next ? sw.confirmOn : sw.confirmOff,
                      tone: sw.key === 'maintenanceMode' && next ? 'danger' : next ? 'emerald' : 'warning',
                    })
                  }
                />
              </div>
              {sw.key === 'maintenanceMode' && (
                <textarea
                  rows={3}
                  maxLength={280}
                  value={draft.maintenanceMessage}
                  onChange={(e) => setDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                  placeholder="রক্ষণাবেক্ষণ বার্তা লিখুন"
                  className={`${ADMIN_INPUT_CLS} !min-h-[82px] w-full py-2.5 !text-xs leading-relaxed`}
                />
              )}
            </div>
          ))}
          <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#072B22] dark:text-white">নির্ধারিত ব্যাকআপ</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  {id: 'off', label: 'বন্ধ'},
                  {id: 'daily', label: 'দৈনিক'},
                  {id: 'weekly', label: 'সাপ্তাহিক'},
                ] as const
              ).map((opt) => {
                const selected = (draft.backupSchedule || 'off') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraft((p) => ({...p, backupSchedule: opt.id}))}
                    className={`min-h-[36px] rounded-lg border px-3 text-xs font-bold transition ${
                      selected
                        ? 'border-[#059669] bg-[#064E3B] text-white dark:border-emerald-500 dark:bg-emerald-600'
                        : 'border-[#10231C]/12 bg-white text-[#47635A] hover:text-[#10231C] dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. Payment Methods */}
      {section === 'payments' && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {paymentMethods.map((m) => {
            const revealed = Boolean(revealedMethods[m.id]);
            const hasNumber = m.number.trim().length > 0;
            return (
              <div key={m.id} className={`${ADMIN_CARD_CLS} space-y-3 p-4`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#072B22] dark:text-white">{m.label}</span>
                    {!hasNumber && (
                      <span className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                        নম্বর নেই
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {hasNumber && (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedMethods((p) => ({ ...p, [m.id]: !p[m.id] }))
                        }
                        aria-label={revealed ? 'নম্বর লুকান' : 'নম্বর দেখুন'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#10231C]/10 text-[#47635A] hover:bg-[#F3F7F5] dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.08]"
                      >
                        {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    )}
                    <AdminToggleSwitch
                      checked={hasNumber && m.enabled}
                      disabled={!hasNumber}
                      ariaLabel={`${m.label} দেখান`}
                      onChange={(next) => updatePaymentMethod(m.id, { enabled: next })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[#47635A] dark:text-slate-300">
                      {m.id === 'bank' ? 'হিসাব নম্বর' : 'নম্বর'}
                    </label>
                    {hasNumber && !revealed ? (
                      <button
                        type="button"
                        onClick={() => setRevealedMethods((p) => ({ ...p, [m.id]: true }))}
                        className={`${ADMIN_INPUT_CLS} flex items-center justify-between text-left font-mono text-xs`}
                      >
                        <span>{maskNumber(m.number)}</span>
                        <span className="font-sans font-semibold text-[#059669] dark:text-emerald-300">
                          সম্পাদনা
                        </span>
                      </button>
                    ) : (
                      <input
                        type="text"
                        maxLength={60}
                        value={m.number}
                        onChange={(e) =>
                          updatePaymentMethod(m.id, {
                            number: e.target.value,
                            ...(e.target.value.trim() ? {} : { enabled: false }),
                          })
                        }
                        placeholder={m.id === 'bank' ? 'হিসাব নম্বর' : '01XXXXXXXXX'}
                        className={`${ADMIN_INPUT_CLS} font-mono !text-xs`}
                      />
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#47635A] dark:text-slate-300">
                      {m.id === 'bank' ? 'ব্যাংক ও হিসাবের নাম' : 'অ্যাকাউন্টের নাম'}
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={m.accountName}
                      onChange={(e) => updatePaymentMethod(m.id, { accountName: e.target.value })}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#47635A] dark:text-slate-300">
                      ধরন
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={m.accountType}
                      onChange={(e) => updatePaymentMethod(m.id, { accountType: e.target.value })}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  {m.id === 'bank' && (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-[#47635A] dark:text-slate-300">
                        শাখা
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={m.branchName || ''}
                        onChange={(e) => updatePaymentMethod(m.id, { branchName: e.target.value })}
                        className={`${ADMIN_INPUT_CLS} !text-xs`}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2b. Dedicated Payment Gateway Tab (PayVerify) */}
      {section === 'gateway' && (
        <PayVerifyGatewayCard
          platformSettings={platformSettings}
          adminUid={adminUid}
          onWriteAudit={onWriteAudit}
          onToast={onToast}
        />
      )}

      {/* 3. Support & Social Links */}
      {section === 'support' && (
        <div className={`${ADMIN_CARD_CLS} grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5`}>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
              সাপোর্ট ইমেইল
            </label>
            <input
              type="email"
              maxLength={120}
              value={draft.supportEmail || ''}
              onChange={(e) => setDraft((p) => ({ ...p, supportEmail: e.target.value }))}
              placeholder="support@example.com"
              className={ADMIN_INPUT_CLS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
              সাপোর্ট ফোন
            </label>
            <input
              type="text"
              maxLength={30}
              value={draft.supportMobile}
              onChange={(e) => setDraft((p) => ({ ...p, supportMobile: e.target.value }))}
              placeholder="01XXXXXXXXX"
              className={ADMIN_INPUT_CLS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
              WhatsApp নম্বর
            </label>
            <input
              type="text"
              maxLength={30}
              value={draft.supportWhatsapp}
              onChange={(e) => setDraft((p) => ({ ...p, supportWhatsapp: e.target.value }))}
              placeholder="8801XXXXXXXXX"
              className={ADMIN_INPUT_CLS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
              Facebook পেজ লিংক
            </label>
            <input
              type="url"
              maxLength={200}
              value={draft.supportFacebook}
              onChange={(e) => setDraft((p) => ({ ...p, supportFacebook: e.target.value }))}
              placeholder="https://facebook.com/..."
              className={ADMIN_INPUT_CLS}
            />
          </div>
        </div>
      )}

      {/* 4. App Identity & Logo / Favicon */}
      {section === 'identity' && (
        <div className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                অ্যাপের নাম
              </label>
              <input
                type="text"
                maxLength={80}
                value={draft.appName}
                onChange={(e) => setDraft((p) => ({ ...p, appName: e.target.value }))}
                className={ADMIN_INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                ট্যাগলাইন
              </label>
              <input
                type="text"
                maxLength={160}
                value={draft.tagline}
                onChange={(e) => setDraft((p) => ({ ...p, tagline: e.target.value }))}
                className={ADMIN_INPUT_CLS}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
            <div className="flex items-center gap-3">
              {platformFaviconUrl || platformLogoUrl ? (
                <img
                  src={platformLogoUrl || platformFaviconUrl || ''}
                  alt="অ্যাপ লোগো"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-xl border border-emerald-200 object-cover dark:border-emerald-400/30"
                />
              ) : (
                <BrandMark size="sm" />
              )}
              <div className="text-xs">
                <p className="font-bold text-[#072B22] dark:text-white">লোগো ও Favicon</p>
                <p className="text-[#47635A] dark:text-slate-400">
                  {platformFaviconUrl ? 'লোগো থেকে Favicon তৈরি আছে' : 'লোগো আপলোড করলে Favicon স্বয়ংক্রিয়ভাবে তৈরি হবে'}
                </p>
              </div>
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void onUploadLogo(e)}
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              লোগো আপলোড
            </button>
          </div>
        </div>
      )}

      {/* 5. Landing Counters (Auto from real data by default + per-counter override) */}
      {section === 'counters' && (
        <div className={`${ADMIN_CARD_CLS} divide-y divide-[#10231C]/8 overflow-hidden dark:divide-white/8`}>
          {(
            [
              {
                label: 'মোট ক্লাব',
                autoKey: 'landingStatClubsAuto' as const,
                valKey: 'landingStatClubs' as const,
                realValue: realStats.clubs,
              },
              {
                label: 'মোট সদস্য',
                autoKey: 'landingStatMembersAuto' as const,
                valKey: 'landingStatMembers' as const,
                realValue: realStats.members,
              },
              {
                label: 'জেলা',
                autoKey: 'landingStatDistrictsAuto' as const,
                valKey: 'landingStatDistricts' as const,
                realValue: realStats.districts,
              },
            ] as const
          ).map((item) => {
            const isAuto = draft[item.autoKey] !== false;
            const currentVal = isAuto ? item.realValue : Number(draft[item.valKey] ?? item.realValue);
            return (
              <div
                key={item.autoKey}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#072B22] dark:text-white">{item.label}</p>
                  <p className="mt-0.5 text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                    বাস্তব সংখ্যা: <strong className="text-[#065F46] dark:text-emerald-300">{toBanglaDigits(item.realValue)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#10231C] dark:text-slate-200">
                    <span>{isAuto ? 'স্বয়ংক্রিয়' : 'নিজস্ব মান'}</span>
                    <AdminToggleSwitch
                      checked={!isAuto}
                      tone="amber"
                      ariaLabel={`${item.label} নিজস্ব মান`}
                      onChange={(overrideOn) =>
                        setDraft((p) => ({
                          ...p,
                          [item.autoKey]: !overrideOn,
                          ...(overrideOn ? { [item.valKey]: item.realValue } : {}),
                        }))
                      }
                    />
                  </div>
                  <input
                    type="number"
                    min={0}
                    disabled={isAuto}
                    value={currentVal}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        [item.valKey]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      }))
                    }
                    className={`${ADMIN_INPUT_CLS} !w-28 text-center font-bold tabular-nums disabled:opacity-60`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 6. Legal Texts */}
      {section === 'legal' && (
        <div className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#072B22] dark:text-white">গোপনীয়তা নীতি ও শর্তাবলি</span>
            <span className="text-[#47635A] tabular-nums dark:text-slate-400">
              সর্বশেষ হালনাগাদ: {draft.legalUpdatedAt ? toBanglaDigits(draft.legalUpdatedAt) : 'নির্ধারিত নয়'}
            </span>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
              গোপনীয়তা নীতি
            </label>
            <textarea
              rows={5}
              maxLength={12000}
              value={draft.privacyText || ''}
              onChange={(e) => setDraft((p) => ({ ...p, privacyText: e.target.value }))}
              placeholder="প্ল্যাটফর্মের গোপনীয়তা নীতি এখানে লিখুন"
              className={`${ADMIN_INPUT_CLS} !min-h-[120px] p-3 leading-relaxed`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
              ব্যবহারের শর্তাবলি
            </label>
            <textarea
              rows={5}
              maxLength={12000}
              value={draft.termsText || ''}
              onChange={(e) => setDraft((p) => ({ ...p, termsText: e.target.value }))}
              placeholder="ব্যবহারের শর্তাবলি এখানে লিখুন"
              className={`${ADMIN_INPUT_CLS} !min-h-[120px] p-3 leading-relaxed`}
            />
          </div>
        </div>
      )}

      {/* Sticky Save Bar (hidden on gateway tab which has its own save action) */}
      {section !== 'gateway' && (isDirty || section !== 'switches') && (
        <AdminStickySaveBar
          label={isDirty ? 'অসংরক্ষিত পরিবর্তন সংরক্ষণে প্রস্তুত' : 'সব পরিবর্তন সংরক্ষিত আছে'}
          busy={saving}
          disabled={!isDirty && section !== 'counters'}
          onSave={() => void handleSaveAll()}
          buttonText="সংরক্ষণ করুন"
        />
      )}

      {/* Confirmation Modal for every Master Switch */}
      <AdminConfirmModal
        open={Boolean(pendingSwitch)}
        title={pendingSwitch ? `${pendingSwitch.label} ${pendingSwitch.nextValue ? 'চালু' : 'বন্ধ'} করবেন?` : ''}
        message={pendingSwitch?.message || ''}
        confirmText={pendingSwitch?.nextValue ? 'হ্যাঁ, চালু করুন' : 'হ্যাঁ, বন্ধ করুন'}
        tone={pendingSwitch?.tone || 'warning'}
        busy={saving}
        onConfirm={() => void applyConfirmedSwitch()}
        onCancel={() => setPendingSwitch(null)}
      />
    </div>
  );
}
