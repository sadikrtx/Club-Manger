import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, LogIn } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthGateCard,
  AuthGateHeader,
  AuthLoginSwitcher,
  PasswordField,
} from '../components/AuthDesktopShell';
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage } from '../lib/errors';
import { db } from '../lib/firebase';
import { isValidBdMobile, normalizeMobile } from '../lib/members';

export function CommitteeLoginPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const brand = usePublicClubBrand(slug);
  const { platformLogoUrl } = usePlatform();
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const logoUrl = brand.isSpecificClub ? brand.logoUrl : platformLogoUrl;
  const monogram = brand.isSpecificClub
    ? brand.isOwnerClub
      ? 'BGSC'
      : (brand.nameBn || 'ক').trim().slice(0, 2)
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
      await loginWithGoogle('committee');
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
          brandName={brand.nameBn}
          logoUrl={logoUrl}
          monogram={monogram}
        />

        {noticeMessage && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            {noticeMessage}
          </p>
        )}

        <PendingGoogleLinkPrompt />

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {error && !pendingGoogleLink && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="committee-identifier" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল বা মোবাইল
            </label>
            <input
              id="committee-identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: undefined }));
                if (error) setError(null);
              }}
              placeholder="name@example.com বা 017XXXXXXXX"
              disabled={submitting || googleSubmitting}
              className={`min-h-[48px] w-full rounded-xl border bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/55 focus:outline-none focus:ring-2 ${
                fieldErrors.identifier
                  ? 'border-rose-500 focus:ring-rose-200'
                  : 'border-[#10231C]/15 focus:border-[#059669] focus:ring-[#059669]/15'
              }`}
            />
            {fieldErrors.identifier && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.identifier}</p>
            )}
          </div>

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
                className="text-xs font-semibold text-[#059669] hover:underline"
              >
                ভুলে গেছেন?
              </Link>
            }
          />

          <button
            type="submit"
            disabled={submitting || googleSubmitting}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {submitting ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            <span>{submitting ? 'যাচাই হচ্ছে…' : 'লগইন করুন'}</span>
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
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-200 border-t-[#059669]" />
          ) : (
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
          )}
          <span>Google দিয়ে চালিয়ে যান</span>
        </button>

        <AuthLoginSwitcher
          currentGate="committee"
          basePrefix={basePrefix}
          isSpecificClub={brand.isSpecificClub}
        />
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
