import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, UserPlus } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthGateCard,
  AuthGateHeader,
  PasswordField,
} from '../components/AuthDesktopShell';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage } from '../lib/errors';
import { auth, db } from '../lib/firebase';
import { normalizeMobile, toEnglishDigits } from '../lib/members';
import { FIELD_LIMITS } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';

interface SignupFieldErrors {
  name?: string;
  phone?: string;
  email?: string;
  password?: string;
}

export function SignupPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next');
  const inviteId = searchParams.get('invite') || '';
  const brand = usePublicClubBrand(slug);
  const { platformLogoUrl } = usePlatform();
  const hasClubContext = Boolean(brand.slug && !brand.notFound);
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const logoUrl = brand.isSpecificClub ? brand.logoUrl : platformLogoUrl;
  const monogram = brand.isSpecificClub
    ? brand.isOwnerClub
      ? 'BGSC'
      : (brand.nameBn || 'ক').trim().slice(0, 2)
    : undefined;

  const { signupWithEmail, loginWithGoogle } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<SignupFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const attachPendingClubIfScoped = async () => {
    const user = auth.currentUser;
    if (!user || !hasClubContext || !brand.slug) return;
    const targetClubId = brand.isOwnerClub ? OWNER_CLUB_ID : brand.clubId;
    if (!targetClubId) return;
    await setDoc(
      doc(db, 'clubMemberships', `${user.uid}_${targetClubId}`),
      {
        id: `${user.uid}_${targetClubId}`,
        uid: user.uid,
        clubId: targetClubId,
        clubNameBn: (brand.nameBn || 'ক্লাব').slice(0, 140),
        clubSlug: brand.slug.slice(0, 80),
        role: 'member',
        status: 'pending',
        approverName: 'সভাপতি',
        ...(inviteId ? { inviteId: inviteId.slice(0, 128) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ).catch(() => {});
  };

  const validateField = (key: keyof SignupFieldErrors, val: string): string | undefined => {
    const clean = val.trim();
    if (key === 'name') {
      if (!clean) return 'আপনার পূর্ণ নাম লিখুন।';
      if (clean.length > FIELD_LIMITS.NAME_MAX) return 'নাম ১০০ অক্ষরের মধ্যে হতে হবে।';
    }
    if (key === 'phone') {
      const norm = normalizeMobile(toEnglishDigits(clean));
      if (!norm) return 'মোবাইল নম্বর লিখুন।';
      if (norm.length < 10) return 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।';
    }
    if (key === 'email') {
      if (!clean) return 'ইমেইল ঠিকানা লিখুন।';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    }
    if (key === 'password') {
      if (!val) return 'পাসওয়ার্ড লিখুন।';
      if (val.length < 6) return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।';
    }
    return undefined;
  };

  const handleNextStep = () => {
    setError(null);
    const errs: SignupFieldErrors = {
      name: validateField('name', name),
      phone: validateField('phone', phone),
    };
    const cleanErrs = Object.fromEntries(
      Object.entries(errs).filter(([, v]) => Boolean(v)),
    ) as SignupFieldErrors;
    setFieldErrors((prev) => ({ ...prev, name: undefined, phone: undefined, ...cleanErrs }));
    if (Object.keys(cleanErrs).length > 0) return;
    setStep(2);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      handleNextStep();
      return;
    }
    setError(null);

    const errs: SignupFieldErrors = {
      name: validateField('name', name),
      phone: validateField('phone', phone),
      email: validateField('email', email),
      password: validateField('password', password),
    };
    const cleanErrs = Object.fromEntries(
      Object.entries(errs).filter(([, v]) => Boolean(v)),
    ) as SignupFieldErrors;
    setFieldErrors(cleanErrs);

    const firstKey = Object.keys(cleanErrs)[0];
    if (firstKey) {
      if (firstKey === 'name' || firstKey === 'phone') setStep(1);
      return;
    }

    setSubmitting(true);
    try {
      await signupWithEmail({
        name: name.trim(),
        phone: toEnglishDigits(phone).trim(),
        email: email.trim(),
        password,
      });
      await attachPendingClubIfScoped();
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
      await loginWithGoogle();
      await attachPendingClubIfScoped();
      if (nextPath && nextPath.startsWith('/')) {
        navigate(nextPath, { replace: true });
      }
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      if (msg) setError(msg);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const inputCls = (hasErr?: string) =>
    `min-h-[48px] w-full rounded-xl border bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/55 focus:outline-none focus:ring-2 ${
      hasErr
        ? 'border-rose-500 focus:ring-rose-200'
        : 'border-[#10231C]/15 focus:border-[#059669] focus:ring-[#059669]/15'
    }`;

  return (
    <AuthDesktopShell
      variant="signup"
      clubNameBn={brand.nameBn}
      logoUrl={logoUrl}
      monogram={monogram}
      tagline={
        hasClubContext
          ? `${brand.nameBn}-এ সদস্য নিবন্ধন।`
          : 'সাইন আপের পর ক্লাবে যোগ দিন বা নতুন ক্লাব খুলুন।'
      }
    >
      <AuthGateCard variant="signup">
        <AuthGateHeader
          role="signup"
          title="নতুন অ্যাকাউন্ট"
          subtitle={
            hasClubContext
              ? `${brand.nameBn}-এ যোগ দিতে নিবন্ধন করুন`
              : step === 1
                ? 'শুরুতে আপনার নাম ও মোবাইল দিন'
                : 'লগইনের জন্য ইমেইল ও পাসওয়ার্ড দিন'
          }
          brandName={brand.nameBn}
          logoUrl={logoUrl}
          monogram={monogram}
        />

        {/* Slim 2-step progress bar */}
        <div className="mt-4 grid grid-cols-2 gap-1.5" aria-label={`ধাপ ${step === 1 ? '১' : '২'} / ২`}>
          <div className="h-1 rounded-full bg-[#059669]" />
          <div className={`h-1 rounded-full transition-colors ${step === 2 ? 'bg-[#059669]' : 'bg-slate-200'}`} />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 ? (
            <>
              <div>
                <label htmlFor="signup-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                  পূর্ণ নাম
                </label>
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  maxLength={FIELD_LIMITS.NAME_MAX}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                    if (error) setError(null);
                  }}
                  placeholder="আপনার নাম লিখুন"
                  disabled={submitting || googleSubmitting}
                  className={inputCls(fieldErrors.name)}
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="signup-phone" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                  মোবাইল নম্বর
                </label>
                <input
                  id="signup-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={FIELD_LIMITS.PHONE_MAX}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
                    if (error) setError(null);
                  }}
                  placeholder="017XXXXXXXX"
                  disabled={submitting || googleSubmitting}
                  className={`${inputCls(fieldErrors.phone)} tabular-nums`}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.phone}</p>
                )}
              </div>

              <button
                type="button"
                onClick={handleNextStep}
                disabled={submitting || googleSubmitting}
                className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
              >
                <span>পরবর্তী</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="signup-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                  ইমেইল
                </label>
                <input
                  id="signup-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                    if (error) setError(null);
                  }}
                  placeholder="name@example.com"
                  disabled={submitting || googleSubmitting}
                  className={inputCls(fieldErrors.email)}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
                )}
              </div>

              <PasswordField
                id="signup-password"
                label="পাসওয়ার্ড"
                value={password}
                onChange={(val) => {
                  setPassword(val);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  if (error) setError(null);
                }}
                placeholder="কমপক্ষে ৬ অক্ষর"
                autoComplete="new-password"
                disabled={submitting || googleSubmitting}
                error={fieldErrors.password}
              />

              <div className="grid grid-cols-[auto_1fr] gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={submitting || googleSubmitting}
                  className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] hover:bg-[#F3F6F5] disabled:opacity-60"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>পিছনে</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting || googleSubmitting}
                  className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
                >
                  {submitting ? (
                    <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  <span>{submitting ? 'তৈরি হচ্ছে…' : 'অ্যাকাউন্ট খুলুন'}</span>
                </button>
              </div>
            </>
          )}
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
          <span>Google দিয়ে চালিয়ে যান</span>
        </button>

        <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center text-xs text-[#47635A]">
          আগেই অ্যাকাউন্ট আছে?{' '}
          <Link to={`${basePrefix}/login`} className="font-semibold text-[#059669] hover:underline">
            লগইন করুন
          </Link>
        </div>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
