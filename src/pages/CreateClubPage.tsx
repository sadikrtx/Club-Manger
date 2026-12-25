import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Building2 } from 'lucide-react';
import {
  AuthDesktopShell,
  AuthGateCard,
  AuthGateHeader,
} from '../components/AuthDesktopShell';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { toBanglaDigits } from '../lib/format';
import { isValidBdMobile } from '../lib/members';
import { BD_DIVISIONS_DISTRICTS } from '../types/features2';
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

  const packageBar = selectedPlan ? (
    <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-[#F8FAF9] px-3.5 py-2.5 text-xs">
      <div className="min-w-0">
        <p className="font-semibold text-[#10231C] tabular-nums">
          {selectedPlan.name} · ৳{toBanglaDigits(selectedPrice)}/{billingParam === 'yearly' ? 'বছর' : 'মাস'}
        </p>
        <p className="text-[11px] text-[#47635A] tabular-nums">
          {toBanglaDigits(selectedPlan.memberLimit)} সদস্য · ৭ দিন ফ্রি ট্রায়াল
        </p>
      </div>
      <Link to="/pricing" className="shrink-0 font-semibold text-[#059669] hover:underline">
        পরিবর্তন
      </Link>
    </div>
  ) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nameBn.trim() || !nameEn.trim()) {
      setError('ক্লাবের বাংলা ও ইংরেজি নাম লিখুন।');
      return;
    }
    if (!district.trim()) {
      setError('ক্লাবের জেলা নির্বাচন করুন।');
      return;
    }
    if (!isValidBdMobile(mobile)) {
      setError('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।');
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
          : 'ক্লাব তৈরি করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthDesktopShell
      variant="create"
      clubNameBn={platformSettings.appName}
      logoUrl={platformLogoUrl}
      tagline="আপনার ক্লাবের নিজস্ব ডিজিটাল স্পেস তৈরি করুন।"
    >
      <AuthGateCard variant="create">
        <AuthGateHeader
          role="create"
          title="নতুন ক্লাব খুলুন"
          subtitle="ক্লাবের তথ্য দিয়ে নিজস্ব পোর্টাল চালু করুন"
          brandName={platformSettings.appName}
          logoUrl={platformLogoUrl}
        />

        {packageBar}

        {!firebaseUser ? (
          <div className="mt-5 space-y-2.5">
            <Link
              to={`/signup?next=${encodeURIComponent(returnPath)}`}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46]"
            >
              নতুন অ্যাকাউন্ট করে শুরু করুন
            </Link>
            <Link
              to={`/login?next=${encodeURIComponent(returnPath)}`}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              আগে অ্যাকাউন্ট থাকলে লগইন করুন
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="club-name-bn" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ক্লাবের নাম (বাংলা)
              </label>
              <input
                id="club-name-bn"
                type="text"
                value={nameBn}
                onChange={(e) => setNameBn(e.target.value)}
                placeholder="যেমন: সবুজ সংঘ ক্লাব"
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
              />
            </div>

            <div>
              <label htmlFor="club-name-en" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ক্লাবের নাম (ইংরেজি)
              </label>
              <input
                id="club-name-en"
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="যেমন: Sobuj Songo Club"
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="club-district" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                  জেলা
                </label>
                <select
                  id="club-district"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none"
                >
                  <option value="">জেলা বাছুন</option>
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

              <div>
                <label htmlFor="club-mobile" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                  মোবাইল নম্বর
                </label>
                <input
                  id="club-mobile"
                  type="tel"
                  inputMode="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm text-[#10231C] tabular-nums focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-semibold text-[#10231C]">ক্লাবের ধরন</span>
              <div className="grid grid-cols-4 gap-1.5">
                {CLUB_TYPES.map((type) => {
                  const active = clubType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setClubType(type)}
                      className={`min-h-[40px] rounded-xl border px-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#059669] bg-emerald-50 text-[#065F46]'
                          : 'border-[#10231C]/12 bg-white text-[#47635A] hover:bg-[#F3F6F5]'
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
                ক্লাব লিংক (ঐচ্ছিক)
              </label>
              <input
                id="club-slug"
                type="text"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value)}
                placeholder="sobuj-songo"
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
              />
              <p className="mt-1 truncate text-xs text-[#47635A]">/c/{previewSlug}</p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              <Building2 className="h-4 w-4" />
              <span>{submitting ? 'তৈরি হচ্ছে…' : 'ক্লাব তৈরি করুন'}</span>
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center text-xs text-[#47635A]">
          অন্য ক্লাবে যোগ দেবেন?{' '}
          <Link to="/join" className="font-semibold text-[#059669] hover:underline">
            ক্লাব খুঁজুন
          </Link>
        </div>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
