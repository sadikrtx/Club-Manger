import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, UserPlus } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage, isValidEmail } from '../lib/errors';
import {
  FIELD_LIMITS,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';

export function SignupPage() {
  const { signupWithEmail } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    if (!phone.trim()) {
      setError('অনুগ্রহ করে আপনার মোবাইল নম্বর লিখুন।');
      return;
    }
    if (phone.trim().length > FIELD_LIMITS.PHONE_MAX) {
      setError('মোবাইল নম্বরটি সঠিক নয়।');
      return;
    }
    if (!email.trim() || !isValidEmail(email)) {
      setError('সঠিক একটি ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (password.length < 6) {
      setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }

    setSubmitting(true);
    try {
      await signupWithEmail({ name, phone, email, password });
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="glass-surface w-full max-w-md rounded-[24px] p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <BrandMark size="lg" />
          <h1 className="mt-3 text-xl font-bold text-[#065F46]">নতুন অ্যাকাউন্ট খুলুন</h1>
          <p className="mt-0.5 text-sm text-[#47635A]">
            {OFFICIAL_CLUB_NAME_EN} · {OFFICIAL_CLUB_NAME_BN}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm leading-snug text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="signup-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              নাম
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              maxLength={FIELD_LIMITS.NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: মো. রাহিম উদ্দিন"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
            />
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
              onChange={(e) => setPhone(e.target.value)}
              placeholder="যেমন: 01712-345678"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল
            </label>
            <input
              id="signup-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={FIELD_LIMITS.EMAIL_MAX}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="যেমন: rahim@gmail.com"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              পাসওয়ার্ড
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="যেমন: কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড"
                disabled={submitting}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 pl-4 pr-12 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-xl text-[#47635A] hover:bg-[#059669]/8 hover:text-[#10231C]"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
          >
            {submitting ? (
              <span className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
            ) : (
              <UserPlus className="h-5 w-5" />
            )}
            <span>{submitting ? 'অ্যাকাউন্ট তৈরি হচ্ছে…' : 'অ্যাকাউন্ট খুলুন'}</span>
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link
            to="/login"
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-[#065F46] hover:text-[#059669]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>লগইন পাতায় ফিরে যান</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
