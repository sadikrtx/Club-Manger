import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Inbox, ShieldAlert, XCircle } from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import type { ModerationReport, SupportTicket } from '../../types/features2';

interface Props {
  mode?: 'both' | 'support' | 'moderation';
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
  reviewed: 'পর্যালোচিত',
  actioned: 'ব্যবস্থা নেওয়া',
  dismissed: 'বাতিল',
};

const REPORT_STATUS_STYLE: Record<string, string> = {
  pending: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30',
  reviewed: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30',
  actioned: 'bg-emerald-50 text-[#065F46] border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/10',
};

export function ModerationAndSupportSection({ mode = 'both', onLogAudit, onToast }: Props) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'actioned' | 'dismissed'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const showSupport = mode === 'both' || mode === 'support';
  const showModeration = mode === 'both' || mode === 'moderation';

  useEffect(() => {
    const unsubs: Array<() => void> = [];
    if (showSupport) {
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
          query(collection(db, 'moderationReports'), limit(100)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ModerationReport);
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setReports(list);
          },
          () => setReports([]),
        ),
      );
    }
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [showSupport, showModeration]);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'all') return tickets;
    return tickets.filter((t) => t.status === ticketFilter);
  }, [tickets, ticketFilter]);

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return reports;
    return reports.filter((r) => r.status === reportFilter);
  }, [reports, reportFilter]);

  const openTicketCount = useMemo(
    () => tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
    [tickets],
  );
  const pendingReportCount = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports],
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

  const reviewReport = async (r: ModerationReport, status: ModerationReport['status']) => {
    setBusyId(r.id);
    try {
      await updateDoc(doc(db, 'moderationReports', r.id), {
        status,
        adminNote: status === 'actioned' ? 'ব্যবস্থা নেওয়া হয়েছে' : 'পর্যালোচনা শেষে বাতিল',
        updatedAt: serverTimestamp(),
      });
      const statusLabel = REPORT_STATUS_BN[status] || status;
      await onLogAudit('মডারেশন পর্যালোচনা', r.id, r.targetTitle, `অবস্থা: ${statusLabel}`);
      onToast('success', `মডারেশন রিপোর্ট "${statusLabel}" হয়েছে।`);
    } catch {
      onToast('error', 'রিপোর্ট আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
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
                  অনিষ্পন্ন: {toBanglaDigits(openTicketCount)} টি · ক্লাব থেকে আসা সহায়তা অনুরোধ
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

          {filteredTickets.length === 0 ? (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F4F7F6]/65 px-4 py-6 text-center dark:border-emerald-500/25 dark:bg-white/[0.03]">
                <Inbox className="mx-auto h-7 w-7 text-[#059669]/60 dark:text-emerald-400/70" />
                <p className="mt-2 text-sm font-bold text-[#10231C] dark:text-white">
                  {ticketFilter === 'all'
                    ? 'এই মুহূর্তে কোনো সাপোর্ট টিকিট নেই'
                    : 'এই ফিল্টারে কোনো সাপোর্ট টিকিট নেই'}
                </p>
                <p className="mt-0.5 text-xs text-[#47635A] dark:text-slate-400">
                  কোনো ক্লাবের সভাপতি বা অ্যাডমিন সহায়তা পাঠালে তাৎক্ষণিকভাবে এখানে দেখা যাবে।
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 text-xs text-[#47635A] sm:grid-cols-3 dark:text-slate-400">
                <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="font-bold text-[#064E3B] dark:text-emerald-300">১. বিলিং ও প্ল্যান</p>
                  <p className="mt-0.5">পেমেন্ট বা সাবস্ক্রিপশন সংক্রান্ত প্রশ্ন এলে লেনদেন আইডি মিলিয়ে উত্তর দিন।</p>
                </div>
                <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="font-bold text-[#064E3B] dark:text-emerald-300">২. দ্রুত সমাধান লক্ষ্য</p>
                  <p className="mt-0.5">টিকিটের উত্তর লিখে “চলমান” বা “সমাধান” চিহ্নিত করলে ক্লাবে আপডেট পৌঁছায়।</p>
                </div>
                <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="font-bold text-[#064E3B] dark:text-emerald-300">৩. অডিট লগে সংরক্ষণ</p>
                  <p className="mt-0.5">প্রতিটি টিকিট আপডেট স্বয়ংক্রিয়ভাবে সুপার অ্যাডমিন অডিট লগে সংরক্ষিত হয়।</p>
                </div>
              </div>
            </div>
          ) : (
            <div className={mode === 'both' ? 'max-h-96 space-y-2.5 overflow-y-auto pr-1' : 'divide-y divide-[#10231C]/8 dark:divide-white/8'}>
              {filteredTickets.map((t) => (
                <div
                  key={t.id}
                  className={
                    mode === 'both'
                      ? 'rounded-xl border border-[#10231C]/8 bg-[#F9FBFA] p-3.5 space-y-2.5 dark:border-white/10 dark:bg-white/[0.03]'
                      : 'py-4 first:pt-1 last:pb-1 space-y-2.5'
                  }
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#10231C] dark:text-white">{t.subject}</p>
                      <p className="text-xs text-[#47635A] dark:text-slate-400">
                        {t.clubNameBn || 'ক্লাব'} · প্রেরক: {t.createdByName}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        TICKET_STATUS_STYLE[t.status] || 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/10'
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
                      className="min-h-[38px] flex-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
                    />
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void replyTicket(t, 'in_progress')}
                        className="min-h-[38px] rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-semibold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-white/5 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                      >
                        চলমান
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void replyTicket(t, 'resolved')}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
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

      {/* Moderation Queue */}
      {showModeration && (
        <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-4 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                <ShieldAlert className="h-4.5 w-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-[#10231C] dark:text-white">
                  মডারেশন কিউ ({toBanglaDigits(reports.length)})
                </h3>
                <p className="text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                  অপেক্ষমাণ অভিযোগ: {toBanglaDigits(pendingReportCount)} টি · কনটেন্ট ও নীতিমালা পর্যালোচনা
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] p-1 dark:border-white/10 dark:bg-white/[0.04]">
              {(
                [
                  ['all', 'সব'],
                  ['pending', 'অপেক্ষমাণ'],
                  ['actioned', 'ব্যবস্থা নেওয়া'],
                  ['dismissed', 'বাতিল'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setReportFilter(id)}
                  className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    reportFilter === id
                      ? 'bg-[#064E3B] text-white dark:bg-emerald-600'
                      : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F4F7F6]/65 px-4 py-6 text-center dark:border-emerald-500/25 dark:bg-white/[0.03]">
                <ShieldAlert className="mx-auto h-7 w-7 text-[#059669]/60 dark:text-emerald-400/70" />
                <p className="mt-2 text-sm font-bold text-[#10231C] dark:text-white">কোনো অভিযোগ বা ফ্ল্যাগ নেই</p>
                <p className="mt-0.5 text-xs text-[#47635A] dark:text-slate-400">
                  সকল ক্লাব ও কনটেন্ট এখন নীতিমালা অনুযায়ী নিরাপদ অবস্থায় রয়েছে।
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 text-xs text-[#47635A] sm:grid-cols-2 dark:text-slate-400">
                <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="font-bold text-[#064E3B] dark:text-emerald-300">নীতিমালা যাচাই</p>
                  <p className="mt-0.5">সদস্য বা ভিজিটর কোনো ক্লাব পেজ বা নোটিশ রিপোর্ট করলে এখানে অগ্রাধিকার তালিকায় আসবে।</p>
                </div>
                <div className="rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="font-bold text-[#064E3B] dark:text-emerald-300">ক্লাব স্থগিত ক্ষমতা</p>
                  <p className="mt-0.5">গুরুতর অভিযোগ প্রমাণিত হলে “সব ক্লাব” থেকে কারণ উল্লেখ করে সাময়িক স্থগিত করা যাবে।</p>
                </div>
              </div>
            </div>
          ) : (
            <div className={mode === 'both' ? 'max-h-96 space-y-2.5 overflow-y-auto pr-1' : 'divide-y divide-[#10231C]/8 dark:divide-white/8'}>
              {filteredReports.map((r) => (
                <div
                  key={r.id}
                  className={
                    mode === 'both'
                      ? 'rounded-xl border border-[#10231C]/8 bg-[#F9FBFA] p-3.5 space-y-2.5 dark:border-white/10 dark:bg-white/[0.03]'
                      : 'py-4 first:pt-1 last:pb-1 space-y-2.5'
                  }
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#10231C] dark:text-white">{r.targetTitle}</p>
                      <p className="text-xs text-[#47635A] dark:text-slate-400">
                        {r.clubNameBn} · রিপোর্ট করেছেন: {r.reportedByName}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        REPORT_STATUS_STYLE[r.status] || 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/10'
                      }`}
                    >
                      {REPORT_STATUS_BN[r.status] || r.status}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#334B43] dark:text-slate-300">{r.reason}</p>
                  {r.status === 'pending' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void reviewReport(r, 'actioned')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        ব্যবস্থা নিন
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void reviewReport(r, 'dismissed')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#47635A] hover:bg-slate-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        বাতিল করুন
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
