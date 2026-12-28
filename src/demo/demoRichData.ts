import { Timestamp } from 'firebase/firestore';
import {
  AccountStatus,
  ClubRole,
  MemberStatus,
  type ClubProfile,
  type MemberRecord,
  type PreApprovedInvite,
  type UserProfile,
} from '../types/club';
import {
  DEFAULT_APPROVAL_THRESHOLD,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
  type ApprovalSettingsRecord,
  type ChandaSettingsRecord,
  type ExpenseRequestRecord,
  type FundRecord,
  type MoneyEntryAuditRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import {
  AttendanceStatus,
  AudienceScope,
  DecisionStatus,
  MeetingStatus,
  NoticeCategory,
  NoticeStatus,
  RsvpChoice,
  type MeetingAttendanceRecord,
  type MeetingDecisionRecord,
  type MeetingRecord,
  type MeetingRsvpRecord,
  type NoticeReadRecord,
  type NoticeRecord,
} from '../types/noticeMeeting';
import {
  EventAttendanceStatus,
  EventStatus,
  EventType,
  VolunteerStatus,
  type EventAttendanceRecord,
  type EventRecord,
  type EventVolunteerRecord,
} from '../types/event';
import {
  ChatDeletedByType,
  ChatMessageType,
  ChatRoomId,
  type ChatMessageRecord,
  type ChatReadStateRecord,
  type ChatRoomRecord,
} from '../types/chat';
import {
  type InventoryBuyListItemRecord,
  type InventoryIssueRecord,
  type InventoryItemRecord,
  type InventoryPurchaseRecord,
  type InventoryRepairRecord,
} from '../types/inventory';
import {
  MatchOutcome,
  MatchStatus,
  MatchType,
  PlayerStatus,
  type SportsMatchRecord,
  type SportsPlayerRecord,
  type SportsTeamRecord,
} from '../types/sports';
import {
  AidCaseStatus,
  AidCaseType,
  BloodNeedStatus,
  SocialActivityType,
  type AidCaseRecord,
  type BloodDonationRecord,
  type BloodDonorRecord,
  type BloodNeedRecord,
  type SocialActivityRecord,
} from '../types/social';
import {
  CandidateStatus,
  DEFAULT_COMMITTEE_POSTS,
  ElectionStatus,
  PollAudience,
  PollPrivacy,
  PollResultVisibility,
  PollStatus,
  type CommitteeHistoryRecord,
  type ElectionCandidate,
  type ElectionRecord,
  type PollRecord,
} from '../types/election';
import {
  AlbumLinkedType,
  AlbumVisibility,
  AwardRecipientType,
  ComplaintCategory,
  ComplaintStatus,
  GalleryPhotoStatus,
  LostFoundKind,
  LostFoundStatus,
  type ClubAwardRecord,
  type ClubHistoryEntryRecord,
  type ComplaintRecord,
  type GalleryAlbumRecord,
  type LostFoundPostRecord,
} from '../types/gallery';
import {
  ApplicationStatus,
  DEFAULT_APPLICATION_INTRO,
  type MemberApplicationRecord,
} from '../types/cardApplication';
import { type ClubPost } from '../types/feed';
import { getCurrentMonth } from '../lib/finance';
import { formatMemberNumber } from '../lib/members';
import { ROLE_META } from '../lib/roles';

function tsAgo(minutesAgo: number): Timestamp {
  return Timestamp.fromMillis(Date.now() - minutesAgo * 60_000);
}

function isoOffsetDays(daysOffset: number): string {
  const d = new Date(Date.now() + daysOffset * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthOffset(monthsOffset: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + monthsOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface DemoClubNotification {
  id: string;
  clubId: string;
  recipientUid: string;
  audience: 'all' | 'committee' | 'user';
  type: 'approval' | 'task' | 'mention' | 'volunteer' | 'reminder' | 'notice';
  title: string;
  body: string;
  linkTo: string;
  readByUids: string[];
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
}

export interface DemoTaskRecord {
  id: string;
  clubId: string;
  title: string;
  description: string;
  assigneeMemberId: string;
  assigneeUid: string;
  assigneeName: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  status: 'todo' | 'in_progress' | 'done';
  reminderSentAt?: Timestamp | null;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DemoFundraisingCampaign {
  id: string;
  clubId: string;
  title: string;
  description: string;
  targetAmount: number;
  raisedAmount: number;
  fundId: string;
  deadline: string;
  status: 'active' | 'completed' | 'closed';
  showOnPublicPage: boolean;
  sponsors: Array<{ name: string; logoDataUrl: string; website: string }>;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
}

export interface DemoFundraisingDonation {
  id: string;
  clubId: string;
  campaignId: string;
  campaignTitle: string;
  donorName: string;
  donorType: 'member' | 'outside' | 'sponsor';
  memberId: string;
  amount: number;
  date: string;
  paymentMethod: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
  anonymous: boolean;
  fundId: string;
  moneyEntryId: string;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
}

export interface DemoVaultDocument {
  id: string;
  clubId: string;
  title: string;
  category: 'constitution' | 'registration' | 'minutes' | 'letters' | 'receipts' | 'audit' | 'other';
  visibility: 'all' | 'committee';
  description: string;
  versionLabel: string;
  versionNote: string;
  fileUrl: string;
  fileName: string;
  dataUrl: string;
  archived: boolean;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt: Timestamp;
}

export interface DemoClubAsset {
  id: string;
  clubId: string;
  name: string;
  category: string;
  qtyTotal: number;
  qtyOut: number;
  condition: 'good' | 'fair' | 'repair' | 'damaged';
  unitValue: number;
  location: string;
  note: string;
  archived: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
}

export interface DemoRichDataset {
  clubProfile: ClubProfile;
  members: MemberRecord[];
  memberOnlineMap: Record<string, { online: boolean; lastActiveMs: number }>;
  allUsers: UserProfile[];
  preApprovedList: PreApprovedInvite[];
  funds: FundRecord[];
  entries: MoneyEntryRecord[];
  audits: MoneyEntryAuditRecord[];
  expenseRequests: ExpenseRequestRecord[];
  chandaSettings: ChandaSettingsRecord;
  approvalSettings: ApprovalSettingsRecord;
  notices: NoticeRecord[];
  readsByNotice: Record<string, NoticeReadRecord[]>;
  meetings: MeetingRecord[];
  rsvpsByMeeting: Record<string, MeetingRsvpRecord[]>;
  attendanceByMeeting: Record<string, Record<string, MeetingAttendanceRecord>>;
  decisions: MeetingDecisionRecord[];
  events: EventRecord[];
  volunteersByEvent: Record<string, EventVolunteerRecord[]>;
  attendanceByEvent: Record<string, EventAttendanceRecord[]>;
  roomMeta: Partial<Record<ChatRoomId, ChatRoomRecord>>;
  readStates: Partial<Record<ChatRoomId, ChatReadStateRecord>>;
  chatMessagesByRoom: Record<ChatRoomId, ChatMessageRecord[]>;
  players: SportsPlayerRecord[];
  teams: SportsTeamRecord[];
  matches: SportsMatchRecord[];
  inventoryItems: InventoryItemRecord[];
  inventoryIssues: InventoryIssueRecord[];
  inventoryPurchases: InventoryPurchaseRecord[];
  inventoryRepairs: InventoryRepairRecord[];
  buyList: InventoryBuyListItemRecord[];
  donors: BloodDonorRecord[];
  donations: BloodDonationRecord[];
  bloodNeeds: BloodNeedRecord[];
  aidCases: AidCaseRecord[];
  activities: SocialActivityRecord[];
  elections: ElectionRecord[];
  candidates: ElectionCandidate[];
  committeeHistory: CommitteeHistoryRecord[];
  polls: PollRecord[];
  albums: GalleryAlbumRecord[];
  historyEntries: ClubHistoryEntryRecord[];
  awards: ClubAwardRecord[];
  lostFoundPosts: LostFoundPostRecord[];
  complaints: ComplaintRecord[];
  applications: MemberApplicationRecord[];
  feedPosts: ClubPost[];
  notifications: DemoClubNotification[];
  shellNotifications: DemoClubNotification[];
  tasks: DemoTaskRecord[];
  campaigns: DemoFundraisingCampaign[];
  campaignDonations: DemoFundraisingDonation[];
  vaultDocs: DemoVaultDocument[];
  assets: DemoClubAsset[];
  incomeCategories: string[];
  expenseCategories: string[];
  currentMonth: string;
}

export function buildDemoRichDataset(rawClubName?: string): DemoRichDataset {
  const clubNameBn = (rawClubName || '').trim() || 'ডেমো ক্লাব';
  const clubNameEn = 'Demo Club';
  const currentMonth = getCurrentMonth();
  const prevMonth1 = monthOffset(-1);
  const prevMonth2 = monthOffset(-2);
  const prevMonth3 = monthOffset(-3);
  const prevMonth4 = monthOffset(-4);
  const prevMonth5 = monthOffset(-5);
  const todayIso = isoOffsetDays(0);

  const memberSeeds: Array<{
    seq: number;
    id: string;
    name: string;
    role: ClubRole;
    mobile: string;
    blood: MemberRecord['bloodGroup'];
    address: string;
    dob: string;
    joined: string;
    online: boolean;
    lastMinsAgo: number;
    wa?: string;
    fb?: string;
  }> = [
    {
      seq: 1,
      id: 'demo-m1',
      name: 'তানভীর আহমেদ',
      role: ClubRole.PRESIDENT,
      mobile: '01700000001',
      blood: 'O+',
      address: 'মিরপুর ১০, ঢাকা',
      dob: '1992-05-14',
      joined: '2023-01-10',
      online: true,
      lastMinsAgo: 0,
      wa: '01700000001',
      fb: 'https://facebook.com',
    },
    {
      seq: 2,
      id: 'demo-m2',
      name: 'নাফিসা ইসলাম',
      role: ClubRole.GENERAL_SECRETARY,
      mobile: '01700000002',
      blood: 'A+',
      address: 'ধানমন্ডি ২৭, ঢাকা',
      dob: '1994-08-22',
      joined: '2023-01-12',
      online: true,
      lastMinsAgo: 0,
      wa: '01700000002',
      fb: 'https://facebook.com',
    },
    {
      seq: 3,
      id: 'demo-m3',
      name: 'রাশেদ করিম',
      role: ClubRole.CASHIER,
      mobile: '01700000003',
      blood: 'B+',
      address: 'উত্তরা সেক্টর ৭, ঢাকা',
      dob: '1991-11-03',
      joined: '2023-02-01',
      online: true,
      lastMinsAgo: 0,
      wa: '01700000003',
    },
    {
      seq: 4,
      id: 'demo-m4',
      name: 'মাহমুদুল হাসান',
      role: ClubRole.SPORTS_SECRETARY,
      mobile: '01700000004',
      blood: 'AB+',
      address: 'মোহাম্মদপুর, ঢাকা',
      dob: '1995-03-19',
      joined: '2023-03-05',
      online: false,
      lastMinsAgo: 12,
      wa: '01700000004',
      fb: 'https://facebook.com',
    },
    {
      seq: 5,
      id: 'demo-m5',
      name: 'ফারহানা আক্তার',
      role: ClubRole.SOCIAL_WELFARE_SECRETARY,
      mobile: '01700000005',
      blood: 'O-',
      address: 'বনানী, ঢাকা',
      dob: isoOffsetDays(2).replace(/^\d{4}/, '1996'),
      joined: '2023-04-15',
      online: true,
      lastMinsAgo: 0,
      wa: '01700000005',
      fb: 'https://facebook.com',
    },
    {
      seq: 6,
      id: 'demo-m6',
      name: 'সাকিবুল আলম',
      role: ClubRole.VICE_PRESIDENT,
      mobile: '01700000006',
      blood: 'A+',
      address: 'মিরপুর ১২, ঢাকা',
      dob: '1990-07-08',
      joined: '2023-05-01',
      online: false,
      lastMinsAgo: 55,
      wa: '01700000006',
    },
    {
      seq: 7,
      id: 'demo-m7',
      name: 'সাদিয়া রহমান',
      role: ClubRole.MEMBER,
      mobile: '01700000007',
      blood: 'B+',
      address: 'রামপুরা, ঢাকা',
      dob: '1998-02-11',
      joined: '2023-08-18',
      online: false,
      lastMinsAgo: 180,
      fb: 'https://facebook.com',
    },
    {
      seq: 8,
      id: 'demo-m8',
      name: 'আরিফুল হক',
      role: ClubRole.MEMBER,
      mobile: '01700000008',
      blood: 'O+',
      address: 'খিলগাঁও, ঢাকা',
      dob: '1997-09-29',
      joined: '2023-09-04',
      online: false,
      lastMinsAgo: 1200,
      wa: '01700000008',
      fb: 'https://facebook.com',
    },
    {
      seq: 9,
      id: 'demo-m9',
      name: 'জান্নাতুল ফেরদৌস',
      role: ClubRole.MEMBER,
      mobile: '01700000009',
      blood: 'AB-',
      address: 'বাড্ডা, ঢাকা',
      dob: '1999-01-25',
      joined: '2024-01-14',
      online: false,
      lastMinsAgo: 2800,
      wa: '01700000009',
    },
    {
      seq: 10,
      id: 'demo-m10',
      name: 'ইমরান চৌধুরী',
      role: ClubRole.MEMBER,
      mobile: '01700000010',
      blood: 'unknown',
      address: 'শ্যামলী, ঢাকা',
      dob: '1996-12-09',
      joined: '2024-03-01',
      online: false,
      lastMinsAgo: 5600,
    },
    {
      seq: 11,
      id: 'demo-m11',
      name: 'রাকিবুল হাসান',
      role: ClubRole.EXECUTIVE_MEMBER,
      mobile: '01700000011',
      blood: 'A-',
      address: 'আগারগাঁও, ঢাকা',
      dob: '1993-04-02',
      joined: '2023-06-20',
      online: false,
      lastMinsAgo: 95,
      wa: '01700000011',
      fb: 'https://facebook.com',
    },
    {
      seq: 12,
      id: 'demo-m12',
      name: 'তাহমিনা সুলতানা',
      role: ClubRole.MEMBER,
      mobile: '01700000012',
      blood: 'B-',
      address: 'কল্যাণপুর, ঢাকা',
      dob: todayIso.replace(/^\d{4}/, '1997'),
      joined: '2024-04-01',
      online: true,
      lastMinsAgo: 0,
      wa: '01700000012',
    },
  ];

  const memberOnlineMap: Record<string, { online: boolean; lastActiveMs: number }> = {};
  const members: MemberRecord[] = memberSeeds.map((s) => {
    memberOnlineMap[s.id] = {
      online: s.online,
      lastActiveMs: Date.now() - s.lastMinsAgo * 60_000,
    };
    return {
      id: s.id,
      memberNumber: formatMemberNumber(s.seq),
      seqNumber: s.seq,
      name: s.name,
      mobile: s.mobile,
      mobileNormalized: s.mobile,
      email: `${s.id}@demo.clubmanager.app`,
      bloodGroup: s.blood,
      address: s.address,
      dateOfBirth: s.dob,
      joinedDate: s.joined,
      chandaStartMonth: prevMonth3,
      role: s.role,
      status: MemberStatus.ACTIVE,
      hasPhoto: false,
      socialLinks: {
        whatsapp: s.wa || '',
        showWhatsapp: Boolean(s.wa),
        facebook: s.fb || '',
        showFacebook: Boolean(s.fb),
        instagram: '',
        showInstagram: false,
        other: '',
        showOther: false,
      },
      createdBy: 'demo-m1',
      updatedBy: 'demo-m1',
      createdAt: tsAgo(50000 - s.seq * 100),
      updatedAt: tsAgo(500),
    };
  });

  const allUsers: UserProfile[] = members.map((m) => ({
    uid: `uid-${m.id}`,
    name: m.name,
    email: m.email,
    phone: m.mobile,
    bloodGroup: m.bloodGroup === 'unknown' ? '' : m.bloodGroup,
    address: m.address,
    dateOfBirth: m.dateOfBirth,
    role: m.role,
    status: AccountStatus.APPROVED,
    hasPhoto: false,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  }));

  const clubProfile: ClubProfile = {
    nameEn: clubNameEn,
    nameBn: clubNameBn,
    address: 'মিরপুর ১০, ঢাকা-১২১৬',
    foundedDate: '২০২৩',
    about: 'যুবসমাজের ঐক্য, খেলাধুলা ও মানবিক সেবায় নিবেদিত একটি ডেমো ক্লাব।',
    hasLogo: false,
    bkashNumber: '01700-000000',
    updatedBy: 'uid-demo-m1',
    updatedAt: tsAgo(60),
  };

  const funds: FundRecord[] = [
    { id: 'main', name: 'মূল তহবিল', color: 'emerald', isDefault: true, hasOpeningBalance: true, sortOrder: 1, createdBy: 'demo', updatedBy: 'demo', createdAt: tsAgo(100000) },
    { id: 'sports', name: 'খেলার তহবিল', color: 'orange', isDefault: true, hasOpeningBalance: true, sortOrder: 2, createdBy: 'demo', updatedBy: 'demo', createdAt: tsAgo(100000) },
    { id: 'social', name: 'সামাজিক তহবিল', color: 'rose', isDefault: true, hasOpeningBalance: true, sortOrder: 3, createdBy: 'demo', updatedBy: 'demo', createdAt: tsAgo(100000) },
    { id: 'emergency', name: 'জরুরি তহবিল', color: 'amber', isDefault: true, hasOpeningBalance: true, sortOrder: 4, createdBy: 'demo', updatedBy: 'demo', createdAt: tsAgo(100000) },
  ];

  const entries: MoneyEntryRecord[] = [
    { id: 'ent-op1', type: MoneyEntryType.OPENING, amount: 38000, date: `${prevMonth5}-01`, fundId: 'main', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'ক্লাব তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'শুরুর জের (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(90000) },
    { id: 'ent-op2', type: MoneyEntryType.OPENING, amount: 14500, date: `${prevMonth5}-01`, fundId: 'sports', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'খেলার তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'শুরুর জের (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(90000) },
    { id: 'ent-op3', type: MoneyEntryType.OPENING, amount: 24000, date: `${prevMonth5}-01`, fundId: 'social', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'সামাজিক তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'শুরুর জের (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(90000) },
    { id: 'ent-op4', type: MoneyEntryType.OPENING, amount: 11000, date: `${prevMonth5}-01`, fundId: 'emergency', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'জরুরি তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'শুরুর জের (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(90000) },

    // Historical 5 months for lively chart
    { id: 'ent-h1', type: MoneyEntryType.INCOME, amount: 12000, date: `${prevMonth5}-12`, fundId: 'main', toFundId: '', category: 'অনুদান', personName: 'শুভাকাঙ্ক্ষী', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'বার্ষিক অনুদান (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(80000) },
    { id: 'ent-h2', type: MoneyEntryType.EXPENSE, amount: 5200, date: `${prevMonth5}-20`, fundId: 'main', toFundId: '', category: 'অন্যান্য খরচ', personName: 'ক্লাব অফিস', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'সভা ও আপ্যায়ন (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(78000) },

    { id: 'ent-h3', type: MoneyEntryType.INCOME, amount: 14800, date: `${prevMonth4}-11`, fundId: 'sports', toFundId: '', category: 'অনুদান', personName: 'ক্রীড়া স্পন্সর', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'টুর্নামেন্ট সহায়তা (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(65000) },
    { id: 'ent-h4', type: MoneyEntryType.EXPENSE, amount: 7400, date: `${prevMonth4}-19`, fundId: 'sports', toFundId: '', category: 'খেলাধুলা', personName: 'স্পোর্টস হাউস', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'জার্সি ও বল ক্রয় (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(63000) },

    { id: 'ent-h5', type: MoneyEntryType.DONATION, amount: 11500, date: `${prevMonth3}-09`, fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'এলাকাবাসী', memberId: '', chandaMonth: '', paymentMethod: 'Nagad', note: 'চিকিৎসা সহায়তা তহবিল (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(50000) },
    { id: 'ent-h6', type: MoneyEntryType.EXPENSE, amount: 5800, date: `${prevMonth3}-22`, fundId: 'social', toFundId: '', category: 'সামাজিক কাজ', personName: 'স্থানীয় রোগী', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'চিকিৎসা অনুদান (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(48000) },

    { id: 'ent-h7', type: MoneyEntryType.INCOME, amount: 16400, date: `${prevMonth2}-10`, fundId: 'main', toFundId: '', category: 'অনুদান', personName: 'প্রাক্তন সদস্য', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'পুনর্মিলনী অনুদান (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(35000) },
    { id: 'ent-h8', type: MoneyEntryType.EXPENSE, amount: 8900, date: `${prevMonth2}-24`, fundId: 'main', toFundId: '', category: 'অনুষ্ঠান', personName: 'ডেকোরেটর', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'সাংস্কৃতিক অনুষ্ঠান (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(33000) },

    { id: 'ent-h9', type: MoneyEntryType.DONATION, amount: 15200, date: `${prevMonth1}-14`, fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'শীতবস্ত্র দাতা', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'কম্বল ক্রয়ের অনুদান (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(20000) },
    { id: 'ent-h10', type: MoneyEntryType.EXPENSE, amount: 6700, date: `${prevMonth1}-23`, fundId: 'sports', toFundId: '', category: 'খেলাধুলা', personName: 'মাঠ কর্তৃপক্ষ', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'মাঠ ভাড়া ও প্রস্তুতি (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(18000) },

    // Current month chanda entries (8 paid, 4 due)
    ...members.slice(0, 8).map((m, i) => ({
      id: `ent-ch-${m.id}`,
      type: MoneyEntryType.CHANDA,
      amount: 200,
      date: `${currentMonth}-0${Math.min(9, i + 1)}`,
      fundId: 'main',
      toFundId: '',
      category: 'চাঁদা',
      personName: m.name,
      memberId: m.id,
      chandaMonth: currentMonth,
      paymentMethod: (i % 2 === 0 ? 'bKash' : 'Cash') as MoneyEntryRecord['paymentMethod'],
      note: 'মাসিক চাঁদা (ডেমো)',
      hasReceipt: false,
      status: MoneyEntryStatus.ACTIVE,
      voidReason: '',
      voidedBy: '',
      createdBy: 'uid-demo-m3',
      createdByName: 'রাশেদ করিম',
      updatedBy: 'uid-demo-m3',
      createdAt: tsAgo(5000 - i * 100),
    })),
    // Previous month chanda entries so dues look realistic
    ...members.slice(0, 10).map((m, i) => ({
      id: `ent-chp-${m.id}`,
      type: MoneyEntryType.CHANDA,
      amount: 200,
      date: `${prevMonth1}-10`,
      fundId: 'main',
      toFundId: '',
      category: 'চাঁদা',
      personName: m.name,
      memberId: m.id,
      chandaMonth: prevMonth1,
      paymentMethod: 'Cash' as MoneyEntryRecord['paymentMethod'],
      note: 'গত মাসের চাঁদা (ডেমো)',
      hasReceipt: false,
      status: MoneyEntryStatus.ACTIVE,
      voidReason: '',
      voidedBy: '',
      createdBy: 'uid-demo-m3',
      createdByName: 'রাশেদ করিম',
      updatedBy: 'uid-demo-m3',
      createdAt: tsAgo(22000 - i * 100),
    })),
    // Current month income/expense/transfer
    { id: 'ent-c1', type: MoneyEntryType.DONATION, amount: 12500, date: isoOffsetDays(-3), fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'মিঃ কামরুল হাসান', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'শীতবস্ত্র বিতরণের অনুদান (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', aidCaseId: 'aid-1', aidCaseTitle: 'শীতবস্ত্র বিতরণ ২০২৬', createdAt: tsAgo(4200) },
    { id: 'ent-c2', type: MoneyEntryType.EXPENSE, amount: 2800, date: isoOffsetDays(-2), fundId: 'sports', toFundId: '', category: 'খেলাধুলা', personName: 'আল-আমিন স্পোর্টস', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'ফুটবল ২টি ও নেট (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(2600) },
    { id: 'ent-c3', type: MoneyEntryType.EXPENSE, amount: 1500, date: isoOffsetDays(-1), fundId: 'main', toFundId: '', category: 'খাবার', personName: 'মাসিক সভা আপ্যায়ন', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'সাধারণ সভা চা-নাস্তা (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: 'রাশেদ করিম', updatedBy: 'uid-demo-m3', createdAt: tsAgo(1300) },
    { id: 'ent-c4', type: MoneyEntryType.TRANSFER, amount: 5000, date: isoOffsetDays(-4), fundId: 'main', toFundId: 'emergency', category: 'তহবিল স্থানান্তর', personName: 'জরুরি তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'রিজার্ভ বৃদ্ধি (ডেমো)', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m1', createdByName: 'তানভীর আহমেদ', updatedBy: 'uid-demo-m1', createdAt: tsAgo(5500) },
  ];

  const audits: MoneyEntryAuditRecord[] = [
    { id: 'aud-1', entryId: 'ent-c2', action: 'edit', actorUid: 'uid-demo-m3', actorName: 'রাশেদ করিম', previousAmount: 2500, newAmount: 2800, summary: 'পাম্পারের খরচ যোগ করা হয়েছে (ডেমো)', createdAt: tsAgo(2500) },
    { id: 'aud-2', entryId: 'ent-c3', action: 'edit', actorUid: 'uid-demo-m1', actorName: 'তানভীর আহমেদ', previousAmount: 1400, newAmount: 1500, summary: 'রসিদ অনুযায়ী পরিমাণ সমন্বয় (ডেমো)', createdAt: tsAgo(1200) },
  ];

  const expenseRequests: ExpenseRequestRecord[] = [
    {
      id: 'req-1',
      amount: 7500,
      category: 'সামাজিক কাজ',
      fundId: 'social',
      personName: 'বস্ত্র বিতান',
      reason: '৩০টি কম্বল ক্রয় (শীতবস্ত্র কর্মসূচি)',
      date: todayIso,
      hasProof: false,
      status: ExpenseRequestStatus.PENDING,
      requestedBy: 'uid-demo-m5',
      requestedByName: 'ফারহানা আক্তার',
      requestedByRole: 'social_welfare_secretary',
      requestedAt: tsAgo(240),
      approvedBy: '',
      approvedByName: '',
      rejectedBy: '',
      rejectedByName: '',
      rejectReason: '',
      paidBy: '',
      paidByName: '',
      paidEntryId: '',
      paymentMethod: '',
      resubmittedFromId: '',
      updatedAt: tsAgo(240),
    },
    {
      id: 'req-2',
      amount: 3200,
      category: 'খেলাধুলা',
      fundId: 'sports',
      personName: 'মডেল স্কুল মাঠ',
      reason: 'টুর্নামেন্ট ট্রফি ও মেডেল ক্রয়',
      date: isoOffsetDays(-1),
      hasProof: false,
      status: ExpenseRequestStatus.APPROVED,
      requestedBy: 'uid-demo-m4',
      requestedByName: 'মাহমুদুল হাসান',
      requestedByRole: 'sports_secretary',
      requestedAt: tsAgo(1500),
      approvedBy: 'uid-demo-m1',
      approvedByName: 'তানভীর আহমেদ',
      approvedAt: tsAgo(900),
      rejectedBy: '',
      rejectedByName: '',
      rejectReason: '',
      paidBy: '',
      paidByName: '',
      paidEntryId: '',
      paymentMethod: '',
      resubmittedFromId: '',
      updatedAt: tsAgo(900),
    },
  ];

  const notices: NoticeRecord[] = [
    {
      id: 'not-1',
      title: 'বার্ষিক সাধারণ সভা ও নতুন বছরের কর্মপরিকল্পনা',
      body: 'আগামী শুক্রবার বিকেল ৪টায় ক্লাব প্রাঙ্গণে বার্ষিক সাধারণ সভা অনুষ্ঠিত হবে। সকল সদস্যকে সময়মতো উপস্থিত থাকার অনুরোধ করা হলো।',
      category: NoticeCategory.MEETING,
      audience: AudienceScope.ALL,
      pinned: true,
      hasPhoto: false,
      expiryDate: isoOffsetDays(7),
      status: NoticeStatus.ACTIVE,
      linkedMeetingId: 'mtg-1',
      deceasedName: '',
      janazaTime: '',
      janazaPlace: '',
      authorUid: 'uid-demo-m2',
      authorName: 'নাফিসা ইসলাম',
      authorRole: ClubRole.GENERAL_SECRETARY,
      editedBy: '',
      editedByName: '',
      createdAt: tsAgo(320),
      updatedAt: tsAgo(320),
    },
    {
      id: 'not-2',
      title: 'জরুরি: চলতি মাসের চাঁদা পরিশোধের শেষ তারিখ',
      body: 'যাদের চলতি মাসের চাঁদা বকেয়া রয়েছে, তাদের দ্রুত ক্যাশিয়ারের কাছে অথবা bKash-এ জমা দেওয়ার জন্য অনুরোধ করা হচ্ছে।',
      category: NoticeCategory.URGENT,
      audience: AudienceScope.ALL,
      pinned: false,
      hasPhoto: false,
      expiryDate: isoOffsetDays(4),
      status: NoticeStatus.ACTIVE,
      linkedMeetingId: '',
      deceasedName: '',
      janazaTime: '',
      janazaPlace: '',
      authorUid: 'uid-demo-m3',
      authorName: 'রাশেদ করিম',
      authorRole: ClubRole.CASHIER,
      editedBy: '',
      editedByName: '',
      createdAt: tsAgo(1800),
      updatedAt: tsAgo(1800),
    },
    {
      id: 'not-3',
      title: 'শীতবস্ত্র বিতরণ স্বেচ্ছাসেবক ব্রিফিং',
      body: 'কম্বল প্যাকেজিং ও বিতরণে অংশ নিতে ইচ্ছুক স্বেচ্ছাসেবকদের সকাল ৮:৩০টায় কেন্দ্রীয় মাঠে থাকার অনুরোধ।',
      category: NoticeCategory.GENERAL,
      audience: AudienceScope.ALL,
      pinned: false,
      hasPhoto: false,
      expiryDate: isoOffsetDays(10),
      status: NoticeStatus.ACTIVE,
      linkedMeetingId: '',
      deceasedName: '',
      janazaTime: '',
      janazaPlace: '',
      authorUid: 'uid-demo-m5',
      authorName: 'ফারহানা আক্তার',
      authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      editedBy: '',
      editedByName: '',
      createdAt: tsAgo(3600),
      updatedAt: tsAgo(3600),
    },
    {
      id: 'not-4',
      title: 'কমিটি বাজেট পর্যালোচনা বৈঠক',
      body: 'আগামী কোয়ার্টারের ক্রীড়া ও সামাজিক তহবিলের বাজেট চূড়ান্ত করতে কার্যনির্বাহী কমিটির সদস্যদের মতামত আহ্বান।',
      category: NoticeCategory.MEETING,
      audience: AudienceScope.COMMITTEE,
      pinned: false,
      hasPhoto: false,
      expiryDate: isoOffsetDays(5),
      status: NoticeStatus.ACTIVE,
      linkedMeetingId: 'mtg-2',
      deceasedName: '',
      janazaTime: '',
      janazaPlace: '',
      authorUid: 'uid-demo-m1',
      authorName: 'তানভীর আহমেদ',
      authorRole: ClubRole.PRESIDENT,
      editedBy: '',
      editedByName: '',
      createdAt: tsAgo(4800),
      updatedAt: tsAgo(4800),
    },
  ];

  const readsByNotice: Record<string, NoticeReadRecord[]> = {
    'not-1': members.slice(0, 8).map((m) => ({
      id: `not-1_${m.id}`,
      noticeId: 'not-1',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      audience: AudienceScope.ALL,
      readAt: tsAgo(120),
    })),
    'not-2': members.slice(0, 6).map((m) => ({
      id: `not-2_${m.id}`,
      noticeId: 'not-2',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      audience: AudienceScope.ALL,
      readAt: tsAgo(600),
    })),
    'not-3': members.slice(0, 7).map((m) => ({
      id: `not-3_${m.id}`,
      noticeId: 'not-3',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      audience: AudienceScope.ALL,
      readAt: tsAgo(1100),
    })),
  };

  const meetings: MeetingRecord[] = [
    {
      id: 'mtg-1',
      title: 'মাসিক সাধারণ সভা ও কর্মপরিকল্পনা',
      date: isoOffsetDays(0),
      dateTime: `${isoOffsetDays(0)}T16:30`,
      place: 'ক্লাব অফিস কক্ষ',
      agenda: '১. বিগত সভার কার্যবিবরণী অনুমোদন\n২. শীতবস্ত্র বিতরণ চূড়ান্তকরণ\n৩. ফুটবল টুর্নামেন্টের তারিখ নির্ধারণ',
      audience: AudienceScope.ALL,
      status: MeetingStatus.ACTIVE,
      cancelReason: '',
      linkedNoticeId: 'not-1',
      authorUid: 'uid-demo-m2',
      authorName: 'নাফিসা ইসলাম',
      authorRole: ClubRole.GENERAL_SECRETARY,
      minutesText: 'শীতবস্ত্র বিতরণের জন্য ৩০টি পরিবার তালিকাভুক্ত করা হয়েছে।',
      minutesStatus: 'draft',
      createdAt: tsAgo(2000),
      updatedAt: tsAgo(1000),
    },
    {
      id: 'mtg-2',
      title: 'কার্যনির্বাহী কমিটি বাজেট সভা',
      date: isoOffsetDays(4),
      dateTime: `${isoOffsetDays(4)}T17:00`,
      place: 'ক্লাব মিলনায়তন',
      agenda: 'আসন্ন টুর্নামেন্ট ও ত্রাণ তহবিলের বাজেট সমন্বয়।',
      audience: AudienceScope.COMMITTEE,
      status: MeetingStatus.ACTIVE,
      cancelReason: '',
      linkedNoticeId: 'not-4',
      authorUid: 'uid-demo-m1',
      authorName: 'তানভীর আহমেদ',
      authorRole: ClubRole.PRESIDENT,
      createdAt: tsAgo(4500),
      updatedAt: tsAgo(4500),
    },
  ];

  const rsvpsByMeeting: Record<string, MeetingRsvpRecord[]> = {
    'mtg-1': members.slice(0, 7).map((m, i) => ({
      id: `mtg-1_${m.id}`,
      meetingId: 'mtg-1',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      response: i === 6 ? RsvpChoice.NO : RsvpChoice.YES,
      audience: AudienceScope.ALL,
      updatedAt: tsAgo(300),
    })),
  };

  const attendanceByMeeting: Record<string, Record<string, MeetingAttendanceRecord>> = {
    'mtg-1': Object.fromEntries(
      members.slice(0, 8).map((m, i) => [
        m.id,
        {
          id: `mtg-1_${m.id}`,
          meetingId: 'mtg-1',
          memberId: m.id,
          memberName: m.name,
          memberNumber: m.memberNumber,
          status: i < 6 ? AttendanceStatus.PRESENT : AttendanceStatus.ABSENT,
          markedBy: 'uid-demo-m2',
          updatedAt: tsAgo(100),
        },
      ]),
    ),
  };

  const decisions: MeetingDecisionRecord[] = [
    {
      id: 'dec-1',
      meetingId: 'mtg-1',
      meetingTitle: 'মাসিক সাধারণ সভা ও কর্মপরিকল্পনা',
      text: 'শীতবস্ত্র বিতরণের ব্যানার ও ৩০টি প্যাকেট প্রস্তুত করা',
      responsibleMemberId: 'demo-m5',
      responsibleMemberName: 'ফারহানা আক্তার',
      responsibleEmailLower: 'demo-m5@demo.clubmanager.app',
      deadline: isoOffsetDays(2),
      status: DecisionStatus.PENDING,
      audience: AudienceScope.ALL,
      createdBy: 'uid-demo-m1',
      completedBy: '',
      completedByName: '',
      createdAt: tsAgo(1000),
    },
    {
      id: 'dec-2',
      meetingId: 'mtg-1',
      meetingTitle: 'মাসিক সাধারণ সভা ও কর্মপরিকল্পনা',
      text: 'বকেয়া চাঁদার তালিকা হালনাগাদ করা',
      responsibleMemberId: 'demo-m3',
      responsibleMemberName: 'রাশেদ করিম',
      responsibleEmailLower: 'demo-m3@demo.clubmanager.app',
      deadline: isoOffsetDays(3),
      status: DecisionStatus.DONE,
      audience: AudienceScope.ALL,
      createdBy: 'uid-demo-m1',
      completedBy: 'uid-demo-m3',
      completedByName: 'রাশেদ করিম',
      completedAt: tsAgo(400),
      createdAt: tsAgo(1200),
    },
  ];

  const events: EventRecord[] = [
    {
      id: 'ev-1',
      name: 'শীতবস্ত্র ও কম্বল বিতরণ কর্মসূচি',
      type: EventType.SOCIAL,
      date: isoOffsetDays(3),
      dateTime: `${isoOffsetDays(3)}T09:00`,
      place: 'কেন্দ্রীয় মাঠ প্রাঙ্গণ',
      details: 'অসহায় ৩০টি পরিবারের মাঝে কম্বল ও শীতের পোশাক বিতরণ করা হবে।',
      hasCover: false,
      budget: 12000,
      fundId: 'social',
      status: EventStatus.UPCOMING,
      manualStatus: false,
      cancelReason: '',
      inChargeMemberId: 'demo-m5',
      inChargeName: 'ফারহানা আক্তার',
      inChargeEmailLower: 'demo-m5@demo.clubmanager.app',
      guestCount: 30,
      linkedNoticeId: 'not-3',
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(3200),
    },
    {
      id: 'ev-2',
      name: 'নববর্ষ প্রীতি ফুটবল টুর্নামেন্ট',
      type: EventType.SPORTS,
      date: isoOffsetDays(10),
      dateTime: `${isoOffsetDays(10)}T15:30`,
      place: 'মডেল স্কুল মাঠ',
      details: '৪টি স্থানীয় দলের অংশগ্রহণে নকআউট ফুটবল প্রতিযোগিতা।',
      hasCover: false,
      budget: 15000,
      fundId: 'sports',
      status: EventStatus.UPCOMING,
      manualStatus: false,
      cancelReason: '',
      inChargeMemberId: 'demo-m4',
      inChargeName: 'মাহমুদুল হাসান',
      inChargeEmailLower: 'demo-m4@demo.clubmanager.app',
      guestCount: 150,
      linkedNoticeId: '',
      createdBy: 'uid-demo-m4',
      createdByName: 'মাহমুদুল হাসান',
      createdAt: tsAgo(5000),
    },
    {
      id: 'ev-3',
      name: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ক্যাম্প',
      type: EventType.EDUCATIONAL,
      date: isoOffsetDays(-14),
      dateTime: `${isoOffsetDays(-14)}T10:00`,
      place: 'ক্লাব চত্বর',
      details: 'স্থানীয় শিক্ষার্থীদের জন্য বিনামূল্যে রক্তের গ্রুপ নির্ণয় ও পরামর্শ।',
      hasCover: false,
      budget: 4500,
      fundId: 'social',
      status: EventStatus.COMPLETED,
      manualStatus: true,
      cancelReason: '',
      inChargeMemberId: 'demo-m5',
      inChargeName: 'ফারহানা আক্তার',
      inChargeEmailLower: 'demo-m5@demo.clubmanager.app',
      guestCount: 85,
      linkedNoticeId: '',
      createdBy: 'uid-demo-m1',
      createdByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(22000),
    },
  ];

  const volunteersByEvent: Record<string, EventVolunteerRecord[]> = {
    'ev-1': members.slice(0, 5).map((m) => ({
      id: `ev-1_${m.id}`,
      eventId: 'ev-1',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      mobile: m.mobile,
      status: VolunteerStatus.CONFIRMED,
      confirmedBy: 'uid-demo-m1',
      confirmedByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(1000),
    })),
  };

  const attendanceByEvent: Record<string, EventAttendanceRecord[]> = {
    'ev-3': members.slice(0, 8).map((m) => ({
      id: `ev-3_${m.id}`,
      eventId: 'ev-3',
      memberId: m.id,
      memberName: m.name,
      memberNumber: m.memberNumber,
      status: EventAttendanceStatus.PRESENT,
      markedBy: 'uid-demo-m5',
      updatedAt: tsAgo(18000),
    })),
  };

  const generalChatMessages: ChatMessageRecord[] = [
    {
      id: 'cm-g1',
      roomId: ChatRoomId.GENERAL,
      type: ChatMessageType.TEXT,
      text: 'আসসালামু আলাইকুম সবাই! আগামী শুক্রবার বিকেল ৪টায় সাধারণ সভায় সবাই সময়মতো উপস্থিত থাকবেন।',
      hasPhoto: false,
      senderUid: 'uid-demo-m1',
      senderName: 'তানভীর আহমেদ',
      senderRole: ClubRole.PRESIDENT,
      replyToId: '',
      replyToSenderName: '',
      replyToText: '',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: true,
      seenCount: 9,
      createdAt: tsAgo(240),
    },
    {
      id: 'cm-g2',
      roomId: ChatRoomId.GENERAL,
      type: ChatMessageType.TEXT,
      text: 'ওয়ালাইকুম আসসালাম। কম্বল প্যাকেজিংয়ের কাজ প্রায় শেষ, আজ বিকেলে গুছিয়ে রাখব।',
      hasPhoto: false,
      senderUid: 'uid-demo-m5',
      senderName: 'ফারহানা আক্তার',
      senderRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      replyToId: '',
      replyToSenderName: '',
      replyToText: '',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: false,
      seenCount: 8,
      createdAt: tsAgo(180),
    },
    {
      id: 'cm-g3',
      roomId: ChatRoomId.GENERAL,
      type: ChatMessageType.TEXT,
      text: 'মাঠের অনুশীলন কাল বিকেল ৩:৩০টায় শুরু হবে। জার্সি সাথে নিয়ে আসবেন।',
      hasPhoto: false,
      senderUid: 'uid-demo-m4',
      senderName: 'মাহমুদুল হাসান',
      senderRole: ClubRole.SPORTS_SECRETARY,
      replyToId: '',
      replyToSenderName: '',
      replyToText: '',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: false,
      seenCount: 6,
      createdAt: tsAgo(95),
    },
    {
      id: 'cm-g4',
      roomId: ChatRoomId.GENERAL,
      type: ChatMessageType.TEXT,
      text: 'ইনশাআল্লাহ আমি সকাল ৯টার আগেই মাঠে পৌঁছে যাব।',
      hasPhoto: false,
      senderUid: 'uid-demo-m7',
      senderName: 'সাদিয়া রহমান',
      senderRole: ClubRole.MEMBER,
      replyToId: 'cm-g2',
      replyToSenderName: 'ফারহানা আক্তার',
      replyToText: 'কম্বল প্যাকেজিংয়ের কাজ প্রায় শেষ...',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: false,
      seenCount: 4,
      createdAt: tsAgo(32),
    },
  ];

  const committeeChatMessages: ChatMessageRecord[] = [
    {
      id: 'cm-c1',
      roomId: ChatRoomId.COMMITTEE,
      type: ChatMessageType.TEXT,
      text: 'শীতবস্ত্র বিতরণের ভাউচারটি অনুমোদনের জন্য জমা দিয়েছি। অনুগ্রহ করে দেখুন।',
      hasPhoto: false,
      senderUid: 'uid-demo-m3',
      senderName: 'রাশেদ করিম',
      senderRole: ClubRole.CASHIER,
      replyToId: '',
      replyToSenderName: '',
      replyToText: '',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: false,
      seenCount: 5,
      createdAt: tsAgo(140),
    },
    {
      id: 'cm-c2',
      roomId: ChatRoomId.COMMITTEE,
      type: ChatMessageType.TEXT,
      text: 'বাজেট ও উপকারভোগীর তালিকা মিলিয়ে দেখেছি, সব ঠিক আছে।',
      hasPhoto: false,
      senderUid: 'uid-demo-m2',
      senderName: 'নাফিসা ইসলাম',
      senderRole: ClubRole.GENERAL_SECRETARY,
      replyToId: 'cm-c1',
      replyToSenderName: 'রাশেদ করিম',
      replyToText: 'শীতবস্ত্র বিতরণের ভাউচারটি অনুমোদনের জন্য জমা দিয়েছি।',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: false,
      seenCount: 4,
      createdAt: tsAgo(65),
    },
  ];

  const roomMeta: Partial<Record<ChatRoomId, ChatRoomRecord>> = {
    [ChatRoomId.GENERAL]: {
      id: ChatRoomId.GENERAL,
      pinnedMessageId: 'cm-g1',
      pinnedText: generalChatMessages[0].text,
      pinnedSenderName: generalChatMessages[0].senderName,
      pinnedBy: 'uid-demo-m1',
      lastMessageId: 'cm-g4',
      lastMessageText: generalChatMessages[3].text,
      lastMessageSenderName: generalChatMessages[3].senderName,
      lastMessageType: ChatMessageType.TEXT,
      lastMessageAt: generalChatMessages[3].createdAt,
    },
    [ChatRoomId.COMMITTEE]: {
      id: ChatRoomId.COMMITTEE,
      pinnedMessageId: '',
      pinnedText: '',
      pinnedSenderName: '',
      pinnedBy: '',
      lastMessageId: 'cm-c2',
      lastMessageText: committeeChatMessages[1].text,
      lastMessageSenderName: committeeChatMessages[1].senderName,
      lastMessageType: ChatMessageType.TEXT,
      lastMessageAt: committeeChatMessages[1].createdAt,
    },
  };

  const readStates: Partial<Record<ChatRoomId, ChatReadStateRecord>> = {
    [ChatRoomId.GENERAL]: { id: 'rs-g', roomId: ChatRoomId.GENERAL, uid: 'uid-demo-m1', muted: false, lastReadAt: tsAgo(60) },
    [ChatRoomId.COMMITTEE]: { id: 'rs-c', roomId: ChatRoomId.COMMITTEE, uid: 'uid-demo-m1', muted: false, lastReadAt: tsAgo(90) },
  };

  const players: SportsPlayerRecord[] = [
    { id: 'pl-1', memberId: 'demo-m4', memberName: 'মাহমুদুল হাসান', memberNumber: 'BGSC-০০৪', sport: 'ফুটবল', jerseyNumber: '10', position: 'স্ট্রাইকার', teamId: 'tm-1', status: PlayerStatus.ACTIVE, removed: false, createdBy: 'demo', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(40000) },
    { id: 'pl-2', memberId: 'demo-m6', memberName: 'সাকিবুল আলম', memberNumber: 'BGSC-০০৬', sport: 'ফুটবল', jerseyNumber: '7', position: 'মিডফিল্ডার', teamId: 'tm-1', status: PlayerStatus.ACTIVE, removed: false, createdBy: 'demo', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(40000) },
    { id: 'pl-3', memberId: 'demo-m8', memberName: 'আরিফুল হক', memberNumber: 'BGSC-০০৮', sport: 'ক্রিকেট', jerseyNumber: '18', position: 'অলরাউন্ডার', teamId: 'tm-2', status: PlayerStatus.ACTIVE, removed: false, createdBy: 'demo', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(40000) },
    { id: 'pl-4', memberId: 'demo-m11', memberName: 'রাকিবুল হাসান', memberNumber: 'BGSC-০১১', sport: 'ক্রিকেট', jerseyNumber: '9', position: 'বোলার', teamId: 'tm-2', status: PlayerStatus.ACTIVE, removed: false, createdBy: 'demo', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(40000) },
  ];

  const teams: SportsTeamRecord[] = [
    { id: 'tm-1', name: 'ডেমো একাদশ সবুজ', sport: 'ফুটবল', captainPlayerId: 'pl-1', viceCaptainPlayerId: 'pl-2', color: '#059669', description: 'ক্লাবের মূল ফুটবল দল', archived: false, createdBy: 'demo', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(40000) },
    { id: 'tm-2', name: 'ডেমো ক্রিকেট একাদশ', sport: 'ক্রিকেট', captainPlayerId: 'pl-3', viceCaptainPlayerId: 'pl-4', color: '#EA580C', description: 'ক্লাবের মূল ক্রিকেট দল', archived: false, createdBy: 'demo', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(40000) },
  ];

  const matches: SportsMatchRecord[] = [
    {
      id: 'ma-1',
      sport: 'ফুটবল',
      teamId: 'tm-1',
      teamName: 'ডেমো একাদশ সবুজ',
      opponent: 'সূর্যমুখী স্পোর্টিং',
      date: isoOffsetDays(6),
      dateTime: `${isoOffsetDays(6)}T15:30`,
      venue: 'মডেল স্কুল মাঠ',
      matchType: MatchType.FRIENDLY,
      status: MatchStatus.UPCOMING,
      manualStatus: false,
      statusReason: '',
      linkedNoticeId: '',
      squad: [],
      squadCorrected: false,
      squadCorrectedByName: '',
      squadCorrectedAtMs: 0,
      resultSaved: false,
      createdBy: 'demo',
      createdByName: 'মাহমুদুল হাসান',
      createdAt: tsAgo(2000),
    },
    {
      id: 'ma-2',
      sport: 'ফুটবল',
      teamId: 'tm-1',
      teamName: 'ডেমো একাদশ সবুজ',
      opponent: 'প্রগতি সংঘ',
      date: isoOffsetDays(-10),
      dateTime: `${isoOffsetDays(-10)}T16:00`,
      venue: 'কেন্দ্রীয় মাঠ',
      matchType: MatchType.CHALLENGE,
      status: MatchStatus.COMPLETED,
      manualStatus: true,
      statusReason: '',
      linkedNoticeId: '',
      squad: [],
      squadCorrected: false,
      squadCorrectedByName: '',
      squadCorrectedAtMs: 0,
      resultSaved: true,
      result: {
        ourScore: '3',
        opponentScore: '1',
        outcome: MatchOutcome.WIN,
        manOfTheMatchPlayerId: 'pl-1',
        manOfTheMatchName: 'মাহমুদুল হাসান',
        summary: 'দ্বিতীয়ার্ধে ২টি গোল করে দারুণ জয়।',
        hasPhoto: false,
        playerStats: [],
        enteredBy: 'demo',
        enteredByName: 'মাহমুদুল হাসান',
        enteredAtMs: Date.now() - 864000000,
        corrections: [],
      },
      createdBy: 'demo',
      createdByName: 'মাহমুদুল হাসান',
      createdAt: tsAgo(15000),
    },
  ];

  const inventoryItems: InventoryItemRecord[] = [
    { id: 'inv-1', name: 'ম্যাচ ফুটবল (ডেমো)', category: 'ফুটবল', totalQty: 6, goodQty: 5, repairQty: 1, damagedQty: 0, minStockLevel: 2, location: 'ক্লাব আলমারি', note: 'টুর্নামেন্টের জন্য সংরক্ষিত', hasPhoto: false, archived: false, createdBy: 'uid-demo-m4', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(30000) },
    { id: 'inv-2', name: 'ক্রিকেট ব্যাট', category: 'ক্রিকেট', totalQty: 4, goodQty: 3, repairQty: 0, damagedQty: 1, minStockLevel: 2, location: 'স্টোর রুম', note: 'কাঠের ব্যাট', hasPhoto: false, archived: false, createdBy: 'uid-demo-m4', createdByName: 'মাহমুদুল হাসান', createdAt: tsAgo(30000) },
    { id: 'inv-3', name: 'মাইক ও সাউন্ড সিস্টেম', category: 'সাউন্ড সিস্টেম', totalQty: 2, goodQty: 2, repairQty: 0, damagedQty: 0, minStockLevel: 1, location: 'অফিস কক্ষ', note: 'সভা ও অনুষ্ঠানের জন্য', hasPhoto: false, archived: false, createdBy: 'uid-demo-m1', createdByName: 'তানভীর আহমেদ', createdAt: tsAgo(25000) },
    { id: 'inv-4', name: 'প্লাস্টিক চেয়ার', category: 'চেয়ার/টেবিল', totalQty: 25, goodQty: 24, repairQty: 1, damagedQty: 0, minStockLevel: 10, location: 'হলরুম', note: 'সাদা রঙের', hasPhoto: false, archived: false, createdBy: 'uid-demo-m2', createdByName: 'নাফিসা ইসলাম', createdAt: tsAgo(20000) },
  ];

  const inventoryIssues: InventoryIssueRecord[] = [
    {
      id: 'iss-1',
      itemId: 'inv-1',
      itemName: 'ম্যাচ ফুটবল (ডেমো)',
      itemCategory: 'ফুটবল',
      qtyIssued: 2,
      qtyReturnedGood: 0,
      qtyReturnedRepair: 0,
      qtyReturnedDamaged: 0,
      qtyLost: 0,
      qtyOpen: 2,
      memberId: 'demo-m6',
      memberName: 'সাকিবুল আলম',
      memberMobile: '01700000006',
      playerId: 'pl-2',
      playerLabel: '#7',
      issuedDate: isoOffsetDays(-3),
      dueDate: isoOffsetDays(2),
      purpose: 'অনুশীলন',
      matchId: '',
      matchName: '',
      status: 'open',
      events: [],
      issuedBy: 'uid-demo-m4',
      issuedByName: 'মাহমুদুল হাসান',
      createdAt: tsAgo(4300),
    },
  ];

  const inventoryPurchases: InventoryPurchaseRecord[] = [
    {
      id: 'pur-1',
      itemId: 'inv-1',
      itemName: 'ম্যাচ ফুটবল (ডেমো)',
      qty: 2,
      date: isoOffsetDays(-2),
      vendor: 'আল-আমিন স্পোর্টস',
      unitPrice: 1400,
      totalPrice: 2800,
      isDonation: false,
      paymentStatus: 'paid',
      paymentMethod: 'Cash',
      moneyEntryId: 'ent-c2',
      expenseRequestId: '',
      stockApplied: true,
      fundId: 'sports',
      note: 'নতুন ফুটবল',
      createdBy: 'uid-demo-m4',
      createdByName: 'মাহমুদুল হাসান',
      createdAt: tsAgo(2600),
    },
  ];

  const inventoryRepairs: InventoryRepairRecord[] = [];

  const buyList: InventoryBuyListItemRecord[] = [
    {
      id: 'buy-1',
      name: 'টেনিস বল (বক্স)',
      qty: 1,
      category: 'ক্রিকেট',
      note: 'অনুশীলনের জন্য জরুরি',
      status: 'pending',
      linkedItemId: '',
      createdBy: 'uid-demo-m4',
      createdByName: 'মাহমুদুল হাসান',
      boughtBy: '',
      boughtByName: '',
      createdAt: tsAgo(900),
    },
  ];

  const donors: BloodDonorRecord[] = members
    .filter((m) => m.bloodGroup !== 'unknown')
    .slice(0, 8)
    .map((m, i) => ({
      id: `dn-${m.id}`,
      isMember: true,
      memberId: m.id,
      memberEmailLower: m.email,
      name: m.name,
      mobile: m.mobile,
      bloodGroup: m.bloodGroup as BloodDonorRecord['bloodGroup'],
      area: m.address,
      upazila: 'মিরপুর',
      lastDonationDate: i % 3 === 0 ? isoOffsetDays(-120) : i % 3 === 1 ? isoOffsetDays(-40) : '',
      donationCount: (i % 4) + 1,
      willingToDonate: true,
      archived: false,
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(30000),
    }));

  const donations: BloodDonationRecord[] = [
    { id: 'bd-1', donorId: 'dn-demo-m1', donorName: 'তানভীর আহমেদ', memberId: 'demo-m1', memberEmailLower: 'demo-m1@demo.clubmanager.app', bloodGroup: 'O+', date: isoOffsetDays(-45), placeOrFor: 'ঢাকা মেডিকেল কলেজ', recordedBy: 'uid-demo-m5', recordedByName: 'ফারহানা আক্তার', createdAt: tsAgo(60000) },
  ];

  const bloodNeeds: BloodNeedRecord[] = [
    {
      id: 'bn-1',
      bloodGroup: 'A+',
      bags: 1,
      hospital: 'সোহরাওয়ার্দী হাসপাতাল',
      contactPhone: '01700000099',
      neededDate: isoOffsetDays(1),
      neededTime: '14:00',
      details: 'রোগীর নাম: জরুরি অপারেশন (ডেমো)\nজরুরিতা: জরুরি',
      status: BloodNeedStatus.ACTIVE,
      linkedNoticeId: '',
      fulfilledBy: '',
      fulfilledByName: '',
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(180),
    },
  ];

  const aidCases: AidCaseRecord[] = [
    {
      id: 'aid-1',
      publicTitle: 'শীতবস্ত্র বিতরণ ২০২৬',
      isPrivate: false,
      type: AidCaseType.POOR_FAMILY,
      description: 'অসহায় ৩০টি পরিবারের মাঝে কম্বল বিতরণ কর্মসূচি।',
      targetAmount: 20000,
      fundId: 'social',
      hasPhoto: false,
      photoConsent: true,
      status: AidCaseStatus.OPEN,
      closingNote: '',
      closingAmountGiven: 0,
      closingDate: '',
      closedBy: '',
      closedByName: '',
      linkedNoticeId: '',
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(8000),
    },
  ];

  const activities: SocialActivityRecord[] = [
    {
      id: 'act-1',
      name: 'বৃক্ষরোপণ কর্মসূচি ২০২৬',
      type: SocialActivityType.TREE_PLANTING,
      date: isoOffsetDays(-30),
      place: 'স্কুল সড়ক ও মাঠপাড়',
      details: 'অবস্থা: সম্পন্ন\n১২০টি ফলজ ও বনজ চারা রোপণ করা হয়েছে।',
      budget: 5000,
      fundId: 'social',
      beneficiaryCount: 120,
      beneficiaryLabel: 'চারা',
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(45000),
    },
  ];

  const elections: ElectionRecord[] = [
    {
      id: 'elec-1',
      name: 'বার্ষিক কমিটি নির্বাচন ২০২৬',
      term: '২০২৬–২০২৭',
      nominationEndDate: isoOffsetDays(-2),
      votingStartAt: `${isoOffsetDays(0)}T08:00`,
      votingEndAt: `${isoOffsetDays(3)}T22:00`,
      status: ElectionStatus.VOTING,
      posts: DEFAULT_COMMITTEE_POSTS.slice(0, 3),
      voterCount: 12,
      unaccountedMemberCount: 0,
      parentElectionId: '',
      reVotePostTitle: '',
      closedEarly: false,
      closeReason: '',
      closedBy: '',
      closedByName: '',
      cancelReason: '',
      cancelledBy: '',
      cancelledByName: '',
      handoverDone: false,
      handoverBy: '',
      handoverByName: '',
      handoverNoticeId: '',
      handoverNote: '',
      createdBy: 'uid-demo-m1',
      createdByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(6000),
    },
  ];

  const candidates: ElectionCandidate[] = [
    { id: 'cand-1', electionId: 'elec-1', postId: 'post_president', postTitle: 'সভাপতি', memberId: 'demo-m1', memberNumber: 'BGSC-০০১', name: 'তানভীর আহমেদ', symbol: 'তারা', statement: 'স্বচ্ছ ও গতিশীল ক্লাব পরিচালনা', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'demo', createdByName: 'তানভীর আহমেদ', createdAt: tsAgo(5000) },
    { id: 'cand-2', electionId: 'elec-1', postId: 'post_president', postTitle: 'সভাপতি', memberId: 'demo-m6', memberNumber: 'BGSC-০০৬', name: 'সাকিবুল আলম', symbol: 'সূর্য', statement: 'যুবসমাজের জন্য আরও ক্রীড়া আয়োজন', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'demo', createdByName: 'সাকিবুল আলম', createdAt: tsAgo(5000) },
  ];

  const committeeHistory: CommitteeHistoryRecord[] = [
    {
      id: 'ch-1',
      electionId: 'old-elec',
      electionName: 'কমিটি ২০২৫',
      term: '২০২৫–২০২৬',
      fromLabel: 'জানুয়ারি ২০২৫',
      toDate: '2025-12-31',
      members: members.slice(0, 5).map((m) => ({
        memberId: m.id,
        memberNumber: m.memberNumber,
        name: m.name,
        role: m.role,
        roleLabel: ROLE_META[m.role].label,
      })),
      handoverBy: 'uid-demo-m1',
      handoverByName: 'তানভীর আহমেদ',
      note: 'সফল মেয়াদ সম্পন্ন',
      createdAt: tsAgo(50000),
    },
  ];

  const polls: PollRecord[] = [
    {
      id: 'poll-1',
      question: 'আগামী শুক্রবার বার্ষিক পিকনিক কোথায় আয়োজন করা ভালো হবে?',
      options: [
        { id: 'opt-1', text: 'গাজীপুর রিসোর্ট' },
        { id: 'opt-2', text: 'নরসিংদী ড্রিম হলিডে পার্ক' },
        { id: 'opt-3', text: 'সোনারগাঁও লোকশিল্প জাদুঘর' },
      ],
      endDate: isoOffsetDays(5),
      audience: PollAudience.ALL,
      resultVisibility: PollResultVisibility.AFTER_VOTE,
      privacy: PollPrivacy.PUBLIC,
      allowVoteChange: true,
      linkedNoticeId: '',
      status: PollStatus.OPEN,
      closedReason: '',
      createdBy: 'uid-demo-m2',
      createdByName: 'নাফিসা ইসলাম',
      createdAt: tsAgo(1200),
    },
  ];

  const albums: GalleryAlbumRecord[] = [
    {
      id: 'alb-1',
      name: 'রক্তের গ্রুপ নির্ণয় ক্যাম্প ২০২৬',
      date: isoOffsetDays(-14),
      description: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় কর্মসূচির স্মৃতি',
      visibility: AlbumVisibility.ALL,
      linkedType: AlbumLinkedType.SOCIAL,
      linkedId: 'act-1',
      linkedTitle: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয়',
      coverPhotoId: '',
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(20000),
    },
  ];

  const historyEntries: ClubHistoryEntryRecord[] = [
    {
      id: 'hist-1',
      date: '2023-01-10',
      year: '২০২৩',
      title: 'ক্লাবের আনুষ্ঠানিক পথচলা শুরু',
      details: '১২ জন প্রতিষ্ঠাতা সদস্য নিয়ে এলাকার উন্নয়ন ও খেলাধুলার লক্ষ্যে ক্লাব প্রতিষ্ঠিত হয়।',
      photoDataUrl: '',
      galleryPhotoId: '',
      createdBy: 'uid-demo-m1',
      createdByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(100000),
    },
  ];

  const awards: ClubAwardRecord[] = [
    {
      id: 'aw-1',
      title: 'শ্রেষ্ঠ স্বেচ্ছাসেবী সংগঠন ২০২৫',
      recipientType: AwardRecipientType.CLUB,
      recipientMemberId: '',
      recipientName: clubNameBn,
      awardedDate: '2025-12-16',
      sourceLabel: 'উপজেলা যুব উন্নয়ন',
      photoDataUrl: '',
      linkedTournamentId: '',
      linkedTournamentAwardKey: '',
      note: 'সামাজিক কাজে বিশেষ অবদানের জন্য',
      createdBy: 'uid-demo-m1',
      createdByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(60000),
    },
  ];

  const lostFoundPosts: LostFoundPostRecord[] = [
    {
      id: 'lf-1',
      kind: LostFoundKind.FOUND,
      itemName: 'কালো ছাতা',
      description: 'গত সভার পর ক্লাব কক্ষে পাওয়া গেছে।',
      photoDataUrl: '',
      whereWhen: 'ক্লাব অফিস, গতকাল',
      contactPhone: '01700000002',
      status: LostFoundStatus.OPEN,
      resolveNote: '',
      linkedNoticeId: '',
      authorUid: 'uid-demo-m2',
      authorName: 'নাফিসা ইসলাম',
      createdAt: tsAgo(900),
    },
  ];

  const complaints: ComplaintRecord[] = [
    {
      id: 'cmp-1',
      subject: 'মাঠের লাইট মেরামত প্রয়োজন',
      details: 'সন্ধ্যার অনুশীলনে পূর্ব দিকের লাইটটি কাজ করছে না।',
      category: ComplaintCategory.FACILITY,
      anonymous: false,
      authorUid: 'uid-demo-m6',
      authorName: 'সাকিবুল আলম',
      status: ComplaintStatus.NEW,
      committeeNote: '',
      replies: [],
      createdAt: tsAgo(600),
    },
  ];

  const applications: MemberApplicationRecord[] = [
    {
      id: 'app-1',
      name: 'মেহেদী হাসান',
      mobile: '01700000021',
      mobileNormalized: '01700000021',
      email: 'mehedi@example.com',
      bloodGroup: 'B+',
      address: 'মিরপুর ৬, ঢাকা',
      profession: 'শিক্ষার্থী',
      reason: 'ক্লাবের ক্রীড়া ও সামাজিক কাজে যুক্ত হতে চাই।',
      hasPhoto: false,
      photoDataUrl: '',
      status: ApplicationStatus.PENDING,
      reviewedBy: '',
      reviewedByName: '',
      rejectReason: '',
      createdMemberId: '',
      createdMemberNumber: '',
      requestedRole: ClubRole.MEMBER,
      assignedRole: '',
      chandaStartMonth: currentMonth,
      createdAt: tsAgo(320),
    },
    {
      id: 'app-2',
      name: 'নুসরাত জাহান',
      mobile: '01700000022',
      mobileNormalized: '01700000022',
      email: 'nusrat@example.com',
      bloodGroup: 'O+',
      address: 'উত্তরা, ঢাকা',
      profession: 'স্নাতক শিক্ষার্থী',
      reason: 'স্বেচ্ছাসেবী ও রক্তদান কার্যক্রমে অংশগ্রহণ করতে আগ্রহী।',
      hasPhoto: false,
      photoDataUrl: '',
      status: ApplicationStatus.PENDING,
      reviewedBy: '',
      reviewedByName: '',
      rejectReason: '',
      createdMemberId: '',
      createdMemberNumber: '',
      requestedRole: ClubRole.MEMBER,
      assignedRole: '',
      chandaStartMonth: currentMonth,
      createdAt: tsAgo(940),
    },
  ];

  const feedPosts: ClubPost[] = [
    {
      id: 'fp-1',
      clubId: 'demo-club',
      clubNameBn,
      clubSlug: 'demo',
      clubLogoUrl: '',
      authorUid: 'uid-demo-m5',
      authorName: 'ফারহানা আক্তার',
      authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'club',
      sourceType: 'social',
      sourceId: 'soc-1',
      title: 'শীতবস্ত্র বিতরণ প্রস্তুতি প্রতিবেদন',
      text: '৩০টি অসহায় পরিবারের তালিকা চূড়ান্ত করা হয়েছে। স্বেচ্ছাসেবক দল সকাল ৮:৩০টায় উপস্থিত থাকবেন। অনুদানের জন্য সকলকে ধন্যবাদ!',
      photoDataUrl: '',
      likeCount: 9,
      commentCount: 2,
      archived: false,
      createdAt: tsAgo(140),
    },
    {
      id: 'fp-2',
      clubId: 'demo-club',
      clubNameBn,
      clubSlug: 'demo',
      clubLogoUrl: '',
      authorUid: 'uid-demo-m4',
      authorName: 'মাহমুদুল হাসান',
      authorRole: ClubRole.SPORTS_SECRETARY,
      visibility: 'public',
      sourceType: 'match',
      sourceId: 'match-1',
      title: 'নববর্ষ প্রীতি ফুটবল টুর্নামেন্টের দল ঘোষণা',
      text: 'ক্লাবের সবুজ একাদশ অনুশীলন শুরু করেছে। আগ্রহী সদস্যরা ক্রীড়া সম্পাদকের সাথে যোগাযোগ করুন।',
      photoDataUrl: '',
      likeCount: 11,
      commentCount: 3,
      archived: false,
      createdAt: tsAgo(1100),
    },
    {
      id: 'fp-3',
      clubId: 'demo-club',
      clubNameBn,
      clubSlug: 'demo',
      clubLogoUrl: '',
      authorUid: 'uid-demo-m3',
      authorName: 'রাশেদ করিম',
      authorRole: ClubRole.CASHIER,
      visibility: 'club',
      sourceType: 'report',
      sourceId: 'rep-month',
      title: 'চলতি মাসের তহবিল ও চাঁদা সারাংশ',
      text: 'স্বচ্ছতা বজায় রাখতে চলতি মাসের সকল আয়-ব্যয়ের হিসাব হালনাগাদ করা হয়েছে। বকেয়া চাঁদা দ্রুত পরিশোধের অনুরোধ।',
      photoDataUrl: '',
      likeCount: 8,
      commentCount: 1,
      archived: false,
      createdAt: tsAgo(2800),
    },
  ];

  const shellNotifications: DemoClubNotification[] = [
    {
      id: 'sn-1',
      clubId: 'demo-club',
      recipientUid: '',
      audience: 'all',
      type: 'notice',
      title: 'বার্ষিক সাধারণ সভার নোটিশ প্রকাশিত হয়েছে',
      body: 'আগামী শুক্রবার বিকেল ৪টায় ক্লাব প্রাঙ্গণে সভা।',
      linkTo: '/notices/not-1',
      readByUids: [],
      createdBy: 'uid-demo-m2',
      createdByName: 'নাফিসা ইসলাম',
      createdAt: tsAgo(220),
    },
    {
      id: 'sn-2',
      clubId: 'demo-club',
      recipientUid: '',
      audience: 'committee',
      type: 'approval',
      title: '৭,৫০০ টাকার নতুন ব্যয়ের অনুমোদন অনুরোধ',
      body: 'শীতবস্ত্র বিতরণের জন্য ৩০টি কম্বল ক্রয়।',
      linkTo: '/finance/approvals',
      readByUids: [],
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(240),
    },
  ];

  const notifications: DemoClubNotification[] = [
    {
      id: 'ntf-1',
      clubId: 'demo-club',
      recipientUid: '',
      type: 'notice',
      title: 'বার্ষিক সাধারণ সভার নোটিশ প্রকাশিত হয়েছে',
      body: 'আগামী শুক্রবার বিকেল ৪টায় ক্লাব প্রাঙ্গণে সভা।',
      audience: 'all',
      linkTo: '/notices/not-1',
      readByUids: [],
      createdBy: 'uid-demo-m2',
      createdByName: 'নাফিসা ইসলাম',
      createdAt: tsAgo(220),
    },
    {
      id: 'ntf-2',
      clubId: 'demo-club',
      recipientUid: '',
      type: 'reminder',
      title: 'জরুরি A+ রক্তের প্রয়োজন',
      body: 'সোহরাওয়ার্দী হাসপাতালে ১ ব্যাগ A+ রক্ত প্রয়োজন।',
      audience: 'all',
      linkTo: '/social',
      readByUids: [],
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(180),
    },
    {
      id: 'ntf-3',
      clubId: 'demo-club',
      recipientUid: '',
      type: 'approval',
      title: 'নতুন ২টি সদস্য আবেদন অপেক্ষমাণ',
      body: 'মেহেদী হাসান ও নুসরাত জাহানের আবেদন পর্যালোচনা করুন।',
      audience: 'committee',
      linkTo: '/applications',
      readByUids: [],
      createdBy: 'system',
      createdByName: 'সিস্টেম',
      createdAt: tsAgo(320),
    },
  ];

  const tasks: DemoTaskRecord[] = [
    {
      id: 'tsk-1',
      clubId: 'demo-club',
      title: 'শীতবস্ত্র বিতরণের ব্যানার প্রস্তুত করা',
      description: 'বিতরণ অনুষ্ঠানের জন্য ৬x৪ ফিট ব্যানার ছাপা ও টানানো।',
      assigneeMemberId: 'demo-m2',
      assigneeUid: 'uid-demo-m2',
      assigneeName: 'নাফিসা ইসলাম',
      dueDate: isoOffsetDays(2),
      priority: 'high',
      status: 'in_progress',
      reminderSentAt: null,
      createdBy: 'uid-demo-m1',
      createdByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(900),
      updatedAt: tsAgo(200),
    },
    {
      id: 'tsk-2',
      clubId: 'demo-club',
      title: 'বকেয়া চাঁদার রিমাইন্ডার পাঠানো',
      description: 'চলতি মাসের বকেয়া সদস্যদের তালিকা তৈরি ও জানানো।',
      assigneeMemberId: 'demo-m3',
      assigneeUid: 'uid-demo-m3',
      assigneeName: 'রাশেদ করিম',
      dueDate: isoOffsetDays(3),
      priority: 'medium',
      status: 'todo',
      reminderSentAt: null,
      createdBy: 'uid-demo-m1',
      createdByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(600),
      updatedAt: tsAgo(600),
    },
    {
      id: 'tsk-3',
      clubId: 'demo-club',
      title: 'কম্বল প্যাকেজিং সম্পন্ন করা',
      description: '৩০টি পরিবারের জন্য কম্বল আলাদা করে প্রস্তুত করা।',
      assigneeMemberId: 'demo-m5',
      assigneeUid: 'uid-demo-m5',
      assigneeName: 'ফারহানা আক্তার',
      dueDate: isoOffsetDays(1),
      priority: 'high',
      status: 'done',
      reminderSentAt: null,
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(1500),
      updatedAt: tsAgo(120),
    },
    {
      id: 'tsk-4',
      clubId: 'demo-club',
      title: 'টুর্নামেন্টের ট্রফি নিশ্চিত করা',
      description: 'চ্যাম্পিয়ন ও রানার্সআপ ট্রফির অর্ডার নিশ্চিত করা।',
      assigneeMemberId: 'demo-m4',
      assigneeUid: 'uid-demo-m4',
      assigneeName: 'মাহমুদুল হাসান',
      dueDate: isoOffsetDays(7),
      priority: 'low',
      status: 'todo',
      reminderSentAt: null,
      createdBy: 'uid-demo-m4',
      createdByName: 'মাহমুদুল হাসান',
      createdAt: tsAgo(400),
      updatedAt: tsAgo(400),
    },
  ];

  const campaigns: DemoFundraisingCampaign[] = [
    {
      id: 'cmpg-1',
      clubId: 'demo-club',
      title: 'শীতবস্ত্র বিতরণ ২০২৬',
      description: 'অসহায় পরিবারের জন্য ১০০টি কম্বল সংগ্রহ',
      targetAmount: 40000,
      raisedAmount: 27500,
      fundId: 'social',
      deadline: isoOffsetDays(14),
      status: 'active',
      showOnPublicPage: true,
      sponsors: [],
      createdBy: 'uid-demo-m5',
      createdByName: 'ফারহানা আক্তার',
      createdAt: tsAgo(8000),
    },
    {
      id: 'cmpg-2',
      clubId: 'demo-club',
      title: 'ক্রীড়া সামগ্রী তহবিল',
      description: 'নতুন জার্সি ও অনুশীলন সরঞ্জাম',
      targetAmount: 20000,
      raisedAmount: 14800,
      fundId: 'sports',
      deadline: isoOffsetDays(25),
      status: 'active',
      showOnPublicPage: false,
      sponsors: [],
      createdBy: 'uid-demo-m4',
      createdByName: 'মাহমুদুল হাসান',
      createdAt: tsAgo(12000),
    },
  ];

  const campaignDonations: DemoFundraisingDonation[] = [
    {
      id: 'cd-1',
      clubId: 'demo-club',
      campaignId: 'cmpg-1',
      campaignTitle: 'শীতবস্ত্র বিতরণ ২০২৬',
      donorName: 'কামরুল হাসান',
      donorType: 'outside',
      memberId: '',
      amount: 5000,
      date: isoOffsetDays(-3),
      paymentMethod: 'bKash',
      anonymous: false,
      fundId: 'social',
      moneyEntryId: '',
      note: 'শীতবস্ত্র অনুদান',
      createdBy: 'uid-demo-m3',
      createdByName: 'রাশেদ করিম',
      createdAt: tsAgo(4200),
    },
    {
      id: 'cd-2',
      clubId: 'demo-club',
      campaignId: 'cmpg-1',
      campaignTitle: 'শীতবস্ত্র বিতরণ ২০২৬',
      donorName: 'নাম প্রকাশে অনিচ্ছুক',
      donorType: 'outside',
      memberId: '',
      amount: 3000,
      date: isoOffsetDays(-5),
      paymentMethod: 'Nagad',
      anonymous: true,
      fundId: 'social',
      moneyEntryId: '',
      note: '',
      createdBy: 'uid-demo-m3',
      createdByName: 'রাশেদ করিম',
      createdAt: tsAgo(7200),
    },
  ];

  const vaultDocs: DemoVaultDocument[] = [
    {
      id: 'vd-1',
      clubId: 'demo-club',
      title: 'বার্ষিক সভার রেজুলেশন ২০২৫',
      category: 'minutes',
      visibility: 'all',
      description: 'সর্বসম্মতিক্রমে গৃহীত বার্ষিক সভার সিদ্ধান্তসমূহ',
      versionLabel: 'v1.0',
      versionNote: '২০২৫-১২-২০',
      fileUrl: '',
      fileName: 'resolution-2025.pdf',
      dataUrl: '',
      archived: false,
      uploadedByUid: 'uid-demo-m2',
      uploadedByName: 'নাফিসা ইসলাম',
      createdAt: tsAgo(20000),
    },
    {
      id: 'vd-2',
      clubId: 'demo-club',
      title: 'ক্লাবের গঠনতন্ত্র (সংশোধিত)',
      category: 'constitution',
      visibility: 'all',
      description: 'ধারা ১–১৫ সংবলিত সংশোধিত গঠনতন্ত্র',
      versionLabel: 'v2.0',
      versionNote: '২০২৪-০৬-১৫',
      fileUrl: '',
      fileName: 'constitution-v2.pdf',
      dataUrl: '',
      archived: false,
      uploadedByUid: 'uid-demo-m1',
      uploadedByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(80000),
    },
  ];

  const assets: DemoClubAsset[] = [
    {
      id: 'ast-1',
      clubId: 'demo-club',
      name: 'মাইক ও সাউন্ড বক্স',
      category: 'ইলেকট্রনিক্স',
      qtyTotal: 2,
      qtyOut: 0,
      condition: 'good',
      unitValue: 6500,
      location: 'অফিস কক্ষ',
      note: 'সভা ও অনুষ্ঠানের জন্য',
      archived: false,
      createdBy: 'uid-demo-m1',
      createdByName: 'তানভীর আহমেদ',
      createdAt: tsAgo(25000),
    },
    {
      id: 'ast-2',
      clubId: 'demo-club',
      name: 'সাদা প্লাস্টিক চেয়ার',
      category: 'আসবাবপত্র',
      qtyTotal: 25,
      qtyOut: 4,
      condition: 'good',
      unitValue: 450,
      location: 'হলরুম',
      note: 'সকল অনুষ্ঠানে ব্যবহৃত',
      archived: false,
      createdBy: 'uid-demo-m2',
      createdByName: 'নাফিসা ইসলাম',
      createdAt: tsAgo(20000),
    },
  ];

  return {
    clubProfile,
    members,
    memberOnlineMap,
    allUsers,
    preApprovedList: [],
    funds,
    entries,
    audits,
    expenseRequests,
    chandaSettings: {
      amount: 200,
      fundId: 'main',
      effectiveFromMonth: prevMonth3,
      updatedBy: 'uid-demo-m1',
    },
    approvalSettings: {
      threshold: DEFAULT_APPROVAL_THRESHOLD,
      updatedBy: 'uid-demo-m1',
    },
    notices,
    readsByNotice,
    meetings,
    rsvpsByMeeting,
    attendanceByMeeting,
    decisions,
    events,
    volunteersByEvent,
    attendanceByEvent,
    roomMeta,
    readStates,
    chatMessagesByRoom: {
      [ChatRoomId.GENERAL]: generalChatMessages,
      [ChatRoomId.COMMITTEE]: committeeChatMessages,
    },
    players,
    teams,
    matches,
    inventoryItems,
    inventoryIssues,
    inventoryPurchases,
    inventoryRepairs,
    buyList,
    donors,
    donations,
    bloodNeeds,
    aidCases,
    activities,
    elections,
    candidates,
    committeeHistory,
    polls,
    albums,
    historyEntries,
    awards,
    lostFoundPosts,
    complaints,
    applications,
    feedPosts,
    notifications,
    shellNotifications,
    tasks,
    campaigns,
    campaignDonations,
    vaultDocs,
    assets,
    incomeCategories: [...DEFAULT_INCOME_CATEGORIES],
    expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
    currentMonth,
  };
}
