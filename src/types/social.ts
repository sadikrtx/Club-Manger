import type { Timestamp } from 'firebase/firestore';
import { formatMoney } from '../lib/finance';
import { formatTimeBnEn } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';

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

export type BloodNeedUrgency = 'emergency' | 'urgent' | 'today';

export const BLOOD_NEED_URGENCY_META: Record<
  BloodNeedUrgency,
  { label: string; badgeBg: string; badgeText: string }
> = {
  emergency: {
    label: 'অতি জরুরি',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  urgent: {
    label: 'জরুরি',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  today: {
    label: 'আজকের মধ্যে',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
};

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

export type SocialActivityStatus = 'upcoming' | 'ongoing' | 'completed';

export const SOCIAL_ACTIVITY_STATUS_META: Record<
  SocialActivityStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  upcoming: {
    label: 'আসন্ন',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-800',
  },
  ongoing: {
    label: 'চলমান',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  completed: {
    label: 'সম্পন্ন',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
};

export const AID_CASE_TYPE_META: Record<
  AidCaseType,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [AidCaseType.MEDICAL]: {
    label: 'চিকিৎসা',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  [AidCaseType.POOR_FAMILY]: {
    label: 'গরিব পরিবার',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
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
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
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
    badgeBg: 'bg-indigo-100',
    badgeText: 'text-indigo-800',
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
  if (daysSince === null) {
    return {
      eligible: true,
      daysSince: null,
      daysRemaining: 0,
      label: 'দিতে পারবেন',
      shortLabel: 'আবার দিতে পারবেন',
    };
  }
  if (daysSince >= BLOOD_DONATION_GAP_DAYS) {
    return {
      eligible: true,
      daysSince,
      daysRemaining: 0,
      label: 'আবার দিতে পারবেন',
      shortLabel: 'আবার দিতে পারবেন',
    };
  }
  const daysRemaining = BLOOD_DONATION_GAP_DAYS - daysSince;
  return {
    eligible: false,
    daysSince,
    daysRemaining,
    label: `আরও প্রায় ${toBanglaDigits(daysRemaining)} দিন পর আবার দিতে পারবেন`,
    shortLabel: `আরও ${toBanglaDigits(daysRemaining)} দিন পর`,
  };
}

export function isBloodNeedActive(need: BloodNeedRecord): boolean {
  if (need.status !== BloodNeedStatus.ACTIVE) return false;
  return need.neededDate >= getLocalTodayIso();
}

export function formatNeededTimeDisplay(neededTime: string): string {
  const clean = (neededTime || '').trim();
  if (!clean) return '';
  const m = /^(\d{2}):(\d{2})$/.exec(clean);
  if (m) return formatTimeBnEn(Number(m[1]), Number(m[2]));
  return toBanglaDigits(clean);
}

export function parseBloodNeedMeta(rawDetails: string): {
  patientName: string;
  urgency: BloodNeedUrgency;
  note: string;
} {
  let patientName = '';
  let urgency: BloodNeedUrgency = 'urgent';
  const noteLines: string[] = [];

  for (const line of (rawDetails || '').split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('রোগীর নাম:')) {
      patientName = trimmed.replace(/^রোগীর নাম:\s*/, '').trim();
    } else if (trimmed.startsWith('জরুরিতা:')) {
      const val = trimmed.replace(/^জরুরিতা:\s*/, '').trim();
      if (val.includes('অতি জরুরি')) urgency = 'emergency';
      else if (val.includes('আজকের')) urgency = 'today';
      else urgency = 'urgent';
    } else if (trimmed) {
      noteLines.push(line);
    }
  }

  return { patientName, urgency, note: noteLines.join('\n').trim() };
}

export function serializeBloodNeedDetails(input: {
  patientName: string;
  urgency: BloodNeedUrgency;
  note: string;
}): string {
  const lines: string[] = [];
  if (input.patientName.trim()) {
    lines.push(`রোগীর নাম: ${input.patientName.trim()}`);
  }
  lines.push(`জরুরিতা: ${BLOOD_NEED_URGENCY_META[input.urgency].label}`);
  if (input.note.trim()) {
    lines.push(input.note.trim());
  }
  return lines.join('\n').slice(0, SOCIAL_LIMITS.SHORT_DETAILS_MAX);
}

export interface AidCaseMeta {
  deadline: string;
  assigneeName: string;
  verifierName: string;
  description: string;
}

export function parseAidCaseMeta(rawDescription: string): AidCaseMeta {
  let deadline = '';
  let assigneeName = '';
  let verifierName = '';
  const bodyLines: string[] = [];

  for (const line of (rawDescription || '').split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('সময়সীমা:')) {
      const raw = trimmed.replace(/^সময়সীমা:\s*/, '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) deadline = raw;
    } else if (trimmed.startsWith('দায়িত্বপ্রাপ্ত:')) {
      assigneeName = trimmed.replace(/^দায়িত্বপ্রাপ্ত:\s*/, '').trim();
    } else if (trimmed.startsWith('যাচাইকারী:')) {
      verifierName = trimmed.replace(/^যাচাইকারী:\s*/, '').trim();
    } else {
      bodyLines.push(line);
    }
  }

  return {
    deadline,
    assigneeName,
    verifierName,
    description: bodyLines.join('\n').trim(),
  };
}

export function serializeAidCaseDescription(meta: AidCaseMeta): string {
  const lines: string[] = [];
  if (meta.deadline && /^\d{4}-\d{2}-\d{2}$/.test(meta.deadline)) {
    lines.push(`সময়সীমা: ${meta.deadline}`);
  }
  if (meta.assigneeName.trim()) {
    lines.push(`দায়িত্বপ্রাপ্ত: ${meta.assigneeName.trim()}`);
  }
  if (meta.verifierName.trim()) {
    lines.push(`যাচাইকারী: ${meta.verifierName.trim()}`);
  }
  if (meta.description.trim()) {
    lines.push(meta.description.trim());
  }
  return lines.join('\n').slice(0, SOCIAL_LIMITS.DETAILS_MAX);
}

export function getDaysLeftInfo(
  deadlineIso: string,
): { days: number; label: string; urgent: boolean } | null {
  if (!deadlineIso || !/^\d{4}-\d{2}-\d{2}$/.test(deadlineIso)) return null;
  const [y, m, d] = deadlineIso.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.ceil((target.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) {
    return {
      days: diffDays,
      label: `সময়সীমা শেষ (${toBanglaDigits(Math.abs(diffDays))} দিন আগে)`,
      urgent: true,
    };
  }
  if (diffDays === 0) {
    return { days: 0, label: 'আজই শেষ দিন', urgent: true };
  }
  return {
    days: diffDays,
    label: `বাকি ${toBanglaDigits(diffDays)} দিন`,
    urgent: diffDays <= 5,
  };
}

export interface AidTemplatePreset {
  id: string;
  label: string;
  type: AidCaseType;
  publicTitle: string;
  targetAmount: number;
  description: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

export const AID_CASE_TEMPLATES: AidTemplatePreset[] = [
  {
    id: 'medical',
    label: 'চিকিৎসা সহায়তা',
    type: AidCaseType.MEDICAL,
    publicTitle: 'জরুরি চিকিৎসা সহায়তা',
    targetAmount: 25000,
    description: 'অসুস্থ রোগীর অপারেশন ও নিয়মিত ওষুধের খরচ বহনে ক্লাবের মানবিক সহায়তা।',
    accentBg: 'bg-amber-50',
    accentBorder: 'border-amber-200',
    accentText: 'text-amber-900',
  },
  {
    id: 'winter',
    label: 'শীতবস্ত্র ও কম্বল',
    type: AidCaseType.POOR_FAMILY,
    publicTitle: 'শীতবস্ত্র ও কম্বল বিতরণ ২০২৬',
    targetAmount: 40000,
    description: 'অসহায় ও শীতার্ত পরিবারের মাঝে কম্বল ও গরম কাপড় পৌঁছে দেওয়ার উদ্যোগ।',
    accentBg: 'bg-sky-50',
    accentBorder: 'border-sky-200',
    accentText: 'text-sky-900',
  },
  {
    id: 'eid',
    label: 'ঈদ উপহার',
    type: AidCaseType.POOR_FAMILY,
    publicTitle: 'ঈদ উপহার ও খাদ্য সামগ্রী ২০২৬',
    targetAmount: 30000,
    description: 'সুবিধাবঞ্চিত পরিবারের ঘরে ঈদের আনন্দ পৌঁছে দিতে খাদ্য ও উপহার প্যাকেজ।',
    accentBg: 'bg-emerald-50',
    accentBorder: 'border-emerald-200',
    accentText: 'text-emerald-900',
  },
  {
    id: 'flood',
    label: 'বন্যা ও দুর্যোগ ত্রাণ',
    type: AidCaseType.OTHER,
    publicTitle: 'জরুরি বন্যা ও দুর্যোগ ত্রাণ',
    targetAmount: 50000,
    description: 'দুর্গত মানুষের জন্য শুকনো খাবার, বিশুদ্ধ পানি ও জরুরি ওষুধ সংগ্রহ ও বিতরণ।',
    accentBg: 'bg-teal-50',
    accentBorder: 'border-teal-200',
    accentText: 'text-teal-900',
  },
  {
    id: 'education',
    label: 'শিক্ষা বৃত্তি',
    type: AidCaseType.EDUCATION,
    publicTitle: 'মেধাবী ও অসচ্ছল শিক্ষার্থী সহায়তা',
    targetAmount: 15000,
    description: 'বই, খাতা, পরীক্ষার ফি ও পড়াশোনার খরচে অসচ্ছল শিক্ষার্থীদের পাশে দাঁড়ানো।',
    accentBg: 'bg-indigo-50',
    accentBorder: 'border-indigo-200',
    accentText: 'text-indigo-900',
  },
];

export interface SocialActivityMeta {
  time: string;
  responsibleName: string;
  status: SocialActivityStatus;
  details: string;
}

export function parseSocialActivityMeta(activity: Pick<SocialActivityRecord, 'date' | 'details'>): SocialActivityMeta {
  let time = '';
  let responsibleName = '';
  let explicitStatus: SocialActivityStatus | null = null;
  const bodyLines: string[] = [];

  for (const line of (activity.details || '').split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('সময়:')) {
      time = trimmed.replace(/^সময়:\s*/, '').trim();
    } else if (trimmed.startsWith('দায়িত্বপ্রাপ্ত:')) {
      responsibleName = trimmed.replace(/^দায়িত্বপ্রাপ্ত:\s*/, '').trim();
    } else if (trimmed.startsWith('অবস্থা:')) {
      const val = trimmed.replace(/^অবস্থা:\s*/, '').trim();
      if (val === 'সম্পন্ন') explicitStatus = 'completed';
      else if (val === 'চলমান') explicitStatus = 'ongoing';
      else if (val === 'আসন্ন') explicitStatus = 'upcoming';
    } else {
      bodyLines.push(line);
    }
  }

  const today = getLocalTodayIso();
  const status: SocialActivityStatus =
    explicitStatus ?? (activity.date < today ? 'completed' : 'upcoming');

  return {
    time,
    responsibleName,
    status,
    details: bodyLines.join('\n').trim(),
  };
}

export function serializeSocialActivityDetails(meta: SocialActivityMeta): string {
  const lines: string[] = [];
  if (meta.time.trim()) lines.push(`সময়: ${meta.time.trim()}`);
  if (meta.responsibleName.trim()) lines.push(`দায়িত্বপ্রাপ্ত: ${meta.responsibleName.trim()}`);
  lines.push(`অবস্থা: ${SOCIAL_ACTIVITY_STATUS_META[meta.status].label}`);
  if (meta.details.trim()) lines.push(meta.details.trim());
  return lines.join('\n').slice(0, SOCIAL_LIMITS.DETAILS_MAX);
}

export function buildDonorWhatsAppUrl(mobile: string, text?: string): string {
  const digits = (mobile || '').replace(/\D/g, '');
  const normalized = digits.startsWith('880')
    ? digits
    : digits.startsWith('0')
      ? `88${digits}`
      : digits.length === 10
        ? `880${digits}`
        : digits;
  const base = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function getSocialInitials(name: string): string {
  const raw = (name || 'স').trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`;
  return raw.slice(0, 2);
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
    `সামাজিক কাজের বার্ষিক সারসংক্ষেপ (${toBanglaDigits(summary.year)})`,
    `────────────────────`,
    `• মোট সামাজিক কার্যক্রম: ${toBanglaDigits(summary.totalActivities)}টি`,
    `• মোট রক্তদান: ${toBanglaDigits(summary.totalDonations)} বার`,
    `• সম্পন্ন সাহায্যের কেস: ${toBanglaDigits(summary.completedAidCases)}টি`,
    `• সামাজিক তহবিল থেকে মোট খরচ: ${formatMoney(summary.socialFundSpent)}`,
    `• মোট অনুদান সংগ্রহ: ${formatMoney(summary.totalDonationCollected)}`,
  ].join('\n');
}

export function buildYearlySocialSummaryWhatsApp(
  summary: Omit<YearlySocialSummary, 'copyText'>,
  clubNameBn = 'বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব',
): string {
  return [
    `*${clubNameBn}*`,
    `*সামাজিক কাজের বার্ষিক প্রতিবেদন (${toBanglaDigits(summary.year)})*`,
    ``,
    `- সামাজিক কার্যক্রম: *${toBanglaDigits(summary.totalActivities)}টি*`,
    `- সফল রক্তদান: *${toBanglaDigits(summary.totalDonations)} বার*`,
    `- সম্পন্ন মানবিক সাহায্য: *${toBanglaDigits(summary.completedAidCases)}টি*`,
    `- মোট অনুদান সংগ্রহ: *${formatMoney(summary.totalDonationCollected)}*`,
    `- সামাজিক তহবিল থেকে ব্যয়: *${formatMoney(summary.socialFundSpent)}*`,
    ``,
    `সকলের সম্মিলিত সহযোগিতায় আমাদের মানবিক পথচলা অব্যাহত থাকুক।`,
  ].join('\n');
}

export function buildYearlySocialSummaryFacebook(
  summary: Omit<YearlySocialSummary, 'copyText'>,
  clubNameBn = 'বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব',
): string {
  return [
    `${clubNameBn} — সামাজিক কাজের বার্ষিক প্রতিবেদন (${toBanglaDigits(summary.year)})`,
    ``,
    `ক্লাবের সকল সদস্য ও শুভাকাঙ্ক্ষীদের আন্তরিক সহযোগিতায় এ বছর আমরা সম্পন্ন করেছি:`,
    `১. মোট সামাজিক কার্যক্রম: ${toBanglaDigits(summary.totalActivities)}টি`,
    `২. মোট রক্তদান: ${toBanglaDigits(summary.totalDonations)} বার`,
    `৩. সম্পন্ন সাহায্যের কেস: ${toBanglaDigits(summary.completedAidCases)}টি`,
    `৪. মোট অনুদান সংগ্রহ: ${formatMoney(summary.totalDonationCollected)}`,
    `৫. সামাজিক খাতে মোট ব্যয়: ${formatMoney(summary.socialFundSpent)}`,
    ``,
    `মানবতার সেবায় আমাদের সাথে যুক্ত থাকতে পারেন যেকোনো সময়।`,
  ].join('\n');
}

