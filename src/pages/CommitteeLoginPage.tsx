import { useState, type FormEvent } from 'react';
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
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage } from '../lib/errors';
import { db } from '../lib/firebase';
import { isValidBdMobile, normalizeMobile } from '../lib/members';
import { deriveClubMonogram } from '../lib/clubBranding';

export function CommitteeLoginPage() {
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
  const nextPath = searchParams.get('next');
  const reason = searchParams.get('reason');
  const noticeMessage =
    reason === 'expired'
      ? 'সেশন শেষ হয়েছে। আবার লগইন করুন।'
      : reason === 'auth' || nextPath
        ? 'আগে কমিটি প্যানেলে লগইন করুন।'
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
      const firstId = errs.identifier ? 'committee-identifier' : 'committee-password';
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
      await loginWithEmail(resolvedEmail, password, 'committee');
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
      await loginWithGoogle('committee');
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
      variant="committee"
      clubNameBn={brand.nameBn}
      logoUrl={logoUrl}
      monogram={monogram}
      tagline="দায়িত্বশীলদের জন্য অনুমোদন, হিসাব ও ক্লাব পরিচালনার প্যানেল।"
    >
      <AuthGateCard variant="committee">
        <AuthGateHeader
          role="committee"
          title="কমিটি লগইন"
          subtitle="কমিটি দায়িত্বশীলদের জন্য প্রবেশ"
        />

        <ActiveSessionSwitchBanner
          variant="committee"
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
            id="committee-identifier"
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
            id="committee-password"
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
                to={`${basePrefix}/forgot-password?gate=committee`}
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
            loadingLabel="যাচাই হচ্ছে…"
          />
        </form>

        <AuthDivider />

        <AuthGoogleButton
          onClick={() => void handleGoogle()}
          disabled={submitting}
          loading={googleSubmitting}
        />

        <AuthLoginSwitcher
          currentGate="committee"
          basePrefix={basePrefix}
          isSpecificClub={brand.isSpecificClub}
        />
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
