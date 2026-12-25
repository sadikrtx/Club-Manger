import type { Timestamp } from 'firebase/firestore';
import { formatMoney } from '../lib/finance';

export const SOCIAL_BLOOD_GROUPS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;

export type SocialBloodGroup = (typeof SOCIAL_BLOOD_GROUPS)[number];

export const BLOOD_DONATION_GAP_DAYS = 90;

export enum BloodNeedStatus {
  ACTIVE = 'active',
  FULFILLED = 'fulfilled',
  ARCHIVED = 'archived',
}

export enum AidCaseType {
  MEDICAL = 'medical',
  POOR_FAMILY = 'poor_family',
  EDUCATION = 'education',
  HOUSE_REPAIR = 'house_repair',
  OTHER = 'other',
}

export enum AidCaseStatus {
  OPEN = 'open',
  COMPLETED = 'completed',
  CLOSED = 'closed',
}

export enum SocialActivityType {
  TREE_PLANTING = 'tree_planting',
  CLEANING = 'cleaning',
  WINTER_CLOTHES = 'winter_clothes',
  EID_GOODS = 'eid_goods',
  INSTITUTION_DONATION = 'institution_donation',
  LOCAL_PROBLEM = 'local_problem',
  OTHER = 'other',
}

export const AID_CASE_TYPE_META: Record<
  AidCaseType,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [AidCaseType.MEDICAL]: {
    label: 'চিকিৎসা',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [AidCaseType.POOR_FAMILY]: {
    label: 'গরিব পরিবার',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  [AidCaseType.EDUCATION]: {
    label: 'শিক্ষা',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  [AidCaseType.HOUSE_REPAIR]: {
    label: 'ঘর মেরামত',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-800',
  },
  [AidCaseType.OTHER]: {
    label: 'অন্যান্য',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
  },
};

export const AID_CASE_TYPE_LIST: AidCaseType[] = [
  AidCaseType.MEDICAL,
  AidCaseType.POOR_FAMILY,
  AidCaseType.EDUCATION,
  AidCaseType.HOUSE_REPAIR,
  AidCaseType.OTHER,
];

export const AID_CASE_STATUS_META: Record<
  AidCaseStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [AidCaseStatus.OPEN]: {
    label: 'চলমান',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [AidCaseStatus.COMPLETED]: {
    label: 'সম্পন্ন',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [AidCaseStatus.CLOSED]: {
    label: 'বন্ধ',
    badgeBg: 'bg-slate-200',
    badgeText: 'text-slate-700',
  },
};

export const SOCIAL_ACTIVITY_TYPE_META: Record<
  SocialActivityType,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [SocialActivityType.TREE_PLANTING]: {
    label: 'গাছ লাগানো',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [SocialActivityType.CLEANING]: {
    label: 'পরিষ্কার-পরিচ্ছন্নতা',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  [SocialActivityType.WINTER_CLOTHES]: {
    label: 'শীতবস্ত্র বিতরণ',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [SocialActivityType.EID_GOODS]: {
    label: 'ঈদ সামগ্রী',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  [SocialActivityType.INSTITUTION_DONATION]: {
    label: 'মসজিদ-মাদ্রাসা-স্কুলে অনুদান',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-800',
  },
  [SocialActivityType.LOCAL_PROBLEM]: {
    label: 'এলাকার সমস্যা সমাধান',
    badgeBg: 'bg-violet-100',
    badgeText: 'text-violet-800',
  },
  [SocialActivityType.OTHER]: {
    label: 'অন্যান্য',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
  },
};

export const SOCIAL_ACTIVITY_TYPE_LIST: SocialActivityType[] = [
  SocialActivityType.TREE_PLANTING,
  SocialActivityType.CLEANING,
  SocialActivityType.WINTER_CLOTHES,
  SocialActivityType.EID_GOODS,
  SocialActivityType.INSTITUTION_DONATION,
  SocialActivityType.LOCAL_PROBLEM,
  SocialActivityType.OTHER,
];

export const SOCIAL_LIMITS = {
  NAME_MAX: 120,
  MOBILE_MAX: 30,
  AREA_MAX: 200,
  NOTE_MAX: 1000,
  PLACE_MAX: 240,
  HOSPITAL_MAX: 200,
  DETAILS_MAX: 2000,
  SHORT_DETAILS_MAX: 600,
  TITLE_MAX: 160,
  CAPTION_MAX: 200,
  ITEM_RECEIVED_MAX: 200,
  PHOTO_DATA_URL_MAX: 240000,
} as const;

export interface BloodDonorRecord {
  id: string;
  isMember: boolean;
  memberId: string;
  memberEmailLower: string;
  name: string;
  mobile: string;
  bloodGroup: SocialBloodGroup;
  area: string;
  upazila?: string;
  lastDonationDate: string; // '' or YYYY-MM-DD
  donationCount: number;
  willingToDonate: boolean;
  archived: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BloodDonorNoteRecord {
  donorId: string;
  note: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface BloodDonationRecord {
  id: string;
  donorId: string;
  donorName: string;
  memberId: string;
  memberEmailLower: string;
  bloodGroup: SocialBloodGroup;
  date: string; // YYYY-MM-DD
  placeOrFor: string;
  recordedBy: string;
  recordedByName: string;
  createdAt?: Timestamp;
}

export interface BloodNeedRecord {
  id: string;
  bloodGroup: SocialBloodGroup;
  bags: number;
  hospital: string;
  contactPhone: string;
  neededDate: string; // YYYY-MM-DD
  neededTime: string;
  details: string;
  status: BloodNeedStatus;
  linkedNoticeId: string;
  fulfilledBy: string;
  fulfilledByName: string;
  fulfilledAt?: Timestamp;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AidCaseRecord {
  id: string;
  publicTitle: string;
  isPrivate: boolean;
  type: AidCaseType;
  description: string;
  targetAmount: number;
  fundId: string;
  hasPhoto: boolean;
  photoConsent: boolean;
  status: AidCaseStatus;
  closingNote: string;
  closingAmountGiven: number;
  closingDate: string;
  closedBy: string;
  closedByName: string;
  linkedNoticeId: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AidCasePrivateRecord {
  caseId: string;
  recipientName: string;
  contactPhone: string;
  address: string;
  privateDetails: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface SocialActivityRecord {
  id: string;
  name: string;
  type: SocialActivityType;
  date: string; // YYYY-MM-DD
  place: string;
  details: string;
  budget: number;
  fundId: string;
  beneficiaryCount: number;
  beneficiaryLabel: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SocialActivityVolunteerRecord {
  id: string;
  activityId: string;
  source: 'self' | 'member';
  memberId: string;
  uid: string;
  name: string;
  mobile: string;
  addedBy: string;
  createdAt?: Timestamp;
}

export interface SocialActivityPhotoRecord {
  id: string;
  activityId: string;
  dataUrl: string;
  caption: string;
  uploadedBy: string;
  uploadedByName: string;
  createdAt?: Timestamp;
}

export interface SocialActivityRecipientRecord {
  id: string;
  activityId: string;
  name: string;
  itemReceived: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface DonorEligibilityInfo {
  eligible: boolean;
  daysSince: number | null;
  daysRemaining: number;
  label: string;
  shortLabel: string;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentYearStr(): string {
  return String(new Date().getFullYear());
}

export function getDaysSinceIso(isoDate: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = today.getTime() - target.getTime();
  return Math.max(0, Math.floor(diffMs / 86400000));
}

export function getDonorEligibility(lastDonationDate: string): DonorEligibilityInfo {
  const daysSince = getDaysSinceIso(lastDonationDate);
  if (daysSince === null || daysSince >= BLOOD_DONATION_GAP_DAYS) {
    return {
      eligible: true,
      daysSince,
      daysRemaining: 0,
      label: 'দিতে পারবেন',
      shortLabel: 'দিতে পারবেন',
    };
  }
  const daysRemaining = BLOOD_DONATION_GAP_DAYS - daysSince;
  return {
    eligible: false,
    daysSince,
    daysRemaining,
    label: `আরও প্রায় ${daysRemaining} দিন পর দিতে পারবেন (আনুমানিক)`,
    shortLabel: `আরও ${daysRemaining} দিন পর (আনুমানিক)`,
  };
}

export function isBloodNeedActive(need: BloodNeedRecord): boolean {
  if (need.status !== BloodNeedStatus.ACTIVE) return false;
  return need.neededDate >= getLocalTodayIso();
}

export interface YearlySocialSummary {
  year: string;
  totalActivities: number;
  totalDonations: number;
  completedAidCases: number;
  socialFundSpent: number;
  totalDonationCollected: number;
  copyText: string;
}

export function buildYearlySocialSummaryCopyText(
  summary: Omit<YearlySocialSummary, 'copyText'>,
  clubNameEn = 'Banbaria Genius Student Club',
  clubNameBn = 'বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব',
): string {
  return [
    `${clubNameEn}`,
    `${clubNameBn}`,
    `সামাজিক কাজের বার্ষিক সারসংক্ষেপ (${summary.year})`,
    `────────────────────`,
    `• মোট সামাজিক কার্যক্রম: ${summary.totalActivities}টি`,
    `• মোট রক্তদান: ${summary.totalDonations} বার`,
    `• সম্পন্ন সাহায্যের কেস: ${summary.completedAidCases}টি`,
    `• সামাজিক তহবিল থেকে মোট খরচ: ${formatMoney(summary.socialFundSpent)}`,
    `• মোট অনুদান সংগ্রহ: ${formatMoney(summary.totalDonationCollected)}`,
  ].join('\n');
}
