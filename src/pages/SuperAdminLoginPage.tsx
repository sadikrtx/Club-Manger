import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AuthCardSkeletonBody,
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
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { getAuthErrorMessage, getSaveErrorMessage, isValidEmail } from '../lib/errors';
import { ROLE_META, isClubRole } from '../lib/roles';
import { db } from '../lib/firebase';
import { isValidBdMobile, normalizeMobile } from '../lib/members';
import { maskEmail } from '../types/platform';
import {
  clearSuperAdminNextPath,
  readSuperAdminNextPath,
  rememberSuperAdminAccount,
  resolveSafeAdminNextPath,
} from '../lib/tabSession';
import {
  fetchAdminSecurityOverview,
  reportAdminFailedLogin,
  verifyAdminTwoFactor,
  type AdminSecurityOverview,
} from '../lib/adminSecurityClient';

type SetupAuthMode = 'signup' | 'login';

export function SuperAdminLoginPage() {
  const {
    firebaseUser,
    profile,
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

  const [setupMode, setSetupMode] = useState<SetupAuthMode>('signup');
  const [name, setName] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [confirmedCheck, setConfirmedCheck] = useState(false);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [secOverview, setSecOverview] = useState<AdminSecurityOverview | null>(null);
  const [secChecking, setSecChecking] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);

  const [searchParams] = useSearchParams();
  const nextFromQuery = searchParams.get('next');
  const safeNextPath = nextFromQuery
    ? resolveSafeAdminNextPath(nextFromQuery)
    : readSuperAdminNextPath();

  const isFirstSetupOpen = superAdminReady && !superAdminInitialized;
  const refusedNonAdmin = Boolean(
    superAdminReady && superAdminInitialized && firebaseUser && !isSuperAdmin,
  );
  const awaitingSetupConfirm = Boolean(
    isFirstSetupOpen && firebaseUser && !isSuperAdmin,
  );

  useEffect(() => {
    if (firebaseUser) {
      setConfirmName((prev) => prev || name.trim() || firebaseUser.displayName || '');
    }
  }, [firebaseUser, name]);

  useEffect(() => {
    if (refusedNonAdmin && loginSuccess) {
      setLoginSuccess(false);
      if (firebaseUser?.email) {
        void reportAdminFailedLogin({
          email: firebaseUser.email,
          method: 'unauthorized_admin',
          reason: 'অ্যাডমিন তালিকায় নয় এমন অ্যাকাউন্ট দিয়ে চেষ্টা',
        });
      }
    }
  }, [refusedNonAdmin, loginSuccess, firebaseUser?.email]);

  useEffect(() => {
    let active = true;
    if (!firebaseUser || !superAdminReady || !isSuperAdmin) {
      setSecOverview(null);
      setSecChecking(false);
      return;
    }
    setSecChecking(true);
    void fetchAdminSecurityOverview().then((ov) => {
      if (!active) return;
      setSecOverview(ov);
      setSecChecking(false);
    });
    return () => {
      active = false;
    };
  }, [firebaseUser, superAdminReady, isSuperAdmin]);

  const twoFactorPassed =
    !secChecking &&
    (!secOverview ||
      (secOverview.ipAllowed !== false &&
        (!secOverview.twoFactor.enabled || secOverview.twoFactor.sessionVerified)));

  useEffect(() => {
    if (firebaseUser && superAdminReady && isSuperAdmin && twoFactorPassed) {
      rememberSuperAdminAccount({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        name: (profile?.name || firebaseUser.displayName || firebaseUser.email || 'সুপার অ্যাডমিন').trim(),
      });
      clearSuperAdminNextPath();
    }
  }, [firebaseUser, superAdminReady, isSuperAdmin, twoFactorPassed, profile?.name]);

  if (firebaseUser && superAdminReady && isSuperAdmin && twoFactorPassed) {
    return <Navigate to={safeNextPath} replace />;
  }

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    const clean = identifier.trim();
    const isEmail = isValidEmail(clean);
    const isPhone = isValidBdMobile(clean);

    if (!clean || !password) {
      setError('ইমেইল বা মোবাইল এবং পাসওয়ার্ড দিন।');
      return;
    }
    if (!isEmail && !isPhone) {
      setError('সঠিক ইমেইল বা ১১ সংখ্যার মোবাইল দিন।');
      return;
    }

    setSubmitting(true);
    try {
      let resolvedEmail = clean;
      if (isPhone && !isEmail) {
        const mobileNorm = normalizeMobile(clean);
        const snap = await getDoc(doc(db, 'phoneLoginIndex', mobileNorm));
        if (!snap.exists()) {
          setError('এই নম্বরে কোনো অ্যাকাউন্ট পাওয়া যায়নি।');
          return;
        }
        const data = snap.data() as { email?: string };
        if (!data.email) {
          setError('এই নম্বরে ইমেইল যুক্ত নেই। ইমেইল দিয়ে লগইন করুন।');
          return;
        }
        resolvedEmail = data.email;
      }
      await loginWithEmail(resolvedEmail, password, 'committee');
      setLoginSuccess(true);
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setError(msg);
      void reportAdminFailedLogin({
        email: clean,
        method: 'password',
        reason: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const cleanName = name.trim();
    const cleanEmail = identifier.trim();
    if (!cleanName) {
      setError('আপনার পূর্ণ নাম লিখুন।');
      return;
    }
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setError('সঠিক একটি ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (password.length < 8) {
      setError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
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
        setInfoMsg('এই ইমেইলে অ্যাকাউন্ট আছে। পাসওয়ার্ড বা Google দিয়ে লগইন করুন।');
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
      setLoginSuccess(true);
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
      setError('সেটআপ নিশ্চিত করতে টিক দিন।');
      return;
    }
    setSubmitting(true);
    try {
      await completeSuperAdminFirstSetup(confirmName.trim() || undefined);
      setLoginSuccess(true);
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
      setInfoMsg('যাচাই লিংক ইমেইলে পাঠানো হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'যাচাই লিংক পাঠানো যায়নি।');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleTwoFactorVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!twoFactorCode.trim()) {
      setError('Authenticator কোড বা ব্যাকআপ কোড লিখুন।');
      return;
    }
    setTwoFactorBusy(true);
    try {
      await verifyAdminTwoFactor(twoFactorCode.trim());
      const updated = await fetchAdminSecurityOverview();
      setSecOverview(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'কোডটি সঠিক নয়।');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const title = isFirstSetupOpen ? 'প্রথম সুপার অ্যাডমিন সেটআপ' : 'সুপার অ্যাডমিন লগইন';
  const subtitle = isFirstSetupOpen
    ? 'এককালীন মালিকানা সেটআপ সম্পন্ন করুন'
    : 'প্ল্যাটফর্ম পরিচালকের সংরক্ষিত প্রবেশ';

  return (
    <AuthDesktopShell
      variant="admin"
      clubNameBn={platformSettings.appName}
      logoUrl={platformLogoUrl}
      tagline="প্ল্যাটফর্মের সকল ক্লাব ও সিস্টেম নিয়ন্ত্রণের সংরক্ষিত প্যানেল।"
    >
      <AuthGateCard variant="admin">
        {!superAdminReady || (firebaseUser && isSuperAdmin && secChecking) ? (
          <AuthCardSkeletonBody />
        ) : firebaseUser && isSuperAdmin && secOverview?.ipAllowed === false ? (
          <div className="space-y-4">
            <AuthGateHeader role="admin" title="IP অনুমোদিত নয়" subtitle="নিরাপত্তা নীতিমালা অনুযায়ী প্রবেশ সীমাবদ্ধ" />
            <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-xs leading-relaxed text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-100">
              <p className="font-bold">আপনার বর্তমান IP ঠিকানা অনুমোদিত তালিকায় নেই।</p>
              <p className="mt-1 font-mono tabular-nums opacity-90">{secOverview.callerIp || 'অজানা IP'}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[#10231C]/15 bg-white text-xs font-semibold text-[#47635A] hover:bg-slate-50 dark:border-white/15 dark:bg-white/6 dark:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>সাইন আউট</span>
            </button>
          </div>
        ) : firebaseUser && isSuperAdmin && secOverview?.twoFactor.enabled && !secOverview.twoFactor.sessionVerified ? (
          <div className="space-y-4">
            <AuthGateHeader
              role="admin"
              title="২-ধাপ যাচাই"
              subtitle="Authenticator অ্যাপের ৬-অঙ্কের কোড বা ব্যাকআপ কোড দিন"
            />
            <form onSubmit={handleTwoFactorVerify} className="space-y-3.5" noValidate>
              {error && <AuthErrorAlert message={error} />}
              <div>
                <label
                  htmlFor="admin-2fa-code"
                  className="mb-1.5 block text-xs font-bold text-[#10231C] dark:text-slate-200"
                >
                  যাচাই কোড
                </label>
                <input
                  id="admin-2fa-code"
                  type="text"
                  autoComplete="one-time-code"
                  value={twoFactorCode}
                  onChange={(e) => {
                    setTwoFactorCode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="১২৩৪৫৬ বা ABCD-1234"
                  className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-center font-mono text-base font-bold tracking-widest text-[#072B22] outline-none focus:border-[#059669] dark:border-white/15 dark:bg-[#0D1E19] dark:text-white"
                />
              </div>
              <AuthPrimaryButton
                type="submit"
                loading={twoFactorBusy}
                icon={ShieldCheck}
                label="যাচাই করে প্রবেশ করুন"
                loadingLabel="যাচাই হচ্ছে…"
              />
              <button
                type="button"
                disabled={twoFactorBusy}
                onClick={() => {
                  setTwoFactorCode('');
                  setError(null);
                  void logout();
                }}
                className="tap-scale flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[#10231C]/15 bg-white text-xs font-semibold text-[#47635A] hover:bg-slate-50 dark:border-white/15 dark:bg-white/6 dark:text-slate-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>অন্য অ্যাকাউন্ট ব্যবহার করুন</span>
              </button>
            </form>
          </div>
        ) : (
          <>
            <AuthGateHeader role="admin" title={title} subtitle={subtitle} />

            {awaitingSetupConfirm && firebaseUser ? (
              <form onSubmit={handleConfirmFirstSetup} className="mt-5 space-y-4" noValidate>
                {error && <AuthErrorAlert message={error} />}

                <div className="rounded-2xl border border-[#10231C]/12 bg-slate-50/90 p-3.5 dark:border-white/12 dark:bg-white/5">
                  <p className="text-xs text-[#47635A] dark:text-slate-300">নির্বাচিত অ্যাকাউন্ট</p>
                  <p className="mt-0.5 break-all text-sm font-bold text-[#10231C] dark:text-white">{firebaseUser.email}</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                    <CheckCircle2 className="auth-check-pop h-3.5 w-3.5" />
                    <span>{firebaseUser.emailVerified ? 'যাচাইকৃত' : 'ইমেইল + পাসওয়ার্ড'}</span>
                  </p>
                </div>

                <IconInputField
                  id="setup-admin-name"
                  label="অ্যাডমিনের নাম"
                  icon={User}
                  maxLength={100}
                  value={confirmName}
                  onChange={setConfirmName}
                  placeholder="আপনার নাম লিখুন"
                />

                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#10231C]/12 bg-white/80 p-3 text-xs leading-relaxed text-[#10231C] dark:border-white/12 dark:bg-white/5 dark:text-slate-100">
                  <input
                    type="checkbox"
                    checked={confirmedCheck}
                    onChange={(e) => {
                      setConfirmedCheck(e.target.checked);
                      if (error) setError(null);
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#059669]"
                  />
                  <span>আমি স্থায়ী সুপার অ্যাডমিন হিসেবে সেটআপ নিশ্চিত করছি।</span>
                </label>

                <AuthPrimaryButton
                  type="submit"
                  loading={submitting}
                  success={loginSuccess}
                  icon={ShieldCheck}
                  label="নিশ্চিত করুন"
                  loadingLabel="সম্পন্ন হচ্ছে…"
                />

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setConfirmedCheck(false);
                    setError(null);
                    setInfoMsg(null);
                    void logout();
                  }}
                  className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[#10231C]/15 bg-white text-xs font-semibold text-[#47635A] hover:bg-slate-50 dark:border-white/15 dark:bg-white/6 dark:text-slate-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>অন্য অ্যাকাউন্ট ব্যবহার করুন</span>
                </button>
              </form>
            ) : isFirstSetupOpen && !firebaseUser ? (
              <div className="mt-5">
                <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-[#F3F6F5] p-1 dark:bg-white/6">
                  <button
                    type="button"
                    onClick={() => {
                      setSetupMode('signup');
                      setError(null);
                      setInfoMsg(null);
                    }}
                    className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition ${
                      setupMode === 'signup'
                        ? 'bg-slate-900 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                        : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300'
                    }`}
                  >
                    নতুন অ্যাকাউন্ট
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSetupMode('login');
                      setError(null);
                      setInfoMsg(null);
                    }}
                    className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition ${
                      setupMode === 'login'
                        ? 'bg-slate-900 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                        : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300'
                    }`}
                  >
                    লগইন করুন
                  </button>
                </div>

                <PendingGoogleLinkPrompt />

                {infoMsg && (
                  <p className="mb-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200">
                    {infoMsg}
                  </p>
                )}

                {error && !pendingGoogleLink && (
                  <div className="mb-3">
                    <AuthErrorAlert message={error} />
                  </div>
                )}

                {setupMode === 'signup' ? (
                  <form onSubmit={handleSetupSignupSubmit} className="space-y-3.5" noValidate>
                    <IconInputField
                      id="admin-setup-name"
                      label="পূর্ণ নাম"
                      icon={User}
                      maxLength={100}
                      value={name}
                      onChange={setName}
                      placeholder="আপনার নাম লিখুন"
                    />
                    <IconInputField
                      id="admin-setup-email"
                      label="ইমেইল"
                      icon={Mail}
                      type="email"
                      autoComplete="email"
                      value={identifier}
                      onChange={setIdentifier}
                      placeholder="owner@gmail.com"
                    />
                    <PasswordField
                      id="admin-setup-pass"
                      label="পাসওয়ার্ড"
                      value={password}
                      onChange={setPassword}
                      placeholder="কমপক্ষে ৮ অক্ষর"
                      autoComplete="new-password"
                    />
                    <PasswordField
                      id="admin-setup-confirm-pass"
                      label="পাসওয়ার্ড নিশ্চিত করুন"
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      placeholder="একই পাসওয়ার্ড আবার লিখুন"
                      autoComplete="new-password"
                    />
                    <AuthPrimaryButton
                      type="submit"
                      disabled={googleSubmitting}
                      loading={submitting}
                      icon={UserPlus}
                      label="এগিয়ে যান"
                      loadingLabel="তৈরি হচ্ছে…"
                    />
                  </form>
                ) : (
                  <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                    <IconInputField
                      id="admin-login-identifier"
                      label="ইমেইল বা মোবাইল"
                      icon={Mail}
                      autoComplete="off"
                      value={identifier}
                      onChange={setIdentifier}
                      placeholder="name@example.com বা 017XXXXXXXX"
                    />
                    <PasswordField
                      id="admin-login-pass"
                      label="পাসওয়ার্ড"
                      autoComplete="off"
                      value={password}
                      onChange={setPassword}
                      rightAction={
                        <Link
                          to="/forgot-password?gate=admin"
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
                )}

                <AuthDivider />

                <AuthGoogleButton
                  onClick={() => void handleGoogle()}
                  disabled={submitting}
                  loading={googleSubmitting}
                />
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {refusedNonAdmin && (
                  <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-3.5 text-sm text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/45 dark:text-amber-100">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold">এই অ্যাকাউন্টটি সুপার অ্যাডমিন নয়</p>
                        <p className="mt-0.5 break-all text-xs opacity-90">
                          আপনি এখন{' '}
                          <span className="font-semibold">
                            {(profile?.name || firebaseUser?.displayName || '').trim() ||
                              maskEmail(firebaseUser?.email || '')}
                          </span>
                          {profile?.role && isClubRole(profile.role)
                            ? ` (${ROLE_META[profile.role]?.label || 'সদস্য'})`
                            : ''}{' '}
                          হিসেবে লগইন আছেন ({maskEmail(firebaseUser?.email || '')})। এই অ্যাকাউন্টটি সুপার অ্যাডমিন তালিকায় নেই।
                        </p>
                      </div>
                    </div>

                    {!firebaseUser?.emailVerified && (
                      <div className="space-y-2 rounded-xl border border-amber-300/70 bg-white/75 p-2.5 text-xs dark:border-amber-400/25 dark:bg-black/20">
                        <p className="font-semibold">ইমেইল যাচাই বাকি রয়েছে।</p>
                        {infoMsg && <p className="font-semibold text-[#065F46] dark:text-emerald-300">{infoMsg}</p>}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={verifyBusy}
                            onClick={() => void handleSendVerify()}
                            className="min-h-[38px] rounded-lg bg-amber-600 px-2.5 text-xs font-semibold text-white"
                          >
                            {verifyBusy ? 'পাঠানো হচ্ছে…' : 'লিংক পাঠান'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void reloadAuthUser()}
                            className="min-h-[38px] rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-semibold text-amber-950 dark:border-amber-400/40 dark:bg-white/10 dark:text-amber-100"
                          >
                            অবস্থা যাচাই
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setInfoMsg(null);
                          setLoginSuccess(false);
                          void logout();
                        }}
                        className="tap-scale inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-current/20 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 dark:bg-white/10 dark:text-rose-200"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>লগআউট ও অন্য অ্যাকাউন্ট</span>
                      </button>
                      <Link
                        to="/home"
                        className="tap-scale inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#047857]"
                      >
                        ক্লাবে ফিরুন
                      </Link>
                    </div>
                  </div>
                )}

                <PendingGoogleLinkPrompt />
                <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                  {error && !pendingGoogleLink && <AuthErrorAlert message={error} />}

                  <IconInputField
                    id="admin-email"
                    label="ইমেইল বা মোবাইল"
                    icon={Mail}
                    autoComplete="off"
                    value={identifier}
                    onChange={(val) => {
                      setIdentifier(val);
                      if (error) setError(null);
                    }}
                    placeholder="name@example.com বা 017XXXXXXXX"
                    disabled={submitting || googleSubmitting}
                  />

                  <PasswordField
                    id="admin-password"
                    label="পাসওয়ার্ড"
                    autoComplete="off"
                    value={password}
                    onChange={(val) => {
                      setPassword(val);
                      if (error) setError(null);
                    }}
                    disabled={submitting || googleSubmitting}
                    rightAction={
                      <Link
                        to="/forgot-password?gate=admin"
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
              </div>
            )}

            <AuthLoginSwitcher currentGate="admin" />
          </>
        )}
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
