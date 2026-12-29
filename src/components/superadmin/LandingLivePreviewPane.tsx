import { useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { toBanglaDigits } from '../../lib/format';
import { BrandMark } from '../BrandMark';
import type { PlatformSettings } from '../../types/platform';
import defaultHeroBanner from '../../assets/images/landing_hero_banner_1798298561847.webp';

interface Props {
  draft: PlatformSettings;
  logoUrl: string | null;
  heroBannerUrl?: string | null;
}

export function LandingLivePreviewPane({ draft, logoUrl, heroBannerUrl }: Props) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const activeBanner = heroBannerUrl || defaultHeroBanner;
  const showPricing = Boolean(draft.sellModeEnabled && draft.pricingVisible);
  const heroEyebrow =
    draft.landingHeroEyebrow?.trim() ||
    (draft.sellModeEnabled
      ? 'ক্লাব পরিচালনা করুন সহজে — সদস্যদের জন্য সবসময় ফ্রি'
      : 'এখন সবার জন্য সম্পূর্ণ ফ্রি ও উন্মুক্ত');
  const heroCtaLabel = draft.landingHeroCtaLabel?.trim() || 'নতুন ক্লাব খুলুন';
  const memberFreeNote =
    draft.landingMemberFreeNote?.trim() ||
    'ক্লাব সদস্যরা সবসময় সম্পূর্ণ ফ্রি — কোনো ক্লাবে যোগ দিতে বা ব্যবহার করতে সদস্যদের কখনো কোনো ফি দিতে হয় না।';

  return (
    <section className="rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-4 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#10231C] dark:text-white">লাইভ প্রিভিউ</h3>
          <p className="text-[11px] text-[#47635A] dark:text-slate-400">
            সেভ করার আগেই পাবলিক ল্যান্ডিং পেজ কেমন দেখাবে তা দেখে নিন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-md px-2 py-1 text-[10px] font-bold ${
              showPricing
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                : 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
            }`}
          >
            {showPricing
              ? 'বিক্রয় মোড চালু · প্যাকেজ দৃশ্যমান'
              : draft.sellModeEnabled
                ? 'বিক্রয় মোড চালু · প্রাইসিং লুকানো'
                : 'ফ্রি ও উন্মুক্ত মোড'}
          </span>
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
      </div>

      <div className="flex justify-center rounded-2xl bg-[#E8EFEA] p-4 dark:bg-[#060E16]">
        <div
          className={`overflow-hidden rounded-2xl border border-[#10231C]/12 bg-[#FAFBF9] shadow-lg transition-all dark:border-white/10 ${
            viewport === 'mobile' ? 'w-[320px]' : 'w-full max-w-3xl'
          }`}
        >
          {/* Mock Header */}
          <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-white px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <BrandMark logoUrl={logoUrl} size="sm" className="!h-7 !w-7 shrink-0" />
              <span className="truncate text-xs font-bold text-[#064E3B]">
                {draft.appName || 'Club Manager'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {viewport === 'desktop' && (
                <div className="flex items-center gap-2.5 text-[10px] font-semibold text-[#47635A]">
                  <span>বৈশিষ্ট্য</span>
                  <span>কীভাবে কাজ করে</span>
                  {showPricing && <span className="text-[#065F46] font-bold">প্যাকেজ</span>}
                  <span>প্রশ্নোত্তর</span>
                </div>
              )}
              <span className="rounded-lg bg-[#059669] px-2.5 py-1 text-[10px] font-bold text-white">
                লগইন
              </span>
            </div>
          </div>

          {/* Optional Update Strip */}
          {draft.landingEnabled && draft.landingUpdateNote?.trim() && (
            <div className="border-b border-[#059669]/15 bg-[#ECFDF5] px-4 py-1.5 text-center text-[10px] font-semibold text-[#065F46]">
              {draft.landingUpdateNote.trim()}
            </div>
          )}

          {draft.landingEnabled ? (
            <div className="space-y-4">
              <div
                className={`p-5 ${
                  viewport === 'mobile' ? 'space-y-4' : 'grid grid-cols-12 items-center gap-5'
                }`}
              >
                <div className={viewport === 'mobile' ? 'space-y-2.5 text-center' : 'col-span-6 space-y-2.5'}>
                  <p className="text-[10px] font-bold tracking-wide text-[#059669]">
                    {heroEyebrow}
                  </p>
                  <h4
                    className={`font-bold leading-snug text-[#10231C] ${
                      viewport === 'mobile' ? 'text-base' : 'text-xl'
                    }`}
                  >
                    {draft.heroTitle || 'আপনার ক্লাব পরিচালনা করুন আরও স্বচ্ছ ও সহজে'}
                  </h4>
                  <p className="text-[11px] leading-relaxed text-[#47635A]">
                    {draft.heroSubtitle ||
                      'সদস্য, চাঁদা, তহবিল, খেলা, উপস্থিতি, নোটিশ ও চ্যাট — প্রতিটি ক্লাবের জন্য আলাদা নিরাপদ কর্মক্ষেত্র।'}
                  </p>
                  <div
                    className={`flex flex-wrap gap-2 pt-1 ${
                      viewport === 'mobile' ? 'justify-center' : ''
                    }`}
                  >
                    <span className="rounded-lg bg-[#064E3B] px-3 py-1.5 text-[10px] font-bold text-white">
                      {heroCtaLabel}
                    </span>
                    <span className="rounded-lg border border-[#10231C]/15 bg-white px-3 py-1.5 text-[10px] font-bold text-[#10231C]">
                      ক্লাবে যোগ দিন
                    </span>
                  </div>
                  <p className="pt-1 text-[9.5px] leading-relaxed text-[#47635A]">
                    {memberFreeNote}
                  </p>
                </div>

                <div className={viewport === 'mobile' ? '' : 'col-span-6'}>
                  <div className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-white shadow-sm">
                    <img
                      src={activeBanner}
                      alt="ল্যান্ডিং হিরো ব্যানার প্রিভিউ"
                      className="aspect-[16/10] w-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {showPricing && (
                <div className="mx-5 rounded-xl border border-[#059669]/20 bg-white px-3.5 py-2.5 text-[10px] text-[#065F46]">
                  <p className="font-bold">প্যাকেজ সেকশন সক্রিয়</p>
                  <p className="mt-0.5 text-[#47635A]">
                    ক্লাব মালিকদের জন্য নির্ধারিত প্যাকেজ দেখানো হবে। ক্লাব সদস্যরা সবসময় সম্পূর্ণ ফ্রি।
                  </p>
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

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 bg-white px-4 py-2.5 text-[9.5px] text-[#47635A]">
            <span>
              © ২০২৬ {draft.appName || 'Club Manager'}
              {draft.supportMobile ? ` · ${toBanglaDigits(draft.supportMobile)}` : ''}
            </span>
            <span className="font-semibold text-[#064E3B]">
              Developed by{' '}
              <span className="font-bold">
                <span className="bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] bg-clip-text font-extrabold text-transparent">
                  X
                </span>
                ADIK
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
