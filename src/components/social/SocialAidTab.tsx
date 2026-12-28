import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  CloudRain,
  Gift,
  GraduationCap,
  HandCoins,
  HandHeart,
  Lock,
  Plus,
  Search,
  Snowflake,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoleView } from '../../context/RoleViewContext';
import { useSocial } from '../../context/SocialContext';
import { formatMoney } from '../../lib/finance';
import { formatPercentBn, toBanglaDigits } from '../../lib/format';
import { ClubRole } from '../../types/club';
import {
  AID_CASE_STATUS_META,
  AID_CASE_TEMPLATES,
  AID_CASE_TYPE_LIST,
  AID_CASE_TYPE_META,
  type AidTemplatePreset,
  AidCaseStatus,
  getDaysLeftInfo,
  parseAidCaseMeta,
  type AidCaseRecord,
} from '../../types/social';

interface SocialAidTabProps {
  statusFilter: 'all' | AidCaseStatus;
  typeFilter: string;
  onUpdateParam: (key: string, value: string) => void;
  onOpenNewAidCase: (template?: AidTemplatePreset) => void;
  onOpenHelpDonate: (aidCase: AidCaseRecord) => void;
}

const TEMPLATE_ICONS: Record<string, typeof Stethoscope> = {
  medical: Stethoscope,
  winter: Snowflake,
  eid: Gift,
  flood: CloudRain,
  education: GraduationCap,
};

export function SocialAidTab({
  statusFilter,
  typeFilter,
  onUpdateParam,
  onOpenNewAidCase,
  onOpenHelpDonate,
}: SocialAidTabProps) {
  const { profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const {
    aidCases,
    aidCasePhotoMap,
    fundraisingCampaigns,
    campaignRaisedMap,
    canEditSocial,
    getAidCaseMoneySummary,
    getLinkedCampaignForAidCase,
  } = useSocial();

  const [search, setSearch] = useState('');

  const role = effectiveRole;
  const canLaunchCampaign = role === ClubRole.PRESIDENT || role === ClubRole.CASHIER;

  const countsByStatus = useMemo(() => {
    let open = 0;
    let completed = 0;
    let closed = 0;
    let totalCollected = 0;
    for (const c of aidCases) {
      if (c.status === AidCaseStatus.OPEN) open += 1;
      else if (c.status === AidCaseStatus.COMPLETED) completed += 1;
      else closed += 1;
      totalCollected += getAidCaseMoneySummary(c.id).collected;
    }
    return {
      all: aidCases.length,
      open,
      completed,
      closed,
      totalCollected,
    };
  }, [aidCases, getAidCaseMoneySummary]);

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return aidCases.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (typeFilter && c.type !== typeFilter) return false;
      if (q) {
        const meta = parseAidCaseMeta(c.description);
        const hay = `${c.publicTitle} ${meta.description} ${meta.assigneeName} ${meta.verifierName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [aidCases, statusFilter, typeFilter, search]);

  const activeCampaigns = useMemo(
    () => fundraisingCampaigns.filter((c) => c.status === 'active'),
    [fundraisingCampaigns],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/relief"
          className="text-xs font-bold text-[#065F46] hover:underline"
        >
          ত্রাণ তালিকা →
        </Link>
        {canEditSocial && (
          <button
            type="button"
            onClick={() => onOpenNewAidCase()}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#065F46] px-3.5 text-[13px] font-bold text-white hover:bg-[#047857]"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন সাহায্য কেস</span>
          </button>
        )}
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-3 divide-x divide-[#10231C]/8 overflow-hidden rounded-[16px] border border-[#10231C]/10 bg-white">
        <button
          type="button"
          onClick={() => onUpdateParam('status', AidCaseStatus.OPEN)}
          className={`px-3.5 py-3 text-left transition-colors ${
            statusFilter === AidCaseStatus.OPEN ? 'bg-[#F3F6F5]' : 'hover:bg-[#F8FAF9]'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#47635A]">চলমান কেস</p>
          <p className="mt-0.5 text-xl font-bold text-[#10231C] tabular-nums">
            {toBanglaDigits(countsByStatus.open)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onUpdateParam('status', AidCaseStatus.COMPLETED)}
          className={`px-3.5 py-3 text-left transition-colors ${
            statusFilter === AidCaseStatus.COMPLETED ? 'bg-[#F3F6F5]' : 'hover:bg-[#F8FAF9]'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#47635A]">সম্পন্ন কেস</p>
          <p className="mt-0.5 text-xl font-bold text-[#065F46] tabular-nums">
            {toBanglaDigits(countsByStatus.completed)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onUpdateParam('status', 'all')}
          className={`px-3.5 py-3 text-left transition-colors ${
            statusFilter === 'all' ? 'bg-[#F3F6F5]' : 'hover:bg-[#F8FAF9]'
          }`}
        >
          <p className="text-[11px] font-semibold text-[#47635A]">মোট সংগৃহীত</p>
          <p className="mt-0.5 truncate text-lg font-bold text-[#10231C] tabular-nums sm:text-xl">
            {formatMoney(countsByStatus.totalCollected)}
          </p>
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-2.5 rounded-[16px] border border-[#10231C]/10 bg-white p-3.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { key: 'all', label: 'সব', count: countsByStatus.all },
              { key: AidCaseStatus.OPEN, label: 'চলমান', count: countsByStatus.open },
              { key: AidCaseStatus.COMPLETED, label: 'সম্পন্ন', count: countsByStatus.completed },
              { key: AidCaseStatus.CLOSED, label: 'বন্ধ', count: countsByStatus.closed },
            ] as const
          ).map((chip) => {
            const active = statusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onUpdateParam('status', chip.key)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-[12px] font-bold transition tabular-nums ${
                  active
                    ? 'border-[#065F46] bg-[#065F46] text-white'
                    : 'border-[#10231C]/12 bg-[#F4F7F6] text-[#10231C] hover:border-[#059669]/40'
                }`}
              >
                {chip.label} ({toBanglaDigits(chip.count)})
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <div className="relative sm:col-span-7">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="কেস খুঁজুন..."
              className="min-h-[40px] w-full rounded-lg border border-[#10231C]/12 bg-[#F4F7F6] pl-9 pr-8 text-[13px] text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#065F46] focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="খোঁজা মুছুন"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#47635A]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="sm:col-span-5">
            <select
              value={typeFilter}
              onChange={(e) => onUpdateParam('type', e.target.value)}
              aria-label="ধরন অনুযায়ী ফিল্টার"
              className="min-h-[40px] w-full rounded-lg border border-[#10231C]/12 bg-[#F4F7F6] px-3 text-[13px] font-medium text-[#10231C] focus:border-[#065F46] focus:bg-white focus:outline-none"
            >
              <option value="">সব ধরন</option>
              {AID_CASE_TYPE_LIST.map((t) => (
                <option key={t} value={t}>
                  {AID_CASE_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Aid Case Cards */}
      {filteredCases.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#10231C]/10 bg-white px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
              <HandHeart className="h-4 w-4" />
            </span>
            <p className="text-sm font-bold text-[#10231C]">কোনো সাহায্যের কেস নেই</p>
          </div>
          {statusFilter !== 'all' || typeFilter || search ? (
            <button
              type="button"
              onClick={() => {
                onUpdateParam('status', 'all');
                onUpdateParam('type', '');
                setSearch('');
              }}
              className="inline-flex min-h-[36px] items-center rounded-lg border border-[#10231C]/15 bg-[#F3F6F5] px-3 text-xs font-bold text-[#10231C]"
            >
              সব দেখুন
            </button>
          ) : (
            canEditSocial && (
              <button
                type="button"
                onClick={() => onOpenNewAidCase()}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#065F46] px-3.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন কেস</span>
              </button>
            )
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {filteredCases.map((aidCase) => {
            const summary = getAidCaseMoneySummary(aidCase.id);
            const meta = parseAidCaseMeta(aidCase.description);
            const daysLeft = aidCase.status === AidCaseStatus.OPEN ? getDaysLeftInfo(meta.deadline) : null;
            const statusMeta = AID_CASE_STATUS_META[aidCase.status];
            const typeMeta = AID_CASE_TYPE_META[aidCase.type];
            const photo = aidCase.hasPhoto ? aidCasePhotoMap[aidCase.id] : '';
            const linkedCampaign = getLinkedCampaignForAidCase(aidCase);
            const campaignUrl = `/fundraising?fromAidCase=${aidCase.id}&title=${encodeURIComponent(
              aidCase.publicTitle,
            )}&target=${aidCase.targetAmount || 10000}&fundId=${aidCase.fundId || 'social'}&deadline=${
              meta.deadline || ''
            }`;

            return (
              <div
                key={aidCase.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white transition hover:border-[#059669]/40"
              >
                {photo && (
                  <Link to={`/social/aid/${aidCase.id}`} className="block">
                    <img
                      src={photo}
                      alt={aidCase.publicTitle}
                      className="h-36 w-full object-cover"
                    />
                  </Link>
                )}

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${typeMeta.badgeBg} ${typeMeta.badgeText}`}
                        >
                          {typeMeta.label}
                        </span>
                        {aidCase.isPrivate && (
                          <span className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            <Lock className="h-3 w-3" />
                            <span>গোপনীয়</span>
                          </span>
                        )}
                      </div>

                      {daysLeft && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            daysLeft.urgent
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-[#F3F6F5] text-[#47635A]'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          <span>{daysLeft.label}</span>
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/social/aid/${aidCase.id}`}
                      className="mt-2 block text-[16px] font-bold leading-snug text-[#10231C] hover:text-[#065F46]"
                    >
                      {aidCase.publicTitle}
                    </Link>

                    {meta.description && (
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#47635A]">
                        {meta.description}
                      </p>
                    )}

                    {(meta.assigneeName || meta.verifierName) && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5B7068]">
                        {meta.assigneeName && (
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="h-3.5 w-3.5 text-[#065F46]" />
                            দায়িত্ব: {meta.assigneeName}
                          </span>
                        )}
                        {meta.verifierName && <span>যাচাই: {meta.verifierName}</span>}
                      </div>
                    )}

                    {/* Progress bar */}
                    <div className="mt-3 rounded-2xl bg-[#F8FAF9] p-3">
                      <div className="flex items-baseline justify-between gap-2 text-[12px] tabular-nums">
                        <span className="font-bold text-[#10231C]">
                          সংগ্রহ: {formatMoney(summary.collected)}
                        </span>
                        <span className="font-semibold text-[#5B7068]">
                          {aidCase.targetAmount > 0
                            ? `লক্ষ্য ${formatMoney(aidCase.targetAmount)} (${formatPercentBn(summary.progressPct)})`
                            : 'স্বেচ্ছায় অনুদান'}
                        </span>
                      </div>
                      {aidCase.targetAmount > 0 && (
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E6ECE9]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              summary.targetReached ? 'bg-[#065F46]' : 'bg-[#059669]'
                            }`}
                            style={{ width: `${summary.progressPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#10231C]/8 pt-3">
                    {aidCase.status === AidCaseStatus.OPEN && (
                      <button
                        type="button"
                        onClick={() => onOpenHelpDonate(aidCase)}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-[12px] font-bold text-white hover:bg-[#065F46]"
                      >
                        <HandHeart className="h-3.5 w-3.5" />
                        <span>সাহায্য করুন</span>
                      </button>
                    )}

                    {linkedCampaign ? (
                      <Link
                        to="/fundraising"
                        className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[12px] font-bold text-[#065F46] hover:bg-emerald-100"
                      >
                        <HandCoins className="h-3.5 w-3.5" />
                        <span>ক্যাম্পেইন</span>
                      </Link>
                    ) : (
                      canLaunchCampaign &&
                      aidCase.status === AidCaseStatus.OPEN && (
                        <Link
                          to={campaignUrl}
                          className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#065F46]/20 bg-[#ECFDF5] px-3 text-[12px] font-bold text-[#065F46] hover:bg-emerald-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>তহবিল সংগ্রহ</span>
                        </Link>
                      )
                    )}

                    <Link
                      to={`/social/aid/${aidCase.id}`}
                      className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#10231C]/12 px-3 text-[12px] font-semibold text-[#47635A] hover:bg-[#F8FAF9]"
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

      {/* Linked Fundraising Section */}
      <section className="rounded-[16px] border border-[#10231C]/10 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3F6F5] text-[#065F46]">
              <HandCoins className="h-4 w-4" />
            </span>
            <h2 className="text-[14px] font-bold text-[#10231C]">
              তহবিল সংগ্রহ ক্যাম্পেইন ({toBanglaDigits(activeCampaigns.length)})
            </h2>
          </div>
          <Link
            to="/fundraising"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-[#F3F6F5] px-3 text-[12px] font-bold text-[#065F46] hover:bg-emerald-50"
          >
            <span>তহবিল সংগ্রহ</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {activeCampaigns.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {activeCampaigns.slice(0, 3).map((camp) => {
              const raised = campaignRaisedMap[camp.id]?.total ?? 0;
              const pct =
                camp.targetAmount > 0
                  ? Math.min(100, Math.round((raised / camp.targetAmount) * 100))
                  : 0;
              return (
                <Link
                  key={camp.id}
                  to="/fundraising"
                  className="rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] p-3 transition hover:border-[#059669]/40"
                >
                  <p className="truncate text-[13px] font-bold text-[#10231C]">{camp.title}</p>
                  <div className="mt-1.5 flex items-baseline justify-between text-[11px] text-[#47635A] tabular-nums">
                    <span className="font-bold text-[#065F46]">{formatMoney(raised)}</span>
                    <span>
                      {formatMoney(camp.targetAmount)} ({formatPercentBn(pct)})
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#DCE6E2]">
                    <div
                      className="h-full rounded-full bg-[#065F46]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
