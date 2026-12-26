import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Crown, LogOut, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { getSaveErrorMessage } from '../lib/errors';
import { getCurrentMonth } from '../lib/finance';
import { normalizeMobile, toEnglishDigits } from '../lib/members';
import { FIELD_LIMITS } from '../types/club';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

export function FirstSetupPage() {
  const navigate = useNavigate();
  const { firebaseUser, setupDraft, completeFirstSetup, logout } = useAuth();
  const { platformSettings, platformLogoUrl } = usePlatform();
  const appName = platformSettings.appName || DEFAULT_PLATFORM_SETTINGS.appName;
  const [name, setName] = useState(
    setupDraft.name || firebaseUser?.displayName || '',
  );
  const [phone, setPhone] = useState(setupDraft.phone || '');
  const [chandaStartMonth, setChandaStartMonth] = useState(getCurrentMonth());
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    phone?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const errs: { name?: string; phone?: string } = {};

    const cleanName = name.trim();
    const cleanPhone = toEnglishDigits(phone).trim();
    const phoneNorm = normalizeMobile(cleanPhone);

    if (!cleanName) {
      errs.name = 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।';
    } else if (cleanName.length > FIELD_LIMITS.NAME_MAX) {
      errs.name = 'নাম ১০০ অক্ষরের মধ্যে হতে হবে।';
    }

    if (!phoneNorm || phoneNorm.length < 10) {
      errs.phone = 'সঠিক মোবাইল নম্বর লিখুন (যেমন: 01XXXXXXXXX)।';
    } else if (cleanPhone.length > FIELD_LIMITS.PHONE_MAX) {
      errs.phone = 'মোবাইল নম্বরটি সঠিক নয়।';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstId = errs.name ? 'setup-name' : 'setup-phone';
      document.getElementById(firstId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setSubmitting(true);
    try {
      await completeFirstSetup(cleanName, cleanPhone, chandaStartMonth);
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 min-h-dvh overflow-y-auto px-4 py-6 sm:flex sm:items-center sm:justify-center">
      <div className="glass-surface mx-auto w-full max-w-md rounded-[24px] p-5 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <BrandMark logoUrl={platformLogoUrl} size="lg" />
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 px-3.5 py-1 text-xs font-semibold text-emerald-800">
            <Crown className="h-3.5 w-3.5" />
            <span>প্রথম সেটআপ</span>
          </div>
          <h1 className="mt-3 text-balance text-xl font-bold leading-snug text-[#065F46] sm:text-2xl">
            {appName}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-[#47635A] sm:text-sm">
            {platformSettings.tagline || 'ক্লাব ও সংগঠন ব্যবস্থাপনা পোর্টাল'}
          </p>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/85 p-3.5 text-sm leading-relaxed text-[#065F46]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
          <p>
            আপনার অ্যাকাউন্টটি প্রথম <strong>সভাপতি</strong> হিসেবে যুক্ত হবে এবং একই সাথে আপনার সদস্য রেকর্ড (সদস্য নম্বর ও চাঁদা শুরুর মাসসহ) তৈরি হবে।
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
              inputMode="email"
              autoComplete="email"
              value={firebaseUser?.email || ''}
              readOnly
              className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/10 bg-[#10231C]/5 px-4 text-base text-[#47635A]"
            />
          </div>

          <div>
            <label htmlFor="setup-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              আপনার পূর্ণ নাম <span className="text-rose-600">*</span>
            </label>
            <input
              id="setup-name"
              type="text"
              maxLength={FIELD_LIMITS.NAME_MAX}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="পূর্ণ নাম লিখুন"
              disabled={submitting}
              className={`min-h-[50px] w-full rounded-2xl border bg-white/90 px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
                fieldErrors.name
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
              }`}
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="setup-phone" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              মোবাইল নম্বর <span className="text-rose-600">*</span>
            </label>
            <input
              id="setup-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={FIELD_LIMITS.PHONE_MAX}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
              }}
              placeholder="01XXXXXXXXX"
              disabled={submitting}
              className={`min-h-[50px] w-full rounded-2xl border bg-white/90 px-4 text-base tabular-nums text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
                fieldErrors.phone
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
              }`}
            />
            {fieldErrors.phone && (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.phone}</p>
            )}
          </div>

          <div>
            <label htmlFor="setup-chanda" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              চাঁদা শুরুর মাস
            </label>
            <input
              id="setup-chanda"
              type="month"
              value={chandaStartMonth}
              onChange={(e) => setChandaStartMonth(e.target.value)}
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white/90 px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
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
          onClick={() => {
            navigate('/login', { replace: true });
            void logout();
          }}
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
