import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, LogIn } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { useAuth } from '../context/AuthContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage } from '../lib/errors';
import { db } from '../lib/firebase';
import { isValidBdMobile, normalizeMobile } from '../lib/members';

export function LoginPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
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
        ? 'আগে লগইন করুন'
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

    const cleanIdentifier = email.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanIdentifier);
    const isPhone = isValidBdMobile(cleanIdentifier);
    if (!cleanIdentifier) {
      errs.email = 'আপনার ইমেইল অথবা ১১ সংখ্যার মোবাইল নম্বর লিখুন।';
    } else if (!isEmail && !isPhone) {
      errs.email = 'সঠিক ইমেইল অথবা মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।';
    }
    if (!password) {
      errs.password = 'আপনার পাসওয়ার্ড লিখুন।';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstId = errs.email ? 'login-email' : 'login-password';
      document.getElementById(firstId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setSubmitting(true);
    try {
      let resolvedEmail = cleanIdentifier;
      if (isPhone && !isEmail) {
        const mobileNorm = normalizeMobile(cleanIdentifier);
        const snap = await getDoc(doc(db, 'phoneLoginIndex', mobileNorm));
        if (!snap.exists()) {
          setError('এই মোবাইল নম্বরে কোনো অ্যাকাউন্ট পাওয়া যায়নি। ইমেইল দিয়ে লগইন করুন অথবা নতুন অ্যাকাউন্ট খুলুন।');
          return;
        }
        const data = snap.data() as { email?: string };
        if (!data.email) {
          setError('এই মোবাইল নম্বরে ইমেইল যুক্ত নেই। ইমেইল দিয়ে লগইন করুন।');
          return;
        }
        resolvedEmail = data.email;
      }
      await loginWithEmail(resolvedEmail, password, 'member');
      if (nextPath && nextPath.startsWith('/')) {
        navigate(nextPath, { replace: true });
      }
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
      await loginWithGoogle('member');
      if (nextPath && nextPath.startsWith('/')) {
        navigate(nextPath, { replace: true });
      }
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
      clubNameBn={brand.nameBn}
      clubNameEn={brand.nameEn}
      logoUrl={brand.logoUrl}
      tagline={brand.tagline}
    >
      <div className="list-card mx-auto w-full max-w-[440px] rounded-[24px] p-6 sm:p-8">
        <div className="flex flex-col items-start">
          <div className="mb-4 flex items-center gap-2.5 lg:hidden">
            <BrandMark logoUrl={brand.logoUrl} size="sm" />
            <span className="text-sm font-bold text-[#065F46]">{brand.nameBn}</span>
          </div>
          <h2 className="text-2xl font-bold text-[#10231C]">সদস্য লগইন</h2>
          <p className="mt-1 text-sm text-[#47635A]">ইমেইল অথবা মোবাইল নম্বর দিয়ে প্রবেশ করুন</p>
        </div>

        {noticeMessage && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            {noticeMessage}
          </div>
        )}

        <PendingGoogleLinkPrompt />

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {error && !pendingGoogleLink && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-relaxed text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল অথবা মোবাইল নম্বর
            </label>
            <input
              id="login-email"
              type="text"
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                if (error) setError(null);
              }}
              placeholder="name@example.com অথবা 017XXXXXXXX"
              disabled={submitting || googleSubmitting}
              className={`min-h-[48px] w-full rounded-xl border bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/55 focus:outline-none focus:ring-2 ${
                fieldErrors.email
                  ? 'border-rose-500 focus:ring-rose-200'
                  : 'border-[#10231C]/15 focus:border-[#059669] focus:ring-[#059669]/15'
              }`}
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="login-password" className="block text-sm font-semibold text-[#10231C]">
                পাসওয়ার্ড
              </label>
              <Link
                to={`${basePrefix}/forgot-password`}
                className="text-xs font-semibold text-[#059669] hover:underline"
              >
                ভুলে গেছেন?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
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
                className={`min-h-[48px] w-full rounded-xl border bg-white pl-4 pr-12 text-sm text-[#10231C] placeholder:text-[#47635A]/55 focus:outline-none focus:ring-2 ${
                  fieldErrors.password
                    ? 'border-rose-500 focus:ring-rose-200'
                    : 'border-[#10231C]/15 focus:border-[#059669] focus:ring-[#059669]/15'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#47635A] hover:bg-[#F3F6F5]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || googleSubmitting}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {submitting ? (
              <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            <span>{submitting ? 'লগইন হচ্ছে…' : 'লগইন করুন'}</span>
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#10231C]/10" />
          <span className="text-xs text-[#47635A]">অথবা</span>
          <div className="h-px flex-1 bg-[#10231C]/10" />
        </div>

        <button
          type="button"
          onClick={() => void handleGoogle()}
          disabled={submitting || googleSubmitting}
          className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] disabled:opacity-60"
        >
          {googleSubmitting ? (
            <span className="h-4 w-4 rounded-full border-2 border-emerald-200 border-t-[#059669] animate-spin" />
          ) : (
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
          )}
          <span>Google দিয়ে চালিয়ে যান</span>
        </button>

        {/* Secondary actions demoted cleanly to text links */}
        <div className="mt-6 flex flex-col gap-2.5 border-t border-[#10231C]/8 pt-5 text-center text-xs">
          <p className="text-[#47635A]">
            অ্যাকাউন্ট নেই?{' '}
            <Link to={`${basePrefix}/signup`} className="font-semibold text-[#059669] hover:underline">
              নতুন অ্যাকাউন্ট খুলুন
            </Link>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 font-medium text-[#47635A]">
            <Link to="/join" className="font-semibold text-[#065F46] hover:underline">
              কোনো ক্লাবে যোগ দিতে চান?
            </Link>
            <span aria-hidden="true">·</span>
            <Link to={`${basePrefix}/committee-login`} className="hover:text-[#059669] hover:underline">
              কমিটি লগইন
            </Link>
          </div>
        </div>
      </div>
    </AuthDesktopShell>
  );
}
