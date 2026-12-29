import { type MemberBloodGroup, MEMBER_BLOOD_GROUPS } from '../types/club';
import { formatDateUnified } from './format';

const BANGLA_DIGITS: Record<string, string> = {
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

export function toEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BANGLA_DIGITS[ch] ?? ch);
}

/**
 * Normalizes a mobile number to digits-only for reliable duplicate matching and search.
 * Handles spaces, hyphens, Bangla digits, and Bangladesh +880/880 prefix.
 */
export function normalizeMobile(mobile: string): string {
  const digits = toEnglishDigits(mobile).replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return '0' + digits.slice(3);
  }
  return digits;
}

/**
 * Strict Bangladesh mobile number validation (11 digits starting with 013-019).
 */
export function isValidBdMobile(mobile: string): boolean {
  const norm = normalizeMobile(mobile);
  return /^01[3-9]\d{8}$/.test(norm);
}

export function formatMemberNumber(seq: number, prefix = 'BGSC'): string {
  const clean = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'BGSC';
  return `${clean}-${String(seq).padStart(3, '0')}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}


/**
 * Formats YYYY-MM-DD in unified DD Bangla-month YYYY format (e.g. 24 ডিসেম্বর 2026).
 */
export function formatDateEn(isoDate: string): string {
  return formatDateUnified(isoDate);
}

export function isJoinedThisMonth(joinedDate: string): boolean {
  if (!joinedDate || !/^\d{4}-\d{2}-\d{2}$/.test(joinedDate)) return false;
  const now = new Date();
  const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return joinedDate.startsWith(prefix);
}

export function isBirthdayToday(dateOfBirth: string): boolean {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return false;
  const now = new Date();
  const mmdd = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return dateOfBirth.slice(5, 10) === mmdd;
}

export function getBloodGroupLabel(bg: MemberBloodGroup | undefined): string {
  if (!bg) return 'জানা নেই';
  return MEMBER_BLOOD_GROUPS.find((item) => item.value === bg)?.label ?? 'জানা নেই';
}
