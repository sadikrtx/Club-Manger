import type { Timestamp } from 'firebase/firestore';
import type { AccessAction } from '../lib/accessControl';

export type ClubPostVisibility = 'club' | 'public';

export type ClubPostSourceType =
  | 'manual'
  | 'event'
  | 'match'
  | 'social'
  | 'milestone'
  | 'monthly_report'
  | 'report';

export type ReportTypeKey =
  | 'monthly_fund'
  | 'weekly'
  | 'dues'
  | 'income_expense'
  | 'fundraising'
  | 'event'
  | 'sports'
  | 'social'
  | 'inventory'
  | 'attendance'
  | 'members'
  | 'committee_performance'
  | 'achievements'
  | 'annual_audit'
  | 'expense_approvals';

export type ReportPeriodMode =
  | 'this_month'
  | 'last_month'
  | 'this_week'
  | 'last_week'
  | 'this_year'
  | 'custom';

export type ReportChartKind = 'bar' | 'donut' | 'line';

export interface ReportMetric {
  label: string;
  value: string;
  tone?: 'emerald' | 'rose' | 'amber' | 'slate' | 'blue';
}

export interface ReportSeriesItem {
  label: string;
  value: number;
  displayValue: string;
  color: string;
  secondaryValue?: number;
  secondaryDisplay?: string;
}

export interface UniversalReportPayload {
  reportType: ReportTypeKey;
  title: string;
  periodKey: string;
  periodLabel: string;
  generatedDate: string;
  isEmpty: boolean;
  emptyMessage?: string;
  chartKind: ReportChartKind;
  chartTitle: string;
  metrics: ReportMetric[];
  series: ReportSeriesItem[];
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface ReportTypeCatalogMeta {
  key: ReportTypeKey;
  title: string;
  iconName:
    | 'wallet'
    | 'calendar-range'
    | 'coins'
    | 'arrow-up-down'
    | 'heart-handshake'
    | 'calendar-heart'
    | 'trophy'
    | 'helping-hand'
    | 'package'
    | 'user-check'
    | 'users'
    | 'award'
    | 'medal'
    | 'landmark'
    | 'shield-check';
  defaultChartKind: ReportChartKind;
  moduleKey: string;
  altModuleKeys?: string[];
  allowedRoles: string[];
  isFinancialPrivate: boolean;
  supportsPeriod: boolean;
  defaultPeriodMode: ReportPeriodMode;
}

export const FINANCIAL_PRIVATE_REPORT_TYPES: ReportTypeKey[] = [
  'monthly_fund',
  'weekly',
  'dues',
  'income_expense',
  'annual_audit',
  'expense_approvals',
];

export const REPORT_CATALOG: ReportTypeCatalogMeta[] = [
  {
    key: 'monthly_fund',
    title: 'মাসিক তহবিল রিপোর্ট',
    iconName: 'wallet',
    defaultChartKind: 'bar',
    moduleKey: 'funds',
    altModuleKeys: ['finance'],
    allowedRoles: ['president', 'cashier'],
    isFinancialPrivate: true,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'weekly',
    title: 'সাপ্তাহিক রিপোর্ট',
    iconName: 'calendar-range',
    defaultChartKind: 'line',
    moduleKey: 'finance',
    altModuleKeys: ['funds', 'notices'],
    allowedRoles: ['president', 'cashier', 'general_secretary'],
    isFinancialPrivate: true,
    supportsPeriod: true,
    defaultPeriodMode: 'this_week',
  },
  {
    key: 'dues',
    title: 'চাঁদা আদায় রিপোর্ট',
    iconName: 'coins',
    defaultChartKind: 'donut',
    moduleKey: 'finance',
    allowedRoles: ['president', 'cashier'],
    isFinancialPrivate: true,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'income_expense',
    title: 'আয়-ব্যয় রিপোর্ট',
    iconName: 'arrow-up-down',
    defaultChartKind: 'bar',
    moduleKey: 'finance',
    altModuleKeys: ['funds'],
    allowedRoles: ['president', 'cashier'],
    isFinancialPrivate: true,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'fundraising',
    title: 'তহবিল সংগ্রহ ও দাতা রিপোর্ট',
    iconName: 'heart-handshake',
    defaultChartKind: 'bar',
    moduleKey: 'funds',
    altModuleKeys: ['finance', 'social'],
    allowedRoles: ['president', 'cashier', 'general_secretary', 'social_welfare_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'event',
    title: 'অনুষ্ঠান রিপোর্ট',
    iconName: 'calendar-heart',
    defaultChartKind: 'bar',
    moduleKey: 'events',
    allowedRoles: ['president', 'general_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'sports',
    title: 'খেলা / টুর্নামেন্ট রিপোর্ট',
    iconName: 'trophy',
    defaultChartKind: 'donut',
    moduleKey: 'sports',
    allowedRoles: ['president', 'sports_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'social',
    title: 'সামাজিক কাজ রিপোর্ট',
    iconName: 'helping-hand',
    defaultChartKind: 'bar',
    moduleKey: 'social',
    allowedRoles: ['president', 'social_welfare_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'inventory',
    title: 'ইনভেন্টরি রিপোর্ট',
    iconName: 'package',
    defaultChartKind: 'donut',
    moduleKey: 'inventory',
    allowedRoles: ['president', 'sports_secretary', 'general_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: false,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'attendance',
    title: 'হাজিরা রিপোর্ট',
    iconName: 'user-check',
    defaultChartKind: 'donut',
    moduleKey: 'notices',
    allowedRoles: ['president', 'general_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'members',
    title: 'সদস্য রিপোর্ট',
    iconName: 'users',
    defaultChartKind: 'donut',
    moduleKey: 'members',
    allowedRoles: ['president', 'general_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'committee_performance',
    title: 'কমিটি / পদবী মাসিক রিপোর্ট',
    iconName: 'award',
    defaultChartKind: 'bar',
    moduleKey: 'members',
    altModuleKeys: ['notices', 'settings'],
    allowedRoles: ['president', 'general_secretary'],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
  {
    key: 'achievements',
    title: 'অর্জন রিপোর্ট',
    iconName: 'medal',
    defaultChartKind: 'bar',
    moduleKey: 'gallery',
    altModuleKeys: ['sports', 'members'],
    allowedRoles: [
      'president',
      'general_secretary',
      'sports_secretary',
      'social_welfare_secretary',
    ],
    isFinancialPrivate: false,
    supportsPeriod: true,
    defaultPeriodMode: 'this_year',
  },
  {
    key: 'annual_audit',
    title: 'বার্ষিক অডিট রিপোর্ট',
    iconName: 'landmark',
    defaultChartKind: 'bar',
    moduleKey: 'finance',
    altModuleKeys: ['funds'],
    allowedRoles: ['president', 'cashier'],
    isFinancialPrivate: true,
    supportsPeriod: true,
    defaultPeriodMode: 'this_year',
  },
  {
    key: 'expense_approvals',
    title: 'খরচের অনুমোদন রিপোর্ট',
    iconName: 'shield-check',
    defaultChartKind: 'donut',
    moduleKey: 'finance',
    allowedRoles: ['president', 'cashier'],
    isFinancialPrivate: true,
    supportsPeriod: true,
    defaultPeriodMode: 'this_month',
  },
];

export const REPORT_CATALOG_MAP: Record<ReportTypeKey, ReportTypeCatalogMeta> = REPORT_CATALOG.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<ReportTypeKey, ReportTypeCatalogMeta>,
);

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
  reportPayload?: UniversalReportPayload;
  reportModule?: string;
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
    label: 'রিপোর্ট',
    className: 'bg-[#065F46] text-white dark:bg-emerald-500/30 dark:text-emerald-100',
  },
  report: {
    label: 'রিপোর্ট',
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

export function canPublishReportType(
  role: string | undefined | null,
  reportType: ReportTypeKey,
  accessCan?: (moduleKey: string, action: AccessAction) => boolean,
  isSuperAdmin = false,
): boolean {
  if (isSuperAdmin || role === 'president') return true;
  const meta = REPORT_CATALOG_MAP[reportType];
  if (!meta) return false;
  if (role && meta.allowedRoles.includes(role)) return true;
  if (accessCan) {
    if (accessCan(meta.moduleKey, 'create')) return true;
    if (meta.altModuleKeys?.some((alt) => accessCan(alt, 'create'))) return true;
  }
  return false;
}
