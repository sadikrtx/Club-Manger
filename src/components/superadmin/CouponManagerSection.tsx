import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Plus, Sparkles, Tag, Trash2 } from 'lucide-react';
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
import { db } from '../../lib/firebase';
import {
  formatCompactMoneyBn,
  formatDateUnified,
  getPlanNameBn,
  toBanglaDigits,
  toEnglishDigits,
} from '../../lib/format';
import type { CouponRecord, SubscriptionPlan } from '../../types/platform';

interface Props {
  plans: SubscriptionPlan[];
  adminUid: string;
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
  },
  {
    code: 'EID20',
    title: 'ঈদ উৎসব বিশেষ ছাড়',
    discountType: 'percent' as const,
    discountValue: '20',
    maxUses: '50',
  },
  {
    code: 'ANNUAL30',
    title: 'বার্ষিক প্ল্যান নবায়ন ছাড়',
    discountType: 'percent' as const,
    discountValue: '30',
    maxUses: '0',
  },
];

export function CouponManagerSection({ plans, adminUid, onLogAudit, onToast }: Props) {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');
  const [discountValue, setDiscountValue] = useState('20');
  const [planId, setPlanId] = useState('');
  const [maxUses, setMaxUses] = useState('50');
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    return onSnapshot(
      query(collection(db, 'platformCoupons'), limit(100)),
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
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 3 || cleanCode.length > 24) {
      onToast('error', 'কুপন কোড ৩ থেকে ২৪ অক্ষরের ইংরেজি বর্ণ বা সংখ্যা হতে হবে।');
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

    setSaving(true);
    try {
      const ref = doc(collection(db, 'platformCoupons'));
      await setDoc(ref, {
        id: ref.id,
        code: cleanCode,
        title: title.trim().slice(0, 120),
        discountType,
        discountValue: val,
        planId: planId.slice(0, 60),
        maxUses: uses,
        usedCount: 0,
        expiresAt: expiresAt.slice(0, 20),
        active: true,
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
      setCode('');
      setTitle('');
      setDiscountValue('20');
      setMaxUses('50');
      setExpiresAt('');
      onToast('success', `কুপন "${cleanCode}" তৈরি হয়েছে।`);
    } catch {
      onToast('error', 'কুপন তৈরি করা যায়নি।');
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

  const removeCoupon = async (c: CouponRecord) => {
    try {
      await deleteDoc(doc(db, 'platformCoupons', c.id));
      await onLogAudit(`কুপন মুছে ফেলা (${c.code})`, 'plan', c.id, c.title, 'অ্যাডমিন কর্তৃক মুছে ফেলা');
      onToast('success', 'কুপন মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'কুপন মুছা যায়নি।');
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

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Create Form */}
        <form
          onSubmit={handleCreate}
          className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-3.5 lg:col-span-4 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]"
        >
          <div className="flex items-center gap-2">
            <Plus className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-[#10231C] dark:text-white">নতুন কুপন ও অফার</h3>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">কুপন কোড (বড় হাতের ইংরেজি)</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="যেমন: EID2026"
              className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-sm font-mono uppercase tracking-wider text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#0D1C29]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">অফারের শিরোনাম</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: ঈদ বিশেষ ছাড়"
              className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-sm text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#0D1C29]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">ছাড়ের ধরন</label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percent' | 'flat')}
                className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-2.5 text-xs font-semibold text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
              >
                <option value="percent">শতাংশ (%)</option>
                <option value="flat">নির্দিষ্ট টাকা (৳)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">
                পরিমাণ ({discountType === 'percent' ? '%' : '৳'})
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={toBanglaDigits(discountValue)}
                onChange={(e) =>
                  setDiscountValue(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6))
                }
                placeholder={discountType === 'percent' ? 'যেমন: ২০' : 'যেমন: ১০০'}
                className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-sm tabular-nums text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">প্রযোজ্য প্ল্যান</label>
            <select
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-2.5 text-xs font-semibold text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
            >
              <option value="">সব প্ল্যান</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {getPlanNameBn(p.name || p.id)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">সর্বোচ্চ ব্যবহার (০ = আনলিমিটেড)</label>
              <input
                type="text"
                inputMode="numeric"
                value={toBanglaDigits(maxUses)}
                onChange={(e) =>
                  setMaxUses(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6))
                }
                placeholder="যেমন: ৫০"
                className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-sm tabular-nums text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">মেয়াদ শেষ</label>
              <BanglaDateInput
                value={expiresAt}
                onChange={setExpiresAt}
                placeholder="দিন-মাস-বছর"
                className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] pl-2.5 text-xs text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="tap-scale flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
          >
            <Tag className="h-4 w-4" />
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'কুপন তৈরি করুন'}
          </button>
        </form>

        {/* Coupons List + Quick Templates Guidance */}
        <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 shadow-[0_8px_30px_rgba(6,24,18,0.05)] overflow-hidden lg:col-span-8 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#10231C]/8 px-5 py-4 dark:border-white/10">
            <h3 className="text-sm font-bold text-[#10231C] tabular-nums dark:text-white">
              সক্রিয় ও সংরক্ষিত কুপন ({toBanglaDigits(coupons.length)})
            </h3>
            <span className="text-[11px] text-[#47635A] dark:text-slate-400">
              সাবস্ক্রিপশন নবায়নে ক্লাবগুলো কোড ব্যবহার করতে পারবে
            </span>
          </div>

          {loading ? (
            <div className="p-6 text-center text-sm text-[#47635A] dark:text-slate-400">লোড হচ্ছে…</div>
          ) : coupons.length === 0 ? (
            <div className="space-y-4 p-5">
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F4F7F6]/65 px-5 py-6 text-center dark:border-emerald-500/25 dark:bg-white/[0.03]">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Tag className="h-5 w-5" />
                </span>
                <p className="mt-2.5 text-sm font-bold text-[#10231C] dark:text-white">এখনো কোনো কুপন তৈরি করা হয়নি</p>
                <p className="mt-1 text-xs text-[#47635A] dark:text-slate-400">
                  বাম পাশের ফর্ম ব্যবহার করুন অথবা নিচের জনপ্রিয় টেমপ্লেটে ক্লিক করে তাৎক্ষণিক শুরু করুন।
                </p>
              </div>

              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                  <span>এক ক্লিকে কুপন টেমপ্লেট বসান</span>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {COUPON_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.code}
                      type="button"
                      onClick={() => {
                        setCode(tpl.code);
                        setTitle(tpl.title);
                        setDiscountType(tpl.discountType);
                        setDiscountValue(tpl.discountValue);
                        setMaxUses(tpl.maxUses);
                      }}
                      className="rounded-xl border border-[#10231C]/10 bg-[#F8FAF9] p-3 text-left transition-colors hover:border-[#059669]/40 hover:bg-[#ECFDF5]/60 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10"
                    >
                      <p className="font-mono text-xs font-bold text-[#064E3B] dark:text-emerald-300">{tpl.code}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#10231C] dark:text-slate-100">{tpl.title}</p>
                      <p className="mt-1 text-[11px] font-bold text-[#059669] tabular-nums dark:text-emerald-400">
                        {tpl.discountType === 'percent'
                          ? `${toBanglaDigits(tpl.discountValue)}% ছাড়`
                          : `${formatCompactMoneyBn(Number(tpl.discountValue))} ছাড়`}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#F4F7F6] text-[11px] font-bold text-[#47635A] dark:bg-white/[0.04] dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">কোড ও শিরোনাম</th>
                    <th className="px-3 py-3">ছাড়</th>
                    <th className="px-3 py-3">প্ল্যান ও মেয়াদ</th>
                    <th className="px-3 py-3 text-right">ব্যবহার</th>
                    <th className="px-3 py-3">অবস্থা</th>
                    <th className="px-4 py-3 text-right">কাজ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                  {coupons.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F8FAF9] dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#064E3B] dark:text-emerald-300">{c.code}</span>
                          <button
                            type="button"
                            onClick={() => void copyCode(c)}
                            aria-label="কোড কপি করুন"
                            className="rounded p-1 text-[#47635A] hover:bg-[#ECFDF5] hover:text-[#059669] dark:text-slate-400 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300"
                          >
                            {copiedId === c.id ? (
                              <Check className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-slate-400">{c.title}</p>
                      </td>
                      <td className="px-3 py-3 font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                        {c.discountType === 'percent'
                          ? `${toBanglaDigits(c.discountValue)}%`
                          : formatCompactMoneyBn(c.discountValue)}
                      </td>
                      <td className="px-3 py-3 text-[#47635A] dark:text-slate-400">
                        <p className="font-semibold text-[#10231C] dark:text-slate-200">
                          {c.planId ? getPlanNameBn(c.planId) : 'সব প্ল্যান'}
                        </p>
                        <p className="text-[11px]">
                          মেয়াদ: {c.expiresAt ? formatDateUnified(c.expiresAt) : 'সীমাহীন'}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-[#10231C] dark:text-slate-200">
                        {toBanglaDigits(c.usedCount)} / {c.maxUses === 0 ? 'আনলিমিটেড' : toBanglaDigits(c.maxUses)}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => void toggleActive(c)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            c.active
                              ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                          }`}
                        >
                          {c.active ? 'সক্রিয়' : 'বন্ধ'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void removeCoupon(c)}
                          aria-label="কুপন মুছুন"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
