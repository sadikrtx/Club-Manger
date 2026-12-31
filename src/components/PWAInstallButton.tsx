import { useState } from 'react';
import { Download, MonitorSmartphone, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShow?: boolean;
  className?: string;
}

export function PWAInstallGuideModal({
  mode,
  onClose,
}: {
  mode: 'ios' | 'browser';
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#062E22]/50 p-4 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Club Manager ইনস্টল নির্দেশিকা"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-[24px] bg-white p-5 shadow-2xl dark:bg-[#0B1F17]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Club Manager"
              className="h-11 w-11 shrink-0 rounded-xl shadow-xs"
            />
            <div>
              <h3 className="text-base font-bold text-[#10231C] dark:text-white">
                Club Manager install করুন
              </h3>
              <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
                {mode === 'ios' ? 'iPhone / iPad Safari নির্দেশিকা' : 'ব্রাউজার থেকে হোম স্ক্রিনে যোগ করুন'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-emerald-100"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'ios' ? (
          <ol className="mt-4 space-y-3 text-sm text-[#10231C] dark:text-emerald-50">
            <li className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                ১
              </span>
              <span>
                Safari-এর নিচের{' '}
                <Share className="mx-0.5 inline h-4 w-4 text-[#059669]" aria-hidden="true" />{' '}
                <strong>Share</strong> বোতামে ট্যাপ করুন।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                ২
              </span>
              <span>
                নিচে স্ক্রল করে{' '}
                <PlusSquare className="mx-0.5 inline h-4 w-4 text-[#059669]" aria-hidden="true" />{' '}
                <strong>Add to Home Screen</strong> নির্বাচন করুন।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                ৩
              </span>
              <span>
                উপরে ডানে <strong>Add</strong> ট্যাপ করলেই হোম স্ক্রিনে Club Manager আইকন যুক্ত হবে।
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-3 text-sm text-[#10231C] dark:text-emerald-50">
            <li className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                ১
              </span>
              <span>
                Chrome বা Edge ব্রাউজারের ঠিকানা বারের ডানদিকে{' '}
                <MonitorSmartphone className="mx-0.5 inline h-4 w-4 text-[#059669]" aria-hidden="true" />{' '}
                <strong>Install</strong> আইকনে ক্লিক করুন।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                ২
              </span>
              <span>
                অথবা ব্রাউজার মেনু (⋮) থেকে <strong>Install app / Add to Home screen</strong> নির্বাচন করুন।
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="tap-scale mt-5 min-h-[44px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46]"
        >
          বুঝেছি
        </button>
      </div>
    </div>
  );
}

export function PWAInstallButton({
  compact = false,
  alwaysShow = false,
  className = '',
}: PWAInstallButtonProps) {
  const { canInstallPrompt, isInstalled, isStandalone, isIOS, promptInstall } = usePWAInstall();
  const [guideMode, setGuideMode] = useState<'ios' | 'browser' | null>(null);

  if (isInstalled || isStandalone) return null;
  if (!alwaysShow && !canInstallPrompt && !isIOS) return null;

  const handleClick = async () => {
    if (canInstallPrompt) {
      await promptInstall();
      return;
    }
    setGuideMode(isIOS ? 'ios' : 'browser');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`tap-scale inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-[#ECFDF5] font-semibold text-[#065F46] transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25 ${
          compact ? 'min-h-[38px] px-3 text-xs' : 'min-h-[44px] w-full px-4 text-sm'
        } ${className}`}
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>App install করুন</span>
      </button>

      {guideMode && <PWAInstallGuideModal mode={guideMode} onClose={() => setGuideMode(null)} />}
    </>
  );
}
