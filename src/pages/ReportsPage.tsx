import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarHeart,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileText,
  Image as ImageIcon,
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
import { downloadReportPdf, downloadReportPng } from '../lib/reportChartCanvas';
import { MoneyEntryType, getPaymentMethodLabel } from '../types/finance';
import type { UniversalReportPayload } from '../types/feed';
import {
  buildEntriesCsv,
  buildFinancialReport,
  buildShareSummaryText,
  resolveReportPeriod,
} from '../lib/reports';
import { OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import { deriveDownloadSlug } from '../lib/clubBranding';
import { type ReportPeriodPreset } from '../types/finance';
import { BanglaDateInput } from '../components/BanglaDateInput';
import {
  CHART_COLORS,
  DonutChart,
  GroupedBarChart,
  HorizontalBarChart,
  ProgressRing,
} from '../components/Charts';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';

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
  const { profile, clubProfile, clubLogoUrl } = useAuth();
  const [dlBusy, setDlBusy] = useState<'pdf' | 'png' | null>(null);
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
  const sixMonthGroupedData = useMemo(
    () =>
      sixMonthBars.map((b) => ({
        key: b.month,
        label: formatMonthLabel(b.month),
        shortLabel: b.label,
        values: { income: b.income, expense: b.expense },
      })),
    [sixMonthBars],
  );
  const expenseDonutSegments = useMemo(() => {
    const palette = ['#E11D48', '#FB7185', '#D97706', '#0D9488', '#059669', '#64748B'];
    return report.expenseCategories.map((c, idx) => ({
      key: c.category,
      label: c.category,
      value: c.amount,
      color: palette[idx % palette.length],
    }));
  }, [report.expenseCategories]);

  const handleCopySummary = async () => {
    const text = buildShareSummaryText(report, clubNameEn, clubProfile?.nameBn);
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
    a.download = `${deriveDownloadSlug(clubProfile?.nameEn, clubProfile?.nameBn)}-report-${period.from}-to-${period.to}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('success', 'CSV ফাইল ডাউনলোড শুরু হয়েছে।');
  };

  const universalPayload = useMemo<UniversalReportPayload>(() => {
    const isEmpty =
      report.income === 0 &&
      report.expense === 0 &&
      report.fundRows.length === 0;
    return {
      reportType: 'income_expense',
      title: 'আয়-ব্যয় ও আর্থিক রিপোর্ট',
      periodKey: `${period.from}_${period.to}`,
      periodLabel: report.period.label,
      generatedDate: formatDateBnEn(getLocalTodayIso()),
      isEmpty,
      emptyMessage: isEmpty ? 'এই সময়কালে কোনো লেনদেন পাওয়া যায়নি।' : undefined,
      chartKind: 'bar',
      chartTitle: 'আয় বনাম ব্যয় ও নিট হিসাব',
      metrics: [
        { label: 'মোট আয়', value: formatMoney(report.income), tone: 'emerald' },
        { label: 'মোট ব্যয়', value: formatMoney(report.expense), tone: 'rose' },
        { label: 'বর্তমান ব্যালেন্স', value: formatMoney(report.currentTotalBalance), tone: 'blue' },
        { label: 'বকেয়া চাঁদা', value: formatMoney(report.totalDue), tone: 'amber' },
      ],
      series: [
        { label: 'মোট আয়', value: report.income, displayValue: formatMoney(report.income), color: '#059669' },
        { label: 'মোট ব্যয়', value: report.expense, displayValue: formatMoney(report.expense), color: '#E11D48' },
        { label: 'চাঁদা আদায়', value: report.chandaCollected, displayValue: formatMoney(report.chandaCollected), color: '#0D9488' },
        { label: 'অনুদান', value: report.donationTotal, displayValue: formatMoney(report.donationTotal), color: '#2563EB' },
      ],
      tableHeaders: ['তহবিল', 'আয়', 'ব্যয়', 'সমাপনী ব্যালেন্স'],
      tableRows: report.fundRows.slice(0, 10).map((row) => [
        row.fund.name,
        formatMoney(row.income + row.periodOpeningEntries),
        formatMoney(row.expense),
        formatMoney(row.closingBalance),
      ]),
    };
  }, [report, period.from, period.to]);

  const handleDownloadPdf = async () => {
    setDlBusy('pdf');
    try {
      await downloadReportPdf(universalPayload, {
        clubNameBn,
        clubNameEn,
        clubLogoUrl,
      });
      onToast('success', 'PDF রিপোর্ট ডাউনলোড হয়েছে।');
    } catch {
      onToast('error', 'PDF তৈরি করা যায়নি।');
    } finally {
      setDlBusy(null);
    }
  };

  const handleDownloadPng = async () => {
    setDlBusy('png');
    try {
      await downloadReportPng(universalPayload, {
        clubNameBn,
        clubNameEn,
        clubLogoUrl,
      });
      onToast('success', 'PNG ছবি ডাউনলোড হয়েছে।');
    } catch {
      onToast('error', 'ছবি তৈরি করা যায়নি।');
    } finally {
      setDlBusy(null);
    }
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

      {/* Top Controls: Segmented Period + Compact Export Row */}
      <section className="no-print space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="রিপোর্টের সময়কাল"
            className="grid grid-cols-4 gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 sm:inline-flex"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = reportPreset === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setReportPreset(opt.key)}
                  className={`tap-scale min-h-[36px] rounded-lg px-2 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3 ${
                    active
                      ? 'bg-white text-[#065F46] shadow-xs'
                      : 'text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-1.5 sm:justify-end">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={dlBusy !== null}
                onClick={() => void handleDownloadPdf()}
                title="PDF ডাউনলোড"
                aria-label="PDF ডাউনলোড"
                className="tap-scale inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-semibold text-[#10231C] hover:bg-[#ECFDF5] hover:text-[#065F46] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[#065F46]" />
                <span>{dlBusy === 'pdf' ? '…' : 'PDF'}</span>
              </button>
              <button
                type="button"
                disabled={dlBusy !== null}
                onClick={() => void handleDownloadPng()}
                title="ছবি ডাউনলোড"
                aria-label="ছবি ডাউনলোড"
                className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#10231C]/12 bg-white text-[#47635A] hover:bg-[#ECFDF5] hover:text-[#065F46] disabled:opacity-50"
              >
                <ImageIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                title="প্রিন্ট"
                aria-label="প্রিন্ট"
                className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#10231C]/12 bg-white text-[#47635A] hover:bg-[#ECFDF5] hover:text-[#065F46]"
              >
                <Printer className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                title="সারসংক্ষেপ কপি"
                aria-label="সারসংক্ষেপ কপি"
                className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#10231C]/12 bg-white text-[#47635A] hover:bg-[#ECFDF5] hover:text-[#065F46]"
              >
                <ClipboardCopy className="h-4 w-4" />
              </button>
              {canManageFinance && (
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  title="CSV ডাউনলোড"
                  aria-label="CSV ডাউনলোড"
                  className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#10231C]/12 bg-white text-[#47635A] hover:bg-[#ECFDF5] hover:text-[#065F46]"
                >
                  <Download className="h-4 w-4" />
                </button>
              )}
            </div>

            <Link
              to="/finance/annual-report"
              className="tap-scale inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[#065F46]/25 bg-[#ECFDF5] px-2.5 text-xs font-semibold text-[#065F46] whitespace-nowrap hover:bg-emerald-100"
            >
              <span>বার্ষিক PDF</span>
            </Link>
          </div>
        </div>

        {reportPreset === 'custom' && (
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#10231C]/10 bg-white p-3">
            <div>
              <label htmlFor="report-from" className="mb-1 block text-[11px] font-semibold text-[#47635A]">
                শুরুর তারিখ
              </label>
              <BanglaDateInput
                id="report-from"
                value={reportCustomFrom}
                onChange={(val) => setReportCustomFrom(val)}
                className="min-h-[40px] w-full rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs text-[#10231C]"
              />
            </div>
            <div>
              <label htmlFor="report-to" className="mb-1 block text-[11px] font-semibold text-[#47635A]">
                শেষ তারিখ
              </label>
              <BanglaDateInput
                id="report-to"
                value={reportCustomTo}
                onChange={(val) => setReportCustomTo(val)}
                className="min-h-[40px] w-full rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs text-[#10231C]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Clean White Report Summary Card */}
      <section className="print-hero rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#065F46]">{report.period.label}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-[#10231C] sm:text-3xl">
              {formatMoney(report.currentTotalBalance)}
            </p>
          </div>
          <div className="text-right text-xs text-[#47635A]">
            <span className="block text-[11px]">বকেয়া চাঁদা</span>
            <span className="font-bold tabular-nums text-amber-700">
              {formatMoney(report.totalDue)}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 divide-x divide-[#10231C]/10 border-t border-[#10231C]/10 pt-3">
          <div className="pr-2.5">
            <p className="text-[11px] font-medium text-[#47635A]">আয়</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-[#065F46] sm:text-base">
              {formatMoney(report.income)}
            </p>
          </div>
          <div className="px-2.5">
            <p className="text-[11px] font-medium text-[#47635A]">ব্যয়</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-rose-700 sm:text-base">
              {formatMoney(report.expense)}
            </p>
          </div>
          <div className="pl-2.5">
            <p className="text-[11px] font-medium text-[#47635A]">নিট</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-[#10231C] sm:text-base">
              {formatMoney(report.net)}
            </p>
          </div>
        </div>

        {report.openingTotal > 0 && (
          <p className="mt-2.5 border-t border-[#10231C]/8 pt-2 text-[11px] font-medium tabular-nums text-[#47635A]">
            শুরুর ব্যালেন্স: {formatMoney(report.openingTotal)}
          </p>
        )}
      </section>

      {report.presidentDirectExpenseCount > 0 && (
        <div className="list-card flex items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              সভাপতির সরাসরি খরচ
            </span>
            <span className="truncate text-xs text-[#47635A]">
              {toBanglaDigits(report.presidentDirectExpenseCount)}টি এন্ট্রি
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
            অন্য সময়সীমা নির্বাচন করে রিপোর্ট দেখুন অথবা নতুন লেনদেন যুক্ত করুন।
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
                    <span className="font-semibold tabular-nums text-[#065F46]">
                      +{formatMoney(row.transferIn)} / -{formatMoney(row.transferOut)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Real-Data 6-Month Comparison Chart (GroupedBarChart with gridlines, dark tooltip & legend toggles) */}
      <section className="list-card rounded-[22px] p-4 space-y-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#10231C]">গত ৬ মাসের আয় বনাম ব্যয়</h2>
          <span className="text-xs font-medium text-[#47635A]">মাসিক তুলনা</span>
        </div>
        <GroupedBarChart
          data={sixMonthGroupedData}
          series={[
            {
              key: 'income',
              label: 'আয়',
              color: CHART_COLORS.incomeDark,
              gradientTo: CHART_COLORS.incomeLight,
            },
            {
              key: 'expense',
              label: 'ব্যয়',
              color: CHART_COLORS.expense,
              gradientTo: CHART_COLORS.expenseLight,
            },
          ]}
          valueFormat="money"
          height={196}
          emptyMessage="তুলনা চার্ট দেখানোর মতো এখনো পর্যাপ্ত লেনদেন নেই"
          emptyCtaLabel={canManageFinance ? 'লেনদেন যোগ করুন' : undefined}
          emptyCtaTo={canManageFinance ? '/finance/entries' : undefined}
        />
      </section>

      {/* 3. Category-wise Income Bars & Expense Donut with Center Total */}
      {(report.incomeCategories.length > 0 || report.expenseCategories.length > 0) && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {report.incomeCategories.length > 0 && (
            <div className="list-card rounded-[22px] p-4 space-y-4 sm:p-5">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-emerald-700" />
                <h2 className="text-base font-bold text-[#10231C]">খাত অনুযায়ী আয়</h2>
              </div>
              <HorizontalBarChart
                items={report.incomeCategories.map((item) => ({
                  key: item.category,
                  label: item.category,
                  value: item.amount,
                  color: CHART_COLORS.income,
                }))}
                maxValue={maxIncomeCat}
                valueFormat="money"
              />
            </div>
          )}

          {report.expenseCategories.length > 0 && (
            <div className="list-card rounded-[22px] p-4 space-y-4 sm:p-5">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-rose-700" />
                <h2 className="text-base font-bold text-[#10231C]">খাত অনুযায়ী ব্যয়</h2>
              </div>
              <DonutChart
                segments={expenseDonutSegments}
                centerLabel="মোট ব্যয়"
                valueFormat="money"
                size={168}
              />
            </div>
          )}
        </section>
      )}

      {/* 4. Payment Method Totals */}
      <section className="list-card rounded-[22px] p-4 space-y-3">
        <h2 className="text-base font-bold text-[#10231C]">পেমেন্ট মাধ্যম অনুযায়ী হিসাব</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {report.paymentMethods.map((pm) => (
            <div
              key={pm.method}
              className="rounded-2xl border border-[#10231C]/8 bg-white/80 p-3 space-y-1"
            >
              <p className="text-sm font-bold text-[#10231C]">{getPaymentMethodLabel(pm.method)}</p>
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

      {/* 5. Chanda Report with Collection Ring */}
      <section className="list-card rounded-[22px] p-4 space-y-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <ProgressRing
              percent={report.chandaExpected > 0 ? report.chandaPercent : null}
              size={64}
              strokeWidth={7}
              color={report.chandaPercent >= 75 ? CHART_COLORS.income : CHART_COLORS.warning}
            />
            <div>
              <h2 className="text-base font-bold text-[#10231C]">চাঁদা রিপোর্ট</h2>
              <p className="text-xs text-[#47635A]">
                আদায়ের হার {toBanglaDigits(report.chandaPercent)}%
              </p>
            </div>
          </div>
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

      {/* 6. Donation Report (collapsed when zero) */}
      {report.donations.length > 0 && (
        <section className="list-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#10231C]">অনুদান রিপোর্ট</h2>
            <span className="text-sm font-bold tabular-nums text-[#065F46]">
              মোট: {formatMoney(report.donationTotal)}
            </span>
          </div>
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/80">
            {report.donations.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#10231C]">{d.donorName}</p>
                  <p className="text-xs text-[#47635A]">
                    {getFundName(d.fundId)} · {formatDateBnEn(d.date)} · {getPaymentMethodLabel(d.paymentMethod)}
                  </p>
                </div>
                <span className="shrink-0 font-bold tabular-nums text-[#065F46]">
                  {formatMoney(d.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6b. Event-wise Summary */}
      {report.eventSummaries.length > 0 && (
        <section className="list-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarHeart className="h-5 w-5 text-[#065F46]" />
              <h2 className="text-base font-bold text-[#10231C]">অনুষ্ঠান অনুযায়ী সারসংক্ষেপ</h2>
            </div>
          </div>
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/80">
            {report.eventSummaries.map((ev) => (
              <Link
                key={ev.eventId}
                to={`/events/${ev.eventId}`}
                className="block px-3.5 py-3 hover:bg-[#ECFDF5]/50 transition-colors"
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
                {toBanglaDigits(report.approvalSummary.totalRequests)}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 border border-amber-100">
              <p className="text-xs text-amber-800">অপেক্ষমাণ</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-900">
                {toBanglaDigits(report.approvalSummary.pending)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-100">
              <p className="text-xs text-emerald-800">অনুমোদিত</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-900">
                {toBanglaDigits(report.approvalSummary.approved)}
              </p>
            </div>
            <div className="rounded-xl bg-[#ECFDF5] p-3 border border-emerald-100">
              <p className="text-xs text-[#065F46]">পরিশোধিত</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-[#065F46]">
                {toBanglaDigits(report.approvalSummary.paid)}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3 border border-rose-100">
              <p className="text-xs text-rose-800">বাতিল</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-rose-900">
                {toBanglaDigits(report.approvalSummary.rejected)}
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
