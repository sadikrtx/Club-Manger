import type { Timestamp } from 'firebase/firestore';

export enum ClubRole {
  PRESIDENT = 'president',
  VICE_PRESIDENT = 'vice_president',
  GENERAL_SECRETARY = 'general_secretary',
  JOINT_SECRETARY = 'joint_secretary',
  ASSISTANT_SECRETARY = 'assistant_secretary',
  CASHIER = 'cashier',
  SPORTS_SECRETARY = 'sports_secretary',
  SOCIAL_WELFARE_SECRETARY = 'social_welfare_secretary',
  EXECUTIVE_MEMBER = 'executive_member',
  MEMBER = 'member',
}

export enum AccountStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type BloodGroup =
  | ''
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-';

export const BLOOD_GROUPS: BloodGroup[] = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

export const OFFICIAL_CLUB_NAME_EN = 'Banbaria Genius Student Club';
export const OFFICIAL_CLUB_NAME_BN = 'বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব';

export const FIELD_LIMITS = {
  NAME_MAX: 100,
  EMAIL_MAX: 128,
  PHONE_MAX: 30,
  ADDRESS_MAX: 300,
  CLUB_NAME_EN_MAX: 120,
  CLUB_NAME_BN_MAX: 160,
  FOUNDED_DATE_MAX: 40,
  CLUB_ABOUT_MAX: 1200,
  AVATAR_DATA_URL_MAX: 220000,
  LOGO_DATA_URL_MAX: 260000,
} as const;

export interface BootstrapState {
  initialized: boolean;
  presidentCount: number;
  initializedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  bloodGroup: BloodGroup;
  address: string;
  dateOfBirth?: string;
  role: ClubRole | '';
  requestedRole?: ClubRole | '';
  status: AccountStatus;
  hasPhoto: boolean;
  disabled?: boolean;
  disabledReason?: string;
  photoUpdatedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PreApprovedInvite {
  id: string;
  email: string;
  displayName: string;
  role: ClubRole;
  addedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClubProfile {
  nameEn: string;
  nameBn: string;
  address: string;
  foundedDate: string;
  about: string;
  hasLogo: boolean;
  bkashNumber?: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export enum MemberStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export type MemberBloodGroup =
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-'
  | 'unknown';

export const MEMBER_BLOOD_GROUPS: Array<{ value: MemberBloodGroup; label: string }> = [
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
  { value: 'unknown', label: 'জানা নেই' },
];

export const COMMITTEE_ROLES: ClubRole[] = [
  ClubRole.PRESIDENT,
  ClubRole.VICE_PRESIDENT,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.JOINT_SECRETARY,
  ClubRole.ASSISTANT_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.EXECUTIVE_MEMBER,
];

export const MEMBER_FIELD_LIMITS = {
  NAME_MAX: 100,
  MOBILE_MAX: 30,
  EMAIL_MAX: 128,
  ADDRESS_MAX: 300,
  NOTE_MAX: 1000,
  PHOTO_DATA_URL_MAX: 220000,
} as const;

export interface MemberSocialLinks {
  whatsapp?: string;
  showWhatsapp?: boolean;
  facebook?: string;
  showFacebook?: boolean;
  instagram?: string;
  showInstagram?: boolean;
  other?: string;
  showOther?: boolean;
}

export interface MemberRecord {
  id: string;
  memberNumber: string;
  seqNumber: number;
  name: string;
  mobile: string;
  mobileNormalized: string;
  email: string;
  bloodGroup: MemberBloodGroup;
  address: string;
  dateOfBirth: string;
  joinedDate: string;
  chandaStartMonth?: string;
  role: ClubRole;
  status: MemberStatus;
  hasPhoto: boolean;
  socialLinks?: MemberSocialLinks;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberNoteRecord {
  memberId: string;
  note: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface MemberFormInput {
  name: string;
  mobile: string;
  email: string;
  bloodGroup: MemberBloodGroup;
  address: string;
  dateOfBirth: string;
  joinedDate: string;
  role: ClubRole;
  note: string;
  photoDataUrl: string | null;
  photoChanged: boolean;
  photoRemoved: boolean;
  socialLinks?: MemberSocialLinks;
}

export type LoginGate = 'member' | 'committee';

export type EmailTransferStatus = 'pending' | 'completed' | 'cancelled';

export interface PendingEmailTransfer {
  uid: string;
  oldEmail: string;
  newEmail: string;
  userName: string;
  status: EmailTransferStatus;
  requestedAt?: Timestamp;
  updatedAt?: Timestamp;
  completedAt?: Timestamp;
}

export interface AccountTransferLog {
  id: string;
  uid: string;
  userName: string;
  role: string;
  oldEmail: string;
  newEmail: string;
  status: EmailTransferStatus;
  createdAt?: Timestamp;
}

