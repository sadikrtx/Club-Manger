import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { PendingGoogleLinkPrompt } from '../components/PendingGoogleLinkPrompt';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { getAuthErrorMessage } from '../lib/errors';

export function SuperAdminLoginPage() {
  const {
    firebaseUser,
    loginWithEmail,
    loginWithGoogle,
    pendingGoogleLink,
    sendVerificationEmail,
    reloadAuthUser,
    logout,
  } = useAuth();
  const {
    platformSettings,
    platformLogoUrl,
    isSuperAdmin,
    superAdminUnverifiedEmail,
    superAdminReady,
  } = usePlatform();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);

  // If already logged in as a non-Super-Admin user, refuse honestly!
  const refusedNonAdmin = Boolean(firebaseUser && superAdminReady && !isSuperAdmin);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!email.trim() || !password) {
      setError('ইমেইল ও পাসওয়ার্ড উভয়ই লিখুন।');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithEmail(email.trim(), password, 'committee');
    } catch (err) {
      setError(getAuthErrorMessage(err));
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

  if (firebaseUser && superAdminReady && isSuperAdmin) {
    navigate('/admin', { replace: true });
    return null;
  }

  return (
    <AuthDesktopShell
      variant="committee"
      clubNameBn="সুপার অ্যাডমিন প্যানেল"
      clubNameEn={platformSettings.appName}
      logoUrl={platformLogoUrl}
      tagline="শুধুমাত্র প্ল্যাটফর্ম মালিকের অনুমোদিত সুপার অ্যাডমিন অ্যাকাউন্টের জন্য সংরক্ষিত প্রবেশদ্বার।"
    >
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-[24px] border border-emerald-950/20 bg-white/92 shadow-2xl backdrop-blur-xl">
        <div className="bg-gradient-to-br from-[#021C16] via-[#064E3B] to-[#065F46] px-6 pb-5 pt-6 text-center text-white">
          <div className="flex flex-col items-center">
            <div className="rounded-2xl bg-white/95 p-1 shadow-md">
              <BrandMark logoUrl={platformLogoUrl} size="md" />
            </div>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-white/10 px-3 py-1 text-xs font-bold text-emerald-100">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>সুপার অ্যাডমিন গেট</span>
            </div>
            <h1 className="mt-2.5 text-xl font-bold text-white lg:hidden">{platformSettings.appName}</h1>
            <h2 className="mt-2.5 hidden text-xl font-bold text-white lg:block">সুপার অ্যাডমিন লগইন</h2>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {refusedNonAdmin ? (
            <div className="space-y-4 text-center">
              {superAdminUnverifiedEmail ? (
                <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-950">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-bold">ইমেইল যাচাই প্রয়োজন</p>
                      <p className="mt-1 text-xs text-amber-900">
                        নিরাপত্তার জন্য <strong>{firebaseUser?.email}</strong> ইমেইলটি যাচাই না করা পর্যন্ত সুপার অ্যাডমিন প্যানেলে প্রবেশ করা যাবে না। Google দিয়ে লগইন করলে স্বয়ংক্রিয়ভাবে যাচাই হয়।
                      </p>
                    </div>
                  </div>
                  {infoMsg && <p className="text-xs font-semibold text-[#065F46]">{infoMsg}</p>}
                  {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleSendVerify()}
                      className="min-h-[42px] rounded-xl bg-amber-600 px-3 text-xs font-bold text-white"
                    >
                      {verifyBusy ? 'পাঠানো হচ্ছে…' : 'যাচাই লিংক পাঠান'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void reloadAuthUser()}
                      className="min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950"
                    >
                      অবস্থা যাচাই
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-left text-sm text-rose-900">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-bold">এই প্যানেল শুধু সুপার অ্যাডমিনের জন্য</p>
                    <p className="mt-1 text-xs text-rose-800">
                      আপনার বর্তমান অ্যাকাউন্টে ({firebaseUser?.email}) সুপার অ্যাডমিন অনুমতি নেই। ক্লাব সভাপতি, সদস্য বা পাসওয়ার্ড রিসেট করা কোনো অননুমোদিত অ্যাকাউন্ট এখান থেকে প্রবেশ করতে পারবে না।
                    </p>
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
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
