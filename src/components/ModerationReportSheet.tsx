import { useState, type FormEvent } from 'react';
import { Flag, X } from 'lucide-react';
import {
  MODERATION_CATEGORY_BN,
  submitModerationReport,
  type ModerationCategory,
} from '../lib/moderation';
import type { ModerationTargetType } from '../types/features2';

interface Props {
  open: boolean;
  onClose: () => void;
  clubId: string;
  clubNameBn: string;
  targetType: ModerationTargetType;
  targetTitle: string;
  evidence?: string;
  reportedByUid: string;
  reportedByName: string;
  isDemo?: boolean;
  onToast?: (type: 'success' | 'error', text: string) => void;
}

export function ModerationReportSheet({
  open,
  onClose,
  clubId,
  clubNameBn,
  targetType,
  targetTitle,
  evidence,
  reportedByUid,
  reportedByName,
  isDemo = false,
  onToast,
}: Props) {
  const [category, setCategory] = useState<ModerationCategory>('inappropriate');
  const [reasonText, setReasonText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reasonText.trim()) {
      onToast?.('error', 'রিপোর্টের সংক্ষিপ্ত কারণ লিখুন।');
      return;
    }
    if (isDemo) {
      onToast?.('success', 'ডেমো মোডে রিপোর্ট পাঠানো সিমুলেট হয়েছে।');
      setReasonText('');
      onClose();
      return;
    }
    setSubmitting(true);
    try {
      await submitModerationReport({
        clubId,
        clubNameBn,
        targetType,
        targetTitle,
        category,
        reasonText: reasonText.trim(),
        evidence,
        reportedByUid,
        reportedByName,
      });
      onToast?.('success', 'রিপোর্ট গোপনে সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে।');
      setReasonText('');
      onClose();
    } catch {
      onToast?.('error', 'রিপোর্ট পাঠানো যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#10231C]/45 p-0 sm:items-center sm:p-4"
      onClick={() => !submitting && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[24px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-3.5 sm:rounded-2xl dark:bg-[#0B1722]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
            <Flag className="h-4.5 w-4.5" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#10231C] dark:text-white">রিপোর্ট করুন</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="truncate rounded-xl bg-[#F6FAF8] px-3 py-2 text-xs font-medium text-[#334B43] dark:bg-white/5 dark:text-slate-300">
          {targetTitle}
        </p>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">ধরন</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ModerationCategory)}
            className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-white/12 dark:bg-[#07121B] dark:text-white"
          >
            {Object.entries(MODERATION_CATEGORY_BN).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">কারণ</label>
          <textarea
            rows={3}
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="কেন রিপোর্ট করছেন সংক্ষেপে লিখুন…"
            maxLength={300}
            className="w-full rounded-xl border border-[#10231C]/12 bg-white px-3 py-2.5 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-white/12 dark:bg-[#07121B] dark:text-white"
          />
        </div>

        <p className="text-[11px] text-[#47635A] dark:text-slate-400">
          আপনার পরিচয় ক্লাব কমিটি বা সদস্যদের কাছে গোপন থাকবে।
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] rounded-xl px-3.5 text-xs font-semibold text-[#47635A] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={submitting || !reasonText.trim()}
            className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-55"
          >
            {submitting ? 'পাঠানো হচ্ছে…' : 'রিপোর্ট পাঠান'}
          </button>
        </div>
      </form>
    </div>
  );
}
