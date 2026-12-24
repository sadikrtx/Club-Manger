import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  Paperclip,
  Plus,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import {
  ApprovalThresholdSheet,
  ExpenseRequestDetailSheet,
  ExpenseRequestFormSheet,
} from '../components/ExpenseRequestModals';
import { useFinance } from '../context/FinanceContext';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import {
  EXPENSE_REQUEST_STATUS_META,
  ExpenseRequestStatus,
  type ExpenseRequestRecord,
} from '../types/finance';

interface ExpenseRequestsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

type FilterKey = 'all' | ExpenseRequestStatus;

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'সব' },
  { key: ExpenseRequestStatus.PENDING, label: 'অপেক্ষমাণ' },
  { key: ExpenseRequestStatus.APPROVED, label: 'অনুমোদিত' },
  { key: ExpenseRequestStatus.REJECTED, label: 'বাতিল' },
  { key: ExpenseRequestStatus.PAID, label: 'পরিশোধিত' },
];

export function ExpenseRequestsPage({ onToast }: ExpenseRequestsPageProps) {
  const {
    expenseRequests,
    approvalThreshold,
    isPresident,
    canManageFinance,
    canRequestExpense,
    pendingRequestCount,
    approvedUnpaidCount,
    getFundName,
  } = useFinance();

  const [filter, setFilter] = useState<FilterKey>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [resubmitFrom, setResubmitFrom] = useState<ExpenseRequestRecord | null>(null);
  const [selected, setSelected] = useState<ExpenseRequestRecord | null>(null);
  const [thresholdOpen, setThresholdOpen] = useState(false);

  const canAccess = canManageFinance || canRequestExpense;

  const filtered = useMemo(() => {
    if (filter === 'all') return expenseRequests;
    return expenseRequests.filter((r) => r.status === filter);
  }, [expenseRequests, filter]);

  if (!canAccess) {
    return (
      <div className="space-y-4">
        <Link
          to="/finance"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>হিসাবে ফিরুন</span>
        </Link>
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-lg font-bold text-[#10231C]">প্রবেশাধিকার নেই</h1>
          <p className="mt-1 text-sm text-[#47635A]">
            খরচের আবেদন শুধু কমিটির নির্ধারিত সদস্যরাই দেখতে পারেন।
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/finance"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>হিসাব</span>
        </Link>
        {isPresident && (
          <button
            type="button"
            onClick={() => setThresholdOpen(true)}
            className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-white bg-white/85 px-3.5 text-sm font-semibold text-[#065F46] shadow-sm"
          >
            <Settings className="h-4 w-4" />
            <span>সীমা সেটিং</span>
          </button>
        )}
      </div>

      {/* Top Glass Header */}
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10231C]">খরচের আবেদন ও অনুমোদন</h1>
            <p className="mt-1 text-sm text-[#47635A]">
              {canManageFinance
                ? approvalThreshold === 0
                  ? 'নিয়ম: প্রতিটি খরচেই সভাপতির অনুমোদন লাগবে (সভাপতির সরাসরি এন্ট্রি অডিট লগসহ "সরাসরি খরচ" হিসেবে চিহ্নিত হয়)'
                  : `নিয়ম: ${formatMoney(approvalThreshold)}-এর বেশি খরচে সভাপতির অনুমোদন লাগবে (সভাপতির সরাসরি এন্ট্রি অডিট লগড হয়)`
                : 'আপনার পাঠানো খরচের আবেদন ও অবস্থা'}
            </p>
          </div>
          {canRequestExpense && (
            <button
              type="button"
              onClick={() => {
                setResubmitFrom(null);
                setFormOpen(true);
              }}
              className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন আবেদন</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-amber-50/90 p-3.5 border border-amber-100">
            <p className="text-xs font-semibold text-amber-800">অপেক্ষমাণ অনুমোদন</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-900">
              {pendingRequestCount}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/90 p-3.5 border border-emerald-100">
            <p className="text-xs font-semibold text-emerald-800">
              অনুমোদিত, পরিশোধ বাকি
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">
              {approvedUnpaidCount}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`tap-scale min-h-[48px] shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold ${
                active
                  ? 'border-[#065F46] bg-[#065F46] text-white'
                  : 'border-white bg-white/85 text-[#47635A]'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Request List */}
      {filtered.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <p className="text-base font-bold text-[#10231C]">কোনো আবেদন নেই</p>
          <p className="mt-1 text-sm text-[#47635A]">
            {filter === 'all'
              ? canRequestExpense
                ? 'উপরের "নতুন আবেদন" বাটনে ট্যাপ করে খরচের আবেদন পাঠান।'
                : 'এই মুহূর্তে কোনো খরচের আবেদন নেই।'
              : 'এই বিভাগে কোনো আবেদন পাওয়া যায়নি।'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((req) => {
            const meta = EXPENSE_REQUEST_STATUS_META[req.status];
            return (
              <button
                key={req.id}
                type="button"
                onClick={() => setSelected(req)}
                className="list-card tap-scale flex w-full items-center gap-3 rounded-[20px] p-4 text-left hover:bg-white"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-sm font-bold text-[#10231C] truncate">
                      {req.category}
                    </span>
                    {req.hasProof && (
                      <Paperclip className="h-3.5 w-3.5 shrink-0 text-[#47635A]" />
                    )}
                    {req.eventId && req.eventName && (
                      <span className="inline-flex max-w-[140px] truncate rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        {req.eventName}
                      </span>
                    )}
                    {req.matchId && req.matchName && (
                      <span className="inline-flex max-w-[140px] truncate rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        ম্যাচ: {req.matchName}
                      </span>
                    )}
                    {req.inventoryItemId && req.inventoryItemName && (
                      <span className="inline-flex max-w-[140px] truncate rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        জিনিস: {req.inventoryItemName}
                      </span>
                    )}
                    {req.aidCaseId && req.aidCaseTitle && (
                      <span className="inline-flex max-w-[150px] truncate rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        সাহায্য: {req.aidCaseTitle}
                      </span>
                    )}
                    {req.socialActivityId && req.socialActivityName && (
                      <span className="inline-flex max-w-[150px] truncate rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        কার্যক্রম: {req.socialActivityName}
                      </span>
                    )}
                  </div>

                  <p className="line-clamp-1 text-xs text-[#47635A]">
                    {req.requestedByName} · {getFundName(req.fundId)} · {formatDateBnEn(req.date)}
                  </p>
                  {req.status === ExpenseRequestStatus.REJECTED && req.rejectReason && (
                    <p className="line-clamp-1 text-xs font-semibold text-rose-700">
                      বাতিলের কারণ: {req.rejectReason}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-base font-bold tabular-nums text-[#10231C]">
                    {formatMoney(req.amount)}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#47635A]/60" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      <ExpenseRequestFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        resubmitFrom={resubmitFrom}
        onSaved={(msg) => onToast('success', msg)}
      />

      <ExpenseRequestDetailSheet
        request={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        onResubmit={(req) => {
          setResubmitFrom(req);
          setFormOpen(true);
        }}
        onToast={onToast}
      />

      <ApprovalThresholdSheet
        open={thresholdOpen}
        onClose={() => setThresholdOpen(false)}
        onToast={onToast}
      />
    </div>
  );
}
