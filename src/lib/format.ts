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

/**
 * Returns local calendar date as YYYY-MM-DD (avoids UTC shift bug in BD UTC+6).
 */
export function getLocalTodayIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats money amounts strictly in Bangla digits with ৳ symbol (e.g., "৳১,৫০০").
 */
export function formatMoneyBn(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-৳${toBanglaDigits(formatted)}` : `৳${toBanglaDigits(formatted)}`;
}

/**
 * Formats money compactly in Bangla digits (e.g., "৳১.২ হা", "৳২.৫ লক্ষ", "৳১.১ কোটি").
 */
export function formatCompactMoneyBn(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const trim = (v: number) => toBanglaDigits(v.toFixed(v >= 100 ? 0 : 1).replace(/\.0$/, ''));
  if (abs >= 10_000_000) return `${sign}৳${trim(abs / 10_000_000)} কোটি`;
  if (abs >= 100_000) return `${sign}৳${trim(abs / 100_000)} লক্ষ`;
  if (abs >= 1_000) return `${sign}৳${trim(abs / 1_000)} হা`;
  return `${sign}৳${toBanglaDigits(Math.round(abs))}`;
}

/**
 * Formats a percentage in Bangla digits (e.g., "৭৫%").
 */
export function formatPercentBn(value: number, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  const str = decimals > 0 ? safe.toFixed(decimals).replace(/\.0$/, '') : String(Math.round(safe));
  return `${toBanglaDigits(str)}%`;
}

/**
 * Formats plan member limit cleanly in Bangla with proper spacing.
 * Values >= 99999 are displayed as "আনলিমিটেড".
 */
export function formatMemberLimitBn(limit: number | null | undefined, includeSuffix = true): string {
  const n = Number(limit ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 'সদস্য সীমা নির্ধারিত নয়';
  if (n >= 99999) return includeSuffix ? 'আনলিমিটেড সদস্য' : 'আনলিমিটেড';
  return includeSuffix
    ? `সর্বোচ্চ ${toBanglaDigits(Math.round(n))} জন সদস্য`
    : `সর্বোচ্চ ${toBanglaDigits(Math.round(n))} জন`;
}

const PLAN_NAME_BN_MAP: Record<string, string> = {
  starter: 'স্টার্টার',
  standard: 'স্ট্যান্ডার্ড',
  vip: 'ভিআইপি',
  pro: 'প্রো',
  basic: 'বেসিক',
  free: 'ফ্রি',
  trial: 'ট্রায়াল',
  enterprise: 'এন্টারপ্রাইজ',
  premium: 'প্রিমিয়াম',
  'lifetime free (owner)': 'আজীবন ফ্রি (মালিক)',
};

/**
 * Localizes English plan names/IDs to clean Bangla labels.
 */
export function getPlanNameBn(nameOrId?: string | null): string {
  if (!nameOrId) return 'স্ট্যান্ডার্ড';
  const raw = nameOrId.trim();
  const key = raw.toLowerCase();
  if (PLAN_NAME_BN_MAP[key]) return PLAN_NAME_BN_MAP[key];
  return raw;
}

/**
 * Formats phone numbers cleanly in Bangla digits with em-dash fallback.
 */
export function formatPhoneBn(phone?: string | null): string {
  const clean = (phone || '').trim();
  return clean ? toBanglaDigits(clean) : '—';
}

/**
 * Formats short Bangla month + year (e.g. "ডিসে ২০২৬") or short month for chart ticks.
 */
export function formatMonthShortBn(monthIdx: number): string {
  const names = [
    'জানু',
    'ফেব্রু',
    'মার্চ',
    'এপ্রি',
    'মে',
    'জুন',
    'জুলা',
    'আগস্ট',
    'সেপ্টে',
    'অক্টো',
    'নভে',
    'ডিসে',
  ];
  return names[monthIdx] ?? '';
}

/**
 * Masks an email address for privacy in UI banners and settings (e.g., "ab***@gmail.com").
 */
export function maskEmail(email?: string | null): string {
  if (!email) return '';
  const parts = email.trim().split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export type AppLang = 'bn' | 'en';

/**
 * Formats any numeric or digit string strictly by active UI language ('bn' -> Bangla digits, 'en' -> ASCII digits).
 */
export function formatDigits(input: string | number, lang: AppLang = 'bn'): string {
  return lang === 'en' ? toEnglishDigits(input) : toBanglaDigits(input);
}

/**
 * Formats integer counts by active UI language.
 */
export function formatCount(n: number, lang: AppLang = 'bn'): string {
  const safe = Number.isFinite(n) ? Math.round(n) : 0;
  return formatDigits(safe, lang);
}

/**
 * Formats currency amount by active UI language using the single unified formatter.
 */
export function formatMoney(amount: number, lang: AppLang = 'bn'): string {
  return lang === 'en' ? formatMoneyEn(amount) : formatMoneyBn(amount);
}

/**
 * Formats percentage by active UI language.
 */
export function formatPercent(value: number, lang: AppLang = 'bn', decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  const str = decimals > 0 ? safe.toFixed(decimals).replace(/\.0$/, '') : String(Math.round(safe));
  return `${formatDigits(str, lang)}%`;
}

const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/**
 * Formats a Date object as date + time strictly matching active UI language (e.g. "২৬ ডিসেম্বর ২০২৬, ০৩:১৫").
 */
export function formatDateTimeUnified(dt: Date, lang: AppLang = 'bn'): string {
  if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  if (lang === 'en') {
    const day = String(dt.getDate()).padStart(2, '0');
    return `${day} ${EN_MONTHS_SHORT[dt.getMonth()] ?? ''} ${dt.getFullYear()}, ${hh}:${mm}`;
  }
  return `${formatJsDateUnified(dt)}, ${toBanglaDigits(`${hh}:${mm}`)}`;
}
