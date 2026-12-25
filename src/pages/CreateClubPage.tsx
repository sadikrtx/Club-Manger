import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  MapPin,
  Phone,
  Sparkles,
} from 'lucide-react';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { toBanglaDigits } from '../lib/format';
import { isValidBdMobile } from '../lib/members';
import {
  BD_DIVISIONS_DISTRICTS,
} from '../types/features2';
import {
  CLUB_TYPE_LABELS,
  type ClubType,
  slugifyClubName,
} from '../types/platform';

const CLUB_TYPES: ClubType[] = ['sports', 'social', 'student', 'mixed'];

export function CreateClubPage() {
  const { firebaseUser } = useAuth();
  const { platformSettings, platformLogoUrl, plans, createClub } = usePlatform();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const planParam = searchParams.get('plan') || '';
  const billingParam: 'monthly' | 'yearly' =
    searchParams.get('billing') === 'yearly' ? 'yearly' : 'monthly';
  const selectedPlan =
    (planParam ? plans.find((p) => p.id === planParam) : undefined) ||
    plans.find((p) => p.id === 'standard') ||
    plans[0];
  const returnPath = planParam
    ? `/create-club?plan=${encodeURIComponent(planParam)}&billing=${billingParam}`
    : '/create-club';
  const selectedPrice = selectedPlan
    ? billingParam === 'yearly'
      ? selectedPlan.yearlyPrice
      : selectedPlan.monthlyPrice
    : 0;

  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [district, setDistrict] = useState('');
  const [clubType, setClubType] = useState<ClubType>('mixed');
  const [mobile, setMobile] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const previewSlug = slugifyClubName(customSlug || nameEn || 'my-club');

  const planSummaryBanner = selectedPlan ? (
    <div className="mt-4 rounded-2xl border border-[#059669]/25 bg-emerald-50/80 p-3.5 text-left text-xs text-[#065F46]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold">নির্বাচিত প্যাকেজ: {selectedPlan.name}</span>
        <span className="font-extrabold tabular-nums">
          ৳{toBanglaDigits(selectedPrice)} / {billingParam === 'yearly' ? 'বছর' : 'মাস'}
        </span>
      </div>
      <p className="mt-1 text-[#47635A]">
        সর্বোচ্চ {toBanglaDigits(selectedPlan.memberLimit)} জন সদস্য · শুরুতে ৭ দিন সম্পূর্ণ ফ্রি ট্রায়াল (কোনো সভাপতির অনুমোদন লাগবে না — আপনিই হবেন ক্লাব মালিক)।
      </p>
    </div>
  ) : null;

  if (!firebaseUser) {
    return (
      <AuthDesktopShell
        clubNameBn={platformSettings.appName}
        clubNameEn="Multi-Club Platform"
        logoUrl={platformLogoUrl}
        tagline="আপনার ক্লাব খুলতে প্রথমে একটি অ্যাকাউন্ট তৈরি করুন বা লগইন করুন। মাত্র ২ মিনিটে ৭ দিনের ফ্রি ট্রায়াল শুরু হবে।"
      >
        <div className="glass-surface mx-auto w-full max-w-md rounded-[24px] p-6 text-center sm:p-8">
          <div className="flex flex-col items-center">
            <BrandMark logoUrl={platformLogoUrl} size="lg" />
            <h1 className="mt-4 text-xl font-bold text-[#065F46]">
              আপনার ক্লাব খুলুন
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              প্রথমে ইমেইল+পাসওয়ার্ড অথবা Google দিয়ে অ্যাকাউন্ট খুলুন বা লগইন করুন। নতুন ক্লাব মালিক হিসেবে কোনো অনুমোদনের অপেক্ষা ছাড়াই সাথে সাথে ৭ দিনের ফ্রি ট্রায়াল চালু হবে।
            </p>
          </div>
          {planSummaryBanner}
          <div className="mt-6 space-y-2.5">
            <Link
              to={`/signup?next=${encodeURIComponent(returnPath)}`}
              className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-md hover:bg-[#065F46]"
            >
              নতুন অ্যাকাউন্ট খুলে শুরু করুন
            </Link>
            <Link
              to={`/login?next=${encodeURIComponent(returnPath)}`}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-[#059669]/25 bg-white px-5 text-sm font-semibold text-[#065F46] hover:bg-emerald-50"
            >
              আগে থেকেই অ্যাকাউন্ট আছে? লগইন করুন
            </Link>
            <Link
              to="/join"
              className="tap-scale flex min-h-[46px] w-full items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white/80 px-5 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
            >
              কোনো ক্লাবে যোগ দিতে চান?
            </Link>
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 text-xs font-semibold text-[#47635A] hover:text-[#065F46]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>হোমে ফিরে যান</span>
            </Link>
          </div>
        </div>
      </AuthDesktopShell>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!district.trim()) {
      setError('ক্লাবের জেলা নির্বাচন করুন (তালিকা থেকে ৬৪ জেলার মধ্যে বেছে নিন)।');
      return;
    }
    if (!isValidBdMobile(mobile)) {
      setError('সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন (১১ সংখ্যা, যেমন: ০১৭XXXXXXXX)।');
      return;
    }
    setSubmitting(true);
    try {
      await createClub({
        nameBn,
        nameEn,
        district,
        clubType,
        mobile,
        desiredSlug: customSlug || undefined,
        planId: selectedPlan?.id,
        billingCycle: billingParam,
      });
      navigate('/club-app', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ক্লাব তৈরি করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthDesktopShell
      wideForm
      clubNameBn={platformSettings.appName}
      clubNameEn="Start Your Digital Club"
      logoUrl={platformLogoUrl}
      tagline="প্রতিটি ক্লাবের জন্য সম্পূর্ণ আলাদা ও নিরাপদ ডেটাবেস, সদস্য আবেদন লিংক ও ৭ দিনের ফ্রি ট্রায়াল।"
    >
      <div className="glass-surface mx-auto w-full rounded-[24px] p-5 sm:p-8 lg:shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#065F46]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>৭ দিনের ফ্রি ট্রায়াল</span>
            </div>
            <h1 className="mt-2.5 text-xl font-bold text-[#10231C] sm:text-2xl">
              নতুন ক্লাব খুলুন
            </h1>
            <p className="mt-0.5 text-xs text-[#47635A] sm:text-sm">
              আপনি স্বয়ংক্রিয়ভাবে এই ক্লাবের সভাপতি হবেন এবং আপনার সদস্য রেকর্ড তৈরি হবে।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/join"
              className="inline-flex min-h-[40px] items-center rounded-xl border border-[#059669]/25 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
            >
              কোনো ক্লাবে যোগ দিতে চান?
            </Link>
            <Link
              to="/home"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-[#47635A] hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>ফিরে যান</span>
            </Link>
          </div>
        </div>

        {planSummaryBanner}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label htmlFor="club-name-bn" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ক্লাবের নাম (বাংলা) <span className="text-rose-600">*</span>
              </label>
              <input
                id="club-name-bn"
                type="text"
                value={nameBn}
                onChange={(e) => setNameBn(e.target.value)}
                placeholder="যেমন: সবুজ সংঘ স্পোর্টিং ক্লাব"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="club-name-en" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ক্লাবের নাম (ইংরেজি) <span className="text-rose-600">*</span>
              </label>
              <input
                id="club-name-en"
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="যেমন: Sobuj Songo Sporting Club"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="club-district" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ক্লাবের জেলা <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <select
                  id="club-district"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="min-h-[50px] w-full appearance-none rounded-2xl border border-[#065F46]/15 bg-white pl-10 pr-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
                >
                  <option value="">জেলা নির্বাচন করুন (৬৪ জেলা)</option>
                  {Object.entries(BD_DIVISIONS_DISTRICTS).map(([division, districts]) => (
                    <optgroup key={division} label={`${division} বিভাগ`}>
                      {districts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="club-mobile" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                মোবাইল নম্বর <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  id="club-mobile"
                  type="tel"
                  inputMode="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="যেমন: ০১৭XXXXXXXX"
                  className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white pl-10 pr-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
                />
              </div>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ক্লাবের ধরন <span className="text-rose-600">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CLUB_TYPES.map((type) => {
                const active = clubType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setClubType(type)}
                    className={`tap-scale flex min-h-[46px] items-center justify-center rounded-2xl border px-3 text-sm font-semibold ${
                      active
                        ? 'border-[#059669] bg-emerald-50 text-[#065F46]'
                        : 'border-[#065F46]/12 bg-white text-[#47635A] hover:bg-emerald-50/40'
                    }`}
                  >
                    {CLUB_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="club-slug" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              আবেদন ও যাচাই লিংক (Slug — ঐচ্ছিক)
            </label>
            <input
              id="club-slug"
              type="text"
              value={customSlug}
              onChange={(e) => setCustomSlug(e.target.value)}
              placeholder="যেমন: sobuj-songo"
              className="min-h-[48px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
            <p className="mt-1 break-all text-xs text-[#47635A]">
              সদস্য আবেদন লিংক হবে: <strong className="text-[#065F46]">/c/{previewSlug}</strong>
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs leading-relaxed text-[#065F46]">
            <p className="flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>ক্লাব তৈরির সাথে সাথে যা পাবেন:</span>
            </p>
            <p className="mt-1 text-[#47635A]">
              সম্পূর্ণ আলাদা ক্লাব স্পেস (অন্য কোনো ক্লাব আপনার সদস্য, তহবিল বা চ্যাট দেখতে পারবে না), আপনার সভাপতির সদস্য রেকর্ড (সদস্য-০০১), সাধারণ তহবিল এবং ৭ দিনের ফ্রি ট্রায়াল।
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
          >
            <Building2 className="h-5 w-5" />
            <span>{submitting ? 'ক্লাব তৈরি হচ্ছে…' : 'ক্লাব খুলুন ও ৭ দিন ফ্রি শুরু করুন'}</span>
          </button>
        </form>
      </div>
    </AuthDesktopShell>
  );
}
