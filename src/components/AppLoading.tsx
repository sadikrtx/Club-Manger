import { useEffect, useState } from 'react';
import { BrandMark } from './BrandMark';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

/** Instant dashboard-shaped skeleton shown while auth/platform hydrate */
export function AppLoading() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="relative z-10 min-h-dvh bg-[#F3F7F5] px-4 py-4 dark:bg-[#06130F]">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        {/* Top bar skeleton */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/80 bg-white/85 px-3.5 py-2.5 shadow-sm dark:border-emerald-200/10 dark:bg-[#0C2119]/90">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" className="!h-9 !w-9" />
            <div className="space-y-1.5">
              <p className="text-xs font-bold leading-none text-[#10231C] dark:text-white">
                {DEFAULT_PLATFORM_SETTINGS.appName}
              </p>
              <div className="h-2.5 w-20 animate-pulse rounded-full bg-emerald-100 dark:bg-emerald-500/20" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-20 animate-pulse rounded-xl bg-slate-100 dark:bg-white/10" />
            <div className="h-8 w-8 animate-pulse rounded-xl bg-slate-100 dark:bg-white/10" />
          </div>
        </div>

        {slow && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-100">
            <span className="font-semibold">নেটওয়ার্ক একটু ধীর — অনুগ্রহ করে অপেক্ষা করুন অথবা পুনরায় চেষ্টা করুন।</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="tap-scale inline-flex min-h-[36px] shrink-0 items-center rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white"
            >
              পুনরায় চেষ্টা করুন
            </button>
          </div>
        )}

        {/* Hero KPI card skeleton */}
        <div className="rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 shadow-md">
          <div className="h-3.5 w-28 animate-pulse rounded-full bg-white/30" />
          <div className="mt-2 h-8 w-44 animate-pulse rounded-xl bg-white/35" />
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="h-14 animate-pulse rounded-2xl bg-white/20" />
            <div className="h-14 animate-pulse rounded-2xl bg-white/20" />
            <div className="h-14 animate-pulse rounded-2xl bg-white/20" />
          </div>
        </div>

        {/* Quick actions grid */}
        <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].slice(0, 4).map((n) => (
            <div
              key={n}
              className="h-[72px] animate-pulse rounded-2xl border border-white/80 bg-white/90 dark:border-emerald-200/10 dark:bg-[#0C2119]"
            />
          ))}
          <div className="hidden h-[72px] animate-pulse rounded-2xl border border-white/80 bg-white/90 sm:block dark:border-emerald-200/10 dark:bg-[#0C2119]" />
          <div className="hidden h-[72px] animate-pulse rounded-2xl border border-white/80 bg-white/90 sm:block dark:border-emerald-200/10 dark:bg-[#0C2119]" />
        </div>

        {/* Content cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-[22px] border border-white/80 bg-white/90 dark:border-emerald-200/10 dark:bg-[#0C2119]"
            />
          ))}
        </div>
        <span className="sr-only">অ্যাপ লোড হচ্ছে…</span>
      </div>
    </div>
  );
}

/** Lightweight inline skeleton for lazy routes & workspace tabs */
export function TabSkeleton() {
  return (
    <div className="w-full space-y-3 py-1" aria-busy="true">
      <div className="h-24 animate-pulse rounded-[22px] border border-[#065F46]/10 bg-white/85 dark:border-emerald-200/10 dark:bg-[#0C2119]" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-32 animate-pulse rounded-[20px] border border-[#065F46]/8 bg-white/85 dark:border-emerald-200/10 dark:bg-[#0C2119]"
          />
        ))}
      </div>
      <span className="sr-only">লোড হচ্ছে…</span>
    </div>
  );
}
