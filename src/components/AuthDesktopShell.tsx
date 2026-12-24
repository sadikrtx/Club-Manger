import { type ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';
import heroClubImg from '../assets/images/club_hero_community_1798129671060.jpg';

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

export function AuthDesktopShell({
  children,
  clubNameBn = DEFAULT_PLATFORM_SETTINGS.appName,
  logoUrl = null,
  tagline = 'সদস্য, চাঁদা, খেলাধুলা ও সামাজিক কাজ — সবকিছু এক জায়গায়, স্বচ্ছ ও সহজভাবে।',
  wideForm = false,
  bottomSlot,
  variant = 'default',
}: AuthDesktopShellProps) {
  const isCommittee = variant === 'committee';

  return (
    <div className="relative z-10 min-h-dvh lg:grid lg:grid-cols-12">
      {/* Desktop Left Authentic Club Photo + Story Panel (≥1024px) */}
      <aside className="relative hidden overflow-hidden bg-[#022C22] text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7">
        <img
          src={heroClubImg}
          alt="ক্লাব সদস্যদের একসাথে আলোচনার দৃশ্য"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Measured scrim for crisp WCAG AA readability */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#022C22]/95 via-[#064E3B]/68 to-[#022C22]/55"
        />

        <div className="relative flex items-center gap-3.5 p-10 xl:p-14">
          <div className="rounded-2xl bg-white p-1.5 shadow-sm">
            <BrandMark logoUrl={logoUrl} size="sm" />
          </div>
          <p className="text-lg font-bold tracking-tight text-white">{clubNameBn}</p>
        </div>

        <div className="relative mt-auto p-10 xl:p-14">
          {isCommittee && (
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-200/35 bg-[#022C22]/55 px-3.5 py-1.5 text-xs font-semibold text-emerald-100 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>কমিটি প্যানেল</span>
            </div>
          )}
          <h1 className="max-w-xl text-4xl font-bold leading-tight text-white [text-wrap:balance] xl:text-[44px]">
            {isCommittee ? 'নিরাপদ কমিটি প্রবেশদ্বার' : 'একসাথে এগিয়ে চলার ডিজিটাল ঠিকানা'}
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-emerald-50/92">
            {isCommittee
              ? 'অনুমোদিত দায়িত্বশীলদের জন্য অনুমোদন, হিসাব, নোটিশ ও ক্লাব পরিচালনার একক প্যানেল।'
              : tagline}
          </p>
        </div>
      </aside>

      {/* Right Form Panel (also handles full mobile layout) */}
      <div className="flex min-h-dvh flex-col justify-center px-4 pb-20 pt-6 sm:items-center sm:py-10 lg:col-span-6 lg:px-10 lg:py-12 xl:col-span-5 xl:px-14">
        <div
          className={`mx-auto w-full ${
            wideForm ? 'max-w-[500px] lg:max-w-[600px]' : 'max-w-[440px]'
          }`}
        >
          {children}
        </div>
        {bottomSlot}
      </div>
    </div>
  );
}
