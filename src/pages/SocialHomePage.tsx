import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Copy,
  Droplets,
  HandHeart,
  HeartHandshake,
  MapPin,
  MessageSquareText,
  Phone,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useSms } from '../context/SmsContext';
import { useSocial } from '../context/SocialContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { SmsRecipientGroup, SmsTemplateKey } from '../types/sms';
import {
  AID_CASE_STATUS_META,
  AID_CASE_TYPE_LIST,
  AID_CASE_TYPE_META,
  AidCaseStatus,
  getDonorEligibility,
  SOCIAL_ACTIVITY_TYPE_LIST,
  SOCIAL_ACTIVITY_TYPE_META,
  SOCIAL_BLOOD_GROUPS,
  type SocialBloodGroup,
} from '../types/social';
import {
  AidCaseFormSheet,
  BloodNeedFormSheet,
  DonorFormSheet,
  SocialActivityFormSheet,
} from '../components/SocialFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { Toast, type ToastMessage } from '../components/Toast';

export type SocialTab = 'donors' | 'aid' | 'activities';

export function SocialHomePage({ tab }: { tab: SocialTab }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canSendDirect, canDraftOnly, applyQuickSend } = useSms();
  const {
    activeDonors,
    activeBloodNeeds,
    aidCases,
    openAidCases,
    aidCasePhotoMap,
    activities,
    loading,
    canEditSocial,
    eligibleDonorCount,
    yearlySummary,
    getDonorStats,
    getAidCaseMoneySummary,
    getActivityVolunteers,
    getActivityPhotos,
    fulfillBloodNeed,
  } = useSocial();

  const [donorSheetOpen, setDonorSheetOpen] = useState(false);
  const [bloodNeedSheetOpen, setBloodNeedSheetOpen] = useState(false);
  const [aidSheetOpen, setAidSheetOpen] = useState(false);
  const [activitySheetOpen, setActivitySheetOpen] = useState(false);
  const [fulfillingId, setFulfillingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  // URL-synced filters
  const selectedGroup = (searchParams.get('group') || '') as '' | SocialBloodGroup;
  const selectedUpazila = searchParams.get('upazila') || '';
  const searchQuery = searchParams.get('q') || '';
  const aidStatusFilter = (searchParams.get('status') || AidCaseStatus.OPEN) as
    | 'all'
    | AidCaseStatus;
  const aidTypeFilter = searchParams.get('type') || '';
  const activityTypeFilter = searchParams.get('type') || '';

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const upazilaOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of activeDonors) {
      if (d.upazila?.trim()) set.add(d.upazila.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [activeDonors]);

  const filteredDonors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeDonors
      .map((donor) => {
        const stats = getDonorStats(donor);
        const eligibility = getDonorEligibility(stats.lastDonationDate);
        return { donor, stats, eligibility };
      })
      .filter(({ donor }) => {
        if (selectedGroup && donor.bloodGroup !== selectedGroup) return false;
        if (selectedUpazila && (donor.upazila || '').trim() !== selectedUpazila) return false;
        if (q) {
          const hay = `${donor.name} ${donor.area} ${donor.upazila || ''} ${donor.mobile} ${donor.bloodGroup}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.donor.willingToDonate !== b.donor.willingToDonate) {
          return a.donor.willingToDonate ? -1 : 1;
        }
        if (a.eligibility.eligible !== b.eligibility.eligible) {
          return a.eligibility.eligible ? -1 : 1;
        }
        return a.donor.name.localeCompare(b.donor.name);
      });
  }, [activeDonors, getDonorStats, selectedGroup, selectedUpazila, searchQuery]);

  const filteredAidCases = useMemo(() => {
    return aidCases.filter((c) => {
      if (aidStatusFilter !== 'all' && c.status !== aidStatusFilter) return false;
      if (aidTypeFilter && c.type !== aidTypeFilter) return false;
      return true;
    });
  }, [aidCases, aidStatusFilter, aidTypeFilter]);

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      if (activityTypeFilter && a.type !== activityTypeFilter) return false;
      return true;
    });
  }, [activities, activityTypeFilter]);

  const handleFulfill = async (needId: string) => {
    const target = activeBloodNeeds.find((n) => n.id === needId);
    if (!target) return;
    setFulfillingId(needId);
    try {
      await fulfillBloodNeed(target);
      showToast('success', 'জরুরি রক্তের আবেদন পূরণ হিসেবে চিহ্নিত হয়েছে।');
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    } finally {
      setFulfillingId(null);
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(yearlySummary.copyText);
      showToast('success', 'বার্ষিক সারসংক্ষেপ কপি হয়েছে।');
    } catch {
      showToast('error', 'কপি করা যায়নি।');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Glass emerald top summary card */}
      <section className="rounded-[24px] border border-[#059669]/25 bg-gradient-to-br from-[#065F46] via-[#059669] to-[#047857] p-4 text-white shadow-[0_14px_34px_-12px_rgba(6,95,70,0.45)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20">
              <HeartHandshake className="h-5 w-5 text-white" />
            </span>
            <div>
              <h2 className="text-[17px] font-bold leading-tight">সামাজিক কাজ</h2>
              <p className="text-[12px] text-emerald-100">রক্তদাতা, সাহায্য ও এলাকার কার্যক্রম</p>
            </div>
          </div>
          {activeBloodNeeds.length > 0 && (
            <span className="rounded-xl bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm tabular-nums">
              {toBanglaDigits(activeBloodNeeds.length)}টি জরুরি রক্ত
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
          <div className="rounded-2xl bg-white/15 px-3 py-2.5">
            <p className="text-[11px] text-emerald-100">মোট রক্তদাতা</p>
            <p className="text-[20px] font-bold leading-tight tabular-nums">{toBanglaDigits(activeDonors.length)}</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-3 py-2.5">
            <p className="text-[11px] text-emerald-100">এখন দিতে পারবেন</p>
            <p className="text-[20px] font-bold leading-tight tabular-nums">{toBanglaDigits(eligibleDonorCount)}</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-3 py-2.5">
            <p className="text-[11px] text-emerald-100">চলমান সাহায্যের কেস</p>
            <p className="text-[20px] font-bold leading-tight tabular-nums">{toBanglaDigits(openAidCases.length)}</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-3 py-2.5">
            <p className="text-[11px] text-emerald-100">এই বছর সামাজিক খরচ</p>
            <p className="text-[18px] font-bold leading-tight tabular-nums">
              {formatMoney(yearlySummary.socialFundSpent)}
            </p>
          </div>
        </div>
      </section>

      {/* Segment Tabs */}
      <nav
        aria-label="সামাজিক কাজের বিভাগ"
        className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#10231C]/10 bg-white/85 p-1.5 shadow-sm"
      >
        <button
          type="button"
          onClick={() => navigate('/social')}
          className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold transition ${
            tab === 'donors'
              ? 'bg-[#059669] text-white shadow-sm'
              : 'text-[#10231C]/80 active:bg-emerald-50'
          }`}
        >
          <Droplets className="h-4 w-4" />
          <span>রক্তদাতা</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/social/aid')}
          className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold transition ${
            tab === 'aid'
              ? 'bg-[#059669] text-white shadow-sm'
              : 'text-[#10231C]/80 active:bg-emerald-50'
          }`}
        >
          <HandHeart className="h-4 w-4" />
          <span>সাহায্য</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/social/activities')}
          className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold transition ${
            tab === 'activities'
              ? 'bg-[#059669] text-white shadow-sm'
              : 'text-[#10231C]/80 active:bg-emerald-50'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>কার্যক্রম</span>
        </button>
      </nav>

      {/* TAB 1: BLOOD DONORS */}
      {tab === 'donors' && (
        <div className="space-y-4">
          {canEditSocial && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDonorSheetOpen(true)}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-3 text-[13px] font-bold text-white shadow-sm hover:bg-[#065F46] active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                <span>নতুন রক্তদাতা</span>
              </button>
              <button
                type="button"
                onClick={() => setBloodNeedSheetOpen(true)}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-rose-300 bg-rose-50 px-3 text-[13px] font-bold text-rose-800 active:scale-[0.98]"
              >
                <AlertCircle className="h-4 w-4" />
                <span>জরুরি রক্ত দরকার</span>
              </button>
            </div>
          )}

          {/* Active urgent blood needs */}
          {activeBloodNeeds.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 px-1 text-[14px] font-bold text-rose-800">
                <AlertCircle className="h-4 w-4" />
                <span className="tabular-nums">জরুরি রক্ত দরকার ({toBanglaDigits(activeBloodNeeds.length)})</span>
              </h3>
              <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              {activeBloodNeeds.map((need) => (
                <div
                  key={need.id}
                  className="rounded-[22px] border border-rose-300 bg-rose-50/95 p-3.5 shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[14px] font-bold text-white shadow-sm">
                      {need.bloodGroup}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-bold text-rose-950 tabular-nums">
                          {need.bloodGroup} · {toBanglaDigits(need.bags)} ব্যাগ
                        </p>
                        <span className="rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          জরুরি
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-[13px] text-[#10231C]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                        <span className="break-words">{need.hospital}</span>
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[12px] text-[#5B7068]">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {formatDateBnEn(need.neededDate)}
                          {need.neededTime ? ` · ${need.neededTime}` : ''}
                        </span>
                      </p>
                      {need.details && (
                        <p className="mt-1.5 text-[13px] text-[#10231C]/85">{need.details}</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      href={`tel:${need.contactPhone}`}
                      className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-[14px] font-bold text-white"
                    >
                      <Phone className="h-4 w-4" />
                      <span>কল করুন</span>
                    </a>
                    {(canSendDirect || canDraftOnly) && (
                      <button
                        type="button"
                        onClick={() => {
                          applyQuickSend({
                            group: SmsRecipientGroup.BLOOD_DONORS,
                            bloodGroup: need.bloodGroup,
                            templateKey: SmsTemplateKey.URGENT,
                            message: `জরুরি রক্তের প্রয়োজন: ${need.bloodGroup} (${toBanglaDigits(need.bags)} ব্যাগ), স্থান: ${need.hospital}, তারিখ: ${formatDateBnEn(need.neededDate)}${need.neededTime ? ` ${need.neededTime}` : ''}। যোগাযোগ: ${need.contactPhone}`,
                            contextLabel: `জরুরি রক্ত (${need.bloodGroup})`,
                          });
                          navigate('/sms');
                        }}
                        className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#059669]/30 bg-emerald-50 px-3 text-[13px] font-bold text-[#065F46] hover:bg-emerald-100"
                      >
                        <MessageSquareText className="h-4 w-4" />
                        <span>রক্তদাতাদের SMS করুন</span>
                      </button>
                    )}
                    {canEditSocial && (
                      <button
                        type="button"
                        disabled={fulfillingId === need.id}
                        onClick={() => handleFulfill(need.id)}
                        className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-[13px] font-bold text-emerald-800 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{fulfillingId === need.id ? 'হচ্ছে...' : 'পূরণ হয়েছে'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
              </div>
            </section>
          )}

          {/* Blood group chips */}
          <section className="space-y-2.5 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-bold text-[#10231C]">গ্রুপ দিয়ে খুঁজুন</p>
              {selectedGroup && (
                <button
                  type="button"
                  onClick={() => updateParam('group', '')}
                  className="text-[12px] font-semibold text-rose-700"
                >
                  সব দেখুন
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">
              {SOCIAL_BLOOD_GROUPS.map((bg) => {
                const active = selectedGroup === bg;
                return (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => updateParam('group', active ? '' : bg)}
                    className={`min-h-[48px] rounded-2xl border text-[15px] font-bold transition ${
                      active
                        ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                        : 'border-rose-200 bg-rose-50/40 text-rose-900 active:bg-rose-100'
                    }`}
                  >
                    {bg}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B7068]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => updateParam('q', e.target.value)}
                  placeholder="যেমন: নাম, এলাকা, উপজেলা বা মোবাইল..."
                  className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/12 bg-white pl-10 pr-10 text-[14px] text-[#10231C] placeholder:text-[#5B7068]/70 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => updateParam('q', '')}
                    aria-label="খোঁজা মুছুন"
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#5B7068]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <select
                value={selectedUpazila}
                onChange={(e) => updateParam('upazila', e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/12 bg-white px-3.5 text-[14px] font-medium text-[#10231C] focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
              >
                <option value="">সব উপজেলা</option>
                {upazilaOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[11px] text-[#5B7068]">
              এটি আনুমানিক হিসাব — রক্তদাতার নিজের কথাই চূড়ান্ত।
            </p>
          </section>

          {/* Donor list */}
          {loading ? (
            <SkeletonCards count={4} />
          ) : filteredDonors.length === 0 ? (
            <div className="space-y-3">
              <div className="rounded-[22px] border border-[#10231C]/8 bg-white/95 p-6 text-center shadow-sm">
                <Droplets className="mx-auto h-10 w-10 text-rose-300" />
                <p className="mt-3 text-[15px] font-bold text-[#10231C]">
                  {activeDonors.length === 0
                    ? 'এখনো কোনো রক্তদাতা যুক্ত করা হয়নি'
                    : 'এই খোঁজে কোনো রক্তদাতা পাওয়া যায়নি'}
                </p>
                <p className="mt-1 text-[13px] text-[#5B7068]">
                  {activeDonors.length === 0
                    ? 'জরুরি মুহূর্তে দ্রুত খুঁজে পেতে রক্তদাতাদের তালিকা তৈরি করুন।'
                    : 'অন্য রক্তের গ্রুপ বেছে নিন বা খোঁজার লেখা বদলান।'}
                </p>
                {activeDonors.length === 0 && canEditSocial && (
                  <button
                    type="button"
                    onClick={() => setDonorSheetOpen(true)}
                    className="mt-4 inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-[14px] font-bold text-white hover:bg-[#065F46]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>প্রথম রক্তদাতা যুক্ত করুন</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-[20px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm flex flex-col justify-between gap-2.5">
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">রক্তদাতা ডিরেক্টরি শুরু করুন</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B7068]">
                      ক্লাব সদস্য বা এলাকার স্বেচ্ছাসেবীদের রক্তের গ্রুপ ও উপজেলাসহ তালিকাভুক্ত করলে ৯০ দিনের প্রাপ্যতা স্বয়ংক্রিয়ভাবে দেখাবে।
                    </p>
                  </div>
                  {canEditSocial ? (
                    <button
                      type="button"
                      onClick={() => setDonorSheetOpen(true)}
                      className="min-h-[40px] rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                    >
                      + স্বেচ্ছাসেবী রক্তদাতা যুক্ত করুন
                    </button>
                  ) : (
                    <Link
                      to="/notifications"
                      className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                    >
                      রক্তদানের প্রাপ্যতা আপডেট →
                    </Link>
                  )}
                </div>

                <div className="rounded-[20px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm flex flex-col justify-between gap-2.5">
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">জরুরি রক্তের ডাক ও ব্রডকাস্ট</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B7068]">
                      রোগীর হাসপাতাল ও ব্যাগ সংখ্যা লিখে পোস্ট করলে নোটিশ, WhatsApp ও SMS-এ দ্রুত জানানো যাবে।
                    </p>
                  </div>
                  {canEditSocial ? (
                    <button
                      type="button"
                      onClick={() => setBloodNeedSheetOpen(true)}
                      className="min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-800"
                    >
                      জরুরি রক্তের পোস্ট তৈরি করুন
                    </button>
                  ) : (
                    <Link
                      to="/social/aid"
                      className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C]"
                    >
                      সাহায্যের কেস দেখুন →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0 xl:grid-cols-3">
              {filteredDonors.map(({ donor, stats, eligibility }) => (
                <div
                  key={donor.id}
                  className="card-hover flex h-full flex-col justify-between rounded-[22px] border border-[#10231C]/8 bg-white/95 p-3.5 shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <Link
                      to={`/social/donors/${donor.id}`}
                      className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[15px] font-bold text-white shadow-sm"
                    >
                      {donor.bloodGroup}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/social/donors/${donor.id}`}
                        className="block truncate text-[15px] font-bold text-[#10231C]"
                      >
                        {donor.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#5B7068]">
                        {donor.area && <span>{donor.area}</span>}
                        {donor.upazila && (
                          <>
                            {donor.area && <span>·</span>}
                            <span className="font-semibold text-[#10231C]">{donor.upazila}</span>
                          </>
                        )}
                        {(donor.area || donor.upazila) && <span>·</span>}
                        <span>{donor.isMember ? 'ক্লাব সদস্য' : 'বাইরের দাতা'}</span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {!donor.willingToDonate ? (
                          <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            এখন ইচ্ছুক নন
                          </span>
                        ) : eligibility.eligible ? (
                          <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            {eligibility.shortLabel}
                          </span>
                        ) : (
                          <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            {eligibility.shortLabel}
                          </span>
                        )}
                        <span className="text-[11px] text-[#5B7068]">
                          শেষ রক্তদান: {stats.lastDonationDate ? formatDateBnEn(stats.lastDonationDate) : 'তথ্য নেই'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <a
                      href={`tel:${donor.mobile}`}
                      className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-[14px] font-bold text-white hover:bg-[#065F46] active:scale-[0.99]"
                    >
                      <Phone className="h-4 w-4" />
                      <span>কল করুন</span>
                    </a>
                    <Link
                      to={`/social/donors/${donor.id}`}
                      className="flex min-h-[48px] items-center justify-center rounded-xl border border-[#10231C]/12 bg-white px-4 text-[13px] font-bold text-[#10231C]"
                    >
                      বিস্তারিত
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AID CASES */}
      {tab === 'aid' && (
        <div className="space-y-4">
          {canEditSocial && (
            <button
              type="button"
              onClick={() => setAidSheetOpen(true)}
              className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-[14px] font-bold text-white shadow-sm hover:bg-[#065F46] active:scale-[0.99]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন সাহায্যের কেস</span>
            </button>
          )}

          {/* Status & type filters */}
          <section className="space-y-2.5 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-3 shadow-sm">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: AidCaseStatus.OPEN, label: 'চলমান' },
                { key: AidCaseStatus.COMPLETED, label: 'সম্পন্ন' },
                { key: AidCaseStatus.CLOSED, label: 'বন্ধ' },
                { key: 'all', label: 'সব' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => updateParam('status', opt.key === AidCaseStatus.OPEN ? '' : opt.key)}
                  className={`min-h-[44px] rounded-xl px-3.5 text-[13px] font-bold transition ${
                    aidStatusFilter === opt.key
                      ? 'bg-[#059669] text-white'
                      : 'bg-emerald-50/70 text-[#065F46]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => updateParam('type', '')}
                className={`min-h-[40px] shrink-0 rounded-xl border px-3 text-[12px] font-semibold ${
                  !aidTypeFilter
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#10231C]'
                }`}
              >
                সব ধরন
              </button>
              {AID_CASE_TYPE_LIST.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => updateParam('type', aidTypeFilter === t ? '' : t)}
                  className={`min-h-[40px] shrink-0 rounded-xl border px-3 text-[12px] font-semibold ${
                    aidTypeFilter === t
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {AID_CASE_TYPE_META[t].label}
                </button>
              ))}
            </div>
          </section>

          {loading ? (
            <SkeletonCards count={4} />
          ) : filteredAidCases.length === 0 ? (
            <div className="space-y-3">
              <div className="rounded-[22px] border border-[#10231C]/8 bg-white/95 p-6 text-center shadow-sm">
                <HandHeart className="mx-auto h-10 w-10 text-emerald-300" />
                <p className="mt-3 text-[15px] font-bold text-[#10231C]">
                  {aidCases.length === 0
                    ? 'এখনো কোনো সাহায্যের কেস নেই'
                    : 'এই ফিল্টারে কোনো কেস পাওয়া যায়নি'}
                </p>
                <p className="mt-1 text-[13px] text-[#5B7068]">
                  {aidCases.length === 0
                    ? 'অসহায় মানুষের পাশে দাঁড়াতে নতুন সাহায্যের কেস তৈরি করুন।'
                    : 'অন্য স্ট্যাটাস বা ধরন বেছে দেখুন।'}
                </p>
                {aidCases.length === 0 && canEditSocial && (
                  <button
                    type="button"
                    onClick={() => setAidSheetOpen(true)}
                    className="mt-4 inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-[14px] font-bold text-white hover:bg-[#065F46]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>প্রথম সাহায্যের কেস</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {[
                  { title: 'চিকিৎসা সহায়তা কেস', desc: 'অসুস্থ রোগীর অপারেশন বা ঔষধের জন্য লক্ষ্যভিত্তিক ফান্ড সংগ্রহ।' },
                  { title: 'মেধাবী শিক্ষা বৃত্তি', desc: 'অসচ্ছল শিক্ষার্থীদের বই, ফরম ফিলাপ বা মাসিক বৃত্তি সহায়তা।' },
                  { title: 'দুর্যোগ ও খাদ্য ত্রাণ', desc: 'বন্যা, শীত বা জরুরি প্রয়োজনে পরিবারের খাদ্য ও শীতবস্ত্র বিতরণ।' },
                ].map((tpl) => (
                  <div key={tpl.title} className="rounded-[20px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm flex flex-col justify-between gap-2.5">
                    <div>
                      <p className="text-sm font-bold text-[#10231C]">{tpl.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B7068]">{tpl.desc}</p>
                    </div>
                    {canEditSocial ? (
                      <button
                        type="button"
                        onClick={() => setAidSheetOpen(true)}
                        className="min-h-[38px] rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                      >
                        এই ধরনের কেস খুলুন
                      </button>
                    ) : (
                      <Link
                        to="/fundraising"
                        className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                      >
                        ক্যাম্পেইন দেখুন →
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {filteredAidCases.map((c) => {
                const money = getAidCaseMoneySummary(c.id);
                const typeMeta = AID_CASE_TYPE_META[c.type];
                const statusMeta = AID_CASE_STATUS_META[c.status];
                const thumb = c.hasPhoto ? aidCasePhotoMap[c.id] : null;
                return (
                  <Link
                    key={c.id}
                    to={`/social/aid/${c.id}`}
                    className="card-hover flex h-full flex-col justify-between rounded-[22px] border border-[#10231C]/8 bg-white/95 p-3.5 shadow-sm transition active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={c.publicTitle}
                          className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                        />
                      ) : (
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                          <HandHeart className="h-7 w-7" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${typeMeta.badgeBg} ${typeMeta.badgeText}`}
                          >
                            {typeMeta.label}
                          </span>
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
                          >
                            {statusMeta.label}
                          </span>
                          {money.targetReached && (
                            <span className="rounded-lg bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              লক্ষ্য পূরণ হয়েছে
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 line-clamp-2 text-[15px] font-bold text-[#10231C]">
                          {c.publicTitle}
                        </h3>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[12px] font-semibold">
                        <span className="text-emerald-700">
                          {formatMoney(money.collected)} সংগ্রহ
                        </span>
                        <span className="text-[#5B7068]">
                          {c.targetAmount > 0 ? `/ ${formatMoney(c.targetAmount)}` : 'লক্ষ্য নির্ধারিত নয়'}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${c.targetAmount > 0 ? money.progressPct : money.collected > 0 ? 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SOCIAL ACTIVITIES */}
      {tab === 'activities' && (
        <div className="space-y-4">
          {canEditSocial && (
            <button
              type="button"
              onClick={() => setActivitySheetOpen(true)}
              className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-[14px] font-bold text-white shadow-sm hover:bg-[#065F46] active:scale-[0.99]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন কার্যক্রম</span>
            </button>
          )}

          {/* Yearly Summary Card */}
          <section className="rounded-[22px] border border-[#059669]/20 bg-white/95 p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-bold text-[#10231C] tabular-nums">
                  এই বছরের সারসংক্ষেপ ({toBanglaDigits(yearlySummary.year)})
                </h3>
                <p className="text-[12px] text-[#5B7068]">রক্তদান, সাহায্য ও কার্যক্রমের হিসাব</p>
              </div>
              <button
                type="button"
                onClick={handleCopySummary}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-3 text-[12px] font-bold text-[#065F46]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>কপি</span>
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
              <div className="rounded-xl bg-rose-50/70 px-3 py-2">
                <p className="text-[11px] text-[#5B7068]">মোট কার্যক্রম</p>
                <p className="font-bold text-[#10231C] tabular-nums">{toBanglaDigits(yearlySummary.totalActivities)}টি</p>
              </div>
              <div className="rounded-xl bg-rose-50/70 px-3 py-2">
                <p className="text-[11px] text-[#5B7068]">মোট রক্তদান</p>
                <p className="font-bold text-[#10231C] tabular-nums">{toBanglaDigits(yearlySummary.totalDonations)} বার</p>
              </div>
              <div className="rounded-xl bg-emerald-50/80 px-3 py-2">
                <p className="text-[11px] text-[#5B7068]">সাহায্যের কেস সম্পন্ন</p>
                <p className="font-bold text-emerald-800 tabular-nums">{toBanglaDigits(yearlySummary.completedAidCases)}টি</p>
              </div>
              <div className="rounded-xl bg-emerald-50/80 px-3 py-2">
                <p className="text-[11px] text-[#5B7068]">মোট অনুদান সংগ্রহ</p>
                <p className="font-bold text-emerald-800">
                  {formatMoney(yearlySummary.totalDonationCollected)}
                </p>
              </div>
              <div className="col-span-2 flex items-center justify-between rounded-xl bg-[#10231C]/5 px-3 py-2">
                <span className="text-[12px] text-[#5B7068]">সামাজিক তহবিল থেকে মোট খরচ</span>
                <span className="font-bold text-[#10231C]">
                  {formatMoney(yearlySummary.socialFundSpent)}
                </span>
              </div>
            </div>
          </section>

          {/* Activity type filter */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => updateParam('type', '')}
              className={`min-h-[44px] shrink-0 rounded-xl border px-3 text-[12px] font-bold ${
                !activityTypeFilter
                  ? 'border-[#059669] bg-[#059669] text-white'
                  : 'border-[#10231C]/12 bg-white text-[#10231C]'
              }`}
            >
              সব
            </button>
            {SOCIAL_ACTIVITY_TYPE_LIST.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => updateParam('type', activityTypeFilter === t ? '' : t)}
                className={`min-h-[44px] shrink-0 rounded-xl border px-3 text-[12px] font-bold ${
                  activityTypeFilter === t
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#10231C]'
                }`}
              >
                {SOCIAL_ACTIVITY_TYPE_META[t].label}
              </button>
            ))}
          </div>

          {loading ? (
            <SkeletonCards count={4} />
          ) : filteredActivities.length === 0 ? (
            <div className="space-y-3">
              <div className="rounded-[22px] border border-[#10231C]/8 bg-white/95 p-6 text-center shadow-sm">
                <Sparkles className="mx-auto h-10 w-10 text-emerald-300" />
                <p className="mt-3 text-[15px] font-bold text-[#10231C]">
                  {activities.length === 0
                    ? 'এখনো কোনো সামাজিক কার্যক্রম নেই'
                    : 'এই ধরনের কোনো কার্যক্রম নেই'}
                </p>
                <p className="mt-1 text-[13px] text-[#5B7068]">
                  {activities.length === 0
                    ? 'গাছ লাগানো, শীতবস্ত্র বিতরণ বা পরিষ্কার-পরিচ্ছন্নতা অভিযান যোগ করুন।'
                    : 'অন্য ধরন নির্বাচন করে দেখুন।'}
                </p>
                {activities.length === 0 && canEditSocial && (
                  <button
                    type="button"
                    onClick={() => setActivitySheetOpen(true)}
                    className="mt-4 inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-[14px] font-bold text-white hover:bg-[#065F46]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>প্রথম কার্যক্রম যোগ করুন</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {[
                  { title: 'বৃক্ষরোপণ ও সবুজায়ন', desc: 'এলাকার স্কুল ও রাস্তার পাশে চারা রোপণ ও স্বেচ্ছাসেবী দল গঠন।' },
                  { title: 'রক্তের গ্রুপ নির্ণয় ক্যাম্প', desc: 'বিনামূল্যে রক্তের গ্রুপ পরীক্ষা ও নতুন দাতা নিবন্ধন কর্মসূচি।' },
                  { title: 'শীতবস্ত্র ও ঈদ উপহার', desc: 'সুবিধাভোগী তালিকা ও ছবি গ্যালারিসহ স্বচ্ছ বিতরণ প্রতিবেদন।' },
                ].map((tpl) => (
                  <div key={tpl.title} className="rounded-[20px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm flex flex-col justify-between gap-2.5">
                    <div>
                      <p className="text-sm font-bold text-[#10231C]">{tpl.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B7068]">{tpl.desc}</p>
                    </div>
                    {canEditSocial ? (
                      <button
                        type="button"
                        onClick={() => setActivitySheetOpen(true)}
                        className="min-h-[38px] rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                      >
                        কার্যক্রম শুরু করুন
                      </button>
                    ) : (
                      <Link
                        to="/volunteers"
                        className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                      >
                        স্বেচ্ছাসেবী তালিকা →
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {filteredActivities.map((act) => {
                const typeMeta = SOCIAL_ACTIVITY_TYPE_META[act.type];
                const photos = getActivityPhotos(act.id);
                const vols = getActivityVolunteers(act.id);
                const thumb = photos[0]?.dataUrl;
                return (
                  <Link
                    key={act.id}
                    to={`/social/activities/${act.id}`}
                    className="card-hover flex h-full flex-col rounded-[22px] border border-[#10231C]/8 bg-white/95 p-3.5 shadow-sm transition active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={act.name}
                          className="h-18 w-18 shrink-0 rounded-2xl object-cover"
                        />
                      ) : (
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                          <Sparkles className="h-7 w-7" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <span
                          className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-bold ${typeMeta.badgeBg} ${typeMeta.badgeText}`}
                        >
                          {typeMeta.label}
                        </span>
                        <h3 className="mt-1 line-clamp-2 text-[15px] font-bold text-[#10231C]">
                          {act.name}
                        </h3>
                        <p className="mt-1 flex items-center gap-1 text-[12px] text-[#5B7068]">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>{formatDateBnEn(act.date)}</span>
                          {act.place && (
                            <>
                              <span>·</span>
                              <span className="truncate">{act.place}</span>
                            </>
                          )}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[#10231C]/80">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Users className="h-3.5 w-3.5 text-rose-600" />
                            {toBanglaDigits(vols.length)} স্বেচ্ছাসেবক
                          </span>
                          {act.beneficiaryCount > 0 && (
                            <span className="tabular-nums">
                              · {toBanglaDigits(act.beneficiaryCount)} {act.beneficiaryLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sheets */}
      <DonorFormSheet
        open={donorSheetOpen}
        onClose={() => setDonorSheetOpen(false)}
        onSaved={(msg) => showToast('success', msg)}
      />
      <BloodNeedFormSheet
        open={bloodNeedSheetOpen}
        onClose={() => setBloodNeedSheetOpen(false)}
        onSaved={(msg) => showToast('success', msg)}
      />
      <AidCaseFormSheet
        open={aidSheetOpen}
        onClose={() => setAidSheetOpen(false)}
        onSaved={(msg, saved) => {
          showToast('success', msg);
          if (saved) navigate(`/social/aid/${saved.id}`);
        }}
      />
      <SocialActivityFormSheet
        open={activitySheetOpen}
        onClose={() => setActivitySheetOpen(false)}
        onSaved={(msg, saved) => {
          showToast('success', msg);
          if (saved) navigate(`/social/activities/${saved.id}`);
        }}
      />
    </div>
  );
}
