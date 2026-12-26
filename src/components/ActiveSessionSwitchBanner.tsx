import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, LogOut, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { ROLE_META } from '../lib/roles';
import { AccountStatus } from '../types/club';

interface ActiveSessionSwitchBannerProps {
  /** Current login gate variant ('member' | 'committee' | 'signup') */
  variant?: 'member' | 'committee' | 'signup';
  /** Optional callback after signing out (e.g., to clear form errors) */
  onSwitchedOut?: () => void;
}

/**
 * Shown on login / committee-login / signup gates when a user already has an active session.
 * Never blocks or redirects the gate — displays who is signed in, offers a safe link back
 * to their own dashboard, and a one-tap logout/switch button that keeps them on the gate.
 */
export function ActiveSessionSwitchBanner({
  variant = 'member',
  onSwitchedOut,
}: ActiveSessionSwitchBannerProps) {
  const { firebaseUser, profile, logout } = useAuth();
  const { memberships } = usePlatform();
  const [switching, setSwitching] = useState(false);

  if (!firebaseUser) return null;

  const isApproved =
    profile?.status === AccountStatus.APPROVED && Boolean(profile.role);
  const displayName =
    profile?.name || firebaseUser.displayName || firebaseUser.email || 'ব্যবহারকারী';
  const contactLine = firebaseUser.email || profile?.phone || '';
  const roleLabel =
    isApproved && profile?.role
      ? ROLE_META[profile.role]?.label || 'সদস্য'
      : memberships.length > 0
        ? 'ক্লাব সদস্য'
        : 'অপেক্ষমাণ';

  const continueTo = isApproved
    ? '/home'
    : memberships.length > 0
      ? '/club-app'
      : '/pending';

  const continueLabel = isApproved
    ? 'ড্যাশবোর্ডে ফিরুন'
    : memberships.length > 0
      ? 'ক্লাবে ফিরুন'
      : 'আবেদনের অবস্থা';

  const accentCls =
    variant === 'committee'
      ? 'border-amber-200/90 bg-amber-50/90 text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/45 dark:text-amber-100'
      : 'border-emerald-200/90 bg-emerald-50/90 text-[#064E3B] dark:border-emerald-400/30 dark:bg-emerald-950/45 dark:text-emerald-100';

  const handleSwitch = async () => {
    setSwitching(true);
    try {
      await logout();
      onSwitchedOut?.();
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div
      className={`mt-4 rounded-2xl border p-3.5 text-xs shadow-xs ${accentCls}`}
      role="status"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#059669] shadow-2xs dark:bg-white/10 dark:text-emerald-300">
          <UserCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold opacity-80">বর্তমান অ্যাকাউন্ট:</span>
            <span className="truncate font-bold">{displayName}</span>
            <span className="inline-flex items-center rounded-md bg-white/75 px-1.5 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-white/12 dark:text-emerald-200">
              {roleLabel}
            </span>
          </div>
          {contactLine && (
            <p className="mt-0.5 truncate text-[11px] opacity-80">{contactLine}</p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Link
              to={continueTo}
              className="tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#059669] px-3 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#047857]"
            >
              <span>{continueLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              disabled={switching}
              onClick={() => void handleSwitch()}
              className="tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-current/20 bg-white/85 px-3 text-[11px] font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60 dark:border-rose-400/30 dark:bg-white/10 dark:text-rose-200 dark:hover:bg-rose-950/60"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{switching ? 'লগআউট হচ্ছে…' : 'লগআউট ও অন্য অ্যাকাউন্ট'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
