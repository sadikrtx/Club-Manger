import { useState } from 'react';
import { Monitor, Play, Smartphone, Star } from 'lucide-react';
import { toBanglaDigits } from '../../lib/format';
import { BrandMark } from '../BrandMark';
import {
  type AnnouncementBarColor,
  DEFAULT_LANDING_SECTIONS,
  type LandingSectionKey,
  type PlatformSettings,
} from '../../types/platform';
import defaultHeroBanner from '../../assets/images/landing_hero_banner_1798298561847.webp';

interface Props {
  draft: PlatformSettings;
  logoUrl: string | null;
  heroBannerUrl?: string | null;
  highlightedSection?: LandingSectionKey | 'announcement' | null;
}

const ANNOUNCEMENT_TONE: Record<AnnouncementBarColor, string> = {
  emerald: 'border-[#059669]/20 bg-[#ECFDF5] text-[#065F46]',
  amber: 'border-amber-300/60 bg-amber-50 text-amber-900',
  sky: 'border-sky-300/60 bg-sky-50 text-sky-900',
  rose: 'border-rose-300/60 bg-rose-50 text-rose-900',
};

export function LandingLivePreviewPane({
  draft,
  logoUrl,
  heroBannerUrl,
  highlightedSection,
}: Props) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const activeBanner = heroBannerUrl || defaultHeroBanner;
  const sections = { ...DEFAULT_LANDING_SECTIONS, ...(draft.landingSections || {}) };
  const showPricing = Boolean(
    draft.sellModeEnabled && draft.pricingVisible && sections.pricing !== false,
  );
  const heroEyebrow =
    draft.landingHeroEyebrow?.trim() ||
    (draft.sellModeEnabled
      ? 'ক্লাব পরিচালনা করুন সহজে — সদস্যদের জন্য সবসময় ফ্রি'
      : 'এখন সবার জন্য সম্পূর্ণ ফ্রি ও উন্মুক্ত');
  const heroCtaLabel = draft.landingHeroCtaLabel?.trim() || 'শুরু করুন';
  const memberFreeNote =
    draft.landingMemberFreeNote?.trim() ||
    'ক্লাব সদস্যরা সবসময় সম্পূর্ণ ফ্রি — কোনো ক্লাবে যোগ দিতে বা ব্যবহার করতে সদস্যদের কখনো কোনো ফি দিতে হয় না।';

  const bar = draft.announcementBar;
  const todayStr = new Date().toISOString().slice(0, 10);
  const barInWindow = Boolean(
    bar?.enabled &&
      bar.text?.trim() &&
      (!bar.startDate || todayStr >= bar.startDate) &&
      (!bar.endDate || todayStr <= bar.endDate),
  );
  const barColor: AnnouncementBarColor = bar?.color || 'emerald';

  const ringIfActive = (key: LandingSectionKey | 'announcement') =>
    highlightedSection === key
      ? 'ring-2 ring-[#059669] ring-offset-2 ring-offset-[#FAFBF9] rounded-xl transition-all'
      : '';

  return (
    <section className="rounded-2xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_8px_24px_rgba(6,24,18,0.05)] space-y-3 dark:border-white/10 dark:bg-[#0B1722]/90">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#10231C] dark:text-white">লাইভ প্রিভিউ</span>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
              showPricing
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                : 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
            }`}
          >
            {showPricing ? 'প্যাকেজ দৃশ্যমান' : 'ফ্রি মোড'}
          </span>
          <div className="inline-flex rounded-xl bg-[#F4F7F6] p-1 dark:bg-white/[0.06]">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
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
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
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

      <div className="flex justify-center rounded-2xl bg-[#E8EFEA] p-3 dark:bg-[#060E16]">
        <div
          className={`overflow-hidden rounded-2xl border border-[#10231C]/12 bg-[#FAFBF9] shadow-lg transition-all dark:border-white/10 ${
            viewport === 'mobile' ? 'w-[300px]' : 'w-full'
          }`}
        >
          {/* Mock Header */}
          <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-white px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark logoUrl={logoUrl} size="sm" className="!h-6 !w-6 shrink-0" />
              <span className="truncate text-[11px] font-bold text-[#064E3B]">
                {draft.appName || 'Club Manager'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {viewport === 'desktop' && (
                <div className="hidden items-center gap-2 text-[9.5px] font-semibold text-[#47635A] sm:flex">
                  {sections.features && <span>সুবিধাসমূহ</span>}
                  {sections.howItWorks && <span>কীভাবে চলে</span>}
                  {showPricing && <span className="font-bold text-[#065F46]">প্যাকেজ</span>}
                  {sections.faq && <span>প্রশ্নোত্তর</span>}
                </div>
              )}
              <span className="rounded-lg bg-[#059669] px-2 py-1 text-[9.5px] font-bold text-white">
                {heroCtaLabel}
              </span>
            </div>
          </div>

          {/* Announcement Bar */}
          {draft.landingEnabled && (barInWindow || draft.landingUpdateNote?.trim()) && (
            <div
              className={`border-b px-3 py-1.5 text-center text-[10px] font-semibold ${ANNOUNCEMENT_TONE[barColor]} ${ringIfActive(
                'announcement',
              )}`}
            >
              {barInWindow ? bar?.text?.trim() : draft.landingUpdateNote?.trim()}
            </div>
          )}

          {draft.landingEnabled ? (
            <div className="space-y-3 p-3.5">
              {/* Hero */}
              {sections.hero && (
                <div
                  className={`p-2 ${ringIfActive('hero')} ${
                    viewport === 'mobile' ? 'space-y-3' : 'grid grid-cols-12 items-center gap-3'
                  }`}
                >
                  <div
                    className={
                      viewport === 'mobile' ? 'space-y-1.5 text-center' : 'col-span-6 space-y-1.5'
                    }
                  >
                    <p className="text-[9.5px] font-bold text-[#059669]">{heroEyebrow}</p>
                    <h4
                      className={`font-bold leading-snug text-[#10231C] ${
                        viewport === 'mobile' ? 'text-sm' : 'text-base'
                      }`}
                    >
                      {draft.heroTitle || 'আপনার ক্লাব পরিচালনা করুন আরও স্বচ্ছ ও সহজে'}
                    </h4>
                    <p className="line-clamp-2 text-[10px] leading-relaxed text-[#47635A]">
                      {draft.heroSubtitle}
                    </p>
                    <div
                      className={`flex flex-wrap gap-1.5 pt-1 ${
                        viewport === 'mobile' ? 'justify-center' : ''
                      }`}
                    >
                      <span className="rounded-lg bg-[#059669] px-2.5 py-1 text-[9.5px] font-bold text-white">
                        নিজের ক্লাব খুলুন
                      </span>
                      {draft.demoEnabled !== false && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[#10231C]/15 bg-white px-2.5 py-1 text-[9.5px] font-bold text-[#10231C]">
                          <Play className="h-2.5 w-2.5 text-[#059669]" /> ডেমো দেখুন
                        </span>
                      )}
                    </div>
                  </div>
                  <div className={viewport === 'mobile' ? '' : 'col-span-6'}>
                    <div className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-white shadow-xs">
                      <img
                        src={activeBanner}
                        alt="হিরো ব্যানার প্রিভিউ"
                        className="aspect-[16/10] w-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Features */}
              {sections.features && (
                <div
                  className={`rounded-xl border border-[#10231C]/8 bg-white p-2.5 ${ringIfActive(
                    'features',
                  )}`}
                >
                  <p className="text-[10px] font-bold text-[#10231C]">
                    {draft.landingAboutTitle || 'একটি ক্লাব চালাতে যা যা লাগে'}
                  </p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[9px] text-[#47635A]">
                    <div className="rounded-lg bg-[#F6FAF8] px-2 py-1.5 font-semibold">সদস্য ও QR</div>
                    <div className="rounded-lg bg-[#F6FAF8] px-2 py-1.5 font-semibold">চাঁদা ও হিসাব</div>
                    <div className="rounded-lg bg-[#F6FAF8] px-2 py-1.5 font-semibold">খেলা ও নোটিশ</div>
                  </div>
                </div>
              )}

              {/* How It Works */}
              {sections.howItWorks && (
                <div
                  className={`rounded-xl border border-[#10231C]/8 bg-white p-2.5 ${ringIfActive(
                    'howItWorks',
                  )}`}
                >
                  <p className="text-[10px] font-bold text-[#10231C]">তিন ধাপেই ক্লাব চালু</p>
                  <div className="mt-1.5 flex items-center justify-between gap-1 text-[9px] text-[#47635A]">
                    <span className="rounded-md bg-[#ECFDF5] px-2 py-1 font-bold text-[#065F46]">
                      ১. ক্লাব তৈরি
                    </span>
                    <span className="rounded-md bg-[#ECFDF5] px-2 py-1 font-bold text-[#065F46]">
                      ২. সদস্য যোগ
                    </span>
                    <span className="rounded-md bg-[#ECFDF5] px-2 py-1 font-bold text-[#065F46]">
                      ৩. পরিচালনা
                    </span>
                  </div>
                </div>
              )}

              {/* Demo CTA */}
              {sections.demoCta && draft.demoEnabled !== false && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl bg-[#064E3B] px-3 py-2 text-white ${ringIfActive(
                    'demoCta',
                  )}`}
                >
                  <span className="text-[10px] font-bold">আগে দেখে নিন, তারপর খুলুন</span>
                  <span className="rounded-lg bg-white px-2 py-1 text-[9px] font-bold text-[#064E3B]">
                    ডেমো দেখুন
                  </span>
                </div>
              )}

              {/* Pricing */}
              {showPricing && (
                <div
                  className={`rounded-xl border border-[#059669]/25 bg-white px-3 py-2 text-[10px] text-[#065F46] ${ringIfActive(
                    'pricing',
                  )}`}
                >
                  <p className="font-bold">ক্লাব প্যাকেজসমূহ দৃশ্যমান</p>
                  <p className="mt-0.5 text-[9px] text-[#47635A]">{memberFreeNote}</p>
                </div>
              )}

              {/* Testimonials */}
              {sections.testimonials && (
                <div
                  className={`rounded-xl border border-[#10231C]/8 bg-white p-2.5 ${ringIfActive(
                    'testimonials',
                  )}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-[#10231C]">ক্লাবগুলোর বাস্তব অভিজ্ঞতা</span>
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-600">
                      <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-500" /> অনুমোদিত রিভিউ
                    </span>
                  </div>
                </div>
              )}

              {/* FAQ */}
              {sections.faq && (
                <div
                  className={`rounded-xl border border-[#10231C]/8 bg-white p-2.5 ${ringIfActive(
                    'faq',
                  )}`}
                >
                  <p className="text-[10px] font-bold text-[#10231C]">সাধারণ প্রশ্নোত্তর</p>
                </div>
              )}
            </div>
          ) : (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-bold text-[#064E3B]">
                {draft.landingOffTitle || 'শীঘ্রই আসছে নতুন রূপে'}
              </p>
              <p className="mx-auto mt-1.5 max-w-xs text-[11px] leading-relaxed text-[#47635A]">
                {draft.landingOffMessage}
              </p>
              <span className="mt-3 inline-flex rounded-xl bg-[#059669] px-3 py-1.5 text-[10px] font-bold text-white">
                ক্লাব লগইন চালু আছে
              </span>
            </div>
          )}

          {/* Footer */}
          {sections.footer && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 bg-[#042F24] px-3.5 py-2 text-[9px] text-emerald-100/80 ${ringIfActive(
                'footer',
              )}`}
            >
              <span>
                © ২০২৬ {draft.appName || 'Club Manager'}
                {draft.supportMobile ? ` · ${toBanglaDigits(draft.supportMobile)}` : ''}
              </span>
              <span className="font-semibold text-white">
                Developed by <strong className="text-emerald-300">XADIK</strong>
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
