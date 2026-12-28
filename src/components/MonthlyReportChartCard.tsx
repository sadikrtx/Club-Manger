import { BarChart3, Lock, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { formatMoney } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import type { MonthlyReportData } from '../types/feed';

interface MonthlyReportChartCardProps {
  data: MonthlyReportData;
  clubName?: string;
  compact?: boolean;
  darkBubble?: boolean;
}

export function MonthlyReportChartCard({
  data,
  clubName,
  compact = false,
  darkBubble = false,
}: MonthlyReportChartCardProps) {
  const income = Math.max(0, Number(data.income) || 0);
  const expense = Math.max(0, Number(data.expense) || 0);
  const balance = Number(data.balance) || 0;
  const net = income - expense;
  const maxBar = Math.max(income, expense, 1);
  const incomePct = income > 0 ? Math.max(6, Math.round((income / maxBar) * 100)) : 0;
  const expensePct = expense > 0 ? Math.max(6, Math.round((expense / maxBar) * 100)) : 0;

  const paidCount = Math.max(0, Number(data.paidCount) || 0);
  const unpaidCount = Math.max(0, Number(data.unpaidCount) || 0);
  const totalMembers = paidCount + unpaidCount;
  const paidAmount = Math.max(0, Number(data.paidAmount) || 0);
  const unpaidAmount = Math.max(0, Number(data.unpaidAmount) || 0);
  const duesTotal = paidAmount + unpaidAmount;

  const paidRatio =
    totalMembers > 0
      ? paidCount / totalMembers
      : duesTotal > 0
        ? paidAmount / duesTotal
        : 0;
  const paidPct = Math.round(paidRatio * 100);

  const radius = compact ? 24 : 30;
  const strokeWidth = compact ? 7 : 8;
  const size = (radius + strokeWidth) * 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, paidRatio)));

  const hasFlowData = income > 0 || expense > 0;
  const hasDuesData = totalMembers > 0 || duesTotal > 0;

  return (
    <div
      className={`overflow-hidden rounded-2xl border ${
        darkBubble
          ? 'border-white/20 bg-[#044B37] text-white'
          : 'border-[#065F46]/15 bg-gradient-to-br from-[#F7FCFA] via-white to-[#EEF7F3] text-[#10231C] dark:border-emerald-300/18 dark:from-[#0C261D] dark:via-[#0A1E17] dark:to-[#071611] dark:text-emerald-50'
      }`}
    >
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          compact ? 'px-3 py-2.5' : 'px-4 py-3'
        } ${
          darkBubble
            ? 'border-b border-white/15 bg-white/8'
            : 'border-b border-[#065F46]/10 bg-gradient-to-r from-[#065F46] to-[#059669] text-white'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/18 text-white">
            <BarChart3 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold leading-tight">
              মাসিক আর্থিক রিপোর্ট
            </p>
            <p className="truncate text-[10px] font-medium text-emerald-100">
              {data.monthLabel}
              {clubName ? ` · ${clubName}` : ''}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/18 px-2 py-0.5 text-[10px] font-bold text-white">
          <Lock className="h-2.5 w-2.5" />
          <span>শুধু ক্লাব</span>
        </span>
      </div>

      <div className={compact ? 'space-y-2.5 p-3' : 'space-y-3.5 p-4'}>
        {/* Balance Summary Strip */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl ${
            compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
          } ${
            darkBubble
              ? 'bg-white/10'
              : 'border border-[#065F46]/10 bg-white dark:border-emerald-200/12 dark:bg-[#0D251C]'
          }`}
        >
          <div>
            <p
              className={`text-[10px] font-semibold ${
                darkBubble ? 'text-emerald-100' : 'text-[#47635A] dark:text-emerald-200/75'
              }`}
            >
              মোট ব্যালেন্স{data.fundCount ? ` (${toBanglaDigits(data.fundCount)} তহবিল)` : ''}
            </p>
            <p className={`${compact ? 'text-lg' : 'text-xl'} font-extrabold tabular-nums leading-tight`}>
              {formatMoney(balance)}
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold tabular-nums ${
              net >= 0
                ? darkBubble
                  ? 'bg-emerald-400/25 text-emerald-100'
                  : 'bg-emerald-50 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200'
                : darkBubble
                  ? 'bg-rose-500/35 text-rose-100'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200'
            }`}
          >
            {net >= 0 ? (
              <TrendingUp className="h-3.5 w-3.5" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5" />
            )}
            <span>
              {net >= 0 ? 'উদ্বৃত্ত' : 'ঘাটতি'} {formatMoney(Math.abs(net))}
            </span>
          </div>
        </div>

        {/* Income vs Expense Horizontal Bar Chart */}
        <div
          className={`space-y-2 rounded-xl ${
            compact ? 'p-2.5' : 'p-3'
          } ${
            darkBubble
              ? 'bg-white/10'
              : 'border border-[#065F46]/10 bg-white dark:border-emerald-200/12 dark:bg-[#0D251C]'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span>আয় বনাম ব্যয়</span>
            {!hasFlowData && (
              <span
                className={`text-[10px] font-normal ${
                  darkBubble ? 'text-emerald-100/80' : 'text-[#47635A] dark:text-emerald-200/60'
                }`}
              >
                এই মাসে লেনদেন নেই
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span
                className={`font-semibold ${
                  darkBubble ? 'text-emerald-100' : 'text-[#065F46] dark:text-emerald-300'
                }`}
              >
                আয়
              </span>
              <span className="font-extrabold tabular-nums">{formatMoney(income)}</span>
            </div>
            <div
              className={`h-2.5 w-full overflow-hidden rounded-full ${
                darkBubble ? 'bg-white/15' : 'bg-[#EAF1EE] dark:bg-white/10'
              }`}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#059669] transition-all duration-500"
                style={{ width: `${incomePct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span
                className={`font-semibold ${
                  darkBubble ? 'text-rose-200' : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                ব্যয়
              </span>
              <span className="font-extrabold tabular-nums">{formatMoney(expense)}</span>
            </div>
            <div
              className={`h-2.5 w-full overflow-hidden rounded-full ${
                darkBubble ? 'bg-white/15' : 'bg-[#F5EDED] dark:bg-white/10'
              }`}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-[#E11D48] transition-all duration-500"
                style={{ width: `${expensePct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Paid vs Unpaid Dues Donut Chart */}
        <div
          className={`flex items-center gap-3 rounded-xl ${
            compact ? 'p-2.5' : 'p-3'
          } ${
            darkBubble
              ? 'bg-white/10'
              : 'border border-[#065F46]/10 bg-white dark:border-emerald-200/12 dark:bg-[#0D251C]'
          }`}
        >
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={darkBubble ? 'rgba(255,255,255,0.2)' : '#FDE2E2'}
                strokeWidth={strokeWidth}
              />
              {hasDuesData && paidRatio > 0 && (
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold tabular-nums`}>
                {toBanglaDigits(paidPct)}%
              </span>
              <span
                className={`mt-0.5 text-[9px] font-semibold ${
                  darkBubble ? 'text-emerald-100' : 'text-[#47635A] dark:text-emerald-200/75'
                }`}
              >
                পরিশোধ
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              <Users className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
              <span className="truncate">চাঁদা পরিশোধ বনাম বকেয়া</span>
            </div>

            {!hasDuesData ? (
              <p
                className={`text-[11px] ${
                  darkBubble ? 'text-emerald-100/80' : 'text-[#47635A] dark:text-emerald-200/65'
                }`}
              >
                এই মাসের চাঁদার হিসাব এখনো নেই।
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div
                  className={`rounded-lg px-2 py-1.5 ${
                    darkBubble
                      ? 'bg-emerald-400/20'
                      : 'bg-emerald-50/90 dark:bg-emerald-500/15'
                  }`}
                >
                  <p
                    className={`text-[10px] font-semibold ${
                      darkBubble ? 'text-emerald-100' : 'text-[#065F46] dark:text-emerald-300'
                    }`}
                  >
                    পরিশোধিত ({toBanglaDigits(paidCount)} জন)
                  </p>
                  <p className="font-extrabold tabular-nums">{formatMoney(paidAmount)}</p>
                </div>
                <div
                  className={`rounded-lg px-2 py-1.5 ${
                    darkBubble ? 'bg-rose-500/25' : 'bg-rose-50/90 dark:bg-rose-500/15'
                  }`}
                >
                  <p
                    className={`text-[10px] font-semibold ${
                      darkBubble ? 'text-rose-100' : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    বকেয়া ({toBanglaDigits(unpaidCount)} জন)
                  </p>
                  <p className="font-extrabold tabular-nums">{formatMoney(unpaidAmount)}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
