import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BellRing,
  CheckSquare,
  ChevronRight,
  FileBarChart2,
  Plus,
  Receipt,
  Wallet,
} from 'lucide-react';
import {
  CHART_COLORS,
  GroupedBarChart,
  type GroupedDatum,
} from '../../components/Charts';
import {
  DashboardCard,
  DashboardKpiTile,
  DashboardProfileHeader,
  QuickActionStrip,
  RoleNotificationsCard,
  TodayWorkCard,
  formatPctOrDash,
  type TodayActionItem,
} from '../../components/RoleDashboardWidgets';
import { useCardApplication } from '../../context/CardApplicationContext';
import { useFinance } from '../../context/FinanceContext';
import { useMembers } from '../../context/MembersContext';
import { useNoticeMeeting } from '../../context/NoticeMeetingContext';
import { usePlatform } from '../../context/PlatformContext';
import { useRoleDashboardData } from '../../hooks/useRoleDashboardData';
import { formatDateBnEn, getCurrentMonth, shiftMonth } from '../../lib/finance';
import {
  formatCompactMoneyBn,
  formatMonthShortBn,
  toBanglaDigits,
} from '../../lib/format';
import { MemberStatus, type ClubProfile, type UserProfile } from '../../types/club';
import {
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
} from '../../types/finance';

export function CashierDashboard({
  profile,
  clubProfile,
}: {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
}) {
  const { activeClubId } = usePlatform();
  const { members } = useMembers();
  const { myMemberRecord } = useCardApplication();
  const { unreadNoticeCount } = useNoticeMeeting();
  const {
    funds,
    entries,
    totals,
    chandaLedgers,
    chandaSettings,
    totalDueAmount,
    dueMemberCount,
    expenseRequests,
    pendingRequestCount,
    approvedUnpaidCount,
  } = useFinance();

  const live = useRoleDashboardData({
    activeClubId,
    uid: profile.uid,
    isCommittee: true,
    myMemberRecord,
  });

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );
  const collectionRate = useMemo(() => {
    const ledgerCount = Object.keys(chandaLedgers).length;
    if (
      activeMembers.length === 0 ||
      !(chandaSettings && chandaSettings.amount > 0) ||
      ledgerCount === 0
    ) {
      return null;
    }
    const paid = Math.max(0, activeMembers.length - dueMemberCount);
    return Math.round((paid / activeMembers.length) * 100);
  }, [activeMembers.length, dueMemberCount, chandaSettings, chandaLedgers]);

  // Top defaulters from real chandaLedgers
  const topDefaulters = useMemo(() => {
    return Object.values(chandaLedgers)
      .filter((l) => l.totalDue > 0)
      .sort((a, b) => b.totalDue - a.totalDue)
      .slice(0, 6);
  }, [chandaLedgers]);

  // Pending / approved-unpaid expenses
  const actionableExpenses = useMemo(
    () =>
      expenseRequests
        .filter(
          (r) =>
            r.status === ExpenseRequestStatus.APPROVED ||
            r.status === ExpenseRequestStatus.PENDING,
        )
        .slice(0, 5),
    [expenseRequests],
  );

  // 6-month real income vs expense chart
  const sixMonthData = useMemo<GroupedDatum[]>(() => {
    const cur = getCurrentMonth();
    const months = Array.from({ length: 6 }, (_, i) => shiftMonth(cur, i - 5));
    const map = new Map<string, { income: number; expense: number }>();
    for (const m of months) map.set(m, { income: 0, expense: 0 });
    for (const e of entries) {
      if (e.status !== MoneyEntryStatus.ACTIVE || !e.date) continue;
      const bucket = map.get(e.date.slice(0, 7));
      if (!bucket) continue;
      if (e.type === MoneyEntryType.INCOME) bucket.income += e.amount;
      if (e.type === MoneyEntryType.EXPENSE) bucket.expense += e.amount;
    }
    return months.map((m) => {
      const idx = Math.max(0, Math.min(11, Number(m.split('-')[1] || 1) - 1));
      const b = map.get(m) || { income: 0, expense: 0 };
      return {
        key: m,
        label: formatMonthShortBn(idx),
        shortLabel: formatMonthShortBn(idx),
        values: { income: b.income, expense: b.expense },
      };
    });
  }, [entries]);

  const monthNetRatio = useMemo(() => {
    if (totals.monthIncome <= 0 && totals.monthExpense <= 0) return null;
    if (totals.monthIncome <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round(((totals.monthIncome - totals.monthExpense) / totals.monthIncome) * 100)));
  }, [totals.monthIncome, totals.monthExpense]);

  const workItems = useMemo<TodayActionItem[]>(() => {
    const list: TodayActionItem[] = [];
    if (approvedUnpaidCount > 0) {
      list.push({
        id: 'approved-unpaid',
        title: 'অনুমোদিত খরচ পরিশোধ বাকি',
        subtitle: 'রসিদসহ পেমেন্ট সম্পন্ন করুন',
        to: '/finance/approvals',
        icon: Receipt,
        tone: 'amber',
        count: approvedUnpaidCount,
      });
    }
    if (pendingRequestCount > 0) {
      list.push({
        id: 'pending-exp',
        title: 'অপেক্ষমাণ খরচের আবেদন',
        subtitle: 'সভাপতির অনুমোদনের অপেক্ষায়',
        to: '/finance/approvals',
        icon: AlertCircle,
        tone: 'amber',
        count: pendingRequestCount,
      });
    }
    if (dueMemberCount > 0) {
      list.push({
        id: 'dues-remind',
        title: 'বকেয়া রিমাইন্ডার পাঠান',
        subtitle: `${toBanglaDigits(dueMemberCount)} জনের ${formatCompactMoneyBn(totalDueAmount)} বকেয়া`,
        to: '/finance/dues',
        icon: BellRing,
        tone: 'rose',
        count: dueMemberCount,
      });
    }
    for (const t of live.myOpenTasks.slice(0, 2)) {
      list.push({
        id: `task-${t.id}`,
        title: t.title,
        subtitle: t.dueDate ? `শেষ তারিখ: ${formatDateBnEn(t.dueDate)}` : 'আর্থিক দায়িত্ব',
        to: '/tasks',
        icon: CheckSquare,
        tone: 'emerald',
      });
    }
    return list;
  }, [approvedUnpaidCount, pendingRequestCount, dueMemberCount, totalDueAmount, live.myOpenTasks]);

  return (
    <div className="space-y-5">
      <DashboardProfileHeader
        profile={profile}
        clubProfile={clubProfile}
        myMemberRecord={myMemberRecord}
        ringPercent={collectionRate}
        ringLabel="চাঁদা আদায়"
        ringCaption={
          collectionRate !== null
            ? `${toBanglaDigits(dueMemberCount)} জন বকেয়া`
            : 'এখনো চাঁদা নির্ধারিত হয়নি'
        }
        bars={[
          {
            key: 'collection',
            label: 'আদায়ের হার',
            valueLabel: formatPctOrDash(collectionRate),
            percent: collectionRate,
          },
          {
            key: 'surplus',
            label: 'চলতি মাসের উদ্বৃত্ত',
            valueLabel: formatPctOrDash(monthNetRatio),
            percent: monthNetRatio,
            color: '#0D9488',
          },
        ]}
      />

      <QuickActionStrip
        actions={[
          { label: 'নতুন লেনদেন / রসিদ', to: '/finance/entries', icon: Plus, primary: true },
          { label: 'বকেয়া রিমাইন্ডার', to: '/finance/dues', icon: BellRing },
          { label: 'চাঁদা আদায়', to: '/finance/chanda', icon: Wallet },
          { label: 'আর্থিক রিপোর্ট', to: '/finance/reports', icon: FileBarChart2 },
        ]}
      />

      {/* Fund balance strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardKpiTile
          label="মোট ব্যালেন্স"
          value={formatCompactMoneyBn(totals.totalBalance)}
          sublabel={`${toBanglaDigits(funds.length)}টি তহবিল`}
          to="/finance"
          tone="emerald"
          icon={Wallet}
        />
        <DashboardKpiTile
          label="এ মাসের আয়"
          value={formatCompactMoneyBn(totals.monthIncome)}
          sublabel={`ব্যয় ${formatCompactMoneyBn(totals.monthExpense)}`}
          to="/finance/entries"
          icon={Receipt}
        />
        <DashboardKpiTile
          label="মোট বকেয়া"
          value={formatCompactMoneyBn(totalDueAmount)}
          sublabel={`${toBanglaDigits(dueMemberCount)} জন সদস্য`}
          to="/finance/dues"
          tone={dueMemberCount > 0 ? 'rose' : 'default'}
          icon={BellRing}
        />
        <DashboardKpiTile
          label="পরিশোধ অপেক্ষমাণ"
          value={toBanglaDigits(approvedUnpaidCount)}
          sublabel={`অনুমোদনের অপেক্ষায় ${toBanglaDigits(pendingRequestCount)}টি`}
          to="/finance/approvals"
          tone={approvedUnpaidCount > 0 ? 'amber' : 'default'}
          icon={AlertCircle}
        />
      </div>

      {/* Individual fund balances */}
      {funds.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {funds.map((f) => {
            const sum = totals.fundSummaries[f.id];
            return (
              <Link
                key={f.id}
                to={`/finance/funds/${f.id}`}
                className="tap-scale rounded-2xl border border-[#10231C]/8 bg-white p-3.5 hover:border-[#059669]/35 dark:border-emerald-200/12 dark:bg-[#0D221B]"
              >
                <p className="truncate text-xs font-medium text-[#47635A] dark:text-emerald-100/70">{f.name}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                  {formatCompactMoneyBn(sum?.balance ?? 0)}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-[#47635A]">
                  +{formatCompactMoneyBn(sum?.monthIn ?? 0)} / -{formatCompactMoneyBn(sum?.monthOut ?? 0)}
                </p>
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <DashboardCard title="আয় বনাম ব্যয় (গত ৬ মাস)" actionLabel="সব লেনদেন" actionTo="/finance/entries">
            <GroupedBarChart
              data={sixMonthData}
              series={[
                { key: 'income', label: 'আয়', color: CHART_COLORS.income, gradientTo: '#34D399' },
                { key: 'expense', label: 'ব্যয়', color: CHART_COLORS.expense, gradientTo: '#FB7185' },
              ]}
              valueFormat="money"
              height={210}
              emptyMessage="এখনো লেনদেনের তথ্য নেই"
              emptyCtaLabel="লেনদেন যোগ করুন"
              emptyCtaTo="/finance/entries"
            />
          </DashboardCard>

          <DashboardCard title="অনুমোদিত / অপেক্ষমাণ খরচ" actionLabel="খরচের কিউ" actionTo="/finance/approvals">
            {actionableExpenses.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                কোনো অপেক্ষমাণ বা অপরিশোধিত খরচের আবেদন নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {actionableExpenses.map((req) => (
                  <Link
                    key={req.id}
                    to="/finance/approvals"
                    className="flex min-h-[52px] items-center justify-between gap-3 py-2 hover:opacity-85"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                        {req.reason || req.category}
                      </p>
                      <p className="text-[11px] text-[#47635A] dark:text-emerald-100/70">
                        {req.requestedByName} · {req.status === ExpenseRequestStatus.APPROVED ? 'পরিশোধ বাকি' : 'অনুমোদনের অপেক্ষায়'}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-[#065F46]">
                      {formatCompactMoneyBn(req.amount)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </DashboardCard>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <TodayWorkCard
            title="আজ আমার কাজ"
            items={workItems}
            emptyText="সব পেমেন্ট ও হিসাব হালনাগাদ আছে।"
            viewAllTo="/finance/approvals"
          />

          <DashboardCard title="শীর্ষ বকেয়া তালিকা" actionLabel="রিমাইন্ডার সেন্টার" actionTo="/finance/dues">
            {topDefaulters.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                কোনো সদস্যের চাঁদা বকেয়া নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {topDefaulters.map((ledger) => (
                  <Link
                    key={ledger.member.id}
                    to="/finance/dues"
                    className="flex min-h-[48px] items-center justify-between gap-2 py-2 hover:opacity-85"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                        {ledger.member.name}
                      </p>
                      <p className="text-[11px] text-[#47635A] tabular-nums">
                        {toBanglaDigits(ledger.dueMonths.length)} মাস বাকি
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-sm font-bold tabular-nums text-rose-700 dark:text-rose-300">
                        {formatCompactMoneyBn(ledger.totalDue)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#47635A]/60" aria-hidden="true" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </DashboardCard>

          <RoleNotificationsCard
            notifications={live.notifications}
            uid={profile.uid}
            extraNoticeTitle="অপঠিত নোটিশ"
            extraNoticeTo="/notices"
            extraNoticeCount={unreadNoticeCount}
          />
        </div>
      </div>
    </div>
  );
}
