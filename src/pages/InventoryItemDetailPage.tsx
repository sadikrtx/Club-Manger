import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowUpRight,
  History,
  MapPin,
  Package,
  Pencil,
  RotateCcw,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Wrench,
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
import {
  formatDateBnEn,
  formatMoney,
  formatTimestampBnEn,
} from '../lib/finance';
import {
  MoneyEntryStatus,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import {
  ISSUE_STATUS_META,
  PURCHASE_PAYMENT_META,
  REPAIR_PAYMENT_META,
  getItemConditionBadge,
  getOverdueDays,
  isItemLowStock,
  type InventoryIssueRecord,
} from '../types/inventory';

interface InventoryItemDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

type DetailTab = 'issues' | 'purchases' | 'repairs' | 'adjustments';

export function InventoryItemDetailPage({ onToast }: InventoryItemDetailPageProps) {
  const { itemId } = useParams<{ itemId: string }>();
  const {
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

  const [tab, setTab] = useState<DetailTab>('issues');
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
        .sort((a, b) => {
          if (a.status === 'open' && b.status !== 'open') return -1;
          if (a.status !== 'open' && b.status === 'open') return 1;
          return (b.issuedDate || '').localeCompare(a.issuedDate || '');
        }),
    [issues, itemId],
  );

  const itemPurchases = useMemo(
    () => purchases.filter((p) => p.itemId === itemId),
    [purchases, itemId],
  );

  const itemRepairs = useMemo(
    () => repairs.filter((r) => r.itemId === itemId),
    [repairs, itemId],
  );

  const itemAdjustments = useMemo(
    () => adjustments.filter((a) => a.itemId === itemId),
    [adjustments, itemId],
  );

  // Detect any voided money entry linked to this item's purchase or repair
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

  if (loading && !item) {
    return <SkeletonCards count={4} />;
  }

  if (!item) {
    return (
      <div className="space-y-4">
        <Link
          to="/sports/inventory"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>জিনিসপত্র তালিকা</span>
        </Link>
        <div className="list-card rounded-[22px] p-8 text-center">
          <p className="text-base font-bold text-[#10231C]">জিনিসটি পাওয়া যায়নি</p>
        </div>
      </div>
    );
  }

  const photoUrl = item.hasPhoto ? itemPhotoMap[item.id] : null;
  const outQty = getOutQty(item.id);
  const onHandQty = getOnHandQty(item);
  const cond = getItemConditionBadge(item);
  const lowStock = isItemLowStock(item, issues);

  const handleToggleArchive = async () => {
    setArchiveBusy(true);
    try {
      await archiveItem(item, !item.archived);
      onToast(
        'success',
        item.archived
          ? 'জিনিসটি পুনরায় সক্রিয় করা হয়েছে।'
          : 'জিনিসটি সংরক্ষিত (আর্কাইভ) করা হয়েছে।',
      );
    } catch {
      onToast('error', 'পরিবর্তন করা যায়নি।');
    } finally {
      setArchiveBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/sports/inventory"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-xs hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>জিনিসপত্র</span>
        </Link>

        {canEditInventory && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1 rounded-full border border-emerald-200 bg-white px-3.5 text-xs font-bold text-emerald-700"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>সম্পাদনা</span>
            </button>
            <button
              type="button"
              disabled={archiveBusy}
              onClick={() => void handleToggleArchive()}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-[#47635A] disabled:opacity-60"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>{item.archived ? 'ফিরিয়ে আনুন' : 'সংরক্ষিত'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Voided-Entry Warning Banner */}
      {hasVoidedLinkedEntry && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[20px] border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">সতর্কবার্তা: যুক্ত লেনদেন বাতিল (Void) হয়েছে!</p>
            <p className="mt-0.5 text-xs leading-relaxed">
              এই জিনিসের সাথে যুক্ত একটি কেনাকাটা বা মেরামতের লেনদেন হিসাবে বাতিল করা হয়েছে।
              মজুদ স্বয়ংক্রিয়ভাবে পরিবর্তন করা হয়নি—অনুগ্রহ করে ক্রীড়া সম্পাদক/সভাপতি
              “মজুদ ঠিক করুন” দিয়ে যাচাই করে সংশোধন করুন।
            </p>
          </div>
        </div>
      )}

      {/* Hero Info Card */}
      <section className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex items-start gap-4">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={item.name}
              className="h-20 w-20 shrink-0 rounded-2xl border border-white object-cover shadow-xs"
            />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <Package className="h-9 w-9" />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="break-words text-xl font-bold leading-snug text-[#10231C]">
              {item.name}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                {item.category}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cond.badgeBg} ${cond.badgeText}`}
              >
                {cond.label}
              </span>
              {lowStock && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  <AlertTriangle className="h-3 w-3" />
                  <span>মজুদ কম</span>
                </span>
              )}
              {item.archived && (
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                  সংরক্ষিত
                </span>
              )}
            </div>
            {item.location && (
              <p className="flex items-center gap-1 text-xs text-[#47635A]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="break-words">{item.location}</span>
              </p>
            )}
          </div>
        </div>

        {/* Stock Breakdown Grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white/90 p-3 text-center border border-[#10231C]/8">
            <p className="text-[11px] font-medium text-[#47635A]">মোট</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-[#10231C]">
              {item.totalQty}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/90 p-3 text-center border border-emerald-200">
            <p className="text-[11px] font-medium text-emerald-800">ভালো আছে</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-800">
              {item.goodQty}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/90 p-3 text-center border border-emerald-200">
            <p className="text-[11px] font-medium text-emerald-800">বাইরে গেছে</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-800">
              {outQty}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/90 p-3 text-center border border-emerald-200">
            <p className="text-[11px] font-medium text-emerald-800">হাতে আছে</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-700">
              {onHandQty}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50/90 p-3 text-center border border-amber-200">
            <p className="text-[11px] font-medium text-amber-800">মেরামত দরকার</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-800">
              {item.repairQty}
            </p>
          </div>
          <div className="rounded-2xl bg-rose-50/90 p-3 text-center border border-rose-200">
            <p className="text-[11px] font-medium text-rose-800">নষ্ট</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-rose-800">
              {item.damagedQty}
            </p>
          </div>
        </div>

        {item.minStockLevel !== null && (
          <p className="rounded-xl bg-amber-50/80 px-3 py-2 text-xs font-semibold text-amber-900">
            সর্বনিম্ন মজুদ সীমা: <span className="tabular-nums">{item.minStockLevel}টি</span>
          </p>
        )}

        {item.note && (
          <p className="rounded-xl bg-white/80 px-3.5 py-2.5 text-xs leading-relaxed text-[#47635A] whitespace-pre-wrap">
            {item.note}
          </p>
        )}

        {/* Action Buttons */}
        {canEditInventory && (
          <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setIssueOpen(true)}
              disabled={onHandQty === 0 || item.archived}
              className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>জিনিস দিন</span>
            </button>
            <button
              type="button"
              onClick={() => setPurchaseOpen(true)}
              disabled={item.archived}
              className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>কেনাকাটা</span>
            </button>
            <button
              type="button"
              onClick={() => setRepairOpen(true)}
              disabled={item.repairQty === 0 || item.archived}
              className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-amber-500 px-3 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-50"
            >
              <Wrench className="h-4 w-4" />
              <span>মেরামত</span>
            </button>
            {canAdminInventory && (
              <button
                type="button"
                onClick={() => setAdjustOpen(true)}
                className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-white px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>মজুদ ঠিক করুন</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* History Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'issues', label: `নেওয়া–ফেরত (${itemIssues.length})` },
            { key: 'purchases', label: `কেনাকাটা (${itemPurchases.length})` },
            { key: 'repairs', label: `মেরামত (${itemRepairs.length})` },
            { key: 'adjustments', label: `সংশোধন (${itemAdjustments.length})` },
          ] as Array<{ key: DetailTab; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`tap-scale min-h-[42px] rounded-full px-3.5 text-xs font-bold ${
              tab === t.key
                ? 'bg-emerald-600 text-white'
                : 'border border-white bg-white/90 text-[#47635A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'issues' && (
        <div className="space-y-3">
          {itemIssues.length === 0 ? (
            <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
              এখনো কোনো নেওয়া–ফেরতের রেকর্ড নেই।
            </div>
          ) : (
            itemIssues.map((iss) => {
              const meta = ISSUE_STATUS_META[iss.status];
              const overdueDays =
                iss.status === 'open' ? getOverdueDays(iss.dueDate) : 0;
              return (
                <article
                  key={iss.id}
                  className={`list-card rounded-[22px] p-4 space-y-2 ${
                    overdueDays > 0 ? 'border border-rose-200' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/members/${iss.memberId}`}
                          className="text-sm font-bold text-[#10231C] hover:text-emerald-700"
                        >
                          {iss.memberName}
                        </Link>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          {meta.label}
                        </span>
                        {overdueDays > 0 && (
                          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            মেয়াদ পেরিয়েছে ({overdueDays} দিন)
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-semibold tabular-nums text-[#47635A]">
                        নিয়েছেন: {iss.qtyIssued}টি
                        {iss.status === 'open' ? ` · বাকি: ${iss.qtyOpen}টি` : ''}
                        {' · '}
                        {formatDateBnEn(iss.issuedDate)}
                        {iss.dueDate ? ` → ফেরত: ${formatDateBnEn(iss.dueDate)}` : ''}
                      </p>
                      {iss.playerId && iss.playerLabel && (
                        <Link
                          to={`/sports/players/${iss.playerId}`}
                          className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
                        >
                          <Shirt className="h-3 w-3" />
                          <span>{iss.playerLabel}</span>
                        </Link>
                      )}
                      {iss.purpose && (
                        <p className="mt-1 text-xs text-[#47635A]">উদ্দেশ্য: {iss.purpose}</p>
                      )}
                      {iss.matchId && iss.matchName && (
                        <Link
                          to={`/sports/matches/${iss.matchId}`}
                          className="mt-1 inline-flex text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          ম্যাচ: {iss.matchName}
                        </Link>
                      )}
                    </div>

                    {canEditInventory && iss.status === 'open' && iss.qtyOpen > 0 && (
                      <button
                        type="button"
                        onClick={() => setReturningIssue(iss)}
                        className="tap-scale inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>ফেরত নিন</span>
                      </button>
                    )}
                  </div>

                  {iss.events && iss.events.length > 0 && (
                    <div className="space-y-1.5 border-t border-[#10231C]/8 pt-2">
                      {iss.events.map((ev, idx) => (
                        <div
                          key={`${iss.id}-ev-${idx}`}
                          className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-[#47635A]"
                        >
                          <p className="font-semibold text-[#10231C] tabular-nums">
                            {formatDateBnEn(ev.date)}:{' '}
                            {[
                              ev.goodQty > 0 ? `ভালো ${ev.goodQty}` : '',
                              ev.repairQty > 0 ? `মেরামত ${ev.repairQty}` : '',
                              ev.damagedQty > 0 ? `নষ্ট ${ev.damagedQty}` : '',
                              ev.lostQty > 0 ? `হারিয়েছে ${ev.lostQty}` : '',
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </p>
                          {ev.note && <p className="mt-0.5">{ev.note}</p>}
                          <p className="mt-0.5 text-[10px]">রেকর্ড: {ev.recordedByName}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {tab === 'purchases' && (
        <div className="space-y-3">
          {itemPurchases.length === 0 ? (
            <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
              এখনো কোনো কেনাকাটা বা অনুদানের রেকর্ড নেই।
            </div>
          ) : (
            itemPurchases.map((p) => {
              const linkedEntry = p.moneyEntryId ? entryMap.get(p.moneyEntryId) : undefined;
              const linkedReq = p.expenseRequestId ? reqMap.get(p.expenseRequestId) : undefined;
              const isVoided = linkedEntry?.status === MoneyEntryStatus.VOIDED;
              const statusKey = isVoided ? 'voided' : p.paymentStatus;
              const meta = PURCHASE_PAYMENT_META[statusKey];
              return (
                <article
                  key={p.id}
                  className={`list-card rounded-[22px] p-4 space-y-2 ${
                    isVoided ? 'border border-rose-200 bg-rose-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-[#10231C] tabular-nums">
                          +{p.qty}টি {p.isDonation ? 'অনুদান' : 'কেনা'}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
                        {formatDateBnEn(p.date)}
                        {p.vendor ? ` · ${p.isDonation ? 'দাতা' : 'দোকান'}: ${p.vendor}` : ''}
                      </p>
                      {!p.isDonation && p.fundId && (
                        <p className="text-xs text-[#47635A]">
                          Fund: {getFundName(p.fundId)}
                          {p.unitPrice > 0 ? ` · একক ${formatMoney(p.unitPrice)}` : ''}
                        </p>
                      )}
                      {p.note && <p className="mt-1 text-xs text-[#47635A]">{p.note}</p>}
                    </div>
                    {!p.isDonation && (
                      <span
                        className={`shrink-0 text-sm font-bold tabular-nums ${
                          isVoided ? 'text-rose-600 line-through' : 'text-[#065F46]'
                        }`}
                      >
                        {formatMoney(p.totalPrice)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {linkedEntry && (
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(linkedEntry)}
                        className="tap-scale inline-flex min-h-[38px] items-center rounded-xl bg-emerald-50 px-3 text-xs font-bold text-[#065F46] border border-emerald-200"
                      >
                        হিসাব এন্ট্রি দেখুন
                      </button>
                    )}
                    {linkedReq && !linkedEntry && (
                      <button
                        type="button"
                        onClick={() => setSelectedReq(linkedReq)}
                        className="tap-scale inline-flex min-h-[38px] items-center rounded-xl bg-amber-50 px-3 text-xs font-bold text-amber-900 border border-amber-200"
                      >
                        খরচের আবেদন দেখুন
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {tab === 'repairs' && (
        <div className="space-y-3">
          {itemRepairs.length === 0 ? (
            <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
              এখনো কোনো মেরামতের রেকর্ড নেই।
            </div>
          ) : (
            itemRepairs.map((r) => {
              const linkedEntry = r.moneyEntryId ? entryMap.get(r.moneyEntryId) : undefined;
              const linkedReq = r.expenseRequestId ? reqMap.get(r.expenseRequestId) : undefined;
              const isVoided = linkedEntry?.status === MoneyEntryStatus.VOIDED;
              const meta = REPAIR_PAYMENT_META[isVoided ? 'voided' : r.paymentStatus];
              return (
                <article
                  key={r.id}
                  className={`list-card rounded-[22px] p-4 space-y-2 ${
                    isVoided ? 'border border-rose-200 bg-rose-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-[#10231C]">
                          {r.description} (×{r.qty}টি)
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
                        {formatDateBnEn(r.date)}
                        {r.vendor ? ` · ${r.vendor}` : ''}
                      </p>
                      {r.note && <p className="mt-1 text-xs text-[#47635A]">{r.note}</p>}
                    </div>
                    <span
                      className={`shrink-0 text-sm font-bold tabular-nums ${
                        isVoided ? 'text-rose-600 line-through' : 'text-[#065F46]'
                      }`}
                    >
                      {formatMoney(r.cost)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {linkedEntry && (
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(linkedEntry)}
                        className="tap-scale inline-flex min-h-[38px] items-center rounded-xl bg-emerald-50 px-3 text-xs font-bold text-[#065F46] border border-emerald-200"
                      >
                        হিসাব এন্ট্রি দেখুন
                      </button>
                    )}
                    {linkedReq && !linkedEntry && (
                      <button
                        type="button"
                        onClick={() => setSelectedReq(linkedReq)}
                        className="tap-scale inline-flex min-h-[38px] items-center rounded-xl bg-amber-50 px-3 text-xs font-bold text-amber-900 border border-amber-200"
                      >
                        খরচের আবেদন দেখুন
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {tab === 'adjustments' && (
        <div className="space-y-3">
          {itemAdjustments.length === 0 ? (
            <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
              কোনো ম্যানুয়াল মজুদ সংশোধনের ইতিহাস নেই।
            </div>
          ) : (
            itemAdjustments.map((a) => (
              <article key={a.id} className="list-card rounded-[22px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                  <History className="h-4 w-4" />
                  <span>{a.actorName}</span>
                  {a.createdAt && (
                    <span className="font-normal text-[#47635A] tabular-nums">
                      · {formatTimestampBnEn(a.createdAt)}
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold tabular-nums text-[#10231C]">
                  মোট {a.beforeTotal} → {a.afterTotal} · ভালো {a.beforeGood} → {a.afterGood} ·
                  মেরামত {a.beforeRepair} → {a.afterRepair} · নষ্ট {a.beforeDamaged} →{' '}
                  {a.afterDamaged}
                </p>
                <p className="text-xs text-[#47635A]">কারণ: {a.reason}</p>
              </article>
            ))
          )}
        </div>
      )}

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
