import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { PurchaseFormSheet } from '../components/InventoryFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { useInventory } from '../context/InventoryContext';
import { toBanglaDigits } from '../lib/format';
import {
  INVENTORY_LIMITS,
  type InventoryBuyListItemRecord,
  type InventoryItemRecord,
} from '../types/inventory';

interface InventoryBuyListPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function InventoryBuyListPage({ onToast }: InventoryBuyListPageProps) {
  const {
    buyList,
    pendingBuyList,
    lowStockItems,
    allCategories,
    itemPhotoMap,
    getOnHandQty,
    loading,
    canEditInventory,
    canAdminInventory,
    addBuyListItem,
    markBuyListItemBought,
    deleteBuyListItem,
  } = useInventory();

  const [buyingItem, setBuyingItem] = useState<InventoryItemRecord | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [qtyStr, setQtyStr] = useState('1');
  const [category, setCategory] = useState('সাধারণ');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const boughtItems = useMemo(
    () => buyList.filter((b) => b.status === 'bought').slice(0, 8),
    [buyList],
  );

  const resetForm = () => {
    setName('');
    setQtyStr('1');
    setCategory('সাধারণ');
    setNote('');
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const qty = Number(qtyStr);
    if (!name.trim()) {
      onToast('error', 'জিনিসের নাম লিখুন।');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      onToast('error', 'সঠিক সংখ্যা লিখুন।');
      return;
    }
    setSaving(true);
    try {
      await addBuyListItem({
        name: name.trim(),
        qty: Math.trunc(qty),
        category: category || 'সাধারণ',
        note: note.trim(),
      });
      resetForm();
      setShowAddForm(false);
      onToast('success', 'কেনার তালিকায় যোগ হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'যোগ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkBought = async (item: InventoryBuyListItemRecord) => {
    setBusyId(item.id);
    try {
      const res = await markBuyListItemBought(item);
      onToast(
        'success',
        res.merged
          ? 'কেনা হয়েছে — আগের মজুদে যোগ হয়েছে।'
          : 'কেনা হয়েছে — নতুন জিনিস হিসেবে যোগ হয়েছে।',
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: InventoryBuyListItemRecord) => {
    setBusyId(item.id);
    try {
      await deleteBuyListItem(item.id);
      onToast('success', 'তালিকা থেকে মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'মুছে ফেলা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const hasNothing = pendingBuyList.length === 0 && lowStockItems.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] border border-[#10231C]/10 bg-white px-3.5 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/sports/inventory"
            className="tap-scale inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span>জিনিসপত্র</span>
          </Link>
          <h1 className="truncate text-lg font-bold text-[#10231C]">কিনতে হবে</h1>
        </div>

        {canAdminInventory && (
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="tap-scale inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#065F46] px-3.5 text-xs font-semibold text-white hover:bg-[#054d39]"
          >
            {showAddForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-4 w-4" />}
            <span>{showAddForm ? 'বন্ধ করুন' : 'যোগ করুন'}</span>
          </button>
        )}
      </div>

      {showAddForm && canAdminInventory && (
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded-[16px] border border-[#10231C]/10 bg-white p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-semibold text-[#10231C]">
                জিনিসের নাম
              </label>
              <input
                type="text"
                required
                maxLength={INVENTORY_LIMITS.NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: ক্রিকেট বল"
                className="min-h-[42px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-[#065F46] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#10231C]">
                সংখ্যা
              </label>
              <input
                type="number"
                required
                min={1}
                max={100000}
                step={1}
                value={qtyStr}
                onChange={(e) => setQtyStr(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm tabular-nums text-[#10231C] focus:border-[#065F46] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[#10231C]">
                ধরন
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-[#065F46] focus:outline-none"
              >
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#10231C]">
              নোট
            </label>
            <input
              type="text"
              maxLength={INVENTORY_LIMITS.NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ঐচ্ছিক"
              className="min-h-[42px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-[#065F46] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowAddForm(false);
              }}
              className="tap-scale min-h-[38px] rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#47635A] hover:bg-[#F3F6F5]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="tap-scale min-h-[38px] rounded-xl bg-[#065F46] px-4 text-xs font-semibold text-white hover:bg-[#054d39] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <SkeletonCards count={3} />
      ) : hasNothing ? (
        <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[#10231C]/10 bg-white px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
              <ShoppingBag className="h-4.5 w-4.5" />
            </span>
            <p className="truncate text-sm font-semibold text-[#10231C]">
              কেনার তালিকায় কিছু নেই
            </p>
          </div>
          {canAdminInventory && !showAddForm && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="tap-scale inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>যোগ করুন</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {pendingBuyList.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="px-0.5 text-xs font-bold text-[#47635A]">
                কেনার তালিকা ({toBanglaDigits(pendingBuyList.length)})
              </h2>
              {pendingBuyList.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#10231C]/10 bg-white p-3.5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
                        <ShoppingBag className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-[15px] font-bold text-[#10231C]">
                            {item.name}
                          </p>
                          <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#10231C]">
                            × {toBanglaDigits(item.qty)}টি
                          </span>
                          <span className="rounded-md border border-[#10231C]/10 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#47635A]">
                            {item.category}
                          </span>
                        </div>
                        {item.note && (
                          <p className="mt-0.5 text-xs text-[#47635A]">{item.note}</p>
                        )}
                        <p className="mt-1 text-[11px] font-medium text-[#47635A]">
                          যোগ করেছেন: {item.createdByName || '—'}
                        </p>
                      </div>
                    </div>

                    {canAdminInventory && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMarkBought(item)}
                          className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#065F46] px-3 text-xs font-semibold text-white hover:bg-[#054d39] disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>কেনা হয়েছে</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(item)}
                          aria-label="মুছে ফেলুন"
                          className="tap-scale inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#47635A] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {lowStockItems.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="px-0.5 text-xs font-bold text-[#47635A]">
                কম মজুদ ({toBanglaDigits(lowStockItems.length)})
              </h2>
              {lowStockItems.map((it) => {
                const onHand = getOnHandQty(it);
                const thumb = it.hasPhoto ? itemPhotoMap[it.id] : null;
                return (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-3 rounded-[16px] border border-amber-200 bg-white p-3.5"
                  >
                    <Link
                      to={`/sports/inventory/${it.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={it.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-[#10231C]/10 object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
                          <Package className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-[15px] font-bold text-[#10231C]">
                            {it.name}
                          </p>
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <AlertTriangle className="h-3 w-3" />
                            <span>মজুদ কম</span>
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-semibold tabular-nums text-[#47635A]">
                          হাতে আছে: <span className="text-rose-700">{toBanglaDigits(onHand)}</span> · সর্বনিম্ন:{' '}
                          {toBanglaDigits(it.minStockLevel ?? 0)}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-[#47635A]">
                          যোগ করেছেন: {it.createdByName || '—'}
                        </p>
                      </div>
                    </Link>

                    {canEditInventory && (
                      <button
                        type="button"
                        onClick={() => setBuyingItem(it)}
                        className="tap-scale min-h-[38px] shrink-0 rounded-xl bg-[#065F46] px-3 text-xs font-semibold text-white hover:bg-[#054d39]"
                      >
                        কেনাকাটা
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}

      {boughtItems.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-0.5 text-xs font-bold text-[#47635A]">
            সম্প্রতি কেনা হয়েছে
          </h2>
          <div className="divide-y divide-[#10231C]/8 overflow-hidden rounded-[16px] border border-[#10231C]/10 bg-white">
            {boughtItems.map((b) => (
              <Link
                key={b.id}
                to={b.linkedItemId ? `/sports/inventory/${b.linkedItemId}` : '/sports/inventory'}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-[#F3F6F5]/70"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#065F46]" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#10231C]">
                      {b.name} × {toBanglaDigits(b.qty)}টি
                    </p>
                    <p className="truncate text-[11px] text-[#47635A]">
                      যোগ করেছেন: {b.createdByName || '—'} · কিনেছেন: {b.boughtByName || '—'}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[10px] font-semibold text-[#47635A]">
                  {b.category}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <PurchaseFormSheet
        open={Boolean(buyingItem)}
        item={buyingItem}
        onClose={() => setBuyingItem(null)}
        onSaved={(msg) => onToast('success', msg)}
      />
    </div>
  );
}
