import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarPlus,
  CheckCircle2,
  Eye,
  FileEdit,
  History,
  MessageCircle,
  Send,
} from 'lucide-react';
import { Timestamp, collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { BANGLA_MONTHS, formatPhoneBn, getPlanNameBn, toBanglaDigits } from '../../lib/format';
import {
  DEFAULT_REMINDER_TEMPLATES,
  formatReminderMessage,
  loadReminderTemplates,
  saveReminderTemplates,
  type ReminderTemplateSettings,
} from '../../lib/moderation';
import {
  getDaysRemaining,
  getEffectiveClubStatus,
  type ClubRecord,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from '../../types/platform';
import { ADMIN_CARD_CLS, ADMIN_INPUT_CLS, AdminEmptyState } from './AdminUI';

type ChurnWindow = 7 | 30 | 60;

const CHURN_REASONS = [
  'দাম বেশি মনে হয়েছে',
  'ব্যবহার কম ছিল',
  'ফিচার ঘাটতি',
  'কমিটি পরিবর্তন / বন্ধ',
  'প্রযুক্তিগত সমস্যা',
  'যোগাযোগ হয়নি',
];

export function hasBeenRemindedRecently(club: ClubRecord, withinDays = 7): boolean {
  const history = club.reminderHistory;
  if (!Array.isArray(history) || history.length === 0) return false;
  const cutoffMs = Date.now() - withinDays * 86400000;
  return history.some((entry) => {
    const ms = new Date(entry.sentAt).getTime();
    return Number.isFinite(ms) && ms >= cutoffMs;
  });
}

function formatBnDate(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`;
}

function formatIsoShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`;
}

function getExpiryDate(club: ClubRecord): Timestamp | null {
  if (club.lifetimeFree || club.isOwnerClub) return null;
  if (club.subscriptionStatus === 'active') return club.subscriptionEndsAt ?? null;
  return club.trialEndsAt ?? null;
}

interface Props {
  clubs: ClubRecord[];
  payments?: SubscriptionPayment[];
  plans?: SubscriptionPlan[];
  adminUid?: string;
  adminName?: string;
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
  onImpersonate: (club: ClubRecord) => void;
}

export function ChurnQueueSection({
  clubs,
  payments = [],
  adminUid = 'superadmin',
  adminName = 'সুপার অ্যাডমিন',
  onLogAudit,
  onRefresh,
  onToast,
  onImpersonate,
}: Props) {
  const [windowDays, setWindowDays] = useState<ChurnWindow>(30);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [winBackTarget, setWinBackTarget] = useState<ClubRecord | null>(null);
  const [winBackMsg, setWinBackMsg] = useState('');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templates, setTemplates] = useState<ReminderTemplateSettings>(DEFAULT_REMINDER_TEMPLATES);
  const [savingTemplates, setSavingTemplates] = useState(false);

  useEffect(() => {
    let active = true;
    void loadReminderTemplates().then((loaded) => {
      if (active) setTemplates(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeScopeClubs = useMemo(
    () => clubs.filter((c) => !c.archived && !c.isOwnerClub && !c.lifetimeFree && !c.suspended),
    [clubs],
  );

  const expiringSoon = useMemo(() => {
    return activeScopeClubs
      .map((club) => ({ club, status: getEffectiveClubStatus(club), days: getDaysRemaining(club) }))
      .filter((item) => item.status !== 'expired' && item.days !== null && item.days >= 0 && item.days <= windowDays)
      .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));
  }, [activeScopeClubs, windowDays]);

  const expiredClubs = useMemo(() => {
    return activeScopeClubs
      .map((club) => ({ club, status: getEffectiveClubStatus(club), days: getDaysRemaining(club) }))
      .filter((item) => item.status === 'expired' || (item.days !== null && item.days < 0))
      .sort((a, b) => (a.days ?? -999) - (b.days ?? -999));
  }, [activeScopeClubs]);

  const unremindedExpiring = useMemo(
    () => expiringSoon.filter((item) => !hasBeenRemindedRecently(item.club, 7)),
    [expiringSoon],
  );

  // Churn analytics computed from real clubs & confirmed payments
  const analytics = useMemo(() => {
    const now = new Date();
    const months: Array<{ key: string; label: string; count: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: BANGLA_MONTHS[d.getMonth()].slice(0, 4),
        count: 0,
      });
    }
    const monthMap = new Map(months.map((m) => [m.key, m]));
    const byPlan: Record<string, number> = {};
    const byReason: Record<string, number> = {};

    for (const { club } of expiredClubs) {
      const expTs = getExpiryDate(club);
      if (expTs?.toDate) {
        const d = expTs.toDate();
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const bucket = monthMap.get(k);
        if (bucket) bucket.count += 1;
      }
      const pName = getPlanNameBn(club.planName || club.planId);
      byPlan[pName] = (byPlan[pName] || 0) + 1;
      const reason = club.churnReason?.trim() || 'কারণ অচিহ্নিত';
      byReason[reason] = (byReason[reason] || 0) + 1;
    }

    const paidClubIds = new Set(payments.filter((p) => p.status === 'confirmed').map((p) => p.clubId));
    const renewedCount = activeScopeClubs.filter(
      (c) => getEffectiveClubStatus(c) === 'active' && paidClubIds.has(c.id),
    ).length;
    const renewalBase = renewedCount + expiredClubs.length;
    const renewalRate = renewalBase > 0 ? Math.round((renewedCount / renewalBase) * 100) : 0;

    return {
      months,
      maxMonth: Math.max(1, ...months.map((m) => m.count)),
      byPlan: Object.entries(byPlan).sort((a, b) => b[1] - a[1]),
      byReason: Object.entries(byReason).sort((a, b) => b[1] - a[1]),
      renewalRate,
      renewedCount,
      renewalBase,
    };
  }, [expiredClubs, activeScopeClubs, payments]);

  const extendDays = async (club: ClubRecord, extraDays: number) => {
    setBusyId(club.id);
    try {
      const prevExpiry = formatBnDate(getExpiryDate(club));
      const baseMs = Math.max(
        Date.now(),
        club.subscriptionEndsAt?.toMillis?.() ?? 0,
        club.trialEndsAt?.toMillis?.() ?? 0,
      );
      const nextDate = new Date(baseMs + extraDays * 86400000);
      await updateDoc(doc(db, 'clubs', club.id), {
        subscriptionStatus: 'active',
        subscriptionEndsAt: Timestamp.fromDate(nextDate),
        churnReason: '',
        updatedAt: serverTimestamp(),
      });
      const nextLabel = `${toBanglaDigits(nextDate.getDate())} ${BANGLA_MONTHS[nextDate.getMonth()]} ${toBanglaDigits(nextDate.getFullYear())}`;
      await onLogAudit(
        `মেয়াদ +${toBanglaDigits(extraDays)} দিন বাড়ানো`,
        club.id,
        club.nameBn,
        `আগে: ${prevExpiry} → পরে: ${nextLabel}`,
      );
      onToast('success', `${club.nameBn}-এর মেয়াদ +${toBanglaDigits(extraDays)} দিন বেড়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'মেয়াদ বাড়ানো যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const recordReminder = async (
    club: ClubRecord,
    channel: 'in_app' | 'whatsapp',
    note: string,
    daysLeft: number | null,
  ) => {
    const prev = Array.isArray(club.reminderHistory) ? club.reminderHistory : [];
    const nextHistory = [
      ...prev.slice(-19),
      {
        sentAt: new Date().toISOString(),
        channel,
        by: adminName,
        note: note.slice(0, 120),
        windowDays: daysLeft ?? 0,
      },
    ];
    await updateDoc(doc(db, 'clubs', club.id), {
      reminderHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
  };

  const sendInAppReminder = async (club: ClubRecord, daysLeft: number | null, isExpired: boolean) => {
    if (!isExpired && hasBeenRemindedRecently(club, 7)) {
      onToast('error', 'গত ৭ দিনে এই ক্লাবকে রিমাইন্ডার পাঠানো হয়েছে।');
      return;
    }
    setBusyId(club.id);
    try {
      const msg = isExpired
        ? formatReminderMessage(templates.expiredTemplate, club.nameBn, '০')
        : formatReminderMessage(templates.expiringTemplate, club.nameBn, toBanglaDigits(Math.max(0, daysLeft ?? 0)));
      const bcRef = doc(collection(db, 'broadcasts'));
      await setDoc(bcRef, {
        id: bcRef.id,
        title: isExpired ? `${club.nameBn}: নবায়ন বার্তা` : `${club.nameBn}: মেয়াদ সতর্কতা`,
        message: msg.slice(0, 1000),
        segment: 'expiring',
        targetPlanId: '',
        active: true,
        scheduledFor: null,
        createdBy: adminUid,
        createdByName: adminName,
        deliveredCount: 1,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordReminder(club, 'in_app', isExpired ? 'মেয়াদোত্তীর্ণ নবায়ন' : 'মেয়াদ রিমাইন্ডার', daysLeft);
      await onLogAudit(
        'রিমাইন্ডার পাঠানো',
        club.id,
        club.nameBn,
        isExpired ? 'মেয়াদোত্তীর্ণ রিমাইন্ডার (অ্যাপ)' : `বাকি ${toBanglaDigits(Math.max(0, daysLeft ?? 0))} দিন`,
      );
      onToast('success', `${club.nameBn}-এ রিমাইন্ডার পাঠানো হয়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'রিমাইন্ডার পাঠানো যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkRemind = async () => {
    if (unremindedExpiring.length === 0) return;
    setBulkBusy(true);
    try {
      const bcRef = doc(collection(db, 'broadcasts'));
      await setDoc(bcRef, {
        id: bcRef.id,
        title: `মেয়াদ সতর্কতা (${toBanglaDigits(unremindedExpiring.length)}টি ক্লাব)`,
        message: formatReminderMessage(templates.expiringTemplate, 'আপনার ক্লাব', toBanglaDigits(windowDays)).slice(0, 1000),
        segment: 'expiring',
        targetPlanId: '',
        active: true,
        scheduledFor: null,
        createdBy: adminUid,
        createdByName: adminName,
        deliveredCount: unremindedExpiring.length,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      for (const item of unremindedExpiring) {
        await recordReminder(item.club, 'in_app', 'বাল্ক রিমাইন্ডার', item.days);
      }
      await onLogAudit(
        'বাল্ক রিমাইন্ডার পাঠানো',
        bcRef.id,
        `${toBanglaDigits(unremindedExpiring.length)}টি ক্লাব`,
        `উইন্ডো: ${toBanglaDigits(windowDays)} দিন`,
      );
      onToast('success', `${toBanglaDigits(unremindedExpiring.length)}টি ক্লাবে রিমাইন্ডার পাঠানো হয়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'বাল্ক রিমাইন্ডার পাঠানো যায়নি।');
    } finally {
      setBulkBusy(false);
    }
  };

  const saveChurnReason = async (club: ClubRecord, reason: string) => {
    setBusyId(club.id);
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        churnReason: reason,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'চার্ন কারণ সংরক্ষণ',
        club.id,
        club.nameBn,
        `আগে: ${club.churnReason || '—'} → পরে: ${reason || '—'}`,
      );
      onToast('success', 'কারণ সংরক্ষিত হয়েছে।');
      onRefresh();
    } catch {
      onToast('error', 'কারণ সংরক্ষণ হয়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendWinBack = async () => {
    if (!winBackTarget || !winBackMsg.trim()) return;
    setBusyId(winBackTarget.id);
    try {
      const bcRef = doc(collection(db, 'broadcasts'));
      await setDoc(bcRef, {
        id: bcRef.id,
        title: `${winBackTarget.nameBn}: ফিরে আসার আমন্ত্রণ`,
        message: winBackMsg.trim().slice(0, 1000),
        segment: 'expiring',
        targetPlanId: '',
        active: true,
        scheduledFor: null,
        createdBy: adminUid,
        createdByName: adminName,
        deliveredCount: 1,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordReminder(winBackTarget, 'in_app', 'উইন-ব্যাক বার্তা', 0);
      await onLogAudit('উইন-ব্যাক বার্তা', winBackTarget.id, winBackTarget.nameBn, winBackMsg.trim().slice(0, 100));
      onToast('success', 'উইন-ব্যাক বার্তা পাঠানো হয়েছে।');
      setWinBackTarget(null);
      setWinBackMsg('');
      onRefresh();
    } catch {
      onToast('error', 'বার্তা পাঠানো যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTemplates = async () => {
    setSavingTemplates(true);
    try {
      await saveReminderTemplates(templates, adminUid);
      await onLogAudit('রিমাইন্ডার টেমপ্লেট আপডেট', 'reminderTemplates', 'টেমপ্লেট', 'বার্তার নমুনা সংরক্ষিত');
      onToast('success', 'টেমপ্লেট সংরক্ষিত হয়েছে।');
      setTemplateModalOpen(false);
    } catch {
      onToast('error', 'টেমপ্লেট সংরক্ষণ হয়নি।');
    } finally {
      setSavingTemplates(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#10231C]/10 bg-white p-1 dark:border-white/10 dark:bg-[#0B1722]">
          {([7, 30, 60] as ChurnWindow[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWindowDays(w)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
                windowDays === w
                  ? 'bg-[#064E3B] text-white'
                  : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300'
              }`}
            >
              {toBanglaDigits(w)} দিন
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100"
          >
            <FileEdit className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span>রিমাইন্ডার টেমপ্লেট</span>
          </button>
          {unremindedExpiring.length > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkRemind()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>বাল্ক রিমাইন্ড ({toBanglaDigits(unremindedExpiring.length)})</span>
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Expiring Soon */}
      <section className={`${ADMIN_CARD_CLS} p-4 sm:p-5 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            মেয়াদ শেষ হতে চলেছে ({toBanglaDigits(expiringSoon.length)})
          </h3>
        </div>

        {expiringSoon.length === 0 ? (
          <AdminEmptyState icon={CheckCircle2} title={`আগামী ${toBanglaDigits(windowDays)} দিনে কোনো ক্লাবের মেয়াদ শেষ হচ্ছে না`} />
        ) : (
          <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
            {expiringSoon.map(({ club, days }) => {
              const reminded = hasBeenRemindedRecently(club, 7);
              const rawPhone = (club.presidentMobile || club.mobile || '').replace(/\D/g, '');
              const waText = encodeURIComponent(
                formatReminderMessage(templates.expiringTemplate, club.nameBn, toBanglaDigits(Math.max(0, days ?? 0))),
              );
              const history = Array.isArray(club.reminderHistory) ? club.reminderHistory : [];
              return (
                <div key={club.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#072B22] dark:text-white">{club.nameBn}</p>
                        <span className="rounded-md bg-[#F4F7F6] px-2 py-0.5 text-[10px] font-semibold text-[#334B43] dark:bg-white/10 dark:text-slate-200">
                          {getPlanNameBn(club.planName || club.planId)}
                        </span>
                        {reminded && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            পাঠানো হয়েছে
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                        মেয়াদ: {formatBnDate(getExpiryDate(club))} ·{' '}
                        <strong className={days !== null && days <= 7 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300'}>
                          বাকি {toBanglaDigits(Math.max(0, days ?? 0))} দিন
                        </strong>{' '}
                        · {club.presidentName || 'মালিক'} ({formatPhoneBn(club.presidentMobile || club.mobile) || '—'})
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === club.id || reminded}
                        onClick={() => void sendInAppReminder(club, days, false)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                      >
                        <Bell className="h-3.5 w-3.5" />
                        {reminded ? 'রিমাইন্ড হয়েছে' : 'রিমাইন্ড'}
                      </button>
                      {rawPhone && (
                        <a
                          href={`https://wa.me/${rawPhone.startsWith('88') ? rawPhone : `88${rawPhone}`}?text=${waText}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => void recordReminder(club, 'whatsapp', 'WhatsApp রিমাইন্ডার', days)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] hover:bg-slate-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-200"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-[#059669]" />
                          WhatsApp
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={busyId === club.id}
                        onClick={() => void extendDays(club, 7)}
                        className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
                      >
                        +৭ দিন
                      </button>
                      <button
                        type="button"
                        disabled={busyId === club.id}
                        onClick={() => void extendDays(club, 30)}
                        className="min-h-[34px] rounded-lg bg-[#059669] px-2.5 text-xs font-bold text-white hover:bg-[#065F46]"
                      >
                        +৩০ দিন
                      </button>
                      {history.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedHistoryId((prev) => (prev === club.id ? null : club.id))}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:bg-white/5 dark:text-slate-300"
                        >
                          <History className="h-3.5 w-3.5" />
                          {toBanglaDigits(history.length)}
                        </button>
                      )}
                    </div>
                  </div>

                  {expandedHistoryId === club.id && (
                    <div className="rounded-xl bg-[#F6FAF8] p-2.5 text-[11px] space-y-1 dark:bg-white/[0.03]">
                      {history.slice(-6).reverse().map((h, i) => (
                        <p key={`${h.sentAt}-${i}`} className="text-[#334B43] dark:text-slate-300">
                          {formatIsoShort(h.sentAt)} · {h.channel === 'whatsapp' ? 'WhatsApp' : 'অ্যাপ'} · {h.by}
                          {h.note ? ` — ${h.note}` : ''}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Expired Clubs */}
      <section className={`${ADMIN_CARD_CLS} p-4 sm:p-5 space-y-3`}>
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
          <CalendarPlus className="h-4 w-4 text-rose-600" aria-hidden="true" />
          মেয়াদ শেষ ({toBanglaDigits(expiredClubs.length)})
        </h3>

        {expiredClubs.length === 0 ? (
          <AdminEmptyState icon={CheckCircle2} title="কোনো মেয়াদোত্তীর্ণ ক্লাব নেই" />
        ) : (
          <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
            {expiredClubs.map(({ club, days }) => {
              const daysAgo = Math.abs(Math.min(0, days ?? 0));
              return (
                <div key={club.id} className="flex flex-col gap-3 py-3 first:pt-1 last:pb-1 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#072B22] dark:text-white">{club.nameBn}</p>
                      <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-200">
                        {toBanglaDigits(daysAgo)} দিন আগে শেষ
                      </span>
                      <span className="rounded-md bg-[#F4F7F6] px-2 py-0.5 text-[10px] font-semibold text-[#334B43] dark:bg-white/10 dark:text-slate-200">
                        {getPlanNameBn(club.planName || club.planId)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={club.churnReason || ''}
                        onChange={(e) => void saveChurnReason(club, e.target.value)}
                        className="min-h-[32px] rounded-lg border border-[#10231C]/12 bg-white px-2 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#07121B] dark:text-slate-100"
                      >
                        <option value="">কারণ নির্বাচন করুন</option>
                        {CHURN_REASONS.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                      <span className="text-[11px] text-[#47635A] dark:text-slate-400">
                        {club.presidentName || 'মালিক'} · {formatPhoneBn(club.presidentMobile || club.mobile) || '—'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === club.id}
                      onClick={() => void extendDays(club, 7)}
                      className="min-h-[34px] rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-[#065F46]"
                    >
                      +৭ দিন
                    </button>
                    <button
                      type="button"
                      disabled={busyId === club.id}
                      onClick={() => void extendDays(club, 30)}
                      className="min-h-[34px] rounded-lg bg-[#059669] px-2.5 text-xs font-bold text-white"
                    >
                      +৩০ দিন
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWinBackTarget(club);
                        setWinBackMsg(formatReminderMessage(templates.expiredTemplate, club.nameBn, '০'));
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] dark:border-white/12 dark:bg-white/5 dark:text-slate-100"
                    >
                      <Send className="h-3.5 w-3.5 text-[#059669]" />
                      উইন-ব্যাক
                    </button>
                    <button
                      type="button"
                      onClick={() => onImpersonate(club)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:bg-white/5 dark:text-slate-300"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      ভিউ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Churn Analytics */}
      <section className={`${ADMIN_CARD_CLS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
            <BarChart3 className="h-4 w-4 text-[#059669]" aria-hidden="true" />
            চার্ন বিশ্লেষণ
          </h3>
          {analytics.renewalBase > 0 && (
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#065F46] tabular-nums dark:bg-emerald-500/15 dark:text-emerald-200">
              নবায়ন হার: {toBanglaDigits(analytics.renewalRate)}%
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Monthly Churned SVG Bar Chart */}
          <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FBFA] p-3.5 dark:border-white/10 dark:bg-white/[0.025]">
            <p className="text-xs font-bold text-[#334B43] dark:text-slate-200">মাসভিত্তিক মেয়াদ শেষ</p>
            <svg viewBox="0 0 240 110" className="mt-3 h-28 w-full">
              {analytics.months.map((m, idx) => {
                const h = Math.max(m.count > 0 ? 12 : 3, (m.count / analytics.maxMonth) * 72);
                const x = idx * 38 + 12;
                const y = 84 - h;
                return (
                  <g key={m.key}>
                    <rect
                      x={x}
                      y={y}
                      width={22}
                      height={h}
                      rx={5}
                      className={m.count > 0 ? 'fill-rose-500 dark:fill-rose-400' : 'fill-slate-200 dark:fill-white/10'}
                    />
                    {m.count > 0 && (
                      <text x={x + 11} y={y - 4} textAnchor="middle" className="fill-[#10231C] text-[10px] font-bold dark:fill-white">
                        {toBanglaDigits(m.count)}
                      </text>
                    )}
                    <text x={x + 11} y={100} textAnchor="middle" className="fill-[#47635A] text-[9px] dark:fill-slate-400">
                      {m.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Plan-wise churn */}
          <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FBFA] p-3.5 space-y-2 dark:border-white/10 dark:bg-white/[0.025]">
            <p className="text-xs font-bold text-[#334B43] dark:text-slate-200">প্ল্যান অনুযায়ী চার্ন</p>
            {analytics.byPlan.length === 0 ? (
              <p className="text-xs text-[#47635A] dark:text-slate-400">এখনো কোনো চার্ন তথ্য নেই।</p>
            ) : (
              analytics.byPlan.map(([planName, count]) => (
                <div key={planName} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-[#10231C] dark:text-slate-200">{planName}</span>
                    <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">{toBanglaDigits(count)}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="h-1.5 rounded-full bg-rose-500"
                      style={{ width: `${Math.min(100, (count / Math.max(1, expiredClubs.length)) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Recorded reasons */}
          <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FBFA] p-3.5 space-y-2 dark:border-white/10 dark:bg-white/[0.025]">
            <p className="text-xs font-bold text-[#334B43] dark:text-slate-200">চিহ্নিত কারণ</p>
            {analytics.byReason.length === 0 ? (
              <p className="text-xs text-[#47635A] dark:text-slate-400">এখনো কোনো কারণ নথিভুক্ত হয়নি।</p>
            ) : (
              analytics.byReason.map(([reason, count]) => (
                <div key={reason} className="flex items-center justify-between text-xs">
                  <span className="truncate pr-2 text-[#10231C] dark:text-slate-200">{reason}</span>
                  <span className="font-bold tabular-nums text-[#065F46] dark:text-emerald-300">{toBanglaDigits(count)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Win-back broadcast modal */}
      {winBackTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setWinBackTarget(null)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-md p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
              উইন-ব্যাক বার্তা — {winBackTarget.nameBn}
            </h3>
            <textarea
              rows={4}
              value={winBackMsg}
              onChange={(e) => setWinBackMsg(e.target.value)}
              className={`${ADMIN_INPUT_CLS} py-2.5`}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setWinBackTarget(null)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                disabled={busyId === winBackTarget.id || !winBackMsg.trim()}
                onClick={() => void handleSendWinBack()}
                className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                পাঠান
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reminder Template Editor Modal */}
      {templateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setTemplateModalOpen(false)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-lg p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">রিমাইন্ডার টেমপ্লেট সম্পাদনা</h3>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">
                মেয়াদ শেষ হওয়ার আগে ({'{club}'}, {'{days}'})
              </label>
              <textarea
                rows={3}
                value={templates.expiringTemplate}
                onChange={(e) => setTemplates((prev) => ({ ...prev, expiringTemplate: e.target.value }))}
                className={`${ADMIN_INPUT_CLS} py-2`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">
                মেয়াদ শেষ হওয়ার পর ({'{club}'})
              </label>
              <textarea
                rows={3}
                value={templates.expiredTemplate}
                onChange={(e) => setTemplates((prev) => ({ ...prev, expiredTemplate: e.target.value }))}
                className={`${ADMIN_INPUT_CLS} py-2`}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTemplateModalOpen(false)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                disabled={savingTemplates}
                onClick={() => void handleSaveTemplates()}
                className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                {savingTemplates ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
