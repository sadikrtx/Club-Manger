import { useState } from 'react';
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
  Sparkles,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { usePlatform } from '../context/PlatformContext';
import { toBanglaDigits } from '../lib/format';
import { OWNER_CLUB_SLUG } from '../types/platform';

const FEATURES = [
  {
    icon: Users,
    title: 'সদস্য ও কমিটি',
    desc: 'সদস্য তালিকা, কমিটি ভূমিকা, QR পরিচয়পত্র ও অনলাইন আবেদন লিংক প্রতিটি ক্লাবের জন্য আলাদা।',
    tone: 'bg-emerald-100 text-[#065F46]',
  },
  {
    icon: Wallet,
    title: 'তহবিল হিসাব',
    desc: 'মাসিক চাঁদা, বকেয়া, একাধিক তহবিল ও অনুমোদনসহ স্বচ্ছ আয়-ব্যয়ের হিসাব।',
    tone: 'bg-teal-100 text-teal-800',
  },
  {
    icon: Megaphone,
    title: 'নোটিশ ও মিটিং',
    desc: 'গুরুত্বপূর্ণ নোটিশ, সভার উপস্থিতি, সিদ্ধান্ত ও অনুস্মারক এক জায়গায়।',
    tone: 'bg-sky-100 text-sky-800',
  },
  {
    icon: Trophy,
    title: 'খেলা ও টুর্নামেন্ট',
    desc: 'ম্যাচ ফলাফল, দল, পয়েন্ট টেবিল, নকআউট ও খেলার সরঞ্জাম ব্যবস্থাপনা।',
    tone: 'bg-amber-100 text-amber-800',
  },
  {
    icon: HeartHandshake,
    title: 'সামাজিক কাজ ও রক্তদান',
    desc: 'রক্তদাতা ডিরেক্টরি, সাহায্যের কেস ও ক্লাবের সামাজিক কার্যক্রমের রেকর্ড।',
    tone: 'bg-rose-100 text-rose-800',
  },
  {
    icon: MessageCircle,
    title: 'চ্যাট',
    desc: 'ক্লাবের সাধারণ ও কমিটি সদস্যদের জন্য নিরাপদ ও আলাদা অভ্যন্তরীণ চ্যাট।',
    tone: 'bg-indigo-100 text-indigo-800',
  },
];

export function LandingPage() {
  const { platformSettings, platformLogoUrl, plans } = usePlatform();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  const activePlans = plans.filter((p) => p.isActive);

  if (platformSettings.landingEnabled === false) {
    return (
      <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-4 py-10">
        <div className="glass-surface mx-auto w-full max-w-lg rounded-[28px] p-6 text-center shadow-2xl sm:p-8">
          <div className="mx-auto flex w-fit items-center justify-center rounded-2xl bg-white p-2 shadow-sm ring-1 ring-[#065F46]/10">
            <BrandMark logoUrl={platformLogoUrl} size="lg" />
          </div>
          <p className="mt-4 text-xs font-bold tracking-wide text-[#059669]">
            {platformSettings.appName}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold leading-snug text-[#064E3B] sm:text-3xl">
            {platformSettings.landingOffTitle || 'শীঘ্রই আসছে নতুন রূপে'}
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#47635A]">
            {platformSettings.landingOffMessage ||
              'পাবলিক ল্যান্ডিং পেজটি এখন বন্ধ আছে। তবে সকল নিবন্ধিত ক্লাবের সদস্য ও কমিটির লগইন সম্পূর্ণ চালু আছে।'}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Link
              to="/login"
              className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-md hover:bg-[#065F46]"
            >
              <Users className="h-4.5 w-4.5" />
              <span>সদস্য লগইন</span>
            </Link>
            <Link
              to="/committee-login"
              className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#022C22] px-4 text-sm font-bold text-white shadow-md hover:bg-[#064E3B]"
            >
              <ShieldCheck className="h-4.5 w-4.5" />
              <span>কমিটি লগইন</span>
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[#065F46]/10 pt-4 text-xs font-semibold text-[#47635A]">
            <Link to="/verify" className="inline-flex items-center gap-1.5 hover:text-[#065F46]">
              <QrCode className="h-4 w-4 text-[#059669]" />
              <span>সদস্য কার্ড যাচাই</span>
            </Link>
            <Link to="/admin-login" className="hover:text-[#065F46]">
              সুপার অ্যাডমিন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-dvh overflow-x-clip pb-16">
      {/* Opaque sticky top bar */}
      <header className="sticky top-0 z-30 border-b border-[#065F46]/12 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-md sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-9 !w-9" />
            <div className="min-w-0">
              <p className="truncate text-base font-bold leading-tight text-[#065F46]">
                {platformSettings.appName}
              </p>
              <p className="hidden truncate text-[11px] text-[#47635A] sm:block">
                {platformSettings.tagline}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/login"
              className="tap-scale inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 sm:text-sm"
            >
              লগইন
            </Link>
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-[#065F46] sm:text-sm"
            >
              ক্লাব খুলুন
            </Link>
          </div>
        </div>
      </header>

      {/* Maintenance banner (if enabled by Super Admin) */}
      {platformSettings.maintenanceMode && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-10">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-950">
            {platformSettings.maintenanceMessage}
          </div>
        </div>
      )}

      {/* Split Desktop Hero / Mobile-first Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-10 pt-6 sm:px-6 sm:pt-10 lg:grid lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-10 lg:py-14">
        <div className="space-y-5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#059669]/25 bg-white/80 px-3.5 py-1.5 text-xs font-bold text-[#065F46] shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-[#059669]" />
            <span>৭ দিনের ফ্রি ট্রায়াল — যেকোনো ক্লাবের জন্য</span>
          </div>

          <h1 className="text-balance text-3xl font-extrabold leading-tight text-[#064E3B] sm:text-4xl lg:text-[46px]">
            {platformSettings.heroTitle}
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-[#47635A] sm:text-base">
            {platformSettings.heroSubtitle}
          </p>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            <Link
              to="/create-club"
              className="tap-scale inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-6 text-base font-bold text-white shadow-lg shadow-[#059669]/25 hover:bg-[#065F46]"
            >
              <Building2 className="h-5 w-5" />
              <span>৭ দিন ফ্রি শুরু করুন</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#pricing"
              className="tap-scale inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#065F46]/20 bg-white/90 px-6 text-sm font-bold text-[#065F46] hover:bg-white"
            >
              <span>প্যাকেজ দেখুন</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-semibold text-[#47635A]">
            <Link to="/committee-login" className="inline-flex items-center gap-1.5 hover:text-[#065F46]">
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
              <span>কমিটি লগইন</span>
            </Link>
            <Link to="/verify" className="inline-flex items-center gap-1.5 hover:text-[#065F46]">
              <QrCode className="h-4 w-4 text-[#059669]" />
              <span>সদস্য কার্ড যাচাই</span>
            </Link>
            <Link to={`/c/${OWNER_CLUB_SLUG}`} className="inline-flex items-center gap-1.5 hover:text-[#065F46]">
              <Users className="h-4 w-4 text-[#059669]" />
              <span>বানবাড়িয়া আবেদন লিংক</span>
            </Link>
          </div>
        </div>

        {/* Right visual preview panel (real structure, zero fake numbers/testimonials) */}
        <div className="mt-8 lg:mt-0">
          <div className="overflow-hidden rounded-[28px] border border-white/80 bg-gradient-to-br from-[#022C22] via-[#064E3B] to-[#0D9488] p-6 text-white shadow-2xl sm:p-8">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white/95 p-1.5">
                <BrandMark logoUrl={platformLogoUrl} size="md" />
              </div>
              <div>
                <p className="text-lg font-bold text-white">{platformSettings.appName}</p>
                <p className="text-xs text-emerald-100/90">সম্পূর্ণ আলাদা ও নিরাপদ মাল্টি-ক্লাব প্ল্যাটফর্ম</p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <ShieldCheck className="h-5 w-5 text-emerald-200" />
                <p className="mt-2 text-sm font-bold">সম্পূর্ণ ডেটা পৃথকীকরণ</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/85">
                  কোনো ক্লাব কখনো অন্য ক্লাবের সদস্য, তহবিল বা চ্যাট দেখতে পারে না।
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <QrCode className="h-5 w-5 text-emerald-200" />
                <p className="mt-2 text-sm font-bold">প্রতি ক্লাবের নিজস্ব লিংক</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/85">
                  প্রতিটি ক্লাবের জন্য আলাদা `/c/slug` সদস্য আবেদন ও QR যাচাই পেজ।
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md sm:col-span-2">
                <Wallet className="h-5 w-5 text-emerald-200" />
                <p className="mt-2 text-sm font-bold">৭ দিনের ফ্রি ট্রায়াল, নিরাপদ সংরক্ষণ</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/85">
                  মেয়াদ শেষ হলেও ক্লাবের কোনো ডেটা কখনো মুছে ফেলা হয় না — যেকোনো সময় নবায়ন করে পুনরায় কাজ চালু করুন।
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Sections */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-[#064E3B] sm:text-3xl">
            ক্লাব পরিচালনার সব সুবিধা এক অ্যাপে
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[#47635A]">
            খেলাধুলা, সামাজিক, ছাত্র বা যেকোনো সংগঠনের দৈনন্দিন কাজের জন্য তৈরি।
          </p>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <article
                key={f.title}
                className="glass-surface rounded-[24px] p-5 transition-transform hover:-translate-y-0.5"
              >
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${f.tone}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-[#10231C]">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#47635A]">{f.desc}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Pricing Section (live from Super Admin plans) */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-[#064E3B] sm:text-3xl">
            সহজ ও স্বচ্ছ প্যাকেজসমূহ
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[#47635A]">
            শুরুতে ৭ দিন সম্পূর্ণ ফ্রি ট্রায়াল। বার্ষিক প্যাকেজে ২ মাস ফ্রি।
          </p>

          <div className="mx-auto mt-5 inline-flex rounded-2xl border border-[#065F46]/15 bg-white/80 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors sm:text-sm ${
                billingCycle === 'monthly'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#47635A] hover:text-[#065F46]'
              }`}
            >
              মাসিক
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors sm:text-sm ${
                billingCycle === 'yearly'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#47635A] hover:text-[#065F46]'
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
              { label: `সর্বোচ্চ ${toBanglaDigits(plan.memberLimit)} জন সদস্য`, enabled: true },
              { label: 'নিজস্ব আবেদন লিংক (/c/slug)', enabled: plan.features.customSlug },
              { label: 'টুর্নামেন্ট ও খেলা ব্যবস্থাপনা', enabled: plan.features.tournament },
              { label: 'SMS (নিজস্ব SendX কী সংযোগ করলে চালু)', enabled: plan.features.sms },
              { label: 'গ্যালারি স্টোরেজ', enabled: plan.features.galleryStorage },
              { label: 'অনলাইন পেমেন্ট (নিজস্ব PayVerify কী)', enabled: plan.features.onlinePayment },
            ];

            return (
              <article
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-[26px] p-6 transition-shadow ${
                  isPopular
                    ? 'border-2 border-[#059669] bg-white shadow-xl ring-4 ring-[#059669]/10'
                    : 'glass-surface'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xl font-bold text-[#10231C]">{plan.name}</h3>
                      <p className="mt-0.5 text-xs font-semibold text-[#059669]">{bnSubtitle}</p>
                    </div>
                    {isPopular && (
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-[#059669] px-3 py-1 text-[11px] font-bold text-white shadow-sm">
                        সবচেয়ে জনপ্রিয়
                      </span>
                    )}
                  </div>
                  <div className="mt-5 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold tabular-nums text-[#064E3B]">
                      ৳{toBanglaDigits(price)}
                    </span>
                    <span className="text-xs font-semibold text-[#47635A]">
                      / {billingCycle === 'yearly' ? 'বছর' : 'মাস'}
                    </span>
                  </div>

                  <ul className="mt-5 space-y-2.5">
                    {featureRows.map((row) => (
                      <li
                        key={row.label}
                        className={`flex items-center gap-2 text-xs font-medium ${
                          row.enabled ? 'text-[#10231C]' : 'text-[#47635A]/50 line-through'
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
                  className={`tap-scale mt-6 flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-bold ${
                    isPopular
                      ? 'bg-[#059669] text-white hover:bg-[#065F46]'
                      : 'border border-[#065F46]/20 bg-emerald-50 text-[#065F46] hover:bg-emerald-100'
                  }`}
                >
                  {plan.name} শুরু করুন
                </Link>
              </article>
            );
          })}
        </div>

        {/* Honest payment note */}
        <p className="mx-auto mt-6 max-w-2xl rounded-2xl border border-[#059669]/20 bg-emerald-50/75 px-4 py-3 text-center text-xs leading-relaxed text-[#065F46]">
          <strong>পেমেন্ট নোট:</strong> ৭ দিনের ফ্রি ট্রায়ালের জন্য কোনো কার্ড বা অগ্রিম পেমেন্ট লাগবে না। সাবস্ক্রিপশন নবায়নের সময় বিকাশ / নগদ / ব্যাংক ট্রান্সফারের মাধ্যমে যাচাইকৃতভাবে পেমেন্ট সম্পন্ন করা যায়।
        </p>
      </section>

      {/* FAQ Section */}
      <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-[#064E3B] sm:text-3xl">সাধারণ প্রশ্নোত্তর</h2>
          <p className="mt-1.5 text-sm text-[#47635A]">ক্লাব খোলার আগে জেনে নিন জরুরি তথ্য</p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            {
              q: 'আমাদের ক্লাবের ডেটা কি নিরাপদ ও আলাদা থাকবে?',
              a: 'হ্যাঁ। প্রতিটি ক্লাবের সদস্য, তহবিল হিসাব, চ্যাট ও ছবি সম্পূর্ণ আলাদা ডেটাবেস নিয়মে সংরক্ষিত থাকে — অন্য কোনো ক্লাব তা দেখতে পারে না।',
            },
            {
              q: 'ফ্রি ট্রায়াল শেষ হলে কি ডেটা মুছে যাবে?',
              a: 'কখনোই না। ট্রায়াল বা সাবস্ক্রিপশন মেয়াদ শেষ হলেও আপনার ক্লাবের সব হিসাব ও সদস্যের তথ্য নিরাপদ থাকে; নবায়ন করলেই আবার চালু হবে।',
            },
            {
              q: 'কমিটি ও সাধারণ সদস্যের লগইন কি আলাদা?',
              a: 'হ্যাঁ। সাধারণ সদস্যরা সদস্য লগইন দিয়ে ঢোকেন এবং সভাপতি/কমিটি সদস্যদের জন্য আলাদা কমিটি লগইন প্যানেল রয়েছে।',
            },
            {
              q: 'SMS সুবিধা কীভাবে কাজ করে?',
              a: 'প্রতিটি ক্লাব নিজস্ব SendX BD অ্যাকাউন্ট সংযোগ করে চাঁদার তাগাদা, সভার নোটিশ ও জরুরি রক্তের SMS পাঠাতে পারে।',
            },
          ].map((item) => (
            <article key={item.q} className="glass-surface rounded-[22px] p-5">
              <h3 className="text-sm font-bold text-[#10231C]">{item.q}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#47635A]">{item.a}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Footer with editable support links + XADIK credit */}
      <footer className="mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="glass-surface rounded-[24px] px-5 py-5">
          <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
            <div>
              <p className="text-sm font-bold text-[#065F46]">{platformSettings.appName}</p>
              <p className="text-xs text-[#47635A]">{platformSettings.tagline}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-[#065F46]">
              {platformSettings.supportMobile && (
                <a
                  href={`tel:${platformSettings.supportMobile}`}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white px-3 py-2 shadow-sm hover:bg-emerald-50"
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
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white px-3 py-2 shadow-sm hover:bg-emerald-50"
                >
                  <span>WhatsApp</span>
                </a>
              )}
              {platformSettings.supportFacebook && (
                <a
                  href={platformSettings.supportFacebook}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white px-3 py-2 shadow-sm hover:bg-emerald-50"
                >
                  <span>Facebook</span>
                </a>
              )}
              <Link
                to="/admin-login"
                className="inline-flex min-h-[40px] items-center rounded-xl px-2.5 py-2 text-[#47635A]/80 hover:text-[#065F46]"
              >
                প্ল্যাটফর্ম অ্যাডমিন
              </Link>
            </div>
          </div>

          <div className="mt-4 border-t border-[#065F46]/10 pt-3 text-center">
            <a
              href="https://xadik-bd.web.app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-wide text-[#47635A]/85 transition-colors hover:text-[#065F46]"
            >
              <span>&lt;/&gt;</span>
              <span>Developed by</span>
              <span className="font-bold text-[#065F46]">XADIK</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
