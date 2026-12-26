import { MemberStatus, type MemberRecord } from '../types/club';
import {
  ENTRY_TYPE_META,
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
  PAYMENT_METHODS,
  type ChandaSettingsRecord,
  type ExpenseRequestRecord,
  type FundRecord,
  type MoneyEntryRecord,
  type PaymentMethod,
  type ReportPeriodPreset,
} from '../types/finance';
import {
  formatDateBnEn,
  formatMoney,
  formatMonthLabel,
  getChandaStatusForMonth,
  getCurrentMonth,
  shiftMonth,
  type MemberChandaLedger,
} from './finance';

export interface ResolvedPeriod {
  preset: ReportPeriodPreset;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  label: string; // e.g. "ডিসেম্বর 2026-এর রিপোর্ট"
  shortLabel: string; // e.g. "ডিসেম্বর 2026"
  year: number;
  months: string[]; // YYYY-MM covered by period
}

function getMonthBounds(month: string): { from: string; to: string } {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

function getMonthsBetween(from: string, to: string): string[] {
  const startMonth = from.slice(0, 7);
  const endMonth = to.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(startMonth) || !/^\d{4}-\d{2}$/.test(endMonth)) {
    return [];
  }
  const result: string[] = [];
  let cursor = startMonth;
  let guard = 0;
  while (cursor <= endMonth && guard < 120) {
    result.push(cursor);
    cursor = shiftMonth(cursor, 1);
    guard += 1;
  }
  return result;
}

export function resolveReportPeriod(
  preset: ReportPeriodPreset,
  customFrom: string,
  customTo: string,
): ResolvedPeriod {
  const currentMonth = getCurrentMonth();
  const currentYear = Number(currentMonth.slice(0, 4));

  if (preset === 'last_month') {
    const prev = shiftMonth(currentMonth, -1);
    const bounds = getMonthBounds(prev);
    const shortLabel = formatMonthLabel(prev);
    return {
      preset,
      from: bounds.from,
      to: bounds.to,
      label: `${shortLabel}-এর রিপোর্ট`,
      shortLabel,
      year: Number(prev.slice(0, 4)),
      months: [prev],
    };
  }

  if (preset === 'this_year') {
    const from = `${currentYear}-01-01`;
    const to = `${currentYear}-12-31`;
    const shortLabel = `${currentYear} সাল`;
    return {
      preset,
      from,
      to,
      label: `${shortLabel}-এর রিপোর্ট`,
      shortLabel,
      year: currentYear,
      months: Array.from({ length: 12 }, (_, i) => `${currentYear}-${String(i + 1).padStart(2, '0')}`),
    };
  }

  if (preset === 'custom') {
    const fallbackBounds = getMonthBounds(currentMonth);
    const safeFrom = /^\d{4}-\d{2}-\d{2}$/.test(customFrom) ? customFrom : fallbackBounds.from;
    const safeTo = /^\d{4}-\d{2}-\d{2}$/.test(customTo) ? customTo : fallbackBounds.to;
    const from = safeFrom <= safeTo ? safeFrom : safeTo;
    const to = safeFrom <= safeTo ? safeTo : safeFrom;
    const shortLabel = `${formatDateBnEn(from)} – ${formatDateBnEn(to)}`;
    return {
      preset,
      from,
      to,
      label: `${shortLabel}-এর রিপোর্ট`,
      shortLabel,
      year: Number(from.slice(0, 4)),
      months: getMonthsBetween(from, to),
    };
  }

  // default: this_month
  const bounds = getMonthBounds(currentMonth);
  const shortLabel = formatMonthLabel(currentMonth);
  return {
    preset: 'this_month',
    from: bounds.from,
    to: bounds.to,
    label: `${shortLabel}-এর রিপোর্ট`,
    shortLabel,
    year: currentYear,
    months: [currentMonth],
  };
}

export interface FundReportRow {
  fund: FundRecord;
  openingBalance: number; // balance strictly before period start + opening entries within period? Wait: let's track openingBalance strictly before period start AND periodOpening separately so closing always reconciles cleanly!
  periodOpeningEntries: number;
  income: number;
  expense: number;
  transferIn: number;
  transferOut: number;
  closingBalance: number;
}

export interface CategoryBarItem {
  category: string;
  amount: number;
  count: number;
}

export interface PaymentMethodRow {
  method: PaymentMethod;
  income: number;
  expense: number;
}

export interface MemberChandaReportRow {
  member: MemberRecord;
  paid: number;
  due: number;
  expected: number;
}

export interface DonationReportRow {
  id: string;
  donorName: string;
  date: string;
  fundId: string;
  amount: number;
  paymentMethod: PaymentMethod;
}

export interface MonthlyBarRow {
  month: string;
  label: string;
  income: number;
  expense: number;
}

export interface ApprovalSummary {
  totalRequests: number;
  pending: number;
  approved: number;
  rejected: number;
  paid: number;
  totalApprovedAmount: number;
}

export interface EventFinanceReportRow {
  eventId: string;
  eventName: string;
  income: number;
  expense: number;
  net: number;
}

export interface FinancialReport {
  period: ResolvedPeriod;
  periodEntries: MoneyEntryRecord[]; // active entries inside [from, to]
  openingTotal: number; // opening entries strictly inside [from, to]
  income: number; // excludes opening, transfer, voided
  expense: number; // excludes transfer, voided
  net: number; // income - expense
  currentTotalBalance: number; // all-time active balance across all funds
  totalClosingBalance: number; // sum of fund closing balances at period end
  totalDue: number;
  presidentDirectExpenseCount: number;
  presidentDirectExpenseTotal: number;
  fundRows: FundReportRow[];
  incomeCategories: CategoryBarItem[];
  expenseCategories: CategoryBarItem[];
  paymentMethods: PaymentMethodRow[];
  chandaExpected: number;
  chandaCollected: number;
  chandaDue: number;
  chandaPercent: number;
  chandaRows: MemberChandaReportRow[];
  donations: DonationReportRow[];
  donationTotal: number;
  monthlyBars: MonthlyBarRow[];
  approvalSummary: ApprovalSummary;
  eventSummaries: EventFinanceReportRow[];
}

export function buildFinancialReport(params: {
  period: ResolvedPeriod;
  funds: FundRecord[];
  entries: MoneyEntryRecord[];
  members: MemberRecord[];
  chandaSettings: ChandaSettingsRecord | null;
  chandaLedgers: Record<string, MemberChandaLedger>;
  currentTotalBalance: number;
  totalDue: number;
  expenseRequests: ExpenseRequestRecord[];
}): FinancialReport {
  const {
    period,
    funds,
    entries,
    members,
    chandaSettings,
    chandaLedgers,
    currentTotalBalance,
    totalDue,
    expenseRequests,
  } = params;

  const activeEntries = entries.filter((e) => e.status === MoneyEntryStatus.ACTIVE);

  const fundMap: Record<string, FundReportRow> = {};
  for (const fund of funds) {
    fundMap[fund.id] = {
      fund,
      openingBalance: 0,
      periodOpeningEntries: 0,
      income: 0,
      expense: 0,
      transferIn: 0,
      transferOut: 0,
      closingBalance: 0,
    };
  }

  let income = 0;
  let expense = 0;
  let openingTotal = 0;
  let presidentDirectExpenseCount = 0;
  let presidentDirectExpenseTotal = 0;

  const incomeCatMap: Record<string, { amount: number; count: number }> = {};
  const expenseCatMap: Record<string, { amount: number; count: number }> = {};
  const pmMap: Record<PaymentMethod, { income: number; expense: number }> = {
    Cash: { income: 0, expense: 0 },
    bKash: { income: 0, expense: 0 },
    Nagad: { income: 0, expense: 0 },
    Bank: { income: 0, expense: 0 },
  };
  const donations: DonationReportRow[] = [];
  let donationTotal = 0;
  const periodEntries: MoneyEntryRecord[] = [];
  const eventSummaryMap: Record<string, { eventId: string; eventName: string; income: number; expense: number }> = {};

  for (const entry of activeEntries) {
    const isBefore = entry.date < period.from;
    const isInPeriod = entry.date >= period.from && entry.date <= period.to;

    if (isBefore) {
      switch (entry.type) {
        case MoneyEntryType.OPENING:
        case MoneyEntryType.INCOME:
        case MoneyEntryType.DONATION:
        case MoneyEntryType.CHANDA:
          if (fundMap[entry.fundId]) {
            fundMap[entry.fundId].openingBalance += entry.amount;
          }
          break;
        case MoneyEntryType.EXPENSE:
          if (fundMap[entry.fundId]) {
            fundMap[entry.fundId].openingBalance -= entry.amount;
          }
          break;
        case MoneyEntryType.TRANSFER:
          if (fundMap[entry.fundId]) {
            fundMap[entry.fundId].openingBalance -= entry.amount;
          }
          if (entry.toFundId && fundMap[entry.toFundId]) {
            fundMap[entry.toFundId].openingBalance += entry.amount;
          }
          break;
      }
      continue;
    }

    if (!isInPeriod) continue;
    periodEntries.push(entry);

    switch (entry.type) {
      case MoneyEntryType.OPENING: {
        openingTotal += entry.amount;
        if (fundMap[entry.fundId]) {
          fundMap[entry.fundId].periodOpeningEntries += entry.amount;
        }
        break;
      }
      case MoneyEntryType.INCOME:
      case MoneyEntryType.DONATION:
      case MoneyEntryType.CHANDA: {
        income += entry.amount;
        if (fundMap[entry.fundId]) {
          fundMap[entry.fundId].income += entry.amount;
        }
        const cat = entry.category || ENTRY_TYPE_META[entry.type].label;
        incomeCatMap[cat] = {
          amount: (incomeCatMap[cat]?.amount ?? 0) + entry.amount,
          count: (incomeCatMap[cat]?.count ?? 0) + 1,
        };
        if (pmMap[entry.paymentMethod]) {
          pmMap[entry.paymentMethod].income += entry.amount;
        }
        if (entry.type === MoneyEntryType.DONATION) {
          donationTotal += entry.amount;
          donations.push({
            id: entry.id,
            donorName: entry.personName || 'অজ্ঞাত দাতা',
            date: entry.date,
            fundId: entry.fundId,
            amount: entry.amount,
            paymentMethod: entry.paymentMethod,
          });
        }
        if (entry.eventId) {
          const evKey = entry.eventId;
          if (!eventSummaryMap[evKey]) {
            eventSummaryMap[evKey] = {
              eventId: evKey,
              eventName: entry.eventName || 'অনুষ্ঠান',
              income: 0,
              expense: 0,
            };
          }
          eventSummaryMap[evKey].income += entry.amount;
        }
        break;
      }
      case MoneyEntryType.EXPENSE: {
        expense += entry.amount;
        if (fundMap[entry.fundId]) {
          fundMap[entry.fundId].expense += entry.amount;
        }
        const cat = entry.category || 'অন্যান্য খরচ';
        expenseCatMap[cat] = {
          amount: (expenseCatMap[cat]?.amount ?? 0) + entry.amount,
          count: (expenseCatMap[cat]?.count ?? 0) + 1,
        };
        if (pmMap[entry.paymentMethod]) {
          pmMap[entry.paymentMethod].expense += entry.amount;
        }
        if (entry.isPresidentDirectExpense) {
          presidentDirectExpenseCount += 1;
          presidentDirectExpenseTotal += entry.amount;
        }
        if (entry.eventId) {
          const evKey = entry.eventId;
          if (!eventSummaryMap[evKey]) {
            eventSummaryMap[evKey] = {
              eventId: evKey,
              eventName: entry.eventName || 'অনুষ্ঠান',
              income: 0,
              expense: 0,
            };
          }
          eventSummaryMap[evKey].expense += entry.amount;
        }
        break;
      }
      case MoneyEntryType.TRANSFER: {
        if (fundMap[entry.fundId]) {
          fundMap[entry.fundId].transferOut += entry.amount;
        }
        if (entry.toFundId && fundMap[entry.toFundId]) {
          fundMap[entry.toFundId].transferIn += entry.amount;
        }
        break;
      }
    }
  }

  let totalClosingBalance = 0;
  const fundRows = funds.map((fund) => {
    const row = fundMap[fund.id];
    const closing =
      row.openingBalance +
      row.periodOpeningEntries +
      row.income -
      row.expense +
      row.transferIn -
      row.transferOut;
    row.closingBalance = closing;
    totalClosingBalance += closing;
    return row;
  });

  const incomeCategories: CategoryBarItem[] = Object.entries(incomeCatMap)
    .map(([category, v]) => ({ category, amount: v.amount, count: v.count }))
    .sort((a, b) => b.amount - a.amount);

  const expenseCategories: CategoryBarItem[] = Object.entries(expenseCatMap)
    .map(([category, v]) => ({ category, amount: v.amount, count: v.count }))
    .sort((a, b) => b.amount - a.amount);

  const paymentMethods: PaymentMethodRow[] = PAYMENT_METHODS.map((method) => ({
    method,
    income: pmMap[method].income,
    expense: pmMap[method].expense,
  }));

  // Chanda report for period months (active members only)
  const monthlyFee = chandaSettings?.amount ?? 0;
  const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);
  let chandaExpected = 0;
  let chandaCollected = 0;
  let chandaDue = 0;

  const chandaRows: MemberChandaReportRow[] = activeMembers.map((member) => {
    const ledger = chandaLedgers[member.id];
    let memberExpected = 0;
    let memberPaid = 0;
    let memberDue = 0;

    if (monthlyFee > 0) {
      for (const month of period.months) {
        if (ledger) {
          const st = getChandaStatusForMonth(ledger, month, monthlyFee);
          memberExpected += st.required;
          memberPaid += st.applied;
          memberDue += st.due;
        } else {
          memberExpected += monthlyFee;
          memberDue += monthlyFee;
        }
      }
    }

    chandaExpected += memberExpected;
    chandaCollected += memberPaid;
    chandaDue += memberDue;

    return {
      member,
      expected: memberExpected,
      paid: memberPaid,
      due: memberDue,
    };
  });

  const chandaPercent =
    chandaExpected > 0 ? Math.min(100, Math.round((chandaCollected / chandaExpected) * 100)) : 0;

  // 12-month bars (for this_year view)
  const monthlyBars: MonthlyBarRow[] = Array.from({ length: 12 }, (_, idx) => {
    const month = `${period.year}-${String(idx + 1).padStart(2, '0')}`;
    let mInc = 0;
    let mExp = 0;
    for (const entry of activeEntries) {
      if (!entry.date.startsWith(month)) continue;
      if (
        entry.type === MoneyEntryType.INCOME ||
        entry.type === MoneyEntryType.DONATION ||
        entry.type === MoneyEntryType.CHANDA
      ) {
        mInc += entry.amount;
      } else if (entry.type === MoneyEntryType.EXPENSE) {
        mExp += entry.amount;
      }
    }
    return {
      month,
      label: formatMonthLabel(month).split(' ')[0],
      income: mInc,
      expense: mExp,
    };
  });

  // Approval summary (only populated when expenseRequests array is visible to the role)
  const periodRequests = expenseRequests.filter(
    (r) => r.date >= period.from && r.date <= period.to,
  );
  const approvalSummary: ApprovalSummary = {
    totalRequests: periodRequests.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    paid: 0,
    totalApprovedAmount: 0,
  };
  for (const r of periodRequests) {
    if (r.status === ExpenseRequestStatus.PENDING) approvalSummary.pending += 1;
    if (r.status === ExpenseRequestStatus.APPROVED) {
      approvalSummary.approved += 1;
      approvalSummary.totalApprovedAmount += r.amount;
    }
    if (r.status === ExpenseRequestStatus.REJECTED) approvalSummary.rejected += 1;
    if (r.status === ExpenseRequestStatus.PAID) {
      approvalSummary.paid += 1;
      approvalSummary.approved += 1;
      approvalSummary.totalApprovedAmount += r.amount;
    }
  }

  return {
    period,
    periodEntries: [...periodEntries].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    openingTotal,
    income,
    expense,
    net: income - expense,
    currentTotalBalance,
    totalClosingBalance,
    totalDue,
    presidentDirectExpenseCount,
    presidentDirectExpenseTotal,
    fundRows,
    incomeCategories,
    expenseCategories,
    paymentMethods,
    chandaExpected,
    chandaCollected,
    chandaDue,
    chandaPercent,
    chandaRows: chandaRows.sort((a, b) => b.due - a.due || b.paid - a.paid),
    donations: donations.sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    donationTotal,
    monthlyBars,
    approvalSummary,
    eventSummaries: Object.values(eventSummaryMap)
      .map((row) => ({ ...row, net: row.income - row.expense }))
      .sort((a, b) => b.expense + b.income - (a.expense + a.income)),
  };
}

export function buildShareSummaryText(
  report: FinancialReport,
  clubNameEn: string,
  clubNameBn?: string,
): string {
  const lines: string[] = [
    `${clubNameEn}`,
    ...(clubNameBn ? [clubNameBn] : []),
    `${report.period.label}`,
    `────────────────────`,
    `মোট আয়: ${formatMoney(report.income)}`,
    `মোট ব্যয়: ${formatMoney(report.expense)}`,
    `নিট (আয় − ব্যয়): ${formatMoney(report.net)}`,
    ...(report.openingTotal > 0 ? [`শুরুর ব্যালেন্স: ${formatMoney(report.openingTotal)}`] : []),
    `বর্তমান মোট ব্যালেন্স: ${formatMoney(report.currentTotalBalance)}`,
    `মোট বকেয়া চাঁদা: ${formatMoney(report.totalDue)}`,
    ``,
    `ফান্ড অনুযায়ী ব্যালেন্স:`,
    ...report.fundRows.map((row) => `• ${row.fund.name}: ${formatMoney(row.closingBalance)}`),
  ];

  if (report.chandaExpected > 0) {
    lines.push(
      ``,
      `চাঁদা আদায়: ${formatMoney(report.chandaCollected)} / ${formatMoney(report.chandaExpected)} (${report.chandaPercent}%)`,
    );
  }

  if (report.eventSummaries.length > 0) {
    lines.push(
      ``,
      `অনুষ্ঠান অনুযায়ী সারসংক্ষেপ (মোট হিসাবের অন্তর্ভুক্ত):`,
      ...report.eventSummaries.map(
        (ev) =>
          `• ${ev.eventName}: আয় ${formatMoney(ev.income)}, ব্যয় ${formatMoney(ev.expense)}, নিট ${formatMoney(ev.net)}`,
      ),
    );
  }

  return lines.join('\n');
}

function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildEntriesCsv(
  entries: MoneyEntryRecord[],
  getFundName: (id: string) => string,
): string {
  const headers = ['Date', 'Type', 'Fund', 'Category', 'Event', 'Person', 'Method', 'Amount', 'Note'];
  const rows = entries.map((e) => {
    const fundLabel =
      e.type === MoneyEntryType.TRANSFER
        ? `${getFundName(e.fundId)} -> ${getFundName(e.toFundId)}`
        : getFundName(e.fundId);
    const typeLabel =
      e.type === MoneyEntryType.EXPENSE && e.isPresidentDirectExpense
        ? `${ENTRY_TYPE_META[e.type].label} (সভাপতির সরাসরি খরচ)`
        : ENTRY_TYPE_META[e.type].label;
    return [
      escapeCsvCell(e.date),
      escapeCsvCell(typeLabel),
      escapeCsvCell(fundLabel),
      escapeCsvCell(e.category),
      escapeCsvCell(e.eventName || ''),
      escapeCsvCell(e.personName),
      escapeCsvCell(e.paymentMethod),
      escapeCsvCell(e.amount),
      escapeCsvCell(e.note),
    ].join(',');
  });

  // Prepend UTF-8 BOM for proper Bangla rendering in Excel / Google Sheets
  return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}
