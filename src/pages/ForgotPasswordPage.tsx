import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, MailCheck, Send } from 'lucide-react';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import {
  AuthDesktopShell,
  AuthGateCard,
  AuthGateHeader,
  PasswordField,
} from '../components/AuthDesktopShell';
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
  const isResetConfirmMode = Boolean(oobCode && (mode === 'resetPassword' || !mode));

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [bannerError, setBannerError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [verifyingCode, setVerifyingCode] = useState(isResetConfirmMode);
  const [resetEmailLabel, setResetEmailLabel] = useState('');
  const [codeError, setCodeError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
          setCodeError('রিসেট লিংকটির মেয়াদ শেষ বা সঠিক নয়।');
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

  const isClubCtx = gate !== 'admin' && brand.isSpecificClub;
  const shellNameBn = isClubCtx ? brand.nameBn : platformSettings.appName;
  const shellLogoUrl = isClubCtx ? brand.logoUrl : platformLogoUrl;
  const monogram = isClubCtx
    ? brand.isOwnerClub
      ? 'BGSC'
      : (brand.nameBn || 'ক').trim().slice(0, 2)
    : undefined;
  const shellVariant = gate === 'admin' ? 'admin' : gate === 'committee' ? 'committee' : 'default';

  return (
    <AuthDesktopShell
      variant={shellVariant}
      clubNameBn={shellNameBn}
      logoUrl={shellLogoUrl}
      monogram={monogram}
      tagline="ইমেইল ভেরিফিকেশনের মাধ্যমে নিরাপদ পাসওয়ার্ড পুনরুদ্ধার।"
    >
      <AuthGateCard variant={shellVariant}>
        <AuthGateHeader
          role="forgot"
          title={isResetConfirmMode ? 'নতুন পাসওয়ার্ড দিন' : 'পাসওয়ার্ড রিসেট'}
          subtitle={
            isResetConfirmMode
              ? resetEmailLabel || 'আপনার নতুন পাসওয়ার্ড সেট করুন'
              : 'আপনার অ্যাকাউন্টের ইমেইল লিখুন'
          }
          brandName={shellNameBn}
          logoUrl={shellLogoUrl}
          monogram={monogram}
        />

        {isResetConfirmMode ? (
          <div className="mt-5 space-y-4">
            {verifyingCode ? (
              <div className="space-y-3 py-2" aria-hidden="true">
                <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
                <div className="h-12 w-full animate-pulse rounded-xl bg-emerald-100/70" />
              </div>
            ) : codeError ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{codeError}</span>
                </div>
                <Link
                  to={forgotPath}
                  className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#059669] px-4 text-sm font-semibold text-white"
                >
                  নতুন রিসেট লিংক নিন
                </Link>
              </div>
            ) : resetDone ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <p className="text-sm font-bold text-[#10231C]">পাসওয়ার্ড পরিবর্তন সম্পন্ন হয়েছে</p>
                <Link
                  to={loginPath}
                  className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white"
                >
                  লগইন করুন
                </Link>
              </div>
            ) : (
              <form onSubmit={handleConfirmNewPassword} className="space-y-4" noValidate>
                {bannerError && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{bannerError}</span>
                  </div>
                )}

                <PasswordField
                  id="reset-new-pass"
                  label="নতুন পাসওয়ার্ড"
                  value={newPassword}
                  onChange={(val) => {
                    setNewPassword(val);
                    if (passError) setPassError('');
                    if (bannerError) setBannerError('');
                  }}
                  placeholder="কমপক্ষে ৮ অক্ষর"
                  autoComplete="new-password"
                  error={passError}
                />

                <PasswordField
                  id="reset-confirm-pass"
                  label="পাসওয়ার্ড নিশ্চিত করুন"
                  value={confirmPassword}
                  onChange={(val) => {
                    setConfirmPassword(val);
                    if (confirmError) setConfirmError('');
                  }}
                  placeholder="একই পাসওয়ার্ড আবার লিখুন"
                  autoComplete="new-password"
                  error={confirmError}
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
                >
                  <span>{submitting ? 'পরিবর্তন হচ্ছে…' : 'পাসওয়ার্ড সেভ করুন'}</span>
                </button>
              </form>
            )}
          </div>
        ) : sent ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
              <MailCheck className="h-7 w-7" />
            </div>
            <p className="text-sm leading-relaxed text-[#47635A]">
              <strong className="text-[#10231C]">{email.trim()}</strong> ঠিকানায় রিসেট লিংক পাঠানো হয়েছে।
            </p>
            <Link
              to={loginPath}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>লগইনে ফিরে যান</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleRequestReset} className="mt-5 space-y-4" noValidate>
            {bannerError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{bannerError}</span>
              </div>
            )}

            <div>
              <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ইমেইল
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
                placeholder="name@example.com"
                disabled={submitting}
                className={`min-h-[48px] w-full rounded-xl border bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/55 focus:outline-none focus:ring-2 ${
                  emailError
                    ? 'border-rose-500 focus:ring-rose-200'
                    : 'border-[#10231C]/15 focus:border-[#059669] focus:ring-[#059669]/15'
                }`}
              />
              {emailError && (
                <p className="mt-1 text-xs font-medium text-rose-700">{emailError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'পাঠানো হচ্ছে…' : 'রিসেট লিংক পাঠান'}</span>
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center">
          <Link
            to={loginPath}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 text-xs font-semibold text-[#47635A] hover:text-[#065F46]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>লগইনে ফিরে যান</span>
          </Link>
        </div>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
