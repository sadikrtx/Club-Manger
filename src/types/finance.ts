import type { Timestamp } from 'firebase/firestore';

export enum MoneyEntryType {
  INCOME = 'income',
  EXPENSE = 'expense',
  DONATION = 'donation',
  CHANDA = 'chanda',
  TRANSFER = 'transfer',
  OPENING = 'opening',
}

export enum MoneyEntryStatus {
  ACTIVE = 'active',
  VOIDED = 'voided',
}

export type PaymentMethod = 'Cash' | 'bKash' | 'Nagad' | 'Bank';

export type FundColor =
  | 'emerald'
  | 'blue'
  | 'amber'
  | 'orange'
  | 'rose'
  | 'sky'
  | 'teal';

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'bKash', 'Nagad', 'Bank'];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  Cash: 'নগদ',
  bKash: 'bKash',
  Nagad: 'Nagad',
  Bank: 'ব্যাংক',
};

export function getPaymentMethodLabel(method?: string): string {
  if (!method) return '';
  if (method in PAYMENT_METHOD_LABELS) {
    return PAYMENT_METHOD_LABELS[method as PaymentMethod];
  }
  return method;
}

export const FUND_COLORS: Record<
  FundColor,
  { label: string; circleBg: string; circleText: string; dot: string }
> = {
  emerald: {
    label: 'সবুজ',
    circleBg: 'bg-emerald-100',
    circleText: 'text-emerald-700',
    dot: 'bg-emerald-600',
  },
  teal: {
    label: 'টিল',
    circleBg: 'bg-teal-100',
    circleText: 'text-teal-700',
    dot: 'bg-teal-600',
  },
  blue: {
    label: 'নীল',
    circleBg: 'bg-blue-100',
    circleText: 'text-blue-700',
    dot: 'bg-blue-600',
  },
  sky: {
    label: 'আকাশি',
    circleBg: 'bg-sky-100',
    circleText: 'text-sky-700',
    dot: 'bg-sky-600',
  },
  amber: {
    label: 'হলুদ',
    circleBg: 'bg-amber-100',
    circleText: 'text-amber-700',
    dot: 'bg-amber-600',
  },
  orange: {
    label: 'কমলা',
    circleBg: 'bg-orange-100',
    circleText: 'text-orange-700',
    dot: 'bg-orange-600',
  },
  rose: {
    label: 'গোলাপি',
    circleBg: 'bg-rose-100',
    circleText: 'text-rose-700',
    dot: 'bg-rose-600',
  },
};

export const FUND_COLOR_LIST: FundColor[] = [
  'emerald',
  'amber',
  'orange',
  'rose',
  'blue',
  'sky',
  'teal',
];

export const ENTRY_TYPE_META: Record<
  MoneyEntryType,
  { label: string; shortLabel: string; badgeBg: string; badgeText: string }
> = {
  [MoneyEntryType.INCOME]: {
    label: 'আয়',
    shortLabel: 'আয়',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [MoneyEntryType.EXPENSE]: {
    label: 'ব্যয়',
    shortLabel: 'ব্যয়',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [MoneyEntryType.DONATION]: {
    label: 'অনুদান',
    shortLabel: 'অনুদান',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-800',
  },
  [MoneyEntryType.CHANDA]: {
    label: 'চাঁদা',
    shortLabel: 'চাঁদা',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  [MoneyEntryType.TRANSFER]: {
    label: 'তহবিল স্থানান্তর',
    shortLabel: 'স্থানান্তর',
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-800',
  },
  [MoneyEntryType.OPENING]: {
    label: 'শুরুর ব্যালেন্স',
    shortLabel: 'শুরুর ব্যালেন্স',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
};

export const DEFAULT_INCOME_CATEGORIES = ['চাঁদা', 'অনুদান', 'অন্যান্য আয়'];
export const DEFAULT_EXPENSE_CATEGORIES = [
  'খেলাধুলা',
  'অনুষ্ঠান',
  'সামাজিক কাজ',
  'যাতায়াত',
  'খাবার',
  'মেরামত',
  'অন্যান্য খরচ',
];

export const FINANCE_LIMITS = {
  FUND_NAME_MAX: 80,
  CATEGORY_NAME_MAX: 60,
  PERSON_NAME_MAX: 120,
  NOTE_MAX: 500,
  VOID_REASON_MAX: 300,
  RECEIPT_DATA_URL_MAX: 240000,
} as const;

export interface FundRecord {
  id: string;
  name: string;
  color: FundColor;
  isDefault: boolean;
  hasOpeningBalance: boolean;
  sortOrder: number;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const DEFAULT_FUNDS: FundRecord[] = [
  {
    id: 'main',
    name: 'মূল তহবিল',
    color: 'emerald',
    isDefault: true,
    hasOpeningBalance: false,
    sortOrder: 1,
    createdBy: 'system',
    updatedBy: 'system',
  },
  {
    id: 'emergency',
    name: 'জরুরি তহবিল',
    color: 'amber',
    isDefault: true,
    hasOpeningBalance: false,
    sortOrder: 2,
    createdBy: 'system',
    updatedBy: 'system',
  },
  {
    id: 'sports',
    name: 'খেলার তহবিল',
    color: 'orange',
    isDefault: true,
    hasOpeningBalance: false,
    sortOrder: 3,
    createdBy: 'system',
    updatedBy: 'system',
  },
  {
    id: 'social',
    name: 'সামাজিক তহবিল',
    color: 'rose',
    isDefault: true,
    hasOpeningBalance: false,
    sortOrder: 4,
    createdBy: 'system',
    updatedBy: 'system',
  },
];

export interface MoneyCategoryRecord {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  createdBy: string;
  createdAt?: Timestamp;
}

export interface ChandaSettingsRecord {
  amount: number;
  fundId: string;
  effectiveFromMonth: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface MoneyEntryRecord {
  id: string;
  type: MoneyEntryType;
  amount: number;
  date: string;
  fundId: string;
  toFundId: string;
  category: string;
  personName: string;
  memberId: string;
  chandaMonth: string;
  paymentMethod: PaymentMethod;
  note: string;
  hasReceipt: boolean;
  status: MoneyEntryStatus;
  voidReason: string;
  voidedBy: string;
  voidedAt?: Timestamp;
  createdBy: string;
  createdByName: string;
  updatedBy: string;
  requestId?: string;
  isPresidentDirectExpense?: boolean;
  eventId?: string;
  eventName?: string;
  matchId?: string;
  matchName?: string;
  inventoryItemId?: string;
  inventoryItemName?: string;
  inventoryPurchaseId?: string;
  inventoryRepairId?: string;
  inventoryActionQty?: number;
  aidCaseId?: string;
  aidCaseTitle?: string;
  donorAnonymous?: boolean;
  socialActivityId?: string;
  socialActivityName?: string;
  tournamentId?: string;
  tournamentName?: string;
  tournamentTeamId?: string;
  tournamentTeamName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MoneyEntryAuditRecord {
  id: string;
  entryId: string;
  action: 'edit' | 'void';
  actorUid: string;
  actorName: string;
  previousAmount: number;
  newAmount: number;
  summary: string;
  createdAt?: Timestamp;
}

export interface ChandaWaiverRecord {
  id: string;
  memberId: string;
  month: string;
  amount: number;
  reason: string;
  voidedBy: string;
  voidedByName: string;
  createdAt?: Timestamp;
}

export interface MoneyEntryFormInput {
  type: MoneyEntryType;
  amount: number;
  date: string;
  fundId: string;
  toFundId: string;
  category: string;
  personName: string;
  memberId: string;
  chandaMonth: string;
  paymentMethod: PaymentMethod;
  note: string;
  receiptDataUrl: string | null;
  receiptChanged: boolean;
  receiptRemoved: boolean;
  eventId?: string;
  eventName?: string;
  matchId?: string;
  matchName?: string;
  inventoryItemId?: string;
  inventoryItemName?: string;
  inventoryPurchaseId?: string;
  inventoryRepairId?: string;
  inventoryActionQty?: number;
  aidCaseId?: string;
  aidCaseTitle?: string;
  donorAnonymous?: boolean;
  socialActivityId?: string;
  socialActivityName?: string;
  tournamentId?: string;
  tournamentName?: string;
  tournamentTeamId?: string;
  tournamentTeamName?: string;
}

export const DEFAULT_APPROVAL_THRESHOLD = 500;

export enum ExpenseRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PAID = 'paid',
}

export const EXPENSE_REQUEST_STATUS_META: Record<
  ExpenseRequestStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [ExpenseRequestStatus.PENDING]: {
    label: 'অপেক্ষমাণ',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  [ExpenseRequestStatus.APPROVED]: {
    label: 'অনুমোদিত',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [ExpenseRequestStatus.REJECTED]: {
    label: 'বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [ExpenseRequestStatus.PAID]: {
    label: 'পরিশোধিত',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
};

export interface ApprovalSettingsRecord {
  threshold: number;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export type ExpenseRequesterRole =
  | 'cashier'
  | 'general_secretary'
  | 'sports_secretary'
  | 'social_welfare_secretary';

export interface ExpenseRequestRecord {
  id: string;
  amount: number;
  category: string;
  fundId: string;
  personName: string;
  reason: string;
  date: string;
  hasProof: boolean;
  status: ExpenseRequestStatus;
  requestedBy: string;
  requestedByName: string;
  requestedByRole: ExpenseRequesterRole;
  requestedAt?: Timestamp;
  approvedBy: string;
  approvedByName: string;
  approvedAt?: Timestamp;
  rejectedBy: string;
  rejectedByName: string;
  rejectReason: string;
  rejectedAt?: Timestamp;
  paidBy: string;
  paidByName: string;
  paidEntryId: string;
  paymentMethod: '' | PaymentMethod;
  paidAt?: Timestamp;
  resubmittedFromId: string;
  eventId?: string;
  eventName?: string;
  matchId?: string;
  matchName?: string;
  inventoryItemId?: string;
  inventoryItemName?: string;
  inventoryPurchaseId?: string;
  inventoryRepairId?: string;
  inventoryActionQty?: number;
  aidCaseId?: string;
  aidCaseTitle?: string;
  socialActivityId?: string;
  socialActivityName?: string;
  tournamentId?: string;
  tournamentName?: string;
  updatedAt?: Timestamp;
}

export interface ExpenseRequestFormInput {
  amount: number;
  category: string;
  fundId: string;
  personName: string;
  reason: string;
  date: string;
  proofDataUrl: string | null;
  resubmittedFromId?: string;
  eventId?: string;
  eventName?: string;
  matchId?: string;
  matchName?: string;
  inventoryItemId?: string;
  inventoryItemName?: string;
  inventoryPurchaseId?: string;
  inventoryRepairId?: string;
  inventoryActionQty?: number;
  aidCaseId?: string;
  aidCaseTitle?: string;
  socialActivityId?: string;
  socialActivityName?: string;
  tournamentId?: string;
  tournamentName?: string;
}

export type ReportPeriodPreset = 'this_month' | 'last_month' | 'this_year' | 'custom';
