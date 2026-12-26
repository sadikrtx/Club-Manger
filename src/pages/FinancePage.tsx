import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Landmark,
  Plus,
  Settings,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { EmptyState } from '../components/DesignSystem';
import { AreaSparklineChart, CHART_COLORS, ProgressRing } from '../components/Charts';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import { ApprovalThresholdSheet } from '../components/ExpenseRequestModals';
import { FundFormSheet, QuickAddActionSheet } from '../components/FundModals';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useFinance } from '../context/FinanceContext';
import { useRoleView } from '../context/RoleViewContext';
import {
  formatDateBnEn,
  formatMoney,
  formatMonthLabel,
  getCurrentMonth,
  shiftMonth,
} from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import {
  canAccessRoute,
  isCommitteeRole,
  isExpenseRequesterRole,
  isFinanceManagerRole,
} from '../lib/rolePermissions';
import { ClubRole } from '../types/club';
import {
  ENTRY_TYPE_META,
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
  const { effectiveRole } = useRoleView();
  const allItems: Array<{
    key: 'summary' | 'chanda' | 'entries' | 'reports';
    label: string;
    to: string;
  }> = [
    { key: 'summary', label: 'সারসংক্ষেপ', to: '/finance' },
    { key: 'chanda', label: 'চাঁদা', to: '/finance/chanda' },
    { key: 'entries', label: 'লেনদেন', to: '/finance/entries' },
    { key: 'reports', label: 'রিপোর্ট', to: '/finance/reports' },
  ];
  const items = allItems.filter((item) => canAccessRoute(effectiveRole, item.to));
  if (items.length <= 1) return null;

  return (
    <nav
      aria-label="হিসাবের বিভাগ"
      className="list-card grid gap-1 rounded-xl p-1"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const isCurrent = active === item.key;
        return (
          <Link
            key={item.key}
            to={item.to}
            className={`tap-scale flex min-h-[42px] items-center justify-center rounded-lg px-1 text-center text-[13px] font-semibold whitespace-nowrap transition-colors sm:text-sm ${
              isCurrent
                ? 'bg-[#059669] text-white'
                : 'text-[#47635A] hover:bg-[#F3F6F5] hover:text-[#10231C]'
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
  const { clubProfile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { myMemberRecord } = useCardApplication();
  const {
    funds,
    entries,
    totals,
    chandaLedgers,
    chandaSettings,
    totalDueAmount,
    dueMemberCount,
    approvalThreshold,
    pendingRequestCount,
    approvedUnpaidCount,
    myPendingRequestCount,
    myRejectedRequestCount,
    loading,
    canManageFinance: rawCanManageFinance,
    isPresident: rawIsPresident,
    isCashier: rawIsCashier,
    canRequestExpense: rawCanRequestExpense,
    getFundName,
  } = useFinance();

  const isCommitteeView = isCommitteeRole(effectiveRole);
  const canManageFinance = rawCanManageFinance && isFinanceManagerRole(effectiveRole);
  const isPresident = rawIsPresident && effectiveRole === ClubRole.PRESIDENT;
  const isCashier = rawIsCashier && effectiveRole === ClubRole.CASHIER;
  const canRequestExpense = rawCanRequestExpense && isExpenseRequesterRole(effectiveRole);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formType, setFormType] = useState<MoneyEntryType>(MoneyEntryType.INCOME);
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [fundFormOpen, setFundFormOpen] = useState(false);
  const [thresholdOpen, setThresholdOpen] = useState(false);

  const recentEntries = entries.slice(0, 8);

  const balanceTrend = useMemo(() => {
    const cur = getCurrentMonth();
    const months = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonth(cur, d));
    let running = 0;
    const beforeFirst = months[0];
    for (const e of entries) {
      if (e.status !== 'active') continue;
      if (e.date.slice(0, 7) < beforeFirst) {
        if (
          e.type === MoneyEntryType.OPENING ||
          e.type === MoneyEntryType.INCOME ||
          e.type === MoneyEntryType.DONATION ||
          e.type === MoneyEntryType.CHANDA
        ) running += e.amount;
        else if (e.type === MoneyEntryType.EXPENSE) running -= e.amount;
      }
    }
    return months.map((m) => {
      for (const e of entries) {
        if (e.status !== 'active' || !e.date.startsWith(m)) continue;
        if (
          e.type === MoneyEntryType.OPENING ||
          e.type === MoneyEntryType.INCOME ||
          e.type === MoneyEntryType.DONATION ||
          e.type === MoneyEntryType.CHANDA
        ) running += e.amount;
        else if (e.type === MoneyEntryType.EXPENSE) running -= e.amount;
      }
      return {
        key: m,
        label: formatMonthLabel(m),
        shortLabel: formatMonthLabel(m).split(' ')[0],
        value: running,
      };
    });
  }, [entries]);

  const duesRatioPct = useMemo(() => {
    const total = totals.monthIncome + totalDueAmount;
    if (total <= 0) return null;
    return Math.min(100, Math.round((totals.monthIncome / total) * 100));
  }, [totals.monthIncome, totalDueAmount]);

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

  const myLedger = myMemberRecord ? chandaLedgers[myMemberRecord.id] : undefined;
  const myDueAmount = myLedger?.totalDue ?? 0;
  const myPaidThisYear = myLedger?.paidThisYear ?? 0;
  const myEntries = useMemo(
    () =>
      myMemberRecord
        ? entries.filter((e) => e.memberId === myMemberRecord.id).slice(0, 20)
        : [],
    [entries, myMemberRecord],
  );

  if (!isCommitteeView) {
    return (
      <div className="space-y-4 pb-8">
        <section className="overflow-hidden rounded-[22px] bg-[#065F46] p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-emerald-100">আমার চাঁদা ও বকেয়া</p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                {myDueAmount > 0 ? formatMoney(myDueAmount) : formatMoney(0)}
              </p>
              <p className="mt-1 text-xs text-emerald-100">
                {myMemberRecord
                  ? myDueAmount > 0
                    ? `${toBanglaDigits(myLedger?.dueMonths.length ?? 0)} মাসের চাঁদা বাকি আছে`
                    : 'আপনার সব মাসিক চাঁদা পরিশোধিত আছে'
                  : 'আপনার সদস্য প্রোফাইল লিংক হলে বকেয়া ও রসিদ এখানে দেখাবে'}
              </p>
            </div>
            <Link
              to="/card"
              className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
            >
              <CreditCard className="h-4 w-4" />
              <span>আমার কার্ড</span>
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-4">
            <div className="rounded-xl bg-white/10 p-3">
              <p className="text-xs text-emerald-100">এই বছর পরিশোধিত</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-white">
                {formatMoney(myPaidThisYear)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-3">
              <p className="text-xs text-emerald-100">মাসিক চাঁদার হার</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-white">
                {chandaSettings && chandaSettings.amount > 0
                  ? formatMoney(chandaSettings.amount)
                  : 'নির্ধারিত হয়নি'}
              </p>
            </div>
          </div>
        </section>

        {myLedger && myLedger.dueMonths.length > 0 && (
          <section className="list-card rounded-[22px] p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#10231C]">বকেয়া মাসের তালিকা</h2>
            <div className="flex flex-wrap gap-1.5">
              {myLedger.dueMonths.map((item) => (
                <span
                  key={item.month}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800"
                >
                  <span>{formatMonthLabel(item.month)}</span>
                  <span className="tabular-nums">({formatMoney(item.due)})</span>
                </span>
              ))}
            </div>
          </section>
        )}

        {clubProfile?.bkashNumber && (
          <section className="list-card flex items-center gap-3 rounded-[22px] p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-50 text-pink-700">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#10231C]">চাঁদা পাঠানোর bKash নম্বর</p>
              <p className="text-sm font-bold tabular-nums text-[#065F46]">
                {toBanglaDigits(clubProfile.bkashNumber)}
              </p>
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="px-1 text-base font-bold text-[#10231C]">আমার পরিশোধের ইতিহাস</h2>
          {loading ? (
            <SkeletonCards count={2} />
          ) : myEntries.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="আপনার নামে কোনো লেনদেন নেই"
              description="কোষাধ্যক্ষ বা সভাপতি আপনার চাঁদা জমা নিলে রসিদ ও বিবরণ এখানে দেখাবে।"
            />
          ) : (
            <div className="space-y-2.5">
              {myEntries.map((entry) => (
                <EntryRowCard
                  key={entry.id}
                  entry={entry}
                  fundName={getFundName(entry.fundId)}
                  toFundName={entry.toFundId ? getFundName(entry.toFundId) : undefined}
                  onClick={() => setSelectedEntry(entry)}
                />
              ))}
            </div>
          )}
        </section>

        <EntryDetailSheet
          entry={selectedEntry}
          open={Boolean(selectedEntry)}
          onClose={() => setSelectedEntry(null)}
          onEdit={handleEdit}
          onToast={onToast}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <FinanceSegments active="summary" />

      {/* Hero Row: 2:1 on desktop, stacked on mobile */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="overflow-hidden rounded-[22px] bg-[#065F46] p-5 text-white sm:p-6 lg:col-span-2 lg:flex lg:flex-col lg:justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-emerald-100">মোট ব্যালেন্স</p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl lg:text-5xl">
                {formatMoney(totals.totalBalance)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canManageFinance && (
                <button
                  type="button"
                  onClick={() => setQuickAddOpen(true)}
                  className="tap-scale hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-[#065F46] hover:bg-emerald-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন লেনদেন</span>
                </button>
              )}
            </div>
          </div>

          {entries.length > 0 && (
            <div className="mt-4">
              <AreaSparklineChart
                data={balanceTrend}
                darkSurface
                height={108}
                seriesLabel="মোট জের"
                valueFormat="money"
              />
            </div>
          )}

          {/* Income vs Expense visual comparison bars */}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-4">
            <button
              type="button"
              onClick={() => navigate('/finance/entries?type=income')}
              className="tap-scale rounded-xl bg-white/10 p-3 text-left transition hover:bg-white/15"
            >
              <div className="flex items-center gap-1.5 text-xs text-emerald-100">
                <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />
                <span>এই মাসের আয়</span>
              </div>
              <p className="mt-1 text-lg font-bold tabular-nums text-white sm:text-xl">
                {formatMoney(totals.monthIncome)}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-emerald-300"
                  style={{
                    width: `${
                      totals.monthIncome + totals.monthExpense > 0
                        ? Math.round((totals.monthIncome / (totals.monthIncome + totals.monthExpense)) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </button>
            <button
              type="button"
              onClick={() => navigate('/finance/entries?type=expense')}
              className="tap-scale rounded-xl bg-white/10 p-3 text-left transition hover:bg-white/15"
            >
              <div className="flex items-center gap-1.5 text-xs text-emerald-100">
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                <span>এই মাসের ব্যয়</span>
              </div>
              <p className="mt-1 text-lg font-bold tabular-nums text-white sm:text-xl">
                {formatMoney(totals.monthExpense)}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-rose-300"
                  style={{
                    width: `${
                      totals.monthIncome + totals.monthExpense > 0
                        ? Math.round((totals.monthExpense / (totals.monthIncome + totals.monthExpense)) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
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
          {duesRatioPct !== null ? (
            <ProgressRing
              percent={duesRatioPct}
              size={52}
              strokeWidth={5.5}
              color={dueMemberCount > 0 ? CHART_COLORS.warning : CHART_COLORS.income}
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <AlertCircle className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-base font-bold text-[#10231C]">বকেয়া চাঁদা</p>
            <p className="text-xs text-[#47635A]">
              {dueMemberCount > 0
                ? `${toBanglaDigits(dueMemberCount)} জন সদস্যের চাঁদা বাকি আছে`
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
                      ? `${toBanglaDigits(pendingRequestCount)}টি আবেদন অনুমোদনের অপেক্ষায়`
                      : 'কোনো অপেক্ষমাণ আবেদন নেই'
                    : isCashier
                      ? `${toBanglaDigits(approvedUnpaidCount)}টি পরিশোধ বাকি · ${toBanglaDigits(pendingRequestCount)}টি অপেক্ষমাণ`
                      : `অপেক্ষমাণ: ${toBanglaDigits(myPendingRequestCount)} · বাতিল: ${toBanglaDigits(myRejectedRequestCount)}`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-xl font-bold tabular-nums text-[#065F46]">
                {toBanglaDigits(
                  isPresident
                    ? pendingRequestCount
                    : isCashier
                      ? approvedUnpaidCount
                      : myPendingRequestCount + myRejectedRequestCount,
                )}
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

            return (
              <button
                key={fund.id}
                type="button"
                onClick={() => navigate(`/finance/funds/${fund.id}`)}
                className="list-card tap-scale flex flex-col justify-between gap-3 rounded-[20px] p-4 text-left transition-colors hover:border-[#059669]/35"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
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
          <EmptyState
            icon={Wallet}
            title="এখনো কোনো লেনদেন নেই"
            description={
              canManageFinance
                ? 'প্রথম আয়, ব্যয় বা শুরুর ব্যালেন্স যোগ করে হিসাব শুরু করুন।'
                : 'সভাপতি বা ক্যাশিয়ার লেনদেন যোগ করলে এখানে দেখা যাবে।'
            }
            ctaLabel={canManageFinance ? 'নতুন লেনদেন যোগ করুন' : undefined}
            onCtaClick={canManageFinance ? () => setQuickAddOpen(true) : undefined}
          />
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
          className="tap-scale fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-white bg-[#059669] text-white shadow-xl shadow-[#059669]/35 hover:bg-[#065F46] md:bottom-8 md:right-8 lg:hidden"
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
