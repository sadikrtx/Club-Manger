import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  HeartHandshake,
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
import type { PlatformCmsItem } from '../types/features2';
import heroClubImg from '../assets/images/club_hero_community_1798129671060.jpg';
import sportsMatchImg from '../assets/images/club_sports_match_1798129674118.jpg';
import socialServiceImg from '../assets/images/club_social_service_1798129671555.jpg';

const FEATURES = [
  {
    icon: Users,
    title: 'সদস্য ও কমিটি',
    desc: 'সদস্য তালিকা, কমিটি পদবি, QR পরিচয়পত্র ও অনলাইন আবেদন প্রতিটি ক্লাবের জন্য আলাদা।',
  },
  {
    icon: Wallet,
    title: 'স্বচ্ছ তহবিল হিসাব',
    desc: 'মাসিক চাঁদা, বকেয়া তালিকা, একাধিক তহবিল ও অনুমোদনসহ সম্পূর্ণ আয়-ব্যয়ের হিসাব।',
  },
  {
    icon: Megaphone,
    title: 'নোটিশ ও সভা',
    desc: 'জরুরি নোটিশ, সভার উপস্থিতি, পড়ার রসিদ ও গুরুত্বপূর্ণ সিদ্ধান্ত এক জায়গায়।',
  },
  {
    icon: Trophy,
    title: 'খেলা ও টুর্নামেন্ট',
    desc: 'ম্যাচ ফলাফল, দল, পয়েন্ট টেবিল, নকআউট ও খেলার সরঞ্জাম ব্যবস্থাপনা।',
  },
  {
    icon: HeartHandshake,
    title: 'সামাজিক কাজ ও রক্তদান',
    desc: 'রক্তদাতা ডিরেক্টরি, সাহায্যের কেস ও ক্লাবের সামাজিক কার্যক্রমের রেকর্ড।',
  },
  {
    icon: MessageCircle,
    title: 'নিরাপদ চ্যাট',
    desc: 'সাধারণ সদস্য ও কমিটির জন্য আলাদা ও গোপনীয় অভ্যন্তরীণ চ্যাট রুম।',
  },
];

const HOW_IT_WORKS = [
  {
    step: '০১',
    title: 'ক্লাব তৈরি করুন',
    desc: 'ক্লাবের নাম, ঠিকানা ও লোগো দিয়ে ২ মিনিটে আপনার আলাদা ক্লাব পোর্টাল খুলুন।',
  },
  {
    step: '০২',
    title: 'সদস্য ও কমিটি যুক্ত করুন',
    desc: 'নিজস্ব আবেদন লিংক শেয়ার করুন বা সরাসরি সদস্য যোগ করে পদবি নির্ধারণ করুন।',
  },
  {
    step: '০৩',
    title: 'চাঁদা ও কার্যক্রম চালান',
    desc: 'প্রতিদিন চাঁদা আদায়, হিসাব, নোটিশ, খেলা ও সামাজিক কাজের স্বচ্ছ হিসাব রাখুন।',
  },
];

interface LandingPageProps {
  initialSection?: 'pricing';
}

export function LandingPage({ initialSection }: LandingPageProps) {
  const { platformSettings, platformLogoUrl, plans } = usePlatform();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [chartVisible, setChartVisible] = useState(false);
  const [cmsItems, setCmsItems] = useState<PlatformCmsItem[]>([]);
  const mockupRef = useRef<HTMLDivElement>(null);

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
        /* keep default FAQ fallback */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (initialSection === 'pricing') {
      const el = document.getElementById('pricing');
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth' }));
      }
    }
  }, [initialSection]);

  useEffect(() => {
    const node = mockupRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setChartVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setChartVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  const activePlans = plans.filter((p) => p.isActive);

  if (platformSettings.landingEnabled === false) {
    return (
      <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-4 py-10">
        <div className="list-card mx-auto w-full max-w-lg rounded-[24px] p-6 text-center sm:p-8">
          <div className="mx-auto flex w-fit items-center justify-center rounded-2xl bg-[#ECFDF5] p-2.5">
            <BrandMark logoUrl={platformLogoUrl} size="lg" />
          </div>
          <h1 className="mt-5 text-2xl font-bold leading-snug text-[#10231C] sm:text-3xl">
            {platformSettings.landingOffTitle || 'শীঘ্রই আসছে নতুন রূপে'}
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#47635A]">
            {platformSettings.landingOffMessage ||
              'পাবলিক পেজটি সাময়িকভাবে বন্ধ আছে। নিবন্ধিত ক্লাবের সদস্য ও কমিটির লগইন সম্পূর্ণ চালু রয়েছে।'}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <Link
              to="/join"
              className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-semibold text-white hover:bg-[#065F46]"
            >
              <Users className="h-4 w-4" />
              <span>ক্লাবে যোগ দিন</span>
            </Link>
            <Link
              to="/login"
              className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <Users className="h-4 w-4 text-[#059669]" />
              <span>সদস্য লগইন</span>
            </Link>
            <Link
              to="/committee-login"
              className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
              <span>কমিটি লগইন</span>
            </Link>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-[#10231C]/8 pt-4 text-xs font-medium text-[#47635A]">
            <Link to="/verify" className="hover:text-[#059669]">
              সদস্য কার্ড যাচাই
            </Link>
            <Link to="/admin-login" className="hover:text-[#059669]">
              অ্যাডমিন লগইন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-dvh overflow-x-clip bg-[#F4F7F6] pb-20 sm:pb-12">
      {/* Opaque 3-Zone Top Bar */}
      <header className="header-opaque sticky top-0 z-30 rounded-none border-x-0 border-t-0 px-4 sm:px-6 lg:px-10">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-9 !w-9" />
            <span className="text-base font-bold tracking-tight text-[#10231C]">
              {platformSettings.appName}
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#47635A] md:flex">
            <a href="#features" className="whitespace-nowrap hover:text-[#10231C]">
              সুবিধাসমূহ
            </a>
            <a href="#how-it-works" className="whitespace-nowrap hover:text-[#10231C]">
              কীভাবে কাজ করে
            </a>
            <a href="#pricing" className="whitespace-nowrap hover:text-[#10231C]">
              প্যাকেজ
            </a>
            <a href="#faq" className="whitespace-nowrap hover:text-[#10231C]">
              প্রশ্নোত্তর
            </a>
          </nav>

          <div className="flex shrink-0 items-center">
            <Link
              to="/login"
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#ECFDF5] hover:text-[#065F46]"
            >
              লগইন
            </Link>
          </div>
        </div>
      </header>

      {/* Maintenance banner (if enabled) */}
      {platformSettings.maintenanceMode && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-10">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-medium text-amber-900">
            {platformSettings.maintenanceMessage}
          </div>
        </div>
      )}

      {/* Hero Split: Single Clear Promise + Real Dashboard Device Mockup & Club Photo */}
      <section className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-10 lg:py-16">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold tracking-wide text-[#059669]">
            ৭ দিনের ফ্রি ট্রায়াল · কার্ড লাগবে না
          </p>

          <h1 className="mt-3 text-3xl font-bold leading-tight text-[#10231C] [text-wrap:balance] sm:text-4xl lg:text-[44px]">
            {platformSettings.heroTitle}
          </h1>

          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#47635A] sm:text-base">
            {platformSettings.heroSubtitle}
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/join"
              className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 text-sm font-semibold text-white hover:bg-[#065F46]"
            >
              <Users className="h-4 w-4" />
              <span>ক্লাবে যোগ দিন</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#10231C]/15 bg-white px-6 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <Building2 className="h-4 w-4 text-[#059669]" />
              <span>নতুন ক্লাব খুলুন</span>
            </Link>
          </div>
          <p className="mt-3 text-xs text-[#47635A]">
            সদস্য হিসেবে যোগ দিতে ক্লাব কোড, নাম বা QR ব্যবহার করুন ·{' '}
            <a href="#pricing" className="font-semibold text-[#065F46] underline-offset-2 hover:underline">
              প্যাকেজ দেখুন
            </a>
          </p>
        </div>

        {/* Right Showcase: Authentic CSS-Built Bangla Dashboard Preview Mockup (single preview badge) */}
        <div ref={mockupRef} className="mt-10 lg:col-span-7 lg:mt-0">
          <div className="relative pb-4 sm:pb-9 sm:pr-4">
            {/* Desktop Dashboard Frame */}
            <div className="overflow-hidden rounded-[24px] border border-[#10231C]/12 bg-white shadow-[0_26px_60px_-20px_rgba(6,95,70,0.24)]">
              {/* Clean Browser Chrome Bar — ONLY নমুনা badge */}
              <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-[#F8FAF9] px-4 py-3">
                <div className="flex items-center gap-2">
                  <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-6 !w-6" />
                  <span className="text-xs font-bold text-[#065F46]">{platformSettings.appName}</span>
                </div>
                <span className="rounded-md border border-[#059669]/25 bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                  নমুনা প্রিভিউ
                </span>
              </div>

              {/* Dashboard App Grid: Sidebar + Stats + Gradient Chart */}
              <div className="grid grid-cols-12 bg-[#F4F7F6]">
                {/* Left Mini Bangla Sidebar */}
                <aside className="col-span-4 hidden flex-col justify-between border-r border-[#10231C]/8 bg-white p-3.5 sm:flex">
                  <div className="space-y-1">
                    {[
                      { label: 'হোম', active: true },
                      { label: 'ক্যালেন্ডার', active: false },
                      { label: 'সদস্য তালিকা', active: false },
                      { label: 'হিসাব ও চাঁদা', active: false },
                      { label: 'হাজিরা ও QR', active: false },
                      { label: 'খেলাধুলা', active: false },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className={`rounded-lg px-2.5 py-2 text-xs font-semibold ${
                          row.active
                            ? 'bg-[#059669] text-white'
                            : 'text-[#47635A]'
                        }`}
                      >
                        {row.label}
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl bg-[#ECFDF5]/70 p-2.5 text-[11px] text-[#065F46]">
                    <p className="font-bold">আলাদা ক্লাব ডেটা</p>
                    <p className="text-[#47635A]">সম্পূর্ণ নিরাপদ পোর্টাল</p>
                  </div>
                </aside>

                {/* Main Workspace Canvas: Stats + Gradient Chart + Activity */}
                <div className="col-span-12 space-y-3 p-4 sm:col-span-8">
                  {/* Top Summary Card */}
                  <div className="rounded-2xl bg-gradient-to-br from-[#065F46] to-[#022C22] p-4 text-white">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-emerald-100">
                        তহবিল ও চাঁদা হিসাব
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-200">
                        মাসিক সারসংক্ষেপ
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[11px] text-emerald-100/85">মোট জের</p>
                        <p className="mt-0.5 text-xs font-bold">স্বচ্ছ হিসাব</p>
                      </div>
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[11px] text-emerald-100/85">চাঁদা আদায়</p>
                        <p className="mt-0.5 text-xs font-bold">বিকাশ ও নগদ</p>
                      </div>
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[11px] text-emerald-100/85">হাজিরা</p>
                        <p className="mt-0.5 text-xs font-bold">QR চেক-ইন</p>
                      </div>
                    </div>
                  </div>

                  {/* Gradient Monthly Income vs Expense Chart */}
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                      <span className="text-xs font-bold text-[#10231C]">
                        মাসিক আয়-ব্যয় প্রবণতা
                      </span>
                      <div className="flex items-center gap-3 text-[11px] font-semibold text-[#47635A]">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-t from-[#065F46] to-[#10B981]" /> আয়
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-t from-[#E11D48] to-[#FB7185]" /> ব্যয়
                        </span>
                      </div>
                    </div>

                    <div className="relative pt-4">
                      {/* Peak callout */}
                      <span className="absolute right-1 top-0 rounded-md bg-[#065F46] px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
                        সর্বোচ্চ মাস
                      </span>
                      {/* Dashed gridlines */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 top-4 flex flex-col justify-between" aria-hidden="true">
                        <div className="border-t border-dashed border-[#10231C]/10" />
                        <div className="border-t border-dashed border-[#10231C]/10" />
                        <div className="border-t border-[#10231C]/15" />
                      </div>
                      <div className="relative z-10 grid grid-cols-6 items-end gap-2 pt-2">
                        {[
                          { month: 'জুলা', inPct: 58, outPct: 34 },
                          { month: 'আগ', inPct: 70, outPct: 42 },
                          { month: 'সেপ্টে', inPct: 52, outPct: 28 },
                          { month: 'অক্টো', inPct: 82, outPct: 46 },
                          { month: 'নভে', inPct: 66, outPct: 36 },
                          { month: 'ডিসে', inPct: 96, outPct: 40 },
                        ].map((bar, idx) => (
                          <div key={bar.month} className="flex h-24 items-end justify-center gap-1.5">
                            <div
                              className={`w-3 rounded-t-md bg-gradient-to-t from-[#065F46] to-[#10B981] transition-all duration-700 ease-out sm:w-3.5 ${
                                chartVisible ? 'opacity-100' : 'opacity-0'
                              }`}
                              style={{
                                height: chartVisible ? `${bar.inPct}%` : '4%',
                                transitionDelay: `${idx * 60}ms`,
                              }}
                            />
                            <div
                              className={`w-3 rounded-t-md bg-gradient-to-t from-[#E11D48] to-[#FB7185] transition-all duration-700 ease-out sm:w-3.5 ${
                                chartVisible ? 'opacity-100' : 'opacity-0'
                              }`}
                              style={{
                                height: chartVisible ? `${bar.outPct}%` : '4%',
                                transitionDelay: `${idx * 60 + 40}ms`,
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-1.5 grid grid-cols-6 gap-2 text-center text-[11px] font-semibold text-[#47635A]">
                      {['জুলা', 'আগ', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'].map((m) => (
                        <span key={m}>{m}</span>
                      ))}
                    </div>
                  </div>

                  {/* Actionable Feed Preview */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {[
                      { title: 'মাসিক সভা ও উপস্থিতি', sub: 'QR চেক-ইন ও RSVP' },
                      { title: 'খেলাধুলা ও স্কোরবোর্ড', sub: 'সূচি ও পয়েন্ট টেবিল' },
                    ].map((item) => (
                      <div
                        key={item.title}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/8 bg-white px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#10231C]">{item.title}</p>
                          <p className="truncate text-[11px] text-[#47635A]">{item.sub}</p>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Overlapping Mobile QR Card Preview */}
            <div className="mt-4 rounded-2xl border border-[#10231C]/12 bg-white p-3.5 shadow-lg sm:absolute sm:bottom-0 sm:right-0 sm:mt-0 sm:w-56">
              <div className="flex items-center justify-between border-b border-[#10231C]/8 pb-2">
                <div>
                  <p className="text-[11px] font-bold tracking-wide text-[#059669]">
                    ডিজিটাল সদস্য কার্ড
                  </p>
                  <p className="text-xs font-bold text-[#10231C]">QR যাচাইযোগ্য আইডি</p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46]">
                  <QrCode className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#47635A]">স্ক্যান করে তাৎক্ষণিক যাচাই</span>
                <span className="font-bold text-[#059669]">সক্রিয়</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Authentic Club Life Gallery Strip */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <figure className="list-card overflow-hidden rounded-[20px]">
            <img
              src={heroClubImg}
              alt="বাংলাদেশের তরুণদের ক্লাব সভা ও পরিকল্পনা"
              referrerPolicy="no-referrer"
              className="aspect-[16/10] w-full object-cover object-center"
            />
            <figcaption className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="font-semibold text-[#10231C]">সদস্য সভা ও পরিকল্পনা</span>
              <span className="text-xs text-[#47635A]">কার্যবিবরণী ও সিদ্ধান্ত</span>
            </figcaption>
          </figure>
          <figure className="list-card overflow-hidden rounded-[20px]">
            <img
              src={sportsMatchImg}
              alt="স্থানীয় মাঠে ক্লাবের খেলাধুলা ও দলীয় উদ্‌যাপন"
              referrerPolicy="no-referrer"
              className="aspect-[16/10] w-full object-cover object-center"
            />
            <figcaption className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="font-semibold text-[#10231C]">খেলাধুলা ও টুর্নামেন্ট</span>
              <span className="text-xs text-[#47635A]">পয়েন্ট টেবিল ও স্কোরকার্ড</span>
            </figcaption>
          </figure>
          <figure className="list-card overflow-hidden rounded-[20px]">
            <img
              src={socialServiceImg}
              alt="ক্লাবের স্বেচ্ছাসেবকদের সামাজিক ও শিক্ষামূলক কার্যক্রম"
              referrerPolicy="no-referrer"
              className="aspect-[16/10] w-full object-cover object-center"
            />
            <figcaption className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="font-semibold text-[#10231C]">সামাজিক কাজ ও রক্তদান</span>
              <span className="text-xs text-[#47635A]">রক্তদাতা ও সহায়তার রেকর্ড</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* 3-Step How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl">
            কীভাবে শুরু করবেন
          </h2>
          <p className="mt-1.5 text-sm text-[#47635A]">
            কোনো জটিল সেটআপ নেই — তিনটি সহজ ধাপে ক্লাব অনলাইনে নিয়ে আসুন।
          </p>
        </div>
        <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => (
            <article key={item.step} className="list-card rounded-[20px] p-6">
              <span className="text-xs font-bold tabular-nums text-[#059669]">{item.step}</span>
              <h3 className="mt-2 text-lg font-bold text-[#10231C]">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#47635A]">{item.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Bento Feature Grid */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl">
            এক অ্যাপে ক্লাবের সব কাজ
          </h2>
          <p className="mt-1.5 text-sm text-[#47635A]">
            ছাত্র, ক্রীড়া, সামাজিক ও এলাকার যেকোনো সংগঠনের দৈনন্দিন পরিচালনার জন্য তৈরি।
          </p>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, idx) => {
            const Icon = f.icon;
            const spanClass =
              idx === 0 || idx === 3
                ? 'lg:col-span-2 bg-white'
                : 'lg:col-span-1 bg-white';
            return (
              <article
                key={f.title}
                className={`list-card card-hover rounded-[22px] p-5 ${spanClass} ${
                  idx === 1 ? 'border-[#059669]/20 bg-[#ECFDF5]/40' : ''
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#10231C]">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#47635A]">{f.desc}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Pricing Section (Member Limit First, Plain Bangla, Zero Jargon) */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl">
              সহজ ও স্বচ্ছ প্যাকেজসমূহ
            </h2>
            <p className="mt-1.5 text-sm text-[#47635A]">
              শুরুতে ৭ দিন ফ্রি ট্রায়াল। বার্ষিক প্যাকেজে ২ মাস ফ্রি।
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[#10231C]/10 bg-white p-1">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm ${
                billingCycle === 'monthly'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              মাসিক
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm ${
                billingCycle === 'yearly'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#47635A] hover:text-[#10231C]'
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
            const bnSubtitle =
              plan.id === 'starter' || plan.name.toLowerCase().includes('starter')
                ? 'ছোট ও নতুন ক্লাবের জন্য'
                : plan.id === 'standard' || plan.name.toLowerCase().includes('standard')
                  ? 'সক্রিয় ও মাঝারি ক্লাবের জন্য'
                  : plan.id === 'pro' || plan.name.toLowerCase().includes('pro')
                    ? 'বড় ও পূর্ণাঙ্গ সংগঠনের জন্য'
                    : 'আপনার ক্লাবের জন্য উপযোগী';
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
                className={`flex flex-col justify-between rounded-[20px] p-6 ${
                  isPopular
                    ? 'border-2 border-[#059669] bg-white shadow-sm'
                    : 'list-card'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-[#10231C]">{getPlanNameBn(plan.name)}</h3>
                      <p className="mt-0.5 text-xs text-[#47635A]">{bnSubtitle}</p>
                    </div>
                    {isPopular && (
                      <span className="shrink-0 whitespace-nowrap text-xs font-bold text-[#059669]">
                        জনপ্রিয়
                      </span>
                    )}
                  </div>

                  {/* Highlight Member Limit First */}
                  <div className="mt-4 rounded-xl bg-[#ECFDF5] px-3.5 py-2.5">
                    <p className="text-xs text-[#065F46]">সদস্য সীমা</p>
                    <p className="text-base font-bold tabular-nums text-[#065F46]">
                      {formatMemberLimitBn(plan.memberLimit)}
                    </p>
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-bold tabular-nums text-[#10231C]">
                      ৳{toBanglaDigits(price)}
                    </span>
                    <span className="text-xs font-medium text-[#47635A]">
                      / {billingCycle === 'yearly' ? 'বছর' : 'মাস'}
                    </span>
                  </div>

                  <ul className="mt-5 space-y-2.5 border-t border-[#10231C]/8 pt-4">
                    {featureRows.map((row) => (
                      <li
                        key={row.label}
                        className={`flex items-center gap-2 text-xs font-medium ${
                          row.enabled ? 'text-[#10231C]' : 'text-[#47635A]/45 line-through'
                        }`}
                      >
                        <Check
                          className={`h-4 w-4 shrink-0 ${
                            row.enabled ? 'text-[#059669]' : 'text-slate-300'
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
                      : 'border border-[#10231C]/15 bg-white text-[#10231C] hover:bg-[#F3F6F5]'
                  }`}
                >
                  {getPlanNameBn(plan.name)} শুরু করুন
                </Link>
              </article>
            );
          })}
        </div>

        <p className="mt-5 text-xs leading-relaxed text-[#47635A]">
          ৭ দিনের ফ্রি ট্রায়ালের জন্য কোনো অগ্রিম পেমেন্ট লাগবে না। মেয়াদ শেষে বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে নবায়ন করা যায় — আপনার কোনো ডেটা কখনো মুছে ফেলা হয় না।
        </p>
      </section>

      {/* Testimonials Section (renders only when real active items exist in Super Admin CMS) */}
      {(() => {
        const testimonials = cmsItems.filter((i) => i.kind === 'testimonial');
        if (testimonials.length === 0) return null;
        return (
          <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl">ক্লাবগুলোর অভিজ্ঞতা</h2>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              {testimonials.map((t) => (
                <article key={t.id} className="list-card flex flex-col justify-between rounded-[20px] p-5">
                  <p className="text-sm leading-relaxed text-[#10231C]">“{t.body}”</p>
                  <div className="mt-4 border-t border-[#10231C]/8 pt-3">
                    <p className="text-sm font-bold text-[#065F46]">{t.title}</p>
                    {t.subtitle && <p className="text-xs text-[#47635A]">{t.subtitle}</p>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })()}

      {/* FAQ Section */}
      <section id="faq" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold text-[#10231C] sm:text-3xl">সাধারণ প্রশ্নোত্তর</h2>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(() => {
            const cmsFaqs = cmsItems.filter((i) => i.kind === 'faq');
            const displayFaqs =
              cmsFaqs.length > 0
                ? cmsFaqs.map((f) => ({ q: f.title, a: f.body }))
                : [
                    {
                      q: 'আমাদের ক্লাবের ডেটা কি নিরাপদ ও আলাদা থাকবে?',
                      a: 'হ্যাঁ। প্রতিটি ক্লাবের সদস্য, তহবিল হিসাব, চ্যাট ও ছবি সম্পূর্ণ আলাদাভাবে সংরক্ষিত থাকে — অন্য কোনো ক্লাব তা দেখতে পারে না।',
                    },
                    {
                      q: 'ফ্রি ট্রায়াল শেষ হলে কি ডেটা মুছে যাবে?',
                      a: 'কখনোই না। মেয়াদ শেষ হলেও আপনার ক্লাবের সব হিসাব ও সদস্যের তথ্য নিরাপদ থাকে; নবায়ন করলেই আবার চালু হবে।',
                    },
                    {
                      q: 'কমিটি ও সাধারণ সদস্যের লগইন কি আলাদা?',
                      a: 'হ্যাঁ। সাধারণ সদস্যরা সদস্য লগইন দিয়ে ঢোকেন এবং সভাপতি ও কমিটির জন্য আলাদা কমিটি লগইন রয়েছে।',
                    },
                    {
                      q: 'SMS সুবিধা কীভাবে কাজ করে?',
                      a: 'প্রতিটি ক্লাব নিজস্ব SMS সংযোগ চালু করে চাঁদার তাগাদা, সভার নোটিশ ও জরুরি রক্তের ডাক পাঠাতে পারে।',
                    },
                  ];
            return displayFaqs.map((item) => (
              <article key={item.q} className="list-card rounded-[20px] p-5">
                <h3 className="text-sm font-bold text-[#10231C]">{item.q}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#47635A]">{item.a}</p>
              </article>
            ));
          })()}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="mx-auto mt-10 max-w-7xl border-t border-[#10231C]/8 px-4 pt-8 sm:px-6 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-8 !w-8" />
            <span className="text-sm font-bold text-[#10231C]">{platformSettings.appName}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#47635A]">
            <Link to="/verify" className="inline-flex items-center gap-1 hover:text-[#059669]">
              <QrCode className="h-3.5 w-3.5" />
              <span>কার্ড যাচাই</span>
            </Link>
            <Link to="/committee-login" className="hover:text-[#059669]">
              কমিটি লগইন
            </Link>
            <Link to="/admin-login" className="hover:text-[#059669]">
              অ্যাডমিন
            </Link>
            {platformSettings.supportMobile && (
              <a
                href={`tel:${platformSettings.supportMobile}`}
                className="inline-flex items-center gap-1 hover:text-[#059669]"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>{platformSettings.supportMobile}</span>
              </a>
            )}
            {platformSettings.supportWhatsapp && (
              <a
                href={`https://wa.me/${platformSettings.supportWhatsapp.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#059669]"
              >
                WhatsApp
              </a>
            )}
            {platformSettings.supportFacebook && (
              <a
                href={platformSettings.supportFacebook}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#059669]"
              >
                Facebook
              </a>
            )}
          </div>
        </div>
      </footer>

      {/* Compact Sticky Mobile CTA Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#10231C]/10 bg-white/95 px-4 py-2.5 backdrop-blur-md sm:hidden">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#10231C]">৭ দিন ফ্রি ট্রায়াল</p>
            <p className="truncate text-[11px] text-[#47635A]">কার্ড ছাড়াই শুরু করুন</p>
          </div>
          <Link
            to="/create-club"
            className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
          >
            <span>ক্লাব খুলুন</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
