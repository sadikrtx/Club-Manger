import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ChevronDown,
  Compass,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Shield,
  ShieldCheck,
  UserPlus,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { XadikFooter } from './XadikFooter';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';
import heroClubImg from '../assets/images/club_hero_community_1798129671060.webp';

export type AuthShellVariant = 'default' | 'committee' | 'admin' | 'signup' | 'join' | 'create';
export type GateRoleType = 'member' | 'committee' | 'admin' | 'signup' | 'join' | 'create' | 'forgot';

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
  mobileRole?: GateRoleType;
  hideRolePill?: boolean;
  hideFooter?: boolean;
}

const VARIANT_RAIL: Record<
  AuthShellVariant,
  {
    meshGradient: string;
    mobileHeaderGradient: string;
    scrim: string;
    orbPrimary: string;
    orbSecondary: string;
    headline: string;
    roleLabel: string;
    pillCls: string;
    Icon: LucideIcon;
    defaultRole: GateRoleType;
  }
> = {
  default: {
    meshGradient: 'from-[#022C22] via-[#064E3B] to-[#047857]',
    mobileHeaderGradient: 'from-[#022C22] via-[#065F46] to-[#059669]',
    scrim: 'from-[#022C22]/96 via-[#064E3B]/72 to-[#022C22]/80',
    orbPrimary: 'bg-emerald-400/25',
    orbSecondary: 'bg-teal-300/15',
    headline: 'সদস্যদের সহজ ডিজিটাল পোর্টাল',
    roleLabel: 'সদস্য',
    pillCls: 'border-emerald-200/35 bg-white/12 text-emerald-50',
    Icon: Users,
    defaultRole: 'member',
  },
  committee: {
    meshGradient: 'from-[#072623] via-[#0F4C45] to-[#115E59]',
    mobileHeaderGradient: 'from-[#0A2E2A] via-[#0F4C45] to-[#B45309]/85',
    scrim: 'from-[#072623]/96 via-[#0F4C45]/75 to-[#072623]/82',
    orbPrimary: 'bg-amber-400/22',
    orbSecondary: 'bg-emerald-400/16',
    headline: 'কমিটি পরিচালনা প্যানেল',
    roleLabel: 'কমিটি',
    pillCls: 'border-amber-300/45 bg-amber-500/20 text-amber-50',
    Icon: BadgeCheck,
    defaultRole: 'committee',
  },
  admin: {
    meshGradient: 'from-[#040914] via-[#071522] to-[#062B24]',
    mobileHeaderGradient: 'from-[#040914] via-[#071522] to-[#062B24]',
    scrim: 'from-[#040914]/97 via-[#071522]/88 to-[#040914]/88',
    orbPrimary: 'bg-amber-400/20',
    orbSecondary: 'bg-emerald-500/20',
    headline: 'সুপার অ্যাডমিন নিয়ন্ত্রণ কক্ষ',
    roleLabel: 'সুপার অ্যাডমিন',
    pillCls: 'border-amber-400/45 bg-amber-500/15 text-amber-100',
    Icon: Shield,
    defaultRole: 'admin',
  },
  signup: {
    meshGradient: 'from-[#022C22] via-[#065F46] to-[#059669]',
    mobileHeaderGradient: 'from-[#022C22] via-[#065F46] to-[#059669]',
    scrim: 'from-[#022C22]/96 via-[#064E3B]/72 to-[#022C22]/80',
    orbPrimary: 'bg-emerald-400/25',
    orbSecondary: 'bg-sky-400/15',
    headline: 'সহজে শুরু করুন নতুন অ্যাকাউন্ট',
    roleLabel: 'নিবন্ধন',
    pillCls: 'border-emerald-200/35 bg-white/12 text-emerald-50',
    Icon: UserPlus,
    defaultRole: 'signup',
  },
  join: {
    meshGradient: 'from-[#042F2E] via-[#0F766E] to-[#065F46]',
    mobileHeaderGradient: 'from-[#042F2E] via-[#0F766E] to-[#059669]',
    scrim: 'from-[#042F2E]/96 via-[#0F766E]/72 to-[#042F2E]/82',
    orbPrimary: 'bg-teal-300/25',
    orbSecondary: 'bg-emerald-400/18',
    headline: 'আপনার পছন্দের ক্লাব খুঁজে নিন',
    roleLabel: 'ক্লাবে যোগ',
    pillCls: 'border-teal-200/40 bg-white/12 text-teal-50',
    Icon: Compass,
    defaultRole: 'join',
  },
  create: {
    meshGradient: 'from-[#022C22] via-[#064E3B] to-[#047857]',
    mobileHeaderGradient: 'from-[#022C22] via-[#065F46] to-[#059669]',
    scrim: 'from-[#022C22]/96 via-[#064E3B]/72 to-[#022C22]/80',
    orbPrimary: 'bg-emerald-400/25',
    orbSecondary: 'bg-amber-300/15',
    headline: 'নিজের ক্লাবের জন্য আলাদা স্পেস',
    roleLabel: 'নতুন ক্লাব',
    pillCls: 'border-emerald-200/35 bg-white/12 text-emerald-50',
    Icon: Building2,
    defaultRole: 'create',
  },
};

const ROLE_PILLS: Record<
  GateRoleType,
  { label: string; cls: string; Icon: LucideIcon }
> = {
  member: {
    label: 'সদস্য',
    cls: 'border-emerald-500/25 bg-gradient-to-r from-emerald-500/15 to-teal-500/15 text-[#065F46] dark:border-emerald-400/30 dark:from-emerald-500/25 dark:to-teal-500/20 dark:text-emerald-200',
    Icon: Users,
  },
  committee: {
    label: 'কমিটি',
    cls: 'border-amber-500/30 bg-gradient-to-r from-amber-500/18 to-orange-500/12 text-amber-900 dark:border-amber-400/35 dark:from-amber-500/25 dark:to-orange-500/15 dark:text-amber-200',
    Icon: BadgeCheck,
  },
  admin: {
    label: 'সুপার অ্যাডমিন',
    cls: 'border-amber-400/45 bg-gradient-to-r from-slate-900 via-[#0F172A] to-[#1E3A8A] text-amber-100 shadow-xs dark:border-amber-400/50',
    Icon: Shield,
  },
  signup: {
    label: 'নিবন্ধন',
    cls: 'border-emerald-500/25 bg-gradient-to-r from-emerald-500/15 to-teal-500/15 text-[#065F46] dark:border-emerald-400/30 dark:from-emerald-500/25 dark:to-teal-500/20 dark:text-emerald-200',
    Icon: UserPlus,
  },
  join: {
    label: 'ক্লাবে যোগ',
    cls: 'border-teal-500/25 bg-gradient-to-r from-teal-500/15 to-emerald-500/15 text-teal-900 dark:border-teal-400/30 dark:from-teal-500/25 dark:to-emerald-500/20 dark:text-teal-200',
    Icon: Compass,
  },
  create: {
    label: 'নতুন ক্লাব',
    cls: 'border-emerald-500/25 bg-gradient-to-r from-emerald-500/15 to-teal-500/15 text-[#065F46] dark:border-emerald-400/30 dark:from-emerald-500/25 dark:to-teal-500/20 dark:text-emerald-200',
    Icon: Building2,
  },
  forgot: {
    label: 'পাসওয়ার্ড রিসেট',
    cls: 'border-slate-500/25 bg-gradient-to-r from-slate-500/15 to-emerald-500/12 text-slate-800 dark:border-slate-400/30 dark:from-slate-600/30 dark:to-emerald-600/20 dark:text-slate-100',
    Icon: KeyRound,
  },
};

const TRUST_POINTS = [
  { Icon: ShieldCheck, text: 'নিরাপদ এনক্রিপ্টেড ডেটা' },
  { Icon: Zap, text: 'তাৎক্ষণিক হিসাব ও অনুমোদন' },
  { Icon: CheckCircle2, text: 'স্বচ্ছ ক্লাব পরিচালনা' },
];

export function AuthDesktopShell({
  children,
  clubNameBn = DEFAULT_PLATFORM_SETTINGS.appName,
  logoUrl = null,
  monogram,
  tagline = 'ক্লাবের সদস্য, হিসাব ও কার্যক্রম এক জায়গায়।',
  wideForm = false,
  bottomSlot,
  variant = 'default',
  mobileRole,
  hideRolePill = false,
  hideFooter = false,
}: AuthDesktopShellProps) {
  const rail = VARIANT_RAIL[variant] ?? VARIANT_RAIL.default;
  const activeRole = mobileRole ?? rail.defaultRole;
  const activeRoleMeta = ROLE_PILLS[activeRole];
  const MobileRoleIcon = activeRoleMeta.Icon;

  const isAdmin = variant === 'admin';

  return (
    <div
      className={`relative z-10 min-h-dvh lg:flex ${
        isAdmin
          ? 'dark bg-[#050C17] text-slate-100'
          : 'bg-[#F3F7F5] dark:bg-[#06130F]'
      }`}
    >
      {/* Desktop Left Photo Rail (<= 42% width) */}
      <aside
        className={`relative hidden shrink-0 overflow-hidden bg-gradient-to-br text-white lg:flex lg:w-[40%] xl:w-[42%] lg:flex-col lg:justify-between ${rail.meshGradient}`}
      >
        <img
          src={heroClubImg}
          alt={clubNameBn}
          width={800}
          height={1000}
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 h-full w-full object-cover object-center ${
            hideRolePill ? 'opacity-45' : 'opacity-55 mix-blend-luminosity'
          }`}
        />
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-t ${rail.scrim}`}
        />
        {!hideRolePill && (
          <>
            <div aria-hidden="true" className="auth-dot-pattern absolute inset-0 opacity-45" />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full blur-3xl ${rail.orbPrimary}`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-16 -right-16 h-80 w-80 rounded-full blur-3xl ${rail.orbSecondary}`}
            />
          </>
        )}

        {/* Top Brand Mark */}
        <div className="relative p-10 xl:p-12">
          <div className="inline-flex max-w-full items-center gap-3">
            <div className="rounded-xl bg-white p-1 shadow-sm">
              <BrandMark logoUrl={logoUrl} monogram={monogram} size="sm" className="!h-8 !w-8" alt={clubNameBn} />
            </div>
            <span className="truncate text-lg font-bold tracking-tight text-white">{clubNameBn}</span>
          </div>
        </div>

        {/* Bottom Headline + Subtle Tagline */}
        <div className="relative mt-auto space-y-6 p-10 xl:p-12">
          <div>
            {!hideRolePill && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-sm ${rail.pillCls}`}
              >
                <MobileRoleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{activeRoleMeta.label}</span>
              </span>
            )}
            <h2
              className={`max-w-md text-3xl font-bold leading-snug text-white [text-wrap:balance] xl:text-[38px] ${
                hideRolePill ? '' : 'mt-4'
              }`}
            >
              {hideRolePill ? clubNameBn : rail.headline}
            </h2>
            <p className="mt-2.5 max-w-md text-sm leading-relaxed text-white/80">
              {tagline}
            </p>
          </div>

          {!hideRolePill && (
            <ul className="space-y-2 border-t border-white/15 pt-4 text-xs font-medium text-white/90">
              {TRUST_POINTS.map(({ Icon, text }) => (
                <li key={text} className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/12 text-emerald-200 backdrop-blur-xs">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Right Column (Mobile Header + Clean Sheet / Desktop Centered Form) */}
      <div
        className={`relative flex min-h-dvh flex-1 flex-col overflow-x-hidden ${
          isAdmin
            ? 'bg-gradient-to-br from-[#060E1A] via-[#081722] to-[#061E1B]'
            : hideRolePill
              ? 'bg-[#FFFFFF] lg:bg-[#F6F8F7] dark:bg-[#071510]'
              : ''
        }`}
      >
        {isAdmin && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 top-10 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-amber-400/8 blur-3xl"
            />
          </>
        )}
        {!wideForm && (
          <header
            className={`relative overflow-hidden bg-gradient-to-br text-white lg:hidden ${rail.mobileHeaderGradient} ${
              hideRolePill ? 'px-5 pb-12 pt-9' : 'px-4 pb-11 pt-5'
            }`}
          >
            {!hideRolePill && (
              <>
                <div aria-hidden="true" className="auth-dot-pattern absolute inset-0 opacity-35" />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full blur-2xl ${rail.orbPrimary}`}
                />
              </>
            )}
            <div
              className={`relative mx-auto flex max-w-[440px] items-center gap-3 ${
                hideRolePill ? 'justify-center' : 'justify-between'
              }`}
            >
              <div
                className={
                  hideRolePill
                    ? 'inline-flex min-w-0 items-center gap-3'
                    : 'inline-flex min-w-0 items-center gap-2.5 rounded-2xl border border-white/20 bg-white/12 px-3 py-1.5 backdrop-blur-md'
                }
              >
                <div className={hideRolePill ? 'rounded-xl bg-white p-1 shadow-sm' : 'rounded-lg bg-white p-0.5 shadow-xs'}>
                  <BrandMark
                    logoUrl={logoUrl}
                    monogram={monogram}
                    size="sm"
                    className={hideRolePill ? '!h-8 !w-8' : '!h-7 !w-7'}
                    alt={clubNameBn}
                  />
                </div>
                <span className={`truncate font-bold text-white ${hideRolePill ? 'text-lg' : 'text-sm'}`}>
                  {clubNameBn}
                </span>
              </div>
              {!hideRolePill && (
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-md ${rail.pillCls}`}
                >
                  <MobileRoleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activeRoleMeta.label}</span>
                </span>
              )}
            </div>
          </header>
        )}

        <main
          className={`flex flex-1 flex-col justify-between lg:px-10 lg:pb-4 lg:pt-10 ${
            wideForm
              ? 'px-4 pb-2 pt-6 sm:pt-10'
              : hideRolePill
                ? '-mt-6 px-0 pb-2 pt-0 lg:mt-0'
                : '-mt-6 px-4 pb-2 pt-0 lg:mt-0'
          }`}
        >
          <div
            className={`mx-auto my-auto w-full ${
              wideForm
                ? 'max-w-[540px] lg:max-w-[600px]'
                : hideRolePill
                  ? 'max-w-full lg:max-w-[420px]'
                  : 'max-w-[424px] sm:max-w-[440px]'
            }`}
          >
            {children}
          </div>
          {bottomSlot}
          {!hideFooter && (
            <XadikFooter
              tone={isAdmin ? 'dark' : 'auto'}
              className={hideRolePill ? 'mt-4 px-5 lg:mt-6 lg:px-0' : 'mt-5'}
            />
          )}
        </main>
      </div>
    </div>
  );
}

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
      className={`auth-card-enter mx-auto w-full max-w-[440px] rounded-[28px] border bg-white/94 p-6 backdrop-blur-xl sm:rounded-3xl sm:p-8 ${
        isAdmin
          ? 'border-slate-900/15 shadow-[0_20px_50px_-16px_rgba(15,23,42,0.28)] ring-1 ring-slate-900/5 dark:border-amber-400/20 dark:bg-[#0B1222]/94 dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.75)]'
          : 'border-white/85 shadow-[0_20px_50px_-16px_rgba(6,95,70,0.2)] dark:border-emerald-200/12 dark:bg-[#0C2119]/94 dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.7)]'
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
      <span
        className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold lg:inline-flex ${pill.cls}`}
      >
        <PillIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{pill.label}</span>
      </span>

      <h1 className="text-2xl font-bold tracking-tight text-[#10231C] dark:text-white lg:mt-3">
        {title}
      </h1>
      <p className="mt-1 text-sm text-[#47635A] dark:text-emerald-100/75">{subtitle}</p>
    </div>
  );
}

export function AuthErrorAlert({ message }: { message: string }) {
  return (
    <div
      key={message}
      role="alert"
      className="auth-shake flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/95 px-3.5 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/55 dark:text-rose-200"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
      <span>{message}</span>
    </div>
  );
}

export function IconInputField({
  id,
  label,
  icon: Icon,
  type = 'text',
  inputMode,
  autoComplete,
  maxLength,
  value,
  onChange,
  onBlur,
  placeholder,
  disabled = false,
  error,
  inputClassName = '',
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  type?: string;
  inputMode?: 'text' | 'email' | 'tel' | 'url';
  autoComplete?: string;
  maxLength?: number;
  value: string;
  onChange: (value: string) => void;
  onBlur?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  inputClassName?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
        {label}
      </label>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]/80 dark:text-emerald-200/60"
          aria-hidden="true"
        />
        <input
          id={id}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
          placeholder={placeholder}
          disabled={disabled}
          className={`min-h-[50px] w-full rounded-2xl border bg-white/95 pl-10 pr-4 text-sm text-[#10231C] transition-shadow placeholder:text-[#47635A]/55 focus:outline-none focus:ring-4 dark:bg-[#081712]/90 dark:text-emerald-50 dark:placeholder:text-emerald-100/40 ${
            error
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-[#10231C]/12 focus:border-[#059669] focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20'
          } ${inputClassName}`}
        />
      </div>
      {error && <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-400">{error}</p>}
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
        <label htmlFor={id} className="block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
          {label}
        </label>
        {rightAction}
      </div>
      <div className="relative">
        <Lock
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]/80 dark:text-emerald-200/60"
          aria-hidden="true"
        />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
          placeholder={placeholder}
          disabled={disabled}
          className={`min-h-[50px] w-full rounded-2xl border bg-white/95 pl-10 pr-12 text-sm text-[#10231C] transition-shadow placeholder:text-[#47635A]/55 focus:outline-none focus:ring-4 dark:bg-[#081712]/90 dark:text-emerald-50 dark:placeholder:text-emerald-100/40 ${
            error
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-[#10231C]/12 focus:border-[#059669] focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20'
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
          className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A] transition-all duration-150 hover:bg-[#F3F6F5] active:scale-90 dark:text-emerald-200/75 dark:hover:bg-white/10"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-400">{error}</p>}
    </div>
  );
}

export function AuthPrimaryButton({
  type = 'submit',
  onClick,
  disabled = false,
  loading = false,
  success = false,
  icon: Icon,
  label,
  loadingLabel,
}: {
  type?: 'submit' | 'button';
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  success?: boolean;
  icon?: LucideIcon;
  label: string;
  loadingLabel?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-sm font-semibold text-white shadow-lg shadow-[#059669]/25 transition-all duration-200 hover:-translate-y-0.5 hover:from-[#047857] hover:to-[#065F46] hover:shadow-xl hover:shadow-[#059669]/30 active:translate-y-0 active:scale-[0.99] disabled:opacity-60 disabled:hover:translate-y-0"
    >
      {success ? (
        <CheckCircle2 className="auth-check-pop h-4.5 w-4.5" aria-hidden="true" />
      ) : loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />
      ) : Icon ? (
        <Icon className="h-4 w-4" aria-hidden="true" />
      ) : null}
      <span>{loading && loadingLabel ? loadingLabel : label}</span>
    </button>
  );
}

export function AuthGoogleButton({
  onClick,
  disabled = false,
  loading = false,
  label = 'Google',
  iconOnly = false,
}: {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-label="Google"
      title="Google"
      className={
        iconOnly
          ? 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#10231C]/12 bg-white shadow-sm transition-all duration-150 hover:border-[#10231C]/25 hover:bg-[#F8FAF9] hover:shadow-md active:scale-95 disabled:opacity-60 dark:border-emerald-200/20 dark:bg-white/10 dark:hover:bg-white/15'
          : 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C] shadow-xs transition-all duration-150 hover:border-[#10231C]/20 hover:bg-[#F8FAF9] active:scale-[0.98] disabled:opacity-60 dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-50 dark:hover:bg-white/10'
      }
    >
      {loading ? (
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-200 border-t-[#059669]" />
      ) : (
        <svg className={iconOnly ? 'h-5.5 w-5.5 shrink-0' : 'h-5 w-5 shrink-0'} viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
        </svg>
      )}
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}

export function AuthFacebookButton({
  onClick,
  disabled = false,
  loading = false,
  label = 'Facebook',
  iconOnly = false,
}: {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-label="Facebook"
      title="Facebook"
      className={
        iconOnly
          ? 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-sm transition-all duration-150 hover:bg-[#166FE5] hover:shadow-md active:scale-95 disabled:opacity-60'
          : 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#1877F2]/25 bg-[#1877F2] px-4 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-[#166FE5] active:scale-[0.98] disabled:opacity-60'
      }
    >
      {loading ? (
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/35 border-t-white" />
      ) : (
        <svg className={iconOnly ? 'h-5.5 w-5.5 shrink-0' : 'h-5 w-5 shrink-0'} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      )}
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}

export function AuthEntryTabs({
  activeTab,
  basePrefix = '',
  querySuffix = '',
}: {
  activeTab: 'login' | 'signup';
  basePrefix?: string;
  querySuffix?: string;
}) {
  const loginTo = `${basePrefix}/login${querySuffix}`;
  const signupTo = `${basePrefix}/signup${querySuffix}`;

  return (
    <div
      role="tablist"
      aria-label="লগইন বা নতুন অ্যাকাউন্ট"
      className="mt-5 grid grid-cols-2 rounded-2xl bg-[#EEF3F1] p-1 dark:bg-white/[0.06]"
    >
      <Link
        to={loginTo}
        role="tab"
        aria-selected={activeTab === 'login'}
        className={`flex min-h-[40px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition-all duration-150 ${
          activeTab === 'login'
            ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#113126] dark:text-emerald-200'
            : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/65 dark:hover:text-white'
        }`}
      >
        লগইন
      </Link>
      <Link
        to={signupTo}
        role="tab"
        aria-selected={activeTab === 'signup'}
        className={`flex min-h-[40px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition-all duration-150 ${
          activeTab === 'signup'
            ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#113126] dark:text-emerald-200'
            : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/65 dark:hover:text-white'
        }`}
      >
        নতুন অ্যাকাউন্ট
      </Link>
    </div>
  );
}

export function AuthDivider() {
  return (
    <div className="my-4 flex items-center gap-3">
      <div className="h-px flex-1 bg-[#10231C]/10 dark:bg-emerald-200/12" />
      <span className="text-xs font-medium text-[#47635A] dark:text-emerald-200/60">অথবা</span>
      <div className="h-px flex-1 bg-[#10231C]/10 dark:bg-emerald-200/12" />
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
      ? { to: `${basePrefix}/login`, label: 'ক্লাব লগইন' }
      : null,
    currentGate !== 'admin'
      ? { to: `${basePrefix}/signup`, label: 'নতুন অ্যাকাউন্ট' }
      : null,
    !isSpecificClub && currentGate !== 'admin'
      ? { to: '/join', label: 'ক্লাব খুঁজুন' }
      : null,
  ].filter((item): item is { to: string; label: string } => Boolean(item));

  return (
    <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center dark:border-emerald-200/12">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-[#47635A] transition-colors hover:bg-[#F3F6F5] hover:text-[#065F46] dark:text-emerald-200/75 dark:hover:bg-white/6 dark:hover:text-emerald-200"
      >
        <span>অন্য লগইন?</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
          {options.map((opt) => (
            <Link
              key={opt.to}
              to={opt.to}
              className="inline-flex min-h-[38px] items-center rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#10231C] transition-colors hover:border-[#059669]/35 hover:bg-emerald-50 hover:text-[#065F46] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-100 dark:hover:bg-emerald-500/20"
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
        <div className="h-6 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" />
        <div className="h-7 w-44 animate-pulse rounded-lg bg-slate-200 dark:bg-white/10" />
        <div className="h-4 w-56 animate-pulse rounded-lg bg-slate-100 dark:bg-white/5" />
      </div>
      <div className="space-y-3 pt-2">
        <div className="space-y-1.5">
          <div className="h-4 w-28 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
          <div className="h-12 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
        </div>
        <div className="space-y-1.5">
          <div className="h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
          <div className="h-12 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
        </div>
        <div className="h-12 w-full animate-pulse rounded-2xl bg-emerald-100/80 dark:bg-emerald-500/20" />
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
