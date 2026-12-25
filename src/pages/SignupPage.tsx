import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Info, UserPlus } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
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
  confirmPassword?: string;
}

export function SignupPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next');
  const inviteId = searchParams.get('invite') || '';
  const brand = usePublicClubBrand(slug);
  const hasClubContext = Boolean(brand.slug && !brand.notFound);
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const { signupWithEmail, loginWithGoogle } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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

  const passwordStrength = useMemo(() => {
    if (!password) return { score: 0, label: '', barClass: 'bg-slate-200' };
    let score = 0;
    if (password.length >= 6) score += 1;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
    if (score <= 1) return { score: 1, label: 'দুর্বল', barClass: 'bg-rose-500' };
    if (score === 2) return { score: 2, label: 'মাঝারি', barClass: 'bg-amber-500' };
    return { score: Math.min(score, 4), label: score >= 4 ? 'অনেক শক্তিশালী' : 'ভালো', barClass: 'bg-[#059669]' };
  }, [password]);

  const validateField = (key: keyof SignupFieldErrors, val: string): string | undefined => {
    const clean = val.trim();
    if (key === 'name') {
      if (!clean) return 'আপনার পূর্ণ নাম লিখুন।';
      if (clean.length > FIELD_LIMITS.NAME_MAX) return 'নাম ১০০ অক্ষরের মধ্যে হতে হবে।';
    }
    if (key === 'phone') {
      const norm = normalizeMobile(toEnglishDigits(clean));
      if (!norm) return 'মোবাইল নম্বর লিখুন।';
      if (norm.length < 10) return 'সঠিক মোবাইল নম্বর লিখুন (যেমন: 01XXXXXXXXX)।';
    }
    if (key === 'email') {
      if (!clean) return 'ইমেইল ঠিকানা লিখুন।';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    }
    if (key === 'password') {
      if (!val) return 'পাসওয়ার্ড লিখুন।';
      if (val.length < 6) return 'পাসওয়ার্ড কমপক্ষে 6 অক্ষরের হতে হবে।';
    }
    if (key === 'confirmPassword') {
      if (!val) return 'পাসওয়ার্ডটি আবার লিখুন।';
      if (val !== password) return 'দুটি পাসওয়ার্ড মেলেনি।';
    }
    return undefined;
  };

  const handleBlur = (key: keyof SignupFieldErrors, val: string) => {
    setFieldErrors((prev) => ({ ...prev, [key]: validateField(key, val) }));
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
      confirmPassword: validateField('confirmPassword', confirmPassword),
    };
    const cleanErrs = Object.fromEntries(
      Object.entries(errs).filter(([, v]) => Boolean(v)),
    ) as SignupFieldErrors;
    setFieldErrors(cleanErrs);

    const firstKey = Object.keys(cleanErrs)[0];
    if (firstKey) {
      if (firstKey === 'name' || firstKey === 'phone') setStep(1);
      document.getElementById(`signup-${firstKey}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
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
    `min-h-[50px] w-full rounded-2xl border bg-white/95 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
      hasErr
        ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-200'
        : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
    }`;

  return (
    <AuthDesktopShell
      clubNameBn={brand.nameBn}
      clubNameEn={brand.nameEn}
      logoUrl={brand.logoUrl}
      tagline={brand.tagline}
    >
      <div className="glass-surface mx-auto w-full max-w-md rounded-[24px] p-5 sm:p-8 lg:shadow-xl">
        <div className="flex flex-col items-center text-center">
          <div className="flex flex-col items-center lg:hidden">
            <BrandMark logoUrl={brand.logoUrl} size="md" />
            <h1 className="mt-3 text-balance text-xl font-bold leading-snug text-[#065F46] sm:text-2xl">
              {brand.nameBn}
            </h1>
          </div>
          <p className="mt-2 text-lg font-bold text-[#065F46] lg:mt-0 lg:text-2xl">
            নতুন অ্যাকাউন্ট খুলুন
          </p>
          <p className="mt-0.5 text-xs font-medium text-[#47635A]">
            ধাপ {step === 1 ? '১' : '২'} / ২ — {step === 1 ? 'ব্যক্তিগত তথ্য' : 'লগইন তথ্য'}
          </p>
        </div>

        {/* 2-Step Progress Bar */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="h-1.5 rounded-full bg-[#059669]" />
          <div className={`h-1.5 rounded-full transition-colors ${step === 2 ? 'bg-[#059669]' : 'bg-emerald-100'}`} />
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-[#065F46]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
          <p>
            {hasClubContext ? (
              <>
                অ্যাকাউন্ট খোলার পর <strong>{brand.nameBn}</strong>-এর সভাপতির অনুমোদন পেলেই আপনি ক্লাবে প্রবেশ করতে পারবেন।
              </>
            ) : (
              'অ্যাকাউন্ট খোলার পর আপনি দুটি পথ পাবেন: বিদ্যমান কোনো ক্লাবে যোগ দেওয়া অথবা নিজের নতুন ক্লাব খোলা।'
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm leading-relaxed text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 && (
          <>
          <div>
            <label htmlFor="signup-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              পূর্ণ নাম <span className="text-rose-600">*</span>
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
              onBlur={(e) => handleBlur('name', e.target.value)}
              placeholder="আপনার পূর্ণ নাম লিখুন"
              disabled={submitting || googleSubmitting}
              className={inputCls(fieldErrors.name)}
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="signup-phone" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              মোবাইল নম্বর <span className="text-rose-600">*</span>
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
              onBlur={(e) => handleBlur('phone', e.target.value)}
              placeholder="01XXXXXXXXX"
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
            className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46]"
          >
            <span>পরবর্তী ধাপ</span>
            <ArrowRight className="h-5 w-5" />
          </button>
          </>
          )}

          {step === 2 && (
          <>
          <div>
            <label htmlFor="signup-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল <span className="text-rose-600">*</span>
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
              onBlur={(e) => handleBlur('email', e.target.value)}
              placeholder="আপনার ইমেইল লিখুন"
              disabled={submitting || googleSubmitting}
              className={inputCls(fieldErrors.email)}
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="signup-password" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              পাসওয়ার্ড <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  if (error) setError(null);
                }}
                onBlur={(e) => handleBlur('password', e.target.value)}
                placeholder="পাসওয়ার্ড তৈরি করুন"
                disabled={submitting || googleSubmitting}
                className={`${inputCls(fieldErrors.password)} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="tap-scale absolute right-0.5 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A] hover:bg-emerald-50 hover:text-[#065F46]"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {password ? (
              <div className="mt-1.5 space-y-1">
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((lvl) => (
                    <div
                      key={lvl}
                      className={`h-1 rounded-full transition-colors ${
                        passwordStrength.score >= lvl ? passwordStrength.barClass : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[11px] font-medium text-[#47635A]">
                  পাসওয়ার্ডের শক্তি: <span className="font-bold text-[#10231C]">{passwordStrength.label}</span>
                </p>
              </div>
            ) : (
              <p className="mt-1 text-xs text-[#47635A]">কমপক্ষে 6 অক্ষরের পাসওয়ার্ড দিন।</p>
            )}
            {fieldErrors.password && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.password}</p>
            )}
          </div>

          <div>
            <label htmlFor="signup-confirmPassword" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              পাসওয়ার্ড নিশ্চিত করুন <span className="text-rose-600">*</span>
            </label>
            <input
              id="signup-confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                }
              }}
              onBlur={(e) => handleBlur('confirmPassword', e.target.value)}
              placeholder="একই পাসওয়ার্ড আবার লিখুন"
              disabled={submitting || googleSubmitting}
              className={inputCls(fieldErrors.confirmPassword)}
            />
            {fieldErrors.confirmPassword && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.confirmPassword}</p>
            )}
          </div>

          <div className="grid grid-cols-[auto_1fr] gap-2.5">
            <button
              type="button"
              onClick={() => setStep(1)}
              disabled={submitting || googleSubmitting}
              className="tap-scale inline-flex min-h-[52px] items-center justify-center gap-1 rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>পিছনে</span>
            </button>
            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
            >
              {submitting ? (
                <span className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              ) : (
                <UserPlus className="h-5 w-5" />
              )}
              <span>{submitting ? 'অ্যাকাউন্ট তৈরি হচ্ছে…' : 'অ্যাকাউন্ট খুলুন'}</span>
            </button>
          </div>
          </>
          )}
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#10231C]/10" />
          <span className="text-xs font-medium text-[#47635A]">অথবা</span>
          <div className="h-px flex-1 bg-[#10231C]/10" />
        </div>

        <button
          type="button"
          onClick={() => void handleGoogle()}
          disabled={submitting || googleSubmitting}
          className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#10231C]/12 bg-white/95 px-4 text-sm font-semibold text-[#10231C] shadow-sm hover:bg-white disabled:opacity-60"
        >
          {googleSubmitting ? (
            <span className="h-5 w-5 rounded-full border-2 border-emerald-200 border-t-[#059669] animate-spin" />
          ) : (
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
          )}
          <span>Google দিয়ে চালিয়ে যান</span>
        </button>

        <div className="mt-5 space-y-2 border-t border-[#10231C]/8 pt-4 text-center">
          <Link
            to={`${basePrefix}/login`}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-[#059669]/25 bg-emerald-50/70 px-4 text-sm font-semibold text-[#065F46] hover:bg-emerald-50"
          >
            আগেই অ্যাকাউন্ট আছে? লগইন করুন
          </Link>
          {hasClubContext ? (
            <Link
              to={`${basePrefix}/apply`}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-semibold text-[#47635A] hover:bg-white/80 hover:text-[#065F46]"
            >
              শুধু সদস্য হতে আবেদন করতে চান? আবেদন ফর্ম
            </Link>
          ) : (
            <Link
              to="/join"
              className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-semibold text-[#065F46] hover:bg-emerald-50"
            >
              কোনো ক্লাবে যোগ দিতে চান?
            </Link>
          )}
        </div>
      </div>
    </AuthDesktopShell>
  );
}
