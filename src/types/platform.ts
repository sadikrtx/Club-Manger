import type { Timestamp } from 'firebase/firestore';
import { ClubRole } from './club';

export const OWNER_CLUB_ID = 'banbaria-genius-student-club';
export const OWNER_CLUB_SLUG = 'banbaria';
export const TRIAL_DAYS = 7;

export type ClubType = 'sports' | 'social' | 'student' | 'mixed';

export const CLUB_TYPE_LABELS: Record<ClubType, string> = {
  sports: 'খেলাধুলা',
  social: 'সামাজিক',
  student: 'ছাত্র',
  mixed: 'সব মিলিয়ে',
};

export type ClubSubscriptionStatus =
  | 'trial'
  | 'active'
  | 'expired'
  | 'suspended'
  | 'lifetime_free';

export const SUBSCRIPTION_STATUS_LABELS: Record<ClubSubscriptionStatus, string> = {
  trial: 'ফ্রি ট্রায়াল',
  active: 'সক্রিয়',
  expired: 'মেয়াদ শেষ',
  suspended: 'স্থগিত',
  lifetime_free: 'আজীবন ফ্রি',
};

export interface PlanFeatureFlags {
  sms: boolean;
  onlinePayment: boolean;
  tournament: boolean;
  galleryStorage: boolean;
  customSlug: boolean;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  memberLimit: number;
  features: PlanFeatureFlags;
  isActive: boolean;
  sortOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const DEFAULT_PLANS: Array<Omit<SubscriptionPlan, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'starter',
    name: 'Starter',
    description: 'ছোট ও নতুন ক্লাবের জন্য সহজ শুরু',
    monthlyPrice: 199,
    yearlyPrice: 1990, // 2 months free
    memberLimit: 50,
    features: {
      sms: false,
      onlinePayment: false,
      tournament: true,
      galleryStorage: false,
      customSlug: true,
    },
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'standard',
    name: 'Standard',
    description: 'সক্রিয় ও বাড়ন্ত ক্লাবের জন্য পূর্ণ সমাধান',
    monthlyPrice: 399,
    yearlyPrice: 3990, // 2 months free
    memberLimit: 150,
    features: {
      sms: true,
      onlinePayment: false,
      tournament: true,
      galleryStorage: true,
      customSlug: true,
    },
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'vip',
    name: 'VIP',
    description: 'বড় ক্লাব ও সংগঠনের জন্য সীমাহীন সুবিধা',
    monthlyPrice: 699,
    yearlyPrice: 6990, // 2 months free
    memberLimit: 1000,
    features: {
      sms: true,
      onlinePayment: true,
      tournament: true,
      galleryStorage: true,
      customSlug: true,
    },
    isActive: true,
    sortOrder: 3,
  },
];

export interface ClubRecord {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  district: string;
  clubType: ClubType;
  mobile: string;
  presidentUid: string;
  presidentName: string;
  presidentEmail: string;
  presidentMobile: string;
  isOwnerClub: boolean;
  lifetimeFree: boolean;
  planId: string;
  planName: string;
  memberLimit: number;
  features: PlanFeatureFlags;
  subscriptionStatus: ClubSubscriptionStatus;
  trialEndsAt?: Timestamp | null;
  subscriptionEndsAt?: Timestamp | null;
  suspended: boolean;
  suspendReason: string;
  privateNote: string;
  memberCount: number;
  lastActiveAt?: Timestamp | null;
  hasLogo: boolean;
  chandaAmount: number;
  approvalThreshold: number;
  archived?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClubSlugRecord {
  slug: string;
  clubId: string;
  clubNameBn: string;
  clubNameEn: string;
  district: string;
  clubType: ClubType;
  hasLogo: boolean;
  isOwnerClub: boolean;
  active: boolean;
  createdAt?: Timestamp;
}

export interface ClubMembership {
  id: string;
  uid: string;
  clubId: string;
  clubNameBn: string;
  clubSlug: string;
  role: ClubRole;
  status: 'active' | 'left';
  memberId: string;
  memberNumber: string;
  userName: string;
  userEmail: string;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PaymentStatus = 'pending' | 'confirmed' | 'cancelled' | 'failed' | 'refunded';

export interface SubscriptionPayment {
  id: string;
  clubId: string;
  clubNameBn: string;
  presidentUid: string;
  planId: string;
  planName: string;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  currency: 'BDT';
  provider: 'payverify' | 'manual';
  status: PaymentStatus;
  providerSessionId?: string;
  providerRef?: string;
  manualReason?: string;
  refundNote?: string;
  activatedBy?: string;
  idempotencyKey: string;
  createdAt?: Timestamp;
  confirmedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type BroadcastSegment = 'all' | 'trial' | 'expiring' | 'plan';

export interface PlatformBroadcast {
  id: string;
  title: string;
  message: string;
  segment: BroadcastSegment;
  targetPlanId: string;
  active: boolean;
  createdBy: string;
  createdByName: string;
  deliveredCount: number;
  readCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlatformSettings {
  appName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  hasLogo: boolean;
  hasOgImage: boolean;
  hasFavicon: boolean;
  landingEnabled: boolean;
  landingOffTitle: string;
  landingOffMessage: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  canonicalUrl: string;
  supportMobile: string;
  supportWhatsapp: string;
  supportFacebook: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  crossPromoEnabled: boolean;
  crossPromoTitle: string;
  crossPromoText: string;
  crossPromoLink: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export function maskEmail(email: string): string {
  const clean = (email || '').trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (!domain) return '***';
  const keep = local.length <= 2 ? 1 : 2;
  return `${local.slice(0, keep)}***@${domain}`;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  appName: 'Club Manager',
  tagline: 'বাংলাদেশের যেকোনো ক্লাব ও সংগঠনের ডিজিটাল ব্যবস্থাপনা',
  heroTitle: 'আপনার ক্লাব পরিচালনা করুন আরও স্বচ্ছ ও সহজে',
  heroSubtitle:
    'সদস্য তালিকা, মাসিক চাঁদা ও তহবিল হিসাব, নোটিশ, খেলা ও টুর্নামেন্ট, সামাজিক কাজ এবং চ্যাট — সবকিছু এক নিরাপদ অ্যাপে।',
  hasLogo: false,
  hasOgImage: false,
  hasFavicon: false,
  landingEnabled: true,
  landingOffTitle: 'শীঘ্রই আসছে নতুন রূপে',
  landingOffMessage:
    'প্ল্যাটফর্মের পাবলিক ল্যান্ডিং পেজটি এখন আপডেটের অধীনে আছে। তবে নিবন্ধিত সকল ক্লাবের সদস্য ও কমিটির লগইন সম্পূর্ণ চালু রয়েছে।',
  seoTitle: 'Club Manager — বাংলাদেশের ক্লাব ও সংগঠন ব্যবস্থাপনা অ্যাপ',
  seoDescription:
    'যেকোনো ক্লাব বা সংগঠনের সদস্য তালিকা, মাসিক চাঁদা, তহবিল হিসাব, নোটিশ, খেলাধুলা, টুর্নামেন্ট ও চ্যাট পরিচালনা করুন এক নিরাপদ অ্যাপে।',
  seoKeywords:
    'club manager bangladesh, ক্লাব ম্যানেজার, ক্লাব হিসাব অ্যাপ, সদস্য তালিকা, চাঁদা ব্যবস্থাপনা, টুর্নামেন্ট ম্যানেজার',
  canonicalUrl: '',
  supportMobile: '',
  supportWhatsapp: '',
  supportFacebook: '',
  maintenanceMode: false,
  maintenanceMessage: 'সাময়িক রক্ষণাবেক্ষণের কাজ চলছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  crossPromoEnabled: false,
  crossPromoTitle: '',
  crossPromoText: '',
  crossPromoLink: '',
  updatedBy: '',
};

export interface SuperAdminBootstrapState {
  initialized: boolean;
  firstAdminUid: string;
  initializedAt?: Timestamp;
}

export interface SuperAdminRecord {
  uid: string;
  email: string;
  name: string;
  isOwner?: boolean;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SuperAdminEmailEntry {
  email: string;
  name: string;
  active: boolean;
  isOwner: boolean;
  addedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SuperAdminAuditLog {
  id: string;
  adminUid: string;
  adminName: string;
  adminEmail: string;
  action: string;
  targetType: 'club' | 'user' | 'plan' | 'payment' | 'broadcast' | 'settings' | 'admin' | 'security';
  targetId: string;
  targetName: string;
  reason: string;
  createdAt?: Timestamp;
}

export interface SuperAdminSession {
  id: string;
  adminUid: string;
  adminEmail: string;
  adminName: string;
  deviceLabel: string;
  userAgent: string;
  authMethod: 'google' | 'password';
  status: 'active' | 'revoked';
  loginAt?: Timestamp;
  lastSeenAt?: Timestamp;
  revokedAt?: Timestamp | null;
}

export interface TenantMember {
  id: string;
  clubId: string;
  memberNumber: string;
  seqNumber: number;
  name: string;
  mobile: string;
  email: string;
  bloodGroup: string;
  role: ClubRole;
  status: 'active' | 'inactive';
  chandaStartMonth: string;
  joinedDate: string;
  uid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantFund {
  id: string;
  clubId: string;
  name: string;
  balance: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantEntry {
  id: string;
  clubId: string;
  fundId: string;
  fundName: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  note: string;
  date: string;
  memberId?: string;
  memberName?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
}

export interface TenantNotice {
  id: string;
  clubId: string;
  title: string;
  body: string;
  pinned: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
}

export interface TenantChatMessage {
  id: string;
  clubId: string;
  text: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  createdAt?: Timestamp;
}

export interface TenantApplication {
  id: string;
  clubId: string;
  name: string;
  mobile: string;
  email: string;
  bloodGroup: string;
  address: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantEvent {
  id: string;
  clubId: string;
  name: string;
  date: string;
  location: string;
  description: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
}

export function slugifyClubName(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  if (cleaned.length >= 3) return cleaned;
  return `club-${Date.now().toString(36).slice(-6)}`;
}

export function getEffectiveClubStatus(club: ClubRecord): ClubSubscriptionStatus {
  if (club.lifetimeFree || club.isOwnerClub) return 'lifetime_free';
  if (club.suspended) return 'suspended';
  const now = Date.now();
  const subEnd = club.subscriptionEndsAt?.toMillis?.() ?? 0;
  if (club.subscriptionStatus === 'active' && subEnd > now) {
    return 'active';
  }
  const trialEnd = club.trialEndsAt?.toMillis?.() ?? 0;
  if (club.subscriptionStatus === 'trial' && trialEnd > now) {
    return 'trial';
  }
  return 'expired';
}

export function getDaysRemaining(club: ClubRecord): number | null {
  if (club.lifetimeFree || club.isOwnerClub) return null;
  const now = Date.now();
  const target =
    club.subscriptionStatus === 'active'
      ? club.subscriptionEndsAt?.toMillis?.() ?? 0
      : club.trialEndsAt?.toMillis?.() ?? 0;
  if (!target) return 0;
  const diff = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  return diff;
}
