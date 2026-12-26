import { useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { toBanglaDigits } from '../../lib/format';
import { BrandMark } from '../BrandMark';
import type { PlatformSettings } from '../../types/platform';

interface Props {
  draft: PlatformSettings;
  logoUrl: string | null;
}

export function LandingLivePreviewPane({ draft, logoUrl }: Props) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  return (
    <section className="rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-4 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#10231C] dark:text-white">লাইভ প্রিভিউ</h3>
          <p className="text-[11px] text-[#47635A] dark:text-slate-400">সেভ করার আগেই পাবলিক ল্যান্ডিং পেজ কেমন দেখাবে তা দেখে নিন।</p>
        </div>
        <div className="inline-flex rounded-xl bg-[#F4F7F6] p-1 dark:bg-white/[0.06]">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              viewport === 'desktop'
                ? 'bg-white text-[#064E3B] shadow-sm dark:bg-emerald-600 dark:text-white'
                : 'text-[#47635A] dark:text-slate-300'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            ডেস্কটপ
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              viewport === 'mobile'
                ? 'bg-white text-[#064E3B] shadow-sm dark:bg-emerald-600 dark:text-white'
                : 'text-[#47635A] dark:text-slate-300'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            মোবাইল
          </button>
        </div>
      </div>

      <div className="flex justify-center rounded-2xl bg-[#E8EFEA] p-4 dark:bg-[#060E16]">
        <div
          className={`overflow-hidden rounded-2xl border border-[#10231C]/12 bg-white shadow-lg transition-all dark:border-white/10 ${
            viewport === 'mobile' ? 'w-[320px]' : 'w-full max-w-3xl'
          }`}
        >
          {/* Mock Header */}
          <div className="flex items-center justify-between border-b border-[#10231C]/8 px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <BrandMark logoUrl={logoUrl} size="sm" className="!h-7 !w-7 shrink-0" />
              <span className="truncate text-xs font-bold text-[#064E3B]">
                {draft.appName || 'Club Manager'}
              </span>
            </div>
            <span className="rounded-lg bg-[#059669] px-2.5 py-1 text-[10px] font-bold text-white">
              লগইন
            </span>
          </div>

          {draft.landingEnabled ? (
            <div className={`p-6 ${viewport === 'mobile' ? 'space-y-4 text-center' : 'grid grid-cols-12 items-center gap-5'}`}>
              <div className={viewport === 'mobile' ? '' : 'col-span-7 space-y-3'}>
                <p className="text-[11px] font-semibold text-[#059669]">
                  {draft.tagline || 'বাংলাদেশের ক্লাব ব্যবস্থাপনা'}
                </p>
                <h4 className={`font-bold leading-snug text-[#10231C] ${viewport === 'mobile' ? 'text-lg' : 'text-2xl'}`}>
                  {draft.heroTitle || 'আপনার ক্লাব পরিচালনা করুন আরও স্বচ্ছ ও সহজে'}
                </h4>
                <p className="text-xs leading-relaxed text-[#47635A]">
                  {draft.heroSubtitle || 'সদস্য, চাঁদা, তহবিল, খেলা ও চ্যাট — সব এক অ্যাপে।'}
                </p>
                <div className={`flex flex-wrap gap-2 pt-2 ${viewport === 'mobile' ? 'justify-center' : ''}`}>
                  <span className="rounded-xl bg-[#059669] px-3.5 py-2 text-[11px] font-bold text-white">
                    নতুন ক্লাব খুলুন
                  </span>
                  <span className="rounded-xl border border-[#10231C]/15 px-3.5 py-2 text-[11px] font-bold text-[#10231C]">
                    ক্লাবে যোগ দিন
                  </span>
                </div>
              </div>
              {viewport === 'desktop' && (
                <div className="col-span-5 rounded-2xl bg-gradient-to-br from-[#022C22] to-[#065F46] p-4 text-white">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-white/10 p-2.5">
                      <p className="text-[9px] text-emerald-200">মোট তহবিল</p>
                      <p className="mt-1 text-sm font-bold">৳১.২ লক্ষ</p>
                    </div>
                    <div className="rounded-xl bg-white/10 p-2.5">
                      <p className="text-[9px] text-emerald-200">সক্রিয় সদস্য</p>
                      <p className="mt-1 text-sm font-bold">৮৪ জন</p>
                    </div>
                  </div>
                  <div className="mt-3 flex h-12 items-end gap-1.5">
                    {[35, 55, 45, 78, 62, 90].map((h, i) => (
                      <div key={i} className="flex-1 rounded-t bg-emerald-300/70" style={{ height: `${h}%` }} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="px-6 py-12 text-center">
              <p className="text-base font-bold text-[#064E3B]">
                {draft.landingOffTitle || 'শীঘ্রই আসছে নতুন রূপে'}
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#47635A]">
                {draft.landingOffMessage}
              </p>
              <span className="mt-4 inline-flex rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white">
                ক্লাব লগইন চালু আছে
              </span>
            </div>
          )}

          {draft.supportMobile && (
            <div className="border-t border-[#10231C]/8 bg-[#F8FAF9] px-4 py-2 text-center text-[10px] text-[#47635A] tabular-nums">
              সাপোর্ট: {toBanglaDigits(draft.supportMobile)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
