import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  Inbox,
  Scale,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { BANGLA_MONTHS, toBanglaDigits } from '../../lib/format';
import {
  DEFAULT_AUTO_FLAG_RULES,
  MODERATION_CATEGORY_BN,
  MODERATION_PRIORITY_BN,
  MODERATION_TARGET_BN,
  loadAutoFlagRules,
  packAdminNote,
  parseAdminNote,
  parseReportReason,
  saveAutoFlagRules,
  type ModerationAutoFlagRules,
  type ModerationCategory,
  type ModerationPriority,
} from '../../lib/moderation';
import type { ModerationReport, SupportTicket } from '../../types/features2';
import type { ClubRecord } from '../../types/platform';
import { ADMIN_CARD_CLS, ADMIN_INPUT_CLS, AdminConfirmModal, AdminEmptyState } from './AdminUI';

interface Props {
  mode?: 'both' | 'support' | 'moderation';
  clubs?: ClubRecord[];
  adminUid?: string;
  adminName?: string;
  supportContacts?: { email?: string; whatsapp?: string; mobile?: string };
  onOpenSettings?: () => void;
  onRefreshClubs?: () => void;
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const TICKET_STATUS_BN: Record<string, string> = {
  open: 'খোলা',
  in_progress: 'চলমান',
  resolved: 'সমাধান',
  closed: 'বন্ধ',
};

const TICKET_STATUS_STYLE: Record<string, string> = {
  open: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30',
  in_progress: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-200 dark:border-teal-500/30',
  resolved: 'bg-emerald-50 text-[#065F46] border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30',
  closed: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/10',
};

const REPORT_STATUS_BN: Record<string, string> = {
  pending: 'অপেক্ষমাণ',
  reviewed: 'পর্যালোচনায়',
  actioned: 'সমাধান / ব্যবস্থা',
  dismissed: 'বাতিল',
};

const REPORT_STATUS_STYLE: Record<string, string> = {
  pending: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30',
  reviewed: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30',
  actioned: 'bg-emerald-50 text-[#065F46] border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/10',
};

const PRIORITY_STYLE: Record<ModerationPriority, string> = {
  high: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  low: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300',
};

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

function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

type ModSubTab = 'queue' | 'appeals' | 'suspended' | 'rules';

export function ModerationAndSupportSection({
  mode = 'both',
  clubs = [],
  adminUid = 'superadmin',
  adminName = 'সুপার অ্যাডমিন',
  supportContacts,
  onOpenSettings,
  onRefreshClubs,
  onLogAudit,
  onToast,
}: Props) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');

  // Moderation state
  const [modSubTab, setModSubTab] = useState<ModSubTab>('queue');
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'reviewed' | 'actioned' | 'dismissed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ModerationCategory>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ModerationPriority>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Action modals
  const [warnTarget, setWarnTarget] = useState<ModerationReport | null>(null);
  const [warnText, setWarnText] = useState('');
  const [warnSendNotice, setWarnSendNotice] = useState(true);
  const [dismissTarget, setDismissTarget] = useState<ModerationReport | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<{ report?: ModerationReport; club: ClubRecord } | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [unsuspendTarget, setUnsuspendTarget] = useState<ClubRecord | null>(null);

  // Auto-flag rules (OFF by default)
  const [rules, setRules] = useState<ModerationAutoFlagRules>(DEFAULT_AUTO_FLAG_RULES);
  const [bannedWordsText, setBannedWordsText] = useState('');
  const [savingRules, setSavingRules] = useState(false);

  const showSupport = mode === 'both' || mode === 'support';
  const showModeration = mode === 'both' || mode === 'moderation';

  useEffect(() => {
    const unsubs: Array<() => void> = [];
    // Load support tickets in moderation mode too so appeals surface automatically
    if (showSupport || showModeration) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'supportTickets'), limit(100)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as SupportTicket);
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setTickets(list);
          },
          () => setTickets([]),
        ),
      );
    }
    if (showModeration) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'moderationReports'), limit(150)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ModerationReport);
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setReports(list);
          },
          () => setReports([]),
        ),
      );
      void loadAutoFlagRules().then((loaded) => {
        setRules(loaded);
        setBannedWordsText(loaded.bannedWords.join(', '));
      });
    }
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [showSupport, showModeration]);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'all') return tickets;
    return tickets.filter((t) => t.status === ticketFilter);
  }, [tickets, ticketFilter]);

  const parsedReports = useMemo(
    () =>
      reports.map((report) => ({
        report,
        meta: parseReportReason(report.reason),
        admin: parseAdminNote(report.adminNote),
      })),
    [reports],
  );

  const filteredReports = useMemo(() => {
    return parsedReports.filter(({ report, meta }) => {
      if (reportFilter !== 'all' && report.status !== reportFilter) return false;
      if (categoryFilter !== 'all' && meta.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && meta.priority !== priorityFilter) return false;
      return true;
    });
  }, [parsedReports, reportFilter, categoryFilter, priorityFilter]);

  const appealTickets = useMemo(() => {
    const appealRx = /আপিল|appeal|স্থগিত|ব্লক|বন্ধ|অ্যাকাউন্ট|account|suspend/i;
    return tickets.filter((t) => appealRx.test(`${t.subject} ${t.message}`));
  }, [tickets]);

  const suspendedClubs = useMemo(
    () => clubs.filter((c) => c.suspended && !c.archived),
    [clubs],
  );

  const openTicketCount = useMemo(
    () => tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
    [tickets],
  );

  const replyTicket = async (t: SupportTicket, nextStatus: SupportTicket['status']) => {
    const reply = (replyDrafts[t.id] ?? t.adminReply ?? '').trim();
    setBusyId(t.id);
    try {
      await updateDoc(doc(db, 'supportTickets', t.id), {
        status: nextStatus,
        adminReply: reply.slice(0, 2000),
        updatedAt: serverTimestamp(),
      });
      const statusLabel = TICKET_STATUS_BN[nextStatus] || nextStatus;
      await onLogAudit('সাপোর্ট টিকিট আপডেট', t.id, t.subject, `অবস্থা: ${statusLabel}`);
      onToast('success', `টিকিট "${statusLabel}" হিসেবে আপডেট হয়েছে।`);
    } catch {
      onToast('error', 'টিকিট আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const updateReportWorkflow = async (
    report: ModerationReport,
    nextStatus: ModerationReport['status'],
    actionLabel: string,
    noteText?: string,
    warningText?: string,
  ) => {
    const current = parseAdminNote(report.adminNote);
    const nextAdminNote = packAdminNote({
      note: noteText ?? current.note,
      warningText: warningText ?? current.warningText,
      history: [
        ...current.history,
        {
          at: new Date().toISOString(),
          by: adminName,
          action: actionLabel,
          ...(noteText ? { note: noteText } : {}),
        },
      ],
    });
    await updateDoc(doc(db, 'moderationReports', report.id), {
      status: nextStatus,
      adminNote: nextAdminNote,
      updatedAt: serverTimestamp(),
    });
    await onLogAudit(
      `মডারেশন: ${actionLabel}`,
      report.id,
      report.targetTitle,
      `আগে: ${REPORT_STATUS_BN[report.status] || report.status} → পরে: ${REPORT_STATUS_BN[nextStatus] || nextStatus}${noteText ? ` · ${noteText}` : ''}`,
    );
  };

  const handleWarnSubmit = async () => {
    if (!warnTarget || !warnText.trim()) return;
    setBusyId(warnTarget.id);
    try {
      const club = clubs.find((c) => c.id === warnTarget.clubId);
      if (club) {
        const prevWarnings = Array.isArray(club.warnings) ? club.warnings : [];
        await updateDoc(doc(db, 'clubs', club.id), {
          warnings: [
            ...prevWarnings.slice(-19),
            {
              id: `w_${Date.now()}`,
              sentAt: new Date().toISOString(),
              by: adminName,
              message: warnText.trim().slice(0, 300),
              reportId: warnTarget.id,
            },
          ],
          updatedAt: serverTimestamp(),
        });
      }
      if (warnSendNotice) {
        const bcRef = doc(collection(db, 'broadcasts'));
        await setDoc(bcRef, {
          id: bcRef.id,
          title: `সতর্কবার্তা: ${warnTarget.clubNameBn}`,
          message: warnText.trim().slice(0, 1000),
          segment: 'all',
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
      }
      await updateReportWorkflow(warnTarget, 'reviewed', 'সতর্ক করা হয়েছে', warnText.trim().slice(0, 100), warnText.trim());
      onToast('success', 'সতর্কবার্তা পাঠানো হয়েছে।');
      setWarnTarget(null);
      setWarnText('');
      onRefreshClubs?.();
    } catch {
      onToast('error', 'সতর্কবার্তা পাঠানো যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendConfirm = async () => {
    if (!suspendTarget) return;
    const { club, report } = suspendTarget;
    setBusyId(club.id);
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        suspended: true,
        suspendReason: suspendReason.trim() || 'মডারেশন নীতি লঙ্ঘন',
        subscriptionStatus: 'suspended',
        suspendedAt: serverTimestamp(),
        suspendedBy: adminName,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'ক্লাব স্থগিত (মডারেশন)',
        club.id,
        club.nameBn,
        suspendReason.trim() || 'মডারেশন নীতি লঙ্ঘন',
      );
      if (report) {
        await updateReportWorkflow(report, 'actioned', 'ক্লাব স্থগিত', suspendReason.trim() || 'ক্লাব স্থগিত করা হয়েছে');
      }
      onToast('success', `${club.nameBn} স্থগিত করা হয়েছে।`);
      setSuspendTarget(null);
      setSuspendReason('');
      onRefreshClubs?.();
    } catch {
      onToast('error', 'ক্লাব স্থগিত করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnsuspendConfirm = async () => {
    if (!unsuspendTarget) return;
    setBusyId(unsuspendTarget.id);
    try {
      await updateDoc(doc(db, 'clubs', unsuspendTarget.id), {
        suspended: false,
        suspendReason: '',
        subscriptionStatus: 'active',
        suspendedAt: null,
        suspendedBy: '',
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'ক্লাব পুনরায় সক্রিয়',
        unsuspendTarget.id,
        unsuspendTarget.nameBn,
        'আগে: স্থগিত → পরে: সক্রিয়',
      );
      onToast('success', `${unsuspendTarget.nameBn} পুনরায় সক্রিয় হয়েছে।`);
      setUnsuspendTarget(null);
      onRefreshClubs?.();
    } catch {
      onToast('error', 'ক্লাব সক্রিয় করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRules = async () => {
    setSavingRules(true);
    try {
      const words = bannedWordsText
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean);
      const nextRules: ModerationAutoFlagRules = {
        ...rules,
        bannedWords: words,
      };
      await saveAutoFlagRules(nextRules, adminUid);
      setRules(nextRules);
      await onLogAudit(
        'অটো-ফ্ল্যাগ নিয়ম আপডেট',
        'moderationRules',
        'মডারেশন নিয়ম',
        `অবস্থা: ${nextRules.enabled ? 'চালু' : 'বন্ধ'} · সর্বনিম্ন রিপোর্ট: ${toBanglaDigits(nextRules.minReportsForFlag)}`,
      );
      onToast('success', 'অটো-ফ্ল্যাগ নিয়ম সংরক্ষিত হয়েছে।');
    } catch {
      onToast('error', 'নিয়ম সংরক্ষণ হয়নি।');
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <div className={mode === 'both' ? 'grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start' : 'space-y-4'}>
      {/* Support Inbox */}
      {showSupport && (
        <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-4 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                <Inbox className="h-4.5 w-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-[#10231C] dark:text-white">
                  সাপোর্ট ইনবক্স ({toBanglaDigits(tickets.length)})
                </h3>
                <p className="text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                  অনিষ্পন্ন: {toBanglaDigits(openTicketCount)} টি
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] p-1 dark:border-white/10 dark:bg-white/[0.04]">
              {(
                [
                  ['all', 'সব'],
                  ['open', 'খোলা'],
                  ['in_progress', 'চলমান'],
                  ['resolved', 'সমাধান'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTicketFilter(id)}
                  className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    ticketFilter === id
                      ? 'bg-[#064E3B] text-white dark:bg-emerald-600'
                      : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {supportContacts && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#334B43] dark:text-slate-300">
                {supportContacts.email && <span><strong>ইমেইল:</strong> {supportContacts.email}</span>}
                {supportContacts.whatsapp && <span><strong>হোয়াটসঅ্যাপ:</strong> {supportContacts.whatsapp}</span>}
                {supportContacts.mobile && <span><strong>ফোন:</strong> {supportContacts.mobile}</span>}
                {!supportContacts.email && !supportContacts.whatsapp && !supportContacts.mobile && (
                  <span className="text-[#47635A] dark:text-slate-400">যোগাযোগের তথ্য যুক্ত নেই</span>
                )}
              </div>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex shrink-0 items-center gap-1 font-bold text-[#059669] hover:underline dark:text-emerald-300"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>সেটিংসে সম্পাদনা</span>
                </button>
              )}
            </div>
          )}

          {filteredTickets.length === 0 ? (
            <AdminEmptyState icon={Inbox} title="কোনো সাপোর্ট টিকিট নেই" />
          ) : (
            <div className="divide-y divide-[#10231C]/8 dark:divide-white/8">
              {filteredTickets.map((t) => (
                <div key={t.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#10231C] dark:text-white">{t.subject}</p>
                      <p className="text-xs text-[#47635A] dark:text-slate-400">
                        {t.clubNameBn || 'ক্লাব'} · প্রেরক: {t.createdByName}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        TICKET_STATUS_STYLE[t.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {TICKET_STATUS_BN[t.status] || t.status}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#334B43] dark:text-slate-300">{t.message}</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={replyDrafts[t.id] ?? t.adminReply ?? ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="ক্লাবের জন্য উত্তর লিখুন…"
                      className={ADMIN_INPUT_CLS}
                    />
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void replyTicket(t, 'in_progress')}
                        className="min-h-[42px] rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-semibold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-white/5 dark:text-emerald-300"
                      >
                        চলমান
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void replyTicket(t, 'resolved')}
                        className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        সমাধান
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Rebuilt Moderation Section */}
      {showModeration && (
        <div className="space-y-4">
          {/* Sub-navigation */}
          <div className="flex flex-wrap gap-1 rounded-xl border border-[#10231C]/10 bg-white p-1 dark:border-white/10 dark:bg-[#0B1722]">
            {(
              [
                ['queue', 'অভিযোগ কিউ', reports.filter((r) => r.status === 'pending').length],
                ['appeals', 'আপিল', appealTickets.filter((t) => t.status === 'open').length],
                ['suspended', 'স্থগিত ক্লাব', suspendedClubs.length],
                ['rules', 'অটো-ফ্ল্যাগ নিয়ম', 0],
              ] as Array<[ModSubTab, string, number]>
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setModSubTab(id)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                  modSubTab === id
                    ? 'bg-[#064E3B] text-white'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300'
                }`}
              >
                <span>{label}</span>
                {count > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                      modSubTab === id ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200'
                    }`}
                  >
                    {toBanglaDigits(count)}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Sub-tab 1: Queue */}
          {modSubTab === 'queue' && (
            <section className={`${ADMIN_CARD_CLS} p-4 sm:p-5 space-y-4`}>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={reportFilter}
                  onChange={(e) => setReportFilter(e.target.value as typeof reportFilter)}
                  className={ADMIN_INPUT_CLS}
                >
                  <option value="all">সব অবস্থা</option>
                  <option value="pending">অপেক্ষমাণ</option>
                  <option value="reviewed">পর্যালোচনায়</option>
                  <option value="actioned">সমাধান / ব্যবস্থা</option>
                  <option value="dismissed">বাতিল</option>
                </select>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
                  className={ADMIN_INPUT_CLS}
                >
                  <option value="all">সব ধরন</option>
                  {Object.entries(MODERATION_CATEGORY_BN).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as typeof priorityFilter)}
                  className={ADMIN_INPUT_CLS}
                >
                  <option value="all">সব অগ্রাধিকার</option>
                  {Object.entries(MODERATION_PRIORITY_BN).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>

              {filteredReports.length === 0 ? (
                <AdminEmptyState icon={ShieldAlert} title="কোনো অভিযোগ নেই" />
              ) : (
                <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                  {filteredReports.map(({ report: r, meta, admin }) => {
                    const matchedClub = clubs.find((c) => c.id === r.clubId);
                    return (
                      <div key={r.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${PRIORITY_STYLE[meta.priority]}`}>
                                {MODERATION_PRIORITY_BN[meta.priority]}
                              </span>
                              <span className="rounded-md bg-[#F4F7F6] px-2 py-0.5 text-[10px] font-semibold text-[#334B43] dark:bg-white/10 dark:text-slate-200">
                                {MODERATION_CATEGORY_BN[meta.category]}
                              </span>
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
                                {MODERATION_TARGET_BN[r.targetType] || 'অন্যান্য'}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-[#072B22] dark:text-white">{r.targetTitle}</p>
                            <p className="text-xs text-[#47635A] dark:text-slate-400">
                              {r.clubNameBn} · রিপোর্ট করেছেন: <strong>{r.reportedByName}</strong> (শুধু সুপার অ্যাডমিন) · {formatBnDate(r.createdAt)}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              REPORT_STATUS_STYLE[r.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {REPORT_STATUS_BN[r.status] || r.status}
                          </span>
                        </div>

                        {meta.reasonText && (
                          <p className="text-xs leading-relaxed text-[#334B43] dark:text-slate-200">{meta.reasonText}</p>
                        )}

                        {meta.evidence && (
                          <div className="rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] px-3 py-2 text-xs text-[#334B43] dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                            <span className="font-bold text-[#064E3B] dark:text-emerald-300">প্রমাণ: </span>
                            {meta.evidence}
                          </div>
                        )}

                        {isSafeHttpUrl(meta.attachmentUrl) && (
                          <a
                            href={meta.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            সংযুক্তি দেখুন
                          </a>
                        )}

                        {admin.history.length > 0 && (
                          <div className="rounded-xl bg-[#F8FBFA] px-3 py-2 text-[11px] space-y-1 dark:bg-white/[0.025]">
                            {admin.history.map((h, i) => (
                              <p key={`${h.at}-${i}`} className="text-[#47635A] dark:text-slate-400">
                                {formatIsoShort(h.at)} · <strong className="text-[#10231C] dark:text-slate-200">{h.action}</strong> ({h.by})
                                {h.note ? ` — ${h.note}` : ''}
                              </p>
                            ))}
                          </div>
                        )}

                        {r.status !== 'actioned' && r.status !== 'dismissed' && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {r.status === 'pending' && (
                              <button
                                type="button"
                                disabled={busyId === r.id}
                                onClick={async () => {
                                  setBusyId(r.id);
                                  try {
                                    await updateReportWorkflow(r, 'reviewed', 'পর্যালোচনায় নেওয়া হয়েছে');
                                    onToast('success', 'পর্যালোচনায় নেওয়া হয়েছে।');
                                  } catch {
                                    onToast('error', 'আপডেট করা যায়নি।');
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-slate-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100"
                              >
                                পর্যালোচনায় নিন
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => {
                                setWarnTarget(r);
                                setWarnText('');
                                setWarnSendNotice(true);
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              সতর্ক করুন
                            </button>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={async () => {
                                setBusyId(r.id);
                                try {
                                  await updateReportWorkflow(r, 'actioned', 'কনটেন্ট সরানো হয়েছে');
                                  onToast('success', 'কনটেন্ট সরানোর সিদ্ধান্ত নথিভুক্ত হয়েছে।');
                                } catch {
                                  onToast('error', 'আপডেট করা যায়নি।');
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              কনটেন্ট সরান
                            </button>
                            {matchedClub && !matchedClub.isOwnerClub && !matchedClub.suspended && (
                              <button
                                type="button"
                                disabled={busyId === r.id}
                                onClick={() => {
                                  setSuspendTarget({ report: r, club: matchedClub });
                                  setSuspendReason(meta.reasonText.slice(0, 120));
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                ক্লাব স্থগিত
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={async () => {
                                setBusyId(r.id);
                                try {
                                  await updateReportWorkflow(r, 'actioned', 'সমাধান করা হয়েছে');
                                  onToast('success', 'রিপোর্ট সমাধান হয়েছে।');
                                } catch {
                                  onToast('error', 'আপডেট করা যায়নি।');
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              সমাধান
                            </button>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => {
                                setDismissTarget(r);
                                setDismissReason('');
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:bg-white/5 dark:text-slate-300"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              বাতিল
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Sub-tab 2: Appeals */}
          {modSubTab === 'appeals' && (
            <section className={`${ADMIN_CARD_CLS} p-4 sm:p-5 space-y-3`}>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
                <Scale className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                আপিল ও স্থগিতাদেশ পর্যালোচনা
              </h3>
              {appealTickets.length === 0 ? (
                <AdminEmptyState icon={Scale} title="কোনো আপিল নেই" />
              ) : (
                <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                  {appealTickets.map((t) => (
                    <div key={t.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#072B22] dark:text-white">{t.subject}</p>
                          <p className="text-xs text-[#47635A] dark:text-slate-400">
                            {t.clubNameBn || 'ক্লাব'} · {t.createdByName} · {formatBnDate(t.createdAt)}
                          </p>
                        </div>
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${TICKET_STATUS_STYLE[t.status] || ''}`}>
                          {TICKET_STATUS_BN[t.status] || t.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#334B43] dark:text-slate-300">{t.message}</p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          value={replyDrafts[t.id] ?? t.adminReply ?? ''}
                          onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                          placeholder="আপিলের উত্তর লিখুন…"
                          className={ADMIN_INPUT_CLS}
                        />
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => void replyTicket(t, 'resolved')}
                          className="min-h-[42px] shrink-0 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                        >
                          সমাধান
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Sub-tab 3: Suspended Clubs */}
          {modSubTab === 'suspended' && (
            <section className={`${ADMIN_CARD_CLS} p-4 sm:p-5 space-y-3`}>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
                <Ban className="h-4 w-4 text-rose-600" aria-hidden="true" />
                স্থগিত ক্লাব ({toBanglaDigits(suspendedClubs.length)})
              </h3>
              {suspendedClubs.length === 0 ? (
                <AdminEmptyState icon={CheckCircle2} title="কোনো স্থগিত ক্লাব নেই" />
              ) : (
                <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                  {suspendedClubs.map((c) => (
                    <div key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-bold text-[#072B22] dark:text-white">{c.nameBn}</p>
                        <p className="text-xs text-[#47635A] dark:text-slate-400">
                          কারণ: {c.suspendReason || 'উল্লেখ নেই'} · তারিখ: {formatBnDate(c.suspendedAt)} · করেছেন: {c.suspendedBy || '—'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUnsuspendTarget(c)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        পুনরায় সক্রিয়
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Sub-tab 4: Auto-flag Rules (OFF by default) */}
          {modSubTab === 'rules' && (
            <section className={`${ADMIN_CARD_CLS} p-4 sm:p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
                  <SlidersHorizontal className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                  অটো-ফ্ল্যাগ নিয়ম
                </h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={rules.enabled}
                  onClick={() => setRules((prev) => ({ ...prev, enabled: !prev.enabled }))}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${
                    rules.enabled ? 'bg-[#059669]' : 'bg-slate-300 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${
                      rules.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">
                    ফ্ল্যাগ করতে সর্বনিম্ন রিপোর্ট সংখ্যা
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={rules.minReportsForFlag}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        minReportsForFlag: Math.max(1, Math.min(20, Number(e.target.value) || 3)),
                      }))
                    }
                    className={ADMIN_INPUT_CLS}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">
                    নিষিদ্ধ শব্দ (কমা দিয়ে আলাদা করুন)
                  </label>
                  <textarea
                    rows={3}
                    value={bannedWordsText}
                    onChange={(e) => setBannedWordsText(e.target.value)}
                    placeholder="উদাহরণ: প্রতারণা, স্প্যাম লিংক"
                    className={`${ADMIN_INPUT_CLS} py-2.5`}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingRules}
                  onClick={() => void handleSaveRules()}
                  className="min-h-[40px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
                >
                  {savingRules ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Warn Modal */}
      {warnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setWarnTarget(null)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-md p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
              সতর্কবার্তা — {warnTarget.clubNameBn}
            </h3>
            <textarea
              rows={3}
              value={warnText}
              onChange={(e) => setWarnText(e.target.value)}
              placeholder="সতর্কতার কারণ ও নির্দেশনা…"
              className={`${ADMIN_INPUT_CLS} py-2.5`}
            />
            <label className="flex items-center gap-2 text-xs text-[#334B43] dark:text-slate-300">
              <input
                type="checkbox"
                checked={warnSendNotice}
                onChange={(e) => setWarnSendNotice(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              অ্যাপ নোটিশ হিসেবেও পাঠান
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setWarnTarget(null)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                disabled={busyId === warnTarget.id || !warnText.trim()}
                onClick={() => void handleWarnSubmit()}
                className="min-h-[38px] rounded-xl bg-amber-600 px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                সতর্ক করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dismiss Modal */}
      {dismissTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDismissTarget(null)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-sm p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">রিপোর্ট বাতিল</h3>
            <input
              value={dismissReason}
              onChange={(e) => setDismissReason(e.target.value)}
              placeholder="বাতিলের কারণ (ঐচ্ছিক)"
              className={ADMIN_INPUT_CLS}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDismissTarget(null)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                onClick={async () => {
                  setBusyId(dismissTarget.id);
                  try {
                    await updateReportWorkflow(dismissTarget, 'dismissed', 'বাতিল করা হয়েছে', dismissReason.trim());
                    onToast('success', 'রিপোর্ট বাতিল হয়েছে।');
                    setDismissTarget(null);
                  } catch {
                    onToast('error', 'বাতিল করা যায়নি।');
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="min-h-[38px] rounded-xl bg-slate-700 px-4 text-xs font-bold text-white"
              >
                নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend Club Confirm Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSuspendTarget(null)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-sm p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300">
              স্থগিত করুন — {suspendTarget.club.nameBn}
            </h3>
            <input
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="স্থগিতের কারণ"
              className={ADMIN_INPUT_CLS}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSuspendTarget(null)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                disabled={busyId === suspendTarget.club.id}
                onClick={() => void handleSuspendConfirm()}
                className="min-h-[38px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white"
              >
                স্থগিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsuspend Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(unsuspendTarget)}
        title="ক্লাব পুনরায় সক্রিয়"
        message={`${unsuspendTarget?.nameBn || ''} আবার সক্রিয় করা হবে।`}
        confirmText="সক্রিয় করুন"
        busy={Boolean(unsuspendTarget && busyId === unsuspendTarget.id)}
        onCancel={() => setUnsuspendTarget(null)}
        onConfirm={() => void handleUnsuspendConfirm()}
      />
    </div>
  );
}
