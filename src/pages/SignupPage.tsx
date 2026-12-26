import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Mail, Phone, User, UserPlus } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthDivider,
  AuthErrorAlert,
  AuthGateCard,
  AuthGateHeader,
  AuthGoogleButton,
  AuthPrimaryButton,
  IconInputField,
  PasswordField,
} from '../components/AuthDesktopShell';
import { ActiveSessionSwitchBanner } from '../components/ActiveSessionSwitchBanner';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { getAuthErrorMessage } from '../lib/errors';
import { auth, db } from '../lib/firebase';
import { normalizeMobile, toEnglishDigits } from '../lib/members';
import { ROLE_META, ROLE_ORDER, isClubRole } from '../lib/roles';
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
  const initialRoleParam = searchParams.get('role');
  const brand = usePublicClubBrand(slug);
  const { platformLogoUrl } = usePlatform();
  const hasClubContext = Boolean(brand.slug && !brand.notFound);
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const logoUrl = brand.isSpecificClub ? brand.logoUrl : platformLogoUrl;
  const monogram = brand.isSpecificClub
    ? deriveClubMonogram(brand.nameEn, brand.nameBn)
    : undefined;

  const { signupWithEmail, loginWithGoogle } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [requestedRole, setRequestedRole] = useState<ClubRole>(
    isClubRole(initialRoleParam) && initialRoleParam !== ClubRole.PRESIDENT
      ? initialRoleParam
      : ClubRole.MEMBER,
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<SignupFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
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

        <ActiveSessionSwitchBanner
          variant="signup"
          onSwitchedOut={() => {
            setError(null);
            setSignupSuccess(false);
            setFieldErrors({});
          }}
        />

        {/* Animated 2-step progress bar */}
        <div
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-emerald-950/90"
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
          {error && <AuthErrorAlert message={error} />}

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
                disabled={submitting || googleSubmitting}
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
                disabled={submitting || googleSubmitting}
                error={fieldErrors.phone}
                inputClassName="tabular-nums"
              />

              {hasClubContext && (
                <div>
                  <label
                    htmlFor="signup-role"
                    className="mb-1.5 block text-xs font-semibold text-[#10231C] dark:text-emerald-100"
                  >
                    আবেদিত পদ (ঐচ্ছিক)
                  </label>
                  <select
                    id="signup-role"
                    value={requestedRole}
                    onChange={(e) => setRequestedRole(e.target.value as ClubRole)}
                    disabled={submitting || googleSubmitting}
                    className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/12 bg-white/95 px-3.5 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-4 focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:bg-[#081712]/90 dark:text-emerald-50"
                  >
                    {ROLE_ORDER.filter((r) => r !== ClubRole.PRESIDENT).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <AuthPrimaryButton
                type="button"
                onClick={handleNextStep}
                disabled={submitting || googleSubmitting}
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
                disabled={submitting || googleSubmitting}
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
                disabled={submitting || googleSubmitting}
                error={fieldErrors.password}
              />

              <div className="grid grid-cols-[auto_1fr] gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={submitting || googleSubmitting}
                  className="inline-flex min-h-[50px] items-center justify-center gap-1 rounded-2xl border border-[#10231C]/12 bg-white/95 px-4 text-sm font-semibold text-[#47635A] shadow-xs transition-all hover:bg-[#F3F6F5] active:scale-[0.98] disabled:opacity-60 dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-100 dark:hover:bg-white/10"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>পিছনে</span>
                </button>
                <AuthPrimaryButton
                  loading={submitting}
                  success={signupSuccess}
                  disabled={googleSubmitting}
                  icon={UserPlus}
                  label="অ্যাকাউন্ট খুলুন"
                  loadingLabel="তৈরি হচ্ছে…"
                />
              </div>
            </>
          )}
        </form>

        <AuthDivider />

        <AuthGoogleButton
          onClick={() => void handleGoogle()}
          disabled={submitting}
          loading={googleSubmitting}
        />

        <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center text-xs text-[#47635A] dark:border-emerald-200/12 dark:text-emerald-100/70">
          আগেই অ্যাকাউন্ট আছে?{' '}
          <Link to={`${basePrefix}/login`} className="font-semibold text-[#059669] hover:underline dark:text-emerald-400">
            লগইন করুন
          </Link>
        </div>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
