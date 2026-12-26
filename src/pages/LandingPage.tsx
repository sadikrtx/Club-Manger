import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Check,
  ChevronDown,
  HeartHandshake,
  Images,
  Lock,
  Megaphone,
  MessageCircle,
  Phone,
  QrCode,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { BrandMark } from '../components/BrandMark';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import { formatMemberLimitBn, getPlanNameBn, toBanglaDigits } from '../lib/format';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';
import type { PlatformCmsItem } from '../types/features2';
import defaultHeroBanner from '../assets/images/landing_hero_banner_1798298561847.jpg';
import workspaceEditorialImg from '../assets/images/landing_workspace_editorial_1798298561997.jpg';
import clubMeetingImg from '../assets/images/club_hero_community_1798129671060.jpg';
import sportsMatchImg from '../assets/images/club_sports_match_1798129674118.jpg';
import socialServiceImg from '../assets/images/club_social_service_1798129671555.jpg';

const FEATURE_PILLARS = [
  {
    index: '০১',
    icon: Users,
    title: 'সদস্য ও কমিটি ব্যবস্থাপনা',
    desc: 'সদস্য তালিকা, অনলাইন আবেদন ফর্ম, পদবি অনুযায়ী আলাদা ড্যাশবোর্ড এবং মেয়াদোত্তীর্ণ হয় এমন অস্থায়ী পাসওয়ার্ডসহ নিরাপদ আমন্ত্রণ ব্যবস্থা।',
    highlights: ['পদবিভিত্তিক অনুমতি', 'অনলাইন আবেদন ও অনুমোদন', 'নিজস্ব সদস্য নম্বর'],
    wide: true,
  },
  {
    index: '০২',
    icon: Wallet,
    title: 'স্বচ্ছ চাঁদা ও তহবিল হিসাব',
    desc: 'মাসিক চাঁদা, বকেয়া তালিকা, একাধিক তহবিল ও অনুমোদন-প্রক্রিয়াসহ প্রতিটি আয়-ব্যয়ের নির্ভুল রেকর্ড এবং CSV রিপোর্ট।',
    highlights: ['মাসিক ও বার্ষিক হিসাব', 'ব্যয় অনুমোদন প্রবাহ'],
    wide: false,
  },
  {
    index: '০৩',
    icon: Megaphone,
    title: 'নোটিশ, সভা ও উপস্থিতি',
    desc: 'জরুরি বিজ্ঞপ্তি, সভার আলোচ্যসূচি, উপস্থিতি-অনুপস্থিতির হিসাব এবং গৃহীত সিদ্ধান্তগুলো স্থায়ীভাবে সংরক্ষণ করুন।',
    highlights: ['সভার কার্যবিবরণী', 'পড়ার রসিদ'],
    wide: false,
  },
  {
    index: '০৪',
    icon: QrCode,
    title: 'ডিজিটাল QR কার্ড ও যাচাই',
    desc: 'প্রতিটি সক্রিয় সদস্যের জন্য স্ক্যানযোগ্য QR পরিচয়পত্র। পাবলিক যাচাই লিংকের মাধ্যমে যে কেউ মুহূর্তে পরিচয় নিশ্চিত করতে পারেন।',
    highlights: ['তাৎক্ষণিক QR স্ক্যান', 'নিরাপদ যাচাই লিংক'],
    wide: false,
  },
  {
    index: '০৫',
    icon: Trophy,
    title: 'খেলাধুলা ও টুর্নামেন্ট',
    desc: 'দল গঠন, ম্যাচ সূচি, লাইভ ফলাফল, পয়েন্ট টেবিল, নকআউট ব্র্যাকেট এবং ক্লাবের খেলার সরঞ্জামের পূর্ণাঙ্গ হিসাব।',
    highlights: ['লীগ ও নকআউট', 'পয়েন্ট টেবিল ও সরঞ্জাম'],
    wide: false,
  },
  {
    index: '০৬',
    icon: HeartHandshake,
    title: 'সামাজিক কাজ ও রক্তদান',
    desc: 'রক্তের গ্রুপভিত্তিক রক্তদাতা ডিরেক্টরি, মানবিক সাহায্যের কেস, অনুদান সংগ্রহ এবং সামাজিক কার্যক্রমের বার্ষিক প্রতিবেদন।',
    highlights: ['রক্তদাতা খোঁজা', 'সাহায্যের কেস ট্র্যাকিং'],
    wide: false,
  },
  {
    index: '০৭',
    icon: Images,
    title: 'গ্যালারি, ইতিহাস ও পুরস্কার',
    desc: 'ইভেন্ট ও টুর্নামেন্টের অ্যালবাম, ক্লাবের স্মরণীয় ইতিহাস, সম্মাননা ও প্রাক্তন সদস্যদের তথ্য এক জায়গায় গুছিয়ে রাখুন।',
    highlights: ['অ্যালবাম ও ক্যাপশন', 'ইতিহাস ও প্রাক্তন সদস্য'],
    wide: false,
  },
  {
    index: '০৮',
    icon: MessageCircle,
    title: 'আলাদা চ্যাট রুম ও নিজস্ব পাবলিক পেজ',
    desc: 'সাধারণ সদস্য ও কমিটির জন্য আলাদা গোপনীয় চ্যাট রুম এবং প্রতিটি ক্লাবের নিজস্ব পরিচিতি, কমিটি তালিকা ও আবেদন লিংকসহ আলাদা পাবলিক পেজ।',
    highlights: ['অন্য ক্লাব থেকে সম্পূর্ণ আলাদা', 'নিজস্ব লিংক ও QR পোস্টার', 'তাৎক্ষণিক ক্লাব সার্চ'],
    wide: true,
  },
];

const CLUB_TYPES = [
  {
    title: 'ছাত্র ও তরুণ সংগঠন',
    desc: 'ব্যাচ, শিক্ষা কার্যক্রম, সেমিনার, চাঁদা ও কমিটির কার্যবিবরণী সাজিয়ে রাখুন।',
  },
  {
    title: 'ক্রীড়া ক্লাব ও একাডেমি',
    desc: 'দল, ম্যাচ, টুর্নামেন্ট, পয়েন্ট টেবিল ও খেলার সরঞ্জামের হিসাব রাখুন সহজে।',
  },
  {
    title: 'সামাজিক ও মানবিক সংস্থা',
    desc: 'রক্তদান নেটওয়ার্ক, ত্রাণ, অনুদান সংগ্রহ ও সাহায্যের স্বচ্ছ বিবরণী প্রকাশ করুন।',
  },
  {
    title: 'এলাকার যুব ও কল্যাণ ক্লাব',
    desc: 'সদস্যদের উপস্থিতি, মাসিক হিসাব, নোটিশ ও পাবলিক পেজ এক পোর্টালে পরিচালনা করুন।',
  },
];

const HOW_IT_WORKS = [
  {
    step: '০১',
    title: 'নিজের ক্লাব তৈরি করুন',
    desc: 'ক্লাবের বাংলা ও ইংরেজি নাম, জেলা ও ধরন দিয়ে কয়েক মিনিটেই আপনার আলাদা ক্লাব পোর্টাল চালু করুন।',
  },
  {
    step: '০২',
    title: 'সদস্য ও কমিটি যুক্ত করুন',
    desc: 'নিজস্ব আবেদন লিংক ও QR পোস্টার শেয়ার করুন অথবা সরাসরি সদস্য যোগ করে পদবি অনুযায়ী দায়িত্ব দিন।',
  },
  {
    step: '০৩',
    title: 'দৈনন্দিন কার্যক্রম পরিচালনা করুন',
    desc: 'মাসিক চাঁদা, তহবিল, সভা, খেলাধুলা, সামাজিক কাজ ও চ্যাট এক জায়গায় স্বচ্ছভাবে চালিয়ে যান।',
  },
];

const ROLE_SUMMARIES = [
  { role: 'সভাপতি', scope: 'ক্লাবের পূর্ণ নিয়ন্ত্রণ, কমিটি নিয়োগ, আমন্ত্রণ, সেটিংস ও অনুমোদন।' },
  { role: 'সাধারণ সম্পাদক', scope: 'সদস্য পরিচালনা, নোটিশ, সভা, কার্যবিবরণী ও দৈনন্দিন সমন্বয়।' },
  { role: 'কোষাধ্যক্ষ', scope: 'চাঁদা আদায়, বকেয়া তালিকা, আয়-ব্যয় হিসাব ও আর্থিক রিপোর্ট।' },
  { role: 'ক্রীড়া ও সমাজকল্যাণ', scope: 'ম্যাচ, টুর্নামেন্ট, রক্তদাতা, সাহায্যের কেস ও সামাজিক কার্যক্রম।' },
  { role: 'সাধারণ সদস্য', scope: 'নিজের প্রোফাইল, QR কার্ড, নোটিশ, চ্যাট ও স্বচ্ছ সারাংশ দেখা।' },
];

interface LandingPageProps {
  initialSection?: 'pricing';
}

export function LandingPage({ initialSection }: LandingPageProps) {
  const { platformSettings, platformLogoUrl, platformHeroBannerUrl, plans } = usePlatform();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [cmsItems, setCmsItems] = useState<PlatformCmsItem[]>([]);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [workspaceImgFailed, setWorkspaceImgFailed] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const sellModeEnabled = Boolean(platformSettings.sellModeEnabled);
  const showPricing = Boolean(sellModeEnabled && platformSettings.pricingVisible);

  const appName = platformSettings.appName || DEFAULT_PLATFORM_SETTINGS.appName;
  const heroBannerSrc = platformHeroBannerUrl || defaultHeroBanner;
  const eyebrowText =
    (platformSettings.landingHeroEyebrow || '').trim() ||
    (sellModeEnabled
      ? 'বাংলাদেশের ক্লাব ও সংগঠনের ডিজিটাল পোর্টাল'
      : DEFAULT_PLATFORM_SETTINGS.landingHeroEyebrow);
  const heroCtaLabel =
    (platformSettings.landingHeroCtaLabel || '').trim() ||
    (sellModeEnabled ? 'ক্লাব চালু করুন' : DEFAULT_PLATFORM_SETTINGS.landingHeroCtaLabel);
  const memberFreeNote =
    (platformSettings.landingMemberFreeNote || '').trim() ||
    DEFAULT_PLATFORM_SETTINGS.landingMemberFreeNote;
  const aboutTitle =
    (platformSettings.landingAboutTitle || '').trim() ||
    DEFAULT_PLATFORM_SETTINGS.landingAboutTitle;
  const aboutBody =
    (platformSettings.landingAboutBody || '').trim() ||
    DEFAULT_PLATFORM_SETTINGS.landingAboutBody;

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroBannerSrc]);

  useEffect(() => {
    let active = true;
    void getDocs(
      query(collection(db, 'platformCmsItems'), where('active', '==', true), limit(50)),
    )
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => d.data() as PlatformCmsItem);
        list.sort((a, b) => (a.order || 0) - (b.order || 0));
        setCmsItems(list);
      })
      .catch(() => {
        /* graceful fallback to default FAQs */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (initialSection === 'pricing' && showPricing) {
      const el = document.getElementById('pricing');
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth' }));
      }
    }
  }, [initialSection, showPricing]);

  const activePlans = plans.filter((p) => p.isActive);

  // If landing page is temporarily switched OFF from Super Admin
  if (platformSettings.landingEnabled === false) {
    return (
      <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center bg-[#F4F7F6] px-4 py-10 dark:bg-[#071410]">
        <div className="mx-auto w-full max-w-lg rounded-3xl border border-[#10231C]/10 bg-white p-6 text-center shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#0D1E18]">
          <div className="mx-auto flex w-fit items-center justify-center">
            <BrandMark logoUrl={platformLogoUrl} size="lg" alt={`${appName} লোগো`} />
          </div>
          <h1 className="mt-5 text-2xl font-bold leading-snug text-[#10231C] sm:text-3xl dark:text-[#ECFDF5]">
            {platformSettings.landingOffTitle || 'শীঘ্রই আসছে নতুন রূপে'}
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
            {platformSettings.landingOffMessage ||
              'পাবলিক পেজটি সাময়িকভাবে বন্ধ আছে। নিবন্ধিত ক্লাবের সদস্য ও কমিটির লগইন সম্পূর্ণ চালু রয়েছে।'}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <Link
              to="/join"
              className="tap-scale flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-semibold text-white hover:bg-[#065F46]"
            >
              <span>ক্লাবে যোগ দিন</span>
            </Link>
            <Link
              to="/login"
              className="tap-scale flex min-h-[46px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              সদস্য লগইন
            </Link>
            <Link
              to="/committee-login"
              className="tap-scale flex min-h-[46px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              কমিটি লগইন
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[#10231C]/8 pt-4 text-xs text-[#47635A] dark:border-white/10 dark:text-emerald-100/65">
            <Link to="/verify" className="hover:text-[#059669]">
              সদস্য কার্ড যাচাই
            </Link>
            <span aria-hidden="true">·</span>
            <a
              href="https://xadik-bd.web.app"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#47635A] transition-colors hover:text-[#059669] dark:text-emerald-100/75"
            >
              Developed by{' '}
              <span className="font-bold">
                <span className="bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] bg-clip-text font-extrabold text-transparent">
                  X
                </span>
                ADIK
              </span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // If user opens /pricing directly while sell mode / pricing is OFF
  if (initialSection === 'pricing' && !showPricing) {
    return (
      <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center bg-[#F4F7F6] px-4 py-10 dark:bg-[#071410]">
        <div className="mx-auto w-full max-w-lg rounded-3xl border border-[#10231C]/10 bg-white p-7 text-center shadow-sm dark:border-white/10 dark:bg-[#0D1E18]">
          <div className="mx-auto w-fit">
            <BrandMark logoUrl={platformLogoUrl} size="md" alt={`${appName} লোগো`} />
          </div>
          <p className="mt-4 text-xs font-semibold text-[#059669] dark:text-emerald-400">
            বর্তমানে সম্পূর্ণ ফ্রি ও উন্মুক্ত
          </p>
          <h1 className="mt-2 text-2xl font-bold text-[#10231C] dark:text-[#ECFDF5]">
            এখন কোনো পেমেন্ট বা প্যাকেজ লাগছে না
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
            {memberFreeNote} এখন যেকোনো ক্লাব মালিক বিনামূল্যে নিজের ক্লাব পোর্টাল খুলতে এবং সদস্য যুক্ত করতে পারবেন।
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46]"
            >
              <span>নতুন ক্লাব খুলুন</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/"
              className="tap-scale inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              হোম পেজে ফিরুন
            </Link>
          </div>
          <p className="mt-6 text-xs text-[#47635A] dark:text-emerald-100/60">
            © ২০২৬ {appName} ·{' '}
            <a
              href="https://xadik-bd.web.app"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium hover:text-[#059669]"
            >
              Developed by{' '}
              <span className="font-bold text-[#065F46] dark:text-emerald-400">
                <span className="bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] bg-clip-text font-extrabold text-transparent">
                  X
                </span>
                ADIK
              </span>
            </a>
          </p>
        </div>
      </div>
    );
  }

  const cmsFaqs = cmsItems.filter((i) => i.kind === 'faq');
  const displayFaqs =
    cmsFaqs.length > 0
      ? cmsFaqs.map((f) => ({ q: f.title, a: f.body }))
      : [
          {
            q: 'এখন কি ক্লাব খোলা ও ব্যবহার করা সম্পূর্ণ ফ্রি?',
            a: 'হ্যাঁ। এখন এই প্ল্যাটফর্ম সবার জন্য সম্পূর্ণ ফ্রি ও উন্মুক্ত — কোনো কার্ড বা অগ্রিম পেমেন্ট ছাড়াই আপনি নিজের ক্লাব খুলে ব্যবহার করতে পারবেন।',
          },
          {
            q: 'ভবিষ্যতে পেইড প্যাকেজ চালু হলে কি সদস্যদের টাকা দিতে হবে?',
            a: 'কখনোই না। ক্লাব সদস্যরা সবসময় সম্পূর্ণ ফ্রি-তেই ক্লাবে যোগ দিতে, নোটিশ দেখতে, চ্যাট করতে ও QR কার্ড ব্যবহার করতে পারবেন।',
          },
          {
            q: 'একটি ক্লাবের তথ্য কি অন্য ক্লাব দেখতে পারবে?',
            a: 'না। প্রতিটি ক্লাবের সদস্য তালিকা, তহবিল হিসাব, নোটিশ, চ্যাট, সার্চ ও পাবলিক পেজ সম্পূর্ণ আলাদাভাবে সংরক্ষিত থাকে।',
          },
          {
            q: 'কমিটি ও সাধারণ সদস্যের লগইন কি আলাদা?',
            a: 'হ্যাঁ। সাধারণ সদস্যরা সদস্য লগইন এবং সভাপতি ও কমিটির দায়িত্বপ্রাপ্তরা আলাদা কমিটি লগইন ব্যবহার করেন। প্রত্যেক পদবির অনুমতি আলাদাভাবে নির্ধারিত।',
          },
          {
            q: 'নতুন সদস্য বা কমিটির জন্য কি আলাদা অ্যাকাউন্ট বানিয়ে দেওয়া যায়?',
            a: 'হ্যাঁ। ক্লাব সভাপতি আমন্ত্রণ লিংক/কোড পাঠাতে পারেন অথবা মেয়াদোত্তীর্ণ হয় এমন অস্থায়ী পাসওয়ার্ডসহ অ্যাকাউন্ট তৈরি করে দিতে পারেন; প্রথম লগইনেই নতুন পাসওয়ার্ড সেট করতে হবে।',
          },
          {
            q: 'মোবাইল ও কম্পিউটার — দুটিতেই কি ব্যবহার করা যাবে?',
            a: 'হ্যাঁ। সম্পূর্ণ বাংলা ইন্টারফেসটি মোবাইল (৩৬০px থেকে শুরু করে), ট্যাবলেট ও ডেস্কটপ কম্পিউটারে সমানভাবে সুন্দর ও দ্রুত কাজ করে।',
          },
        ];

  const testimonials = cmsItems.filter((i) => i.kind === 'testimonial');

  return (
    <div className="relative z-10 min-h-dvh overflow-x-clip bg-[#F4F7F6] pb-24 text-[#10231C] sm:pb-12 dark:bg-[#071410] dark:text-[#ECFDF5]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#10231C]/8 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#071410]/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
          {/* Zone 1: Brand mark + single-line name */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:rounded-lg"
          >
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-9 !w-9" alt={`${appName} লোগো`} />
            <span className="text-[17px] font-bold tracking-tight text-[#10231C] dark:text-white">
              {appName}
            </span>
          </Link>

          {/* Zone 2: 4 concise single-line nav links (+ pricing only when sellMode + pricingVisible) */}
          <nav
            aria-label="প্রধান মেনু"
            className="hidden items-center gap-7 text-sm font-medium text-[#47635A] md:flex dark:text-emerald-100/75"
          >
            <a
              href="#features"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#065F46] dark:hover:text-white"
            >
              সুবিধাসমূহ
            </a>
            <a
              href="#club-types"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#065F46] dark:hover:text-white"
            >
              ক্লাবের ধরন
            </a>
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#065F46] dark:hover:text-white"
            >
              কীভাবে চলে
            </a>
            {showPricing && (
              <a
                href="#pricing"
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#065F46] dark:hover:text-white"
              >
                প্যাকেজ
              </a>
            )}
            <a
              href="#faq"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#065F46] dark:hover:text-white"
            >
              প্রশ্নোত্তর
            </a>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex shrink-0 items-center">
            <Link
              to="/login"
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-[#10231C]/12 bg-white px-5 text-sm font-semibold text-[#10231C] transition-colors hover:border-[#059669]/40 hover:bg-[#ECFDF5] hover:text-[#065F46] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-500/15"
            >
              লগইন
            </Link>
          </div>
        </div>
      </header>

      {/* Optional admin maintenance or landing update note */}
      {(platformSettings.maintenanceMode || (platformSettings.landingUpdateNote || '').trim()) && (
        <div className="border-b border-[#10231C]/8 bg-[#ECFDF5]/90 px-4 py-2.5 text-center text-xs font-medium text-[#065F46] sm:text-sm dark:border-white/10 dark:bg-emerald-950/60 dark:text-emerald-200">
          {platformSettings.maintenanceMode
            ? platformSettings.maintenanceMessage
            : platformSettings.landingUpdateNote}
        </div>
      )}

      {/* HERO SECTION: Owner-Approved Logo + Banner, Balanced Two-Column Showcase */}
      <section className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-12 lg:px-10 lg:py-16">
        <div className="flex flex-col justify-center lg:col-span-5">
          <p className="text-xs font-semibold tracking-wide text-[#059669] sm:text-sm dark:text-emerald-400">
            {eyebrowText}
          </p>

          <h1 className="mt-3 text-[clamp(2rem,4vw,3.15rem)] font-bold leading-[1.18] tracking-tight text-[#10231C] [text-wrap:balance] dark:text-white">
            {platformSettings.heroTitle}
          </h1>

          <p className="mt-4 max-w-xl text-[15px] leading-[1.7] text-[#47635A] sm:text-base dark:text-emerald-100/80">
            {platformSettings.heroSubtitle}
          </p>

          {/* Single Dominant Primary Action + Quiet Secondary Link */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#059669] px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#065F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2"
            >
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{heroCtaLabel}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              to="/join"
              className="tap-scale inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] transition-colors hover:border-[#059669]/35 hover:bg-[#ECFDF5] hover:text-[#065F46] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              <Users className="h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
              <span>ক্লাবে যোগ দিন</span>
            </Link>
          </div>

          {/* Permanent Member-Free Assurance (unboxed quiet metadata line) */}
          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-[#47635A] sm:text-[13px] dark:text-emerald-100/70">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <span>{memberFreeNote}</span>
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#10231C]/8 pt-4 text-xs text-[#47635A] dark:border-white/10 dark:text-emerald-100/65">
            <span>বাংলা ইন্টারফেস</span>
            <span aria-hidden="true">·</span>
            <span>মোবাইল ও ডেস্কটপ</span>
            <span aria-hidden="true">·</span>
            <span>প্রতিটি ক্লাবের আলাদা ডেটা</span>
            {showPricing && (
              <>
                <span aria-hidden="true">·</span>
                <a href="#pricing" className="font-semibold text-[#065F46] hover:underline dark:text-emerald-400">
                  প্যাকেজ দেখুন
                </a>
              </>
            )}
          </div>
        </div>

        {/* Hero Visual Banner (Owner-approved uploaded banner OR curated generated photography) */}
        <div className="mt-8 lg:col-span-7 lg:mt-0">
          <div className="relative h-full min-h-[240px] overflow-hidden rounded-[24px] border border-[#10231C]/10 bg-[#064E3B] shadow-[0_24px_60px_-24px_rgba(6,78,59,0.28)] sm:min-h-[340px] dark:border-white/12">
            {!heroImgFailed ? (
              <img
                src={heroBannerSrc}
                alt="আধুনিক ক্লাব ও সংগঠনের সদস্যদের সমন্বয় সভা"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover object-center lg:h-full"
              />
            ) : (
              <div className="flex h-full min-h-[260px] w-full flex-col items-center justify-center bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#022C22] p-8 text-center text-white">
                <BrandMark logoUrl={platformLogoUrl} size="lg" alt={`${appName} লোগো`} />
                <p className="mt-4 text-lg font-bold">{appName}</p>
                <p className="mt-1 max-w-sm text-sm text-emerald-100/85">
                  ক্লাব পরিচালনা, হিসাব, খেলাধুলা ও সামাজিক কাজের একক ডিজিটাল পোর্টাল
                </p>
              </div>
            )}

            {/* Measured contrast scrim for caption legibility */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-5 pb-5 pt-20 sm:px-7 sm:pb-6"
              aria-hidden="true"
            />
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 px-5 pb-5 text-white sm:flex-row sm:items-end sm:justify-between sm:px-7 sm:pb-6">
              <div className="min-w-0">
                <p className="text-xs font-medium text-emerald-200">
                  {sellModeEnabled ? 'মাল্টি-ক্লাব ডিজিটাল পোর্টাল' : 'বিনামূল্যে উন্মুক্ত প্ল্যাটফর্ম'}
                </p>
                <p className="mt-0.5 text-base font-bold leading-snug sm:text-lg">
                  প্রতিটি ক্লাবের নিজস্ব নাম, লোগো, সদস্য ও হিসাব
                </p>
              </div>
              <div className="hidden shrink-0 items-center gap-2 text-xs text-white/90 sm:flex">
                <Lock className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span>সম্পূর্ণ আলাদা ডেটা</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT & ISOLATION STORY */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="grid grid-cols-1 items-stretch gap-8 rounded-[28px] border border-[#10231C]/8 bg-white p-6 sm:p-8 lg:grid-cols-12 lg:gap-12 lg:p-10 dark:border-white/10 dark:bg-[#0D1E18]">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-wide text-[#059669] dark:text-emerald-400">
              কেন {appName}
            </p>
            <h2 className="mt-2.5 text-2xl font-bold leading-snug text-[#10231C] [text-wrap:balance] sm:text-3xl dark:text-white">
              {aboutTitle}
            </h2>
            <p className="mt-4 text-[15px] leading-[1.75] text-[#47635A] dark:text-emerald-100/80">
              {aboutBody}
            </p>

            <ul className="mt-6 grid grid-cols-1 gap-3 border-t border-[#10231C]/8 pt-6 text-sm text-[#10231C] sm:grid-cols-2 dark:border-white/10 dark:text-emerald-50">
              {[
                'একটি ক্লাবের তথ্য অন্য ক্লাবে কখনোই দেখায় না',
                'ক্লাব সদস্যদের জন্য সবসময় সম্পূর্ণ ফ্রি প্রবেশ',
                'সভাপতি থেকে সদস্য — সবার জন্য আলাদা অনুমতি',
                'হিসাব, নোটিশ ও কার্ড যাচাই এক পোর্টালে',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
                  <span className="leading-snug">{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[240px] overflow-hidden rounded-2xl border border-[#10231C]/8 bg-[#ECFDF5] dark:border-white/10 dark:bg-emerald-950/30">
              {!workspaceImgFailed ? (
                <img
                  src={workspaceEditorialImg}
                  alt="গুছিয়ে রাখা ক্লাব পরিচালনার খাতা, মোবাইল ও ট্যাবলেট"
                  referrerPolicy="no-referrer"
                  onError={() => setWorkspaceImgFailed(true)}
                  className="aspect-[4/3] h-full w-full object-cover object-center lg:aspect-auto"
                />
              ) : (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center p-6 text-center text-[#065F46] dark:text-emerald-200">
                  <CalendarCheck className="h-10 w-10" />
                  <p className="mt-3 text-sm font-semibold">খাতাপত্র থেকে পরিচ্ছন্ন ডিজিটাল হিসাব</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* DETAILED FEATURES: Asymmetric Bento Grid (All 8 Real Modules) */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wide text-[#059669] dark:text-emerald-400">
            সম্পূর্ণ সুবিধাসমূহ
          </p>
          <h2 className="mt-2 text-2xl font-bold leading-snug text-[#10231C] [text-wrap:balance] sm:text-3xl lg:text-4xl dark:text-white">
            একটি ক্লাব চালানোর প্রতিটি কাজ, গুছানো ও স্বচ্ছভাবে
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#47635A] sm:text-base dark:text-emerald-100/75">
            আলাদা আলাদা খাতা, স্প্রেডশিট বা মেসেঞ্জার গ্রুপে ছড়িয়ে থাকার বদলে ক্লাবের সব কার্যক্রম পরিচালনা করুন এক নির্ভরযোগ্য জায়গায়।
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.index}
                className={`flex flex-col justify-between rounded-2xl border border-[#10231C]/8 bg-white p-6 transition-colors hover:border-[#059669]/30 dark:border-white/10 dark:bg-[#0D1E18] dark:hover:border-emerald-400/30 ${
                  item.wide ? 'lg:col-span-2' : 'lg:col-span-1'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tabular-nums text-[#059669] dark:text-emerald-400">
                      {item.index}.
                    </span>
                    <Icon
                      className="h-5 w-5 text-[#47635A] dark:text-emerald-300/80"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-4 text-lg font-bold leading-snug text-[#10231C] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-[1.7] text-[#47635A] dark:text-emerald-100/75">
                    {item.desc}
                  </p>
                </div>

                <p className="mt-5 border-t border-[#10231C]/8 pt-3.5 text-xs text-[#47635A] dark:border-white/10 dark:text-emerald-100/65">
                  {item.highlights.join(' · ')}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* REAL CLUB LIFE PHOTO STRIP */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              src: clubMeetingImg,
              alt: 'ক্লাবের সদস্যদের সভা ও পরিকল্পনা আলোচনা',
              title: 'সভা ও সম্মিলিত সিদ্ধান্ত',
              sub: 'উপস্থিতি, আলোচ্যসূচি ও কার্যবিবরণী',
            },
            {
              src: sportsMatchImg,
              alt: 'স্থানীয় মাঠে ক্লাবের খেলাধুলা ও টুর্নামেন্ট',
              title: 'খেলাধুলা ও টুর্নামেন্ট',
              sub: 'দল, ম্যাচ সূচি ও পয়েন্ট টেবিল',
            },
            {
              src: socialServiceImg,
              alt: 'স্বেচ্ছাসেবকদের সামাজিক ও শিক্ষামূলক কার্যক্রম',
              title: 'সামাজিক কাজ ও রক্তদান',
              sub: 'রক্তদাতা ডিরেক্টরি ও মানবিক সহায়তা',
            },
          ].map((photo) => (
            <figure
              key={photo.title}
              className="overflow-hidden rounded-2xl border border-[#10231C]/8 bg-white dark:border-white/10 dark:bg-[#0D1E18]"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#ECFDF5] dark:bg-emerald-950/30">
                <img
                  src={photo.src}
                  alt={photo.alt}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-300 hover:scale-[1.03]"
                />
              </div>
              <figcaption className="flex items-center justify-between gap-2 px-4 py-3.5 text-sm">
                <span className="font-semibold text-[#10231C] dark:text-white">{photo.title}</span>
                <span className="truncate text-xs text-[#47635A] dark:text-emerald-100/65">{photo.sub}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* WHO IT IS FOR (#club-types) */}
      <section id="club-types" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="max-w-xl">
          <p className="text-xs font-semibold tracking-wide text-[#059669] dark:text-emerald-400">
            সবার জন্য উপযোগী
          </p>
          <h2 className="mt-2 text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
            যেকোনো ক্লাব বা সংগঠনের জন্য মানানসই
          </h2>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CLUB_TYPES.map((type) => (
            <article
              key={type.title}
              className="rounded-2xl border border-[#10231C]/8 bg-white p-5 dark:border-white/10 dark:bg-[#0D1E18]"
            >
              <h3 className="text-base font-bold text-[#10231C] dark:text-white">{type.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
                {type.desc}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS (#how-it-works) + ROLE SEPARATION */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
        <div className="max-w-xl">
          <p className="text-xs font-semibold tracking-wide text-[#059669] dark:text-emerald-400">
            সহজ শুরু
          </p>
          <h2 className="mt-2 text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
            তিনটি ধাপে আপনার ক্লাব অনলাইনে নিয়ে আসুন
          </h2>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => (
            <article
              key={item.step}
              className="rounded-2xl border border-[#10231C]/8 bg-white p-6 dark:border-white/10 dark:bg-[#0D1E18]"
            >
              <span className="text-sm font-bold tabular-nums text-[#059669] dark:text-emerald-400">
                {item.step}.
              </span>
              <h3 className="mt-3 text-lg font-bold text-[#10231C] dark:text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
                {item.desc}
              </p>
            </article>
          ))}
        </div>

        {/* Clean Role Access Separation Strip */}
        <div className="mt-8 rounded-2xl border border-[#10231C]/8 bg-white p-6 sm:p-7 dark:border-white/10 dark:bg-[#0D1E18]">
          <div className="flex flex-col justify-between gap-2 border-b border-[#10231C]/8 pb-4 sm:flex-row sm:items-end dark:border-white/10">
            <div>
              <h3 className="text-lg font-bold text-[#10231C] dark:text-white">
                দায়িত্ব অনুযায়ী পরিষ্কার অনুমতি
              </h3>
              <p className="mt-1 text-sm text-[#47635A] dark:text-emerald-100/75">
                প্রত্যেক পদবি শুধু তার কাজের সাথে সম্পর্কিত অংশগুলোই নিয়ন্ত্রণ করতে পারে।
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {ROLE_SUMMARIES.map((r) => (
              <div key={r.role} className="space-y-1">
                <p className="text-sm font-bold text-[#065F46] dark:text-emerald-400">{r.role}</p>
                <p className="text-xs leading-relaxed text-[#47635A] dark:text-emerald-100/75">
                  {r.scope}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CONDITIONAL SELL MODE PRICING (Hidden completely when sellModeEnabled=false or pricingVisible=false) */}
      {showPricing && (
        <section id="pricing" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <p className="text-xs font-semibold tracking-wide text-[#059669] dark:text-emerald-400">
                ক্লাব মালিকদের জন্য প্যাকেজ
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
                সহজ ও স্বচ্ছ প্যাকেজসমূহ
              </h2>
              <p className="mt-2 text-sm text-[#47635A] dark:text-emerald-100/75">
                {memberFreeNote}
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-[#10231C]/10 bg-white p-1 dark:border-white/10 dark:bg-[#0D1E18]">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`min-h-[38px] whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm ${
                  billingCycle === 'monthly'
                    ? 'bg-[#059669] text-white'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/75 dark:hover:text-white'
                }`}
              >
                মাসিক
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`min-h-[38px] whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm ${
                  billingCycle === 'yearly'
                    ? 'bg-[#059669] text-white'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/75 dark:hover:text-white'
                }`}
              >
                বার্ষিক (২ মাস ফ্রি)
              </button>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
            {activePlans.map((plan, idx) => {
              const isPopular = plan.id === 'standard' || (activePlans.length === 3 && idx === 1);
              const price = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
              const featureRows = [
                { label: 'নিজস্ব ক্লাব পেজ ও আবেদন লিংক', enabled: plan.features.customSlug },
                { label: 'টুর্নামেন্ট ও খেলা ব্যবস্থাপনা', enabled: plan.features.tournament },
                { label: 'SMS বার্তা সুবিধা (নিজস্ব সংযোগ)', enabled: plan.features.sms },
                { label: 'গ্যালারি স্টোরেজ', enabled: plan.features.galleryStorage },
                { label: 'অনলাইন চাঁদা সংগ্রহ', enabled: plan.features.onlinePayment },
              ];

              return (
                <article
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl p-6 ${
                    isPopular
                      ? 'border-2 border-[#059669] bg-white shadow-sm dark:bg-[#0D1E18]'
                      : 'border border-[#10231C]/8 bg-white dark:border-white/10 dark:bg-[#0D1E18]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold text-[#10231C] dark:text-white">
                          {getPlanNameBn(plan.name)}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#47635A] dark:text-emerald-100/70">
                          {plan.description || 'আপনার ক্লাবের জন্য উপযোগী'}
                        </p>
                      </div>
                      {isPopular && (
                        <span className="shrink-0 whitespace-nowrap text-xs font-bold text-[#059669] dark:text-emerald-400">
                          জনপ্রিয়
                        </span>
                      )}
                    </div>

                    <div className="mt-4 rounded-xl bg-[#ECFDF5] px-3.5 py-2.5 dark:bg-emerald-500/12">
                      <p className="text-xs text-[#065F46] dark:text-emerald-300">সদস্য সীমা</p>
                      <p className="text-base font-bold tabular-nums text-[#065F46] dark:text-emerald-200">
                        {formatMemberLimitBn(plan.memberLimit)}
                      </p>
                    </div>

                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-bold tabular-nums text-[#10231C] dark:text-white">
                        ৳{toBanglaDigits(price)}
                      </span>
                      <span className="text-xs font-medium text-[#47635A] dark:text-emerald-100/65">
                        / {billingCycle === 'yearly' ? 'বছর' : 'মাস'}
                      </span>
                    </div>

                    <ul className="mt-5 space-y-2.5 border-t border-[#10231C]/8 pt-4 dark:border-white/10">
                      {featureRows.map((row) => (
                        <li
                          key={row.label}
                          className={`flex items-center gap-2 text-xs font-medium ${
                            row.enabled
                              ? 'text-[#10231C] dark:text-emerald-50'
                              : 'text-[#47635A]/45 line-through dark:text-emerald-100/35'
                          }`}
                        >
                          <Check
                            className={`h-4 w-4 shrink-0 ${
                              row.enabled ? 'text-[#059669] dark:text-emerald-400' : 'text-slate-300 dark:text-white/20'
                            }`}
                          />
                          <span>{row.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to={`/create-club?plan=${encodeURIComponent(plan.id)}&billing=${billingCycle}`}
                    className={`tap-scale mt-6 flex min-h-[46px] w-full items-center justify-center rounded-xl px-4 text-sm font-semibold ${
                      isPopular
                        ? 'bg-[#059669] text-white hover:bg-[#065F46]'
                        : 'border border-[#10231C]/15 bg-white text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10'
                    }`}
                  >
                    {getPlanNameBn(plan.name)} দিয়ে ক্লাব খুলুন
                  </Link>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* REAL CMS TESTIMONIALS ONLY (Zero fabricated reviews) */}
      {testimonials.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
              ক্লাবগুলোর বাস্তব অভিজ্ঞতা
            </h2>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {testimonials.map((t) => (
              <article
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-[#10231C]/8 bg-white p-6 dark:border-white/10 dark:bg-[#0D1E18]"
              >
                <p className="text-sm leading-relaxed text-[#10231C] dark:text-emerald-50">
                  “{t.body}”
                </p>
                <div className="mt-4 border-t border-[#10231C]/8 pt-3 dark:border-white/10">
                  <p className="text-sm font-bold text-[#065F46] dark:text-emerald-400">{t.title}</p>
                  {t.subtitle && (
                    <p className="text-xs text-[#47635A] dark:text-emerald-100/65">{t.subtitle}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* FAQ SECTION */}
      <section id="faq" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold tracking-wide text-[#059669] dark:text-emerald-400">
              জিজ্ঞাসা
            </p>
            <h2 className="mt-2 text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
              সাধারণ প্রশ্নোত্তর
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
              প্ল্যাটফর্ম ব্যবহার, নিরাপত্তা ও সদস্য যোগদান নিয়ে সাধারণ কিছু প্রশ্নের পরিষ্কার উত্তর।
            </p>
          </div>

          <div className="space-y-3 lg:col-span-8">
            {displayFaqs.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-[#10231C]/8 bg-white dark:border-white/10 dark:bg-[#0D1E18]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx((prev) => (prev === idx ? null : idx))}
                    className="flex min-h-[54px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-sm font-semibold text-[#10231C] transition-colors hover:bg-[#F8FAF9] sm:text-[15px] dark:text-white dark:hover:bg-white/5"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#47635A] transition-transform duration-200 dark:text-emerald-300 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#10231C]/6 px-5 pb-4 pt-3 text-sm leading-[1.7] text-[#47635A] dark:border-white/8 dark:text-emerald-100/75">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FINAL CALM CTA BAND */}
      <section className="mx-auto max-w-7xl px-4 pb-8 pt-6 sm:px-6 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] bg-gradient-to-br from-[#064E3B] to-[#022C22] p-7 text-white sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold leading-snug [text-wrap:balance] sm:text-3xl">
              {sellModeEnabled
                ? 'আপনার ক্লাবের জন্য আলাদা ডিজিটাল পোর্টাল শুরু করুন'
                : 'আজই বিনামূল্যে আপনার ক্লাব সাজিয়ে নিন'}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-emerald-100/85 sm:text-[15px]">
              {memberFreeNote}
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-6 text-sm font-bold text-[#064E3B] hover:bg-emerald-50"
            >
              <span>{heroCtaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/join"
              className="tap-scale inline-flex min-h-[50px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20"
            >
              ক্লাবে যোগ দিন
            </Link>
          </div>
        </div>
      </section>

      {/* QUIET FOOTER with XADIK Credit (No Super Admin entry anywhere!) */}
      <footer className="mx-auto mt-8 max-w-7xl border-t border-[#10231C]/8 px-4 pt-8 sm:px-6 lg:px-10 dark:border-white/10">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-8 !w-8" alt={`${appName} লোগো`} />
            <span className="text-sm font-bold text-[#10231C] dark:text-white">{appName}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#47635A] dark:text-emerald-100/70">
            <Link to="/join" className="hover:text-[#059669] dark:hover:text-emerald-400">
              ক্লাবে যোগ দিন
            </Link>
            <Link to="/verify" className="inline-flex items-center gap-1 hover:text-[#059669] dark:hover:text-emerald-400">
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>কার্ড যাচাই</span>
            </Link>
            <Link to="/committee-login" className="hover:text-[#059669] dark:hover:text-emerald-400">
              কমিটি লগইন
            </Link>
            {platformSettings.supportMobile && (
              <a
                href={`tel:${platformSettings.supportMobile}`}
                className="inline-flex items-center gap-1 hover:text-[#059669] dark:hover:text-emerald-400"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{platformSettings.supportMobile}</span>
              </a>
            )}
            {platformSettings.supportWhatsapp && (
              <a
                href={`https://wa.me/${platformSettings.supportWhatsapp.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#059669] dark:hover:text-emerald-400"
              >
                WhatsApp
              </a>
            )}
            {platformSettings.supportFacebook && (
              <a
                href={platformSettings.supportFacebook}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#059669] dark:hover:text-emerald-400"
              >
                Facebook
              </a>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center justify-between gap-2 border-t border-[#10231C]/6 pb-4 pt-5 text-xs text-[#47635A] sm:flex-row dark:border-white/8 dark:text-emerald-100/60">
          <p>© ২০২৬ {appName} · সর্বস্বত্ব সংরক্ষিত</p>
          <p className="font-medium tracking-wide">
            Developed by{' '}
            <a
              href="https://xadik-bd.web.app"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[#065F46] transition-opacity hover:opacity-85 dark:text-emerald-300"
            >
              <span className="bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] bg-clip-text font-extrabold text-transparent">
                X
              </span>
              ADIK
            </a>
          </p>
        </div>
      </footer>

      {/* Compact Sticky Mobile CTA Bar (<= 12% viewport height) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#10231C]/10 bg-white/95 px-4 py-2.5 backdrop-blur-md sm:hidden dark:border-white/12 dark:bg-[#071410]/95">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#10231C] dark:text-white">
              {sellModeEnabled ? 'নিজের ক্লাব চালু করুন' : 'সবার জন্য ফ্রি ও উন্মুক্ত'}
            </p>
            <p className="truncate text-[11px] text-[#47635A] dark:text-emerald-100/70">
              সদস্যরা সবসময় ফ্রি
            </p>
          </div>
          {showPricing ? (
            <a
              href="#pricing"
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
            >
              <span>প্যাকেজ দেখুন</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : (
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
            >
              <span>ক্লাব খুলুন</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
