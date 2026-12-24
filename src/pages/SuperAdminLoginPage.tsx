import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { getAuthErrorMessage, getSaveErrorMessage, isValidEmail } from '../lib/errors';

type SetupAuthMode = 'signup' | 'login';

export function SuperAdminLoginPage() {
  const {
    firebaseUser,
    loginWithEmail,
    loginWithGoogle,
    signupAdminWithEmail,
    pendingGoogleLink,
    sendVerificationEmail,
    reloadAuthUser,
    logout,
  } = useAuth();
  const {
    platformSettings,
    platformLogoUrl,
    isSuperAdmin,
    superAdminInitialized,
    superAdminReady,
    completeSuperAdminFirstSetup,
  } = usePlatform();

  // First-time setup vs standard login state
  const [setupMode, setSetupMode] = useState<SetupAuthMode>('signup');
  const [name, setName] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [confirmedCheck, setConfirmedCheck] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);

  useEffect(() => {
    if (firebaseUser) {
      setConfirmName((prev) => prev || name.trim() || firebaseUser.displayName || '');
    }
  }, [firebaseUser, name]);

  if (firebaseUser && superAdminReady && isSuperAdmin) {
    return <Navigate to="/admin" replace />;
  }

  // Once initialized, setup never reopens and non-Super-Admin accounts are strictly refused.
  const isFirstSetupOpen = superAdminReady && !superAdminInitialized;
  const refusedNonAdmin = Boolean(
    superAdminReady && superAdminInitialized && firebaseUser && !isSuperAdmin,
  );
  const awaitingSetupConfirm = Boolean(
    isFirstSetupOpen && firebaseUser && !isSuperAdmin,
  );

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('ইমেইল ও পাসওয়ার্ড উভয়ই লিখুন।');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setError('সঠিক একটি Gmail বা ইমেইল ঠিকানা লিখুন।');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithEmail(cleanEmail, password, 'committee');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName) {
      setError('অনুগ্রহ করে আপনার নাম লিখুন।');
      return;
    }
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setError('সঠিক একটি Gmail বা ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (password.length < 6) {
      setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (password !== confirmPassword) {
      setError('দুটি পাসওয়ার্ড মেলেনি।');
      return;
    }

    setSubmitting(true);
    try {
      await signupAdminWithEmail({
        name: cleanName,
        email: cleanEmail,
        password,
      });
      setConfirmName(cleanName);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/email-already-in-use') {
        setSetupMode('login');
        setPassword('');
        setConfirmPassword('');
        setInfoMsg(
          'এই ইমেইলে ইতিমধ্যেই একটি অ্যাকাউন্ট রয়েছে (যেমন ক্লাব অ্যাকাউন্ট)। অনুগ্রহ করে একই পাসওয়ার্ড দিয়ে লগইন করুন বা নিচের Google বাটন ব্যবহার করুন — ক্লাব পোর্টাল সম্পূর্ণ আলাদা ও অক্ষুণ্ণ থাকবে।',
        );
      } else {
        setError(getAuthErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setInfoMsg(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle('committee');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code !== 'auth/account-exists-with-different-credential') {
        setError(getAuthErrorMessage(err));
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleConfirmFirstSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!confirmedCheck) {
      setError('প্রথম সুপার অ্যাডমিন হিসেবে সেটআপ নিশ্চিত করতে অনুগ্রহ করে টিক দিন।');
      return;
    }
    setSubmitting(true);
    try {
      await completeSuperAdminFirstSetup(confirmName.trim() || undefined);
    } catch (err) {
      setError(err instanceof Error && !('code' in err) ? err.message : getSaveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendVerify = async () => {
    setVerifyBusy(true);
    setInfoMsg(null);
    setError(null);
    try {
      await sendVerificationEmail();
      setInfoMsg('যাচাই লিংক আপনার ইমেইলে পাঠানো হয়েছে। লিংকে ক্লিক করে "অবস্থা যাচাই" ট্যাপ করুন।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'যাচাই লিংক পাঠানো যায়নি।');
    } finally {
      setVerifyBusy(false);
    }
  };

  return (
    <AuthDesktopShell
      variant="committee"
      clubNameBn={isFirstSetupOpen ? 'প্রথম সুপার অ্যাডমিন সেটআপ' : 'সুপার অ্যাডমিন প্যানেল'}
      clubNameEn={platformSettings.appName}
      logoUrl={platformLogoUrl}
      tagline={
        isFirstSetupOpen
          ? 'এককালীন মালিকানা সেটআপ — সম্পন্ন হলে স্থায়ীভাবে বন্ধ হয়ে যাবে।'
          : 'শুধুমাত্র অনুমোদিত সুপার অ্যাডমিন অ্যাকাউন্টের জন্য সংরক্ষিত প্রবেশদ্বার।'
      }
    >
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-[24px] border border-emerald-950/20 bg-white/92 shadow-2xl backdrop-blur-xl">
        <div className="bg-gradient-to-br from-[#021C16] via-[#064E3B] to-[#065F46] px-6 pb-5 pt-6 text-center text-white">
          <div className="flex flex-col items-center">
            <div className="rounded-2xl bg-white/95 p-1 shadow-md">
              <BrandMark logoUrl={platformLogoUrl} size="md" />
            </div>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-white/10 px-3 py-1 text-xs font-bold text-emerald-100">
              {isFirstSetupOpen ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>প্রথম সুপার অ্যাডমিন সেটআপ</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>সুপার অ্যাডমিন গেট</span>
                </>
              )}
            </div>
            <h1 className="mt-2.5 text-xl font-bold text-white">
              {isFirstSetupOpen ? 'প্রথম সুপার অ্যাডমিন সেটআপ' : 'সুপার অ্যাডমিন লগইন'}
            </h1>
            <p className="mt-1 text-xs text-emerald-100/80">{platformSettings.appName}</p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {!superAdminReady ? (
            <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
              <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#059669]/25 border-t-[#059669]" />
              <p className="text-sm font-semibold text-[#47635A]">সুপার অ্যাডমিন অবস্থা যাচাই হচ্ছে…</p>
            </div>
          ) : awaitingSetupConfirm && firebaseUser ? (
            <form onSubmit={handleConfirmFirstSetup} className="space-y-4" noValidate>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/85 p-4 text-xs leading-relaxed text-[#064E3B]">
                <p className="font-bold">এককালীন মালিকানা সেটআপ — শেষ ধাপ</p>
                <p className="mt-1">
                  নিশ্চিত করার সাথে সাথে এই Gmail প্ল্যাটফর্মের <strong>প্রথম সুপার অ্যাডমিন</strong> হবে এবং{' '}
                  <strong>প্রথম-সেটআপ চিরতরে বন্ধ</strong> হয়ে যাবে। একই Gmail-এ কোনো ক্লাব সভাপতি বা সদস্য অ্যাকাউন্ট থাকলে তা আলাদাভাবে চালু থাকবে।
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="rounded-2xl border border-[#065F46]/15 bg-slate-50/80 p-3.5">
                <p className="text-[11px] font-semibold text-[#47635A]">নির্বাচিত Gmail অ্যাকাউন্ট</p>
                <p className="mt-0.5 break-all text-sm font-bold text-[#10231C]">{firebaseUser.email}</p>
                <span
                  className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    firebaseUser.emailVerified
                      ? 'bg-emerald-100 text-[#065F46]'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {firebaseUser.emailVerified ? 'Google / ইমেইল যাচাইকৃত' : 'ইমেইল + পাসওয়ার্ড'}
                </span>
              </div>

              <div>
                <label htmlFor="setup-admin-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                  অ্যাডমিনের নাম
                </label>
                <input
                  id="setup-admin-name"
                  type="text"
                  maxLength={100}
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  placeholder="আপনার নাম লিখুন"
                  className="min-h-[48px] w-full rounded-2xl border border-[#064E3B]/20 bg-white px-4 text-sm text-[#10231C]"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#065F46]/15 bg-white p-3.5 text-xs leading-relaxed text-[#10231C]">
                <input
                  type="checkbox"
                  checked={confirmedCheck}
                  onChange={(e) => {
                    setConfirmedCheck(e.target.checked);
                    if (error) setError(null);
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#059669]"
                />
                <span>
                  আমি নিশ্চিত করছি যে <strong>{firebaseUser.email}</strong> প্রথম ও স্থায়ী সুপার অ্যাডমিন হিসেবে নিবন্ধিত হবে এবং প্রথম-সেটআপ চিরতরে বন্ধ হয়ে যাবে।
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md hover:bg-[#065F46] disabled:opacity-60"
              >
                <ShieldCheck className="h-5 w-5" />
                <span>{submitting ? 'সেটআপ সম্পন্ন হচ্ছে…' : 'নিশ্চিত করুন ও সুপার অ্যাডমিন হন'}</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setConfirmedCheck(false);
                  setError(null);
                  setInfoMsg(null);
                  void logout();
                }}
                className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[#10231C]/15 bg-white text-xs font-bold text-[#47635A] hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" />
                <span>অন্য Gmail দিয়ে চেষ্টা করুন (লগআউট)</span>
              </button>
            </form>
          ) : isFirstSetupOpen && !firebaseUser ? (
            <>
              <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs leading-relaxed text-[#064E3B]">
                এখনো কোনো সুপার অ্যাডমিন সেট করা হয়নি। আপনার Gmail দিয়ে সাইন আপ বা লগইন করে নিশ্চিত করলেই এই সেটআপ চিরতরে বন্ধ হয়ে যাবে।
              </div>

              <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-emerald-950/6 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode('signup');
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className={`min-h-[40px] rounded-xl px-3 text-xs font-bold transition ${
                    setupMode === 'signup'
                      ? 'bg-[#064E3B] text-white shadow-sm'
                      : 'text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  নতুন অ্যাকাউন্ট (সাইন আপ)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode('login');
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className={`min-h-[40px] rounded-xl px-3 text-xs font-bold transition ${
                    setupMode === 'login'
                      ? 'bg-[#064E3B] text-white shadow-sm'
                      : 'text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  আগে অ্যাকাউন্ট থাকলে লগইন
                </button>
              </div>

              <PendingGoogleLinkPrompt />

              {infoMsg && (
                <div className="mb-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-[#065F46]">
                  {infoMsg}
                </div>
              )}

              {error && !pendingGoogleLink && (
                <div className="mb-3 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              {setupMode === 'signup' ? (
                <form onSubmit={handleSetupSignupSubmit} className="space-y-3.5" noValidate>
                  <div>
                    <label htmlFor="admin-setup-name" className="mb-1 block text-xs font-semibold text-[#10231C]">
                      পূর্ণ নাম <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="admin-setup-name"
                      type="text"
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="মালিকের পূর্ণ নাম"
                      className="min-h-[48px] w-full rounded-2xl border border-[#064E3B]/20 bg-white px-4 text-sm text-[#10231C]"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-setup-email" className="mb-1 block text-xs font-semibold text-[#10231C]">
                      Gmail / ইমেইল <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="admin-setup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@gmail.com"
                      className="min-h-[48px] w-full rounded-2xl border border-[#064E3B]/20 bg-white px-4 text-sm text-[#10231C]"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-setup-pass" className="mb-1 block text-xs font-semibold text-[#10231C]">
                      পাসওয়ার্ড <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="admin-setup-pass"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="কমপক্ষে ৬ অক্ষর"
                        className="min-h-[48px] w-full rounded-2xl border border-[#064E3B]/20 bg-white pl-4 pr-12 text-sm text-[#10231C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                        className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-[#47635A]"
                      >
                        {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="admin-setup-confirm-pass" className="mb-1 block text-xs font-semibold text-[#10231C]">
                      পাসওয়ার্ড নিশ্চিত করুন <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="admin-setup-confirm-pass"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="একই পাসওয়ার্ড আবার লিখুন"
                      className="min-h-[48px] w-full rounded-2xl border border-[#064E3B]/20 bg-white px-4 text-sm text-[#10231C]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-md hover:bg-[#065F46] disabled:opacity-60"
                  >
                    <UserPlus className="h-4.5 w-4.5" />
                    <span>{submitting ? 'অ্যাকাউন্ট তৈরি হচ্ছে…' : 'অ্যাকাউন্ট তৈরি ও পরের ধাপে যান'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                  <div>
                    <label htmlFor="admin-login-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                      আপনার Gmail / ইমেইল
                    </label>
                    <input
                      id="admin-login-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@gmail.com"
                      className="min-h-[50px] w-full rounded-2xl border border-[#064E3B]/20 bg-white px-4 text-base text-[#10231C]"
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label htmlFor="admin-login-pass" className="block text-sm font-semibold text-[#10231C]">
                        পাসওয়ার্ড
                      </label>
                      <Link
                        to="/forgot-password?gate=admin"
                        className="text-xs font-semibold text-[#065F46] hover:underline"
                      >
                        পাসওয়ার্ড ভুলে গেছেন?
                      </Link>
                    </div>
                    <div className="relative">
                      <input
                        id="admin-login-pass"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="min-h-[50px] w-full rounded-2xl border border-[#064E3B]/20 bg-white pl-4 pr-12 text-base text-[#10231C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-[#47635A]"
                      >
                        {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-md hover:bg-[#065F46] disabled:opacity-60"
                  >
                    <LogIn className="h-4.5 w-4.5" />
                    <span>{submitting ? 'যাচাই হচ্ছে…' : 'লগইন ও নিশ্চিতকরণ ধাপে যান'}</span>
                  </button>
                </form>
              )}

              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#10231C]/10" />
                <span className="text-xs font-medium text-[#47635A]">অথবা</span>
                <div className="h-px flex-1 bg-[#10231C]/10" />
              </div>

              <button
                type="button"
                onClick={() => void handleGoogle()}
                disabled={submitting || googleSubmitting}
                className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white text-sm font-semibold text-[#10231C] shadow-sm hover:bg-slate-50"
              >
                <span>{googleSubmitting ? 'অপেক্ষা করুন…' : 'Google দিয়ে সেটআপ শুরু করুন'}</span>
              </button>
            </>
          ) : refusedNonAdmin ? (
            <div className="space-y-4 text-center">
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-left text-sm text-rose-900">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <p className="font-bold">এই প্যানেল শুধু অনুমোদিত সুপার অ্যাডমিনের জন্য</p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-800">
                    আপনার বর্তমান অ্যাকাউন্টে ({firebaseUser?.email}) সুপার অ্যাডমিন অনুমতি নেই। প্রথম-সেটআপ ইতিমধ্যেই স্থায়ীভাবে বন্ধ। ক্লাব সভাপতি, সদস্য বা পাসওয়ার্ড রিসেট করা কোনো অননুমোদিত অ্যাকাউন্ট এখান থেকে প্রবেশ করতে পারবে না।
                  </p>
                </div>
              </div>

              {!firebaseUser?.emailVerified && (
                <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-left text-xs text-amber-950">
                  <p className="font-semibold">
                    আপনি যদি তালিকাভুক্ত স্টাফ অ্যাডমিন হয়ে থাকেন, তবে ইমেইল যাচাই সম্পন্ন না হওয়া পর্যন্ত প্রবেশ করা যাবে না।
                  </p>
                  {infoMsg && <p className="font-semibold text-[#065F46]">{infoMsg}</p>}
                  {error && <p className="font-semibold text-rose-700">{error}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleSendVerify()}
                      className="min-h-[40px] rounded-xl bg-amber-600 px-3 text-xs font-bold text-white"
                    >
                      {verifyBusy ? 'পাঠানো হচ্ছে…' : 'যাচাই লিংক পাঠান'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void reloadAuthUser()}
                      className="min-h-[40px] rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950"
                    >
                      অবস্থা যাচাই
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to="/home"
                  className="tap-scale flex min-h-[46px] items-center justify-center rounded-xl border border-[#065F46]/20 bg-white text-xs font-bold text-[#065F46]"
                >
                  ক্লাবে ফিরে যান
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="tap-scale flex min-h-[46px] items-center justify-center rounded-xl bg-rose-600 text-xs font-bold text-white"
                >
                  লগআউট করুন
                </button>
              </div>
            </div>
          ) : (
            <>
              <PendingGoogleLinkPrompt />
              <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                {error && !pendingGoogleLink && (
                  <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="admin-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                    অ্যাডমিন ইমেইল
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@example.com"
                    className="min-h-[50px] w-full rounded-2xl border border-[#064E3B]/20 bg-white px-4 text-base text-[#10231C]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="admin-password" className="block text-sm font-semibold text-[#10231C]">
                      পাসওয়ার্ড
                    </label>
                    <Link
                      to="/forgot-password?gate=admin"
                      className="text-xs font-semibold text-[#065F46] hover:underline"
                    >
                      পাসওয়ার্ড ভুলে গেছেন?
                    </Link>
                  </div>
                  <div className="relative">
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="min-h-[50px] w-full rounded-2xl border border-[#064E3B]/20 bg-white pl-4 pr-12 text-base text-[#10231C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-[#47635A]"
                    >
                      {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleSubmitting}
                  className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#022C22] px-5 text-base font-bold text-white shadow-md hover:bg-[#064E3B] disabled:opacity-60"
                >
                  <LogIn className="h-5 w-5" />
                  <span>{submitting ? 'যাচাই হচ্ছে…' : 'অ্যাডমিন প্যানেলে প্রবেশ'}</span>
                </button>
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
                className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white text-sm font-semibold text-[#10231C] shadow-sm hover:bg-slate-50"
              >
                <span>Google দিয়ে অ্যাডমিন লগইন</span>
              </button>
            </>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-4 text-xs">
            <Link
              to="/"
              className="inline-flex min-h-[42px] items-center gap-1.5 font-semibold text-[#47635A] hover:text-[#065F46]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>হোমে ফিরে যান</span>
            </Link>
            <div className="flex items-center gap-3 font-semibold text-[#065F46]">
              <Link to="/login" className="hover:underline">সদস্য লগইন</Link>
              <Link to="/committee-login" className="hover:underline">কমিটি লগইন</Link>
            </div>
          </div>
        </div>
      </div>
    </AuthDesktopShell>
  );
}
