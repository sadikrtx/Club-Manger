import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatMemberLimitBn, getPlanNameBn, toBanglaDigits } from '../../lib/format';
import type { PlanFeatureFlags, SubscriptionPlan } from '../../types/platform';

export const PLAN_FEATURE_META: Array<{ key: keyof PlanFeatureFlags; label: string; hint: string }> = [
  { key: 'sms', label: 'SMS বার্তা', hint: 'বকেয়া ও নোটিশ SMS পাঠানো' },
  { key: 'onlinePayment', label: 'অনলাইন পেমেন্ট', hint: 'বিকাশ ও নগদ গেটওয়ে ও যাচাই' },
  { key: 'tournament', label: 'টুর্নামেন্ট ম্যানেজার', hint: 'ফিক্সচার ও পয়েন্ট টেবিল' },
  { key: 'galleryStorage', label: 'গ্যালারি স্টোরেজ', hint: 'অ্যালবাম ও ছবি সংরক্ষণ' },
  { key: 'customSlug', label: 'কাস্টম পাবলিক লিংক', hint: '/c/ক্লাব-নাম পেজ' },
];

interface Props {
  plans: SubscriptionPlan[];
  actorUid: string;
  actorName: string;
  onLogAudit: (
    action: string,
    targetType: 'plan',
    targetId: string,
    targetName: string,
    reason: string,
  ) => Promise<void>;
  onRefetch: () => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function PlanFeatureFlagsMatrix({
  plans,
  actorUid,
  actorName,
  onLogAudit,
  onRefetch,
  onToast,
}: Props) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const visiblePlans = plans.filter((p) => !p.archived);

  const toggleFlag = async (plan: SubscriptionPlan, flag: keyof PlanFeatureFlags) => {
    const key = `${plan.id}:${flag}`;
    const prevVal = Boolean(plan.features?.[flag]);
    const nextVal = !prevVal;
    const featLabel = PLAN_FEATURE_META.find((f) => f.key === flag)?.label || flag;
    const planLabel = getPlanNameBn(plan.name || plan.id);
    setBusyKey(key);
    try {
      await updateDoc(doc(db, 'plans', plan.id), {
        [`features.${flag}`]: nextVal,
        updatedAt: serverTimestamp(),
      });
      const logRef = doc(collection(db, 'planChangeLogs'));
      await setDoc(logRef, {
        id: logRef.id,
        planId: plan.id,
        planName: planLabel,
        changeType: 'feature',
        fieldLabel: featLabel,
        oldValue: prevVal ? 'চালু' : 'বন্ধ',
        newValue: nextVal ? 'চালু' : 'বন্ধ',
        changedByUid: actorUid,
        changedByName: actorName.slice(0, 100),
        createdAt: serverTimestamp(),
      });
      await onLogAudit(
        `প্ল্যান ফিচার ${nextVal ? 'চালু' : 'বন্ধ'}`,
        'plan',
        plan.id,
        planLabel,
        `${featLabel}: ${prevVal ? 'চালু' : 'বন্ধ'} → ${nextVal ? 'চালু' : 'বন্ধ'}`,
      );
      await onRefetch();
      onToast('success', `${planLabel} প্ল্যানের "${featLabel}" ${nextVal ? 'চালু' : 'বন্ধ'} হয়েছে।`);
    } catch {
      onToast('error', 'ফিচার পরিবর্তন করা যায়নি।');
    } finally {
      setBusyKey(null);
    }
  };

  if (visiblePlans.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white/95 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] dark:border-white/10 dark:bg-[#0B1722]/92">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#10231C]/8 px-5 py-3.5 dark:border-white/10">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#072B22] dark:text-white">ফিচার ম্যাট্রিক্স</h3>
        </div>
        <span className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
          সক্রিয় {toBanglaDigits(visiblePlans.length)}টি প্ল্যান
        </span>
      </div>

      {/* Desktop Matrix Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F7F6] text-[11px] font-bold text-[#47635A] dark:bg-white/[0.04] dark:text-slate-300">
            <tr>
              <th className="px-5 py-3">ফিচার</th>
              {visiblePlans.map((p) => {
                const adminLim = Number(p.adminLimit || (p.id === 'vip' ? 15 : p.id === 'standard' ? 5 : 2));
                return (
                  <th key={p.id} className="px-4 py-3 text-center">
                    <div className="text-[#072B22] dark:text-white">{getPlanNameBn(p.name || p.id)}</div>
                    <div className="mt-0.5 font-normal text-[10px] text-[#47635A] tabular-nums dark:text-slate-400">
                      {formatMemberLimitBn(p.memberLimit, false)} · {toBanglaDigits(adminLim)} অ্যাডমিন
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/8">
            {PLAN_FEATURE_META.map((feat) => (
              <tr key={feat.key} className="hover:bg-[#F8FAF9] dark:hover:bg-white/[0.03]">
                <td className="px-5 py-3">
                  <p className="font-semibold text-[#10231C] dark:text-slate-100">{feat.label}</p>
                  <p className="text-[11px] text-[#47635A] dark:text-slate-400">{feat.hint}</p>
                </td>
                {visiblePlans.map((plan) => {
                  const enabled = Boolean(plan.features?.[feat.key]);
                  const busy = busyKey === `${plan.id}:${feat.key}`;
                  return (
                    <td key={plan.id} className="px-4 py-3 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`${getPlanNameBn(plan.name)} — ${feat.label}`}
                        disabled={busy}
                        onClick={() => void toggleFlag(plan, feat.key)}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ${
                          enabled ? 'bg-[#059669]' : 'bg-slate-200 dark:bg-white/15'
                        }`}
                      >
                        <span
                          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                            enabled ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (390px clean, zero horizontal scroll) */}
      <div className="divide-y divide-[#10231C]/8 md:hidden dark:divide-white/10">
        {PLAN_FEATURE_META.map((feat) => (
          <div key={feat.key} className="space-y-2.5 p-4">
            <div>
              <p className="text-xs font-bold text-[#072B22] dark:text-white">{feat.label}</p>
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">{feat.hint}</p>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {visiblePlans.map((plan) => {
                const enabled = Boolean(plan.features?.[feat.key]);
                const busy = busyKey === `${plan.id}:${feat.key}`;
                return (
                  <div
                    key={plan.id}
                    className="flex items-center justify-between rounded-xl border border-[#10231C]/8 bg-[#F8FAF9] px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <span className="text-xs font-semibold text-[#10231C] dark:text-slate-200">
                      {getPlanNameBn(plan.name || plan.id)}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`${getPlanNameBn(plan.name)} — ${feat.label}`}
                      disabled={busy}
                      onClick={() => void toggleFlag(plan, feat.key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                        enabled ? 'bg-[#059669]' : 'bg-slate-300 dark:bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                          enabled ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
