import { Timestamp } from 'firebase/firestore';
import heroCommunityImg from '../assets/images/club_hero_community_1798129671060.webp';
import emblemImg from '../assets/images/club_manager_emblem_1798298562063.webp';
import socialServiceImg from '../assets/images/club_social_service_1798129671555.webp';
import sportsMatchImg from '../assets/images/club_sports_match_1798129674118.webp';
import bannerHeroImg from '../assets/images/landing_hero_banner_1798298561847.webp';
import editorialImg from '../assets/images/landing_workspace_editorial_1798298561997.webp';
import {
  AccountStatus,
  ClubRole,
  MemberStatus,
  type MemberBloodGroup,
  type MemberRecord,
  type PreApprovedInvite,
  type UserProfile,
} from '../types/club';
import {
  ChatDeletedByType,
  ChatMessageType,
  ChatRoomId,
  type ChatMessageRecord,
} from '../types/chat';
import type { ChatSeenDisplayItem } from '../lib/chatSeen';
import {
  DEFAULT_COMMITTEE_POSTS,
  PollPrivacy,
  PollSuggestionStatus,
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
  AlbumVisibility,
  GalleryPhotoStatus,
  type GalleryPhotoRecord,
} from '../types/gallery';
import {
  type InventoryAdjustmentRecord,
  type InventoryBuyListItemRecord,
  type InventoryIssueRecord,
  type InventoryItemRecord,
  type InventoryPurchaseRecord,
  type InventoryRepairRecord,
} from '../types/inventory';
import {
  type AidCasePrivateRecord,
  type AidCaseRecord,
  type SocialActivityPhotoRecord,
  type SocialActivityRecipientRecord,
  type SocialActivityVolunteerRecord,
} from '../types/social';
import {
  DEFAULT_SMS_TEMPLATES,
  SmsBatchStatus,
  SmsDraftStatus,
  SmsRecipientGroup,
  SmsRecipientStatus,
  SmsTemplateKey,
  type SmsBatchRecord,
  type SmsDraftRecord,
  type SmsSettingsRecord,
  type SmsTemplateRecord,
} from '../types/sms';
import {
  EMPTY_TOURNAMENT_AWARDS,
  TournamentFormat,
  TournamentStatus,
  type TournamentFixtureRecord,
  type TournamentRecord,
  type TournamentTeamEntryRecord,
  type TournamentTeamSecretRecord,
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
import {
  buildDefaultPermissionMatrix,
  type ClubPermissionMatrix,
  type RoleChangeHistoryEntry,
} from '../lib/roleGovernance';
import {
  mergeAccessConfig,
  type AccessGrantLogEntry,
  type ClubAccessConfig,
} from '../lib/accessControl';
import { formatMemberNumber } from '../lib/members';
import { getCurrentMonth } from '../lib/finance';
import type { ClubPostComment } from '../types/feed';

export const DEMO_IMAGES = {
  heroCommunity: heroCommunityImg,
  emblem: emblemImg,
  socialService: socialServiceImg,
  sportsMatch: sportsMatchImg,
  bannerHero: bannerHeroImg,
  editorial: editorialImg,
};

export function tsAgo(minutesAgo: number): Timestamp {
  return Timestamp.fromMillis(Date.now() - Math.max(0, minutesAgo) * 60_000);
}

export function isoOffsetDays(daysOffset: number): string {
  const d = new Date(Date.now() + daysOffset * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function monthOffset(monthsOffset: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + monthsOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function clampMonthDay(ym: string, day: number): string {
  const cur = getCurrentMonth();
  const todayDay = new Date().getDate();
  const maxDay = ym === cur ? Math.max(1, todayDay) : 28;
  const safeDay = Math.max(1, Math.min(maxDay, day));
  return `${ym}-${String(safeDay).padStart(2, '0')}`;
}

const CORE_MEMBERS: Array<{
  seq: number;
  id: string;
  name: string;
  role: ClubRole;
  mobile: string;
  blood: MemberBloodGroup;
  address: string;
  dob: string;
  joined: string;
  online: boolean;
  lastMinsAgo: number;
  wa?: string;
  fb?: string;
}> = [
  { seq: 1, id: 'demo-m1', name: 'তানভীর আহমেদ', role: ClubRole.PRESIDENT, mobile: '01711000001', blood: 'O+', address: 'মিরপুর ১০, ঢাকা', dob: '1992-05-14', joined: '2022-01-10', online: true, lastMinsAgo: 0, wa: '01711000001', fb: 'https://facebook.com' },
  { seq: 2, id: 'demo-m2', name: 'নাফিসা ইসলাম', role: ClubRole.GENERAL_SECRETARY, mobile: '01711000002', blood: 'A+', address: 'ধানমন্ডি ২৭, ঢাকা', dob: '1994-08-22', joined: '2022-01-12', online: true, lastMinsAgo: 0, wa: '01711000002', fb: 'https://facebook.com' },
  { seq: 3, id: 'demo-m3', name: 'রাশেদ করিম', role: ClubRole.CASHIER, mobile: '01711000003', blood: 'B+', address: 'উত্তরা সেক্টর ৭, ঢাকা', dob: '1991-11-03', joined: '2022-02-01', online: true, lastMinsAgo: 0, wa: '01711000003' },
  { seq: 4, id: 'demo-m4', name: 'মাহমুদুল হাসান', role: ClubRole.SPORTS_SECRETARY, mobile: '01711000004', blood: 'AB+', address: 'মোহাম্মদপুর, ঢাকা', dob: '1995-03-19', joined: '2022-03-05', online: true, lastMinsAgo: 0, wa: '01711000004', fb: 'https://facebook.com' },
  { seq: 5, id: 'demo-m5', name: 'ফারহানা আক্তার', role: ClubRole.SOCIAL_WELFARE_SECRETARY, mobile: '01711000005', blood: 'O-', address: 'বনানী, ঢাকা', dob: isoOffsetDays(2).replace(/^\d{4}/, '1996'), joined: '2022-04-15', online: true, lastMinsAgo: 0, wa: '01711000005', fb: 'https://facebook.com' },
  { seq: 6, id: 'demo-m6', name: 'সাকিবুল আলম', role: ClubRole.VICE_PRESIDENT, mobile: '01711000006', blood: 'A+', address: 'মিরপুর ১২, ঢাকা', dob: '1990-07-08', joined: '2022-05-01', online: false, lastMinsAgo: 18, wa: '01711000006' },
  { seq: 7, id: 'demo-m7', name: 'সাদিয়া রহমান', role: ClubRole.MEMBER, mobile: '01711000007', blood: 'B+', address: 'রামপুরা, ঢাকা', dob: '1998-02-11', joined: '2023-08-18', online: true, lastMinsAgo: 0, fb: 'https://facebook.com' },
  { seq: 8, id: 'demo-m8', name: 'আরিফুল হক', role: ClubRole.MEMBER, mobile: '01711000008', blood: 'O+', address: 'খিলগাঁও, ঢাকা', dob: '1997-09-29', joined: '2023-09-04', online: false, lastMinsAgo: 42, wa: '01711000008', fb: 'https://facebook.com' },
  { seq: 9, id: 'demo-m9', name: 'জান্নাতুল ফেরদৌস', role: ClubRole.MEMBER, mobile: '01711000009', blood: 'AB-', address: 'বাড্ডা, ঢাকা', dob: '1999-01-25', joined: '2023-10-14', online: false, lastMinsAgo: 160, wa: '01711000009' },
  { seq: 10, id: 'demo-m10', name: 'ইমরান চৌধুরী', role: ClubRole.MEMBER, mobile: '01711000010', blood: 'unknown', address: 'শ্যামলী, ঢাকা', dob: '1996-12-09', joined: '2023-11-01', online: false, lastMinsAgo: 520 },
  { seq: 11, id: 'demo-m11', name: 'রাকিবুল হাসান', role: ClubRole.EXECUTIVE_MEMBER, mobile: '01711000011', blood: 'A-', address: 'আগারগাঁও, ঢাকা', dob: '1993-04-02', joined: '2022-06-20', online: true, lastMinsAgo: 0, wa: '01711000011', fb: 'https://facebook.com' },
  { seq: 12, id: 'demo-m12', name: 'তাহমিনা সুলতানা', role: ClubRole.MEMBER, mobile: '01711000012', blood: 'B-', address: 'কল্যাণপুর, ঢাকা', dob: isoOffsetDays(0).replace(/^\d{4}/, '1997'), joined: '2024-01-05', online: true, lastMinsAgo: 0, wa: '01711000012' },
];

const EXTRA_NAMES = [
  'তৌহিদুল ইসলাম',
  'আয়েশা সিদ্দিকা',
  'নাজমুল হুদা',
  'শামীমা নাসরিন',
  'সাইফুল ইসলাম',
  'মেহজাবিন চৌধুরী',
  'কামরুজ্জামান মিঞা',
  'লাবনী আক্তার',
  'ফাহিম মুনতাসির',
  'তাসনিম তাবাসসুম',
  'জাহিদুল ইসলাম',
  'সুমাইয়া খাতুন',
  'মোস্তাফিজুর রহমান',
  'রোকসানা পারভীন',
  'নাদিম মাহমুদ',
  'শরিফা বেগম',
  'আশরাফুল আলম',
  'মালিহা মেহনাজ',
  'রেজাউল করিম',
  'ফারিহা নওশীন',
  'মামুনুর রশিদ',
  'নুসরাত ফারিহা',
  'সোহেল রানা',
  'তানজিনা আক্তার',
  'ইফতেখার আহমেদ',
  'সাবিনা ইয়াসমিন',
  'হাবিবুর রহমান',
  'রাফিয়া সুলতানা',
  'জুবায়ের হোসেন',
  'শারমিন সুলতানা',
  'খালিদ সাইফুল্লাহ',
  'নাদিয়া আফরিন',
  'শফিকুল ইসলাম',
  'মারিয়া জান্নাত',
  'আব্দুল্লাহ আল মামুন',
  'সাবরিনা আক্তার',
  'মনিরুল ইসলাম',
  'তানিয়া সুলতানা',
  'রুহুল আমিন',
  'ফৌজিয়া রহমান',
  'আনোয়ার হোসেন',
  'মিথিলা ফারজানা',
  'নাজিবুর রহমান',
  'ইসরাত জাহান',
  'জাকির হোসেন',
  'রিফাত আরা',
  'হাসান আল বান্না',
  'মৌসুমী আক্তার',
  'তোফাজ্জল হোসেন',
  'নাহিদা আক্তার',
  'সাখাওয়াত হোসেন',
  'আসিফ ইকবাল',
];

const AREAS = [
  'মিরপুর ১, ঢাকা',
  'মিরপুর ৬, ঢাকা',
  'মিরপুর ১০, ঢাকা',
  'মিরপুর ১১, ঢাকা',
  'ধানমন্ডি ১৫, ঢাকা',
  'মোহাম্মদপুর, ঢাকা',
  'উত্তরা সেক্টর ৩, ঢাকা',
  'উত্তরা সেক্টর ১১, ঢাকা',
  'বনানী, ঢাকা',
  'বাড্ডা, ঢাকা',
  'রামপুরা, ঢাকা',
  'খিলগাঁও, ঢাকা',
  'যাত্রাবাড়ী, ঢাকা',
  'তেজগাঁও, ঢাকা',
  'শ্যামলী, ঢাকা',
  'কল্যাণপুর, ঢাকা',
];

const BLOOD_POOL: MemberBloodGroup[] = [
  'O+', 'A+', 'B+', 'AB+', 'O+', 'A+', 'B+', 'O-', 'A-', 'B-', 'AB-', 'unknown',
];

const PREFIXES = ['017', '018', '019', '016', '015', '013'];

export function buildDemoMembersAndUsers(): {
  members: MemberRecord[];
  memberOnlineMap: Record<string, { online: boolean; lastActiveMs: number }>;
  allUsers: UserProfile[];
  preApprovedList: PreApprovedInvite[];
} {
  const prevMonth5 = monthOffset(-5);
  const prevMonth1 = monthOffset(-1);
  const currentMonth = getCurrentMonth();

  const seeds = [...CORE_MEMBERS];
  for (let i = 0; i < EXTRA_NAMES.length; i++) {
    const seq = 13 + i;
    const id = `demo-m${seq}`;
    const role =
      seq === 13
        ? ClubRole.JOINT_SECRETARY
        : seq === 14
          ? ClubRole.ASSISTANT_SECRETARY
          : seq === 15 || seq === 16
            ? ClubRole.EXECUTIVE_MEMBER
            : ClubRole.MEMBER;
    const prefix = PREFIXES[i % PREFIXES.length];
    const tail = String(2000000 + seq * 137).padStart(8, '0').slice(-8);
    const mobile = `${prefix}${tail}`;
    const blood = BLOOD_POOL[i % BLOOD_POOL.length];
    const address = AREAS[i % AREAS.length];

    let dob: string;
    if (seq === 17) {
      dob = isoOffsetDays(0).replace(/^\d{4}/, '1995');
    } else if (seq === 18) {
      dob = isoOffsetDays(1).replace(/^\d{4}/, '1998');
    } else if (seq === 19) {
      dob = isoOffsetDays(3).replace(/^\d{4}/, '1994');
    } else if (seq === 20) {
      dob = isoOffsetDays(5).replace(/^\d{4}/, '1999');
    } else if (seq === 21) {
      dob = isoOffsetDays(6).replace(/^\d{4}/, '1993');
    } else {
      const yr = 1989 + (seq % 14);
      const mo = String(((seq * 3) % 12) + 1).padStart(2, '0');
      const dy = String(((seq * 7) % 27) + 1).padStart(2, '0');
      dob = `${yr}-${mo}-${dy}`;
    }

    let joined: string;
    if (seq >= 62) {
      joined = clampMonthDay(currentMonth, (seq - 60) * 4);
    } else if (seq >= 59) {
      joined = clampMonthDay(prevMonth1, (seq - 57) * 6);
    } else {
      const yr = 2022 + (seq % 4);
      const mo = String(((seq * 5) % 10) + 1).padStart(2, '0');
      const dy = String(((seq * 3) % 26) + 1).padStart(2, '0');
      joined = `${yr}-${mo}-${dy}`;
    }

    const online = seq <= 22 && seq % 2 === 0;
    const lastMinsAgo = online ? 0 : ((seq * 47) % 2400) + 15;

    seeds.push({
      seq,
      id,
      name: EXTRA_NAMES[i],
      role,
      mobile,
      blood,
      address,
      dob,
      joined,
      online,
      lastMinsAgo,
      wa: seq % 2 === 0 ? mobile : undefined,
      fb: seq % 3 === 0 ? 'https://facebook.com' : undefined,
    });
  }

  const memberOnlineMap: Record<string, { online: boolean; lastActiveMs: number }> = {};
  const members: MemberRecord[] = seeds.map((s) => {
    memberOnlineMap[s.id] = {
      online: s.online,
      lastActiveMs: Date.now() - s.lastMinsAgo * 60_000,
    };
    const isNewThisMonth = s.joined.startsWith(currentMonth);
    const isNewLastMonth = s.joined.startsWith(prevMonth1);
    const chandaStartMonth = isNewThisMonth
      ? currentMonth
      : isNewLastMonth
        ? prevMonth1
        : prevMonth5;
    // Mark 2 members as inactive so member status filters & reports reflect real mix
    const status = s.seq === 60 || s.seq === 61 ? MemberStatus.INACTIVE : MemberStatus.ACTIVE;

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
      chandaStartMonth,
      role: s.role,
      status,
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
      createdAt: tsAgo(55000 - s.seq * 80),
      updatedAt: tsAgo(400 + s.seq * 5),
    };
  });

  const approvedUsers: UserProfile[] = members.map((m) => ({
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

  const pendingUsers: UserProfile[] = [
    {
      uid: 'uid-demo-pend-1',
      name: 'মেহেদী হাসান রনি',
      email: 'mehedi.pend@example.com',
      phone: '01755000101',
      bloodGroup: 'B+',
      address: 'মিরপুর ৬, ঢাকা',
      dateOfBirth: '2000-04-12',
      role: '',
      requestedRole: ClubRole.MEMBER,
      status: AccountStatus.PENDING,
      hasPhoto: false,
      createdAt: tsAgo(180),
      updatedAt: tsAgo(180),
    },
    {
      uid: 'uid-demo-pend-2',
      name: 'নুসরাত জাহান মিম',
      email: 'nusrat.pend@example.com',
      phone: '01855000102',
      bloodGroup: 'O+',
      address: 'উত্তরা সেক্টর ৫, ঢাকা',
      dateOfBirth: '2001-08-19',
      role: '',
      requestedRole: ClubRole.MEMBER,
      status: AccountStatus.PENDING,
      hasPhoto: false,
      createdAt: tsAgo(420),
      updatedAt: tsAgo(420),
    },
    {
      uid: 'uid-demo-pend-3',
      name: 'আব্দুর রহমান সাদ',
      email: 'abdur.pend@example.com',
      phone: '01955000103',
      bloodGroup: 'A+',
      address: 'মোহাম্মদপুর, ঢাকা',
      dateOfBirth: '1999-11-24',
      role: '',
      requestedRole: ClubRole.MEMBER,
      status: AccountStatus.PENDING,
      hasPhoto: false,
      createdAt: tsAgo(860),
      updatedAt: tsAgo(860),
    },
  ];

  const rejectedUsers: UserProfile[] = [
    {
      uid: 'uid-demo-rej-1',
      name: 'তানভীর (ভুল ইমেইল)',
      email: 'fake.entry1@example.com',
      phone: '01700999881',
      bloodGroup: '',
      address: 'অজানা',
      role: '',
      status: AccountStatus.REJECTED,
      hasPhoto: false,
      createdAt: tsAgo(12000),
      updatedAt: tsAgo(11000),
    },
    {
      uid: 'uid-demo-rej-2',
      name: 'অসম্পূর্ণ আবেদনকারী',
      email: 'incomplete.req@example.com',
      phone: '01700999882',
      bloodGroup: '',
      address: 'ঢাকা',
      role: '',
      status: AccountStatus.REJECTED,
      hasPhoto: false,
      createdAt: tsAgo(22000),
      updatedAt: tsAgo(20000),
    },
  ];

  const preApprovedList: PreApprovedInvite[] = [
    { id: 'inv-mail-1', email: 'shahed.new@example.com', displayName: 'শাহেদ পারভেজ', role: ClubRole.MEMBER, addedBy: 'uid-demo-m1', createdAt: tsAgo(1500) },
    { id: 'inv-mail-2', email: 'taslima.new@example.com', displayName: 'তাসলিমা খাতুন', role: ClubRole.MEMBER, addedBy: 'uid-demo-m2', createdAt: tsAgo(2400) },
    { id: 'inv-mail-3', email: 'rafiq.advisor@example.com', displayName: 'রফিকুল ইসলাম', role: ClubRole.EXECUTIVE_MEMBER, addedBy: 'uid-demo-m1', createdAt: tsAgo(3800) },
    { id: 'inv-mail-4', email: 'kawsar.sports@example.com', displayName: 'কাউসার মাহমুদ', role: ClubRole.MEMBER, addedBy: 'uid-demo-m1', createdAt: tsAgo(5200) },
  ];

  return {
    members,
    memberOnlineMap,
    allUsers: [...pendingUsers, ...approvedUsers, ...rejectedUsers],
    preApprovedList,
  };
}

export interface DemoVolunteerSlotRecord {
  id: string;
  clubId: string;
  eventId: string;
  eventName: string;
  date: string;
  roleTitle: string;
  shiftTime: string;
  capacity: number;
  signups: Array<{ uid: string; name: string; mobile: string }>;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
}

export interface DemoAttendanceRecord {
  id: string;
  clubId: string;
  sessionKey: string;
  sessionType: 'meeting' | 'event' | 'practice';
  sessionLabel: string;
  date: string;
  memberId: string;
  memberName: string;
  memberNumber: string;
  status: 'present' | 'absent';
  via: 'qr' | 'manual';
  markedByUid: string;
  markedByName: string;
}

export interface DemoMonthlyHonorRecord {
  id: string;
  clubId: string;
  month: string;
  category: 'best_member' | 'best_player' | 'top_contributor';
  memberId: string;
  memberName: string;
  memberNumber: string;
  reason: string;
  awardedBy: string;
  awardedByName: string;
  createdAt: Timestamp;
}

export interface DemoAlumniRecord {
  id: string;
  clubId: string;
  name: string;
  batchYear: string;
  memberNumber: string;
  profession: string;
  city: string;
  allowContact: boolean;
  contactPhone: string;
  email: string;
  bio: string;
  linkedMemberId: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
}

export interface DemoLibraryBook {
  id: string;
  clubId: string;
  title: string;
  author: string;
  category: string;
  code: string;
  totalCopies: number;
  availableCopies: number;
  shelfLocation: string;
  archived: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp;
}

export interface DemoLibraryLoan {
  id: string;
  clubId: string;
  bookId: string;
  bookTitle: string;
  memberId: string;
  memberName: string;
  memberMobile: string;
  borrowDate: string;
  dueDate: string;
  returnedDate: string;
  status: 'borrowed' | 'returned';
  issuedBy: string;
  issuedByName: string;
  createdAt: Timestamp;
}

export interface DemoAuditLogRecord {
  id: string;
  clubId: string;
  action: string;
  category: string;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  createdAt: Timestamp;
}

export interface DemoCommitteeTermEntry {
  id: string;
  termLabel: string;
  startDate: string;
  endDate: string;
  presidentName: string;
  secretaryName: string;
  cashierName: string;
  handoverNote: string;
  photoUrl?: string;
  createdAt: Timestamp;
}

export function buildDemoExtendedSections(params: {
  members: MemberRecord[];
  clubNameBn: string;
  clubId: string;
  currentMonth: string;
  aidCases: AidCaseRecord[];
  elections: ElectionRecord[];
  candidates: ElectionCandidate[];
  polls: PollRecord[];
}) {
  const {
    members,
    clubNameBn,
    clubId,
    currentMonth,
    aidCases,
    elections,
    candidates,
    polls,
  } = params;

  const prevMonth1 = monthOffset(-1);
  const prevMonth2 = monthOffset(-2);

  // =========================================================================
  // 1. HUGE CHAT MESSAGES (General 34 + Committee 24 = 58 messages + Seen)
  // =========================================================================
  const generalLines: Array<{
    mIdx: number;
    text: string;
    minsAgo: number;
    pinned?: boolean;
    replyToIdx?: number;
    isPhoto?: boolean;
    isSystem?: boolean;
  }> = [
    { mIdx: 0, text: 'আসসালামু আলাইকুম প্রিয় সকল সদস্য! আমাদের মাসিক সাধারণ সভা আগামী শুক্রবার বিকেল ৪টায় অনুষ্ঠিত হবে। সবাই সময়মতো উপস্থিত থাকবেন।', minsAgo: 4200, pinned: true },
    { mIdx: 1, text: 'ওয়ালাইকুম আসসালাম। সভার এজেন্ডা এবং বাজেট কপি নোটিশ বোর্ডে প্রকাশ করা হয়েছে।', minsAgo: 4160, replyToIdx: 0 },
    { mIdx: 2, text: 'চলতি মাসের চাঁদা আদায়ের তালিকা হালনাগাদ করা হয়েছে। যাদের বকেয়া আছে অনুগ্রহ করে জমা দিয়ে দেবেন।', minsAgo: 4120 },
    { mIdx: 4, text: 'শীতবস্ত্র বিতরণের জন্য প্রথম ধাপের ৭০টি কম্বল ক্লাব অফিসে পৌঁছেছে।', minsAgo: 3800, isPhoto: true },
    { mIdx: 6, text: 'আলহামদুলিল্লাহ! কম্বল প্যাকেজিংয়ে আমি শুক্রবার সকালে সাহায্য করতে আসব।', minsAgo: 3750, replyToIdx: 3 },
    { mIdx: 7, text: 'আমিও থাকব ইনশাআল্লাহ, সাথে আরিফ আর ইমরানকেও নিয়ে আসছি।', minsAgo: 3710 },
    { mIdx: 3, text: 'ফুটবল টুর্নামেন্টের গ্রাউন্ড প্রস্তুতি চূড়ান্ত। বিকেল ৩:৩০টায় অনুশীলন শুরু হবে।', minsAgo: 2950 },
    { mIdx: 10, text: 'নতুন জার্সি কি আজ দেওয়া হবে ভাই?', minsAgo: 2910, replyToIdx: 6 },
    { mIdx: 3, text: 'হ্যাঁ রাকিবুল, ম্যাচের আগে সবার হাতে জার্সি তুলে দেওয়া হবে।', minsAgo: 2890, replyToIdx: 7 },
    { mIdx: 11, text: 'রক্তের গ্রুপ নির্ণয় ক্যাম্পের সব ছবি গ্যালারিতে আপলোড করা হয়েছে। সবাই দেখতে পারেন!', minsAgo: 2600 },
    { mIdx: 12, text: 'চমৎকার কাজ হয়েছে। ডাক্তার এবং স্বেচ্ছাসেবকদের আন্তরিক ধন্যবাদ।', minsAgo: 2540 },
    { mIdx: 5, text: 'আগামী সপ্তাহে আমাদের প্রীতি ক্রিকেট ম্যাচের প্রস্তুতি ম্যাচও রাখা দরকার।', minsAgo: 2200 },
    { mIdx: 3, text: 'ঠিক বলেছেন ভাই, শনিবার সকালেই প্র্যাকটিস সেশন রাখছি।', minsAgo: 2150, replyToIdx: 11 },
    { mIdx: 14, text: 'জরুরি A+ রক্তের প্রয়োজন আছে সোহরাওয়ার্দী হাসপাতালে। কেউ দিতে পারলে দ্রুত কল করুন।', minsAgo: 1850 },
    { mIdx: 16, text: 'আমি যাচ্ছি ভাই, আমার মোবাইল নম্বর তো গ্রুপে আছেই — আধঘণ্টার মধ্যে হাসপাতালে পৌঁছাব।', minsAgo: 1820, replyToIdx: 13 },
    { mIdx: 4, text: 'অনেক দোয়া ও ভালোবাসা রইল ভাই! রক্তদান শেষে আপনার নাম রক্তদাতার তালিকায় যোগ করে দেব।', minsAgo: 1790, replyToIdx: 14 },
    { mIdx: 18, text: 'এই মাসের লাইব্রেরি বই ফেরত দেওয়ার তারিখ আগামী মঙ্গলবার। কারো কাছে থাকলে রিনিউ বা জমা দেবেন।', minsAgo: 1500 },
    { mIdx: 19, text: 'আমার কাছে দুটি বই আছে, শুক্রবারের সভায় নিয়ে আসব।', minsAgo: 1460 },
    { mIdx: 8, text: 'নতুন পোল দেওয়া হয়েছে পিকনিকের স্থান নিয়ে — সবাই ভোট দিন!', minsAgo: 1220 },
    { mIdx: 20, text: 'গাজীপুর রিসোর্ট হলে সবার যাতায়াতে সুবিধা হবে।', minsAgo: 1180, replyToIdx: 18 },
    { mIdx: 22, text: 'ড্রিম হলিডে পার্কও ভালো অপশন, বাচ্চাদের ও পরিবারের জন্য চমৎকার জায়গা।', minsAgo: 1140 },
    { mIdx: 2, text: 'আজ বিকাশে ১২ জনের মাসিক চাঁদা পাওয়া গেছে, সবগুলো হিসাব অনুমোদিত হয়েছে।', minsAgo: 940 },
    { mIdx: 24, text: 'ভাই আমার বিকাশ প্রুফটা একটু দেখবেন, দুপুর ২টায় পাঠিয়েছি।', minsAgo: 910, replyToIdx: 21 },
    { mIdx: 2, text: 'দেখেছি ফাহিম ভাই, একদম ঠিক আছে — আপনার নামে রসিদ যুক্ত হয়ে গেছে।', minsAgo: 890, replyToIdx: 22 },
    { mIdx: 26, text: 'ক্লাবের গঠনতন্ত্র পড়ে অ্যাঁকনলেজ করেছি। খুব গোছানো নিয়মকানুন হয়েছে।', minsAgo: 720 },
    { mIdx: 0, text: 'সবাইকে অসংখ্য ধন্যবাদ ক্লাবের প্রতিটি কাজে স্বতঃস্ফূর্ত অংশগ্রহণের জন্য।', minsAgo: 580 },
    { mIdx: 28, text: 'মাঠের পূর্ব পাশের ফ্লাডলাইট মেরামতের কাজ সম্পন্ন হয়েছে, আজ সন্ধ্যা থেকে জ্বলছে।', minsAgo: 420 },
    { mIdx: 3, text: 'দারুণ খবর! এখন থেকে সন্ধ্যায়ও অনুশীলন করা যাবে।', minsAgo: 390, replyToIdx: 26 },
    { mIdx: 30, text: 'আগামীকালের বার্ষিক ক্রীড়া ও শীতবস্ত্র সমন্বয় সভায় সবার উপস্থিতি কাম্য।', minsAgo: 260 },
    { mIdx: 1, text: 'একদম ঠিক, বিকাল ৪:০০টায় চা-নাস্তা ও আলোচনা শুরু হবে।', minsAgo: 210, replyToIdx: 28 },
    { mIdx: 4, text: 'স্বেচ্ছাসেবক রোস্টারে আর ৫ জন নাম লিখিয়েছেন। তালিকা পূর্ণ হতে চলেছে!', minsAgo: 145 },
    { mIdx: 32, text: 'ক্লাবের নতুন মেম্বার কার্ডের ডিজাইন অসাধারণ হয়েছে! আমার কার্ড ডাউনলোড করে নিয়েছি।', minsAgo: 85 },
    { mIdx: 6, text: 'সত্যিই দারুণ হয়েছে, কিউআর কোড স্ক্যান করেই আইডি যাচাই করা যাচ্ছে।', minsAgo: 42, replyToIdx: 31 },
    { mIdx: 0, text: 'সবাই সুস্থ থাকুন এবং আগামী শুক্রবার সভায় দেখা হচ্ছে ইনশাআল্লাহ।', minsAgo: 15 },
  ];

  const generalChatMessages: ChatMessageRecord[] = generalLines.map((item, idx) => {
    const sender = members[item.mIdx % members.length];
    const replyMsg =
      typeof item.replyToIdx === 'number' ? generalLines[item.replyToIdx] : undefined;
    const replySender =
      typeof item.replyToIdx === 'number'
        ? members[generalLines[item.replyToIdx].mIdx % members.length]
        : undefined;
    const id = `cm-g${idx + 1}`;
    return {
      id,
      roomId: ChatRoomId.GENERAL,
      type: item.isPhoto
        ? ChatMessageType.PHOTO
        : item.isSystem
          ? ChatMessageType.SYSTEM
          : ChatMessageType.TEXT,
      text: item.text,
      hasPhoto: Boolean(item.isPhoto),
      senderUid: `uid-${sender.id}`,
      senderName: sender.name,
      senderRole: sender.role,
      replyToId: replyMsg ? `cm-g${(item.replyToIdx || 0) + 1}` : '',
      replyToSenderName: replySender ? replySender.name : '',
      replyToText: replyMsg ? replyMsg.text.slice(0, 80) : '',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: Boolean(item.pinned),
      seenCount: Math.max(4, Math.min(48, 46 - idx)),
      createdAt: tsAgo(item.minsAgo),
    };
  });

  // Add sample pinned poll card (linked to poll-1) + pin event system message
  const demoPinnedPoll = polls.find((p) => p.id === 'poll-1') || polls[0];
  if (demoPinnedPoll) {
    generalChatMessages.push(
      {
        id: 'cm-g-poll-1',
        roomId: ChatRoomId.GENERAL,
        type: ChatMessageType.POLL,
        text: demoPinnedPoll.question,
        pollId: demoPinnedPoll.id,
        hasPhoto: false,
        senderUid: 'uid-demo-m2',
        senderName: members[1].name,
        senderRole: members[1].role,
        replyToId: '',
        replyToSenderName: '',
        replyToText: '',
        edited: false,
        deleted: false,
        deletedBy: '',
        deletedByType: ChatDeletedByType.NONE,
        pinned: true,
        seenCount: 38,
        createdAt: tsAgo(1215),
      },
      {
        id: 'cm-g-sys-pin-poll',
        roomId: ChatRoomId.GENERAL,
        type: ChatMessageType.SYSTEM,
        text: `${members[0].name} একটি পোল পিন করেছেন`,
        hasPhoto: false,
        senderUid: 'uid-demo-m1',
        senderName: members[0].name,
        senderRole: members[0].role,
        replyToId: '',
        replyToSenderName: '',
        replyToText: '',
        edited: false,
        deleted: false,
        deletedBy: '',
        deletedByType: ChatDeletedByType.NONE,
        pinned: false,
        seenCount: 36,
        createdAt: tsAgo(1212),
      },
    );
    generalChatMessages.sort(
      (a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0),
    );
  }

  const committeeLines: Array<{
    mIdx: number;
    text: string;
    minsAgo: number;
    pinned?: boolean;
    replyToIdx?: number;
  }> = [
    { mIdx: 0, text: 'কার্যনির্বাহী কমিটির সবাইকে স্বাগতম! এই মাসের অডিট এবং শীতবস্ত্র বাজেট এখানে চূড়ান্ত করব।', minsAgo: 3800, pinned: true },
    { mIdx: 2, text: 'শীতবস্ত্র বিতরণের ৭,৫০০ টাকার ভাউচার অনুমোদনের জন্য জমা দিয়েছি। অনুগ্রহ করে রিভিউ করুন।', minsAgo: 3500 },
    { mIdx: 1, text: 'ভাউচার ও ৩০ পরিবারের তালিকা যাচাই করেছি — সব সঠিক আছে।', minsAgo: 3420, replyToIdx: 1 },
    { mIdx: 0, text: 'অনুমোদন দেওয়া হয়েছে, ক্যাশিয়ার সাহেব পেমেন্ট রিলিজ করতে পারেন।', minsAgo: 3360, replyToIdx: 1 },
    { mIdx: 4, text: 'চিকিৎসা সহায়তা কেস #২-এর জন্য ২৫,০০০ টাকার লক্ষ্য থেকে ইতিমধ্যে ১৮,০০০ টাকা সংগৃহীত হয়েছে।', minsAgo: 2900 },
    { mIdx: 5, text: 'বাকি ৭,০০০ টাকা জরুরি তহবিল থেকে সমন্বয় করার প্রস্তাব দিচ্ছি।', minsAgo: 2840, replyToIdx: 4 },
    { mIdx: 2, text: 'জরুরি তহবিলে পর্যাপ্ত ব্যালেন্স আছে। সভাপতি অনুমোদন দিলে সমন্বয় করে দেব।', minsAgo: 2790 },
    { mIdx: 3, text: 'আন্তঃওয়ার্ড ফুটবল কাপের সেমিফাইনাল ও ফাইনাল ট্রফি এবং মেডেলের কোটেশন পেয়েছি — ৩,২০০ টাকা।', minsAgo: 2400 },
    { mIdx: 0, text: 'অনুমোদিত। খেলার তহবিল থেকে পরিশোধ করা হবে।', minsAgo: 2350, replyToIdx: 7 },
    { mIdx: 1, text: '৩ জন নতুন সদস্যের আবেদন অপেক্ষমাণ আছে, মোবাইল নম্বরে কথা বলে ভেরিফিকেশন করেছি।', minsAgo: 2050 },
    { mIdx: 12, text: 'দুটি আবেদন মিরপুর এলাকার, সব তথ্য সঠিক। অনুমোদন করা যায়।', minsAgo: 1990, replyToIdx: 9 },
    { mIdx: 13, text: 'নোটিশ ও সভার মিনিটস পিডিএফ আকারে ভল্টে আপলোড করা হয়েছে।', minsAgo: 1750 },
    { mIdx: 10, text: 'মাইক ও সাউন্ড সিস্টেমের ব্যাটারি পরিবর্তন দরকার, ইনভেন্টরি মেরামত তালিকায় যোগ করেছি।', minsAgo: 1520 },
    { mIdx: 2, text: 'আগামী রবিবারের মধ্যে ৪ জন স্পন্সরের কাছ থেকে বকেয়া প্রতিশ্রুতি অর্থ আদায় হবে ইনশাআল্লাহ।', minsAgo: 1310 },
    { mIdx: 4, text: 'ত্রাণ ড্রাইভ-১ এর সকল উপকারভোগী তালিকা ও রসিদ মিলানো সম্পন্ন।', minsAgo: 1120 },
    { mIdx: 5, text: 'আগামী নির্বাচনে ভোটের স্বচ্ছতা নিশ্চিত করতে ভোটার তালিকা ফ্রিজ করে চেক করেছি — ৬২ জন সক্রিয় ভোটার।', minsAgo: 920 },
    { mIdx: 1, text: 'অভিযোগ বাক্সে আসা ২টি অভিযোগের সমাধান করে উত্তর পাঠানো হয়েছে।', minsAgo: 740 },
    { mIdx: 3, text: 'ক্রিকেট সরঞ্জামের জন্য নতুন ২ ডজন টেনিস বল ক্রয় তালিকা (Buy List) তে যুক্ত করেছি।', minsAgo: 560 },
    { mIdx: 2, text: 'খেলার তহবিলের ব্যালেন্স চেক করে আগামীকাল কিনে দেওয়া যাবে।', minsAgo: 490, replyToIdx: 17 },
    { mIdx: 4, text: 'ব্লাড ব্যাংক আপডেট: এখন মোট ২৪ জন সক্রিয় রক্তদাতা প্রস্তুত আছেন।', minsAgo: 350 },
    { mIdx: 0, text: 'মাসিক রিপোর্ট ফিডে প্রকাশ করা হয়েছে যাতে সকল সদস্য হিসাবের স্বচ্ছতা দেখতে পারেন।', minsAgo: 240 },
    { mIdx: 1, text: 'জন্মদিনের শুভেচ্ছা লগে আজকের ও এই সপ্তাহের সদস্যদের বার্তা পাঠানোর রিমাইন্ডার সেট আছে।', minsAgo: 150 },
    { mIdx: 2, text: 'ডিসেম্বর মাসের সমন্বয় শীট প্রস্তুত, শুক্রবারের সভায় উপস্থাপন করব।', minsAgo: 80 },
    { mIdx: 0, text: 'অসাধারণ টিমওয়ার্ক! সবাই বিকেল ৪টার আগে উপস্থিত থাকবেন।', minsAgo: 25 },
  ];

  const committeeChatMessages: ChatMessageRecord[] = committeeLines.map((item, idx) => {
    const sender = members[item.mIdx % members.length];
    const replyMsg =
      typeof item.replyToIdx === 'number' ? committeeLines[item.replyToIdx] : undefined;
    const replySender =
      typeof item.replyToIdx === 'number'
        ? members[committeeLines[item.replyToIdx].mIdx % members.length]
        : undefined;
    const id = `cm-c${idx + 1}`;
    return {
      id,
      roomId: ChatRoomId.COMMITTEE,
      type: ChatMessageType.TEXT,
      text: item.text,
      hasPhoto: false,
      senderUid: `uid-${sender.id}`,
      senderName: sender.name,
      senderRole: sender.role,
      replyToId: replyMsg ? `cm-c${(item.replyToIdx || 0) + 1}` : '',
      replyToSenderName: replySender ? replySender.name : '',
      replyToText: replyMsg ? replyMsg.text.slice(0, 80) : '',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: ChatDeletedByType.NONE,
      pinned: Boolean(item.pinned),
      seenCount: Math.max(3, Math.min(11, 11 - Math.floor(idx / 2.2))),
      createdAt: tsAgo(item.minsAgo),
    };
  });

  const chatPhotoMap: Record<string, string> = {
    'cm-g4': socialServiceImg,
  };

  const buildChatSeenDetailsForMessage = (
    msg: ChatMessageRecord,
    isCommitteeRoom: boolean,
  ): { seen: ChatSeenDisplayItem[]; unseen: ChatSeenDisplayItem[] } => {
    const pool = isCommitteeRoom
      ? members.slice(0, 11)
      : members.filter((m) => m.status === MemberStatus.ACTIVE);
    const others = pool.filter((m) => `uid-${m.id}` !== msg.senderUid);
    const targetSeenCount = Math.min(others.length, Math.max(3, msg.seenCount || 8));
    const seen: ChatSeenDisplayItem[] = others.slice(0, targetSeenCount).map((m, idx) => ({
      key: `uid-${m.id}`,
      uid: `uid-${m.id}`,
      memberId: m.id,
      name: m.name,
      role: m.role,
      seenAt: tsAgo(Math.max(1, 30 - idx)),
    }));
    const unseen: ChatSeenDisplayItem[] = others.slice(targetSeenCount).map((m) => ({
      key: `uid-${m.id}`,
      uid: `uid-${m.id}`,
      memberId: m.id,
      name: m.name,
      role: m.role,
    }));
    return { seen, unseen };
  };

  // =========================================================================
  // 2. SEEDED FEED LIKES & COMMENTS
  // =========================================================================
  const feedLikedPostIds = ['fp-1', 'fp-2', 'fp-4', 'fp-6', 'fp-9', 'fp-12'];
  const feedCommentsByPost: Record<string, ClubPostComment[]> = {
    'fp-1': [
      { id: 'fpc-1', postId: 'fp-1', clubId, authorUid: 'uid-demo-m1', authorName: members[0].name, authorRole: members[0].role, text: 'দারুণ উদ্যোগ! সকল স্বেচ্ছাসেবককে অসংখ্য ধন্যবাদ।', archived: false, createdAt: tsAgo(110) },
      { id: 'fpc-2', postId: 'fp-1', clubId, authorUid: 'uid-demo-m7', authorName: members[6].name, authorRole: members[6].role, text: 'প্যাকেজিংয়ের সময় আমিও মাঠে থাকব ইনশাআল্লাহ।', archived: false, createdAt: tsAgo(85) },
      { id: 'fpc-3', postId: 'fp-1', clubId, authorUid: 'uid-demo-m3', authorName: members[2].name, authorRole: members[2].role, text: 'সকল অনুদানের রসিদ ও হিসাব তহবিলে যুক্ত করা হয়েছে।', archived: false, createdAt: tsAgo(50) },
    ],
    'fp-2': [
      { id: 'fpc-4', postId: 'fp-2', clubId, authorUid: 'uid-demo-m6', authorName: members[5].name, authorRole: members[5].role, text: 'চ্যাম্পিয়ন হওয়ার জন্য সর্বোচ্চ প্রস্তুতি নিতে হবে!', archived: false, createdAt: tsAgo(980) },
      { id: 'fpc-5', postId: 'fp-2', clubId, authorUid: 'uid-demo-m11', authorName: members[10].name, authorRole: members[10].role, text: 'বিকেল ৩:৩০টায় সবাই অনুশীলনে আসুন।', archived: false, createdAt: tsAgo(820) },
    ],
    'fp-3': [
      { id: 'fpc-6', postId: 'fp-3', clubId, authorUid: 'uid-demo-m2', authorName: members[1].name, authorRole: members[1].role, text: 'প্রতি মাসের এমন স্বচ্ছ রিপোর্ট ক্লাবের প্রতি সবার আস্থা বাড়ায়।', archived: false, createdAt: tsAgo(2400) },
    ],
    'fp-4': [
      { id: 'fpc-7', postId: 'fp-4', clubId, authorUid: 'uid-demo-m8', authorName: members[7].name, authorRole: members[7].role, text: 'গত ম্যাচের জয় দারুণ ছিল! ফাইনালের অপেক্ষায় আছি।', archived: false, createdAt: tsAgo(3200) },
      { id: 'fpc-8', postId: 'fp-4', clubId, authorUid: 'uid-demo-m4', authorName: members[3].name, authorRole: members[3].role, text: 'সেমিফাইনালের সময়সূচি টুর্নামেন্ট ট্যাবে দেখে নিতে পারেন।', archived: false, createdAt: tsAgo(3050) },
    ],
    'fp-5': [
      { id: 'fpc-9', postId: 'fp-5', clubId, authorUid: 'uid-demo-m5', authorName: members[4].name, authorRole: members[4].role, text: 'চিকিৎসা সহায়তা ক্যাম্পেইনে সবার আন্তরিক সাড়ার জন্য কৃতজ্ঞতা।', archived: false, createdAt: tsAgo(4600) },
    ],
    'fp-7': [
      { id: 'fpc-10', postId: 'fp-7', clubId, authorUid: 'uid-demo-m12', authorName: members[11].name, authorRole: members[11].role, text: 'রক্তের গ্রুপ নির্ণয় ক্যাম্পে ৮৫ জনের বেশি উপকৃত হয়েছেন।', archived: false, createdAt: tsAgo(9800) },
    ],
  };

  // =========================================================================
  // 3. CUSTOM ATTENDANCE RECORDS (Practice & Event Sessions, ~130 records)
  // =========================================================================
  const attendanceRecords: DemoAttendanceRecord[] = [];
  const sessions = [
    { key: `practice_${isoOffsetDays(-2)}`, type: 'practice' as const, label: 'সাপ্তাহিক ফুটবল অনুশীলন সেশন', date: isoOffsetDays(-2), count: 28 },
    { key: `practice_${isoOffsetDays(-9)}`, type: 'practice' as const, label: 'কমিটি ও স্বেচ্ছাসেবক সমন্বয় হাজিরা', date: isoOffsetDays(-9), count: 26 },
    { key: 'event_ev-3', type: 'event' as const, label: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ক্যাম্প', date: isoOffsetDays(-14), count: 32 },
    { key: `practice_${clampMonthDay(prevMonth1, 18)}`, type: 'practice' as const, label: 'মাসিক ক্রীড়া ও ফিটনেস অনুশীলন', date: clampMonthDay(prevMonth1, 18), count: 24 },
    { key: 'event_ev-4', type: 'event' as const, label: 'শারদীয় প্রীতি ক্রীড়া উৎসব', date: clampMonthDay(prevMonth1, 8), count: 24 },
  ];
  sessions.forEach((sess, sIdx) => {
    for (let i = 0; i < sess.count; i++) {
      const m = members[i % members.length];
      const isPresent = (i + sIdx) % 5 !== 0;
      attendanceRecords.push({
        id: `att-${sess.key}-${m.id}`,
        clubId,
        sessionKey: sess.key,
        sessionType: sess.type,
        sessionLabel: sess.label,
        date: sess.date,
        memberId: m.id,
        memberName: m.name,
        memberNumber: m.memberNumber,
        status: isPresent ? 'present' : 'absent',
        via: i % 2 === 0 ? 'qr' : 'manual',
        markedByUid: 'uid-demo-m2',
        markedByName: members[1].name,
      });
    }
  });

  // =========================================================================
  // 4. TOURNAMENTS (2 Full Tournaments: Ongoing League+KO Football & Completed Cricket)
  // =========================================================================
  const tournaments: TournamentRecord[] = [
    {
      id: 'tourn-1',
      name: 'বিজয় দিবস আন্তঃওয়ার্ড ফুটবল কাপ',
      sport: 'ফুটবল',
      format: TournamentFormat.LEAGUE_KNOCKOUT,
      startDate: isoOffsetDays(-20),
      venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      entryFee: 2000,
      fundId: 'sports',
      prizeText: 'চ্যাম্পিয়ন: ২৫,০০০ টাকা + ট্রফি | রানার্সআপ: ১২,০০০ টাকা',
      status: TournamentStatus.ONGOING,
      cancelReason: '',
      pointsWin: 3,
      pointsDraw: 1,
      pointsLoss: 0,
      qualifyCount: 4,
      doubleRound: false,
      linkedNoticeId: 'not-5',
      awards: { ...EMPTY_TOURNAMENT_AWARDS },
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(32000),
    },
    {
      id: 'tourn-2',
      name: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপ',
      sport: 'ক্রিকেট',
      format: TournamentFormat.KNOCKOUT,
      startDate: clampMonthDay(prevMonth2, 5),
      venue: 'মডেল স্কুল ক্রিকেট মাঠ',
      entryFee: 1500,
      fundId: 'sports',
      prizeText: 'চ্যাম্পিয়ন: ১৫,০০০ টাকা + ট্রফি',
      status: TournamentStatus.COMPLETED,
      cancelReason: '',
      pointsWin: 2,
      pointsDraw: 1,
      pointsLoss: 0,
      qualifyCount: 4,
      doubleRound: false,
      linkedNoticeId: '',
      awards: {
        championTeamId: 'tte-c1',
        championName: 'ডেমো ক্রিকেট একাদশ',
        runnerUpTeamId: 'tte-c2',
        runnerUpName: 'মিরপুর রাইডার্স',
        bestPlayerName: 'আরিফুল হক',
        bestPlayerNote: '২৪৫ রান ও ৭ উইকেট',
        topRunsName: 'আরিফুল হক',
        topRunsValue: '২৪৫ রান',
        topWicketsName: 'রাকিবুল হাসান',
        topWicketsValue: '৯ উইকেট',
        topGoalsName: '',
        topGoalsValue: '',
        finalizedAtMs: Date.now() - 40 * 86_400_000,
      },
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(95000),
    },
  ];

  const tournamentTeamEntries: TournamentTeamEntryRecord[] = [
    // Football Tournament 1 (6 teams)
    { id: 'tte-f1', tournamentId: 'tourn-1', teamKind: 'club', clubTeamId: 'tm-1', name: 'ডেমো একাদশ সবুজ', color: '#059669', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(31000) },
    { id: 'tte-f2', tournamentId: 'tourn-1', teamKind: 'club', clubTeamId: 'tm-3', name: 'ডেমো ইয়ুথ একাদশ', color: '#0284C7', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(31000) },
    { id: 'tte-f3', tournamentId: 'tourn-1', teamKind: 'outside', clubTeamId: '', name: 'সূর্যমুখী স্পোর্টিং', color: '#EA580C', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(31000) },
    { id: 'tte-f4', tournamentId: 'tourn-1', teamKind: 'outside', clubTeamId: '', name: 'প্রগতি যুব সংঘ', color: '#7C3AED', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(31000) },
    { id: 'tte-f5', tournamentId: 'tourn-1', teamKind: 'outside', clubTeamId: '', name: 'উদয়ন ফুটবল ক্লাব', color: '#DC2626', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(31000) },
    { id: 'tte-f6', tournamentId: 'tourn-1', teamKind: 'outside', clubTeamId: '', name: 'নবজাগরণ ক্রীড়া চক্র', color: '#D97706', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(31000) },

    // Cricket Tournament 2 (4 teams)
    { id: 'tte-c1', tournamentId: 'tourn-2', teamKind: 'club', clubTeamId: 'tm-2', name: 'ডেমো ক্রিকেট একাদশ', color: '#EA580C', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(94000) },
    { id: 'tte-c2', tournamentId: 'tourn-2', teamKind: 'outside', clubTeamId: '', name: 'মিরপুর রাইডার্স', color: '#2563EB', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(94000) },
    { id: 'tte-c3', tournamentId: 'tourn-2', teamKind: 'outside', clubTeamId: '', name: 'উত্তরা ওয়ারিয়র্স', color: '#059669', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(94000) },
    { id: 'tte-c4', tournamentId: 'tourn-2', teamKind: 'outside', clubTeamId: '', name: 'ধানমন্ডি টাইটানস', color: '#7C3AED', removed: false, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(94000) },
  ];

  const tournamentTeamSecretsMap: Record<string, TournamentTeamSecretRecord> = {
    'tte-f3': { entryId: 'tte-f3', tournamentId: 'tourn-1', captainName: 'জহির রায়হান', captainMobile: '01722000101', updatedBy: 'uid-demo-m4' },
    'tte-f4': { entryId: 'tte-f4', tournamentId: 'tourn-1', captainName: 'মোস্তফা কামাল', captainMobile: '01722000102', updatedBy: 'uid-demo-m4' },
    'tte-f5': { entryId: 'tte-f5', tournamentId: 'tourn-1', captainName: 'সাজ্জাদ হোসেন', captainMobile: '01722000103', updatedBy: 'uid-demo-m4' },
    'tte-f6': { entryId: 'tte-f6', tournamentId: 'tourn-1', captainName: 'রাফি আহমেদ', captainMobile: '01722000104', updatedBy: 'uid-demo-m4' },
    'tte-c2': { entryId: 'tte-c2', tournamentId: 'tourn-2', captainName: 'তানজিল হক', captainMobile: '01722000105', updatedBy: 'uid-demo-m4' },
  };

  // Football 6-team round robin completed fixtures (10 completed league matches + semis & final upcoming!)
  const fbPairs: Array<[number, number, string, string, 'home_win' | 'away_win' | 'draw', number]> = [
    [0, 2, '3', '1', 'home_win', -18],
    [1, 3, '2', '2', 'draw', -17],
    [4, 5, '1', '0', 'home_win', -16],
    [0, 3, '2', '0', 'home_win', -14],
    [2, 4, '3', '2', 'home_win', -13],
    [1, 5, '4', '1', 'home_win', -12],
    [0, 4, '1', '1', 'draw', -10],
    [2, 1, '1', '2', 'away_win', -9],
    [3, 5, '2', '1', 'home_win', -7],
    [0, 1, '3', '2', 'home_win', -5],
  ];

  const fbTeams = tournamentTeamEntries.slice(0, 6);
  const footballScorers = [
    { id: 'pl-1', name: 'মাহমুদুল হাসান' },
    { id: 'pl-2', name: 'সাকিবুল আলম' },
    { id: 'pl-5', name: 'রাকিবুল হাসান' },
    { id: 'pl-6', name: 'তৌহিদুল ইসলাম' },
    { id: 'pl-7', name: 'ফাহিম মুনতাসির' },
  ];

  const fbLeagueFixtures: TournamentFixtureRecord[] = fbPairs.map(([hi, ai, hs, as, out, off], idx) => {
    const h = fbTeams[hi];
    const a = fbTeams[ai];
    const dIso = isoOffsetDays(off);
    const sc = footballScorers[idx % footballScorers.length];
    return {
      id: `tf-fb-l${idx + 1}`,
      tournamentId: 'tourn-1',
      sport: 'ফুটবল',
      stage: 'league',
      roundNumber: Math.floor(idx / 3) + 1,
      matchOrder: idx + 1,
      homeEntryId: h.id,
      homeTeamName: h.name,
      homeTeamKind: h.teamKind,
      homeClubTeamId: h.clubTeamId,
      awayEntryId: a.id,
      awayTeamName: a.name,
      awayTeamKind: a.teamKind,
      awayClubTeamId: a.clubTeamId,
      dateTime: `${dIso}T15:30`,
      date: dIso,
      venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      status: 'completed',
      statusReason: '',
      walkover: false,
      walkoverWinnerEntryId: '',
      linkedMatchId: '',
      resultSaved: true,
      result: {
        homeScore: hs,
        awayScore: as,
        outcome: out,
        tieBreakWinnerEntryId: '',
        tieBreakNote: '',
        winMarginNote: out === 'draw' ? 'পয়েন্ট ভাগাভাগি' : 'দারুণ প্রতিদ্বন্দ্বিতাপূর্ণ জয়',
        manOfTheMatchPlayerId: sc.id,
        manOfTheMatchName: sc.name,
        topPerformerText: `${sc.name} — ২ গোল`,
        summary: `${h.name} ${hs}-${as} ${a.name}`,
        playerStats: [
          { playerId: sc.id, memberName: sc.name, teamEntryId: h.id, runs: null, wickets: null, goals: Number(hs) || 1 },
        ],
        enteredBy: 'uid-demo-m4',
        enteredByName: members[3].name,
        enteredAtMs: Date.now() + off * 86_400_000,
        corrections: [],
      },
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(30000 - idx * 500),
    };
  });

  const fbKnockoutFixtures: TournamentFixtureRecord[] = [
    {
      id: 'tf-fb-sf1',
      tournamentId: 'tourn-1',
      sport: 'ফুটবল',
      stage: 'semi_1',
      roundNumber: 4,
      matchOrder: 11,
      homeEntryId: fbTeams[0].id,
      homeTeamName: fbTeams[0].name,
      homeTeamKind: fbTeams[0].teamKind,
      homeClubTeamId: fbTeams[0].clubTeamId,
      awayEntryId: fbTeams[2].id,
      awayTeamName: fbTeams[2].name,
      awayTeamKind: fbTeams[2].teamKind,
      awayClubTeamId: fbTeams[2].clubTeamId,
      dateTime: `${isoOffsetDays(3)}T15:30`,
      date: isoOffsetDays(3),
      venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      status: 'upcoming',
      statusReason: '',
      walkover: false,
      walkoverWinnerEntryId: '',
      linkedMatchId: '',
      resultSaved: false,
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(2000),
    },
    {
      id: 'tf-fb-sf2',
      tournamentId: 'tourn-1',
      sport: 'ফুটবল',
      stage: 'semi_2',
      roundNumber: 4,
      matchOrder: 12,
      homeEntryId: fbTeams[1].id,
      homeTeamName: fbTeams[1].name,
      homeTeamKind: fbTeams[1].teamKind,
      homeClubTeamId: fbTeams[1].clubTeamId,
      awayEntryId: fbTeams[3].id,
      awayTeamName: fbTeams[3].name,
      awayTeamKind: fbTeams[3].teamKind,
      awayClubTeamId: fbTeams[3].clubTeamId,
      dateTime: `${isoOffsetDays(4)}T15:30`,
      date: isoOffsetDays(4),
      venue: 'কেন্দ্রীয় স্টেডিয়াম মাঠ',
      status: 'upcoming',
      statusReason: '',
      walkover: false,
      walkoverWinnerEntryId: '',
      linkedMatchId: '',
      resultSaved: false,
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(2000),
    },
  ];

  const crFixtures: TournamentFixtureRecord[] = [
    {
      id: 'tf-cr-sf1',
      tournamentId: 'tourn-2',
      sport: 'ক্রিকেট',
      stage: 'semi_1',
      roundNumber: 1,
      matchOrder: 1,
      homeEntryId: 'tte-c1',
      homeTeamName: 'ডেমো ক্রিকেট একাদশ',
      homeTeamKind: 'club',
      homeClubTeamId: 'tm-2',
      awayEntryId: 'tte-c3',
      awayTeamName: 'উত্তরা ওয়ারিয়র্স',
      awayTeamKind: 'outside',
      awayClubTeamId: '',
      dateTime: `${clampMonthDay(prevMonth2, 8)}T09:00`,
      date: clampMonthDay(prevMonth2, 8),
      venue: 'মডেল স্কুল ক্রিকেট মাঠ',
      status: 'completed',
      statusReason: '',
      walkover: false,
      walkoverWinnerEntryId: '',
      linkedMatchId: '',
      resultSaved: true,
      result: {
        homeScore: '178/5',
        awayScore: '152/8',
        outcome: 'home_win',
        tieBreakWinnerEntryId: '',
        tieBreakNote: '',
        winMarginNote: '২৬ রানে জয়',
        manOfTheMatchPlayerId: 'pl-3',
        manOfTheMatchName: 'আরিফুল হক',
        topPerformerText: 'আরিফুল হক — ৭৮ রান ও ২ উইকেট',
        summary: 'ব্যাট ও বলে দুর্দান্ত পারফরম্যান্সে ফাইনালে উঠেছে ডেমো একাদশ।',
        playerStats: [
          { playerId: 'pl-3', memberName: 'আরিফুল হক', teamEntryId: 'tte-c1', runs: 78, wickets: 2, goals: null },
          { playerId: 'pl-4', memberName: 'রাকিবুল হাসান', teamEntryId: 'tte-c1', runs: 14, wickets: 3, goals: null },
        ],
        enteredBy: 'uid-demo-m4',
        enteredByName: members[3].name,
        enteredAtMs: Date.now() - 52 * 86_400_000,
        corrections: [],
      },
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(85000),
    },
    {
      id: 'tf-cr-sf2',
      tournamentId: 'tourn-2',
      sport: 'ক্রিকেট',
      stage: 'semi_2',
      roundNumber: 1,
      matchOrder: 2,
      homeEntryId: 'tte-c2',
      homeTeamName: 'মিরপুর রাইডার্স',
      homeTeamKind: 'outside',
      homeClubTeamId: '',
      awayEntryId: 'tte-c4',
      awayTeamName: 'ধানমন্ডি টাইটানস',
      awayTeamKind: 'outside',
      awayClubTeamId: '',
      dateTime: `${clampMonthDay(prevMonth2, 10)}T09:00`,
      date: clampMonthDay(prevMonth2, 10),
      venue: 'মডেল স্কুল ক্রিকেট মাঠ',
      status: 'completed',
      statusReason: '',
      walkover: false,
      walkoverWinnerEntryId: '',
      linkedMatchId: '',
      resultSaved: true,
      result: {
        homeScore: '164/4',
        awayScore: '159/9',
        outcome: 'home_win',
        tieBreakWinnerEntryId: '',
        tieBreakNote: '',
        winMarginNote: '৫ রানে জয়',
        manOfTheMatchPlayerId: 'ext-1',
        manOfTheMatchName: 'তানজিল হক',
        topPerformerText: 'তানজিল হক — ৬২ রান',
        summary: 'রোমাঞ্চকর শেষ ওভারে মিরপুর রাইডার্সের জয়।',
        playerStats: [],
        enteredBy: 'uid-demo-m4',
        enteredByName: members[3].name,
        enteredAtMs: Date.now() - 50 * 86_400_000,
        corrections: [],
      },
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(83000),
    },
    {
      id: 'tf-cr-fin',
      tournamentId: 'tourn-2',
      sport: 'ক্রিকেট',
      stage: 'final',
      roundNumber: 2,
      matchOrder: 3,
      homeEntryId: 'tte-c1',
      homeTeamName: 'ডেমো ক্রিকেট একাদশ',
      homeTeamKind: 'club',
      homeClubTeamId: 'tm-2',
      awayEntryId: 'tte-c2',
      awayTeamName: 'মিরপুর রাইডার্স',
      awayTeamKind: 'outside',
      awayClubTeamId: '',
      dateTime: `${clampMonthDay(prevMonth2, 18)}T14:00`,
      date: clampMonthDay(prevMonth2, 18),
      venue: 'মডেল স্কুল ক্রিকেট মাঠ',
      status: 'completed',
      statusReason: '',
      walkover: false,
      walkoverWinnerEntryId: '',
      linkedMatchId: '',
      resultSaved: true,
      result: {
        homeScore: '189/6',
        awayScore: '168/8',
        outcome: 'home_win',
        tieBreakWinnerEntryId: '',
        tieBreakNote: '',
        winMarginNote: '২১ রানে চ্যাম্পিয়ন',
        manOfTheMatchPlayerId: 'pl-3',
        manOfTheMatchName: 'আরিফুল হক',
        topPerformerText: 'আরিফুল হক — ৯১* রান · রাকিবুল হাসান ৪/২৪',
        summary: 'ফাইনালে দাপুটে জয়ে চ্যাম্পিয়ন ট্রফি জিতেছে ডেমো ক্রিকেট একাদশ!',
        playerStats: [
          { playerId: 'pl-3', memberName: 'আরিফুল হক', teamEntryId: 'tte-c1', runs: 91, wickets: 2, goals: null },
          { playerId: 'pl-4', memberName: 'রাকিবুল হাসান', teamEntryId: 'tte-c1', runs: 22, wickets: 4, goals: null },
        ],
        enteredBy: 'uid-demo-m4',
        enteredByName: members[3].name,
        enteredAtMs: Date.now() - 42 * 86_400_000,
        corrections: [],
      },
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(78000),
    },
  ];

  const tournamentFixtures = [...fbLeagueFixtures, ...fbKnockoutFixtures, ...crFixtures];

  // =========================================================================
  // 5. INVENTORY (26 items + 14 issues + 8 purchases + 5 repairs + 7 buy list)
  // =========================================================================
  const rawInvSpecs: Array<{
    name: string;
    cat: string;
    tot: number;
    good: number;
    rep: number;
    dmg: number;
    min: number;
    loc: string;
  }> = [
    { name: 'ম্যাচ ফুটবল (সাইজ ৫ ফিফা কোয়ালিটি)', cat: 'ফুটবল', tot: 10, good: 8, rep: 2, dmg: 0, min: 3, loc: 'ক্লাব আলমারি' },
    { name: 'অনুশীলন ফুটবল (রাবার ও প্যানেল)', cat: 'ফুটবল', tot: 12, good: 10, rep: 1, dmg: 1, min: 4, loc: 'স্টোর রুম' },
    { name: 'হোম টিম জার্সি সেট (সবুজ)', cat: 'জার্সি/পোশাক', tot: 22, good: 20, rep: 1, dmg: 1, min: 15, loc: 'লকার নং ১' },
    { name: 'অ্যাওয়ে টিম জার্সি সেট (নীল)', cat: 'জার্সি/পোশাক', tot: 18, good: 17, rep: 1, dmg: 0, min: 12, loc: 'লকার নং ২' },
    { name: 'গোলকিপার গ্লাভস', cat: 'ফুটবল', tot: 4, good: 2, rep: 1, dmg: 1, min: 3, loc: 'ক্লাব আলমারি' },
    { name: 'প্রশিক্ষণ কোন (Training Cones)', cat: 'ফুটবল', tot: 30, good: 28, rep: 0, dmg: 2, min: 15, loc: 'স্টোর রুম' },
    { name: 'গোলপোস্ট নেট (জোড়া)', cat: 'ফুটবল', tot: 2, good: 2, rep: 0, dmg: 0, min: 1, loc: 'মাঠ স্টোর' },
    { name: 'ইংলিশ উইলো ক্রিকেট ব্যাট', cat: 'ক্রিকেট', tot: 5, good: 4, rep: 1, dmg: 0, min: 2, loc: 'ক্রিকেট ব্যাগ ১' },
    { name: 'টেনিস টেপ বল (বক্স - ১২টি)', cat: 'ক্রিকেট', tot: 3, good: 1, rep: 0, dmg: 2, min: 3, loc: 'ক্লাব আলমারি' },
    { name: 'ক্রিকেট স্টাম্প ও বেল সেট', cat: 'ক্রিকেট', tot: 6, good: 5, rep: 1, dmg: 0, min: 2, loc: 'ক্রিকেট ব্যাগ ১' },
    { name: 'ব্যাটিং প্যাড ও গ্লাভস সেট', cat: 'ক্রিকেট', tot: 6, good: 5, rep: 1, dmg: 0, min: 2, loc: 'ক্রিকেট ব্যাগ ২' },
    { name: 'ব্যাডমিন্টন র‍্যাকেট (কার্বন)', cat: 'ব্যাডমিন্টন', tot: 8, good: 7, rep: 1, dmg: 0, min: 4, loc: 'ক্লাব আলমারি' },
    { name: 'পালকের শাটলকক টিউব', cat: 'ব্যাডমিন্টন', tot: 4, good: 2, rep: 0, dmg: 2, min: 4, loc: 'ক্লাব আলমারি' },
    { name: 'ক্যারাম বোর্ড ও গুটি সেট', cat: 'ইনডোর গেমস', tot: 3, good: 3, rep: 0, dmg: 0, min: 1, loc: 'বিনোদন কক্ষ' },
    { name: 'দাবা সেট (কাঠের প্রো)', cat: 'ইনডোর গেমস', tot: 5, good: 5, rep: 0, dmg: 0, min: 2, loc: 'বিনোদন কক্ষ' },
    { name: 'ওয়্যারলেস মাইক ও সাউন্ড বক্স', cat: 'সাউন্ড সিস্টেম', tot: 2, good: 1, rep: 1, dmg: 0, min: 1, loc: 'অফিস কক্ষ' },
    { name: 'হ্যান্ড মেগাফোন (মাইক)', cat: 'সাউন্ড সিস্টেম', tot: 3, good: 3, rep: 0, dmg: 0, min: 1, loc: 'অফিস কক্ষ' },
    { name: 'সাদা প্লাস্টিক চেয়ার', cat: 'চেয়ার/টেবিল', tot: 40, good: 37, rep: 2, dmg: 1, min: 20, loc: 'হলরুম' },
    { name: 'ফোল্ডিং অফিস টেবিল', cat: 'চেয়ার/টেবিল', tot: 6, good: 6, rep: 0, dmg: 0, min: 2, loc: 'হলরুম' },
    { name: 'ইভেন্ট শামিয়ানা ও ত্রিপল সেট', cat: 'অন্যান্য', tot: 4, good: 4, rep: 0, dmg: 0, min: 2, loc: 'গোডাউন কক্ষ' },
    { name: 'ফার্স্ট এইড ও স্পোর্টস মেডিকেল কিট', cat: 'অন্যান্য', tot: 4, good: 2, rep: 0, dmg: 2, min: 3, loc: 'ক্লাব অফিস' },
    { name: 'পোর্টেবল এলইডি ফ্লাডলাইট (৫০W)', cat: 'অন্যান্য', tot: 4, good: 3, rep: 1, dmg: 0, min: 2, loc: 'অফিস কক্ষ' },
    { name: 'স্কোরবোর্ড ফ্লিপ চার্ট', cat: 'অন্যান্য', tot: 2, good: 2, rep: 0, dmg: 0, min: 1, loc: 'ক্লাব অফিস' },
    { name: 'ব্লাড ক্যাম্প প্রেসার ও ওজন মেশিন', cat: 'অন্যান্য', tot: 3, good: 3, rep: 0, dmg: 0, min: 1, loc: 'মেডিকেল বক্স' },
    { name: 'এক্সটেনশন মাল্টি-প্লাগ (১০ মিটার)', cat: 'সাউন্ড সিস্টেম', tot: 5, good: 4, rep: 1, dmg: 0, min: 2, loc: 'অফিস কক্ষ' },
    { name: 'অটো-এয়ার বল পাম্প ও সূঁচ', cat: 'ফুটবল', tot: 4, good: 3, rep: 0, dmg: 1, min: 1, loc: 'ক্লাব আলমারি' },
  ];

  const inventoryItems: InventoryItemRecord[] = rawInvSpecs.map((sp, i) => ({
    id: `inv-${i + 1}`,
    name: sp.name,
    category: sp.cat,
    totalQty: sp.tot,
    goodQty: sp.good,
    repairQty: sp.rep,
    damagedQty: sp.dmg,
    minStockLevel: sp.min,
    location: sp.loc,
    note:
      i === rawInvSpecs.length - 1
        ? 'ম্যাচ ও অনুশীলন ফুটবলে হাওয়া দেওয়ার জন্য, অতিরিক্ত ২টি সূঁচসহ সংরক্ষিত'
        : i % 3 === 0
          ? 'নিয়মিত টুর্নামেন্ট ও অনুষ্ঠানে ব্যবহৃত'
          : 'সদস্যদের জন্য ইস্যুযোগ্য',
    hasPhoto: false,
    archived: false,
    createdBy: i % 2 === 0 ? 'uid-demo-m4' : 'uid-demo-m2',
    createdByName: i % 2 === 0 ? members[3].name : members[1].name,
    createdAt: tsAgo(50000 - i * 400),
  }));

  const inventoryIssues: InventoryIssueRecord[] = Array.from({ length: 14 }, (_, i) => {
    const it = inventoryItems[i % 12];
    const m = members[(i + 5) % members.length];
    const isOpen = i < 7;
    const isOverdue = i < 3;
    const qtyIssued = i % 3 === 0 ? 2 : 1;
    return {
      id: `iss-${i + 1}`,
      itemId: it.id,
      itemName: it.name,
      itemCategory: it.category,
      qtyIssued,
      qtyReturnedGood: isOpen ? 0 : qtyIssued,
      qtyReturnedRepair: 0,
      qtyReturnedDamaged: 0,
      qtyLost: 0,
      qtyOpen: isOpen ? qtyIssued : 0,
      memberId: m.id,
      memberName: m.name,
      memberMobile: m.mobile,
      playerId: '',
      playerLabel: '',
      issuedDate: isoOffsetDays(isOverdue ? -12 - i : -4 - i),
      dueDate: isoOffsetDays(isOverdue ? -3 - i : isOpen ? 4 + i : -1 - i),
      purpose: i % 2 === 0 ? 'মাঠ অনুশীলন' : 'ক্লাব অনুষ্ঠান',
      matchId: '',
      matchName: '',
      status: isOpen ? 'open' : 'returned',
      events: isOpen
        ? []
        : [
            {
              date: isoOffsetDays(-1),
              goodQty: qtyIssued,
              repairQty: 0,
              damagedQty: 0,
              lostQty: 0,
              note: 'সম্পূর্ণ ভালো অবস্থায় ফেরত',
              recordedBy: 'uid-demo-m4',
              recordedByName: members[3].name,
              recordedAtMs: Date.now() - 86_400_000,
            },
          ],
      issuedBy: 'uid-demo-m4',
      issuedByName: members[3].name,
      createdAt: tsAgo(15000 - i * 700),
    };
  });

  const inventoryPurchases: InventoryPurchaseRecord[] = Array.from({ length: 8 }, (_, i) => {
    const it = inventoryItems[i];
    const qty = (i % 3) + 2;
    const unitPrice = 600 + i * 350;
    return {
      id: `pur-${i + 1}`,
      itemId: it.id,
      itemName: it.name,
      qty,
      date: clampMonthDay(i < 4 ? currentMonth : prevMonth1, 4 + i * 3),
      vendor: ['আল-আমিন স্পোর্টস', 'গুলিস্তান স্পোর্টস মার্কেট', 'নিউ সাউন্ড ওয়ার্ল্ড', 'মেডিকেল মার্ট'][i % 4],
      unitPrice,
      totalPrice: qty * unitPrice,
      isDonation: i === 6,
      paymentStatus: 'paid',
      paymentMethod: i % 2 === 0 ? 'Cash' : 'bKash',
      moneyEntryId: '',
      expenseRequestId: '',
      stockApplied: true,
      fundId: 'sports',
      note: i === 6 ? 'ক্রীড়া শুভাকাঙ্ক্ষীর উপহার' : 'নতুন সংযোজন',
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(22000 - i * 2000),
    };
  });

  const inventoryRepairs: InventoryRepairRecord[] = Array.from({ length: 5 }, (_, i) => ({
    id: `rep-${i + 1}`,
    itemId: inventoryItems[i * 3].id,
    itemName: inventoryItems[i * 3].name,
    qty: 1,
    description: i < 2 ? 'সেলাই ও ফ্রেম মেরামতের জন্য প্রেরণ' : 'মেরামত সম্পন্ন হয়ে স্টকে যুক্ত',
    cost: 450 + i * 200,
    date: isoOffsetDays(-6 - i * 5),
    vendor: ['মেরামত ঘর', 'ইলেকট্রনিক্স সার্ভিস', 'টেলারিং হাউস'][i % 3],
    paymentStatus: 'paid',
    paymentMethod: 'Cash',
    moneyEntryId: '',
    expenseRequestId: '',
    stockApplied: true,
    fundId: 'sports',
    note: 'নিয়মিত রক্ষণাবেক্ষণ ও মেরামত',
    createdBy: 'uid-demo-m4',
    createdByName: members[3].name,
    createdAt: tsAgo(14000 - i * 1800),
  }));

  const pumpItem = inventoryItems[inventoryItems.length - 1];
  if (pumpItem) {
    inventoryIssues.unshift(
      {
        id: 'iss-15',
        itemId: pumpItem.id,
        itemName: pumpItem.name,
        itemCategory: pumpItem.category,
        qtyIssued: 1,
        qtyReturnedGood: 0,
        qtyReturnedRepair: 0,
        qtyReturnedDamaged: 0,
        qtyLost: 0,
        qtyOpen: 1,
        memberId: members[6].id,
        memberName: members[6].name,
        memberMobile: members[6].mobile,
        playerId: '',
        playerLabel: '',
        issuedDate: isoOffsetDays(-9),
        dueDate: isoOffsetDays(-2),
        purpose: 'অনুশীলন মাঠের জন্য (সূঁচ ও নজলসহ)',
        matchId: '',
        matchName: '',
        status: 'open',
        events: [],
        issuedBy: 'uid-demo-m4',
        issuedByName: members[3].name,
        createdAt: tsAgo(12960),
      },
      {
        id: 'iss-16',
        itemId: pumpItem.id,
        itemName: pumpItem.name,
        itemCategory: pumpItem.category,
        qtyIssued: 1,
        qtyReturnedGood: 1,
        qtyReturnedRepair: 0,
        qtyReturnedDamaged: 0,
        qtyLost: 0,
        qtyOpen: 0,
        memberId: members[9].id,
        memberName: members[9].name,
        memberMobile: members[9].mobile,
        playerId: '',
        playerLabel: '',
        issuedDate: isoOffsetDays(-21),
        dueDate: isoOffsetDays(-16),
        purpose: 'বিজয় দিবস টুর্নামেন্ট প্রস্তুতি',
        matchId: '',
        matchName: '',
        status: 'returned',
        events: [
          {
            date: isoOffsetDays(-16),
            goodQty: 1,
            repairQty: 0,
            damagedQty: 0,
            lostQty: 0,
            note: 'অতিরিক্ত সূঁচসহ ভালো অবস্থায় ফেরত',
            recordedBy: 'uid-demo-m4',
            recordedByName: members[3].name,
            recordedAtMs: Date.now() - 16 * 86_400_000,
          },
        ],
        issuedBy: 'uid-demo-m4',
        issuedByName: members[3].name,
        createdAt: tsAgo(30240),
      },
    );

    inventoryPurchases.unshift({
      id: 'pur-9',
      itemId: pumpItem.id,
      itemName: pumpItem.name,
      qty: 4,
      date: clampMonthDay(prevMonth1, 12),
      vendor: 'আল-আমিন স্পোর্টস',
      unitPrice: 650,
      totalPrice: 2600,
      isDonation: false,
      paymentStatus: 'paid',
      paymentMethod: 'bKash',
      moneyEntryId: '',
      expenseRequestId: '',
      stockApplied: true,
      fundId: 'sports',
      note: 'অতিরিক্ত সূঁচ ও প্রেশার মিটারসহ নতুন ক্রয়',
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(43200),
    });

    inventoryRepairs.unshift({
      id: 'rep-6',
      itemId: pumpItem.id,
      itemName: pumpItem.name,
      qty: 1,
      description: 'নজল ও রাবার ওয়াশার পরিবর্তন',
      cost: 150,
      date: isoOffsetDays(-11),
      vendor: 'গুলিস্তান স্পোর্টস রিপেয়ার',
      paymentStatus: 'paid',
      paymentMethod: 'Cash',
      moneyEntryId: '',
      expenseRequestId: '',
      stockApplied: true,
      fundId: 'sports',
      note: 'মেরামত শেষে পাম্প পুনরায় সচল',
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(15840),
    });
  }

  const inventoryAdjustments: InventoryAdjustmentRecord[] = [
    ...(pumpItem
      ? [
          {
            id: 'adj-1',
            itemId: pumpItem.id,
            itemName: pumpItem.name,
            beforeTotal: 4,
            beforeGood: 4,
            beforeRepair: 0,
            beforeDamaged: 0,
            afterTotal: 4,
            afterGood: 3,
            afterRepair: 0,
            afterDamaged: 1,
            reason: '১টি পাম্পের ভালভ লিক ও সূঁচ বাঁকা হওয়ায় নষ্ট হিসেবে চিহ্নিত',
            actorUid: 'uid-demo-m1',
            actorName: members[0].name,
            createdAt: tsAgo(7200),
          },
        ]
      : []),
    {
      id: 'adj-2',
      itemId: inventoryItems[0].id,
      itemName: inventoryItems[0].name,
      beforeTotal: 10,
      beforeGood: 9,
      beforeRepair: 1,
      beforeDamaged: 0,
      afterTotal: 10,
      afterGood: 8,
      afterRepair: 2,
      afterDamaged: 0,
      reason: 'সেমিফাইনাল অনুশীলন শেষে ১টি বলের সেলাই খুলে যাওয়ায় মেরামতে স্থানান্তর',
      actorUid: 'uid-demo-m4',
      actorName: members[3].name,
      createdAt: tsAgo(9800),
    },
  ];

  const buyList: InventoryBuyListItemRecord[] = [
    { id: 'buy-1', name: 'টেনিস বল (২ বক্স - ২৪ পিস)', qty: 2, category: 'ক্রিকেট', note: 'অনুশীলনের জন্য জরুরি', status: 'pending', linkedItemId: 'inv-9', createdBy: 'uid-demo-m4', createdByName: members[3].name, boughtBy: '', boughtByName: '', createdAt: tsAgo(900) },
    { id: 'buy-2', name: 'গোলকিপার গ্লাভস (প্রো সাইজ ৯)', qty: 2, category: 'ফুটবল', note: 'সেমিফাইনাল ম্যাচের আগে', status: 'pending', linkedItemId: 'inv-5', createdBy: 'uid-demo-m4', createdByName: members[3].name, boughtBy: '', boughtByName: '', createdAt: tsAgo(1400) },
    { id: 'buy-3', name: 'ফার্স্ট এইড স্প্রে ও ব্যান্ডেজ রিফিল', qty: 3, category: 'অন্যান্য', note: 'মেডিকেল বক্স আপডেট', status: 'pending', linkedItemId: 'inv-21', createdBy: 'uid-demo-m5', createdByName: members[4].name, boughtBy: '', boughtByName: '', createdAt: tsAgo(2100) },
    { id: 'buy-4', name: 'পালকের শাটলকক (৩ টিউব)', qty: 3, category: 'ব্যাডমিন্টন', note: 'শীতকালীন টুর্নামেন্টের জন্য', status: 'pending', linkedItemId: 'inv-13', createdBy: 'uid-demo-m4', createdByName: members[3].name, boughtBy: '', boughtByName: '', createdAt: tsAgo(2800) },
    { id: 'buy-5', name: 'নতুন ফুটবল পাম্প ও মিটার', qty: 1, category: 'ফুটবল', note: 'কেনা সম্পন্ন', status: 'bought', linkedItemId: 'inv-26', createdBy: 'uid-demo-m4', createdByName: members[3].name, boughtBy: 'uid-demo-m3', boughtByName: members[2].name, boughtAt: tsAgo(4500), createdAt: tsAgo(7200) },
    { id: 'buy-6', name: 'সাদা প্লাস্টিক চেয়ার (১০টি)', qty: 10, category: 'চেয়ার/টেবিল', note: 'বার্ষিক সভার জন্য', status: 'bought', linkedItemId: 'inv-18', createdBy: 'uid-demo-m2', createdByName: members[1].name, boughtBy: 'uid-demo-m3', boughtByName: members[2].name, boughtAt: tsAgo(11000), createdAt: tsAgo(15000) },
    { id: 'buy-7', name: 'রেফারি হুইসেল ও কার্ড সেট', qty: 2, category: 'ফুটবল', note: 'টুর্নামেন্টের জন্য কেনা হয়েছে', status: 'bought', linkedItemId: 'inv-1', createdBy: 'uid-demo-m4', createdByName: members[3].name, boughtBy: 'uid-demo-m4', boughtByName: members[3].name, boughtAt: tsAgo(18000), createdAt: tsAgo(22000) },
  ];

  // =========================================================================
  // 6. GALLERY PHOTOS (18 photos using bundled images — APPROVED + PENDING + TRASH)
  // =========================================================================
  const photoUrls = [
    heroCommunityImg,
    sportsMatchImg,
    socialServiceImg,
    bannerHeroImg,
    editorialImg,
    emblemImg,
  ];
  const captions = [
    'রক্তের গ্রুপ নির্ণয় ক্যাম্পে শিক্ষার্থীদের ভিড়',
    'স্বেচ্ছাসেবক মেডিকেল টিমের সাথে গ্রুপ ছবি',
    'বিনামূল্যে রক্তচাপ ও স্বাস্থ্য পরীক্ষা',
    'ফুটবল টুর্নামেন্টের উদ্বোধনী ম্যাচের আগে একাদশ',
    'জয়সূচক গোলের পর দলের উদযাপন',
    'ম্যান অব দ্য ম্যাচ পুরস্কার প্রদান',
    'শীতবস্ত্র প্যাকেজিং ও বিতরণ প্রস্তুতি',
    'প্রবীণ ও অসহায়দের হাতে কম্বল তুলে দেওয়া',
    'স্বেচ্ছাসেবক দলের সকালবেলার ব্রিফিং',
    'বার্ষিক সাধারণ সভার আলোচনা ও পরিকল্পনা',
    'সম্মানিত অতিথি ও প্রতিষ্ঠাতা সদস্যবৃন্দ',
    'ক্রিকেট চ্যাম্পিয়নশিপের বিজয়ী ট্রফি উদযাপন',
    'ফাইনাল শেষে রানার্সআপ দলের সাথে শুভেচ্ছা',
    'ক্লাবের লোগো ও ডিজিটাল প্ল্যাটফর্ম উদ্বোধন',
    'বৃক্ষরোপণ কর্মসূচিতে চারা রোপণ',
    'পরিবেশ পরিচ্ছন্নতা অভিযানের মুহূর্ত (অনুমোদনের অপেক্ষায়)',
    'নতুন লাইব্রেরি বই সংগ্রহের ছবি (অনুমোদনের অপেক্ষায়)',
    'ডুপ্লিকেট পুরনো পরীক্ষার ছবি (ট্র্যাশে পাঠানো)',
  ];

  const albumIds = ['alb-1', 'alb-2', 'alb-3', 'alb-4', 'alb-5', 'alb-6'];
  const galleryPhotos: GalleryPhotoRecord[] = captions.map((caption, i) => {
    const status =
      i === 15 || i === 16
        ? GalleryPhotoStatus.PENDING
        : i === 17
          ? GalleryPhotoStatus.TRASH
          : GalleryPhotoStatus.APPROVED;
    const uploader = members[i % 10];
    return {
      id: `gph-${i + 1}`,
      albumId: albumIds[i % albumIds.length],
      albumVisibility: AlbumVisibility.ALL,
      caption,
      thumbDataUrl: photoUrls[i % photoUrls.length],
      status,
      uploadedBy: `uid-${uploader.id}`,
      uploadedByName: uploader.name,
      approvedBy: status === GalleryPhotoStatus.APPROVED ? 'uid-demo-m2' : '',
      approvedByName: status === GalleryPhotoStatus.APPROVED ? members[1].name : '',
      deletedBy: status === GalleryPhotoStatus.TRASH ? 'uid-demo-m2' : '',
      deletedByName: status === GalleryPhotoStatus.TRASH ? members[1].name : '',
      deletedAt: status === GalleryPhotoStatus.TRASH ? tsAgo(1200) : undefined,
      createdAt: tsAgo(20000 - i * 800),
    };
  });

  const galleryFullMap: Record<string, string> = Object.fromEntries(
    galleryPhotos.map((p) => [p.id, p.thumbDataUrl]),
  );

  // =========================================================================
  // 7. ELECTIONS & POLLS VOTER MARKS, BALLOTS & SNAPSHOTS
  // =========================================================================
  const votingElec = elections[0];
  const publishedElec = elections[1];
  const elec1Voters = members.slice(1, 29); // demo-m1 hasn't voted in elec-1 so president can also view voting UI cleanly, 28 others voted!
  const electionVoterMarks: ElectionVoterMark[] = [
    ...elec1Voters.map((m, i) => ({
      id: `${votingElec.id}_uid-${m.id}`,
      electionId: votingElec.id,
      uid: `uid-${m.id}`,
      submittedAt: tsAgo(500 - i * 10),
    })),
    ...(publishedElec
      ? members.slice(0, 44).map((m, i) => ({
          id: `${publishedElec.id}_uid-${m.id}`,
          electionId: publishedElec.id,
          uid: `uid-${m.id}`,
          submittedAt: tsAgo(120000 - i * 100),
        }))
      : []),
  ];

  const electionSnapshotsById: Record<string, ElectionVoterSnapshot> = {
    [votingElec.id]: {
      electionId: votingElec.id,
      voterUids: members.slice(0, 62).map((m) => `uid-${m.id}`),
      voterCount: 62,
      unaccountedMemberCount: 0,
      frozenBy: 'uid-demo-m1',
      frozenByName: members[0].name,
      frozenAt: tsAgo(3000),
    },
  };
  if (publishedElec) {
    electionSnapshotsById[publishedElec.id] = {
      electionId: publishedElec.id,
      voterUids: members.slice(0, 50).map((m) => `uid-${m.id}`),
      voterCount: 50,
      unaccountedMemberCount: 0,
      frozenBy: 'uid-demo-m1',
      frozenByName: members[0].name,
      frozenAt: tsAgo(125000),
    };
  }

  const electionBallotsById: Record<string, ElectionBallot[]> = {};
  if (publishedElec) {
    const pubBallots: ElectionBallot[] = [];
    const postIds = DEFAULT_COMMITTEE_POSTS.slice(0, 3).map((p) => p.id);
    postIds.forEach((pId) => {
      const postCands = candidates.filter(
        (c) => c.electionId === publishedElec.id && c.postId === pId,
      );
      if (postCands.length >= 2) {
        for (let v = 0; v < 44; v++) {
          const cid = v < 28 ? postCands[0].id : v < 42 ? postCands[1].id : '';
          pubBallots.push({
            id: `eb-${pId}-${v}`,
            electionId: publishedElec.id,
            postId: pId,
            candidateId: cid,
          });
        }
      }
    });
    electionBallotsById[publishedElec.id] = pubBallots;
  }

  // Polls ballots & public votes
  const pollVoterMarks: PollVoterMark[] = [];
  const pollBallotsById: Record<string, PollBallot[]> = {};
  const pollPublicVotesById: Record<string, PollPublicVote[]> = {};

  polls.forEach((p, idx) => {
    if (p.privacy === PollPrivacy.PUBLIC) {
      const voters = members.slice(1, 24 + idx * 5);
      pollPublicVotesById[p.id] = voters.map((m, vi) => {
        const ratio = vi / Math.max(1, voters.length);
        const optIdx =
          p.options.length >= 3
            ? ratio < 0.54
              ? 0
              : ratio < 0.84
                ? 1
                : 2
            : ratio < 0.62
              ? 0
              : 1;
        return {
          id: `${p.id}_uid-${m.id}`,
          pollId: p.id,
          uid: `uid-${m.id}`,
          userName: m.name,
          optionId: p.options[optIdx % p.options.length].id,
          updatedAt: tsAgo(800 - vi * 15),
        };
      });
    } else {
      const voters = members.slice(0, 36);
      voters.forEach((m, vi) => {
        pollVoterMarks.push({
          id: `${p.id}_uid-${m.id}`,
          pollId: p.id,
          uid: `uid-${m.id}`,
          votedAt: tsAgo(3000 - vi * 20),
        });
      });
      pollBallotsById[p.id] = voters.map((_, vi) => ({
        id: `pb-${p.id}-${vi}`,
        pollId: p.id,
        optionId: p.options[vi < 20 ? 0 : vi < 31 ? 1 : 2 % p.options.length].id,
      }));
    }
  });

  const pollSuggestions: PollSuggestionRecord[] = [
    { id: 'ps-1', text: 'মাসিক সভার সময় বিকেল ৪টার পরিবর্তে ৪:৩০টা করলে চাকরিজীবীদের সুবিধা হবে কি না?', status: PollSuggestionStatus.PENDING, dismissReason: '', linkedPollId: '', authorUid: 'uid-demo-m8', authorName: members[7].name, createdAt: tsAgo(450) },
    { id: 'ps-2', text: 'নতুন বছরে ক্লাবের জার্সির রঙ কী হওয়া উচিত — সবুজ নাকি নেভি ব্লু?', status: PollSuggestionStatus.PENDING, dismissReason: '', linkedPollId: '', authorUid: 'uid-demo-m11', authorName: members[10].name, createdAt: tsAgo(1100) },
    { id: 'ps-3', text: 'বার্ষিক পিকনিক কোথায় আয়োজন করা ভালো হবে?', status: PollSuggestionStatus.CONVERTED, dismissReason: '', linkedPollId: 'poll-1', authorUid: 'uid-demo-m7', authorName: members[6].name, createdAt: tsAgo(2200) },
    { id: 'ps-4', text: 'ক্লাবের পাঠাগারের জন্য নতুন কারেন্ট অ্যাফেয়ার্স ম্যাগাজিন রাখা হোক।', status: PollSuggestionStatus.DISMISSED, dismissReason: 'এটি সাধারণ আলোচনার মাধ্যমে সিদ্ধান্ত নেওয়া হয়েছে।', linkedPollId: '', authorUid: 'uid-demo-m9', authorName: members[8].name, createdAt: tsAgo(5400) },
  ];

  // =========================================================================
  // 8. SOCIAL DETAILS (Campaigns, Relief, Donors Notes, Aid Private & Photos, Volunteers)
  // =========================================================================
  const activityVolunteers: SocialActivityVolunteerRecord[] = [];
  const activityPhotos: SocialActivityPhotoRecord[] = [];
  const activityRecipients: SocialActivityRecipientRecord[] = [];

  for (let ai = 1; ai <= 6; ai++) {
    const actId = `act-${ai}`;
    for (let vi = 0; vi < 6; vi++) {
      const m = members[(ai * 3 + vi) % members.length];
      activityVolunteers.push({
        id: `${actId}_v_${m.id}`,
        activityId: actId,
        source: vi % 2 === 0 ? 'self' : 'member',
        memberId: m.id,
        uid: `uid-${m.id}`,
        name: m.name,
        mobile: m.mobile,
        addedBy: 'uid-demo-m5',
        createdAt: tsAgo(8000 - ai * 400),
      });
    }
    activityPhotos.push(
      {
        id: `${actId}_p1`,
        activityId: actId,
        dataUrl: ai % 2 === 0 ? socialServiceImg : heroCommunityImg,
        caption: 'কার্যক্রম বাস্তবায়ন ও মাঠ পর্যায়ের চিত্র',
        uploadedBy: 'uid-demo-m5',
        uploadedByName: members[4].name,
        createdAt: tsAgo(7000 - ai * 300),
      },
      {
        id: `${actId}_p2`,
        activityId: actId,
        dataUrl: editorialImg,
        caption: 'স্বেচ্ছাসেবক টিমের প্রস্তুতি',
        uploadedBy: 'uid-demo-m2',
        uploadedByName: members[1].name,
        createdAt: tsAgo(6900 - ai * 300),
      },
    );
    activityRecipients.push(
      { id: `${actId}_r1`, activityId: actId, name: 'আব্দুল করিম ও পরিবার', itemReceived: 'শীতবস্ত্র / খাদ্য প্যাকেট', createdBy: 'uid-demo-m5', createdAt: tsAgo(6000) },
      { id: `${actId}_r2`, activityId: actId, name: 'হাজেরা বেগম', itemReceived: 'নগদ চিকিৎসা সহায়তা', createdBy: 'uid-demo-m5', createdAt: tsAgo(5900) },
      { id: `${actId}_r3`, activityId: actId, name: 'রহমতুল্লাহ মিয়া', itemReceived: 'শিক্ষা বৃত্তি ও বই', createdBy: 'uid-demo-m5', createdAt: tsAgo(5800) },
    );
  }

  const aidCasePrivateMap: Record<string, AidCasePrivateRecord> = {};
  const aidCasePhotoMap: Record<string, string> = {};
  aidCases.forEach((ac, idx) => {
    aidCasePrivateMap[ac.id] = {
      caseId: ac.id,
      recipientName: ['আব্দুর রহিম মিয়া', 'বেগম রোকেয়া', 'সোহেল রানা (শিক্ষার্থী)', 'করিম উদ্দিন', 'মালেকা বানু', 'শাহাদাত হোসেন'][idx % 6],
      contactPhone: `0179900010${idx + 1}`,
      address: AREAS[idx % AREAS.length],
      privateDetails: 'মাঠ পর্যায়ে সমাজকল্যাণ সম্পাদকের মাধ্যমে সরেজমিনে যাচাই করা হয়েছে।',
      updatedBy: 'uid-demo-m5',
    };
    if (ac.hasPhoto) {
      aidCasePhotoMap[ac.id] = idx % 2 === 0 ? socialServiceImg : heroCommunityImg;
    }
  });

  const donorNoteMap: Record<string, string> = {
    'dn-demo-m1': 'নিয়মিত ও জরুরি প্রয়োজনে যেকোনো সময় সাড়া দেন।',
    'dn-demo-m5': 'মিরপুর-বনানী রুটে দ্রুত পৌঁছাতে পারেন।',
    'dn-demo-m12': 'সকাল ১০টা–বিকেল ৪টার মধ্যে সহজলভ্য।',
  };

  // =========================================================================
  // 9. SMS, DUES PROOFS & REMINDERS, EXTRA MODULES
  // =========================================================================
  const smsSettings: SmsSettingsRecord = {
    id: 'config',
    enabled: true,
    sandboxMode: true,
    allowDraftRoles: true,
    keyConfigured: true,
    keyMask: 'cmbd••••••98',
    keyIsSandbox: true,
    expenseNote: 'বাল্ক SMS প্যাকেজ (৫০০টি SMS)',
    linkedExpenseEntryId: '',
    updatedBy: 'uid-demo-m1',
    updatedByName: members[0].name,
    updatedAt: tsAgo(8000),
  };

  const smsTemplates: SmsTemplateRecord[] = DEFAULT_SMS_TEMPLATES.map((t, i) => ({
    id: `tpl-${i + 1}`,
    key: t.key,
    label: t.label,
    body: t.body,
    updatedBy: 'uid-demo-m1',
    updatedByName: members[0].name,
    updatedAt: tsAgo(12000),
  }));

  const smsBatches: SmsBatchRecord[] = Array.from({ length: 8 }, (_, i) => {
    const recSlice = members.slice(i * 4, i * 4 + 8);
    const failedOne = i === 3 ? 1 : 0;
    const dKey = isoOffsetDays(-i * 4);
    const grp = [
      SmsRecipientGroup.DUE_MEMBERS,
      SmsRecipientGroup.ALL_MEMBERS,
      SmsRecipientGroup.COMMITTEE,
      SmsRecipientGroup.BLOOD_DONORS,
      SmsRecipientGroup.MATCH_PLAYERS,
    ][i % 5];
    const tpl = [
      SmsTemplateKey.CHANDA_REMINDER,
      SmsTemplateKey.MEETING_NOTICE,
      SmsTemplateKey.URGENT,
      SmsTemplateKey.MATCH_NEWS,
    ][i % 4];
    return {
      id: `sms-b${i + 1}`,
      idempotencyKey: `idem-${i + 1}`,
      group: grp,
      groupLabel: grp === SmsRecipientGroup.DUE_MEMBERS ? 'বকেয়া সদস্য' : grp === SmsRecipientGroup.COMMITTEE ? 'কমিটি' : 'সদস্যবৃন্দ',
      templateKey: tpl,
      templateLabel: tpl === SmsTemplateKey.CHANDA_REMINDER ? 'চাঁদা রিমাইন্ডার' : 'সভার / জরুরি বার্তা',
      messageTemplate: DEFAULT_SMS_TEMPLATES[0].body,
      sandboxMode: true,
      isTestEnv: true,
      totalRecipients: recSlice.length,
      sentCount: recSlice.length - failedOne,
      pendingCount: 0,
      failedCount: failedOne,
      totalSmsParts: recSlice.length * 2,
      status: failedOne > 0 ? SmsBatchStatus.PARTIAL : SmsBatchStatus.SENT,
      dateKey: dKey,
      duplicateKey: `${dKey}|${grp}|${tpl}`,
      linkedRetryOfBatchId: '',
      recipients: recSlice.map((rm, ri) => ({
        key: rm.id,
        memberId: rm.id,
        name: rm.name,
        phone: rm.mobile,
        message: `প্রিয় ${rm.name}, ${clubNameBn}-এর নিয়মিত বার্তা: অনুগ্রহ করে অ্যাপ দেখুন।`,
        parts: 2,
        status: failedOne && ri === 0 ? SmsRecipientStatus.FAILED : SmsRecipientStatus.SENT,
        reason: failedOne && ri === 0 ? 'নম্বরে সংযোগ বিচ্ছিন্ন (ডিএনডি)' : 'সফল',
      })),
      sentBy: 'uid-demo-m1',
      sentByName: members[0].name,
      sentByRole: ClubRole.PRESIDENT,
      createdAt: tsAgo(5760 * i + 200),
    };
  });

  const smsDrafts: SmsDraftRecord[] = [
    { id: 'sd-1', group: SmsRecipientGroup.MATCH_PLAYERS, groupLabel: 'ম্যাচের খেলোয়াড়', templateKey: SmsTemplateKey.MATCH_NEWS, message: 'আগামীকাল বিকেল ৩:৩০টায় সেমিফাইনাল প্রস্তুতি অনুশীলন। সব খেলোয়াড় মাঠে থাকবেন।', note: 'ক্রীড়া সম্পাদক প্রস্তাব', status: SmsDraftStatus.PENDING, createdBy: 'uid-demo-m4', createdByName: members[3].name, createdByRole: ClubRole.SPORTS_SECRETARY, createdAt: tsAgo(320) },
    { id: 'sd-2', group: SmsRecipientGroup.BLOOD_DONORS, groupLabel: 'রক্তদাতা', templateKey: SmsTemplateKey.URGENT, message: 'সোহরাওয়ার্দী হাসপাতালে জরুরি A+ রক্তের প্রয়োজন। নিকটস্থ দাতাদের যোগাযোগের অনুরোধ।', note: 'সমাজকল্যাণ জরুরি প্রস্তাব', status: SmsDraftStatus.APPROVED, createdBy: 'uid-demo-m5', createdByName: members[4].name, createdByRole: ClubRole.SOCIAL_WELFARE_SECRETARY, createdAt: tsAgo(1900) },
    { id: 'sd-3', group: SmsRecipientGroup.DUE_MEMBERS, groupLabel: 'বকেয়া সদস্য', templateKey: SmsTemplateKey.CHANDA_REMINDER, message: 'নভেম্বর ও ডিসেম্বরের বকেয়া চাঁদা দ্রুত পরিশোধের অনুরোধ।', note: 'ক্যাশিয়ার ড্রাফট', status: SmsDraftStatus.DISMISSED, createdBy: 'uid-demo-m3', createdByName: members[2].name, createdByRole: ClubRole.CASHIER, createdAt: tsAgo(4800) },
  ];

  const duesProofs: DuesPaymentProof[] = [
    { id: 'dp-1', clubId, memberId: members[48].id, memberName: members[48].name, month: currentMonth, amount: 200, method: 'bKash', trxId: 'BK8923X12A', screenshotDataUrl: '', status: 'pending', rejectReason: '', linkedEntryId: '', submittedBy: `uid-${members[48].id}`, reviewedBy: '', reviewedByName: '', createdAt: tsAgo(120) },
    { id: 'dp-2', clubId, memberId: members[49].id, memberName: members[49].name, month: currentMonth, amount: 400, method: 'Nagad', trxId: 'NG442190P', screenshotDataUrl: '', status: 'pending', rejectReason: '', linkedEntryId: '', submittedBy: `uid-${members[49].id}`, reviewedBy: '', reviewedByName: '', createdAt: tsAgo(380) },
    { id: 'dp-3', clubId, memberId: members[14].id, memberName: members[14].name, month: currentMonth, amount: 200, method: 'bKash', trxId: 'BK712044Q', screenshotDataUrl: '', status: 'approved', rejectReason: '', linkedEntryId: '', submittedBy: `uid-${members[14].id}`, reviewedBy: 'uid-demo-m3', reviewedByName: members[2].name, createdAt: tsAgo(1800) },
    { id: 'dp-4', clubId, memberId: members[15].id, memberName: members[15].name, month: currentMonth, amount: 200, method: 'Bank', trxId: 'BNK992101', screenshotDataUrl: '', status: 'approved', rejectReason: '', linkedEntryId: '', submittedBy: `uid-${members[15].id}`, reviewedBy: 'uid-demo-m3', reviewedByName: members[2].name, createdAt: tsAgo(3200) },
    { id: 'dp-5', clubId, memberId: members[50].id, memberName: members[50].name, month: prevMonth1, amount: 200, method: 'bKash', trxId: 'WRONG881', screenshotDataUrl: '', status: 'rejected', rejectReason: 'TrxID খুঁজে পাওয়া যায়নি — অনুগ্রহ করে সঠিক নম্বর দিন', linkedEntryId: '', submittedBy: `uid-${members[50].id}`, reviewedBy: 'uid-demo-m3', reviewedByName: members[2].name, createdAt: tsAgo(9400) },
    { id: 'dp-6', clubId, memberId: members[16].id, memberName: members[16].name, month: prevMonth1, amount: 200, method: 'Nagad', trxId: 'NG551290C', screenshotDataUrl: '', status: 'approved', rejectReason: '', linkedEntryId: '', submittedBy: `uid-${members[16].id}`, reviewedBy: 'uid-demo-m3', reviewedByName: members[2].name, createdAt: tsAgo(14000) },
  ];

  const duesReminders: DuesReminderLog[] = Array.from({ length: 8 }, (_, i) => ({
    id: `dr-${i + 1}`,
    clubId,
    channel: i % 2 === 0 ? 'whatsapp' : 'sms',
    targetMemberId: i === 0 ? '' : members[45 + i].id,
    targetName: i === 0 ? 'সকল বকেয়া সদস্য' : members[45 + i].name,
    recipientCount: i === 0 ? 12 : 1,
    summary: i === 0 ? '১২ জন বকেয়া সদস্যকে রিমাইন্ডার পাঠানো হয়েছে' : `${members[45 + i].name}-কে মাসিক চাঁদা স্মরণবার্তা পাঠানো হয়েছে`,
    sentBy: 'uid-demo-m3',
    sentByName: members[2].name,
    createdAt: tsAgo(1200 * (i + 1)),
  }));

  const alumni: DemoAlumniRecord[] = [
    { id: 'al-1', clubId, name: 'ড. আসাদুজ্জামান খান', batchYear: '২০১৮', memberNumber: 'BGSC-001A', profession: 'মেডিকেল অফিসার', city: 'ঢাকা', allowContact: true, contactPhone: '01715000901', email: 'asad@alumni.demo', bio: 'ক্লাবের প্রথম মেডিকেল ক্যাম্পের সমন্বয়ক।', linkedMemberId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(40000) },
    { id: 'al-2', clubId, name: 'ইঞ্জি. মোস্তাক আহমেদ', batchYear: '২০১৯', memberNumber: 'BGSC-009A', profession: 'সিনিয়র সিভিল ইঞ্জিনিয়ার', city: 'চট্টগ্রাম', allowContact: true, contactPhone: '01715000902', email: 'mostak@alumni.demo', bio: 'প্রাক্তন সাধারণ সম্পাদক ও যুব সংগঠক।', linkedMemberId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(38000) },
    { id: 'al-3', clubId, name: 'শারমিন আফরোজ', batchYear: '২০১৯', memberNumber: 'BGSC-014A', profession: 'বিশ্ববিদ্যালয় প্রভাষক', city: 'সিলেট', allowContact: true, contactPhone: '01715000903', email: 'sharmin@alumni.demo', bio: 'শিক্ষা বৃত্তি তহবিলের অন্যতম উদ্যোক্তা।', linkedMemberId: '', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(36000) },
    { id: 'al-4', clubId, name: 'সাজিদুল ইসলাম', batchYear: '২০২০', memberNumber: 'BGSC-021A', profession: 'ব্যাংক কর্মকর্তা', city: 'ঢাকা', allowContact: true, contactPhone: '01715000904', email: 'sajid@alumni.demo', bio: 'প্রাক্তন ক্যাশিয়ার ও আর্থিক অডিট উপদেষ্টা।', linkedMemberId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(34000) },
    { id: 'al-5', clubId, name: 'নাজমুল শাকিব', batchYear: '২০২১', memberNumber: 'BGSC-032A', profession: 'সফটওয়্যার প্রকৌশলী', city: 'টোকিও / ঢাকা', allowContact: false, contactPhone: '', email: 'sakib@alumni.demo', bio: 'প্রবাস থেকেও ক্লাবের সামাজিক কাজে নিয়মিত অনুদান দেন।', linkedMemberId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(30000) },
    { id: 'al-6', clubId, name: 'রুমানা হক', batchYear: '২০২১', memberNumber: 'BGSC-038A', profession: 'উদ্যোক্তা', city: 'ঢাকা', allowContact: true, contactPhone: '01715000906', email: 'rumana@alumni.demo', bio: 'নারী স্বেচ্ছাসেবী উইংয়ের প্রাক্তন সমন্বয়ক।', linkedMemberId: '', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(28000) },
    { id: 'al-7', clubId, name: 'হাবিবুল্লাহ বাহার', batchYear: '২০২২', memberNumber: 'BGSC-041A', profession: 'আইনজীবী', city: 'নারায়ণগঞ্জ', allowContact: true, contactPhone: '01715000907', email: 'habib@alumni.demo', bio: 'ক্লাবের গঠনতন্ত্র প্রণয়নে আইনি পরামর্শদাতা।', linkedMemberId: '', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(24000) },
    { id: 'al-8', clubId, name: 'ফারহান তানভীর', batchYear: '২০২২', memberNumber: 'BGSC-045A', profession: 'ক্রীড়া কোচ', city: 'গাজীপুর', allowContact: true, contactPhone: '01715000908', email: 'farhan@alumni.demo', bio: 'ক্লাবের ফুটবল একাডেমি গঠনের কারিগর।', linkedMemberId: '', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(21000) },
  ];

  const sponsors: SponsorRecord[] = [
    { id: 'sp-1', clubId, name: 'সবুজ বাংলা গ্রোসারি অ্যান্ড মার্ট', contactName: 'হাজী আব্দুল লতিফ', phone: '01712001101', email: 'sponsor1@demo.com', tier: 'title', committedAmount: 30000, paidAmount: 30000, status: 'paid', linkedFundEntryId: '', note: 'বিজয় দিবস ফুটবল কাপ টাইটেল স্পন্সর', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(25000) },
    { id: 'sp-2', clubId, name: 'মেডিনোভা ডায়াগনস্টিক মিরপুর', contactName: 'ডা. কামাল উদ্দিন', phone: '01712001102', email: 'sponsor2@demo.com', tier: 'gold', committedAmount: 20000, paidAmount: 15000, status: 'confirmed', linkedFundEntryId: '', note: 'স্বাস্থ্য ও রক্তদান ক্যাম্প সহযোগী', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(18000) },
    { id: 'sp-3', clubId, name: 'নাহার টেক্সটাইল ও গার্মেন্টস', contactName: 'আবু বকর সিদ্দিক', phone: '01712001103', email: 'sponsor3@demo.com', tier: 'gold', committedAmount: 25000, paidAmount: 25000, status: 'paid', linkedFundEntryId: '', note: 'শীতবস্ত্র কম্বল সহায়তা', createdBy: 'uid-demo-m3', createdByName: members[2].name, createdAt: tsAgo(14000) },
    { id: 'sp-4', clubId, name: 'আল-আমিন স্পোর্টস হাউস', contactName: 'মো. রফিক', phone: '01712001104', email: 'sponsor4@demo.com', tier: 'silver', committedAmount: 10000, paidAmount: 6000, status: 'confirmed', linkedFundEntryId: '', note: 'জার্সি ও ট্রফি ডিসকাউন্ট পার্টনার', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(10000) },
    { id: 'sp-5', clubId, name: 'ডিজিটাল বাংলা আইটি', contactName: 'সজীব আহমেদ', phone: '01712001105', email: 'sponsor5@demo.com', tier: 'partner', committedAmount: 12000, paidAmount: 0, status: 'negotiating', linkedFundEntryId: '', note: 'কম্পিউটার প্রশিক্ষণ কর্মশালার সম্ভাব্য স্পন্সর', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(6000) },
    { id: 'sp-6', clubId, name: 'বিসমিল্লাহ ক্যাটারিং সার্ভিস', contactName: 'মো. হানিফ', phone: '01712001106', email: 'sponsor6@demo.com', tier: 'silver', committedAmount: 8000, paidAmount: 0, status: 'lead', linkedFundEntryId: '', note: 'বার্ষিক পিকনিক ও ইফতার পার্টনার', createdBy: 'uid-demo-m1', createdByName: members[0].name, createdAt: tsAgo(2200) },
  ];

  const trainingCourses: TrainingCourse[] = [
    {
      id: 'tr-1',
      clubId,
      title: 'প্রাথমিক চিকিৎসা ও জরুরি সিপিআর (CPR) কর্মশালা',
      trainer: 'ডা. আসাদুজ্জামান খান (মেডিকেল অফিসার)',
      category: 'স্বাস্থ্য ও নিরাপত্তা',
      date: isoOffsetDays(6),
      time: 'বিকেল ৩:৩০',
      venue: 'ক্লাব হলরুম',
      capacity: 30,
      participants: members.slice(0, 14).map((m, i) => ({ uid: `uid-${m.id}`, name: m.name, memberNumber: m.memberNumber, completed: false, joinedAt: isoOffsetDays(-i) })),
      status: 'upcoming',
      note: 'সকল স্বেচ্ছাসেবক ও খেলোয়াড়দের অংশগ্রহণ বাধ্যতামূলক।',
      createdBy: 'uid-demo-m5',
      createdByName: members[4].name,
      createdAt: tsAgo(4500),
    },
    {
      id: 'tr-2',
      clubId,
      title: 'ফ্রি কম্পিউটার অফিস ও ফ্রিল্যান্সিং বেসিক',
      trainer: 'সজীব আহমেদ (আইটি প্রশিক্ষক)',
      category: 'দক্ষতা উন্নয়ন',
      date: isoOffsetDays(12),
      time: 'সকাল ১০:০০',
      venue: 'স্থানীয় কম্পিউটার ল্যাব',
      capacity: 25,
      participants: members.slice(5, 22).map((m, i) => ({ uid: `uid-${m.id}`, name: m.name, memberNumber: m.memberNumber, completed: false, joinedAt: isoOffsetDays(-i) })),
      status: 'upcoming',
      note: 'শিক্ষার্থী সদস্যদের জন্য সম্পূর্ণ বিনামূল্যে।',
      createdBy: 'uid-demo-m2',
      createdByName: members[1].name,
      createdAt: tsAgo(8200),
    },
    {
      id: 'tr-3',
      clubId,
      title: 'নেতৃত্ব বিকাশ ও হিসাব ব্যবস্থাপনা প্রশিক্ষণ',
      trainer: 'সাজিদুল ইসলাম (ব্যাংক কর্মকর্তা)',
      category: 'নেতৃত্ব ও সংগঠন',
      date: isoOffsetDays(-11),
      time: 'বিকেল ৪:০০',
      venue: 'ক্লাব অফিস কক্ষ',
      capacity: 20,
      participants: members.slice(0, 12).map((m, i) => ({ uid: `uid-${m.id}`, name: m.name, memberNumber: m.memberNumber, completed: true, joinedAt: isoOffsetDays(-20 + i) })),
      status: 'completed',
      note: 'সফলভাবে সম্পন্ন হয়েছে।',
      createdBy: 'uid-demo-m1',
      createdByName: members[0].name,
      createdAt: tsAgo(22000),
    },
    {
      id: 'tr-4',
      clubId,
      title: 'যুব ফুটবল রেফারিং ও খেলার আইনকানুন',
      trainer: 'কোচ ফারহান তানভীর',
      category: 'ক্রীড়া',
      date: clampMonthDay(prevMonth1, 15),
      time: 'সকাল ৮:৩০',
      venue: 'মডেল স্কুল মাঠ',
      capacity: 24,
      participants: members.slice(3, 19).map((m, i) => ({ uid: `uid-${m.id}`, name: m.name, memberNumber: m.memberNumber, completed: true, joinedAt: clampMonthDay(prevMonth1, 5 + i) })),
      status: 'completed',
      note: 'টুর্নামেন্টের স্বেচ্ছাসেবী লাইনসম্যান ও রেফারিদের প্রশিক্ষণ।',
      createdBy: 'uid-demo-m4',
      createdByName: members[3].name,
      createdAt: tsAgo(38000),
    },
  ];

  const reliefDrives: ReliefDistribution[] = [
    {
      id: 'rel-1',
      clubId,
      driveTitle: 'শীতবস্ত্র ও কম্বল বিতরণ ২০২৬ (ধাপ ১)',
      area: 'মিরপুর বস্তি ও রেলগেট এলাকা',
      itemSummary: '৩০টি ভারী কম্বল ও শিশুদের গরম পোশাক',
      familyCount: 30,
      totalBudget: 18500,
      fundId: 'social',
      beneficiaries: [
        { name: 'আব্দুল জব্বার', familySize: 5, phone: '01733000101', nidLast4: '4821', received: true },
        { name: 'রাহেলা বেগম', familySize: 4, phone: '01733000102', nidLast4: '7190', received: true },
        { name: 'মো. শামসুল হক', familySize: 6, phone: '01733000103', nidLast4: '3314', received: true },
        { name: 'সালমা আক্তার', familySize: 3, phone: '01733000104', nidLast4: '9021', received: false },
        { name: 'জলিল মিয়া', familySize: 4, phone: '01733000105', nidLast4: '5512', received: false },
      ],
      status: 'distributing',
      distributedDate: isoOffsetDays(3),
      note: '৭০% প্যাকেট বিতরণ সম্পন্ন, অবশিষ্ট তালিকা শুক্রবার শেষ হবে।',
      createdBy: 'uid-demo-m5',
      createdByName: members[4].name,
      createdAt: tsAgo(3200),
    },
    {
      id: 'rel-2',
      clubId,
      driveTitle: 'দুঃস্থ পরিবার খাদ্য সহায়তা প্যাকেজ',
      area: 'কল্যাণপুর ও গাবতলী বেড়িবাঁধ',
      itemSummary: 'চাল ১০ কেজি, ডাল ২ কেজি, তেল ২ লিটার ও স্যালাইন (২৫ পরিবার)',
      familyCount: 25,
      totalBudget: 24000,
      fundId: 'social',
      beneficiaries: [
        { name: 'আমেনা খাতুন', familySize: 4, phone: '01833000201', received: true },
        { name: 'কাদের আলী', familySize: 5, phone: '01833000202', received: true },
        { name: 'মরিয়ম বিবি', familySize: 3, phone: '01833000203', received: true },
      ],
      status: 'completed',
      distributedDate: clampMonthDay(prevMonth1, 22),
      note: 'সকল পরিবারের হাতে সরাসরি পৌঁছে দেওয়া হয়েছে।',
      createdBy: 'uid-demo-m5',
      createdByName: members[4].name,
      createdAt: tsAgo(24000),
    },
    {
      id: 'rel-3',
      clubId,
      driveTitle: 'অগ্নিকাণ্ডে ক্ষতিগ্রস্ত পরিবার জরুরি ত্রাণ',
      area: 'বাড্ডা আনন্দনগর',
      itemSummary: 'শুকনো খাবার, বিশুদ্ধ পানি ও নগদ অর্থ সহায়তা',
      familyCount: 12,
      totalBudget: 15000,
      fundId: 'emergency',
      beneficiaries: [
        { name: 'শাহজাহান মিয়া', familySize: 6, phone: '01933000301', received: true },
        { name: 'আনোয়ারা বেগম', familySize: 4, phone: '01933000302', received: true },
      ],
      status: 'completed',
      distributedDate: clampMonthDay(prevMonth2, 16),
      note: 'জরুরি তহবিল থেকে তাৎক্ষণিক বিতরণ।',
      createdBy: 'uid-demo-m1',
      createdByName: members[0].name,
      createdAt: tsAgo(65000),
    },
  ];

  const bookSpecs: Array<[string, string, string, number, number]> = [
    ['হিমু সমগ্র', 'হুমায়ূন আহমেদ', 'উপন্যাস ও সাহিত্য', 3, 2],
    ['আর-রাহীকুল মাখতূম', 'সফিউর রহমান মুবারকপুরী', 'ইসলামিক ও নৈতিক', 4, 3],
    ['অসমাপ্ত আত্মজীবনী', 'শেখ মুজিবুর রহমান', 'ইতিহাস ও জীবনী', 3, 3],
    ['সঞ্চিতা', 'কাজী নজরুল ইসলাম', 'উপন্যাস ও সাহিত্য', 2, 2],
    ['গীতাঞ্জলি', 'রবীন্দ্রনাথ ঠাকুর', 'উপন্যাস ও সাহিত্য', 2, 1],
    ['আগুনপাখি', 'হাসান আজিজুল হক', 'উপন্যাস ও সাহিত্য', 2, 2],
    ['একাত্তরের দিনগুলি', 'জাহানারা ইমাম', 'ইতিহাস ও জীবনী', 3, 2],
    ['দ্যা সায়েন্স অফ সাকসেস', 'নেপোলিয়ন হিল', 'অন্যান্য', 2, 1],
    ['কম্পিউটার প্রোগ্রামিং (পার্ট ১)', 'তামিম শাহরিয়ার সুবিন', 'বিজ্ঞান ও প্রযুক্তি', 4, 2],
    ['পাইথন দিয়ে প্রোগ্রামিং শেখা', 'তামিম শাহরিয়ার সুবিন', 'বিজ্ঞান ও প্রযুক্তি', 3, 3],
    ['বিসিএস বাংলা ও সাধারণ জ্ঞান গাইড', 'প্রফেসরস প্রকাশন', 'পাঠ্য ও একাডেমিক', 5, 3],
    ['বিশ্বনবীর (সা.) জীবনী', 'মাওলানা আকরম খাঁ', 'ইসলামিক ও নৈতিক', 3, 2],
    ['লালসালু', 'সৈয়দ ওয়ালীউল্লাহ', 'উপন্যাস ও সাহিত্য', 2, 2],
    ['হাজার বছর ধরে', 'জহির রায়হান', 'উপন্যাস ও সাহিত্য', 3, 3],
    ['চাঁদের পাহাড়', 'বিভূতিভূষণ বন্দ্যোপাধ্যায়', 'উপন্যাস ও সাহিত্য', 2, 1],
    ['কারাগারের রোজনামচা', 'বেগম রোকেয়া / সংকলন', 'ইতিহাস ও জীবনী', 2, 2],
  ];

  const libraryBooks: DemoLibraryBook[] = bookSpecs.map(([title, author, cat, tot, avail], i) => ({
    id: `bk-${i + 1}`,
    clubId,
    title,
    author,
    category: cat,
    code: `LIB-${String(101 + i)}`,
    totalCopies: tot,
    availableCopies: avail,
    shelfLocation: `তাক ${String.fromCharCode(65 + (i % 4))}-${(i % 5) + 1}`,
    archived: false,
    createdBy: 'uid-demo-m2',
    createdByName: members[1].name,
    createdAt: tsAgo(80000 - i * 1000),
  }));

  const libraryLoans: DemoLibraryLoan[] = Array.from({ length: 10 }, (_, i) => {
    const bk = libraryBooks[i];
    const m = members[(i + 6) % members.length];
    const isReturned = i >= 6;
    const isOverdue = i < 2;
    return {
      id: `ln-${i + 1}`,
      clubId,
      bookId: bk.id,
      bookTitle: bk.title,
      memberId: m.id,
      memberName: m.name,
      memberMobile: m.mobile,
      borrowDate: isoOffsetDays(isOverdue ? -20 - i : -8 - i),
      dueDate: isoOffsetDays(isOverdue ? -5 - i : isReturned ? -2 : 7 + i),
      returnedDate: isReturned ? isoOffsetDays(-3) : '',
      status: isReturned ? 'returned' : 'borrowed',
      issuedBy: 'uid-demo-m2',
      issuedByName: members[1].name,
      createdAt: tsAgo(18000 - i * 1200),
    };
  });

  const constitutionDoc: ConstitutionDoc = {
    clubId,
    version: '২.০',
    title: `${clubNameBn}-এর গঠনতন্ত্র ও বিধিমালা`,
    effectiveDate: '2025-01-01',
    updatedBy: 'uid-demo-m1',
    updatedByName: members[0].name,
    updatedAt: tsAgo(95000),
    body: [
      `ধারা ১: নাম ও ঠিকানা\nএই সংগঠনের নাম হবে "${clubNameBn}"। প্রধান কার্যালয় মিরপুর-১০, ঢাকায় অবস্থিত।`,
      `ধারা ২: লক্ষ্য ও উদ্দেশ্য\nসদস্যদের মধ্যে ভ্রাতৃত্ববোধ, ক্রীড়া চর্চা, রক্তদান, শিক্ষা বৃত্তি এবং জরুরি মানবিক ত্রাণ কার্যক্রম পরিচালনা করা। এটি সম্পূর্ণ অরাজনৈতিক ও অলাভজনক সামাজিক সংগঠন।`,
      `ধারা ৩: সদস্যপদ ও মাসিক চাঁদা\n১৮ বছর বা তদূর্ধ্ব যেকোনো সৎ ও সমাজসেবামূলক কাজে আগ্রহী ব্যক্তি আবেদন করতে পারবেন। প্রতিটি সক্রিয় সদস্যকে প্রতি মাসের ১০ তারিখের মধ্যে নির্ধারিত ২০০ টাকা মাসিক চাঁদা পরিশোধ করতে হবে।`,
      `ধারা ৪: তহবিল ও স্বচ্ছতা\nক্লাবের ৪টি তহবিল (মূল, খেলার, সামাজিক ও জরুরি) থাকবে। নির্ধারিত সীমার (৫,০০০ টাকা) উপরের যেকোনো খরচের জন্য সভাপতির পূর্বানুমোদন বাধ্যতামূলক। প্রতি মাসের শেষে আয়-ব্যয় রিপোর্ট সকল সদস্যের জন্য উন্মুক্ত থাকবে।`,
      `ধারা ৫: কার্যনির্বাহী কমিটি ও নির্বাচন\n১ বছর মেয়াদী নির্বাচিত কমিটি ক্লাব পরিচালনা করবে। মেয়াদ শেষে নির্বাচন কমিশনের তত্ত্বাবধানে গোপন ব্যালটের মাধ্যমে নতুন কমিটি নির্বাচিত ও দায়িত্ব হস্তান্তর হবে।`,
    ].join('\n\n'),
  };

  const constitutionAcks: ConstitutionAck[] = members.slice(0, 42).map((m, i) => ({
    id: `ca-${m.id}`,
    clubId,
    uid: `uid-${m.id}`,
    memberName: m.name,
    version: constitutionDoc.version,
    ackAt: tsAgo(40000 - i * 350),
  }));

  const volunteerSlots: DemoVolunteerSlotRecord[] = [
    { id: 'vs-1', clubId, eventId: 'ev-1', eventName: 'শীতবস্ত্র ও কম্বল বিতরণ কর্মসূচি', date: isoOffsetDays(3), roleTitle: 'প্যাকেজিং ও স্টক ব্যবস্থাপনা', shiftTime: 'সকাল ৮:০০ – ১০:০০', capacity: 8, signups: members.slice(4, 11).map((m) => ({ uid: `uid-${m.id}`, name: m.name, mobile: m.mobile })), note: 'ক্লাব অফিস প্রাঙ্গণে', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(3100) },
    { id: 'vs-2', clubId, eventId: 'ev-1', eventName: 'শীতবস্ত্র ও কম্বল বিতরণ কর্মসূচি', date: isoOffsetDays(3), roleTitle: 'মাঠ বিতরণ ও শৃঙ্খলা', shiftTime: 'সকাল ১০:০০ – দুপুর ১:০০', capacity: 12, signups: members.slice(11, 20).map((m) => ({ uid: `uid-${m.id}`, name: m.name, mobile: m.mobile })), note: 'ব্যানার ও কুপন যাচাই সহ', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(3000) },
    { id: 'vs-3', clubId, eventId: 'ev-2', eventName: 'নববর্ষ প্রীতি ফুটবল টুর্নামেন্ট', date: isoOffsetDays(10), roleTitle: 'বল বয় ও মাঠ প্রস্তুতি', shiftTime: 'বিকেল ২:৩০ – ৬:০০', capacity: 10, signups: members.slice(20, 26).map((m) => ({ uid: `uid-${m.id}`, name: m.name, mobile: m.mobile })), note: 'মডেল স্কুল মাঠ', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(2200) },
    { id: 'vs-4', clubId, eventId: 'ev-2', eventName: 'নববর্ষ প্রীতি ফুটবল টুর্নামেন্ট', date: isoOffsetDays(10), roleTitle: 'পানি ও প্রাথমিক চিকিৎসা ডেস্ক', shiftTime: 'বিকেল ৩:০০ – ৬:০০', capacity: 6, signups: members.slice(26, 30).map((m) => ({ uid: `uid-${m.id}`, name: m.name, mobile: m.mobile })), note: 'ফার্স্ট এইড বক্স ও খাবার পানি', createdBy: 'uid-demo-m4', createdByName: members[3].name, createdAt: tsAgo(2100) },
    { id: 'vs-5', clubId, eventId: 'ev-5', eventName: 'বর্ষবরণ ও বার্ষিক পিকনিক ২০২৬', date: isoOffsetDays(18), roleTitle: 'আপ্যায়ন ও খাবার পরিবেশন', shiftTime: 'সকাল ১১:০০ – বিকেল ৩:০০', capacity: 10, signups: members.slice(30, 35).map((m) => ({ uid: `uid-${m.id}`, name: m.name, mobile: m.mobile })), note: 'গাজীপুর রিসোর্ট', createdBy: 'uid-demo-m2', createdByName: members[1].name, createdAt: tsAgo(1400) },
    { id: 'vs-6', clubId, eventId: 'ev-3', eventName: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ক্যাম্প', date: isoOffsetDays(-14), roleTitle: 'নিবন্ধন ও রিপোর্ট কার্ড প্রদান', shiftTime: 'সকাল ৯:৩০ – বিকেল ৩:০০', capacity: 8, signups: members.slice(6, 14).map((m) => ({ uid: `uid-${m.id}`, name: m.name, mobile: m.mobile })), note: 'সম্পন্ন হয়েছে', createdBy: 'uid-demo-m5', createdByName: members[4].name, createdAt: tsAgo(24000) },
  ];

  const monthlyHonors: DemoMonthlyHonorRecord[] = [
    { id: 'hon-1', clubId, month: currentMonth, category: 'best_member', memberId: members[4].id, memberName: members[4].name, memberNumber: members[4].memberNumber, reason: 'শীতবস্ত্র সংগ্রহ ও জরুরি রক্তদান সমন্বয়ে অসামান্য নেতৃত্ব।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(500) },
    { id: 'hon-2', clubId, month: currentMonth, category: 'best_player', memberId: members[3].id, memberName: members[3].name, memberNumber: members[3].memberNumber, reason: 'বিজয় দিবস ফুটবল কাপে ৫ গোল ও ৩ ম্যাচ সেরার পুরস্কার।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(600) },
    { id: 'hon-3', clubId, month: currentMonth, category: 'top_contributor', memberId: members[2].id, memberName: members[2].name, memberNumber: members[2].memberNumber, reason: '১০০% স্বচ্ছ ৬ মাসের আর্থিক হিসাব ও স্পন্সর সমন্বয়।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(700) },
    { id: 'hon-4', clubId, month: prevMonth1, category: 'best_member', memberId: members[6].id, memberName: members[6].name, memberNumber: members[6].memberNumber, reason: 'সকল সভা ও সামাজিক কার্যক্রমে ১০০% উপস্থিতি।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(35000) },
    { id: 'hon-5', clubId, month: prevMonth1, category: 'best_player', memberId: members[7].id, memberName: members[7].name, memberNumber: members[7].memberNumber, reason: 'শরৎ টি-২০ ক্রিকেট চ্যাম্পিয়নশিপে টুর্নামেন্ট সেরা।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(36000) },
    { id: 'hon-6', clubId, month: prevMonth1, category: 'top_contributor', memberId: members[1].id, memberName: members[1].name, memberNumber: members[1].memberNumber, reason: 'ক্লাবের ডিজিটাল সদস্য কার্ড ও নোটিশ ব্যবস্থা বাস্তবায়ন।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(37000) },
    { id: 'hon-7', clubId, month: prevMonth2, category: 'best_member', memberId: members[10].id, memberName: members[10].name, memberNumber: members[10].memberNumber, reason: 'মাঠ সংস্কার ও স্বেচ্ছাসেবী কার্যক্রমে সর্বোচ্চ অবদান।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(75000) },
    { id: 'hon-8', clubId, month: prevMonth2, category: 'best_player', memberId: members[5].id, memberName: members[5].name, memberNumber: members[5].memberNumber, reason: 'প্রীতি ফুটবল ম্যাচে জয়ের নায়ক।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(76000) },
    { id: 'hon-9', clubId, month: prevMonth2, category: 'top_contributor', memberId: members[11].id, memberName: members[11].name, memberNumber: members[11].memberNumber, reason: 'রক্তদাতা নেটওয়ার্ক সম্প্রসারণে বিশেষ ভূমিকা।', awardedBy: 'uid-demo-m1', awardedByName: members[0].name, createdAt: tsAgo(77000) },
  ];

  const clubAuditLogs: DemoAuditLogRecord[] = [
    { id: 'caud-1', clubId, action: 'member_approved', category: 'member', summary: 'নতুন সদস্য তাহমিনা সুলতানাকে অনুমোদন ও আইডি কার্ড ইস্যু করা হয়েছে।', actorUid: 'uid-demo-m1', actorName: members[0].name, actorRole: ClubRole.PRESIDENT, createdAt: tsAgo(220) },
    { id: 'caud-2', clubId, action: 'expense_approved', category: 'finance', summary: 'ক্রীড়া তহবিল থেকে ৩,২০০ টাকার ট্রফি ক্রয় অনুরোধ অনুমোদন করা হয়েছে।', actorUid: 'uid-demo-m1', actorName: members[0].name, actorRole: ClubRole.PRESIDENT, createdAt: tsAgo(900) },
    { id: 'caud-3', clubId, action: 'attendance_marked', category: 'attendance', summary: 'সাপ্তাহিক অনুশীলন সেশনে ২৮ জন সদস্যের QR হাজিরা নথিভুক্ত হয়েছে।', actorUid: 'uid-demo-m2', actorName: members[1].name, actorRole: ClubRole.GENERAL_SECRETARY, createdAt: tsAgo(2800) },
    { id: 'caud-4', clubId, action: 'inventory_issued', category: 'inventory', summary: 'মাঠ অনুশীলনের জন্য ২টি ম্যাচ ফুটবল সাকিবুল আলমের নামে ইস্যু করা হয়েছে।', actorUid: 'uid-demo-m4', actorName: members[3].name, actorRole: ClubRole.SPORTS_SECRETARY, createdAt: tsAgo(4300) },
    { id: 'caud-5', clubId, action: 'chanda_waived', category: 'finance', summary: 'শিক্ষার্থী ও অসুস্থতা কারণে ৪ জন সদস্যের চলতি মাসের চাঁদা মওকুফ।', actorUid: 'uid-demo-m1', actorName: members[0].name, actorRole: ClubRole.PRESIDENT, createdAt: tsAgo(6200) },
    { id: 'caud-6', clubId, action: 'public_page_published', category: 'public_page', summary: 'পাবলিক ক্লাব পেজ হালনাগাদ ও কমিটি তালিকা সিঙ্ক করা হয়েছে।', actorUid: 'uid-demo-m2', actorName: members[1].name, actorRole: ClubRole.GENERAL_SECRETARY, createdAt: tsAgo(8400) },
    { id: 'caud-7', clubId, action: 'doc_uploaded', category: 'document', summary: 'কার্যনির্বাহী সভার রেজুলেশন এবং অডিট শিট ভল্টে সংরক্ষণ করা হয়েছে।', actorUid: 'uid-demo-m2', actorName: members[1].name, actorRole: ClubRole.GENERAL_SECRETARY, createdAt: tsAgo(12500) },
    { id: 'caud-8', clubId, action: 'notification_sent', category: 'notification', summary: 'সকল সদস্যের কাছে মাসিক সাধারণ সভার পুশ/ইন-অ্যাপ বিজ্ঞপ্তি পাঠানো হয়েছে।', actorUid: 'uid-demo-m2', actorName: members[1].name, actorRole: ClubRole.GENERAL_SECRETARY, createdAt: tsAgo(16000) },
    { id: 'caud-9', clubId, action: 'role_updated', category: 'committee', summary: 'তৌহিদুল ইসলামকে যুগ্ম সাধারণ সম্পাদক হিসেবে দায়িত্ব প্রদান।', actorUid: 'uid-demo-m1', actorName: members[0].name, actorRole: ClubRole.PRESIDENT, createdAt: tsAgo(22000) },
    { id: 'caud-10', clubId, action: 'backup_downloaded', category: 'backup', summary: 'মাসিক সম্পূর্ণ ক্লাব ডেটা ব্যাকআপ (JSON) সংরক্ষণ করা হয়েছে।', actorUid: 'uid-demo-m1', actorName: members[0].name, actorRole: ClubRole.PRESIDENT, createdAt: tsAgo(32000) },
    { id: 'caud-11', clubId, action: 'settings_updated', category: 'settings', summary: 'ব্যয়ের অনুমোদন সীমা ৫,০০০ টাকা এবং মাসিক চাঁদা ২০০ টাকা নির্ধারণ।', actorUid: 'uid-demo-m1', actorName: members[0].name, actorRole: ClubRole.PRESIDENT, createdAt: tsAgo(45000) },
  ];

  const committeeTerms: DemoCommitteeTermEntry[] = [
    { id: 'ct-1', termLabel: 'প্রতিষ্ঠাতা কমিটি ২০২২–২০২৩', startDate: '২০২২-০১-১০', endDate: '২০২৩-১২-৩১', presidentName: 'তানভীর আহমেদ', secretaryName: 'সাকিবুল আলম', cashierName: 'সাজিদুল ইসলাম', handoverNote: 'সফলভাবে প্রারম্ভিক গঠনতন্ত্র ও ৫০ সদস্য অর্জন।', createdAt: tsAgo(180000) },
    { id: 'ct-2', termLabel: 'কার্যনির্বাহী কমিটি ২০২৪–২০২৫', startDate: '২০২৪-০১-০১', endDate: '২০২৫-১২-৩১', presidentName: 'তানভীর আহমেদ', secretaryName: 'নাফিসা ইসলাম', cashierName: 'রাশেদ করিম', handoverNote: 'রক্তদান নেটওয়ার্ক ও ডিজিটাল হিসাব চালু।', createdAt: tsAgo(90000) },
  ];

  const roleChangeHistory: RoleChangeHistoryEntry[] = [
    { id: 'rch-1', clubId, targetUid: 'uid-demo-m13', targetMemberId: 'demo-m13', targetName: members[12].name, targetEmail: members[12].email, fromRole: ClubRole.MEMBER, toRole: ClubRole.JOINT_SECRETARY, reason: 'দাপ্তরিক কাজে সহযোগিতার জন্য', isActing: false, actingUntil: '', termStart: `${currentMonth}-01`, termEnd: '', electionRef: 'elec-2', noticeId: 'not-1', changedByUid: 'uid-demo-m1', changedByName: members[0].name, createdAt: tsAgo(4200) },
    { id: 'rch-2', clubId, targetUid: 'uid-demo-m14', targetMemberId: 'demo-m14', targetName: members[13].name, targetEmail: members[13].email, fromRole: ClubRole.MEMBER, toRole: ClubRole.ASSISTANT_SECRETARY, reason: 'সদস্য সমন্বয় দায়িত্ব', isActing: false, actingUntil: '', termStart: `${prevMonth1}-01`, termEnd: '', electionRef: 'elec-2', noticeId: '', changedByUid: 'uid-demo-m1', changedByName: members[0].name, createdAt: tsAgo(22000) },
    { id: 'rch-3', clubId, targetUid: 'uid-demo-m3', targetMemberId: 'demo-m3', targetName: members[2].name, targetEmail: members[2].email, fromRole: ClubRole.EXECUTIVE_MEMBER, toRole: ClubRole.CASHIER, reason: 'নির্বাচিত ২০২৫-২০২৬ কমিটি', isActing: false, actingUntil: '', termStart: '2025-01-01', termEnd: '2026-12-31', electionRef: 'elec-2', noticeId: '', changedByUid: 'uid-demo-m1', changedByName: members[0].name, createdAt: tsAgo(60000) },
    { id: 'rch-4', clubId, targetUid: 'uid-demo-m4', targetMemberId: 'demo-m4', targetName: members[3].name, targetEmail: members[3].email, fromRole: ClubRole.MEMBER, toRole: ClubRole.SPORTS_SECRETARY, reason: 'ক্রীড়া কার্যক্রম পরিচালনার দায়িত্ব', isActing: false, actingUntil: '', termStart: '2025-01-01', termEnd: '2026-12-31', electionRef: 'elec-2', noticeId: '', changedByUid: 'uid-demo-m1', changedByName: members[0].name, createdAt: tsAgo(62000) },
    { id: 'rch-5', clubId, targetUid: 'uid-demo-m5', targetMemberId: 'demo-m5', targetName: members[4].name, targetEmail: members[4].email, fromRole: ClubRole.MEMBER, toRole: ClubRole.SOCIAL_WELFARE_SECRETARY, reason: 'মানবিক ও রক্তদান সেবা সমন্বয়', isActing: false, actingUntil: '', termStart: '2025-01-01', termEnd: '2026-12-31', electionRef: 'elec-2', noticeId: '', changedByUid: 'uid-demo-m1', changedByName: members[0].name, createdAt: tsAgo(64000) },
  ];

  const permissionMatrix: ClubPermissionMatrix = buildDefaultPermissionMatrix();
  const accessConfig: ClubAccessConfig = mergeAccessConfig(clubId, {
    roleOverrides: {
      [ClubRole.GENERAL_SECRETARY]: {
        finance: { view: true, create: true },
      },
      [ClubRole.CASHIER]: {
        notices: { view: true, create: true },
      },
    },
    memberOverrides: {
      'uid-demo-m13': {
        members: { view: true, create: true, edit: true },
        notices: { view: true, create: true },
      },
      'uid-demo-m7': {
        social: { view: true, create: true },
      },
    },
    memberNames: {
      'uid-demo-m13': members[12].name,
      'uid-demo-m7': members[6].name,
    },
    updatedBy: 'uid-demo-m1',
  });

  const accessGrantLogs: AccessGrantLogEntry[] = [
    { id: 'agl-1', clubId, actorUid: 'uid-demo-m1', actorName: members[0].name, targetUid: 'uid-demo-m13', targetName: members[12].name, moduleKey: 'notices', moduleLabel: 'নোটিশ', action: 'create', actionLabel: 'তৈরি', change: 'grant', createdAt: tsAgo(3200) },
    { id: 'agl-2', clubId, actorUid: 'uid-demo-m1', actorName: members[0].name, targetUid: 'uid-demo-m7', targetName: members[6].name, moduleKey: 'social', moduleLabel: 'সামাজিক কাজ', action: 'create', actionLabel: 'তৈরি', change: 'grant', createdAt: tsAgo(8500) },
    { id: 'agl-3', clubId, actorUid: 'uid-demo-m1', actorName: members[0].name, targetUid: 'role_general_secretary', targetName: 'সাধারণ সম্পাদক', moduleKey: 'finance', moduleLabel: 'হিসাব ও চাঁদা', action: 'create', actionLabel: 'তৈরি', change: 'grant', createdAt: tsAgo(14000) },
    { id: 'agl-4', clubId, actorUid: 'uid-demo-m1', actorName: members[0].name, targetUid: 'role_cashier', targetName: 'ক্যাশিয়ার', moduleKey: 'notices', moduleLabel: 'নোটিশ', action: 'create', actionLabel: 'তৈরি', change: 'grant', createdAt: tsAgo(21000) },
  ];

  const curYear = String(new Date().getFullYear());
  const birthdayWishLogs: BirthdayWishLog[] = [
    { id: 'bw-1', clubId, memberId: 'demo-m12', memberName: members[11].name, year: curYear, channel: 'whatsapp', sentBy: 'uid-demo-m2', sentByName: members[1].name, createdAt: tsAgo(180) },
    { id: 'bw-2', clubId, memberId: 'demo-m10', memberName: members[9].name, year: curYear, channel: 'sms', sentBy: 'uid-demo-m1', sentByName: members[0].name, createdAt: tsAgo(25000) },
  ];

  return {
    generalChatMessages,
    committeeChatMessages,
    chatPhotoMap,
    buildChatSeenDetailsForMessage,
    feedLikedPostIds,
    feedCommentsByPost,
    attendanceRecords,
    tournaments,
    tournamentTeamEntries,
    tournamentTeamSecretsMap,
    tournamentFixtures,
    inventoryItems,
    inventoryIssues,
    inventoryPurchases,
    inventoryRepairs,
    inventoryAdjustments,
    buyList,
    galleryPhotos,
    galleryFullMap,
    electionVoterMarks,
    electionSnapshotsById,
    electionBallotsById,
    pollVoterMarks,
    pollBallotsById,
    pollPublicVotesById,
    pollSuggestions,
    activityVolunteers,
    activityPhotos,
    activityRecipients,
    aidCasePrivateMap,
    aidCasePhotoMap,
    donorNoteMap,
    smsSettings,
    smsTemplates,
    smsBatches,
    smsDrafts,
    duesProofs,
    duesReminders,
    alumni,
    sponsors,
    trainingCourses,
    reliefDrives,
    libraryBooks,
    libraryLoans,
    constitutionDoc,
    constitutionAcks,
    volunteerSlots,
    monthlyHonors,
    clubAuditLogs,
    committeeTerms,
    roleChangeHistory,
    permissionMatrix,
    accessConfig,
    accessGrantLogs,
    birthdayWishLogs,
  };
}
