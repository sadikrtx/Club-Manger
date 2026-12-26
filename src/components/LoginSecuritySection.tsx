import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  Link2,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useAuth } from '../context/AuthContext';
import { formatTimeBnEn } from '../lib/datetime';
import { isValidEmail, normalizeEmail } from '../lib/errors';
import { BANGLA_MONTHS, toBanglaDigits } from '../lib/format';
import { ROLE_META, isClubRole } from '../lib/roles';
import { ClubRole } from '../types/club';

interface LoginSecuritySectionProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

function formatBnDateTime(value: string | Date | null | undefined): string {
  if (!value) return 'তথ্য নেই';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return 'তথ্য নেই';
  const day = toBanglaDigits(d.getDate());
  const month = BANGLA_MONTHS[d.getMonth()] || '';
  const year = toBanglaDigits(d.getFullYear());
  return `${day} ${month} ${year}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

function GoogleIcon() {
  return (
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
  );
}

export function LoginSecuritySection({ onToast }: LoginSecuritySectionProps) {
  const {
    firebaseUser,
    profile,
    loginProviders,
    pendingTransfer,
    transferLogs,
    linkGoogleAccount,
    relinkGoogleToCurrentEmail,
    setAccountPassword,
    changePassword,
    sendVerificationEmail,
    reloadAuthUser,
    requestEmailTransfer,
    cancelEmailTransfer,
  } = useAuth();

  // Google link confirmation modal
  const [linkGoogleOpen, setLinkGoogleOpen] = useState(false);
  const [linkGoogleBusy, setLinkGoogleBusy] = useState(false);
  const [linkGoogleErr, setLinkGoogleErr] = useState<string | null>(null);

  // Google relink after transfer modal
  const [relinkOpen, setRelinkOpen] = useState(false);
  const [relinkPw, setRelinkPw] = useState('');
  const [relinkBusy, setRelinkBusy] = useState(false);
  const [relinkErr, setRelinkErr] = useState<string | null>(null);

  // Set or change password modal
  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);

  // Email verification actions
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [reloadBusy, setReloadBusy] = useState(false);

  // Email transfer modal
  const [transferOpen, setTransferOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [transferPw, setTransferPw] = useState('');
  const [transferAuthMode, setTransferAuthMode] = useState<'password' | 'google'>('password');
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferErr, setTransferErr] = useState<string | null>(null);
  const [cancelTransferBusy, setCancelTransferBusy] = useState(false);

  // President audit log accordion
  const [logsExpanded, setLogsExpanded] = useState(false);

  if (!firebaseUser) return null;

  const isPresident = profile?.role === ClubRole.PRESIDENT;
  const currentEmail = normalizeEmail(firebaseUser.email || profile?.email || '');
  const profileEmailNorm = normalizeEmail(profile?.email || '');
  const googleEmailNorm = normalizeEmail(loginProviders.googleEmail);
  const hasGoogleEmailMismatch =
    loginProviders.hasGoogle && Boolean(googleEmailNorm) && googleEmailNorm !== currentEmail;
  const hasProfileEmailMismatch =
    Boolean(profileEmailNorm) && Boolean(currentEmail) && profileEmailNorm !== currentEmail;
  const hasGoogleMismatch = hasGoogleEmailMismatch || hasProfileEmailMismatch;

  const handleSendVerification = async () => {
    setVerifyBusy(true);
    try {
      await sendVerificationEmail();
      onToast('success', 'যাচাই লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার দেখুন।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'যাচাই লিংক পাঠানো যায়নি।');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleReloadStatus = async () => {
    setReloadBusy(true);
    try {
      await reloadAuthUser();
      onToast('success', 'অ্যাকাউন্টের সর্বশেষ অবস্থা হালনাগাদ করা হয়েছে।');
    } catch {
      onToast('error', 'অবস্থা যাচাই করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setReloadBusy(false);
    }
  };

  const handleConfirmLinkGoogle = async () => {
    setLinkGoogleErr(null);
    setLinkGoogleBusy(true);
    try {
      await linkGoogleAccount();
      setLinkGoogleOpen(false);
      onToast('success', 'Google অ্যাকাউন্ট সফলভাবে যুক্ত হয়েছে।');
    } catch (err) {
      setLinkGoogleErr(err instanceof Error ? err.message : 'Google যুক্ত করা যায়নি।');
    } finally {
      setLinkGoogleBusy(false);
    }
  };

  const handleConfirmRelinkGoogle = async (e: FormEvent) => {
    e.preventDefault();
    setRelinkErr(null);
    if (loginProviders.hasPassword && !relinkPw) {
      setRelinkErr('নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড লিখুন।');
      return;
    }
    setRelinkBusy(true);
    try {
      await relinkGoogleToCurrentEmail(loginProviders.hasPassword ? relinkPw : undefined);
      setRelinkOpen(false);
      setRelinkPw('');
      onToast('success', 'নতুন Gmail-এর Google অ্যাকাউন্ট সফলভাবে যুক্ত হয়েছে।');
    } catch (err) {
      setRelinkErr(err instanceof Error ? err.message : 'Google পুনরায় যুক্ত করা যায়নি।');
    } finally {
      setRelinkBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    if (loginProviders.hasPassword && !curPw) {
      setPwErr('বর্তমান পাসওয়ার্ড লিখুন।');
      return;
    }
    if (newPw.length < 8) {
      setPwErr('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr('নতুন পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।');
      return;
    }
    setPwBusy(true);
    try {
      if (loginProviders.hasPassword) {
        await changePassword(curPw, newPw);
        onToast('success', 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।');
      } else {
        await setAccountPassword(newPw);
        onToast('success', 'পাসওয়ার্ড সেট হয়েছে। এখন ইমেইল ও পাসওয়ার্ড দিয়েও লগইন করতে পারবেন।');
      }
      setPwOpen(false);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'পাসওয়ার্ড সংরক্ষণ করা যায়নি।');
    } finally {
      setPwBusy(false);
    }
  };

  const handleOpenTransfer = () => {
    setTransferErr(null);
    setNewEmail('');
    setTransferPw('');
    setTransferAuthMode(loginProviders.hasPassword ? 'password' : 'google');
    setTransferOpen(true);
  };

  const handleTransferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTransferErr(null);
    const cleanTarget = normalizeEmail(newEmail);
    if (!cleanTarget || !isValidEmail(cleanTarget)) {
      setTransferErr('সঠিক একটি নতুন Gmail ঠিকানা লিখুন।');
      return;
    }
    if (cleanTarget === currentEmail) {
      setTransferErr('নতুন Gmail ঠিকানাটি বর্তমান ইমেইলের চেয়ে আলাদা হতে হবে।');
      return;
    }
    if (transferAuthMode === 'password' && !transferPw) {
      setTransferErr('নিরাপত্তার জন্য আপনার বর্তমান পাসওয়ার্ড লিখুন।');
      return;
    }
    setTransferBusy(true);
    try {
      await requestEmailTransfer({
        newEmail: cleanTarget,
        currentPassword: transferAuthMode === 'password' ? transferPw : undefined,
        useGoogleReauth: transferAuthMode === 'google',
      });
      setTransferOpen(false);
      setNewEmail('');
      setTransferPw('');
      onToast(
        'success',
        'নতুন Gmail-এ যাচাই লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে নিশ্চিত করার আগ পর্যন্ত পুরোনো ইমেইল চালু থাকবে।',
      );
    } catch (err) {
      setTransferErr(err instanceof Error ? err.message : 'স্থানান্তর শুরু করা যায়নি।');
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCancelTransfer = async () => {
    setCancelTransferBusy(true);
    try {
      await cancelEmailTransfer();
      onToast('success', 'অপেক্ষমাণ স্থানান্তর অনুরোধ বাতিল করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'বাতিল করা যায়নি।');
    } finally {
      setCancelTransferBusy(false);
    }
  };

  return (
    <section className="glass-surface rounded-3xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_8px_30px_rgba(6,24,18,0.05)] sm:p-5 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#10231C] dark:text-white">লগইন ও নিরাপত্তা</h2>
            <p className="text-xs text-[#47635A] dark:text-slate-400">
              একক অ্যাকাউন্ট সংযোগ, পাসওয়ার্ড ও Gmail স্থানান্তর
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-[11px] font-medium text-[#47635A] ring-1 ring-[#065F46]/10 dark:bg-white/[0.06] dark:text-slate-300 dark:ring-white/10">
          <Clock className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
          <span>সর্বশেষ লগইন: {formatBnDateTime(loginProviders.lastSignInTime)}</span>
        </div>
      </div>

      {/* Email verification status bar */}
      <div
        className={`mt-4 flex flex-col gap-2.5 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
          loginProviders.emailVerified
            ? 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-500/25 dark:bg-emerald-500/10'
            : 'border-amber-200 bg-amber-50/90 dark:border-amber-500/30 dark:bg-amber-500/10'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {loginProviders.emailVerified ? (
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#059669] dark:text-emerald-400" />
          ) : (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#10231C] dark:text-white">
              ইমেইল যাচাই:{' '}
              <span className={loginProviders.emailVerified ? 'text-[#065F46] dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}>
                {loginProviders.emailVerified ? 'যাচাইকৃত' : 'যাচাই বাকি'}
              </span>
            </p>
            <p className="break-all text-xs text-[#47635A] dark:text-slate-300">{currentEmail}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!loginProviders.emailVerified && (
            <button
              type="button"
              disabled={verifyBusy}
              onClick={() => void handleSendVerification()}
              className="tap-scale inline-flex min-h-[40px] items-center justify-center rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {verifyBusy ? 'পাঠানো হচ্ছে…' : 'যাচাই লিংক পাঠান'}
            </button>
          )}
          <button
            type="button"
            disabled={reloadBusy}
            onClick={() => void handleReloadStatus()}
            className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold text-[#065F46] hover:bg-emerald-50 disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-emerald-300 dark:hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${reloadBusy ? 'animate-spin' : ''}`} />
            <span>অবস্থা যাচাই</span>
          </button>
        </div>
      </div>

      {/* Pending transfer banner */}
      {pendingTransfer && (
        <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
          <div className="flex items-start gap-2.5">
            <ArrowRightLeft className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">ইমেইল স্থানান্তর অপেক্ষমাণ</p>
              <p className="mt-0.5 break-all text-xs leading-relaxed text-emerald-900 dark:text-emerald-200/90">
                <strong>{pendingTransfer.oldEmail}</strong> → <strong>{pendingTransfer.newEmail}</strong>। নতুন Gmail-এ পাঠানো লিংকে ক্লিক করে নিশ্চিত করুন। নিশ্চিত না হওয়া পর্যন্ত পুরোনো ইমেইল চালু থাকবে।
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={reloadBusy}
                  onClick={() => void handleReloadStatus()}
                  className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${reloadBusy ? 'animate-spin' : ''}`} />
                  <span>নিশ্চিত হয়েছে কি না দেখুন</span>
                </button>
                <button
                  type="button"
                  disabled={cancelTransferBusy}
                  onClick={() => void handleCancelTransfer()}
                  className="tap-scale inline-flex min-h-[38px] items-center rounded-xl border border-emerald-300 bg-white px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-500/30 dark:bg-white/5 dark:text-emerald-200 dark:hover:bg-white/10"
                >
                  {cancelTransferBusy ? 'বাতিল হচ্ছে…' : 'বাতিল করুন'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Post-transfer / Email-mismatch Google warning banner */}
      {hasGoogleMismatch && (
        <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-amber-950 dark:text-amber-100">
                সতর্কতা: Google ইমেইল মিলছে না (Mismatch)
              </p>
              <div className="mt-1.5 grid grid-cols-1 gap-1.5 rounded-xl bg-white/80 p-2.5 text-xs text-amber-950 sm:grid-cols-2 dark:bg-black/20 dark:text-amber-100">
                <p className="break-all">
                  <span className="font-semibold">লগইন ইমেইল:</span> {currentEmail}
                </p>
                <p className="break-all">
                  <span className="font-semibold">
                    {hasGoogleEmailMismatch ? 'যুক্ত Google:' : 'প্রোফাইল ইমেইল:'}
                  </span>{' '}
                  {hasGoogleEmailMismatch ? loginProviders.googleEmail : profileEmailNorm}
                </p>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200/90">
                দুটি ইমেইল আলাদা থাকায় Google লগইন ও প্রোফাইল সিঙ্কে সমস্যা হতে পারে। সঠিক <strong>{currentEmail}</strong>-এর Google যুক্ত করুন অথবা নতুন Gmail-এ অ্যাকাউন্ট স্থানান্তর করুন।
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRelinkErr(null);
                    setRelinkPw('');
                    setRelinkOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 text-xs font-bold text-white hover:bg-amber-800"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>সঠিক Gmail Google যুক্ত করুন</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenTransfer}
                  className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-white/10 dark:text-amber-100"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>অন্য Gmail-এ স্থানান্তর</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Login methods cards */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Email + Password */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#10231C]/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <span className="text-sm font-bold text-[#10231C] dark:text-white">ইমেইল + পাসওয়ার্ড</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  loginProviders.hasPassword
                    ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                }`}
              >
                {loginProviders.hasPassword ? 'যুক্ত' : 'যুক্ত নয়'}
              </span>
            </div>
            <p className="mt-2 break-all text-xs text-[#47635A] dark:text-slate-400">
              {loginProviders.hasPassword
                ? currentEmail
                : 'Google-এর পাশাপাশি পাসওয়ার্ড দিয়েও লগইন করতে পাসওয়ার্ড সেট করুন।'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPwErr(null);
              setCurPw('');
              setNewPw('');
              setConfirmPw('');
              setPwOpen(true);
            }}
            className="tap-scale mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-emerald-300 dark:hover:bg-white/10"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{loginProviders.hasPassword ? 'পাসওয়ার্ড পরিবর্তন' : 'পাসওয়ার্ড সেট করুন'}</span>
          </button>
        </article>

        {/* Google */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#10231C]/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-[#10231C]/10 dark:bg-white/95">
                  <GoogleIcon />
                </div>
                <span className="text-sm font-bold text-[#10231C] dark:text-white">Google</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  loginProviders.hasGoogle
                    ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                }`}
              >
                {loginProviders.hasGoogle ? 'যুক্ত' : 'যুক্ত নয়'}
              </span>
            </div>
            <p className="mt-2 break-all text-xs text-[#47635A] dark:text-slate-400">
              {loginProviders.hasGoogle
                ? loginProviders.googleEmail || currentEmail
                : `সতর্কতা: শুধু এই ইমেইলের (${currentEmail}) Google অ্যাকাউন্ট যুক্ত করা যাবে — অন্য Gmail নয়।`}
            </p>
          </div>
          {loginProviders.hasGoogle ? (
            <div className="mt-3.5 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-xs font-semibold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>সংযুক্ত আছে</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setLinkGoogleErr(null);
                setLinkGoogleOpen(true);
              }}
              className="tap-scale mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Google যুক্ত করুন</span>
            </button>
          )}
        </article>
      </div>

      {/* Transfer to another Gmail */}
      <div className="mt-3.5 rounded-2xl border border-[#065F46]/12 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-bold text-[#10231C] dark:text-white">
              <ArrowRightLeft className="h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" />
              <span>অন্য Gmail-এ অ্যাকাউন্ট স্থানান্তর</span>
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#47635A] dark:text-slate-400">
              সদস্য নম্বর, ভূমিকা, চাঁদা, হিসাব, চ্যাট ও সব তথ্য অক্ষুণ্ণ রেখে আপনার অ্যাকাউন্ট নতুন Gmail-এ নিন।
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenTransfer}
            className="tap-scale inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-emerald-50 px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>স্থানান্তর শুরু করুন</span>
          </button>
        </div>
      </div>

      {/* President-only Transfer Audit Logs */}
      {isPresident && (
        <div className="mt-3.5 overflow-hidden rounded-2xl border border-[#064E3B]/12 bg-white/80 dark:border-white/10 dark:bg-white/[0.03]">
          <button
            type="button"
            onClick={() => setLogsExpanded((prev) => !prev)}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-emerald-50/50 dark:hover:bg-white/[0.04]"
          >
            <span className="text-sm font-bold text-[#064E3B] dark:text-emerald-300">
              স্থানান্তর লগ (সভাপতি) — {toBanglaDigits(transferLogs.length)} টি
            </span>
            {logsExpanded ? (
              <ChevronUp className="h-4 w-4 text-[#064E3B] dark:text-emerald-300" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#064E3B] dark:text-emerald-300" />
            )}
          </button>
          {logsExpanded && (
            <div className="border-t border-[#064E3B]/10 p-3.5 dark:border-white/10">
              {transferLogs.length === 0 ? (
                <p className="text-center text-xs text-[#47635A] dark:text-slate-400">
                  এখনো কোনো অ্যাকাউন্ট স্থানান্তরের রেকর্ড নেই।
                </p>
              ) : (
                <div className="space-y-2.5">
                  {transferLogs.map((log) => {
                    const roleLabel = isClubRole(log.role) ? ROLE_META[log.role].label : 'সদস্য';
                    return (
                      <div
                        key={log.id}
                        className="rounded-xl border border-[#065F46]/10 bg-emerald-50/40 p-3 text-xs dark:border-emerald-500/20 dark:bg-emerald-500/10"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-bold text-[#10231C] dark:text-white">
                            {log.userName || 'সদস্য'} ({roleLabel})
                          </span>
                          <span className="text-[11px] text-[#47635A] dark:text-slate-400">
                            {formatBnDateTime(log.createdAt?.toDate?.() ?? null)}
                          </span>
                        </div>
                        <p className="mt-1 break-all text-[#47635A] dark:text-slate-300">
                          {log.oldEmail} → <strong className="text-[#065F46] dark:text-emerald-300">{log.newEmail}</strong>
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sheet: Link Google confirmation */}
      <BottomSheet
        open={linkGoogleOpen}
        onClose={() => {
          if (!linkGoogleBusy) setLinkGoogleOpen(false);
        }}
        title="Google যুক্ত করুন"
        subtitle="একই অ্যাকাউন্টে Google লগইন যোগ করুন।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={linkGoogleBusy}
              onClick={() => setLinkGoogleOpen(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={linkGoogleBusy}
              onClick={() => void handleConfirmLinkGoogle()}
              className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {linkGoogleBusy ? 'যুক্ত হচ্ছে…' : 'নিশ্চিত ও Google বেছে নিন'}
            </button>
          </div>
        }
      >
        <div className="space-y-3.5 text-sm">
          {linkGoogleErr && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-rose-900">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <span className="text-xs font-semibold leading-relaxed">{linkGoogleErr}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLinkGoogleOpen(false);
                  handleOpenTransfer();
                }}
                className="tap-scale mt-2.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>অন্য Gmail-এ অ্যাকাউন্ট স্থানান্তর করুন</span>
              </button>
            </div>
          )}
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 leading-relaxed text-amber-950">
            <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>ইমেইল মিল থাকা বাধ্যতামূলক সতর্কতা</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              Google পপ-আপে অবশ্যই <strong className="break-all">{currentEmail}</strong> নির্বাচন করুন। ভিন্ন কোনো Gmail বেছে নিলে সংযোগ স্বয়ংক্রিয়ভাবে বাতিল হয়ে যাবে।
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 leading-relaxed text-[#10231C]">
            <p className="font-bold text-[#065F46]">কী পরিবর্তন হবে:</p>
            <p className="mt-1 text-xs">
              আপনার বর্তমান অ্যাকাউন্টে Google লগইন পদ্ধতি যুক্ত হবে। ভিন্ন Gmail ব্যবহার করতে চাইলে নিচের স্থানান্তর সুবিধা ব্যবহার করুন।
            </p>
          </div>
          <div className="rounded-2xl border border-[#10231C]/10 bg-white p-3.5 leading-relaxed text-[#10231C]">
            <p className="font-bold text-[#065F46]">কী পরিবর্তন হবে না:</p>
            <p className="mt-1 text-xs text-[#47635A]">
              আপনার সদস্য নম্বর, ভূমিকা, চাঁদা/বকেয়া, হিসাব এন্ট্রি, চ্যাট, নোটিশ ও QR কার্ড সম্পূর্ণ অপরিবর্তিত থাকবে।
            </p>
          </div>
        </div>
      </BottomSheet>

      {/* Sheet: Relink Google after email transfer */}
      <BottomSheet
        open={relinkOpen}
        onClose={() => {
          if (!relinkBusy) setRelinkOpen(false);
        }}
        title="নতুন Gmail Google যুক্ত করুন"
        subtitle="পুরোনো Google সংযোগ সরিয়ে নতুন Gmail যুক্ত করুন।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={relinkBusy}
              onClick={() => setRelinkOpen(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="relink-google-form"
              disabled={relinkBusy}
              className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {relinkBusy ? 'হালনাগাদ হচ্ছে…' : 'Google পরিবর্তন করুন'}
            </button>
          </div>
        }
      >
        <form id="relink-google-form" onSubmit={handleConfirmRelinkGoogle} className="space-y-4" noValidate>
          {relinkErr && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              {relinkErr}
            </div>
          )}
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
            সতর্কতা: পরবর্তী ধাপে অবশ্যই <strong className="break-all">{currentEmail}</strong> ইমেইলের Google অ্যাকাউন্ট নির্বাচন করুন, নতুবা ইমেইল mismatch সতর্কতা দেখাবে। আপনার কোনো ডেটা পরিবর্তন হবে না।
          </div>
          {loginProviders.hasPassword && (
            <div>
              <label htmlFor="relink-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                বর্তমান পাসওয়ার্ড
              </label>
              <input
                id="relink-pw"
                type="password"
                autoComplete="current-password"
                value={relinkPw}
                onChange={(e) => setRelinkPw(e.target.value)}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
              />
            </div>
          )}
        </form>
      </BottomSheet>

      {/* Sheet: Set / Change Password */}
      <BottomSheet
        open={pwOpen}
        onClose={() => {
          if (!pwBusy) setPwOpen(false);
        }}
        title={loginProviders.hasPassword ? 'পাসওয়ার্ড পরিবর্তন' : 'পাসওয়ার্ড সেট করুন'}
        subtitle={
          loginProviders.hasPassword
            ? 'নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড দিয়ে নতুন পাসওয়ার্ড সেট করুন।'
            : 'Google-এর পাশাপাশি ইমেইল+পাসওয়ার্ড দিয়ে লগইনের জন্য একটি পাসওয়ার্ড সেট করুন।'
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={pwBusy}
              onClick={() => setPwOpen(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="security-password-form"
              disabled={pwBusy}
              className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
            >
              {pwBusy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="security-password-form" onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
          {pwErr && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              {pwErr}
            </div>
          )}
          {!loginProviders.hasPassword && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs leading-relaxed text-[#065F46]">
              এই পাসওয়ার্ড সেট করলে <strong className="break-all">{currentEmail}</strong> ও পাসওয়ার্ড দিয়ে এবং Google দিয়ে — উভয়ভাবেই একই অ্যাকাউন্টে প্রবেশ করতে পারবেন। নিরাপত্তার প্রয়োজনে Google দিয়ে পুনরায় যাচাই চাইতে পারে।
            </div>
          )}
          {loginProviders.hasPassword && (
            <div>
              <label htmlFor="sec-cur-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                বর্তমান পাসওয়ার্ড
              </label>
              <input
                id="sec-cur-pw"
                type="password"
                autoComplete="current-password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
              />
            </div>
          )}
          <div>
            <label htmlFor="sec-new-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              নতুন পাসওয়ার্ড
            </label>
            <input
              id="sec-new-pw"
              type="password"
              autoComplete="new-password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="কমপক্ষে ৮ অক্ষর"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="sec-confirm-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              নতুন পাসওয়ার্ড নিশ্চিত করুন
            </label>
            <input
              id="sec-confirm-pw"
              type="password"
              autoComplete="new-password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
            />
          </div>
        </form>
      </BottomSheet>

      {/* Sheet: Email Transfer */}
      <BottomSheet
        open={transferOpen}
        size="lg"
        onClose={() => {
          if (!transferBusy) setTransferOpen(false);
        }}
        title="অন্য Gmail-এ অ্যাকাউন্ট স্থানান্তর"
        subtitle="সব তথ্য অক্ষুণ্ণ রেখে আপনার অ্যাকাউন্টের ইমেইল পরিবর্তন করুন।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={transferBusy}
              onClick={() => setTransferOpen(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="email-transfer-form"
              disabled={transferBusy}
              className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {transferBusy ? 'যাচাই লিংক পাঠানো হচ্ছে…' : 'যাচাই লিংক পাঠান'}
            </button>
          </div>
        }
      >
        <form id="email-transfer-form" onSubmit={handleTransferSubmit} className="space-y-4" noValidate>
          {transferErr && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{transferErr}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3 text-xs leading-relaxed text-[#10231C]">
              <p className="font-bold text-[#065F46]">কী পরিবর্তন হবে</p>
              <p className="mt-1 text-[#47635A]">
                শুধু লগইন ইমেইল ({currentEmail} → নতুন Gmail)। নতুন Gmail যাচাই হওয়ার আগ পর্যন্ত পুরোনো ইমেইল চালু থাকবে।
              </p>
            </div>
            <div className="rounded-2xl border border-[#10231C]/10 bg-white p-3 text-xs leading-relaxed text-[#10231C]">
              <p className="font-bold text-[#065F46]">কী পরিবর্তন হবে না</p>
              <p className="mt-1 text-[#47635A]">
                সদস্য নম্বর, ভূমিকা (সভাপতি হলে সভাপতিই থাকবেন), চাঁদা, হিসাব এন্ট্রি, চ্যাট, নোটিশ ও QR কার্ড একই থাকবে।
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="transfer-new-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              নতুন Gmail ঠিকানা <span className="text-rose-600">*</span>
            </label>
            <input
              id="transfer-new-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="যেমন: newname@gmail.com"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
            />
          </div>

          {loginProviders.hasPassword && loginProviders.hasGoogle && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTransferAuthMode('password')}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold ${
                  transferAuthMode === 'password'
                    ? 'border-[#059669] bg-emerald-50 text-[#065F46]'
                    : 'border-[#10231C]/12 bg-white text-[#47635A]'
                }`}
              >
                পাসওয়ার্ড দিয়ে যাচাই
              </button>
              <button
                type="button"
                onClick={() => setTransferAuthMode('google')}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold ${
                  transferAuthMode === 'google'
                    ? 'border-[#059669] bg-emerald-50 text-[#065F46]'
                    : 'border-[#10231C]/12 bg-white text-[#47635A]'
                }`}
              >
                Google দিয়ে যাচাই
              </button>
            </div>
          )}

          {transferAuthMode === 'password' ? (
            <div>
              <label htmlFor="transfer-cur-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড <span className="text-rose-600">*</span>
              </label>
              <input
                id="transfer-cur-pw"
                type="password"
                autoComplete="current-password"
                value={transferPw}
                onChange={(e) => setTransferPw(e.target.value)}
                placeholder="বর্তমান পাসওয়ার্ড লিখুন"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-[#065F46]/15 bg-emerald-50/50 p-3.5 text-xs text-[#065F46]">
              বোতামে ট্যাপ করলে নিরাপত্তার জন্য বর্তমান Google অ্যাকাউন্ট দিয়ে পুনরায় যাচাই পপ-আপ খুলবে।
            </div>
          )}
        </form>
      </BottomSheet>
    </section>
  );
}
