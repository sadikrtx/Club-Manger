import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ExternalLink,
  LogOut,
  Shield,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_META, isClubRole } from '../lib/roles';
import {
  buildLoginSwitchUrl,
  getSavedAccounts,
  removeSavedAccount,
  type SavedAccountSummary,
} from '../lib/tabSession';

interface AccountSwitcherProps {
  compact?: boolean;
  roleLabelOverride?: string;
}

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || 'U').toUpperCase();
}

export function AccountSwitcher({ compact = false, roleLabelOverride }: AccountSwitcherProps) {
  const navigate = useNavigate();
  const { firebaseUser, profile, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);

  const savedAccounts = useMemo<SavedAccountSummary[]>(() => {
    void version;
    void open;
    return getSavedAccounts();
  }, [version, open]);

  if (!firebaseUser) return null;

  const displayName = (profile?.name || firebaseUser.displayName || firebaseUser.email || 'সদস্য').trim();
  const email = (firebaseUser.email || profile?.email || '').trim().toLowerCase();
  const currentRoleLabel =
    roleLabelOverride ||
    (profile?.role && isClubRole(profile.role) ? ROLE_META[profile.role]?.label : 'সদস্য');

  const otherAccounts = savedAccounts.filter((a) => a.uid !== firebaseUser.uid);

  const handleSwitchInThisTab = async (targetEmail?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      setOpen(false);
      await logout();
      navigate(buildLoginSwitchUrl(targetEmail), { replace: true });
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutThisTab = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setOpen(false);
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`tap-scale flex w-full items-center justify-between gap-2 rounded-2xl border border-[#065F46]/15 bg-white/85 px-2.5 text-left shadow-sm hover:bg-white ${
          compact ? 'min-h-[40px] py-1' : 'min-h-[46px] py-1.5'
        }`}
        aria-expanded={open}
        aria-label="অ্যাকাউন্ট পরিবর্তন করুন"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[11px] font-extrabold text-[#065F46]">
            {getInitials(displayName)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-bold text-[#10231C]">
              {displayName}
            </span>
            <span className="block truncate text-[10px] font-medium text-[#47635A]">
              {currentRoleLabel} · এই ট্যাব
            </span>
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#47635A] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-2xl border border-[#065F46]/15 bg-white p-2 shadow-xl">
            {/* Active tab session info */}
            <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50/90 px-2.5 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#065F46]">{displayName}</p>
                {email && (
                  <p className="truncate text-[10px] text-[#47635A]">{email}</p>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#059669] px-1.5 py-0.5 text-[10px] font-bold text-white">
                <Check className="h-3 w-3" />
                <span>সক্রিয়</span>
              </span>
            </div>

            <p className="mt-2 flex items-center gap-1 px-1.5 text-[10px] font-medium text-[#47635A]">
              <Shield className="h-3 w-3 shrink-0 text-[#059669]" />
              <span>প্রতিটি ট্যাবের সেশন আলাদা — অন্য ট্যাব লগআউট হবে না</span>
            </p>

            {/* Saved accounts list */}
            {otherAccounts.length > 0 && (
              <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                <p className="px-1.5 text-[10px] font-bold text-[#47635A]">
                  অন্য অ্যাকাউন্ট (এই ট্যাবে পাল্টান)
                </p>
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {otherAccounts.map((acc) => (
                    <div
                      key={acc.uid}
                      className="flex items-center gap-1 rounded-xl border border-slate-100 bg-slate-50/60 px-2 py-1.5 hover:bg-emerald-50/60"
                    >
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSwitchInThisTab(acc.email)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-[10px] font-bold text-[#065F46] border border-emerald-200/70">
                          {getInitials(acc.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] font-bold text-[#10231C]">
                            {acc.name}
                          </span>
                          <span className="block truncate text-[10px] text-[#47635A]">
                            {acc.roleLabel ? `${acc.roleLabel} · ` : ''}
                            {acc.email}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          removeSavedAccount(acc.uid);
                          setVersion((v) => v + 1);
                        }}
                        aria-label="তালিকা থেকে সরান"
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
              <a
                href={buildLoginSwitchUrl()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>নতুন ট্যাবে অন্য অ্যাকাউন্ট</span>
              </a>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSwitchInThisTab()}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-xs font-bold text-[#10231C] hover:bg-slate-50"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#059669]" />
                <span>এই ট্যাবে অন্য অ্যাকাউন্টে ঢুকুন</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLogoutThisTab()}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>এই ট্যাব থেকে লগআউট</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
