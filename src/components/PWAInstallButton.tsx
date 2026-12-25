import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { canInstallPrompt, isInstalled, isStandalone, isIOS, promptInstall } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (isInstalled || isStandalone) return null;
  if (!canInstallPrompt && !isIOS) return null;

  const handleClick = async () => {
    if (canInstallPrompt) {
      await promptInstall();
    } else if (isIOS) {
      setIosGuideOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`tap-scale inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-[#ECFDF5] font-semibold text-[#065F46] hover:bg-emerald-100 ${
          compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] w-full px-4 text-sm'
        } ${className}`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>অ্যাপ ইনস্টল করুন</span>
      </button>

      {iosGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#062E22]/45 p-4 backdrop-blur-xs sm:items-center">
          <div className="w-full max-w-sm rounded-[24px] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#10231C]">হোম স্ক্রিনে যোগ করুন</h3>
                <p className="mt-0.5 text-xs text-[#47635A]">iPhone / iPad Safari নির্দেশিকা</p>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
                aria-label="বন্ধ করুন"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm text-[#10231C]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46]">
                  ১
                </span>
                <span>
                  নিচের <Share className="mx-0.5 inline h-4 w-4 text-[#059669]" /> <strong>Share</strong> বোতামে ট্যাপ করুন।
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46]">
                  ২
                </span>
                <span>
                  তালিকা থেকে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46]">
                  ৩
                </span>
                <span>উপরে <strong>Add</strong> চাপুন — অ্যাপ আইকন হোম স্ক্রিনে যুক্ত হবে।</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
}
