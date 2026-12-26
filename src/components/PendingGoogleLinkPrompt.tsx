import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Link2, Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage } from '../lib/errors';
import { AuthErrorAlert } from './AuthDesktopShell';

export function PendingGoogleLinkPrompt() {
  const { pendingGoogleLink, completePendingGoogleLink, clearPendingGoogleLink } = useAuth();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!pendingGoogleLink) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!password) {
      setErr('আগের অ্যাকাউন্টের পাসওয়ার্ড লিখুন।');
      return;
    }
    setBusy(true);
    try {
      await completePendingGoogleLink(password);
      setPassword('');
    } catch (error) {
      setErr(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-left dark:border-emerald-400/25 dark:bg-emerald-950/45">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#065F46] dark:text-emerald-300">
          <Link2 className="h-4 w-4 shrink-0" />
          <span>Google অ্যাকাউন্ট যুক্ত করুন</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setPassword('');
            setErr(null);
            clearPendingGoogleLink();
          }}
          aria-label="বন্ধ করুন"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-[#10231C] dark:text-emerald-100/85">
        <strong className="break-all">{pendingGoogleLink.email}</strong>-এর বর্তমান পাসওয়ার্ড দিয়ে Google যুক্ত করুন।
      </p>
      <p className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-2.5 py-2 text-[11px] leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        সতর্কতা: এখানে শুধু <strong>{pendingGoogleLink.email}</strong> ইমেইলের পাসওয়ার্ডই কাজ করবে। অন্য ইমেইলের অ্যাকাউন্ট হলে আগে নিবন্ধিত ইমেইল দিয়ে লগইন করুন।
      </p>

      <form onSubmit={handleSubmit} className="mt-3 space-y-2.5" noValidate>
        {err && <AuthErrorAlert message={err} />}
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A] dark:text-emerald-200/60" />
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (err) setErr(null);
            }}
            placeholder="বর্তমান পাসওয়ার্ড লিখুন"
            disabled={busy}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/12 bg-white pl-10 pr-12 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-4 focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:bg-[#081712]/90 dark:text-emerald-50"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A] transition-transform duration-150 hover:bg-[#F3F6F5] active:scale-90 dark:text-emerald-200/75 dark:hover:bg-white/10"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-sm font-semibold text-white shadow-md hover:from-[#047857] hover:to-[#065F46] disabled:opacity-60"
        >
          <Link2 className="h-4 w-4" />
          <span>{busy ? 'যুক্ত হচ্ছে…' : 'Google যুক্ত করুন'}</span>
        </button>
      </form>
    </div>
  );
}
