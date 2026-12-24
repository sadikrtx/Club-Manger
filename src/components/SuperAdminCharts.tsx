import { useMemo } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import { BANGLA_MONTHS, toBanglaDigits } from '../lib/format';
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
): TrendBucket[] {
  const now = new Date();
  const buckets: Array<{ key: string; label: string; startMs: number; endMs: number }> = [];

  if (range === '7d') {
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dayEnd = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + 1);
      buckets.push({
        key: `${dayStart.getFullYear()}-${dayStart.getMonth()}-${dayStart.getDate()}`,
        label: `${toBanglaDigits(dayStart.getDate())}/${toBanglaDigits(dayStart.getMonth() + 1)}`,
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
      buckets.push({
        key: `b-${i}`,
        label: `${toBanglaDigits(dStart.getDate())} ${BANGLA_MONTHS[dStart.getMonth()].slice(0, 3)}`,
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
      buckets.push({
        key: `w-${i + 1}`,
        label: `সপ্তাহ ${toBanglaDigits(i + 1)}`,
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
        label: BANGLA_MONTHS[d.getMonth()].slice(0, 4),
        startMs: d.getTime(),
        endMs: next.getTime(),
      });
    }
  }

  const confirmedPayments = payments.filter((p) => p.status === 'confirmed');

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

    return {
      key: b.key,
      label: b.label,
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
  const series = useMemo(
    () => buildBuckets(dateRange, clubs, users, payments),
    [dateRange, clubs, users, payments],
  );

  const maxGrowth = useMemo(
    () => Math.max(1, ...series.flatMap((s) => [s.clubs, s.users])),
    [series],
  );
  const maxRevenue = useMemo(
    () => Math.max(1, ...series.map((s) => s.revenue)),
    [series],
  );

  const totalPeriodClubs = series.reduce((s, item) => s + item.clubs, 0);
  const totalPeriodUsers = series.reduce((s, item) => s + item.users, 0);
  const totalPeriodRevenue = series.reduce((s, item) => s + item.revenue, 0);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" role="status" aria-label="চার্ট তথ্য আসছে">
        {[0, 1].map((idx) => (
          <div key={idx} className="glass-surface animate-pulse rounded-[22px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="h-5 w-44 rounded-lg bg-emerald-100/80" />
              <div className="h-4 w-24 rounded-lg bg-slate-200/80" />
            </div>
            <div className="flex h-40 items-end gap-3 pt-4">
              {[50, 75, 40, 90, 65, 80].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-lg bg-emerald-100/70"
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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Clubs & Users Growth Trend */}
      <section className="glass-surface rounded-[22px] border border-[#065F46]/10 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <BarChart3 className="h-4.5 w-4.5 text-[#059669]" />
              <span>ক্লাব ও ব্যবহারকারী ট্রেন্ড</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
              নির্বাচিত সময়ে: {toBanglaDigits(totalPeriodClubs)} ক্লাব · {toBanglaDigits(totalPeriodUsers)} ব্যবহারকারী
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-[#47635A]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#059669]" />
              ক্লাব
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0D9488]/65" />
              ব্যবহারকারী
            </span>
          </div>
        </div>

        <div className="mt-5 flex h-44 items-end gap-2 border-b border-[#065F46]/12 pb-1 sm:gap-3">
          {series.map((item) => {
            const clubPct = item.clubs > 0 ? Math.max(8, Math.round((item.clubs / maxGrowth) * 100)) : 3;
            const userPct = item.users > 0 ? Math.max(8, Math.round((item.users / maxGrowth) * 100)) : 3;
            return (
              <div key={item.key} className="flex flex-1 flex-col items-center justify-end h-full min-w-0">
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold tabular-nums text-[#10231C]">
                  <span>{toBanglaDigits(item.clubs)}</span>
                  <span className="text-[#47635A]/60">/</span>
                  <span className="text-teal-700">{toBanglaDigits(item.users)}</span>
                </div>
                <div className="flex w-full max-w-[44px] flex-1 items-end justify-center gap-1">
                  <div
                    title={`ক্লাব: ${toBanglaDigits(item.clubs)}`}
                    className={`w-1/2 rounded-t-md transition-all duration-300 ${
                      item.clubs > 0 ? 'bg-[#059669]' : 'bg-slate-200/70'
                    }`}
                    style={{ height: `${clubPct}%` }}
                  />
                  <div
                    title={`ব্যবহারকারী: ${toBanglaDigits(item.users)}`}
                    className={`w-1/2 rounded-t-md transition-all duration-300 ${
                      item.users > 0 ? 'bg-[#0D9488]/70' : 'bg-slate-200/50'
                    }`}
                    style={{ height: `${userPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-2 text-center text-[10px] font-semibold text-[#47635A] sm:gap-3">
          {series.map((item) => (
            <span key={item.key} className="flex-1 truncate">
              {item.label}
            </span>
          ))}
        </div>
      </section>

      {/* Revenue Trend */}
      <section className="glass-surface rounded-[22px] border border-[#065F46]/10 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <TrendingUp className="h-4.5 w-4.5 text-[#059669]" />
              <span>সাবস্ক্রিপশন আয় ট্রেন্ড</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
              নির্বাচিত সময়ে নিশ্চিত আয়: <strong className="text-[#064E3B]">৳{toBanglaDigits(totalPeriodRevenue)}</strong>
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#47635A]">নিশ্চিত পেমেন্ট (৳)</span>
        </div>

        <div className="mt-5 flex h-44 items-end gap-2 border-b border-[#065F46]/12 pb-1 sm:gap-3">
          {series.map((item) => {
            const revPct = item.revenue > 0 ? Math.max(10, Math.round((item.revenue / maxRevenue) * 100)) : 3;
            return (
              <div key={item.key} className="flex h-full flex-1 flex-col items-center justify-end min-w-0">
                <span className="mb-1 truncate text-[10px] font-bold tabular-nums text-[#064E3B]">
                  {item.revenue > 0 ? `৳${toBanglaDigits(item.revenue)}` : '০'}
                </span>
                <div className="flex w-full max-w-[36px] flex-1 items-end justify-center">
                  <div
                    title={`আয়: ৳${toBanglaDigits(item.revenue)}`}
                    className={`w-full rounded-t-lg transition-all duration-300 ${
                      item.revenue > 0
                        ? 'bg-gradient-to-t from-[#065F46] to-[#10B981]'
                        : 'bg-slate-200/70'
                    }`}
                    style={{ height: `${revPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-2 text-center text-[10px] font-semibold text-[#47635A] sm:gap-3">
          {series.map((item) => (
            <span key={item.key} className="flex-1 truncate">
              {item.label}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
