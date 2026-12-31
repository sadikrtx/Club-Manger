import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import {
  applyAppUpdate,
  dismissAppUpdate,
  getAppUpdateSnapshot,
  subscribeAppUpdate,
} from '../lib/appVersion';

export function PWAUpdateBanner() {
  const [state, setState] = useState(getAppUpdateSnapshot);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    setState(getAppUpdateSnapshot());
    return subscribeAppUpdate(() => {
      setState(getAppUpdateSnapshot());
    });
  }, []);

  if (!state.available || state.dismissed) return null;

  const handleReload = async () => {
    setReloading(true);
    await applyAppUpdate();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 top-3 z-[75] mx-auto max-w-md sm:inset-x-auto sm:left-1/2 sm:w-auto sm:-translate-x-1/2"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-[#064E3B] px-4 py-2.5 text-white shadow-xl">
        <span className="text-xs font-bold whitespace-nowrap sm:text-sm">
          নতুন version এসেছে
        </span>
        <button
          type="button"
          disabled={reloading}
          onClick={() => void handleReload()}
          className="tap-scale inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#064E3B] hover:bg-emerald-50 disabled:opacity-70"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${reloading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{reloading ? 'লোড হচ্ছে…' : 'Reload'}</span>
        </button>
        <button
          type="button"
          onClick={dismissAppUpdate}
          aria-label="বন্ধ করুন"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-emerald-100/80 hover:bg-white/10"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
