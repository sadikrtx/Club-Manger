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
  adminLimit?: number;
  trialDays?: number;
  popular?: boolean;
  sellEnabled?: boolean;
  archived?: boolean;
  archivedAt?: Timestamp | null;
  features: PlanFeatureFlags;
  isActive: boolean;
  sortOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlanChangeLog {
  id: string;
  planId: string;
  planName: string;
  changeType: 'create' | 'edit' | 'price' | 'feature' | 'archive' | 'restore';
  fieldLabel: string;
  oldValue: string;
  newValue: string;
  changedByUid: string;
  changedByName: string;
  createdAt?: Timestamp;
}

export const DEFAULT_PLANS: Array<Omit<SubscriptionPlan, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'starter',
    name: 'Starter',
    description: 'ছোট ও নতুন ক্লাবের জন্য সহজ শুরু',
    monthlyPrice: 199,
    yearlyPrice: 1990, // 2 months free
    memberLimit: 50,
    adminLimit: 2,
    trialDays: 7,
    popular: false,
    sellEnabled: true,
    archived: false,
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
    adminLimit: 5,
    trialDays: 7,
    popular: true,
    sellEnabled: true,
    archived: false,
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
    adminLimit: 15,
    trialDays: 7,
    popular: false,
    sellEnabled: true,
    archived: false,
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
  createdByUid?: string;
  isOwnerClub: boolean;
  lifetimeFree: boolean;
  planId: string;
  planName: string;
  memberLimit: number;
  adminLimit?: number;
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
  logoDataUrl?: string;
  themeColor?: string;
  chandaAmount: number;
  approvalThreshold: number;
  clubCode?: string;
  about?: string;
  foundedDate?: string;
  archived?: boolean;
  deletedAt?: Timestamp | null;
  deletedBy?: string;
  deleteReason?: string;
  reminderHistory?: Array<{
    sentAt: string;
    channel: 'in_app' | 'whatsapp' | 'sms' | 'email';
    by: string;
    note?: string;
    windowDays?: number;
  }>;
  warnings?: Array<{
    id: string;
    sentAt: string;
    by: string;
    message: string;
    reportId?: string;
  }>;
  churnReason?: string;
  suspendedAt?: Timestamp | null;
  suspendedBy?: string;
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
  clubCode?: string;
  memberCount?: number;
  presidentName?: string;
  hasLogo: boolean;
  logoDataUrl?: string;
  themeColor?: string;
  isOwnerClub: boolean;
  active: boolean;
  createdAt?: Timestamp;
}

export interface ClubCodeRecord {
  code: string;
  slug: string;
  clubId: string;
  clubNameBn: string;
  clubNameEn: string;
  district: string;
  clubType: ClubType;
  memberCount?: number;
  active: boolean;
  updatedAt?: Timestamp;
}

export interface ClubInviteRecord {
  id: string;
  clubId: string;
  clubNameBn: string;
  clubSlug: string;
  clubCode?: string;
  targetEmail: string;
  targetMobile: string;
  targetName?: string;
  role: ClubRole;
  status: 'pending' | 'accepted' | 'revoked';
  invitedByUid: string;
  invitedByName: string;
  acceptedByUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Generate a clean, unambiguous 6-character uppercase club join code (e.g. KLR482). */
export function generateClubCode(slugOrName = ''): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cleanPrefix = slugOrName
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);
  let prefix = cleanPrefix;
  while (prefix.length < 3) {
    prefix += letters[Math.floor(Math.random() * letters.length)];
  }
  let suffix = '';
  for (let i = 0; i < 3; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}${suffix}`;
}

/**
 * Parse a pasted invite link, slug, or club code into `{ type: 'slug' | 'code' | 'invite', value }`.
 */
export function parseClubJoinInput(raw: string): {
  slug?: string;
  code?: string;
  inviteId?: string;
} {
  const text = raw.trim();
  if (!text) return {};

  // Check if it looks like a URL or path containing /c/<slug>
  const slugMatch = text.match(/\/c\/([a-z0-9-]{2,64})/i);
  const inviteMatch = text.match(/[?&]invite=([a-zA-Z0-9_-]{6,128})/);
  const codeParamMatch = text.match(/[?&]code=([a-zA-Z0-9-]{3,20})/);
  const slugParamMatch = text.match(/[?&]slug=([a-z0-9-]{2,64})/i);

  const result: { slug?: string; code?: string; inviteId?: string } = {};
  if (inviteMatch?.[1]) result.inviteId = inviteMatch[1];
  if (slugMatch?.[1]) result.slug = slugMatch[1].toLowerCase();
  else if (slugParamMatch?.[1]) result.slug = slugParamMatch[1].toLowerCase();
  if (codeParamMatch?.[1]) result.code = codeParamMatch[1].toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (result.slug || result.code || result.inviteId) return result;

  // Bare input: if uppercase/short alphanumeric with no spaces -> treat as potential code AND slug
  const cleanBare = text.replace(/\s+/g, '');
  if (/^[a-zA-Z0-9-]{3,20}$/.test(cleanBare)) {
    return {
      code: cleanBare.toUpperCase().replace(/[^A-Z0-9]/g, ''),
      slug: cleanBare.toLowerCase(),
    };
  }
  return {};
}

export interface ClubMembership {
  id: string;
  uid: string;
  clubId: string;
  clubNameBn: string;
  clubSlug: string;
  approverName?: string;
  role: ClubRole;
  appliedRole?: ClubRole;
  status: 'active' | 'pending' | 'rejected' | 'left';
  memberId: string;
  memberNumber: string;
  userName: string;
  userEmail: string;
  mustChangePassword?: boolean;
  tempPasswordExpiresAtIso?: string;
  passwordChangedAt?: Timestamp;
  inviteToken?: string;
  invitedByUid?: string;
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
  originalAmount?: number;
  discountAmount?: number;
  couponId?: string;
  couponCode?: string;
  currency: 'BDT';
  provider: 'payverify' | 'manual';
  methodLabel?: string;
  status: PaymentStatus;
  providerSessionId?: string;
  providerRef?: string;
  trxId?: string;
  senderPhone?: string;
  screenshotDataUrl?: string;
  webhookEventId?: string;
  invoiceNumber?: string;
  manualReason?: string;
  refundNote?: string;
  refundedBy?: string;
  refundedAt?: Timestamp;
  activatedBy?: string;
  idempotencyKey: string;
  createdAt?: Timestamp;
  confirmedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type BroadcastSegment = 'all' | 'trial' | 'expiring' | 'plan' | 'specific' | 'presidents';
export type BroadcastChannel = 'in_app' | 'email';
export type BroadcastStatus = 'sent' | 'scheduled' | 'draft';

export interface PlatformBroadcast {
  id: string;
  title: string;
  message: string;
  segment: BroadcastSegment;
  targetPlanId: string;
  targetClubIds?: string[];
  targetClubNames?: string[];
  presidentsOnly?: boolean;
  channels?: BroadcastChannel[];
  status?: BroadcastStatus;
  templateKey?: string;
  active: boolean;
  scheduledFor?: Timestamp | null;
  resentCount?: number;
  lastResentAt?: Timestamp | null;
  createdBy: string;
  createdByName: string;
  deliveredCount: number;
  readCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BroadcastReadRecord {
  id: string;
  broadcastId: string;
  clubId: string;
  clubNameBn?: string;
  uid: string;
  role?: string;
  readAt?: Timestamp;
}

export type LandingSectionKey =
  | 'hero'
  | 'features'
  | 'howItWorks'
  | 'demoCta'
  | 'pricing'
  | 'testimonials'
  | 'faq'
  | 'footer';

export type AnnouncementBarColor = 'emerald' | 'amber' | 'sky' | 'rose';

export interface AnnouncementBarConfig {
  enabled: boolean;
  text: string;
  linkUrl: string;
  color: AnnouncementBarColor;
  startDate: string; // YYYY-MM-DD or ''
  endDate: string; // YYYY-MM-DD or ''
}

export interface LandingVersionSnapshot {
  id: string;
  savedAt: string;
  savedByName: string;
  summary: string;
  data: Partial<PlatformSettings>;
}

export interface CouponRecord {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  planId: string; // '' = all plans
  minAmount?: number;
  firstPurchaseOnly?: boolean;
  perUserLimit?: number; // 0 = unlimited per club/user
  maxUses: number; // 0 = unlimited
  usedCount: number;
  expiresAt: string; // YYYY-MM-DD or ''
  active: boolean;
  archived?: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CouponUsageRecord {
  id: string;
  couponId: string;
  couponCode: string;
  clubId: string;
  clubNameBn: string;
  userUid: string;
  paymentId: string;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  usedAt?: Timestamp;
}

export const PAYVERIFY_WORKER_BASE_URL = 'https://club-manager.muktakhatun1285.workers.dev';
export const PAYVERIFY_WEBHOOK_URL = `${PAYVERIFY_WORKER_BASE_URL}/webhook`;

export interface PayVerifyGatewayStatus {
  configured: boolean;
  connected?: boolean;
  autoVerifyEnabled?: boolean;
  mode?: 'test' | 'live';
  webhookConfigured: boolean;
  webhookUrl?: string;
  lastWebhookAt: string | null;
  lastEventId: string | null;
  lastTestedAt?: string | null;
}

export interface PayVerifyAdminConfig extends PayVerifyGatewayStatus {
  source: 'vault' | 'env' | 'none';
  storeId: string;
  apiBaseUrl: string;
  hasStoreApiKey: boolean;
  storeApiKeyMask: string;
  hasWebhookSecret: boolean;
  webhookSecretMask: string;
  lastTestOk: boolean;
  lastTestMessage: string;
}

export interface PlatformPaymentMethod {
  id: 'bkash' | 'nagad' | 'rocket' | 'bank';
  label: string;
  enabled: boolean;
  number: string;
  accountName: string;
  accountType: string;
  branchName?: string;
}

export const DEFAULT_PAYMENT_METHODS: PlatformPaymentMethod[] = [
  { id: 'bkash', label: 'বিকাশ', enabled: false, number: '', accountName: '', accountType: 'ব্যক্তিগত' },
  { id: 'nagad', label: 'নগদ', enabled: false, number: '', accountName: '', accountType: 'ব্যক্তিগত' },
  { id: 'rocket', label: 'রকেট', enabled: false, number: '', accountName: '', accountType: 'ব্যক্তিগত' },
  { id: 'bank', label: 'ব্যাংক ট্রান্সফার', enabled: false, number: '', accountName: '', accountType: 'সঞ্চয়ী', branchName: '' },
];

export const DEFAULT_LANDING_SECTIONS: Record<LandingSectionKey, boolean> = {
  hero: true,
  features: true,
  howItWorks: true,
  demoCta: true,
  pricing: true,
  testimonials: true,
  faq: true,
  footer: true,
};

export const DEFAULT_ANNOUNCEMENT_BAR: AnnouncementBarConfig = {
  enabled: false,
  text: '',
  linkUrl: '',
  color: 'emerald',
  startDate: '',
  endDate: '',
};

export interface PlatformSettings {
  appName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  hasLogo: boolean;
  hasHeroBanner: boolean;
  hasOgImage: boolean;
  hasFavicon: boolean;
  landingEnabled: boolean;
  sellModeEnabled: boolean;
  pricingVisible: boolean;
  facebookLoginEnabled: boolean;
  newClubsEnabled?: boolean;
  maxClubsPerOwner: number;
  landingHeroEyebrow: string;
  landingHeroCtaLabel: string;
  landingMemberFreeNote: string;
  landingAboutTitle: string;
  landingAboutBody: string;
  landingUpdateNote: string;
  landingSections?: Partial<Record<LandingSectionKey, boolean>>;
  announcementBar?: AnnouncementBarConfig;
  landingChecklistDismissed?: boolean;
  landingStatClubs?: number;
  landingStatMembers?: number;
  landingStatDistricts?: number;
  landingStatTransactions?: number;
  landingStatEvents?: number;
  landingStatClubsAuto?: boolean;
  landingStatMembersAuto?: boolean;
  landingStatDistrictsAuto?: boolean;
  landingOffTitle: string;
  landingOffMessage: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  canonicalUrl: string;
  ogTitle?: string;
  ogDescription?: string;
  seoLastGeneratedAt?: string;
  supportMobile: string;
  supportWhatsapp: string;
  supportEmail?: string;
  supportFacebook: string;
  paymentMethods?: PlatformPaymentMethod[];
  payverifyConnected?: boolean;
  payverifyAutoVerify?: boolean;
  payverifyMode?: 'test' | 'live';
  payverifyLastWebhookAt?: string | null;
  privacyText?: string;
  termsText?: string;
  legalUpdatedAt?: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  crossPromoEnabled: boolean;
  crossPromoTitle: string;
  crossPromoText: string;
  crossPromoLink: string;
  demoEnabled: boolean;
  demoClubName: string;
  demoResetAt: string;
  backupSchedule?: 'off' | 'daily' | 'weekly';
  lastBackupAt?: string;
  lastBackupSizeBytes?: number;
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

export function maskPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}

export type PlatformAdminRole = 'super_admin' | 'admin' | 'support' | 'finance';

export const PLATFORM_ADMIN_ROLE_ORDER: PlatformAdminRole[] = [
  'super_admin',
  'admin',
  'support',
  'finance',
];

export const PLATFORM_ADMIN_ROLE_META: Record<
  PlatformAdminRole,
  { label: string; scope: string; badgeCls: string; allowedTabs: string[] }
> = {
  super_admin: {
    label: 'সুপার অ্যাডমিন',
    scope: 'পূর্ণ নিয়ন্ত্রণ',
    badgeCls:
      'bg-emerald-100 text-[#065F46] border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/30',
    allowedTabs: ['*'],
  },
  admin: {
    label: 'অ্যাডমিন',
    scope: 'ক্লাব, ব্যবহারকারী ও সাপোর্ট',
    badgeCls:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/30',
    allowedTabs: [
      'dashboard',
      'insights',
      'clubs',
      'churn',
      'moderation',
      'users',
      'support',
      'broadcast',
      'settings',
      'cms',
      'health',
    ],
  },
  support: {
    label: 'সাপোর্ট',
    scope: 'সাপোর্ট ও ক্লাব দেখা',
    badgeCls:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/30',
    allowedTabs: ['dashboard', 'clubs', 'support'],
  },
  finance: {
    label: 'ফাইন্যান্স',
    scope: 'পেমেন্ট ও প্ল্যান যাচাই',
    badgeCls:
      'bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500/30',
    allowedTabs: ['dashboard', 'clubs', 'plans', 'payments', 'coupons'],
  },
};

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  appName: 'Club Manager',
  tagline: 'বাংলাদেশের যেকোনো ক্লাব ও সংগঠনের ডিজিটাল ব্যবস্থাপনা',
  heroTitle: 'আপনার ক্লাব পরিচালনা করুন আরও স্বচ্ছ ও সহজে',
  heroSubtitle:
    'সদস্য তালিকা, মাসিক চাঁদা ও তহবিল হিসাব, নোটিশ, খেলা ও টুর্নামেন্ট, সামাজিক কাজ এবং চ্যাট — সবকিছু এক নিরাপদ অ্যাপে।',
  hasLogo: false,
  hasHeroBanner: false,
  hasOgImage: false,
  hasFavicon: false,
  landingEnabled: true,
  sellModeEnabled: false,
  pricingVisible: false,
  facebookLoginEnabled: false,
  newClubsEnabled: true,
  maxClubsPerOwner: 1,
  landingHeroEyebrow: 'এখন সবার জন্য সম্পূর্ণ ফ্রি ও উন্মুক্ত',
  landingHeroCtaLabel: 'শুরু করুন',
  landingMemberFreeNote:
    'ক্লাব সদস্যরা সবসময় সম্পূর্ণ ফ্রি — কোনো ক্লাবে যোগ দিতে বা ব্যবহার করতে সদস্যদের কখনো কোনো ফি দিতে হয় না।',
  landingAboutTitle: 'প্রতিটি ক্লাবের জন্য আলাদা, নিরাপদ ও পূর্ণাঙ্গ ডিজিটাল ব্যবস্থাপনা',
  landingAboutBody:
    'ছাত্র সংগঠন, ক্রীড়া ক্লাব, সামাজিক ও মানবিক সংগঠন কিংবা এলাকার যেকোনো কমিটি — সবার দৈনন্দিন কার্যক্রম এক ছাদের নিচে সাজিয়ে রাখার জন্য তৈরি। প্রতিটি ক্লাবের সদস্য তালিকা, হিসাব, নোটিশ, চ্যাট ও পাবলিক পেজ সম্পূর্ণ আলাদাভাবে সংরক্ষিত থাকে।',
  landingUpdateNote: '',
  landingSections: { ...DEFAULT_LANDING_SECTIONS },
  announcementBar: { ...DEFAULT_ANNOUNCEMENT_BAR },
  landingChecklistDismissed: false,
  landingStatClubs: 0,
  landingStatMembers: 0,
  landingStatDistricts: 0,
  landingStatTransactions: 0,
  landingStatEvents: 0,
  landingStatClubsAuto: true,
  landingStatMembersAuto: true,
  landingStatDistrictsAuto: true,
  landingOffTitle: 'শীঘ্রই আসছে নতুন রূপে',
  landingOffMessage:
    'প্ল্যাটফর্মের পাবলিক ল্যান্ডিং পেজটি এখন আপডেটের অধীনে আছে। তবে নিবন্ধিত সকল ক্লাবের সদস্য ও কমিটির লগইন সম্পূর্ণ চালু রয়েছে।',
  seoTitle: 'Club Manager — বাংলাদেশের ক্লাব ও সংগঠন ব্যবস্থাপনা অ্যাপ',
  seoDescription:
    'যেকোনো ক্লাব বা সংগঠনের সদস্য তালিকা, মাসিক চাঁদা, তহবিল হিসাব, নোটিশ, খেলাধুলা, টুর্নামেন্ট ও চ্যাট পরিচালনা করুন এক নিরাপদ অ্যাপে।',
  seoKeywords:
    'club manager bangladesh, ক্লাব ম্যানেজার, ক্লাব হিসাব অ্যাপ, সদস্য তালিকা, চাঁদা ব্যবস্থাপনা, টুর্নামেন্ট ম্যানেজার',
  canonicalUrl: '',
  ogTitle: '',
  ogDescription: '',
  seoLastGeneratedAt: '',
  supportMobile: '',
  supportWhatsapp: '',
  supportEmail: '',
  supportFacebook: '',
  paymentMethods: DEFAULT_PAYMENT_METHODS,
  payverifyConnected: false,
  payverifyAutoVerify: false,
  payverifyMode: 'live',
  payverifyLastWebhookAt: null,
  privacyText: '',
  termsText: '',
  legalUpdatedAt: '',
  maintenanceMode: false,
  maintenanceMessage: 'সাময়িক রক্ষণাবেক্ষণের কাজ চলছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  crossPromoEnabled: false,
  crossPromoTitle: '',
  crossPromoText: '',
  crossPromoLink: '',
  demoEnabled: true,
  demoClubName: 'ডেমো ক্লাব',
  demoResetAt: '',
  backupSchedule: 'off',
  lastBackupAt: '',
  lastBackupSizeBytes: 0,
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
  role?: PlatformAdminRole;
  isOwner?: boolean;
  active: boolean;
  lastActiveAt?: Timestamp | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SuperAdminEmailEntry {
  email: string;
  name: string;
  role?: PlatformAdminRole;
  active: boolean;
  isOwner: boolean;
  addedBy: string;
  lastActiveAt?: Timestamp | null;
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
  beforeValue?: string;
  afterValue?: string;
  ipAddress?: string;
  deviceLabel?: string;
  isSecurityEvent?: boolean;
  createdAt?: Timestamp;
}

export interface SuperAdminSession {
  id: string;
  adminUid: string;
  adminEmail: string;
  adminName: string;
  deviceLabel: string;
  userAgent: string;
  ipAddress?: string;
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
  socialLinks?: import('./club').MemberSocialLinks;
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
  room?: 'general' | 'committee';
  text: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  reportData?: import('./feed').MonthlyReportData;
  reportPayload?: import('./feed').UniversalReportPayload;
  chartImageUrl?: string;
  seenCount?: number;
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
  requestedRole?: ClubRole;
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
