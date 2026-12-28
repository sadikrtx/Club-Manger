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
  Trophy,
  User,
} from 'lucide-react';
import { ItemFormSheet } from '../components/InventoryFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { useInventory } from '../context/InventoryContext';
import { formatDateUnified, toBanglaDigits } from '../lib/format';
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

const SPORTS_TABS = [
  { label: 'আসন্ন ম্যাচ', to: '/sports', active: false },
  { label: 'ফলাফল', to: '/sports/results', active: false },
  { label: 'খেলোয়াড়', to: '/sports/players', active: false },
  { label: 'দল', to: '/sports/teams', active: false },
  { label: 'জিনিসপত্র', to: '/sports/inventory', active: true },
];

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
    const q = search.trim().toLowerCase();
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
        if (!q) return true;
        const borrowers = (openIssuesByItem.get(it.id) || [])
          .map((i) => i.memberName)
          .join(' ')
          .toLowerCase();
        return (
          it.name.toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q) ||
          it.location.toLowerCase().includes(q) ||
          borrowers.includes(q)
        );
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
      {/* Header + Add */}
      <div className="glass-surface flex items-center justify-between gap-3 rounded-[22px] p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-[#10231C]">ইনভেন্টরি / জিনিসপত্র</h1>
            <p className="truncate text-xs text-[#47635A]">
              মজুদ, নেওয়া–ফেরত, কেনাকাটা ও মেরামতের হিসাব
            </p>
          </div>
        </div>
        {canEditInventory && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full bg-[#059669] px-4 text-sm font-bold text-white shadow-md shadow-[#059669]/20 hover:bg-[#065F46]"
          >
            <Plus className="h-4 w-4" />
            <span>জিনিস</span>
          </button>
        )}
      </div>

      {/* Sports Segment Navigation */}
      <div className="flex flex-wrap gap-2">
        {SPORTS_TABS.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className={`tap-scale inline-flex min-h-[48px] items-center rounded-full px-4 text-sm font-bold transition-colors ${
              t.active
                ? 'bg-[#059669] text-white shadow-sm shadow-[#059669]/20'
                : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* Top Glass Summary Card (real numbers only) */}
      <section className="glass-surface overflow-hidden rounded-[24px]">
        <div className="bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-4 text-white sm:p-5">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/15 px-3 py-2.5 text-center">
              <p className="text-[11px] font-medium text-emerald-100">মোট জিনিস</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{summary.itemTypes}</p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2.5 text-center">
              <p className="text-[11px] font-medium text-emerald-100">মোট সংখ্যা</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{summary.totalQty}</p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2.5 text-center">
              <p className="text-[11px] font-medium text-emerald-100">বাইরে গেছে</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{summary.outQty}</p>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between rounded-2xl bg-white/15 px-3 py-2 text-xs font-semibold">
              <span className="text-emerald-50">মেরামত দরকার</span>
              <span className="text-sm font-bold tabular-nums">{summary.repairQty}</span>
            </div>
            <div
              className={`flex items-center justify-between rounded-2xl px-3 py-2 text-xs font-semibold ${
                summary.overdueCount > 0 ? 'bg-rose-700/80 text-white' : 'bg-white/15 text-emerald-50'
              }`}
            >
              <span>মেয়াদ পেরিয়েছে</span>
              <span className="text-sm font-bold tabular-nums">{summary.overdueCount}</span>
            </div>
          </div>
        </div>

        {/* Sub-route Action Links */}
        <div className="grid grid-cols-2 divide-x divide-[#10231C]/8 bg-white/80">
          <Link
            to="/sports/inventory/issues"
            className="tap-scale flex min-h-[54px] items-center justify-between gap-2 px-4 py-2 hover:bg-emerald-50/70"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-[#10231C]">
              <ClipboardList className="h-4 w-4 text-emerald-600" />
              <span>বাইরে আছে</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                summary.overdueCount > 0
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {summary.outQty}
            </span>
          </Link>
          <Link
            to="/sports/inventory/buy"
            className="tap-scale flex min-h-[54px] items-center justify-between gap-2 px-4 py-2 hover:bg-emerald-50/70"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-[#10231C]">
              <ShoppingBag className="h-4 w-4 text-emerald-600" />
              <span>কিনতে হবে</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                lowStockItems.length > 0
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {lowStockItems.length}
            </span>
          </Link>
        </div>
      </section>

      {/* Filter Chips */}
      <div className="flex flex-wrap gap-2">
        {FILTER_CHIPS.map((c) => {
          const active = filter === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => updateParam('cat', c.key)}
              className={`tap-scale min-h-[48px] rounded-full px-4 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#065F46] text-white'
                  : 'border border-white bg-white/90 text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Search & Sort Row */}
      <div className="flex items-center gap-2">
        <div className="list-card flex min-h-[48px] flex-1 items-center gap-2 rounded-full px-4">
          <Search className="h-4 w-4 shrink-0 text-emerald-600" />
          <input
            type="search"
            value={search}
            onChange={(e) => updateParam('q', e.target.value)}
            placeholder="জিনিসের নাম বা জায়গা খুঁজুন…"
            className="w-full min-w-0 bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => updateParam('sort', sort === 'name' ? 'recent' : 'name')}
          className="list-card tap-scale min-h-[48px] shrink-0 rounded-full px-3.5 text-xs font-bold text-[#10231C]"
        >
          {sort === 'name' ? 'নাম অনুযায়ী' : 'সাম্প্রতিক'}
        </button>
      </div>

      {canEditInventory && items.some((it) => it.archived) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => updateParam('archived', showArchived ? '' : '1')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-3 text-xs font-semibold text-[#47635A]"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{showArchived ? 'সংরক্ষিত লুকান' : 'সংরক্ষিত জিনিস দেখুন'}</span>
          </button>
        </div>
      )}

      {/* Photo Card Grid */}
      {loading ? (
        <SkeletonCards count={6} />
      ) : filteredItems.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <Package className="h-6 w-6" />
          </div>
          <p className="mt-3 text-base font-bold text-[#10231C]">
            {items.length === 0
              ? 'এখনো কোনো জিনিসপত্র যুক্ত হয়নি'
              : 'এই ফিল্টারে কোনো জিনিস পাওয়া যায়নি'}
          </p>
          <p className="mt-1 text-xs text-[#47635A]">
            {canEditInventory && items.length === 0
              ? 'প্রথম জিনিস যোগ করতে নিচের বাটনে ট্যাপ করুন।'
              : 'অন্য ফিল্টার বেছে নিন বা সার্চ পরিষ্কার করুন।'}
          </p>
          {canEditInventory && items.length === 0 && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="tap-scale mt-4 inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন জিনিস যোগ করুন</span>
            </button>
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
                className={`group flex flex-col overflow-hidden rounded-[22px] border border-[#10231C]/10 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#059669]/30 hover:shadow-md ${
                  it.archived ? 'opacity-65' : ''
                }`}
              >
                {/* Photo / Category Banner */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#ECFDF5] via-[#D1FAE5] to-[#CCFBF1]">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={it.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[#065F46]/70">
                      <Package className="h-10 w-10" />
                      <span className="text-[11px] font-bold">{it.category}</span>
                    </div>
                  )}

                  {/* Top-left category & archive */}
                  <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
                    <span className="rounded-lg bg-white/92 px-2 py-0.5 text-[10px] font-bold text-[#065F46] shadow-sm backdrop-blur-sm">
                      {it.category}
                    </span>
                    {it.archived && (
                      <span className="rounded-lg bg-slate-800/85 px-2 py-0.5 text-[10px] font-bold text-white">
                        সংরক্ষিত
                      </span>
                    )}
                  </div>

                  {/* Top-right status badges */}
                  <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1">
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold shadow-sm ${cond.badgeBg} ${cond.badgeText}`}
                    >
                      {cond.label}
                    </span>
                    {lowStock && (
                      <span className="inline-flex items-center gap-0.5 rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        <span>মজুদ কম</span>
                      </span>
                    )}
                    {hasOverdue && (
                      <span className="rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                        মেয়াদ উত্তীর্ণ
                      </span>
                    )}
                  </div>
                </div>

                {/* Body */}
                <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                  <div>
                    <h2 className="line-clamp-1 text-[15px] font-extrabold text-[#10231C]">
                      {it.name}
                    </h2>
                    {it.location && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#47635A]">
                        <MapPin className="h-3 w-3 shrink-0 text-[#059669]" />
                        <span className="truncate">{it.location}</span>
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
                          lowStock ? 'bg-amber-500' : 'bg-[#059669]'
                        }`}
                        style={{ width: `${availPct}%` }}
                      />
                    </div>
                  </div>

                  {/* 4-cell Stats */}
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#F4F8F6] p-2 text-center text-[10px]">
                    <div>
                      <p className="text-[#47635A]">মোট</p>
                      <p className="text-xs font-extrabold tabular-nums text-[#10231C]">
                        {toBanglaDigits(it.totalQty)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">হাতে</p>
                      <p className="text-xs font-extrabold tabular-nums text-[#065F46]">
                        {toBanglaDigits(availableQty)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">বাইরে</p>
                      <p className="text-xs font-extrabold tabular-nums text-sky-700">
                        {toBanglaDigits(outQty)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">নষ্ট/মেরা.</p>
                      <p
                        className={`text-xs font-extrabold tabular-nums ${
                          issueBadCount > 0 ? 'text-rose-700' : 'text-slate-500'
                        }`}
                      >
                        {toBanglaDigits(issueBadCount)}
                      </p>
                    </div>
                  </div>

                  {/* Active borrower line (name + date) */}
                  {firstIssue && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200/70 bg-sky-50/70 px-2.5 py-1.5 text-[11px] text-sky-900">
                      <span className="flex min-w-0 items-center gap-1 font-bold">
                        <User className="h-3 w-3 shrink-0 text-sky-600" />
                        <span className="truncate">{firstIssue.memberName}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-sky-700">
                        <Calendar className="h-2.5 w-2.5" />
                        {formatDateUnified(firstIssue.issuedDate)}
                        {activeIssues.length > 1 && (
                          <span className="rounded bg-sky-200 px-1 text-[9px] font-bold">
                            +{toBanglaDigits(activeIssues.length - 1)}
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  {/* Footer action */}
                  <div className="mt-auto flex items-center justify-between border-t border-[#10231C]/8 pt-2 text-xs font-bold text-[#065F46]">
                    <span>বিস্তারিত ও নেওয়া–ফেরত</span>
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
