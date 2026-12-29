import { useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Armchair,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Gauge,
  HeartPulse,
  Lightbulb,
  MapPin,
  Package,
  Pencil,
  Phone,
  RotateCcw,
  Shield,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Trophy,
  User,
  Volume2,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { ExpenseRequestDetailSheet } from '../components/ExpenseRequestModals';
import {
  IssueFormSheet,
  ItemFormSheet,
  PurchaseFormSheet,
  RepairFormSheet,
  ReturnIssueSheet,
  StockAdjustSheet,
} from '../components/InventoryFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { useFinance } from '../context/FinanceContext';
import { useInventory } from '../context/InventoryContext';
import { formatDateShortBnEn, formatTimestampBnEn } from '../lib/datetime';
import { formatMoneyBn, toBanglaDigits } from '../lib/format';
import {
  MoneyEntryStatus,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import {
  PURCHASE_PAYMENT_META,
  REPAIR_PAYMENT_META,
  getOverdueDays,
  isItemLowStock,
  type InventoryIssueRecord,
  type InventoryItemRecord,
} from '../types/inventory';

interface InventoryItemDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

type TimelineFilter = 'all' | 'issue' | 'purchase' | 'repair' | 'adjust';

interface TimelineEvent {
  id: string;
  kind: 'issue' | 'return' | 'purchase' | 'repair' | 'adjust';
  sortKey: number;
  dateLabel: string;
  title: string;
  detail?: string;
  meta?: string;
  person?: string;
  amountLabel?: string;
  badge?: { label: string; className: string };
  linkedEntry?: MoneyEntryRecord;
  linkedReq?: ExpenseRequestRecord;
  memberId?: string;
  playerId?: string;
  playerLabel?: string;
  matchId?: string;
  matchName?: string;
  isVoided?: boolean;
}

function resolveItemIcon(item: Pick<InventoryItemRecord, 'name' | 'category'>): {
  Icon: LucideIcon;
  toneClass: string;
} {
  const text = `${item.name} ${item.category}`.toLowerCase();
  if (text.includes('পাম্প') || text.includes('মিটার') || text.includes('pump')) {
    return {
      Icon: Gauge,
      toneClass: 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60',
    };
  }
  if (text.includes('জার্সি') || text.includes('পোশাক') || text.includes('jersey')) {
    return {
      Icon: Shirt,
      toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    };
  }
  if (text.includes('মেডিকেল') || text.includes('ফার্স্ট') || text.includes('ব্লাড') || text.includes('প্রেসার')) {
    return {
      Icon: HeartPulse,
      toneClass: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
    };
  }
  if (text.includes('মাইক') || text.includes('সাউন্ড') || text.includes('মেগাফোন') || text.includes('প্লাগ')) {
    return {
      Icon: Volume2,
      toneClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60',
    };
  }
  if (text.includes('চেয়ার') || text.includes('টেবিল') || text.includes('আসবাব')) {
    return {
      Icon: Armchair,
      toneClass: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    };
  }
  if (text.includes('লাইট') || text.includes('ফ্লাডলাইট') || text.includes('ডেকোরেশন')) {
    return {
      Icon: Lightbulb,
      toneClass: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    };
  }
  if (text.includes('ক্রিকেট') || text.includes('ব্যাট') || text.includes('স্টাম্প')) {
    return {
      Icon: Shield,
      toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    };
  }
  if (text.includes('ফুটবল') || text.includes('গ্লাভস') || text.includes('ব্যাডমিন্টন') || text.includes('গোলপোস্ট')) {
    return {
      Icon: Trophy,
      toneClass: 'bg-emerald-50 text-[#065F46] border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    };
  }
  if (text.includes('ক্যারাম') || text.includes('দাবা') || text.includes('স্কোরবোর্ড')) {
    return {
      Icon: Award,
      toneClass: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60',
    };
  }
  return {
    Icon: Package,
    toneClass: 'bg-emerald-50 text-[#065F46] border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
  };
}

function formatItemCode(id: string): string {
  const m = /^inv-(\d+)$/i.exec(id);
  if (m) {
    return `INV-${m[1].padStart(3, '0')}`;
  }
  return id.toUpperCase().slice(0, 10);
}

function isoToSortMs(iso?: string, fallbackTs?: { toMillis?: () => number } | null): number {
  if (fallbackTs && typeof fallbackTs.toMillis === 'function') {
    try {
      return fallbackTs.toMillis();
    } catch {
      // fall through
    }
  }
  if (iso && /^\d{4}-\d{2}-\d{2}/.test(iso)) {
    const ms = new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

function getStockStatusBadge(
  lowStock: boolean,
  onHandQty: number,
  outQty: number,
  archived: boolean,
): { label: string; className: string; dotClass: string } {
  if (archived) {
    return {
      label: 'আর্কাইভ করা',
      className:
        'border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
      dotClass: 'bg-slate-500',
    };
  }
  if (lowStock || onHandQty === 0) {
    return {
      label: 'কিনতে হবে',
      className:
        'border border-amber-300/80 bg-amber-50 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-200',
      dotClass: 'bg-amber-500',
    };
  }
  if (outQty > 0) {
    return {
      label: 'বাইরে আছে',
      className:
        'border border-sky-200/90 bg-sky-50 text-sky-800 dark:border-sky-700/60 dark:bg-sky-950/60 dark:text-sky-200',
      dotClass: 'bg-sky-500',
    };
  }
  return {
    label: 'স্টকে আছে',
    className:
      'border border-emerald-200/90 bg-emerald-50 text-[#065F46] dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200',
    dotClass: 'bg-emerald-500',
  };
}

function getHonestConditionDisplay(item: InventoryItemRecord): {
  label: string;
  colorClass: string;
} {
  if (item.totalQty === 0) {
    return { label: 'স্টক খালি', colorClass: 'text-slate-600 dark:text-slate-300' };
  }
  if (item.repairQty > 0 && item.damagedQty > 0) {
    return {
      label: `মেরামত ${toBanglaDigits(item.repairQty)} · নষ্ট ${toBanglaDigits(item.damagedQty)}`,
      colorClass: 'text-amber-700 dark:text-amber-300',
    };
  }
  if (item.repairQty > 0) {
    return {
      label: `মেরামত দরকার (${toBanglaDigits(item.repairQty)})`,
      colorClass: 'text-amber-700 dark:text-amber-300',
    };
  }
  if (item.goodQty === 0 && item.damagedQty > 0) {
    return {
      label: `নষ্ট (${toBanglaDigits(item.damagedQty)}/${toBanglaDigits(item.totalQty)})`,
      colorClass: 'text-rose-700 dark:text-rose-300',
    };
  }
  if (item.damagedQty > 0) {
    return {
      label: `আংশিক নষ্ট (${toBanglaDigits(item.damagedQty)}/${toBanglaDigits(item.totalQty)})`,
      colorClass: 'text-amber-700 dark:text-amber-300',
    };
  }
  return { label: 'ভালো', colorClass: 'text-[#065F46] dark:text-emerald-300' };
}

export function InventoryItemDetailPage({ onToast }: InventoryItemDetailPageProps) {
  const { itemId } = useParams<{ itemId: string }>();
  const {
    activeItems,
    itemPhotoMap,
    issues,
    purchases,
    repairs,
    adjustments,
    loading,
    canEditInventory,
    canAdminInventory,
    getItemById,
    getOutQty,
    getOnHandQty,
    archiveItem,
  } = useInventory();
  const { entries, expenseRequests, getFundName } = useFinance();

  const holdersRef = useRef<HTMLElement>(null);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [editOpen, setEditOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [returningIssue, setReturningIssue] = useState<InventoryIssueRecord | null>(null);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [repairOpen, setRepairOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);

  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [selectedReq, setSelectedReq] = useState<ExpenseRequestRecord | null>(null);

  const item = itemId ? getItemById(itemId) : undefined;

  const entryMap = useMemo(() => {
    const map = new Map<string, MoneyEntryRecord>();
    entries.forEach((e) => map.set(e.id, e));
    return map;
  }, [entries]);

  const reqMap = useMemo(() => {
    const map = new Map<string, ExpenseRequestRecord>();
    expenseRequests.forEach((r) => map.set(r.id, r));
    return map;
  }, [expenseRequests]);

  const itemIssues = useMemo(
    () =>
      issues
        .filter((iss) => iss.itemId === itemId)
        .sort((a, b) => (b.issuedDate || '').localeCompare(a.issuedDate || '')),
    [issues, itemId],
  );

  const openItemIssues = useMemo(
    () =>
      itemIssues
        .filter((iss) => iss.status === 'open' && iss.qtyOpen > 0)
        .sort((a, b) => {
          const oa = getOverdueDays(a.dueDate);
          const ob = getOverdueDays(b.dueDate);
          if (oa !== ob) return ob - oa;
          return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
        }),
    [itemIssues],
  );

  const itemPurchases = useMemo(
    () =>
      purchases
        .filter((p) => p.itemId === itemId)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [purchases, itemId],
  );

  const itemRepairs = useMemo(
    () =>
      repairs
        .filter((r) => r.itemId === itemId)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [repairs, itemId],
  );

  const itemAdjustments = useMemo(
    () => adjustments.filter((a) => a.itemId === itemId),
    [adjustments, itemId],
  );

  const relatedItems = useMemo(() => {
    if (!item) return [];
    return activeItems
      .filter((other) => other.id !== item.id && other.category === item.category)
      .slice(0, 4);
  }, [activeItems, item]);

  const hasVoidedLinkedEntry = useMemo(() => {
    const purVoided = itemPurchases.some((p) => {
      if (!p.moneyEntryId) return false;
      return entryMap.get(p.moneyEntryId)?.status === MoneyEntryStatus.VOIDED;
    });
    const repVoided = itemRepairs.some((r) => {
      if (!r.moneyEntryId) return false;
      return entryMap.get(r.moneyEntryId)?.status === MoneyEntryStatus.VOIDED;
    });
    return purVoided || repVoided;
  }, [itemPurchases, itemRepairs, entryMap]);

  const timelineEvents = useMemo<TimelineEvent[]>(() => {
    const list: TimelineEvent[] = [];

    for (const p of itemPurchases) {
      const linkedEntry = p.moneyEntryId ? entryMap.get(p.moneyEntryId) : undefined;
      const linkedReq = p.expenseRequestId ? reqMap.get(p.expenseRequestId) : undefined;
      const isVoided = linkedEntry?.status === MoneyEntryStatus.VOIDED;
      const meta = PURCHASE_PAYMENT_META[isVoided ? 'voided' : p.paymentStatus];
      list.push({
        id: `pur-${p.id}`,
        kind: 'purchase',
        sortKey: isoToSortMs(p.date, p.createdAt),
        dateLabel: formatDateShortBnEn(p.date),
        title: `${p.isDonation ? 'অনুদান হিসেবে যুক্ত' : 'কেনাকাটা'} (+${toBanglaDigits(p.qty)}টি)`,
        detail: [
          p.vendor ? `${p.isDonation ? 'দাতা' : 'দোকান'}: ${p.vendor}` : '',
          !p.isDonation && p.fundId ? `তহবিল: ${getFundName(p.fundId)}` : '',
          !p.isDonation && p.unitPrice > 0 ? `একক: ${formatMoneyBn(p.unitPrice)}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        meta: p.note || undefined,
        person: p.createdByName,
        amountLabel: !p.isDonation && p.totalPrice > 0 ? formatMoneyBn(p.totalPrice) : undefined,
        badge: { label: meta.label, className: `${meta.badgeBg} ${meta.badgeText}` },
        linkedEntry,
        linkedReq,
        isVoided,
      });
    }

    for (const iss of itemIssues) {
      const overdueDays = iss.status === 'open' ? getOverdueDays(iss.dueDate) : 0;
      list.push({
        id: `iss-${iss.id}`,
        kind: 'issue',
        sortKey: isoToSortMs(iss.issuedDate, iss.createdAt),
        dateLabel: formatDateShortBnEn(iss.issuedDate),
        title: `${iss.memberName}-কে ইস্যু (${toBanglaDigits(iss.qtyIssued)}টি)`,
        detail: [
          iss.purpose || '',
          iss.dueDate ? `ফেরত: ${formatDateShortBnEn(iss.dueDate)}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        person: iss.issuedByName,
        memberId: iss.memberId,
        playerId: iss.playerId || undefined,
        playerLabel: iss.playerLabel || undefined,
        matchId: iss.matchId || undefined,
        matchName: iss.matchName || undefined,
        badge:
          overdueDays > 0
            ? {
                label: `মেয়াদোত্তীর্ণ ${toBanglaDigits(overdueDays)} দিন`,
                className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
              }
            : iss.status === 'open'
              ? {
                  label: 'বাইরে আছে',
                  className: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200',
                }
              : undefined,
      });

      if (iss.events && iss.events.length > 0) {
        iss.events.forEach((ev, idx) => {
          const breakdown = [
            ev.goodQty > 0 ? `ভালো ${toBanglaDigits(ev.goodQty)}` : '',
            ev.repairQty > 0 ? `মেরামত ${toBanglaDigits(ev.repairQty)}` : '',
            ev.damagedQty > 0 ? `নষ্ট ${toBanglaDigits(ev.damagedQty)}` : '',
            ev.lostQty > 0 ? `হারিয়েছে ${toBanglaDigits(ev.lostQty)}` : '',
          ]
            .filter(Boolean)
            .join(', ');
          list.push({
            id: `ret-${iss.id}-${idx}`,
            kind: 'return',
            sortKey: ev.recordedAtMs || isoToSortMs(ev.date),
            dateLabel: formatDateShortBnEn(ev.date),
            title: `${iss.memberName} থেকে ফেরত`,
            detail: breakdown,
            meta: ev.note || undefined,
            person: ev.recordedByName,
            memberId: iss.memberId,
          });
        });
      }
    }

    for (const r of itemRepairs) {
      const linkedEntry = r.moneyEntryId ? entryMap.get(r.moneyEntryId) : undefined;
      const linkedReq = r.expenseRequestId ? reqMap.get(r.expenseRequestId) : undefined;
      const isVoided = linkedEntry?.status === MoneyEntryStatus.VOIDED;
      const meta = REPAIR_PAYMENT_META[isVoided ? 'voided' : r.paymentStatus];
      list.push({
        id: `rep-${r.id}`,
        kind: 'repair',
        sortKey: isoToSortMs(r.date, r.createdAt),
        dateLabel: formatDateShortBnEn(r.date),
        title: `মেরামত (×${toBanglaDigits(r.qty)}টি)`,
        detail: [r.description, r.vendor ? `দোকান: ${r.vendor}` : ''].filter(Boolean).join(' · '),
        meta: r.note || undefined,
        person: r.createdByName,
        amountLabel: r.cost > 0 ? formatMoneyBn(r.cost) : undefined,
        badge: { label: meta.label, className: `${meta.badgeBg} ${meta.badgeText}` },
        linkedEntry,
        linkedReq,
        isVoided,
      });
    }

    for (const a of itemAdjustments) {
      const changes: string[] = [];
      if (a.beforeTotal !== a.afterTotal) {
        changes.push(`মোট ${toBanglaDigits(a.beforeTotal)}→${toBanglaDigits(a.afterTotal)}`);
      }
      if (a.beforeGood !== a.afterGood) {
        changes.push(`ভালো ${toBanglaDigits(a.beforeGood)}→${toBanglaDigits(a.afterGood)}`);
      }
      if (a.beforeRepair !== a.afterRepair) {
        changes.push(`মেরামত ${toBanglaDigits(a.beforeRepair)}→${toBanglaDigits(a.afterRepair)}`);
      }
      if (a.beforeDamaged !== a.afterDamaged) {
        changes.push(`নষ্ট ${toBanglaDigits(a.beforeDamaged)}→${toBanglaDigits(a.afterDamaged)}`);
      }
      list.push({
        id: `adj-${a.id}`,
        kind: 'adjust',
        sortKey: isoToSortMs(undefined, a.createdAt),
        dateLabel: a.createdAt ? formatTimestampBnEn(a.createdAt) : '—',
        title: 'মজুদ ও অবস্থা সংশোধন',
        detail: changes.join(' · ') || undefined,
        meta: a.reason,
        person: a.actorName,
      });
    }

    return list.sort((a, b) => b.sortKey - a.sortKey);
  }, [entryMap, getFundName, itemAdjustments, itemIssues, itemPurchases, itemRepairs, reqMap]);

  const filteredTimeline = useMemo(() => {
    if (timelineFilter === 'all') return timelineEvents;
    if (timelineFilter === 'issue') {
      return timelineEvents.filter((e) => e.kind === 'issue' || e.kind === 'return');
    }
    return timelineEvents.filter((e) => e.kind === timelineFilter);
  }, [timelineEvents, timelineFilter]);

  if (loading && !item) {
    return (
      <div className="mx-auto max-w-5xl">
        <SkeletonCards count={4} />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Link
          to="/sports/inventory"
          className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#10231C]/12 bg-white px-4 text-sm font-bold text-[#10231C] dark:border-emerald-800/40 dark:bg-[#0F2920] dark:text-emerald-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>জিনিসপত্র তালিকা</span>
        </Link>
        <div className="list-card rounded-[22px] p-8 text-center">
          <p className="text-base font-bold text-[#10231C] dark:text-emerald-50">
            জিনিসটি পাওয়া যায়নি
          </p>
        </div>
      </div>
    );
  }

  const photoUrl = item.hasPhoto ? itemPhotoMap[item.id] : null;
  const outQty = getOutQty(item.id);
  const onHandQty = getOnHandQty(item);
  const lowStock = isItemLowStock(item, issues);
  const statusBadge = getStockStatusBadge(lowStock, onHandQty, outQty, item.archived);
  const cond = getHonestConditionDisplay(item);
  const { Icon: ItemIcon, toneClass } = resolveItemIcon(item);

  const latestPurchase = itemPurchases[0] || null;
  const purchaseDateLabel = latestPurchase?.date
    ? formatDateShortBnEn(latestPurchase.date)
    : item.createdAt
      ? formatTimestampBnEn(item.createdAt).split(',')[1]?.trim() || formatTimestampBnEn(item.createdAt)
      : '—';
  const priceLabel = latestPurchase
    ? latestPurchase.isDonation
      ? 'অনুদান'
      : latestPurchase.unitPrice > 0
        ? `${formatMoneyBn(latestPurchase.unitPrice)} /টি`
        : latestPurchase.totalPrice > 0
          ? formatMoneyBn(latestPurchase.totalPrice)
          : '—'
    : '—';

  const totalBarDenom = Math.max(1, item.totalQty);
  const barSegments = [
    { key: 'stock', label: 'স্টকে', count: onHandQty, color: 'bg-[#059669]', text: 'text-[#065F46] dark:text-emerald-300' },
    { key: 'out', label: 'বাইরে', count: outQty, color: 'bg-sky-500', text: 'text-sky-700 dark:text-sky-300' },
    { key: 'repair', label: 'মেরামত', count: item.repairQty, color: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
    { key: 'damaged', label: 'নষ্ট', count: item.damagedQty, color: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-300' },
  ];

  const handleQuickReturn = () => {
    if (openItemIssues.length === 1) {
      setReturningIssue(openItemIssues[0]);
      return;
    }
    if (openItemIssues.length > 1) {
      holdersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleArchive = async () => {
    setArchiveBusy(true);
    try {
      await archiveItem(item, !item.archived);
      onToast(
        'success',
        item.archived
          ? 'জিনিসটি পুনরায় সক্রিয় করা হয়েছে।'
          : 'জিনিসটি আর্কাইভ করা হয়েছে।',
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'পরিবর্তন করা যায়নি।');
    } finally {
      setArchiveBusy(false);
    }
  };

  const showNote =
    Boolean(item.note && item.note.trim()) &&
    item.note.trim() !== 'সদস্যদের জন্য ইস্যুযোগ্য';

  const issueCountTotal = timelineEvents.filter(
    (e) => e.kind === 'issue' || e.kind === 'return',
  ).length;
  const purchaseCount = timelineEvents.filter((e) => e.kind === 'purchase').length;
  const repairCount = timelineEvents.filter((e) => e.kind === 'repair').length;
  const adjustCount = timelineEvents.filter((e) => e.kind === 'adjust').length;

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-8">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/sports/inventory"
          className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-sm font-bold text-[#10231C] hover:border-[#059669]/40 dark:border-emerald-800/40 dark:bg-[#0F2920] dark:text-emerald-50"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>জিনিসপত্র</span>
        </Link>

        <span className="font-mono text-xs font-bold tracking-wide text-[#47635A] dark:text-emerald-200/75">
          {formatItemCode(item.id)}
        </span>
      </div>

      {/* Voided-Entry Alert (only when genuinely voided) */}
      {hasVoidedLinkedEntry && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <p className="font-medium leading-relaxed">
            এই জিনিসের একটি যুক্ত লেনদেন বাতিল হয়েছে। “মজুদ ঠিক করুন” থেকে সংখ্যা যাচাই করুন।
          </p>
        </div>
      )}

      {/* Main Header + Compact Info Grid Card */}
      <section className="list-card overflow-hidden rounded-[22px]">
        <div className="p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {/* Large Rounded Photo or Category Icon */}
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={item.name}
                width={96}
                height={96}
                className="h-20 w-20 shrink-0 rounded-2xl border border-[#10231C]/10 object-cover sm:h-24 sm:w-24"
              />
            ) : (
              <div
                className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border sm:h-24 sm:w-24 ${toneClass}`}
              >
                <ItemIcon className="h-9 w-9 sm:h-11 sm:w-11" strokeWidth={1.85} />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-[#F3F6F5] px-2.5 py-0.5 text-[11px] font-bold text-[#10231C] dark:bg-emerald-950/70 dark:text-emerald-200">
                  {item.category}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.className}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dotClass}`} />
                  <span>{statusBadge.label}</span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                  #{formatItemCode(item.id)}
                </span>
              </div>

              <h1 className="break-words text-xl font-bold leading-snug text-[#10231C] sm:text-2xl dark:text-emerald-50">
                {item.name}
              </h1>

              {showNote && (
                <p className="text-xs leading-relaxed text-[#47635A] dark:text-emerald-200/80">
                  {item.note}
                </p>
              )}

              {lowStock && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    স্টক কম — সর্বনিম্ন সীমা {toBanglaDigits(item.minStockLevel ?? 0)}টি
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 8-cell Compact Info Grid */}
          <div className="mt-5 grid grid-cols-2 divide-x divide-y divide-[#10231C]/8 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6]/55 sm:grid-cols-4 dark:divide-emerald-800/35 dark:border-emerald-800/40 dark:bg-emerald-950/30">
            <div className="p-3">
              <p className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                মোট সংখ্যা
              </p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                {toBanglaDigits(item.totalQty)}টি
              </p>
            </div>
            <div className="p-3">
              <p className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                স্টকে
              </p>
              <p
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  onHandQty > 0
                    ? 'text-[#065F46] dark:text-emerald-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {toBanglaDigits(onHandQty)}টি
              </p>
            </div>
            <div className="p-3">
              <p className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                বাইরে
              </p>
              <p
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  outQty > 0
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-[#10231C] dark:text-emerald-50'
                }`}
              >
                {toBanglaDigits(outQty)}টি
              </p>
            </div>
            <div className="p-3">
              <p className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                অবস্থা
              </p>
              <p className={`mt-0.5 text-sm font-bold leading-snug ${cond.colorClass}`}>
                {cond.label}
              </p>
            </div>
            <div className="p-3">
              <p className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                কেনার তারিখ
              </p>
              <p className="mt-0.5 truncate text-sm font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                {purchaseDateLabel}
              </p>
            </div>
            <div className="p-3">
              <p className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                দাম
              </p>
              <p className="mt-0.5 truncate text-sm font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                {priceLabel}
              </p>
            </div>
            <div className="p-3">
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                <MapPin className="h-3 w-3 shrink-0" />
                <span>কোথায় রাখা আছে</span>
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-[#10231C] dark:text-emerald-50">
                {item.location || '—'}
              </p>
            </div>
            <div className="p-3">
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                <User className="h-3 w-3 shrink-0" />
                <span>দায়িত্বে</span>
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-[#10231C] dark:text-emerald-50">
                {item.createdByName || '—'}
              </p>
            </div>
          </div>

          {/* Compact Proportional Stock Split Bar */}
          {item.totalQty > 0 && (
            <div className="mt-3 space-y-1.5">
              <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-200/90 dark:bg-emerald-950">
                {barSegments
                  .filter((seg) => seg.count > 0)
                  .map((seg) => (
                    <div
                      key={seg.key}
                      className={`h-full ${seg.color}`}
                      style={{ width: `${(seg.count / totalBarDenom) * 100}%` }}
                      title={`${seg.label}: ${toBanglaDigits(seg.count)}টি`}
                    />
                  ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {barSegments.map((seg) => (
                    <span key={seg.key} className={`inline-flex items-center gap-1 tabular-nums ${seg.text}`}>
                      <span className={`h-2 w-2 rounded-full ${seg.color}`} />
                      <span>
                        {seg.label} {toBanglaDigits(seg.count)}
                      </span>
                    </span>
                  ))}
                </div>
                {item.minStockLevel !== null && !lowStock && (
                  <span className="tabular-nums text-[#47635A] dark:text-emerald-200/65">
                    সর্বনিম্ন সীমা: {toBanglaDigits(item.minStockLevel)}টি
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Ranked Actions Row */}
          {canEditInventory && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#10231C]/8 pt-4 dark:border-emerald-800/40">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIssueOpen(true)}
                  disabled={onHandQty === 0 || item.archived}
                  title={
                    item.archived
                      ? 'আর্কাইভ করা জিনিস ইস্যু করা যাবে না'
                      : onHandQty === 0
                        ? 'স্টকে কোনো ভালো জিনিস নেই'
                        : undefined
                  }
                  className={`tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-colors ${
                    onHandQty === 0 || item.archived
                      ? 'cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      : 'bg-[#065F46] text-white shadow-xs hover:bg-[#047857]'
                  }`}
                >
                  <ArrowUpRight className="h-4 w-4" />
                  <span>ইস্যু করুন</span>
                </button>

                <button
                  type="button"
                  onClick={handleQuickReturn}
                  disabled={openItemIssues.length === 0}
                  title={openItemIssues.length === 0 ? 'বর্তমানে বাইরে কিছু নেই' : undefined}
                  className={`tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 text-sm font-bold transition-colors ${
                    openItemIssues.length === 0
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500'
                      : 'border-[#059669]/40 bg-emerald-50 text-[#065F46] hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200'
                  }`}
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>
                    ফেরত নিন
                    {openItemIssues.length > 0 ? ` (${toBanglaDigits(outQty)})` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:border-[#059669]/40 dark:border-emerald-800/50 dark:bg-[#0B1F17] dark:text-emerald-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>সম্পাদনা</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRepairOpen(true)}
                  disabled={item.repairQty === 0 || item.archived}
                  title={
                    item.repairQty === 0 ? 'মেরামতের মতো কোনো জিনিস চিহ্নিত নেই' : undefined
                  }
                  className={`tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                    item.repairQty === 0 || item.archived
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500'
                      : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>মেরামত</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPurchaseOpen(true)}
                  disabled={item.archived}
                  className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#47635A] hover:border-[#059669]/40 hover:text-[#10231C] disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-800/50 dark:bg-[#0B1F17] dark:text-emerald-200"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>কেনাকাটা</span>
                </button>
              </div>

              {/* Smaller Separated Admin / Destructive Controls */}
              <div className="flex items-center gap-1.5">
                {canAdminInventory && (
                  <button
                    type="button"
                    onClick={() => setAdjustOpen(true)}
                    className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-[#F4F7F6] px-2.5 text-[11px] font-bold text-[#47635A] hover:text-[#10231C] dark:border-emerald-800/50 dark:bg-emerald-950/45 dark:text-emerald-200"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>মজুদ/নষ্ট চিহ্নিত</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={archiveBusy}
                  onClick={() => void handleToggleArchive()}
                  className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-rose-200/80 bg-rose-50/70 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/35 dark:text-rose-300"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>{item.archived ? 'ফিরিয়ে আনুন' : 'আর্কাইভ'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Two-column balanced content on desktop */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Main Column: বাইরে আছে + History Timeline */}
        <div className="space-y-4 lg:col-span-8">
          {/* বাইরে আছে (Current Holders) */}
          <section ref={holdersRef} className="list-card scroll-mt-20 rounded-[22px] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#10231C] dark:text-emerald-50">
                বাইরে আছে ({toBanglaDigits(outQty)}টি)
              </h2>
              {openItemIssues.length > 0 && (
                <span className="text-xs font-semibold tabular-nums text-[#47635A] dark:text-emerald-200/75">
                  {toBanglaDigits(openItemIssues.length)} জন সদস্যের কাছে
                </span>
              )}
            </div>

            {openItemIssues.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-3.5 py-3 text-xs font-medium text-[#47635A] dark:bg-emerald-950/35 dark:text-emerald-200/75">
                বর্তমানে কোনোটি বাইরে নেই — সব স্টকে আছে।
              </p>
            ) : (
              <div className="space-y-2.5">
                {openItemIssues.map((iss) => {
                  const overdueDays = getOverdueDays(iss.dueDate);
                  const isOverdue = overdueDays > 0;
                  const initial = (iss.memberName || '?').trim().charAt(0).toUpperCase();
                  return (
                    <article
                      key={iss.id}
                      className={`flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                        isOverdue
                          ? 'border-rose-300 bg-rose-50/75 dark:border-rose-700/70 dark:bg-rose-950/35'
                          : 'border-[#10231C]/10 bg-[#F4F7F6]/65 dark:border-emerald-800/40 dark:bg-emerald-950/30'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                            isOverdue
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/70 dark:text-rose-100'
                              : 'bg-emerald-100 text-[#065F46] dark:bg-emerald-900/70 dark:text-emerald-100'
                          }`}
                        >
                          {initial}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/members/${iss.memberId}`}
                              className="truncate text-sm font-bold text-[#10231C] hover:text-[#065F46] dark:text-emerald-50 dark:hover:text-emerald-300"
                            >
                              {iss.memberName}
                            </Link>
                            <span className="text-xs font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                              {toBanglaDigits(iss.qtyOpen)}টি
                            </span>
                            {isOverdue && (
                              <span className="inline-flex items-center rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                                মেয়াদোত্তীর্ণ · {toBanglaDigits(overdueDays)} দিন
                              </span>
                            )}
                          </div>

                          <p className="text-xs tabular-nums text-[#47635A] dark:text-emerald-200/80">
                            নিয়েছেন: {formatDateShortBnEn(iss.issuedDate)}
                            {iss.dueDate
                              ? ` · ফেরত দেওয়ার কথা: ${formatDateShortBnEn(iss.dueDate)}`
                              : ''}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#47635A] dark:text-emerald-200/75">
                            {iss.purpose && <span>{iss.purpose}</span>}
                            {iss.memberMobile && (
                              <a
                                href={`tel:${iss.memberMobile}`}
                                className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#065F46] hover:underline dark:text-emerald-300"
                              >
                                <Phone className="h-3 w-3" />
                                <span>{toBanglaDigits(iss.memberMobile)}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      {canEditInventory && (
                        <button
                          type="button"
                          onClick={() => setReturningIssue(iss)}
                          className={`tap-scale inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white ${
                            isOverdue
                              ? 'bg-rose-600 hover:bg-rose-700'
                              : 'bg-[#065F46] hover:bg-[#047857]'
                          }`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>ফেরত নিন</span>
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Unified Vertical History Timeline */}
          <section className="list-card rounded-[22px] p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#10231C] dark:text-emerald-50">
                ইতিহাস টাইমলাইন
              </h2>
              <span className="text-xs font-semibold tabular-nums text-[#47635A] dark:text-emerald-200/75">
                মোট {toBanglaDigits(timelineEvents.length)}টি ঘটনা
              </span>
            </div>

            {/* Filter Chips */}
            <div className="mb-4 flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'all', label: 'সব', count: timelineEvents.length },
                  { key: 'issue', label: 'ইস্যু ও ফেরত', count: issueCountTotal },
                  { key: 'purchase', label: 'কেনা', count: purchaseCount },
                  { key: 'repair', label: 'মেরামত', count: repairCount },
                  { key: 'adjust', label: 'সংশোধন', count: adjustCount },
                ] as Array<{ key: TimelineFilter; label: string; count: number }>
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTimelineFilter(f.key)}
                  className={`min-h-[34px] rounded-full px-3 text-xs font-bold tabular-nums transition-colors ${
                    timelineFilter === f.key
                      ? 'bg-[#065F46] text-white'
                      : 'border border-[#10231C]/10 bg-[#F4F7F6] text-[#47635A] hover:text-[#10231C] dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-200'
                  }`}
                >
                  {f.label} ({toBanglaDigits(f.count)})
                </button>
              ))}
            </div>

            {filteredTimeline.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-3.5 py-4 text-center text-xs font-medium text-[#47635A] dark:bg-emerald-950/35 dark:text-emerald-200/75">
                এই বিভাগে কোনো রেকর্ড পাওয়া যায়নি।
              </p>
            ) : (
              <ol className="relative ml-3 space-y-4 border-l-2 border-[#10231C]/10 pl-5 dark:border-emerald-800/50">
                {filteredTimeline.map((ev) => {
                  const Icon =
                    ev.kind === 'purchase'
                      ? ShoppingBag
                      : ev.kind === 'issue'
                        ? ArrowUpRight
                        : ev.kind === 'return'
                          ? RotateCcw
                          : ev.kind === 'repair'
                            ? Wrench
                            : SlidersHorizontal;
                  const dotStyle =
                    ev.kind === 'purchase'
                      ? 'bg-emerald-600 text-white'
                      : ev.kind === 'issue'
                        ? 'bg-sky-600 text-white'
                        : ev.kind === 'return'
                          ? 'bg-teal-600 text-white'
                          : ev.kind === 'repair'
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-600 text-white';

                  return (
                    <li key={ev.id} className="relative">
                      <span
                        className={`absolute -left-[31px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-white dark:ring-[#0F2920] ${dotStyle}`}
                      >
                        <Icon className="h-3 w-3" strokeWidth={2.5} />
                      </span>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
                              {ev.title}
                            </p>
                            {ev.badge && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${ev.badge.className}`}
                              >
                                {ev.badge.label}
                              </span>
                            )}
                          </div>
                          {ev.amountLabel && (
                            <span
                              className={`shrink-0 text-xs font-bold tabular-nums ${
                                ev.isVoided
                                  ? 'text-rose-600 line-through'
                                  : 'text-[#065F46] dark:text-emerald-300'
                              }`}
                            >
                              {ev.amountLabel}
                            </span>
                          )}
                        </div>

                        {ev.detail && (
                          <p className="text-xs text-[#47635A] dark:text-emerald-200/80">
                            {ev.detail}
                          </p>
                        )}
                        {ev.meta && (
                          <p className="text-xs font-medium text-[#10231C]/85 dark:text-emerald-100/85">
                            {ev.meta}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums text-[#47635A]/90 dark:text-emerald-200/65">
                          <span>{ev.dateLabel}</span>
                          {ev.person && <span>· {ev.person}</span>}
                          {ev.playerId && ev.playerLabel && (
                            <Link
                              to={`/sports/players/${ev.playerId}`}
                              className="font-bold text-[#065F46] hover:underline dark:text-emerald-300"
                            >
                              · {ev.playerLabel}
                            </Link>
                          )}
                          {ev.matchId && ev.matchName && (
                            <Link
                              to={`/sports/matches/${ev.matchId}`}
                              className="font-bold text-[#065F46] hover:underline dark:text-emerald-300"
                            >
                              · {ev.matchName}
                            </Link>
                          )}
                        </div>

                        {(ev.linkedEntry || ev.linkedReq) && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {ev.linkedEntry && (
                              <button
                                type="button"
                                onClick={() => setSelectedEntry(ev.linkedEntry!)}
                                className="inline-flex min-h-[30px] items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-bold text-[#065F46]"
                              >
                                হিসাব এন্ট্রি দেখুন
                              </button>
                            )}
                            {ev.linkedReq && !ev.linkedEntry && (
                              <button
                                type="button"
                                onClick={() => setSelectedReq(ev.linkedReq!)}
                                className="inline-flex min-h-[30px] items-center rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-900"
                              >
                                খরচের আবেদন দেখুন
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Right Sidebar: Related Items in Same Category */}
        <aside className="space-y-4 lg:col-span-4">
          <section className="list-card rounded-[22px] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
                একই বিভাগের অন্যান্য জিনিস
              </h2>
              <span className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/70">
                {item.category}
              </span>
            </div>

            {relatedItems.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-3 py-3 text-xs text-[#47635A] dark:bg-emerald-950/35 dark:text-emerald-200/75">
                এই বিভাগে অন্য কোনো জিনিস নেই।
              </p>
            ) : (
              <div className="space-y-2">
                {relatedItems.map((rel) => {
                  const { Icon: RelIcon, toneClass: relTone } = resolveItemIcon(rel);
                  const relPhoto = rel.hasPhoto ? itemPhotoMap[rel.id] : null;
                  const relOut = getOutQty(rel.id);
                  const relOnHand = getOnHandQty(rel);
                  const relLow = isItemLowStock(rel, issues);
                  const relStatus = getStockStatusBadge(relLow, relOnHand, relOut, rel.archived);
                  return (
                    <Link
                      key={rel.id}
                      to={`/sports/inventory/${rel.id}`}
                      className="tap-scale group flex items-center gap-3 rounded-2xl border border-[#10231C]/8 bg-[#F4F7F6]/60 p-2.5 transition-colors hover:border-[#059669]/40 hover:bg-white dark:border-emerald-800/40 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/60"
                    >
                      {relPhoto ? (
                        <img
                          src={relPhoto}
                          alt={rel.name}
                          width={44}
                          height={44}
                          loading="lazy"
                          className="h-11 w-11 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <span
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${relTone}`}
                        >
                          <RelIcon className="h-5 w-5" strokeWidth={1.9} />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#10231C] group-hover:text-[#065F46] dark:text-emerald-50 dark:group-hover:text-emerald-300">
                          {rel.name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums text-[#47635A] dark:text-emerald-200/75">
                          <span className={`h-1.5 w-1.5 rounded-full ${relStatus.dotClass}`} />
                          <span>স্টকে {toBanglaDigits(relOnHand)}টি</span>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#47635A] transition-transform group-hover:translate-x-0.5 dark:text-emerald-300/70" />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Compact Item Summary Card */}
          <section className="list-card space-y-2.5 rounded-[22px] p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
              সারাংশ
            </h2>
            <dl className="divide-y divide-[#10231C]/8 text-xs dark:divide-emerald-800/35">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#47635A] dark:text-emerald-200/75">মোট কেনা খরচ</dt>
                <dd className="font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                  {formatMoneyBn(
                    itemPurchases
                      .filter((p) => !p.isDonation)
                      .reduce((sum, p) => sum + (p.totalPrice || 0), 0),
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#47635A] dark:text-emerald-200/75">মোট মেরামত খরচ</dt>
                <dd className="font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                  {formatMoneyBn(itemRepairs.reduce((sum, r) => sum + (r.cost || 0), 0))}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#47635A] dark:text-emerald-200/75">মোট ইস্যু সংখ্যা</dt>
                <dd className="font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                  {toBanglaDigits(itemIssues.length)} বার
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      {/* Sheets */}
      <ItemFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingItem={item}
        initialPhotoUrl={photoUrl}
        onSaved={(msg) => onToast('success', msg)}
      />
      <IssueFormSheet
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        item={item}
        onSaved={(msg) => onToast('success', msg)}
      />
      <ReturnIssueSheet
        open={Boolean(returningIssue)}
        issue={returningIssue}
        onClose={() => setReturningIssue(null)}
        onSaved={(msg) => onToast('success', msg)}
      />
      <PurchaseFormSheet
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        item={item}
        onSaved={(msg) => onToast('success', msg)}
      />
      <RepairFormSheet
        open={repairOpen}
        onClose={() => setRepairOpen(false)}
        item={item}
        onSaved={(msg) => onToast('success', msg)}
      />
      <StockAdjustSheet
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        item={item}
        onSaved={(msg) => onToast('success', msg)}
      />

      <EntryDetailSheet
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onEdit={() => setSelectedEntry(null)}
        onToast={onToast}
      />
      <ExpenseRequestDetailSheet
        request={selectedReq}
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        onResubmit={() => setSelectedReq(null)}
        onToast={onToast}
      />
    </div>
  );
}
