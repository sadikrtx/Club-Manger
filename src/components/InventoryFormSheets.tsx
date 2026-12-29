import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, Minus, Package, Plus, Search, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../context/FinanceContext';
import { useInventory } from '../context/InventoryContext';
import { useMembers } from '../context/MembersContext';
import { useSports } from '../context/SportsContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMoney } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { toEnglishDigits } from '../lib/members';
import { MemberStatus } from '../types/club';
import { PAYMENT_METHODS, getPaymentMethodLabel, type PaymentMethod } from '../types/finance';
import {
  DEFAULT_INVENTORY_CATEGORIES,
  INVENTORY_LIMITS,
  getLocalTodayIso,
  type InventoryIssueRecord,
  type InventoryItemRecord,
} from '../types/inventory';
import { MatchStatus, getEffectiveMatchStatus } from '../types/sports';
import { BanglaDateInput } from './BanglaDateInput';

function parseNonNegInt(str: string): number {
  const cleaned = toEnglishDigits(str).replace(/[^\d-]/g, '').trim();
  if (cleaned === '') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.trunc(n) : NaN;
}

function parseNonNegNumber(str: string): number {
  const cleaned = toEnglishDigits(str).replace(/,/g, '').trim();
  if (cleaned === '') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

/* -------------------------------------------------------------------------- */
/* Item Form Sheet (Create / Edit)                                            */
/* -------------------------------------------------------------------------- */
export function ItemFormSheet({
  open,
  onClose,
  editingItem = null,
  initialPhotoUrl = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingItem?: InventoryItemRecord | null;
  initialPhotoUrl?: string | null;
  onSaved: (message: string, item?: InventoryItemRecord) => void;
}) {
  const { allCategories, saveItem, getOutQty } = useInventory();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(DEFAULT_INVENTORY_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [useCustomCat, setUseCustomCat] = useState(false);
  const [totalStr, setTotalStr] = useState('');
  const [goodStr, setGoodStr] = useState('');
  const [repairStr, setRepairStr] = useState('0');
  const [damagedStr, setDamagedStr] = useState('0');
  const [minStockStr, setMinStockStr] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');

  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      if ((DEFAULT_INVENTORY_CATEGORIES as readonly string[]).includes(editingItem.category)) {
        setCategory(editingItem.category);
        setUseCustomCat(false);
        setCustomCategory('');
      } else {
        setCategory('অন্যান্য');
        setUseCustomCat(true);
        setCustomCategory(editingItem.category);
      }
      setTotalStr(String(editingItem.totalQty));
      setGoodStr(String(editingItem.goodQty));
      setRepairStr(String(editingItem.repairQty));
      setDamagedStr(String(editingItem.damagedQty));
      setMinStockStr(
        editingItem.minStockLevel !== null && editingItem.minStockLevel !== undefined
          ? String(editingItem.minStockLevel)
          : '',
      );
      setLocation(editingItem.location);
      setNote(editingItem.note);
      setPhotoDataUrl(initialPhotoUrl || null);
    } else {
      setName('');
      setCategory(DEFAULT_INVENTORY_CATEGORIES[0]);
      setUseCustomCat(false);
      setCustomCategory('');
      setTotalStr('');
      setGoodStr('');
      setRepairStr('0');
      setDamagedStr('0');
      setMinStockStr('');
      setLocation('');
      setNote('');
      setPhotoDataUrl(null);
    }
    setPhotoChanged(false);
    setPhotoRemoved(false);
    setPhotoBusy(false);
    setSaving(false);
    setError(null);
  }, [open, editingItem, initialPhotoUrl]);

  const handlePhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setPhotoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        INVENTORY_LIMITS.PHOTO_DATA_URL_MAX,
        420,
      );
      setPhotoDataUrl(compressed);
      setPhotoChanged(true);
      setPhotoRemoved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবিটি নেওয়া যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const finalCat = useCustomCat ? customCategory.trim() : category.trim();
    if (!name.trim()) {
      setError('জিনিসের নাম লিখুন।');
      return;
    }
    if (!finalCat) {
      setError('ধরন/খেলা নির্বাচন করুন বা লিখুন।');
      return;
    }

    const totalQty = parseNonNegInt(totalStr);
    const goodQty = parseNonNegInt(goodStr);
    const repairQty = parseNonNegInt(repairStr);
    const damagedQty = parseNonNegInt(damagedStr);

    if (
      !Number.isFinite(totalQty) ||
      !Number.isFinite(goodQty) ||
      !Number.isFinite(repairQty) ||
      !Number.isFinite(damagedQty) ||
      totalQty < 0 ||
      goodQty < 0 ||
      repairQty < 0 ||
      damagedQty < 0
    ) {
      setError('সব সংখ্যা 0 বা তার বেশি পূর্ণসংখ্যা হতে হবে।');
      return;
    }

    if (goodQty + repairQty + damagedQty !== totalQty) {
      setError(
        `অবস্থার যোগফল মিলছে না: ভালো (${goodQty}) + মেরামত দরকার (${repairQty}) + নষ্ট (${damagedQty}) = ${goodQty + repairQty + damagedQty}, কিন্তু মোট সংখ্যা ${totalQty}।`,
      );
      return;
    }

    if (editingItem) {
      const outQty = getOutQty(editingItem.id);
      if (goodQty < outQty) {
        setError(
          `বর্তমানে ${outQty}টি বাইরে আছে। তাই ভালো সংখ্যা ${outQty}-এর কম করা যাবে না।`,
        );
        return;
      }
    }

    const minStockLevel =
      minStockStr.trim() === '' ? null : parseNonNegInt(minStockStr);
    if (minStockLevel !== null && (!Number.isFinite(minStockLevel) || minStockLevel < 0)) {
      setError('সর্বনিম্ন মজুদ সঠিক সংখ্যা হতে হবে।');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveItem(
        {
          name,
          category: finalCat,
          totalQty,
          goodQty,
          repairQty,
          damagedQty,
          minStockLevel,
          location,
          note,
          photoDataUrl: photoRemoved ? null : photoDataUrl,
          photoChanged,
          photoRemoved,
        },
        editingItem,
      );
      onSaved(editingItem ? 'জিনিসের তথ্য হালনাগাদ হয়েছে।' : 'নতুন জিনিস যুক্ত হয়েছে।', saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message !== 'permission-denied'
        ? err.message
        : getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const liveTotal = parseNonNegInt(totalStr) || 0;
  const liveSum =
    (parseNonNegInt(goodStr) || 0) +
    (parseNonNegInt(repairStr) || 0) +
    (parseNonNegInt(damagedStr) || 0);
  const sumMatches = totalStr.trim() !== '' && liveSum === liveTotal;
  const previewPhoto = photoRemoved ? null : photoDataUrl;

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving && !photoBusy) onClose();
      }}
      title={editingItem ? 'জিনিসের তথ্য সম্পাদনা' : 'নতুন জিনিস যোগ করুন'}
      subtitle="ভালো, মেরামত দরকার ও নষ্ট সংখ্যার যোগফল অবশ্যই মোট সংখ্যার সমান হতে হবে।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || photoBusy}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="inventory-item-form"
            disabled={saving || photoBusy}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="inventory-item-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Photo */}
        <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-3">
          {previewPhoto ? (
            <img
              src={previewPhoto}
              alt="জিনিসের ছবি"
              className="h-16 w-16 shrink-0 rounded-xl border border-white object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <Package className="h-7 w-7" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#10231C]">ছবি (ঐচ্ছিক)</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePhotoPick}
            />
            <div className="mt-1.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={photoBusy || saving}
                className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-100 px-3 text-xs font-bold text-emerald-800"
              >
                <Camera className="h-4 w-4" />
                <span>{photoBusy ? 'হচ্ছে…' : previewPhoto ? 'পরিবর্তন করুন' : 'ছবি বেছে নিন'}</span>
              </button>
              {previewPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(null);
                    setPhotoRemoved(true);
                    setPhotoChanged(false);
                  }}
                  className="tap-scale inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>মুছুন</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Name */}
        <div>
          <label htmlFor="inv-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            জিনিসের নাম <span className="text-rose-600">*</span>
          </label>
          <input
            id="inv-name"
            type="text"
            maxLength={INVENTORY_LIMITS.NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: ক্রিকেট বল, ব্যাট, জার্সি, ফুটবল"
            className="min-h-[50px] w-full rounded-2xl border border-emerald-200 bg-white px-4 text-base text-[#10231C]"
          />
        </div>

        {/* Category */}
        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">
            ধরন / খেলা <span className="text-rose-600">*</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...DEFAULT_INVENTORY_CATEGORIES, ...allCategories])).map((cat) => {
              const active = !useCustomCat && category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    setUseCustomCat(false);
                  }}
                  className={`tap-scale min-h-[44px] rounded-2xl border px-3.5 text-sm font-semibold ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setUseCustomCat(true)}
              className={`tap-scale min-h-[44px] rounded-2xl border px-3.5 text-sm font-semibold ${
                useCustomCat
                  ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                  : 'border-[#10231C]/12 bg-white text-[#10231C]'
              }`}
            >
              + অন্য নাম
            </button>
          </div>
          {useCustomCat && (
            <input
              type="text"
              maxLength={INVENTORY_LIMITS.CATEGORY_MAX}
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="যেমন: ব্যাডমিন্টন"
              className="mt-2 min-h-[48px] w-full rounded-2xl border border-emerald-200 bg-white px-4 text-sm text-[#10231C]"
            />
          )}
        </div>

        {/* Stock Split */}
        <div className="space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-[#10231C]">মজুদ ও অবস্থার ভাগ</p>
            {totalStr.trim() !== '' && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                  sumMatches
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                যোগফল: {liveSum} / {liveTotal}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="inv-total" className="mb-1 block text-xs font-semibold text-[#10231C]">
                মোট সংখ্যা <span className="text-rose-600">*</span>
              </label>
              <input
                id="inv-total"
                type="text"
                inputMode="numeric"
                value={totalStr}
                onChange={(e) => setTotalStr(e.target.value)}
                placeholder="যেমন: 10"
                className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
              />
            </div>
            <div>
              <label htmlFor="inv-good" className="mb-1 block text-xs font-semibold text-emerald-800">
                ভালো <span className="text-rose-600">*</span>
              </label>
              <input
                id="inv-good"
                type="text"
                inputMode="numeric"
                value={goodStr}
                onChange={(e) => setGoodStr(e.target.value)}
                placeholder="যেমন: 8"
                className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
              />
            </div>
            <div>
              <label htmlFor="inv-repair" className="mb-1 block text-xs font-semibold text-amber-800">
                মেরামত দরকার
              </label>
              <input
                id="inv-repair"
                type="text"
                inputMode="numeric"
                value={repairStr}
                onChange={(e) => setRepairStr(e.target.value)}
                placeholder="যেমন: 1"
                className="min-h-[48px] w-full rounded-xl border border-amber-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
              />
            </div>
            <div>
              <label htmlFor="inv-damaged" className="mb-1 block text-xs font-semibold text-rose-800">
                নষ্ট
              </label>
              <input
                id="inv-damaged"
                type="text"
                inputMode="numeric"
                value={damagedStr}
                onChange={(e) => setDamagedStr(e.target.value)}
                placeholder="যেমন: 1"
                className="min-h-[48px] w-full rounded-xl border border-rose-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
              />
            </div>
          </div>

          {editingItem && getOutQty(editingItem.id) > 0 && (
            <p className="text-xs font-semibold text-emerald-800">
              বর্তমানে বাইরে গেছে: {getOutQty(editingItem.id)}টি (ভালো সংখ্যা এর কম করা যাবে না)।
            </p>
          )}
        </div>

        {/* Min stock level */}
        <div>
          <label htmlFor="inv-min" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            সর্বনিম্ন মজুদ (ঐচ্ছিক সতর্কবার্তা)
          </label>
          <input
            id="inv-min"
            type="text"
            inputMode="numeric"
            value={minStockStr}
            onChange={(e) => setMinStockStr(e.target.value)}
            placeholder="যেমন: 6 (ফাঁকা রাখলে সতর্কবার্তা দেখাবে না)"
            className="min-h-[48px] w-full rounded-2xl border border-emerald-200 bg-white px-4 text-sm tabular-nums text-[#10231C]"
          />
        </div>

        {/* Location */}
        <div>
          <label htmlFor="inv-loc" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            রাখার জায়গা (ঐচ্ছিক)
          </label>
          <input
            id="inv-loc"
            type="text"
            maxLength={INVENTORY_LIMITS.LOCATION_MAX}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="যেমন: ক্লাব ঘরের আলমারি"
            className="min-h-[48px] w-full rounded-2xl border border-emerald-200 bg-white px-4 text-sm text-[#10231C]"
          />
        </div>

        {/* Note */}
        <div>
          <label htmlFor="inv-note" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            নোট (ঐচ্ছিক)
          </label>
          <textarea
            id="inv-note"
            rows={2}
            maxLength={INVENTORY_LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: জার্সি সাইজ M–XL, নম্বর 1–15"
            className="w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm text-[#10231C]"
          />
        </div>
      </form>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Issue Item Sheet (নেওয়া)                                                  */
/* -------------------------------------------------------------------------- */
function addDaysIsoLocal(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const ISSUE_CONDITION_CHIPS = ['ভালো অবস্থায়', 'সূঁচ/আনুষঙ্গিকসহ', 'ব্যাগসহ', 'খোলা'] as const;

export function IssueFormSheet({
  open,
  onClose,
  item,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItemRecord | null;
  onSaved: (message: string) => void;
}) {
  const { members } = useMembers();
  const { activePlayers, matches } = useSports();
  const { getOnHandQty, issueItem } = useInventory();

  const activeMembers = useMemo(
    () => (members.filter((m) => m.status === MemberStatus.ACTIVE).length > 0
      ? members.filter((m) => m.status === MemberStatus.ACTIVE)
      : members),
    [members],
  );
  const upcomingMatches = useMemo(
    () =>
      matches
        .filter((m) => !m.resultSaved && getEffectiveMatchStatus(m) === MatchStatus.UPCOMING)
        .sort((a, b) => a.dateTime.localeCompare(b.dateTime)),
    [matches],
  );

  const [qty, setQty] = useState(1);
  const [memberId, setMemberId] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [issuedDate, setIssuedDate] = useState(getLocalTodayIso());
  const [dueDate, setDueDate] = useState(addDaysIsoLocal(7));
  const [conditionNote, setConditionNote] = useState<string>('ভালো অবস্থায়');
  const [purpose, setPurpose] = useState('');
  const [matchId, setMatchId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQty(1);
    setMemberId('');
    setMemberQuery('');
    setPlayerId('');
    setIssuedDate(getLocalTodayIso());
    setDueDate(addDaysIsoLocal(7));
    setConditionNote('ভালো অবস্থায়');
    setPurpose('');
    setMatchId('');
    setSaving(false);
    setError(null);
  }, [open, item?.id]);

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return activeMembers.slice(0, 8);
    return activeMembers
      .filter((m) => {
        const hay = `${m.name} ${m.memberNumber || ''} ${m.mobile || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);
  }, [activeMembers, memberQuery]);

  if (!item) return null;
  const available = getOnHandQty(item);
  const selectedMember = memberId ? members.find((m) => m.id === memberId) || null : null;
  const matchingPlayers = activePlayers.filter((p) => p.memberId === memberId);
  const qtyValid = qty >= 1 && qty <= available;
  const canSubmit = Boolean(selectedMember) && qtyValid && !saving && available > 0;
  const remainingAfterIssue = Math.max(0, available - qty);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!qtyValid) {
      setError(`স্টকে আছে মাত্র ${toBanglaDigits(available)}টি।`);
      return;
    }
    if (!selectedMember) {
      setError('কে নিচ্ছেন (সদস্য) নির্বাচন করুন।');
      return;
    }

    const player = playerId ? activePlayers.find((p) => p.id === playerId) : undefined;
    const match = matchId ? matches.find((m) => m.id === matchId) : undefined;
    const combinedPurpose = [purpose.trim(), conditionNote.trim()]
      .filter(Boolean)
      .join(' · ')
      .slice(0, INVENTORY_LIMITS.PURPOSE_MAX);

    setSaving(true);
    try {
      await issueItem({
        item,
        qty,
        memberId: selectedMember.id,
        memberName: selectedMember.name,
        memberMobile: selectedMember.mobile || '',
        playerId: player?.id || '',
        playerLabel: player ? `#${player.jerseyNumber} ${player.memberName} (${player.sport})` : '',
        issuedDate,
        dueDate,
        purpose: combinedPurpose,
        matchId: match?.id || '',
        matchName: match ? `${match.teamName} বনাম ${match.opponent}` : '',
      });
      onSaved(`${selectedMember.name}-কে ${toBanglaDigits(qty)}টি ${item.name} দেওয়া হয়েছে।`);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message !== 'permission-denied'
          ? err.message
          : getSaveErrorMessage(err),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="ইস্যু করুন"
      subtitle={`${item.name} · স্টকে ${toBanglaDigits(available)}টি`}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[48px] rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-bold text-[#47635A] dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-200"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="inventory-issue-form"
            disabled={!canSubmit}
            className={`tap-scale min-h-[48px] rounded-xl px-4 text-sm font-bold transition-colors ${
              canSubmit
                ? 'bg-[#065F46] text-white hover:bg-[#047857]'
                : 'cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {saving ? 'হচ্ছে…' : 'ইস্যু নিশ্চিত করুন'}
          </button>
        </div>
      }
    >
      <form id="inventory-issue-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Quantity Stepper */}
        <div className="rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6]/70 p-3.5 dark:border-emerald-800/40 dark:bg-emerald-950/35">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
                সংখ্যা <span className="text-rose-600">*</span>
              </p>
              <p className="text-xs tabular-nums text-[#47635A] dark:text-emerald-200/75">
                দেওয়ার পর স্টকে থাকবে: {toBanglaDigits(remainingAfterIssue)}টি
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="সংখ্যা কমান"
                disabled={qty <= 1}
                onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#10231C] disabled:cursor-not-allowed disabled:opacity-40 dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-[36px] text-center text-lg font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                {toBanglaDigits(qty)}
              </span>
              <button
                type="button"
                aria-label="সংখ্যা বাড়ান"
                disabled={qty >= available}
                onClick={() => setQty((prev) => Math.min(available, prev + 1))}
                className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#10231C] disabled:cursor-not-allowed disabled:opacity-40 dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Searchable Member Picker */}
        <div className="space-y-2">
          <p className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
            কে নিচ্ছেন (সদস্য) <span className="text-rose-600">*</span>
          </p>

          {selectedMember && (
            <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#059669] bg-emerald-50/80 px-3.5 py-2.5 dark:border-emerald-500 dark:bg-emerald-950/60">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#065F46] dark:text-emerald-100">
                  {selectedMember.name}
                </p>
                <p className="text-xs tabular-nums text-[#47635A] dark:text-emerald-200/80">
                  {selectedMember.memberNumber}
                  {selectedMember.mobile ? ` · ${toBanglaDigits(selectedMember.mobile)}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMemberId('');
                  setPlayerId('');
                }}
                className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#065F46]"
              >
                বদলান
              </button>
            </div>
          )}

          {!selectedMember && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  type="text"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="নাম, আইডি বা মোবাইল নম্বর লিখুন..."
                  className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white pl-10 pr-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
                />
              </div>

              <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-[#10231C]/10 bg-white p-1.5 dark:border-emerald-800/40 dark:bg-[#0F2920]">
                {filteredMembers.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#47635A] dark:text-emerald-200/70">
                    কোনো সদস্য পাওয়া যায়নি।
                  </p>
                ) : (
                  filteredMembers.map((m) => {
                    const active = memberId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMemberId(m.id);
                          const firstPlayer = activePlayers.find((p) => p.memberId === m.id);
                          setPlayerId(firstPlayer?.id || '');
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors ${
                          active
                            ? 'bg-emerald-50 text-[#065F46]'
                            : 'hover:bg-[#F4F7F6] dark:hover:bg-emerald-950/50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#10231C] dark:text-emerald-50">
                            {m.name}
                          </p>
                          <p className="text-[11px] tabular-nums text-[#47635A] dark:text-emerald-200/75">
                            {m.memberNumber}
                            {m.mobile ? ` · ${toBanglaDigits(m.mobile)}` : ''}
                          </p>
                        </div>
                        {active && <Check className="h-4 w-4 shrink-0 text-[#059669]" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {matchingPlayers.length > 0 && (
          <div>
            <label htmlFor="iss-player" className="mb-1.5 block text-xs font-bold text-[#10231C] dark:text-emerald-50">
              খেলোয়াড়ের সাথে যুক্ত (ঐচ্ছিক)
            </label>
            <select
              id="iss-player"
              value={playerId}
              onChange={(e) => setPlayerId(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
            >
              <option value="">যুক্ত করবেন না</option>
              {matchingPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.jerseyNumber} {p.memberName} ({p.sport})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="iss-date" className="mb-1.5 block text-xs font-bold text-[#10231C] dark:text-emerald-50">
              ইস্যুর তারিখ
            </label>
            <BanglaDateInput
              id="iss-date"
              value={issuedDate}
              onChange={(val) => setIssuedDate(val)}
              className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
            />
          </div>
          <div>
            <label htmlFor="iss-due" className="mb-1.5 block text-xs font-bold text-[#10231C] dark:text-emerald-50">
              ফেরতের তারিখ
            </label>
            <BanglaDateInput
              id="iss-due"
              value={dueDate}
              min={issuedDate}
              onChange={(val) => setDueDate(val)}
              className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
            />
          </div>
        </div>

        {/* Condition & Accessories */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#10231C] dark:text-emerald-50">
            অবস্থা ও আনুষঙ্গিক
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ISSUE_CONDITION_CHIPS.map((chip) => {
              const active = conditionNote === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setConditionNote(active ? '' : chip)}
                  className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#065F46] text-white'
                      : 'border border-[#10231C]/12 bg-[#F4F7F6] text-[#47635A] dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-200'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="iss-purpose" className="mb-1.5 block text-xs font-bold text-[#10231C] dark:text-emerald-50">
            উদ্দেশ্য / নোট (ঐচ্ছিক)
          </label>
          <input
            id="iss-purpose"
            type="text"
            maxLength={INVENTORY_LIMITS.PURPOSE_MAX}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="যেমন: অনুশীলন, ম্যাচ, অতিরিক্ত সূঁচসহ"
            className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
          />
        </div>

        {upcomingMatches.length > 0 && (
          <div>
            <label htmlFor="iss-match" className="mb-1.5 block text-xs font-bold text-[#10231C] dark:text-emerald-50">
              আসন্ন ম্যাচের সাথে যুক্ত (ঐচ্ছিক)
            </label>
            <select
              id="iss-match"
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
            >
              <option value="">কোনো ম্যাচ নয়</option>
              {upcomingMatches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.sport}: {m.teamName} বনাম {m.opponent} ({m.date})
                </option>
              ))}
            </select>
          </div>
        )}
      </form>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Return Issue Sheet (ফেরত নিন / হারিয়েছে / নষ্ট)                           */
/* -------------------------------------------------------------------------- */
export function ReturnIssueSheet({
  open,
  onClose,
  issue,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  issue: InventoryIssueRecord | null;
  onSaved: (message: string) => void;
}) {
  const { returnIssue } = useInventory();

  const [goodStr, setGoodStr] = useState('0');
  const [repairStr, setRepairStr] = useState('0');
  const [damagedStr, setDamagedStr] = useState('0');
  const [lostStr, setLostStr] = useState('0');
  const [date, setDate] = useState(getLocalTodayIso());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !issue) return;
    setGoodStr(String(issue.qtyOpen));
    setRepairStr('0');
    setDamagedStr('0');
    setLostStr('0');
    setDate(getLocalTodayIso());
    setNote('');
    setSaving(false);
    setError(null);
  }, [open, issue]);

  if (!issue) return null;

  const g = parseNonNegInt(goodStr) || 0;
  const r = parseNonNegInt(repairStr) || 0;
  const d = parseNonNegInt(damagedStr) || 0;
  const l = parseNonNegInt(lostStr) || 0;
  const totalReturning = g + r + d + l;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (totalReturning <= 0) {
      setError('অন্তত 1টি ফেরত বা হারিয়েছে/নষ্ট সংখ্যা লিখুন।');
      return;
    }
    if (totalReturning > issue.qtyOpen) {
      setError(`বাকি আছে মাত্র ${issue.qtyOpen}টি। এর বেশি ফেরত নেওয়া যাবে না।`);
      return;
    }
    if ((l > 0 || d > 0) && !note.trim()) {
      setError('হারিয়ে যাওয়া বা নষ্ট হওয়ার ক্ষেত্রে সংক্ষিপ্ত কারণ/নোট লিখুন।');
      return;
    }

    setSaving(true);
    try {
      await returnIssue(issue, {
        goodQty: g,
        repairQty: r,
        damagedQty: d,
        lostQty: l,
        date,
        note,
      });
      const remaining = issue.qtyOpen - totalReturning;
      onSaved(
        remaining === 0
          ? `${issue.memberName}-এর কাছ থেকে ফেরত সম্পন্ন হয়েছে।`
          : `আংশিক ফেরত সংরক্ষিত হয়েছে (আরও বাকি: ${remaining}টি)।`,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message !== 'permission-denied'
          ? err.message
          : getSaveErrorMessage(err),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="ফেরত নিন"
      subtitle={`${issue.itemName} · ${issue.memberName} (বাকি ${issue.qtyOpen}টি)`}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="inventory-return-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'ফেরত নিশ্চিত করুন'}
          </button>
        </div>
      }
    >
      <form id="inventory-return-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between rounded-2xl bg-emerald-50/80 px-4 py-2.5 text-xs font-bold text-emerald-900">
          <span>মোট ফেরত / হিসাব বন্ধ:</span>
          <span className={`tabular-nums ${totalReturning > issue.qtyOpen ? 'text-rose-700' : ''}`}>
            {totalReturning} / {issue.qtyOpen}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ret-good" className="mb-1 block text-xs font-semibold text-emerald-800">
              ভালো অবস্থায় ফেরত
            </label>
            <input
              id="ret-good"
              type="text"
              inputMode="numeric"
              value={goodStr}
              onChange={(e) => setGoodStr(e.target.value)}
              placeholder="যেমন: 2"
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="ret-repair" className="mb-1 block text-xs font-semibold text-amber-800">
              মেরামত দরকার
            </label>
            <input
              id="ret-repair"
              type="text"
              inputMode="numeric"
              value={repairStr}
              onChange={(e) => setRepairStr(e.target.value)}
              placeholder="যেমন: 0"
              className="min-h-[48px] w-full rounded-xl border border-amber-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="ret-damaged" className="mb-1 block text-xs font-semibold text-rose-800">
              নষ্ট হয়েছে
            </label>
            <input
              id="ret-damaged"
              type="text"
              inputMode="numeric"
              value={damagedStr}
              onChange={(e) => setDamagedStr(e.target.value)}
              placeholder="যেমন: 1"
              className="min-h-[48px] w-full rounded-xl border border-rose-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="ret-lost" className="mb-1 block text-xs font-semibold text-rose-900">
              হারিয়ে গেছে
            </label>
            <input
              id="ret-lost"
              type="text"
              inputMode="numeric"
              value={lostStr}
              onChange={(e) => setLostStr(e.target.value)}
              placeholder="যেমন: 0"
              className="min-h-[48px] w-full rounded-xl border border-rose-300 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ret-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            ফেরতের তারিখ
          </label>
          <BanglaDateInput
            id="ret-date"
            value={date}
            onChange={(val) => setDate(val)}
            className="min-h-[48px] w-full rounded-2xl border border-emerald-200 bg-white px-4 text-sm text-[#10231C]"
          />
        </div>

        <div>
          <label htmlFor="ret-note" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            নোট {l > 0 || d > 0 ? <span className="text-rose-600">*</span> : '(ঐচ্ছিক)'}
          </label>
          <textarea
            id="ret-note"
            rows={2}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: একটি বল ফেটে গেছে"
            className="w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm text-[#10231C]"
          />
        </div>
      </form>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Purchase / Donation Form Sheet (কেনাকাটা যোগ করুন)                         */
/* -------------------------------------------------------------------------- */
export function PurchaseFormSheet({
  open,
  onClose,
  item,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItemRecord | null;
  onSaved: (message: string) => void;
}) {
  const { funds, totals } = useFinance();
  const { recordPurchase, isPresident } = useInventory();

  const [isDonation, setIsDonation] = useState(false);
  const [qtyStr, setQtyStr] = useState('1');
  const [unitPriceStr, setUnitPriceStr] = useState('');
  const [totalPriceStr, setTotalPriceStr] = useState('');
  const [date, setDate] = useState(getLocalTodayIso());
  const [vendor, setVendor] = useState('');
  const [fundId, setFundId] = useState('sports');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setIsDonation(false);
    setQtyStr('1');
    setUnitPriceStr('');
    setTotalPriceStr('');
    setDate(getLocalTodayIso());
    setVendor('');
    setFundId(funds.some((f) => f.id === 'sports') ? 'sports' : funds[0]?.id || 'main');
    setPaymentMethod('Cash');
    setNote('');
    setSaving(false);
    setError(null);
  }, [open, item?.id, funds]);

  if (!item) return null;

  const syncTotal = (nextQtyStr: string, nextUnitStr: string) => {
    const q = parseNonNegInt(nextQtyStr);
    const u = parseNonNegNumber(nextUnitStr);
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u >= 0 && nextUnitStr.trim() !== '') {
      setTotalPriceStr(String(Math.round(q * u * 100) / 100));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const qty = parseNonNegInt(qtyStr);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('সঠিক সংখ্যা লিখুন (কমপক্ষে 1)।');
      return;
    }
    const unitPrice = parseNonNegNumber(unitPriceStr) || 0;
    const totalPrice = parseNonNegNumber(totalPriceStr) || qty * unitPrice;

    if (isDonation && !vendor.trim()) {
      setError('দাতার নাম লিখুন।');
      return;
    }
    if (!isDonation && totalPrice <= 0) {
      setError('মোট দাম 0-এর বেশি লিখুন। অনুদান হলে "দান / অনুদান" বেছে নিন।');
      return;
    }

    setSaving(true);
    try {
      const res = await recordPurchase({
        item,
        qty,
        date,
        vendor,
        unitPrice: isDonation ? 0 : unitPrice,
        totalPrice: isDonation ? 0 : totalPrice,
        isDonation,
        fundId,
        paymentMethod,
        note,
      });
      if (res.mode === 'donation') {
        onSaved(`অনুদান হিসেবে ${qty}টি ${item.name} মজুদে যুক্ত হয়েছে।`);
      } else if (res.mode === 'paid') {
        onSaved(
          `কেনাকাটা সংরক্ষিত হয়েছে: ${qty}টি ${item.name} (${formatMoney(totalPrice)}) ও হিসাব বইয়ে যুক্ত হয়েছে।`,
        );
      } else {
        onSaved(
          `খরচের আবেদন পাঠানো হয়েছে (${formatMoney(totalPrice)})। অনুমোদন ও পরিশোধ হলে মজুদ স্বয়ংক্রিয়ভাবে বাড়বে।`,
        );
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message !== 'permission-denied'
          ? err.message
          : getSaveErrorMessage(err),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="কেনাকাটা যোগ করুন"
      subtitle={item.name}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="inventory-purchase-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : isDonation ? 'দান হিসেবে যোগ করুন' : isPresident ? 'কেনাকাটা ও ব্যয় সংরক্ষণ' : 'আবেদন পাঠান'}
          </button>
        </div>
      }
    >
      <form id="inventory-purchase-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setIsDonation(false)}
            className={`tap-scale min-h-[46px] rounded-2xl border text-sm font-bold ${
              !isDonation
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-[#10231C]/12 bg-white text-[#10231C]'
            }`}
          >
            ফান্ডের টাকায় কেনা
          </button>
          <button
            type="button"
            onClick={() => setIsDonation(true)}
            className={`tap-scale min-h-[46px] rounded-2xl border text-sm font-bold ${
              isDonation
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-[#10231C]/12 bg-white text-[#10231C]'
            }`}
          >
            দান / অনুদান
          </button>
        </div>

        {!isDonation && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs font-medium text-amber-900">
            {isPresident
              ? 'সভাপতির সরাসরি খরচ হিসেবে হিসাব বইয়ে একটি বাস্তব ব্যয় এন্ট্রি যুক্ত হবে এবং মজুদ সাথে সাথে বাড়বে।'
              : 'এটি খরচের আবেদন হিসেবে পাঠানো হবে। সভাপতির অনুমোদন ও ক্যাশিয়ারের পরিশোধ সম্পন্ন হলে তবেই মজুদ ও ফান্ড ব্যালেন্স আপডেট হবে—দুইবার হিসাব হবে না।'}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="pur-qty" className="mb-1 block text-xs font-semibold text-[#10231C]">
              সংখ্যা <span className="text-rose-600">*</span>
            </label>
            <input
              id="pur-qty"
              type="text"
              inputMode="numeric"
              value={qtyStr}
              onChange={(e) => {
                setQtyStr(e.target.value);
                syncTotal(e.target.value, unitPriceStr);
              }}
              placeholder="যেমন: 5"
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="pur-date" className="mb-1 block text-xs font-semibold text-[#10231C]">
              তারিখ
            </label>
            <BanglaDateInput
              id="pur-date"
              value={date}
              onChange={(val) => setDate(val)}
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm text-[#10231C]"
            />
          </div>
        </div>

        {!isDonation && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pur-unit" className="mb-1 block text-xs font-semibold text-[#10231C]">
                একক দাম (৳)
              </label>
              <input
                id="pur-unit"
                type="text"
                inputMode="decimal"
                value={unitPriceStr}
                onChange={(e) => {
                  setUnitPriceStr(e.target.value);
                  syncTotal(qtyStr, e.target.value);
                }}
                placeholder="যেমন: 200"
                className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
              />
            </div>
            <div>
              <label htmlFor="pur-total" className="mb-1 block text-xs font-semibold text-[#10231C]">
                মোট দাম (৳) <span className="text-rose-600">*</span>
              </label>
              <input
                id="pur-total"
                type="text"
                inputMode="decimal"
                value={totalPriceStr}
                onChange={(e) => setTotalPriceStr(e.target.value)}
                placeholder="যেমন: 1000"
                className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="pur-vendor" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            {isDonation ? (
              <>
                দাতার নাম <span className="text-rose-600">*</span>
              </>
            ) : (
              'দোকান / কার কাছ থেকে (ঐচ্ছিক)'
            )}
          </label>
          <input
            id="pur-vendor"
            type="text"
            maxLength={INVENTORY_LIMITS.VENDOR_MAX}
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            placeholder={isDonation ? 'যেমন: করিম ভাই' : 'যেমন: নিউ স্পোর্টস হাউস'}
            className="min-h-[48px] w-full rounded-2xl border border-emerald-200 bg-white px-4 text-sm text-[#10231C]"
          />
        </div>

        {!isDonation && (
          <>
            <div>
              <p className="mb-2 text-sm font-semibold text-[#10231C]">কোন তহবিল</p>
              <div className="flex flex-wrap gap-2">
                {funds.map((f) => {
                  const active = fundId === f.id;
                  const bal = totals.fundSummaries[f.id]?.balance ?? 0;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFundId(f.id)}
                      className={`tap-scale min-h-[46px] rounded-2xl border px-3 py-1.5 text-left ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-[#10231C]/12 bg-white text-[#10231C]'
                      }`}
                    >
                      <span className="block text-xs font-bold leading-tight">{f.name}</span>
                      <span className={`block text-[10px] tabular-nums ${active ? 'text-emerald-100' : 'text-[#47635A]'}`}>
                        {formatMoney(bal)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isPresident && (
              <div>
                <p className="mb-2 text-sm font-semibold text-[#10231C]">পেমেন্ট মাধ্যম</p>
                <div className="grid grid-cols-4 gap-2">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentMethod(pm)}
                      className={`tap-scale min-h-[44px] rounded-xl border text-xs font-bold ${
                        paymentMethod === pm
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-[#10231C]/12 bg-white text-[#10231C]'
                      }`}
                    >
                      {getPaymentMethodLabel(pm)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div>
          <label htmlFor="pur-note" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            নোট (ঐচ্ছিক)
          </label>
          <textarea
            id="pur-note"
            rows={2}
            maxLength={INVENTORY_LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: ভালো মানের লেদার বল"
            className="w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm text-[#10231C]"
          />
        </div>
      </form>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Repair Form Sheet (মেরামত)                                                 */
/* -------------------------------------------------------------------------- */
export function RepairFormSheet({
  open,
  onClose,
  item,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItemRecord | null;
  onSaved: (message: string) => void;
}) {
  const { funds, totals } = useFinance();
  const { recordRepair, isPresident } = useInventory();

  const [qtyStr, setQtyStr] = useState('1');
  const [description, setDescription] = useState('');
  const [costStr, setCostStr] = useState('');
  const [date, setDate] = useState(getLocalTodayIso());
  const [vendor, setVendor] = useState('');
  const [fundId, setFundId] = useState('sports');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQtyStr('1');
    setDescription('');
    setCostStr('');
    setDate(getLocalTodayIso());
    setVendor('');
    setFundId(funds.some((f) => f.id === 'sports') ? 'sports' : funds[0]?.id || 'main');
    setPaymentMethod('Cash');
    setNote('');
    setSaving(false);
    setError(null);
  }, [open, item?.id, funds]);

  if (!item) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const qty = parseNonNegInt(qtyStr);
    const cost = parseNonNegNumber(costStr);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('কমপক্ষে 1টি মেরামত সংখ্যা লিখুন।');
      return;
    }
    if (qty > item.repairQty) {
      setError(`মেরামত দরকার এমন সংখ্যা মাত্র ${item.repairQty}টি।`);
      return;
    }
    if (!description.trim()) {
      setError('কী মেরামত করা হয়েছে তা লিখুন।');
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setError('সঠিক খরচ লিখুন (বিনা খরচে হলে 0)।');
      return;
    }

    setSaving(true);
    try {
      const res = await recordRepair({
        item,
        qty,
        description,
        cost,
        date,
        vendor,
        fundId,
        paymentMethod,
        note,
      });
      if (res.mode === 'free') {
        onSaved(`মেরামত সম্পন্ন: ${qty}টি ${item.name} ভালো মজুদে যুক্ত হয়েছে।`);
      } else if (res.mode === 'paid') {
        onSaved(
          `মেরামত সম্পন্ন (${formatMoney(cost)}): ${qty}টি ${item.name} ভালো মজুদে যুক্ত ও হিসাব বইয়ে লেখা হয়েছে।`,
        );
      } else {
        onSaved(
          `মেরামতের খরচের আবেদন পাঠানো হয়েছে (${formatMoney(cost)})। পরিশোধ হলে ${qty}টি ভালো মজুদে যুক্ত হবে।`,
        );
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message !== 'permission-denied'
          ? err.message
          : getSaveErrorMessage(err),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="মেরামত যোগ করুন"
      subtitle={`${item.name} · মেরামত দরকার ${item.repairQty}টি`}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="inventory-repair-form"
            disabled={saving || item.repairQty === 0}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="inventory-repair-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="rep-qty" className="mb-1 block text-xs font-semibold text-[#10231C]">
              কয়টি মেরামত <span className="text-rose-600">*</span>
            </label>
            <input
              id="rep-qty"
              type="text"
              inputMode="numeric"
              value={qtyStr}
              onChange={(e) => setQtyStr(e.target.value)}
              placeholder="যেমন: 1"
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="rep-cost" className="mb-1 block text-xs font-semibold text-[#10231C]">
              খরচ (৳)
            </label>
            <input
              id="rep-cost"
              type="text"
              inputMode="decimal"
              value={costStr}
              onChange={(e) => setCostStr(e.target.value)}
              placeholder="যেমন: 300"
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="rep-desc" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            কী মেরামত করা হয়েছে <span className="text-rose-600">*</span>
          </label>
          <input
            id="rep-desc"
            type="text"
            maxLength={INVENTORY_LIMITS.DESCRIPTION_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="যেমন: ব্যাটের হাতল বদলানো হয়েছে"
            className="min-h-[48px] w-full rounded-2xl border border-emerald-200 bg-white px-4 text-sm text-[#10231C]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="rep-date" className="mb-1 block text-xs font-semibold text-[#10231C]">
              তারিখ
            </label>
            <BanglaDateInput
              id="rep-date"
              value={date}
              onChange={(val) => setDate(val)}
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="rep-vendor" className="mb-1 block text-xs font-semibold text-[#10231C]">
              দোকান / মিস্ত্রি
            </label>
            <input
              id="rep-vendor"
              type="text"
              maxLength={INVENTORY_LIMITS.VENDOR_MAX}
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="যেমন: মিজান স্পোর্টস"
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm text-[#10231C]"
            />
          </div>
        </div>

        {(parseNonNegNumber(costStr) || 0) > 0 && (
          <>
            <div>
              <p className="mb-2 text-sm font-semibold text-[#10231C]">কোন তহবিল</p>
              <div className="flex flex-wrap gap-2">
                {funds.map((f) => {
                  const active = fundId === f.id;
                  const bal = totals.fundSummaries[f.id]?.balance ?? 0;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFundId(f.id)}
                      className={`tap-scale min-h-[46px] rounded-2xl border px-3 py-1.5 text-left ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-[#10231C]/12 bg-white text-[#10231C]'
                      }`}
                    >
                      <span className="block text-xs font-bold leading-tight">{f.name}</span>
                      <span className={`block text-[10px] tabular-nums ${active ? 'text-emerald-100' : 'text-[#47635A]'}`}>
                        {formatMoney(bal)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isPresident && (
              <div>
                <p className="mb-2 text-sm font-semibold text-[#10231C]">পেমেন্ট মাধ্যম</p>
                <div className="grid grid-cols-4 gap-2">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentMethod(pm)}
                      className={`tap-scale min-h-[44px] rounded-xl border text-xs font-bold ${
                        paymentMethod === pm
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-[#10231C]/12 bg-white text-[#10231C]'
                      }`}
                    >
                      {getPaymentMethodLabel(pm)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div>
          <label htmlFor="rep-note" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            নোট (ঐচ্ছিক)
          </label>
          <textarea
            id="rep-note"
            rows={2}
            maxLength={INVENTORY_LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: ৩ দিন পর ডেলিভারি"
            className="w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm text-[#10231C]"
          />
        </div>
      </form>
    </BottomSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Stock Adjustment Sheet (মজুদ ঠিক করুন — admin only)                        */
/* -------------------------------------------------------------------------- */
export function StockAdjustSheet({
  open,
  onClose,
  item,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  item: InventoryItemRecord | null;
  onSaved: (message: string) => void;
}) {
  const { adjustStock, getOutQty } = useInventory();

  const [totalStr, setTotalStr] = useState('0');
  const [goodStr, setGoodStr] = useState('0');
  const [repairStr, setRepairStr] = useState('0');
  const [damagedStr, setDamagedStr] = useState('0');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    setTotalStr(String(item.totalQty));
    setGoodStr(String(item.goodQty));
    setRepairStr(String(item.repairQty));
    setDamagedStr(String(item.damagedQty));
    setReason('');
    setSaving(false);
    setError(null);
  }, [open, item]);

  if (!item) return null;

  const outQty = getOutQty(item.id);
  const liveTotal = parseNonNegInt(totalStr) || 0;
  const liveSum =
    (parseNonNegInt(goodStr) || 0) +
    (parseNonNegInt(repairStr) || 0) +
    (parseNonNegInt(damagedStr) || 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const totalQty = parseNonNegInt(totalStr);
    const goodQty = parseNonNegInt(goodStr);
    const repairQty = parseNonNegInt(repairStr);
    const damagedQty = parseNonNegInt(damagedStr);

    if (!reason.trim()) {
      setError('মজুদ সংশোধনের কারণ লেখা বাধ্যতামূলক।');
      return;
    }
    if (goodQty + repairQty + damagedQty !== totalQty) {
      setError(
        `যোগফল মিলছে না: ${goodQty} + ${repairQty} + ${damagedQty} = ${goodQty + repairQty + damagedQty}, কিন্তু মোট ${totalQty}।`,
      );
      return;
    }
    if (goodQty < outQty) {
      setError(`বর্তমানে ${outQty}টি বাইরে আছে। ভালো সংখ্যা ${outQty}-এর কম হতে পারবে না।`);
      return;
    }

    setSaving(true);
    try {
      await adjustStock({
        item,
        totalQty,
        goodQty,
        repairQty,
        damagedQty,
        reason,
      });
      onSaved('মজুদ সংশোধন করা হয়েছে এবং পরিবর্তনের ইতিহাস সংরক্ষিত হয়েছে।');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message !== 'permission-denied'
          ? err.message
          : getSaveErrorMessage(err),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="মজুদ ঠিক করুন"
      subtitle={`${item.name} (গননার ভুল বা অডিট সংশোধন)`}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="inventory-adjust-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংশোধন নিশ্চিত করুন'}
          </button>
        </div>
      }
    >
      <form id="inventory-adjust-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between rounded-2xl bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
          <span>আগে: মোট {item.totalQty} · ভালো {item.goodQty} · মেরামত {item.repairQty} · নষ্ট {item.damagedQty}</span>
        </div>

        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-[#47635A]">বাইরে আছে: {outQty}টি</span>
          <span className={liveSum === liveTotal ? 'text-emerald-700' : 'text-rose-700'}>
            যোগফল: {liveSum} / {liveTotal}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="adj-total" className="mb-1 block text-xs font-semibold text-[#10231C]">
              নতুন মোট
            </label>
            <input
              id="adj-total"
              type="text"
              inputMode="numeric"
              value={totalStr}
              onChange={(e) => setTotalStr(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="adj-good" className="mb-1 block text-xs font-semibold text-emerald-800">
              নতুন ভালো
            </label>
            <input
              id="adj-good"
              type="text"
              inputMode="numeric"
              value={goodStr}
              onChange={(e) => setGoodStr(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="adj-repair" className="mb-1 block text-xs font-semibold text-amber-800">
              নতুন মেরামত দরকার
            </label>
            <input
              id="adj-repair"
              type="text"
              inputMode="numeric"
              value={repairStr}
              onChange={(e) => setRepairStr(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-amber-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="adj-damaged" className="mb-1 block text-xs font-semibold text-rose-800">
              নতুন নষ্ট
            </label>
            <input
              id="adj-damaged"
              type="text"
              inputMode="numeric"
              value={damagedStr}
              onChange={(e) => setDamagedStr(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-rose-200 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="adj-reason" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            সংশোধনের কারণ <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="adj-reason"
            rows={2}
            maxLength={INVENTORY_LIMITS.REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="যেমন: বার্ষিক গননায় ১টি বল কম পাওয়া গেছে"
            className="w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm text-[#10231C]"
          />
        </div>
      </form>
    </BottomSheet>
  );
}
