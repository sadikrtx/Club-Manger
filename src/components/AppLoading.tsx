import { BrandMark } from './BrandMark';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

export function AppLoading() {
  return (
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center bg-[#F3F7F5] p-4 dark:bg-[#06130F]">
      <div className="w-full max-w-[400px] rounded-[28px] border border-white/85 bg-white/94 p-6 shadow-[0_20px_50px_-16px_rgba(6,95,70,0.2)] backdrop-blur-xl sm:p-8 dark:border-emerald-200/12 dark:bg-[#0C2119]/94">
        <div className="flex items-center gap-3">
          <BrandMark size="sm" />
          <div className="space-y-1.5">
            <p className="text-sm font-bold text-[#10231C] dark:text-white">{DEFAULT_PLATFORM_SETTINGS.appName}</p>
            <div className="h-2.5 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" />
          </div>
        </div>
        <div className="mt-6 space-y-3" aria-hidden="true">
          <div className="h-5 w-40 animate-pulse rounded-lg bg-slate-200 dark:bg-white/10" />
          <div className="h-3.5 w-56 animate-pulse rounded-lg bg-slate-100 dark:bg-white/5" />
          <div className="space-y-3 pt-2">
            <div className="h-12 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
            <div className="h-12 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
            <div className="h-12 w-full animate-pulse rounded-2xl bg-emerald-100/70 dark:bg-emerald-500/20" />
          </div>
        </div>
        <span className="sr-only">অ্যাপ লোড হচ্ছে…</span>
      </div>
    </div>
  );
}
