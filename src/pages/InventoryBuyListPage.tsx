import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Package,
  ShoppingBag,
} from 'lucide-react';
import { PurchaseFormSheet } from '../components/InventoryFormSheets';
import { useInventory } from '../context/InventoryContext';
import type { InventoryItemRecord } from '../types/inventory';

interface InventoryBuyListPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function InventoryBuyListPage({ onToast }: InventoryBuyListPageProps) {
  const { lowStockItems, itemPhotoMap, getOnHandQty, loading, canEditInventory } =
    useInventory();
  const [buyingItem, setBuyingItem] = useState<InventoryItemRecord | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/sports/inventory"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-xs hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>জিনিসপত্র</span>
        </Link>
      </div>

      <div className="glass-surface rounded-[24px] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">কিনতে হবে</h1>
            <p className="text-xs text-[#47635A]">
              যেসব জিনিসের সর্বনিম্ন মজুদ নির্ধারিত আছে এবং হাতে থাকা সংখ্যা সীমায় বা তার নিচে নেমেছে।
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          লোড হচ্ছে…
        </div>
      ) : lowStockItems.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="mt-3 text-base font-bold text-[#10231C]">
            এখন কোনো জিনিস কেনার তালিকা নেই
          </p>
          <p className="mt-1 text-xs text-[#47635A]">
            কোনো জিনিসের সর্বনিম্ন মজুদ সেট করতে জিনিসের বিস্তারিত পেজে গিয়ে সম্পাদনা করুন।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {lowStockItems.map((it) => {
            const onHand = getOnHandQty(it);
            const thumb = it.hasPhoto ? itemPhotoMap[it.id] : null;
            return (
              <div
                key={it.id}
                className="list-card flex items-center justify-between gap-3 rounded-[22px] border border-amber-200 p-3.5"
              >
                <Link
                  to={`/sports/inventory/${it.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={it.name}
                      className="h-14 w-14 shrink-0 rounded-2xl border border-white object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                      <Package className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[15px] font-bold text-[#10231C]">
                        {it.name}
                      </p>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        <AlertTriangle className="h-3 w-3" />
                        <span>মজুদ কম</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-semibold tabular-nums text-[#47635A]">
                      হাতে আছে: <span className="text-rose-700">{onHand}</span> · সর্বনিম্ন মজুদ:{' '}
                      {it.minStockLevel}
                    </p>
                  </div>
                </Link>

                {canEditInventory && (
                  <button
                    type="button"
                    onClick={() => setBuyingItem(it)}
                    className="tap-scale min-h-[44px] shrink-0 rounded-xl bg-orange-600 px-3 text-xs font-bold text-white hover:bg-orange-700"
                  >
                    কেনাকাটা
                  </button>
                )}
              </div>
            );
          })}
        </div>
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
