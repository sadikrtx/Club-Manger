import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Link2, Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage, getFacebookAuthErrorMessage } from '../lib/errors';
import { AuthErrorAlert } from './AuthDesktopShell';

interface PendingGoogleLinkPromptProps {
  onLinked?: () => void | Promise<void>;
}

export function PendingGoogleLinkPrompt({ onLinked }: PendingGoogleLinkPromptProps) {
  const {
    pendingGoogleLink,
    completePendingGoogleLink,
    completePendingGoogleLinkWithProvider,
    clearPendingGoogleLink,
  } = useAuth();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [providerBusy, setProviderBusy] = useState<'google' | 'facebook' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!pendingGoogleLink) return null;

  const isFacebookPending = pendingGoogleLink.providerId === 'facebook.com';
  const targetLabel = pendingGoogleLink.providerLabel || (isFacebookPending ? 'Facebook' : 'Google');
  const existingMethods = pendingGoogleLink.existingMethods ?? [];
  const hasEnumerationHint = existingMethods.length > 0;
  const showPasswordOption = !hasEnumerationHint || existingMethods.includes('password');
  const showGoogleOption =
    isFacebookPending && (!hasEnumerationHint || existingMethods.includes('google.com'));
  const showFacebookOption =
    !isFacebookPending && existingMethods.includes('facebook.com');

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
      if (onLinked) await onLinked();
    } catch (error) {
      setErr(
        isFacebookPending ? getFacebookAuthErrorMessage(error) : getAuthErrorMessage(error),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLinkWithProvider = async (method: 'google' | 'facebook') => {
    setErr(null);
    setProviderBusy(method);
    try {
      await completePendingGoogleLinkWithProvider(method);
      setPassword('');
      if (onLinked) await onLinked();
    } catch (error) {
      if (error instanceof Error && !('code' in error)) {
        setErr(error.message);
      } else {
        setErr(
          method === 'facebook' || isFacebookPending
            ? getFacebookAuthErrorMessage(error)
            : getAuthErrorMessage(error),
        );
      }
    } finally {
      setProviderBusy(null);
    }
  };

  const anyBusy = busy || Boolean(providerBusy);

  return (
    <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-left dark:border-emerald-400/25 dark:bg-emerald-950/45">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#065F46] dark:text-emerald-300">
          <Link2 className="h-4 w-4 shrink-0" />
          <span>{targetLabel} অ্যাকাউন্ট যুক্ত করুন</span>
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
        <strong className="break-all">{pendingGoogleLink.email}</strong> ইতিমধ্যেই নিবন্ধিত আছে।
        আগের অ্যাকাউন্ট নিশ্চিত করে <strong>{targetLabel}</strong> যুক্ত করুন।
      </p>
      <p className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-2.5 py-2 text-[11px] leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        সতর্কতা: শুধু <strong>{pendingGoogleLink.email}</strong> ইমেইলের সাথেই {targetLabel} যুক্ত
        হবে—দুটি আলাদা অ্যাকাউন্ট তৈরি হবে না।
      </p>

      {err && (
        <div className="mt-3">
          <AuthErrorAlert message={err} />
        </div>
      )}

      {showGoogleOption && (
        <button
          type="button"
          onClick={() => void handleLinkWithProvider('google')}
          disabled={anyBusy}
          className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C] shadow-xs transition-all hover:bg-[#F8FAF9] disabled:opacity-60 dark:border-emerald-200/18 dark:bg-white/10 dark:text-white"
        >
          {providerBusy === 'google' ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-200 border-t-[#059669]" />
          ) : (
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
          )}
          <span>Google দিয়ে নিশ্চিত করে যুক্ত করুন</span>
        </button>
      )}

      {showFacebookOption && (
        <button
          type="button"
          onClick={() => void handleLinkWithProvider('facebook')}
          disabled={anyBusy}
          className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1877F2] px-4 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#166FE5] disabled:opacity-60"
        >
          {providerBusy === 'facebook' ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />
          ) : (
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
          )}
          <span>Facebook দিয়ে নিশ্চিত করে যুক্ত করুন</span>
        </button>
      )}

      {showPasswordOption && (
        <form onSubmit={handleSubmit} className="mt-3 space-y-2.5" noValidate>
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
              disabled={anyBusy}
              className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/12 bg-white pl-10 pr-12 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-4 focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:bg-[#081712]/90 dark:text-emerald-50"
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
            disabled={anyBusy}
            className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-sm font-semibold text-white shadow-md hover:from-[#047857] hover:to-[#065F46] disabled:opacity-60"
          >
            <Link2 className="h-4 w-4" />
            <span>{busy ? 'যুক্ত হচ্ছে…' : `${targetLabel} যুক্ত করুন`}</span>
          </button>
        </form>
      )}
    </div>
  );
}
