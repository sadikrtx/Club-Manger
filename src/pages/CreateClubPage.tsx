import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ImagePlus,
  Link2,
  MapPin,
  Phone,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { AuthErrorAlert } from '../components/AuthDesktopShell';
import { XadikFooter } from '../components/XadikFooter';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { deriveClubMonogram } from '../lib/clubBranding';
import {
  CLUB_THEME_PRESETS,
  DEFAULT_CLUB_THEME_COLOR,
  compressImageToDataUrl,
  getClubThemePreset,
} from '../lib/clubTheme';
import { formatMoneyBn, toBanglaDigits } from '../lib/format';
import { isValidBdMobile } from '../lib/members';
import { BD_DIVISIONS_DISTRICTS } from '../types/features2';
import { CLUB_TYPE_LABELS, OWNER_CLUB_ID, type ClubType, slugifyClubName } from '../types/platform';
import { ClubRole } from '../types/club';

const CLUB_TYPES: ClubType[] = ['sports', 'social', 'student', 'mixed'];

export function CreateClubPage() {
  const { firebaseUser, profile } = useAuth();
  const { platformSettings, platformLogoUrl, plans, memberships, isSuperAdmin, createClub } = usePlatform();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const [step, setStep] = useState<1 | 2>(1);
  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [district, setDistrict] = useState('');
  const [clubType, setClubType] = useState<ClubType>('mixed');
  const [mobile, setMobile] = useState(profile?.phone || '');
  const [customSlug, setCustomSlug] = useState('');
  const [themeColor, setThemeColor] = useState(DEFAULT_CLUB_THEME_COLOR);
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const maxClubsAllowed = Math.max(1, Number(platformSettings.maxClubsPerOwner || 1));
  const ownedClubCount = memberships.filter(
    (m) => m.status === 'active' && m.role === ClubRole.PRESIDENT && m.clubId !== OWNER_CLUB_ID,
  ).length;
  const reachedClubLimit = Boolean(firebaseUser && !isSuperAdmin && ownedClubCount >= maxClubsAllowed);

  const theme = getClubThemePreset(themeColor);
  const previewSlug = slugifyClubName(customSlug || nameEn || 'my-club');
  const previewMonogram = deriveClubMonogram(nameEn || 'Club', nameBn || 'ক্লাব', 'CL');
  const previewNameBn = nameBn.trim() || 'আপনার ক্লাবের নাম';
  const previewNameEn = nameEn.trim() || 'Your Club Name';
  const previewDistrict = district.trim() || 'এলাকা / জেলা';

  const handleLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setLogoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file, 360, 150000);
      setLogoDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লোগো আপলোড করা যায়নি।');
    } finally {
      setLogoBusy(false);
    }
  };

  const handleNextStep = () => {
    setError(null);
    if (!nameBn.trim() || !nameEn.trim()) {
      setError('ক্লাবের বাংলা ও ইংরেজি নাম লিখুন।');
      return;
    }
    if (!district.trim()) {
      setError('এলাকা বা জেলা নির্বাচন করুন।');
      return;
    }
    if (!isValidBdMobile(mobile)) {
      setError('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।');
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      handleNextStep();
      return;
    }
    setError(null);
    if (!nameBn.trim() || !nameEn.trim() || !district.trim() || !isValidBdMobile(mobile)) {
      setStep(1);
      setError('প্রয়োজনীয় তথ্য সঠিকভাবে পূরণ করুন।');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createClub({
        nameBn,
        nameEn,
        district,
        clubType,
        mobile,
        desiredSlug: customSlug || undefined,
        planId: selectedPlan?.id,
        billingCycle: billingParam,
        logoDataUrl: logoDataUrl || undefined,
        themeColor,
      });
      if (platformSettings.sellModeEnabled && selectedPlan) {
        navigate(
          `/club-app?tab=settings&plan=${encodeURIComponent(selectedPlan.id)}&billing=${billingParam}`,
          { replace: true, state: { justCreatedClubId: created.id } },
        );
      } else {
        navigate('/club-app', { replace: true, state: { justCreatedClubId: created.id } });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ক্লাব তৈরি করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const previewCard = (
    <div className="overflow-hidden rounded-[26px] border border-[#10231C]/10 bg-white shadow-lg shadow-emerald-950/5 dark:border-emerald-200/12 dark:bg-[#0B1F17]">
      <div
        className="relative h-28 w-full px-5 pt-4 transition-all duration-300"
        style={{
          background: `linear-gradient(135deg, ${theme.gradientFrom}, ${theme.gradientTo})`,
        }}
      >
        <div className="flex items-center justify-between text-[11px] font-semibold text-white/90">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-xs">
            <Sparkles className="h-3 w-3" />
            লাইভ প্রিভিউ
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-xs">
            {CLUB_TYPE_LABELS[clubType]}
          </span>
        </div>
      </div>

      <div className="px-5 pb-5">
        <div className="-mt-10 flex items-end justify-between gap-3">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[22px] border-4 border-white bg-white shadow-md dark:border-[#0B1F17] dark:bg-[#091A14]">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt="ক্লাব লোগো"
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center text-xl font-bold text-white"
                style={{
                  background: `linear-gradient(135deg, ${theme.gradientFrom}, ${theme.hex})`,
                }}
              >
                {previewMonogram}
              </div>
            )}
          </div>
          <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-[#10231C]/10 bg-[#F4F8F6] px-3 py-1 text-[11px] font-bold text-[#10231C] dark:border-emerald-200/12 dark:bg-white/10 dark:text-emerald-100">
            <Users className="h-3 w-3" style={{ color: theme.hex }} />
            সদস্য {toBanglaDigits(1)}
          </span>
        </div>

        <div className="mt-3.5 min-w-0">
          <h3 className="truncate text-lg font-bold text-[#10231C] dark:text-white">
            {previewNameBn}
          </h3>
          <p className="truncate text-xs font-medium text-[#47635A] dark:text-emerald-100/70">
            {previewNameEn}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#47635A] dark:text-emerald-100/75">
          <span className="inline-flex items-center gap-1 rounded-xl bg-[#F4F8F6] px-2.5 py-1.5 font-medium dark:bg-white/6">
            <MapPin className="h-3.5 w-3.5" style={{ color: theme.hex }} />
            {previewDistrict}
          </span>
          <span className="inline-flex items-center gap-1 rounded-xl bg-[#F4F8F6] px-2.5 py-1.5 font-mono text-[11px] font-medium dark:bg-white/6">
            <Link2 className="h-3.5 w-3.5" style={{ color: theme.hex }} />
            /c/{previewSlug}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#10231C]/8 pt-3.5 text-center dark:border-emerald-200/10">
          {[
            ['পদ', 'সভাপতি'],
            ['স্ট্যাটাস', 'সক্রিয়'],
            [
              'প্যাকেজ',
              platformSettings.sellModeEnabled && selectedPlan
                ? selectedPlan.name
                : 'ফ্রি',
            ],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl bg-[#F7FAF8] px-2 py-2 dark:bg-white/[0.04]">
              <p className="text-[10px] font-medium text-[#47635A] dark:text-emerald-100/60">
                {label}
              </p>
              <p className="mt-0.5 text-xs font-bold text-[#10231C] dark:text-white">
                {val}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#F4F8F6] text-[#10231C] dark:bg-[#06130E] dark:text-emerald-50">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Centered Platform Brand Top */}
        <div className="flex flex-col items-center text-center">
          <Link to={firebaseUser ? '/portal' : '/'} className="tap-scale inline-flex flex-col items-center gap-2">
            <BrandMark
              logoUrl={platformLogoUrl}
              monogram="CM"
              size="lg"
              className="!h-14 !w-14 shadow-md"
            />
            <span className="text-sm font-bold text-[#065F46] dark:text-emerald-300">
              {platformSettings.appName}
            </span>
          </Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#10231C] sm:text-3xl dark:text-white">
            নিজের ক্লাব খুলুন
          </h1>
          <p className="mt-1 text-sm text-[#47635A] dark:text-emerald-100/70">
            দুটি সহজ ধাপে আপনার ক্লাবের পোর্টাল চালু করুন
          </p>
        </div>

        {platformSettings.newClubsEnabled === false && !isSuperAdmin ? (
          <div className="mx-auto mt-8 max-w-md rounded-[26px] border border-amber-200 bg-white p-6 text-center shadow-sm dark:border-amber-500/30 dark:bg-[#0B1F17]">
            <Building2 className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 text-lg font-bold text-[#10231C] dark:text-white">
              নতুন ক্লাব খোলা সাময়িকভাবে বন্ধ
            </h2>
            <p className="mt-1.5 text-sm text-[#47635A] dark:text-emerald-100/75">
              প্রশাসনিক সিদ্ধান্তে এখন নতুন ক্লাব নিবন্ধন বন্ধ আছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।
            </p>
            <div className="mt-5">
              <Link
                to={firebaseUser ? '/portal' : '/'}
                className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
              >
                ফিরে যান
              </Link>
            </div>
          </div>
        ) : !firebaseUser ? (
          <div className="mx-auto mt-8 max-w-md rounded-[26px] border border-[#10231C]/10 bg-white p-6 text-center shadow-sm dark:border-emerald-200/12 dark:bg-[#0B1F17]">
            <Building2 className="mx-auto h-10 w-10 text-[#059669]" />
            <p className="mt-3 text-sm font-semibold text-[#10231C] dark:text-white">
              ক্লাব তৈরি করতে আগে আপনার অ্যাকাউন্টে প্রবেশ করুন
            </p>
            <div className="mt-5 space-y-2.5">
              <Link
                to={`/signup?next=${encodeURIComponent(returnPath)}`}
                className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-sm font-bold text-white shadow-md shadow-[#059669]/20"
              >
                নতুন অ্যাকাউন্ট তৈরি করুন
              </Link>
              <Link
                to={`/login?next=${encodeURIComponent(returnPath)}`}
                className="flex min-h-[50px] w-full items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-50"
              >
                লগইন করুন
              </Link>
            </div>
          </div>
        ) : reachedClubLimit ? (
          <div className="mx-auto mt-8 max-w-md rounded-[26px] border border-amber-200 bg-white p-6 text-center shadow-sm dark:border-amber-500/30 dark:bg-[#0B1F17]">
            <Building2 className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 text-lg font-bold text-[#10231C] dark:text-white">
              ক্লাব তৈরির সীমা পূর্ণ হয়েছে
            </h2>
            <p className="mt-1.5 text-sm text-[#47635A] dark:text-emerald-100/75">
              বর্তমানে একটি অ্যাকাউন্ট থেকে সর্বোচ্চ {toBanglaDigits(maxClubsAllowed)}টি ক্লাব খোলা যাবে। অতিরিক্ত ক্লাব খুলতে সুপার অ্যাডমিনের অনুমতি নিন।
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                to="/club-app"
                className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
              >
                আমার ক্লাবে যান
              </Link>
              <Link
                to="/portal"
                className="flex min-h-[46px] w-full items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white px-5 text-sm font-semibold text-[#10231C]"
              >
                পোর্টালে ফিরুন
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Step Progress */}
            <div className="mx-auto mt-7 max-w-md">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { num: 1 as const, label: 'ক্লাবের তথ্য' },
                  { num: 2 as const, label: 'লোগো ও রঙ' },
                ].map((item) => {
                  const active = step === item.num;
                  const done = step > item.num;
                  return (
                    <button
                      key={item.num}
                      type="button"
                      onClick={() => {
                        if (item.num === 1 || (nameBn.trim() && nameEn.trim() && district.trim())) {
                          setStep(item.num);
                        }
                      }}
                      className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-bold transition-all ${
                        active
                          ? 'border-transparent text-white shadow-md'
                          : done
                            ? 'border-emerald-200 bg-emerald-50 text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                            : 'border-[#10231C]/10 bg-white text-[#47635A] dark:border-emerald-200/12 dark:bg-[#0B1F17] dark:text-emerald-100/65'
                      }`}
                      style={active ? { backgroundColor: theme.hex } : undefined}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                          active
                            ? 'bg-white/25 text-white'
                            : done
                              ? 'bg-[#059669] text-white'
                              : 'bg-[#EEF3F0] text-[#47635A] dark:bg-white/10 dark:text-emerald-100'
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" /> : toBanglaDigits(item.num)}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.2fr_0.85fr]">
              {/* Form Card */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="rounded-[26px] border border-[#10231C]/10 bg-white p-5 shadow-sm sm:p-7 dark:border-emerald-200/12 dark:bg-[#0B1F17]"
              >
                {platformSettings.sellModeEnabled && selectedPlan && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs dark:border-emerald-500/25 dark:bg-emerald-500/10">
                    <div>
                      <p className="font-bold text-[#064E3B] dark:text-emerald-200">
                        নির্বাচিত প্যাকেজ: {selectedPlan.name}
                      </p>
                      <p className="mt-0.5 text-[#47635A] dark:text-emerald-100/75">
                        ক্লাব চালুর পর পেমেন্ট ধাপে গিয়ে সক্রিয় করতে পারবেন।
                      </p>
                    </div>
                    <span className="rounded-xl bg-white px-3 py-1.5 font-extrabold tabular-nums text-[#064E3B] shadow-xs dark:bg-[#0B1F17] dark:text-emerald-200">
                      {formatMoneyBn(
                        billingParam === 'yearly'
                          ? selectedPlan.yearlyPrice
                          : selectedPlan.monthlyPrice,
                      )}
                      /{billingParam === 'yearly' ? 'বছর' : 'মাস'}
                    </span>
                  </div>
                )}

                {error && (
                  <div className="mb-4">
                    <AuthErrorAlert message={error} />
                  </div>
                )}

                {step === 1 ? (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="club-name-bn" className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                        ক্লাবের নাম (বাংলা)
                      </label>
                      <div className="relative">
                        <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#47635A]/70" />
                        <input
                          id="club-name-bn"
                          type="text"
                          value={nameBn}
                          onChange={(e) => setNameBn(e.target.value)}
                          placeholder="যেমন: সবুজ সংঘ ক্লাব"
                          className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/12 bg-[#FBFDFC] pl-11 pr-4 text-sm text-[#10231C] placeholder:text-[#47635A]/50 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#059669]/12 dark:border-emerald-200/18 dark:bg-[#081712] dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="club-name-en" className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                        ক্লাবের নাম (ইংরেজি)
                      </label>
                      <div className="relative">
                        <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#47635A]/70" />
                        <input
                          id="club-name-en"
                          type="text"
                          value={nameEn}
                          onChange={(e) => setNameEn(e.target.value)}
                          placeholder="e.g. Sobuj Songo Club"
                          className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/12 bg-[#FBFDFC] pl-11 pr-4 text-sm text-[#10231C] placeholder:text-[#47635A]/50 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#059669]/12 dark:border-emerald-200/18 dark:bg-[#081712] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="club-district" className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                          এলাকা / জেলা
                        </label>
                        <div className="relative">
                          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#47635A]/70" />
                          <select
                            id="club-district"
                            value={district}
                            onChange={(e) => setDistrict(e.target.value)}
                            className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/12 bg-[#FBFDFC] pl-10 pr-3 text-sm text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#059669]/12 dark:border-emerald-200/18 dark:bg-[#081712] dark:text-white"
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
                      </div>

                      <div>
                        <label htmlFor="club-mobile" className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                          মোবাইল নম্বর
                        </label>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#47635A]/70" />
                          <input
                            id="club-mobile"
                            type="tel"
                            inputMode="tel"
                            value={mobile}
                            onChange={(e) => setMobile(e.target.value)}
                            placeholder="017XXXXXXXX"
                            className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/12 bg-[#FBFDFC] pl-11 pr-4 text-sm tabular-nums text-[#10231C] placeholder:text-[#47635A]/50 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#059669]/12 dark:border-emerald-200/18 dark:bg-[#081712] dark:text-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="mb-2 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                        ক্লাবের ধরন
                      </span>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {CLUB_TYPES.map((type) => {
                          const active = clubType === type;
                          return (
                            <button
                              key={type}
                              type="button"
                              onClick={() => setClubType(type)}
                              className={`min-h-[44px] rounded-2xl border px-3 text-xs font-bold transition-all ${
                                active
                                  ? 'border-transparent text-white shadow-sm'
                                  : 'border-[#10231C]/12 bg-[#FBFDFC] text-[#47635A] hover:bg-[#F0F5F2] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-100/80'
                              }`}
                              style={active ? { backgroundColor: theme.hex } : undefined}
                            >
                              {CLUB_TYPE_LABELS[type]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="tap-scale mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white shadow-md transition hover:opacity-95"
                      style={{
                        background: `linear-gradient(135deg, ${theme.gradientFrom}, ${theme.hex})`,
                      }}
                    >
                      <span>পরবর্তী ধাপ</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Logo Upload */}
                    <div>
                      <span className="mb-2 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                        ক্লাব লোগো (ঐচ্ছিক)
                      </span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleLogoChange(e)}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-dashed border-[#10231C]/18 bg-[#F7FAF8] p-4 dark:border-emerald-200/18 dark:bg-white/[0.03]">
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white shadow-xs dark:border-emerald-200/15 dark:bg-[#091A14]">
                          {logoDataUrl ? (
                            <img src={logoDataUrl} alt="লোগো প্রিভিউ" className="h-full w-full object-cover" />
                          ) : (
                            <ImagePlus className="h-6 w-6 text-[#47635A]/60" />
                          )}
                        </div>
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={logoBusy}
                            onClick={() => fileInputRef.current?.click()}
                            className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-bold text-[#10231C] shadow-xs hover:bg-[#F2F6F4] disabled:opacity-60 dark:border-emerald-200/15 dark:bg-white/10 dark:text-white"
                          >
                            <ImagePlus className="h-4 w-4" style={{ color: theme.hex }} />
                            <span>{logoBusy ? 'আপলোড হচ্ছে…' : logoDataUrl ? 'লোগো বদলান' : 'লোগো আপলোড করুন'}</span>
                          </button>
                          {logoDataUrl && (
                            <button
                              type="button"
                              onClick={() => setLogoDataUrl('')}
                              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>মুছুন</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Theme Color Picker */}
                    <div>
                      <span className="mb-2 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                        ক্লাবের রঙ
                      </span>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {CLUB_THEME_PRESETS.map((preset) => {
                          const selected = preset.hex.toLowerCase() === themeColor.toLowerCase();
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setThemeColor(preset.hex)}
                              className={`tap-scale flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-[11px] font-bold transition-all ${
                                selected
                                  ? 'border-[#10231C]/30 bg-[#F4F8F6] shadow-xs dark:border-white/40 dark:bg-white/10'
                                  : 'border-[#10231C]/8 bg-white hover:bg-[#F7FAF8] dark:border-emerald-200/10 dark:bg-[#081712]'
                              }`}
                            >
                              <span
                                className="flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm"
                                style={{ backgroundColor: preset.hex }}
                              >
                                {selected && <Check className="h-3.5 w-3.5" />}
                              </span>
                              <span>{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Slug */}
                    <div>
                      <label htmlFor="club-slug" className="mb-1.5 block text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                        ক্লাব লিংক (ঐচ্ছিক)
                      </label>
                      <div className="relative">
                        <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#47635A]/70" />
                        <input
                          id="club-slug"
                          type="text"
                          value={customSlug}
                          onChange={(e) => setCustomSlug(e.target.value)}
                          placeholder="sobuj-songo"
                          className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/12 bg-[#FBFDFC] pl-11 pr-4 font-mono text-sm text-[#10231C] placeholder:text-[#47635A]/50 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#059669]/12 dark:border-emerald-200/18 dark:bg-[#081712] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setStep(1)}
                        className="tap-scale inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-50"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>পিছনে</span>
                      </button>
                      <button
                        type="submit"
                        disabled={submitting || logoBusy}
                        className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
                        style={{
                          background: `linear-gradient(135deg, ${theme.gradientFrom}, ${theme.hex})`,
                        }}
                      >
                        <Building2 className="h-4.5 w-4.5" />
                        <span>{submitting ? 'তৈরি হচ্ছে…' : 'ক্লাব চালু করুন'}</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/10 pt-4 text-xs text-[#47635A] dark:border-emerald-200/12 dark:text-emerald-100/70">
                  <Link to="/portal" className="font-semibold hover:text-[#10231C] hover:underline dark:hover:text-white">
                    ← পোর্টালে ফিরুন
                  </Link>
                  <span>
                    অন্য ক্লাবে যোগ দেবেন?{' '}
                    <Link to="/join" className="font-bold text-[#059669] hover:underline dark:text-emerald-400">
                      ক্লাব খুঁজুন
                    </Link>
                  </span>
                </div>
              </form>

              {/* Sticky Live Preview Card */}
              <div className="lg:sticky lg:top-6">{previewCard}</div>
            </div>
          </>
        )}

        <XadikFooter className="mt-10" />
      </div>
    </div>
  );
}
