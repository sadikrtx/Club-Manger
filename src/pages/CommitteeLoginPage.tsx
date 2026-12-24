import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { useAuth } from '../context/AuthContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage } from '../lib/errors';

export function CommitteeLoginPage() {
  const { slug } = useParams<{ slug?: string }>();
  const brand = usePublicClubBrand(slug);
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const { loginWithEmail, loginWithGoogle, pendingGoogleLink } = useAuth();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next');
  const reason = searchParams.get('reason');
  const noticeMessage =
    reason === 'expired'
      ? 'সেশন শেষ হয়ে গেছে। আবার লগইন করুন'
      : reason === 'auth' || nextPath
        ? 'আগে কমিটি প্যানেলে লগইন করুন'
        : null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const errs: { email?: string; password?: string } = {};

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      errs.email = 'আপনার ইমেইল ঠিকানা লিখুন।';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errs.email = 'সঠিক ইমেইল ঠিকানা লিখুন।';
    }
    if (!password) {
      errs.password = 'আপনার পাসওয়ার্ড লিখুন।';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstId = errs.email ? 'committee-email' : 'committee-password';
      document.getElementById(firstId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail(cleanEmail, password, 'committee');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle('committee');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code !== 'auth/account-exists-with-different-credential') {
        const msg = getAuthErrorMessage(err);
        if (msg) setError(msg);
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <AuthDesktopShell
      variant="committee"
      clubNameBn={brand.nameBn}
      clubNameEn={brand.nameEn}
      logoUrl={brand.logoUrl}
      tagline={brand.tagline}
    >
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-[24px] border border-emerald-900/15 bg-white/88 shadow-xl backdrop-blur-xl">
        {/* Distinct deep emerald header band */}
        <div className="bg-gradient-to-br from-[#022C22] via-[#064E3B] to-[#065F46] px-5 pb-5 pt-6 text-center text-white sm:px-8">
          <div className="flex flex-col items-center">
            <div className="rounded-2xl bg-white/95 p-1 shadow-md">
              <BrandMark logoUrl={brand.logoUrl} size="md" />
            </div>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-white/12 px-3 py-1 text-xs font-bold text-emerald-100">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>কমিটি প্যানেল</span>
            </div>
            <h1 className="mt-2.5 text-balance text-xl font-bold leading-snug text-white lg:hidden">
              {brand.nameBn}
            </h1>
            <h2 className="mt-2.5 hidden text-xl font-bold leading-snug text-white lg:block">
              কমিটি লগইন
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-8">
          <p className="rounded-2xl border border-emerald-900/10 bg-emerald-50/75 px-3.5 py-2.5 text-center text-xs leading-relaxed text-[#064E3B]">
            সভাপতি, সাধারণ সম্পাদক, ক্যাশিয়ার, ক্রীড়া ও সমাজকল্যাণ সম্পাদকের প্রবেশপথ
          </p>

          {noticeMessage && (
            <div className="mt-3.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm font-semibold text-amber-900">
              {noticeMessage}
            </div>
          )}

          <PendingGoogleLinkPrompt />

          <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
            {error && !pendingGoogleLink && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm leading-relaxed text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="committee-email"
                className="mb-1.5 block text-sm font-semibold text-[#10231C]"
              >
                কমিটি ইমেইল <span className="text-rose-600">*</span>
              </label>
              <input
                id="committee-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  if (error) setError(null);
                }}
                placeholder="আপনার ইমেইল লিখুন"
                disabled={submitting || googleSubmitting}
                className={`min-h-[50px] w-full rounded-2xl border bg-white/95 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
                  fieldErrors.email
                    ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-200'
                    : 'border-[#064E3B]/20 focus:border-[#065F46] focus:ring-[#065F46]/20'
                }`}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="committee-password"
                  className="block text-sm font-semibold text-[#10231C]"
                >
                  পাসওয়ার্ড <span className="text-rose-600">*</span>
                </label>
                <Link
                  to={`${basePrefix}/forgot-password?gate=committee`}
                  className="inline-flex min-h-[32px] items-center text-xs font-semibold text-[#064E3B] hover:text-[#059669] hover:underline"
                >
                  পাসওয়ার্ড ভুলে গেছেন?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="committee-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                    if (error) setError(null);
                  }}
                  placeholder="পাসওয়ার্ড লিখুন"
                  disabled={submitting || googleSubmitting}
                  className={`min-h-[50px] w-full rounded-2xl border bg-white/95 pl-4 pr-14 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
                    fieldErrors.password
                      ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-200'
                      : 'border-[#064E3B]/20 focus:border-[#065F46] focus:ring-[#065F46]/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="tap-scale absolute right-0.5 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A] hover:bg-emerald-50 hover:text-[#065F46]"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#064E3B] px-5 text-base font-bold text-white shadow-md shadow-[#022C22]/25 hover:bg-[#022C22] disabled:opacity-60"
            >
              {submitting ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <LogIn className="h-5 w-5" />
              )}
              <span>{submitting ? 'যাচাই হচ্ছে…' : 'কমিটি প্যানেলে লগইন'}</span>
            </button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#10231C]/10" />
            <span className="text-xs font-medium text-[#47635A]">অথবা</span>
            <div className="h-px flex-1 bg-[#10231C]/10" />
          </div>

          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={submitting || googleSubmitting}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#10231C]/12 bg-white/95 px-4 text-sm font-semibold text-[#10231C] shadow-sm hover:bg-white disabled:opacity-60"
          >
            {googleSubmitting ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-200 border-t-[#064E3B]" />
            ) : (
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
            )}
            <span>Google দিয়ে কমিটি লগইন</span>
          </button>

          <div className="mt-5 border-t border-[#10231C]/8 pt-4 text-center">
            <Link
              to={`${basePrefix}/login`}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#065F46]/20 bg-emerald-50/70 px-4 text-sm font-semibold text-[#065F46] hover:bg-emerald-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>সাধারণ সদস্য লগইনে যান</span>
            </Link>
          </div>
        </div>
      </div>
    </AuthDesktopShell>
  );
}
