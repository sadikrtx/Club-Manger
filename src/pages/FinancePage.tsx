import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Landmark,
  Plus,
  Settings,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import { ApprovalThresholdSheet } from '../components/ExpenseRequestModals';
import { FundFormSheet, QuickAddActionSheet } from '../components/FundModals';
import { SkeletonCards } from '../components/SkeletonCards';
import { useFinance } from '../context/FinanceContext';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import {
  ENTRY_TYPE_META,
  FUND_COLORS,
  MoneyEntryType,
  type MoneyEntryRecord,
} from '../types/finance';

interface FinancePageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function FinanceSegments({
  active,
}: {
  active: 'summary' | 'chanda' | 'entries' | 'reports';
}) {
  const items: Array<{
    key: 'summary' | 'chanda' | 'entries' | 'reports';
    label: string;
    to: string;
  }> = [
    { key: 'summary', label: 'সারসংক্ষেপ', to: '/finance' },
    { key: 'chanda', label: 'চাঁদা', to: '/finance/chanda' },
    { key: 'entries', label: 'লেনদেন', to: '/finance/entries' },
    { key: 'reports', label: 'রিপোর্ট', to: '/finance/reports' },
  ];

  return (
    <nav
      aria-label="হিসাবের বিভাগ"
      className="glass-surface grid grid-cols-4 gap-1 rounded-2xl p-1"
    >
      {items.map((item) => {
        const isCurrent = active === item.key;
        return (
          <Link
            key={item.key}
            to={item.to}
            className={`tap-scale flex min-h-[46px] items-center justify-center rounded-xl px-1 text-center text-[13px] font-bold whitespace-nowrap transition-colors sm:text-sm ${
              isCurrent
                ? 'bg-[#065F46] text-white shadow-sm'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function FinancePage({ onToast }: FinancePageProps) {
  const navigate = useNavigate();
  const {
    funds,
    entries,
    totals,
    totalDueAmount,
    dueMemberCount,
    approvalThreshold,
    pendingRequestCount,
    approvedUnpaidCount,
    myPendingRequestCount,
    myRejectedRequestCount,
    loading,
    canManageFinance,
    isPresident,
    isCashier,
    canRequestExpense,
    getFundName,
  } = useFinance();

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formType, setFormType] = useState<MoneyEntryType>(MoneyEntryType.INCOME);
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [fundFormOpen, setFundFormOpen] = useState(false);
  const [thresholdOpen, setThresholdOpen] = useState(false);

  const recentEntries = entries.slice(0, 8);

  const handleOpenCreate = (type: MoneyEntryType) => {
    setEditingEntry(null);
    setEditingReceipt(null);
    setFormType(type);
    setFormOpen(true);
  };

  const handleEdit = (entry: MoneyEntryRecord, receiptUrl: string | null) => {
    setSelectedEntry(null);
    setEditingEntry(entry);
    setEditingReceipt(receiptUrl);
    setFormType(entry.type);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      <FinanceSegments active="summary" />

      {/* Hero Row: 2:1 on desktop, stacked on mobile */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-white shadow-lg shadow-[#065F46]/25 sm:p-6 lg:col-span-2 lg:flex lg:flex-col lg:justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-emerald-100">মোট ব্যালেন্স</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl lg:text-5xl">
                {formatMoney(totals.totalBalance)}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              {canManageFinance && (
                <button
                  type="button"
                  onClick={() => setQuickAddOpen(true)}
                  className="tap-scale hidden lg:inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-bold text-[#065F46] shadow-sm hover:bg-emerald-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন লেনদেন</span>
                </button>
              )}
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/18 text-white">
                <Wallet className="h-6 w-6" />
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => navigate('/finance/entries?type=income')}
              className="tap-scale rounded-2xl border border-white/25 bg-white/14 p-3.5 text-left transition hover:bg-white/20"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-50">
                <ArrowDownLeft className="h-4 w-4 shrink-0" />
                <span>এই মাসের আয়</span>
              </div>
              <p className="mt-1 text-lg font-bold tabular-nums text-white sm:text-xl">
                {formatMoney(totals.monthIncome)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => navigate('/finance/entries?type=expense')}
              className="tap-scale rounded-2xl border border-white/25 bg-white/14 p-3.5 text-left transition hover:bg-white/20"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-50">
                <ArrowUpRight className="h-4 w-4 shrink-0" />
                <span>এই মাসের ব্যয়</span>
              </div>
              <p className="mt-1 text-lg font-bold tabular-nums text-white sm:text-xl">
                {formatMoney(totals.monthExpense)}
              </p>
            </button>
          </div>
        </section>

        <div className="flex flex-col gap-3">
      {/* বকেয়া চাঁদা Summary Card */}
      <Link
        to="/finance/dues"
        className="glass-surface tap-scale flex min-h-[74px] items-center justify-between gap-3 rounded-[22px] p-4 hover:bg-white/85"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-bold text-[#10231C]">বকেয়া চাঁদা</p>
            <p className="text-xs text-[#47635A]">
              {dueMemberCount > 0
                ? `${dueMemberCount} জন সদস্যের চাঁদা বাকি আছে`
                : 'কোনো বকেয়া চাঁদা নেই'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-lg font-bold tabular-nums text-amber-700">
            {formatMoney(totalDueAmount)}
          </span>
          <ChevronRight className="h-5 w-5 text-[#47635A]" />
        </div>
      </Link>

      {/* Expense Approval Queue Card (president, cashier, and requester roles only) */}
      {(canManageFinance || canRequestExpense) && (
        <div className="glass-surface rounded-[22px] p-4 space-y-2.5">
          <Link
            to="/finance/approvals"
            className="tap-scale flex min-h-[56px] items-center justify-between gap-3"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  (isPresident && pendingRequestCount > 0) ||
                  (isCashier && approvedUnpaidCount > 0) ||
                  (!canManageFinance && (myPendingRequestCount > 0 || myRejectedRequestCount > 0))
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">
                  {isPresident
                    ? 'খরচের অনুমোদন'
                    : isCashier
                      ? 'অনুমোদিত, পরিশোধ বাকি'
                      : 'খরচের আবেদন'}
                </p>
                <p className="text-xs text-[#47635A]">
                  {isPresident
                    ? pendingRequestCount > 0
                      ? `${pendingRequestCount}টি আবেদন অনুমোদনের অপেক্ষায়`
                      : 'কোনো অপেক্ষমাণ আবেদন নেই'
                    : isCashier
                      ? `${approvedUnpaidCount}টি পরিশোধ বাকি · ${pendingRequestCount}টি অপেক্ষমাণ`
                      : `অপেক্ষমাণ: ${myPendingRequestCount} · বাতিল: ${myRejectedRequestCount}`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-xl font-bold tabular-nums text-[#065F46]">
                {isPresident
                  ? pendingRequestCount
                  : isCashier
                    ? approvedUnpaidCount
                    : myPendingRequestCount + myRejectedRequestCount}
              </span>
              <ChevronRight className="h-5 w-5 text-[#47635A]" />
            </div>
          </Link>

          {canManageFinance && (
            <div className="flex items-center justify-between gap-2 border-t border-[#10231C]/8 pt-2.5 text-xs">
              <span className="font-semibold text-[#47635A]">
                {approvalThreshold === 0
                  ? 'প্রতিটি খরচে সভাপতির অনুমোদন লাগবে'
                  : `${formatMoney(approvalThreshold)}-এর বেশি খরচে সভাপতির অনুমোদন লাগবে`}
              </span>
              {isPresident && (
                <button
                  type="button"
                  onClick={() => setThresholdOpen(true)}
                  className="tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-emerald-50 px-2.5 font-bold text-[#065F46]"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>পরিবর্তন</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
        </div>
      </div>

      {/* Funds Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-[#10231C]">তহবিল সমূহ</h2>
          {canManageFinance && (
            <button
              type="button"
              onClick={() => setFundFormOpen(true)}
              className="tap-scale inline-flex min-h-[48px] items-center gap-1 rounded-xl bg-white/85 px-3 text-xs font-bold text-[#065F46] shadow-sm hover:bg-white"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন তহবিল</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {funds.map((fund) => {
            const summary = totals.fundSummaries[fund.id];
            const bal = summary?.balance ?? 0;
            const mIn = summary?.monthIn ?? 0;
            const mOut = summary?.monthOut ?? 0;
            const col = FUND_COLORS[fund.color] || FUND_COLORS.emerald;

            return (
              <button
                key={fund.id}
                type="button"
                onClick={() => navigate(`/finance/funds/${fund.id}`)}
                className="list-card card-hover tap-scale flex flex-col justify-between gap-3 rounded-[22px] p-4 text-left hover:bg-white"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${col.circleBg} ${col.circleText}`}
                    >
                      <Landmark className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[#10231C]">
                        {fund.name}
                      </p>
                      <p className="text-lg font-bold tabular-nums text-[#065F46]">
                        {formatMoney(bal)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]/60" />
                </div>

                <div className="flex items-center justify-between border-t border-[#10231C]/8 pt-2.5 text-xs font-semibold">
                  <span className="tabular-nums text-emerald-700">
                    আয়/জমা: +{formatMoney(mIn)}
                  </span>
                  <span className="tabular-nums text-rose-700">
                    ব্যয়/স্থানান্তর: -{formatMoney(mOut)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Entries */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-[#10231C]">সাম্প্রতিক লেনদেন</h2>
          <Link
            to="/finance/entries"
            className="text-sm font-semibold text-[#065F46] hover:text-[#059669]"
          >
            সব দেখুন
          </Link>
        </div>

        {loading ? (
          <SkeletonCards count={3} />
        ) : recentEntries.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-base font-bold text-[#10231C]">এখনো কোনো লেনদেন নেই</p>
            <p className="mt-1 text-sm text-[#47635A]">
              {canManageFinance
                ? 'প্রথম আয়, ব্যয় বা শুরুর ব্যালেন্স যোগ করে হিসাব শুরু করুন।'
                : 'সভাপতি বা ক্যাশিয়ার লেনদেন যোগ করলে এখানে দেখা যাবে।'}
            </p>
            {canManageFinance && (
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="tap-scale mt-4 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
              >
                <Plus className="h-4 w-4" />
                <span>নতুন লেনদেন যোগ করুন</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-2.5 lg:hidden">
              {recentEntries.map((entry) => (
                <EntryRowCard
                  key={entry.id}
                  entry={entry}
                  fundName={getFundName(entry.fundId)}
                  toFundName={entry.toFundId ? getFundName(entry.toFundId) : undefined}
                  onClick={() => setSelectedEntry(entry)}
                />
              ))}
            </div>

            <div className="glass-surface hidden overflow-hidden rounded-[22px] lg:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#10231C]/10 bg-white/65 text-xs font-bold text-[#47635A]">
                    <tr>
                      <th className="px-4 py-3">তারিখ</th>
                      <th className="px-4 py-3">ধরন</th>
                      <th className="px-4 py-3">তহবিল</th>
                      <th className="px-4 py-3">বিবরণ</th>
                      <th className="px-4 py-3 text-right">পরিমাণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#10231C]/6">
                    {recentEntries.map((entry) => {
                      const meta = ENTRY_TYPE_META[entry.type];
                      const isOut = entry.type === MoneyEntryType.EXPENSE;
                      const isTransfer = entry.type === MoneyEntryType.TRANSFER;
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => setSelectedEntry(entry)}
                          className="cursor-pointer transition-colors hover:bg-emerald-50/50"
                        >
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[#47635A]">
                            {formatDateBnEn(entry.date)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badgeBg} ${meta.badgeText}`}>
                              {meta.shortLabel}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-[#10231C]">
                            {getFundName(entry.fundId)}
                            {entry.toFundId ? ` → ${getFundName(entry.toFundId)}` : ''}
                          </td>
                          <td className="max-w-[260px] truncate px-4 py-3 text-[#47635A]">
                            {entry.note || entry.personName || entry.category || '—'}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums ${
                              isTransfer
                                ? 'text-slate-600'
                                : isOut
                                  ? 'text-rose-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {isTransfer ? '' : isOut ? '-' : '+'}
                            {formatMoney(entry.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Raised + FAB for Mobile/Tablet only */}
      {canManageFinance && (
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="নতুন হিসাব যোগ করুন"
          className="tap-scale fixed bottom-[82px] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-white bg-[#059669] text-white shadow-xl shadow-[#059669]/35 hover:bg-[#065F46] md:bottom-8 md:right-8 lg:hidden"
        >
          <Plus className="h-7 w-7" />
        </button>
      )}

      <QuickAddActionSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSelect={handleOpenCreate}
      />

      <EntryFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initialType={formType}
        editingEntry={editingEntry}
        initialReceiptUrl={editingReceipt}
        onSaved={(msg) => onToast('success', msg)}
      />

      <EntryDetailSheet
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onEdit={handleEdit}
        onToast={onToast}
      />

      <FundFormSheet
        open={fundFormOpen}
        onClose={() => setFundFormOpen(false)}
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
