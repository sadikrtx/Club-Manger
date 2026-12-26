import type { Timestamp } from 'firebase/firestore';
import type { ClubRole, MemberBloodGroup, MemberRecord, MemberStatus } from './club';

export const DEFAULT_APPLICATION_INTRO =
  'এই ক্লাবে সদস্য হিসেবে যোগ দিতে নিচের ফর্মটি পূরণ করুন। ক্লাবের কমিটি যাচাই করে আপনার সাথে যোগাযোগ করবে।';

export const CARD_APP_LIMITS = {
  INTRO_MAX: 500,
  PROFESSION_MAX: 120,
  REASON_MAX: 600,
  REJECT_REASON_MAX: 300,
  PHOTO_DATA_URL_MAX: 220000,
} as const;

export interface PublicClubInfo {
  nameEn: string;
  nameBn: string;
  hasLogo: boolean;
  logoDataUrl: string;
  applicationIntro: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface MemberCardSecretRecord {
  memberId: string;
  token: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

/** Strictly public fields ONLY — never phone, email, address, dues, notes, or chat */
export interface MemberCardVerifyRecord {
  token: string;
  memberNumber: string;
  clubNameEn: string;
  clubNameBn: string;
  hasClubLogo: boolean;
  clubLogoDataUrl: string;
  name: string;
  role: ClubRole;
  bloodGroup: MemberBloodGroup;
  status: MemberStatus;
  joinedDate: string;
  hasPhoto: boolean;
  photoDataUrl: string;
  valid: boolean;
  updatedAt?: Timestamp;
}

export enum ApplicationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export interface MemberApplicationRecord {
  id: string;
  name: string;
  mobile: string;
  mobileNormalized: string;
  email?: string;
  bloodGroup: MemberBloodGroup;
  address: string;
  profession: string;
  reason: string;
  hasPhoto: boolean;
  photoDataUrl: string;
  status: ApplicationStatus;
  reviewedBy: string;
  reviewedByName: string;
  reviewedAt?: Timestamp;
  rejectReason: string;
  createdMemberId: string;
  createdMemberNumber: string;
  requestedRole?: '' | ClubRole;
  assignedRole: '' | ClubRole;
  chandaStartMonth: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberApplicationSubmitInput {
  name: string;
  mobile: string;
  email?: string;
  bloodGroup: MemberBloodGroup;
  address: string;
  profession: string;
  reason: string;
  requestedRole?: '' | ClubRole;
  photoDataUrl: string | null;
}

export const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [ApplicationStatus.PENDING]: {
    label: 'অপেক্ষমাণ',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  [ApplicationStatus.APPROVED]: {
    label: 'অনুমোদিত',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [ApplicationStatus.REJECTED]: {
    label: 'বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};

const TOKEN_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/** Generates an unguessable 36-character crypto-random alphanumeric verify token */
export function generateVerifyToken(): string {
  const bytes = new Uint8Array(36);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return out;
}

export function buildVerifyUrl(token: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
  return `${origin}/verify/${token}`;
}

export function extractVerifyTokenFromScan(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Match /verify/<token> anywhere in URL
  const match = trimmed.match(/\/verify\/([a-zA-Z0-9]{24,80})/);
  if (match) return match[1];
  // Match raw token
  if (/^[a-zA-Z0-9]{24,80}$/.test(trimmed)) return trimmed;
  return null;
}

export interface UpcomingBirthdayItem {
  member: MemberRecord;
  daysUntil: number; // 0 = today, 1..7 = next 7 days
  nextDateLabel: string;
  isToday: boolean;
}

/** Real birthdays today and in the next 7 days only — never invents fake dates */
export function getUpcomingBirthdays(
  members: MemberRecord[],
  windowDays = 7,
): UpcomingBirthdayItem[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const results: UpcomingBirthdayItem[] = [];

  for (const m of members) {
    if (m.status !== 'active') continue;
    if (!m.dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(m.dateOfBirth)) continue;
    const [, mmStr, ddStr] = m.dateOfBirth.split('-');
    const mm = Number(mmStr) - 1;
    const dd = Number(ddStr);
    if (!Number.isFinite(mm) || !Number.isFinite(dd)) continue;

    let nextBday = new Date(today.getFullYear(), mm, dd);
    if (nextBday.getTime() < today.getTime()) {
      nextBday = new Date(today.getFullYear() + 1, mm, dd);
    }
    const daysUntil = Math.round((nextBday.getTime() - today.getTime()) / 86400000);
    if (daysUntil >= 0 && daysUntil <= windowDays) {
      const y = nextBday.getFullYear();
      const mo = String(nextBday.getMonth() + 1).padStart(2, '0');
      const da = String(nextBday.getDate()).padStart(2, '0');
      results.push({
        member: m,
        daysUntil,
        nextDateLabel: `${da}-${mo}-${y}`,
        isToday: daysUntil === 0,
      });
    }
  }

  return results.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    return a.member.name.localeCompare(b.member.name);
  });
}
