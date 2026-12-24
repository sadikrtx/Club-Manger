import {
  ClipboardList,
  Crown,
  HeartHandshake,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  Building2,
  FileCheck2,
  Compass,
  Megaphone,
  Award,
  HandHeart,
  BookOpen,
  Scale,
  BadgeCheck,
  CalendarClock,
  type LucideIcon,
} from 'lucide-react';
import { ClubRole } from '../types/club';

export interface RoleDuty {
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface RoleMeta {
  id: ClubRole;
  label: string;
  dashboardTitle: string;
  dashboardSubtitle: string;
  icon: LucideIcon;
  circleBg: string;
  circleText: string;
  badgeText: string;
  badgeBg: string;
  duties: RoleDuty[];
}

export const ROLE_ORDER: ClubRole[] = [
  ClubRole.PRESIDENT,
  ClubRole.VICE_PRESIDENT,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.JOINT_SECRETARY,
  ClubRole.ASSISTANT_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.EXECUTIVE_MEMBER,
  ClubRole.MEMBER,
];

export const ROLE_META: Record<ClubRole, RoleMeta> = {
  [ClubRole.PRESIDENT]: {
    id: ClubRole.PRESIDENT,
    label: 'সভাপতি',
    dashboardTitle: 'সভাপতি ড্যাশবোর্ড',
    dashboardSubtitle: 'ক্লাবের সার্বিক নেতৃত্ব, অনুমোদন ও পরিচালনার দায়িত্ব আপনার হাতে।',
    icon: Crown,
    circleBg: 'bg-emerald-100',
    circleText: 'text-emerald-700',
    badgeText: 'text-emerald-800',
    badgeBg: 'bg-emerald-100/90',
    duties: [
      {
        title: 'অ্যাকাউন্ট অনুমোদন ও পদবি বণ্টন',
        description: 'নতুন আবেদন যাচাই করে অনুমোদন দিন, প্রত্যাখ্যান করুন অথবা নির্ধারিত ভূমিকা নির্ধারণ করুন।',
        icon: ShieldCheck,
      },
      {
        title: 'ক্লাব পরিচিতি ও নীতিমালা তদারকি',
        description: 'ক্লাবের অফিসিয়াল নাম, ঠিকানা, প্রতিষ্ঠার তারিখ, সম্পর্কে বিবরণ ও লোগো হালনাগাদ রাখুন।',
        icon: Building2,
      },
      {
        title: 'সার্বিক নেতৃত্ব ও সমন্বয়',
        description: 'ক্লাবের সকল সম্পাদকীয় দায়িত্বের মধ্যে শৃঙ্খলা, স্বচ্ছতা ও পারস্পরিক সমন্বয় নিশ্চিত করুন।',
        icon: Compass,
      },
      {
        title: 'সর্বশেষ সভাপতির সুরক্ষা',
        description: 'পদবি পরিবর্তনের সময় অন্তত একজন সক্রিয় সভাপতি থাকা সবসময় বাধ্যতামূলক থাকে।',
        icon: FileCheck2,
      },
    ],
  },
  [ClubRole.VICE_PRESIDENT]: {
    id: ClubRole.VICE_PRESIDENT,
    label: 'সহ-সভাপতি',
    dashboardTitle: 'সহ-সভাপতি ড্যাশবোর্ড',
    dashboardSubtitle: 'সভাপতির অনুপস্থিতিতে ও সাংগঠনিক কাজে নেতৃত্ব ও সহযোগিতা করুন।',
    icon: ShieldCheck,
    circleBg: 'bg-teal-100',
    circleText: 'text-teal-700',
    badgeText: 'text-teal-800',
    badgeBg: 'bg-teal-100/90',
    duties: [
      {
        title: 'সভাপতির সহযোগিতা',
        description: 'ক্লাবের নীতিমালা বাস্তবায়ন ও সভায় সভাপতির পাশে থেকে সমন্বয় করুন।',
        icon: ShieldCheck,
      },
      {
        title: 'সাংগঠনিক তদারকি',
        description: 'সদস্যদের সক্রিয় অংশগ্রহণ ও শৃঙ্খলা বজায় রাখতে সহযোগিতা করুন।',
        icon: Users,
      },
    ],
  },
  [ClubRole.GENERAL_SECRETARY]: {
    id: ClubRole.GENERAL_SECRETARY,
    label: 'সাধারণ সম্পাদক',
    dashboardTitle: 'সাধারণ সম্পাদক ড্যাশবোর্ড',
    dashboardSubtitle: 'ক্লাবের প্রশাসনিক সমন্বয় ও দাপ্তরিক কার্যক্রমের মূল কেন্দ্রবিন্দু।',
    icon: ClipboardList,
    circleBg: 'bg-blue-100',
    circleText: 'text-blue-700',
    badgeText: 'text-blue-800',
    badgeBg: 'bg-blue-100/90',
    duties: [
      {
        title: 'দাপ্তরিক নথি ও কার্যবিবরণী',
        description: 'ক্লাবের গুরুত্বপূর্ণ সিদ্ধান্ত, আলোচ্যসূচি ও দাপ্তরিক তথ্য সুশৃঙ্খলভাবে সংরক্ষণের প্রস্তুতি রাখুন।',
        icon: ClipboardList,
      },
      {
        title: 'সমন্বয় ও যোগাযোগ',
        description: 'সভাপতি ও অন্যান্য সম্পাদকদের সঙ্গে ক্লাবের নিয়মিত কার্যক্রম নিয়ে যোগাযোগ বজায় রাখুন।',
        icon: Megaphone,
      },
      {
        title: 'সময়ানুবর্তিতা ও শৃঙ্খলা',
        description: 'ক্লাবের নির্ধারিত কর্মসূচি ও দায়িত্বশীলদের মধ্যে কাজের ধারাবাহিকতা রক্ষা করুন।',
        icon: CalendarClock,
      },
    ],
  },
  [ClubRole.JOINT_SECRETARY]: {
    id: ClubRole.JOINT_SECRETARY,
    label: 'যুগ্ম সম্পাদক',
    dashboardTitle: 'যুগ্ম সম্পাদক ড্যাশবোর্ড',
    dashboardSubtitle: 'সাধারণ সম্পাদকের সাথে সমন্বয় করে ক্লাবের কার্যক্রম এগিয়ে নিন।',
    icon: ClipboardList,
    circleBg: 'bg-indigo-100',
    circleText: 'text-indigo-700',
    badgeText: 'text-indigo-800',
    badgeBg: 'bg-indigo-100/90',
    duties: [
      {
        title: 'সমন্বয় ও সহায়তা',
        description: 'নোটিশ, সভা ও সদস্যদের যোগাযোগে সাধারণ সম্পাদককে সহায়তা করুন।',
        icon: Megaphone,
      },
    ],
  },
  [ClubRole.ASSISTANT_SECRETARY]: {
    id: ClubRole.ASSISTANT_SECRETARY,
    label: 'সহকারী সম্পাদক',
    dashboardTitle: 'সহকারী সম্পাদক ড্যাশবোর্ড',
    dashboardSubtitle: 'ক্লাবের দাপ্তরিক ও সামাজিক আয়োজনে কার্যকর ভূমিকা রাখুন।',
    icon: ClipboardList,
    circleBg: 'bg-cyan-100',
    circleText: 'text-cyan-700',
    badgeText: 'text-cyan-800',
    badgeBg: 'bg-cyan-100/90',
    duties: [
      {
        title: 'আয়োজন ও সমন্বয়',
        description: 'সভা, অনুষ্ঠান ও সদস্য তালিকার কাজে সক্রিয়ভাবে সহায়তা করুন।',
        icon: CalendarClock,
      },
    ],
  },
  [ClubRole.CASHIER]: {
    id: ClubRole.CASHIER,
    label: 'ক্যাশিয়ার',
    dashboardTitle: 'ক্যাশিয়ার ড্যাশবোর্ড',
    dashboardSubtitle: 'ক্লাবের আর্থিক শৃঙ্খলা ও স্বচ্ছ হিসাব ব্যবস্থাপনার দায়িত্বপ্রাপ্ত।',
    icon: Wallet,
    circleBg: 'bg-amber-100',
    circleText: 'text-amber-700',
    badgeText: 'text-amber-800',
    badgeBg: 'bg-amber-100/90',
    duties: [
      {
        title: 'আর্থিক স্বচ্ছতা ও জবাবদিহিতা',
        description: 'ক্লাবের সকল আর্থিক লেনদেনে নির্ভুলতা, সততা ও স্পষ্ট প্রমাণ সংরক্ষণের নীতি অনুসরণ করুন।',
        icon: Scale,
      },
      {
        title: 'নিরাপদ হিসাব পরিকল্পনা',
        description: 'অনুমোদিত সিদ্ধান্ত ছাড়া কোনো খরচ না করা এবং প্রতিটি হিসাব যথাযথভাবে নথিভুক্ত রাখা আপনার মূল দায়িত্ব।',
        icon: Wallet,
      },
      {
        title: 'দায়িত্বশীল তহবিল সংরক্ষণ',
        description: 'সভাপতির সঙ্গে সমন্বয় করে ক্লাবের আর্থিক কাঠামো শক্তিশালী ও বিশ্বাসযোগ্য রাখুন।',
        icon: BadgeCheck,
      },
    ],
  },
  [ClubRole.SPORTS_SECRETARY]: {
    id: ClubRole.SPORTS_SECRETARY,
    label: 'ক্রীড়া সম্পাদক',
    dashboardTitle: 'ক্রীড়া সম্পাদক ড্যাশবোর্ড',
    dashboardSubtitle: 'ক্লাবের খেলাধুলা, শারীরিক সুস্থতা ও দলীয় চেতনার নেতৃত্ব আপনার হাতে।',
    icon: Trophy,
    circleBg: 'bg-orange-100',
    circleText: 'text-orange-700',
    badgeText: 'text-orange-800',
    badgeBg: 'bg-orange-100/90',
    duties: [
      {
        title: 'ক্রীড়া সংস্কৃতি গড়ে তোলা',
        description: 'ক্লাবের সবার মধ্যে সুস্থ প্রতিযোগিতা, সৌহার্দ্য ও দলগত খেলার মানসিকতা জাগ্রত রাখুন।',
        icon: Trophy,
      },
      {
        title: 'ন্যায্যতা ও খেলোয়াড়সুলভ আচরণ',
        description: 'প্রতিটি খেলায় নিয়ম-শৃঙ্খলা ও পারস্পরিক সম্মান বজায় রাখার নেতৃত্ব দিন।',
        icon: Award,
      },
      {
        title: 'সক্রিয় অংশগ্রহণ উৎসাহিত করা',
        description: 'নতুন ও অভিজ্ঞ সকলকে নিয়মিত খেলাধুলা ও শরীরচর্চায় অংশ নিতে অনুপ্রাণিত করুন।',
        icon: Users,
      },
    ],
  },
  [ClubRole.SOCIAL_WELFARE_SECRETARY]: {
    id: ClubRole.SOCIAL_WELFARE_SECRETARY,
    label: 'সমাজকল্যাণ সম্পাদক',
    dashboardTitle: 'সমাজকল্যাণ সম্পাদক ড্যাশবোর্ড',
    dashboardSubtitle: 'মানবিক সহায়তা, শিক্ষা ও সামাজিক দায়বদ্ধতার কাজে আপনি পথপ্রদর্শক।',
    icon: HeartHandshake,
    circleBg: 'bg-rose-100',
    circleText: 'text-rose-700',
    badgeText: 'text-rose-800',
    badgeBg: 'bg-rose-100/90',
    duties: [
      {
        title: 'মানবিক ও সামাজিক উদ্যোগ',
        description: 'এলাকার প্রয়োজন অনুযায়ী সহমর্মিতা ও কল্যাণমূলক কার্যক্রমের পরিকল্পনা সাজান।',
        icon: HandHeart,
      },
      {
        title: 'সহযোগিতা ও ঐক্য',
        description: 'ক্লাবের সকলকে সামাজিক সচেতনতা ও পরোপকারী কাজে একত্রিত হতে উদ্বুদ্ধ করুন।',
        icon: HeartHandshake,
      },
      {
        title: 'শিক্ষা ও সচেতনতা প্রসার',
        description: 'ছাত্রসমাজের ইতিবাচক ভূমিকা ও নৈতিক দায়িত্ববোধ তুলে ধরার চেষ্টা অব্যাহত রাখুন।',
        icon: BookOpen,
      },
    ],
  },
  [ClubRole.EXECUTIVE_MEMBER]: {
    id: ClubRole.EXECUTIVE_MEMBER,
    label: 'কার্যকরী সদস্য',
    dashboardTitle: 'কার্যকরী সদস্য ড্যাশবোর্ড',
    dashboardSubtitle: 'কমিটির সিদ্ধান্ত বাস্তবায়ন ও ক্লাবের উন্নয়নে সক্রিয় ভূমিকা রাখুন।',
    icon: Award,
    circleBg: 'bg-emerald-100',
    circleText: 'text-emerald-700',
    badgeText: 'text-emerald-800',
    badgeBg: 'bg-emerald-100/90',
    duties: [
      {
        title: 'সিদ্ধান্ত বাস্তবায়ন',
        description: 'সভার সিদ্ধান্ত ও ক্লাবের বিভিন্ন কর্মসূচি বাস্তবায়নে অংশ নিন।',
        icon: Users,
      },
    ],
  },
  [ClubRole.MEMBER]: {
    id: ClubRole.MEMBER,
    label: 'সদস্য',
    dashboardTitle: 'সদস্য ড্যাশবোর্ড',
    dashboardSubtitle: 'ক্লাবের প্রাণশক্তি হিসেবে গঠনমূলক অংশগ্রহণই আপনার সবচেয়ে বড় অবদান।',
    icon: UserCheck,
    circleBg: 'bg-sky-100',
    circleText: 'text-sky-700',
    badgeText: 'text-sky-800',
    badgeBg: 'bg-sky-100/90',
    duties: [
      {
        title: 'সক্রিয় অংশগ্রহণ ও সহযোগিতা',
        description: 'ক্লাবের সকল গঠনমূলক কাজে আন্তরিকভাবে অংশ নিন এবং দায়িত্বশীলদের সহযোগিতা করুন।',
        icon: Users,
      },
      {
        title: 'শৃঙ্খলা ও সৌহার্দ্য',
        description: 'ক্লাবের নিয়ম-নীতি মেনে চলুন এবং সবার সঙ্গে সম্মানজনক ও বন্ধুত্বপূর্ণ সম্পর্ক বজায় রাখুন।',
        icon: UserCheck,
      },
      {
        title: 'নিজের তথ্য হালনাগাদ রাখা',
        description: 'প্রোফাইল অংশে আপনার সঠিক মোবাইল নম্বর, রক্তের গ্রুপ ও ঠিকানা সংরক্ষণ করে রাখুন।',
        icon: BadgeCheck,
      },
    ],
  },
};

export function isClubRole(value: string | null | undefined): value is ClubRole {
  return Boolean(value && value in ROLE_META);
}
