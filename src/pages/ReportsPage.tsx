import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarHeart,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Landmark,
  Printer,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FinanceSegments } from './FinancePage';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { normalizeEmail } from '../lib/errors';
import {
  formatDateBnEn,
  formatMoney,
  formatMonthLabel,
  getCurrentMonth,
  shiftMonth,
} from '../lib/finance';
import { MoneyEntryType } from '../types/finance';
import {
  buildEntriesCsv,
  buildFinancialReport,
  buildShareSummaryText,
  resolveReportPeriod,
} from '../lib/reports';
import { OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import { type ReportPeriodPreset } from '../types/finance';

interface ReportsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

const PERIOD_OPTIONS: Array<{ key: ReportPeriodPreset; label: string }> = [
  { key: 'this_month', label: 'এই মাস' },
  { key: 'last_month', label: 'গত মাস' },
  { key: 'this_year', label: 'এই বছর' },
  { key: 'custom', label: 'নিজের তারিখ' },
];

export function ReportsPage({ onToast }: ReportsPageProps) {
  const { profile, clubProfile } = useAuth();
  const { members } = useMembers();
  const {
    funds,
    entries,
    totals,
    totalDueAmount,
    chandaSettings,
    chandaLedgers,
    expenseRequests,
    canManageFinance,
    canRequestExpense,
    reportPreset,
    reportCustomFrom,
    reportCustomTo,
    setReportPreset,
    setReportCustomFrom,
    setReportCustomTo,
    getFundName,
    loading,
  } = useFinance();

  const period = useMemo(
    () => resolveReportPeriod(reportPreset, reportCustomFrom, reportCustomTo),
    [reportPreset, reportCustomFrom, reportCustomTo],
  );

  const report = useMemo(
    () =>
      buildFinancialReport({
        period,
        funds,
        entries,
        members,
        chandaSettings,
        chandaLedgers,
        currentTotalBalance: totals.totalBalance,
        totalDue: totalDueAmount,
        expenseRequests,
      }),
    [
      period,
      funds,
      entries,
      members,
      chandaSettings,
      chandaLedgers,
      totals.totalBalance,
      totalDueAmount,
      expenseRequests,
    ],
  );

  const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const ownEmail = profile?.email ? normalizeEmail(profile.email) : '';

  const maxIncomeCat = Math.max(1, ...report.incomeCategories.map((c) => c.amount));
  const maxExpenseCat = Math.max(1, ...report.expenseCategories.map((c) => c.amount));
  const maxMonthVal = Math.max(
    1,
    ...report.monthlyBars.flatMap((b) => [b.income, b.expense]),
  );

  // Real-data 6-month comparison computed strictly from FinanceContext entries
  const sixMonthBars = useMemo(() => {
    const cur = getCurrentMonth();
    const months = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonth(cur, d));
    const map = new Map<string, { income: number; expense: number }>();
    for (const m of months) map.set(m, { income: 0, expense: 0 });
    for (const e of entries) {
      if (e.status !== 'active') continue;
      const ym = e.date.slice(0, 7);
      const bucket = map.get(ym);
      if (!bucket) continue;
      if (
        e.type === MoneyEntryType.INCOME ||
        e.type === MoneyEntryType.DONATION ||
        e.type === MoneyEntryType.CHANDA
      ) {
        bucket.income += e.amount;
      } else if (e.type === MoneyEntryType.EXPENSE) {
        bucket.expense += e.amount;
      }
    }
    return months.map((m) => ({
      month: m,
      label: formatMonthLabel(m).split(' ')[0],
      income: map.get(m)?.income ?? 0,
      expense: map.get(m)?.expense ?? 0,
    }));
  }, [entries]);
  const sixMonthMax = Math.max(
    1,
    ...sixMonthBars.flatMap((b) => [b.income, b.expense]),
  );
  const hasSixMonthData = sixMonthBars.some((b) => b.income > 0 || b.expense > 0);

  const handleCopySummary = async () => {
    const text = buildShareSummaryText(report, clubNameEn);
    try {
      await navigator.clipboard.writeText(text);
      onToast('success', 'রিপোর্টের সারসংক্ষেপ কপি করা হয়েছে।');
    } catch {
      // Fallback for mobile webviews where clipboard API is restricted
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        onToast('success', 'রিপোর্টের সারসংক্ষেপ কপি করা হয়েছে।');
      } catch {
        onToast('error', 'কপি করা যায়নি, অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    }
  };

  const handleDownloadCsv = () => {
    if (!canManageFinance) return;
    const csv = buildEntriesCsv(report.periodEntries, getFundName);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bgsc-report-${period.from}-to-${period.to}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('success', 'CSV ফাইল ডাউনলোড শুরু হয়েছে।');
  };

  const hasAnyEntries = report.periodEntries.length > 0;
  const showApprovalSummary = canManageFinance || canRequestExpense;

  return (
    <div className="space-y-4">
      <div className="no-print">
        <FinanceSegments active="reports" />
      </div>

      {/* Print-only Official Club Heading */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-3">
        <h1 className="text-xl font-bold text-[#065F46]">{clubNameEn}</h1>
        <p className="text-sm text-[#47635A]">{clubNameBn}</p>
        <p className="mt-1 text-base font-bold text-[#10231C]">{report.period.label}</p>
      </div>

      {/* Period Picker */}
      <section className="glass-surface no-print rounded-[22px] p-3.5 space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PERIOD_OPTIONS.map((opt) => {
            const active = reportPreset === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setReportPreset(opt.key)}
                className={`tap-scale min-h-[46px] rounded-xl border px-2 text-sm font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#065F46] bg-[#065F46] text-white shadow-sm'
                    : 'border-[#10231C]/10 bg-white text-[#47635A]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {reportPreset === 'custom' && (
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div>
              <label htmlFor="report-from" className="mb-1 block text-xs font-semibold text-[#47635A]">
                শুরুর তারিখ
              </label>
              <input
                id="report-from"
                type="date"
                value={reportCustomFrom}
                onChange={(e) => setReportCustomFrom(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-sm text-[#10231C]"
              />
            </div>
            <div>
              <label htmlFor="report-to" className="mb-1 block text-xs font-semibold text-[#47635A]">
                শেষ তারিখ
              </label>
              <input
                id="report-to"
                type="date"
                value={reportCustomTo}
                onChange={(e) => setReportCustomTo(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-sm text-[#10231C]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Action Buttons: Copy / CSV (manager only) / Print */}
      <div className={`no-print grid gap-2 ${canManageFinance ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-white bg-white/90 px-2 text-xs font-bold text-[#065F46] shadow-sm sm:text-sm"
        >
          <ClipboardCopy className="h-4 w-4 shrink-0" />
          <span className="truncate">সারসংক্ষেপ কপি</span>
        </button>

        {canManageFinance && (
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-white bg-white/90 px-2 text-xs font-bold text-[#065F46] shadow-sm sm:text-sm"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span className="truncate">CSV ডাউনলোড</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => window.print()}
          className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#065F46] px-2 text-xs font-bold text-white shadow-sm sm:text-sm"
        >
          <Printer className="h-4 w-4 shrink-0" />
          <span className="truncate">প্রিন্ট রিপোর্ট</span>
        </button>
      </div>

      {/* 1. Solid Emerald Report Hero Summary */}
      <section className="print-hero overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-white shadow-lg shadow-[#065F46]/25 sm:p-6">
        <p className="text-xs font-semibold text-emerald-100">{report.period.label}</p>
        <p className="mt-1 text-xs text-emerald-100/90">বর্তমান মোট ব্যালেন্স</p>
        <h1 className="mt-0.5 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
          {formatMoney(report.currentTotalBalance)}
        </h1>

        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2.5">
          <div className="rounded-2xl border border-white/25 bg-white/14 px-2 py-2.5 sm:px-3">
            <p className="text-[11px] font-medium text-emerald-50">আয়</p>
            <p className="mt-0.5 text-[13px] font-bold tabular-nums text-white sm:text-base">
              {formatMoney(report.income)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/25 bg-white/14 px-2 py-2.5 sm:px-3">
            <p className="text-[11px] font-medium text-emerald-50">ব্যয়</p>
            <p className="mt-0.5 text-[13px] font-bold tabular-nums text-white sm:text-base">
              {formatMoney(report.expense)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/25 bg-white/14 px-2 py-2.5 sm:px-3">
            <p className="text-[11px] font-medium text-emerald-50">নিট</p>
            <p className="mt-0.5 text-[13px] font-bold tabular-nums text-white sm:text-base">
              {formatMoney(report.net)}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/12 px-3.5 py-2 text-xs font-semibold">
          <span className="tabular-nums">মোট বকেয়া চাঁদা: {formatMoney(report.totalDue)}</span>
          {report.openingTotal > 0 && (
            <span className="tabular-nums text-emerald-100">
              শুরুর ব্যালেন্স (আয় নয়): {formatMoney(report.openingTotal)}
            </span>
          )}
        </div>
      </section>

      {report.presidentDirectExpenseCount > 0 && (
        <div className="list-card flex items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              সভাপতির সরাসরি খরচ
            </span>
            <span className="truncate text-xs text-[#47635A]">
              {report.presidentDirectExpenseCount}টি এন্ট্রি
            </span>
          </div>
          <span className="shrink-0 font-bold tabular-nums text-rose-700">
            {formatMoney(report.presidentDirectExpenseTotal)}
          </span>
        </div>
      )}

      {!loading && !hasAnyEntries && (
        <div className="list-card rounded-[22px] p-6 text-center">
          <p className="text-base font-bold text-[#10231C]">এই সময়ে কোনো লেনদেন নেই</p>
          <p className="mt-1 text-sm text-[#47635A]">
            নিচের সব হিসাব বাস্তব তথ্য থেকে দেখানো হয়েছে (0 মান মানে কোনো এন্ট্রি নেই)।
          </p>
        </div>
      )}

      {/* 2. Fund-wise Reconciliation */}
      <section className="list-card rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-[#065F46]" />
            <h2 className="text-base font-bold text-[#10231C]">তহবিল অনুযায়ী হিসাব</h2>
          </div>
          <span className="text-xs font-bold tabular-nums text-[#065F46]">
            সমাপনী মোট: {formatMoney(report.totalClosingBalance)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {report.fundRows.map((row) => (
            <div
              key={row.fund.id}
              className="rounded-2xl border border-[#10231C]/8 bg-white/80 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#10231C]">{row.fund.name}</p>
                <p className="text-base font-bold tabular-nums text-[#065F46]">
                  {formatMoney(row.closingBalance)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-[#47635A]">
                <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                  <span className="block text-[11px]">শুরু</span>
                  <span className="font-bold tabular-nums text-[#10231C]">
                    {formatMoney(row.openingBalance)}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50/70 px-2.5 py-2">
                  <span className="block text-[11px]">আয়</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    +{formatMoney(row.income + row.periodOpeningEntries)}
                  </span>
                </div>
                <div className="rounded-xl bg-rose-50/70 px-2.5 py-2">
                  <span className="block text-[11px]">ব্যয়</span>
                  <span className="font-bold tabular-nums text-rose-700">
                    -{formatMoney(row.expense)}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50 px-2.5 py-2">
                  <span className="block text-[11px]">শেষ</span>
                  <span className="font-bold tabular-nums text-[#065F46]">
                    {formatMoney(row.closingBalance)}
                  </span>
                </div>
                {(row.transferIn > 0 || row.transferOut > 0) && (
                  <div className="col-span-2 flex justify-between gap-2 border-t border-[#10231C]/6 pt-1.5">
                    <span>তহবিল স্থানান্তর</span>
                    <span className="font-semibold tabular-nums text-blue-700">
                      +{formatMoney(row.transferIn)} / -{formatMoney(row.transferOut)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Desktop Real-Data 6-Month Comparison Chart */}
      <section className="list-card hidden rounded-[22px] p-5 space-y-4 lg:block">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#10231C]">গত ৬ মাসের আয় বনাম ব্যয়</h2>
            <p className="text-xs text-[#47635A]">সম্পূর্ণ বাস্তব লেনদেন থেকে হিসাবকৃত</p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-[#47635A]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> আয়
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> ব্যয়
            </span>
          </div>
        </div>

        {!hasSixMonthData ? (
          <div className="rounded-2xl border border-dashed border-[#10231C]/15 py-10 text-center text-sm text-[#47635A]">
            তুলনা চার্ট দেখানোর মতো পর্যাপ্ত লেনদেন এখনো নেই।
          </div>
        ) : (
          <div className="grid h-56 grid-cols-6 items-end gap-4 pt-4">
            {sixMonthBars.map((b) => {
              const incH = b.income > 0 ? Math.max(6, Math.round((b.income / sixMonthMax) * 100)) : 2;
              const expH = b.expense > 0 ? Math.max(6, Math.round((b.expense / sixMonthMax) * 100)) : 2;
              return (
                <div key={b.month} className="flex h-full flex-col items-center justify-end gap-2">
                  <div className="flex w-full flex-1 items-end justify-center gap-1.5 px-2">
                    <div
                      title={`আয়: ${formatMoney(b.income)}`}
                      className={`w-full max-w-[26px] rounded-t-lg transition-all ${b.income > 0 ? 'bg-emerald-600' : 'bg-emerald-100'}`}
                      style={{ height: `${incH}%` }}
                    />
                    <div
                      title={`ব্যয়: ${formatMoney(b.expense)}`}
                      className={`w-full max-w-[26px] rounded-t-lg transition-all ${b.expense > 0 ? 'bg-rose-500' : 'bg-rose-100'}`}
                      style={{ height: `${expH}%` }}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-bold text-[#10231C]">{b.label}</p>
                    <p className="text-[10.5px] tabular-nums text-[#47635A]">
                      {formatMoney(b.income)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Category-wise Horizontal Bars */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="list-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-bold text-[#10231C]">খাত অনুযায়ী আয়</h2>
          </div>
          {report.incomeCategories.length === 0 ? (
            <p className="text-sm text-[#47635A]">এই সময়ে কোনো আয় নেই ({formatMoney(0)})।</p>
          ) : (
            <div className="space-y-3">
              {report.incomeCategories.map((item) => {
                const pct = Math.max(4, Math.round((item.amount / maxIncomeCat) * 100));
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-semibold text-[#10231C]">
                        {item.category}
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-emerald-700">
                        {formatMoney(item.amount)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="list-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-rose-700" />
            <h2 className="text-base font-bold text-[#10231C]">খাত অনুযায়ী ব্যয়</h2>
          </div>
          {report.expenseCategories.length === 0 ? (
            <p className="text-sm text-[#47635A]">এই সময়ে কোনো ব্যয় নেই ({formatMoney(0)})।</p>
          ) : (
            <div className="space-y-3">
              {report.expenseCategories.map((item) => {
                const pct = Math.max(4, Math.round((item.amount / maxExpenseCat) * 100));
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-semibold text-[#10231C]">
                        {item.category}
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-rose-700">
                        {formatMoney(item.amount)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-rose-100">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 4. Payment Method Totals */}
      <section className="list-card rounded-[22px] p-4 space-y-3">
        <h2 className="text-base font-bold text-[#10231C]">পেমেন্ট মাধ্যম অনুযায়ী হিসাব</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {report.paymentMethods.map((pm) => (
            <div
              key={pm.method}
              className="rounded-2xl border border-[#10231C]/8 bg-white/80 p-3 space-y-1"
            >
              <p className="text-sm font-bold text-[#10231C]">{pm.method}</p>
              <p className="text-xs font-semibold tabular-nums text-emerald-700">
                আয়: {formatMoney(pm.income)}
              </p>
              <p className="text-xs font-semibold tabular-nums text-rose-700">
                ব্যয়: {formatMoney(pm.expense)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. 12-Month Income vs Expense Bars (only when এই বছর selected) */}
      {reportPreset === 'this_year' && (
        <section className="list-card rounded-[22px] p-4 space-y-3">
          <h2 className="text-base font-bold text-[#10231C]">
            {period.year} সালের মাসওয়ারি আয় বনাম ব্যয়
          </h2>
          <div className="space-y-3">
            {report.monthlyBars.map((row) => {
              const incPct = row.income > 0 ? Math.max(3, Math.round((row.income / maxMonthVal) * 100)) : 0;
              const expPct = row.expense > 0 ? Math.max(3, Math.round((row.expense / maxMonthVal) * 100)) : 0;
              return (
                <div key={row.month} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#10231C]">{row.label}</span>
                    <span className="tabular-nums text-[#47635A]">
                      <span className="font-semibold text-emerald-700">
                        +{formatMoney(row.income)}
                      </span>
                      {' / '}
                      <span className="font-semibold text-rose-700">
                        -{formatMoney(row.expense)}
                      </span>
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-50">
                      {incPct > 0 && (
                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${incPct}%` }} />
                      )}
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-rose-50">
                      {expPct > 0 && (
                        <div className="h-full rounded-full bg-rose-500" style={{ width: `${expPct}%` }} />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Chanda Report */}
      <section className="list-card rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#10231C]">চাঁদা রিপোর্ট</h2>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold tabular-nums text-emerald-800">
            আদায় {report.chandaPercent}%
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 p-2.5 border border-[#10231C]/6">
            <p className="text-[11px] font-semibold text-[#47635A]">প্রত্যাশিত</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-[#10231C]">
              {formatMoney(report.chandaExpected)}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-2.5 border border-emerald-100">
            <p className="text-[11px] font-semibold text-emerald-800">আদায়</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-800">
              {formatMoney(report.chandaCollected)}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 p-2.5 border border-amber-100">
            <p className="text-[11px] font-semibold text-amber-800">বাকি</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-amber-800">
              {formatMoney(report.chandaDue)}
            </p>
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[#059669]"
            style={{ width: `${report.chandaPercent}%` }}
          />
        </div>

        {report.chandaRows.length === 0 ? (
          <p className="text-sm text-[#47635A]">কোনো সক্রিয় সদস্য নেই।</p>
        ) : (
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/80">
            {report.chandaRows.map((row) => {
              const isSelf = Boolean(
                ownEmail && row.member.email && normalizeEmail(row.member.email) === ownEmail,
              );
              return (
                <div
                  key={row.member.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm ${
                    isSelf ? 'bg-emerald-50/70' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#10231C]">
                      {row.member.name}
                      {isSelf ? ' (আপনি)' : ''}
                    </p>
                    <p className="text-xs text-[#47635A] tabular-nums">{row.member.memberNumber}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs tabular-nums">
                    <p className="font-bold text-emerald-700">জমা: {formatMoney(row.paid)}</p>
                    <p className={row.due > 0 ? 'font-bold text-amber-700' : 'text-[#47635A]'}>
                      বাকি: {formatMoney(row.due)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Donation Report */}
      <section className="list-card rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#10231C]">অনুদান রিপোর্ট</h2>
          <span className="text-sm font-bold tabular-nums text-teal-800">
            মোট: {formatMoney(report.donationTotal)}
          </span>
        </div>
        {report.donations.length === 0 ? (
          <p className="text-sm text-[#47635A]">এই সময়ে কোনো অনুদান নেই ({formatMoney(0)})।</p>
        ) : (
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/80">
            {report.donations.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#10231C]">{d.donorName}</p>
                  <p className="text-xs text-[#47635A]">
                    {getFundName(d.fundId)} · {formatDateBnEn(d.date)} · {d.paymentMethod}
                  </p>
                </div>
                <span className="shrink-0 font-bold tabular-nums text-teal-700">
                  {formatMoney(d.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6b. Event-wise Summary (calculated from already-counted periodEntries — zero double counting) */}
      {report.eventSummaries.length > 0 && (
        <section className="list-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarHeart className="h-5 w-5 text-rose-600" />
              <h2 className="text-base font-bold text-[#10231C]">অনুষ্ঠান অনুযায়ী সারসংক্ষেপ</h2>
            </div>
          </div>
          <p className="text-xs text-[#47635A]">
            এই আয় ও ব্যয় উপরের মোট হিসাবের মধ্যেই অন্তর্ভুক্ত (আলাদা করে যোগ করা হয়নি)।
          </p>
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/80">
            {report.eventSummaries.map((ev) => (
              <Link
                key={ev.eventId}
                to={`/events/${ev.eventId}`}
                className="block px-3.5 py-3 hover:bg-rose-50/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-[#10231C]">{ev.eventName}</p>
                  <span
                    className={`shrink-0 text-sm font-bold tabular-nums ${
                      ev.net >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {ev.net >= 0 ? `উদ্বৃত্ত ${formatMoney(ev.net)}` : `ঘাটতি ${formatMoney(Math.abs(ev.net))}`}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-3 text-xs tabular-nums">
                  <span className="font-semibold text-emerald-700">
                    আয়: {formatMoney(ev.income)}
                  </span>
                  <span className="font-semibold text-rose-700">
                    ব্যয়: {formatMoney(ev.expense)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 8. Approval Summary (Committee/Requesters only — hidden from regular সদস্য) */}
      {showApprovalSummary && (
        <section className="list-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#065F46]" />
            <h2 className="text-base font-bold text-[#10231C]">খরচের অনুমোদন সারসংক্ষেপ</h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3 border border-[#10231C]/6">
              <p className="text-xs text-[#47635A]">মোট আবেদন</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-[#10231C]">
                {report.approvalSummary.totalRequests}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 border border-amber-100">
              <p className="text-xs text-amber-800">অপেক্ষমাণ</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-900">
                {report.approvalSummary.pending}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-100">
              <p className="text-xs text-emerald-800">অনুমোদিত</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-900">
                {report.approvalSummary.approved}
              </p>
            </div>
            <div className="rounded-xl bg-sky-50 p-3 border border-sky-100">
              <p className="text-xs text-sky-800">পরিশোধিত</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-sky-900">
                {report.approvalSummary.paid}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3 border border-rose-100">
              <p className="text-xs text-rose-800">বাতিল</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-rose-900">
                {report.approvalSummary.rejected}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3 border border-emerald-100">
              <p className="text-xs text-emerald-800">অনুমোদিত মোট</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-900">
                {formatMoney(report.approvalSummary.totalApprovedAmount)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[#47635A]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <span>শুধুমাত্র অনুমোদিত ও পরিশোধিত খরচই ব্যালেন্সে হিসাব করা হয়েছে।</span>
          </div>
        </section>
      )}
    </div>
  );
}
