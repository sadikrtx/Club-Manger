import { useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Mail, Phone, User, UserPlus } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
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
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage, getFacebookAuthErrorMessage } from '../lib/errors';
import { auth, db } from '../lib/firebase';
import { normalizeMobile, toEnglishDigits } from '../lib/members';
import { ClubRole, FIELD_LIMITS } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';
import { deriveClubMonogram } from '../lib/clubBranding';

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
  const { platformLogoUrl, platformSettings } = usePlatform();
  const hasClubContext = Boolean(brand.slug && !brand.notFound);
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const logoUrl = brand.isSpecificClub ? brand.logoUrl : platformLogoUrl;
  const monogram = brand.isSpecificClub
    ? deriveClubMonogram(brand.nameEn, brand.nameBn)
    : undefined;

  const tabQueryParams = new URLSearchParams();
  if (nextPath && nextPath.startsWith('/')) {
    tabQueryParams.set('next', nextPath);
  }
  const tabQuerySuffix = tabQueryParams.toString() ? `?${tabQueryParams.toString()}` : '';

  const { signupWithEmail, loginWithGoogle, loginWithFacebook, pendingGoogleLink } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const requestedRole = ClubRole.MEMBER;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<SignupFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [facebookSubmitting, setFacebookSubmitting] = useState(false);

  const anyBusy = submitting || googleSubmitting || facebookSubmitting;
  const showFacebookLogin = Boolean(platformSettings.facebookLoginEnabled);

  const attachPendingClubIfScoped = async () => {
    const user = auth.currentUser;
    if (!user || !hasClubContext || !brand.slug) return;
    const targetClubId = brand.isOwnerClub ? OWNER_CLUB_ID : brand.clubId;
    if (!targetClubId) return;
    const memRef = doc(db, 'clubMemberships', `${user.uid}_${targetClubId}`);
    const existing = await import('firebase/firestore').then(({ getDoc }) => getDoc(memRef)).catch(() => null);
    if (existing?.exists() && existing.data()?.status === 'active') return;
    await setDoc(
      memRef,
      {
        id: `${user.uid}_${targetClubId}`,
        uid: user.uid,
        clubId: targetClubId,
        clubNameBn: (brand.nameBn || 'ক্লাব').slice(0, 140),
        clubSlug: brand.slug.slice(0, 80),
        role: 'member',
        appliedRole: requestedRole,
        status: 'pending',
        approverName: 'ক্লাব সভাপতি',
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
        requestedRole: hasClubContext ? requestedRole : undefined,
      });
      setSignupSuccess(true);
      await attachPendingClubIfScoped();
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
      await loginWithGoogle();
      setSignupSuccess(true);
      await attachPendingClubIfScoped();
      navigate(nextPath && nextPath.startsWith('/') ? nextPath : '/', { replace: true });
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      if (msg) setError(msg);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleFacebook = async () => {
    setError(null);
    setFacebookSubmitting(true);
    try {
      await loginWithFacebook();
      setSignupSuccess(true);
      await attachPendingClubIfScoped();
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
        hasClubContext
          ? `${brand.nameBn}-এ সদস্য নিবন্ধন।`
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
            নতুন অ্যাকাউন্ট
          </h1>
        </div>

        <AuthEntryTabs
          activeTab="signup"
          basePrefix={basePrefix}
          querySuffix={tabQuerySuffix}
        />

        <ActiveSessionSwitchBanner
          variant="signup"
          onSwitchedOut={() => {
            setError(null);
            setSignupSuccess(false);
            setFieldErrors({});
          }}
        />

        <PendingGoogleLinkPrompt
          onLinked={async () => {
            setSignupSuccess(true);
            await attachPendingClubIfScoped();
            navigate(nextPath && nextPath.startsWith('/') ? nextPath : '/', { replace: true });
          }}
        />

        {/* Compact 2-step progress bar */}
        <div
          className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-emerald-950/90"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={2}
          aria-valuenow={step}
          aria-label={`ধাপ ${step === 1 ? '১' : '২'} / ২`}
        >
          <div
            className={`h-full rounded-full bg-gradient-to-r from-[#059669] to-[#10B981] transition-all duration-300 ease-out ${
              step === 1 ? 'w-1/2' : 'w-full'
            }`}
          />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {error && !pendingGoogleLink && <AuthErrorAlert message={error} />}

          {step === 1 ? (
            <>
              <IconInputField
                id="signup-name"
                label="পূর্ণ নাম"
                icon={User}
                type="text"
                autoComplete="name"
                maxLength={FIELD_LIMITS.NAME_MAX}
                value={name}
                onChange={(val) => {
                  setName(val);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                  if (error) setError(null);
                }}
                placeholder="আপনার নাম লিখুন"
                disabled={anyBusy}
                error={fieldErrors.name}
              />

              <IconInputField
                id="signup-phone"
                label="মোবাইল নম্বর"
                icon={Phone}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={FIELD_LIMITS.PHONE_MAX}
                value={phone}
                onChange={(val) => {
                  setPhone(val);
                  if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
                  if (error) setError(null);
                }}
                placeholder="017XXXXXXXX"
                disabled={anyBusy}
                error={fieldErrors.phone}
                inputClassName="tabular-nums"
              />

              {hasClubContext && (
                <p className="rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2.5 text-xs font-medium text-[#065F46] dark:border-emerald-500/25 dark:bg-emerald-950/40 dark:text-emerald-200">
                  আবেদনের ধরন: <strong>সাধারণ সদস্য</strong> — ক্লাব অনুমোদনের পর কর্তৃপক্ষ প্রয়োজনমতো পদবি নির্ধারণ করবেন।
                </p>
              )}

              <AuthPrimaryButton
                type="button"
                onClick={handleNextStep}
                disabled={anyBusy}
                icon={ArrowRight}
                label="পরবর্তী"
              />
            </>
          ) : (
            <>
              <IconInputField
                id="signup-email"
                label="ইমেইল"
                icon={Mail}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(val) => {
                  setEmail(val);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  if (error) setError(null);
                }}
                placeholder="name@example.com"
                disabled={anyBusy}
                error={fieldErrors.email}
              />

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
                disabled={anyBusy}
                error={fieldErrors.password}
              />

              <div className="grid grid-cols-[auto_1fr] gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={anyBusy}
                  className="inline-flex min-h-[50px] items-center justify-center gap-1 rounded-2xl border border-[#10231C]/12 bg-white/95 px-4 text-sm font-semibold text-[#47635A] shadow-xs transition-all hover:bg-[#F3F6F5] active:scale-[0.98] disabled:opacity-60 dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-100 dark:hover:bg-white/10"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>পিছনে</span>
                </button>
                <AuthPrimaryButton
                  loading={submitting}
                  success={signupSuccess}
                  disabled={googleSubmitting || facebookSubmitting}
                  icon={UserPlus}
                  label="অ্যাকাউন্ট খুলুন"
                  loadingLabel="তৈরি হচ্ছে…"
                />
              </div>
            </>
          )}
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
      </div>
    </AuthDesktopShell>
  );
}
