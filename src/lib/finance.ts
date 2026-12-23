import type { MemberRecord } from '../types/club';
import { MemberStatus } from '../types/club';
import {
  type ChandaSettingsRecord,
  type ChandaWaiverRecord,
  type FundRecord,
  MoneyEntryStatus,
  MoneyEntryType,
  type MoneyEntryRecord,
} from '../types/finance';

const BANGLA_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BANGLA_SHORT_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

export function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-৳ ${formatted}` : `৳ ${formatted}`;
}

export function formatSignedMoney(amount: number, direction: 'in' | 'out' | 'neutral'): string {
  const base = formatMoney(Math.abs(amount));
  if (direction === 'in') return `+${base}`;
  if (direction === 'out') return `-${base}`;
  return base;
}

export function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [yStr, mStr] = month.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(month: string): string {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return month;
  const [yStr, mStr] = month.split('-');
  const idx = Number(mStr) - 1;
  return `${BANGLA_MONTHS[idx] || mStr} ${yStr}`;
}

export function formatDateBnEn(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [yStr, mStr, dStr] = isoDate.split('-');
  const idx = Number(mStr) - 1;
  return `${Number(dStr)} ${BANGLA_SHORT_MONTHS[idx] || mStr} ${yStr}`;
}

export function formatTimestampBnEn(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const d = ts.toDate();
  const day = d.getDate();
  const mon = BANGLA_SHORT_MONTHS[d.getMonth()] || '';
  const yr = d.getFullYear();
  const hr = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr}, ${hr}:${min}`;
}

export interface FundSummary {
  fund: FundRecord;
  balance: number;
  monthIn: number;
  monthOut: number;
  entryCount: number;
}

export interface FinanceTotals {
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  fundSummaries: Record<string, FundSummary>;
}

/**
 * Computes every fund balance strictly from active (non-voided) entries.
 * Transfers move money between funds without changing totalBalance or income/expense.
 * Opening balances add to fund balance without inflating monthly income.
 */
export function calculateFinanceTotals(
  funds: FundRecord[],
  entries: MoneyEntryRecord[],
  month: string = getCurrentMonth(),
): FinanceTotals {
  const fundSummaries: Record<string, FundSummary> = {};
  for (const fund of funds) {
    fundSummaries[fund.id] = {
      fund,
      balance: 0,
      monthIn: 0,
      monthOut: 0,
      entryCount: 0,
    };
  }

  let monthIncome = 0;
  let monthExpense = 0;

  for (const entry of entries) {
    const isVoided = entry.status === MoneyEntryStatus.VOIDED;
    const isThisMonth = entry.date.startsWith(month);

    if (fundSummaries[entry.fundId]) {
      fundSummaries[entry.fundId].entryCount += 1;
    }
    if (entry.type === MoneyEntryType.TRANSFER && entry.toFundId && fundSummaries[entry.toFundId]) {
      fundSummaries[entry.toFundId].entryCount += 1;
    }

    if (isVoided) continue;

    switch (entry.type) {
      case MoneyEntryType.OPENING: {
        if (fundSummaries[entry.fundId]) {
          fundSummaries[entry.fundId].balance += entry.amount;
        }
        break;
      }
      case MoneyEntryType.INCOME:
      case MoneyEntryType.DONATION:
      case MoneyEntryType.CHANDA: {
        if (fundSummaries[entry.fundId]) {
          fundSummaries[entry.fundId].balance += entry.amount;
          if (isThisMonth) {
            fundSummaries[entry.fundId].monthIn += entry.amount;
          }
        }
        if (isThisMonth) {
          monthIncome += entry.amount;
        }
        break;
      }
      case MoneyEntryType.EXPENSE: {
        if (fundSummaries[entry.fundId]) {
          fundSummaries[entry.fundId].balance -= entry.amount;
          if (isThisMonth) {
            fundSummaries[entry.fundId].monthOut += entry.amount;
          }
        }
        if (isThisMonth) {
          monthExpense += entry.amount;
        }
        break;
      }
      case MoneyEntryType.TRANSFER: {
        if (fundSummaries[entry.fundId]) {
          fundSummaries[entry.fundId].balance -= entry.amount;
          if (isThisMonth) {
            fundSummaries[entry.fundId].monthOut += entry.amount;
          }
        }
        if (entry.toFundId && fundSummaries[entry.toFundId]) {
          fundSummaries[entry.toFundId].balance += entry.amount;
          if (isThisMonth) {
            fundSummaries[entry.toFundId].monthIn += entry.amount;
          }
        }
        break;
      }
    }
  }

  let totalBalance = 0;
  for (const key of Object.keys(fundSummaries)) {
    totalBalance += fundSummaries[key].balance;
  }

  return {
    totalBalance,
    monthIncome,
    monthExpense,
    fundSummaries,
  };
}

export type ChandaStatus = 'paid' | 'partial' | 'due' | 'advance' | 'exempt';

export interface MemberMonthChanda {
  month: string;
  required: number;
  waived: number;
  directPaid: number;
  carryInAdvance: number;
  applied: number;
  due: number;
  advanceOut: number;
  status: ChandaStatus;
}

export interface MemberChandaLedger {
  member: MemberRecord;
  months: Record<string, MemberMonthChanda>;
  totalDue: number;
  oldestDueMonth: string | null;
  dueMonths: Array<{ month: string; due: number }>;
  paidThisYear: number;
}

function getMonthRange(start: string, end: string): string[] {
  const result: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 120) {
    result.push(cursor);
    cursor = shiftMonth(cursor, 1);
    guard += 1;
  }
  return result;
}

function getDeactivationMonth(member: MemberRecord): string | null {
  if (member.status !== MemberStatus.INACTIVE) return null;
  if (member.updatedAt && typeof member.updatedAt.toDate === 'function') {
    const d = member.updatedAt.toDate();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return getCurrentMonth();
}

/**
 * FIFO monthly subscription ledger with automatic advance carry-forward.
 * Inactive members owe no new chanda from their deactivation month onward,
 * while old dues stay visible until paid or waived by president.
 */
export function buildMemberChandaLedger(
  member: MemberRecord,
  entries: MoneyEntryRecord[],
  waivers: ChandaWaiverRecord[],
  settings: ChandaSettingsRecord | null,
  targetMonth: string = getCurrentMonth(),
): MemberChandaLedger {
  const monthlyFee = settings?.amount ?? 0;
  const currentMonth = getCurrentMonth();
  const currentYear = currentMonth.slice(0, 4);

  const memberEntries = entries.filter(
    (e) =>
      e.type === MoneyEntryType.CHANDA &&
      e.status === MoneyEntryStatus.ACTIVE &&
      e.memberId === member.id,
  );
  const memberWaivers = waivers.filter((w) => w.memberId === member.id);

  const directPaidByMonth: Record<string, number> = {};
  let earliestPaidMonth: string | null = null;
  let latestPaidMonth: string | null = null;
  let paidThisYear = 0;

  for (const e of memberEntries) {
    const m = e.chandaMonth || e.date.slice(0, 7);
    directPaidByMonth[m] = (directPaidByMonth[m] || 0) + e.amount;
    if (!earliestPaidMonth || m < earliestPaidMonth) earliestPaidMonth = m;
    if (!latestPaidMonth || m > latestPaidMonth) latestPaidMonth = m;
    if (e.date.startsWith(currentYear) || m.startsWith(currentYear)) {
      paidThisYear += e.amount;
    }
  }

  const waivedByMonth: Record<string, number> = {};
  for (const w of memberWaivers) {
    waivedByMonth[w.month] = (waivedByMonth[w.month] || 0) + w.amount;
  }

  const effectiveStart = settings?.effectiveFromMonth || currentMonth;
  const joinMonth =
    member.chandaStartMonth && /^\d{4}-\d{2}$/.test(member.chandaStartMonth)
      ? member.chandaStartMonth
      : member.joinedDate?.slice(0, 7) || effectiveStart;
  let firstMonth = joinMonth > effectiveStart ? joinMonth : effectiveStart;
  if (earliestPaidMonth && earliestPaidMonth < firstMonth) {
    firstMonth = earliestPaidMonth;
  }

  const deactivationMonth = getDeactivationMonth(member);
  const endMonthCandidates = [currentMonth, targetMonth];
  if (latestPaidMonth) endMonthCandidates.push(shiftMonth(latestPaidMonth, 1));
  const lastMonth = endMonthCandidates.sort()[endMonthCandidates.length - 1];

  const monthsList = getMonthRange(firstMonth, lastMonth);
  const months: Record<string, MemberMonthChanda> = {};
  const dueMonths: Array<{ month: string; due: number }> = [];

  let carryAdvance = 0;
  let totalDue = 0;
  let oldestDueMonth: string | null = null;

  for (const month of monthsList) {
    const isOwedByPolicy =
      monthlyFee > 0 &&
      month >= joinMonth &&
      month >= effectiveStart &&
      (!deactivationMonth || month < deactivationMonth);

    const required = isOwedByPolicy ? monthlyFee : 0;
    const waived = waivedByMonth[month] || 0;
    const netRequired = Math.max(0, required - waived);
    const directPaid = directPaidByMonth[month] || 0;
    const available = directPaid + carryAdvance;
    const applied = Math.min(available, netRequired);
    const due = Math.max(0, netRequired - applied);
    const advanceOut = Math.max(0, available - netRequired);

    let status: ChandaStatus;
    if (netRequired === 0) {
      status = available > 0 ? 'advance' : 'exempt';
    } else if (due === 0) {
      if (carryAdvance >= netRequired && directPaid === 0) {
        status = 'advance';
      } else {
        status = 'paid';
      }
    } else if (applied > 0) {
      status = 'partial';
    } else {
      status = 'due';
    }

    months[month] = {
      month,
      required: netRequired,
      waived,
      directPaid,
      carryInAdvance: carryAdvance,
      applied,
      due,
      advanceOut,
      status,
    };

    if (month <= currentMonth && due > 0) {
      totalDue += due;
      dueMonths.push({ month, due });
      if (!oldestDueMonth) oldestDueMonth = month;
    }

    carryAdvance = advanceOut;
  }

  return {
    member,
    months,
    totalDue,
    oldestDueMonth,
    dueMonths,
    paidThisYear,
  };
}

export function getChandaStatusForMonth(
  ledger: MemberChandaLedger,
  month: string,
  monthlyFee: number,
): MemberMonthChanda {
  if (ledger.months[month]) return ledger.months[month];
  return {
    month,
    required: monthlyFee,
    waived: 0,
    directPaid: 0,
    carryInAdvance: 0,
    applied: 0,
    due: monthlyFee,
    advanceOut: 0,
    status: monthlyFee > 0 ? 'due' : 'exempt',
  };
}
