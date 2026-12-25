import { BrandMark } from './BrandMark';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

export function AppLoading() {
  return (
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center bg-[#F4F7F6] p-4">
      <div className="w-full max-w-[400px] rounded-[24px] border border-[#10231C]/10 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <BrandMark size="sm" />
          <div className="space-y-1.5">
            <p className="text-sm font-bold text-[#10231C]">{DEFAULT_PLATFORM_SETTINGS.appName}</p>
            <div className="h-2.5 w-24 animate-pulse rounded-full bg-slate-200" />
          </div>
        </div>
        <div className="mt-6 space-y-3" aria-hidden="true">
          <div className="h-5 w-40 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-3.5 w-56 animate-pulse rounded-lg bg-slate-100" />
          <div className="pt-2 space-y-3">
            <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-emerald-100/70" />
          </div>
        </div>
        <span className="sr-only">অ্যাপ লোড হচ্ছে…</span>
      </div>
    </div>
  );
}
