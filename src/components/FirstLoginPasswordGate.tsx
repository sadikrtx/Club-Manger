import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, KeyRound, Lock, LogOut, Mail } from 'lucide-react';
import { updatePassword } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { auth, db } from '../lib/firebase';
import { getAuthErrorMessage } from '../lib/errors';
import { BrandMark } from './BrandMark';
import { deriveClubMonogram } from '../lib/clubBranding';
import type { ClubMembership } from '../types/platform';

interface FirstLoginPasswordGateProps {
  membership: ClubMembership & {
    mustChangePassword?: boolean;
    tempPasswordExpiresAtIso?: string;
  };
  onComplete: () => void;
}

/**
 * Blocks entry until an invited user who signed in with a temporary password
 * sets their own permanent password (or alerts them if the temp password expired).
 */
export function FirstLoginPasswordGate({
  membership,
  onComplete,
}: FirstLoginPasswordGateProps) {
  const navigate = useNavigate();
  const { firebaseUser, resetPassword, logout } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const expiresAtIso = membership.tempPasswordExpiresAtIso || '';
  const isExpired = Boolean(expiresAtIso && Number.isFinite(Date.parse(expiresAtIso)) && Date.now() > Date.parse(expiresAtIso));
  const clubName = membership.clubNameBn || 'ক্লাব';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (newPassword.length < 8) {
      setError('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('দুটি পাসওয়ার্ড মেলেনি। আবার লিখুন।');
      return;
    }
    if (!auth.currentUser) {
      setError('লগইন সেশন পাওয়া যায়নি। আবার লগইন করুন।');
      return;
    }
    setBusy(true);
    try {
      await updatePassword(auth.currentUser, newPassword);
      await updateDoc(doc(db, 'clubMemberships', membership.id), {
        mustChangePassword: false,
        passwordChangedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onComplete();
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendReset = async () => {
    const email = firebaseUser?.email || '';
    if (!email) {
      setError('এই অ্যাকাউন্টে কোনো ইমেইল যুক্ত নেই।');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email);
      setInfo('পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F3F7F5] p-4 dark:bg-[#06130F]">
      <div className="glass-surface w-full max-w-md space-y-5 rounded-[28px] p-6 shadow-xl sm:p-7">
        <div className="flex flex-col items-center text-center">
          <BrandMark monogram={deriveClubMonogram(membership.clubSlug, clubName)} size="lg" />
          <p className="mt-3 text-xs font-bold text-[#059669]">{clubName}</p>
          <h1 className="mt-1 text-xl font-bold text-[#10231C] dark:text-white">
            {isExpired ? 'অস্থায়ী পাসওয়ার্ডের মেয়াদ শেষ' : 'নতুন পাসওয়ার্ড সেট করুন'}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#47635A] dark:text-emerald-100/75">
            {isExpired
              ? 'নিরাপত্তার জন্য এই অস্থায়ী পাসওয়ার্ডটি আর ব্যবহারযোগ্য নয়। ইমেইলে রিসেট লিংক নিন অথবা ক্লাব সভাপতির সাথে যোগাযোগ করুন।'
              : 'প্রথমবার প্রবেশের জন্য আপনার ব্যক্তিগত একটি নতুন পাসওয়ার্ড সেট করুন (কমপক্ষে ৮ অক্ষর)।'}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {info && (
          <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        {isExpired ? (
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <Clock className="h-4 w-4 shrink-0" />
              <span>মেয়াদ শেষ হয়েছে: {new Date(expiresAtIso).toLocaleDateString('bn-BD')}</span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSendReset()}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              <Mail className="h-4 w-4" />
              <span>{busy ? 'পাঠানো হচ্ছে…' : 'পাসওয়ার্ড রিসেট লিংক পাঠান'}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="flp-new" className="mb-1 block text-xs font-bold text-[#10231C] dark:text-emerald-100">
                নতুন পাসওয়ার্ড
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  id="flp-new"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="কমপক্ষে ৮ অক্ষর"
                  className="min-h-[48px] w-full rounded-2xl border border-[#065F46]/15 bg-white pl-10 pr-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label htmlFor="flp-confirm" className="mb-1 block text-xs font-bold text-[#10231C] dark:text-emerald-100">
                নতুন পাসওয়ার্ড নিশ্চিত করুন
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  id="flp-confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="একই পাসওয়ার্ড আবার লিখুন"
                  className="min-h-[48px] w-full rounded-2xl border border-[#065F46]/15 bg-white pl-10 pr-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{busy ? 'সংরক্ষণ হচ্ছে…' : 'পাসওয়ার্ড পরিবর্তন করে প্রবেশ করুন'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => {
            navigate('/login', { replace: true });
            void logout();
          }}
          className="tap-scale flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white/80 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-white/10 dark:bg-white/5 dark:text-rose-200"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>লগআউট করুন</span>
        </button>
      </div>
    </div>
  );
}
