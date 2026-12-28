import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  Calendar,
  Droplet,
  HeartHandshake,
  ImagePlus,
  MapPin,
  Package,
  Phone,
  Plus,
  RotateCcw,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { BottomSheet } from '../BottomSheet';
import { SearchHighlightText } from '../SearchHighlightText';
import { compressImageToDataUrl } from '../../lib/clubTheme';
import { db } from '../../lib/firebase';
import { formatDateUnified, toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { matchesAllWords } from '../../lib/search';
import { ClubRole } from '../../types/club';
import type {
  TenantInventoryIssueRecord,
  TenantInventoryItem,
  TenantSectionSharedProps,
  TenantSocialRecord,
} from './tenantTypes';

const TENANT_INV_CATEGORIES = [
  'ক্রিকেট',
  'ফুটবল',
  'ক্রীড়া সামগ্রী',
  'আসবাব ও ইলেকট্রনিক্স',
  'বই ও শিক্ষা',
  'সামাজিক ও ত্রাণ',
  'সাধারণ',
] as const;

const TENANT_INV_FILTERS = [
  { key: 'all', label: 'সব' },
  { key: 'ক্রিকেট', label: 'ক্রিকেট' },
  { key: 'ফুটবল', label: 'ফুটবল' },
  { key: 'ক্রীড়া সামগ্রী', label: 'ক্রীড়া' },
  { key: 'আসবাব ও ইলেকট্রনিক্স', label: 'আসবাব/ইলেক.' },
  { key: 'বই ও শিক্ষা', label: 'বই/শিক্ষা' },
  { key: 'সামাজিক ও ত্রাণ', label: 'সামাজিক' },
  { key: 'সাধারণ', label: 'সাধারণ' },
  { key: 'low', label: 'স্টক কম' },
  { key: 'issued', label: 'ধারে আছে' },
  { key: 'bad', label: 'মেরামত/নষ্ট' },
];

interface Props extends TenantSectionSharedProps {
  mode: 'inventory' | 'social';
  inventory: TenantInventoryItem[];
  socialItems: TenantSocialRecord[];
}

export function TenantInventorySocialSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  accessCan,
  members,
  inventory,
  socialItems,
  showNotice,
}: Props) {
  const canCreateInventory = accessCan
    ? accessCan.create
    : userRole === ClubRole.PRESIDENT ||
      userRole === ClubRole.GENERAL_SECRETARY ||
      userRole === ClubRole.SPORTS_SECRETARY;
  const canEditInventory = accessCan
    ? accessCan.create || accessCan.edit || accessCan.delete
    : userRole === ClubRole.PRESIDENT ||
      userRole === ClubRole.GENERAL_SECRETARY ||
      userRole === ClubRole.SPORTS_SECRETARY;
  const canEditSocial = accessCan
    ? accessCan.create || accessCan.edit || accessCan.delete
    : userRole === ClubRole.PRESIDENT ||
      userRole === ClubRole.GENERAL_SECRETARY ||
      userRole === ClubRole.SOCIAL_WELFARE_SECRETARY;

  // Inventory form
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState<string>('ক্রীড়া সামগ্রী');
  const [invQty, setInvQty] = useState('1');
  const [invMin, setInvMin] = useState('1');
  const [invLocation, setInvLocation] = useState('');
  const [invPhoto, setInvPhoto] = useState('');
  const [invPhotoBusy, setInvPhotoBusy] = useState(false);
  const [invBusy, setInvBusy] = useState(false);
  const invPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Inventory search & filter
  const [invFilter, setInvFilter] = useState('all');
  const [invSearch, setInvSearch] = useState('');

  // Issue / return sheet state
  const [issueSheetItemId, setIssueSheetItemId] = useState<string | null>(null);
  const [issueMemberId, setIssueMemberId] = useState('');
  const [issueMemberName, setIssueMemberName] = useState('');
  const [issueQty, setIssueQty] = useState('1');
  const [issueDate, setIssueDate] = useState(() => getTodayIso());
  const [issueDueDate, setIssueDueDate] = useState('');
  const [issueBusy, setIssueBusy] = useState(false);

  // Social form
  const [socKind, setSocKind] = useState<TenantSocialRecord['kind']>('activity');
  const [socTitle, setSocTitle] = useState('');
  const [socLocation, setSocLocation] = useState('');
  const [socDate, setSocDate] = useState(getTodayIso());
  const [socBlood, setSocBlood] = useState('O+');
  const [socPhone, setSocPhone] = useState('');
  const [socDesc, setSocDesc] = useState('');
  const [socBusy, setSocBusy] = useState(false);

  const activeIssueItem = useMemo(
    () => inventory.find((it) => it.id === issueSheetItemId) || null,
    [inventory, issueSheetItemId],
  );

  const handleInvPhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setInvPhotoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file, 960, 175000);
      setInvPhoto(compressed);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'ছবি যুক্ত করা যায়নি।');
    } finally {
      setInvPhotoBusy(false);
    }
  };

  const handleAddInventory = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditInventory || isReadOnly || !invName.trim()) return;
    setInvBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'inventory'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        name: invName.trim().slice(0, 120),
        category: invCat,
        qtyTotal: Math.max(0, Number(invQty) || 0),
        qtyRepair: 0,
        qtyDamaged: 0,
        qtyIssued: 0,
        minStock: Math.max(0, Number(invMin) || 0),
        location: invLocation.trim().slice(0, 120),
        issuedToNote: '',
        photoDataUrl: invPhoto || '',
        issueRecords: [],
        archived: false,
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInvName('');
      setInvQty('1');
      setInvLocation('');
      setInvPhoto('');
      showNotice('success', 'সরঞ্জাম তালিকায় যোগ হয়েছে।');
    } catch {
      showNotice('error', 'সরঞ্জাম যোগ করা যায়নি।');
    } finally {
      setInvBusy(false);
    }
  };

  const updateInventoryField = async (
    item: TenantInventoryItem,
    patch: Partial<TenantInventoryItem>,
  ) => {
    if (!canEditInventory || isReadOnly) return;
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'inventory', item.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch {
      showNotice('error', 'হালনাগাদ করা যায়নি।');
    }
  };

  const openIssueSheet = (item: TenantInventoryItem) => {
    setIssueSheetItemId(item.id);
    setIssueMemberId('');
    setIssueMemberName('');
    setIssueQty('1');
    setIssueDate(getTodayIso());
    setIssueDueDate('');
  };

  const handleIssueItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeIssueItem || !canEditInventory || isReadOnly) return;
    const available = Math.max(
      0,
      activeIssueItem.qtyTotal -
        activeIssueItem.qtyRepair -
        activeIssueItem.qtyDamaged -
        activeIssueItem.qtyIssued,
    );
    const qty = Math.max(1, Math.floor(Number(issueQty) || 1));
    const selectedMember = members.find((m) => m.id === issueMemberId);
    const borrowerName = (selectedMember?.name || issueMemberName).trim();
    if (!borrowerName) {
      showNotice('error', 'সদস্যের নাম নির্বাচন বা লিখুন।');
      return;
    }
    if (qty > available) {
      showNotice('error', `হাতে মাত্র ${toBanglaDigits(available)}টি আছে।`);
      return;
    }
    setIssueBusy(true);
    try {
      const rec: TenantInventoryIssueRecord = {
        id: `iss_${Date.now()}`,
        memberName: borrowerName.slice(0, 100),
        memberId: selectedMember?.id || '',
        qty,
        issueDate: issueDate || getTodayIso(),
        dueDate: issueDueDate || '',
        returned: false,
      };
      const nextRecords = [rec, ...(activeIssueItem.issueRecords || [])];
      const nextIssued = activeIssueItem.qtyIssued + qty;
      await updateDoc(doc(db, 'clubs', club.id, 'inventory', activeIssueItem.id), {
        qtyIssued: nextIssued,
        issueRecords: nextRecords,
        issuedToNote: `${borrowerName} (${rec.issueDate})`,
        updatedAt: serverTimestamp(),
      });
      setIssueMemberId('');
      setIssueMemberName('');
      setIssueQty('1');
      setIssueDueDate('');
      showNotice('success', `${borrowerName}-কে ধার দেওয়া নথিভুক্ত হয়েছে।`);
    } catch {
      showNotice('error', 'ধার দেওয়ার তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setIssueBusy(false);
    }
  };

  const handleReturnRecord = async (
    item: TenantInventoryItem,
    record: TenantInventoryIssueRecord,
  ) => {
    if (!canEditInventory || isReadOnly || record.returned) return;
    setIssueBusy(true);
    try {
      const today = getTodayIso();
      const nextRecords = (item.issueRecords || []).map((r) =>
        r.id === record.id ? { ...r, returned: true, returnedDate: today } : r,
      );
      const nextIssued = Math.max(0, item.qtyIssued - (record.qty || 1));
      const nextOpen = nextRecords.find((r) => !r.returned);
      await updateDoc(doc(db, 'clubs', club.id, 'inventory', item.id), {
        qtyIssued: nextIssued,
        issueRecords: nextRecords,
        issuedToNote: nextOpen ? `${nextOpen.memberName} (${nextOpen.issueDate})` : '',
        updatedAt: serverTimestamp(),
      });
      showNotice('success', `${record.memberName}-এর কাছ থেকে ফেরত নেওয়া হয়েছে।`);
    } catch {
      showNotice('error', 'ফেরত হালনাগাদ করা যায়নি।');
    } finally {
      setIssueBusy(false);
    }
  };

  const handleAddSocial = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditSocial || isReadOnly || !socTitle.trim()) return;
    setSocBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'social'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        kind: socKind,
        title: socTitle.trim().slice(0, 140),
        description: socDesc.trim().slice(0, 1200),
        location: socLocation.trim().slice(0, 140),
        date: socDate || getTodayIso(),
        bloodGroup: socKind === 'blood_need' ? socBlood : '',
        urgency: socKind === 'blood_need' ? 'urgent' : 'normal',
        contactPhone: socPhone.trim().slice(0, 30),
        status: 'open',
        volunteers: [],
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSocTitle('');
      setSocLocation('');
      setSocPhone('');
      setSocDesc('');
      showNotice('success', 'সামাজিক কার্যক্রম / আবেদন যোগ হয়েছে।');
    } catch {
      showNotice('error', 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSocBusy(false);
    }
  };

  const handleToggleSocialVolunteer = async (item: TenantSocialRecord) => {
    if (isReadOnly) return;
    const list = item.volunteers || [];
    const exists = list.some((v) => v.uid === uid);
    const next = exists ? list.filter((v) => v.uid !== uid) : [...list, { uid, name: userName }];
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'social', item.id), {
        volunteers: next,
        updatedAt: serverTimestamp(),
      });
    } catch {
      showNotice('error', 'স্বেচ্ছাসেবক আপডেট করা যায়নি।');
    }
  };

  const bloodDonors = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === 'active' &&
          m.bloodGroup &&
          m.bloodGroup !== 'unknown' &&
          m.bloodGroup.trim() !== '',
      ),
    [members],
  );

  if (mode === 'inventory') {
    const todayIso = getTodayIso();
    const visibleInv = inventory.filter((x) => !x.archived);
    const totalQtySum = visibleInv.reduce((s, x) => s + (x.qtyTotal || 0), 0);
    const issuedQtySum = visibleInv.reduce((s, x) => s + (x.qtyIssued || 0), 0);
    const badQtySum = visibleInv.reduce((s, x) => s + (x.qtyRepair || 0) + (x.qtyDamaged || 0), 0);
    const availQtySum = Math.max(0, totalQtySum - issuedQtySum - badQtySum);
    const lowStockCount = visibleInv.filter((x) => {
      const avail = Math.max(0, x.qtyTotal - x.qtyRepair - x.qtyDamaged - x.qtyIssued);
      return avail <= x.minStock;
    }).length;

    const filteredInv = visibleInv
      .filter((item) => {
        const avail = Math.max(0, item.qtyTotal - item.qtyRepair - item.qtyDamaged - item.qtyIssued);
        if (invFilter === 'all') return true;
        if (invFilter === 'low') return avail <= item.minStock;
        if (invFilter === 'issued') return item.qtyIssued > 0;
        if (invFilter === 'bad') return item.qtyRepair > 0 || item.qtyDamaged > 0;
        return item.category === invFilter;
      })
      .filter((item) => {
        if (!invSearch.trim()) return true;
        const borrowers = (item.issueRecords || [])
          .filter((r) => !r.returned)
          .map((r) => r.memberName)
          .join(' ');
        return matchesAllWords([item.name, item.category, item.location || '', borrowers], invSearch);
      });

    return (
      <div className="space-y-4">
        {/* Top Fintech Summary Card */}
        <section className="overflow-hidden rounded-[24px] border border-[#065F46]/15 bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-4 text-white shadow-sm sm:p-5">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/18">
              <Package className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold">ইনভেন্টরি / জিনিসপত্র</h2>
              <p className="text-xs text-emerald-100">
                ক্রীড়া সামগ্রী ও ক্লাব সম্পদের ছবি, অবস্থা ও ধার–ফেরত হিসাব
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-2xl bg-white/15 px-3 py-2 text-center">
              <p className="text-[11px] text-emerald-100">মোট আইটেম / সংখ্যা</p>
              <p className="text-lg font-extrabold tabular-nums">
                {toBanglaDigits(visibleInv.length)} / {toBanglaDigits(totalQtySum)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2 text-center">
              <p className="text-[11px] text-emerald-100">হাতে / উপলব্ধ</p>
              <p className="text-lg font-extrabold tabular-nums">{toBanglaDigits(availQtySum)}</p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2 text-center">
              <p className="text-[11px] text-emerald-100">ধারে গেছে</p>
              <p className="text-lg font-extrabold tabular-nums">{toBanglaDigits(issuedQtySum)}</p>
            </div>
            <div
              className={`rounded-2xl px-3 py-2 text-center ${
                lowStockCount > 0 || badQtySum > 0 ? 'bg-amber-500/80' : 'bg-white/15'
              }`}
            >
              <p className="text-[11px] text-white/90">মেরামত/নষ্ট · কম</p>
              <p className="text-lg font-extrabold tabular-nums">
                {toBanglaDigits(badQtySum)} · {toBanglaDigits(lowStockCount)}
              </p>
            </div>
          </div>
        </section>

        {/* Add Form */}
        {canCreateInventory && !isReadOnly && (
          <form onSubmit={handleAddInventory} className="glass-surface space-y-3 rounded-[24px] p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#10231C]">
              <Plus className="h-4 w-4 text-[#059669]" />
              <span>নতুন সরঞ্জাম / সম্পদ যোগ করুন</span>
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="সরঞ্জামের নাম * (যেমন: ক্রিকেট ব্যাট)"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
              />
              <select
                value={invCat}
                onChange={(e) => setInvCat(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                {TENANT_INV_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                value={invQty}
                onChange={(e) => setInvQty(e.target.value)}
                placeholder="মোট সংখ্যা"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={invLocation}
                onChange={(e) => setInvLocation(e.target.value)}
                placeholder="সংরক্ষণ স্থান"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>

            {invPhoto && (
              <div className="relative inline-block overflow-hidden rounded-2xl border border-[#065F46]/15">
                <img src={invPhoto} alt="প্রিভিউ" className="h-24 w-36 object-cover" />
                <button
                  type="button"
                  onClick={() => setInvPhoto('')}
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white"
                  aria-label="ছবি সরান"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={invPhotoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleInvPhotoPick(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={invPhotoBusy}
                  onClick={() => invPhotoInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-emerald-50 px-3 text-xs font-bold text-[#065F46]"
                >
                  <ImagePlus className="h-4 w-4" />
                  <span>{invPhotoBusy ? 'লোড…' : invPhoto ? 'ছবি বদলান' : 'ছবি যুক্ত করুন'}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-[#47635A]">সর্বনিম্ন স্টক:</label>
                  <input
                    type="number"
                    min="0"
                    value={invMin}
                    onChange={(e) => setInvMin(e.target.value)}
                    className="min-h-[38px] w-16 rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={invBusy || invPhotoBusy || !invName.trim()}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{invBusy ? 'যোগ হচ্ছে…' : 'সরঞ্জাম সংরক্ষণ'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Search & Category Filter Chips */}
        <div className="space-y-2.5">
          <div className="flex min-h-[46px] items-center gap-2 rounded-2xl border border-[#065F46]/12 bg-white px-3.5 shadow-sm">
            <Search className="h-4 w-4 shrink-0 text-[#059669]" />
            <input
              type="search"
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
              placeholder="নাম, ক্যাটাগরি, স্থান বা ধার নেওয়া সদস্যের নাম খুঁজুন…"
              className="w-full min-w-0 bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none"
            />
            {invSearch && (
              <button
                type="button"
                onClick={() => setInvSearch('')}
                aria-label="খোঁজ মুছুন"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#47635A] hover:bg-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TENANT_INV_FILTERS.map((f) => {
              const active = invFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setInvFilter(f.key)}
                  className={`tap-scale min-h-[36px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#065F46] text-white shadow-sm'
                      : 'border border-[#065F46]/12 bg-white text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Photo Card Grid */}
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredInv.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[24px] p-8 text-center">
              <Package className="mx-auto h-9 w-9 text-[#059669]/45" />
              <p className="mt-2.5 text-sm font-bold text-[#10231C]">
                {invSearch.trim()
                  ? 'কোনো ফলাফল পাওয়া যায়নি'
                  : visibleInv.length === 0
                    ? 'কোনো সরঞ্জাম নিবন্ধিত নেই'
                    : 'এই ফিল্টারে কোনো সরঞ্জাম পাওয়া যায়নি'}
              </p>
              {invSearch.trim() && (
                <button
                  type="button"
                  onClick={() => setInvSearch('')}
                  className="tap-scale mt-3 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>খোঁজ মুছুন</span>
                </button>
              )}
            </div>
          ) : (
            filteredInv.map((item) => {
              const available = Math.max(
                0,
                item.qtyTotal - item.qtyRepair - item.qtyDamaged - item.qtyIssued,
              );
              const availPct =
                item.qtyTotal > 0
                  ? Math.min(100, Math.round((available / item.qtyTotal) * 100))
                  : 0;
              const lowStock = available <= item.minStock;
              const badTotal = (item.qtyRepair || 0) + (item.qtyDamaged || 0);
              const activeRecords = (item.issueRecords || []).filter((r) => !r.returned);
              const hasOverdue = activeRecords.some(
                (r) => r.dueDate && r.dueDate < todayIso,
              );
              const firstActive = activeRecords[0];

              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-[22px] border border-[#065F46]/12 bg-white shadow-sm transition-shadow hover:shadow-md"
                >
                  {/* Photo Header */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#ECFDF5] via-[#D1FAE5] to-[#CCFBF1]">
                    {item.photoDataUrl ? (
                      <img
                        src={item.photoDataUrl}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[#065F46]/65">
                        <Package className="h-10 w-10" />
                        <span className="text-[11px] font-bold">{item.category}</span>
                      </div>
                    )}
                    <span className="absolute left-2.5 top-2.5 rounded-lg bg-white/92 px-2 py-0.5 text-[10px] font-bold text-[#065F46] shadow-sm">
                      {item.category}
                    </span>
                    <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1">
                      {lowStock && (
                        <span className="inline-flex items-center gap-0.5 rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          <span>স্টক কম</span>
                        </span>
                      )}
                      {item.qtyDamaged > 0 && (
                        <span className="rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                          নষ্ট ({toBanglaDigits(item.qtyDamaged)})
                        </span>
                      )}
                      {item.qtyRepair > 0 && (
                        <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 shadow-sm">
                          মেরামত ({toBanglaDigits(item.qtyRepair)})
                        </span>
                      )}
                      {hasOverdue && (
                        <span className="rounded-lg bg-rose-700 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                          মেয়াদ উত্তীর্ণ
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                    <div>
                      <h3 className="line-clamp-1 text-[15px] font-extrabold text-[#10231C]">
                        <SearchHighlightText text={item.name} query={invSearch} />
                      </h3>
                      {item.location && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#47635A]">
                          <MapPin className="h-3 w-3 shrink-0 text-[#059669]" />
                          <span className="truncate">{item.location}</span>
                        </p>
                      )}
                    </div>

                    {/* Availability Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-[#47635A]">
                        <span>উপলব্ধ</span>
                        <span className="tabular-nums text-[#065F46]">
                          {toBanglaDigits(available)} / {toBanglaDigits(item.qtyTotal)} ({toBanglaDigits(availPct)}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAF1EE]">
                        <div
                          className={`h-full rounded-full ${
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
                          {toBanglaDigits(item.qtyTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#47635A]">হাতে</p>
                        <p className="text-xs font-extrabold tabular-nums text-[#065F46]">
                          {toBanglaDigits(available)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#47635A]">ধারে</p>
                        <p className="text-xs font-extrabold tabular-nums text-sky-700">
                          {toBanglaDigits(item.qtyIssued)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#47635A]">নষ্ট/মেরা.</p>
                        <p
                          className={`text-xs font-extrabold tabular-nums ${
                            badTotal > 0 ? 'text-rose-700' : 'text-slate-500'
                          }`}
                        >
                          {toBanglaDigits(badTotal)}
                        </p>
                      </div>
                    </div>

                    {/* Active borrower display */}
                    {(firstActive || item.issuedToNote) && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200/70 bg-sky-50/75 px-2.5 py-1.5 text-[11px] text-sky-900">
                        <span className="flex min-w-0 items-center gap-1 font-bold">
                          <User className="h-3 w-3 shrink-0 text-sky-600" />
                          <span className="truncate">
                            {firstActive ? firstActive.memberName : item.issuedToNote}
                          </span>
                        </span>
                        {firstActive && (
                          <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-sky-700">
                            <Calendar className="h-2.5 w-2.5" />
                            {formatDateUnified(firstActive.issueDate)}
                            {activeRecords.length > 1 && (
                              <span className="rounded bg-sky-200 px-1 text-[9px] font-bold">
                                +{toBanglaDigits(activeRecords.length - 1)}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Controls */}
                    {canEditInventory && !isReadOnly && (
                      <div className="mt-auto flex flex-wrap gap-1.5 border-t border-[#10231C]/8 pt-2.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => openIssueSheet(item)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-sky-600 px-2.5 font-bold text-white hover:bg-sky-700"
                        >
                          <User className="h-3 w-3" />
                          <span>ধার / ফেরত</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateInventoryField(item, { qtyTotal: item.qtyTotal + 1 })
                          }
                          className="min-h-[34px] rounded-lg border border-emerald-200 bg-white px-2 font-bold text-[#065F46]"
                        >
                          +১
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateInventoryField(item, {
                              qtyRepair:
                                available > 0
                                  ? item.qtyRepair + 1
                                  : Math.max(0, item.qtyRepair - 1),
                            })
                          }
                          title="মেরামত সংখ্যা টগল"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-200 bg-white px-2 font-bold text-amber-800"
                        >
                          <Wrench className="h-3 w-3" />
                          <span>মেরা.</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateInventoryField(item, {
                              qtyDamaged:
                                available > 0
                                  ? item.qtyDamaged + 1
                                  : Math.max(0, item.qtyDamaged - 1),
                            })
                          }
                          title="নষ্ট সংখ্যা টগল"
                          className="min-h-[34px] rounded-lg border border-rose-200 bg-white px-2 font-bold text-rose-700"
                        >
                          নষ্ট
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateInventoryField(item, { archived: true })}
                          title="আর্কাইভ"
                          className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-100 px-2 font-semibold text-slate-600"
                        >
                          <Archive className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Issue / Return BottomSheet */}
        <BottomSheet
          open={Boolean(activeIssueItem)}
          onClose={() => setIssueSheetItemId(null)}
          title={activeIssueItem ? `${activeIssueItem.name} — ধার ও ফেরত` : 'ধার ও ফেরত'}
          subtitle="সদস্যের নাম ও তারিখসহ রেকর্ড সংরক্ষণ করুন"
        >
          {activeIssueItem && (
            <div className="space-y-4">
              {(() => {
                const avail = Math.max(
                  0,
                  activeIssueItem.qtyTotal -
                    activeIssueItem.qtyRepair -
                    activeIssueItem.qtyDamaged -
                    activeIssueItem.qtyIssued,
                );
                const openRecords = (activeIssueItem.issueRecords || []).filter(
                  (r) => !r.returned,
                );
                const returnedRecords = (activeIssueItem.issueRecords || [])
                  .filter((r) => r.returned)
                  .slice(0, 5);

                return (
                  <>
                    {/* New Issue Form */}
                    <form
                      onSubmit={(e) => void handleIssueItem(e)}
                      className="space-y-2.5 rounded-2xl border border-[#065F46]/12 bg-[#F4F8F6] p-3.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#10231C]">
                        <span>নতুন ধার দিন</span>
                        <span className="text-[#065F46]">
                          হাতে উপলব্ধ: {toBanglaDigits(avail)}টি
                        </span>
                      </div>

                      <select
                        value={issueMemberId}
                        onChange={(e) => {
                          setIssueMemberId(e.target.value);
                          const m = members.find((x) => x.id === e.target.value);
                          if (m) setIssueMemberName(m.name);
                        }}
                        className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                      >
                        <option value="">সদস্য তালিকা থেকে বাছাই করুন (ঐচ্ছিক)</option>
                        {members
                          .filter((m) => m.status === 'active')
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} {m.memberNumber ? `(${m.memberNumber})` : ''}
                            </option>
                          ))}
                      </select>

                      <input
                        type="text"
                        value={issueMemberName}
                        onChange={(e) => {
                          setIssueMemberName(e.target.value);
                          if (issueMemberId) setIssueMemberId('');
                        }}
                        placeholder="অথবা ধার নেওয়া ব্যক্তির নাম লিখুন *"
                        className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                      />

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-0.5 block text-[10px] font-bold text-[#47635A]">
                            সংখ্যা
                          </label>
                          <input
                            type="number"
                            min="1"
                            max={Math.max(1, avail)}
                            value={issueQty}
                            onChange={(e) => setIssueQty(e.target.value)}
                            className="min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-bold text-[#47635A]">
                            নেওয়ার তারিখ
                          </label>
                          <input
                            type="date"
                            value={issueDate}
                            onChange={(e) => setIssueDate(e.target.value)}
                            className="min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-bold text-[#47635A]">
                            ফেরতের তারিখ
                          </label>
                          <input
                            type="date"
                            value={issueDueDate}
                            onChange={(e) => setIssueDueDate(e.target.value)}
                            className="min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2 text-xs"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={issueBusy || avail <= 0}
                        className="tap-scale min-h-[44px] w-full rounded-xl bg-[#059669] text-xs font-bold text-white disabled:opacity-50"
                      >
                        {avail <= 0
                          ? 'এই মুহূর্তে হাতে স্টক নেই'
                          : issueBusy
                            ? 'সংরক্ষণ হচ্ছে…'
                            : 'ধার দেওয়ার তথ্য সংরক্ষণ করুন'}
                      </button>
                    </form>

                    {/* Active Borrowers */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-[#10231C]">
                        বর্তমানে বাইরে আছে ({toBanglaDigits(openRecords.length)})
                      </h4>
                      {openRecords.length === 0 ? (
                        <p className="rounded-xl bg-[#F4F8F6] px-3 py-2.5 text-center text-xs text-[#47635A]">
                          এই সরঞ্জামটি বর্তমানে কারও কাছে ধারে নেই।
                        </p>
                      ) : (
                        openRecords.map((rec) => {
                          const overdue = Boolean(rec.dueDate && rec.dueDate < todayIso);
                          return (
                            <div
                              key={rec.id}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                                overdue
                                  ? 'border-rose-200 bg-rose-50/80'
                                  : 'border-sky-200/80 bg-sky-50/70'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#10231C]">
                                  {rec.memberName}{' '}
                                  <span className="font-semibold text-[#065F46]">
                                    ({toBanglaDigits(rec.qty)}টি)
                                  </span>
                                </p>
                                <p className="text-[11px] text-[#47635A]">
                                  তারিখ: {formatDateUnified(rec.issueDate)}
                                  {rec.dueDate
                                    ? ` · ফেরত: ${formatDateUnified(rec.dueDate)}`
                                    : ''}
                                  {overdue ? ' · মেয়াদ উত্তীর্ণ' : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={issueBusy}
                                onClick={() => void handleReturnRecord(activeIssueItem, rec)}
                                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[#059669] px-3 text-[11px] font-bold text-white disabled:opacity-50"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>ফেরত নিন</span>
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Recent Return History */}
                    {returnedRecords.length > 0 && (
                      <div className="space-y-1.5">
                        <h4 className="text-xs font-bold text-[#47635A]">সাম্প্রতিক ফেরত ইতিহাস</h4>
                        {returnedRecords.map((rec) => (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between rounded-xl border border-[#10231C]/8 bg-white px-3 py-2 text-[11px]"
                          >
                            <span className="font-semibold text-[#10231C]">
                              {rec.memberName} ({toBanglaDigits(rec.qty)}টি)
                            </span>
                            <span className="text-[#47635A]">
                              ফেরত: {formatDateUnified(rec.returnedDate || rec.issueDate)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </BottomSheet>
      </div>
    );
  }

  // SOCIAL WORK & BLOOD DONORS TAB
  return (
    <div className="space-y-4">
      {canEditSocial && !isReadOnly && (
        <form onSubmit={handleAddSocial} className="glass-surface space-y-3 rounded-[24px] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <HeartHandshake className="h-5 w-5 text-[#059669]" />
            <span>সামাজিক কাজ বা জরুরি রক্তের ডাক</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={socKind}
              onChange={(e) => setSocKind(e.target.value as TenantSocialRecord['kind'])}
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              <option value="activity">সামাজিক কার্যক্রম / ত্রাণ</option>
              <option value="blood_need">জরুরি রক্তের প্রয়োজন</option>
              <option value="aid_case">সাহায্যের কেস</option>
            </select>
            <input
              type="text"
              value={socTitle}
              onChange={(e) => setSocTitle(e.target.value)}
              placeholder={socKind === 'blood_need' ? 'রোগী / হাসপাতালের তথ্য *' : 'কার্যক্রমের শিরোনাম *'}
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={socLocation}
              onChange={(e) => setSocLocation(e.target.value)}
              placeholder="স্থান / হাসপাতাল"
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            {socKind === 'blood_need' ? (
              <select
                value={socBlood}
                onChange={(e) => setSocBlood(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm font-bold text-rose-700"
              >
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg} রক্ত
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="date"
                value={socDate}
                onChange={(e) => setSocDate(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            )}
            <input
              type="tel"
              value={socPhone}
              onChange={(e) => setSocPhone(e.target.value)}
              placeholder="যোগাযোগ নম্বর"
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={socDesc}
            onChange={(e) => setSocDesc(e.target.value)}
            placeholder="বিস্তারিত বিবরণ…"
            className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
          />
          <button
            type="submit"
            disabled={socBusy || !socTitle.trim()}
            className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{socBusy ? 'সংরক্ষণ হচ্ছে…' : 'প্রকাশ করুন'}</span>
          </button>
        </form>
      )}

      {/* Auto-derived Blood Donors Directory from active club members */}
      <section className="glass-surface space-y-3 rounded-[24px] p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <Droplet className="h-5 w-5 text-rose-600" />
            <span>ক্লাব রক্তদাতা তালিকা ({toBanglaDigits(bloodDonors.length)} জন)</span>
          </h3>
        </div>
        {bloodDonors.length === 0 ? (
          <p className="text-xs text-[#47635A]">
            সদস্যদের প্রোফাইলে রক্তের গ্রুপ যোগ করলে এখানে রক্তদাতা তালিকা তৈরি হবে।
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {bloodDonors.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-rose-100 bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#10231C]">{d.name}</p>
                  {d.mobile && (
                    <a
                      href={`tel:${d.mobile}`}
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669]"
                    >
                      <Phone className="h-3 w-3" />
                      {d.mobile}
                    </a>
                  )}
                </div>
                <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-800">
                  {d.bloodGroup}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        {socialItems.length === 0 ? (
          <div className="glass-surface rounded-[24px] p-8 text-center">
            <HeartHandshake className="mx-auto h-9 w-9 text-[#059669]/50" />
            <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো সামাজিক কার্যক্রম এখনো যোগ হয়নি</p>
          </div>
        ) : (
          socialItems.map((item) => {
            const volunteers = item.volunteers || [];
            const isVol = volunteers.some((v) => v.uid === uid);
            return (
              <article key={item.id} className="list-card space-y-2.5 rounded-[22px] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        item.kind === 'blood_need'
                          ? 'bg-rose-100 text-rose-800'
                          : item.kind === 'aid_case'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-[#065F46]'
                      }`}
                    >
                      {item.kind === 'blood_need'
                        ? `জরুরি রক্ত: ${item.bloodGroup}`
                        : item.kind === 'aid_case'
                          ? 'সাহায্যের কেস'
                          : 'সামাজিক কাজ'}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-[#10231C]">{item.title}</h3>
                    <p className="text-xs text-[#47635A]">
                      {item.date} {item.location ? `· ${item.location}` : ''}
                      {item.contactPhone ? ` · যোগাযোগ: ${item.contactPhone}` : ''}
                    </p>
                  </div>
                  {item.status === 'completed' && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                      সম্পন্ন
                    </span>
                  )}
                </div>
                {item.description && (
                  <p className="text-xs leading-relaxed text-[#47635A]">{item.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {!isReadOnly && item.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => void handleToggleSocialVolunteer(item)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        isVol
                          ? 'border-[#059669] bg-[#059669] text-white'
                          : 'border-[#065F46]/15 bg-white text-[#065F46]'
                      }`}
                    >
                      {isVol
                        ? `যুক্ত আছেন (${toBanglaDigits(volunteers.length)})`
                        : `সহায়তা করব (${toBanglaDigits(volunteers.length)})`}
                    </button>
                  )}
                  {canEditSocial && !isReadOnly && item.status === 'open' && (
                    <button
                      type="button"
                      onClick={() =>
                        void updateDoc(doc(db, 'clubs', club.id, 'social', item.id), {
                          status: 'completed',
                          updatedAt: serverTimestamp(),
                        })
                      }
                      className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#065F46]"
                    >
                      সম্পন্ন চিহ্নিত করুন
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
