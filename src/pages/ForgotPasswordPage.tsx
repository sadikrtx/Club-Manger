import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  Send,
} from 'lucide-react';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { auth } from '../lib/firebase';
import { getAuthErrorMessage } from '../lib/errors';

export function ForgotPasswordPage() {
  const { slug } = useParams<{ slug?: string }>();
  const brand = usePublicClubBrand(slug);
  const { platformSettings, platformLogoUrl } = usePlatform();
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const { resetPassword } = useAuth();
  const [searchParams] = useSearchParams();
  const oobCode = searchParams.get('oobCode') || '';
  const mode = searchParams.get('mode') || '';
  const rawGate = searchParams.get('gate');
  const gate: 'member' | 'committee' | 'admin' =
    rawGate === 'admin' ? 'admin' : rawGate === 'committee' ? 'committee' : 'member';
  const loginPath =
    gate === 'admin'
      ? '/admin-login'
      : gate === 'committee'
        ? `${basePrefix}/committee-login`
        : `${basePrefix}/login`;
  const forgotPath =
    gate === 'admin'
      ? '/forgot-password?gate=admin'
      : gate === 'committee'
        ? `${basePrefix}/forgot-password?gate=committee`
        : `${basePrefix}/forgot-password`;
  const backLabel =
    gate === 'admin'
      ? 'সুপার অ্যাডমিন লগইনে ফিরে যান'
      : gate === 'committee'
        ? 'কমিটি লগইনে ফিরে যান'
        : 'লগইনে ফিরে যান';
  const isResetConfirmMode = Boolean(oobCode && (mode === 'resetPassword' || !mode));

  // Request reset link state
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [bannerError, setBannerError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Confirm new password state (when opened from Firebase email action link)
  const [verifyingCode, setVerifyingCode] = useState(isResetConfirmMode);
  const [resetEmailLabel, setResetEmailLabel] = useState('');
  const [codeError, setCodeError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passError, setPassError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    if (!isResetConfirmMode) return;
    let active = true;
    setVerifyingCode(true);
    setCodeError('');
    verifyPasswordResetCode(auth, oobCode)
      .then((resolvedEmail) => {
        if (active) setResetEmailLabel(resolvedEmail);
      })
      .catch(() => {
        if (active) {
          setCodeError('রিসেট লিংকটির মেয়াদ শেষ হয়ে গেছে অথবা এটি সঠিক নয়। আবার নতুন করে লিংক নিন।');
        }
      })
      .finally(() => {
        if (active) setVerifyingCode(false);
      });
    return () => {
      active = false;
    };
  }, [isResetConfirmMode, oobCode]);

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setBannerError('');
    const clean = email.trim();
    if (!clean) {
      setEmailError('আপনার ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setEmailError('সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    setEmailError('');
    setSubmitting(true);
    try {
      await resetPassword(clean);
      setSent(true);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/user-not-found') {
        // Show honest generic guidance to avoid leaking accounts
        setSent(true);
      } else {
        setBannerError(getAuthErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmNewPassword = async (e: FormEvent) => {
    e.preventDefault();
    setBannerError('');
    let hasErr = false;
    if (newPassword.length < 8) {
      setPassError('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      hasErr = true;
    } else {
      setPassError('');
    }
    if (confirmPassword !== newPassword) {
      setConfirmError('দুটি পাসওয়ার্ড মেলেনি।');
      hasErr = true;
    } else {
      setConfirmError('');
    }
    if (hasErr) return;

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
      setResetDone(true);
    } catch (err) {
      setBannerError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const shellNameBn = gate === 'admin' ? 'সুপার অ্যাডমিন প্যানেল' : brand.nameBn;
  const shellNameEn = gate === 'admin' ? platformSettings.appName : brand.nameEn;
  const shellLogoUrl = gate === 'admin' ? platformLogoUrl : brand.logoUrl;
  const shellTagline =
    gate === 'admin'
      ? 'শুধুমাত্র অনুমোদিত সুপার অ্যাডমিন ইমেইলের পাসওয়ার্ড পুনরুদ্ধার করা যায়।'
      : brand.tagline;

  return (
    <AuthDesktopShell
      variant={gate === 'admin' ? 'committee' : 'default'}
      clubNameBn={shellNameBn}
      clubNameEn={shellNameEn}
      logoUrl={shellLogoUrl}
      tagline={shellTagline}
    >
      <div className="glass-surface mx-auto w-full max-w-md rounded-[24px] p-5 sm:p-8 lg:shadow-xl">
        <div className="flex flex-col items-center text-center lg:hidden">
          <BrandMark logoUrl={shellLogoUrl} size="lg" />
          <h1 className="mt-4 text-balance text-xl font-bold leading-snug text-[#065F46] sm:text-2xl">
            {shellNameBn}
          </h1>
        </div>

        {isResetConfirmMode ? (
          <div className="mt-6 space-y-4">
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
                <KeyRound className="h-6 w-6" />
              </div>
              <h2 className="mt-2.5 text-lg font-bold text-[#10231C]">নতুন পাসওয়ার্ড দিন</h2>
              {resetEmailLabel && (
                <p className="mt-0.5 text-xs text-[#47635A]">{resetEmailLabel}</p>
              )}
            </div>

            {verifyingCode ? (
              <div className="rounded-2xl bg-emerald-50/70 p-6 text-center text-sm text-[#47635A]">
                লিংক যাচাই করা হচ্ছে…
              </div>
            ) : codeError ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <span>{codeError}</span>
                </div>
                <Link
                  to={forgotPath}
                  className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white"
                >
                  নতুন রিসেট লিংক নিন
                </Link>
              </div>
            ) : resetDone ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <p className="text-base font-bold text-[#10231C]">
                  পাসওয়ার্ড পরিবর্তন সফল হয়েছে
                </p>
                <p className="text-sm text-[#47635A]">
                  এখন নতুন পাসওয়ার্ড দিয়ে লগইন করতে পারেন।
                </p>
                <Link
                  to={loginPath}
                  className="tap-scale flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-[#059669] px-5 text-base font-bold text-white"
                >
                  লগইন করুন
                </Link>
              </div>
            ) : (
              <form onSubmit={handleConfirmNewPassword} className="space-y-4" noValidate>
                {bannerError && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    <span>{bannerError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="reset-new-pass" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                    নতুন পাসওয়ার্ড <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="reset-new-pass"
                      type={showPass ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passError) setPassError('');
                        if (bannerError) setBannerError('');
                      }}
                      autoComplete="new-password"
                      placeholder="কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড"
                      className={`min-h-[50px] w-full rounded-2xl border bg-white/95 pl-4 pr-14 text-base text-[#10231C] focus:outline-none focus:ring-2 ${
                        passError
                          ? 'border-rose-500 focus:ring-rose-200'
                          : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="tap-scale absolute right-0.5 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A]"
                    >
                      {showPass ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[#47635A]">কমপক্ষে 6 অক্ষরের পাসওয়ার্ড দিন।</p>
                  {passError && (
                    <p className="mt-1 text-xs font-medium text-rose-700">{passError}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="reset-confirm-pass" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                    পাসওয়ার্ড নিশ্চিত করুন <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="reset-confirm-pass"
                    type={showPass ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (confirmError) setConfirmError('');
                    }}
                    autoComplete="new-password"
                    placeholder="একই পাসওয়ার্ড আবার লিখুন"
                    className={`min-h-[50px] w-full rounded-2xl border bg-white/95 px-4 text-base text-[#10231C] focus:outline-none focus:ring-2 ${
                      confirmError
                        ? 'border-rose-500 focus:ring-rose-200'
                        : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
                    }`}
                  />
                  {confirmError && (
                    <p className="mt-1 text-xs font-medium text-rose-700">{confirmError}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
                >
                  <span>{submitting ? 'পরিবর্তন হচ্ছে…' : 'পাসওয়ার্ড সেভ করুন'}</span>
                </button>
              </form>
            )}
          </div>
        ) : sent ? (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
              <MailCheck className="h-8 w-8" />
            </div>
            <h2 className="text-lg font-bold text-[#10231C]">ইমেইল পাঠানো হয়েছে</h2>
            <p className="text-sm leading-relaxed text-[#47635A]">
              <strong>{email.trim()}</strong> ঠিকানায় একটি অ্যাকাউন্ট থাকলে পাসওয়ার্ড রিসেটের লিংক পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।
            </p>
            <Link
              to={loginPath}
              className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{backLabel}</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleRequestReset} className="mt-6 space-y-4" noValidate>
            <div className="text-center">
              <h2 className="text-lg font-bold text-[#10231C]">পাসওয়ার্ড ভুলে গেছেন?</h2>
              <p className="mt-1 text-sm text-[#47635A]">
                আপনার অ্যাকাউন্টের ইমেইল লিখুন। পাসওয়ার্ড পরিবর্তনের লিংক পাঠানো হবে।
              </p>
              {gate === 'admin' && (
                <p className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-[#065F46]">
                  পাসওয়ার্ড রিসেট শুধু তালিকাভুক্ত সুপার অ্যাডমিন ইমেইলের লগইন পুনরুদ্ধার করে; তালিকাভুক্ত নয় এমন অ্যাকাউন্টে সুপার অ্যাডমিন অনুমতি দেওয়া হয় না।
                </p>
              )}
            </div>

            {bannerError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <span>{bannerError}</span>
              </div>
            )}

            <div>
              <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ইমেইল <span className="text-rose-600">*</span>
              </label>
              <input
                id="forgot-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError('');
                  if (bannerError) setBannerError('');
                }}
                placeholder="আপনার ইমেইল ঠিকানা"
                disabled={submitting}
                className={`min-h-[50px] w-full rounded-2xl border bg-white/95 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
                  emailError
                    ? 'border-rose-500 focus:ring-rose-200'
                    : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
                }`}
              />
              {emailError && (
                <p className="mt-1 text-xs font-medium text-rose-700">{emailError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
            >
              <Send className="h-4.5 w-4.5" />
              <span>{submitting ? 'পাঠানো হচ্ছে…' : 'রিসেট লিংক পাঠান'}</span>
            </button>

            <div className="pt-1 text-center">
              <Link
                to={loginPath}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-[#065F46] hover:bg-emerald-50"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{backLabel}</span>
              </Link>
            </div>
          </form>
        )}
      </div>
    </AuthDesktopShell>
  );
}
