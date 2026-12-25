import type { Timestamp } from 'firebase/firestore';
import type { ClubRole } from './club';

export enum NoticeCategory {
  GENERAL = 'general',
  URGENT = 'urgent',
  MEETING = 'meeting',
  JANAZA = 'janaza',
  SPORTS = 'sports',
}

export enum AudienceScope {
  ALL = 'all',
  COMMITTEE = 'committee',
}

export enum NoticeStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum MeetingStatus {
  ACTIVE = 'active',
  CANCELLED = 'cancelled',
}

export enum RsvpChoice {
  YES = 'yes',
  NO = 'no',
}

export enum AttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
}

export enum DecisionStatus {
  PENDING = 'pending',
  DONE = 'done',
}

export const NOTICE_FIELD_LIMITS = {
  TITLE_MAX: 160,
  BODY_MAX: 3000,
  DECEASED_NAME_MAX: 120,
  JANAZA_TIME_MAX: 120,
  JANAZA_PLACE_MAX: 200,
  PHOTO_DATA_URL_MAX: 240000,
  PLACE_MAX: 200,
  AGENDA_MAX: 3000,
  CANCEL_REASON_MAX: 300,
  DECISION_TEXT_MAX: 500,
  MINUTES_MAX: 8000,
} as const;

export interface NoticeRecord {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  audience: AudienceScope;
  pinned: boolean;
  hasPhoto: boolean;
  expiryDate: string; // YYYY-MM-DD or ''
  status: NoticeStatus;
  linkedMeetingId: string;
  linkedSocialId?: string;
  linkedSocialType?: '' | 'blood_need' | 'aid_case';
  deceasedName: string;
  janazaTime: string;
  janazaPlace: string;
  authorUid: string;
  authorName: string;
  authorRole: ClubRole;
  editedBy: string;
  editedByName: string;
  editedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NoticeReadRecord {
  id: string;
  noticeId: string;
  uid: string;
  userName: string;
  userRole: ClubRole;
  audience: AudienceScope;
  readAt?: Timestamp;
}

export interface MeetingRecord {
  id: string;
  title: string;
  dateTime: string; // YYYY-MM-DDTHH:mm
  date: string; // YYYY-MM-DD
  place: string;
  agenda: string;
  audience: AudienceScope;
  status: MeetingStatus;
  cancelReason: string;
  linkedNoticeId: string;
  authorUid: string;
  authorName: string;
  authorRole: ClubRole;
  minutesText?: string;
  minutesStatus?: 'draft' | 'finalized';
  minutesUpdatedBy?: string;
  minutesUpdatedByName?: string;
  minutesUpdatedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MeetingRsvpRecord {
  id: string;
  meetingId: string;
  uid: string;
  userName: string;
  userRole: ClubRole;
  response: RsvpChoice;
  audience: AudienceScope;
  updatedAt?: Timestamp;
}

export interface MeetingAttendanceRecord {
  id: string;
  meetingId: string;
  memberId: string;
  memberName: string;
  memberNumber: string;
  status: AttendanceStatus;
  markedBy: string;
  updatedAt?: Timestamp;
}

export interface MeetingDecisionRecord {
  id: string;
  meetingId: string;
  meetingTitle: string;
  text: string;
  responsibleMemberId: string;
  responsibleMemberName: string;
  responsibleEmailLower: string;
  deadline: string; // YYYY-MM-DD or ''
  status: DecisionStatus;
  audience: AudienceScope;
  createdBy: string;
  completedBy: string;
  completedByName: string;
  completedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NoticeFormInput {
  title: string;
  body: string;
  category: NoticeCategory;
  audience: AudienceScope;
  pinned: boolean;
  expiryDate: string;
  deceasedName: string;
  janazaTime: string;
  janazaPlace: string;
  photoDataUrl: string | null;
  photoChanged: boolean;
  photoRemoved: boolean;
}

export interface MeetingFormInput {
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  place: string;
  agenda: string;
  audience: AudienceScope;
}

export interface CategoryMeta {
  label: string;
  badgeBg: string;
  badgeText: string;
  chipActiveBg: string;
  chipActiveText: string;
  dotBg: string;
}

export const NOTICE_CATEGORY_META: Record<NoticeCategory, CategoryMeta> = {
  [NoticeCategory.GENERAL]: {
    label: 'সাধারণ',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
    chipActiveBg: 'bg-sky-600',
    chipActiveText: 'text-white',
    dotBg: 'bg-sky-500',
  },
  [NoticeCategory.URGENT]: {
    label: 'জরুরি',
    badgeBg: 'bg-red-100',
    badgeText: 'text-red-800',
    chipActiveBg: 'bg-red-600',
    chipActiveText: 'text-white',
    dotBg: 'bg-red-500',
  },
  [NoticeCategory.MEETING]: {
    label: 'সভা',
    badgeBg: 'bg-violet-100',
    badgeText: 'text-violet-800',
    chipActiveBg: 'bg-violet-600',
    chipActiveText: 'text-white',
    dotBg: 'bg-violet-500',
  },
  [NoticeCategory.JANAZA]: {
    label: 'মৃত্যু/জানাজা',
    badgeBg: 'bg-slate-200',
    badgeText: 'text-slate-800',
    chipActiveBg: 'bg-slate-700',
    chipActiveText: 'text-white',
    dotBg: 'bg-slate-600',
  },
  [NoticeCategory.SPORTS]: {
    label: 'খেলা',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
    chipActiveBg: 'bg-orange-600',
    chipActiveText: 'text-white',
    dotBg: 'bg-orange-500',
  },
};

export const NOTICE_CATEGORY_LIST: NoticeCategory[] = [
  NoticeCategory.GENERAL,
  NoticeCategory.URGENT,
  NoticeCategory.MEETING,
  NoticeCategory.JANAZA,
  NoticeCategory.SPORTS,
];

export const AUDIENCE_LABEL: Record<AudienceScope, string> = {
  [AudienceScope.ALL]: 'সবার জন্য',
  [AudienceScope.COMMITTEE]: 'শুধু কমিটি',
};

export type MeetingPhase = 'upcoming' | 'today' | 'past' | 'cancelled';

export const MEETING_PHASE_META: Record<
  MeetingPhase,
  { label: string; badgeBg: string; badgeText: string }
> = {
  upcoming: {
    label: 'আসন্ন',
    badgeBg: 'bg-violet-100',
    badgeText: 'text-violet-800',
  },
  today: {
    label: 'আজ',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  past: {
    label: 'সম্পন্ন',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  cancelled: {
    label: 'বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};
