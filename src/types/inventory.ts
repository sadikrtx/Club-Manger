import type { Timestamp } from 'firebase/firestore';
import type { PaymentMethod } from './finance';

export const DEFAULT_INVENTORY_CATEGORIES = [
  'ক্রিকেট',
  'ফুটবল',
  'চেয়ার/টেবিল',
  'সাউন্ড সিস্টেম',
  'আসবাবপত্র',
  'লাইট/ডেকোরেশন',
  'ইলেকট্রনিক্স',
  'সাধারণ',
  'অন্যান্য',
] as const;

export const INVENTORY_EXPENSE_CATEGORY = 'খেলার জিনিস ও সম্পদ';
export const INVENTORY_REPAIR_CATEGORY = 'মেরামত';

export const INVENTORY_LIMITS = {
  NAME_MAX: 120,
  CATEGORY_MAX: 60,
  LOCATION_MAX: 160,
  NOTE_MAX: 500,
  PURPOSE_MAX: 200,
  VENDOR_MAX: 120,
  DESCRIPTION_MAX: 300,
  REASON_MAX: 300,
  PHOTO_DATA_URL_MAX: 240000,
} as const;

export type InventoryIssueStatus = 'open' | 'returned' | 'lost' | 'damaged';
export type InventoryPurchasePaymentStatus =
  | 'paid'
  | 'pending_approval'
  | 'donation'
  | 'unlinked'
  | 'voided';
export type InventoryRepairPaymentStatus =
  | 'paid'
  | 'pending_approval'
  | 'free'
  | 'voided';

export const ISSUE_STATUS_META: Record<
  InventoryIssueStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  open: {
    label: 'বাইরে আছে',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  returned: {
    label: 'ফেরত এসেছে',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  damaged: {
    label: 'নষ্টসহ বন্ধ',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  lost: {
    label: 'হারিয়েছে',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};

export const PURCHASE_PAYMENT_META: Record<
  InventoryPurchasePaymentStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  paid: {
    label: 'পরিশোধিত',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  pending_approval: {
    label: 'অনুমোদন ও পরিশোধ বাকি',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
  },
  donation: {
    label: 'দান',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-800',
  },
  unlinked: {
    label: 'হিসাব ছাড়া',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
  },
  voided: {
    label: 'লেনদেন বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};

export const REPAIR_PAYMENT_META: Record<
  InventoryRepairPaymentStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  paid: {
    label: 'পরিশোধিত',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  pending_approval: {
    label: 'অনুমোদন ও পরিশোধ বাকি',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
  },
  free: {
    label: 'বিনা খরচে মেরামত',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  voided: {
    label: 'লেনদেন বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};

export interface InventoryItemRecord {
  id: string;
  name: string;
  category: string;
  totalQty: number;
  goodQty: number;
  repairQty: number;
  damagedQty: number;
  minStockLevel: number | null;
  location: string;
  note: string;
  hasPhoto: boolean;
  archived: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryIssueEvent {
  date: string;
  goodQty: number;
  repairQty: number;
  damagedQty: number;
  lostQty: number;
  note: string;
  recordedBy: string;
  recordedByName: string;
  recordedAtMs: number;
}

export interface InventoryIssueRecord {
  id: string;
  itemId: string;
  itemName: string;
  itemCategory: string;
  qtyIssued: number;
  qtyReturnedGood: number;
  qtyReturnedRepair: number;
  qtyReturnedDamaged: number;
  qtyLost: number;
  qtyOpen: number;
  memberId: string;
  memberName: string;
  memberMobile: string;
  playerId: string;
  playerLabel: string;
  issuedDate: string;
  dueDate: string;
  purpose: string;
  matchId: string;
  matchName: string;
  status: InventoryIssueStatus;
  events: InventoryIssueEvent[];
  issuedBy: string;
  issuedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryPurchaseRecord {
  id: string;
  itemId: string;
  itemName: string;
  qty: number;
  date: string;
  vendor: string;
  unitPrice: number;
  totalPrice: number;
  isDonation: boolean;
  paymentStatus: InventoryPurchasePaymentStatus;
  paymentMethod: '' | PaymentMethod;
  moneyEntryId: string;
  expenseRequestId: string;
  stockApplied: boolean;
  fundId: string;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryRepairRecord {
  id: string;
  itemId: string;
  itemName: string;
  qty: number;
  description: string;
  cost: number;
  date: string;
  vendor: string;
  paymentStatus: InventoryRepairPaymentStatus;
  paymentMethod: '' | PaymentMethod;
  moneyEntryId: string;
  expenseRequestId: string;
  stockApplied: boolean;
  fundId: string;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventoryAdjustmentRecord {
  id: string;
  itemId: string;
  itemName: string;
  beforeTotal: number;
  beforeGood: number;
  beforeRepair: number;
  beforeDamaged: number;
  afterTotal: number;
  afterGood: number;
  afterRepair: number;
  afterDamaged: number;
  reason: string;
  actorUid: string;
  actorName: string;
  createdAt?: Timestamp | null;
}

export interface InventoryBuyListItemRecord {
  id: string;
  name: string;
  qty: number;
  category: string;
  note: string;
  status: 'pending' | 'bought';
  linkedItemId: string;
  createdBy: string;
  createdByName: string;
  boughtBy: string;
  boughtByName: string;
  boughtAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InventorySummaryStats {
  itemTypes: number;
  totalQty: number;
  outQty: number;
  repairQty: number;
  overdueCount: number;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateOutQty(itemId: string, issues: InventoryIssueRecord[]): number {
  let sum = 0;
  for (const issue of issues) {
    if (issue.itemId === itemId && issue.status === 'open' && issue.qtyOpen > 0) {
      sum += issue.qtyOpen;
    }
  }
  return sum;
}

export function calculateOnHandQty(
  item: Pick<InventoryItemRecord, 'id' | 'goodQty'>,
  issues: InventoryIssueRecord[],
): number {
  const out = calculateOutQty(item.id, issues);
  return Math.max(0, item.goodQty - out);
}

export function isItemLowStock(
  item: InventoryItemRecord,
  issues: InventoryIssueRecord[],
): boolean {
  if (item.archived) return false;
  if (item.minStockLevel === null || item.minStockLevel === undefined) return false;
  return calculateOnHandQty(item, issues) <= item.minStockLevel;
}

export function getOverdueDays(dueDateIso: string, todayIso = getLocalTodayIso()): number {
  if (!dueDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dueDateIso)) return 0;
  if (dueDateIso >= todayIso) return 0;
  const dueMs = new Date(`${dueDateIso}T00:00:00`).getTime();
  const todayMs = new Date(`${todayIso}T00:00:00`).getTime();
  const diff = Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export function isIssueOverdue(
  issue: Pick<InventoryIssueRecord, 'status' | 'qtyOpen' | 'dueDate'>,
  todayIso = getLocalTodayIso(),
): boolean {
  return (
    issue.status === 'open' &&
    issue.qtyOpen > 0 &&
    getOverdueDays(issue.dueDate, todayIso) > 0
  );
}

export function getItemConditionBadge(item: InventoryItemRecord): {
  label: string;
  badgeBg: string;
  badgeText: string;
} {
  if (item.totalQty === 0) {
    return {
      label: 'স্টক খালি',
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-700',
    };
  }
  if (item.repairQty > 0) {
    return {
      label: 'মেরামত দরকার',
      badgeBg: 'bg-amber-100',
      badgeText: 'text-amber-800',
    };
  }
  if (item.goodQty === 0 && item.damagedQty > 0) {
    return {
      label: 'নষ্ট',
      badgeBg: 'bg-rose-100',
      badgeText: 'text-rose-800',
    };
  }
  return {
    label: 'ভালো',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  };
}

export function getInventorySummary(
  items: InventoryItemRecord[],
  issues: InventoryIssueRecord[],
): InventorySummaryStats {
  const activeItems = items.filter((it) => !it.archived);
  const activeIds = new Set(activeItems.map((it) => it.id));
  const todayIso = getLocalTodayIso();

  let totalQty = 0;
  let repairQty = 0;
  for (const it of activeItems) {
    totalQty += it.totalQty;
    repairQty += it.repairQty;
  }

  let outQty = 0;
  let overdueCount = 0;
  for (const iss of issues) {
    if (iss.status === 'open' && iss.qtyOpen > 0) {
      if (activeIds.has(iss.itemId)) {
        outQty += iss.qtyOpen;
      }
      if (getOverdueDays(iss.dueDate, todayIso) > 0) {
        overdueCount += 1;
      }
    }
  }

  return {
    itemTypes: activeItems.length,
    totalQty,
    outQty,
    repairQty,
    overdueCount,
  };
}
