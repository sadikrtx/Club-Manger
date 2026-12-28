import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Package,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { matchesAllWords } from '../lib/search';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/DemoProviders';
import { useRoleView } from '../context/RoleViewContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import { getTodayIso } from '../lib/members';
import { COMMITTEE_ROLES, ClubRole, MemberStatus } from '../types/club';

type AssetCondition = 'good' | 'fair' | 'repair' | 'damaged';

interface ClubAssetItem {
  id: string;
  clubId: string;
  name: string;
  category: string;
  qtyTotal: number;
  qtyOut: number;
  condition: AssetCondition;
  unitValue: number;
  location: string;
  note: string;
  archived: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

interface ClubAssetIssue {
  id: string;
  clubId: string;
  assetId: string;
  assetName: string;
  qty: number;
  memberId: string;
  memberName: string;
  memberMobile: string;
  issuedDate: string;
  dueDate: string;
  returnedDate: string;
  returnCondition: '' | AssetCondition;
  purpose: string;
  status: 'open' | 'returned';
  issuedBy: string;
  issuedByName: string;
  createdAt?: Timestamp | null;
}

const ASSET_CATEGORIES = [
  'আসবাবপত্র (চেয়ার/টেবিল)',
  'সাউন্ড ও মাইক সিস্টেম',
  'বই ও কাগজপত্র',
  'রান্না ও প্যান্ডেল সামগ্রী',
  'ইলেকট্রনিক্স ও লাইট',
  'অন্যান্য সম্পদ',
];

const CONDITION_META: Record<AssetCondition, { label: string; badge: string }> = {
  good: { label: 'ভালো', badge: 'bg-[#ECFDF5] text-[#065F46]' },
  fair: { label: 'মোটামুটি', badge: 'bg-[#F3F6F5] text-[#47635A]' },
  repair: { label: 'মেরামত দরকার', badge: 'bg-[#F3F6F5] text-[#10231C]' },
  damaged: { label: 'নষ্ট', badge: 'bg-rose-50 text-rose-700' },
};

interface ClubAssetsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function ClubAssetsPage({ onToast }: ClubAssetsPageProps) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { members } = useMembers();

  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);

  const [assets, setAssets] = useState<ClubAssetItem[]>([]);
  const [issues, setIssues] = useState<ClubAssetIssue[]>([]);
  const [tab, setTab] = useState<'catalog' | 'issued'>('catalog');
  const [search, setSearch] = useState('');

  // Create asset
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(ASSET_CATEGORIES[0]);
  const [qtyTotal, setQtyTotal] = useState('1');
  const [condition, setCondition] = useState<AssetCondition>('good');
  const [unitValue, setUnitValue] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Issue asset
  const [issueAsset, setIssueAsset] = useState<ClubAssetItem | null>(null);
  const [issueMemberId, setIssueMemberId] = useState('');
  const [issueQty, setIssueQty] = useState('1');
  const [issueDueDate, setIssueDueDate] = useState('');
  const [issuePurpose, setIssuePurpose] = useState('');

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === MemberStatus.ACTIVE)
        .sort((a, b) => a.name.localeCompare(b.name, 'bn')),
    [members],
  );

  useEffect(() => {
    if (isDemo && demoRichData) {
      setAssets(demoRichData.assets);
      setIssues([]);
      return;
    }
    const qAssets = query(
      collection(db, 'clubAssetsItems'),
      where('clubId', '==', effectiveClubId),
    );
    const unsubAssets = onSnapshot(
      qAssets,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ClubAssetItem)
          .filter((a) => !a.archived)
          .sort((a, b) => a.name.localeCompare(b.name, 'bn'));
        setAssets(list);
      },
      () => {},
    );

    const qIssues = query(
      collection(db, 'clubAssetIssues'),
      where('clubId', '==', effectiveClubId),
    );
    const unsubIssues = onSnapshot(
      qIssues,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ClubAssetIssue)
          .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate));
        setIssues(list);
      },
      () => {},
    );

    return () => {
      unsubAssets();
      unsubIssues();
    };
  }, [effectiveClubId, isDemo, demoRichData]);

  const filteredAssets = useMemo(() => {
    if (!search.trim()) return assets;
    return assets.filter((a) =>
      matchesAllWords([a.name, a.category, a.location], search),
    );
  }, [assets, search]);

  const openIssues = useMemo(
    () => issues.filter((i) => i.status === 'open'),
    [issues],
  );

  const totalAssetValue = useMemo(
    () => assets.reduce((sum, a) => sum + a.qtyTotal * a.unitValue, 0),
    [assets],
  );

  const handleCreateAsset = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile || !isCommittee) return;
    const qty = Math.max(1, Math.round(Number(qtyTotal) || 0));
    const value = Math.max(0, Math.round(Number(unitValue) || 0));
    if (!name.trim()) {
      onToast('error', 'সম্পদের নাম লিখুন।');
      return;
    }
    setBusy(true);
    try {
      const ref = doc(collection(db, 'clubAssetsItems'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        clubId: effectiveClubId,
        name: name.trim().slice(0, 140),
        category: category.slice(0, 80),
        qtyTotal: qty,
        qtyOut: 0,
        condition,
        unitValue: value,
        location: location.trim().slice(0, 160),
        note: note.trim().slice(0, 500),
        archived: false,
        createdBy: firebaseUser.uid,
        createdByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      void logClubAudit({
        action: 'club_asset_added',
        category: 'inventory',
        targetId: ref.id,
        targetName: name.trim(),
        summary: `ক্লাব সম্পদ যুক্ত: ${name.trim()} (${qty}টি)`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
      });
      setName('');
      setQtyTotal('1');
      setUnitValue('');
      setLocation('');
      setNote('');
      setAddOpen(false);
      onToast('success', 'ক্লাব সম্পদ তালিকায় যুক্ত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleIssue = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile || !isCommittee || !issueAsset) return;
    const member = activeMembers.find((m) => m.id === issueMemberId);
    if (!member) {
      onToast('error', 'সদস্য নির্বাচন করুন।');
      return;
    }
    const available = issueAsset.qtyTotal - issueAsset.qtyOut;
    const qty = Math.max(1, Math.round(Number(issueQty) || 0));
    if (qty > available) {
      onToast('error', `বর্তমানে গুদামে মাত্র ${available}টি available আছে।`);
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(db);
      const issRef = doc(collection(db, 'clubAssetIssues'));
      batch.set(issRef, {
        id: issRef.id,
        clubId: effectiveClubId,
        assetId: issueAsset.id,
        assetName: issueAsset.name,
        qty,
        memberId: member.id,
        memberName: member.name,
        memberMobile: member.mobile || '',
        issuedDate: getTodayIso(),
        dueDate: issueDueDate || '',
        returnedDate: '',
        returnCondition: '',
        purpose: issuePurpose.trim().slice(0, 200),
        status: 'open',
        issuedBy: firebaseUser.uid,
        issuedByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'clubAssetsItems', issueAsset.id), {
        qtyOut: issueAsset.qtyOut + qty,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setIssueAsset(null);
      setIssueMemberId('');
      setIssueQty('1');
      setIssueDueDate('');
      setIssuePurpose('');
      onToast('success', `${member.name}-কে ${qty}টি ${issueAsset.name} ইস্যু করা হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReturn = async (issue: ClubAssetIssue) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!isCommittee) return;
    const asset = assets.find((a) => a.id === issue.assetId);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'clubAssetIssues', issue.id), {
        status: 'returned',
        returnedDate: getTodayIso(),
        returnCondition: 'good',
        updatedAt: serverTimestamp(),
      });
      if (asset) {
        batch.update(doc(db, 'clubAssetsItems', asset.id), {
          qtyOut: Math.max(0, asset.qtyOut - issue.qty),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onToast('success', `${issue.assetName} ফেরত নেওয়া সম্পন্ন হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <section className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
        <div className="grid grid-cols-3 divide-x divide-[#10231C]/8">
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট আইটেম</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">{assets.length}</p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">আনুমানিক মূল্য</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">
              {formatMoney(totalAssetValue)}
            </p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">বাইরে ইস্যু</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">{openIssues.length}</p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 sm:inline-flex">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`min-h-[38px] rounded-lg px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'catalog' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            তালিকা ({assets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('issued')}
            className={`min-h-[38px] rounded-lg px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'issued' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            ইস্যু ও ফেরত ({openIssues.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'catalog' && assets.length > 0 && (
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="সম্পদ খুঁজুন…"
                className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-9 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="খোঁজ মুছুন"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#47635A] hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          {isCommittee && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>সম্পদ যোগ</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'catalog' ? (
        filteredAssets.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title={search.trim() ? 'কোনো ফলাফল পাওয়া যায়নি' : 'কোনো ক্লাব সম্পদ নেই'}
            ctaLabel={search.trim() ? 'খোঁজ মুছুন' : isCommittee ? 'সম্পদ যোগ' : undefined}
            onCtaClick={search.trim() ? () => setSearch('') : isCommittee ? () => setAddOpen(true) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredAssets.map((item) => {
              const available = Math.max(0, item.qtyTotal - item.qtyOut);
              const cond = CONDITION_META[item.condition] || CONDITION_META.good;
              return (
                <article key={item.id} className="list-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[11px] font-bold text-[#47635A]">
                        {item.category}
                      </span>
                      <h2 className="mt-1.5 text-base font-bold text-[#10231C]">{item.name}</h2>
                    </div>
                    <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${cond.badge}`}>
                      {cond.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F3F6F5] p-2.5 text-center text-xs">
                    <div>
                      <p className="text-[10px] text-[#47635A]">মোট</p>
                      <p className="font-bold tabular-nums text-[#10231C]">{item.qtyTotal}টি</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#47635A]">হাতে আছে</p>
                      <p className="font-bold tabular-nums text-[#065F46]">{available}টি</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#47635A]">মোট মূল্য</p>
                      <p className="font-bold tabular-nums text-[#10231C]">
                        {formatMoney(item.qtyTotal * item.unitValue)}
                      </p>
                    </div>
                  </div>

                  {item.location && (
                    <p className="text-xs text-[#47635A]">অবস্থান: {item.location}</p>
                  )}

                  {isCommittee && available > 0 && (
                    <button
                      type="button"
                      onClick={() => setIssueAsset(item)}
                      className="tap-scale inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                      <span>সদস্যকে ইস্যু করুন</span>
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : issues.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="কোনো সম্পদ ইস্যু নেই"
        />
      ) : (
        <div className="space-y-2.5">
          {issues.map((iss) => {
            const isOpen = iss.status === 'open';
            const overdue = isOpen && iss.dueDate && iss.dueDate < getTodayIso();
            return (
              <article
                key={iss.id}
                className={`list-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ${
                  overdue ? 'border border-rose-200 bg-rose-50/40' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-bold text-[#10231C]">
                      {iss.assetName} × {iss.qty}টি
                    </p>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        isOpen
                          ? overdue
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#F3F6F5] text-[#47635A]'
                          : 'bg-[#ECFDF5] text-[#065F46]'
                      }`}
                    >
                      {isOpen ? (overdue ? 'সময় পেরিয়েছে' : 'ইস্যু আছে') : 'ফেরত এসেছে'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
                    সদস্য: {iss.memberName} · ইস্যু: {formatDateBnEn(iss.issuedDate)}
                    {iss.dueDate ? ` · ফেরত: ${formatDateBnEn(iss.dueDate)}` : ''}
                  </p>
                </div>
                {isCommittee && isOpen && (
                  <button
                    type="button"
                    onClick={() => void handleReturn(iss)}
                    className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>ফেরত নিন</span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add Asset Sheet */}
      <BottomSheet
        open={addOpen}
        onClose={() => !busy && setAddOpen(false)}
        title="নতুন ক্লাব সম্পদ যুক্ত করুন"
      >
        <form onSubmit={handleCreateAsset} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">সম্পদের নাম *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: প্লাস্টিক চেয়ার / সাউন্ড বক্স"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">ধরন</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">অবস্থা</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as AssetCondition)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                <option value="good">ভালো</option>
                <option value="fair">মোটামুটি</option>
                <option value="repair">মেরামত দরকার</option>
                <option value="damaged">নষ্ট</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">সংখ্যা *</label>
              <input
                type="number"
                min={1}
                required
                value={qtyTotal}
                onChange={(e) => setQtyTotal(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">প্রতিটির মূল্য (৳)</label>
              <input
                type="number"
                min={0}
                value={unitValue}
                onChange={(e) => setUnitValue(e.target.value)}
                placeholder="0"
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">কোথায় রাখা আছে</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="যেমন: ক্লাব স্টোর রুম"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>

      {/* Issue Asset Sheet */}
      <BottomSheet
        open={Boolean(issueAsset)}
        onClose={() => !busy && setIssueAsset(null)}
        title="সম্পদ ইস্যু করুন"
      >
        <form onSubmit={handleIssue} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">কাকে দিচ্ছেন *</label>
            <select
              value={issueMemberId}
              onChange={(e) => setIssueMemberId(e.target.value)}
              required
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
            >
              <option value="">সদস্য নির্বাচন করুন</option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.memberNumber})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">সংখ্যা</label>
              <input
                type="number"
                min={1}
                max={issueAsset ? issueAsset.qtyTotal - issueAsset.qtyOut : 1}
                value={issueQty}
                onChange={(e) => setIssueQty(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">ফেরতের তারিখ</label>
              <BanglaDateInput
                value={issueDueDate}
                onChange={setIssueDueDate}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">উদ্দেশ্য</label>
            <input
              type="text"
              value={issuePurpose}
              onChange={(e) => setIssuePurpose(e.target.value)}
              placeholder="যেমন: বার্ষিক ক্রীড়া অনুষ্ঠান"
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'ইস্যু হচ্ছে…' : 'ইস্যু নিশ্চিত করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
