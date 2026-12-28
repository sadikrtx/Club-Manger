import type { Timestamp } from 'firebase/firestore';

export type ClubPostVisibility = 'club' | 'public';

export type ClubPostSourceType =
  | 'manual'
  | 'event'
  | 'match'
  | 'social'
  | 'milestone'
  | 'monthly_report';

export interface MonthlyReportData {
  month: string;
  monthLabel: string;
  income: number;
  expense: number;
  balance: number;
  paidCount: number;
  unpaidCount: number;
  paidAmount: number;
  unpaidAmount: number;
  fundCount?: number;
}

export interface ClubPost {
  id: string;
  clubId: string;
  clubNameBn: string;
  clubSlug: string;
  clubLogoUrl: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  visibility: ClubPostVisibility;
  sourceType: ClubPostSourceType;
  sourceId: string;
  title: string;
  text: string;
  photoDataUrl: string;
  reportData?: MonthlyReportData;
  likeCount: number;
  commentCount: number;
  archived: boolean;
  archivedBy?: string;
  archivedReason?: string;
  archivedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ClubPostComment {
  id: string;
  postId: string;
  clubId: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  text: string;
  archived: boolean;
  archivedBy?: string;
  archivedReason?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const POST_SOURCE_META: Record<
  ClubPostSourceType,
  { label: string; className: string }
> = {
  manual: {
    label: 'পোস্ট',
    className: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  },
  event: {
    label: 'ইভেন্ট',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  match: {
    label: 'খেলা',
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200',
  },
  social: {
    label: 'সামাজিক কাজ',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  },
  milestone: {
    label: 'মাইলফলক',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  },
  monthly_report: {
    label: 'মাসিক রিপোর্ট',
    className: 'bg-[#065F46] text-white dark:bg-emerald-500/30 dark:text-emerald-100',
  },
};

export const FEED_POSTER_ROLES = [
  'president',
  'general_secretary',
  'cashier',
  'sports_secretary',
  'social_welfare_secretary',
];

export function canPostToClubFeed(role?: string | null): boolean {
  if (!role) return false;
  return FEED_POSTER_ROLES.includes(role);
}

export function canPublishMonthlyReport(role?: string | null): boolean {
  return role === 'president' || role === 'cashier';
}
