import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Building2,
  ChevronDown,
  Compass,
  Eye,
  EyeOff,
  KeyRound,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';
import heroClubImg from '../assets/images/club_hero_community_1798129671060.jpg';

export type AuthShellVariant = 'default' | 'committee' | 'admin' | 'signup' | 'join' | 'create';

interface AuthDesktopShellProps {
  children: ReactNode;
  clubNameBn?: string;
  clubNameEn?: string;
  logoUrl?: string | null;
  monogram?: string;
  tagline?: string;
  wideForm?: boolean;
  bottomSlot?: ReactNode;
  variant?: AuthShellVariant;
}

const VARIANT_RAIL: Record<
  AuthShellVariant,
  {
    scrim: string;
    bg: string;
    headline: string;
    roleLabel: string;
    badgeCls: string;
    Icon: typeof Users;
  }
> = {
  default: {
    scrim: 'from-[#022C22]/94 via-[#064E3B]/72 to-[#022C22]/62',
    bg: 'bg-[#022C22]',
    headline: 'সদস্যদের সহজ ডিজিটাল পোর্টাল',
    roleLabel: 'সদস্য পোর্টাল',
    badgeCls: 'border-emerald-200/35 bg-[#022C22]/60 text-emerald-100',
    Icon: Users,
  },
  committee: {
    scrim: 'from-[#0A2E2A]/95 via-[#0F4C45]/78 to-[#072220]/68',
    bg: 'bg-[#0A2E2A]',
    headline: 'কমিটি পরিচালনা প্যানেল',
    roleLabel: 'কমিটি প্যানেল',
    badgeCls: 'border-amber-200/40 bg-amber-950/45 text-amber-100',
    Icon: BadgeCheck,
  },
  admin: {
    scrim: 'from-[#090E17]/97 via-[#0F172A]/88 to-[#090E17]/82',
    bg: 'bg-[#090E17]',
    headline: 'সুপার অ্যাডমিন নিয়ন্ত্রণ কক্ষ',
    roleLabel: 'সুপার অ্যাডমিন',
    badgeCls: 'border-slate-500/45 bg-slate-950/75 text-slate-100',
    Icon: Shield,
  },
  signup: {
    scrim: 'from-[#022C22]/94 via-[#064E3B]/72 to-[#022C22]/62',
    bg: 'bg-[#022C22]',
    headline: 'সহজে শুরু করুন নতুন অ্যাকাউন্ট',
    roleLabel: 'নতুন নিবন্ধন',
    badgeCls: 'border-emerald-200/35 bg-[#022C22]/60 text-emerald-100',
    Icon: UserPlus,
  },
  join: {
    scrim: 'from-[#042F2E]/94 via-[#0F766E]/72 to-[#042F2E]/62',
    bg: 'bg-[#042F2E]',
    headline: 'আপনার পছন্দের ক্লাব খুঁজে নিন',
    roleLabel: 'ক্লাবে যোগ দিন',
    badgeCls: 'border-teal-200/35 bg-teal-950/60 text-teal-100',
    Icon: Compass,
  },
  create: {
    scrim: 'from-[#022C22]/94 via-[#064E3B]/72 to-[#022C22]/62',
    bg: 'bg-[#022C22]',
    headline: 'নিজের ক্লাবের জন্য আলাদা স্পেস',
    roleLabel: 'নতুন ক্লাব',
    badgeCls: 'border-emerald-200/35 bg-[#022C22]/60 text-emerald-100',
    Icon: Building2,
  },
};

export function AuthDesktopShell({
  children,
  clubNameBn = DEFAULT_PLATFORM_SETTINGS.appName,
  logoUrl = null,
  monogram,
  tagline = 'ক্লাবের সদস্য, হিসাব ও কার্যক্রম এক জায়গায়।',
  wideForm = false,
  bottomSlot,
  variant = 'default',
}: AuthDesktopShellProps) {
  const rail = VARIANT_RAIL[variant] ?? VARIANT_RAIL.default;
  const RailIcon = rail.Icon;

  return (
    <div className="relative z-10 min-h-dvh bg-[#F4F7F6] lg:flex">
      {/* Desktop Left Photo + Brand Rail (strictly <= 40% width, hidden on mobile) */}
      <aside
        className={`relative hidden shrink-0 overflow-hidden text-white lg:flex lg:w-[38%] xl:w-[40%] lg:flex-col lg:justify-between ${rail.bg}`}
      >
        <img
          src={heroClubImg}
          alt={clubNameBn}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-t ${rail.scrim}`}
        />

        <div className="relative flex items-center gap-3 p-9 xl:p-12">
          <div className="rounded-2xl bg-white p-1.5 shadow-sm">
            <BrandMark logoUrl={logoUrl} monogram={monogram} size="sm" alt={clubNameBn} />
          </div>
          <span className="truncate text-lg font-bold tracking-tight text-white">{clubNameBn}</span>
        </div>

        <div className="relative mt-auto p-9 xl:p-12">
          <div
            className={`mb-3.5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold backdrop-blur-sm ${rail.badgeCls}`}
          >
            <RailIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{rail.roleLabel}</span>
          </div>
          <h2 className="max-w-md text-3xl font-bold leading-snug text-white [text-wrap:balance] xl:text-4xl">
            {rail.headline}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85">
            {tagline}
          </p>
        </div>
      </aside>

      {/* Right Centered Auth Card Container */}
      <main className="flex min-h-dvh flex-1 flex-col justify-center px-4 py-6 sm:items-center sm:py-10 lg:px-10">
        <div
          className={`mx-auto w-full ${
            wideForm ? 'max-w-[540px] lg:max-w-[600px]' : 'max-w-[424px] sm:max-w-[440px]'
          }`}
        >
          {children}
        </div>
        {bottomSlot}
      </main>
    </div>
  );
}

export type GateRoleType = 'member' | 'committee' | 'admin' | 'signup' | 'join' | 'create' | 'forgot';

const ROLE_PILLS: Record<
  GateRoleType,
  { label: string; cls: string; Icon: typeof Users }
> = {
  member: {
    label: 'সদস্য',
    cls: 'border-emerald-200 bg-emerald-50 text-[#065F46]',
    Icon: Users,
  },
  committee: {
    label: 'কমিটি',
    cls: 'border-amber-200 bg-amber-50 text-amber-900',
    Icon: BadgeCheck,
  },
  admin: {
    label: 'সুপার অ্যাডমিন',
    cls: 'border-slate-800 bg-slate-900 text-white',
    Icon: Shield,
  },
  signup: {
    label: 'নিবন্ধন',
    cls: 'border-emerald-200 bg-emerald-50 text-[#065F46]',
    Icon: UserPlus,
  },
  join: {
    label: 'ক্লাবে যোগ',
    cls: 'border-teal-200 bg-teal-50 text-teal-900',
    Icon: Compass,
  },
  create: {
    label: 'নতুন ক্লাব',
    cls: 'border-emerald-200 bg-emerald-50 text-[#065F46]',
    Icon: Building2,
  },
  forgot: {
    label: 'পাসওয়ার্ড রিসেট',
    cls: 'border-slate-200 bg-slate-100 text-slate-800',
    Icon: KeyRound,
  },
};

export function AuthGateCard({
  children,
  variant = 'default',
}: {
  children: ReactNode;
  variant?: AuthShellVariant;
}) {
  const isAdmin = variant === 'admin';
  return (
    <div
      className={`mx-auto w-full max-w-[440px] rounded-[24px] border bg-white p-6 shadow-sm sm:p-8 ${
        isAdmin ? 'border-slate-900/20 shadow-md ring-1 ring-slate-900/5' : 'border-[#10231C]/10'
      }`}
    >
      {children}
    </div>
  );
}

export function AuthGateHeader({
  role,
  title,
  subtitle,
  brandName = DEFAULT_PLATFORM_SETTINGS.appName,
  logoUrl = null,
  monogram,
}: {
  role: GateRoleType;
  title: string;
  subtitle: string;
  brandName?: string;
  logoUrl?: string | null;
  monogram?: string;
}) {
  const pill = ROLE_PILLS[role];
  const PillIcon = pill.Icon;
  return (
    <div className="flex flex-col items-start">
      {/* Mobile-only logo (desktop displays ONE logo in the left rail) */}
      <div className="mb-4 flex items-center gap-2.5 lg:hidden">
        <BrandMark logoUrl={logoUrl} monogram={monogram} size="sm" alt={brandName} />
        <span className="truncate text-sm font-bold text-[#10231C]">{brandName}</span>
      </div>

      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${pill.cls}`}
      >
        <PillIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{pill.label}</span>
      </span>

      <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#10231C]">{title}</h1>
      <p className="mt-1 text-sm text-[#47635A]">{subtitle}</p>
    </div>
  );
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  onBlur,
  placeholder = 'পাসওয়ার্ড লিখুন',
  autoComplete = 'current-password',
  disabled = false,
  error,
  rightAction,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  error?: string;
  rightAction?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-semibold text-[#10231C]">
          {label}
        </label>
        {rightAction}
      </div>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
          placeholder={placeholder}
          disabled={disabled}
          className={`min-h-[48px] w-full rounded-xl border bg-white pl-4 pr-12 text-sm text-[#10231C] placeholder:text-[#47635A]/55 focus:outline-none focus:ring-2 ${
            error
              ? 'border-rose-500 focus:ring-rose-200'
              : 'border-[#10231C]/15 focus:border-[#059669] focus:ring-[#059669]/15'
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
          className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#47635A] hover:bg-[#F3F6F5]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs font-medium text-rose-700">{error}</p>}
    </div>
  );
}

export function AuthLoginSwitcher({
  currentGate,
  basePrefix = '',
  isSpecificClub = false,
}: {
  currentGate: 'member' | 'committee' | 'admin';
  basePrefix?: string;
  isSpecificClub?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const options = [
    currentGate !== 'member'
      ? { to: `${basePrefix}/login`, label: 'সদস্য লগইন' }
      : null,
    currentGate !== 'committee'
      ? { to: `${basePrefix}/committee-login`, label: 'কমিটি লগইন' }
      : null,
    currentGate !== 'admin' && !isSpecificClub
      ? { to: '/admin-login', label: 'সুপার অ্যাডমিন' }
      : null,
    currentGate !== 'admin'
      ? { to: `${basePrefix}/signup`, label: 'নতুন অ্যাকাউন্ট' }
      : null,
    !isSpecificClub && currentGate !== 'admin'
      ? { to: '/join', label: 'ক্লাব খুঁজুন' }
      : null,
  ].filter((item): item is { to: string; label: string } => Boolean(item));

  return (
    <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-semibold text-[#47635A] hover:bg-[#F3F6F5] hover:text-[#065F46]"
      >
        <span>অন্য লগইন?</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
          {options.map((opt) => (
            <Link
              key={opt.to}
              to={opt.to}
              className="inline-flex min-h-[36px] items-center rounded-lg border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#10231C] hover:border-[#059669]/35 hover:bg-emerald-50 hover:text-[#065F46]"
            >
              {opt.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function AuthCardSkeletonBody() {
  return (
    <div className="space-y-4 py-1" aria-hidden="true">
      <div className="space-y-2">
        <div className="h-6 w-24 animate-pulse rounded-full bg-slate-200" />
        <div className="h-7 w-44 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-4 w-56 animate-pulse rounded-lg bg-slate-100" />
      </div>
      <div className="space-y-3 pt-2">
        <div className="space-y-1.5">
          <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
        </div>
        <div className="space-y-1.5">
          <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
        </div>
        <div className="h-12 w-full animate-pulse rounded-xl bg-emerald-100/80" />
      </div>
    </div>
  );
}

export function AuthGateSkeleton({ variant = 'default' }: { variant?: AuthShellVariant }) {
  return (
    <AuthDesktopShell variant={variant}>
      <AuthGateCard variant={variant}>
        <AuthCardSkeletonBody />
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
