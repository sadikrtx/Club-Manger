import type { Timestamp } from 'firebase/firestore';

export type DuesProofMethod = 'bKash' | 'Nagad' | 'Bank';
export type DuesProofStatus = 'pending' | 'approved' | 'rejected';

export interface DuesPaymentProof {
  id: string;
  clubId: string;
  memberId: string;
  memberName: string;
  month: string; // YYYY-MM
  amount: number;
  method: DuesProofMethod;
  trxId: string;
  screenshotDataUrl: string;
  status: DuesProofStatus;
  rejectReason: string;
  linkedEntryId: string;
  submittedBy: string;
  reviewedBy: string;
  reviewedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DuesReminderLog {
  id: string;
  clubId: string;
  channel: 'whatsapp' | 'sms';
  targetMemberId: string;
  targetName: string;
  recipientCount: number;
  summary: string;
  sentBy: string;
  sentByName: string;
  createdAt?: Timestamp;
}

export type SponsorTier = 'title' | 'gold' | 'silver' | 'partner';
export type SponsorStatus = 'lead' | 'negotiating' | 'confirmed' | 'paid' | 'closed';

export interface SponsorRecord {
  id: string;
  clubId: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  tier: SponsorTier;
  committedAmount: number;
  paidAmount: number;
  status: SponsorStatus;
  linkedFundEntryId: string;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const SPONSOR_TIER_LABEL: Record<SponsorTier, string> = {
  title: 'টাইটেল স্পন্সর',
  gold: 'গোল্ড',
  silver: 'সিলভার',
  partner: 'পার্টনার',
};

export const SPONSOR_STATUS_LABEL: Record<SponsorStatus, string> = {
  lead: 'প্রাথমিক',
  negotiating: 'আলোচনা চলছে',
  confirmed: 'নিশ্চিত',
  paid: 'পরিশোধিত',
  closed: 'বন্ধ',
};

export interface TrainingParticipant {
  uid: string;
  name: string;
  memberNumber?: string;
  completed?: boolean;
  joinedAt: string;
}

export type TrainingStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';

export interface TrainingCourse {
  id: string;
  clubId: string;
  title: string;
  trainer: string;
  category: string;
  date: string; // YYYY-MM-DD
  time: string;
  venue: string;
  capacity: number;
  participants: TrainingParticipant[];
  status: TrainingStatus;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReliefBeneficiary {
  name: string;
  familySize: number;
  phone: string;
  nidLast4?: string;
  received: boolean;
}

export type ReliefStatus = 'planning' | 'distributing' | 'completed';

export interface ReliefDistribution {
  id: string;
  clubId: string;
  driveTitle: string;
  area: string;
  itemSummary: string;
  familyCount: number;
  totalBudget: number;
  fundId: string;
  beneficiaries: ReliefBeneficiary[];
  status: ReliefStatus;
  distributedDate: string;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConstitutionDoc {
  clubId: string;
  version: string;
  title: string;
  body: string;
  effectiveDate: string;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: Timestamp;
}

export interface ConstitutionAck {
  id: string;
  clubId: string;
  uid: string;
  memberName: string;
  version: string;
  ackAt?: Timestamp;
}

export interface BirthdayWishLog {
  id: string;
  clubId: string;
  memberId: string;
  memberName: string;
  year: string;
  channel: 'whatsapp' | 'sms';
  sentBy: string;
  sentByName: string;
  createdAt?: Timestamp;
}

export type SupportTicketCategory = 'billing' | 'technical' | 'feature' | 'account' | 'other';
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type SupportTicketPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface SupportTicketMessage {
  id: string;
  ticketId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  body: string;
  internal?: boolean;
  screenshotDataUrl?: string;
  createdAt?: Timestamp;
}

export interface SupportCannedReply {
  id: string;
  title: string;
  body: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface SupportTicket {
  id: string;
  clubId: string;
  clubNameBn: string;
  subject: string;
  message: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  priority?: SupportTicketPriority;
  adminReply: string;
  assignedToEmail?: string;
  assignedToName?: string;
  screenshotDataUrl?: string;
  firstResponseAt?: Timestamp | null;
  resolvedAt?: Timestamp | null;
  lastMessagePreview?: string;
  lastMessageAt?: Timestamp | null;
  unreadByAdmin?: boolean;
  unreadByUser?: boolean;
  createdBy: string;
  createdByName: string;
  createdByEmail?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ModerationTargetType = 'club' | 'notice' | 'chat' | 'public_page' | 'other';
export type ModerationStatus = 'pending' | 'reviewed' | 'dismissed' | 'actioned';

export interface ModerationReport {
  id: string;
  clubId: string;
  clubNameBn: string;
  targetType: ModerationTargetType;
  targetTitle: string;
  reason: string;
  status: ModerationStatus;
  adminNote: string;
  reportedBy: string;
  reportedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ReviewModerationStatus = 'pending' | 'approved' | 'rejected';

export interface PlatformCmsItem {
  id: string;
  kind: 'testimonial' | 'faq';
  title: string;
  body: string;
  subtitle: string;
  order: number;
  active: boolean;
  rating?: number;
  moderationStatus?: ReviewModerationStatus;
  featured?: boolean;
  clubId?: string;
  category?: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export const BD_DIVISIONS_DISTRICTS: Record<string, string[]> = {
  ঢাকা: ['ঢাকা', 'গাজীপুর', 'নারায়ণগঞ্জ', 'টাঙ্গাইল', 'নরসিংদী', 'কিশোরগঞ্জ', 'মানিকগঞ্জ', 'মুন্সীগঞ্জ', 'ফরিদপুর', 'মাদারীপুর', 'শরীয়তপুর', 'রাজবাড়ী', 'গোপালগঞ্জ'],
  চট্টগ্রাম: ['চট্টগ্রাম', 'কক্সবাজার', 'কুমিল্লা', 'ব্রাহ্মণবাড়িয়া', 'চাঁদপুর', 'নোয়াখালী', 'ফেনী', 'লক্ষ্মীপুর', 'রাঙ্গামাটি', 'খাগড়াছড়ি', 'বান্দরবান'],
  রাজশাহী: ['রাজশাহী', 'বগুড়া', 'পাবনা', 'সিরাজগঞ্জ', 'নাটোর', 'নওগাঁ', 'চাঁপাইনবাবগঞ্জ', 'জয়পুরহাট'],
  খুলনা: ['খুলনা', 'যশোর', 'সাতক্ষীরা', 'বাগেরহাট', 'কুষ্টিয়া', 'ঝিনাইদহ', 'মাগুরা', 'নড়াইল', 'চুয়াডাঙ্গা', 'মেহেরপুর'],
  বরিশাল: ['বরিশাল', 'পটুয়াখালী', 'ভোলা', 'বরগুনা', 'ঝালকাঠি', 'পিরোজপুর'],
  সিলেট: ['সিলেট', 'মৌলভীবাজার', 'হবিগঞ্জ', 'সুনামগঞ্জ'],
  রংপুর: ['রংপুর', 'দিনাজপুর', 'নীলফামারী', 'লালমনিরহাট', 'কুড়িগ্রাম', 'গাইবান্ধা', 'ঠাকুরগাঁও', 'পঞ্চগড়'],
  ময়মনসিংহ: ['ময়মনসিংহ', 'জামালপুর', 'শেরপুর', 'নেত্রকোনা'],
};

export const ALL_BD_DISTRICTS: string[] = Object.values(BD_DIVISIONS_DISTRICTS).flat();
