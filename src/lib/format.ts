const EN_TO_BN_DIGIT: Record<string, string> = {
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
};

const BN_TO_EN_DIGIT: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export const BANGLA_MONTHS = [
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
] as const;

export const BANGLA_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
] as const;

/**
 * Converts ASCII digits to Bangla digits (for UI labels, counts, stats).
 */
export function toBanglaDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (ch) => EN_TO_BN_DIGIT[ch] ?? ch);
}

/**
 * Converts Bangla digits to ASCII digits (for money, phone, member numbers, inputs).
 */
export function toEnglishDigits(input: string | number): string {
  return String(input).replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGIT[ch] ?? ch);
}

/**
 * Formats integer UI stats/counts in Bangla digits (e.g., 12 -> "১২").
 */
export function formatCountBn(n: number): string {
  const safe = Number.isFinite(n) ? Math.round(n) : 0;
  return toBanglaDigits(safe);
}

/**
 * Formats money amounts strictly in English digits with ৳ symbol (e.g., "৳ 1,500").
 */
export function formatMoneyEn(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-৳ ${formatted}` : `৳ ${formatted}`;
}

/**
 * Unified date formatter: DD Bangla-Month YYYY in Bangla digits (e.g. "২৪ ডিসেম্বর ২০২৬").
 * Accepts ISO YYYY-MM-DD or full ISO string starting with YYYY-MM-DD.
 */
export function formatDateUnified(isoDate: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = toBanglaDigits(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = toBanglaDigits(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${BANGLA_MONTHS[monthIdx]} ${year}`;
}

/**
 * Formats YYYY-MM month label with full Bangla month name & digits (e.g. "ডিসেম্বর ২০২৬").
 */
export function formatMonthUnified(month: string): string {
  if (!month || !/^\d{4}-\d{2}$/.test(month.trim())) return month;
  const [year, mStr] = month.trim().split('-');
  const idx = Number(mStr) - 1;
  if (idx < 0 || idx > 11) return month;
  return `${BANGLA_MONTHS[idx]} ${toBanglaDigits(year)}`;
}

/**
 * Formats a Date object as "২৪ ডিসেম্বর ২০২৬".
 */
export function formatJsDateUnified(dt: Date): string {
  const day = toBanglaDigits(String(dt.getDate()).padStart(2, '0'));
  const month = BANGLA_MONTHS[dt.getMonth()] ?? '';
  return `${day} ${month} ${toBanglaDigits(dt.getFullYear())}`;
}
