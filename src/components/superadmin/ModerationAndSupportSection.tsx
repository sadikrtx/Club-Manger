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
  open: 'bg-amber-50 text-amber-800 border-amber-200',
  in_progress: 'bg-teal-50 text-teal-800 border-teal-200',
  resolved: 'bg-emerald-50 text-[#065F46] border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const REPORT_STATUS_BN: Record<string, string> = {
  pending: 'অপেক্ষমাণ',
  reviewed: 'পর্যালোচিত',
  actioned: 'ব্যবস্থা নেওয়া',
  dismissed: 'বাতিল',
};

const REPORT_STATUS_STYLE: Record<string, string> = {
  pending: 'bg-rose-50 text-rose-800 border-rose-200',
  reviewed: 'bg-amber-50 text-amber-800 border-amber-200',
  actioned: 'bg-emerald-50 text-[#065F46] border-emerald-200',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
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
    <div className={mode === 'both' ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : 'space-y-4'}>
      {/* Support Inbox */}
      {showSupport && (
        <section className="rounded-[22px] border border-[#10231C]/10 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#059669]">
                <Inbox className="h-4.5 w-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-[#10231C]">
                  সাপোর্ট ইনবক্স ({toBanglaDigits(tickets.length)})
                </h3>
                <p className="text-xs text-[#47635A] tabular-nums">
                  অনিষ্পন্ন: {toBanglaDigits(openTicketCount)} টি · ক্লাব থেকে আসা সহায়তা অনুরোধ
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] p-1">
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
                      ? 'bg-[#064E3B] text-white'
                      : 'text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F4F7F6]/60 px-4 py-8 text-center">
              <Inbox className="mx-auto h-7 w-7 text-[#059669]/50" />
              <p className="mt-2 text-sm font-semibold text-[#10231C]">কোনো সাপোর্ট টিকিট নেই</p>
              <p className="mt-0.5 text-xs text-[#47635A]">
                ক্লাব অ্যাডমিনরা সহায়তা চাইলে এখানে দেখা যাবে।
              </p>
            </div>
          ) : (
            <div className={mode === 'both' ? 'space-y-2.5 max-h-96 overflow-y-auto pr-1' : 'divide-y divide-[#10231C]/8'}>
              {filteredTickets.map((t) => (
                <div
                  key={t.id}
                  className={
                    mode === 'both'
                      ? 'rounded-xl border border-[#10231C]/8 bg-[#F9FBFA] p-3.5 space-y-2.5'
                      : 'py-4 first:pt-1 last:pb-1 space-y-2.5'
                  }
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#10231C]">{t.subject}</p>
                      <p className="text-xs text-[#47635A]">
                        {t.clubNameBn || 'ক্লাব'} · {t.createdByName}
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
                  <p className="text-xs leading-relaxed text-[#334B43]">{t.message}</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={replyDrafts[t.id] ?? t.adminReply ?? ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="ক্লাবের জন্য উত্তর লিখুন..."
                      className="min-h-[38px] flex-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs focus:border-[#059669] focus:outline-none"
                    />
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void replyTicket(t, 'in_progress')}
                        className="min-h-[38px] rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-semibold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50"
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
        <section className="rounded-[22px] border border-[#10231C]/10 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <ShieldAlert className="h-4.5 w-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-[#10231C]">
                  মডারেশন কিউ ({toBanglaDigits(reports.length)})
                </h3>
                <p className="text-xs text-[#47635A] tabular-nums">
                  অপেক্ষমাণ অভিযোগ: {toBanglaDigits(pendingReportCount)} টি · কনটেন্ট ও নীতিমালা পর্যালোচনা
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] p-1">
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
                      ? 'bg-[#064E3B] text-white'
                      : 'text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F4F7F6]/60 px-4 py-8 text-center">
              <ShieldAlert className="mx-auto h-7 w-7 text-[#059669]/50" />
              <p className="mt-2 text-sm font-semibold text-[#10231C]">কোনো অভিযোগ বা ফ্ল্যাগ নেই</p>
              <p className="mt-0.5 text-xs text-[#47635A]">
                ব্যবহারকারীরা কোনো কনটেন্ট রিপোর্ট করলে এখানে তালিকাভুক্ত হবে।
              </p>
            </div>
          ) : (
            <div className={mode === 'both' ? 'space-y-2.5 max-h-96 overflow-y-auto pr-1' : 'divide-y divide-[#10231C]/8'}>
              {filteredReports.map((r) => (
                <div
                  key={r.id}
                  className={
                    mode === 'both'
                      ? 'rounded-xl border border-[#10231C]/8 bg-[#F9FBFA] p-3.5 space-y-2.5'
                      : 'py-4 first:pt-1 last:pb-1 space-y-2.5'
                  }
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#10231C]">{r.targetTitle}</p>
                      <p className="text-xs text-[#47635A]">
                        {r.clubNameBn} · রিপোর্ট করেছেন: {r.reportedByName}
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
                  <p className="text-xs leading-relaxed text-[#334B43]">{r.reason}</p>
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
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#47635A] hover:bg-slate-50 disabled:opacity-50"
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
