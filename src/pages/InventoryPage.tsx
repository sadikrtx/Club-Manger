import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Calendar,
  ChevronRight,
  ClipboardList,
  MapPin,
  Package,
  Plus,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { ItemFormSheet } from '../components/InventoryFormSheets';
import { SearchHighlightText } from '../components/SearchHighlightText';
import { SkeletonCards } from '../components/SkeletonCards';
import { useInventory } from '../context/InventoryContext';
import { formatDateUnified, toBanglaDigits } from '../lib/format';
import { matchesAllWords } from '../lib/search';
import {
  calculateOutQty,
  getItemConditionBadge,
  isIssueOverdue,
  isItemLowStock,
  type InventoryIssueRecord,
} from '../types/inventory';

interface InventoryPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

const FILTER_CHIPS = [
  { key: 'all', label: 'সব' },
  { key: 'ক্রিকেট', label: 'ক্রিকেট' },
  { key: 'ফুটবল', label: 'ফুটবল' },
  { key: 'চেয়ার/টেবিল', label: 'চেয়ার/টেবিল' },
  { key: 'আসবাবপত্র', label: 'আসবাবপত্র' },
  { key: 'ইলেকট্রনিক্স', label: 'ইলেকট্রনিক্স' },
  { key: 'সাধারণ', label: 'সাধারণ' },
  { key: 'low', label: 'মজুদ কম' },
  { key: 'repair', label: 'মেরামত / নষ্ট' },
  { key: 'out', label: 'বাইরে গেছে' },
];

export function InventoryPage({ onToast }: InventoryPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    items,
    itemPhotoMap,
    issues,
    summary,
    lowStockItems,
    pendingBuyList,
    loading,
    canEditInventory,
  } = useInventory();

  const filter = searchParams.get('cat') || 'all';
  const search = searchParams.get('q') || '';
  const sort = searchParams.get('sort') === 'recent' ? 'recent' : 'name';
  const showArchived = searchParams.get('archived') === '1';

  const [addOpen, setAddOpen] = useState(false);

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val || (key === 'cat' && val === 'all') || (key === 'sort' && val === 'name')) {
      next.delete(key);
    } else {
      next.set(key, val);
    }
    setSearchParams(next, { replace: true });
  };

  const overdueByItem = useMemo(() => {
    const set = new Set<string>();
    issues.forEach((iss) => {
      if (isIssueOverdue(iss)) set.add(iss.itemId);
    });
    return set;
  }, [issues]);

  const openIssuesByItem = useMemo(() => {
    const map = new Map<string, InventoryIssueRecord[]>();
    issues.forEach((iss) => {
      if (iss.status === 'open' && iss.qtyOpen > 0) {
        const list = map.get(iss.itemId) || [];
        list.push(iss);
        map.set(iss.itemId, list);
      }
    });
    return map;
  }, [issues]);

  const filteredItems = useMemo(() => {
    const list = items
      .filter((it) => (showArchived ? true : !it.archived))
      .filter((it) => {
        if (filter === 'all') return true;
        if (filter === 'low') return isItemLowStock(it, issues);
        if (filter === 'repair') return it.repairQty > 0 || it.damagedQty > 0;
        if (filter === 'out') return calculateOutQty(it.id, issues) > 0;
        return it.category === filter;
      })
      .filter((it) => {
        if (!search.trim()) return true;
        const borrowers = (openIssuesByItem.get(it.id) || [])
          .map((i) => i.memberName)
          .join(' ');
        return matchesAllWords([it.name, it.category, it.location, borrowers], search);
      });

    if (sort === 'recent') {
      return [...list].sort((a, b) => {
        const at = a.updatedAt?.toMillis?.() ?? 0;
        const bt = b.updatedAt?.toMillis?.() ?? 0;
        return bt - at;
      });
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'bn'));
  }, [items, issues, openIssuesByItem, filter, search, sort, showArchived]);

  return (
    <div className="space-y-4">
      {/* Inventory Sub-navigation & Primary Action */}
      <section className="list-card rounded-[18px] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F3F6F5] p-1">
            <span className="inline-flex min-h-[38px] items-center rounded-lg bg-white px-3.5 text-xs font-semibold text-[#10231C] shadow-xs whitespace-nowrap sm:text-sm">
              সব জিনিস ({toBanglaDigits(summary.itemTypes)})
            </span>
            <Link
              to="/sports/inventory/issues"
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-[#47635A] whitespace-nowrap transition-colors hover:text-[#10231C] sm:text-sm"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>বাইরে আছে ({toBanglaDigits(summary.outQty)})</span>
            </Link>
            <Link
              to="/sports/inventory/buy"
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-[#47635A] whitespace-nowrap transition-colors hover:text-[#10231C] sm:text-sm"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>কিনতে হবে ({toBanglaDigits(lowStockItems.length + pendingBuyList.length)})</span>
            </Link>
          </div>

          {canEditInventory && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-sm font-semibold text-white whitespace-nowrap hover:bg-[#054d39]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন জিনিস</span>
            </button>
          )}
        </div>

        {/* Clean White Stat Strip (matches Members/Finance style) */}
        <div className="mt-3.5 grid grid-cols-2 divide-y divide-[#10231C]/8 border-t border-[#10231C]/8 pt-3 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          <div className="pb-2.5 sm:pb-0 sm:pr-3">
            <p className="text-[11px] font-medium text-[#47635A]">মোট ধরন</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">
              {toBanglaDigits(summary.itemTypes)}
            </p>
          </div>
          <div className="pb-2.5 pl-3 sm:pb-0 sm:px-3">
            <p className="text-[11px] font-medium text-[#47635A]">মোট সংখ্যা</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">
              {toBanglaDigits(summary.totalQty)}
            </p>
          </div>
          <div className="py-2.5 sm:py-0 sm:px-3">
            <p className="text-[11px] font-medium text-[#47635A]">বাইরে আছে</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">
              {toBanglaDigits(summary.outQty)}
            </p>
          </div>
          <div className="py-2.5 pl-3 sm:py-0 sm:px-3">
            <p className="text-[11px] font-medium text-[#47635A]">মেরামত দরকার</p>
            <p className={`mt-0.5 text-lg font-bold tabular-nums ${summary.repairQty > 0 ? 'text-amber-700' : 'text-[#10231C]'}`}>
              {toBanglaDigits(summary.repairQty)}
            </p>
          </div>
          <div className="col-span-2 pt-2.5 sm:col-span-1 sm:pt-0 sm:pl-3">
            <p className="text-[11px] font-medium text-[#47635A]">মেয়াদ পেরিয়েছে</p>
            <p className={`mt-0.5 text-lg font-bold tabular-nums ${summary.overdueCount > 0 ? 'text-rose-700' : 'text-[#10231C]'}`}>
              {toBanglaDigits(summary.overdueCount)}
            </p>
          </div>
        </div>
      </section>

      {/* Search, Sort & Category Controls */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="list-card flex min-h-[44px] flex-1 items-center gap-2 rounded-xl px-3.5">
            <Search className="h-4 w-4 shrink-0 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="জিনিসের নাম বা জায়গা খুঁজুন…"
              className="w-full min-w-0 bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => updateParam('q', '')}
                aria-label="খোঁজ মুছুন"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#47635A] hover:bg-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => updateParam('sort', sort === 'name' ? 'recent' : 'name')}
            className="list-card tap-scale min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold text-[#10231C] whitespace-nowrap"
          >
            {sort === 'name' ? 'নাম অনুযায়ী' : 'সাম্প্রতিক'}
          </button>
          {canEditInventory && items.some((it) => it.archived) && (
            <button
              type="button"
              onClick={() => updateParam('archived', showArchived ? '' : '1')}
              className="list-card tap-scale inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#47635A] whitespace-nowrap"
            >
              <Archive className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{showArchived ? 'সংরক্ষিত লুকান' : 'সংরক্ষিত'}</span>
            </button>
          )}
        </div>

        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 no-scrollbar">
          {FILTER_CHIPS.map((c) => {
            const active = filter === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => updateParam('cat', c.key)}
                className={`tap-scale min-h-[38px] shrink-0 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#065F46] text-white'
                    : 'border border-[#10231C]/10 bg-white text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Photo Card Grid */}
      {loading ? (
        <SkeletonCards count={6} />
      ) : filteredItems.length === 0 ? (
        <div className="list-card flex flex-wrap items-center justify-between gap-3 rounded-[16px] px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#47635A]">
              <Package className="h-4.5 w-4.5" />
            </span>
            <p className="truncate text-sm font-semibold text-[#10231C]">
              {search.trim()
                ? 'কোনো ফলাফল পাওয়া যায়নি'
                : items.length === 0
                  ? 'এখনো কোনো জিনিসপত্র যুক্ত হয়নি'
                  : 'এই ফিল্টারে কোনো জিনিস নেই'}
            </p>
          </div>
          {search.trim() ? (
            <button
              type="button"
              onClick={() => updateParam('q', '')}
              className="tap-scale inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#10231C] whitespace-nowrap hover:bg-[#F3F6F5]"
            >
              <X className="h-3.5 w-3.5" />
              <span>খোঁজ মুছুন</span>
            </button>
          ) : (
            canEditInventory && items.length === 0 && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="tap-scale inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#054d39]"
              >
                <Plus className="h-4 w-4" />
                <span>নতুন জিনিস</span>
              </button>
            )
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((it) => {
            const outQty = calculateOutQty(it.id, issues);
            const availableQty = Math.max(0, it.goodQty - outQty);
            const availPct =
              it.totalQty > 0
                ? Math.min(100, Math.round((availableQty / it.totalQty) * 100))
                : 0;
            const cond = getItemConditionBadge(it);
            const lowStock = isItemLowStock(it, issues);
            const hasOverdue = overdueByItem.has(it.id);
            const thumb = it.hasPhoto ? itemPhotoMap[it.id] : null;
            const activeIssues = openIssuesByItem.get(it.id) || [];
            const firstIssue = activeIssues[0];
            const issueBadCount = it.repairQty + it.damagedQty;

            return (
              <Link
                key={it.id}
                to={`/sports/inventory/${it.id}`}
                className={`group flex flex-col overflow-hidden rounded-[16px] border border-[#10231C]/10 bg-white transition-colors hover:border-[#059669]/40 ${
                  it.archived ? 'opacity-65' : ''
                }`}
              >
                {/* Photo / Category Banner */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3F6F5]">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={it.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[#47635A]">
                      <Package className="h-9 w-9 text-[#065F46]/60" />
                      <span className="text-[11px] font-bold">{it.category}</span>
                    </div>
                  )}

                  {/* Top-left category & archive */}
                  <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
                    <span className="rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-bold text-[#10231C] border border-[#10231C]/10">
                      {it.category}
                    </span>
                    {it.archived && (
                      <span className="rounded-md bg-slate-800/85 px-2 py-0.5 text-[10px] font-bold text-white">
                        সংরক্ষিত
                      </span>
                    )}
                  </div>

                  {/* Top-right status badges */}
                  <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${cond.badgeBg} ${cond.badgeText}`}
                    >
                      {cond.label}
                    </span>
                    {lowStock && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        <span>মজুদ কম</span>
                      </span>
                    )}
                    {hasOverdue && (
                      <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        মেয়াদ উত্তীর্ণ
                      </span>
                    )}
                  </div>
                </div>

                {/* Body */}
                <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                  <div>
                    <h2 className="line-clamp-1 text-[15px] font-bold text-[#10231C]">
                      <SearchHighlightText text={it.name} query={search} />
                    </h2>
                    {it.location && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#47635A]">
                        <MapPin className="h-3 w-3 shrink-0 text-[#065F46]" />
                        <span className="truncate">{it.location}</span>
                      </p>
                    )}
                    {it.createdByName && (
                      <p className="mt-0.5 truncate text-[10px] font-medium text-[#47635A]">
                        যোগ: {it.createdByName}
                      </p>
                    )}
                  </div>

                  {/* Live availability progress bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[#47635A]">
                      <span>উপলব্ধ</span>
                      <span className="tabular-nums text-[#065F46]">
                        {toBanglaDigits(availableQty)} / {toBanglaDigits(it.totalQty)} ({toBanglaDigits(availPct)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAF1EE]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          lowStock ? 'bg-amber-600' : 'bg-[#065F46]'
                        }`}
                        style={{ width: `${availPct}%` }}
                      />
                    </div>
                  </div>

                  {/* 4-cell Stats */}
                  <div className="grid grid-cols-4 divide-x divide-[#10231C]/8 rounded-xl border border-[#10231C]/8 bg-[#F4F7F6] py-1.5 text-center text-[10px]">
                    <div>
                      <p className="text-[#47635A]">মোট</p>
                      <p className="text-xs font-bold tabular-nums text-[#10231C]">
                        {toBanglaDigits(it.totalQty)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">হাতে</p>
                      <p className="text-xs font-bold tabular-nums text-[#065F46]">
                        {toBanglaDigits(availableQty)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">বাইরে</p>
                      <p className="text-xs font-bold tabular-nums text-[#10231C]">
                        {toBanglaDigits(outQty)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">নষ্ট/মেরা.</p>
                      <p
                        className={`text-xs font-bold tabular-nums ${
                          issueBadCount > 0 ? 'text-rose-700' : 'text-[#47635A]'
                        }`}
                      >
                        {toBanglaDigits(issueBadCount)}
                      </p>
                    </div>
                  </div>

                  {/* Active borrower line (name + date + issuer) */}
                  {firstIssue && (
                    <div className="space-y-0.5 rounded-lg border border-[#10231C]/10 bg-[#F3F6F5] px-2.5 py-1.5 text-[11px] text-[#10231C]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1 font-semibold">
                          <User className="h-3 w-3 shrink-0 text-[#065F46]" />
                          <span className="truncate">{firstIssue.memberName}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-[#47635A]">
                          <Calendar className="h-2.5 w-2.5" />
                          {formatDateUnified(firstIssue.issuedDate)}
                          {activeIssues.length > 1 && (
                            <span className="rounded bg-[#065F46]/10 px-1 text-[9px] font-bold text-[#065F46]">
                              +{toBanglaDigits(activeIssues.length - 1)}
                            </span>
                          )}
                        </span>
                      </div>
                      {firstIssue.issuedByName && (
                        <p className="truncate text-[10px] text-[#47635A]">
                          দিয়েছেন: {firstIssue.issuedByName}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Footer action */}
                  <div className="mt-auto flex items-center justify-between border-t border-[#10231C]/8 pt-2 text-xs font-bold text-[#065F46]">
                    <span>বিস্তারিত</span>
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <ItemFormSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={(msg, created) => {
          onToast('success', msg);
          if (created) navigate(`/sports/inventory/${created.id}`);
        }}
      />
    </div>
  );
}
