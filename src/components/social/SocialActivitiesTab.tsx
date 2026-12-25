import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  HeartHandshake,
  MapPin,
  Plus,
  Share2,
  Snowflake,
  Sparkles,
  Trees,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { getSaveErrorMessage } from '../../lib/errors';
import { formatDateBnEn, formatMoney } from '../../lib/finance';
import { toBanglaDigits } from '../../lib/format';
import {
  buildYearlySocialSummaryFacebook,
  buildYearlySocialSummaryWhatsApp,
  formatNeededTimeDisplay,
  parseSocialActivityMeta,
  SOCIAL_ACTIVITY_STATUS_META,
  SOCIAL_ACTIVITY_TYPE_LIST,
  SOCIAL_ACTIVITY_TYPE_META,
  SocialActivityType,
} from '../../types/social';

export interface ActivityTemplatePreset {
  id: string;
  label: string;
  title: string;
  type: SocialActivityType;
  details: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

const ACTIVITY_TEMPLATES: ActivityTemplatePreset[] = [
  {
    id: 'tree',
    label: 'বৃক্ষরোপণ',
    title: 'বৃক্ষরোপণ ও সবুজায়ন কর্মসূচি',
    type: SocialActivityType.TREE_PLANTING,
    details: 'রাস্তার দুপাশে ও শিক্ষাপ্রতিষ্ঠান প্রাঙ্গণে ফলদ ও বনজ চারা রোপণ ও পরিচর্যা।',
    accentBg: 'bg-emerald-50/90',
    accentBorder: 'border-emerald-200',
    accentText: 'text-emerald-900',
  },
  {
    id: 'winter',
    label: 'শীতবস্ত্র বিতরণ',
    title: 'অসহায়দের মাঝে শীতবস্ত্র বিতরণ',
    type: SocialActivityType.WINTER_CLOTHES,
    details: 'শীতার্ত ও দুস্থ পরিবারের মাঝে কম্বল এবং গরম কাপড় বিতরণ কর্মসূচি।',
    accentBg: 'bg-sky-50/90',
    accentBorder: 'border-sky-200',
    accentText: 'text-sky-900',
  },
  {
    id: 'eid',
    label: 'ঈদ উপহার ও খাদ্য',
    title: 'ঈদ উপহার ও খাদ্য সামগ্রী বিতরণ',
    type: SocialActivityType.EID_GOODS,
    details: 'সুবিধাবঞ্চিত পরিবারগুলোর মাঝে ঈদের নিত্যপ্রয়োজনীয় খাদ্য ও উপহার সামগ্রী পৌঁছে দেওয়া।',
    accentBg: 'bg-amber-50/90',
    accentBorder: 'border-amber-200',
    accentText: 'text-amber-900',
  },
  {
    id: 'clean',
    label: 'পরিচ্ছন্নতা অভিযান',
    title: 'এলাকা পরিষ্কার-পরিচ্ছন্নতা অভিযান',
    type: SocialActivityType.CLEANING,
    details: 'পাড়া-মহল্লা, বাজার ও শিক্ষাপ্রতিষ্ঠান এলাকায় স্বেচ্ছাসেবী পরিচ্ছন্নতা ও সচেতনতা কার্যক্রম।',
    accentBg: 'bg-teal-50/90',
    accentBorder: 'border-teal-200',
    accentText: 'text-teal-900',
  },
  {
    id: 'inst',
    label: 'প্রতিষ্ঠানে সহায়তা',
    title: 'মসজিদ/বিদ্যালয় উন্নয়ন সহায়তা',
    type: SocialActivityType.INSTITUTION_DONATION,
    details: 'স্থানীয় ধর্মীয় বা শিক্ষাপ্রতিষ্ঠানে প্রয়োজনীয় সামগ্রী ও স্বেচ্ছাশ্রম সহায়তা।',
    accentBg: 'bg-indigo-50/90',
    accentBorder: 'border-indigo-200',
    accentText: 'text-indigo-900',
  },
];

interface SocialActivitiesTabProps {
  typeFilter: string;
  onUpdateParam: (key: string, value: string) => void;
  onOpenNewActivity: (template?: ActivityTemplatePreset) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

type ActivityStageFilter = 'all' | 'upcoming' | 'completed';

const ACTIVITY_TYPE_ICON: Record<SocialActivityType, typeof Trees> = {
  [SocialActivityType.TREE_PLANTING]: Trees,
  [SocialActivityType.CLEANING]: Sparkles,
  [SocialActivityType.WINTER_CLOTHES]: Snowflake,
  [SocialActivityType.EID_GOODS]: Gift,
  [SocialActivityType.INSTITUTION_DONATION]: Building2,
  [SocialActivityType.LOCAL_PROBLEM]: MapPin,
  [SocialActivityType.OTHER]: HeartHandshake,
};

export function SocialActivitiesTab({
  typeFilter,
  onUpdateParam,
  onOpenNewActivity,
  onToast,
}: SocialActivitiesTabProps) {
  const { firebaseUser, clubProfile } = useAuth();
  const {
    activities,
    yearlySummary,
    canEditSocial,
    getActivityVolunteers,
    getActivityPhotos,
    joinActivityAsVolunteer,
    leaveActivityAsVolunteer,
  } = useSocial();

  const [stageFilter, setStageFilter] = useState<ActivityStageFilter>('all');
  const [busyVolId, setBusyVolId] = useState<string | null>(null);
  const [copiedPlatform, setCopiedPlatform] = useState<'wa' | 'fb' | null>(null);

  const enrichedActivities = useMemo(() => {
    return activities.map((act) => ({
      act,
      meta: parseSocialActivityMeta(act),
    }));
  }, [activities]);

  const stats = useMemo(() => {
    let upcoming = 0;
    let completed = 0;
    let totalBeneficiaries = 0;
    for (const item of enrichedActivities) {
      if (item.meta.status === 'completed') completed += 1;
      else upcoming += 1;
      totalBeneficiaries += item.act.beneficiaryCount || 0;
    }
    return { upcoming, completed, totalBeneficiaries, total: enrichedActivities.length };
  }, [enrichedActivities]);

  const filtered = useMemo(() => {
    return enrichedActivities.filter(({ act, meta }) => {
      if (typeFilter && act.type !== typeFilter) return false;
      if (stageFilter === 'upcoming' && meta.status === 'completed') return false;
      if (stageFilter === 'completed' && meta.status !== 'completed') return false;
      return true;
    });
  }, [enrichedActivities, typeFilter, stageFilter]);

  const handleToggleVolunteer = async (activityId: string, joined: boolean) => {
    setBusyVolId(activityId);
    try {
      if (joined) {
        await leaveActivityAsVolunteer(activityId);
        onToast('success', 'স্বেচ্ছাসেবক তালিকা থেকে নাম সরানো হয়েছে।');
      } else {
        await joinActivityAsVolunteer(activityId);
        onToast('success', 'স্বেচ্ছাসেবক হিসেবে আপনার নাম যুক্ত হয়েছে।');
      }
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusyVolId(null);
    }
  };

  const copyShareSummary = async (platform: 'wa' | 'fb') => {
    const clubBn = clubProfile?.nameBn || 'বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব';
    const text =
      platform === 'wa'
        ? buildYearlySocialSummaryWhatsApp(yearlySummary, clubBn)
        : buildYearlySocialSummaryFacebook(yearlySummary, clubBn);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPlatform(platform);
      onToast(
        'success',
        platform === 'wa'
          ? 'WhatsApp-এর জন্য প্রতিবেদন কপি হয়েছে।'
          : 'Facebook-এর জন্য প্রতিবেদন কপি হয়েছে।',
      );
      window.setTimeout(() => setCopiedPlatform(null), 2000);
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  return (
    <div className="space-y-4">
      {/* Per-tab Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[#10231C]/8 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white">
            <Trees className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-[#10231C] sm:text-xl">
              সামাজিক কার্যক্রম ও স্বেচ্ছাসেবা
            </h1>
            <p className="truncate text-[12px] text-[#5B7068]">
              বৃক্ষরোপণ, শীতবস্ত্র বিতরণ, পরিচ্ছন্নতা অভিযান ও স্বেচ্ছাসেবক দল সমন্বয়
            </p>
          </div>
        </div>
        {canEditSocial && (
          <button
            type="button"
            onClick={() => onOpenNewActivity()}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-[13px] font-bold text-white shadow-sm hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন কার্যক্রম</span>
          </button>
        )}
      </header>

      {/* Colorful Activity Templates on TOP */}
      {canEditSocial && (
        <section className="rounded-[22px] border border-[#10231C]/8 bg-white p-3.5 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-bold text-[#10231C]">
                এক-ক্লিকে কার্যক্রম টেমপ্লেট
              </h2>
              <p className="text-[11px] text-[#5B7068]">
                দ্রুত কর্মসূচি চালু করুন — স্বেচ্ছাসেবক যোগদান ও ছবি গ্যালারি স্বয়ংক্রিয়ভাবে যুক্ত হবে
              </p>
            </div>
            <Link
              to="/volunteers"
              className="shrink-0 text-[11px] font-bold text-teal-800 hover:underline"
            >
              স্বেচ্ছাসেবী রোস্টার →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {ACTIVITY_TEMPLATES.map((tpl) => {
              const Icon = ACTIVITY_TYPE_ICON[tpl.type] || Trees;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onOpenNewActivity(tpl)}
                  className={`flex flex-col items-start justify-between rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-sm ${tpl.accentBg} ${tpl.accentBorder} ${tpl.accentText}`}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/85 shadow-xs">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="mt-2">
                    <p className="text-[13px] font-bold leading-snug">{tpl.label}</p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] opacity-80">
                      {SOCIAL_ACTIVITY_TYPE_META[tpl.type].label}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Per-tab Clickable Stats (Teal Accent) */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setStageFilter('upcoming')}
          className={`rounded-2xl border p-3 text-left transition ${
            stageFilter === 'upcoming'
              ? 'border-teal-700 bg-teal-50 shadow-sm'
              : 'border-[#10231C]/10 bg-white hover:border-teal-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#5B7068]">আসন্ন কার্যক্রম</p>
          <p className="mt-1 text-xl font-extrabold text-teal-800 tabular-nums">
            {toBanglaDigits(stats.upcoming)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStageFilter('completed')}
          className={`rounded-2xl border p-3 text-left transition ${
            stageFilter === 'completed'
              ? 'border-teal-700 bg-teal-50 shadow-sm'
              : 'border-[#10231C]/10 bg-white hover:border-teal-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#5B7068]">সম্পন্ন কার্যক্রম</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
            {toBanglaDigits(stats.completed)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStageFilter('all')}
          className={`rounded-2xl border p-3 text-left transition ${
            stageFilter === 'all'
              ? 'border-teal-700 bg-teal-50 shadow-sm'
              : 'border-[#10231C]/10 bg-white hover:border-teal-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#5B7068]">মোট উপকারভোগী</p>
          <p className="mt-1 text-xl font-extrabold text-[#10231C] tabular-nums">
            {toBanglaDigits(stats.totalBeneficiaries)}
          </p>
        </button>
      </div>

      {/* Upcoming vs Completed Split + Type Filter */}
      <div className="flex flex-col gap-2.5 rounded-[22px] border border-[#10231C]/8 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          {(
            [
              { key: 'all', label: 'সব', count: stats.total },
              { key: 'upcoming', label: 'আসন্ন', count: stats.upcoming },
              { key: 'completed', label: 'সম্পন্ন', count: stats.completed },
            ] as const
          ).map((item) => {
            const active = stageFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setStageFilter(item.key)}
                className={`shrink-0 rounded-xl border px-3.5 py-2 text-[12px] font-bold transition tabular-nums ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                    : 'border-[#10231C]/12 bg-[#F8FAF9] text-[#10231C] hover:border-teal-300'
                }`}
              >
                {item.label} ({toBanglaDigits(item.count)})
              </button>
            );
          })}
        </div>

        <select
          value={typeFilter}
          onChange={(e) => onUpdateParam('type', e.target.value)}
          aria-label="কার্যক্রমের ধরন"
          className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-[13px] font-medium text-[#10231C] focus:border-teal-700 focus:bg-white focus:outline-none sm:w-56"
        >
          <option value="">সব ধরনের কার্যক্রম</option>
          {SOCIAL_ACTIVITY_TYPE_LIST.map((t) => (
            <option key={t} value={t}>
              {SOCIAL_ACTIVITY_TYPE_META[t].label}
            </option>
          ))}
        </select>
      </div>

      {/* Activity Cover Photo Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-[22px] border border-[#10231C]/10 bg-white px-5 py-9 text-center shadow-sm">
          <Trees className="mx-auto h-9 w-9 text-teal-700" />
          <p className="mt-2.5 text-[15px] font-bold text-[#10231C]">
            এই তালিকায় এখনও কোনো কার্যক্রম নেই
          </p>
          <p className="mt-1 text-[13px] text-[#5B7068]">
            বৃক্ষরোপণ, শীতবস্ত্র বিতরণ বা এলাকার সামাজিক কর্মসূচি যুক্ত করুন।
          </p>
          {stageFilter !== 'all' || typeFilter ? (
            <button
              type="button"
              onClick={() => {
                setStageFilter('all');
                onUpdateParam('type', '');
              }}
              className="mt-4 inline-flex min-h-[42px] items-center rounded-xl border border-[#10231C]/15 bg-[#F8FAF9] px-4 text-[13px] font-bold text-[#10231C]"
            >
              সব কার্যক্রম দেখুন
            </button>
          ) : canEditSocial ? (
            <button
              type="button"
              onClick={() => onOpenNewActivity()}
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-[13px] font-bold text-white shadow-sm hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              <span>প্রথম কার্যক্রম যোগ করুন</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ act, meta }) => {
            const typeMeta = SOCIAL_ACTIVITY_TYPE_META[act.type];
            const statusMeta = SOCIAL_ACTIVITY_STATUS_META[meta.status];
            const photos = getActivityPhotos(act.id);
            const vols = getActivityVolunteers(act.id);
            const cover = photos[0]?.dataUrl;
            const Icon = ACTIVITY_TYPE_ICON[act.type] || HeartHandshake;
            const joined = Boolean(
              firebaseUser && vols.some((v) => v.uid === firebaseUser.uid),
            );
            const timeText = formatNeededTimeDisplay(meta.time);

            return (
              <div
                key={act.id}
                className="flex flex-col justify-between overflow-hidden rounded-[22px] border border-[#10231C]/10 bg-white shadow-sm transition hover:border-teal-300"
              >
                <Link to={`/social/activities/${act.id}`} className="relative block">
                  {cover ? (
                    <img
                      src={cover}
                      alt={act.name}
                      className="h-40 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-32 w-full items-center justify-center bg-gradient-to-br from-teal-50 via-emerald-50 to-sky-50 text-teal-700">
                      <Icon className="h-11 w-11 opacity-85" />
                    </div>
                  )}
                  <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-lg px-2.5 py-0.5 text-[11px] font-bold shadow-xs ${typeMeta.badgeBg} ${typeMeta.badgeText}`}
                    >
                      {typeMeta.label}
                    </span>
                    <span
                      className={`rounded-lg px-2.5 py-0.5 text-[11px] font-bold shadow-xs ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                </Link>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <Link
                      to={`/social/activities/${act.id}`}
                      className="line-clamp-2 text-[16px] font-bold leading-snug text-[#10231C] hover:text-teal-800"
                    >
                      {act.name}
                    </Link>

                    <div className="mt-2 space-y-1 text-[12px] text-[#5B7068]">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                        <span>{formatDateBnEn(act.date)}</span>
                        {timeText && (
                          <span className="inline-flex items-center gap-1">
                            · <Clock className="h-3 w-3" /> {timeText}
                          </span>
                        )}
                      </p>
                      {act.place && (
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                          <span className="truncate">{act.place}</span>
                        </p>
                      )}
                      {meta.responsibleName && (
                        <p className="flex items-center gap-1.5 truncate">
                          <UserCheck className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                          <span className="truncate">দায়িত্বপ্রাপ্ত: {meta.responsibleName}</span>
                        </p>
                      )}
                    </div>

                    {meta.details && (
                      <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-[#47635A]">
                        {meta.details}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] font-semibold text-[#10231C] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-teal-700" />
                        {toBanglaDigits(vols.length)} স্বেচ্ছাসেবক
                      </span>
                      {act.beneficiaryCount > 0 && (
                        <span className="text-[#47635A]">
                          · উপকারভোগী: {toBanglaDigits(act.beneficiaryCount)} {act.beneficiaryLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 border-t border-[#10231C]/8 pt-3">
                    <button
                      type="button"
                      disabled={busyVolId === act.id}
                      onClick={() => handleToggleVolunteer(act.id, joined)}
                      className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-[12px] font-bold transition disabled:opacity-60 ${
                        joined
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{joined ? 'স্বেচ্ছাসেবক হিসেবে যুক্ত' : 'আমি থাকছি'}</span>
                    </button>

                    <Link
                      to={`/social/activities/${act.id}`}
                      className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#10231C]/12 px-3 text-[12px] font-semibold text-[#47635A] hover:bg-[#F8FAF9]"
                    >
                      <span>বিস্তারিত</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Shareable Impact Strip */}
      <section className="rounded-[22px] border border-teal-200 bg-gradient-to-br from-teal-50/80 via-white to-emerald-50/70 p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[12px] font-bold text-teal-900">
              <Share2 className="h-4 w-4 text-teal-700" />
              <span>বার্ষিক সামাজিক প্রভাব রিপোর্ট ({toBanglaDigits(yearlySummary.year)})</span>
            </p>
            <p className="mt-1 text-[13px] text-[#47635A] tabular-nums">
              {toBanglaDigits(yearlySummary.totalActivities)}টি কার্যক্রম ·{' '}
              {toBanglaDigits(yearlySummary.totalDonations)} বার রক্তদান ·{' '}
              {toBanglaDigits(yearlySummary.completedAidCases)}টি সম্পন্ন সাহায্য ·{' '}
              সংগ্রহ {formatMoney(yearlySummary.totalDonationCollected)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyShareSummary('wa')}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-[12px] font-bold text-white hover:bg-teal-800"
            >
              {copiedPlatform === 'wa' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>WhatsApp-এর জন্য কপি</span>
            </button>
            <button
              type="button"
              onClick={() => copyShareSummary('fb')}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3.5 text-[12px] font-bold text-teal-900 hover:bg-teal-50"
            >
              {copiedPlatform === 'fb' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>Facebook-এর জন্য কপি</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
