import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Link2, Phone } from 'lucide-react';
import {
  AuthDesktopShell,
  AuthErrorAlert,
  AuthGateCard,
  AuthGateHeader,
  AuthPrimaryButton,
  IconInputField,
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

  const showSellPricing = Boolean(platformSettings.sellModeEnabled && platformSettings.pricingVisible);
  const packageBar = showSellPricing && selectedPlan ? (
    <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-[#10231C]/10 bg-[#F4F8F6] px-3.5 py-2.5 text-xs dark:border-emerald-200/12 dark:bg-white/6">
      <div className="min-w-0">
        <p className="font-semibold text-[#10231C] tabular-nums dark:text-white">
          {selectedPlan.name} · ৳{toBanglaDigits(selectedPrice)}/{billingParam === 'yearly' ? 'বছর' : 'মাস'}
        </p>
        <p className="text-[11px] text-[#47635A] tabular-nums dark:text-emerald-100/70">
          {toBanglaDigits(selectedPlan.memberLimit)} সদস্য · ক্লাব সদস্যরা সবসময় ফ্রি
        </p>
      </div>
      <Link to="/pricing" className="shrink-0 font-semibold text-[#059669] hover:underline dark:text-emerald-400">
        পরিবর্তন
      </Link>
    </div>
  ) : (
    <div className="mt-4 rounded-2xl border border-[#059669]/20 bg-[#ECFDF5]/80 px-3.5 py-2.5 text-xs text-[#065F46] dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200">
      বর্তমানে সবার জন্য সম্পূর্ণ ফ্রি ও উন্মুক্ত — কোনো প্যাকেজ বা পেমেন্ট ছাড়াই আপনার ক্লাব খুলুন।
    </div>
  );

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
              className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-sm font-semibold text-white shadow-lg shadow-[#059669]/25 transition-all hover:-translate-y-0.5"
            >
              নতুন অ্যাকাউন্ট করে শুরু করুন
            </Link>
            <Link
              to={`/login?next=${encodeURIComponent(returnPath)}`}
              className="flex min-h-[50px] w-full items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white/95 px-5 text-sm font-semibold text-[#10231C] transition-colors hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-50 dark:hover:bg-white/10"
            >
              আগে অ্যাকাউন্ট থাকলে লগইন করুন
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            {error && <AuthErrorAlert message={error} />}

            <IconInputField
              id="club-name-bn"
              label="ক্লাবের নাম (বাংলা)"
              icon={Building2}
              value={nameBn}
              onChange={setNameBn}
              placeholder="যেমন: সবুজ সংঘ ক্লাব"
            />

            <IconInputField
              id="club-name-en"
              label="ক্লাবের নাম (ইংরেজি)"
              icon={Building2}
              value={nameEn}
              onChange={setNameEn}
              placeholder="যেমন: Sobuj Songo Club"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="club-district" className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                  জেলা
                </label>
                <select
                  id="club-district"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/12 bg-white/95 px-3 text-sm text-[#10231C] transition-shadow focus:border-[#059669] focus:outline-none focus:ring-4 focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:bg-[#081712]/90 dark:text-emerald-50 dark:focus:border-emerald-400"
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

              <IconInputField
                id="club-mobile"
                label="মোবাইল নম্বর"
                icon={Phone}
                type="tel"
                inputMode="tel"
                value={mobile}
                onChange={setMobile}
                placeholder="017XXXXXXXX"
                inputClassName="tabular-nums"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                ক্লাবের ধরন
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {CLUB_TYPES.map((type) => {
                  const active = clubType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setClubType(type)}
                      className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold transition-all ${
                        active
                          ? 'border-[#059669] bg-emerald-50 text-[#065F46] shadow-xs dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200'
                          : 'border-[#10231C]/12 bg-white/95 text-[#47635A] hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-100/75 dark:hover:bg-white/10'
                      }`}
                    >
                      {CLUB_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <IconInputField
                id="club-slug"
                label="ক্লাব লিংক (ঐচ্ছিক)"
                icon={Link2}
                value={customSlug}
                onChange={setCustomSlug}
                placeholder="sobuj-songo"
              />
              <p className="mt-1 truncate text-xs text-[#47635A] dark:text-emerald-100/65">
                /c/{previewSlug}
              </p>
            </div>

            <AuthPrimaryButton
              loading={submitting}
              icon={Building2}
              label="ক্লাব তৈরি করুন"
              loadingLabel="তৈরি হচ্ছে…"
            />
          </form>
        )}

        <div className="mt-6 border-t border-[#10231C]/10 pt-4 text-center text-xs text-[#47635A] dark:border-emerald-200/12 dark:text-emerald-100/70">
          অন্য ক্লাবে যোগ দেবেন?{' '}
          <Link to="/join" className="font-semibold text-[#059669] hover:underline dark:text-emerald-400">
            ক্লাব খুঁজুন
          </Link>
        </div>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
