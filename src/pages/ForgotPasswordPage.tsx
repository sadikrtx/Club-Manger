import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail, MailCheck, Send } from 'lucide-react';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import {
  AuthDesktopShell,
  AuthErrorAlert,
  AuthGateCard,
  AuthGateHeader,
  AuthPrimaryButton,
  IconInputField,
  PasswordField,
} from '../components/AuthDesktopShell';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { auth } from '../lib/firebase';
import { getAuthErrorMessage } from '../lib/errors';
import { deriveClubMonogram } from '../lib/clubBranding';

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
    ? deriveClubMonogram(brand.nameEn, brand.nameBn)
    : undefined;
  const shellVariant = gate === 'admin' ? 'admin' : gate === 'committee' ? 'committee' : 'default';

  return (
    <AuthDesktopShell
      variant={shellVariant}
      mobileRole="forgot"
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
                <div className="h-12 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-white/10" />
                <div className="h-12 w-full animate-pulse rounded-2xl bg-emerald-100/70 dark:bg-emerald-500/20" />
              </div>
            ) : codeError ? (
              <div className="space-y-4">
                <AuthErrorAlert message={codeError} />
                <Link
                  to={forgotPath}
                  className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-sm font-semibold text-white shadow-lg shadow-[#059669]/25 transition-all hover:-translate-y-0.5"
                >
                  নতুন রিসেট লিংক নিন
                </Link>
              </div>
            ) : resetDone ? (
              <div className="space-y-4 text-center">
                <div className="auth-check-pop mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-[#059669] dark:bg-emerald-500/20 dark:text-emerald-300">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <p className="text-sm font-bold text-[#10231C] dark:text-white">
                  পাসওয়ার্ড পরিবর্তন সম্পন্ন হয়েছে
                </p>
                <Link
                  to={loginPath}
                  className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-sm font-semibold text-white shadow-lg shadow-[#059669]/25 transition-all hover:-translate-y-0.5"
                >
                  লগইন করুন
                </Link>
              </div>
            ) : (
              <form onSubmit={handleConfirmNewPassword} className="space-y-4" noValidate>
                {bannerError && <AuthErrorAlert message={bannerError} />}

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

                <AuthPrimaryButton
                  loading={submitting}
                  label="পাসওয়ার্ড সেভ করুন"
                  loadingLabel="পরিবর্তন হচ্ছে…"
                />
              </form>
            )}
          </div>
        ) : sent ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="auth-check-pop mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-[#059669] dark:bg-emerald-500/20 dark:text-emerald-300">
              <MailCheck className="h-7 w-7" />
            </div>
            <p className="text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
              <strong className="text-[#10231C] dark:text-white">{email.trim()}</strong> ঠিকানায় রিসেট লিংক পাঠানো হয়েছে।
            </p>
            <Link
              to={loginPath}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-sm font-semibold text-white shadow-lg shadow-[#059669]/25 transition-all hover:-translate-y-0.5"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>লগইনে ফিরে যান</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleRequestReset} className="mt-5 space-y-4" noValidate>
            {bannerError && <AuthErrorAlert message={bannerError} />}

            <IconInputField
              id="forgot-email"
              label="ইমেইল"
              icon={Mail}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(val) => {
                setEmail(val);
                if (emailError) setEmailError('');
                if (bannerError) setBannerError('');
              }}
              placeholder="name@example.com"
              disabled={submitting}
              error={emailError}
            />

            <AuthPrimaryButton
              loading={submitting}
              icon={Send}
              label="রিসেট লিংক পাঠান"
              loadingLabel="পাঠানো হচ্ছে…"
            />
          </form>
        )}

        <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center dark:border-emerald-200/12">
          <Link
            to={loginPath}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 text-xs font-semibold text-[#47635A] transition-colors hover:text-[#065F46] dark:text-emerald-200/75 dark:hover:text-emerald-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>লগইনে ফিরে যান</span>
          </Link>
        </div>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
