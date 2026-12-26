import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatMemberLimitBn, getPlanNameBn } from '../../lib/format';
import type { PlanFeatureFlags, SubscriptionPlan } from '../../types/platform';

const FEATURE_META: Array<{ key: keyof PlanFeatureFlags; label: string; hint: string }> = [
  { key: 'sms', label: 'SMS বার্তা', hint: 'বকেয়া ও নোটিশ SMS পাঠানো' },
  { key: 'onlinePayment', label: 'অনলাইন পেমেন্ট', hint: 'বিকাশ ও নগদ গেটওয়ে ও যাচাই' },
  { key: 'tournament', label: 'টুর্নামেন্ট ম্যানেজার', hint: 'ফিক্সচার ও পয়েন্ট টেবিল' },
  { key: 'galleryStorage', label: 'গ্যালারি স্টোরেজ', hint: 'অ্যালবাম ও ছবি সংরক্ষণ' },
  { key: 'customSlug', label: 'কাস্টম পাবলিক লিংক', hint: '/c/ক্লাব-নাম পেজ' },
];

interface Props {
  plans: SubscriptionPlan[];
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

export function PlanFeatureFlagsMatrix({ plans, onLogAudit, onRefetch, onToast }: Props) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const toggleFlag = async (plan: SubscriptionPlan, flag: keyof PlanFeatureFlags) => {
    const key = `${plan.id}:${flag}`;
    const nextVal = !plan.features?.[flag];
    setBusyKey(key);
    try {
      await updateDoc(doc(db, 'plans', plan.id), {
        [`features.${flag}`]: nextVal,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        `প্ল্যান ফিচার ${nextVal ? 'চালু' : 'বন্ধ'}`,
        'plan',
        plan.id,
        getPlanNameBn(plan.name || plan.id),
        `${FEATURE_META.find((f) => f.key === flag)?.label || flag} → ${nextVal ? 'চালু' : 'বন্ধ'}`,
      );
      await onRefetch();
      onToast('success', `${getPlanNameBn(plan.name || plan.id)} প্ল্যানের ফিচার আপডেট হয়েছে।`);
    } catch {
      onToast('error', 'ফিচার পরিবর্তন করা যায়নি।');
    } finally {
      setBusyKey(null);
    }
  };

  if (plans.length === 0) return null;

  return (
    <section className="rounded-3xl border border-[#10231C]/10 bg-white/95 shadow-[0_8px_30px_rgba(6,24,18,0.05)] overflow-hidden dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#10231C]/8 px-5 py-4 dark:border-white/10">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
          <div>
            <h3 className="text-sm font-bold text-[#10231C] dark:text-white">প্ল্যানভিত্তিক ফিচার ফ্ল্যাগ ম্যাট্রিক্স</h3>
            <p className="text-[11px] text-[#47635A] dark:text-slate-400">যেকোনো টগল চাপলেই তাৎক্ষণিকভাবে সংরক্ষিত ও অডিট লগ হয়।</p>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F7F6] text-[11px] font-bold text-[#47635A] dark:bg-white/[0.04] dark:text-slate-300">
            <tr>
              <th className="px-5 py-3">ফিচার</th>
              {plans.map((p) => (
                <th key={p.id} className="px-4 py-3 text-center">
                  <div className="text-[#10231C] dark:text-white">{getPlanNameBn(p.name || p.id)}</div>
                  <div className="mt-0.5 font-normal text-[10px] text-[#47635A] dark:text-slate-400">
                    {formatMemberLimitBn(p.memberLimit)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/8">
            {FEATURE_META.map((feat) => (
              <tr key={feat.key} className="hover:bg-[#F8FAF9] dark:hover:bg-white/[0.03]">
                <td className="px-5 py-3">
                  <p className="font-semibold text-[#10231C] dark:text-slate-100">{feat.label}</p>
                  <p className="text-[11px] text-[#47635A] dark:text-slate-400">{feat.hint}</p>
                </td>
                {plans.map((plan) => {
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
    </section>
  );
}
