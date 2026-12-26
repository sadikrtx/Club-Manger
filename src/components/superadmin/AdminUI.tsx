import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  Home,
  LogOut,
  Save,
  ShieldOff,
  type LucideIcon,
} from 'lucide-react';
import { MiniSparkline } from '../Charts';

/* ── Design tokens for the Super Admin executive portal ── */
export const ADMIN_CARD_CLS =
  'rounded-2xl border border-[#10231C]/10 bg-white/95 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] backdrop-blur-sm dark:border-white/10 dark:bg-[#0B1722]/92 dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.65)]';

export const ADMIN_SUB_CARD_CLS =
  'rounded-xl border border-[#10231C]/8 bg-[#F4F8F6] dark:border-white/8 dark:bg-white/[0.04]';

export const ADMIN_INPUT_CLS =
  'min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-sm text-[#10231C] placeholder:text-[#47635A]/60 transition focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 dark:border-white/12 dark:bg-[#07121B] dark:text-slate-100 dark:placeholder:text-slate-400/70 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20';

export const ADMIN_TABLE_HEAD_CLS =
  'border-b border-[#10231C]/8 bg-[#F3F7F5] text-left text-[11px] font-semibold uppercase tracking-wide text-[#47635A] dark:border-white/10 dark:bg-white/[0.035] dark:text-slate-300/80';

export const ADMIN_TABLE_ROW_CLS =
  'border-b border-[#10231C]/6 transition-colors hover:bg-emerald-50/45 dark:border-white/6 dark:hover:bg-white/[0.03]';

export function AdminCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${ADMIN_CARD_CLS} ${className}`}>{children}</div>;
}

export function AdminPageHeader({
  title,
  subtitle,
  icon: Icon,
  badge,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          {Icon && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#064E3B] to-[#059669] text-white shadow-sm dark:from-emerald-600/35 dark:to-teal-600/25 dark:text-emerald-200 dark:ring-1 dark:ring-emerald-400/30">
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          )}
          <h1 className="text-xl font-bold tracking-tight text-[#072B22] dark:text-white sm:text-2xl">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-1 max-w-2xl text-sm text-[#47635A] dark:text-slate-300/80">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function AdminKpiCard({
  label,
  value,
  sub,
  delta,
  deltaUp = true,
  icon: Icon,
  sparkline,
  sparkColor = '#059669',
  sparkVariant = 'smooth',
  sparkEmptyLabel,
  tone = 'emerald',
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: string;
  deltaUp?: boolean;
  icon: LucideIcon;
  sparkline?: number[];
  sparkColor?: string;
  sparkVariant?: 'line' | 'smooth' | 'bars';
  sparkEmptyLabel?: string;
  tone?: 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';
  onClick?: () => void;
}) {
  const toneIcon: Record<string, string> = {
    emerald:
      'bg-emerald-50 text-[#059669] ring-1 ring-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25',
    sky: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/70 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25',
    amber:
      'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25',
    rose: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25',
    violet:
      'bg-violet-50 text-violet-700 ring-1 ring-violet-200/70 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25',
  };

  const Comp = onClick ? 'button' : 'div';

  return (
    <Comp
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`${ADMIN_CARD_CLS} group flex flex-col justify-between p-4 text-left transition-all duration-200 ${
        onClick
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#059669]/30 hover:shadow-[0_12px_28px_-12px_rgba(5,150,105,0.22)] dark:hover:border-emerald-400/35'
          : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneIcon[tone]}`}>
          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        {delta && (
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
              deltaUp
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
            }`}
          >
            {deltaUp ? (
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
            )}
            {delta}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold text-[#47635A] dark:text-slate-300/75">
            {label}
          </p>
          <p className="mt-0.5 text-2xl font-bold tracking-tight text-[#072B22] tabular-nums dark:text-white">
            {value}
          </p>
        </div>
      </div>

      {sparkline && (
        <MiniSparkline
          values={sparkline}
          variant={sparkVariant}
          color={sparkColor}
          height={30}
          emptyLabel={sparkEmptyLabel}
          className="mt-2.5"
        />
      )}

      {sub && (
        <p className="mt-2 truncate border-t border-[#10231C]/6 pt-2 text-[11px] font-medium text-[#47635A] tabular-nums dark:border-white/8 dark:text-slate-400">
          {sub}
        </p>
      )}
    </Comp>
  );
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#10231C]/15 bg-[#F6FAF8]/80 px-6 py-10 text-center dark:border-white/12 dark:bg-white/[0.025]">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#059669] ring-1 ring-emerald-200/70 dark:bg-emerald-500/12 dark:text-emerald-300 dark:ring-emerald-400/20">
        <Icon className="h-5.5 w-5.5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-bold text-[#072B22] dark:text-white">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#47635A] dark:text-slate-400">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AdminStickySaveBar({
  label,
  busy = false,
  disabled = false,
  onSave,
  buttonText = 'সংরক্ষণ করুন',
}: {
  label: string;
  busy?: boolean;
  disabled?: boolean;
  onSave?: () => void;
  buttonText?: string;
}) {
  return (
    <div className="sticky bottom-20 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-[#061822]/95 px-4 py-3 text-white shadow-[0_14px_36px_-12px_rgba(0,0,0,0.5)] backdrop-blur-md lg:bottom-4">
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-emerald-100">{label}</p>
      </div>
      <button
        type={onSave ? 'button' : 'submit'}
        onClick={onSave}
        disabled={busy || disabled}
        className="tap-scale inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-semibold text-white shadow-sm transition hover:from-[#047857] hover:to-[#065F46] disabled:opacity-60"
      >
        {busy ? (
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/35 border-t-white" />
        ) : (
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{busy ? 'সংরক্ষণ হচ্ছে…' : buttonText}</span>
      </button>
    </div>
  );
}

/** Calm centered skeleton while Super Admin auth/role state initializes. */
export function AdminPortalSkeleton() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#060E1A] p-4">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0B1722]/90 p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 animate-pulse rounded-2xl bg-emerald-500/20" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-white/12" />
            <div className="h-3 w-20 animate-pulse rounded bg-white/8" />
          </div>
        </div>
        <div className="mt-6 space-y-2.5">
          <div className="h-3 w-full animate-pulse rounded bg-white/8" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-white/6" />
        </div>
      </div>
    </div>
  );
}

/**
 * Calm refusal screen when a non-admin visits /admin directly.
 * Deliberately exposes zero portal navigation, metrics, or admin controls.
 */
export function AdminRefusalScreen({
  signedIn,
  email,
  onLogout,
}: {
  signedIn: boolean;
  email?: string | null;
  onLogout?: () => void;
}) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-br from-[#040A13] via-[#071522] to-[#05231E] px-4 py-10 text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="relative w-full max-w-[420px] rounded-3xl border border-white/12 bg-[#0B1722]/92 p-7 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-500/12 text-amber-300">
          <ShieldOff className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-xl font-bold tracking-tight text-white">
          এই পাতায় প্রবেশের অনুমতি নেই
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300/85">
          {signedIn
            ? 'আপনার বর্তমান অ্যাকাউন্ট থেকে এই পাতাটি দেখা যাবে না।'
            : 'এই পাতাটি কেবল অনুমোদিত পরিচালকের জন্য সংরক্ষিত।'}
        </p>

        {signedIn && email && (
          <p className="mt-3 truncate rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2 text-xs text-slate-300/80">
            {email}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Link
            to={signedIn ? '/home' : '/'}
            className="tap-scale inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-sm font-semibold text-white shadow-lg shadow-emerald-900/40 transition hover:from-[#047857] hover:to-[#065F46]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>{signedIn ? 'ক্লাবে ফিরুন' : 'হোমে ফিরে যান'}</span>
          </Link>
          {signedIn && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-white/14 bg-white/[0.06] px-4 text-sm font-semibold text-slate-100 transition hover:bg-white/[0.1]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>লগআউট</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
