import { type ReactNode } from 'react';
import { HeartHandshake, Lock, ShieldCheck, Users, Wallet } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

interface AuthDesktopShellProps {
  children: ReactNode;
  clubNameBn?: string;
  clubNameEn?: string;
  logoUrl?: string | null;
  tagline?: string;
  wideForm?: boolean;
  bottomSlot?: ReactNode;
  variant?: 'default' | 'committee';
}

const FEATURES = [
  {
    icon: Users,
    title: 'সদস্য ও কমিটি',
    desc: 'সদস্য তালিকা, পরিচয়পত্র, আবেদন ও ভূমিকা ব্যবস্থাপনা',
  },
  {
    icon: Wallet,
    title: 'তহবিল হিসাব',
    desc: 'মাসিক চাঁদা, আয়-ব্যয় অনুমোদন ও স্বচ্ছ রিপোর্ট',
  },
  {
    icon: HeartHandshake,
    title: 'খেলা ও সামাজিক কাজ',
    desc: 'টুর্নামেন্ট, রক্তদাতা, সাহায্যের কেস ও ক্লাবের কার্যক্রম',
  },
];

const COMMITTEE_FEATURES = [
  {
    icon: ShieldCheck,
    title: 'ভূমিকাভিত্তিক নিয়ন্ত্রণ',
    desc: 'সভাপতি, সাধারণ সম্পাদক, ক্যাশিয়ার ও সম্পাদকদের আলাদা দায়িত্ব',
  },
  {
    icon: Lock,
    title: 'নিরাপদ প্রবেশ ও যাচাই',
    desc: 'একক অ্যাকাউন্ট সংযোগ, পাসওয়ার্ড নিরাপত্তা ও Gmail স্থানান্তর সুবিধা',
  },
  {
    icon: Wallet,
    title: 'অনুমোদন ও স্বচ্ছ হিসাব',
    desc: 'চাঁদা, ব্যয় অনুমোদন, নোটিশ ও ক্লাব কার্যক্রম পরিচালনা',
  },
];

export function AuthDesktopShell({
  children,
  clubNameBn = DEFAULT_PLATFORM_SETTINGS.appName,
  clubNameEn = DEFAULT_PLATFORM_SETTINGS.appName,
  logoUrl = null,
  tagline = 'একসাথে এগিয়ে চলার, স্বচ্ছ হিসাব ও সামাজিক উন্নয়নের ডিজিটাল ক্লাব প্ল্যাটফর্ম।',
  wideForm = false,
  bottomSlot,
  variant = 'default',
}: AuthDesktopShellProps) {
  const isCommittee = variant === 'committee';
  const items = isCommittee ? COMMITTEE_FEATURES : FEATURES;
  const panelGradient = isCommittee
    ? 'from-[#022C22] via-[#064E3B] to-[#047857]'
    : 'from-[#064E3B] via-[#065F46] to-[#0D9488]';

  return (
    <div className="relative z-10 min-h-dvh lg:grid lg:grid-cols-2">
      {/* Desktop Left Emerald Brand Panel (≥1024px only) */}
      <aside
        className={`relative hidden overflow-hidden bg-gradient-to-br ${panelGradient} p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16`}
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full bg-emerald-300/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-4">
          <div className="rounded-2xl bg-white/95 p-1.5 shadow-lg">
            <BrandMark logoUrl={logoUrl} size="md" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-bold leading-snug text-white">{clubNameBn}</p>
            <p className="text-xs text-emerald-200/90">
              {isCommittee ? 'কমিটি প্যানেল প্রবেশপথ' : 'ডিজিটাল ক্লাব ব্যবস্থাপনা'}
            </p>
          </div>
        </div>

        <div className="relative my-auto py-10">
          {isCommittee && (
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-white/10 px-3.5 py-1.5 text-xs font-bold tracking-wide text-emerald-100">
              <ShieldCheck className="h-4 w-4" />
              <span>কমিটি প্যানেল</span>
            </div>
          )}
          <h1 className="max-w-lg text-4xl font-bold leading-tight text-white xl:text-[42px]">
            {isCommittee ? 'নিরাপদ কমিটি প্রবেশদ্বার' : 'স্বচ্ছ ও সহজ ক্লাব পরিচালনা'}
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-emerald-50/95">
            {isCommittee
              ? 'সভাপতি, সাধারণ সম্পাদক, ক্যাশিয়ার, ক্রীড়া সম্পাদক ও সমাজকল্যাণ সম্পাদকের জন্য আলাদা প্রবেশদ্বার।'
              : tagline}
          </p>

          <div className="mt-10 space-y-5">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/12 text-emerald-100">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-base font-bold text-white">{item.title}</p>
                    <p className="mt-0.5 text-sm leading-snug text-emerald-100/85">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative text-xs text-emerald-100/75">
          {isCommittee
            ? 'অনুমোদিত কমিটি সদস্যদের নিরাপদ প্যানেল'
            : 'সদস্যদের জন্য নিরাপদ ও স্বচ্ছ পোর্টাল'}
        </p>
      </aside>

      {/* Right Form Panel (also handles full mobile layout unchanged) */}
      <div className="min-h-dvh overflow-y-auto px-4 pb-28 pt-5 sm:flex sm:flex-col sm:items-center sm:justify-center sm:py-8 lg:px-10 lg:pb-10 lg:pt-10 xl:px-14">
        <div
          className={`mx-auto w-full ${
            wideForm ? 'max-w-[460px] lg:max-w-[680px]' : 'max-w-md'
          }`}
        >
          {children}
        </div>
        {bottomSlot}
      </div>
    </div>
  );
}
