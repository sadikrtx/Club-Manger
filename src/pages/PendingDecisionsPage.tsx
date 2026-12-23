import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  ClipboardList,
} from 'lucide-react';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import {
  formatDateShortBnEn,
  formatTimestampBnEn,
  isDecisionOverdue,
} from '../lib/datetime';
import { getSaveErrorMessage } from '../lib/errors';

interface PendingDecisionsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function PendingDecisionsPage({ onToast }: PendingDecisionsPageProps) {
  const { pendingDecisions, loading, canCompleteDecision, markDecisionDone } =
    useNoticeMeeting();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/notices"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/80 px-4 text-sm font-semibold text-[#10231C] shadow-sm hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>নোটিশ ও সভা</span>
        </Link>
      </div>

      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <ClipboardList className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-[#10231C]">বাকি সিদ্ধান্ত</h1>
            <p className="text-sm text-[#47635A]">
              সকল সভার অসমাপ্ত সিদ্ধান্ত (পুরনো সিদ্ধান্ত আগে)
            </p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-3 border-amber-200 border-t-amber-600" />
          <p className="mt-3 text-sm font-medium text-[#47635A]">সিদ্ধান্ত লোড হচ্ছে…</p>
        </div>
      ) : pendingDecisions.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Check className="h-7 w-7" />
          </div>
          <h2 className="mt-3 text-lg font-bold text-[#10231C]">
            কোনো বাকি সিদ্ধান্ত নেই
          </h2>
          <p className="mt-1 text-sm text-[#47635A]">
            সকল সভার সিদ্ধান্ত সম্পন্ন হয়েছে অথবা এখনো কোনো সিদ্ধান্ত যোগ করা হয়নি।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pendingDecisions.map((d) => {
            const overdue = isDecisionOverdue(d);
            const canComplete = canCompleteDecision(d);

            return (
              <article
                key={d.id}
                className={`list-card rounded-[22px] p-4 ${
                  overdue ? 'border-l-4 border-l-amber-500 bg-amber-50/85' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/meetings/${d.meetingId}`}
                    className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800 hover:bg-violet-200"
                  >
                    <CalendarClock className="h-3 w-3 shrink-0" />
                    <span className="max-w-[200px] truncate">{d.meetingTitle}</span>
                  </Link>

                  {overdue && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
                      <AlertCircle className="h-3 w-3" />
                      <span>মেয়াদ পেরিয়েছে</span>
                    </span>
                  )}
                </div>

                <p className="mt-2.5 whitespace-pre-wrap break-words text-base font-bold leading-snug text-[#10231C]">
                  {d.text}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#47635A]">
                  {d.responsibleMemberName && (
                    <span>
                      দায়িত্ব: <strong className="text-[#10231C]">{d.responsibleMemberName}</strong>
                    </span>
                  )}
                  {d.deadline && (
                    <span className="tabular-nums">
                      শেষ তারিখ: <strong className={overdue ? 'text-amber-800' : 'text-[#10231C]'}>{formatDateShortBnEn(d.deadline)}</strong>
                    </span>
                  )}
                  {d.createdAt && (
                    <span className="tabular-nums">
                      তৈরি: {formatTimestampBnEn(d.createdAt)}
                    </span>
                  )}
                </div>

                {canComplete && (
                  <div className="mt-3 pt-3 border-t border-[#10231C]/8">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await markDecisionDone(d);
                          onToast('success', 'সিদ্ধান্তটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
                        } catch (err) {
                          onToast('error', getSaveErrorMessage(err));
                        }
                      }}
                      className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Check className="h-4 w-4" />
                      <span>সম্পন্ন করুন</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
