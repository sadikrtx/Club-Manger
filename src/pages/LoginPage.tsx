import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, LogIn, AlertCircle } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage, isValidEmail } from '../lib/errors';
import { OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';

export function LoginPage() {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('অনুগ্রহ করে আপনার ইমেইল লিখুন।');
      return;
    }
    if (!isValidEmail(email)) {
      setError('সঠিক একটি ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!password) {
      setError('অনুগ্রহ করে আপনার পাসওয়ার্ড লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const busy = submitting || googleBusy;

  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="glass-surface w-full max-w-md rounded-[24px] p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <BrandMark size="xl" />
          <h1 className="mt-4 text-xl font-bold tracking-tight text-[#065F46] sm:text-2xl">
            {OFFICIAL_CLUB_NAME_EN}
          </h1>
          <p className="mt-1 text-base font-medium text-[#47635A]">
            {OFFICIAL_CLUB_NAME_BN}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm leading-snug text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-sm font-semibold text-[#10231C]"
            >
              ইমেইল
            </label>
            <input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="যেমন: rahim@gmail.com"
              disabled={busy}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-sm font-semibold text-[#10231C]"
            >
              পাসওয়ার্ড
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="যেমন: কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড"
                disabled={busy}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 pl-4 pr-12 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-xl text-[#47635A] hover:bg-[#059669]/8 hover:text-[#10231C]"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
          >
            {submitting ? (
              <span className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
            ) : (
              <LogIn className="h-5 w-5" />
            )}
            <span>{submitting ? 'প্রবেশ করা হচ্ছে…' : 'প্রবেশ করুন'}</span>
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#10231C]/12" />
          <span className="text-xs font-medium text-[#47635A]">অথবা</span>
          <div className="h-px flex-1 bg-[#10231C]/12" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-[#10231C]/12 bg-white px-5 text-base font-semibold text-[#10231C] shadow-sm hover:bg-[#F8FCFA] disabled:opacity-60"
        >
          {googleBusy ? (
            <span className="h-5 w-5 rounded-full border-2 border-[#059669]/30 border-t-[#059669] animate-spin" />
          ) : (
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          <span>Google দিয়ে প্রবেশ করুন</span>
        </button>

        <div className="mt-6 text-center">
          <Link
            to="/signup"
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl px-4 text-sm font-semibold text-[#065F46] underline decoration-[#059669]/50 underline-offset-4 hover:text-[#059669]"
          >
            নতুন অ্যাকাউন্ট খুলুন
          </Link>
        </div>
      </div>
    </div>
  );
}
