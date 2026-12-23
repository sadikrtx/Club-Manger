import { useState, type FormEvent } from 'react';
import { AlertCircle, Crown, LogOut, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { getSaveErrorMessage } from '../lib/errors';
import {
  FIELD_LIMITS,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';

export function FirstSetupPage() {
  const { firebaseUser, setupDraft, completeFirstSetup, logout } = useAuth();
  const [name, setName] = useState(
    setupDraft.name || firebaseUser?.displayName || '',
  );
  const [phone, setPhone] = useState(setupDraft.phone || '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।');
      return;
    }
    if (name.trim().length > FIELD_LIMITS.NAME_MAX) {
      setError('নাম ১০০ অক্ষরের মধ্যে হতে হবে।');
      return;
    }
    if (phone.trim().length > FIELD_LIMITS.PHONE_MAX) {
      setError('মোবাইল নম্বরটি সঠিক নয়।');
      return;
    }

    setSubmitting(true);
    try {
      await completeFirstSetup(name, phone);
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="glass-surface w-full max-w-md rounded-[24px] p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <BrandMark size="lg" />
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 px-3.5 py-1 text-xs font-semibold text-emerald-800">
            <Crown className="h-3.5 w-3.5" />
            <span>প্রথম সেটআপ</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold text-[#065F46]">
            ক্লাবের প্রথম সভাপতি নির্ধারণ
          </h1>
          <p className="mt-1 text-sm text-[#47635A]">
            {OFFICIAL_CLUB_NAME_EN} · {OFFICIAL_CLUB_NAME_BN}
          </p>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/85 p-3.5 text-sm leading-relaxed text-[#065F46]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
          <p>
            এখনো কোনো সভাপতি নিবন্ধিত না থাকায় আপনার এই প্রথম অ্যাকাউন্টটি{' '}
            <strong>সভাপতি</strong> হিসেবে অনুমোদিত হবে। সম্পন্ন হওয়ার পর এই প্রথম সেটআপ
            পথটি স্থায়ীভাবে বন্ধ হয়ে যাবে।
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="setup-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল
            </label>
            <input
              id="setup-email"
              type="email"
              value={firebaseUser?.email || ''}
              readOnly
              className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/10 bg-[#10231C]/5 px-4 text-base text-[#47635A]"
            />
          </div>

          <div>
            <label htmlFor="setup-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              আপনার নাম
            </label>
            <input
              id="setup-name"
              type="text"
              maxLength={FIELD_LIMITS.NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: মো. রাহিম উদ্দিন"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          <div>
            <label htmlFor="setup-phone" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              মোবাইল নম্বর
            </label>
            <input
              id="setup-phone"
              type="tel"
              inputMode="tel"
              maxLength={FIELD_LIMITS.PHONE_MAX}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="যেমন: 01712-345678"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
          >
            {submitting ? (
              <span className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
            ) : (
              <Crown className="h-5 w-5" />
            )}
            <span>{submitting ? 'সেটআপ সম্পন্ন হচ্ছে…' : 'সভাপতি হিসেবে শুরু করুন'}</span>
          </button>
        </form>

        <button
          type="button"
          onClick={() => void logout()}
          disabled={submitting}
          className="tap-scale mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white/75 px-4 text-sm font-semibold text-[#47635A] hover:bg-white hover:text-[#10231C]"
        >
          <LogOut className="h-4 w-4" />
          <span>লগআউট</span>
        </button>
      </div>
    </div>
  );
}
