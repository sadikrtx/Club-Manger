import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Home,
  LogIn,
  LogOut,
  RotateCcw,
  Save,
  ShieldOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { MiniSparkline } from '../Charts';
import { maskEmail } from '../../types/platform';

/* ── Design tokens for the Super Admin executive portal ── */
export const ADMIN_CARD_CLS =
  'rounded-2xl border border-[#10231C]/10 bg-white/95 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] backdrop-blur-sm dark:border-white/10 dark:bg-[#0B1722]/92 dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.65)]';

export const ADMIN_INPUT_CLS =
  'min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-sm text-[#10231C] placeholder:text-[#47635A]/60 transition focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 dark:border-white/12 dark:bg-[#07121B] dark:text-slate-100 dark:placeholder:text-slate-400/70 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20';

export function AdminCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${ADMIN_CARD_CLS} ${className}`}>{children}</div>;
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
  name,
  email,
  roleLabel,
  backTo,
  loginTo = '/admin-login',
  onLogout,
}: {
  signedIn: boolean;
  name?: string | null;
  email?: string | null;
  roleLabel?: string | null;
  backTo?: string;
  loginTo?: string;
  onLogout?: () => void;
}) {
  const masked = email ? maskEmail(email) : '';
  const displayName = (name || '').trim() || masked || 'ব্যবহারকারী';
  const roleText = (roleLabel || '').trim();
  const returnHref = backTo || (signedIn ? '/home' : '/');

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

      <div className="relative w-full max-w-[440px] rounded-3xl border border-white/12 bg-[#0B1722]/92 p-7 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-500/12 text-amber-300">
          <ShieldOff className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-xl font-bold tracking-tight text-white">
          {signedIn ? 'এই অ্যাকাউন্টটি সুপার অ্যাডমিন নয়' : 'সুপার অ্যাডমিন লগইন প্রয়োজন'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300/90">
          {signedIn
            ? `আপনি এখন ${displayName}${roleText ? ` (${roleText})` : ''} হিসেবে লগইন আছেন। এই অ্যাকাউন্টটি সুপার অ্যাডমিন নয়।`
            : 'এগিয়ে যেতে অনুমোদিত সুপার অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন।'}
        </p>

        {signedIn && masked && (
          <p className="mt-3 truncate rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200/85">
            {masked}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Link
            to={loginTo}
            className="tap-scale inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-sm font-semibold text-white shadow-lg shadow-emerald-900/40 transition hover:from-[#047857] hover:to-[#065F46]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>সুপার অ্যাডমিন হিসেবে লগইন করুন</span>
          </Link>

          <Link
            to={returnHref}
            className="tap-scale inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-white/14 bg-white/[0.06] px-4 text-sm font-semibold text-slate-100 transition hover:bg-white/[0.1]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>{signedIn ? 'আমার ক্লাবে ফিরে যান' : 'হোমে ফিরে যান'}</span>
          </Link>

          {signedIn && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="tap-scale inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-medium text-slate-300/80 transition hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>লগআউট করুন</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Accessible Bangla toggle switch with clear on/off status color. */
export function AdminToggleSwitch({
  checked,
  onChange,
  disabled = false,
  tone = 'emerald',
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  tone?: 'emerald' | 'amber' | 'rose';
  ariaLabel: string;
}) {
  const onBg =
    tone === 'amber'
      ? 'bg-amber-600 dark:bg-amber-500'
      : tone === 'rose'
        ? 'bg-rose-600 dark:bg-rose-500'
        : 'bg-[#059669] dark:bg-emerald-500';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-[#0B1722] ${
        checked ? onBg : 'bg-slate-300 dark:bg-slate-600'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

/** Reusable confirmation dialog for dangerous actions and master switches. */
export function AdminConfirmModal({
  open,
  title,
  message,
  confirmText = 'নিশ্চিত করুন',
  cancelText = 'বাতিল',
  tone = 'warning',
  requireTypedText,
  typedLabel,
  busy = false,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'emerald' | 'warning' | 'danger';
  requireTypedText?: string;
  typedLabel?: string;
  busy?: boolean;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const needsType = Boolean(requireTypedText && requireTypedText.trim());
  const matches = !needsType || typed.trim() === (requireTypedText || '').trim();

  const btnCls =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : tone === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white'
        : 'bg-[#059669] hover:bg-[#047857] text-white';

  const iconCls =
    tone === 'danger'
      ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300'
        : 'bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sa-confirm-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md space-y-4 rounded-2xl border border-[#10231C]/12 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconCls}`}>
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="sa-confirm-title" className="text-base font-bold text-[#072B22] dark:text-white">
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#47635A] dark:text-slate-300">
                {message}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label="বন্ধ করুন"
            onClick={onCancel}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {needsType && (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#10231C] dark:text-slate-200">
              {typedLabel || `নিশ্চিত করতে "${requireTypedText}" লিখুন`}
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireTypedText}
              className={ADMIN_INPUT_CLS}
            />
          </div>
        )}

        {children}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#47635A] hover:bg-slate-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.1]"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={busy || !matches}
            onClick={onConfirm}
            className={`min-h-[42px] rounded-xl px-4 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${btnCls}`}
          >
            {busy ? 'অপেক্ষা করুন…' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

interface AdminTabErrorBoundaryProps {
  tabLabel: string;
  onRetry?: () => void;
  children: ReactNode;
}

interface AdminTabErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/** Isolates unexpected render/runtime errors inside a single admin tab so sidebar & other tabs keep working. */
export class AdminTabErrorBoundary extends Component<
  AdminTabErrorBoundaryProps,
  AdminTabErrorBoundaryState
> {
  public state: AdminTabErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: unknown): AdminTabErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error || '');
    return { hasError: true, errorMessage: msg };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Admin tab error (${this.props.tabLabel}):`, error, info);
  }

  public componentDidUpdate(prevProps: AdminTabErrorBoundaryProps) {
    if (prevProps.tabLabel !== this.props.tabLabel && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onRetry?.();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className={`${ADMIN_CARD_CLS} flex flex-col items-center justify-center p-6 text-center sm:p-10`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-base font-bold text-[#072B22] dark:text-white">
            “{this.props.tabLabel}” ট্যাবটি লোড করতে সমস্যা হয়েছে
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#47635A] dark:text-slate-300">
            অন্য সব ট্যাব স্বাভাবিকভাবে চালু আছে। নিচের বাটনে চাপ দিয়ে এই ট্যাবটি পুনরায় চালু করুন।
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white transition hover:bg-[#047857]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>পুনরায় চেষ্টা করুন</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

