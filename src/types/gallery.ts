import type { Timestamp } from 'firebase/firestore';

export enum AlbumVisibility {
  ALL = 'all',
  COMMITTEE = 'committee',
}

export enum AlbumLinkedType {
  NONE = '',
  EVENT = 'event',
  MATCH = 'match',
  TOURNAMENT = 'tournament',
  SOCIAL = 'social',
}

export enum GalleryPhotoStatus {
  APPROVED = 'approved',
  PENDING = 'pending',
  TRASH = 'trash',
}

export enum AwardRecipientType {
  MEMBER = 'member',
  CLUB = 'club',
  TEAM = 'team',
}

export enum LostFoundKind {
  LOST = 'lost',
  FOUND = 'found',
}

export enum LostFoundStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export enum ComplaintCategory {
  SPORTS = 'sports',
  FINANCE = 'finance',
  BEHAVIOR = 'behavior',
  FACILITY = 'facility',
  OTHER = 'other',
}

export enum ComplaintStatus {
  NEW = 'new',
  SEEN = 'seen',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export const GALLERY_LIMITS = {
  ALBUM_NAME_MAX: 100,
  ALBUM_DESC_MAX: 400,
  CAPTION_MAX: 200,
  THUMB_DATA_URL_MAX: 45000,
  FULL_DATA_URL_MAX: 240000,
  HISTORY_TITLE_MAX: 140,
  HISTORY_DETAILS_MAX: 1500,
  AWARD_TITLE_MAX: 140,
  AWARD_SOURCE_MAX: 140,
  AWARD_NOTE_MAX: 400,
  LF_ITEM_MAX: 120,
  LF_DESC_MAX: 800,
  LF_PLACE_MAX: 200,
  LF_PHONE_MAX: 30,
  LF_NOTE_MAX: 300,
  COMPLAINT_SUBJECT_MAX: 140,
  COMPLAINT_DETAILS_MAX: 2000,
  COMPLAINT_NOTE_MAX: 400,
  COMPLAINT_REPLY_MAX: 800,
  TRASH_RETENTION_DAYS: 30,
  LF_ARCHIVE_DAYS: 30,
} as const;

export interface GalleryAlbumRecord {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  description: string;
  visibility: AlbumVisibility;
  linkedType: AlbumLinkedType;
  linkedId: string;
  linkedTitle: string;
  coverPhotoId: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Light metadata + small thumbnail so mobile grids load fast. */
export interface GalleryPhotoRecord {
  id: string;
  albumId: string;
  albumVisibility: AlbumVisibility;
  caption: string;
  thumbDataUrl: string;
  status: GalleryPhotoStatus;
  uploadedBy: string;
  uploadedByName: string;
  approvedBy: string;
  approvedByName: string;
  deletedBy: string;
  deletedByName: string;
  deletedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Full-resolution compressed image loaded on demand in viewer. */
export interface GalleryPhotoFullRecord {
  id: string;
  photoId: string;
  albumId: string;
  albumVisibility: AlbumVisibility;
  status: GalleryPhotoStatus;
  uploadedBy: string;
  imageDataUrl: string;
}

/** Unified display photo (native gallery photo OR linked event/social/match photo). */
export interface DisplayGalleryPhoto {
  id: string;
  source: 'gallery' | 'event' | 'social' | 'match';
  sourceLabel: string;
  albumId: string;
  thumbDataUrl: string;
  fullDataUrl?: string;
  caption: string;
  dateLabel: string;
  uploaderName: string;
  uploadedBy: string;
  status: GalleryPhotoStatus;
  createdAtMs: number;
}

export interface ClubHistoryEntryRecord {
  id: string;
  date: string; // YYYY-MM-DD
  year: string; // YYYY
  title: string;
  details: string;
  photoDataUrl: string;
  galleryPhotoId: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClubAwardRecord {
  id: string;
  title: string;
  recipientType: AwardRecipientType;
  recipientMemberId: string;
  recipientName: string;
  awardedDate: string; // YYYY-MM-DD
  sourceLabel: string;
  photoDataUrl: string;
  linkedTournamentId: string;
  linkedTournamentAwardKey: string;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LostFoundPostRecord {
  id: string;
  kind: LostFoundKind;
  itemName: string;
  description: string;
  photoDataUrl: string;
  whereWhen: string;
  contactPhone: string;
  status: LostFoundStatus;
  resolveNote: string;
  resolvedAt?: Timestamp;
  linkedNoticeId: string;
  authorUid: string;
  authorName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ComplaintReplyItem {
  id: string;
  from: 'committee' | 'member';
  authorLabel: string;
  text: string;
  createdAtIso: string;
}

export interface ComplaintRecord {
  id: string;
  subject: string;
  details: string;
  category: ComplaintCategory;
  anonymous: boolean;
  authorUid: string; // '' when anonymous === true!
  authorName: string; // 'গোপন সদস্য' when anonymous === true!
  status: ComplaintStatus;
  committeeNote: string;
  replies: ComplaintReplyItem[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Strictly readable ONLY by the complainant (never by committee/admins!). */
export interface ComplaintOwnerRecord {
  id: string;
  complaintId: string;
  ownerUid: string;
}

export const COMPLAINT_CATEGORY_META: Record<
  ComplaintCategory,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [ComplaintCategory.SPORTS]: {
    label: 'খেলা',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
  },
  [ComplaintCategory.FINANCE]: {
    label: 'হিসাব',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [ComplaintCategory.BEHAVIOR]: {
    label: 'আচরণ',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [ComplaintCategory.FACILITY]: {
    label: 'সুবিধা',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  [ComplaintCategory.OTHER]: {
    label: 'অন্যান্য',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
  },
};

export const COMPLAINT_STATUS_META: Record<
  ComplaintStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [ComplaintStatus.NEW]: {
    label: 'নতুন',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  [ComplaintStatus.SEEN]: {
    label: 'দেখা হয়েছে',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  [ComplaintStatus.RESOLVED]: {
    label: 'সমাধান হয়েছে',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [ComplaintStatus.CLOSED]: {
    label: 'বন্ধ',
    badgeBg: 'bg-slate-200',
    badgeText: 'text-slate-700',
  },
};

export const LOST_FOUND_STATUS_META: Record<
  LostFoundStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [LostFoundStatus.OPEN]: {
    label: 'খোলা',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  [LostFoundStatus.RESOLVED]: {
    label: 'মিলেছে/ফেরত হয়েছে',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [LostFoundStatus.CLOSED]: {
    label: 'বন্ধ',
    badgeBg: 'bg-slate-200',
    badgeText: 'text-slate-700',
  },
};

export const LINKED_ALBUM_TYPE_LABEL: Record<AlbumLinkedType, string> = {
  [AlbumLinkedType.NONE]: 'কোনোটি নয়',
  [AlbumLinkedType.EVENT]: 'অনুষ্ঠান',
  [AlbumLinkedType.MATCH]: 'ম্যাচ',
  [AlbumLinkedType.TOURNAMENT]: 'টুর্নামেন্ট',
  [AlbumLinkedType.SOCIAL]: 'সামাজিক কাজ',
};

export function isLostFoundArchived(post: LostFoundPostRecord): boolean {
  if (post.status !== LostFoundStatus.RESOLVED && post.status !== LostFoundStatus.CLOSED) {
    return false;
  }
  const ts = post.resolvedAt?.toMillis() || post.updatedAt?.toMillis() || 0;
  if (!ts) return false;
  return Date.now() - ts >= GALLERY_LIMITS.LF_ARCHIVE_DAYS * 86400000;
}

export function isTrashPhotoExpired(photo: GalleryPhotoRecord): boolean {
  if (photo.status !== GalleryPhotoStatus.TRASH) return false;
  const ts = photo.deletedAt?.toMillis() || photo.updatedAt?.toMillis() || 0;
  if (!ts) return false;
  return Date.now() - ts >= GALLERY_LIMITS.TRASH_RETENTION_DAYS * 86400000;
}

export function daysLeftInTrash(photo: GalleryPhotoRecord): number {
  const ts = photo.deletedAt?.toMillis() || photo.updatedAt?.toMillis() || Date.now();
  const elapsed = (Date.now() - ts) / 86400000;
  return Math.max(0, Math.ceil(GALLERY_LIMITS.TRASH_RETENTION_DAYS - elapsed));
}

export function buildClubSummaryCopyText(input: {
  nameEn: string;
  nameBn: string;
  foundedDate: string;
  address: string;
  committeeLines: string[];
  totalMembers: number;
  matchesWon: number;
  tournamentsWon: number;
  socialCount: number;
  awardsCount: number;
}): string {
  const lines = [
    input.nameEn,
    input.nameBn,
    '',
  ];
  if (input.foundedDate) lines.push(`প্রতিষ্ঠার তারিখ: ${input.foundedDate}`);
  if (input.address) lines.push(`ঠিকানা: ${input.address}`);
  lines.push('');
  lines.push('ক্লাবের পরিসংখ্যান:');
  lines.push(`• মোট সক্রিয় সদস্য: ${input.totalMembers} জন`);
  lines.push(`• মোট জয়ী ম্যাচ: ${input.matchesWon}টি`);
  lines.push(`• চ্যাম্পিয়ন টুর্নামেন্ট: ${input.tournamentsWon}টি`);
  lines.push(`• সামাজিক কার্যক্রম: ${input.socialCount}টি`);
  lines.push(`• মোট পুরস্কার ও সম্মাননা: ${input.awardsCount}টি`);
  if (input.committeeLines.length > 0) {
    lines.push('');
    lines.push('বর্তমান কমিটি:');
    for (const line of input.committeeLines) {
      lines.push(`• ${line}`);
    }
  }
  return lines.join('\n');
}
