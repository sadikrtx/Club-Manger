import { ClubRole } from '../types/club';

export interface DemoMember {
  id: string;
  memberNo: string;
  name: string;
  role: ClubRole;
  phone: string;
  bloodGroup: string;
  online: boolean;
  lastActive: string;
  duesPaid: boolean;
  hasWhatsapp: boolean;
  hasFacebook: boolean;
  joinedDate: string;
  area: string;
}

export interface DemoFund {
  id: string;
  name: string;
  balance: number;
  target?: number;
}

export interface DemoLedgerEntry {
  id: string;
  date: string;
  type: 'income' | 'expense';
  category: string;
  note: string;
  amount: number;
  fundName: string;
  status: 'approved' | 'pending';
}

export interface DemoNotice {
  id: string;
  title: string;
  date: string;
  pinned: boolean;
  readCount: number;
  totalCount: number;
  body: string;
}

export interface DemoMeeting {
  id: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  present: number;
  total: number;
  decision: string;
}

export interface DemoEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  rsvpCount: number;
  status: 'upcoming' | 'done';
}

export interface DemoFeedPost {
  id: string;
  author: string;
  authorRole: ClubRole;
  time: string;
  kind: 'post' | 'report';
  title: string;
  body: string;
  likes: number;
  comments: number;
}

export interface DemoChatMessage {
  id: string;
  room: 'general' | 'committee';
  sender: string;
  role: ClubRole;
  online: boolean;
  time: string;
  text: string;
}

export interface DemoInventoryItem {
  id: string;
  name: string;
  category: string;
  total: number;
  available: number;
  issued: number;
  repair: number;
}

export interface DemoMatch {
  id: string;
  title: string;
  opponent: string;
  date: string;
  venue: string;
  score: string;
  status: 'upcoming' | 'won' | 'draw';
}

export interface DemoTeam {
  id: string;
  name: string;
  captain: string;
  players: number;
  played: number;
  won: number;
}

export interface DemoSocialCase {
  id: string;
  title: string;
  type: 'aid' | 'relief' | 'blood';
  beneficiary: string;
  status: 'ongoing' | 'done';
  amount?: number;
  volunteers: number;
}

export interface DemoApplication {
  id: string;
  name: string;
  phone: string;
  bloodGroup: string;
  area: string;
  date: string;
  type: 'member' | 'expense';
  amount?: number;
  note?: string;
}

export interface DemoTask {
  id: string;
  title: string;
  assignee: string;
  due: string;
  status: 'todo' | 'in_progress' | 'done';
}

export interface DemoDataset {
  clubName: string;
  district: string;
  code: string;
  founded: string;
  monthlyChanda: number;
  totalMembers: number;
  onlineCount: number;
  members: DemoMember[];
  funds: DemoFund[];
  monthlySeries: { month: string; income: number; expense: number }[];
  entries: DemoLedgerEntry[];
  notices: DemoNotice[];
  meetings: DemoMeeting[];
  events: DemoEvent[];
  posts: DemoFeedPost[];
  chatMessages: DemoChatMessage[];
  inventory: DemoInventoryItem[];
  matches: DemoMatch[];
  teams: DemoTeam[];
  socialCases: DemoSocialCase[];
  applications: DemoApplication[];
  tasks: DemoTask[];
  permissionRows: { module: string; president: boolean; secretary: boolean; cashier: boolean; sports: boolean; social: boolean; member: boolean }[];
}

export const DEMO_ROLES: { role: ClubRole; label: string }[] = [
  { role: ClubRole.PRESIDENT, label: 'সভাপতি' },
  { role: ClubRole.GENERAL_SECRETARY, label: 'সাধারণ সম্পাদক' },
  { role: ClubRole.CASHIER, label: 'ক্যাশিয়ার' },
  { role: ClubRole.SPORTS_SECRETARY, label: 'ক্রীড়া সম্পাদক' },
  { role: ClubRole.SOCIAL_WELFARE_SECRETARY, label: 'সমাজকল্যাণ সম্পাদক' },
  { role: ClubRole.MEMBER, label: 'সদস্য' },
];

export const DEMO_READ_ONLY_MESSAGE = 'ডেমোতে পরিবর্তন করা যায় না — নিজের ক্লাব খুলুন';

export function createDemoDataset(rawClubName?: string): DemoDataset {
  const clubName = (rawClubName || '').trim() || 'ডেমো ক্লাব';

  const members: DemoMember[] = [
    {
      id: 'demo-m1',
      memberNo: 'DEMO-০০১',
      name: 'তানভীর আহমেদ (ডেমো)',
      role: ClubRole.PRESIDENT,
      phone: '01700-000001',
      bloodGroup: 'O+',
      online: true,
      lastActive: 'এখন সক্রিয়',
      duesPaid: true,
      hasWhatsapp: true,
      hasFacebook: true,
      joinedDate: 'জানুয়ারি ২০২৩',
      area: 'মিরপুর, ঢাকা',
    },
    {
      id: 'demo-m2',
      memberNo: 'DEMO-০০২',
      name: 'নাফিসা ইসলাম (ডেমো)',
      role: ClubRole.GENERAL_SECRETARY,
      phone: '01700-000002',
      bloodGroup: 'A+',
      online: true,
      lastActive: 'এখন সক্রিয়',
      duesPaid: true,
      hasWhatsapp: true,
      hasFacebook: true,
      joinedDate: 'জানুয়ারি ২০২৩',
      area: 'ধানমন্ডি, ঢাকা',
    },
    {
      id: 'demo-m3',
      memberNo: 'DEMO-০০৩',
      name: 'রাশেদ করিম (ডেমো)',
      role: ClubRole.CASHIER,
      phone: '01700-000003',
      bloodGroup: 'B+',
      online: true,
      lastActive: 'এখন সক্রিয়',
      duesPaid: true,
      hasWhatsapp: true,
      hasFacebook: false,
      joinedDate: 'ফেব্রুয়ারি ২০২৩',
      area: 'উত্তরা, ঢাকা',
    },
    {
      id: 'demo-m4',
      memberNo: 'DEMO-০০৪',
      name: 'মাহমুদুল হাসান (ডেমো)',
      role: ClubRole.SPORTS_SECRETARY,
      phone: '01700-000004',
      bloodGroup: 'AB+',
      online: false,
      lastActive: 'শেষ সক্রিয়: ১২ মিনিট আগে',
      duesPaid: true,
      hasWhatsapp: true,
      hasFacebook: true,
      joinedDate: 'মার্চ ২০২৩',
      area: 'মোহাম্মদপুর, ঢাকা',
    },
    {
      id: 'demo-m5',
      memberNo: 'DEMO-০০৫',
      name: 'ফারহানা আক্তার (ডেমো)',
      role: ClubRole.SOCIAL_WELFARE_SECRETARY,
      phone: '01700-000005',
      bloodGroup: 'O-',
      online: true,
      lastActive: 'এখন সক্রিয়',
      duesPaid: true,
      hasWhatsapp: true,
      hasFacebook: true,
      joinedDate: 'এপ্রিল ২০২৩',
      area: 'বনানী, ঢাকা',
    },
    {
      id: 'demo-m6',
      memberNo: 'DEMO-০০৬',
      name: 'সাকিবুল আলম (ডেমো)',
      role: ClubRole.MEMBER,
      phone: '01700-000006',
      bloodGroup: 'A+',
      online: false,
      lastActive: 'শেষ সক্রিয়: ১ ঘণ্টা আগে',
      duesPaid: true,
      hasWhatsapp: true,
      hasFacebook: false,
      joinedDate: 'জুলাই ২০২৩',
      area: 'মিরপুর, ঢাকা',
    },
    {
      id: 'demo-m7',
      memberNo: 'DEMO-০০৭',
      name: 'সাদিয়া রহমান (ডেমো)',
      role: ClubRole.MEMBER,
      phone: '01700-000007',
      bloodGroup: 'B+',
      online: false,
      lastActive: 'শেষ সক্রিয়: ৩ ঘণ্টা আগে',
      duesPaid: false,
      hasWhatsapp: false,
      hasFacebook: true,
      joinedDate: 'আগস্ট ২০২৩',
      area: 'রামপুরা, ঢাকা',
    },
    {
      id: 'demo-m8',
      memberNo: 'DEMO-০০৮',
      name: 'আরিফুল হক (ডেমো)',
      role: ClubRole.MEMBER,
      phone: '01700-000008',
      bloodGroup: 'O+',
      online: false,
      lastActive: 'শেষ সক্রিয়: গতকাল',
      duesPaid: false,
      hasWhatsapp: true,
      hasFacebook: true,
      joinedDate: 'সেপ্টেম্বর ২০২৩',
      area: 'খিলগাঁও, ঢাকা',
    },
    {
      id: 'demo-m9',
      memberNo: 'DEMO-০০৯',
      name: 'জান্নাতুল ফেরদৌস (ডেমো)',
      role: ClubRole.MEMBER,
      phone: '01700-000009',
      bloodGroup: 'AB-',
      online: false,
      lastActive: 'শেষ সক্রিয়: ২ দিন আগে',
      duesPaid: true,
      hasWhatsapp: true,
      hasFacebook: false,
      joinedDate: 'জানুয়ারি ২০২৪',
      area: 'বাড্ডা, ঢাকা',
    },
    {
      id: 'demo-m10',
      memberNo: 'DEMO-০১০',
      name: 'ইমরান চৌধুরী (ডেমো)',
      role: ClubRole.MEMBER,
      phone: '01700-000010',
      bloodGroup: 'জানা নেই',
      online: false,
      lastActive: 'শেষ সক্রিয়: ৪ দিন আগে',
      duesPaid: false,
      hasWhatsapp: false,
      hasFacebook: false,
      joinedDate: 'মার্চ ২০২৪',
      area: 'শ্যামলী, ঢাকা',
    },
  ];

  return {
    clubName,
    district: 'ঢাকা (ডেমো)',
    code: 'DEMO26',
    founded: '২০২৩',
    monthlyChanda: 200,
    totalMembers: members.length,
    onlineCount: members.filter((m) => m.online).length,
    members,
    funds: [
      { id: 'f1', name: 'সাধারণ তহবিল', balance: 48500 },
      { id: 'f2', name: 'ক্রীড়া তহবিল', balance: 16200, target: 25000 },
      { id: 'f3', name: 'সামাজিক কল্যাণ তহবিল', balance: 29400, target: 40000 },
    ],
    monthlySeries: [
      { month: 'জুলাই', income: 12000, expense: 6500 },
      { month: 'আগস্ট', income: 14500, expense: 8200 },
      { month: 'সেপ্টে', income: 11800, expense: 5400 },
      { month: 'অক্টো', income: 16400, expense: 9100 },
      { month: 'নভে', income: 15200, expense: 7300 },
      { month: 'ডিসে', income: 18600, expense: 6800 },
    ],
    entries: [
      {
        id: 'e1',
        date: '২৭ ডিসেম্বর',
        type: 'income',
        category: 'মাসিক চাঁদা',
        note: 'ডিসেম্বর মাসের চাঁদা আদায় (৭ জন)',
        amount: 1400,
        fundName: 'সাধারণ তহবিল',
        status: 'approved',
      },
      {
        id: 'e2',
        date: '২৫ ডিসেম্বর',
        type: 'expense',
        category: 'ক্রীড়া সরঞ্জাম',
        note: 'নতুন ফুটবল ২টি ও পাম্পার',
        amount: 2600,
        fundName: 'ক্রীড়া তহবিল',
        status: 'approved',
      },
      {
        id: 'e3',
        date: '২২ ডিসেম্বর',
        type: 'income',
        category: 'অনুদান',
        note: 'শীতবস্ত্র কর্মসূচির স্থানীয় অনুদান',
        amount: 8500,
        fundName: 'সামাজিক কল্যাণ তহবিল',
        status: 'approved',
      },
      {
        id: 'e4',
        date: '২০ ডিসেম্বর',
        type: 'expense',
        category: 'শীতবস্ত্র বিতরণ',
        note: '৩০টি কম্বল ক্রয় (ডেমো ভাউচার)',
        amount: 7500,
        fundName: 'সামাজিক কল্যাণ তহবিল',
        status: 'pending',
      },
      {
        id: 'e5',
        date: '১৫ ডিসেম্বর',
        type: 'expense',
        category: 'সভা ও আপ্যায়ন',
        note: 'মাসিক সাধারণ সভা',
        amount: 1200,
        fundName: 'সাধারণ তহবিল',
        status: 'approved',
      },
    ],
    notices: [
      {
        id: 'n1',
        title: 'বার্ষিক সাধারণ সভা ও নতুন বছরের পরিকল্পনা (ডেমো)',
        date: '৩০ ডিসেম্বর',
        pinned: true,
        readCount: 8,
        totalCount: 10,
        body: 'আগামী শুক্রবার বিকেল ৪টায় ক্লাব প্রাঙ্গণে মাসিক সাধারণ সভা অনুষ্ঠিত হবে। সবার উপস্থিতি কাম্য।',
      },
      {
        id: 'n2',
        title: 'ডিসেম্বর মাসের চাঁদা পরিশোধের শেষ তারিখ (ডেমো)',
        date: '৩১ ডিসেম্বর',
        pinned: false,
        readCount: 6,
        totalCount: 10,
        body: 'যাদের ডিসেম্বর মাসের চাঁদা বকেয়া রয়েছে, তাদের দ্রুত ক্যাশিয়ারের কাছে জমা দেওয়ার অনুরোধ করা হচ্ছে।',
      },
      {
        id: 'n3',
        title: 'শীতবস্ত্র বিতরণ স্বেচ্ছাসেবক তালিকা (ডেমো)',
        date: '২ জানুয়ারি',
        pinned: false,
        readCount: 7,
        totalCount: 10,
        body: 'আগামী শনিবার সকাল ৯টায় মাঠ থেকে শীতবস্ত্র বিতরণ শুরু হবে।',
      },
    ],
    meetings: [
      {
        id: 'mt1',
        title: 'মাসিক কার্যনির্বাহী সভা (ডেমো)',
        date: '২০ ডিসেম্বর',
        time: 'বিকাল ৪:৩০',
        venue: 'ক্লাব অফিস কক্ষ',
        present: 8,
        total: 10,
        decision: 'শীতবস্ত্র তহবিল থেকে ৩০টি কম্বল বিতরণের সিদ্ধান্ত গৃহীত হয়েছে।',
      },
      {
        id: 'mt2',
        title: 'ক্রীড়া টুর্নামেন্ট প্রস্তুতি সভা (ডেমো)',
        date: '১২ ডিসেম্বর',
        time: 'বিকাল ৫:০০',
        venue: 'খেলার মাঠ প্যাভিলিয়ন',
        present: 7,
        total: 10,
        decision: '৪টি দলের সমন্বয়ে নকআউট ফুটবল প্রতিযোগিতা আয়োজনের অনুমোদন।',
      },
    ],
    events: [
      {
        id: 'ev1',
        title: 'শীতবস্ত্র বিতরণ কর্মসূচি (ডেমো)',
        date: '০৩ জানুয়ারি',
        time: 'সকাল ৯:০০',
        location: 'কেন্দ্রীয় মাঠ প্রাঙ্গণ',
        rsvpCount: 9,
        status: 'upcoming',
      },
      {
        id: 'ev2',
        title: 'প্রীতি ফুটবল ম্যাচ (ডেমো)',
        date: '১০ জানুয়ারি',
        time: 'বিকাল ৩:৩০',
        location: 'মডেল স্কুল মাঠ',
        rsvpCount: 10,
        status: 'upcoming',
      },
      {
        id: 'ev3',
        title: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় (ডেমো)',
        date: '০৫ ডিসেম্বর',
        time: 'সকাল ১০:০০',
        location: 'ক্লাব চত্বর',
        rsvpCount: 8,
        status: 'done',
      },
    ],
    posts: [
      {
        id: 'p1',
        author: 'ফারহানা আক্তার (ডেমো)',
        authorRole: ClubRole.SOCIAL_WELFARE_SECRETARY,
        time: '২ ঘণ্টা আগে',
        kind: 'report',
        title: 'শীতবস্ত্র বিতরণ প্রস্তুতি প্রতিবেদন (ডেমো)',
        body: '৩০টি পরিবারের তালিকা চূড়ান্ত করা হয়েছে। স্বেচ্ছাসেবক দল সকাল ৮:৩০টায় উপস্থিত থাকবেন।',
        likes: 9,
        comments: 3,
      },
      {
        id: 'p2',
        author: 'মাহমুদুল হাসান (ডেমো)',
        authorRole: ClubRole.SPORTS_SECRETARY,
        time: 'গতকাল',
        kind: 'post',
        title: 'জানুয়ারি ফুটবল টুর্নামেন্টের দল ঘোষণা (ডেমো)',
        body: 'ক্লাবের ২টি দল অনুশীলন শুরু করেছে। আগ্রহী সদস্যরা ক্রীড়া সম্পাদকের সাথে যোগাযোগ করুন।',
        likes: 11,
        comments: 4,
      },
      {
        id: 'p3',
        author: 'রাশেদ করিম (ডেমো)',
        authorRole: ClubRole.CASHIER,
        time: '৩ দিন আগে',
        kind: 'report',
        title: 'ডিসেম্বর মাসের তহবিল সারাংশ (ডেমো)',
        body: 'মোট আয় ১৮,৬০০ টাকা এবং অনুমোদিত ব্যয় ৬,৮০০ টাকা। স্বচ্ছতা বজায় রাখতে ভাউচার যুক্ত করা হয়েছে।',
        likes: 8,
        comments: 2,
      },
    ],
    chatMessages: [
      {
        id: 'c1',
        room: 'general',
        sender: 'তানভীর আহমেদ (ডেমো)',
        role: ClubRole.PRESIDENT,
        online: true,
        time: '১০:১৫',
        text: 'আসসালামু আলাইকুম সবাই, শুক্রবারের সভায় সবাই সময়মতো থাকবেন।',
      },
      {
        id: 'c2',
        room: 'general',
        sender: 'ফারহানা আক্তার (ডেমো)',
        role: ClubRole.SOCIAL_WELFARE_SECRETARY,
        online: true,
        time: '১০:১৮',
        text: 'কম্বল প্যাকেজিংয়ের কাজ প্রায় শেষ।',
      },
      {
        id: 'c3',
        room: 'general',
        sender: 'সাকিবুল আলম (ডেমো)',
        role: ClubRole.MEMBER,
        online: false,
        time: '১০:২২',
        text: 'ইনশাআল্লাহ আমি সকাল ৯টার আগেই মাঠে থাকব।',
      },
      {
        id: 'c4',
        room: 'committee',
        sender: 'রাশেদ করিম (ডেমো)',
        role: ClubRole.CASHIER,
        online: true,
        time: '১১:০৫',
        text: 'শীতবস্ত্র ভাউচারটি অনুমোদনের জন্য জমা দিয়েছি।',
      },
      {
        id: 'c5',
        room: 'committee',
        sender: 'নাফিসা ইসলাম (ডেমো)',
        role: ClubRole.GENERAL_SECRETARY,
        online: true,
        time: '১১:১০',
        text: 'সভায় অনুমোদনের আগে তালিকাটি আরেকবার মিলিয়ে নেব।',
      },
    ],
    inventory: [
      { id: 'i1', name: 'ম্যাচ ফুটবল (ডেমো)', category: 'ক্রীড়া', total: 6, available: 4, issued: 1, repair: 1 },
      { id: 'i2', name: 'ক্রিকেট ব্যাট (ডেমো)', category: 'ক্রীড়া', total: 4, available: 3, issued: 1, repair: 0 },
      { id: 'i3', name: 'জার্সি সেট (ডেমো)', category: 'পোশাক', total: 18, available: 12, issued: 6, repair: 0 },
      { id: 'i4', name: 'মাইক ও সাউন্ড সিস্টেম (ডেমো)', category: 'ইভেন্ট', total: 2, available: 2, issued: 0, repair: 0 },
      { id: 'i5', name: 'ফার্স্ট এইড বক্স (ডেমো)', category: 'জরুরি', total: 2, available: 1, issued: 1, repair: 0 },
    ],
    matches: [
      { id: 'ma1', title: 'উদ্বোধনী প্রীতি ম্যাচ (ডেমো)', opponent: 'সূর্যমুখী ক্লাব (ডেমো)', date: '১০ জানুয়ারি', venue: 'মডেল স্কুল মাঠ', score: 'আসন্ন', status: 'upcoming' },
      { id: 'ma2', title: 'বিজয় দিবস কাপ (ডেমো)', opponent: 'প্রগতি সংঘ (ডেমো)', date: '১৬ ডিসেম্বর', venue: 'কেন্দ্রীয় মাঠ', score: '৩ - ১', status: 'won' },
      { id: 'ma3', title: 'সৌহার্দ্য ম্যাচ (ডেমো)', opponent: 'নবীন ক্লাব (ডেমো)', date: '০২ ডিসেম্বর', venue: 'কলেজ মাঠ', score: '১ - ১', status: 'draw' },
    ],
    teams: [
      { id: 't1', name: 'ডেমো একাদশ সবুজ', captain: 'মাহমুদুল হাসান', players: 11, played: 6, won: 4 },
      { id: 't2', name: 'ডেমো একাদশ সাদা', captain: 'সাকিবুল আলম', players: 11, played: 5, won: 3 },
    ],
    socialCases: [
      { id: 'sc1', title: 'শীতবস্ত্র বিতরণ ২০২৬ (ডেমো)', type: 'relief', beneficiary: '৩০ পরিবার', status: 'ongoing', amount: 7500, volunteers: 8 },
      { id: 'sc2', title: 'জরুরি চিকিৎসা সহায়তা (ডেমো)', type: 'aid', beneficiary: 'স্থানীয় শিক্ষার্থী', status: 'done', amount: 4000, volunteers: 3 },
      { id: 'sc3', title: 'স্বেচ্ছায় রক্তদান শিবির (ডেমো)', type: 'blood', beneficiary: '২৪ ব্যাগ সংগৃহীত', status: 'done', volunteers: 10 },
    ],
    applications: [
      { id: 'ap1', name: 'মেহেদী হাসান (ডেমো)', phone: '01700-000021', bloodGroup: 'B+', area: 'মিরপুর, ঢাকা', date: '২৭ ডিসেম্বর', type: 'member' },
      { id: 'ap2', name: 'নুসরাত জাহান (ডেমো)', phone: '01700-000022', bloodGroup: 'O+', area: 'উত্তরা, ঢাকা', date: '২৬ ডিসেম্বর', type: 'member' },
      { id: 'ap3', name: 'শীতবস্ত্র ভাউচার অনুমোদন (ডেমো)', phone: 'রাশেদ করিম', bloodGroup: '', area: 'সামাজিক কল্যাণ তহবিল', date: '২০ ডিসেম্বর', type: 'expense', amount: 7500, note: '৩০টি কম্বল ক্রয়' },
    ],
    tasks: [
      { id: 'tk1', title: 'সভার ব্যানার প্রস্তুত করা (ডেমো)', assignee: 'নাফিসা ইসলাম', due: '৩০ ডিসেম্বর', status: 'in_progress' },
      { id: 'tk2', title: 'বকেয়া চাঁদার রিমাইন্ডার পাঠানো (ডেমো)', assignee: 'রাশেদ করিম', due: '৩১ ডিসেম্বর', status: 'todo' },
      { id: 'tk3', title: 'কম্বল প্যাকেজিং সম্পন্ন করা (ডেমো)', assignee: 'ফারহানা আক্তার', due: '০২ জানুয়ারি', status: 'done' },
    ],
    permissionRows: [
      { module: 'সদস্য তালিকা ও যোগাযোগ', president: true, secretary: true, cashier: true, sports: true, social: true, member: true },
      { module: 'সদস্য অনুমোদন ও আবেদন', president: true, secretary: true, cashier: false, sports: false, social: false, member: false },
      { module: 'চাঁদা ও আয়-ব্যয় এন্ট্রি', president: true, secretary: false, cashier: true, sports: false, social: false, member: false },
      { module: 'ব্যয় অনুমোদন ও অ্যাক্সেস কন্ট্রোল', president: true, secretary: false, cashier: false, sports: false, social: false, member: false },
      { module: 'খেলা, দল ও ইনভেন্টরি', president: true, secretary: true, cashier: false, sports: true, social: false, member: false },
      { module: 'সামাজিক কল্যাণ ও ত্রাণ', president: true, secretary: true, cashier: false, sports: false, social: true, member: false },
      { module: 'কমিটি চ্যাট রুম', president: true, secretary: true, cashier: true, sports: true, social: true, member: false },
    ],
  };
}
