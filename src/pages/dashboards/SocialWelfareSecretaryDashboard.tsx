import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckSquare,
  ChevronRight,
  Droplets,
  HandCoins,
  HandHelping,
  HeartHandshake,
  Phone,
  Plus,
} from 'lucide-react';
import {
  DashboardCard,
  DashboardKpiTile,
  DashboardProfileHeader,
  QuickActionStrip,
  RoleNotificationsCard,
  TodayWorkCard,
  formatPctOrDash,
  type TodayActionItem,
} from '../../components/RoleDashboardWidgets';
import { useCardApplication } from '../../context/CardApplicationContext';
import { useNoticeMeeting } from '../../context/NoticeMeetingContext';
import { usePlatform } from '../../context/PlatformContext';
import { useSocial } from '../../context/SocialContext';
import { useRoleDashboardData } from '../../hooks/useRoleDashboardData';
import { formatDateBnEn } from '../../lib/finance';
import { formatCompactMoneyBn, toBanglaDigits } from '../../lib/format';
import type { ClubProfile, UserProfile } from '../../types/club';
import { SOCIAL_BLOOD_GROUPS } from '../../types/social';

export function SocialWelfareSecretaryDashboard({
  profile,
  clubProfile,
}: {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
}) {
  const { activeClubId } = usePlatform();
  const { myMemberRecord } = useCardApplication();
  const { unreadNoticeCount } = useNoticeMeeting();
  const {
    activeDonors,
    eligibleDonorCount,
    activeBloodNeeds,
    openAidCases,
    aidCases,
    activities,
    getAidCaseMoneySummary,
  } = useSocial();

  const live = useRoleDashboardData({
    activeClubId,
    uid: profile.uid,
    isCommittee: true,
    myMemberRecord,
    includeCampaigns: true,
  });

  const donorByGroup = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const g of SOCIAL_BLOOD_GROUPS) counts[g] = 0;
    for (const d of activeDonors) {
      if (d.willingToDonate && d.bloodGroup) {
        counts[d.bloodGroup] = (counts[d.bloodGroup] || 0) + 1;
      }
    }
    return SOCIAL_BLOOD_GROUPS.map((g) => ({ group: g, count: counts[g] || 0 }));
  }, [activeDonors]);

  const aidCompletionPct = useMemo(() => {
    if (aidCases.length === 0) return null;
    const closed = aidCases.length - openAidCases.length;
    return Math.round((closed / aidCases.length) * 100);
  }, [aidCases.length, openAidCases.length]);

  const donorReadinessPct = useMemo(() => {
    if (activeDonors.length === 0) return null;
    return Math.round((eligibleDonorCount / activeDonors.length) * 100);
  }, [activeDonors.length, eligibleDonorCount]);

  const activeCampaigns = useMemo(
    () => live.campaigns.filter((c) => c.status === 'active').slice(0, 4),
    [live.campaigns],
  );

  const workItems = useMemo<TodayActionItem[]>(() => {
    const list: TodayActionItem[] = [];
    for (const need of activeBloodNeeds.slice(0, 3)) {
      list.push({
        id: `blood-${need.id}`,
        title: `জরুরি ${need.bloodGroup} রক্ত প্রয়োজন`,
        subtitle: `${need.hospital || 'হাসপাতাল'} · ${toBanglaDigits(need.bags)} ব্যাগ`,
        to: '/social',
        icon: Droplets,
        tone: 'rose',
      });
    }
    if (openAidCases.length > 0) {
      list.push({
        id: 'aid-cases',
        title: 'চলমান সাহায্যের কেস',
        subtitle: 'বিতরণ ও ফলো-আপ সম্পন্ন করুন',
        to: '/social/aid',
        icon: HeartHandshake,
        tone: 'amber',
        count: openAidCases.length,
      });
    }
    for (const t of live.myOpenTasks.slice(0, 2)) {
      list.push({
        id: `task-${t.id}`,
        title: t.title,
        subtitle: t.dueDate ? `শেষ তারিখ: ${formatDateBnEn(t.dueDate)}` : 'সমাজকল্যাণ দায়িত্ব',
        to: '/tasks',
        icon: CheckSquare,
        tone: 'emerald',
      });
    }
    return list;
  }, [activeBloodNeeds, openAidCases.length, live.myOpenTasks]);

  return (
    <div className="space-y-5">
      <DashboardProfileHeader
        profile={profile}
        clubProfile={clubProfile}
        myMemberRecord={myMemberRecord}
        ringPercent={donorReadinessPct}
        ringLabel="রক্তদাতা প্রস্তুতি"
        ringCaption={
          activeDonors.length > 0
            ? `${toBanglaDigits(eligibleDonorCount)}/${toBanglaDigits(activeDonors.length)} জন প্রস্তুত`
            : 'রক্তদাতা তালিকা খালি'
        }
        bars={[
          {
            key: 'donors',
            label: 'প্রস্তুত রক্তদাতা',
            valueLabel: formatPctOrDash(donorReadinessPct),
            percent: donorReadinessPct,
          },
          {
            key: 'aid',
            label: 'সাহায্য কেস নিষ্পত্তি',
            valueLabel: formatPctOrDash(aidCompletionPct),
            percent: aidCompletionPct,
            color: '#0D9488',
          },
        ]}
      />

      <QuickActionStrip
        actions={[
          { label: 'রক্তদান ও জরুরি ডাক', to: '/social', icon: Droplets, primary: true },
          { label: 'নতুন সাহায্য কেস', to: '/social/aid', icon: Plus },
          { label: 'ত্রাণ সমন্বয়', to: '/relief', icon: HandHelping },
          { label: 'তহবিল সংগ্রহ', to: '/fundraising', icon: HandCoins },
        ]}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardKpiTile
          label="জরুরি রক্তের ডাক"
          value={toBanglaDigits(activeBloodNeeds.length)}
          sublabel={activeBloodNeeds.length > 0 ? 'দ্রুত ডোনার যোগাযোগ করুন' : 'কোনো জরুরি অনুরোধ নেই'}
          to="/social"
          tone={activeBloodNeeds.length > 0 ? 'rose' : 'default'}
          icon={Droplets}
        />
        <DashboardKpiTile
          label="প্রস্তুত রক্তদাতা"
          value={toBanglaDigits(eligibleDonorCount)}
          sublabel={`মোট তালিকাভুক্ত ${toBanglaDigits(activeDonors.length)} জন`}
          to="/social"
          tone="emerald"
          icon={Phone}
        />
        <DashboardKpiTile
          label="চলমান সাহায্য কেস"
          value={toBanglaDigits(openAidCases.length)}
          sublabel={`মোট ${toBanglaDigits(aidCases.length)}টি কেস`}
          to="/social/aid"
          tone={openAidCases.length > 0 ? 'amber' : 'default'}
          icon={HeartHandshake}
        />
        <DashboardKpiTile
          label="সামাজিক কার্যক্রম"
          value={toBanglaDigits(activities.length)}
          sublabel={`চলমান ক্যাম্পেইন ${toBanglaDigits(activeCampaigns.length)}টি`}
          to="/social/activities"
          icon={HandHelping}
        />
      </div>

      {/* Urgent blood needs band (rose strictly when active urgent requests exist) */}
      {activeBloodNeeds.length > 0 && (
        <section className="rounded-[22px] border border-rose-200 bg-rose-50/70 p-5 dark:border-rose-500/30 dark:bg-rose-950/30">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-rose-800 dark:text-rose-200">
              <Droplets className="h-4 w-4" aria-hidden="true" />
              জরুরি রক্তের প্রয়োজন ({toBanglaDigits(activeBloodNeeds.length)})
            </h3>
            <Link to="/social" className="text-xs font-semibold text-rose-800 hover:underline dark:text-rose-200">
              ডোনার খুঁজুন →
            </Link>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {activeBloodNeeds.slice(0, 4).map((need) => (
              <Link
                key={need.id}
                to="/social"
                className="flex items-center justify-between gap-3 rounded-xl bg-white p-3.5 shadow-sm hover:opacity-90 dark:bg-[#191014]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-rose-700 dark:text-rose-300">
                    {need.bloodGroup} · {toBanglaDigits(need.bags)} ব্যাগ
                  </p>
                  <p className="truncate text-xs text-[#47635A] dark:text-rose-100/75">
                    {need.hospital || 'হাসপাতাল উল্লেখ নেই'} · {formatDateBnEn(need.neededDate)}
                  </p>
                </div>
                {need.contactPhone && (
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-rose-700">
                    কল
                  </span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <DashboardCard title="গ্রুপভিত্তিক ইচ্ছুক রক্তদাতা" actionLabel="রক্তদান তালিকা" actionTo="/social">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {donorByGroup.map((item) => (
                <div
                  key={item.group}
                  className="rounded-xl bg-[#F4F7F6] px-2 py-2.5 text-center dark:bg-emerald-950/40"
                >
                  <p className="text-xs font-bold text-[#10231C] dark:text-white">{item.group}</p>
                  <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#065F46] dark:text-emerald-300">
                    {toBanglaDigits(item.count)}
                  </p>
                </div>
              ))}
            </div>
          </DashboardCard>

          <DashboardCard title="চলমান সাহায্যের কেস" actionLabel="সব কেস" actionTo="/social/aid">
            {openAidCases.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                বর্তমানে কোনো খোলা সাহায্যের কেস নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {openAidCases.slice(0, 5).map((c) => {
                  const money = getAidCaseMoneySummary(c.id);
                  const pct =
                    c.targetAmount > 0
                      ? Math.min(100, Math.round((money.collected / c.targetAmount) * 100))
                      : null;
                  return (
                    <Link
                      key={c.id}
                      to={`/social/aid/${c.id}`}
                      className="block py-3 hover:opacity-85"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                          {c.publicTitle}
                        </p>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" aria-hidden="true" />
                      </div>
                      <p className="mt-0.5 text-xs tabular-nums text-[#47635A]">
                        সংগৃহীত: {formatCompactMoneyBn(money.collected)}
                        {c.targetAmount > 0 && ` / লক্ষ্য: ${formatCompactMoneyBn(c.targetAmount)}`}
                      </p>
                      {pct !== null && (
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#10231C]/8">
                          <div className="h-full rounded-full bg-[#059669]" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </DashboardCard>

          <DashboardCard title="চলমান তহবিল সংগ্রহ" actionLabel="ক্যাম্পেইন" actionTo="/fundraising">
            {activeCampaigns.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                এখন কোনো সক্রিয় ফান্ডরেইজিং ক্যাম্পেইন নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {activeCampaigns.map((cp) => (
                  <Link
                    key={cp.id}
                    to="/fundraising"
                    className="flex min-h-[48px] items-center justify-between gap-3 py-2 hover:opacity-85"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                        {cp.title}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#47635A]">
                        লক্ষ্য: {formatCompactMoneyBn(cp.targetAmount)}
                        {cp.deadline && ` · শেষ: ${formatDateBnEn(cp.deadline)}`}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </DashboardCard>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <TodayWorkCard
            title="আজ আমার কাজ"
            items={workItems}
            emptyText="কোনো জরুরি সমাজকল্যাণ কাজ বাকি নেই।"
            viewAllTo="/social"
          />

          <DashboardCard title="সাম্প্রতিক সামাজিক কার্যক্রম" actionLabel="সব কার্যক্রম" actionTo="/social/activities">
            {activities.length === 0 ? (
              <p className="text-xs text-[#47635A]">এখনো কোনো কার্যক্রম নথিভুক্ত হয়নি।</p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {activities.slice(0, 4).map((act) => (
                  <Link
                    key={act.id}
                    to={`/social/activities/${act.id}`}
                    className="flex min-h-[48px] items-center justify-between gap-2 py-2 hover:opacity-85"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#10231C] dark:text-white">
                        {act.name}
                      </p>
                      <p className="text-[11px] text-[#47635A]">
                        {formatDateBnEn(act.date)} · {act.place || 'কার্যক্রম'}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </DashboardCard>

          <RoleNotificationsCard
            notifications={live.notifications}
            uid={profile.uid}
            extraNoticeTitle="অপঠিত নোটিশ"
            extraNoticeTo="/notices"
            extraNoticeCount={unreadNoticeCount}
          />
        </div>
      </div>
    </div>
  );
}
