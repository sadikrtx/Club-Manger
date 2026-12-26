import type { Timestamp } from 'firebase/firestore';
import {
  AudienceScope,
  DecisionStatus,
  MeetingStatus,
  NOTICE_CATEGORY_META,
  NoticeCategory,
  type MeetingDecisionRecord,
  type MeetingPhase,
  type MeetingRecord,
  type NoticeRecord,
} from '../types/noticeMeeting';

import {
  BANGLA_MONTHS,
  BANGLA_WEEKDAYS,
  formatDateUnified,
  formatJsDateUnified,
  toBanglaDigits,
} from './format';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayLocalDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getCurrentLocalTime(): string {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

/**
 * Returns a sensible default future local date+time string (YYYY-MM-DDTHH:mm).
 * Defaults to tomorrow 16:00 (afternoon), or later today if before 13:00.
 */
export function getDefaultFutureDateTime(defaultHour = 16): {
  date: string;
  time: string;
  dateTime: string;
} {
  const d = new Date();
  if (d.getHours() >= defaultHour - 2) {
    d.setDate(d.getDate() + 1);
  }
  const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const time = `${pad2(defaultHour)}:00`;
  return { date, time, dateTime: `${date}T${time}` };
}

/**
 * Returns true if the given YYYY-MM-DD or YYYY-MM-DDTHH:mm string is in the past.
 */
export function isPastDateOrTime(dateStr: string, timeStr?: string): boolean {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const hhmm = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '23:59';
  const target = new Date(`${dateStr}T${hhmm}:00`);
  if (Number.isNaN(target.getTime())) return false;
  return target.getTime() < Date.now() - 60_000;
}

/**
 * Formats 24h HH:mm into Bangla time period with Bangla digits.
 * Example: 16:00 -> "বিকাল ৪:০০", 09:30 -> "সকাল ৯:৩০"
 */
export function formatTimeBnEn(hh: number, mm: number): string {
  let period = 'রাত';
  if (hh >= 5 && hh < 12) period = 'সকাল';
  else if (hh >= 12 && hh < 15) period = 'দুপুর';
  else if (hh >= 15 && hh < 18) period = 'বিকাল';
  else if (hh >= 18 && hh < 20) period = 'সন্ধ্যা';

  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${period} ${toBanglaDigits(hour12)}:${toBanglaDigits(pad2(mm))}`;
}

/**
 * Formats YYYY-MM-DD as "১৯ ডিসেম্বর ২০২৬"
 */
export function formatDateShortBnEn(dateStr: string): string {
  return formatDateUnified(dateStr);
}

/**
 * Formats YYYY-MM-DDTHH:mm as "শুক্রবার, ১৯ ডিসেম্বর ২০২৬, বিকাল ৪:০০"
 */
export function formatMeetingDateTimeBnEn(dateTimeStr: string): string {
  if (!dateTimeStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(dateTimeStr.trim());
  if (!match) return dateTimeStr;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hh = Number(match[4]);
  const mm = Number(match[5]);
  if (monthIdx < 0 || monthIdx > 11) return dateTimeStr;

  const dt = new Date(year, monthIdx, day, hh, mm);
  const weekday = BANGLA_WEEKDAYS[dt.getDay()];
  return `${weekday}, ${toBanglaDigits(pad2(day))} ${BANGLA_MONTHS[monthIdx]} ${toBanglaDigits(year)}, ${formatTimeBnEn(hh, mm)}`;
}

/**
 * Formats Firestore Timestamp as "শুক্রবার, 19 ডিসেম্বর 2026, বিকাল 4:00"
 */
export function formatTimestampBnEn(ts?: Timestamp | null): string {
  if (!ts) return '';
  try {
    const dt = ts.toDate();
    const weekday = BANGLA_WEEKDAYS[dt.getDay()];
    return `${weekday}, ${formatJsDateUnified(dt)}, ${formatTimeBnEn(dt.getHours(), dt.getMinutes())}`;
  } catch {
    return '';
  }
}

export function parseLocalDateTimeMs(dateTimeStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(dateTimeStr.trim());
  if (!match) return 0;
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  ).getTime();
}

export function isNoticeExpired(notice: Pick<NoticeRecord, 'expiryDate'>): boolean {
  if (!notice.expiryDate) return false;
  return notice.expiryDate < getTodayLocalDate();
}

export function isMeetingStarted(meeting: Pick<MeetingRecord, 'dateTime'>): boolean {
  const ms = parseLocalDateTimeMs(meeting.dateTime);
  if (!ms) return false;
  return Date.now() >= ms;
}

export function getMeetingPhase(
  meeting: Pick<MeetingRecord, 'status' | 'date' | 'dateTime'>,
): MeetingPhase {
  if (meeting.status === MeetingStatus.CANCELLED) return 'cancelled';
  const today = getTodayLocalDate();
  if (meeting.date === today) return 'today';
  if (meeting.date < today) return 'past';
  return 'upcoming';
}

export function isDecisionOverdue(
  decision: Pick<MeetingDecisionRecord, 'status' | 'deadline'>,
): boolean {
  if (decision.status === DecisionStatus.DONE) return false;
  if (!decision.deadline) return false;
  return decision.deadline < getTodayLocalDate();
}

export function buildMeetingNoticeBody(input: {
  dateTime: string;
  place: string;
  agenda: string;
  audience: AudienceScope;
  cancelReason?: string;
}): string {
  const lines: string[] = [];
  if (input.cancelReason) {
    lines.push('এই সভাটি বাতিল করা হয়েছে।');
    lines.push(`কারণ: ${input.cancelReason}`);
    lines.push('');
  }
  lines.push(`তারিখ ও সময়: ${formatMeetingDateTimeBnEn(input.dateTime)}`);
  lines.push(`স্থান: ${input.place}`);
  lines.push(
    `অংশগ্রহণকারী: ${input.audience === AudienceScope.COMMITTEE ? 'শুধু কমিটি সদস্যবৃন্দ' : 'সকল সদস্যবৃন্দ'}`,
  );
  if (input.agenda.trim()) {
    lines.push('');
    lines.push('আলোচ্য বিষয়:');
    lines.push(input.agenda.trim());
  }
  return lines.join('\n').slice(0, 3000);
}

export function buildNoticeShareText(
  notice: NoticeRecord,
  clubNameEn = 'Club Manager',
  clubNameBn = '',
): string {
  const catLabel = NOTICE_CATEGORY_META[notice.category]?.label || 'সাধারণ';
  const lines: string[] = [
    ...(clubNameBn.trim() ? [clubNameBn.trim()] : []),
    ...(clubNameEn.trim() ? [clubNameEn.trim()] : []),
    '',
    `[${catLabel}] ${notice.title}`,
  ];

  if (notice.category === NoticeCategory.JANAZA) {
    if (notice.deceasedName.trim()) {
      lines.push(`মৃত ব্যক্তির নাম: ${notice.deceasedName.trim()}`);
    }
    if (notice.janazaTime.trim()) {
      lines.push(`জানাজার সময়: ${notice.janazaTime.trim()}`);
    }
    if (notice.janazaPlace.trim()) {
      lines.push(`জানাজার স্থান: ${notice.janazaPlace.trim()}`);
    }
  }

  lines.push('');
  lines.push(notice.body);

  if (notice.expiryDate) {
    lines.push('');
    lines.push(`মেয়াদ: ${formatDateShortBnEn(notice.expiryDate)}`);
  }

  const published = formatTimestampBnEn(notice.createdAt);
  lines.push('');
  lines.push(`প্রকাশক: ${notice.authorName}${published ? ` · ${published}` : ''}`);
  return lines.join('\n');
}

export function splitDateTime(dateTimeStr: string): { date: string; time: string } {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec((dateTimeStr || '').trim());
  if (!match) return { date: getTodayLocalDate(), time: '16:00' };
  return { date: match[1], time: match[2] };
}
