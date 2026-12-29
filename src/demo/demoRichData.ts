import { Timestamp } from 'firebase/firestore';
import {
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
  type ChandaWaiverRecord,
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
  type EventPhotoRecord,
  type EventRecord,
  type EventVolunteerRecord,
} from '../types/event';
import {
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
  type InventoryAdjustmentRecord,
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
  type AidCasePrivateRecord,
  type AidCaseRecord,
  type BloodDonationRecord,
  type BloodDonorRecord,
  type BloodNeedRecord,
  type SocialActivityPhotoRecord,
  type SocialActivityRecipientRecord,
  type SocialActivityRecord,
  type SocialActivityVolunteerRecord,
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
  type ElectionBallot,
  type ElectionCandidate,
  type ElectionRecord,
  type ElectionVoterMark,
  type ElectionVoterSnapshot,
  type PollBallot,
  type PollPublicVote,
  type PollRecord,
  type PollSuggestionRecord,
  type PollVoterMark,
} from '../types/election';
import {
  AlbumLinkedType,
  AlbumVisibility,
  AwardRecipientType,
  ComplaintCategory,
  ComplaintStatus,
  LostFoundKind,
  LostFoundStatus,
  type ClubAwardRecord,
  type ClubHistoryEntryRecord,
  type ComplaintRecord,
  type GalleryAlbumRecord,
  type GalleryPhotoRecord,
  type LostFoundPostRecord,
} from '../types/gallery';
import {
  ApplicationStatus,
  type MemberApplicationRecord,
} from '../types/cardApplication';
import type {
  SmsBatchRecord,
  SmsDraftRecord,
  SmsSettingsRecord,
  SmsTemplateRecord,
} from '../types/sms';
import type {
  TournamentFixtureRecord,
  TournamentRecord,
  TournamentTeamEntryRecord,
  TournamentTeamSecretRecord,
} from '../types/tournament';
import type {
  BirthdayWishLog,
  ConstitutionAck,
  ConstitutionDoc,
  DuesPaymentProof,
  DuesReminderLog,
  ReliefDistribution,
  SponsorRecord,
  TrainingCourse,
} from '../types/features2';
import type { ClubPost, ClubPostComment } from '../types/feed';
import type { ClubPermissionMatrix, RoleChangeHistoryEntry } from '../lib/roleGovernance';
import type { AccessGrantLogEntry, ClubAccessConfig } from '../lib/accessControl';
import type { ChatSeenDisplayItem } from '../lib/chatSeen';
import {
  buildMemberChandaLedger,
  getCurrentMonth,
  type MemberChandaLedger,
} from '../lib/finance';
import { buildOwnerMonthlyReport } from '../lib/clubFeed';
import {
  buildUniversalReport,
  normalizeMonthlyReportToUniversal,
  type ClubReportDataset,
} from '../lib/allReports';
import { ROLE_META } from '../lib/roles';
import {
  DEMO_IMAGES,
  buildDemoExtendedSections,
  buildDemoMembersAndUsers,
  clampMonthDay,
  isoOffsetDays,
  monthOffset,
  tsAgo,
  type DemoAlumniRecord,
  type DemoAttendanceRecord,
  type DemoAuditLogRecord,
  type DemoCommitteeTermEntry,
  type DemoLibraryBook,
  type DemoLibraryLoan,
  type DemoMonthlyHonorRecord,
  type DemoVolunteerSlotRecord,
} from './demoExtraData';

export { DEMO_IMAGES };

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
  linkedAidCaseId?: string;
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
  clubLogoUrl: string;
  members: MemberRecord[];
  memberOnlineMap: Record<string, { online: boolean; lastActiveMs: number }>;
  allUsers: UserProfile[];
  preApprovedList: PreApprovedInvite[];
  funds: FundRecord[];
  entries: MoneyEntryRecord[];
  chandaWaivers: ChandaWaiverRecord[];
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
  eventCoversMap: Record<string, string>;
  eventPhotosByEvent: Record<string, EventPhotoRecord[]>;
  volunteersByEvent: Record<string, EventVolunteerRecord[]>;
  attendanceByEvent: Record<string, EventAttendanceRecord[]>;
  roomMeta: Partial<Record<ChatRoomId, ChatRoomRecord>>;
  readStates: Partial<Record<ChatRoomId, ChatReadStateRecord>>;
  chatMessagesByRoom: Record<ChatRoomId, ChatMessageRecord[]>;
  chatPhotoMap: Record<string, string>;
  buildChatSeenDetailsForMessage: (
    msg: ChatMessageRecord,
    isCommitteeRoom: boolean,
  ) => { seen: ChatSeenDisplayItem[]; unseen: ChatSeenDisplayItem[] };
  players: SportsPlayerRecord[];
  teams: SportsTeamRecord[];
  matches: SportsMatchRecord[];
  tournaments: TournamentRecord[];
  tournamentTeamEntries: TournamentTeamEntryRecord[];
  tournamentTeamSecretsMap: Record<string, TournamentTeamSecretRecord>;
  tournamentFixtures: TournamentFixtureRecord[];
  inventoryItems: InventoryItemRecord[];
  inventoryIssues: InventoryIssueRecord[];
  inventoryPurchases: InventoryPurchaseRecord[];
  inventoryRepairs: InventoryRepairRecord[];
  inventoryAdjustments: InventoryAdjustmentRecord[];
  buyList: InventoryBuyListItemRecord[];
  donors: BloodDonorRecord[];
  donations: BloodDonationRecord[];
  bloodNeeds: BloodNeedRecord[];
  aidCases: AidCaseRecord[];
  aidCasePrivateMap: Record<string, AidCasePrivateRecord>;
  aidCasePhotoMap: Record<string, string>;
  donorNoteMap: Record<string, string>;
  activities: SocialActivityRecord[];
  activityVolunteers: SocialActivityVolunteerRecord[];
  activityPhotos: SocialActivityPhotoRecord[];
  activityRecipients: SocialActivityRecipientRecord[];
  elections: ElectionRecord[];
  candidates: ElectionCandidate[];
  electionVoterMarks: ElectionVoterMark[];
  electionSnapshotsById: Record<string, ElectionVoterSnapshot>;
  electionBallotsById: Record<string, ElectionBallot[]>;
  committeeHistory: CommitteeHistoryRecord[];
  committeeTerms: DemoCommitteeTermEntry[];
  polls: PollRecord[];
  pollVoterMarks: PollVoterMark[];
  pollBallotsById: Record<string, PollBallot[]>;
  pollPublicVotesById: Record<string, PollPublicVote[]>;
  pollSuggestions: PollSuggestionRecord[];
  albums: GalleryAlbumRecord[];
  galleryPhotos: GalleryPhotoRecord[];
  galleryFullMap: Record<string, string>;
  historyEntries: ClubHistoryEntryRecord[];
  awards: ClubAwardRecord[];
  lostFoundPosts: LostFoundPostRecord[];
  complaints: ComplaintRecord[];
  applications: MemberApplicationRecord[];
  feedPosts: ClubPost[];
  feedLikedPostIds: string[];
  feedCommentsByPost: Record<string, ClubPostComment[]>;
  feedCommentsList: ClubPostComment[];
  notifications: DemoClubNotification[];
  shellNotifications: DemoClubNotification[];
  tasks: DemoTaskRecord[];
  attendanceRecords: DemoAttendanceRecord[];
  volunteerSlots: DemoVolunteerSlotRecord[];
  monthlyHonors: DemoMonthlyHonorRecord[];
  campaigns: DemoFundraisingCampaign[];
  campaignDonations: DemoFundraisingDonation[];
  vaultDocs: DemoVaultDocument[];
  assets: DemoClubAsset[];
  alumni: DemoAlumniRecord[];
  sponsors: SponsorRecord[];
  trainingCourses: TrainingCourse[];
  reliefDrives: ReliefDistribution[];
  libraryBooks: DemoLibraryBook[];
  libraryLoans: DemoLibraryLoan[];
  constitutionDoc: ConstitutionDoc;
  constitutionAcks: ConstitutionAck[];
  clubAuditLogs: DemoAuditLogRecord[];
  duesProofs: DuesPaymentProof[];
  duesReminders: DuesReminderLog[];
  smsSettings: SmsSettingsRecord;
  smsTemplates: SmsTemplateRecord[];
  smsBatches: SmsBatchRecord[];
  smsDrafts: SmsDraftRecord[];
  roleChangeHistory: RoleChangeHistoryEntry[];
  permissionMatrix: ClubPermissionMatrix;
  accessConfig: ClubAccessConfig;
  accessGrantLogs: AccessGrantLogEntry[];
  birthdayWishLogs: BirthdayWishLog[];
  incomeCategories: string[];
  expenseCategories: string[];
  currentMonth: string;
}

export function buildDemoRichDataset(rawClubName?: string): DemoRichDataset {
  const clubId = 'demo-club';
  const clubNameBn = (rawClubName || '').trim() || 'ডেমো ক্লাব';
  const clubNameEn = 'Demo Club';
  const currentMonth = getCurrentMonth();
  const prevMonth1 = monthOffset(-1);
  const prevMonth2 = monthOffset(-2);
  const prevMonth3 = monthOffset(-3);
  const prevMonth4 = monthOffset(-4);
  const prevMonth5 = monthOffset(-5);
  const nextMonth1 = monthOffset(1);
  const todayIso = isoOffsetDays(0);

  // =========================================================================
  // 1. 64 MEMBERS, ONLINE PRESENCE, USERS (PENDING + APPROVED + REJECTED), INVITES
  // =========================================================================
  const { members, memberOnlineMap, allUsers, preApprovedList } = buildDemoMembersAndUsers();

  const clubProfile: ClubProfile = {
    nameEn: clubNameEn,
    nameBn: clubNameBn,
    address: 'মিরপুর ১০, রোড ৪, ঢাকা-১২১৬',
    foundedDate: '২০২২',
    about: 'যুবসমাজের ঐক্য, নিয়মিত ক্রীড়া চর্চা, রক্তদান এবং মানবিক সেবায় নিবেদিত একটি সামাজিক ও ক্রীড়া সংগঠন।',
    hasLogo: true,
    bkashNumber: '01711-000001',
    updatedBy: 'uid-demo-m1',
    updatedAt: tsAgo(60),
  };

  // =========================================================================
  // 2. FINANCE (4 Funds, 6 Months, ~175 Entries, Chanda Paid/Partial/Advance/Waived/Due, Requests, Audits)
  // =========================================================================
  const funds: FundRecord[] = [
    { id: 'main', name: 'মূল তহবিল', color: 'emerald', isDefault: true, hasOpeningBalance: true, sortOrder: 1, createdBy: 'uid-demo-m3', updatedBy: 'uid-demo-m3', createdAt: tsAgo(180000) },
    { id: 'sports', name: 'খেলার তহবিল', color: 'orange', isDefault: true, hasOpeningBalance: true, sortOrder: 2, createdBy: 'uid-demo-m3', updatedBy: 'uid-demo-m3', createdAt: tsAgo(180000) },
    { id: 'social', name: 'সামাজিক তহবিল', color: 'rose', isDefault: true, hasOpeningBalance: true, sortOrder: 3, createdBy: 'uid-demo-m3', updatedBy: 'uid-demo-m3', createdAt: tsAgo(180000) },
    { id: 'emergency', name: 'জরুরি তহবিল', color: 'amber', isDefault: true, hasOpeningBalance: true, sortOrder: 4, createdBy: 'uid-demo-m3', updatedBy: 'uid-demo-m3', createdAt: tsAgo(180000) },
  ];

  const entries: MoneyEntryRecord[] = [
    // Opening balances (5 months ago)
    { id: 'ent-op1', type: MoneyEntryType.OPENING, amount: 48500, date: `${prevMonth5}-01`, fundId: 'main', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'মূল তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'পূর্ববর্তী প্রান্তিকের উদ্বৃত্ত জের', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(215000) },
    { id: 'ent-op2', type: MoneyEntryType.OPENING, amount: 18200, date: `${prevMonth5}-01`, fundId: 'sports', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'খেলার তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'ক্রীড়া সামগ্রী ও মাঠ তহবিল জের', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(215000) },
    { id: 'ent-op3', type: MoneyEntryType.OPENING, amount: 26400, date: `${prevMonth5}-01`, fundId: 'social', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'সামাজিক তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'মানবিক সহায়তা তহবিল জের', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(215000) },
    { id: 'ent-op4', type: MoneyEntryType.OPENING, amount: 15000, date: `${prevMonth5}-01`, fundId: 'emergency', toFundId: '', category: 'শুরুর ব্যালেন্স', personName: 'জরুরি তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'আপৎকালীন রিজার্ভ তহবিল জের', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(215000) },
  ];

  // Historical 5 months chanda across early/mid members (keeps ledger crystal clear and ~100+ chanda entries)
  const historicalMonths = [prevMonth5, prevMonth4, prevMonth3, prevMonth2, prevMonth1];
  historicalMonths.forEach((ym, mIdx) => {
    const payersCount = mIdx === 4 ? 38 : mIdx === 3 ? 34 : 26 + mIdx * 2;
    const eligibleSlice = members
      .filter((m) => m.status === MemberStatus.ACTIVE && (m.chandaStartMonth || '2000-01') <= ym)
      .slice(0, payersCount);
    eligibleSlice.forEach((m, i) => {
      entries.push({
        id: `ent-ch-${ym}-${m.id}`,
        type: MoneyEntryType.CHANDA,
        amount: 200,
        date: clampMonthDay(ym, 2 + (i % 24)),
        fundId: 'main',
        toFundId: '',
        category: 'চাঁদা',
        personName: m.name,
        memberId: m.id,
        chandaMonth: ym,
        paymentMethod: (i % 3 === 0 ? 'bKash' : i % 3 === 1 ? 'Cash' : 'Nagad') as MoneyEntryRecord['paymentMethod'],
        note: `${ym} মাসের নিয়মিত চাঁদা`,
        hasReceipt: false,
        status: MoneyEntryStatus.ACTIVE,
        voidReason: '',
        voidedBy: '',
        createdBy: 'uid-demo-m3',
        createdByName: members[2].name,
        updatedBy: 'uid-demo-m3',
        createdAt: tsAgo(195000 - mIdx * 36000 - i * 80),
      });
    });
  });

  // Current month chanda: Paid full (0..37), Partial 100 Tk (38..42), Advance 600 Tk covering next months (43..46), Exempt/Waived (47..50), Unpaid/বকেয়া (51..61)
  members.slice(0, 38).forEach((m, i) => {
    entries.push({
      id: `ent-ch-cur-${m.id}`,
      type: MoneyEntryType.CHANDA,
      amount: 200,
      date: clampMonthDay(currentMonth, 2 + (i % 18)),
      fundId: 'main',
      toFundId: '',
      category: 'চাঁদা',
      personName: m.name,
      memberId: m.id,
      chandaMonth: currentMonth,
      paymentMethod: (i % 3 === 0 ? 'bKash' : i % 3 === 1 ? 'Cash' : 'Nagad') as MoneyEntryRecord['paymentMethod'],
      note: 'চলতি মাসের চাঁদা পরিশোধ',
      hasReceipt: false,
      status: MoneyEntryStatus.ACTIVE,
      voidReason: '',
      voidedBy: '',
      createdBy: 'uid-demo-m3',
      createdByName: members[2].name,
      updatedBy: 'uid-demo-m3',
      createdAt: tsAgo(6500 - i * 95),
    });
  });

  // Partial payers (5 members paid 100 out of 200)
  members.slice(38, 43).forEach((m, i) => {
    entries.push({
      id: `ent-ch-part-${m.id}`,
      type: MoneyEntryType.CHANDA,
      amount: 100,
      date: clampMonthDay(currentMonth, 11 + i),
      fundId: 'main',
      toFundId: '',
      category: 'চাঁদা',
      personName: m.name,
      memberId: m.id,
      chandaMonth: currentMonth,
      paymentMethod: 'Cash',
      note: 'আংশিক চাঁদা জমা (১০০ টাকা বাকি)',
      hasReceipt: false,
      status: MoneyEntryStatus.ACTIVE,
      voidReason: '',
      voidedBy: '',
      createdBy: 'uid-demo-m3',
      createdByName: members[2].name,
      updatedBy: 'uid-demo-m3',
      createdAt: tsAgo(3200 - i * 110),
    });
  });

  // Advance payers (4 members paid 600 Tk covering current + next 2 months)
  members.slice(43, 47).forEach((m, i) => {
    entries.push({
      id: `ent-ch-adv-${m.id}`,
      type: MoneyEntryType.CHANDA,
      amount: 600,
      date: clampMonthDay(currentMonth, 4 + i * 2),
      fundId: 'main',
      toFundId: '',
      category: 'চাঁদা',
      personName: m.name,
      memberId: m.id,
      chandaMonth: currentMonth,
      paymentMethod: 'bKash',
      note: `${currentMonth} ও পরবর্তী ২ মাসের অগ্রিম চাঁদা`,
      hasReceipt: false,
      status: MoneyEntryStatus.ACTIVE,
      voidReason: '',
      voidedBy: '',
      createdBy: 'uid-demo-m3',
      createdByName: members[2].name,
      updatedBy: 'uid-demo-m3',
      createdAt: tsAgo(4800 - i * 120),
    });
  });

  // Waived members (students/medical)
  const chandaWaivers: ChandaWaiverRecord[] = members.slice(47, 51).map((m, i) => ({
    id: `cw-${i + 1}`,
    memberId: m.id,
    month: currentMonth,
    amount: 200,
    reason: i % 2 === 0 ? 'শিক্ষার্থী বিশেষ ছাড় (সভাপতির অনুমোদনে)' : 'চিকিৎসাধীন থাকায় মওকুফ',
    voidedBy: 'uid-demo-m1',
    voidedByName: members[0].name,
    createdAt: tsAgo(5400 - i * 200),
  }));

  // 28 General Income / Expense / Donation / Transfer entries across 6 months + Voided Entry
  const otherEntries: MoneyEntryRecord[] = [
    // Month -5
    { id: 'ent-m5-1', type: MoneyEntryType.INCOME, amount: 15000, date: clampMonthDay(prevMonth5, 10), fundId: 'main', toFundId: '', category: 'অনুদান', personName: 'উপদেষ্টা পরিষদ অনুদান', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'বার্ষিক তহবিল উন্নয়ন অনুদান', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(205000) },
    { id: 'ent-m5-2', type: MoneyEntryType.EXPENSE, amount: 6400, date: clampMonthDay(prevMonth5, 18), fundId: 'main', toFundId: '', category: 'অফিস খরচ', personName: 'আল-মদিনা স্টেশনারি', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'অফিস ফাইল, প্রিন্টিং ও আসবাব মেরামত', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(199000) },
    { id: 'ent-m5-3', type: MoneyEntryType.EXPENSE, amount: 4800, date: clampMonthDay(prevMonth5, 22), fundId: 'sports', toFundId: '', category: 'খেলাধুলা', personName: 'সবুজ মাঠ কর্তৃপক্ষ', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'মাসিক মাঠ সংরক্ষণ ও চুনকাম', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(196000) },

    // Month -4
    { id: 'ent-m4-1', type: MoneyEntryType.DONATION, amount: 18500, date: clampMonthDay(prevMonth4, 7), fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'ড. আসাদুজ্জামান (অ্যালামনাই)', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'ফ্রি মেডিকেল ও চক্ষু ক্যাম্প অনুদান', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', socialActivityId: 'act-5', createdAt: tsAgo(168000) },
    { id: 'ent-m4-2', type: MoneyEntryType.EXPENSE, amount: 11200, date: clampMonthDay(prevMonth4, 15), fundId: 'social', toFundId: '', category: 'সামাজিক কাজ', personName: 'মেডিকেল ল্যাব ও ঔষধ', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'বিনামূল্যে চক্ষু পরীক্ষা ও চশমা বিতরণ', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', socialActivityId: 'act-5', createdAt: tsAgo(162000) },
    { id: 'ent-m4-3', type: MoneyEntryType.INCOME, amount: 9600, date: clampMonthDay(prevMonth4, 21), fundId: 'sports', toFundId: '', category: 'স্পন্সরশিপ', personName: 'আল-আমিন স্পোর্টস হাউস', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'ক্রিকেট প্রীতি সিরিজ স্পন্সর', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(156000) },
    { id: 'ent-m4-4', type: MoneyEntryType.EXPENSE, amount: 5400, date: clampMonthDay(prevMonth4, 25), fundId: 'main', toFundId: '', category: 'অনুষ্ঠান', personName: 'পুনর্মিলনী আপ্যায়ন', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'ক্লাব প্রতিষ্ঠাবার্ষিকী মিলনমেলা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', eventId: 'ev-8', eventName: 'ক্লাব প্রতিষ্ঠাবার্ষিকী ও প্রীতিভোজ', createdAt: tsAgo(151000) },

    // Month -3
    { id: 'ent-m3-1', type: MoneyEntryType.INCOME, amount: 16000, date: clampMonthDay(prevMonth3, 6), fundId: 'sports', toFundId: '', category: 'অনুদান', personName: 'ক্রিকেট টুর্নামেন্ট এন্ট্রি ফি ও স্পন্সর', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ তহবিল', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', tournamentId: 'tourn-2', tournamentName: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ', createdAt: tsAgo(132000) },
    { id: 'ent-m3-2', type: MoneyEntryType.EXPENSE, amount: 13500, date: clampMonthDay(prevMonth3, 19), fundId: 'sports', toFundId: '', category: 'খেলাধুলা', personName: 'টুর্নামেন্ট পুরস্কার ও আম্পায়ারিং', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'ক্রিকেট ট্রফি, বল ও ফাইনাল আয়োজন', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', tournamentId: 'tourn-2', tournamentName: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ', createdAt: tsAgo(124000) },
    { id: 'ent-m3-3', type: MoneyEntryType.DONATION, amount: 14000, date: clampMonthDay(prevMonth3, 12), fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'মেডিনোভা ও স্থানীয় দাতাবৃন্দ', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'শিক্ষা বৃত্তি ও বই বিতরণ সহায়তা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', aidCaseId: 'aid-4', aidCaseTitle: 'মেধাবী শিক্ষার্থী তানজিলের কলেজ ভর্তি', createdAt: tsAgo(128000) },
    { id: 'ent-m3-4', type: MoneyEntryType.EXPENSE, amount: 9500, date: clampMonthDay(prevMonth3, 24), fundId: 'social', toFundId: '', category: 'সামাজিক কাজ', personName: 'তানজিল ও বই বিতরণ', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'ভর্তি ফি ও এক সেট বই প্রদান', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', aidCaseId: 'aid-4', aidCaseTitle: 'মেধাবী শিক্ষার্থী তানজিলের কলেজ ভর্তি', createdAt: tsAgo(119000) },

    // Month -2
    { id: 'ent-m2-1', type: MoneyEntryType.DONATION, amount: 22000, date: clampMonthDay(prevMonth2, 5), fundId: 'emergency', toFundId: '', category: 'অনুদান', personName: 'জরুরি ত্রাণ ও এলাকাবাসী', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'বাড্ডা অগ্নিকাণ্ড ক্ষতিগ্রস্ত পরিবার সহায়তা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', aidCaseId: 'aid-5', aidCaseTitle: 'অগ্নিকাণ্ডে ক্ষতিগ্রস্ত পরিবার পুনর্বাসন', createdAt: tsAgo(98000) },
    { id: 'ent-m2-2', type: MoneyEntryType.EXPENSE, amount: 15000, date: clampMonthDay(prevMonth2, 16), fundId: 'emergency', toFundId: '', category: 'সামাজিক কাজ', personName: 'বাড্ডা ত্রাণ সমন্বয় দল', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: '১২টি ক্ষতিগ্রস্ত পরিবারের মাঝে ত্রাণ বিতরণ', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', aidCaseId: 'aid-5', aidCaseTitle: 'অগ্নিকাণ্ডে ক্ষতিগ্রস্ত পরিবার পুনর্বাসন', createdAt: tsAgo(92000) },
    { id: 'ent-m2-3', type: MoneyEntryType.INCOME, amount: 12000, date: clampMonthDay(prevMonth2, 11), fundId: 'main', toFundId: '', category: 'অনুদান', personName: 'ইঞ্জি. মোস্তাক আহমেদ', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'পাঠাগারের নতুন বই ও সেলফ অনুদান', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(94000) },
    { id: 'ent-m2-4', type: MoneyEntryType.EXPENSE, amount: 6800, date: clampMonthDay(prevMonth2, 20), fundId: 'main', toFundId: '', category: 'অফিস খরচ', personName: 'বাংলা বাজার বই মেলা', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'ক্লাব পাঠাগারের জন্য ২৫টি নতুন বই ক্রয়', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', eventId: 'ev-6', eventName: 'পাঠাগার বই সংগ্রহ ও পাঠচক্র', createdAt: tsAgo(88000) },

    // Month -1
    { id: 'ent-m1-1', type: MoneyEntryType.INCOME, amount: 30000, date: clampMonthDay(prevMonth1, 4), fundId: 'sports', toFundId: '', category: 'স্পন্সরশিপ', personName: 'সবুজ বাংলা গ্রোসারি অ্যান্ড মার্ট', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ টাইটেল স্পন্সর', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', tournamentId: 'tourn-1', tournamentName: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ', createdAt: tsAgo(52000) },
    { id: 'ent-m1-2', type: MoneyEntryType.INCOME, amount: 8000, date: clampMonthDay(prevMonth1, 9), fundId: 'sports', toFundId: '', category: 'অনুষ্ঠান', personName: 'বাইরের ৪টি দলের এন্ট্রি ফি', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'দল প্রতি ২,০০০ টাকা এন্ট্রি ফি', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', tournamentId: 'tourn-1', tournamentName: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ', createdAt: tsAgo(49000) },
    { id: 'ent-m1-3', type: MoneyEntryType.EXPENSE, amount: 11800, date: clampMonthDay(prevMonth1, 16), fundId: 'sports', toFundId: '', category: 'খেলাধুলা', personName: 'স্টেডিয়াম মাঠ ও জার্সি', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'মাঠ প্রস্তুতি, রেফারি ও জার্সি ব্যয়', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', tournamentId: 'tourn-1', tournamentName: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ', createdAt: tsAgo(44000) },
    { id: 'ent-m1-4', type: MoneyEntryType.DONATION, amount: 25000, date: clampMonthDay(prevMonth1, 18), fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'নাহার টেক্সটাইল ও গার্মেন্টস', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'শীতবস্ত্র কম্বল ক্রয় সহায়তা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', aidCaseId: 'aid-1', aidCaseTitle: 'শীতবস্ত্র বিতরণ ২০২৬', createdAt: tsAgo(42000) },
    { id: 'ent-m1-5', type: MoneyEntryType.EXPENSE, amount: 9400, date: clampMonthDay(prevMonth1, 22), fundId: 'social', toFundId: '', category: 'সামাজিক কাজ', personName: 'খাদ্য সহায়তা প্যাকেট', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'কল্যাণপুর ২৫ পরিবারে খাদ্য সামগ্রী বিতরণ', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', socialActivityId: 'act-3', createdAt: tsAgo(38000) },
    { id: 'ent-m1-6', type: MoneyEntryType.EXPENSE, amount: 4200, date: clampMonthDay(prevMonth1, 25), fundId: 'main', toFundId: '', category: 'অফিস খরচ', personName: 'ডেমো অফিস সার্ভিস', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'অফিস ভাড়া অংশ ও ইন্টারনেট বিল', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(35000) },

    // Current Month (active transactions + event/aid/social links + transfer + voided)
    { id: 'ent-c1', type: MoneyEntryType.DONATION, amount: 12500, date: isoOffsetDays(-6), fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'কামরুল হাসান ও শুভাকাঙ্ক্ষী', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'শীতবস্ত্র বিতরণ ক্যাম্পেইন অনুদান', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', aidCaseId: 'aid-1', aidCaseTitle: 'শীতবস্ত্র বিতরণ ২০২৬', createdAt: tsAgo(8400) },
    { id: 'ent-c2', type: MoneyEntryType.DONATION, amount: 8500, date: isoOffsetDays(-4), fundId: 'social', toFundId: '', category: 'অনুদান', personName: 'সদস্য ও প্রবাসী দাতাবৃন্দ', memberId: '', chandaMonth: '', paymentMethod: 'Nagad', note: 'রহিম মিয়ার হার্টের চিকিৎসা সহায়তা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', aidCaseId: 'aid-2', aidCaseTitle: 'জরুরি হৃদরোগ চিকিৎসা সহায়তা', createdAt: tsAgo(5600) },
    { id: 'ent-c3', type: MoneyEntryType.INCOME, amount: 15000, date: isoOffsetDays(-3), fundId: 'social', toFundId: '', category: 'স্পন্সরশিপ', personName: 'মেডিনোভা ডায়াগনস্টিক মিরপুর', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'স্বাস্থ্য ও রক্তদান ক্যাম্প সহযোগিতা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', eventId: 'ev-3', eventName: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ক্যাম্প', createdAt: tsAgo(4200) },
    { id: 'ent-c4', type: MoneyEntryType.EXPENSE, amount: 4600, date: isoOffsetDays(-2), fundId: 'sports', toFundId: '', category: 'খেলাধুলা', personName: 'আল-আমিন স্পোর্টস হাউস', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'নতুন ফিফা ম্যাচ ফুটবল ৩টি ও গ্লাভস', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', eventId: 'ev-2', eventName: 'নববর্ষ প্রীতি ফুটবল টুর্নামেন্ট', createdAt: tsAgo(2800) },
    { id: 'ent-c5', type: MoneyEntryType.EXPENSE, amount: 4500, date: isoOffsetDays(-2), fundId: 'social', toFundId: '', category: 'সামাজিক কাজ', personName: 'বস্ত্র বিতান ও লজিস্টিকস', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'শীতবস্ত্র প্যাকেজিং ও অগ্রিম ব্যয়', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', eventId: 'ev-1', eventName: 'শীতবস্ত্র ও কম্বল বিতরণ কর্মসূচি', aidCaseId: 'aid-1', aidCaseTitle: 'শীতবস্ত্র বিতরণ ২০২৬', createdAt: tsAgo(2500) },
    { id: 'ent-c6', type: MoneyEntryType.EXPENSE, amount: 1850, date: isoOffsetDays(-1), fundId: 'main', toFundId: '', category: 'খাবার', personName: 'মাসিক সভা আপ্যায়ন', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'সাধারণ ও কমিটি সভার চা-নাস্তা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(1200) },
    { id: 'ent-c7', type: MoneyEntryType.TRANSFER, amount: 5000, date: isoOffsetDays(-3), fundId: 'main', toFundId: 'emergency', category: 'তহবিল স্থানান্তর', personName: 'জরুরি তহবিল', memberId: '', chandaMonth: '', paymentMethod: 'Bank', note: 'ত্রৈমাসিক জরুরি রিজার্ভ বরাদ্দ', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, updatedBy: 'uid-demo-m1', createdAt: tsAgo(4500) },
    { id: 'ent-c8', type: MoneyEntryType.INCOME, amount: 6000, date: isoOffsetDays(-1), fundId: 'sports', toFundId: '', category: 'স্পন্সরশিপ', personName: 'আল-আমিন স্পোর্টস হাউস', memberId: '', chandaMonth: '', paymentMethod: 'bKash', note: 'জার্সি ও ক্রীড়া তহবিল সহায়তা', hasReceipt: false, status: MoneyEntryStatus.ACTIVE, voidReason: '', voidedBy: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m3', createdAt: tsAgo(1500) },
    // 1 Voided entry so audit/void filter is clearly demonstrable
    { id: 'ent-void1', type: MoneyEntryType.EXPENSE, amount: 2200, date: isoOffsetDays(-5), fundId: 'main', toFundId: '', category: 'অন্যান্য খরচ', personName: 'ভুল এন্ট্রি (ব্যানার)', memberId: '', chandaMonth: '', paymentMethod: 'Cash', note: 'ভুলবশত ডাবল এন্ট্রি হওয়ায় বাতিল করা হয়েছে', hasReceipt: false, status: MoneyEntryStatus.VOIDED, voidReason: 'ডুপ্লিকেট ভাউচার এন্ট্রি', voidedBy: 'uid-demo-m1', createdBy: 'uid-demo-m3', createdByName: members[2].name, updatedBy: 'uid-demo-m1', createdAt: tsAgo(7000) },
  ];

  entries.push(...otherEntries);

  const audits: MoneyEntryAuditRecord[] = [
    { id: 'aud-1', entryId: 'ent-c4', action: 'edit', actorUid: 'uid-demo-m3', actorName: members[2].name, previousAmount: 4200, newAmount: 4600, summary: 'গোলকিপার গ্লাভসের ৪০০ টাকা যোগ করে সমন্বয় করা হয়েছে', createdAt: tsAgo(2700) },
    { id: 'aud-2', entryId: 'ent-c6', action: 'edit', actorUid: 'uid-demo-m1', actorName: members[0].name, previousAmount: 1600, newAmount: 1850, summary: 'ক্যাশিয়ারের মূল ভাউচার অনুযায়ী হালনাগাদ', createdAt: tsAgo(1100) },
    { id: 'aud-3', entryId: 'ent-void1', action: 'void', actorUid: 'uid-demo-m1', actorName: members[0].name, previousAmount: 2200, newAmount: 0, summary: 'ডুপ্লিকেট ব্যয় এন্ট্রি বাতিল (Void) করা হয়েছে', createdAt: tsAgo(6800) },
    { id: 'aud-4', entryId: 'ent-c5', action: 'edit', actorUid: 'uid-demo-m3', actorName: members[2].name, previousAmount: 4000, newAmount: 4500, summary: 'পরিবহন ও প্যাকেজিং খরচ ৫০০ টাকা যুক্ত', createdAt: tsAgo(2300) },
    { id: 'aud-5', entryId: 'ent-m1-3', action: 'edit', actorUid: 'uid-demo-m3', actorName: members[2].name, previousAmount: 11200, newAmount: 11800, summary: 'রেফারি সম্মানী যোগ', createdAt: tsAgo(43500) },
  ];

  const expenseRequests: ExpenseRequestRecord[] = [
    {
      id: 'req-1',
      amount: 7500,
      category: 'সামাজিক কাজ',
      fundId: 'social',
      personName: 'বস্ত্র বিতান পাইকারি মার্কেট',
      reason: 'দ্বিতীয় ধাপের ৩০টি ভারী কম্বল ও শিশু পোশাক ক্রয়',
      date: todayIso,
      hasProof: false,
      status: ExpenseRequestStatus.PENDING,
      requestedBy: 'uid-demo-m5',
      requestedByName: members[4].name,
      requestedByRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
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
      eventId: 'ev-1',
      eventName: 'শীতবস্ত্র ও কম্বল বিতরণ কর্মসূচি',
      updatedAt: tsAgo(240),
    },
    {
      id: 'req-2',
      amount: 6200,
      category: 'অনুষ্ঠান',
      fundId: 'main',
      personName: 'গাজীপুর পিকনিক রিসোর্ট',
      reason: 'বার্ষিক পিকনিক ও বর্ষবরণ ভেন্যু অগ্রিম বুকিং',
      date: todayIso,
      hasProof: false,
      status: ExpenseRequestStatus.PENDING,
      requestedBy: 'uid-demo-m2',
      requestedByName: members[1].name,
      requestedByRole: ClubRole.GENERAL_SECRETARY,
      requestedAt: tsAgo(520),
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
      eventId: 'ev-5',
      eventName: 'বর্ষবরণ ও বার্ষিক পিকনিক ২০২৭',
      updatedAt: tsAgo(520),
    },
    {
      id: 'req-3',
      amount: 5500,
      category: 'খেলাধুলা',
      fundId: 'sports',
      personName: 'স্পোর্টস ক্রেস্ট অ্যান্ড ট্রফি হাউস',
      reason: 'ফুটবল টুর্নামেন্টের চ্যাম্পিয়ন, রানার্সআপ ট্রফি ও ১৮টি মেডেল',
      date: isoOffsetDays(-1),
      hasProof: false,
      status: ExpenseRequestStatus.APPROVED,
      requestedBy: 'uid-demo-m4',
      requestedByName: members[3].name,
      requestedByRole: ClubRole.SPORTS_SECRETARY,
      requestedAt: tsAgo(1500),
      approvedBy: 'uid-demo-m1',
      approvedByName: members[0].name,
      approvedAt: tsAgo(900),
      rejectedBy: '',
      rejectedByName: '',
      rejectReason: '',
      paidBy: '',
      paidByName: '',
      paidEntryId: '',
      paymentMethod: '',
      resubmittedFromId: '',
      tournamentId: 'tourn-1',
      tournamentName: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ',
      updatedAt: tsAgo(900),
    },
    {
      id: 'req-4',
      amount: 6000,
      category: 'সামাজিক কাজ',
      fundId: 'social',
      personName: 'জাতীয় হৃদরোগ হাসপাতাল',
      reason: 'আব্দুর রহিম মিয়ার জরুরি চিকিৎসা ওষুধ ও পরীক্ষা সহায়তা',
      date: isoOffsetDays(-2),
      hasProof: false,
      status: ExpenseRequestStatus.APPROVED,
      requestedBy: 'uid-demo-m5',
      requestedByName: members[4].name,
      requestedByRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      requestedAt: tsAgo(2800),
      approvedBy: 'uid-demo-m1',
      approvedByName: members[0].name,
      approvedAt: tsAgo(2100),
      rejectedBy: '',
      rejectedByName: '',
      rejectReason: '',
      paidBy: '',
      paidByName: '',
      paidEntryId: '',
      paymentMethod: '',
      resubmittedFromId: '',
      aidCaseId: 'aid-2',
      aidCaseTitle: 'জরুরি হৃদরোগ চিকিৎসা সহায়তা',
      updatedAt: tsAgo(2100),
    },
    {
      id: 'req-5',
      amount: 9400,
      category: 'সামাজিক কাজ',
      fundId: 'social',
      personName: 'খাদ্য সহায়তা প্যাকেট সরবরাহকারী',
      reason: 'কল্যাণপুরে ২৫ দুঃস্থ পরিবারে খাদ্য সামগ্রী ক্রয়',
      date: clampMonthDay(prevMonth1, 21),
      hasProof: false,
      status: ExpenseRequestStatus.PAID,
      requestedBy: 'uid-demo-m5',
      requestedByName: members[4].name,
      requestedByRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      requestedAt: tsAgo(40000),
      approvedBy: 'uid-demo-m1',
      approvedByName: members[0].name,
      approvedAt: tsAgo(39000),
      rejectedBy: '',
      rejectedByName: '',
      rejectReason: '',
      paidBy: 'uid-demo-m3',
      paidByName: members[2].name,
      paidAt: tsAgo(38000),
      paidEntryId: 'ent-m1-5',
      paymentMethod: 'Cash',
      resubmittedFromId: '',
      updatedAt: tsAgo(38000),
    },
    {
      id: 'req-6',
      amount: 11800,
      category: 'খেলাধুলা',
      fundId: 'sports',
      personName: 'স্টেডিয়াম মাঠ ও জার্সি হাউস',
      reason: 'ফুটবল টুর্নামেন্ট উদ্বোধনী ও জার্সি প্রিন্টিং ব্যয়',
      date: clampMonthDay(prevMonth1, 15),
      hasProof: false,
      status: ExpenseRequestStatus.PAID,
      requestedBy: 'uid-demo-m4',
      requestedByName: members[3].name,
      requestedByRole: ClubRole.SPORTS_SECRETARY,
      requestedAt: tsAgo(46000),
      approvedBy: 'uid-demo-m1',
      approvedByName: members[0].name,
      approvedAt: tsAgo(45000),
      rejectedBy: '',
      rejectedByName: '',
      rejectReason: '',
      paidBy: 'uid-demo-m3',
      paidByName: members[2].name,
      paidAt: tsAgo(44000),
      paidEntryId: 'ent-m1-3',
      paymentMethod: 'Cash',
      resubmittedFromId: '',
      updatedAt: tsAgo(44000),
    },
    {
      id: 'req-7',
      amount: 6800,
      category: 'অফিস খরচ',
      fundId: 'main',
      personName: 'বাংলাবাজার প্রকাশনা',
      reason: 'পাঠাগারের নতুন বই ও রেজিস্টার খাতা ক্রয়',
      date: clampMonthDay(prevMonth2, 19),
      hasProof: false,
      status: ExpenseRequestStatus.PAID,
      requestedBy: 'uid-demo-m2',
      requestedByName: members[1].name,
      requestedByRole: ClubRole.GENERAL_SECRETARY,
      requestedAt: tsAgo(90000),
      approvedBy: 'uid-demo-m1',
      approvedByName: members[0].name,
      approvedAt: tsAgo(89000),
      rejectedBy: '',
      rejectedByName: '',
      rejectReason: '',
      paidBy: 'uid-demo-m3',
      paidByName: members[2].name,
      paidAt: tsAgo(88000),
      paidEntryId: 'ent-m2-4',
      paymentMethod: 'Cash',
      resubmittedFromId: '',
      updatedAt: tsAgo(88000),
    },
    {
      id: 'req-8',
      amount: 8500,
      category: 'অফিস খরচ',
      fundId: 'main',
      personName: 'মিরপুর সাউন্ড অ্যান্ড লাইট',
      reason: 'অতিরিক্ত অস্থায়ী সাউন্ড সিস্টেম ভাড়া (রসিদ অসম্পূর্ণ ছিল)',
      date: isoOffsetDays(-9),
      hasProof: false,
      status: ExpenseRequestStatus.REJECTED,
      requestedBy: 'uid-demo-m4',
      requestedByName: members[3].name,
      requestedByRole: ClubRole.SPORTS_SECRETARY,
      requestedAt: tsAgo(14000),
      approvedBy: '',
      approvedByName: '',
      rejectedBy: 'uid-demo-m1',
      rejectedByName: members[0].name,
      rejectedAt: tsAgo(13200),
      rejectReason: 'ভেন্ডর কোটেশন ও কপি যুক্ত করে কম বাজেটে পুনরায় জমা দিন।',
      paidBy: '',
      paidByName: '',
      paidEntryId: '',
      paymentMethod: '',
      resubmittedFromId: '',
      updatedAt: tsAgo(13200),
    },
  ];

  // =========================================================================
  // 3. NOTICES (16), MEETINGS (6), DECISIONS (12), EVENTS (12)
  // =========================================================================
  const notices: NoticeRecord[] = [
    { id: 'not-1', title: 'বার্ষিক সাধারণ সভা ও নতুন বছরের কর্মপরিকল্পনা', body: 'আগামী শুক্রবার বিকেল ৪টায় ক্লাব প্রাঙ্গণে মাসিক সাধারণ সভা ও বর্ষশেষ পর্যালোচনা অনুষ্ঠিত হবে। সকল সদস্যের উপস্থিতি একান্ত কাম্য।', category: NoticeCategory.MEETING, audience: AudienceScope.ALL, pinned: true, hasPhoto: false, expiryDate: isoOffsetDays(7), status: NoticeStatus.ACTIVE, linkedMeetingId: 'mtg-1', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(180), updatedAt: tsAgo(180) },
    { id: 'not-2', title: 'জরুরি: চলতি মাসের চাঁদা ও বকেয়া পরিশোধের বিজ্ঞপ্তি', body: 'যাদের চলতি বা বিগত মাসের চাঁদা বকেয়া রয়েছে, তাদের দ্রুত ক্যাশিয়ারের কাছে অথবা bKash-এ পরিশোধ করে অ্যাপে প্রুফ জমা দেওয়ার অনুরোধ করা হলো।', category: NoticeCategory.URGENT, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(5), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m3', authorName: members[2].name, authorRole: ClubRole.CASHIER, editedBy: '', editedByName: '', createdAt: tsAgo(640), updatedAt: tsAgo(640) },
    { id: 'not-3', title: 'শীতবস্ত্র ও কম্বল বিতরণ স্বেচ্ছাসেবক ব্রিফিং', body: 'মিরপুর বস্তি ও রেলগেট এলাকার ৩০টি পরিবারের মাঝে কম্বল বিতরণের জন্য স্বেচ্ছাসেবকদের সকাল ৮:৩০টায় উপস্থিত থাকতে অনুরোধ করা হলো।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(6), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(1200), updatedAt: tsAgo(1200) },
    { id: 'not-4', title: 'কার্যনির্বাহী কমিটি জরুরি বাজেট ও অডিট বৈঠক', body: 'আসন্ন টুর্নামেন্ট, শীতবস্ত্র ড্রাইভ ও ত্রৈমাসিক অডিট অনুমোদনের জন্য কমিটির সকল সদস্যকে নির্ধারিত সময়ে বৈঠকে অংশ নিতে হবে।', category: NoticeCategory.MEETING, audience: AudienceScope.COMMITTEE, pinned: true, hasPhoto: false, expiryDate: isoOffsetDays(4), status: NoticeStatus.ACTIVE, linkedMeetingId: 'mtg-2', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT, editedBy: '', editedByName: '', createdAt: tsAgo(1600), updatedAt: tsAgo(1600) },
    { id: 'not-5', title: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ সেমিফাইনাল সূচি', body: 'লিগ পর্ব শেষে সেমিফাইনালের ৪টি দল চূড়ান্ত হয়েছে। আগামী ৩ দিন পর বিকেল ৩:৩০টায় কেন্দ্রীয় স্টেডিয়াম মাঠে ১ম সেমিফাইনাল।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(8), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(2100), updatedAt: tsAgo(2100) },
    { id: 'not-6', title: 'জরুরি A+ রক্তের আবেদন — সোহরাওয়ার্দী হাসপাতাল', body: 'একজন হৃদরোগীর অপারেশনের জন্য আগামীকাল দুপুর ২টার মধ্যে ১ ব্যাগ A+ রক্ত প্রয়োজন। নিকটস্থ দাতা ভাইদের দ্রুত যোগাযোগের অনুরোধ।', category: NoticeCategory.URGENT, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(2), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(240), updatedAt: tsAgo(240) },
    { id: 'not-7', title: 'বার্ষিক কমিটি নির্বাচন ২০২৬ — ভোটিং চলমান', body: 'ক্লাবের ২০২৬–২০২৭ মেয়াদের নির্বাচনের ভোটগ্রহণ চলছে। ইলেকশন ট্যাব থেকে আপনার গোপন ভোট প্রদান করুন।', category: NoticeCategory.URGENT, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(3), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT, editedBy: '', editedByName: '', createdAt: tsAgo(2900), updatedAt: tsAgo(2900) },
    { id: 'not-8', title: 'প্রাথমিক চিকিৎসা ও সিপিআর কর্মশালা নিবন্ধন', body: 'আগামী সপ্তাহে ডা. আসাদুজ্জামান খানের পরিচালনায় ফ্রি ফার্স্ট এইড কর্মশালা অনুষ্ঠিত হবে।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(6), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(3800), updatedAt: tsAgo(3800) },
    { id: 'not-9', title: 'বর্ষবরণ পিকনিক ২০২৭ — স্থান নির্বাচনে ভোট দিন', body: 'পোল বিভাগে গিয়ে আপনার পছন্দের পিকনিক স্পট নির্বাচন করুন। আগামী ৫ দিন পর চূড়ান্ত সিদ্ধান্ত নেওয়া হবে।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(5), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(4500), updatedAt: tsAgo(4500) },
    { id: 'not-10', title: 'ক্লাব পাঠাগারের বই ফেরত ও নতুন তালিকা প্রকাশ', body: 'যাদের কাছে লাইব্রেরির বই নির্ধারিত সময়ের বেশি দিন ধরে আছে, অনুগ্রহ করে দ্রুত জমা দিন। ১৬টি বই এখন সংগ্রহে আছে।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(9), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(6100), updatedAt: tsAgo(6100) },
    { id: 'not-11', title: 'কমিটি পর্যালোচনা: বকেয়া ও ব্যয় অনুমোদন নীতিমালা', body: '৫,০০০ টাকার ঊর্ধ্বে সকল ব্যয়ে সভাপতির পূর্বানুমোদন ও ভাউচার সংযুক্তি বাধ্যতামূলক করা হয়েছে।', category: NoticeCategory.GENERAL, audience: AudienceScope.COMMITTEE, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(14), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT, editedBy: '', editedByName: '', createdAt: tsAgo(8400), updatedAt: tsAgo(8400) },
    { id: 'not-12', title: 'শোক সংবাদ ও জানাজার নামাজের সময়সূচি', body: 'আমাদের প্রবীণ উপদেষ্টা আলহাজ্জ মোশাররফ হোসেনের পিতা ইন্তেকাল করেছেন (ইন্না লিল্লাহি ওয়া ইন্না ইলাইহি রাজিউন)।', category: NoticeCategory.JANAZA, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(2), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: 'আলহাজ্জ মোশাররফ হোসেন (প্রবীণ উপদেষ্টা)', janazaTime: 'বাদ আসর বিকেল ৪:৩০টা', janazaPlace: 'মিরপুর ১০ কেন্দ্রীয় জামে মসজিদ প্রাঙ্গণ', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(9800), updatedAt: tsAgo(9800) },
    { id: 'not-13', title: 'ডিজিটাল মেম্বার আইডি কার্ড সংগ্রহ করুন', body: 'সকল অনুমোদিত সদস্য "আমার কার্ড" বিভাগ থেকে কিউআর কোডসহ নিজেদের অফিসিয়াল কার্ড ডাউনলোড করতে পারবেন।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(15), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(12500), updatedAt: tsAgo(12500) },
    { id: 'not-14', title: 'অনুশীলন সেশন ও ইনভেন্টরি ব্যবহারবিধি', body: 'মাঠ থেকে নেওয়া ফুটবল, ব্যাট বা গ্লাভস অনুশীলন শেষে যথাসময়ে দায়িত্বপ্রাপ্ত ব্যক্তির কাছে ফেরত দিন।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(12), status: NoticeStatus.ACTIVE, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(16000), updatedAt: tsAgo(16000) },
    { id: 'not-15', title: 'গত মাসের আর্থিক রিপোর্ট প্রকাশ', body: 'গত মাসের সম্পূর্ণ আয়-ব্যয় ও চাঁদা আদায়ের রিপোর্ট ফিড এবং রিপোর্ট সেকশনে উন্মুক্ত করা হয়েছে।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(-2), status: NoticeStatus.ARCHIVED, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m3', authorName: members[2].name, authorRole: ClubRole.CASHIER, editedBy: '', editedByName: '', createdAt: tsAgo(28000), updatedAt: tsAgo(28000) },
    { id: 'not-16', title: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ ফলাফল ও সংবর্ধনা', body: 'আমাদের ক্রিকেট একাদশ অপরাজিত চ্যাম্পিয়ন হওয়ায় সকল খেলোয়াড় ও সমর্থকদের অভিনন্দন।', category: NoticeCategory.GENERAL, audience: AudienceScope.ALL, pinned: false, hasPhoto: false, expiryDate: isoOffsetDays(-10), status: NoticeStatus.ARCHIVED, linkedMeetingId: '', deceasedName: '', janazaTime: '', janazaPlace: '', authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY, editedBy: '', editedByName: '', createdAt: tsAgo(48000), updatedAt: tsAgo(48000) },
  ];

  const readsByNotice: Record<string, NoticeReadRecord[]> = {};
  notices.slice(0, 14).forEach((n, idx) => {
    const readerPool = n.audience === AudienceScope.COMMITTEE ? members.slice(0, 10) : members.slice(0, Math.max(12, 42 - idx * 2));
    // Leave first 2 notices partially unread by demo-m1 / demo-m6 etc so unread badge looks realistic
    const finalReaders = idx < 2 ? readerPool.filter((m) => m.id !== 'demo-m4' && m.id !== 'demo-m6') : readerPool;
    readsByNotice[n.id] = finalReaders.map((m, ri) => ({
      id: `${n.id}_${m.id}`,
      noticeId: n.id,
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      audience: n.audience,
      readAt: tsAgo(Math.max(10, 400 - ri * 8)),
    }));
  });

  const meetings: MeetingRecord[] = [
    { id: 'mtg-1', title: 'মাসিক সাধারণ সভা ও কর্মপরিকল্পনা', date: isoOffsetDays(0), dateTime: `${isoOffsetDays(0)}T16:30`, place: 'ক্লাব অফিস কক্ষ', agenda: '১. বিগত সভার কার্যবিবরণী অনুমোদন\n২. শীতবস্ত্র বিতরণ চূড়ান্তকরণ\n৩. ফুটবল টুর্নামেন্টের সেমিফাইনাল সমন্বয়', audience: AudienceScope.ALL, status: MeetingStatus.ACTIVE, cancelReason: '', linkedNoticeId: 'not-1', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, minutesText: 'শীতবস্ত্র বিতরণের জন্য ৩০টি পরিবার তালিকাভুক্ত এবং ১২ জন স্বেচ্ছাসেবক দায়িত্ব বণ্টন করা হয়েছে।', minutesStatus: 'draft', createdAt: tsAgo(2200), updatedAt: tsAgo(400) },
    { id: 'mtg-2', title: 'কার্যনির্বাহী কমিটি বাজেট ও অডিট বৈঠক', date: isoOffsetDays(4), dateTime: `${isoOffsetDays(4)}T17:00`, place: 'ক্লাব মিলনায়তন', agenda: 'আগামী কোয়ার্টারের ক্রীড়া, চিকিৎসা সহায়তা ও ত্রৈমাসিক অডিট পর্যালোচনা।', audience: AudienceScope.COMMITTEE, status: MeetingStatus.ACTIVE, cancelReason: '', linkedNoticeId: 'not-4', authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT, minutesText: '', minutesStatus: 'draft', createdAt: tsAgo(3200), updatedAt: tsAgo(1200) },
    { id: 'mtg-3', title: 'বার্ষিক ক্রীড়া ও পিকনিক সমন্বয় সভা', date: isoOffsetDays(9), dateTime: `${isoOffsetDays(9)}T16:00`, place: 'মডেল স্কুল হলরুম', agenda: 'পিকনিক ভেন্যু পোল চূড়ান্তকরণ ও পরিবহন কমিটি গঠন।', audience: AudienceScope.ALL, status: MeetingStatus.ACTIVE, cancelReason: '', linkedNoticeId: '', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, createdAt: tsAgo(4500), updatedAt: tsAgo(2500) },
    { id: 'mtg-4', title: 'রক্তদান নেটওয়ার্ক ও স্বেচ্ছাসেবক সমন্বয় সভা', date: isoOffsetDays(-12), dateTime: `${isoOffsetDays(-12)}T16:00`, place: 'ক্লাব অফিস কক্ষ', agenda: 'জরুরি ব্লাড রেসপন্স টিম গঠন এবং হাসপাতাল কোঅর্ডিনেশন।', audience: AudienceScope.ALL, status: MeetingStatus.ACTIVE, cancelReason: '', linkedNoticeId: '', authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY, minutesText: 'সর্বসম্মতিক্রমে ২৪ জন নিয়মিত রক্তদাতার একটি দ্রুত সাড়া প্রদানকারী প্যানেল গঠিত হয় এবং প্রতিটি জোনে ২ জন সমন্বয়কারী নিযুক্ত হন।', minutesStatus: 'finalized', createdAt: tsAgo(24000), updatedAt: tsAgo(18000) },
    { id: 'mtg-5', title: 'গত মাসের সাধারণ সভা ও হিসাব অনুমোদন', date: clampMonthDay(prevMonth1, 14), dateTime: `${clampMonthDay(prevMonth1, 14)}T16:30`, place: 'ক্লাব মিলনায়তন', agenda: 'নভেম্বর মাসের আয়-ব্যয় উপস্থাপন ও শীতবস্ত্র প্রকল্প উদ্বোধন।', audience: AudienceScope.ALL, status: MeetingStatus.ACTIVE, cancelReason: '', linkedNoticeId: '', authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY, minutesText: 'পূর্ববর্তী মাসের সকল ভাউচার পরীক্ষাপূর্বক অনুমোদিত হয় এবং শীতবস্ত্র তহবিলের জন্য ৪০,০০০ টাকার লক্ষ্য নির্ধারিত হয়।', minutesStatus: 'finalized', createdAt: tsAgo(55000), updatedAt: tsAgo(42000) },
    { id: 'mtg-6', title: 'ফুটবল টুর্নামেন্ট প্রস্তুতি কমিটি বৈঠক', date: clampMonthDay(prevMonth2, 20), dateTime: `${clampMonthDay(prevMonth2, 20)}T18:00`, place: 'ক্লাব অফিস কক্ষ', agenda: 'টুর্নামেন্টের ফরম্যাট, রেফারি প্যানেল ও প্রাইজমানি অনুমোদন।', audience: AudienceScope.COMMITTEE, status: MeetingStatus.ACTIVE, cancelReason: '', linkedNoticeId: '', authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY, minutesText: '৬ দলীয় লিগ কাম নকআউট ফরম্যাট ও ২৫,০০০ টাকা চ্যাম্পিয়ন পুরস্কার অনুমোদিত হয়েছে।', minutesStatus: 'finalized', createdAt: tsAgo(78000), updatedAt: tsAgo(65000) },
  ];

  const rsvpsByMeeting: Record<string, MeetingRsvpRecord[]> = {
    'mtg-1': members.slice(0, 32).map((m, i) => ({
      id: `mtg-1_${m.id}`,
      meetingId: 'mtg-1',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      response: i % 8 === 0 ? RsvpChoice.NO : RsvpChoice.YES,
      audience: AudienceScope.ALL,
      updatedAt: tsAgo(300 - i * 5),
    })),
    'mtg-2': members.slice(0, 10).map((m, i) => ({
      id: `mtg-2_${m.id}`,
      meetingId: 'mtg-2',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      response: i === 8 ? RsvpChoice.NO : RsvpChoice.YES,
      audience: AudienceScope.COMMITTEE,
      updatedAt: tsAgo(220 - i * 6),
    })),
  };

  const attendanceByMeeting: Record<string, Record<string, MeetingAttendanceRecord>> = {
    'mtg-1': Object.fromEntries(
      members.slice(0, 48).map((m, i) => [
        m.id,
        {
          id: `mtg-1_${m.id}`,
          meetingId: 'mtg-1',
          memberId: m.id,
          memberName: m.name,
          memberNumber: m.memberNumber,
          status: i % 6 === 5 ? AttendanceStatus.ABSENT : AttendanceStatus.PRESENT,
          markedBy: 'uid-demo-m2',
          updatedAt: tsAgo(120),
        },
      ]),
    ),
    'mtg-4': Object.fromEntries(
      members.slice(0, 46).map((m, i) => [
        m.id,
        {
          id: `mtg-4_${m.id}`,
          meetingId: 'mtg-4',
          memberId: m.id,
          memberName: m.name,
          memberNumber: m.memberNumber,
          status: i % 5 === 4 ? AttendanceStatus.ABSENT : AttendanceStatus.PRESENT,
          markedBy: 'uid-demo-m2',
          updatedAt: tsAgo(18000),
        },
      ]),
    ),
    'mtg-5': Object.fromEntries(
      members.slice(0, 50).map((m, i) => [
        m.id,
        {
          id: `mtg-5_${m.id}`,
          meetingId: 'mtg-5',
          memberId: m.id,
          memberName: m.name,
          memberNumber: m.memberNumber,
          status: i % 7 === 6 ? AttendanceStatus.ABSENT : AttendanceStatus.PRESENT,
          markedBy: 'uid-demo-m2',
          updatedAt: tsAgo(42000),
        },
      ]),
    ),
  };

  const decisions: MeetingDecisionRecord[] = [
    { id: 'dec-1', meetingId: 'mtg-1', meetingTitle: meetings[0].title, text: 'শীতবস্ত্র বিতরণের ব্যানার ও ৩০টি প্যাকেট প্রস্তুত করা', responsibleMemberId: 'demo-m5', responsibleMemberName: members[4].name, responsibleEmailLower: members[4].email, deadline: isoOffsetDays(2), status: DecisionStatus.PENDING, audience: AudienceScope.ALL, createdBy: 'uid-demo-m1', completedBy: '', completedByName: '', createdAt: tsAgo(1200) },
    { id: 'dec-2', meetingId: 'mtg-1', meetingTitle: meetings[0].title, text: 'বকেয়া চাঁদার তালিকা হালনাগাদ ও রিমাইন্ডার পাঠানো', responsibleMemberId: 'demo-m3', responsibleMemberName: members[2].name, responsibleEmailLower: members[2].email, deadline: isoOffsetDays(3), status: DecisionStatus.DONE, audience: AudienceScope.ALL, createdBy: 'uid-demo-m1', completedBy: 'uid-demo-m3', completedByName: members[2].name, completedAt: tsAgo(420), createdAt: tsAgo(1400) },
    { id: 'dec-3', meetingId: 'mtg-1', meetingTitle: meetings[0].title, text: 'বিজয় দিবস ফুটবল সেমিফাইনাল মাঠ ও রেফারি নিশ্চিত করা', responsibleMemberId: 'demo-m4', responsibleMemberName: members[3].name, responsibleEmailLower: members[3].email, deadline: isoOffsetDays(2), status: DecisionStatus.PENDING, audience: AudienceScope.ALL, createdBy: 'uid-demo-m1', completedBy: '', completedByName: '', createdAt: tsAgo(1100) },
    { id: 'dec-4', meetingId: 'mtg-2', meetingTitle: meetings[1].title, text: 'জরুরি হৃদরোগ চিকিৎসা সহায়তার দ্বিতীয় কিস্তি অনুমোদন', responsibleMemberId: 'demo-m1', responsibleMemberName: members[0].name, responsibleEmailLower: members[0].email, deadline: isoOffsetDays(4), status: DecisionStatus.PENDING, audience: AudienceScope.COMMITTEE, createdBy: 'uid-demo-m1', completedBy: '', completedByName: '', createdAt: tsAgo(1000) },
    { id: 'dec-5', meetingId: 'mtg-2', meetingTitle: meetings[1].title, text: 'নতুন ৩টি সদস্য আবেদন যাচাই ও অনুমোদন সম্পন্ন করা', responsibleMemberId: 'demo-m2', responsibleMemberName: members[1].name, responsibleEmailLower: members[1].email, deadline: isoOffsetDays(5), status: DecisionStatus.PENDING, audience: AudienceScope.COMMITTEE, createdBy: 'uid-demo-m1', completedBy: '', completedByName: '', createdAt: tsAgo(950) },
    { id: 'dec-6', meetingId: 'mtg-4', meetingTitle: meetings[3].title, text: '২৪ জন সক্রিয় রক্তদাতার জোনভিত্তিক তালিকা প্রকাশ', responsibleMemberId: 'demo-m5', responsibleMemberName: members[4].name, responsibleEmailLower: members[4].email, deadline: isoOffsetDays(-6), status: DecisionStatus.DONE, audience: AudienceScope.ALL, createdBy: 'uid-demo-m2', completedBy: 'uid-demo-m5', completedByName: members[4].name, completedAt: tsAgo(14000), createdAt: tsAgo(18000) },
    { id: 'dec-7', meetingId: 'mtg-5', meetingTitle: meetings[4].title, text: 'নভেম্বর মাসের সকল আয়-ব্যয় অডিট ও অনুমোদন', responsibleMemberId: 'demo-m3', responsibleMemberName: members[2].name, responsibleEmailLower: members[2].email, deadline: clampMonthDay(prevMonth1, 20), status: DecisionStatus.DONE, audience: AudienceScope.ALL, createdBy: 'uid-demo-m1', completedBy: 'uid-demo-m3', completedByName: members[2].name, completedAt: tsAgo(34000), createdAt: tsAgo(42000) },
    { id: 'dec-8', meetingId: 'mtg-5', meetingTitle: meetings[4].title, text: 'সকল সদস্যের ডিজিটাল QR আইডি কার্ড সক্রিয় করা', responsibleMemberId: 'demo-m2', responsibleMemberName: members[1].name, responsibleEmailLower: members[1].email, deadline: clampMonthDay(prevMonth1, 25), status: DecisionStatus.DONE, audience: AudienceScope.ALL, createdBy: 'uid-demo-m1', completedBy: 'uid-demo-m2', completedByName: members[1].name, completedAt: tsAgo(28000), createdAt: tsAgo(41000) },
    { id: 'dec-9', meetingId: 'mtg-6', meetingTitle: meetings[5].title, text: 'টুর্নামেন্টের ৬ দলের ফিক্সচার ও সময়সূচি প্রকাশ', responsibleMemberId: 'demo-m4', responsibleMemberName: members[3].name, responsibleEmailLower: members[3].email, deadline: isoOffsetDays(-18), status: DecisionStatus.DONE, audience: AudienceScope.COMMITTEE, createdBy: 'uid-demo-m4', completedBy: 'uid-demo-m4', completedByName: members[3].name, completedAt: tsAgo(31000), createdAt: tsAgo(36000) },
    { id: 'dec-10', meetingId: 'mtg-3', meetingTitle: meetings[2].title, text: 'পিকনিক স্পট নির্বাচনের পোল চালু করা', responsibleMemberId: 'demo-m2', responsibleMemberName: members[1].name, responsibleEmailLower: members[1].email, deadline: isoOffsetDays(1), status: DecisionStatus.DONE, audience: AudienceScope.ALL, createdBy: 'uid-demo-m2', completedBy: 'uid-demo-m2', completedByName: members[1].name, completedAt: tsAgo(1100), createdAt: tsAgo(2000) },
    { id: 'dec-11', meetingId: 'mtg-1', meetingTitle: meetings[0].title, text: 'মাঠের পূর্ব পাশের ফ্লাডলাইট মেরামত সম্পন্ন করা', responsibleMemberId: 'demo-m11', responsibleMemberName: members[10].name, responsibleEmailLower: members[10].email, deadline: isoOffsetDays(0), status: DecisionStatus.DONE, audience: AudienceScope.ALL, createdBy: 'uid-demo-m4', completedBy: 'uid-demo-m4', completedByName: members[3].name, completedAt: tsAgo(380), createdAt: tsAgo(1800) },
    { id: 'dec-12', meetingId: 'mtg-1', meetingTitle: meetings[0].title, text: 'নতুন পাঠাগার বই ক্রয় তালিকা প্রস্তুত করা', responsibleMemberId: 'demo-m13', responsibleMemberName: members[12].name, responsibleEmailLower: members[12].email, deadline: isoOffsetDays(8), status: DecisionStatus.PENDING, audience: AudienceScope.ALL, createdBy: 'uid-demo-m2', completedBy: '', completedByName: '', createdAt: tsAgo(600) },
  ];

  // 12 Rich Events (upcoming, ongoing, completed)
  const eventSpecs: Array<{
    id: string;
    name: string;
    type: EventType;
    dayOff: number;
    time: string;
    place: string;
    details: string;
    budget: number;
    fundId: string;
    status: EventStatus;
    inChargeIdx: number;
    guestCount: number;
    coverImg?: string;
    noticeId?: string;
  }> = [
    { id: 'ev-1', name: 'শীতবস্ত্র ও কম্বল বিতরণ কর্মসূচি', type: EventType.SOCIAL, dayOff: 3, time: '09:00', place: 'মিরপুর বস্তি ও কেন্দ্রীয় মাঠ প্রাঙ্গণ', details: 'অসহায় ৩০টি পরিবারের মাঝে কম্বল ও শিশুদের গরম পোশাক বিতরণ করা হবে।', budget: 12000, fundId: 'social', status: EventStatus.UPCOMING, inChargeIdx: 4, guestCount: 30, coverImg: DEMO_IMAGES.socialService, noticeId: 'not-3' },
    { id: 'ev-2', name: 'নববর্ষ প্রীতি ফুটবল টুর্নামেন্ট', type: EventType.SPORTS, dayOff: 10, time: '15:30', place: 'মডেল স্কুল স্টেডিয়াম মাঠ', details: '৪টি স্থানীয় দলের অংশগ্রহণে প্রীতি ফুটবল প্রতিযোগিতা।', budget: 15000, fundId: 'sports', status: EventStatus.UPCOMING, inChargeIdx: 3, guestCount: 180, coverImg: DEMO_IMAGES.sportsMatch, noticeId: 'not-5' },
    { id: 'ev-5', name: 'বর্ষবরণ ও বার্ষিক পিকনিক ২০২৭', type: EventType.CULTURAL, dayOff: 18, time: '08:00', place: 'গাজীপুর রিসোর্ট / ড্রিম পার্ক', details: 'সকল সদস্য ও পরিবারবর্গের অংশগ্রহণে দিনব্যাপী পিকনিক, খেলাধুলা ও সাংস্কৃতিক অনুষ্ঠান।', budget: 45000, fundId: 'main', status: EventStatus.UPCOMING, inChargeIdx: 1, guestCount: 95, coverImg: DEMO_IMAGES.bannerHero },
    { id: 'ev-7', name: 'প্রাথমিক চিকিৎসা ও সিপিআর কর্মশালা', type: EventType.EDUCATIONAL, dayOff: 6, time: '15:30', place: 'ক্লাব হলরুম', details: 'ডা. আসাদুজ্জামান খানের পরিচালনায় জরুরি প্রাথমিক চিকিৎসা প্রশিক্ষণ।', budget: 4000, fundId: 'social', status: EventStatus.UPCOMING, inChargeIdx: 4, guestCount: 40, coverImg: DEMO_IMAGES.editorial },
    { id: 'ev-9', name: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ (চলমান)', type: EventType.SPORTS, dayOff: 0, time: '15:30', place: 'কেন্দ্রীয় স্টেডিয়াম মাঠ', details: '৬ দলের লিগ কাম নকআউট টুর্নামেন্ট — সেমিফাইনাল পর্ব।', budget: 35000, fundId: 'sports', status: EventStatus.ONGOING, inChargeIdx: 3, guestCount: 250, coverImg: DEMO_IMAGES.sportsMatch, noticeId: 'not-5' },
    { id: 'ev-3', name: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ক্যাম্প', type: EventType.EDUCATIONAL, dayOff: -14, time: '10:00', place: 'ক্লাব চত্বর', details: 'স্থানীয় শিক্ষার্থী ও নাগরিকদের জন্য বিনামূল্যে রক্তের গ্রুপ নির্ণয় ও পরামর্শ।', budget: 6500, fundId: 'social', status: EventStatus.COMPLETED, inChargeIdx: 4, guestCount: 112, coverImg: DEMO_IMAGES.socialService },
    { id: 'ev-4', name: 'শারদীয় প্রীতি ক্রীড়া ও ব্যাডমিন্টন উৎসব', type: EventType.SPORTS, dayOff: -28, time: '16:00', place: 'ইনডোর কোর্ট, মিরপুর', details: 'দ্বৈত ও একক ব্যাডমিন্টন প্রতিযোগিতা এবং পুরস্কার বিতরণ।', budget: 8500, fundId: 'sports', status: EventStatus.COMPLETED, inChargeIdx: 3, guestCount: 78, coverImg: DEMO_IMAGES.sportsMatch },
    { id: 'ev-6', name: 'পাঠাগার বই সংগ্রহ ও পাঠচক্র', type: EventType.EDUCATIONAL, dayOff: -42, time: '16:30', place: 'ক্লাব পাঠাগার', details: 'পাঠাগারে ২৫টি নতুন বই সংযোজন ও তরুণ পাঠকদের পাঠচক্র।', budget: 6800, fundId: 'main', status: EventStatus.COMPLETED, inChargeIdx: 12, guestCount: 46, coverImg: DEMO_IMAGES.editorial },
    { id: 'ev-8', name: 'ক্লাব প্রতিষ্ঠাবার্ষিকী ও প্রীতিভোজ', type: EventType.CULTURAL, dayOff: -65, time: '18:00', place: 'ক্লাব মিলনায়তন', details: 'অ্যালামনাই ও বর্তমান সদস্যদের অংশগ্রহণে মিলনমেলা ও প্রীতিভোজ।', budget: 22000, fundId: 'main', status: EventStatus.COMPLETED, inChargeIdx: 0, guestCount: 130, coverImg: DEMO_IMAGES.heroCommunity },
    { id: 'ev-10', name: 'বৃক্ষরোপণ ও সবুজ ক্যাম্পাস অভিযান', type: EventType.SOCIAL, dayOff: -85, time: '08:30', place: 'স্কুল সড়ক ও মাঠপাড়', details: '১২০টি ফলজ ও বনজ বৃক্ষরোপণ কর্মসূচি।', budget: 5000, fundId: 'social', status: EventStatus.COMPLETED, inChargeIdx: 4, guestCount: 65, coverImg: DEMO_IMAGES.heroCommunity },
    { id: 'ev-11', name: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ', type: EventType.SPORTS, dayOff: -95, time: '09:00', place: 'মডেল স্কুল ক্রিকেট মাঠ', details: '৪ দলের টি-২০ নকআউট ক্রিকেট টুর্নামেন্ট।', budget: 18000, fundId: 'sports', status: EventStatus.COMPLETED, inChargeIdx: 3, guestCount: 190, coverImg: DEMO_IMAGES.sportsMatch },
    { id: 'ev-12', name: 'কম্পিউটার বেসিক প্রশিক্ষণ কর্মশালা (ব্যাচ-১)', type: EventType.EDUCATIONAL, dayOff: -120, time: '10:00', place: 'ডিজিটাল ল্যাব', details: 'সদস্যদের জন্য এমএস অফিস ও ডিজিটাল দক্ষতা কর্মশালা।', budget: 7500, fundId: 'main', status: EventStatus.COMPLETED, inChargeIdx: 1, guestCount: 38, coverImg: DEMO_IMAGES.editorial },
  ];

  const events: EventRecord[] = eventSpecs.map((sp, i) => {
    const ic = members[sp.inChargeIdx];
    const date = isoOffsetDays(sp.dayOff);
    return {
      id: sp.id,
      name: sp.name,
      type: sp.type,
      date,
      dateTime: `${date}T${sp.time}`,
      place: sp.place,
      details: sp.details,
      hasCover: Boolean(sp.coverImg),
      budget: sp.budget,
      fundId: sp.fundId,
      status: sp.status,
      manualStatus: sp.status !== EventStatus.UPCOMING,
      cancelReason: '',
      inChargeMemberId: ic.id,
      inChargeName: ic.name,
      inChargeEmailLower: ic.email,
      guestCount: sp.guestCount,
      linkedNoticeId: sp.noticeId || '',
      createdBy: 'uid-demo-m1',
      createdByName: members[0].name,
      createdAt: tsAgo(Math.max(600, (12 - i) * 4000)),
    };
  });

  const eventCoversMap: Record<string, string> = {};
  const eventPhotosByEvent: Record<string, EventPhotoRecord[]> = {};
  eventSpecs.forEach((sp, i) => {
    if (sp.coverImg) {
      eventCoversMap[sp.id] = sp.coverImg;
      eventPhotosByEvent[sp.id] = [
        {
          id: `${sp.id}_ph1`,
          eventId: sp.id,
          dataUrl: sp.coverImg,
          caption: `${sp.name} — মাঠ ও আয়োজনের দৃশ্য`,
          uploadedBy: `uid-${members[sp.inChargeIdx].id}`,
          uploadedByName: members[sp.inChargeIdx].name,
          createdAt: tsAgo(2000 + i * 300),
        },
        {
          id: `${sp.id}_ph2`,
          eventId: sp.id,
          dataUrl: i % 2 === 0 ? DEMO_IMAGES.heroCommunity : DEMO_IMAGES.editorial,
          caption: 'স্বেচ্ছাসেবক ও অংশগ্রহণকারীদের অংশগ্রহণ',
          uploadedBy: 'uid-demo-m2',
          uploadedByName: members[1].name,
          createdAt: tsAgo(1900 + i * 300),
        },
      ];
    }
  });

  const volunteersByEvent: Record<string, EventVolunteerRecord[]> = {
    'ev-1': members.slice(3, 15).map((m, i) => ({
      id: `ev-1_${m.id}`,
      eventId: 'ev-1',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      mobile: m.mobile,
      status: i < 9 ? VolunteerStatus.CONFIRMED : VolunteerStatus.PENDING,
      confirmedBy: i < 9 ? 'uid-demo-m5' : '',
      confirmedByName: i < 9 ? members[4].name : '',
      createdAt: tsAgo(1500 - i * 40),
    })),
    'ev-2': members.slice(5, 14).map((m, i) => ({
      id: `ev-2_${m.id}`,
      eventId: 'ev-2',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      mobile: m.mobile,
      status: VolunteerStatus.CONFIRMED,
      confirmedBy: 'uid-demo-m4',
      confirmedByName: members[3].name,
      createdAt: tsAgo(2200 - i * 45),
    })),
    'ev-5': members.slice(10, 18).map((m, i) => ({
      id: `ev-5_${m.id}`,
      eventId: 'ev-5',
      uid: `uid-${m.id}`,
      userName: m.name,
      userRole: m.role,
      mobile: m.mobile,
      status: i < 5 ? VolunteerStatus.CONFIRMED : VolunteerStatus.PENDING,
      confirmedBy: i < 5 ? 'uid-demo-m2' : '',
      confirmedByName: i < 5 ? members[1].name : '',
      createdAt: tsAgo(1100 - i * 50),
    })),
  };

  const attendanceByEvent: Record<string, EventAttendanceRecord[]> = {
    'ev-3': members.slice(0, 32).map((m, i) => ({
      id: `ev-3_${m.id}`,
      eventId: 'ev-3',
      memberId: m.id,
      memberName: m.name,
      memberNumber: m.memberNumber,
      status: i % 6 === 0 ? EventAttendanceStatus.ABSENT : EventAttendanceStatus.PRESENT,
      markedBy: 'uid-demo-m5',
      updatedAt: tsAgo(18000),
    })),
    'ev-4': members.slice(0, 26).map((m, i) => ({
      id: `ev-4_${m.id}`,
      eventId: 'ev-4',
      memberId: m.id,
      memberName: m.name,
      memberNumber: m.memberNumber,
      status: i % 5 === 0 ? EventAttendanceStatus.ABSENT : EventAttendanceStatus.PRESENT,
      markedBy: 'uid-demo-m4',
      updatedAt: tsAgo(38000),
    })),
  };

  // =========================================================================
  // 4. SPORTS (22 Players, 4 Teams, 10 Matches)
  // =========================================================================
  const playerSpecs: Array<{ idx: number; sport: string; jersey: string; pos: string; teamId: string }> = [
    { idx: 3, sport: 'ফুটবল', jersey: '10', pos: 'স্ট্রাইকার', teamId: 'tm-1' },
    { idx: 5, sport: 'ফুটবল', jersey: '7', pos: 'মিডফিল্ডার', teamId: 'tm-1' },
    { idx: 9, sport: 'ফুটবল', jersey: '1', pos: 'গোলকিপার', teamId: 'tm-1' },
    { idx: 12, sport: 'ফুটবল', jersey: '4', pos: 'ডিফেন্ডার', teamId: 'tm-1' },
    { idx: 14, sport: 'ফুটবল', jersey: '9', pos: 'ফরোয়ার্ড', teamId: 'tm-1' },
    { idx: 15, sport: 'ফুটবল', jersey: '6', pos: 'মিডফিল্ডার', teamId: 'tm-1' },
    { idx: 16, sport: 'ফুটবল', jersey: '11', pos: 'উইঙ্গার', teamId: 'tm-1' },
    { idx: 17, sport: 'ফুটবল', jersey: '2', pos: 'ডিফেন্ডার', teamId: 'tm-1' },

    { idx: 7, sport: 'ক্রিকেট', jersey: '18', pos: 'অলরাউন্ডার', teamId: 'tm-2' },
    { idx: 10, sport: 'ক্রিকেট', jersey: '9', pos: 'ফাস্ট বোলার', teamId: 'tm-2' },
    { idx: 18, sport: 'ক্রিকেট', jersey: '45', pos: 'ওপেনার ব্যাটসম্যান', teamId: 'tm-2' },
    { idx: 19, sport: 'ক্রিকেট', jersey: '3', pos: 'উইকেটকিপার', teamId: 'tm-2' },
    { idx: 20, sport: 'ক্রিকেট', jersey: '22', pos: 'স্পিন বোলার', teamId: 'tm-2' },
    { idx: 21, sport: 'ক্রিকেট', jersey: '12', pos: 'মিডল অর্ডার', teamId: 'tm-2' },

    { idx: 22, sport: 'ফুটবল', jersey: '8', pos: 'ক্যাপ্টেন / মিডফিল্ডার', teamId: 'tm-3' },
    { idx: 23, sport: 'ফুটবল', jersey: '14', pos: 'স্ট্রাইকার', teamId: 'tm-3' },
    { idx: 24, sport: 'ফুটবল', jersey: '5', pos: 'ডিফেন্ডার', teamId: 'tm-3' },
    { idx: 25, sport: 'ফুটবল', jersey: '1', pos: 'গোলকিপার', teamId: 'tm-3' },

    { idx: 26, sport: 'ক্রিকেট', jersey: '77', pos: 'অলরাউন্ডার', teamId: 'tm-4' },
    { idx: 27, sport: 'ক্রিকেট', jersey: '19', pos: 'ব্যাটসম্যান', teamId: 'tm-4' },
    { idx: 28, sport: 'ব্যাডমিন্টন', jersey: '15', pos: 'একক ও দ্বৈত', teamId: '' },
    { idx: 29, sport: 'ব্যাডমিন্টন', jersey: '16', pos: 'দ্বৈত জুটি', teamId: '' },
  ];

  const players: SportsPlayerRecord[] = playerSpecs.map((ps, i) => {
    const m = members[ps.idx];
    return {
      id: `pl-${i + 1}`,
      memberId: m.id,
      memberName: m.name,
      memberNumber: m.memberNumber,
      sport: ps.sport,
      jerseyNumber: ps.jersey,
      position: ps.pos,
      teamId: ps.teamId,
      status: PlayerStatus.ACTIVE,
      removed: false,
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(55000 - i * 400),
    };
  });

  const teams: SportsTeamRecord[] = [
    { id: 'tm-1', name: 'ডেমো একাদশ সবুজ', sport: 'ফুটবল', captainPlayerId: 'pl-1', viceCaptainPlayerId: 'pl-2', color: '#059669', description: 'ক্লাবের মূল সিনিয়র ফুটবল দল', archived: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(60000) },
    { id: 'tm-2', name: 'ডেমো ক্রিকেট একাদশ', sport: 'ক্রিকেট', captainPlayerId: 'pl-9', viceCaptainPlayerId: 'pl-10', color: '#EA580C', description: 'ক্লাবের মূল টি-২০ ও ওডিআই ক্রিকেট দল', archived: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(60000) },
    { id: 'tm-3', name: 'ডেমো ইয়ুথ একাদশ', sport: 'ফুটবল', captainPlayerId: 'pl-15', viceCaptainPlayerId: 'pl-16', color: '#0284C7', description: 'অনূর্ধ্ব-২৩ তরুণ ফুটবল স্কোয়াড', archived: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(45000) },
    { id: 'tm-4', name: 'ডেমো টাইগার্স ক্রিকেট', sport: 'ক্রিকেট', captainPlayerId: 'pl-19', viceCaptainPlayerId: 'pl-20', color: '#7C3AED', description: 'ক্লাবের দ্বিতীয় একাদশ ও অনুশীলন দল', archived: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(40000) },
  ];

  const matches: SportsMatchRecord[] = [
    {
      id: 'ma-1', sport: 'ফুটবল', teamId: 'tm-1', teamName: 'ডেমো একাদশ সবুজ', opponent: 'সূর্যমুখী স্পোর্টিং',
      date: isoOffsetDays(3), dateTime: `${isoOffsetDays(3)}T15:30`, venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      matchType: MatchType.CHALLENGE, status: MatchStatus.UPCOMING, manualStatus: false, statusReason: '', linkedNoticeId: 'not-5',
      squad: players.slice(0, 8).map((p, i) => ({ playerId: p.id, memberId: p.memberId, playerName: p.memberName, jerseyNumber: p.jerseyNumber, position: p.position, role: 'xi' as const, isCaptain: i === 0 })),
      squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: false,
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(2200),
    },
    {
      id: 'ma-2', sport: 'ক্রিকেট', teamId: 'tm-2', teamName: 'ডেমো ক্রিকেট একাদশ', opponent: 'উত্তরা রাইডার্স',
      date: isoOffsetDays(6), dateTime: `${isoOffsetDays(6)}T09:00`, venue: 'মডেল স্কুল ক্রিকেট মাঠ',
      matchType: MatchType.FRIENDLY, status: MatchStatus.UPCOMING, manualStatus: false, statusReason: '', linkedNoticeId: '',
      squad: players.slice(8, 14).map((p, i) => ({ playerId: p.id, memberId: p.memberId, playerName: p.memberName, jerseyNumber: p.jerseyNumber, position: p.position, role: 'xi' as const, isCaptain: i === 0 })),
      squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: false,
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(3400),
    },
    {
      id: 'ma-3', sport: 'ফুটবল', teamId: 'tm-3', teamName: 'ডেমো ইয়ুথ একাদশ', opponent: 'প্রগতি যুব সংঘ',
      date: isoOffsetDays(4), dateTime: `${isoOffsetDays(4)}T15:30`, venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      matchType: MatchType.CHALLENGE, status: MatchStatus.UPCOMING, manualStatus: false, statusReason: '', linkedNoticeId: '',
      squad: players.slice(14, 18).map((p, i) => ({ playerId: p.id, memberId: p.memberId, playerName: p.memberName, jerseyNumber: p.jerseyNumber, position: p.position, role: 'xi' as const, isCaptain: i === 0 })),
      squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: false,
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(3100),
    },
    {
      id: 'ma-4', sport: 'ফুটবল', teamId: 'tm-1', teamName: 'ডেমো একাদশ সবুজ', opponent: 'ডেমো ইয়ুথ একাদশ',
      date: isoOffsetDays(-5), dateTime: `${isoOffsetDays(-5)}T15:30`, venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      matchType: MatchType.CHALLENGE, status: MatchStatus.COMPLETED, manualStatus: true, statusReason: '', linkedNoticeId: '',
      squad: [], squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: true,
      result: { ourScore: '3', opponentScore: '2', outcome: MatchOutcome.WIN, manOfTheMatchPlayerId: 'pl-1', manOfTheMatchName: members[3].name, summary: 'দ্বিতীয়ার্ধে ২টি গোল করে দারুণ জয়।', hasPhoto: false, playerStats: [{ playerId: 'pl-1', goals: 2, runs: null, wickets: null }, { playerId: 'pl-2', goals: 1, runs: null, wickets: null }], enteredBy: 'uid-demo-m4', enteredByName: members[3].name, enteredAtMs: Date.now() - 5 * 86_400_000, corrections: [] },
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(9000),
    },
    {
      id: 'ma-5', sport: 'ফুটবল', teamId: 'tm-1', teamName: 'ডেমো একাদশ সবুজ', opponent: 'প্রগতি যুব সংঘ',
      date: isoOffsetDays(-14), dateTime: `${isoOffsetDays(-14)}T15:30`, venue: 'কেন্দ্রীয় মাঠ',
      matchType: MatchType.CHALLENGE, status: MatchStatus.COMPLETED, manualStatus: true, statusReason: '', linkedNoticeId: '',
      squad: [], squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: true,
      result: { ourScore: '2', opponentScore: '0', outcome: MatchOutcome.WIN, manOfTheMatchPlayerId: 'pl-2', manOfTheMatchName: members[5].name, summary: 'সাকিবুল ও তৌহিদুলের গোলে ক্লিন শিট জয়।', hasPhoto: false, playerStats: [{ playerId: 'pl-2', goals: 1, runs: null, wickets: null }], enteredBy: 'uid-demo-m4', enteredByName: members[3].name, enteredAtMs: Date.now() - 14 * 86_400_000, corrections: [] },
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(22000),
    },
    {
      id: 'ma-6', sport: 'ফুটবল', teamId: 'tm-1', teamName: 'ডেমো একাদশ সবুজ', opponent: 'উদয়ন ফুটবল ক্লাব',
      date: isoOffsetDays(-10), dateTime: `${isoOffsetDays(-10)}T15:30`, venue: 'মডেল স্কুল মাঠ',
      matchType: MatchType.CHALLENGE, status: MatchStatus.COMPLETED, manualStatus: true, statusReason: '', linkedNoticeId: '',
      squad: [], squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: true,
      result: { ourScore: '1', opponentScore: '1', outcome: MatchOutcome.DRAW, manOfTheMatchPlayerId: 'pl-3', manOfTheMatchName: members[9].name, summary: 'পেনাল্টি সেভ করে গোলকিপার দলের হার বাঁচান।', hasPhoto: false, playerStats: [], enteredBy: 'uid-demo-m4', enteredByName: members[3].name, enteredAtMs: Date.now() - 10 * 86_400_000, corrections: [] },
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(17000),
    },
    {
      id: 'ma-7', sport: 'ক্রিকেট', teamId: 'tm-2', teamName: 'ডেমো ক্রিকেট একাদশ', opponent: 'মিরপুর রাইডার্স (ফাইনাল)',
      date: clampMonthDay(prevMonth2, 18), dateTime: `${clampMonthDay(prevMonth2, 18)}T14:00`, venue: 'মডেল স্কুল ক্রিকেট মাঠ',
      matchType: MatchType.CHALLENGE, status: MatchStatus.COMPLETED, manualStatus: true, statusReason: '', linkedNoticeId: '',
      squad: [], squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: true,
      result: { ourScore: '189/6', opponentScore: '168/8', outcome: MatchOutcome.WIN, manOfTheMatchPlayerId: 'pl-9', manOfTheMatchName: members[7].name, summary: '২১ রানে চ্যাম্পিয়ন ডেমো ক্রিকেট একাদশ!', hasPhoto: false, playerStats: [{ playerId: 'pl-9', runs: 91, wickets: 2, goals: null }, { playerId: 'pl-10', runs: 22, wickets: 4, goals: null }], enteredBy: 'uid-demo-m4', enteredByName: members[3].name, enteredAtMs: Date.now() - 42 * 86_400_000, corrections: [] },
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(62000),
    },
    {
      id: 'ma-8', sport: 'ক্রিকেট', teamId: 'tm-2', teamName: 'ডেমো ক্রিকেট একাদশ', opponent: 'ধানমন্ডি টাইটানস',
      date: clampMonthDay(prevMonth1, 20), dateTime: `${clampMonthDay(prevMonth1, 20)}T09:30`, venue: 'মডেল স্কুল ক্রিকেট মাঠ',
      matchType: MatchType.FRIENDLY, status: MatchStatus.COMPLETED, manualStatus: true, statusReason: '', linkedNoticeId: '',
      squad: [], squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: true,
      result: { ourScore: '154/8', opponentScore: '160/4', outcome: MatchOutcome.LOSS, manOfTheMatchPlayerId: 'pl-10', manOfTheMatchName: members[10].name, summary: '৬ উইকেটে পরাজয় (প্রীতি ম্যাচ)', hasPhoto: false, playerStats: [], enteredBy: 'uid-demo-m4', enteredByName: members[3].name, enteredAtMs: Date.now() - 36 * 86_400_000, corrections: [] },
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(53000),
    },
    {
      id: 'ma-9', sport: 'ব্যাডমিন্টন', teamId: '', teamName: 'ক্লাব ব্যাডমিন্টন জুটি', opponent: 'কল্যাণপুর স্পোর্টিং',
      date: isoOffsetDays(-28), dateTime: `${isoOffsetDays(-28)}T18:30`, venue: 'মিরপুর ইনডোর কোর্ট',
      matchType: MatchType.CHALLENGE, status: MatchStatus.COMPLETED, manualStatus: true, statusReason: '', linkedNoticeId: '',
      squad: [], squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: true,
      result: { ourScore: '2', opponentScore: '0', outcome: MatchOutcome.WIN, manOfTheMatchPlayerId: 'pl-21', manOfTheMatchName: members[28].name, summary: 'সরাসরি ২ সেটে জয় (২১-১৬, ২১-১৮)।', hasPhoto: false, playerStats: [], enteredBy: 'uid-demo-m4', enteredByName: members[3].name, enteredAtMs: Date.now() - 28 * 86_400_000, corrections: [] },
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(41000),
    },
    {
      id: 'ma-10', sport: 'ফুটবল', teamId: 'tm-3', teamName: 'ডেমো ইয়ুথ একাদশ', opponent: 'নবজাগরণ ক্রীড়া চক্র',
      date: isoOffsetDays(-12), dateTime: `${isoOffsetDays(-12)}T15:30`, venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      matchType: MatchType.PRACTICE, status: MatchStatus.COMPLETED, manualStatus: true, statusReason: '', linkedNoticeId: '',
      squad: [], squadCorrected: false, squadCorrectedByName: '', squadCorrectedAtMs: 0, resultSaved: true,
      result: { ourScore: '4', opponentScore: '1', outcome: MatchOutcome.WIN, manOfTheMatchPlayerId: 'pl-15', manOfTheMatchName: members[22].name, summary: 'তরুণ একাদশের বড় জয়।', hasPhoto: false, playerStats: [], enteredBy: 'uid-demo-m4', enteredByName: members[3].name, enteredAtMs: Date.now() - 12 * 86_400_000, corrections: [] },
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(19000),
    },
  ];

  // =========================================================================
  // 5. SOCIAL WORK: 28 BLOOD DONORS, 18 DONATIONS, 6 BLOOD NEEDS, 6 AID CASES, 6 ACTIVITIES
  // =========================================================================
  const memberDonors: BloodDonorRecord[] = members
    .filter((m) => m.bloodGroup !== 'unknown')
    .slice(0, 24)
    .map((m, i) => ({
      id: `dn-${m.id}`,
      isMember: true,
      memberId: m.id,
      memberEmailLower: m.email,
      name: m.name,
      mobile: m.mobile,
      bloodGroup: m.bloodGroup as BloodDonorRecord['bloodGroup'],
      area: m.address,
      upazila: i % 2 === 0 ? 'মিরপুর' : 'ধানমন্ডি',
      lastDonationDate:
        i % 4 === 0
          ? isoOffsetDays(-135 - i * 3)
          : i % 4 === 1
            ? isoOffsetDays(-35 - i * 2)
            : i % 4 === 2
              ? isoOffsetDays(-100 - i)
              : '',
      donationCount: (i % 5) + 1,
      willingToDonate: i !== 19,
      archived: false,
      createdBy: 'uid-demo-m5',
      createdByName: members[4].name,
      createdAt: tsAgo(60000 - i * 800),
    }));

  const outsideDonors: BloodDonorRecord[] = [
    { id: 'dn-out-1', isMember: false, memberId: '', memberEmailLower: '', name: 'কামরুল ইসলাম (এলাকাবাসী)', mobile: '01844000101', bloodGroup: 'O-', area: 'মিরপুর-১১', upazila: 'মিরপুর', lastDonationDate: isoOffsetDays(-150), donationCount: 6, willingToDonate: true, archived: false, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(48000) },
    { id: 'dn-out-2', isMember: false, memberId: '', memberEmailLower: '', name: 'নাজমুল হুদা (বন্ধু মহল)', mobile: '01844000102', bloodGroup: 'AB-', area: 'মোহাম্মদপুর', upazila: 'মোহাম্মদপুর', lastDonationDate: isoOffsetDays(-115), donationCount: 3, willingToDonate: true, archived: false, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(44000) },
    { id: 'dn-out-3', isMember: false, memberId: '', memberEmailLower: '', name: 'সাবিহা চৌধুরী', mobile: '01844000103', bloodGroup: 'A-', area: 'বনানী', upazila: 'বনানী', lastDonationDate: isoOffsetDays(-25), donationCount: 2, willingToDonate: true, archived: false, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(32000) },
    { id: 'dn-out-4', isMember: false, memberId: '', memberEmailLower: '', name: 'রিয়াজ উদ্দিন', mobile: '01844000104', bloodGroup: 'B-', area: 'উত্তরা-৭', upazila: 'উত্তরা', lastDonationDate: '', donationCount: 1, willingToDonate: true, archived: false, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(22000) },
  ];

  const donors = [...memberDonors, ...outsideDonors];

  const donations: BloodDonationRecord[] = donors.slice(0, 18).map((d, i) => ({
    id: `bd-${i + 1}`,
    donorId: d.id,
    donorName: d.name,
    memberId: d.memberId,
    memberEmailLower: d.memberEmailLower,
    bloodGroup: d.bloodGroup,
    date: isoOffsetDays(-12 - i * 11),
    placeOrFor: ['ঢাকা মেডিকেল কলেজ হাসপাতাল', 'সোহরাওয়ার্দী মেডিকেল কলেজ', 'কুর্মিটোলা জেনারেল হাসপাতাল', 'ইবনে সিনা মিরপুর', 'হৃদরোগ ইনস্টিটিউট'][i % 5],
    recordedBy: 'uid-demo-m5',
    recordedByName: members[4].name,
    createdAt: tsAgo(18000 + i * 12000),
  }));

  const bloodNeeds: BloodNeedRecord[] = [
    { id: 'bn-1', bloodGroup: 'A+', bags: 2, hospital: 'শহীদ সোহরাওয়ার্দী হাসপাতাল', contactPhone: '01711000099', neededDate: isoOffsetDays(1), neededTime: '14:00', details: 'রোগীর নাম: আবুল কালাম (অপারেশন)\nজরুরিতা: অতি জরুরি', status: BloodNeedStatus.ACTIVE, linkedNoticeId: 'not-6', fulfilledBy: '', fulfilledByName: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(180) },
    { id: 'bn-2', bloodGroup: 'O-', bags: 1, hospital: 'জাতীয় হৃদরোগ ইনস্টিটিউট', contactPhone: '01711000098', neededDate: isoOffsetDays(2), neededTime: '10:30', details: 'বাইপাস সার্জারির জন্য দুর্লভ O- রক্ত প্রয়োজন।\nজরুরিতা: জরুরি', status: BloodNeedStatus.ACTIVE, linkedNoticeId: '', fulfilledBy: '', fulfilledByName: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(450) },
    { id: 'bn-3', bloodGroup: 'B+', bags: 1, hospital: 'ইবনে সিনা হাসপাতাল মিরপুর', contactPhone: '01711000097', neededDate: isoOffsetDays(4), neededTime: '16:00', details: 'থ্যালাসেমিয়া শিশুর নিয়মিত রক্ত পরিসঞ্চালন।\nজরুরিতা: সাধারণ', status: BloodNeedStatus.ACTIVE, linkedNoticeId: '', fulfilledBy: '', fulfilledByName: '', createdBy: 'uid-demo-m12', createdByName: members[11].name, createdAt: tsAgo(1100) },
    { id: 'bn-4', bloodGroup: 'O+', bags: 2, hospital: 'ঢাকা মেডিকেল কলেজ', contactPhone: '01711000096', neededDate: isoOffsetDays(-10), neededTime: '11:00', details: 'দুর্ঘটনায় আহত রোগীর জন্য প্রয়োজন ছিল।', status: BloodNeedStatus.FULFILLED, linkedNoticeId: '', fulfilledBy: 'uid-demo-m1', fulfilledByName: members[0].name, fulfilledAt: tsAgo(13500), createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(14000) },
    { id: 'bn-5', bloodGroup: 'AB+', bags: 1, hospital: 'বাংলাদেশ স্পেশালাইজড হাসপাতাল', contactPhone: '01711000095', neededDate: isoOffsetDays(-22), neededTime: '15:00', details: 'প্রসূতি মায়ের জরুরি রক্তদান সফল হয়েছে।', status: BloodNeedStatus.FULFILLED, linkedNoticeId: '', fulfilledBy: 'uid-demo-m5', fulfilledByName: members[4].name, fulfilledAt: tsAgo(31000), createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(32000) },
    { id: 'bn-6', bloodGroup: 'A+', bags: 1, hospital: 'কুর্মিটোলা হাসপাতাল', contactPhone: '01711000094', neededDate: isoOffsetDays(-35), neededTime: '09:00', details: 'ডেঙ্গু রোগীর প্লাটিলেট সংগ্রহ।', status: BloodNeedStatus.FULFILLED, linkedNoticeId: '', fulfilledBy: 'uid-demo-m17', fulfilledByName: members[16].name, fulfilledAt: tsAgo(49000), createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(50000) },
  ];

  const aidCases: AidCaseRecord[] = [
    { id: 'aid-1', publicTitle: 'শীতবস্ত্র বিতরণ ২০২৬ (৭০ পরিবার)', isPrivate: false, type: AidCaseType.POOR_FAMILY, description: 'মিরপুর ও রেলগেট বস্তির ৭০টি দুঃস্থ পরিবার ও প্রবীণদের জন্য ভারী কম্বল বিতরণ কর্মসূচি।', targetAmount: 40000, fundId: 'social', hasPhoto: true, photoConsent: true, status: AidCaseStatus.OPEN, closingNote: '', closingAmountGiven: 0, closingDate: '', closedBy: '', closedByName: '', linkedNoticeId: 'not-3', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(12000) },
    { id: 'aid-2', publicTitle: 'জরুরি হৃদরোগ চিকিৎসা সহায়তা', isPrivate: false, type: AidCaseType.MEDICAL, description: 'স্থানীয় দিনমজুর আব্দুর রহিম মিয়ার হার্টের ভালভ ও ওষুধের ব্যয় নির্বাহে তহবিল সংগ্রহ।', targetAmount: 25000, fundId: 'social', hasPhoto: true, photoConsent: true, status: AidCaseStatus.OPEN, closingNote: '', closingAmountGiven: 0, closingDate: '', closedBy: '', closedByName: '', linkedNoticeId: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(8500) },
    { id: 'aid-3', publicTitle: 'নবীন শিক্ষার্থী বই ও টিউশন বৃত্তি', isPrivate: true, type: AidCaseType.EDUCATION, description: 'অসচ্ছল পরিবারের ৫ জন এসএসসি ও এইচএসসি পরীক্ষার্থীর ফরম ফিলাপ ও গাইড বই সহায়তা।', targetAmount: 15000, fundId: 'social', hasPhoto: false, photoConsent: true, status: AidCaseStatus.OPEN, closingNote: '', closingAmountGiven: 0, closingDate: '', closedBy: '', closedByName: '', linkedNoticeId: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(4500) },
    { id: 'aid-4', publicTitle: 'মেধাবী শিক্ষার্থী তানজিলের কলেজ ভর্তি', isPrivate: false, type: AidCaseType.EDUCATION, description: 'এ+ প্রাপ্ত দরিদ্র শিক্ষার্থীর কলেজে ভর্তি ও প্রথম বছরের বইয়ের খরচ প্রদান।', targetAmount: 12000, fundId: 'social', hasPhoto: true, photoConsent: true, status: AidCaseStatus.COMPLETED, closingNote: 'কলেজের রসিদসহ সম্পূর্ণ ভর্তি ফি ও বই হস্তান্তর করা হয়েছে।', closingAmountGiven: 9500, closingDate: clampMonthDay(prevMonth3, 24), closedBy: 'uid-demo-m5', closedByName: members[4].name, linkedNoticeId: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(135000) },
    { id: 'aid-5', publicTitle: 'অগ্নিকাণ্ডে ক্ষতিগ্রস্ত পরিবার পুনর্বাসন', isPrivate: false, type: AidCaseType.HOUSE_REPAIR, description: 'বাড্ডা আনন্দনগরে ক্ষতিগ্রস্ত ১২টি পরিবারের মাঝে জরুরি ত্রাণ ও গৃহনির্মাণ সহায়তা।', targetAmount: 20000, fundId: 'emergency', hasPhoto: true, photoConsent: true, status: AidCaseStatus.COMPLETED, closingNote: 'সরেজমিনে ১২ পরিবারের হাতে সহায়তা পৌঁছে দেওয়া হয়েছে।', closingAmountGiven: 15000, closingDate: clampMonthDay(prevMonth2, 16), closedBy: 'uid-demo-m1', closedByName: members[0].name, linkedNoticeId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(102000) },
    { id: 'aid-6', publicTitle: 'প্রবীণ নাগরিক হুইলচেয়ার প্রদান', isPrivate: true, type: AidCaseType.MEDICAL, description: 'পক্ষাঘাতগ্রস্ত প্রবীণ নাগরিকের চলাচলের সুবিধার্থে ১টি হুইলচেয়ার ক্রয়।', targetAmount: 8500, fundId: 'social', hasPhoto: false, photoConsent: false, status: AidCaseStatus.CLOSED, closingNote: 'অন্য একটি দাতা সংস্থা থেকে প্রাপ্ত হওয়ায় কেসটি সমন্বয়পূর্বক সমাপ্ত করা হয়েছে।', closingAmountGiven: 2500, closingDate: clampMonthDay(prevMonth4, 28), closedBy: 'uid-demo-m5', closedByName: members[4].name, linkedNoticeId: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(165000) },
  ];

  const activities: SocialActivityRecord[] = [
    { id: 'act-1', name: 'বৃক্ষরোপণ কর্মসূচি ২০২৬', type: SocialActivityType.TREE_PLANTING, date: isoOffsetDays(-85), place: 'স্কুল সড়ক ও মাঠপাড়', details: 'অবস্থা: সম্পন্ন\n১২০টি ফলজ, বনজ ও ওষুধি চারা রোপণ করা হয়েছে।', budget: 5000, fundId: 'social', beneficiaryCount: 120, beneficiaryLabel: 'চারা', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(125000) },
    { id: 'act-2', name: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ও ডায়াবেটিস ক্যাম্প', type: SocialActivityType.OTHER, date: isoOffsetDays(-14), place: 'ক্লাব চত্বর', details: 'অবস্থা: সম্পন্ন\nমেডিকেল টিমের সহযোগিতায় ১১২ জনের রক্তের গ্রুপ নির্ণয়।', budget: 6500, fundId: 'social', beneficiaryCount: 112, beneficiaryLabel: 'ব্যক্তি', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(22000) },
    { id: 'act-3', name: 'দুঃস্থ পরিবার খাদ্য সহায়তা ড্রাইভ', type: SocialActivityType.EID_GOODS, date: clampMonthDay(prevMonth1, 22), place: 'কল্যাণপুর বেড়িবাঁধ এলাকা', details: 'অবস্থা: সম্পন্ন\n২৫টি পরিবারের মাঝে চাল, ডাল ও তেল বিতরণ।', budget: 9400, fundId: 'social', beneficiaryCount: 25, beneficiaryLabel: 'পরিবার', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(40000) },
    { id: 'act-4', name: 'শীতবস্ত্র ও কম্বল বিতরণ প্রস্তুতি', type: SocialActivityType.WINTER_CLOTHES, date: isoOffsetDays(3), place: 'মিরপুর ১০ ও রেলগেট এলাকা', details: 'অবস্থা: চলমান\n৭০টি পরিবারের জন্য কম্বল সংগ্রহ ও প্যাকেজিং চলছে।', budget: 18500, fundId: 'social', beneficiaryCount: 70, beneficiaryLabel: 'পরিবার', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(4200) },
    { id: 'act-5', name: 'বিনামূল্যে চক্ষু ও ডায়াবেটিস পরীক্ষা', type: SocialActivityType.OTHER, date: clampMonthDay(prevMonth4, 15), place: 'মডেল স্কুল প্রাঙ্গণ', details: 'অবস্থা: সম্পন্ন\nঅ্যালামনাই ডাক্তারদের উপস্থিতিতে ৮০ জনকে চশমা ও ওষুধ বিতরণ।', budget: 11200, fundId: 'social', beneficiaryCount: 80, beneficiaryLabel: 'রোগী', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(162000) },
    { id: 'act-6', name: 'এলাকা পরিচ্ছন্নতা ও মশক নিধন সচেতনতা', type: SocialActivityType.CLEANING, date: clampMonthDay(prevMonth2, 10), place: 'ওয়ার্ড ২ ও খেলার মাঠ', details: 'অবস্থা: সম্পন্ন\nডেঙ্গু প্রতিরোধে পরিচ্ছন্নতা ও লিফলেট বিতরণ।', budget: 3500, fundId: 'social', beneficiaryCount: 150, beneficiaryLabel: 'বাড়ি', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(95000) },
  ];

  // =========================================================================
  // 6. ELECTIONS (2: VOTING + PUBLISHED), CANDIDATES (12), COMMITTEE HISTORY (3), POLLS (4)
  // =========================================================================
  const elecPosts = DEFAULT_COMMITTEE_POSTS.slice(0, 3);
  const elections: ElectionRecord[] = [
    {
      id: 'elec-1',
      name: 'বার্ষিক কার্যনির্বাহী কমিটি নির্বাচন ২০২৬–২০২৭',
      term: '২০২৬–২০২৭',
      nominationEndDate: isoOffsetDays(-3),
      votingStartAt: `${isoOffsetDays(-1)}T08:00`,
      votingEndAt: `${isoOffsetDays(3)}T22:00`,
      status: ElectionStatus.VOTING,
      posts: elecPosts,
      voterCount: 62,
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
      createdByName: members[0].name,
      createdAt: tsAgo(8000),
    },
    {
      id: 'elec-2',
      name: 'কার্যনির্বাহী কমিটি নির্বাচন ২০২৫–২০২৬',
      term: '২০২৫–২০২৬',
      nominationEndDate: '2025-12-10',
      votingStartAt: '2025-12-15T08:00',
      votingEndAt: '2025-12-15T20:00',
      status: ElectionStatus.PUBLISHED,
      posts: elecPosts,
      voterCount: 50,
      unaccountedMemberCount: 0,
      parentElectionId: '',
      reVotePostTitle: '',
      closedEarly: false,
      closeReason: '',
      closedBy: 'uid-demo-m1',
      closedByName: members[0].name,
      cancelReason: '',
      cancelledBy: '',
      cancelledByName: '',
      handoverDone: true,
      handoverBy: 'uid-demo-m1',
      handoverByName: members[0].name,
      handoverNoticeId: 'not-1',
      handoverNote: 'শান্তিপূর্ণ ভোটগ্রহণের মাধ্যমে নির্বাচিত কমিটির নিকট দায়িত্ব হস্তান্তর সম্পন্ন।',
      createdBy: 'uid-demo-m1',
      createdByName: members[0].name,
      createdAt: tsAgo(140000),
    },
  ];

  const candidates: ElectionCandidate[] = [
    // elec-1 candidates
    { id: 'cand-1', electionId: 'elec-1', postId: 'post_president', postTitle: 'সভাপতি', memberId: 'demo-m1', memberNumber: members[0].memberNumber, name: members[0].name, symbol: 'তারা', statement: 'স্বচ্ছ, ডিজিটাল ও গতিশীল ক্লাব পরিচালনা অব্যাহত রাখা', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(7200) },
    { id: 'cand-2', electionId: 'elec-1', postId: 'post_president', postTitle: 'সভাপতি', memberId: 'demo-m6', memberNumber: members[5].memberNumber, name: members[5].name, symbol: 'সূর্য', statement: 'তরুণদের জন্য নতুন ক্রীড়া একাডেমি ও কর্মসংস্থান উদ্যোগ', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m6', createdByName: members[5].name, createdAt: tsAgo(7100) },
    { id: 'cand-3', electionId: 'elec-1', postId: 'post_general_secretary', postTitle: 'সাধারণ সম্পাদক', memberId: 'demo-m2', memberNumber: members[1].memberNumber, name: members[1].name, symbol: 'কলম', statement: 'নিয়মিত সভা, গঠনতন্ত্র অনুসরণ এবং ডিজিটাল সদস্য সেবা', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(7000) },
    { id: 'cand-4', electionId: 'elec-1', postId: 'post_general_secretary', postTitle: 'সাধারণ সম্পাদক', memberId: 'demo-m13', memberNumber: members[12].memberNumber, name: members[12].name, symbol: 'বই', statement: 'পাঠাগার সম্প্রসারণ ও ওয়ার্ডভিত্তিক সমন্বয় জোরদার', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m13', createdByName: members[12].name, createdAt: tsAgo(6900) },
    { id: 'cand-5', electionId: 'elec-1', postId: 'post_cashier', postTitle: 'ক্যাশিয়ার', memberId: 'demo-m3', memberNumber: members[2].memberNumber, name: members[2].name, symbol: 'তালা-চাবি', statement: 'প্রতি মাসে নির্ভুল অডিট ও অনলাইন রসিদ ব্যবস্থা', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(6800) },
    { id: 'cand-6', electionId: 'elec-1', postId: 'post_cashier', postTitle: 'ক্যাশিয়ার', memberId: 'demo-m15', memberNumber: members[14].memberNumber, name: members[14].name, symbol: 'পাল্লা', statement: 'চাঁদা আদায়ে অটো-রিমাইন্ডার ও স্পন্সর তহবিল বৃদ্ধি', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m15', createdByName: members[14].name, createdAt: tsAgo(6700) },

    // elec-2 published winners + runners up
    { id: 'cand-21', electionId: 'elec-2', postId: 'post_president', postTitle: 'সভাপতি', memberId: 'demo-m1', memberNumber: members[0].memberNumber, name: members[0].name, symbol: 'তারা', statement: 'ক্লাবের ডিজিটাল রূপান্তর ও তহবিল শক্তিশালীকরণ', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(135000) },
    { id: 'cand-22', electionId: 'elec-2', postId: 'post_president', postTitle: 'সভাপতি', memberId: 'demo-m10', memberNumber: members[9].memberNumber, name: members[9].name, symbol: 'ঘড়ি', statement: 'সকল সদস্যের সক্রিয় অংশগ্রহণ', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m10', createdByName: members[9].name, createdAt: tsAgo(135000) },
    { id: 'cand-23', electionId: 'elec-2', postId: 'post_general_secretary', postTitle: 'সাধারণ সম্পাদক', memberId: 'demo-m2', memberNumber: members[1].memberNumber, name: members[1].name, symbol: 'কলম', statement: 'স্বচ্ছ দাপ্তরিক রেকর্ড ও সময়ানুবর্তিতা', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(135000) },
    { id: 'cand-24', electionId: 'elec-2', postId: 'post_general_secretary', postTitle: 'সাধারণ সম্পাদক', memberId: 'demo-m14', memberNumber: members[13].memberNumber, name: members[13].name, symbol: 'প্রদীপ', statement: 'স্বেচ্ছাসেবী নেটওয়ার্ক সম্প্রসারণ', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m14', createdByName: members[13].name, createdAt: tsAgo(135000) },
    { id: 'cand-25', electionId: 'elec-2', postId: 'post_cashier', postTitle: 'ক্যাশিয়ার', memberId: 'demo-m3', memberNumber: members[2].memberNumber, name: members[2].name, symbol: 'তালা-চাবি', statement: '১০০% ভাউচার ও মাসিক হিসাব প্রকাশ', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(135000) },
    { id: 'cand-26', electionId: 'elec-2', postId: 'post_cashier', postTitle: 'ক্যাশিয়ার', memberId: 'demo-m11', memberNumber: members[10].memberNumber, name: members[10].name, symbol: 'বই', statement: 'সাশ্রয়ী বাজেট ব্যবস্থাপনা', status: CandidateStatus.ACTIVE, withdrawReason: '', createdBy: 'uid-demo-m11', createdByName: members[10].name, createdAt: tsAgo(135000) },
  ];

  const committeeHistory: CommitteeHistoryRecord[] = [
    {
      id: 'ch-1',
      electionId: 'elec-2',
      electionName: 'কার্যনির্বাহী কমিটি ২০২৫–২০২৬',
      term: '২০২৫–২০২৬',
      fromLabel: 'জানুয়ারি ২০২৫',
      toDate: '২০২৫-১২-৩১',
      members: members.slice(0, 10).map((m) => ({
        memberId: m.id,
        memberNumber: m.memberNumber,
        name: m.name,
        role: m.role,
        roleLabel: ROLE_META[m.role].label,
      })),
      handoverBy: 'uid-demo-m1',
      handoverByName: members[0].name,
      note: 'সফলভাবে ১২টি সামাজিক ও ৩টি ক্রীড়া টুর্নামেন্ট সম্পন্ন হয়েছে।',
      createdAt: tsAgo(90000),
    },
    {
      id: 'ch-2',
      electionId: 'old-elec-2023',
      electionName: 'কার্যনির্বাহী কমিটি ২০২৩–২০২৪',
      term: '২০২৩–২০২৪',
      fromLabel: 'জানুয়ারি ২০২৩',
      toDate: '২০২৪-১২-৩১',
      members: members.slice(0, 6).map((m) => ({
        memberId: m.id,
        memberNumber: m.memberNumber,
        name: m.name,
        role: m.role,
        roleLabel: ROLE_META[m.role].label,
      })),
      handoverBy: 'uid-demo-m1',
      handoverByName: members[0].name,
      note: 'রক্তদান নেটওয়ার্ক ও পাঠাগার প্রতিষ্ঠা।',
      createdAt: tsAgo(180000),
    },
    {
      id: 'ch-3',
      electionId: 'old-elec-2022',
      electionName: 'প্রতিষ্ঠাতা আহ্বায়ক কমিটি ২০২২',
      term: '২০২২',
      fromLabel: 'জানুয়ারি ২০২২',
      toDate: '২০২২-১২-৩১',
      members: [members[0], members[5], members[2]].map((m) => ({
        memberId: m.id,
        memberNumber: m.memberNumber,
        name: m.name,
        role: m.role,
        roleLabel: ROLE_META[m.role].label,
      })),
      handoverBy: 'uid-demo-m1',
      handoverByName: members[0].name,
      note: 'গঠনতন্ত্র প্রণয়ন ও প্রাথমিক সদস্য সংগ্রহ।',
      createdAt: tsAgo(260000),
    },
  ];

  const polls: PollRecord[] = [
    {
      id: 'poll-1',
      question: 'আগামী বর্ষবরণ ও বার্ষিক পিকনিক ২০২৭ কোথায় আয়োজন করা ভালো হবে?',
      options: [
        { id: 'opt-1', text: 'গাজীপুর সবুজ রিসোর্ট' },
        { id: 'opt-2', text: 'নরসিংদী ড্রিম হলিডে পার্ক' },
        { id: 'opt-3', text: 'সোনারগাঁও লোকশিল্প ও তাজমহল' },
      ],
      endDate: isoOffsetDays(5),
      audience: PollAudience.ALL,
      resultVisibility: PollResultVisibility.AFTER_VOTE,
      privacy: PollPrivacy.PUBLIC,
      allowVoteChange: true,
      linkedNoticeId: 'not-9',
      status: PollStatus.OPEN,
      closedReason: '',
      createdBy: 'uid-demo-m2',
      createdByName: members[1].name,
      createdAt: tsAgo(1200),
    },
    {
      id: 'poll-2',
      question: 'জরুরি তহবিলের ন্যূনতম রিজার্ভ সীমা ২৫,০০০ টাকা নির্ধারণ করা হোক কি?',
      options: [
        { id: 'opt-2a', text: 'হ্যাঁ, ২৫,০০০ টাকা রিজার্ভ রাখা উচিত' },
        { id: 'opt-2b', text: '১৫,০০০ টাকা রাখলেই যথেষ্ট' },
      ],
      endDate: isoOffsetDays(7),
      audience: PollAudience.ALL,
      resultVisibility: PollResultVisibility.AFTER_VOTE,
      privacy: PollPrivacy.SECRET,
      allowVoteChange: false,
      linkedNoticeId: '',
      status: PollStatus.OPEN,
      closedReason: '',
      createdBy: 'uid-demo-m3',
      createdByName: members[2].name,
      createdAt: tsAgo(2400),
    },
    {
      id: 'poll-3',
      question: 'নতুন বছরের ফুটবল ও ক্রিকেট জার্সির প্রধান রঙ কোনটি হবে?',
      options: [
        { id: 'opt-3a', text: 'এমেরাল্ড সবুজ ও সাদা' },
        { id: 'opt-3b', text: 'গাঢ় নীল ও সোনালী' },
        { id: 'opt-3c', text: 'মেরুন ও কালো' },
      ],
      endDate: isoOffsetDays(-3),
      audience: PollAudience.ALL,
      resultVisibility: PollResultVisibility.AFTER_VOTE,
      privacy: PollPrivacy.PUBLIC,
      allowVoteChange: false,
      linkedNoticeId: '',
      status: PollStatus.CLOSED,
      closedReason: 'ভোটগ্রহণ সম্পন্ন — এমেরাল্ড সবুজ নির্বাচিত হয়েছে।',
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(14000),
    },
    {
      id: 'poll-4',
      question: 'শীতকালীন সামাজিক প্রকল্পে কোনটি সর্বোচ্চ অগ্রাধিকার পাবে?',
      options: [
        { id: 'opt-4a', text: 'শীতবস্ত্র ও কম্বল বিতরণ' },
        { id: 'opt-4b', text: 'শিক্ষার্থী বই ও বৃত্তি সহায়তা' },
      ],
      endDate: isoOffsetDays(-12),
      audience: PollAudience.COMMITTEE,
      resultVisibility: PollResultVisibility.AFTER_END,
      privacy: PollPrivacy.SECRET,
      allowVoteChange: false,
      linkedNoticeId: '',
      status: PollStatus.CLOSED,
      closedReason: 'কমিটির সিদ্ধান্ত অনুযায়ী শীতবস্ত্র প্রকল্প চালু হয়েছে।',
      createdBy: 'uid-demo-m5',
      createdByName: members[4].name,
      createdAt: tsAgo(28000),
    },
  ];

  // =========================================================================
  // 7. GALLERY ALBUMS (6), HISTORY (6), AWARDS (6), LOST & FOUND (5), COMPLAINTS (5), APPLICATIONS (8)
  // =========================================================================
  const albums: GalleryAlbumRecord[] = [
    { id: 'alb-1', name: 'রক্তের গ্রুপ নির্ণয় ক্যাম্প ২০২৬', date: isoOffsetDays(-14), description: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ও চিকিৎসা পরামর্শের স্মৃতি', visibility: AlbumVisibility.ALL, linkedType: AlbumLinkedType.SOCIAL, linkedId: 'act-2', linkedTitle: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয়', coverPhotoId: 'gph-1', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(20000) },
    { id: 'alb-2', name: 'বিজয় দিবস ফুটবল কাপ', date: isoOffsetDays(-5), description: 'লিগ ও সেমিফাইনালের রোমাঞ্চকর মুহূর্ত', visibility: AlbumVisibility.ALL, linkedType: AlbumLinkedType.MATCH, linkedId: 'ma-4', linkedTitle: 'ডেমো একাদশ সবুজ বনাম ডেমো ইয়ুথ', coverPhotoId: 'gph-2', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(15000) },
    { id: 'alb-3', name: 'শীতবস্ত্র ও কম্বল বিতরণ ড্রাইভ', date: isoOffsetDays(-2), description: 'মিরপুরে কম্বল প্যাকেজিং ও বিতরণ কার্যক্রম', visibility: AlbumVisibility.ALL, linkedType: AlbumLinkedType.SOCIAL, linkedId: 'act-4', linkedTitle: 'শীতবস্ত্র ও কম্বল বিতরণ', coverPhotoId: 'gph-3', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(8000) },
    { id: 'alb-4', name: 'বার্ষিক সভা ও প্রতিষ্ঠাবার্ষিকী মিলনমেলা', date: isoOffsetDays(-65), description: 'প্রাক্তন ও বর্তমান সদস্যদের উপস্থিতিতে পুনর্মিলনী', visibility: AlbumVisibility.ALL, linkedType: AlbumLinkedType.EVENT, linkedId: 'ev-8', linkedTitle: 'ক্লাব প্রতিষ্ঠাবার্ষিকী', coverPhotoId: 'gph-4', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(65000) },
    { id: 'alb-5', name: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ', date: clampMonthDay(prevMonth2, 18), description: 'অপরাজিত চ্যাম্পিয়ন ট্রফি ও পুরস্কার বিতরণ', visibility: AlbumVisibility.ALL, linkedType: AlbumLinkedType.EVENT, linkedId: 'ev-11', linkedTitle: 'ক্রিকেট চ্যাম্পিয়নশিপ', coverPhotoId: 'gph-5', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(62000) },
    { id: 'alb-6', name: 'কমিটি কর্মশালা ও সবুজ ক্যাম্পাস', date: isoOffsetDays(-85), description: 'বৃক্ষরোপণ ও নেতৃত্ব প্রশিক্ষণের ছবি', visibility: AlbumVisibility.COMMITTEE, linkedType: AlbumLinkedType.NONE, linkedId: '', linkedTitle: 'কমিটি স্মৃতি', coverPhotoId: 'gph-6', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(85000) },
  ];

  const historyEntries: ClubHistoryEntryRecord[] = [
    { id: 'hist-1', date: '2022-01-10', year: '২০২২', title: '১২ জন প্রতিষ্ঠাতা সদস্য নিয়ে ক্লাবের পথচলা শুরু', details: 'মিরপুর ১০-এ এলাকার যুবসমাজকে ক্রীড়া ও স্বেচ্ছাসেবায় যুক্ত করতে আনুষ্ঠানিক যাত্রা শুরু।', photoDataUrl: DEMO_IMAGES.emblem, galleryPhotoId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(220000) },
    { id: 'hist-2', date: '2023-03-18', year: '২০২৩', title: '২৪/৭ জরুরি রক্তদাতা নেটওয়ার্ক চালু', details: 'প্রথম বছরেই ৫০টির বেশি সফল রক্তদানের মাধ্যমে এলাকার আস্থা অর্জন।', photoDataUrl: DEMO_IMAGES.socialService, galleryPhotoId: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(170000) },
    { id: 'hist-3', date: '2024-02-21', year: '২০২৪', title: 'ক্লাব পাঠাগার ও শিক্ষার্থী বৃত্তি তহবিল উদ্বোধন', details: 'অমর একুশে উপলক্ষে ৩০০+ বইসহ পাঠাগার ও দরিদ্র মেধাবীদের জন্য বৃত্তি কার্যক্রম চালু।', photoDataUrl: DEMO_IMAGES.editorial, galleryPhotoId: '', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(130000) },
    { id: 'hist-4', date: '2024-12-16', year: '২০২৪', title: 'প্রথম আন্তঃওয়ার্ড ফুটবল কাপ আয়োজন', details: 'স্থানীয় ৮টি দলের অংশগ্রহণে ঐতিহাসিক বিজয় দিবস টুর্নামেন্ট সম্পন্ন।', photoDataUrl: DEMO_IMAGES.sportsMatch, galleryPhotoId: '', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(95000) },
    { id: 'hist-5', date: '2025-12-20', year: '২০২৫', title: 'উপজেলা শ্রেষ্ঠ স্বেচ্ছাসেবী সংগঠন স্বীকৃতি অর্জন', details: 'সামাজিক সেবা, বৃক্ষরোপণ ও স্বচ্ছ আর্থিক ব্যবস্থাপনার জন্য সম্মাননা পুরস্কার প্রাপ্তি।', photoDataUrl: DEMO_IMAGES.heroCommunity, galleryPhotoId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(60000) },
    { id: 'hist-6', date: '2026-06-01', year: '২০২৬', title: 'ডিজিটাল ক্লাব ম্যানেজমেন্ট ও QR কার্ড চালু', details: '৬০+ সদস্যের অংশগ্রহণে শতভাগ স্বচ্ছ ডিজিটাল হিসাব, অনলাইন নির্বাচন ও আইডি কার্ড ব্যবস্থা চালু।', photoDataUrl: DEMO_IMAGES.bannerHero, galleryPhotoId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(20000) },
  ];

  const awards: ClubAwardRecord[] = [
    { id: 'aw-1', title: 'শ্রেষ্ঠ স্বেচ্ছাসেবী সংগঠন সম্মাননা ২০২৫', recipientType: AwardRecipientType.CLUB, recipientMemberId: '', recipientName: clubNameBn, awardedDate: '2025-12-16', sourceLabel: 'উপজেলা যুব উন্নয়ন অধিদপ্তর', photoDataUrl: DEMO_IMAGES.emblem, linkedTournamentId: '', linkedTournamentAwardKey: '', note: 'সামাজিক উন্নয়ন ও জরুরি ত্রাণ কার্যক্রমে অনন্য অবদান।', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(60000) },
    { id: 'aw-2', title: 'চ্যাম্পিয়ন — শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ', recipientType: AwardRecipientType.TEAM, recipientMemberId: '', recipientName: 'ডেমো ক্রিকেট একাদশ', awardedDate: clampMonthDay(prevMonth2, 18), sourceLabel: 'ক্লাব ক্রীড়া বিভাগ', photoDataUrl: DEMO_IMAGES.sportsMatch, linkedTournamentId: 'tourn-2', linkedTournamentAwardKey: 'champion', note: 'ফাইনালে ২১ রানে অপরাজিত চ্যাম্পিয়ন।', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(45000) },
    { id: 'aw-3', title: 'টুর্নামেন্ট সেরা খেলোয়াড় — আরিফুল হক', recipientType: AwardRecipientType.MEMBER, recipientMemberId: 'demo-m8', recipientName: members[7].name, awardedDate: clampMonthDay(prevMonth2, 18), sourceLabel: 'শরৎ টি-২০ ক্রিকেট', photoDataUrl: '', linkedTournamentId: 'tourn-2', linkedTournamentAwardKey: 'bestPlayer', note: 'পুরো টুর্নামেন্টে ২৪৫ রান ও ৭ উইকেট।', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(44000) },
    { id: 'aw-4', title: 'সর্বোচ্চ রক্তদান সমন্বয় সম্মাননা', recipientType: AwardRecipientType.MEMBER, recipientMemberId: 'demo-m5', recipientName: members[4].name, awardedDate: isoOffsetDays(-14), sourceLabel: 'ব্লাড ক্যাম্প কমিটি', photoDataUrl: DEMO_IMAGES.socialService, linkedTournamentId: '', linkedTournamentAwardKey: '', note: '২০২৬ সালে ১৮টি জরুরি রক্তদান সমন্বয়।', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(20000) },
    { id: 'aw-5', title: 'শতভাগ উপস্থিতি ও নিষ্ঠাবান সদস্য পুরস্কার', recipientType: AwardRecipientType.MEMBER, recipientMemberId: 'demo-m7', recipientName: members[6].name, awardedDate: clampMonthDay(prevMonth1, 28), sourceLabel: 'সাধারণ সম্পাদক প্যানেল', photoDataUrl: '', linkedTournamentId: '', linkedTournamentAwardKey: '', note: 'বছরের সকল সভায় উপস্থিতি ও স্বেচ্ছাসেবা।', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(14000) },
    { id: 'aw-6', title: 'আর্থিক স্বচ্ছতা ও ডিজিটাল ক্যাশিয়ার স্বীকৃতি', recipientType: AwardRecipientType.MEMBER, recipientMemberId: 'demo-m3', recipientName: members[2].name, awardedDate: clampMonthDay(prevMonth1, 28), sourceLabel: 'কার্যনির্বাহী কমিটি', photoDataUrl: '', linkedTournamentId: '', linkedTournamentAwardKey: '', note: '৬ মাসের শতভাগ নির্ভুল অডিট সম্পন্ন।', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(12000) },
  ];

  const lostFoundPosts: LostFoundPostRecord[] = [
    { id: 'lf-1', kind: LostFoundKind.FOUND, itemName: 'কালো রঙের ফোল্ডিং ছাতা', description: 'গত সাধারণ সভার পর হলরুমের পেছনের সারিতে পাওয়া গেছে।', photoDataUrl: '', whereWhen: 'ক্লাব হলরুম, গতকাল সন্ধ্যা', contactPhone: members[1].mobile, status: LostFoundStatus.OPEN, resolveNote: '', linkedNoticeId: '', authorUid: 'uid-demo-m2', authorName: members[1].name, createdAt: tsAgo(850) },
    { id: 'lf-2', kind: LostFoundKind.LOST, itemName: 'স্মার্টওয়াচ (কালো স্ট্র্যাপ)', description: 'ফুটবল অনুশীলনের পর মাঠের ড্রেসিং এরিয়ায় রেখেছিলাম, খুঁজে পাচ্ছি না।', photoDataUrl: '', whereWhen: 'কেন্দ্রীয় স্টেডিয়াম মাঠ, ২ দিন আগে', contactPhone: members[5].mobile, status: LostFoundStatus.OPEN, resolveNote: '', linkedNoticeId: '', authorUid: 'uid-demo-m6', authorName: members[5].name, createdAt: tsAgo(2400) },
    { id: 'lf-3', kind: LostFoundKind.FOUND, itemName: 'চাবির রিং (হোন্ডা চাবিসহ)', description: 'পাঠাগারের টেবিলের ওপর পাওয়া গেছে, অফিসে সংরক্ষিত আছে।', photoDataUrl: '', whereWhen: 'ক্লাব পাঠাগার, ৪ দিন আগে', contactPhone: members[12].mobile, status: LostFoundStatus.OPEN, resolveNote: '', linkedNoticeId: '', authorUid: 'uid-demo-m13', authorName: members[12].name, createdAt: tsAgo(5200) },
    { id: 'lf-4', kind: LostFoundKind.FOUND, itemName: 'সদস্য আইডি কার্ড ও চশমার কেস', description: 'ব্লাড ক্যাম্পের দিন রেজিস্ট্রেশন ডেস্কে পাওয়া গিয়েছিল।', photoDataUrl: '', whereWhen: 'ক্লাব চত্বর, ১৪ দিন আগে', contactPhone: members[4].mobile, status: LostFoundStatus.RESOLVED, resolveNote: 'সদস্য জায়েদ হাসানকে হস্তান্তর করা হয়েছে।', linkedNoticeId: '', authorUid: 'uid-demo-m5', authorName: members[4].name, createdAt: tsAgo(19000) },
    { id: 'lf-5', kind: LostFoundKind.LOST, itemName: 'নাইকি গোলকিপার গ্লাভস', description: 'প্র্যাকটিস সেশন শেষে ব্যাগ পরিবর্তনের সময় হারিয়ে গেছে।', photoDataUrl: '', whereWhen: 'মডেল স্কুল মাঠ, ২০ দিন আগে', contactPhone: members[9].mobile, status: LostFoundStatus.RESOLVED, resolveNote: 'ইনভেন্টরি বক্সে পাওয়া গেছে এবং ফেরত দেওয়া হয়েছে।', linkedNoticeId: '', authorUid: 'uid-demo-m10', authorName: members[9].name, createdAt: tsAgo(28000) },
  ];

  const complaints: ComplaintRecord[] = [
    { id: 'cmp-1', subject: 'সন্ধ্যার অনুশীলনে পূর্ব দিকের ফ্লাডলাইট মেরামত', details: 'গত দুই দিন ধরে মাঠের পূর্ব দিকের ২টি লাইট জ্বলছে না, ফলে সন্ধ্যায় বল দেখতে অসুবিধা হচ্ছে।', category: ComplaintCategory.FACILITY, anonymous: false, authorUid: 'uid-demo-m6', authorName: members[5].name, status: ComplaintStatus.SEEN, committeeNote: 'ইলেকট্রিশিয়ানের সাথে কথা হয়েছে, একটি লাইট ঠিক হয়েছে এবং দ্বিতীয়টির কাজ চলছে।', replies: [{ id: 'cr-1', from: 'committee', authorLabel: members[3].name, text: 'অভিযোগের জন্য ধন্যবাদ সাকিবুল ভাই, আজই মেরামত সম্পন্ন হবে।', createdAtIso: new Date(Date.now() - 450 * 60_000).toISOString() }], createdAt: tsAgo(1100) },
    { id: 'cmp-2', subject: 'সাপ্তাহিক সভার সময় বিকেল ৪টার পরিবর্তে ৪:৩০ করা', details: 'চাকরিজীবী ও শিক্ষার্থীদের ক্লাস শেষে পৌঁছাতে একটু বাড়তি সময় প্রয়োজন হয়।', category: ComplaintCategory.OTHER, anonymous: false, authorUid: 'uid-demo-m8', authorName: members[7].name, status: ComplaintStatus.NEW, committeeNote: '', replies: [], createdAt: tsAgo(520) },
    { id: 'cmp-3', subject: 'অনলাইন চাঁদা প্রুফ যাচাইয়ে দ্রুততা আনা', details: 'bKash-এ টাকা পাঠানোর ২৪ ঘণ্টার মধ্যে প্রুফ অনুমোদন হলে সদস্যরা নিশ্চিন্ত থাকে।', category: ComplaintCategory.FINANCE, anonymous: true, authorUid: 'uid-demo-m14', authorName: 'নাম প্রকাশে অনিচ্ছুক', status: ComplaintStatus.RESOLVED, committeeNote: 'প্রতিদিন সন্ধ্যা ৭টায় ক্যাশিয়ার সকল পেন্ডিং প্রুফ চেক করার নিয়ম চালু করা হয়েছে।', replies: [{ id: 'cr-2', from: 'committee', authorLabel: members[2].name, text: 'মূল্যবান মতামতের জন্য ধন্যবাদ, এখন থেকে প্রতিদিনই প্রুফ যাচাই করা হচ্ছে।', createdAtIso: new Date(Date.now() - 3200 * 60_000).toISOString() }], createdAt: tsAgo(6400) },
    { id: 'cmp-4', subject: 'পিকনিক বাসে আসন ও পরিবার নিবন্ধন সংক্রান্ত প্রস্তাব', details: 'পিকনিকে প্রতিটি সদস্যের সাথে সর্বোচ্চ ২ জন অতিথির ব্যবস্থা রাখা হোক।', category: ComplaintCategory.BEHAVIOR, anonymous: false, authorUid: 'uid-demo-m15', authorName: members[14].name, status: ComplaintStatus.RESOLVED, committeeNote: 'বার্ষিক পিকনিকে পরিবার-সহযোগী নিবন্ধনের সুযোগ রাখা হয়েছে।', replies: [], createdAt: tsAgo(14000) },
    { id: 'cmp-5', subject: 'খেলার সময় বাইরের দর্শকদের শৃঙ্খলা রক্ষা', details: 'ফুটবল ম্যাচ চলাকালীন বাউন্ডারি লাইনের বাইরে দর্শকদের জন্য পৃথক স্থান চিহ্নিত করা জরুরি।', category: ComplaintCategory.FACILITY, anonymous: true, authorUid: 'uid-demo-m16', authorName: 'নাম প্রকাশে অনিচ্ছুক', status: ComplaintStatus.RESOLVED, committeeNote: 'সেমিফাইনাল ম্যাচের জন্য স্বেচ্ছাসেবক শৃঙ্খলা দল ও ব্যানার রোপ স্থাপন করা হয়েছে।', replies: [], createdAt: tsAgo(19500) },
  ];

  const applications: MemberApplicationRecord[] = [
    { id: 'app-1', name: 'মেহেদী হাসান শুভ', mobile: '01722000201', mobileNormalized: '01722000201', email: 'mehedi.app@demo.clubmanager.app', bloodGroup: 'B+', address: 'মিরপুর ৬, ব্লক-বি, ঢাকা', profession: 'স্নাতক শিক্ষার্থী', reason: 'ক্লাবের ফুটবল দল ও রক্তদান কার্যক্রমে সক্রিয়ভাবে যুক্ত হতে চাই।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.PENDING, reviewedBy: '', reviewedByName: '', rejectReason: '', createdMemberId: '', createdMemberNumber: '', requestedRole: ClubRole.MEMBER, assignedRole: '', chandaStartMonth: currentMonth, createdAt: tsAgo(280) },
    { id: 'app-2', name: 'নুসরাত জাহান অনন্যা', mobile: '01722000202', mobileNormalized: '01722000202', email: 'nusrat.app@demo.clubmanager.app', bloodGroup: 'O+', address: 'উত্তরা সেক্টর-১১, ঢাকা', profession: 'মেডিকেল ছাত্রী', reason: 'স্বাস্থ্য ক্যাম্প এবং নারী স্বেচ্ছাসেবী শাখায় অবদান রাখতে আগ্রহী।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.PENDING, reviewedBy: '', reviewedByName: '', rejectReason: '', createdMemberId: '', createdMemberNumber: '', requestedRole: ClubRole.MEMBER, assignedRole: '', chandaStartMonth: currentMonth, createdAt: tsAgo(640) },
    { id: 'app-3', name: 'রবিউল আউয়াল সিয়াম', mobile: '01722000203', mobileNormalized: '01722000203', email: 'siam.app@demo.clubmanager.app', bloodGroup: 'A+', address: 'মিরপুর ১০, সেনপাড়া, ঢাকা', profession: 'গ্রাফিক ডিজাইনার', reason: 'ক্লাবের ইভেন্ট পোস্টার ও সোশ্যাল মিডিয়া কাজে সাহায্য করতে চাই।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.PENDING, reviewedBy: '', reviewedByName: '', rejectReason: '', createdMemberId: '', createdMemberNumber: '', requestedRole: ClubRole.MEMBER, assignedRole: '', chandaStartMonth: currentMonth, createdAt: tsAgo(1180) },
    { id: 'app-4', name: members[59].name, mobile: members[59].mobile, mobileNormalized: members[59].mobile, email: members[59].email, bloodGroup: members[59].bloodGroup === 'unknown' ? 'O+' : members[59].bloodGroup, address: members[59].address, profession: 'ব্যাংকার', reason: 'সদস্য হিসেবে সমাজকল্যাণ কাজে অংশ নিতে চাই।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.APPROVED, reviewedBy: 'uid-demo-m1', reviewedByName: members[0].name, rejectReason: '', createdMemberId: members[59].id, createdMemberNumber: members[59].memberNumber, requestedRole: ClubRole.MEMBER, assignedRole: ClubRole.MEMBER, chandaStartMonth: currentMonth, createdAt: tsAgo(11000) },
    { id: 'app-5', name: members[60].name, mobile: members[60].mobile, mobileNormalized: members[60].mobile, email: members[60].email, bloodGroup: members[60].bloodGroup === 'unknown' ? 'B+' : members[60].bloodGroup, address: members[60].address, profession: 'শিক্ষার্থী', reason: 'ক্রিকেট ও পাঠাগার কার্যক্রমে যুক্ত হতে চাই।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.APPROVED, reviewedBy: 'uid-demo-m1', reviewedByName: members[0].name, rejectReason: '', createdMemberId: members[60].id, createdMemberNumber: members[60].memberNumber, requestedRole: ClubRole.MEMBER, assignedRole: ClubRole.MEMBER, chandaStartMonth: currentMonth, createdAt: tsAgo(15000) },
    { id: 'app-6', name: members[61].name, mobile: members[61].mobile, mobileNormalized: members[61].mobile, email: members[61].email, bloodGroup: members[61].bloodGroup === 'unknown' ? 'A+' : members[61].bloodGroup, address: members[61].address, profession: 'বেসরকারি চাকরিজীবী', reason: 'রক্তদান এবং শীতবস্ত্র কার্যক্রমে স্বেচ্ছাসেবা করতে চাই।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.APPROVED, reviewedBy: 'uid-demo-m2', reviewedByName: members[1].name, rejectReason: '', createdMemberId: members[61].id, createdMemberNumber: members[61].memberNumber, requestedRole: ClubRole.MEMBER, assignedRole: ClubRole.MEMBER, chandaStartMonth: currentMonth, createdAt: tsAgo(19000) },
    { id: 'app-7', name: 'আশরাফুল আলম (অসম্পূর্ণ তথ্য)', mobile: '01722000207', mobileNormalized: '01722000207', email: 'ashraf.rej@demo.clubmanager.app', bloodGroup: 'AB+', address: 'গাজীপুর', profession: 'ব্যবসা', reason: 'আবেদন।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.REJECTED, reviewedBy: 'uid-demo-m1', reviewedByName: members[0].name, rejectReason: 'ক্লাবের কর্মক্ষেত্র ঢাকা এলাকার বাইরে এবং রেফারেন্স সদস্য উল্লেখ নেই।', createdMemberId: '', createdMemberNumber: '', requestedRole: ClubRole.MEMBER, assignedRole: '', chandaStartMonth: '', createdAt: tsAgo(26000) },
    { id: 'app-8', name: 'জুবায়ের রহমান', mobile: '01722000208', mobileNormalized: '01722000208', email: 'jubayer.rej@demo.clubmanager.app', bloodGroup: 'O+', address: 'মিরপুর ২', profession: 'শিক্ষার্থী', reason: 'বয়স ১৭ বছর।', hasPhoto: false, photoDataUrl: '', status: ApplicationStatus.REJECTED, reviewedBy: 'uid-demo-m2', reviewedByName: members[1].name, rejectReason: 'গঠনতন্ত্র অনুযায়ী পূর্ণ সদস্যপদের জন্য ন্যূনতম বয়স ১৮ বছর প্রয়োজন।', createdMemberId: '', createdMemberNumber: '', requestedRole: ClubRole.MEMBER, assignedRole: '', chandaStartMonth: '', createdAt: tsAgo(34000) },
  ];

  // =========================================================================
  // 8. FUNDRAISING CAMPAIGNS (4) + 18 DONATIONS, VAULT DOCS (10), ASSETS (10)
  // =========================================================================
  const campaigns: DemoFundraisingCampaign[] = [
    {
      id: 'cmpg-1', clubId, title: 'শীতবস্ত্র ও কম্বল বিতরণ ২০২৬',
      description: 'মিরপুর ও রেলগেট বস্তির ৭০টি অসহায় পরিবারের জন্য ভারী কম্বল ও শিশু পোশাক সংগ্রহ।',
      targetAmount: 40000, raisedAmount: 0, fundId: 'social', deadline: isoOffsetDays(14),
      status: 'active', showOnPublicPage: true, linkedAidCaseId: 'aid-1',
      sponsors: [{ name: 'নাহার টেক্সটাইল ও গার্মেন্টস', logoDataUrl: '', website: '' }],
      createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(14000),
    },
    {
      id: 'cmpg-2', clubId, title: 'জরুরি হৃদরোগ চিকিৎসা তহবিল',
      description: 'আব্দুর রহিম মিয়ার হার্টের অপারেশন ও ওষুধের জন্য জরুরি মানবিক তহবিল।',
      targetAmount: 25000, raisedAmount: 0, fundId: 'social', deadline: isoOffsetDays(10),
      status: 'active', showOnPublicPage: true, linkedAidCaseId: 'aid-2',
      sponsors: [{ name: 'মেডিনোভা ডায়াগনস্টিক', logoDataUrl: '', website: '' }],
      createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(9500),
    },
    {
      id: 'cmpg-3', clubId, title: 'যুব ক্রীড়া ও জার্সি উন্নয়ন তহবিল',
      description: 'ক্লাবের ফুটবল ও ক্রিকেট দলের নতুন জার্সি, ম্যাচ বল ও প্রশিক্ষণ সামগ্রী।',
      targetAmount: 30000, raisedAmount: 0, fundId: 'sports', deadline: isoOffsetDays(22),
      status: 'active', showOnPublicPage: true,
      sponsors: [{ name: 'সবুজ বাংলা গ্রোসারি', logoDataUrl: '', website: '' }],
      createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(22000),
    },
    {
      id: 'cmpg-4', clubId, title: 'অগ্নিকাণ্ডে ক্ষতিগ্রস্ত পরিবার জরুরি ত্রাণ',
      description: 'বাড্ডা আনন্দনগর এলাকার ১২টি ক্ষতিগ্রস্ত পরিবারের জরুরি ত্রাণ ও পুনর্বাসন।',
      targetAmount: 20000, raisedAmount: 0, fundId: 'emergency', deadline: clampMonthDay(prevMonth2, 16),
      status: 'completed', showOnPublicPage: false, linkedAidCaseId: 'aid-5',
      sponsors: [],
      createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(98000),
    },
  ];

  const campaignDonations: DemoFundraisingDonation[] = [
    // cmpg-1 (total = 32500)
    { id: 'cd-1', clubId, campaignId: 'cmpg-1', campaignTitle: campaigns[0].title, donorName: 'নাহার টেক্সটাইল ও গার্মেন্টস', donorType: 'sponsor', memberId: '', amount: 15000, date: isoOffsetDays(-12), paymentMethod: 'Bank', anonymous: false, fundId: 'social', moneyEntryId: 'ent-m1-4', note: 'কর্পোরেট স্পন্সর অনুদান', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(17000) },
    { id: 'cd-2', clubId, campaignId: 'cmpg-1', campaignTitle: campaigns[0].title, donorName: 'কামরুল হাসান (শুভাকাঙ্ক্ষী)', donorType: 'outside', memberId: '', amount: 5000, date: isoOffsetDays(-6), paymentMethod: 'bKash', anonymous: false, fundId: 'social', moneyEntryId: 'ent-c1', note: 'শীতবস্ত্র অনুদান', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(8400) },
    { id: 'cd-3', clubId, campaignId: 'cmpg-1', campaignTitle: campaigns[0].title, donorName: members[0].name, donorType: 'member', memberId: members[0].id, amount: 3500, date: isoOffsetDays(-5), paymentMethod: 'bKash', anonymous: false, fundId: 'social', moneyEntryId: '', note: 'সভাপতির ব্যক্তিগত অনুদান', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(7200) },
    { id: 'cd-4', clubId, campaignId: 'cmpg-1', campaignTitle: campaigns[0].title, donorName: 'নাম প্রকাশে অনিচ্ছুক', donorType: 'outside', memberId: '', amount: 4000, date: isoOffsetDays(-4), paymentMethod: 'Nagad', anonymous: true, fundId: 'social', moneyEntryId: '', note: 'মানবিক সহায়তা', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(5800) },
    { id: 'cd-5', clubId, campaignId: 'cmpg-1', campaignTitle: campaigns[0].title, donorName: members[6].name, donorType: 'member', memberId: members[6].id, amount: 2500, date: isoOffsetDays(-2), paymentMethod: 'Cash', anonymous: false, fundId: 'social', moneyEntryId: '', note: 'কম্বল ক্রয় বাবদ', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(2800) },
    { id: 'cd-6', clubId, campaignId: 'cmpg-1', campaignTitle: campaigns[0].title, donorName: members[12].name, donorType: 'member', memberId: members[12].id, amount: 2500, date: isoOffsetDays(-1), paymentMethod: 'bKash', anonymous: false, fundId: 'social', moneyEntryId: '', note: 'শীতবস্ত্র তহবিল', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(1400) },

    // cmpg-2 (total = 18000)
    { id: 'cd-7', clubId, campaignId: 'cmpg-2', campaignTitle: campaigns[1].title, donorName: 'মেডিনোভা ডায়াগনস্টিক মিরপুর', donorType: 'sponsor', memberId: '', amount: 8000, date: isoOffsetDays(-7), paymentMethod: 'Bank', anonymous: false, fundId: 'social', moneyEntryId: '', note: 'চিকিৎসা সহায়তা অনুদান', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(9200) },
    { id: 'cd-8', clubId, campaignId: 'cmpg-2', campaignTitle: campaigns[1].title, donorName: members[4].name, donorType: 'member', memberId: members[4].id, amount: 3000, date: isoOffsetDays(-5), paymentMethod: 'bKash', anonymous: false, fundId: 'social', moneyEntryId: '', note: 'চিকিৎসা তহবিলে সহায়তা', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(7100) },
    { id: 'cd-9', clubId, campaignId: 'cmpg-2', campaignTitle: campaigns[1].title, donorName: 'নাজমুল শাকিব (প্রবাসী অ্যালামনাই)', donorType: 'outside', memberId: '', amount: 5000, date: isoOffsetDays(-4), paymentMethod: 'Bank', anonymous: false, fundId: 'social', moneyEntryId: 'ent-c2', note: 'প্রবাস থেকে পাঠানো অনুদান', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(5600) },
    { id: 'cd-10', clubId, campaignId: 'cmpg-2', campaignTitle: campaigns[1].title, donorName: members[7].name, donorType: 'member', memberId: members[7].id, amount: 2000, date: isoOffsetDays(-2), paymentMethod: 'Nagad', anonymous: false, fundId: 'social', moneyEntryId: '', note: 'দ্রুত সুস্থতা কামনায়', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(2500) },

    // cmpg-3 (total = 23500)
    { id: 'cd-11', clubId, campaignId: 'cmpg-3', campaignTitle: campaigns[2].title, donorName: 'সবুজ বাংলা গ্রোসারি অ্যান্ড মার্ট', donorType: 'sponsor', memberId: '', amount: 12000, date: isoOffsetDays(-16), paymentMethod: 'Bank', anonymous: false, fundId: 'sports', moneyEntryId: 'ent-m1-1', note: 'ক্রীড়া জার্সি স্পন্সর', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(23000) },
    { id: 'cd-12', clubId, campaignId: 'cmpg-3', campaignTitle: campaigns[2].title, donorName: 'আল-আমিন স্পোর্টস হাউস', donorType: 'sponsor', memberId: '', amount: 6000, date: isoOffsetDays(-1), paymentMethod: 'bKash', anonymous: false, fundId: 'sports', moneyEntryId: 'ent-c8', note: 'জার্সি ও বল সহায়তা', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(1500) },
    { id: 'cd-13', clubId, campaignId: 'cmpg-3', campaignTitle: campaigns[2].title, donorName: members[3].name, donorType: 'member', memberId: members[3].id, amount: 3000, date: isoOffsetDays(-9), paymentMethod: 'Cash', anonymous: false, fundId: 'sports', moneyEntryId: '', note: 'ক্রীড়া সম্পাদকের অনুদান', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(12500) },
    { id: 'cd-14', clubId, campaignId: 'cmpg-3', campaignTitle: campaigns[2].title, donorName: members[5].name, donorType: 'member', memberId: members[5].id, amount: 2500, date: isoOffsetDays(-8), paymentMethod: 'bKash', anonymous: false, fundId: 'sports', moneyEntryId: '', note: 'ফুটবল স্কোয়াড উন্নয়ন', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(11000) },

    // cmpg-4 (total = 22000 completed)
    { id: 'cd-15', clubId, campaignId: 'cmpg-4', campaignTitle: campaigns[3].title, donorName: 'সাজিদুল ইসলাম (অ্যালামনাই)', donorType: 'outside', memberId: '', amount: 8000, date: clampMonthDay(prevMonth2, 6), paymentMethod: 'Bank', anonymous: false, fundId: 'emergency', moneyEntryId: 'ent-m2-1', note: 'জরুরি ত্রাণ অনুদান', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(96000) },
    { id: 'cd-16', clubId, campaignId: 'cmpg-4', campaignTitle: campaigns[3].title, donorName: 'নাম প্রকাশে অনিচ্ছুক', donorType: 'outside', memberId: '', amount: 6000, date: clampMonthDay(prevMonth2, 7), paymentMethod: 'bKash', anonymous: true, fundId: 'emergency', moneyEntryId: '', note: 'অগ্নিকাণ্ড ক্ষতিগ্রস্ত সাহায্য', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(95000) },
    { id: 'cd-17', clubId, campaignId: 'cmpg-4', campaignTitle: campaigns[3].title, donorName: members[1].name, donorType: 'member', memberId: members[1].id, amount: 4000, date: clampMonthDay(prevMonth2, 8), paymentMethod: 'bKash', anonymous: false, fundId: 'emergency', moneyEntryId: '', note: 'কমিটির পক্ষ থেকে', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(94000) },
    { id: 'cd-18', clubId, campaignId: 'cmpg-4', campaignTitle: campaigns[3].title, donorName: members[2].name, donorType: 'member', memberId: members[2].id, amount: 4000, date: clampMonthDay(prevMonth2, 9), paymentMethod: 'Cash', anonymous: false, fundId: 'emergency', moneyEntryId: '', note: 'ত্রাণ প্যাকেটের জন্য', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(93000) },
  ];

  // Dynamically sync raisedAmount onto campaigns from campaignDonations
  const raisedTotals = new Map<string, number>();
  campaignDonations.forEach((d) => {
    raisedTotals.set(d.campaignId, (raisedTotals.get(d.campaignId) || 0) + d.amount);
  });
  campaigns.forEach((c) => {
    c.raisedAmount = raisedTotals.get(c.id) || 0;
  });

  const vaultDocs: DemoVaultDocument[] = [
    { id: 'vd-1', clubId, title: 'ক্লাবের গঠনতন্ত্র ও বিধিমালা (সংশোধিত)', category: 'constitution', visibility: 'all', description: 'ধারা ১–১৫ সংবলিত চূড়ান্ত ও কার্যকর গঠনতন্ত্র', versionLabel: 'v2.0', versionNote: 'জানুয়ারি ২০২৫ থেকে কার্যকর', fileUrl: '', fileName: 'club-constitution-v2.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m1', uploadedByName: members[0].name, createdAt: tsAgo(95000) },
    { id: 'vd-2', clubId, title: 'সমাজসেবা ও যুব উন্নয়ন নিবন্ধন সনদ', category: 'registration', visibility: 'all', description: 'উপজেলা যুব উন্নয়ন অধিদপ্তরের নিবন্ধন ও নবায়ন কপি', versionLabel: 'v1.2', versionNote: '২০২৬-২০২৭ নবায়নকৃত', fileUrl: '', fileName: 'youth-reg-cert-2026.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m1', uploadedByName: members[0].name, createdAt: tsAgo(82000) },
    { id: 'vd-3', clubId, title: 'নভেম্বর সাধারণ সভার কার্যবিবরণী (রেজুলেশন)', category: 'minutes', visibility: 'all', description: 'সর্বসম্মতিক্রমে গৃহীত শীতবস্ত্র প্রকল্প ও হিসাব অনুমোদন', versionLabel: 'v1.0', versionNote: clampMonthDay(prevMonth1, 15), fileUrl: '', fileName: 'minutes-nov-2026.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m2', uploadedByName: members[1].name, createdAt: tsAgo(38000) },
    { id: 'vd-4', clubId, title: 'তৃতীয় প্রান্তিক অভ্যন্তরীণ অডিট প্রতিবেদন', category: 'audit', visibility: 'committee', description: '৪টি তহবিলের ক্যাশবুক, ব্যাংক স্টেটমেন্ট ও ভাউচার মিলানো শীট', versionLabel: 'v1.1', versionNote: 'ক্যাশিয়ার ও অডিট টিম স্বাক্ষরিত', fileUrl: '', fileName: 'q3-audit-report.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m3', uploadedByName: members[2].name, createdAt: tsAgo(28000) },
    { id: 'vd-5', clubId, title: 'উপজেলা ক্রীড়া সংস্থার টুর্নামেন্ট অনুমোদন পত্র', category: 'letters', visibility: 'all', description: 'কেন্দ্রীয় স্টেডিয়াম মাঠ বরাদ্দের অফিসিয়াল অনুমতিপত্র', versionLabel: 'v1.0', versionNote: isoOffsetDays(-24), fileUrl: '', fileName: 'stadium-permission.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m4', uploadedByName: members[3].name, createdAt: tsAgo(34000) },
    { id: 'vd-6', clubId, title: 'নাহার টেক্সটাইল স্পন্সরশিপ রসিদ ও চুক্তিপত্র', category: 'receipts', visibility: 'committee', description: 'শীতবস্ত্র প্রকল্পের ২৫,০০০ টাকা অনুদানের রসিদ কপি', versionLabel: 'v1.0', versionNote: clampMonthDay(prevMonth1, 18), fileUrl: '', fileName: 'nahar-sponsor-receipt.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m3', uploadedByName: members[2].name, createdAt: tsAgo(42000) },
    { id: 'vd-7', clubId, title: 'বাড্ডা ত্রাণ বিতরণ উপকারভোগী স্বাক্ষর তালিকা', category: 'receipts', visibility: 'committee', description: '১২টি ক্ষতিগ্রস্ত পরিবারের প্রাপ্তি স্বীকার স্বাক্ষরপত্র', versionLabel: 'v1.0', versionNote: clampMonthDay(prevMonth2, 16), fileUrl: '', fileName: 'badda-relief-signsheet.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m5', uploadedByName: members[4].name, createdAt: tsAgo(92000) },
    { id: 'vd-8', clubId, title: 'রক্তদান ও স্বেচ্ছাসেবা নিরাপত্তা নির্দেশিকা', category: 'other', visibility: 'all', description: 'ব্লাড ক্যাম্প ও দুর্যোগ মোকাবিলায় স্বেচ্ছাসেবকদের করণীয়', versionLabel: 'v1.0', versionNote: '২০২৬ সংস্করণ', fileUrl: '', fileName: 'volunteer-safety-guide.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m5', uploadedByName: members[4].name, createdAt: tsAgo(21000) },
    { id: 'vd-9', clubId, title: 'ব্যাংক অ্যাকাউন্ট স্বাক্ষরকারী পরিবর্তন রেজুলেশন', category: 'minutes', visibility: 'committee', description: 'সভাপতি, সাধারণ সম্পাদক ও ক্যাশিয়ার যৌথ স্বাক্ষরের সিদ্ধান্ত', versionLabel: 'v1.0', versionNote: '২০২৫-১২-২০', fileUrl: '', fileName: 'bank-signatory-resolution.pdf', dataUrl: '', archived: false, uploadedByUid: 'uid-demo-m1', uploadedByName: members[0].name, createdAt: tsAgo(110000) },
    { id: 'vd-10', clubId, title: 'ক্লাবের গঠনতন্ত্র খসড়া (পুরনো সংস্করণ)', category: 'constitution', visibility: 'committee', description: '২০২৩ সালের পূর্ববর্তী খসড়া', versionLabel: 'v1.0', versionNote: 'আর্কাইভকৃত', fileUrl: '', fileName: 'constitution-v1-old.pdf', dataUrl: '', archived: true, uploadedByUid: 'uid-demo-m1', uploadedByName: members[0].name, createdAt: tsAgo(210000) },
  ];

  const assets: DemoClubAsset[] = [
    { id: 'ast-1', clubId, name: 'ওয়্যারলেস মাইক ও সাউন্ড বক্স সেট', category: 'ইলেকট্রনিক্স', qtyTotal: 2, qtyOut: 0, condition: 'good', unitValue: 8500, location: 'অফিস কক্ষ', note: 'সাধারণ সভা ও পুরস্কার বিতরণে ব্যবহৃত', archived: false, createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(90000) },
    { id: 'ast-2', clubId, name: 'সাদা প্লাস্টিক চেয়ার (আরএফএল)', category: 'আসবাবপত্র', qtyTotal: 40, qtyOut: 4, condition: 'good', unitValue: 480, location: 'হলরুম', note: 'সকল সভা ও ক্যাম্পে ব্যবহৃত', archived: false, createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(85000) },
    { id: 'ast-3', clubId, name: 'পাঠাগারের স্টিল বুকশেলফ', category: 'আসবাবপত্র', qtyTotal: 3, qtyOut: 0, condition: 'good', unitValue: 7500, location: 'পাঠাগার কক্ষ', note: '১৬+ ক্যাটাগরির বই সংরক্ষিত', archived: false, createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(80000) },
    { id: 'ast-4', clubId, name: 'পোর্টেবল এলইডি ফ্লাডলাইট (৫০W)', category: 'ইলেকট্রনিক্স', qtyTotal: 4, qtyOut: 1, condition: 'fair', unitValue: 2200, location: 'অফিস কক্ষ', note: 'মাঠের পূর্ব দিকে ১টি মেরামত করা হয়েছে', archived: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(72000) },
    { id: 'ast-5', clubId, name: 'ইভেন্ট শামিয়ানা ও ত্রিপল সেট', category: 'ইভেন্ট সামগ্রী', qtyTotal: 4, qtyOut: 0, condition: 'good', unitValue: 3500, location: 'গোডাউন কক্ষ', note: 'ব্লাড ক্যাম্প ও ত্রাণ বুথের জন্য', archived: false, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(68000) },
    { id: 'ast-6', clubId, name: 'ফোল্ডিং অফিস ও কনফারেন্স টেবিল', category: 'আসবাবপত্র', qtyTotal: 6, qtyOut: 0, condition: 'good', unitValue: 2800, location: 'হলরুম', note: 'সভা ও রেজিস্ট্রেশন ডেস্কে ব্যবহৃত', archived: false, createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(64000) },
    { id: 'ast-7', clubId, name: 'প্রজেক্টর ও প্রজেকশন স্ক্রিন', category: 'ইলেকট্রনিক্স', qtyTotal: 1, qtyOut: 0, condition: 'good', unitValue: 22000, location: 'সভাপতি আলমারি', note: 'কর্মশালা ও বার্ষিক রিপোর্ট উপস্থাপনায় ব্যবহৃত', archived: false, createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(55000) },
    { id: 'ast-8', clubId, name: 'বিপি মেশিন ও ডিজিটাল ওজন স্কেল', category: 'মেডিকেল', qtyTotal: 3, qtyOut: 0, condition: 'good', unitValue: 1800, location: 'মেডিকেল বক্স', note: 'স্বাস্থ্য ও রক্তদান ক্যাম্পে ব্যবহৃত', archived: false, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(45000) },
    { id: 'ast-9', clubId, name: 'স্টিল ফাইল ক্যাবিনেট (৪ ড্রয়ার)', category: 'আসবাবপত্র', qtyTotal: 2, qtyOut: 0, condition: 'good', unitValue: 9500, location: 'ক্লাব অফিস', note: 'ভাউচার, রসিদ ও সনদ সংরক্ষিত', archived: false, createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(42000) },
    { id: 'ast-10', clubId, name: 'পুরনো হ্যান্ড মেগাফোন', category: 'ইলেকট্রনিক্স', qtyTotal: 1, qtyOut: 0, condition: 'repair', unitValue: 1400, location: 'স্টোর রুম', note: 'ব্যাটারি ক্লিপ মেরামতের অপেক্ষায়', archived: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(38000) },
  ];

  // =========================================================================
  // 9. EXTENDED SECTIONS (58 Chat Messages, Seen Details, Tournaments, 26 Inventory Items,
  //    18 Gallery Photos, Elections/Polls Ballots, Alumni, Sponsors, Training, Relief,
  //    16 Library Books + 10 Loans, Constitution + 42 Acks, Volunteers, Honors, Audit Logs, SMS, Access)
  // =========================================================================
  const extended = buildDemoExtendedSections({
    members,
    clubNameBn,
    clubId,
    currentMonth,
    aidCases,
    elections,
    candidates,
    polls,
  });

  const generalPinnedPoll = extended.generalChatMessages.find((m) => m.id === 'cm-g-poll-1');
  const generalPinnedMsg = extended.generalChatMessages[0];
  const committeePinnedMsg = extended.committeeChatMessages[0];
  const roomMeta: Partial<Record<ChatRoomId, ChatRoomRecord>> = {
    [ChatRoomId.GENERAL]: {
      id: ChatRoomId.GENERAL,
      pinnedMessageId: generalPinnedPoll ? generalPinnedPoll.id : generalPinnedMsg.id,
      pinnedText: generalPinnedPoll ? generalPinnedPoll.text : generalPinnedMsg.text,
      pinnedSenderName: generalPinnedPoll
        ? generalPinnedPoll.senderName
        : generalPinnedMsg.senderName,
      pinnedBy: 'uid-demo-m1',
      pinnedList: [
        ...(generalPinnedPoll
          ? [
              {
                messageId: generalPinnedPoll.id,
                type: 'poll' as const,
                pollId: generalPinnedPoll.pollId || 'poll-1',
                text: generalPinnedPoll.text,
                senderUid: generalPinnedPoll.senderUid,
                senderName: generalPinnedPoll.senderName,
                pinnedByUid: 'uid-demo-m1',
                pinnedByName: members[0].name,
                pinnedAtMs: (generalPinnedPoll.createdAt?.toMillis?.() ?? 0) + 180_000,
              },
            ]
          : []),
        {
          messageId: generalPinnedMsg.id,
          type: 'text' as const,
          text: generalPinnedMsg.text,
          senderUid: generalPinnedMsg.senderUid,
          senderName: generalPinnedMsg.senderName,
          pinnedByUid: 'uid-demo-m1',
          pinnedByName: members[0].name,
          pinnedAtMs: (generalPinnedMsg.createdAt?.toMillis?.() ?? 0) + 60_000,
        },
      ],
      lastMessageId: extended.generalChatMessages[extended.generalChatMessages.length - 1].id,
      lastMessageText: extended.generalChatMessages[extended.generalChatMessages.length - 1].text,
      lastMessageSenderName: extended.generalChatMessages[extended.generalChatMessages.length - 1].senderName,
      lastMessageType: ChatMessageType.TEXT,
      lastMessageAt: extended.generalChatMessages[extended.generalChatMessages.length - 1].createdAt,
    },
    [ChatRoomId.COMMITTEE]: {
      id: ChatRoomId.COMMITTEE,
      pinnedMessageId: committeePinnedMsg.id,
      pinnedText: committeePinnedMsg.text,
      pinnedSenderName: committeePinnedMsg.senderName,
      pinnedBy: 'uid-demo-m1',
      pinnedList: [
        {
          messageId: committeePinnedMsg.id,
          type: 'text' as const,
          text: committeePinnedMsg.text,
          senderUid: committeePinnedMsg.senderUid,
          senderName: committeePinnedMsg.senderName,
          pinnedByUid: 'uid-demo-m1',
          pinnedByName: members[0].name,
          pinnedAtMs: (committeePinnedMsg.createdAt?.toMillis?.() ?? 0) + 60_000,
        },
      ],
      lastMessageId: extended.committeeChatMessages[extended.committeeChatMessages.length - 1].id,
      lastMessageText: extended.committeeChatMessages[extended.committeeChatMessages.length - 1].text,
      lastMessageSenderName: extended.committeeChatMessages[extended.committeeChatMessages.length - 1].senderName,
      lastMessageType: ChatMessageType.TEXT,
      lastMessageAt: extended.committeeChatMessages[extended.committeeChatMessages.length - 1].createdAt,
    },
  };

  const readStates: Partial<Record<ChatRoomId, ChatReadStateRecord>> = {
    [ChatRoomId.GENERAL]: { id: 'rs-g', roomId: ChatRoomId.GENERAL, uid: 'uid-demo-m1', muted: false, lastReadAt: tsAgo(120) },
    [ChatRoomId.COMMITTEE]: { id: 'rs-c', roomId: ChatRoomId.COMMITTEE, uid: 'uid-demo-m1', muted: false, lastReadAt: tsAgo(180) },
  };

  // =========================================================================
  // 10. TASKS (14 tasks across current month + 2 overdue), NOTIFICATIONS (12)
  // =========================================================================
  const tasks: DemoTaskRecord[] = [
    { id: 'tsk-1', clubId, title: 'শীতবস্ত্র বিতরণের ব্যানার ও টোকেন প্রস্তুত করা', description: '৭০টি পরিবারের টোকেন নম্বর ও ৬x৪ ফিট ব্যানার ছাপা সম্পন্ন করা।', assigneeMemberId: 'demo-m2', assigneeUid: 'uid-demo-m2', assigneeName: members[1].name, dueDate: isoOffsetDays(2), priority: 'high', status: 'in_progress', reminderSentAt: null, createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(1800), updatedAt: tsAgo(220) },
    { id: 'tsk-2', clubId, title: 'বকেয়া চাঁদার তালিকা হালনাগাদ ও রিমাইন্ডার পাঠানো', description: 'চলতি মাসের বকেয়া সদস্যদের SMS ও WhatsApp রিমাইন্ডার পাঠানো।', assigneeMemberId: 'demo-m3', assigneeUid: 'uid-demo-m3', assigneeName: members[2].name, dueDate: isoOffsetDays(1), priority: 'high', status: 'todo', reminderSentAt: null, createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(900), updatedAt: tsAgo(900) },
    { id: 'tsk-3', clubId, title: 'প্রথম ধাপের কম্বল প্যাকেজিং সম্পন্ন করা', description: '৩০টি পরিবারের জন্য কম্বল ও শিশু পোশাক আলাদা করে প্রস্তুত।', assigneeMemberId: 'demo-m5', assigneeUid: 'uid-demo-m5', assigneeName: members[4].name, dueDate: isoOffsetDays(0), priority: 'high', status: 'done', reminderSentAt: null, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(2400), updatedAt: tsAgo(180) },
    { id: 'tsk-4', clubId, title: 'ফুটবল টুর্নামেন্টের চ্যাম্পিয়ন ট্রফি ও মেডেল ক্রয়', description: 'ক্রেস্ট হাউস থেকে ট্রফি ডেলিভারি নিয়ে আসা।', assigneeMemberId: 'demo-m4', assigneeUid: 'uid-demo-m4', assigneeName: members[3].name, dueDate: isoOffsetDays(5), priority: 'medium', status: 'in_progress', reminderSentAt: null, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(1500), updatedAt: tsAgo(400) },
    // 2 Overdue tasks so overdue counter highlights immediately
    { id: 'tsk-5', clubId, title: 'খেলার মাঠের বাউন্ডারি লাইনের খুঁটি ও চুনকাম', description: 'সেমিফাইনালের আগে মাঠ চিহ্নিতকরণ সম্পন্ন করা।', assigneeMemberId: 'demo-m4', assigneeUid: 'uid-demo-m4', assigneeName: members[3].name, dueDate: isoOffsetDays(-2), priority: 'high', status: 'todo', reminderSentAt: tsAgo(600), createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(4500), updatedAt: tsAgo(600) },
    { id: 'tsk-6', clubId, title: 'আর্থিক ভাউচার স্ক্যান করে ডিজিটাল ভল্টে আপলোড', description: 'গত মাসের সকল স্পন্সর ও ব্যয়ের রসিদ ভল্টে সংরক্ষণ।', assigneeMemberId: 'demo-m3', assigneeUid: 'uid-demo-m3', assigneeName: members[2].name, dueDate: isoOffsetDays(-1), priority: 'medium', status: 'in_progress', reminderSentAt: null, createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(3200), updatedAt: tsAgo(500) },
    { id: 'tsk-7', clubId, title: 'জরুরি A+ রক্তদাতা নিশ্চিত করা', description: 'সোহরাওয়ার্দী হাসপাতালের রোগীর জন্য দাতার সাথে যোগাযোগ।', assigneeMemberId: 'demo-m5', assigneeUid: 'uid-demo-m5', assigneeName: members[4].name, dueDate: isoOffsetDays(1), priority: 'high', status: 'in_progress', reminderSentAt: null, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(200), updatedAt: tsAgo(120) },
    { id: 'tsk-8', clubId, title: 'পিকনিক বাস ও রিসোর্ট কোটেশন চূড়ান্ত করা', description: '৩টি রিসোর্টের প্যাকেজ মূল্য তুলনা করে কমিটিতে জমা।', assigneeMemberId: 'demo-m2', assigneeUid: 'uid-demo-m2', assigneeName: members[1].name, dueDate: isoOffsetDays(7), priority: 'medium', status: 'todo', reminderSentAt: null, createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(1400), updatedAt: tsAgo(1400) },
    { id: 'tsk-9', clubId, title: 'অপেক্ষমাণ ৩টি সদস্য আবেদন যাচাই কল', description: 'নতুন আবেদনকারীদের মোবাইল নম্বরে কথা বলে তথ্য যাচাই।', assigneeMemberId: 'demo-m1', assigneeUid: 'uid-demo-m1', assigneeName: members[0].name, dueDate: isoOffsetDays(2), priority: 'medium', status: 'todo', reminderSentAt: null, createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(600), updatedAt: tsAgo(600) },
    { id: 'tsk-10', clubId, title: 'সিপিআর ও ফার্স্ট এইড কর্মশালার সিট ব্যবস্থাপনা', description: 'হলরুমে ৩০টি চেয়ার ও প্রজেক্টর প্রস্তুত রাখা।', assigneeMemberId: 'demo-m5', assigneeUid: 'uid-demo-m5', assigneeName: members[4].name, dueDate: isoOffsetDays(6), priority: 'low', status: 'todo', reminderSentAt: null, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(1100), updatedAt: tsAgo(1100) },
    { id: 'tsk-11', clubId, title: 'মাঠের ফ্লাডলাইট মেরামত তদারকি', description: 'পূর্ব দিকের লাইট পরিবর্তন ও পরীক্ষামূলক চালানো।', assigneeMemberId: 'demo-m11', assigneeUid: 'uid-demo-m11', assigneeName: members[10].name, dueDate: isoOffsetDays(0), priority: 'medium', status: 'done', reminderSentAt: null, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(1800), updatedAt: tsAgo(380) },
    { id: 'tsk-12', clubId, title: 'ব্লাড ক্যাম্পে সংগৃহীত ছবির অ্যালবাম প্রকাশ', description: 'গ্যালারিতে বাছাইকৃত ছবি অনুমোদন ও প্রকাশ।', assigneeMemberId: 'demo-m2', assigneeUid: 'uid-demo-m2', assigneeName: members[1].name, dueDate: isoOffsetDays(-4), priority: 'low', status: 'done', reminderSentAt: null, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(12000), updatedAt: tsAgo(9500) },
    { id: 'tsk-13', clubId, title: 'মাসিক সাধারণ সভার এজেন্ডা ও নোটিশ প্রচার', description: 'সকল সদস্যের কাছে সভার সময় ও স্থান জানিয়ে দেওয়া।', assigneeMemberId: 'demo-m2', assigneeUid: 'uid-demo-m2', assigneeName: members[1].name, dueDate: isoOffsetDays(-1), priority: 'high', status: 'done', reminderSentAt: null, createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(2200), updatedAt: tsAgo(180) },
    { id: 'tsk-14', clubId, title: 'ক্রীড়া অনুশীলনের জন্য ৩টি নতুন ম্যাচ ফুটবল ক্রয়', description: 'আল-আমিন স্পোর্টস থেকে ফিফা মানের বল সংগ্রহ।', assigneeMemberId: 'demo-m4', assigneeUid: 'uid-demo-m4', assigneeName: members[3].name, dueDate: isoOffsetDays(-2), priority: 'medium', status: 'done', reminderSentAt: null, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(3500), updatedAt: tsAgo(2700) },
  ];

  const notifications: DemoClubNotification[] = [
    { id: 'ntf-1', clubId, recipientUid: '', type: 'notice', title: 'বার্ষিক সাধারণ সভার নোটিশ প্রকাশিত হয়েছে', body: 'আগামী শুক্রবার বিকেল ৪:৩০টায় ক্লাব অফিস কক্ষে সভা।', audience: 'all', linkTo: '/notices/not-1', readByUids: ['uid-demo-m2'], createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(180) },
    { id: 'ntf-2', clubId, recipientUid: '', type: 'reminder', title: 'জরুরি A+ রক্তের প্রয়োজন — সোহরাওয়ার্দী হাসপাতাল', body: 'আগামীকাল দুপুর ২টার মধ্যে ২ ব্যাগ A+ রক্ত প্রয়োজন।', audience: 'all', linkTo: '/social', readByUids: [], createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(220) },
    { id: 'ntf-3', clubId, recipientUid: '', type: 'approval', title: 'নতুন ৩টি সদস্য আবেদন অনুমোদনের অপেক্ষায়', body: 'মেহেদী হাসান, নুসরাত জাহান ও সিয়ামের আবেদন যাচাই করুন।', audience: 'committee', linkTo: '/applications', readByUids: [], createdBy: 'system', createdByName: 'সিস্টেম', createdAt: tsAgo(280) },
    { id: 'ntf-4', clubId, recipientUid: '', type: 'approval', title: '৭,৫০০ টাকার শীতবস্ত্র ব্যয় অনুমোদন অনুরোধ', body: 'দ্বিতীয় ধাপের ৩০টি কম্বল ক্রয়ের প্রস্তাব জমা হয়েছে।', audience: 'committee', linkTo: '/finance/approvals', readByUids: [], createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(240) },
    { id: 'ntf-5', clubId, recipientUid: '', type: 'volunteer', title: 'শীতবস্ত্র বিতরণের স্বেচ্ছাসেবক রোস্টারে নাম দিন', body: 'প্যাকেজিং ও মাঠ বিতরণ শিফটে আরও স্বেচ্ছাসেবক প্রয়োজন।', audience: 'all', linkTo: '/volunteers', readByUids: ['uid-demo-m1'], createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(600) },
    { id: 'ntf-6', clubId, recipientUid: '', type: 'notice', title: 'বার্ষিক কমিটি নির্বাচন ২০২৬-এর ভোটগ্রহণ চলছে', body: 'আপনার পছন্দের প্রার্থীকে গোপন ব্যালটে ভোট দিন।', audience: 'all', linkTo: '/elections', readByUids: [], createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(1100) },
    { id: 'ntf-7', clubId, recipientUid: 'uid-demo-m3', type: 'task', title: 'দায়িত্ব অর্পণ: বকেয়া চাঁদার রিমাইন্ডার পাঠানো', body: 'আগামীকাল নির্ধারিত সময়ের মধ্যে বকেয়া সদস্যদের তালিকা সমন্বয় করুন।', audience: 'user', linkTo: '/tasks', readByUids: [], createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(900) },
    { id: 'ntf-8', clubId, recipientUid: 'uid-demo-m4', type: 'task', title: 'ওভারডিউ কাজ: খেলার মাঠের লাইন ও খুঁটি প্রস্তুত', body: 'সেমিফাইনাল ম্যাচের আগে দ্রুত সম্পন্ন করার অনুরোধ।', audience: 'user', linkTo: '/tasks', readByUids: [], createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(600) },
    { id: 'ntf-9', clubId, recipientUid: 'uid-demo-m2', type: 'task', title: 'ব্যানার ও টোকেন প্রিন্টিং অগ্রগতি আপডেট', body: 'কম্বল বিতরণের ৭০টি টোকেন প্রিন্ট সম্পন্ন হলে জানান।', audience: 'user', linkTo: '/tasks', readByUids: [], createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(500) },
    { id: 'ntf-10', clubId, recipientUid: 'uid-demo-m5', type: 'approval', title: 'হৃদরোগ চিকিৎসা সহায়তার ৬,০০০ টাকা অনুমোদিত হয়েছে', body: 'ক্যাশিয়ারের কাছ থেকে পেমেন্ট সংগ্রহ করুন।', audience: 'user', linkTo: '/finance/approvals', readByUids: [], createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(850) },
    { id: 'ntf-11', clubId, recipientUid: '', type: 'reminder', title: 'চলতি মাসের ২টি চাঁদা পেমেন্ট প্রুফ যাচাই অপেক্ষমাণ', body: 'bKash ও Nagad TrxID মিলিয়ে অনুমোদন করুন।', audience: 'committee', linkTo: '/dues', readByUids: [], createdBy: 'system', createdByName: 'সিস্টেম', createdAt: tsAgo(120) },
    { id: 'ntf-12', clubId, recipientUid: '', type: 'notice', title: 'গ্যালারিতে ২টি নতুন ছবি অনুমোদনের অপেক্ষায়', body: 'সদস্যদের আপলোডকৃত ছবি যাচাই করে প্রকাশ করুন।', audience: 'committee', linkTo: '/gallery', readByUids: ['uid-demo-m2'], createdBy: 'system', createdByName: 'সিস্টেম', createdAt: tsAgo(400) },
  ];

  const shellNotifications = notifications.slice(0, 10);

  // =========================================================================
  // 11. DYNAMIC REPORT BUILDERS FOR CLUB FEED (22 Rich Posts with Photos & Reports!)
  // =========================================================================
  const chandaLedgers: Record<string, MemberChandaLedger> = {};
  for (const m of members) {
    chandaLedgers[m.id] = buildMemberChandaLedger(
      m,
      entries,
      chandaWaivers,
      { amount: 200, fundId: 'main', effectiveFromMonth: prevMonth3, updatedBy: 'uid-demo-m1' },
      currentMonth,
    );
  }

  const monthlyCurData = buildOwnerMonthlyReport(currentMonth, funds, entries, members, chandaLedgers, 200);
  const monthlyPrevData = buildOwnerMonthlyReport(prevMonth1, funds, entries, members, chandaLedgers, 200);
  const curUniversalMonthly = normalizeMonthlyReportToUniversal(monthlyCurData);
  const prevUniversalMonthly = normalizeMonthlyReportToUniversal(monthlyPrevData);

  // Build universal report dataset so NewsFeed report posts match Analytics 100%
  const fundBalMap = new Map<string, number>();
  funds.forEach((f) => fundBalMap.set(f.id, 0));
  entries.forEach((e) => {
    if (e.status !== MoneyEntryStatus.ACTIVE) return;
    if (e.type === MoneyEntryType.OPENING || e.type === MoneyEntryType.INCOME || e.type === MoneyEntryType.DONATION || e.type === MoneyEntryType.CHANDA) {
      fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) + e.amount);
    } else if (e.type === MoneyEntryType.EXPENSE) {
      fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) - e.amount);
    } else if (e.type === MoneyEntryType.TRANSFER) {
      fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) - e.amount);
      if (e.toFundId) fundBalMap.set(e.toFundId, (fundBalMap.get(e.toFundId) || 0) + e.amount);
    }
  });

  const reportDataset: ClubReportDataset = {
    clubId,
    isOwnerClub: true,
    funds: funds.map((f) => ({ id: f.id, name: f.name, balance: fundBalMap.get(f.id) || 0 })),
    entries: entries.map((e) => ({
      id: e.id,
      type: e.type as 'opening' | 'income' | 'expense' | 'donation' | 'chanda' | 'transfer',
      amount: e.amount,
      date: e.date,
      fundId: e.fundId,
      category: e.category,
      personName: e.personName,
      memberId: e.memberId,
      chandaMonth: e.chandaMonth,
      paymentMethod: e.paymentMethod,
      note: e.note,
      status: e.status,
      createdBy: e.createdBy,
      createdByName: e.createdByName,
      eventId: e.eventId,
    })),
    members: members.map((m) => ({
      id: m.id,
      uid: `uid-${m.id}`,
      name: m.name,
      memberNumber: m.memberNumber,
      role: m.role,
      bloodGroup: m.bloodGroup,
      status: m.status,
      joinedDate: m.joinedDate,
      chandaStartMonth: m.chandaStartMonth,
    })),
    monthlyFee: 200,
    chandaLedgers,
    expenseRequests: expenseRequests.map((r) => ({
      id: r.id,
      amount: r.amount,
      category: r.category,
      reason: r.reason,
      date: r.date,
      status: r.status,
      requestedByName: r.requestedByName,
    })),
    campaigns: campaigns.map((c) => ({
      id: c.id,
      title: c.title,
      targetAmount: c.targetAmount,
      status: c.status,
      deadline: c.deadline,
    })),
    donations: campaignDonations.map((d) => ({
      id: d.id,
      campaignId: d.campaignId,
      campaignTitle: d.campaignTitle,
      donorName: d.donorName,
      donorType: d.donorType,
      amount: d.amount,
      date: d.date,
      anonymous: d.anonymous,
    })),
    events: events.map((ev) => ({
      id: ev.id,
      name: ev.name,
      date: ev.date,
      budget: ev.budget,
      status: ev.status,
      volunteersCount: (volunteersByEvent[ev.id] || []).length,
    })),
    matches: matches.map((m) => ({
      id: m.id,
      title: `${m.teamName} বনাম ${m.opponent}`,
      sport: m.sport,
      date: m.date,
      status: m.status,
      outcome: m.result
        ? m.result.outcome === MatchOutcome.WIN
          ? 'won'
          : m.result.outcome === MatchOutcome.LOSS
            ? 'lost'
            : 'draw'
        : '',
      summary: m.result?.summary || '',
    })),
    tournaments: extended.tournaments.map((t) => ({
      id: t.id,
      name: t.name,
      status: t.status,
      startDate: t.startDate,
    })),
    socialItems: [
      ...activities.map((a) => ({
        id: a.id,
        kind: 'activity' as const,
        title: a.name,
        date: a.date,
        beneficiaryCount: a.beneficiaryCount,
        amount: a.budget,
        status: 'completed',
      })),
      ...aidCases.map((ac) => ({
        id: ac.id,
        kind: 'aid_case' as const,
        title: ac.publicTitle,
        date: ac.closingDate || currentMonth + '-01',
        beneficiaryCount: 1,
        amount: ac.closingAmountGiven || ac.targetAmount,
        status: ac.status,
      })),
    ],
    bloodDonorsCount: donors.length,
    inventoryItems: extended.inventoryItems.map((it) => ({
      id: it.id,
      name: it.name,
      category: it.category,
      totalQty: it.totalQty,
      goodQty: it.goodQty,
      repairQty: it.repairQty,
      damagedQty: it.damagedQty,
      issuedQty: extended.inventoryIssues.filter((iss) => iss.itemId === it.id && iss.status === 'open').reduce((s, iss) => s + iss.qtyOpen, 0),
      minStock: it.minStockLevel ?? 0,
    })),
    inventoryIssues: extended.inventoryIssues.map((iss) => ({
      id: iss.id,
      itemName: iss.itemName,
      memberName: iss.memberName,
      qty: iss.qtyOpen || iss.qtyIssued,
      issuedDate: iss.issuedDate,
      status: iss.status,
    })),
    attendance: [
      ...Object.entries(attendanceByMeeting).flatMap(([mId, recMap]) => {
        const mt = meetings.find((x) => x.id === mId);
        return Object.values(recMap).map((rec) => ({
          date: mt?.date || todayIso,
          sessionLabel: mt?.title || 'সভা',
          memberId: rec.memberId,
          memberName: rec.memberName,
          status: (rec.status === AttendanceStatus.PRESENT ? 'present' : 'absent') as 'present' | 'absent',
        }));
      }),
      ...extended.attendanceRecords.map((r) => ({
        date: r.date,
        sessionLabel: r.sessionLabel,
        memberId: r.memberId,
        memberName: r.memberName,
        status: r.status,
      })),
    ],
    notices: notices.map((n) => ({
      id: n.id,
      title: n.title,
      date: clampMonthDay(currentMonth, 10),
      createdBy: n.authorUid,
      createdByName: n.authorName,
    })),
    posts: [],
    honors: [
      ...extended.monthlyHonors.map((h) => ({
        id: h.id,
        title: h.reason,
        recipient: h.memberName,
        category: h.category === 'best_player' ? 'মাসের সেরা খেলোয়াড়' : h.category === 'top_contributor' ? 'সেরা অবদানকারী' : 'মাসের সেরা সদস্য',
        dateOrMonth: h.month,
      })),
      ...awards.map((a) => ({
        id: a.id,
        title: a.title,
        recipient: a.recipientName,
        category: a.sourceLabel,
        dateOrMonth: a.awardedDate,
      })),
    ],
  };

  const monthRange = {
    mode: 'this_month' as const,
    monthKey: currentMonth,
    yearKey: currentMonth.slice(0, 4),
    periodKey: currentMonth,
    label: monthlyCurData.monthLabel,
    from: `${currentMonth}-01`,
    to: `${currentMonth}-31`,
  };
  const sportsUniversalReport = buildUniversalReport('sports', reportDataset, monthRange);
  const duesUniversalReport = buildUniversalReport('dues', reportDataset, monthRange);
  const socialUniversalReport = buildUniversalReport('social', reportDataset, monthRange);

  const feedPosts: ClubPost[] = [
    {
      id: 'fp-1', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'public', sourceType: 'social', sourceId: 'act-4',
      title: 'শীতবস্ত্র ও কম্বল বিতরণ প্রস্তুতি — ৭০ পরিবারের তালিকা চূড়ান্ত',
      text: 'মিরপুর ও রেলগেট এলাকার ৭০টি অসহায় পরিবারের তালিকা সম্পন্ন হয়েছে। প্রথম ধাপের কম্বল ক্লাব অফিসে পৌঁছেছে। সকল স্বেচ্ছাসেবক ভাই-বোনদের ধন্যবাদ!',
      photoDataUrl: DEMO_IMAGES.socialService, likeCount: 28, commentCount: 3, archived: false, createdAt: tsAgo(140),
    },
    {
      id: 'fp-2', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY,
      visibility: 'public', sourceType: 'match', sourceId: 'ma-1',
      title: 'বিজয় দিবস ফুটবল কাপের সেমিফাইনাল লাইনআপ চূড়ান্ত!',
      text: '১০টি জমজমাট লিগ ম্যাচ শেষে ডেমো একাদশ সবুজ, ডেমো ইয়ুথ একাদশ, সূর্যমুখী স্পোর্টিং ও প্রগতি যুব সংঘ সেমিফাইনালে উঠেছে। আগামী ৩ দিন পর প্রথম সেমিফাইনাল!',
      photoDataUrl: DEMO_IMAGES.sportsMatch, likeCount: 34, commentCount: 2, archived: false, createdAt: tsAgo(1050),
    },
    {
      id: 'fp-3', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m3', authorName: members[2].name, authorRole: ClubRole.CASHIER,
      visibility: 'club', sourceType: 'monthly_report', sourceId: currentMonth,
      title: `${monthlyCurData.monthLabel} — মাসিক আর্থিক ও চাঁদা রিপোর্ট`,
      text: `চলতি মাসের তহবিল ব্যালেন্স, আয়-ব্যয় এবং ৬২ জন সক্রিয় সদস্যের চাঁদা আদায়ের পূর্ণাঙ্গ হিসাব প্রকাশ করা হলো।`,
      photoDataUrl: '', reportData: monthlyCurData, reportPayload: curUniversalMonthly,
      likeCount: 22, commentCount: 1, archived: false, createdAt: tsAgo(2500),
    },
    {
      id: 'fp-4', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY,
      visibility: 'public', sourceType: 'report', sourceId: `sports-${currentMonth}`,
      title: 'ক্রীড়া ও টুর্নামেন্ট পারফরম্যান্স রিপোর্ট',
      text: 'সাম্প্রতিক ফুটবল ও ক্রিকেট ম্যাচের জয়ের পরিসংখ্যান ও সেরা খেলোয়াড়দের পারফরম্যান্স সারাংশ।',
      photoDataUrl: '', reportPayload: sportsUniversalReport,
      likeCount: 19, commentCount: 2, archived: false, createdAt: tsAgo(3400),
    },
    {
      id: 'fp-5', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'public', sourceType: 'social', sourceId: 'aid-2',
      title: 'জরুরি হৃদরোগ চিকিৎসা সহায়তায় ১৮,০০০ টাকা সংগৃহীত',
      text: 'আব্দুর রহিম মিয়ার অপারেশনের ২৫,০০০ টাকা লক্ষ্যমাত্রার মধ্যে ১৮,০০০ টাকা ইতিমধ্যে জমা হয়েছে। আর মাত্র ৭,০০০ টাকা বাকি — সবাই হাত বাড়িয়ে দিন।',
      photoDataUrl: '', likeCount: 24, commentCount: 1, archived: false, createdAt: tsAgo(4800),
    },
    {
      id: 'fp-6', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT,
      visibility: 'club', sourceType: 'manual', sourceId: 'not-1',
      title: 'বার্ষিক সাধারণ সভা ও পিকনিক আলোচনা — শুক্রবার বিকেল ৪:৩০',
      text: 'সদস্যদের মতামত, ২০২৬-২৭ নির্বাচন, পিকনিকের স্থান এবং শীতবস্ত্র বিতরণ সমন্বয়ে গুরুত্বপূর্ণ সাধারণ সভা।',
      photoDataUrl: '', likeCount: 27, commentCount: 0, archived: false, createdAt: tsAgo(6200),
    },
    {
      id: 'fp-7', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'public', sourceType: 'event', sourceId: 'ev-3',
      title: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ক্যাম্পে ১১২ জনের সেবা গ্রহণ!',
      text: 'আমাদের মেডিকেল টিম ও স্বেচ্ছাসেবকদের অক্লান্ত পরিশ্রমে দিনব্যাপী ক্যাম্প সফলভাবে সম্পন্ন হয়েছে।',
      photoDataUrl: DEMO_IMAGES.heroCommunity, likeCount: 41, commentCount: 1, archived: false, createdAt: tsAgo(10200),
    },
    {
      id: 'fp-8', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m3', authorName: members[2].name, authorRole: ClubRole.CASHIER,
      visibility: 'club', sourceType: 'report', sourceId: `dues-${currentMonth}`,
      title: 'মাসিক চাঁদা আদায় ও বকেয়া বিশ্লেষণ রিপোর্ট',
      text: 'পরিশোধিত, আংশিক, অগ্রিম এবং বকেয়া চাঁদার পূর্ণাঙ্গ চিত্র।',
      photoDataUrl: '', reportPayload: duesUniversalReport,
      likeCount: 16, commentCount: 0, archived: false, createdAt: tsAgo(12400),
    },
    {
      id: 'fp-9', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY,
      visibility: 'public', sourceType: 'milestone', sourceId: 'hon-1',
      title: 'ডিসেম্বর মাসের সেরা সদস্য, সেরা খেলোয়াড় ও অবদানকারী ঘোষণা!',
      text: `এই মাসের সেরা সদস্য ${members[4].name}, সেরা খেলোয়াড় ${members[3].name} এবং সেরা অবদানকারী ${members[2].name} নির্বাচিত হয়েছেন। অভিনন্দন!`,
      photoDataUrl: '', likeCount: 31, commentCount: 0, archived: false, createdAt: tsAgo(14500),
    },
    {
      id: 'fp-10', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT,
      visibility: 'public', sourceType: 'manual', sourceId: '',
      title: '৬৪ সদস্যের পরিবার ও ডিজিটাল ক্লাব ম্যানেজমেন্টের নতুন মাইলফলক',
      text: 'প্রতিটি তহবিল, চাঁদা রসিদ, রক্তদাতা ডিরেক্টরি, পাঠাগার ও টুর্নামেন্ট এখন এক অ্যাপে সবার হাতের মুঠোয়।',
      photoDataUrl: DEMO_IMAGES.bannerHero, likeCount: 36, commentCount: 0, archived: false, createdAt: tsAgo(18000),
    },
    {
      id: 'fp-11', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'public', sourceType: 'report', sourceId: `social-${currentMonth}`,
      title: 'সামাজিক কার্যক্রম ও ত্রাণ তহবিল রিপোর্ট',
      text: 'চলতি বছরের রক্তদান, ত্রাণ বিতরণ ও চিকিৎসা সহায়তার সার্বিক হিসাব।',
      photoDataUrl: '', reportPayload: socialUniversalReport,
      likeCount: 18, commentCount: 0, archived: false, createdAt: tsAgo(21500),
    },
    {
      id: 'fp-12', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY,
      visibility: 'club', sourceType: 'event', sourceId: 'ev-7',
      title: 'প্রাথমিক চিকিৎসা ও জরুরি সিপিআর (CPR) কর্মশালার নিবন্ধন চলছে',
      text: 'স্বেচ্ছাসেবক ও ক্রীড়াবিদদের জন্য জরুরি চিকিৎসা প্রশিক্ষণ কর্মশালা আগামী সপ্তাহে অনুষ্ঠিত হবে।',
      photoDataUrl: DEMO_IMAGES.editorial, likeCount: 21, commentCount: 0, archived: false, createdAt: tsAgo(25000),
    },
    {
      id: 'fp-13', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m3', authorName: members[2].name, authorRole: ClubRole.CASHIER,
      visibility: 'club', sourceType: 'monthly_report', sourceId: prevMonth1,
      title: `${monthlyPrevData.monthLabel} — বিগত মাসের পূর্ণাঙ্গ অডিট ও হিসাব`,
      text: `${monthlyPrevData.monthLabel} মাসের আয়, ব্যয় ও চাঁদা আদায়ের চূড়ান্ত বিবরণী।`,
      photoDataUrl: '', reportData: monthlyPrevData, reportPayload: prevUniversalMonthly,
      likeCount: 25, commentCount: 0, archived: false, createdAt: tsAgo(32000),
    },
    {
      id: 'fp-14', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m13', authorName: members[12].name, authorRole: ClubRole.JOINT_SECRETARY,
      visibility: 'public', sourceType: 'event', sourceId: 'ev-6',
      title: 'ক্লাব পাঠাগারে যুক্ত হলো ১৬টি সেরা বাংলা ও প্রযুক্তি বিষয়ক বই',
      text: 'হিমু সমগ্র, অসমাপ্ত আত্মজীবনী থেকে শুরু করে প্রোগ্রামিং ও বিসিএস গাইড — সদস্যরা বিনামূল্যে বই ধার নিতে পারবেন।',
      photoDataUrl: '', likeCount: 29, commentCount: 0, archived: false, createdAt: tsAgo(37000),
    },
    {
      id: 'fp-15', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY,
      visibility: 'public', sourceType: 'milestone', sourceId: 'aw-2',
      title: 'চ্যাম্পিয়ন! শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপের ট্রফি জিতল ডেমো একাদশ',
      text: 'ফাইনালে মিরপুর রাইডার্সকে ২১ রানে হারিয়ে অপরাজিত চ্যাম্পিয়ন হয়েছে আমাদের ক্রিকেট দল। আরিফুল হক করেছেন অপরাজিত ৯১ রান!',
      photoDataUrl: DEMO_IMAGES.sportsMatch, likeCount: 52, commentCount: 0, archived: false, createdAt: tsAgo(45000),
    },
    {
      id: 'fp-16', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'public', sourceType: 'social', sourceId: 'act-3',
      title: 'কল্যাণপুর বেড়িবাঁধে ২৫ দুঃস্থ পরিবারের মাঝে খাদ্য প্যাকেট বিতরণ',
      text: 'সবার আন্তরিক সহযোগিতায় প্রতিটি পরিবারের হাতে ১০ কেজি চাল, ডাল ও তেল পৌঁছে দেওয়া হয়েছে।',
      photoDataUrl: '', likeCount: 33, commentCount: 0, archived: false, createdAt: tsAgo(52000),
    },
    {
      id: 'fp-17', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT,
      visibility: 'club', sourceType: 'manual', sourceId: '',
      title: 'বার্ষিক পিকনিক ২০২৭ কোথায় হবে? পোল বিভাগে আপনার মতামত দিন',
      text: 'গাজীপুর রিসোর্ট, ড্রিম হলিডে পার্ক ও সোনারগাঁও — এই ৩টি স্থানের মধ্যে পছন্দের জায়গায় ভোট দিন।',
      photoDataUrl: '', likeCount: 20, commentCount: 0, archived: false, createdAt: tsAgo(58000),
    },
    {
      id: 'fp-18', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: ClubRole.SPORTS_SECRETARY,
      visibility: 'club', sourceType: 'manual', sourceId: '',
      title: 'ইনভেন্টরিতে যুক্ত হলো নতুন ২৬টি ক্রীড়া ও ইভেন্ট সরঞ্জাম',
      text: 'ম্যাচ ফুটবল, উইলো ব্যাট, জার্সি ও সাউন্ড সিস্টেমের পূর্ণাঙ্গ তালিকা এখন ইনভেন্টরি প্যানেলে হালনাগাদ আছে।',
      photoDataUrl: '', likeCount: 15, commentCount: 0, archived: false, createdAt: tsAgo(64000),
    },
    {
      id: 'fp-19', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'public', sourceType: 'social', sourceId: 'act-5',
      title: 'বিনামূল্যে চক্ষু পরীক্ষা ক্যাম্পে ৮০ জন প্রবীণ পেলেন চশমা ও চিকিৎসা',
      text: 'ক্লাবের প্রাক্তন সদস্য ও চিকিৎসকবৃন্দের প্রতি অশেষ কৃতজ্ঞতা।',
      photoDataUrl: DEMO_IMAGES.socialService, likeCount: 38, commentCount: 0, archived: false, createdAt: tsAgo(78000),
    },
    {
      id: 'fp-20', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: ClubRole.GENERAL_SECRETARY,
      visibility: 'public', sourceType: 'event', sourceId: 'ev-8',
      title: 'ক্লাবের প্রতিষ্ঠাবার্ষিকী ও অ্যালামনাই পুনর্মিলনী স্মরণীয় হয়ে থাকল',
      text: 'প্রাক্তন ও বর্তমান ১৩০ জন সদস্যের প্রাণবন্ত আড্ডায় মুখরিত ছিল ক্লাব মিলনায়তন।',
      photoDataUrl: DEMO_IMAGES.heroCommunity, likeCount: 44, commentCount: 0, archived: false, createdAt: tsAgo(92000),
    },
    {
      id: 'fp-21', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: ClubRole.PRESIDENT,
      visibility: 'public', sourceType: 'milestone', sourceId: 'aw-1',
      title: 'উপজেলা শ্রেষ্ঠ স্বেচ্ছাসেবী সংগঠন ২০২৫ সম্মাননা অর্জন!',
      text: 'ক্লাবের সকল সদস্য ও স্বেচ্ছাসেবকের নিষ্ঠা ও ত্যাগের ফলেই এই গৌরবময় অর্জন সম্ভব হয়েছে।',
      photoDataUrl: DEMO_IMAGES.emblem, likeCount: 58, commentCount: 0, archived: false, createdAt: tsAgo(110000),
    },
    {
      id: 'fp-22', clubId, clubNameBn, clubSlug: 'demo', clubLogoUrl: DEMO_IMAGES.emblem,
      authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
      visibility: 'public', sourceType: 'social', sourceId: 'act-1',
      title: 'সবুজ ক্যাম্পাস অভিযানে স্কুল সড়কে রোপিত হলো ১২০টি বৃক্ষচারা',
      text: 'ভবিষ্যৎ প্রজন্মের জন্য সবুজ পরিবেশ গড়ে তুলতে আমাদের ছোট্ট প্রয়াস।',
      photoDataUrl: '', likeCount: 31, commentCount: 0, archived: false, createdAt: tsAgo(125000),
    },
  ];

  // Keep unused nextMonth1 clean
  void nextMonth1;

  const feedCommentsList: ClubPostComment[] = Object.values(extended.feedCommentsByPost).flat();

  return {
    clubProfile,
    clubLogoUrl: DEMO_IMAGES.emblem,
    members,
    memberOnlineMap,
    allUsers,
    preApprovedList,
    funds,
    entries,
    chandaWaivers,
    audits,
    expenseRequests,
    chandaSettings: {
      amount: 200,
      fundId: 'main',
      effectiveFromMonth: prevMonth5,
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
    eventCoversMap,
    eventPhotosByEvent,
    volunteersByEvent,
    attendanceByEvent,
    roomMeta,
    readStates,
    chatMessagesByRoom: {
      [ChatRoomId.GENERAL]: extended.generalChatMessages,
      [ChatRoomId.COMMITTEE]: extended.committeeChatMessages,
    },
    chatPhotoMap: extended.chatPhotoMap,
    buildChatSeenDetailsForMessage: extended.buildChatSeenDetailsForMessage,
    players,
    teams,
    matches,
    tournaments: extended.tournaments,
    tournamentTeamEntries: extended.tournamentTeamEntries,
    tournamentTeamSecretsMap: extended.tournamentTeamSecretsMap,
    tournamentFixtures: extended.tournamentFixtures,
    inventoryItems: extended.inventoryItems,
    inventoryIssues: extended.inventoryIssues,
    inventoryPurchases: extended.inventoryPurchases,
    inventoryRepairs: extended.inventoryRepairs,
    inventoryAdjustments: extended.inventoryAdjustments,
    buyList: extended.buyList,
    donors,
    donations,
    bloodNeeds,
    aidCases,
    aidCasePrivateMap: extended.aidCasePrivateMap,
    aidCasePhotoMap: extended.aidCasePhotoMap,
    donorNoteMap: extended.donorNoteMap,
    activities,
    activityVolunteers: extended.activityVolunteers,
    activityPhotos: extended.activityPhotos,
    activityRecipients: extended.activityRecipients,
    elections,
    candidates,
    electionVoterMarks: extended.electionVoterMarks,
    electionSnapshotsById: extended.electionSnapshotsById,
    electionBallotsById: extended.electionBallotsById,
    committeeHistory,
    committeeTerms: extended.committeeTerms,
    polls,
    pollVoterMarks: extended.pollVoterMarks,
    pollBallotsById: extended.pollBallotsById,
    pollPublicVotesById: extended.pollPublicVotesById,
    pollSuggestions: extended.pollSuggestions,
    albums,
    galleryPhotos: extended.galleryPhotos,
    galleryFullMap: extended.galleryFullMap,
    historyEntries,
    awards,
    lostFoundPosts,
    complaints,
    applications,
    feedPosts,
    feedLikedPostIds: extended.feedLikedPostIds,
    feedCommentsByPost: extended.feedCommentsByPost,
    feedCommentsList,
    notifications,
    shellNotifications,
    tasks,
    attendanceRecords: extended.attendanceRecords,
    volunteerSlots: extended.volunteerSlots,
    monthlyHonors: extended.monthlyHonors,
    campaigns,
    campaignDonations,
    vaultDocs,
    assets,
    alumni: extended.alumni,
    sponsors: extended.sponsors,
    trainingCourses: extended.trainingCourses,
    reliefDrives: extended.reliefDrives,
    libraryBooks: extended.libraryBooks,
    libraryLoans: extended.libraryLoans,
    constitutionDoc: extended.constitutionDoc,
    constitutionAcks: extended.constitutionAcks,
    clubAuditLogs: extended.clubAuditLogs,
    duesProofs: extended.duesProofs,
    duesReminders: extended.duesReminders,
    smsSettings: extended.smsSettings,
    smsTemplates: extended.smsTemplates,
    smsBatches: extended.smsBatches,
    smsDrafts: extended.smsDrafts,
    roleChangeHistory: extended.roleChangeHistory,
    permissionMatrix: extended.permissionMatrix,
    accessConfig: extended.accessConfig,
    accessGrantLogs: extended.accessGrantLogs,
    birthdayWishLogs: extended.birthdayWishLogs,
    incomeCategories: [...DEFAULT_INCOME_CATEGORIES],
    expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
    currentMonth,
  };
}
