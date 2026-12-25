import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Droplets,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Plus,
  Search,
  Share2,
  Siren,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useMembers } from '../../context/MembersContext';
import { useSms } from '../../context/SmsContext';
import { useSocial } from '../../context/SocialContext';
import { getSaveErrorMessage } from '../../lib/errors';
import { formatDateBnEn } from '../../lib/finance';
import { toBanglaDigits } from '../../lib/format';
import { SmsRecipientGroup, SmsTemplateKey } from '../../types/sms';
import {
  BLOOD_NEED_URGENCY_META,
  buildDonorWhatsAppUrl,
  formatNeededTimeDisplay,
  getDonorEligibility,
  getSocialInitials,
  parseBloodNeedMeta,
  SOCIAL_BLOOD_GROUPS,
  type BloodDonorRecord,
  type BloodNeedRecord,
  type SocialBloodGroup,
} from '../../types/social';

interface SocialBloodTabProps {
  selectedGroup: '' | SocialBloodGroup;
  selectedUpazila: string;
  searchQuery: string;
  readyOnly: boolean;
  onUpdateParam: (key: string, value: string) => void;
  onResetFilters: () => void;
  onOpenNewDonor: () => void;
  onOpenBloodNeed: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function SocialBloodTab({
  selectedGroup,
  selectedUpazila,
  searchQuery,
  readyOnly,
  onUpdateParam,
  onResetFilters,
  onOpenNewDonor,
  onOpenBloodNeed,
  onToast,
}: SocialBloodTabProps) {
  const { photoMap } = useMembers();
  const { canSendDirect, canDraftOnly, applyQuickSend } = useSms();
  const {
    activeDonors,
    donations,
    activeBloodNeeds,
    eligibleDonorCount,
    canEditSocial,
    getDonorStats,
    fulfillBloodNeed,
  } = useSocial();

  const [fulfillingId, setFulfillingId] = useState<string | null>(null);

  const enrichedDonors = useMemo(() => {
    return activeDonors.map((donor) => {
      const stats = getDonorStats(donor);
      const eligibility = getDonorEligibility(stats.lastDonationDate);
      const readyNow = donor.willingToDonate && eligibility.eligible;
      return { donor, stats, eligibility, readyNow };
    });
  }, [activeDonors, getDonorStats]);

  const groupMeta = useMemo(() => {
    const counts: Record<string, { total: number; ready: number }> = {};
    for (const bg of SOCIAL_BLOOD_GROUPS) {
      counts[bg] = { total: 0, ready: 0 };
    }
    for (const item of enrichedDonors) {
      const slot = counts[item.donor.bloodGroup];
      if (!slot) continue;
      slot.total += 1;
      if (item.readyNow) slot.ready += 1;
    }
    return counts;
  }, [enrichedDonors]);

  const upazilaOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of activeDonors) {
      const loc = (d.upazila || '').trim();
      if (loc) set.add(loc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [activeDonors]);

  const filteredDonors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedDonors
      .filter(({ donor, readyNow }) => {
        if (selectedGroup && donor.bloodGroup !== selectedGroup) return false;
        if (selectedUpazila && (donor.upazila || '').trim() !== selectedUpazila) return false;
        if (readyOnly && !readyNow) return false;
        if (q) {
          const hay = `${donor.name} ${donor.area} ${donor.upazila || ''} ${donor.mobile} ${donor.bloodGroup}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.readyNow !== b.readyNow) return a.readyNow ? -1 : 1;
        return a.donor.name.localeCompare(b.donor.name, 'bn');
      });
  }, [enrichedDonors, selectedGroup, selectedUpazila, readyOnly, searchQuery]);

  const handleFulfillNeed = async (need: BloodNeedRecord) => {
    setFulfillingId(need.id);
    try {
      await fulfillBloodNeed(need);
      onToast('success', 'জরুরি রক্তের আবেদন ‘পাওয়া গেছে’ হিসেবে সম্পন্ন হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setFulfillingId(null);
    }
  };

  const handleBroadcastNeedSms = (need: BloodNeedRecord) => {
    const matchCount = activeDonors.filter(
      (d) =>
        d.bloodGroup === need.bloodGroup &&
        d.willingToDonate &&
        getDonorEligibility(getDonorStats(d).lastDonationDate).eligible,
    ).length;

    const timeLabel = formatNeededTimeDisplay(need.neededTime);
    applyQuickSend({
      templateKey: SmsTemplateKey.URGENT,
      group: SmsRecipientGroup.BLOOD_DONORS,
      bloodGroup: need.bloodGroup,
      message: `জরুরি রক্ত দরকার: ${need.bloodGroup} (${toBanglaDigits(need.bags)} ব্যাগ), ${need.hospital}। সময়: ${formatDateBnEn(need.neededDate)}${timeLabel ? ` ${timeLabel}` : ''}। যোগাযোগ: ${toBanglaDigits(need.contactPhone)}।`,
      contextLabel:
        matchCount > 0
          ? `${need.bloodGroup} গ্রুপের ${toBanglaDigits(matchCount)} জন প্রস্তুত রক্তদাতা মিলেছে।`
          : undefined,
    });
  };

  const shareNeedOnWhatsApp = (need: BloodNeedRecord) => {
    const meta = parseBloodNeedMeta(need.details);
    const timeLabel = formatNeededTimeDisplay(need.neededTime);
    const text = [
      `*জরুরি রক্তের প্রয়োজন (${BLOOD_NEED_URGENCY_META[meta.urgency].label})*`,
      meta.patientName ? `রোগী: ${meta.patientName}` : '',
      `রক্তের গ্রুপ: *${need.bloodGroup}* (${toBanglaDigits(need.bags)} ব্যাগ)`,
      `স্থান: ${need.hospital}`,
      `সময়: ${formatDateBnEn(need.neededDate)}${timeLabel ? ` · ${timeLabel}` : ''}`,
      `যোগাযোগ: ${need.contactPhone}`,
      meta.note ? `নোট: ${meta.note}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const hasFilters = Boolean(selectedGroup || selectedUpazila || searchQuery.trim() || readyOnly);

  return (
    <div className="space-y-4">
      {/* Per-tab Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[#10231C]/8 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#065F46] text-white">
            <Droplets className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-[#10231C] sm:text-xl">
              রক্তদাতা ও জরুরি যোগাযোগ
            </h1>
            <p className="truncate text-[12px] text-[#5B7068]">
              গ্রুপ ও উপজেলা অনুযায়ী রক্তদাতা তালিকা এবং জরুরি রক্তের সমন্বয়
            </p>
          </div>
        </div>
        {canEditSocial && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenBloodNeed}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[13px] font-bold text-rose-800 hover:bg-rose-100"
            >
              <Siren className="h-4 w-4" />
              <span>জরুরি রক্ত</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewDonor}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-[13px] font-bold text-white shadow-sm hover:bg-[#047857]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন রক্তদাতা</span>
            </button>
          </div>
        )}
      </header>

      {/* Emergency Blood Alert Banner — ONLY rendered when activeBloodNeeds > 0 */}
      {activeBloodNeeds.length > 0 && (
        <section
          aria-label="জরুরি রক্তের ডাক"
          className="space-y-2.5 rounded-[22px] border border-rose-200 bg-rose-50/90 p-3.5 shadow-sm sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white">
                <AlertCircle className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-bold leading-tight">
                  জরুরি রক্ত প্রয়োজন ({toBanglaDigits(activeBloodNeeds.length)}টি সক্রিয় ডাক)
                </h2>
                <p className="text-[11px] text-rose-800/80">
                  মিল থাকা রক্তদাতাদের সরাসরি কল বা WhatsApp-এ জানান
                </p>
              </div>
            </div>
            {canEditSocial && (
              <button
                type="button"
                onClick={onOpenBloodNeed}
                className="flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-300 bg-white px-3 text-[12px] font-bold text-rose-800 hover:bg-rose-100/50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন ডাক</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {activeBloodNeeds.map((need) => {
              const meta = parseBloodNeedMeta(need.details);
              const urg = BLOOD_NEED_URGENCY_META[meta.urgency];
              const timeLabel = formatNeededTimeDisplay(need.neededTime);
              const matchingReadyCount = enrichedDonors.filter(
                (item) => item.donor.bloodGroup === need.bloodGroup && item.readyNow,
              ).length;

              return (
                <div
                  key={need.id}
                  className="rounded-2xl border border-rose-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-[15px] font-extrabold text-white">
                        {need.bloodGroup}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[14px] font-bold text-[#10231C]">
                            {toBanglaDigits(need.bags)} ব্যাগ
                            {meta.patientName ? ` · ${meta.patientName}` : ''}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${urg.badgeBg} ${urg.badgeText}`}
                          >
                            {urg.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[#47635A]">{need.hospital}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onUpdateParam('group', need.bloodGroup)}
                      className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#065F46] hover:bg-emerald-100 tabular-nums"
                    >
                      প্রস্তুত {toBanglaDigits(matchingReadyCount)} জন
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#5B7068]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-rose-600" />
                      {formatDateBnEn(need.neededDate)}
                      {timeLabel ? ` · ${timeLabel}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone className="h-3.5 w-3.5 text-[#059669]" />
                      {toBanglaDigits(need.contactPhone)}
                    </span>
                  </div>

                  {meta.note && (
                    <p className="mt-2 text-[12px] text-[#47635A]">{meta.note}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <a
                      href={`tel:${need.contactPhone}`}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-[12px] font-bold text-white"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>কল</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => shareNeedOnWhatsApp(need)}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[12px] font-bold text-[#065F46]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>WhatsApp শেয়ার</span>
                    </button>
                    {(canSendDirect || canDraftOnly) && (
                      <button
                        type="button"
                        onClick={() => handleBroadcastNeedSms(need)}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[12px] font-bold text-[#10231C]"
                      >
                        <MessageSquareText className="h-3.5 w-3.5 text-[#059669]" />
                        <span>SMS</span>
                      </button>
                    )}
                    {canEditSocial && (
                      <button
                        type="button"
                        disabled={fulfillingId === need.id}
                        onClick={() => handleFulfillNeed(need)}
                        className="ml-auto flex min-h-[38px] items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 text-[12px] font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{fulfillingId === need.id ? '...' : 'পাওয়া গেছে'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Per-tab Clickable Stats */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={onResetFilters}
          className={`rounded-2xl border p-3 text-left transition ${
            !hasFilters
              ? 'border-[#065F46] bg-emerald-50/75 shadow-sm'
              : 'border-[#10231C]/10 bg-white hover:border-[#059669]/40'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#5B7068]">মোট রক্তদাতা</p>
          <p className="mt-1 text-xl font-extrabold text-[#10231C] tabular-nums">
            {toBanglaDigits(activeDonors.length)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onUpdateParam('ready', readyOnly ? '' : '1')}
          className={`rounded-2xl border p-3 text-left transition ${
            readyOnly
              ? 'border-[#065F46] bg-[#065F46] text-white shadow-sm'
              : 'border-[#10231C]/10 bg-white hover:border-[#059669]/40'
          }`}
        >
          <p className={`text-[11px] font-semibold ${readyOnly ? 'text-emerald-100' : 'text-[#5B7068]'}`}>
            এখন দিতে পারবেন
          </p>
          <p className={`mt-1 text-xl font-extrabold tabular-nums ${readyOnly ? 'text-white' : 'text-[#059669]'}`}>
            {toBanglaDigits(eligibleDonorCount)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onUpdateParam('ready', '')}
          className="rounded-2xl border border-[#10231C]/10 bg-white p-3 text-left transition hover:border-[#059669]/40"
        >
          <p className="text-[11px] font-semibold text-[#5B7068]">মোট রক্তদান</p>
          <p className="mt-1 text-xl font-extrabold text-[#10231C] tabular-nums">
            {toBanglaDigits(donations.length)}
          </p>
        </button>

        {canEditSocial ? (
          <button
            type="button"
            onClick={onOpenBloodNeed}
            className={`rounded-2xl border p-3 text-left transition ${
              activeBloodNeeds.length > 0
                ? 'border-rose-200 bg-rose-50/70 hover:bg-rose-100/70'
                : 'border-[#10231C]/10 bg-white hover:border-emerald-300'
            }`}
          >
            <p
              className={`text-[11px] font-semibold ${
                activeBloodNeeds.length > 0 ? 'text-rose-800' : 'text-[#5B7068]'
              }`}
            >
              জরুরি প্রয়োজন
            </p>
            <div className="mt-1 flex items-center justify-between gap-1">
              <span
                className={`text-xl font-extrabold tabular-nums ${
                  activeBloodNeeds.length > 0 ? 'text-rose-700' : 'text-[#10231C]'
                }`}
              >
                {toBanglaDigits(activeBloodNeeds.length)}
              </span>
              <span className="text-[11px] font-bold text-[#065F46]">ডাক দিন →</span>
            </div>
          </button>
        ) : (
          <div
            className={`rounded-2xl border p-3 text-left ${
              activeBloodNeeds.length > 0
                ? 'border-rose-200 bg-rose-50/70'
                : 'border-[#10231C]/10 bg-white'
            }`}
          >
            <p
              className={`text-[11px] font-semibold ${
                activeBloodNeeds.length > 0 ? 'text-rose-800' : 'text-[#5B7068]'
              }`}
            >
              জরুরি প্রয়োজন
            </p>
            <p
              className={`mt-1 text-xl font-extrabold tabular-nums ${
                activeBloodNeeds.length > 0 ? 'text-rose-700' : 'text-[#10231C]'
              }`}
            >
              {toBanglaDigits(activeBloodNeeds.length)}
            </p>
          </div>
        )}
      </div>

      {/* Group Chips with Counts & Live Ready Dot (NEVER Red when Selected) */}
      <div className="space-y-2.5 rounded-[22px] border border-[#10231C]/8 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-bold text-[#10231C]">গ্রুপ অনুযায়ী রক্তদাতা</span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#5B7068]">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>সবুজ বিন্দু = এখন প্রস্তুত দাতা আছেন</span>
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateParam('group', '')}
            className={`min-h-[38px] rounded-xl border px-3 text-[12px] font-bold transition tabular-nums ${
              !selectedGroup
                ? 'border-[#065F46] bg-[#065F46] text-white shadow-sm'
                : 'border-[#10231C]/12 bg-[#F8FAF9] text-[#10231C] hover:border-[#059669]/40'
            }`}
          >
            সব ({toBanglaDigits(activeDonors.length)})
          </button>

          {SOCIAL_BLOOD_GROUPS.map((bg) => {
            const active = selectedGroup === bg;
            const info = groupMeta[bg] || { total: 0, ready: 0 };
            return (
              <button
                key={bg}
                type="button"
                title={
                  info.ready > 0
                    ? `${bg}: মোট ${toBanglaDigits(info.total)} জন, ${toBanglaDigits(info.ready)} জন প্রস্তুত`
                    : `${bg}: মোট ${toBanglaDigits(info.total)} জন`
                }
                onClick={() => onUpdateParam('group', active ? '' : bg)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[12px] font-bold transition tabular-nums ${
                  active
                    ? 'border-[#065F46] bg-[#065F46] text-white shadow-sm'
                    : 'border-[#10231C]/12 bg-white text-[#10231C] hover:border-[#059669]/40'
                }`}
              >
                {info.ready > 0 && (
                  <span
                    className={`h-2 w-2 rounded-full ${active ? 'bg-emerald-300' : 'bg-emerald-500'}`}
                    aria-hidden="true"
                  />
                )}
                <span>{bg}</span>
                <span className={active ? 'text-emerald-100' : 'text-[#5B7068]'}>
                  ({toBanglaDigits(info.total)})
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Upazila + Ready Toggle */}
        <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B7068]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onUpdateParam('q', e.target.value)}
              placeholder="নাম, এলাকা বা নম্বর খুঁজুন..."
              className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] pl-9 pr-8 text-[13px] text-[#10231C] placeholder:text-[#5B7068]/70 focus:border-[#059669] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onUpdateParam('q', '')}
                aria-label="খোঁজা মুছুন"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5B7068]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="sm:col-span-4">
            <select
              value={selectedUpazila}
              onChange={(e) => onUpdateParam('upazila', e.target.value)}
              aria-label="উপজেলা ফিল্টার"
              className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-[13px] font-medium text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none"
            >
              <option value="">সব উপজেলা ({toBanglaDigits(upazilaOptions.length)})</option>
              {upazilaOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={() => onUpdateParam('ready', readyOnly ? '' : '1')}
              className={`flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-[13px] font-bold transition ${
                readyOnly
                  ? 'border-[#065F46] bg-[#065F46] text-white'
                  : 'border-[#10231C]/12 bg-[#F8FAF9] text-[#10231C] hover:border-[#059669]/40'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>প্রস্তুত দাতা</span>
            </button>
          </div>
        </div>
      </div>

      {/* Donor List */}
      {filteredDonors.length === 0 ? (
        <div className="rounded-[22px] border border-[#10231C]/10 bg-white px-5 py-9 text-center shadow-sm">
          <Droplets className="mx-auto h-9 w-9 text-[#059669]" />
          <p className="mt-2.5 text-[15px] font-bold text-[#10231C]">
            {hasFilters ? 'এই ফিল্টারে কোনো রক্তদাতা পাওয়া যায়নি' : 'এখনও কোনো রক্তদাতা যুক্ত করা হয়নি'}
          </p>
          <p className="mt-1 text-[13px] text-[#5B7068]">
            {hasFilters
              ? 'অন্য রক্তের গ্রুপ বা ফিল্টার পরিবর্তন করে দেখুন।'
              : 'সদস্য ও বাইরের স্বেচ্ছাসেবী রক্তদাতাদের তালিকা তৈরি করুন।'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex min-h-[42px] items-center rounded-xl border border-[#10231C]/15 bg-[#F8FAF9] px-4 text-[13px] font-bold text-[#10231C]"
            >
              সব ফিল্টার মুছুন
            </button>
          ) : (
            canEditSocial && (
              <button
                type="button"
                onClick={onOpenNewDonor}
                className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-[13px] font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>রক্তদাতা যুক্ত করুন</span>
              </button>
            )
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {filteredDonors.map(({ donor, stats, eligibility, readyNow }) => {
            const memberPhoto = donor.memberId ? photoMap[donor.memberId] : '';
            const waText = `আসসালামু আলাইকুম ${donor.name}, রক্তদানের প্রয়োজনে ক্লাবের পক্ষ থেকে যোগাযোগ করছি।`;
            return (
              <DonorCard
                key={donor.id}
                donor={donor}
                memberPhoto={memberPhoto}
                donationCount={stats.count}
                lastDonationDate={stats.lastDonationDate}
                eligibilityLabel={eligibility.shortLabel}
                eligible={eligibility.eligible}
                readyNow={readyNow}
                waUrl={buildDonorWhatsAppUrl(donor.mobile, waText)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function DonorCard({
  donor,
  memberPhoto,
  donationCount,
  lastDonationDate,
  eligibilityLabel,
  eligible,
  readyNow,
  waUrl,
}: {
  donor: BloodDonorRecord;
  memberPhoto?: string;
  donationCount: number;
  lastDonationDate: string;
  eligibilityLabel: string;
  eligible: boolean;
  readyNow: boolean;
  waUrl: string;
}) {
  return (
    <div className="flex flex-col justify-between rounded-[22px] border border-[#10231C]/10 bg-white p-3.5 shadow-sm transition hover:border-[#059669]/35">
      <div className="flex items-start gap-3">
        <Link to={`/social/donors/${donor.id}`} className="relative shrink-0">
          {memberPhoto ? (
            <img
              src={memberPhoto}
              alt={donor.name}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-2xl border border-[#10231C]/10 object-cover"
            />
          ) : (
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[15px] font-bold text-[#065F46]">
              {getSocialInitials(donor.name)}
            </span>
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              to={`/social/donors/${donor.id}`}
              className="truncate text-[15px] font-bold text-[#10231C] hover:text-[#059669]"
            >
              {donor.name}
            </Link>
            <span className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[13px] font-extrabold text-[#065F46] tabular-nums">
              {donor.bloodGroup}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#5B7068]">
            {(donor.area || donor.upazila) && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                <span>{[donor.area, donor.upazila].filter(Boolean).join(', ')}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Users className="h-3 w-3" />
              <span>{donor.isMember ? 'সদস্য' : 'বাইরের দাতা'}</span>
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
            {!donor.willingToDonate ? (
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                সাময়িক বিরতিতে
              </span>
            ) : readyNow ? (
              <span className="rounded-lg bg-emerald-100 px-2 py-0.5 font-bold text-emerald-900">
                {eligibilityLabel}
              </span>
            ) : (
              <span className="rounded-lg bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                {eligibilityLabel}
              </span>
            )}
            {lastDonationDate && (
              <span className="text-[#5B7068]">
                শেষ: {formatDateBnEn(lastDonationDate)}
              </span>
            )}
            {!lastDonationDate && eligible && (
              <span className="text-[#5B7068]">পূর্বের রেকর্ড নেই</span>
            )}
            {donationCount > 0 && (
              <span className="font-semibold text-[#10231C] tabular-nums">
                · {toBanglaDigits(donationCount)} বার
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-[#10231C]/8 pt-2.5">
        <a
          href={`tel:${donor.mobile}`}
          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-[13px] font-bold text-white hover:bg-[#047857]"
        >
          <Phone className="h-3.5 w-3.5" />
          <span>কল</span>
        </a>
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[13px] font-bold text-[#065F46] hover:bg-emerald-100"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>WhatsApp</span>
        </a>
        <Link
          to={`/social/donors/${donor.id}`}
          className="flex min-h-[40px] items-center justify-center rounded-xl border border-[#10231C]/12 px-3 text-[12px] font-semibold text-[#47635A] hover:bg-[#F8FAF9]"
        >
          বিস্তারিত
        </Link>
      </div>
    </div>
  );
}
