import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LogIn, Mail } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthDivider,
  AuthErrorAlert,
  AuthGateCard,
  AuthGateHeader,
  AuthGoogleButton,
  AuthLoginSwitcher,
  AuthPrimaryButton,
  IconInputField,
  PasswordField,
} from '../components/AuthDesktopShell';
import { ActiveSessionSwitchBanner } from '../components/ActiveSessionSwitchBanner';
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { isCleanLogoutActive, useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage } from '../lib/errors';
import { db } from '../lib/firebase';
import { isValidBdMobile, normalizeMobile } from '../lib/members';
import { deriveClubMonogram } from '../lib/clubBranding';

export function LoginPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const brand = usePublicClubBrand(slug);
  const { platformLogoUrl } = usePlatform();
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const logoUrl = brand.isSpecificClub ? brand.logoUrl : platformLogoUrl;
  const monogram = brand.isSpecificClub
    ? deriveClubMonogram(brand.nameEn, brand.nameBn)
    : undefined;

  const { loginWithEmail, loginWithGoogle, pendingGoogleLink } = useAuth();
  const [searchParams] = useSearchParams();
  const cleanLogout = isCleanLogoutActive();
  const nextPath = cleanLogout ? null : searchParams.get('next');
  const reason = cleanLogout ? null : searchParams.get('reason');
  const hasRawParams = Boolean(searchParams.get('next') || searchParams.get('reason'));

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

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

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
          setError('এই মোবাইল নম্বরে কোনো অ্যাকাউন্ট পাওয়া যায়নি।');
          return;
        }
        const data = snap.data() as { email?: string };
        if (!data.email) {
          setError('এই নম্বরে ইমেইল যুক্ত নেই। ইমেইল দিয়ে চেষ্টা করুন।');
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

  return (
    <AuthDesktopShell
      variant="default"
      clubNameBn={brand.nameBn}
      logoUrl={logoUrl}
      monogram={monogram}
      tagline={
        brand.isSpecificClub
          ? brand.tagline
          : 'সদস্য ও কমিটি — সবাই একই লগইন থেকে প্রবেশ করুন; স্বয়ংক্রিয়ভাবে নিজের পদের ড্যাশবোর্ড খুলবে।'
      }
    >
      <AuthGateCard variant="default">
        <AuthGateHeader
          role="member"
          title="ক্লাব লগইন"
          subtitle="ইমেইল বা মোবাইল দিয়ে প্রবেশ করুন — পদ অনুযায়ী ড্যাশবোর্ড খুলবে"
        />

        <ActiveSessionSwitchBanner
          variant="member"
          onSwitchedOut={() => {
            setError(null);
            setLoginSuccess(false);
            setFieldErrors({});
          }}
        />

        {noticeMessage && (
          <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200">
            {noticeMessage}
          </p>
        )}

        <PendingGoogleLinkPrompt />

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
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
            disabled={submitting || googleSubmitting}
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
            disabled={submitting || googleSubmitting}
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
            disabled={googleSubmitting}
            loading={submitting}
            success={loginSuccess}
            icon={LogIn}
            label={loginSuccess ? 'প্রবেশ হচ্ছে…' : 'লগইন করুন'}
            loadingLabel="লগইন হচ্ছে…"
          />
        </form>

        <AuthDivider />

        <AuthGoogleButton
          onClick={() => void handleGoogle()}
          disabled={submitting}
          loading={googleSubmitting}
        />

        <AuthLoginSwitcher
          currentGate="member"
          basePrefix={basePrefix}
          isSpecificClub={brand.isSpecificClub}
        />
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
