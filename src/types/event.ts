import type { Timestamp } from 'firebase/firestore';
import type { ClubRole } from './club';
import { getTodayLocalDate, parseLocalDateTimeMs } from '../lib/datetime';

export enum EventType {
  SPORTS = 'sports',
  CULTURAL = 'cultural',
  SOCIAL = 'social',
  RELIGIOUS = 'religious',
  EDUCATIONAL = 'educational',
  OTHER = 'other',
}

export enum EventStatus {
  UPCOMING = 'upcoming',
  ONGOING = 'ongoing',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum VolunteerStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
}

export enum EventAttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
}

export interface EventTypeMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const EVENT_TYPE_META: Record<EventType, EventTypeMeta> = {
  [EventType.SPORTS]: {
    label: 'খেলাধুলা',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  [EventType.CULTURAL]: {
    label: 'সাংস্কৃতিক',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  [EventType.SOCIAL]: {
    label: 'সামাজিক',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotClass: 'bg-teal-500',
  },
  [EventType.RELIGIOUS]: {
    label: 'ধর্মীয়',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  [EventType.EDUCATIONAL]: {
    label: 'শিক্ষামূলক',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  [EventType.OTHER]: {
    label: 'অন্যান্য',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
  },
};

export interface EventStatusMeta {
  label: string;
  badgeClass: string;
}

export const EVENT_STATUS_META: Record<EventStatus, EventStatusMeta> = {
  [EventStatus.UPCOMING]: {
    label: 'আসন্ন',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  [EventStatus.ONGOING]: {
    label: 'চলমান',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  [EventStatus.COMPLETED]: {
    label: 'সম্পন্ন',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  [EventStatus.CANCELLED]: {
    label: 'বাতিল',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
};

export const EVENT_INCOME_CATEGORIES = [
  'অনুদান',
  'টিকিট/অংশগ্রহণ ফি',
  'স্পনসর',
  'অন্যান্য আয়',
] as const;

export const EVENT_EXPENSE_CATEGORIES = [
  'খাবার',
  'সাজসজ্জা',
  'পুরস্কার',
  'যাতায়াত',
  'মাইক/সাউন্ড',
  'অন্যান্য খরচ',
] as const;

export const EVENT_LIMITS = {
  nameMax: 160,
  placeMax: 200,
  detailsMax: 3000,
  cancelReasonMax: 300,
  captionMax: 200,
  coverMaxChars: 240000,
  photoMaxChars: 240000,
  maxBudget: 100000000,
  maxGuests: 100000,
};

export interface EventRecord {
  id: string;
  name: string;
  type: EventType;
  dateTime: string; // YYYY-MM-DDTHH:mm
  date: string; // YYYY-MM-DD
  place: string;
  details: string;
  hasCover: boolean;
  budget: number;
  fundId: string;
  status: EventStatus;
  manualStatus: boolean;
  cancelReason: string;
  inChargeMemberId: string;
  inChargeName: string;
  inChargeEmailLower: string;
  guestCount: number;
  linkedNoticeId: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface EventCoverRecord {
  eventId: string;
  dataUrl: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface EventVolunteerRecord {
  id: string;
  eventId: string;
  uid: string;
  userName: string;
  userRole: ClubRole;
  mobile: string;
  status: VolunteerStatus;
  confirmedBy: string;
  confirmedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface EventAttendanceRecord {
  id: string;
  eventId: string;
  memberId: string;
  memberName: string;
  memberNumber: string;
  status: EventAttendanceStatus;
  markedBy: string;
  updatedAt?: Timestamp | null;
}

export interface EventPhotoRecord {
  id: string;
  eventId: string;
  dataUrl: string;
  caption: string;
  uploadedBy: string;
  uploadedByName: string;
  createdAt?: Timestamp | null;
}

export interface EventFormInput {
  name: string;
  type: EventType;
  dateTime: string;
  place: string;
  details: string;
  budget: number;
  fundId: string;
  inChargeMemberId: string;
  status?: EventStatus;
  manualStatus?: boolean;
  postNotice: boolean;
  coverDataUrl?: string | null;
  removeCover?: boolean;
}

export type EventsSegment = 'upcoming' | 'completed' | 'all';

export function getEffectiveEventStatus(
  event: Pick<EventRecord, 'status' | 'manualStatus' | 'date'>,
): EventStatus {
  if (event.status === EventStatus.CANCELLED) return EventStatus.CANCELLED;
  if (event.status === EventStatus.COMPLETED) return EventStatus.COMPLETED;
  if (event.manualStatus) return event.status;
  const today = getTodayLocalDate();
  if (event.date > today) return EventStatus.UPCOMING;
  if (event.date === today) return EventStatus.ONGOING;
  return EventStatus.COMPLETED;
}

export function isEventStarted(event: Pick<EventRecord, 'dateTime' | 'status'>): boolean {
  if (event.status === EventStatus.CANCELLED || event.status === EventStatus.COMPLETED) {
    return true;
  }
  const ms = parseLocalDateTimeMs(event.dateTime);
  if (!ms) return false;
  return Date.now() >= ms;
}

export function getBudgetBarTone(usedPct: number): {
  barClass: string;
  textClass: string;
  label: string;
} {
  if (usedPct > 100) {
    return {
      barClass: 'bg-red-500',
      textClass: 'text-red-700',
      label: 'বাজেট অতিক্রম',
    };
  }
  if (usedPct >= 80) {
    return {
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
      label: 'বাজেটের কাছাকাছি',
    };
  }
  return {
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-700',
    label: 'বাজেটের মধ্যে',
  };
}
