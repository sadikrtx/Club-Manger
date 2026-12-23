import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ChevronRight,
  ClipboardList,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trophy,
} from 'lucide-react';
import { ItemFormSheet } from '../components/InventoryFormSheets';
import { useInventory } from '../context/InventoryContext';
import {
  calculateOutQty,
  getItemConditionBadge,
  isIssueOverdue,
  isItemLowStock,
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
  { key: 'সাধারণ', label: 'সাধারণ' },
  { key: 'repair', label: 'মেরামত দরকার' },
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

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items
      .filter((it) => (showArchived ? true : !it.archived))
      .filter((it) => {
        if (filter === 'all') return true;
        if (filter === 'repair') return it.repairQty > 0;
        if (filter === 'out') return calculateOutQty(it.id, issues) > 0;
        return it.category === filter;
      })
      .filter((it) => {
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q) ||
          it.location.toLowerCase().includes(q)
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
  }, [items, issues, filter, search, sort, showArchived]);

  return (
    <div className="space-y-4">
      {/* Header + Add */}
      <div className="glass-surface flex items-center justify-between gap-3 rounded-[22px] p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-[#10231C]">খেলার জিনিসপত্র</h1>
            <p className="truncate text-xs text-[#47635A]">
              মজুদ, নেওয়া–ফেরত, কেনাকাটা ও মেরামতের হিসাব
            </p>
          </div>
        </div>
        {canEditInventory && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full bg-orange-600 px-4 text-sm font-bold text-white shadow-md shadow-orange-600/20 hover:bg-orange-700"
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
            className={`tap-scale inline-flex min-h-[42px] items-center rounded-full px-3.5 text-sm font-bold transition-colors ${
              t.active
                ? 'bg-orange-600 text-white shadow-sm shadow-orange-600/20'
                : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* Top Glass Summary Card (real numbers only) */}
      <section className="glass-surface overflow-hidden rounded-[24px]">
        <div className="bg-gradient-to-br from-orange-600 via-orange-600 to-amber-600 p-4 text-white sm:p-5">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/15 px-3 py-2.5 text-center">
              <p className="text-[11px] font-medium text-orange-100">মোট জিনিস</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{summary.itemTypes}</p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2.5 text-center">
              <p className="text-[11px] font-medium text-orange-100">মোট সংখ্যা</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{summary.totalQty}</p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2.5 text-center">
              <p className="text-[11px] font-medium text-orange-100">বাইরে গেছে</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{summary.outQty}</p>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between rounded-2xl bg-white/15 px-3 py-2 text-xs font-semibold">
              <span className="text-orange-50">মেরামত দরকার</span>
              <span className="text-sm font-bold tabular-nums">{summary.repairQty}</span>
            </div>
            <div
              className={`flex items-center justify-between rounded-2xl px-3 py-2 text-xs font-semibold ${
                summary.overdueCount > 0 ? 'bg-rose-700/80 text-white' : 'bg-white/15 text-orange-50'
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
            className="tap-scale flex min-h-[54px] items-center justify-between gap-2 px-4 py-2 hover:bg-orange-50/70"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-[#10231C]">
              <ClipboardList className="h-4 w-4 text-orange-600" />
              <span>বাইরে আছে</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                summary.overdueCount > 0
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-sky-100 text-sky-800'
              }`}
            >
              {summary.outQty}
            </span>
          </Link>
          <Link
            to="/sports/inventory/buy"
            className="tap-scale flex min-h-[54px] items-center justify-between gap-2 px-4 py-2 hover:bg-orange-50/70"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-[#10231C]">
              <ShoppingBag className="h-4 w-4 text-orange-600" />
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
              className={`tap-scale min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                active
                  ? 'bg-orange-600 text-white'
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
          <Search className="h-4 w-4 shrink-0 text-orange-600" />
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

      {/* List */}
      {loading ? (
        <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          লোড হচ্ছে…
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-orange-600">
            <Package className="h-6 w-6" />
          </div>
          <p className="mt-3 text-base font-bold text-[#10231C]">
            {items.length === 0
              ? 'এখনো কোনো খেলার জিনিস যুক্ত হয়নি'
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
              className="tap-scale mt-4 inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-orange-600 px-5 text-sm font-bold text-white shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন জিনিস যোগ করুন</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((it) => {
            const outQty = calculateOutQty(it.id, issues);
            const cond = getItemConditionBadge(it);
            const lowStock = isItemLowStock(it, issues);
            const hasOverdue = overdueByItem.has(it.id);
            const thumb = it.hasPhoto ? itemPhotoMap[it.id] : null;

            return (
              <Link
                key={it.id}
                to={`/sports/inventory/${it.id}`}
                className={`list-card tap-scale flex min-h-[86px] items-center gap-3.5 rounded-[22px] p-3.5 transition-colors hover:bg-white ${
                  it.archived ? 'opacity-65' : ''
                }`}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={it.name}
                    className="h-16 w-16 shrink-0 rounded-2xl border border-white object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                    <Package className="h-7 w-7" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="truncate text-[15px] font-bold text-[#10231C]">
                      {it.name}
                    </h2>
                    {it.archived && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        সংরক্ষিত
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-800">
                      {it.category}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${cond.badgeBg} ${cond.badgeText}`}
                    >
                      {cond.label}
                    </span>
                    {lowStock && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        <AlertTriangle className="h-3 w-3" />
                        <span>মজুদ কম</span>
                      </span>
                    )}
                    {hasOverdue && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                        মেয়াদ পেরিয়েছে
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-semibold tabular-nums text-[#47635A]">
                    মোট {it.totalQty} ·{' '}
                    <span className="text-emerald-700">ভালো আছে {it.goodQty}</span> ·{' '}
                    <span className={outQty > 0 ? 'text-sky-700' : ''}>
                      বাইরে গেছে {outQty}
                    </span>
                  </p>
                </div>

                <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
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
