import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  ArrowRight,
  Award,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardCheck,
  Coins,
  Droplets,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartHandshake,
  Images,
  Layers,
  Megaphone,
  Menu,
  MessageSquare,
  Phone,
  Play,
  QrCode,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import {
  AnimatedCounterValue,
  FeatureTabMockup,
  type FeatureTabId,
  HeroProductShowcase,
} from '../components/LandingProductMockups';
import { PWAInstallBanner } from '../components/PWAInstallBanner';
import { XadikFooter } from '../components/XadikFooter';
import { usePlatform } from '../context/PlatformContext';
import { formatMemberLimitBn, getPlanNameBn, toBanglaDigits } from '../lib/format';
import { DEFAULT_LANDING_SECTIONS, DEFAULT_PLATFORM_SETTINGS } from '../types/platform';
import type { PlatformCmsItem } from '../types/features2';
import clubMeetingImg from '../assets/images/club_hero_community_1798129671060.webp';
import sportsMatchImg from '../assets/images/club_sports_match_1798129674118.webp';
import socialServiceImg from '../assets/images/club_social_service_1798129671555.webp';
import workspaceEditorialImg from '../assets/images/landing_workspace_editorial_1798298561997.webp';

const LEGACY_HERO_TITLE = 'আপনার ক্লাব পরিচালনা করুন আরও স্বচ্ছ ও সহজে';
const LEGACY_HERO_SUBTITLE =
  'সদস্য তালিকা, মাসিক চাঁদা ও তহবিল হিসাব, নোটিশ, খেলা ও টুর্নামেন্ট, সামাজিক কাজ এবং চ্যাট — সবকিছু এক নিরাপদ অ্যাপে।';
const LEGACY_EYEBROW = 'এখন সবার জন্য সম্পূর্ণ ফ্রি ও উন্মুক্ত';

const FEATURE_GROUPS: Array<{
  id: FeatureTabId;
  label: string;
  items: Array<{ icon: typeof Users; title: string; desc: string }>;
}> = [
  {
    id: 'members',
    label: 'সদস্য ও পদবী',
    items: [
      {
        icon: Users,
        title: 'সদস্য তালিকা ও প্রোফাইল',
        desc: 'মোবাইল, রক্তের গ্রুপ, এলাকা ও সদস্য নম্বরসহ পূর্ণাঙ্গ তালিকা।',
      },
      {
        icon: UserPlus,
        title: 'অনলাইন আবেদন ও অনুমোদন',
        desc: 'নিজস্ব আবেদন লিংক থেকে আবেদন আসবে, কমিটি যাচাই করে যুক্ত করবেন।',
      },
      {
        icon: Shield,
        title: 'পদবিভিত্তিক আলাদা অনুমতি',
        desc: 'সভাপতি, সম্পাদক, ক্যাশিয়ার ও সদস্য — প্রত্যেকের কাজের সীমা পরিষ্কার।',
      },
      {
        icon: QrCode,
        title: 'ডিজিটাল QR সদস্য কার্ড',
        desc: 'প্রতিটি সদস্যের স্ক্যানযোগ্য কার্ড ও তাৎক্ষণিক অনলাইন যাচাই সুবিধা।',
      },
    ],
  },
  {
    id: 'finance',
    label: 'হিসাব ও চাঁদা',
    items: [
      {
        icon: Coins,
        title: 'মাসিক চাঁদা ও বকেয়া তালিকা',
        desc: 'কার কোন মাসের চাঁদা পরিশোধ, অগ্রিম বা বকেয়া — এক নজরে দেখুন।',
      },
      {
        icon: Wallet,
        title: 'একাধিক তহবিল ব্যবস্থাপনা',
        desc: 'সাধারণ, ক্রীড়া, কল্যাণ বা ইভেন্ট তহবিল আলাদাভাবে সংরক্ষণ করুন।',
      },
      {
        icon: ShieldCheck,
        title: 'খরচ অনুমোদন প্রক্রিয়া',
        desc: 'নির্ধারিত সীমার বেশি খরচে সভাপতির অনুমোদন ছাড়া অর্থ ছাড় নয়।',
      },
      {
        icon: FileSpreadsheet,
        title: 'মাসিক রিপোর্ট ও CSV/PDF',
        desc: 'তারিখ ও খাত অনুযায়ী পরিচ্ছন্ন আয়-ব্যয় বিবরণী ডাউনলোড ও প্রিন্ট।',
      },
    ],
  },
  {
    id: 'comms',
    label: 'যোগাযোগ ও নোটিশ',
    items: [
      {
        icon: Megaphone,
        title: 'জরুরি ও পিন করা নোটিশ',
        desc: 'গুরুত্বপূর্ণ ঘোষণা সবার আগে পিন করুন ও কে কে পড়েছেন দেখুন।',
      },
      {
        icon: MessageSquare,
        title: 'সাধারণ ও কমিটি চ্যাট রুম',
        desc: 'কমিটির অভ্যন্তরীণ আলোচনা এবং সকল সদস্যের চ্যাট সম্পূর্ণ আলাদা।',
      },
      {
        icon: FileText,
        title: 'সভার আলোচ্যসূচি ও কার্যবিবরণী',
        desc: 'প্রতিটি সভার সিদ্ধান্ত ও দায়িত্বপ্রাপ্তদের নাম স্থায়ীভাবে জমা থাকবে।',
      },
      {
        icon: ClipboardCheck,
        title: 'উপস্থিতি ও সাপ্তাহিক পোল',
        desc: 'সভা বা অনুষ্ঠানের হাজিরা এবং সদস্যদের মতামত গ্রহণের দ্রুত পোল।',
      },
    ],
  },
  {
    id: 'sports',
    label: 'খেলা ও সামাজিক কাজ',
    items: [
      {
        icon: Trophy,
        title: 'টুর্নামেন্ট, ম্যাচ ও পয়েন্ট টেবিল',
        desc: 'লীগ ও নকআউট ম্যাচ সূচি, লাইভ স্কোর ও স্বয়ংক্রিয় পয়েন্ট তালিকা।',
      },
      {
        icon: Layers,
        title: 'খেলার সরঞ্জামের হিসাব',
        desc: 'ব্যাট, বল, জার্সি বা ট্রফি কার কাছে জমা আছে তার পূর্ণাঙ্গ রেকর্ড।',
      },
      {
        icon: Droplets,
        title: 'রক্তদাতা ডিরেক্টরি',
        desc: 'রক্তের গ্রুপ অনুযায়ী জরুরি প্রয়োজনে মুহূর্তেই রক্তদাতা খুঁজে নিন।',
      },
      {
        icon: Images,
        title: 'সামাজিক কাজ ও ফটো গ্যালারি',
        desc: 'ত্রাণ, বৃত্তি, অনুদান কেস এবং ক্লাবের ইভেন্টের অ্যালবাম সংরক্ষণ।',
      },
    ],
  },
];

const ROLE_CARDS = [
  {
    title: 'সভাপতি',
    icon: Award,
    surface: 'bg-[#ECFDF5]/80 dark:bg-emerald-950/35',
    iconCls: 'bg-[#065F46] text-white',
    bullets: ['ক্লাবের পূর্ণ নিয়ন্ত্রণ ও সেটিংস', 'কমিটি নিয়োগ ও বড় ব্যয় অনুমোদন', 'নিরাপদ আমন্ত্রণ ও অডিট পর্যবেক্ষণ'],
  },
  {
    title: 'সাধারণ সম্পাদক',
    icon: FileText,
    surface: 'bg-[#F0FDFA]/90 dark:bg-teal-950/30',
    iconCls: 'bg-[#0F766E] text-white',
    bullets: ['সদস্য আবেদন যাচাই ও অনুমোদন', 'নোটিশ প্রকাশ ও সভার কার্যবিবরণী', 'দৈনন্দিন কার্যক্রম ও হাজিরা সমন্বয়'],
  },
  {
    title: 'ক্যাশিয়ার',
    icon: Wallet,
    surface: 'bg-[#FFFBEB]/90 dark:bg-amber-950/25',
    iconCls: 'bg-[#B45309] text-white',
    bullets: ['মাসিক চাঁদা আদায় ও রসিদ', 'বকেয়া তালিকা ও বাজেট তদারকি', 'মাসিক আয়-ব্যয় রিপোর্ট তৈরি'],
  },
  {
    title: 'ক্রীড়া সম্পাদক',
    icon: Trophy,
    surface: 'bg-[#F0F9FF]/90 dark:bg-sky-950/25',
    iconCls: 'bg-[#0369A1] text-white',
    bullets: ['দল গঠন ও টুর্নামেন্ট সূচি', 'ম্যাচ ফলাফল ও পয়েন্ট টেবিল', 'ক্লাবের খেলার সরঞ্জামের তালিকা'],
  },
  {
    title: 'সমাজকল্যাণ সম্পাদক',
    icon: HeartHandshake,
    surface: 'bg-[#FFF1F2]/80 dark:bg-rose-950/25',
    iconCls: 'bg-[#BE123C] text-white',
    bullets: ['রক্তের গ্রুপভিত্তিক রক্তদাতা খোঁজা', 'মানবিক সাহায্য ও অনুদান কেস', 'সামাজিক কর্মসূচি ও রিপোর্ট'],
  },
  {
    title: 'সাধারণ সদস্য',
    icon: UserCheck,
    surface: 'bg-white dark:bg-[#0D1E18]',
    iconCls: 'bg-[#334155] text-white dark:bg-emerald-700',
    bullets: ['নিজের ডিজিটাল QR সদস্য কার্ড', 'চাঁদার ইতিহাস ও ক্লাব নোটিশ দেখা', 'সাধারণ চ্যাট, পোল ও ফিডে অংশগ্রহণ'],
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    num: '১',
    icon: UserPlus,
    title: 'অ্যাকাউন্ট খুলুন',
    desc: 'নাম ও ইমেইল দিয়ে এক মিনিটে নিজের ব্যক্তিগত অ্যাকাউন্ট তৈরি করুন।',
  },
  {
    num: '২',
    icon: Building2,
    title: 'ক্লাব খুলুন বা যোগ দিন',
    desc: 'নতুন ক্লাব পোর্টাল চালু করুন অথবা ক্লাব কোড দিয়ে নিজের ক্লাবে যুক্ত হন।',
  },
  {
    num: '৩',
    icon: QrCode,
    title: 'সদস্যদের আমন্ত্রণ জানান',
    desc: 'ক্লাব লিংক বা QR পোস্টার শেয়ার করে সদস্য ও কমিটি সাজিয়ে কাজ শুরু করুন।',
  },
];

const CLUB_TYPE_CARDS = [
  {
    title: 'ছাত্র সংগঠন',
    example: 'ব্যাচ কমিটি, সেমিনার, বই ও বৃত্তির হিসাব।',
    icon: GraduationCap,
    image: clubMeetingImg,
    alt: 'ছাত্র ও তরুণ সংগঠনের সভা ও আলোচনা',
  },
  {
    title: 'ক্রীড়া ক্লাব',
    example: 'ফুটবল-ক্রিকেট টুর্নামেন্ট, পয়েন্ট টেবিল ও সরঞ্জাম।',
    icon: Trophy,
    image: sportsMatchImg,
    alt: 'ক্রীড়া ক্লাবের ম্যাচ ও টুর্নামেন্ট',
  },
  {
    title: 'সামাজিক সংস্থা',
    example: 'রক্তদান নেটওয়ার্ক, ত্রাণ ও মানবিক সহায়তা।',
    icon: HeartHandshake,
    image: socialServiceImg,
    alt: 'সামাজিক ও মানবিক সেবার কার্যক্রম',
  },
  {
    title: 'যুব ও কল্যাণ ক্লাব',
    example: 'এলাকার মাসিক সভা, চাঁদা ও নিজস্ব পাবলিক পেজ।',
    icon: Building2,
    image: workspaceEditorialImg,
    alt: 'যুব ও কল্যাণ ক্লাবের গোছানো ব্যবস্থাপনা',
  },
];

const DEFAULT_FAQS = [
  {
    q: 'ক্লাব খোলা ও ব্যবহার করা কি এখন সম্পূর্ণ ফ্রি?',
    a: 'হ্যাঁ। বর্তমানে প্ল্যাটফর্মটি সবার জন্য সম্পূর্ণ ফ্রি — কোনো কার্ড বা অগ্রিম পেমেন্ট ছাড়াই আপনি ক্লাব খুলে সব সুবিধা ব্যবহার করতে পারবেন।',
  },
  {
    q: 'একটি ক্লাবের তথ্য কি অন্য ক্লাব দেখতে পারবে?',
    a: 'কখনোই না। প্রতিটি ক্লাবের সদস্য তালিকা, তহবিল, নোটিশ, চ্যাট ও পাবলিক পেজ সম্পূর্ণ আলাদাভাবে সংরক্ষিত থাকে।',
  },
  {
    q: 'সভাপতি ও সাধারণ সদস্যের লগইন পেজ কি আলাদা?',
    a: 'না, সবার জন্য একই লগইন। লগইন করার সাথে সাথেই আপনার পদবি অনুযায়ী ড্যাশবোর্ড স্বয়ংক্রিয়ভাবে খুলে যাবে।',
  },
  {
    q: 'মোবাইল ও কম্পিউটার — দুটিতেই কি চালানো যাবে?',
    a: 'হ্যাঁ। সম্পূর্ণ বাংলা ইন্টারফেসটি ছোট মোবাইল স্ক্রিন থেকে শুরু করে বড় ডেস্কটপ মনিটরে সমান দ্রুততায় কাজ করে।',
  },
  {
    q: 'নতুন সদস্যরা কীভাবে ক্লাবে যোগ দেবেন?',
    a: 'সভাপতি ক্লাবের আবেদন লিংক বা ৬-অক্ষরের ক্লাব কোড শেয়ার করবেন, অথবা সরাসরি সদস্য তৈরি করে আমন্ত্রণ পাঠাতে পারবেন।',
  },
  {
    q: 'সদস্যদের ডিজিটাল আইডি কার্ড কীভাবে যাচাই করা যায়?',
    a: 'প্রতিটি কার্ডে থাকা QR কোড স্ক্যান করলে বা কার্ড যাচাই পেজে নম্বর দিলে সাথে সাথেই সক্রিয় সদস্যের পরিচয় দেখা যায়।',
  },
];

interface LandingPageProps {
  initialSection?: 'pricing';
}

export function LandingPage({ initialSection }: LandingPageProps) {
  const { platformSettings, platformLogoUrl, plans, plansReady } = usePlatform();
  const [activeFeatureTab, setActiveFeatureTab] = useState<FeatureTabId>('members');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [cmsItems, setCmsItems] = useState<PlatformCmsItem[]>([]);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const sellModeEnabled = Boolean(platformSettings.sellModeEnabled);
  const showPricing = sellModeEnabled;
  const demoEnabled = platformSettings.demoEnabled !== false;
  const appName = platformSettings.appName || DEFAULT_PLATFORM_SETTINGS.appName;

  const rawEyebrow = (platformSettings.landingHeroEyebrow || '').trim();
  const heroBadgeText =
    rawEyebrow && rawEyebrow !== LEGACY_EYEBROW
      ? rawEyebrow
      : sellModeEnabled
        ? 'ডিজিটাল ক্লাব পোর্টাল'
        : 'এখন সম্পূর্ণ ফ্রি';

  const rawHeroTitle = (platformSettings.heroTitle || '').trim();
  const heroTitle =
    rawHeroTitle && rawHeroTitle !== LEGACY_HERO_TITLE
      ? rawHeroTitle
      : 'আপনার ক্লাবের সব কাজ, এক জায়গায় গোছানো';

  const rawHeroSubtitle = (platformSettings.heroSubtitle || '').trim();
  const heroSubtitle =
    rawHeroSubtitle && rawHeroSubtitle !== LEGACY_HERO_SUBTITLE
      ? rawHeroSubtitle
      : 'সদস্য, চাঁদা, হিসাব, নোটিশ, খেলা আর সামাজিক কাজ — সব এক অ্যাপে, মোবাইল থেকেই।';

  const memberFreeNote =
    (platformSettings.landingMemberFreeNote || '').trim() ||
    DEFAULT_PLATFORM_SETTINGS.landingMemberFreeNote;

  const [liveStats, setLiveStats] = useState<{ clubs: number; members: number; districts: number }>({
    clubs: 0,
    members: 0,
    districts: 0,
  });

  useEffect(() => {
    const needAuto =
      platformSettings.landingStatClubsAuto !== false ||
      platformSettings.landingStatMembersAuto !== false ||
      platformSettings.landingStatDistrictsAuto !== false;
    if (!needAuto) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void getDocs(query(collection(db, 'clubSlugs'), where('active', '==', true), limit(200)))
        .then((snap) => {
          if (!active) return;
          let membersSum = 0;
          const districtSet = new Set<string>();
          snap.docs.forEach((d) => {
            const data = d.data() as { memberCount?: number; district?: string };
            const mc = Number(data.memberCount || 0);
            if (Number.isFinite(mc) && mc > 0) membersSum += mc;
            const dist = (data.district || '').trim();
            if (dist) districtSet.add(dist);
          });
          setLiveStats({
            clubs: snap.size,
            members: membersSum,
            districts: districtSet.size,
          });
        })
        .catch(() => {
          /* ignore */
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    platformSettings.landingStatClubsAuto,
    platformSettings.landingStatMembersAuto,
    platformSettings.landingStatDistrictsAuto,
  ]);

  const savedClubsCount = Number(platformSettings.landingStatClubs || 0);
  const savedMembersCount = Number(platformSettings.landingStatMembers || 0);
  const savedDistrictsCount = Number(platformSettings.landingStatDistricts || 0);
  const savedTxCount = Number(platformSettings.landingStatTransactions || 0);
  const savedEventsCount = Number(platformSettings.landingStatEvents || 0);

  const effectiveClubsCount =
    platformSettings.landingStatClubsAuto === false
      ? savedClubsCount
      : liveStats.clubs > 0
        ? liveStats.clubs
        : savedClubsCount;
  const effectiveMembersCount =
    platformSettings.landingStatMembersAuto === false
      ? savedMembersCount
      : liveStats.members > 0
        ? liveStats.members
        : savedMembersCount;
  const effectiveDistrictsCount =
    platformSettings.landingStatDistrictsAuto === false
      ? savedDistrictsCount
      : liveStats.districts > 0
        ? liveStats.districts
        : savedDistrictsCount;

  const statItems = [
    {
      label: 'ক্লাব',
      value: effectiveClubsCount,
      icon: Building2,
    },
    { label: 'সদস্য', value: effectiveMembersCount, icon: Users },
    ...(effectiveDistrictsCount > 0
      ? [{ label: 'জেলা', value: effectiveDistrictsCount, icon: Layers }]
      : []),
    ...(savedTxCount > 0
      ? [{ label: 'লেনদেন', value: savedTxCount, icon: Wallet }]
      : []),
    ...(savedEventsCount > 0
      ? [{ label: 'অনুষ্ঠান', value: savedEventsCount, icon: CalendarDays }]
      : []),
  ].slice(0, 4);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void getDocs(query(collection(db, 'platformCmsItems'), where('active', '==', true), limit(100)))
        .then((snap) => {
          if (!active) return;
          const list = snap.docs.map((d) => d.data() as PlatformCmsItem);
          list.sort((a, b) => (a.order || 0) - (b.order || 0));
          setCmsItems(list);
        })
        .catch(() => {
          /* fallback cleanly to DEFAULT_FAQS */
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const sections = {
    ...DEFAULT_LANDING_SECTIONS,
    ...(platformSettings.landingSections || {}),
  };
  const showPricingEffective =
    initialSection === 'pricing'
      ? sellModeEnabled
      : Boolean(showPricing && sections.pricing !== false);

  useEffect(() => {
    if (initialSection === 'pricing' && showPricingEffective) {
      const el = document.getElementById('pricing');
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth' }));
      }
    }
  }, [initialSection, showPricingEffective]);

  const activePlans = plans.filter((p) => p.isActive && !p.archived && p.sellEnabled !== false);
  const cmsFaqs = cmsItems.filter((i) => i.kind === 'faq');
  const displayFaqs =
    cmsFaqs.length > 0 ? cmsFaqs.map((f) => ({ q: f.title, a: f.body })) : DEFAULT_FAQS;
  const testimonials = cmsItems
    .filter((i) => i.kind === 'testimonial' && i.moderationStatus === 'approved')
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || (a.order || 0) - (b.order || 0));

  // If landing page is temporarily switched OFF from Super Admin
  if (platformSettings.landingEnabled === false) {
    return (
      <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center bg-[#F6FAF8] px-4 py-10 dark:bg-[#071410]">
        <div className="mx-auto w-full max-w-lg rounded-2xl border border-[#10231C]/10 bg-white p-6 text-center shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#0D1E18]">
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
              className="tap-scale flex min-h-[46px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] sm:col-span-2 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              ক্লাব লগইন (সদস্য ও কমিটি)
            </Link>
          </div>

          <div className="mt-6 border-t border-[#10231C]/8 pt-4 text-center text-xs text-[#47635A] dark:border-white/10 dark:text-emerald-100/65">
            <Link to="/verify" className="hover:text-[#059669]">
              সদস্য কার্ড যাচাই
            </Link>
          </div>
          <XadikFooter className="mt-3 pb-0" />
        </div>
      </div>
    );
  }

  // If user opens /pricing directly while sell mode / pricing is OFF
  if (initialSection === 'pricing' && !showPricing) {
    return (
      <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center bg-[#F6FAF8] px-4 py-10 dark:bg-[#071410]">
        <div className="mx-auto w-full max-w-lg rounded-2xl border border-[#10231C]/10 bg-white p-7 text-center shadow-sm dark:border-white/10 dark:bg-[#0D1E18]">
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
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/"
              className="tap-scale inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              হোম পেজে ফিরুন
            </Link>
          </div>
          <p className="mt-6 text-xs text-[#47635A] dark:text-emerald-100/60">
            ©{' '}{toBanglaDigits(2026)}{' '}{appName}
          </p>
          <XadikFooter className="mt-2 pb-0" />
        </div>
      </div>
    );
  }

  const navLinks = [
    ...(sections.features !== false ? [{ href: '#features', label: 'সুবিধাসমূহ' }] : []),
    ...(sections.features !== false ? [{ href: '#roles', label: 'পদবী' }] : []),
    ...(sections.howItWorks !== false ? [{ href: '#how-it-works', label: 'কীভাবে চলে' }] : []),
    ...(sections.howItWorks !== false ? [{ href: '#club-types', label: 'ক্লাবের ধরন' }] : []),
    ...(showPricingEffective ? [{ href: '#pricing', label: 'প্যাকেজ' }] : []),
    ...(sections.faq !== false ? [{ href: '#faq', label: 'প্রশ্নোত্তর' }] : []),
  ];

  const todayStr = new Date().toISOString().slice(0, 10);
  const bar = platformSettings.announcementBar;
  const barInWindow = Boolean(
    bar?.enabled &&
      bar.text?.trim() &&
      (!bar.startDate || todayStr >= bar.startDate) &&
      (!bar.endDate || todayStr <= bar.endDate),
  );
  const announcementToneCls =
    bar?.color === 'amber'
      ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-950/60 dark:text-amber-200'
      : bar?.color === 'sky'
        ? 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/25 dark:bg-sky-950/60 dark:text-sky-200'
        : bar?.color === 'rose'
          ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/25 dark:bg-rose-950/60 dark:text-rose-200'
          : 'border-[#10231C]/8 bg-[#ECFDF5] text-[#065F46] dark:border-white/10 dark:bg-emerald-950/60 dark:text-emerald-200';

  const activeGroup = FEATURE_GROUPS.find((g) => g.id === activeFeatureTab) || FEATURE_GROUPS[0];

  return (
    <div className="relative z-10 min-h-dvh overflow-x-clip bg-[#F6FAF8] text-[#10231C] dark:bg-[#071410] dark:text-[#ECFDF5]">
      {/* Sticky Glassy Header */}
      <header className="sticky top-0 z-40 border-b border-[#10231C]/8 bg-white/85 backdrop-blur-md dark:border-white/10 dark:bg-[#071410]/85">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Logo + Wordmark */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
          >
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-9 !w-9" alt={`${appName} লোগো`} />
            <span className="text-[17px] font-bold tracking-tight text-[#10231C] dark:text-white">
              {appName}
            </span>
          </Link>

          {/* Centre: Desktop Navigation */}
          <nav
            aria-label="প্রধান মেনু"
            className="hidden items-center gap-6 text-sm font-medium text-[#47635A] md:flex dark:text-emerald-100/75"
          >
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#065F46] dark:hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Right: Desktop Actions (লগইন + শুরু করুন) / Mobile (শুরু করুন + Hamburger) */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              to="/login"
              className="hidden min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-[#10231C] transition-colors hover:bg-[#ECFDF5] hover:text-[#065F46] md:inline-flex dark:text-emerald-100 dark:hover:bg-white/10"
            >
              লগইন
            </Link>
            <Link
              to="/signup"
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#065F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2 sm:px-5 sm:text-sm"
            >
              শুরু করুন
            </Link>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#10231C] transition-colors hover:bg-[#F3F6F5] md:hidden dark:border-white/15 dark:bg-white/5 dark:text-white"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Slide-Down Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#10231C]/8 bg-white px-4 py-4 shadow-lg md:hidden dark:border-white/10 dark:bg-[#0B1C16]">
            <nav aria-label="মোবাইল মেনু" className="flex flex-col gap-1">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold text-[#10231C] hover:bg-[#ECFDF5] hover:text-[#065F46] dark:text-emerald-50 dark:hover:bg-white/10"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#10231C]/8 pt-3 dark:border-white/10">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#10231C] dark:border-white/15 dark:bg-white/5 dark:text-white"
              >
                লগইন
              </Link>
              <Link
                to="/join"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#059669]/30 bg-[#ECFDF5] text-sm font-semibold text-[#065F46] dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-200"
              >
                ক্লাবে যোগ দিন
              </Link>
            </div>
            {demoEnabled && (
              <a
                href="/demo"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] text-sm font-semibold text-white"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>ডেমো দেখুন</span>
              </a>
            )}
          </div>
        )}
      </header>

      {/* Optional Admin Maintenance or Scheduled Announcement Bar */}
      {platformSettings.maintenanceMode ? (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-950 sm:text-sm dark:border-amber-500/25 dark:bg-amber-950/60 dark:text-amber-200">
          {platformSettings.maintenanceMessage}
        </div>
      ) : barInWindow && bar ? (
        <div className={`border-b px-4 py-2 text-center text-xs font-semibold sm:text-sm ${announcementToneCls}`}>
          <span>{bar.text.trim()}</span>
          {bar.linkUrl?.trim() && (
            bar.linkUrl.trim().startsWith('/') ? (
              <Link
                to={bar.linkUrl.trim()}
                className="ml-2 inline-flex items-center gap-1 font-bold underline underline-offset-2"
              >
                বিস্তারিত <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <a
                href={bar.linkUrl.trim()}
                target="_blank"
                rel="noreferrer"
                className="ml-2 inline-flex items-center gap-1 font-bold underline underline-offset-2"
              >
                বিস্তারিত <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )
          )}
        </div>
      ) : (platformSettings.landingUpdateNote || '').trim() ? (
        <div className="border-b border-[#10231C]/8 bg-[#ECFDF5] px-4 py-2 text-center text-xs font-medium text-[#065F46] sm:text-sm dark:border-white/10 dark:bg-emerald-950/60 dark:text-emerald-200">
          {platformSettings.landingUpdateNote}
        </div>
      ) : null}

      {/* HERO SECTION: 2-Column Editorial Copy + Coded Layered App Showcase */}
      {sections.hero !== false && (
      <section className="mx-auto max-w-[1200px] px-4 pb-8 pt-8 sm:px-6 sm:pt-10 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:px-8 lg:py-12">
        <div className="lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D97706]/25 bg-[#FFFBEB] px-3 py-1 text-xs font-semibold text-[#92400E] dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5 text-[#D97706] dark:text-amber-300" aria-hidden="true" />
            <span>{heroBadgeText}</span>
          </div>

          <h1 className="mt-4 text-[clamp(2rem,4.1vw,3.15rem)] font-bold leading-[1.16] tracking-tight text-[#10231C] [text-wrap:balance] dark:text-white">
            {heroTitle}
          </h1>

          <p className="mt-4 max-w-xl text-[15px] leading-[1.7] text-[#47635A] sm:text-[17px] dark:text-emerald-100/80">
            {heroSubtitle}
          </p>

          {/* Ranked Actions: Create Club (primary) + View Demo (secondary) + Join text link */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#059669] px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#065F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2"
            >
              <span>নিজের ক্লাব খুলুন</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            {demoEnabled && (
              <a
                href="/demo"
                className="tap-scale inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] transition-colors hover:border-[#059669]/40 hover:bg-[#ECFDF5] hover:text-[#065F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
              >
                <Play className="h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
                <span>ডেমো দেখুন</span>
              </a>
            )}
          </div>

          <div className="mt-3.5">
            <Link
              to="/join"
              className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-semibold text-[#065F46] transition-colors hover:text-[#059669] dark:text-emerald-300 dark:hover:text-emerald-200"
            >
              <span>ক্লাবে যোগ দিতে চান?</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Single Quiet Trust Line */}
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#10231C]/8 pt-4 text-xs font-medium text-[#47635A] sm:text-[13px] dark:border-white/10 dark:text-emerald-100/75">
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
              <span>সদস্যদের জন্য সবসময় ফ্রি</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
              <span>বাংলা ইন্টারফেস</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
              <span>আলাদা ডেটা</span>
            </span>
          </div>
        </div>

        {/* Right Column: Layered Coded Product Mockup */}
        <div className="mt-8 lg:col-span-6 lg:mt-0">
          <HeroProductShowcase />
        </div>
      </section>
      )}

      {/* 4-STAT ADMIN-EDITABLE COUNTER STRIP */}
      <section aria-label="প্ল্যাটফর্ম পরিসংখ্যান" className="mx-auto max-w-[1200px] px-4 py-4 sm:px-6 lg:px-8">
        <div
          className={`grid grid-cols-2 divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white sm:divide-x sm:divide-y-0 dark:border-white/10 dark:divide-white/10 dark:bg-[#0D1E18] ${
            statItems.length <= 2
              ? 'sm:grid-cols-2'
              : statItems.length === 3
                ? 'sm:grid-cols-3'
                : 'sm:grid-cols-4'
          }`}
        >
          {statItems.map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className={`flex items-center gap-3.5 px-5 py-4 sm:justify-center sm:py-5 ${
                  idx % 2 === 1 ? 'border-l border-[#10231C]/8 sm:border-l-0 dark:border-white/10' : ''
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xl font-bold leading-none text-[#10231C] sm:text-2xl dark:text-white">
                    <AnimatedCounterValue value={stat.value} />
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#47635A] dark:text-emerald-100/70">
                    {stat.label}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* INTERACTIVE GROUPED FEATURES (#features) */}
      {sections.features !== false && (
      <>
      <section id="features" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <h2 className="text-2xl font-bold leading-snug text-[#10231C] [text-wrap:balance] sm:text-3xl dark:text-white">
            একটি ক্লাব চালাতে যা যা লাগে
          </h2>

          {/* 4 Interactive Category Tabs */}
          <div
            role="tablist"
            aria-label="ফিচার বিভাগ"
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:pb-0"
          >
            {FEATURE_GROUPS.map((tab) => {
              const selected = tab.id === activeFeatureTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveFeatureTab(tab.id)}
                  className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors sm:text-sm ${
                    selected
                      ? 'bg-[#065F46] text-white shadow-xs dark:bg-[#059669]'
                      : 'border border-[#10231C]/10 bg-white text-[#47635A] hover:border-[#059669]/35 hover:text-[#10231C] dark:border-white/10 dark:bg-[#0D1E18] dark:text-emerald-100/75 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-7 grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left: Concise Feature List for Selected Group */}
          <div className="space-y-3 lg:col-span-5">
            {activeGroup.items.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-[#10231C]/8 bg-white p-4 transition-colors hover:border-[#059669]/30 dark:border-white/10 dark:bg-[#0D1E18]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold leading-snug text-[#10231C] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Live Coded Screen Mockup Matching Selected Tab */}
          <div className="lg:col-span-7">
            <FeatureTabMockup activeTab={activeFeatureTab} />
          </div>
        </div>
      </section>

      {/* 6 ROLE CARDS SECTION (#roles) */}
      <section id="roles" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold leading-snug text-[#10231C] [text-wrap:balance] sm:text-3xl dark:text-white">
            পদবী অনুযায়ী আলাদা ড্যাশবোর্ড
          </h2>
          <p className="mt-2 text-sm text-[#47635A] sm:text-base dark:text-emerald-100/75">
            একই লগইন পাতায় ঢুকলেই যার যার দায়িত্ব অনুযায়ী আলাদা মেনু ও কাজের সুবিধা।
          </p>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_CARDS.map((role) => {
            const Icon = role.icon;
            return (
              <article
                key={role.title}
                className={`rounded-2xl border border-[#10231C]/8 p-5 transition-transform duration-200 hover:-translate-y-0.5 dark:border-white/10 ${role.surface}`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${role.iconCls}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-bold text-[#10231C] dark:text-white">{role.title}</h3>
                </div>

                <ul className="mt-4 space-y-2">
                  {role.bullets.map((line) => (
                    <li
                      key={line}
                      className="flex items-start gap-2 text-sm leading-snug text-[#355148] dark:text-emerald-100/80"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>
      </>
      )}

      {/* HOW IT WORKS (#how-it-works): 3 Horizontal Steps with Connecting Line */}
      {sections.howItWorks !== false && (
      <>
      <section id="how-it-works" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <h2 className="text-2xl font-bold leading-snug text-[#10231C] sm:text-3xl dark:text-white">
          তিন ধাপেই ক্লাব চালু
        </h2>

        <div className="relative mt-7 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
          {/* Desktop horizontal connector line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-11 right-[16%] left-[16%] hidden border-t-2 border-dashed border-[#059669]/30 md:block"
          />

          {HOW_IT_WORKS_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <article
                key={step.num}
                className="relative rounded-2xl border border-[#10231C]/8 bg-white p-6 dark:border-white/10 dark:bg-[#0D1E18]"
              >
                <div className="flex items-center gap-3.5">
                  <div className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#065F46] text-base font-bold tabular-nums text-white shadow-xs dark:bg-[#059669]">
                    {step.num}
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
                <h3 className="mt-4 text-lg font-bold text-[#10231C] dark:text-white">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
                  {step.desc}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* CLUB TYPES (#club-types): 4 Rich Visual Cards */}
      <section id="club-types" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <h2 className="text-2xl font-bold leading-snug text-[#10231C] sm:text-3xl dark:text-white">
          সব ধরনের ক্লাব ও সংগঠনের জন্য
        </h2>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CLUB_TYPE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.title}
                className="group overflow-hidden rounded-2xl border border-[#10231C]/8 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-[#059669]/35 dark:border-white/10 dark:bg-[#0D1E18]"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#ECFDF5] dark:bg-emerald-950/30">
                  <img
                    src={card.image}
                    alt={card.alt}
                    width={640}
                    height={400}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-bold text-[#10231C] dark:text-white">{card.title}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
                    {card.example}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      </>
      )}

      {/* COMPACT DEMO BANNER */}
      {demoEnabled && sections.demoCta !== false && (
        <section className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-[#064E3B] px-6 py-6 text-white sm:flex-row sm:items-center sm:px-8">
            <div>
              <h2 className="text-xl font-bold leading-snug sm:text-2xl">আগে দেখে নিন, তারপর খুলুন</h2>
              <p className="mt-1 text-sm text-emerald-100/85">
                অ্যাকাউন্ট ছাড়াই সভাপতি থেকে সদস্য — ৬টি পদবীর আসল ড্যাশবোর্ড ঘুরে দেখুন।
              </p>
            </div>
            <a
              href="/demo"
              className="tap-scale inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-5 text-sm font-bold text-[#064E3B] transition-colors hover:bg-emerald-50"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>ডেমো দেখুন</span>
            </a>
          </div>
        </section>
      )}

      {/* CONDITIONAL SELL MODE PRICING (Hidden unless sellModeEnabled && pricingVisible) */}
      {showPricingEffective && (
        <section id="pricing" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
                ক্লাবের জন্য সহজ প্যাকেজসমূহ
              </h2>
              <p className="mt-1.5 text-sm text-[#47635A] dark:text-emerald-100/75">{memberFreeNote}</p>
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

          {!plansReady ? (
            <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-72 animate-pulse rounded-2xl border border-[#10231C]/8 bg-white/70 dark:border-white/10 dark:bg-[#0D1E18]/70"
                />
              ))}
            </div>
          ) : activePlans.length === 0 ? (
            <div className="mt-7 rounded-2xl border border-dashed border-[#10231C]/15 bg-white px-6 py-10 text-center dark:border-white/15 dark:bg-[#0D1E18]">
              <p className="text-sm font-semibold text-[#10231C] dark:text-white">
                এখনো কোনো প্যাকেজ চালু করা হয়নি।
              </p>
              <p className="mt-1 text-xs text-[#47635A] dark:text-emerald-100/70">
                অ্যাডমিন প্যানেল থেকে প্যাকেজ যুক্ত ও চালু করলে এখানে সাথে সাথে দেখা যাবে।
              </p>
            </div>
          ) : (
          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
            {activePlans.map((plan, idx) => {
              const isPopular = plan.popular ?? (plan.id === 'standard' || (activePlans.length === 3 && idx === 1));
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
                    কিনুন
                  </Link>
                </article>
              );
            })}
          </div>
          )}
        </section>
      )}

      {/* REAL APPROVED CMS TESTIMONIALS ONLY */}
      {sections.testimonials !== false && testimonials.length > 0 && (
        <section className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
            ক্লাবগুলোর বাস্তব অভিজ্ঞতা
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {testimonials.map((t) => {
              const stars = Math.max(1, Math.min(5, Number(t.rating || 5)));
              return (
                <article
                  key={t.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#10231C]/8 bg-white p-6 dark:border-white/10 dark:bg-[#0D1E18]"
                >
                  <div>
                    <div className="mb-3 flex items-center gap-0.5 text-amber-500" aria-label={`${toBanglaDigits(stars)} তারকা`}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${i < stars ? 'fill-amber-400 text-amber-500' : 'text-slate-200 dark:text-white/15'}`}
                        />
                      ))}
                    </div>
                    <p className="text-sm leading-relaxed text-[#10231C] dark:text-emerald-50">“{t.body}”</p>
                  </div>
                  <div className="mt-4 border-t border-[#10231C]/8 pt-3 dark:border-white/10">
                    <p className="text-sm font-bold text-[#065F46] dark:text-emerald-400">{t.title}</p>
                    {t.subtitle && (
                      <p className="text-xs text-[#47635A] dark:text-emerald-100/65">{t.subtitle}</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* FAQ SECTION (#faq): Balanced 2-Column Accordion Grid */}
      {sections.faq !== false && (
      <section id="faq" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl dark:text-white">
            সাধারণ প্রশ্নোত্তর
          </h2>
        </div>

        <div className="mt-6 grid grid-cols-1 items-start gap-3 md:grid-cols-2">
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
                  className="flex min-h-[54px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-sm font-semibold text-[#10231C] transition-colors hover:bg-[#F6FAF8] sm:text-[15px] dark:text-white dark:hover:bg-white/5"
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
      </section>
      )}

      {/* COMPACT FINAL CTA */}
      {sections.demoCta !== false && (
      <section className="mx-auto max-w-[1200px] px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-[#059669]/20 bg-[#ECFDF5]/80 p-6 sm:flex-row sm:items-center sm:p-8 dark:border-emerald-400/20 dark:bg-[#0D211A]">
          <div>
            <h2 className="text-xl font-bold leading-snug text-[#10231C] sm:text-2xl dark:text-white">
              আজই আপনার ক্লাব গুছিয়ে নিন
            </h2>
            <p className="mt-1 text-sm text-[#47635A] dark:text-emerald-100/80">
              কয়েক মিনিটে নিজের ক্লাব পোর্টাল চালু করুন অথবা ডেমো দেখে শুরু করুন।
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            <Link
              to="/signup"
              className="tap-scale inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#059669] px-6 text-sm font-semibold text-white hover:bg-[#065F46]"
            >
              <span>শুরু করুন</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {demoEnabled && (
              <a
                href="/demo"
                className="tap-scale inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F6FAF8] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
              >
                <Play className="h-4 w-4 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
                <span>ডেমো দেখুন</span>
              </a>
            )}
          </div>
        </div>
      </section>
      )}

      {/* ORGANIZED 4-COLUMN DARK GREEN FOOTER */}
      {sections.footer !== false && (
      <footer className="border-t border-[#064E3B] bg-[#042F24] text-emerald-50">
        <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
            {/* Col 1: Brand Summary & Contact */}
            <div className="lg:col-span-4">
              <div className="flex items-center gap-2.5">
                <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-9 !w-9" alt={`${appName} লোগো`} />
                <span className="text-base font-bold text-white">{appName}</span>
              </div>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-emerald-100/75">
                বাংলাদেশের ক্লাব ও সংগঠনের সদস্য, চাঁদা, তহবিল, নোটিশ, খেলাধুলা ও সামাজিক কাজের একক ডিজিটাল পোর্টাল।
              </p>

              {(platformSettings.supportMobile ||
                platformSettings.supportWhatsapp ||
                platformSettings.supportFacebook) && (
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-emerald-200/90">
                  {platformSettings.supportMobile && (
                    <a
                      href={`tel:${platformSettings.supportMobile}`}
                      className="inline-flex items-center gap-1 hover:text-white"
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
                      className="hover:text-white"
                    >
                      WhatsApp
                    </a>
                  )}
                  {platformSettings.supportFacebook && (
                    <a
                      href={platformSettings.supportFacebook}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-white"
                    >
                      Facebook
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Col 2: সুবিধাসমূহ (Matches header navigation) */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-bold tracking-wide text-emerald-300">সুবিধাসমূহ</h3>
              <ul className="mt-3 space-y-2 text-xs text-emerald-100/80">
                <li>
                  <a href="#features" className="hover:text-white">
                    মডিউল ও সুবিধাসমূহ
                  </a>
                </li>
                <li>
                  <a href="#roles" className="hover:text-white">
                    পদবী অনুযায়ী ড্যাশবোর্ড
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-white">
                    কীভাবে চলে
                  </a>
                </li>
                <li>
                  <a href="#club-types" className="hover:text-white">
                    ক্লাবের ধরন
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-white">
                    প্রশ্নোত্তর
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 3: ক্লাব পোর্টাল */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-bold tracking-wide text-emerald-300">ক্লাব পোর্টাল</h3>
              <ul className="mt-3 space-y-2 text-xs text-emerald-100/80">
                <li>
                  <Link to="/create-club" className="hover:text-white">
                    নিজের ক্লাব খুলুন
                  </Link>
                </li>
                <li>
                  <Link to="/join" className="hover:text-white">
                    ক্লাবে যোগ দিন
                  </Link>
                </li>
                {demoEnabled && (
                  <li>
                    <a href="/demo" className="hover:text-white">
                      লাইভ ডেমো দেখুন
                    </a>
                  </li>
                )}
                <li>
                  <Link to="/verify" className="inline-flex items-center gap-1.5 hover:text-white">
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>কার্ড যাচাই</span>
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white">
                    লগইন
                  </Link>
                </li>
              </ul>
            </div>

            {/* Col 4: নীতি */}
            <div className="lg:col-span-2">
              <h3 className="text-xs font-bold tracking-wide text-emerald-300">নীতি ও নিয়ম</h3>
              <ul className="mt-3 space-y-2 text-xs text-emerald-100/80">
                <li>
                  <Link to="/privacy" className="hover:text-white">
                    গোপনীয়তা নীতি
                  </Link>
                </li>
                <li>
                  <Link to="/data-deletion" className="hover:text-white">
                    ডেটা মুছে ফেলার নির্দেশনা
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs text-emerald-100/65 sm:flex-row">
            <p>©{' '}{toBanglaDigits(2026)}{' '}{appName} · সর্বস্বত্ব সংরক্ষিত</p>
            <XadikFooter tone="dark" hideLegalLinks className="py-0" />
          </div>
        </div>
      </footer>
      )}
      {sections.footer === false && (
        <div className="border-t border-[#10231C]/10 py-4 text-center">
          <XadikFooter className="py-0" />
        </div>
      )}
      <PWAInstallBanner />
    </div>
  );
}
