import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckSquare,
  ChevronRight,
  Package,
  Plus,
  Shield,
  Trophy,
  Users,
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
import { useInventory } from '../../context/InventoryContext';
import { useNoticeMeeting } from '../../context/NoticeMeetingContext';
import { usePlatform } from '../../context/PlatformContext';
import { useSports } from '../../context/SportsContext';
import { useTournament } from '../../context/TournamentContext';
import { useRoleDashboardData } from '../../hooks/useRoleDashboardData';
import { formatDateBnEn } from '../../lib/finance';
import { getLocalTodayIso, toBanglaDigits } from '../../lib/format';
import { isSportsAdminRole } from '../../lib/rolePermissions';
import type { ClubProfile, ClubRole, UserProfile } from '../../types/club';
import { isIssueOverdue } from '../../types/inventory';
import { MatchStatus } from '../../types/sports';
import { TournamentStatus } from '../../types/tournament';

export function SportsSecretaryDashboard({
  profile,
  clubProfile,
  effectiveRole,
}: {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
  effectiveRole: ClubRole;
}) {
  const canBuyList = isSportsAdminRole(effectiveRole);
  const { activeClubId } = usePlatform();
  const { myMemberRecord } = useCardApplication();
  const { unreadNoticeCount } = useNoticeMeeting();
  const { activePlayers, activeTeams, matches, nextUpcomingMatch } = useSports();
  const { openIssues, overdueIssues, lowStockItems, activeItems } = useInventory();
  const { tournaments } = useTournament();

  const live = useRoleDashboardData({
    activeClubId,
    uid: profile.uid,
    isCommittee: true,
    myMemberRecord,
  });

  const todayIso = getLocalTodayIso();

  const upcomingMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === MatchStatus.UPCOMING || m.status === MatchStatus.ONGOING)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [matches],
  );

  const completedMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === MatchStatus.COMPLETED && m.resultSaved)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [matches],
  );

  const activeTournaments = useMemo(
    () =>
      tournaments.filter(
        (t) =>
          t.status === TournamentStatus.ONGOING ||
          t.status === TournamentStatus.UPCOMING,
      ),
    [tournaments],
  );

  const winRatePct = useMemo(() => {
    const scored = completedMatches.filter((m) => m.result?.outcome);
    if (scored.length === 0) return null;
    const wins = scored.filter((m) => m.result?.outcome === 'win').length;
    return Math.round((wins / scored.length) * 100);
  }, [completedMatches]);

  const gearReturnRatePct = useMemo(() => {
    const totalIssued = openIssues.length;
    if (totalIssued === 0 && activeItems.length === 0) return null;
    if (totalIssued === 0) return 100;
    const onTime = totalIssued - overdueIssues.length;
    return Math.round((Math.max(0, onTime) / totalIssued) * 100);
  }, [openIssues.length, overdueIssues.length, activeItems.length]);

  const featuredMatch = nextUpcomingMatch ?? completedMatches[0] ?? null;

  const workItems = useMemo<TodayActionItem[]>(() => {
    const list: TodayActionItem[] = [];
    if (overdueIssues.length > 0) {
      list.push({
        id: 'overdue-gear',
        title: 'মেয়াদোত্তীর্ণ সরঞ্জাম ফেরত বাকি',
        subtitle: 'খেলোয়াড়দের কাছ থেকে জিনিস বুঝে নিন',
        to: '/sports/inventory/issues',
        icon: AlertTriangle,
        tone: 'rose',
        count: overdueIssues.length,
      });
    }
    if (lowStockItems.length > 0 && canBuyList) {
      list.push({
        id: 'low-stock',
        title: 'সরঞ্জামের স্টক কমে গেছে',
        subtitle: 'কেনাকাটার তালিকা পর্যালোচনা করুন',
        to: '/sports/inventory/buy',
        icon: Package,
        tone: 'amber',
        count: lowStockItems.length,
      });
    }
    if (upcomingMatches.length > 0) {
      list.push({
        id: 'upcoming-match',
        title: `${upcomingMatches[0].teamName} বনাম ${upcomingMatches[0].opponent}`,
        subtitle: `${formatDateBnEn(upcomingMatches[0].date)} · স্কোয়াড ও প্রস্তুতি`,
        to: `/sports/matches/${upcomingMatches[0].id}`,
        icon: Trophy,
        tone: 'emerald',
      });
    }
    for (const t of live.myOpenTasks.slice(0, 2)) {
      list.push({
        id: `task-${t.id}`,
        title: t.title,
        subtitle: t.dueDate ? `শেষ তারিখ: ${formatDateBnEn(t.dueDate)}` : 'ক্রীড়া দায়িত্ব',
        to: '/tasks',
        icon: CheckSquare,
        tone: t.dueDate && t.dueDate < todayIso ? 'rose' : 'emerald',
      });
    }
    return list;
  }, [overdueIssues.length, lowStockItems.length, canBuyList, upcomingMatches, live.myOpenTasks, todayIso]);

  return (
    <div className="space-y-5">
      <DashboardProfileHeader
        profile={profile}
        clubProfile={clubProfile}
        myMemberRecord={myMemberRecord}
        ringPercent={winRatePct ?? gearReturnRatePct}
        ringLabel={winRatePct !== null ? 'জয়ের হার' : 'সরঞ্জাম স্বাস্থ্য'}
        ringCaption={
          completedMatches.length > 0
            ? `${toBanglaDigits(completedMatches.length)}টি সম্পন্ন ম্যাচ`
            : `${toBanglaDigits(activePlayers.length)} জন খেলোয়াড়`
        }
        bars={[
          {
            key: 'win',
            label: 'ম্যাচ জয়ের হার',
            valueLabel: formatPctOrDash(winRatePct),
            percent: winRatePct,
          },
          {
            key: 'gear',
            label: 'সময়মতো সরঞ্জাম',
            valueLabel: formatPctOrDash(gearReturnRatePct),
            percent: gearReturnRatePct,
            color: '#0D9488',
          },
        ]}
      />

      <QuickActionStrip
        actions={[
          { label: 'নতুন ম্যাচ', to: '/sports?add=1', icon: Plus, primary: true },
          { label: 'টুর্নামেন্ট', to: '/sports/tournaments', icon: Trophy },
          { label: 'সরঞ্জাম হিসাব', to: '/sports/inventory', icon: Package },
          { label: 'দল ও খেলোয়াড়', to: '/sports/players', icon: Users },
        ]}
      />

      {/* Dark emerald scoreboard band */}
      <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#0B3D2E] p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-100/85">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Trophy className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            {featuredMatch
              ? featuredMatch.status === MatchStatus.COMPLETED
                ? 'সর্বশেষ ফলাফল স্কোরবোর্ড'
                : 'পরবর্তী ম্যাচ স্কোরবোর্ড'
              : 'স্কোরবোর্ড'}
          </span>
          <Link to="/sports" className="font-semibold text-emerald-200 hover:underline">
            সব ম্যাচ দেখুন →
          </Link>
        </div>

        {featuredMatch ? (
          <Link
            to={`/sports/matches/${featuredMatch.id}`}
            className="mt-4 grid grid-cols-3 items-center gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur-sm transition-colors hover:bg-white/15"
          >
            <div className="text-left">
              <p className="truncate text-sm font-bold sm:text-base">{featuredMatch.teamName}</p>
              <p className="mt-0.5 text-[11px] text-emerald-100/75">আমাদের দল</p>
            </div>
            <div className="text-center">
              {featuredMatch.resultSaved && featuredMatch.result ? (
                <p className="text-lg font-extrabold tracking-tight tabular-nums text-emerald-200 sm:text-2xl">
                  {toBanglaDigits(featuredMatch.result.ourScore || '০')} — {toBanglaDigits(featuredMatch.result.opponentScore || '০')}
                </p>
              ) : (
                <p className="text-lg font-extrabold tracking-widest text-emerald-300">VS</p>
              )}
              <p className="mt-1 text-[11px] text-emerald-100/80 tabular-nums">
                {formatDateBnEn(featuredMatch.date)}
              </p>
            </div>
            <div className="text-right">
              <p className="truncate text-sm font-bold sm:text-base">{featuredMatch.opponent}</p>
              <p className="mt-0.5 truncate text-[11px] text-emerald-100/75">
                {featuredMatch.venue || featuredMatch.sport}
              </p>
            </div>
          </Link>
        ) : (
          <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/5 px-4 py-6 text-center">
            <p className="text-sm font-semibold text-white">এখনো কোনো ম্যাচ নির্ধারিত নেই</p>
            <p className="mt-1 text-xs text-emerald-100/75">নতুন ম্যাচ যোগ করলেই এখানে স্কোরবোর্ড দেখাবে।</p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardKpiTile
          label="সক্রিয় খেলোয়াড়"
          value={toBanglaDigits(activePlayers.length)}
          sublabel={`${toBanglaDigits(activeTeams.length)}টি দল`}
          to="/sports/players"
          icon={Users}
        />
        <DashboardKpiTile
          label="আসন্ন ম্যাচ"
          value={toBanglaDigits(upcomingMatches.length)}
          sublabel={`সম্পন্ন ${toBanglaDigits(completedMatches.length)}টি`}
          to="/sports"
          tone="emerald"
          icon={Trophy}
        />
        <DashboardKpiTile
          label="ফেরত বাকি সরঞ্জাম"
          value={toBanglaDigits(openIssues.length)}
          sublabel={
            overdueIssues.length > 0
              ? `${toBanglaDigits(overdueIssues.length)}টি মেয়াদোত্তীর্ণ`
              : 'সব সময়মতো'
          }
          to="/sports/inventory/issues"
          tone={overdueIssues.length > 0 ? 'rose' : 'default'}
          icon={Package}
        />
        <DashboardKpiTile
          label="চলমান টুর্নামেন্ট"
          value={toBanglaDigits(activeTournaments.length)}
          sublabel={`মোট ${toBanglaDigits(tournaments.length)}টি`}
          to="/sports/tournaments"
          icon={Shield}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <DashboardCard title="সরঞ্জাম ফেরতের তালিকা" actionLabel="বিস্তারিত" actionTo="/sports/inventory/issues">
            {openIssues.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                এই মুহূর্তে কারো কাছে খেলার জিনিসপত্র বাইরে নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {openIssues.slice(0, 5).map((iss) => {
                  const overdue = isIssueOverdue(iss, todayIso);
                  return (
                    <Link
                      key={iss.id}
                      to="/sports/inventory/issues"
                      className="flex min-h-[50px] items-center justify-between gap-3 py-2 hover:opacity-85"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                          {iss.itemName} ({toBanglaDigits(iss.qtyOpen)}টি)
                        </p>
                        <p className="text-[11px] text-[#47635A] dark:text-emerald-100/70">
                          {iss.memberName}
                          {iss.dueDate && (
                            <span className={overdue ? ' font-semibold text-rose-700' : ''}>
                              {' '}· ফেরত: {formatDateBnEn(iss.dueDate)}
                            </span>
                          )}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            )}
          </DashboardCard>

          <DashboardCard title="টুর্নামেন্ট" actionLabel="সব দেখুন" actionTo="/sports/tournaments">
            {tournaments.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                এখনো কোনো টুর্নামেন্ট তৈরি করা হয়নি।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {tournaments.slice(0, 4).map((tn) => (
                  <Link
                    key={tn.id}
                    to={`/sports/tournaments/${tn.id}`}
                    className="flex min-h-[50px] items-center justify-between gap-3 py-2 hover:opacity-85"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                        {tn.name}
                      </p>
                      <p className="text-[11px] text-[#47635A]">
                        {tn.sport} · {formatDateBnEn(tn.startDate)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[#065F46]">
                      {tn.status === TournamentStatus.ONGOING
                        ? 'চলমান'
                        : tn.status === TournamentStatus.UPCOMING
                          ? 'আসন্ন'
                          : 'সম্পন্ন'}
                    </span>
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
            emptyText="খেলার সব কাজ ও সরঞ্জাম হালনাগাদ আছে।"
            viewAllTo="/sports"
          />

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
