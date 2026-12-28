import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Eye, LogIn, Mail } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthDivider,
  AuthEntryTabs,
  AuthErrorAlert,
  AuthFacebookButton,
  AuthGoogleButton,
  AuthPrimaryButton,
  IconInputField,
  PasswordField,
} from '../components/AuthDesktopShell';
import { ActiveSessionSwitchBanner } from '../components/ActiveSessionSwitchBanner';
import { BrandMark } from '../components/BrandMark';
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { isCleanLogoutActive, useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage, getFacebookAuthErrorMessage } from '../lib/errors';
import { db } from '../lib/firebase';
import { isValidBdMobile, normalizeMobile } from '../lib/members';
import { deriveClubMonogram } from '../lib/clubBranding';
import { getSavedAccounts } from '../lib/tabSession';

export function LoginPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const brand = usePublicClubBrand(slug);
  const { platformLogoUrl, platformSettings } = usePlatform();
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const logoUrl = brand.isSpecificClub ? brand.logoUrl : platformLogoUrl;
  const monogram = brand.isSpecificClub
    ? deriveClubMonogram(brand.nameEn, brand.nameBn)
    : undefined;

  const { loginWithEmail, loginWithGoogle, loginWithFacebook, pendingGoogleLink } = useAuth();
  const [searchParams] = useSearchParams();
  const cleanLogout = isCleanLogoutActive();
  const nextPath = cleanLogout ? null : searchParams.get('next');
  const reason = cleanLogout ? null : searchParams.get('reason');
  const hasRawParams = Boolean(searchParams.get('next') || searchParams.get('reason'));

  const tabQueryParams = new URLSearchParams();
  if (nextPath && nextPath.startsWith('/')) {
    tabQueryParams.set('next', nextPath);
  }
  const tabQuerySuffix = tabQueryParams.toString() ? `?${tabQueryParams.toString()}` : '';

  useEffect(() => {
    if (cleanLogout && hasRawParams) {
      navigate(basePrefix ? `${basePrefix}/login` : '/login', { replace: true });
    }
  }, [cleanLogout, hasRawParams, navigate, basePrefix]);

  const noticeMessage = cleanLogout
    ? null
    : reason === 'expired'
      ? 'সেশন শেষ হয়েছে। আবার লগইন করুন।'
      : reason === 'auth' || nextPath
        ? 'প্রবেশের আগে লগইন করুন।'
        : null;

  const prefillEmail = (searchParams.get('email') || '').trim();
  const [identifier, setIdentifier] = useState(prefillEmail);
  const [password, setPassword] = useState('');
  const savedAccounts = getSavedAccounts();
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [facebookSubmitting, setFacebookSubmitting] = useState(false);

  const anyBusy = submitting || googleSubmitting || facebookSubmitting;
  const showFacebookLogin = Boolean(platformSettings.facebookLoginEnabled);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const errs: { identifier?: string; password?: string } = {};

    const cleanIdentifier = identifier.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanIdentifier);
    const isPhone = isValidBdMobile(cleanIdentifier);
    if (!cleanIdentifier) {
      errs.identifier = 'ইমেইল বা মোবাইল নম্বর লিখুন।';
    } else if (!isEmail && !isPhone) {
      errs.identifier = 'সঠিক ইমেইল বা ১১ সংখ্যার মোবাইল দিন।';
    }
    if (!password) {
      errs.password = 'পাসওয়ার্ড লিখুন।';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstId = errs.identifier ? 'login-identifier' : 'login-password';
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
          setError('এই মোবাইল নম্বরে কোনো অ্যাকাউন্ট পাওয়া যায়নি।');
          return;
        }
        const data = snap.data() as { email?: string };
        if (!data.email) {
          setError('এই নম্বরে ইমেইল যুক্ত নেই। ইমেইল দিয়ে চেষ্টা করুন।');
          return;
        }
        resolvedEmail = data.email;
      }
      await loginWithEmail(resolvedEmail, password, 'member');
      setLoginSuccess(true);
      navigate(nextPath && nextPath.startsWith('/') ? nextPath : '/', { replace: true });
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
      setLoginSuccess(true);
      navigate(nextPath && nextPath.startsWith('/') ? nextPath : '/', { replace: true });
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

  const handleFacebook = async () => {
    setError(null);
    setFacebookSubmitting(true);
    try {
      await loginWithFacebook('member');
      setLoginSuccess(true);
      navigate(nextPath && nextPath.startsWith('/') ? nextPath : '/', { replace: true });
    } catch (err) {
      const msg = getFacebookAuthErrorMessage(err);
      if (msg) setError(msg);
    } finally {
      setFacebookSubmitting(false);
    }
  };

  return (
    <AuthDesktopShell
      variant="default"
      hideRolePill
      clubNameBn={brand.nameBn}
      logoUrl={logoUrl}
      monogram={monogram}
      tagline={
        brand.isSpecificClub
          ? brand.tagline
          : 'ক্লাবের সদস্য, হিসাব ও কার্যক্রম এক জায়গায়।'
      }
    >
      <div className="mx-auto w-full rounded-t-[28px] bg-white px-6 pb-8 pt-8 dark:bg-[#0A1B15] lg:max-w-[420px] lg:rounded-3xl lg:border lg:border-[#10231C]/8 lg:p-9 lg:shadow-[0_12px_40px_-20px_rgba(6,78,59,0.16)] lg:dark:border-white/10 lg:dark:bg-[#0C2019]">
        {/* Centered Header: logo center top (desktop; mobile shows centered header logo) + clean heading */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-3.5 hidden lg:flex">
            <BrandMark
              logoUrl={logoUrl}
              monogram={monogram}
              size="md"
              className="!h-12 !w-12"
              alt={brand.nameBn}
            />
          </div>
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[#10231C] dark:text-white">
            ক্লাব লগইন
          </h1>
        </div>

        <AuthEntryTabs
          activeTab="login"
          basePrefix={basePrefix}
          querySuffix={tabQuerySuffix}
        />

        {savedAccounts.length > 0 && (
          <div className="mb-4 rounded-2xl border border-[#065F46]/12 bg-emerald-50/50 p-3 text-left dark:border-emerald-900/40 dark:bg-emerald-950/30">
            <p className="text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
              সাম্প্রতিক অ্যাকাউন্ট
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {savedAccounts.map((acc) => (
                <button
                  key={acc.uid}
                  type="button"
                  onClick={() => {
                    if (acc.email) setIdentifier(acc.email);
                    setError(null);
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition ${
                    identifier.trim().toLowerCase() === acc.email
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#065F46]/15 bg-white text-[#10231C] hover:bg-emerald-50'
                  }`}
                >
                  <span>{acc.name}</span>
                  {acc.roleLabel && (
                    <span
                      className={`text-[10px] ${
                        identifier.trim().toLowerCase() === acc.email
                          ? 'text-emerald-100'
                          : 'text-[#47635A]'
                      }`}
                    >
                      ({acc.roleLabel})
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <ActiveSessionSwitchBanner
          variant="member"
          onSwitchedOut={() => {
            setError(null);
            setLoginSuccess(false);
            setFieldErrors({});
          }}
        />

        {noticeMessage && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-center text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200">
            {noticeMessage}
          </p>
        )}

        <PendingGoogleLinkPrompt
          onLinked={() => {
            setLoginSuccess(true);
            navigate(nextPath && nextPath.startsWith('/') ? nextPath : '/', { replace: true });
          }}
        />

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {error && !pendingGoogleLink && <AuthErrorAlert message={error} />}

          <IconInputField
            id="login-identifier"
            label="ইমেইল বা মোবাইল"
            icon={Mail}
            autoComplete="username"
            value={identifier}
            onChange={(val) => {
              setIdentifier(val);
              if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: undefined }));
              if (error) setError(null);
            }}
            placeholder="name@example.com বা 017XXXXXXXX"
            disabled={anyBusy}
            error={fieldErrors.identifier}
          />

          <PasswordField
            id="login-password"
            label="পাসওয়ার্ড"
            value={password}
            onChange={(val) => {
              setPassword(val);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              if (error) setError(null);
            }}
            disabled={anyBusy}
            error={fieldErrors.password}
            rightAction={
              <Link
                to={`${basePrefix}/forgot-password`}
                className="text-xs font-semibold text-[#059669] hover:underline dark:text-emerald-400"
              >
                ভুলে গেছেন?
              </Link>
            }
          />

          <AuthPrimaryButton
            type="submit"
            disabled={googleSubmitting || facebookSubmitting}
            loading={submitting}
            success={loginSuccess}
            icon={LogIn}
            label={loginSuccess ? 'প্রবেশ হচ্ছে…' : 'লগইন করুন'}
            loadingLabel="লগইন হচ্ছে…"
          />
        </form>

        <AuthDivider />

        <div className="flex items-center justify-center gap-4">
          <AuthGoogleButton
            onClick={() => void handleGoogle()}
            disabled={submitting || facebookSubmitting}
            loading={googleSubmitting}
            iconOnly
          />
          {showFacebookLogin && (
            <AuthFacebookButton
              onClick={() => void handleFacebook()}
              disabled={submitting || googleSubmitting}
              loading={facebookSubmitting}
              iconOnly
            />
          )}
        </div>

        {platformSettings.demoEnabled !== false && (
          <div className="mt-5 border-t border-[#10231C]/8 pt-4 dark:border-white/10">
            <Link
              to="/demo"
              className="tap-scale flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#059669]/30 bg-[#ECFDF5] px-4 text-sm font-semibold text-[#065F46] transition-colors hover:bg-[#D1FAE5] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
            >
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>ডেমো দেখুন</span>
            </Link>
          </div>
        )}
      </div>
    </AuthDesktopShell>
  );
}
