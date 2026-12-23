import type { Timestamp } from 'firebase/firestore';
import { formatTimeBnEn } from './datetime';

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

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function dateKeyFromDate(dt: Date): string {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export function dateFromTimestamp(ts?: Timestamp | null, fallbackMs?: number): Date {
  if (ts && typeof ts.toDate === 'function') {
    return ts.toDate();
  }
  return new Date(fallbackMs ?? Date.now());
}

/**
 * Formats chat date separator pill: "আজ", "গতকাল", or "19 ডিসেম্বর 2026"
 */
export function formatChatDateLabel(dt: Date): string {
  const now = new Date();
  const todayKey = dateKeyFromDate(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = dateKeyFromDate(yesterday);
  const targetKey = dateKeyFromDate(dt);

  if (targetKey === todayKey) return 'আজ';
  if (targetKey === yesterdayKey) return 'গতকাল';
  return `${dt.getDate()} ${BANGLA_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

/**
 * Formats chat message time in Bangla period with English digits.
 */
export function formatChatTime(ts?: Timestamp | null, fallbackMs?: number): string {
  const dt = dateFromTimestamp(ts, fallbackMs);
  return formatTimeBnEn(dt.getHours(), dt.getMinutes());
}

/**
 * Formats compact room-list timestamp: time if today, "গতকাল" if yesterday, else short date.
 */
export function formatRoomPreviewTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const dt = ts.toDate();
  const now = new Date();
  const todayKey = dateKeyFromDate(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const targetKey = dateKeyFromDate(dt);

  if (targetKey === todayKey) {
    return formatTimeBnEn(dt.getHours(), dt.getMinutes());
  }
  if (targetKey === dateKeyFromDate(yesterday)) {
    return 'গতকাল';
  }
  return `${dt.getDate()} ${BANGLA_MONTHS[dt.getMonth()]}`;
}

export function firstLinePreview(text: string, maxLen = 80): string {
  const first = (text || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
  if (first.length <= maxLen) return first;
  return `${first.slice(0, maxLen - 1)}…`;
}
