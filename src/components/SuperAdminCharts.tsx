import { useMemo, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import {
  AreaSparklineChart,
  CHART_COLORS,
  GroupedBarChart,
} from './Charts';
import {
  BANGLA_MONTHS,
  formatCompactMoneyBn,
  formatMonthShortBn,
  toBanglaDigits,
} from '../lib/format';
import type { UserProfile } from '../types/club';
import type { ClubRecord, SubscriptionPayment } from '../types/platform';

export type DashboardDateRange = '7d' | '30d' | '90d' | 'month' | 'all';

export const DASHBOARD_RANGE_OPTIONS: Array<{ id: DashboardDateRange; label: string }> = [
  { id: '7d', label: '৭ দিন' },
  { id: '30d', label: '৩০ দিন' },
  { id: '90d', label: '৯০ দিন' },
  { id: 'month', label: 'এই মাস' },
  { id: 'all', label: 'সব সময়' },
];

interface TrendBucket {
  key: string;
  label: string;
  shortLabel: string;
  clubs: number;
  users: number;
  revenue: number;
}

interface SuperAdminChartsProps {
  clubs: ClubRecord[];
  users: UserProfile[];
  payments: SubscriptionPayment[];
  dateRange: DashboardDateRange;
  loading: boolean;
}

export function getRangeStartMs(range: DashboardDateRange): number {
  const now = new Date();
  if (range === '7d') return now.getTime() - 7 * 24 * 60 * 60 * 1000;
  if (range === '30d') return now.getTime() - 30 * 24 * 60 * 60 * 1000;
  if (range === '90d') return now.getTime() - 90 * 24 * 60 * 60 * 1000;
  if (range === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return 0;
}

function buildBuckets(
  range: DashboardDateRange,
  clubs: ClubRecord[],
  users: UserProfile[],
  payments: SubscriptionPayment[],
  cumulative: boolean,
): TrendBucket[] {
  const now = new Date();
  const buckets: Array<{
    key: string;
    label: string;
    shortLabel: string;
    startMs: number;
    endMs: number;
  }> = [];

  if (range === '7d') {
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dayEnd = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + 1);
      const label = `${toBanglaDigits(dayStart.getDate())} ${formatMonthShortBn(dayStart.getMonth())}`;
      buckets.push({
        key: `${dayStart.getFullYear()}-${dayStart.getMonth()}-${dayStart.getDate()}`,
        label,
        shortLabel: `${toBanglaDigits(dayStart.getDate())}/${toBanglaDigits(dayStart.getMonth() + 1)}`,
        startMs: dayStart.getTime(),
        endMs: dayEnd.getTime(),
      });
    }
  } else if (range === '30d' || range === '90d') {
    const totalDays = range === '30d' ? 30 : 90;
    const stepDays = totalDays / 6;
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    for (let i = 5; i >= 0; i--) {
      const endMs = todayEnd - i * stepDays * 24 * 60 * 60 * 1000;
      const startMs = endMs - stepDays * 24 * 60 * 60 * 1000;
      const dStart = new Date(startMs);
      const shortLabel = `${toBanglaDigits(dStart.getDate())} ${formatMonthShortBn(dStart.getMonth())}`;
      buckets.push({
        key: `b-${i}`,
        label: shortLabel,
        shortLabel,
        startMs,
        endMs,
      });
    }
  } else if (range === 'month') {
    const year = now.getFullYear();
    const month = now.getMonth();
    const monthEnd = new Date(year, month + 1, 1).getTime();
    const weekStarts = [1, 8, 15, 22, 29];
    for (let i = 0; i < weekStarts.length; i++) {
      const sDay = weekStarts[i];
      const startDate = new Date(year, month, sDay);
      if (startDate.getMonth() !== month) break;
      const nextDay = weekStarts[i + 1];
      const endMs = nextDay
        ? Math.min(monthEnd, new Date(year, month, nextDay).getTime())
        : monthEnd;
      const label = `সপ্তাহ ${toBanglaDigits(i + 1)}`;
      buckets.push({
        key: `w-${i + 1}`,
        label,
        shortLabel: `স-${toBanglaDigits(i + 1)}`,
        startMs: startDate.getTime(),
        endMs,
      });
    }
  } else {
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      buckets.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: `${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`,
        shortLabel: formatMonthShortBn(d.getMonth()),
        startMs: d.getTime(),
        endMs: next.getTime(),
      });
    }
  }

  const confirmedPayments = payments.filter((p) => p.status === 'confirmed');
  const rangeStartMs = buckets[0]?.startMs ?? 0;

  let runningClubs = cumulative
    ? clubs.filter((c) => {
        const ms = c.createdAt?.toMillis?.() ?? 0;
        return ms > 0 && ms < rangeStartMs;
      }).length
    : 0;
  let runningUsers = cumulative
    ? users.filter((u) => {
        const ms = u.createdAt?.toMillis?.() ?? 0;
        return ms > 0 && ms < rangeStartMs;
      }).length
    : 0;
  let runningRevenue = cumulative
    ? confirmedPayments
        .filter((p) => {
          const ms = p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0;
          return ms > 0 && ms < rangeStartMs;
        })
        .reduce((sum, p) => sum + Number(p.amount || 0), 0)
    : 0;

  return buckets.map((b) => {
    const clubCount = clubs.filter((c) => {
      const ms = c.createdAt?.toMillis?.() ?? 0;
      return ms >= b.startMs && ms < b.endMs;
    }).length;
    const userCount = users.filter((u) => {
      const ms = u.createdAt?.toMillis?.() ?? 0;
      return ms >= b.startMs && ms < b.endMs;
    }).length;
    const revSum = confirmedPayments
      .filter((p) => {
        const ms = p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0;
        return ms >= b.startMs && ms < b.endMs;
      })
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    if (cumulative) {
      runningClubs += clubCount;
      runningUsers += userCount;
      runningRevenue += revSum;
      return {
        key: b.key,
        label: b.label,
        shortLabel: b.shortLabel,
        clubs: runningClubs,
        users: runningUsers,
        revenue: runningRevenue,
      };
    }

    return {
      key: b.key,
      label: b.label,
      shortLabel: b.shortLabel,
      clubs: clubCount,
      users: userCount,
      revenue: revSum,
    };
  });
}

export function SuperAdminCharts({
  clubs,
  users,
  payments,
  dateRange,
  loading,
}: SuperAdminChartsProps) {
  const [chartMode, setChartMode] = useState<'period' | 'cumulative'>('period');
  const isCumulative = chartMode === 'cumulative';

  const series = useMemo(
    () => buildBuckets(dateRange, clubs, users, payments, isCumulative),
    [dateRange, clubs, users, payments, isCumulative],
  );

  const growthData = useMemo(
    () =>
      series.map((s) => ({
        key: s.key,
        label: s.label,
        shortLabel: s.shortLabel,
        values: { clubs: s.clubs, users: s.users },
      })),
    [series],
  );

  const revenueData = useMemo(
    () =>
      series.map((s) => ({
        key: s.key,
        label: s.label,
        shortLabel: s.shortLabel,
        value: s.revenue,
      })),
    [series],
  );

  const totalClubsShown = isCumulative
    ? series[series.length - 1]?.clubs ?? 0
    : series.reduce((s, item) => s + item.clubs, 0);
  const totalUsersShown = isCumulative
    ? series[series.length - 1]?.users ?? 0
    : series.reduce((s, item) => s + item.users, 0);
  const totalRevenueShown = isCumulative
    ? series[series.length - 1]?.revenue ?? 0
    : series.reduce((s, item) => s + item.revenue, 0);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" role="status" aria-label="চার্ট তথ্য আসছে">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="animate-pulse space-y-4 rounded-2xl border border-[#10231C]/10 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0B1722]/90"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-5 w-44 rounded-lg bg-emerald-100/80 dark:bg-emerald-500/20" />
              <div className="h-6 w-28 rounded-lg bg-slate-200/80 dark:bg-white/10" />
            </div>
            <div className="flex h-44 items-end gap-3 pt-4">
              {[48, 72, 38, 86, 62, 78].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-lg bg-emerald-100/70 dark:bg-emerald-500/15"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Period vs Cumulative toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#47635A] dark:text-slate-300/80">
          {isCumulative
            ? 'সর্বমোট ক্রমবর্ধমান বৃদ্ধি দেখানো হচ্ছে'
            : 'নির্বাচিত সময়ের প্রতিটি ভাগের নতুন সংখ্যা'}
        </p>
        <div
          className="inline-flex rounded-xl border border-[#10231C]/10 bg-white/95 p-1 shadow-xs dark:border-white/10 dark:bg-[#0B1722]/90"
          role="group"
          aria-label="চার্ট দেখার ধরন"
        >
          <button
            type="button"
            onClick={() => setChartMode('period')}
            className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              !isCumulative
                ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            নির্দিষ্ট সময়
          </button>
          <button
            type="button"
            onClick={() => setChartMode('cumulative')}
            className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              isCumulative
                ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            ক্রমবর্ধমান
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Clubs & Users Growth Trend */}
        <section className="space-y-4 rounded-2xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] backdrop-blur-sm dark:border-white/10 dark:bg-[#0B1722]/92 dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.65)]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                  <BarChart3 className="h-4 w-4" />
                </span>
                <span>ক্লাব ও ব্যবহারকারী ট্রেন্ড</span>
              </h2>
              <p className="mt-1 text-xs text-[#47635A] tabular-nums dark:text-slate-300/80">
                {isCumulative ? 'মোট সঞ্চয়:' : 'নির্বাচিত সময়ে:'}{' '}
                <strong className="text-[#065F46] dark:text-emerald-300">{toBanglaDigits(totalClubsShown)}</strong> ক্লাব ·{' '}
                <strong className="text-teal-700 dark:text-teal-300">{toBanglaDigits(totalUsersShown)}</strong> ব্যবহারকারী
              </p>
            </div>
          </div>

          <GroupedBarChart
            data={growthData}
            series={[
              {
                key: 'clubs',
                label: 'ক্লাব',
                color: CHART_COLORS.incomeDark,
                gradientTo: CHART_COLORS.incomeLight,
              },
              {
                key: 'users',
                label: 'ব্যবহারকারী',
                color: CHART_COLORS.users,
                gradientTo: CHART_COLORS.usersLight,
              },
            ]}
            valueFormat="count"
            height={196}
            emptyMessage="এই সময়ে এখনো কোনো নতুন ক্লাব বা ব্যবহারকারী নেই"
            hideZeroLabels
          />
        </section>

        {/* Revenue Trend */}
        <section className="space-y-4 rounded-2xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] backdrop-blur-sm dark:border-white/10 dark:bg-[#0B1722]/92 dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.65)]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <span>সাবস্ক্রিপশন আয় ট্রেন্ড</span>
              </h2>
              <p className="mt-1 text-xs text-[#47635A] tabular-nums dark:text-slate-300/80">
                {isCumulative ? 'মোট নিশ্চিত আয়:' : 'নির্বাচিত সময়ে নিশ্চিত আয়:'}{' '}
                <strong className="text-[#064E3B] dark:text-emerald-300">{formatCompactMoneyBn(totalRevenueShown)}</strong>
              </p>
            </div>
            <span className="rounded-full bg-[#F3F7F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#47635A] dark:bg-white/[0.06] dark:text-slate-300">
              নিশ্চিত পেমেন্ট (৳)
            </span>
          </div>

          <AreaSparklineChart
            data={revenueData}
            color={CHART_COLORS.income}
            gradientFrom={CHART_COLORS.incomeLight}
            valueFormat="money"
            height={196}
            showPeakCallout
            seriesLabel="সাবস্ক্রিপশন আয়"
            emptyMessage="এই সময়ে কোনো নিশ্চিত পেমেন্ট নেই (৳০)"
          />
        </section>
      </div>
    </div>
  );
}
