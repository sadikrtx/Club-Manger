import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallGuideModal } from './PWAInstallButton';

interface PWAInstallBannerProps {
  /** Keeps floating card cleanly above mobile bottom nav bar on in-app home pages */
  offsetBottomNav?: boolean;
  className?: string;
}

export function PWAInstallBanner({ offsetBottomNav = false, className = '' }: PWAInstallBannerProps) {
  const {
    canInstallPrompt,
    isInstalled,
    isStandalone,
    isIOS,
    isBannerDismissed,
    promptInstall,
    dismissBanner,
  } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (isInstalled || isStandalone || isBannerDismissed) return null;
  if (!canInstallPrompt && !isIOS) return null;

  const handleInstall = async () => {
    if (canInstallPrompt) {
      await promptInstall();
    } else if (isIOS) {
      setIosGuideOpen(true);
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Club Manager install করুন"
        className={`fixed inset-x-3 z-50 mx-auto max-w-md sm:inset-x-auto sm:right-5 sm:left-auto sm:w-[360px] ${
          offsetBottomNav
            ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5'
            : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
        } ${className}`}
      >
        <div className="flex items-center gap-3 rounded-2xl border border-[#065F46]/15 bg-white/95 p-3 shadow-xl shadow-[#064E3B]/12 backdrop-blur-md dark:border-emerald-300/20 dark:bg-[#0B1F17]/95">
          <img
            src="/pwa-192x192.png"
            alt="Club Manager"
            className="h-11 w-11 shrink-0 rounded-xl shadow-xs"
          />

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">
              Club Manager install করুন
            </p>
            {canInstallPrompt ? (
              <p className="truncate text-[11px] font-medium text-[#47635A] dark:text-emerald-100/75">
                হোম স্ক্রিন থেকে দ্রুত খুলুন
              </p>
            ) : (
              <p className="flex items-center gap-1 text-[11px] font-medium text-[#47635A] dark:text-emerald-100/75">
                <Share className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
                <span className="truncate">Share → Add to Home Screen</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleInstall()}
            className="tap-scale inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-[#065F46]"
          >
            {canInstallPrompt ? (
              <>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Install</span>
              </>
            ) : (
              <span>নির্দেশ</span>
            )}
          </button>

          <button
            type="button"
            onClick={dismissBanner}
            aria-label="৭ দিনের জন্য বন্ধ করুন"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#47635A] hover:bg-[#F1F5F3] dark:text-emerald-100/70 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {iosGuideOpen && (
        <PWAInstallGuideModal mode="ios" onClose={() => setIosGuideOpen(false)} />
      )}
    </>
  );
}
