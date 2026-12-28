import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Droplets,
  Lock,
  Megaphone,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/format';

export type FeatureTabId = 'members' | 'finance' | 'comms' | 'sports';

export function AnimatedCounterValue({
  value,
  showPlusWhenPositive = true,
}: {
  value: number;
  showPlusWhenPositive?: boolean;
}) {
  const safeTarget = Math.max(0, Math.floor(Number(value) || 0));
  const [display, setDisplay] = useState<number>(safeTarget);
  const elRef = useRef<HTMLSpanElement | null>(null);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    setDisplay(safeTarget);
    if (safeTarget === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      setDisplay(safeTarget);
      return;
    }

    const node = elRef.current;
    if (!node) return;

    let rafId = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || hasAnimatedRef.current) return;
        hasAnimatedRef.current = true;
        observer.disconnect();
        const duration = 700;
        const start = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          setDisplay(Math.round(safeTarget * eased));
          if (t < 1) {
            rafId = requestAnimationFrame(step);
          } else {
            setDisplay(safeTarget);
          }
        };
        rafId = requestAnimationFrame(step);
      },
      { threshold: 0.25 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [safeTarget]);

  const formatted = toBanglaDigits(display.toLocaleString('en-US'));
  return (
    <span ref={elRef} className="tabular-nums">
      {formatted}
      {showPlusWhenPositive && safeTarget > 0 ? '+' : ''}
    </span>
  );
}

function MiniQrSvg() {
  return (
    <svg
      viewBox="0 0 28 28"
      className="h-9 w-9 shrink-0 rounded bg-white p-1 text-[#064E3B]"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="8" height="8" rx="1" fill="currentColor" />
      <rect x="4" y="4" width="4" height="4" fill="#fff" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="18" y="2" width="8" height="8" rx="1" fill="currentColor" />
      <rect x="20" y="4" width="4" height="4" fill="#fff" />
      <rect x="21" y="5" width="2" height="2" fill="currentColor" />
      <rect x="2" y="18" width="8" height="8" rx="1" fill="currentColor" />
      <rect x="4" y="20" width="4" height="4" fill="#fff" />
      <rect x="5" y="21" width="2" height="2" fill="currentColor" />
      <rect x="12" y="4" width="4" height="2" fill="currentColor" />
      <rect x="12" y="8" width="2" height="4" fill="currentColor" />
      <rect x="15" y="12" width="4" height="4" fill="currentColor" />
      <rect x="12" y="18" width="3" height="3" fill="currentColor" />
      <rect x="18" y="18" width="4" height="2" fill="currentColor" />
      <rect x="21" y="22" width="5" height="4" fill="currentColor" />
      <rect x="14" y="23" width="4" height="3" fill="currentColor" />
    </svg>
  );
}

export function HeroProductShowcase() {
  const chartBars = [
    { label: 'জানু', inH: 52, outH: 26 },
    { label: 'ফেব্রু', inH: 64, outH: 30 },
    { label: 'মার্চ', inH: 58, outH: 38 },
    { label: 'এপ্রিল', inH: 76, outH: 32 },
    { label: 'মে', inH: 70, outH: 28 },
    { label: 'জুন', inH: 88, outH: 34 },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[540px] rounded-[24px] border border-[#10231C]/8 bg-gradient-to-br from-[#ECFDF5]/85 via-white to-[#FFFBEB]/60 p-4 shadow-[0_24px_60px_-28px_rgba(6,78,59,0.22)] sm:p-7 dark:border-white/10 dark:from-[#0D211A] dark:via-[#0A1914] dark:to-[#122019]">
      {/* Subtle geometric dot grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[24px] opacity-35 dark:opacity-15"
        style={{
          backgroundImage: 'radial-gradient(#059669 0.85px, transparent 0.85px)',
          backgroundSize: '18px 18px',
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* Main Phone Frame */}
        <div className="w-full max-w-[292px] overflow-hidden rounded-[28px] border-[6px] border-[#10231C] bg-[#F6FAF8] shadow-[0_20px_48px_-16px_rgba(16,35,28,0.38)] dark:border-[#1E352D] dark:bg-[#081510]">
          {/* Phone notch & status */}
          <div className="flex items-center justify-between bg-white px-4 pt-2 pb-1.5 text-[10px] font-semibold text-[#10231C]/70 dark:bg-[#0D1E18] dark:text-emerald-100/70">
            <span className="tabular-nums">১০:২০</span>
            <span className="h-2.5 w-14 rounded-full bg-[#10231C]/90 dark:bg-black/70" aria-hidden="true" />
            <span className="tabular-nums">4G</span>
          </div>

          {/* App header inside phone */}
          <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-white px-3.5 py-2.5 dark:border-white/10 dark:bg-[#0D1E18]">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#065F46] text-xs font-bold text-white">
                আ
              </div>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-bold leading-tight text-[#10231C] dark:text-white">
                  আদর্শ যুব ক্লাব
                </p>
                <p className="text-[10px] text-[#47635A] dark:text-emerald-200/70">৬৪ সক্রিয় সদস্য</p>
              </div>
            </div>
            <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
              সভাপতি
            </span>
          </div>

          {/* Phone content */}
          <div className="space-y-2.5 p-3">
            {/* Fund Balance Card (clean white + muted emerald accent) */}
            <div className="rounded-xl border border-[#10231C]/8 bg-white p-3 shadow-xs dark:border-white/10 dark:bg-[#0D1E18]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-[#47635A] dark:text-emerald-200/75">
                  মোট তহবিল ব্যালেন্স
                </span>
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#ECFDF5] text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Wallet className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-[#10231C] dark:text-white">
                ৳১,৪২,৮০০
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-[#10231C]/6 pt-2 text-[10px] dark:border-white/10">
                <div>
                  <span className="block text-[#47635A] dark:text-emerald-100/60">আয়</span>
                  <span className="font-bold tabular-nums text-[#059669] dark:text-emerald-300">+২৮,৫০০</span>
                </div>
                <div>
                  <span className="block text-[#47635A] dark:text-emerald-100/60">ব্যয়</span>
                  <span className="font-bold tabular-nums text-[#10231C] dark:text-white">১১,২০০</span>
                </div>
                <div>
                  <span className="block text-[#47635A] dark:text-emerald-100/60">বকেয়া</span>
                  <span className="font-bold tabular-nums text-[#D97706] dark:text-amber-300">৪ জন</span>
                </div>
              </div>
            </div>

            {/* 6-Month Chart Snippet */}
            <div className="rounded-xl border border-[#10231C]/8 bg-white p-2.5 dark:border-white/10 dark:bg-[#0D1E18]">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-[#10231C] dark:text-white">মাসিক আয়-ব্যয়</span>
                <span className="text-[#059669] dark:text-emerald-300">জানু – জুন</span>
              </div>
              <div className="mt-2 flex h-14 items-end justify-between gap-1.5 px-1">
                {chartBars.map((b) => (
                  <div key={b.label} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex w-full items-end justify-center gap-0.5 h-10">
                      <span
                        className="w-2 rounded-t-xs bg-[#059669]"
                        style={{ height: `${Math.round(b.inH * 0.4)}px` }}
                      />
                      <span
                        className="w-2 rounded-t-xs bg-slate-200 dark:bg-white/20"
                        style={{ height: `${Math.round(b.outH * 0.4)}px` }}
                      />
                    </div>
                    <span className="text-[9px] text-[#47635A] dark:text-emerald-100/60">{b.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Notice & Match Preview */}
            <div className="rounded-xl border border-[#10231C]/8 bg-white p-2.5 dark:border-white/10 dark:bg-[#0D1E18]">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FEF3C7] text-[#B45309] dark:bg-amber-500/20 dark:text-amber-300">
                  <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-bold text-[#10231C] dark:text-white">
                    মাসিক সাধারণ সভা · শুক্রবার ৪টা
                  </p>
                  <p className="text-[9.5px] text-[#47635A] dark:text-emerald-100/65">
                    পড়েছেন ৫৪/৬৪ জন সদস্য
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Overlapping Bottom-Left Digital Member ID Card (desktop layered, compact below on mobile) */}
        <div className="mt-3 w-full max-w-[292px] rounded-2xl border border-[#064E3B]/20 bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#022C22] p-3 text-white shadow-xl sm:mt-0 sm:w-[235px] sm:self-start sm:-mt-16 sm:-ml-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[9.5px] font-medium text-emerald-200">ডিজিটাল সদস্য কার্ড</p>
              <p className="mt-0.5 text-xs font-bold leading-tight">তারেক রহমান</p>
              <p className="text-[10px] text-emerald-100/80">সাধারণ সম্পাদক · #০১২</p>
            </div>
            <MiniQrSvg />
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-white/15 pt-1.5 text-[9.5px] text-emerald-100/80">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-emerald-300" aria-hidden="true" />
              যাচাইকৃত সদস্য
            </span>
            <span className="font-semibold text-amber-300">O+ রক্ত</span>
          </div>
        </div>

        {/* Top-Right Layered Activity Cards (Desktop / Tablet) */}
        <div className="pointer-events-none hidden sm:flex sm:flex-col sm:gap-2 sm:absolute sm:top-5 sm:right-2">
          <div className="flex items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-sm dark:border-white/15 dark:bg-[#0D1E18]/95">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#059669] dark:bg-emerald-500/20 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#10231C] dark:text-white">চাঁদা জমা +৳৫০০</p>
              <p className="text-[9.5px] text-[#47635A] dark:text-emerald-100/65">সাকিব হাসান · এইমাত্র</p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-sm dark:border-white/15 dark:bg-[#0D1E18]/95">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
              <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-[#10231C] dark:text-white">রক্তদাতা ১৮ জন</p>
              <p className="text-[9.5px] text-[#47635A] dark:text-emerald-100/65">জরুরি সাহায্যে প্রস্তুত</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FeatureTabMockup({ activeTab }: { activeTab: FeatureTabId }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white shadow-[0_18px_40px_-24px_rgba(16,35,28,0.22)] dark:border-white/10 dark:bg-[#0D1E18]">
      {/* App Window Chrome */}
      <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-[#F6FAF8] px-4 py-2.5 dark:border-white/10 dark:bg-[#091712]">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-[#10231C]/15 dark:bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#10231C]/15 dark:bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#10231C]/15 dark:bg-white/20" />
        </div>
        <span className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/75">
          {activeTab === 'members' && 'সদস্য তালিকা ও ডিজিটাল কার্ড'}
          {activeTab === 'finance' && 'তহবিল হিসাব ও মাসিক চাঁদা'}
          {activeTab === 'comms' && 'নোটিশ, চ্যাট ও উপস্থিতি'}
          {activeTab === 'sports' && 'টুর্নামেন্ট ও সামাজিক কার্যক্রম'}
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#059669] dark:text-emerald-400">
          <Lock className="h-3 w-3" aria-hidden="true" />
          <span>সুরক্ষিত</span>
        </span>
      </div>

      {/* Screen Content */}
      <div className="p-4 sm:p-5">
        {activeTab === 'members' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#10231C] dark:text-white">ক্লাব সদস্যবৃন্দ (৬৪ জন)</p>
                <p className="text-[11px] text-[#47635A] dark:text-emerald-100/65">
                  পদবি ও সদস্য নম্বর অনুযায়ী সাজানো
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>QR যাচাই চালু</span>
              </span>
            </div>

            <div className="space-y-2">
              {[
                { name: 'কামরুল হাসান', code: '#০০১', role: 'সভাপতি', blood: 'B+', status: 'সক্রিয়' },
                { name: 'তারেক রহমান', code: '#০১২', role: 'সাধারণ সম্পাদক', blood: 'O+', status: 'সক্রিয়' },
                { name: 'সাইফুল ইসলাম', code: '#০১৫', role: 'ক্যাশিয়ার', blood: 'A+', status: 'সক্রিয়' },
                { name: 'নাজমুল হক', code: '#০৬৫', role: 'নতুন আবেদন', blood: 'AB+', status: 'অপেক্ষমাণ' },
              ].map((m) => (
                <div
                  key={m.code}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#10231C]/8 bg-[#F6FAF8]/70 px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#065F46]/10 text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                      {m.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#10231C] dark:text-white">
                        {m.name}{' '}
                        <span className="font-normal tabular-nums text-[#47635A] dark:text-emerald-100/60">
                          {m.code}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#47635A] dark:text-emerald-100/70">
                        {m.role} · রক্ত {m.blood}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                      m.status === 'সক্রিয়'
                        ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-[#FEF3C7] text-[#92400E] dark:bg-amber-500/15 dark:text-amber-300'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'finance' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">মোট ক্লাব তহবিল</span>
                <span className="text-[11px] font-semibold text-[#059669] dark:text-emerald-400">৪টি তহবিল সক্রিয়</span>
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#10231C] dark:text-white">৳১,৪২,৮০০</p>
              <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[#10231C]/8 pt-2.5 text-xs dark:border-white/10">
                <div>
                  <span className="block text-[10.5px] text-[#47635A] dark:text-emerald-100/60">চলতি মাসে আয়</span>
                  <span className="font-bold tabular-nums text-[#059669] dark:text-emerald-300">৳২৮,৫০০</span>
                </div>
                <div>
                  <span className="block text-[10.5px] text-[#47635A] dark:text-emerald-100/60">চলতি মাসে ব্যয়</span>
                  <span className="font-bold tabular-nums text-[#10231C] dark:text-white">৳১১,২০০</span>
                </div>
                <div>
                  <span className="block text-[10.5px] text-[#47635A] dark:text-emerald-100/60">বকেয়া চাঁদা</span>
                  <span className="font-bold tabular-nums text-[#D97706] dark:text-amber-300">৳৩,০০০</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold text-[#47635A] dark:text-emerald-200/75">সাম্প্রতিক লেনদেন</p>
              {[
                { title: 'মাসিক চাঁদা আদায় (২৪ জন)', date: 'আজ', amount: '+৳১২,০০০', isIncome: true },
                { title: 'টুর্নামেন্ট মাঠ ও বল ক্রয়', date: 'গতকাল', amount: '-৳৪,৫০০', isIncome: false },
                { title: 'জরুরি রক্তদান ও চিকিৎসা সহায়তা', date: '৩ দিন আগে', amount: '-৳২,০০০', isIncome: false },
              ].map((tx) => (
                <div
                  key={tx.title}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/8 px-3 py-2 dark:border-white/10"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        tx.isIncome
                          ? 'bg-[#ECFDF5] text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-slate-100 text-[#47635A] dark:bg-white/10 dark:text-slate-300'
                      }`}
                    >
                      {tx.isIncome ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#10231C] dark:text-white">{tx.title}</p>
                      <p className="text-[10.5px] text-[#47635A] dark:text-emerald-100/60">{tx.date}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-bold tabular-nums ${
                      tx.isIncome ? 'text-[#059669] dark:text-emerald-300' : 'text-[#10231C] dark:text-white'
                    }`}
                  >
                    {tx.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'comms' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#059669]/20 bg-[#ECFDF5]/65 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#065F46] dark:text-emerald-300">
                  <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                  পিন করা জরুরি নোটিশ
                </span>
                <span className="text-[10.5px] font-medium text-[#065F46]/80 dark:text-emerald-200/80">
                  ৫৪ জন দেখেছেন
                </span>
              </div>
              <p className="mt-1.5 text-xs font-bold text-[#10231C] dark:text-white">
                আগামী শুক্রবার বিকাল ৪টায় বার্ষিক সাধারণ সভা
              </p>
              <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-emerald-100/75">
                সকল সদস্যকে নির্ধারিত সময়ে ক্লাব অফিসে উপস্থিত থাকার অনুরোধ করা হলো।
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-[#10231C]/8 p-3 dark:border-white/10">
                <div className="flex items-center justify-between text-xs font-bold text-[#10231C] dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                    ক্লাব চ্যাট রুম
                  </span>
                  <span className="text-[10px] text-[#059669] dark:text-emerald-300">২টি রুম</span>
                </div>
                <div className="mt-2 space-y-1.5 text-[11px]">
                  <p className="rounded-lg bg-[#F6FAF8] px-2.5 py-1.5 text-[#10231C] dark:bg-white/[0.04] dark:text-emerald-50">
                    <span className="font-bold">সাধারণ সম্পাদক:</span> সবার উপস্থিতি জরুরি।
                  </p>
                  <p className="rounded-lg bg-[#ECFDF5] px-2.5 py-1.5 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
                    <span className="font-bold">ক্যাশিয়ার:</span> বাজেট শিট আপডেট করা হয়েছে।
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#10231C]/8 p-3 dark:border-white/10">
                <div className="flex items-center justify-between text-xs font-bold text-[#10231C] dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                    সভার উপস্থিতি হার
                  </span>
                  <span className="tabular-nums text-[#059669] dark:text-emerald-300">৮৬%</span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div className="h-full w-[86%] rounded-full bg-[#059669]" />
                </div>
                <p className="mt-2 text-[11px] text-[#47635A] dark:text-emerald-100/70">
                  উপস্থিত ৫৫ · অনুপস্থিত ৯ · কার্যবিবরণী সংরক্ষিত
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'sports' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-bold text-[#065F46] dark:text-emerald-300">
                  <Trophy className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                  বর্ষাকালীন ফুটবল কাপ — ফাইনাল
                </span>
                <span className="font-semibold text-[#059669] dark:text-emerald-400">সমাপ্ত</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-center">
                <div className="flex-1">
                  <p className="text-xs font-bold text-[#10231C] dark:text-white">সবুজ একাদশ</p>
                </div>
                <div className="rounded-lg bg-[#065F46] px-3 py-1 text-sm font-bold tabular-nums text-white">
                  ৩ – ২
                </div>
                <div className="flex-1">
                  <p className="text-xs font-bold text-[#10231C] dark:text-white">তরুণ সংঘ</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-[#10231C]/8 p-3 dark:border-white/10">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#10231C] dark:text-white">
                  <Droplets className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                  রক্তদাতা ডিরেক্টরি
                </p>
                <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-[11px] font-bold tabular-nums">
                  {[
                    { grp: 'O+', cnt: '১৮' },
                    { grp: 'A+', cnt: '১৫' },
                    { grp: 'B+', cnt: '১৪' },
                    { grp: 'AB+', cnt: '৬' },
                  ].map((b) => (
                    <div
                      key={b.grp}
                      className="rounded-lg bg-rose-50/80 py-1.5 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200"
                    >
                      <span className="block text-[10px]">{b.grp}</span>
                      <span>{b.cnt}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#10231C]/8 p-3 dark:border-white/10">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#10231C] dark:text-white">
                  <Users className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                  সামাজিক সহায়তা কেস
                </p>
                <p className="mt-2 text-xs font-semibold text-[#10231C] dark:text-emerald-50">
                  শীতবস্ত্র ও শিক্ষা বৃত্তি ২০২৬
                </p>
                <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-emerald-100/70">
                  ১২০টি পরিবারে পৌঁছে দেওয়া সম্পন্ন
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
