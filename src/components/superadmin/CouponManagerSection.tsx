import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  BarChart3,
  Check,
  Copy,
  Edit3,
  Lock,
  Plus,
  Search,
  Settings,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { BanglaDateInput } from '../BanglaDateInput';
import { computeCouponEffectiveStatus, type CouponEffectiveStatus } from '../../lib/couponValidation';
import { db } from '../../lib/firebase';
import {
  formatCompactMoneyBn,
  formatDateTimeUnified,
  formatDateUnified,
  formatMoneyBn,
  getPlanNameBn,
  toBanglaDigits,
  toEnglishDigits,
} from '../../lib/format';
import type {
  ClubRecord,
  CouponRecord,
  CouponUsageRecord,
  SubscriptionPayment,
  SubscriptionPlan,
} from '../../types/platform';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminConfirmModal,
  AdminEmptyState,
  AdminToggleSwitch,
} from './AdminUI';

interface Props {
  plans: SubscriptionPlan[];
  payments: SubscriptionPayment[];
  clubs: ClubRecord[];
  sellModeEnabled: boolean;
  adminUid: string;
  onOpenSettings: () => void;
  onLogAudit: (
    action: string,
    targetType: 'settings' | 'plan' | 'payment',
    targetId: string,
    targetName: string,
    reason: string,
  ) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const COUPON_TEMPLATES = [
  {
    code: 'WELCOME100',
    title: 'নতুন ক্লাব স্বাগতম ছাড়',
    discountType: 'flat' as const,
    discountValue: '100',
    maxUses: '100',
    minAmount: '299',
    perUserLimit: '1',
    firstPurchaseOnly: true,
  },
  {
    code: 'EID20',
    title: 'ঈদ উৎসব বিশেষ ছাড়',
    discountType: 'percent' as const,
    discountValue: '20',
    maxUses: '50',
    minAmount: '0',
    perUserLimit: '1',
    firstPurchaseOnly: false,
  },
  {
    code: 'ANNUAL30',
    title: 'বার্ষিক প্ল্যান নবায়ন ছাড়',
    discountType: 'percent' as const,
    discountValue: '30',
    maxUses: '0',
    minAmount: '1000',
    perUserLimit: '0',
    firstPurchaseOnly: false,
  },
];

const STATUS_BADGE_CLS: Record<CouponEffectiveStatus, string> = {
  'সক্রিয়': 'bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300',
  'বন্ধ': 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  'মেয়াদ শেষ': 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300',
  'সীমা পূর্ণ': 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  'আর্কাইভড': 'bg-slate-100 text-slate-600 dark:bg-white/8 dark:text-slate-400',
};

export function CouponManagerSection({
  plans,
  payments,
  clubs,
  sellModeEnabled,
  adminUid,
  onOpenSettings,
  onLogAudit,
  onToast,
}: Props) {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [usages, setUsages] = useState<CouponUsageRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterTab, setFilterTab] = useState<'active' | 'archived' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Edit Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponRecord | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');
  const [discountValue, setDiscountValue] = useState('20');
  const [planId, setPlanId] = useState('');
  const [minAmount, setMinAmount] = useState('0');
  const [firstPurchaseOnly, setFirstPurchaseOnly] = useState(false);
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [maxUses, setMaxUses] = useState('50');
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  // Confirmation modals
  const [archiveTarget, setArchiveTarget] = useState<CouponRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CouponRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Usage report modal
  const [reportCoupon, setReportCoupon] = useState<CouponRecord | null>(null);

  useEffect(() => {
    const unsubCoupons = onSnapshot(
      query(collection(db, 'platformCoupons'), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CouponRecord);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setCoupons(list);
        setLoading(false);
      },
      () => {
        setCoupons([]);
        setLoading(false);
      },
    );

    const unsubUsages = onSnapshot(
      query(collection(db, 'couponUsages'), limit(300)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CouponUsageRecord);
        list.sort((a, b) => (b.usedAt?.toMillis?.() ?? 0) - (a.usedAt?.toMillis?.() ?? 0));
        setUsages(list);
      },
      () => setUsages([]),
    );

    return () => {
      unsubCoupons();
      unsubUsages();
    };
  }, []);

  const usageByCoupon = useMemo(() => {
    const map: Record<
      string,
      { count: number; totalDiscount: number; totalRevenue: number; rows: CouponUsageRecord[] }
    > = {};

    const seenPaymentIds = new Set<string>();
    for (const u of usages) {
      const key = u.couponId || u.couponCode;
      if (!key) continue;
      if (!map[key]) map[key] = { count: 0, totalDiscount: 0, totalRevenue: 0, rows: [] };
      map[key].count += 1;
      map[key].totalDiscount += Number(u.discountAmount || 0);
      map[key].totalRevenue += Number(u.finalAmount || 0);
      map[key].rows.push(u);
      if (u.paymentId) seenPaymentIds.add(u.paymentId);
    }

    for (const p of payments) {
      if (p.status !== 'confirmed' || (!p.couponId && !p.couponCode) || seenPaymentIds.has(p.id)) continue;
      const key = p.couponId || coupons.find((c) => c.code === p.couponCode)?.id || '';
      if (!key) continue;
      if (!map[key]) map[key] = { count: 0, totalDiscount: 0, totalRevenue: 0, rows: [] };
      map[key].count += 1;
      map[key].totalDiscount += Number(p.discountAmount || 0);
      map[key].totalRevenue += Number(p.amount || 0);
      map[key].rows.push({
        id: p.id,
        couponId: key,
        couponCode: p.couponCode || '',
        clubId: p.clubId,
        clubNameBn: p.clubNameBn,
        userUid: p.presidentUid,
        paymentId: p.id,
        originalAmount: Number(p.originalAmount ?? p.amount ?? 0),
        discountAmount: Number(p.discountAmount || 0),
        finalAmount: Number(p.amount || 0),
        usedAt: p.confirmedAt ?? p.createdAt,
      });
    }

    return map;
  }, [usages, payments, coupons]);

  const clubNameMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const c of clubs) m[c.id] = c.nameBn;
    return m;
  }, [clubs]);

  const filteredCoupons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      const isArch = Boolean(c.archived);
      if (filterTab === 'active' && isArch) return false;
      if (filterTab === 'archived' && !isArch) return false;
      if (!q) return true;
      return (c.code || '').toLowerCase().includes(q) || (c.title || '').toLowerCase().includes(q);
    });
  }, [coupons, filterTab, search]);

  const archivedCount = coupons.filter((c) => c.archived).length;

  const openCreateModal = (tpl?: (typeof COUPON_TEMPLATES)[number]) => {
    setEditingCoupon(null);
    setCode(tpl?.code || '');
    setTitle(tpl?.title || '');
    setDiscountType(tpl?.discountType || 'percent');
    setDiscountValue(tpl?.discountValue || '20');
    setPlanId('');
    setMinAmount(tpl?.minAmount || '0');
    setFirstPurchaseOnly(Boolean(tpl?.firstPurchaseOnly));
    setPerUserLimit(tpl?.perUserLimit || '1');
    setMaxUses(tpl?.maxUses || '50');
    setExpiresAt('');
    setFormOpen(true);
  };

  const openEditModal = (c: CouponRecord) => {
    setEditingCoupon(c);
    setCode(c.code);
    setTitle(c.title);
    setDiscountType(c.discountType);
    setDiscountValue(String(c.discountValue));
    setPlanId(c.planId || '');
    setMinAmount(String(c.minAmount ?? 0));
    setFirstPurchaseOnly(Boolean(c.firstPurchaseOnly));
    setPerUserLimit(String(c.perUserLimit ?? 0));
    setMaxUses(String(c.maxUses ?? 0));
    setExpiresAt(c.expiresAt || '');
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 3 || cleanCode.length > 24) {
      onToast('error', 'কুপন কোড ৩ থেকে ২৪ অক্ষরের ইংরেজি বর্ণ বা সংখ্যা হতে হবে।');
      return;
    }
    const duplicate = coupons.find(
      (c) => (c.code || '').toUpperCase() === cleanCode && c.id !== editingCoupon?.id && !c.archived,
    );
    if (duplicate) {
      onToast('error', `"${cleanCode}" কোডের কুপন ইতিমধ্যে রয়েছে।`);
      return;
    }
    if (!title.trim()) {
      onToast('error', 'অফারের শিরোনাম লিখুন।');
      return;
    }
    const val = Number(toEnglishDigits(discountValue));
    if (!Number.isFinite(val) || val <= 0 || (discountType === 'percent' && val > 100)) {
      onToast(
        'error',
        discountType === 'percent' ? 'ছাড় ১–১০০% এর মধ্যে হতে হবে।' : 'সঠিক ছাড়ের পরিমাণ লিখুন।',
      );
      return;
    }
    const uses = Math.max(0, Math.round(Number(toEnglishDigits(maxUses)) || 0));
    const minAmt = Math.max(0, Math.round(Number(toEnglishDigits(minAmount)) || 0));
    const perUser = Math.max(0, Math.round(Number(toEnglishDigits(perUserLimit)) || 0));

    setSaving(true);
    try {
      if (editingCoupon) {
        await updateDoc(doc(db, 'platformCoupons', editingCoupon.id), {
          code: cleanCode,
          title: title.trim().slice(0, 120),
          discountType,
          discountValue: val,
          planId: planId.slice(0, 60),
          minAmount: minAmt,
          firstPurchaseOnly,
          perUserLimit: perUser,
          maxUses: uses,
          expiresAt: expiresAt.slice(0, 20),
          updatedAt: serverTimestamp(),
        });
        await onLogAudit(
          `কুপন সম্পাদনা (${cleanCode})`,
          'plan',
          editingCoupon.id,
          title.trim(),
          discountType === 'percent' ? `${toBanglaDigits(val)}% ছাড়` : `৳${toBanglaDigits(val)} ছাড়`,
        );
        onToast('success', `কুপন "${cleanCode}" আপডেট হয়েছে।`);
      } else {
        const ref = doc(collection(db, 'platformCoupons'));
        await setDoc(ref, {
          id: ref.id,
          code: cleanCode,
          title: title.trim().slice(0, 120),
          discountType,
          discountValue: val,
          planId: planId.slice(0, 60),
          minAmount: minAmt,
          firstPurchaseOnly,
          perUserLimit: perUser,
          maxUses: uses,
          usedCount: 0,
          expiresAt: expiresAt.slice(0, 20),
          active: true,
          archived: false,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await onLogAudit(
          `নতুন কুপন তৈরি (${cleanCode})`,
          'plan',
          ref.id,
          title.trim(),
          discountType === 'percent' ? `${toBanglaDigits(val)}% ছাড়` : `৳${toBanglaDigits(val)} ছাড়`,
        );
        onToast('success', `কুপন "${cleanCode}" তৈরি হয়েছে।`);
      }
      setFormOpen(false);
      setEditingCoupon(null);
    } catch {
      onToast('error', 'কুপন সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: CouponRecord) => {
    try {
      await updateDoc(doc(db, 'platformCoupons', c.id), {
        active: !c.active,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        !c.active ? `কুপন চালু (${c.code})` : `কুপন বন্ধ (${c.code})`,
        'plan',
        c.id,
        c.title,
        !c.active ? 'সক্রিয় করা হয়েছে' : 'বন্ধ করা হয়েছে',
      );
      onToast('success', !c.active ? 'কুপন চালু হয়েছে।' : 'কুপন বন্ধ করা হয়েছে।');
    } catch {
      onToast('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    const nextArch = !archiveTarget.archived;
    setConfirmBusy(true);
    try {
      await updateDoc(doc(db, 'platformCoupons', archiveTarget.id), {
        archived: nextArch,
        active: nextArch ? false : true,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        nextArch ? `কুপন আর্কাইভ (${archiveTarget.code})` : `কুপন পুনরুদ্ধার (${archiveTarget.code})`,
        'plan',
        archiveTarget.id,
        archiveTarget.title,
        nextArch ? 'আর্কাইভ করা হয়েছে' : 'পুনরায় সক্রিয় করা হয়েছে',
      );
      onToast('success', nextArch ? 'কুপন আর্কাইভ করা হয়েছে।' : 'কুপন পুনরুদ্ধার হয়েছে।');
      setArchiveTarget(null);
    } catch {
      onToast('error', 'অপারেশন সম্পন্ন করা যায়নি।');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setConfirmBusy(true);
    try {
      await deleteDoc(doc(db, 'platformCoupons', deleteTarget.id));
      await onLogAudit(
        `কুপন স্থায়ীভাবে মুছে ফেলা (${deleteTarget.code})`,
        'plan',
        deleteTarget.id,
        deleteTarget.title,
        'ব্যবহারশূন্য কুপন মুছে ফেলা হয়েছে',
      );
      onToast('success', 'কুপন স্থায়ীভাবে মুছে ফেলা হয়েছে।');
      setDeleteTarget(null);
    } catch {
      onToast('error', 'কুপন মুছে ফেলা যায়নি।');
    } finally {
      setConfirmBusy(false);
    }
  };

  const copyCode = async (c: CouponRecord) => {
    try {
      await navigator.clipboard.writeText(c.code);
      setCopiedId(c.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      /* ignore */
    }
  };

  const reportStats = reportCoupon ? usageByCoupon[reportCoupon.id] : undefined;

  return (
    <div className="space-y-5">
      {!sellModeEnabled && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/90 px-4 py-3.5 text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100">
          <div className="flex items-start gap-2.5 text-xs">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <div>
              <p className="font-bold">বিক্রি বন্ধ — কুপন তৈরি রাখলেও চেকআউটে ব্যবহৃত হচ্ছে না</p>
              <p className="mt-0.5 text-[11px] opacity-85">
                সেটিংস থেকে বিক্রি চালু করলে ক্লাবগুলো চেকআউটে এই কুপন কোডগুলো প্রয়োগ করতে পারবে।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/50 bg-white px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100/60 dark:border-amber-400/30 dark:bg-white/10 dark:text-amber-200"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>সেটিংসে যান</span>
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className={`${ADMIN_CARD_CLS} flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] p-1 dark:border-white/10 dark:bg-white/[0.04]">
            {(
              [
                ['active', `সক্রিয় (${toBanglaDigits(coupons.length - archivedCount)})`],
                ['archived', `আর্কাইভড (${toBanglaDigits(archivedCount)})`],
                ['all', `সব (${toBanglaDigits(coupons.length)})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilterTab(id)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  filterTab === id
                    ? 'bg-[#064E3B] text-white dark:bg-emerald-600'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="কোড বা শিরোনাম খুঁজুন"
              className={`${ADMIN_INPUT_CLS} !min-h-[38px] !pl-8 !text-xs`}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-bold text-white shadow-sm hover:from-[#047857] hover:to-[#065F46]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>নতুন কুপন ও অফার</span>
        </button>
      </div>

      {/* Coupons List */}
      {loading ? (
        <div className={`${ADMIN_CARD_CLS} h-48 animate-pulse p-5`} />
      ) : filteredCoupons.length === 0 ? (
        <div className="space-y-4">
          <AdminEmptyState
            icon={Tag}
            title={filterTab === 'archived' ? 'কোনো আর্কাইভড কুপন নেই' : 'কোনো কুপন পাওয়া যায়নি'}
            description={
              coupons.length === 0
                ? 'নতুন কুপন তৈরি করুন বা নিচের টেমপ্লেট থেকে শুরু করুন।'
                : 'ফিল্টার বা অনুসন্ধান পরিবর্তন করে দেখুন।'
            }
          />

          {coupons.length === 0 && (
            <div className={`${ADMIN_CARD_CLS} space-y-3 p-4 sm:p-5`}>
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                <span>দ্রুত কুপন টেমপ্লেট</span>
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {COUPON_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.code}
                    type="button"
                    onClick={() => openCreateModal(tpl)}
                    className="rounded-xl border border-[#10231C]/10 bg-[#F8FAF9] p-3 text-left transition-colors hover:border-[#059669]/40 hover:bg-[#ECFDF5]/60 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-emerald-500/40"
                  >
                    <p className="font-mono text-xs font-bold text-[#064E3B] dark:text-emerald-300">{tpl.code}</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#10231C] dark:text-slate-100">{tpl.title}</p>
                    <p className="mt-1 text-xs font-bold text-[#059669] tabular-nums dark:text-emerald-400">
                      {tpl.discountType === 'percent'
                        ? `${toBanglaDigits(tpl.discountValue)}% ছাড়`
                        : `${formatCompactMoneyBn(Number(tpl.discountValue))} ছাড়`}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className={`${ADMIN_CARD_CLS} hidden overflow-x-auto md:block`}>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#10231C]/10 bg-[#F4F7F6] text-[11px] font-bold text-[#47635A] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">কোড ও শিরোনাম</th>
                  <th className="px-3 py-3">ছাড় ও শর্ত</th>
                  <th className="px-3 py-3">প্ল্যান ও মেয়াদ</th>
                  <th className="px-3 py-3 text-right">ব্যবহার ও আয়</th>
                  <th className="px-3 py-3">অবস্থা</th>
                  <th className="px-4 py-3 text-right">কাজ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                {filteredCoupons.map((c) => {
                  const statusLabel = computeCouponEffectiveStatus(c);
                  const stats = usageByCoupon[c.id];
                  const usedTotal = Math.max(Number(c.usedCount || 0), stats?.count || 0);
                  const revenue = stats?.totalRevenue || 0;
                  const discountSum = stats?.totalDiscount || 0;

                  return (
                    <tr key={c.id} className="hover:bg-[#F8FAF9] dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#064E3B] dark:text-emerald-300">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyCode(c)}
                            aria-label="কোড কপি করুন"
                            className="rounded p-1 text-[#47635A] hover:bg-[#ECFDF5] hover:text-[#059669] dark:text-slate-400 dark:hover:bg-emerald-500/15"
                          >
                            {copiedId === c.id ? (
                              <Check className="h-3.5 w-3.5 text-[#059669]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] font-medium text-[#47635A] dark:text-slate-400">{c.title}</p>
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        <p className="font-bold text-[#065F46] dark:text-emerald-300">
                          {c.discountType === 'percent'
                            ? `${toBanglaDigits(c.discountValue)}%`
                            : formatMoneyBn(c.discountValue)}
                        </p>
                        <div className="mt-0.5 space-y-0.5 text-[10px] text-[#47635A] dark:text-slate-400">
                          {Number(c.minAmount || 0) > 0 && <p>ন্যূনতম: {formatMoneyBn(c.minAmount || 0)}</p>}
                          {c.firstPurchaseOnly && <p>শুধু প্রথম ক্রয়</p>}
                          {Number(c.perUserLimit || 0) > 0 && (
                            <p>প্রতি ক্লাব {toBanglaDigits(c.perUserLimit || 0)} বার</p>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[#47635A] dark:text-slate-400">
                        <p className="font-semibold text-[#10231C] dark:text-slate-200">
                          {c.planId ? getPlanNameBn(c.planId) : 'সব প্ল্যান'}
                        </p>
                        <p className="text-[11px]">
                          মেয়াদ: {c.expiresAt ? formatDateUnified(c.expiresAt) : 'সীমাহীন'}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <p className="font-bold text-[#10231C] dark:text-white">
                          {toBanglaDigits(usedTotal)} / {c.maxUses === 0 ? 'সীমাহীন' : toBanglaDigits(c.maxUses)}
                        </p>
                        {(revenue > 0 || discountSum > 0) && (
                          <p className="mt-0.5 text-[10px] text-[#47635A] dark:text-slate-400">
                            আয় {formatCompactMoneyBn(revenue)} · ছাড় {formatCompactMoneyBn(discountSum)}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE_CLS[statusLabel]}`}>
                            {statusLabel}
                          </span>
                          {!c.archived && (
                            <AdminToggleSwitch
                              checked={c.active}
                              onChange={() => void toggleActive(c)}
                              ariaLabel={`${c.code} সক্রিয় সুইচ`}
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setReportCoupon(c)}
                            title="ব্যবহার রিপোর্ট"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#10231C]/12 px-2 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:text-emerald-300 dark:hover:bg-white/10"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>রিপোর্ট</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            aria-label="সম্পাদনা"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 hover:text-[#10231C] dark:text-slate-300 dark:hover:bg-white/10"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(c)}
                            aria-label={c.archived ? 'পুনরুদ্ধার' : 'আর্কাইভ'}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/15"
                          >
                            {c.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                          </button>
                          {c.archived && usedTotal === 0 && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              aria-label="মুছুন"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards (390px clean, no horizontal scroll) */}
          <div className="space-y-2.5 md:hidden">
            {filteredCoupons.map((c) => {
              const statusLabel = computeCouponEffectiveStatus(c);
              const stats = usageByCoupon[c.id];
              const usedTotal = Math.max(Number(c.usedCount || 0), stats?.count || 0);

              return (
                <div key={c.id} className={`${ADMIN_CARD_CLS} space-y-2.5 p-4 text-xs`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-extrabold text-[#064E3B] dark:text-emerald-300">
                          {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyCode(c)}
                          aria-label="কোড কপি"
                          className="rounded p-1 text-[#47635A] dark:text-slate-400"
                        >
                          {copiedId === c.id ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">{c.title}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE_CLS[statusLabel]}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F6FAF8] p-2.5 tabular-nums dark:bg-white/[0.03]">
                    <div>
                      <p className="text-[10px] text-[#47635A] dark:text-slate-400">ছাড় ও প্ল্যান</p>
                      <p className="font-bold text-[#065F46] dark:text-emerald-300">
                        {c.discountType === 'percent' ? `${toBanglaDigits(c.discountValue)}%` : formatMoneyBn(c.discountValue)} ·{' '}
                        {c.planId ? getPlanNameBn(c.planId) : 'সব প্ল্যান'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-[#47635A] dark:text-slate-400">ব্যবহার</p>
                      <p className="font-bold text-[#072B22] dark:text-white">
                        {toBanglaDigits(usedTotal)} / {c.maxUses === 0 ? 'সীমাহীন' : toBanglaDigits(c.maxUses)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#47635A] dark:text-slate-400">
                    <span>মেয়াদ: {c.expiresAt ? formatDateUnified(c.expiresAt) : 'সীমাহীন'}</span>
                    {!c.archived && (
                      <AdminToggleSwitch
                        checked={c.active}
                        onChange={() => void toggleActive(c)}
                        ariaLabel={`${c.code} চালু/বন্ধ`}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-[#10231C]/8 pt-2.5 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setReportCoupon(c)}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-2.5 font-bold text-[#065F46] dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
                    >
                      <BarChart3 className="h-3.5 w-3.5" /> রিপোর্ট
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-2.5 font-bold text-[#10231C] dark:border-white/12 dark:bg-white/5 dark:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> সম্পাদনা
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(c)}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 font-bold text-amber-800 dark:border-amber-400/25 dark:bg-amber-500/15 dark:text-amber-300"
                    >
                      {c.archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create / Edit Coupon Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => !saving && setFormOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-3xl border border-[#10231C]/12 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">
                {editingCoupon ? `কুপন সম্পাদনা (${editingCoupon.code})` : 'নতুন কুপন ও অফার'}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">কুপন কোড *</label>
                <input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="EID2026"
                  className={`${ADMIN_INPUT_CLS} font-mono uppercase`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">অফারের শিরোনাম *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="ঈদ বিশেষ ছাড়"
                  className={ADMIN_INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">ছাড়ের ধরন</label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'percent' | 'flat')}
                  className={`${ADMIN_INPUT_CLS} font-semibold`}
                >
                  <option value="percent">শতাংশ (%)</option>
                  <option value="flat">নির্দিষ্ট টাকা (৳)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                  ছাড়ের পরিমাণ ({discountType === 'percent' ? '%' : '৳'})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(discountValue)}
                  onChange={(e) => setDiscountValue(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">প্রযোজ্য প্ল্যান</label>
                <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={`${ADMIN_INPUT_CLS} font-semibold`}>
                  <option value="">সব প্ল্যান</option>
                  {plans
                    .filter((p) => !p.archived)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {getPlanNameBn(p.name || p.id)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">ন্যূনতম ক্রয় মূল্য (৳, ০ = শর্ত নেই)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(minAmount)}
                  onChange={(e) => setMinAmount(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">মোট সীমা (০ = সীমাহীন)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(maxUses)}
                  onChange={(e) => setMaxUses(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">প্রতি ক্লাব সীমা (০ = সীমাহীন)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(perUserLimit)}
                  onChange={(e) => setPerUserLimit(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 4))}
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">মেয়াদ শেষ</label>
                <BanglaDateInput
                  value={expiresAt}
                  onChange={setExpiresAt}
                  placeholder="দিন-মাস-বছর"
                  className={ADMIN_INPUT_CLS}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3 py-2.5 text-xs font-semibold text-[#10231C] dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200">
              <input
                type="checkbox"
                checked={firstPurchaseOnly}
                onChange={(e) => setFirstPurchaseOnly(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>শুধুমাত্র ক্লাবের প্রথম সাবস্ক্রিপশন ক্রয়ের জন্য প্রযোজ্য</span>
            </label>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                className="min-h-[42px] rounded-xl border border-[#10231C]/12 px-4 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:text-slate-300"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-xs font-bold text-white shadow-sm disabled:opacity-60"
              >
                {saving ? 'সংরক্ষণ হচ্ছে…' : editingCoupon ? 'পরিবর্তন সংরক্ষণ' : 'কুপন তৈরি করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Per-Coupon Usage Report Modal */}
      {reportCoupon && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setReportCoupon(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl border border-[#10231C]/12 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-mono text-base font-extrabold text-[#064E3B] dark:text-emerald-300">
                  {reportCoupon.code} — ব্যবহার রিপোর্ট
                </h2>
                <p className="text-xs text-[#47635A] dark:text-slate-400">{reportCoupon.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setReportCoupon(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="rounded-xl bg-[#F6FAF8] p-3 dark:bg-white/[0.04]">
                <p className="text-[11px] text-[#47635A] dark:text-slate-400">মোট ব্যবহার</p>
                <p className="mt-0.5 text-base font-extrabold text-[#072B22] dark:text-white">
                  {toBanglaDigits(Math.max(reportCoupon.usedCount || 0, reportStats?.count || 0))} বার
                </p>
              </div>
              <div className="rounded-xl bg-[#F6FAF8] p-3 dark:bg-white/[0.04]">
                <p className="text-[11px] text-[#47635A] dark:text-slate-400">মোট ছাড়</p>
                <p className="mt-0.5 text-base font-extrabold text-amber-700 dark:text-amber-300">
                  {formatMoneyBn(reportStats?.totalDiscount || 0)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F6FAF8] p-3 dark:bg-white/[0.04]">
                <p className="text-[11px] text-[#47635A] dark:text-slate-400">নিট আয়</p>
                <p className="mt-0.5 text-base font-extrabold text-[#065F46] dark:text-emerald-300">
                  {formatMoneyBn(reportStats?.totalRevenue || 0)}
                </p>
              </div>
            </div>

            {!reportStats || reportStats.rows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#10231C]/15 py-6 text-center text-xs text-[#47635A] dark:border-white/12 dark:text-slate-400">
                এই কুপনে এখনো কোনো নিশ্চিতকৃত ব্যবহার রেকর্ড নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/10 dark:divide-white/8 dark:border-white/10">
                {reportStats.rows.map((row) => (
                  <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div>
                      <p className="font-bold text-[#072B22] dark:text-white">
                        {row.clubNameBn || clubNameMap[row.clubId] || row.clubId}
                      </p>
                      <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                        {row.usedAt?.toDate ? formatDateTimeUnified(row.usedAt.toDate(), 'bn') : '—'}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-bold text-[#065F46] dark:text-emerald-300">{formatMoneyBn(row.finalAmount)}</p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        মূল {formatMoneyBn(row.originalAmount)} · ছাড় -{formatMoneyBn(row.discountAmount)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Archive / Restore Confirmation */}
      <AdminConfirmModal
        open={Boolean(archiveTarget)}
        title={archiveTarget?.archived ? 'কুপন পুনরুদ্ধার করবেন?' : 'কুপন আর্কাইভ করবেন?'}
        message={
          archiveTarget?.archived
            ? `"${archiveTarget.code}" কুপনটি পুনরায় সক্রিয় হবে।`
            : `"${archiveTarget?.code}" আর্কাইভ করলে ব্যবহারের ইতিহাস অক্ষত থাকবে কিন্তু চেকআউটে আর প্রয়োগ করা যাবে না।`
        }
        confirmText={archiveTarget?.archived ? 'পুনরুদ্ধার করুন' : 'আর্কাইভ করুন'}
        tone={archiveTarget?.archived ? 'emerald' : 'warning'}
        requireTypedText={archiveTarget?.code || ''}
        typedLabel={`নিশ্চিত করতে "${archiveTarget?.code}" কোডটি লিখুন`}
        busy={confirmBusy}
        onConfirm={() => void handleConfirmArchive()}
        onCancel={() => !confirmBusy && setArchiveTarget(null)}
      />

      {/* Permanent Delete Confirmation (Only when archived & unused) */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title="কুপন স্থায়ীভাবে মুছবেন?"
        message={`"${deleteTarget?.code}" কখনো ব্যবহৃত হয়নি। স্থায়ীভাবে মুছে ফেললে আর ফেরত আনা যাবে না।`}
        confirmText="স্থায়ীভাবে মুছুন"
        tone="danger"
        requireTypedText={deleteTarget?.code || ''}
        typedLabel={`নিশ্চিত করতে "${deleteTarget?.code}" কোডটি লিখুন`}
        busy={confirmBusy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => !confirmBusy && setDeleteTarget(null)}
      />
    </div>
  );
}
