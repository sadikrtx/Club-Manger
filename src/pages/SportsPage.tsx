import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Award,
  CalendarClock,
  ChevronRight,
  MapPin,
  Plus,
  Shield,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react';
import { EmptyState } from '../components/DesignSystem';
import {
  CHART_COLORS,
  DonutChart,
  GroupedBarChart,
  HorizontalBarChart,
} from '../components/Charts';
import { SkeletonCards } from '../components/SkeletonCards';
import {
  MatchFormSheet,
  PlayerFormSheet,
  TeamFormSheet,
} from '../components/SportsFormSheets';
import { useMembers } from '../context/MembersContext';
import { useSports } from '../context/SportsContext';
import { useTournament } from '../context/TournamentContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';
import {
  MATCH_OUTCOME_META,
  MATCH_STATUS_META,
  MATCH_TYPE_META,
  MatchOutcome,
  MatchStatus,
  PLAYER_STATUS_META,
  calculateTeamSummary,
  getEffectiveMatchStatus,
} from '../types/sports';
import {
  TournamentFormat,
  TournamentStatus,
  calculateTournamentTable,
} from '../types/tournament';

export type SportsViewTab = 'upcoming' | 'results' | 'players' | 'teams';

interface SportsPageProps {
  tab: SportsViewTab;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const TAB_ITEMS: Array<{
  key: SportsViewTab | 'inventory' | 'tournaments';
  label: string;
  to: string;
}> = [
  { key: 'upcoming', label: 'আসন্ন ম্যাচ', to: '/sports' },
  { key: 'results', label: 'ফলাফল', to: '/sports/results' },
  { key: 'players', label: 'খেলোয়াড়', to: '/sports/players' },
  { key: 'teams', label: 'দল', to: '/sports/teams' },
  { key: 'inventory', label: 'জিনিসপত্র', to: '/sports/inventory' },
  { key: 'tournaments', label: 'টুর্নামেন্ট', to: '/sports/tournaments' },
];

export function SportsPage({ tab, onToast }: SportsPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { photoMap } = useMembers();
  const {
    players,
    teams,
    matches,
    nextUpcomingMatch,
    loading,
    canEditSports,
    getTeamById,
    getPlayerById,
  } = useSports();
  const {
    tournaments,
    getTeamsForTournament,
    getFixturesForTournament,
  } = useTournament();

  const search = '';
  const [showArchivedTeams, setShowArchivedTeams] = useState(false);
  const [showRemovedPlayers, setShowRemovedPlayers] = useState(false);

  const [playerSheetOpen, setPlayerSheetOpen] = useState(false);
  const [teamSheetOpen, setTeamSheetOpen] = useState(false);
  const [matchSheetOpen, setMatchSheetOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('add') === '1' && canEditSports) {
      setMatchSheetOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, canEditSports]);

  const q = search.trim().toLowerCase();

  const upcomingMatches = useMemo(() => {
    return matches
      .filter((m) => {
        if (m.resultSaved) return false;
        const eff = getEffectiveMatchStatus(m);
        if (eff === MatchStatus.COMPLETED) return false;
        if (!q) return true;
        return (
          m.opponent.toLowerCase().includes(q) ||
          m.teamName.toLowerCase().includes(q) ||
          m.sport.toLowerCase().includes(q) ||
          m.venue.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.dateTime.localeCompare(b.dateTime));
  }, [matches, q]);

  const resultMatches = useMemo(() => {
    return matches
      .filter((m) => {
        if (!m.resultSaved && getEffectiveMatchStatus(m) !== MatchStatus.COMPLETED) {
          return false;
        }
        if (!q) return true;
        return (
          m.opponent.toLowerCase().includes(q) ||
          m.teamName.toLowerCase().includes(q) ||
          m.sport.toLowerCase().includes(q) ||
          m.venue.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  }, [matches, q]);

  const filteredPlayers = useMemo(() => {
    return players
      .filter((p) => (showRemovedPlayers ? true : !p.removed))
      .filter((p) => {
        if (!q) return true;
        const teamName = p.teamId ? getTeamById(p.teamId)?.name || '' : '';
        return (
          p.memberName.toLowerCase().includes(q) ||
          p.sport.toLowerCase().includes(q) ||
          p.jerseyNumber.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q) ||
          teamName.toLowerCase().includes(q)
        );
      });
  }, [players, showRemovedPlayers, q, getTeamById]);

  const filteredTeams = useMemo(() => {
    return teams
      .filter((t) => (showArchivedTeams ? true : !t.archived))
      .filter((t) => {
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.sport.toLowerCase().includes(q)
        );
      });
  }, [teams, showArchivedTeams, q]);

  const handleAddClick = () => {
    if (tab === 'players') setPlayerSheetOpen(true);
    else if (tab === 'teams') setTeamSheetOpen(true);
    else setMatchSheetOpen(true);
  };

  const addButtonLabel =
    tab === 'players'
      ? 'নতুন খেলোয়াড়'
      : tab === 'teams'
        ? 'নতুন দল'
        : 'নতুন ম্যাচ';

  const featuredTournament = useMemo(() => {
    const eligible = tournaments.filter(
      (t) =>
        t.status !== TournamentStatus.CANCELLED &&
        t.format !== TournamentFormat.KNOCKOUT,
    );
    return (
      eligible.find((t) => t.status === TournamentStatus.ONGOING) ||
      eligible[0] ||
      null
    );
  }, [tournaments]);

  const featuredStandings = useMemo(() => {
    if (!featuredTournament) return [];
    const tTeams = getTeamsForTournament(featuredTournament.id);
    const tFixtures = getFixturesForTournament(featuredTournament.id);
    return calculateTournamentTable(featuredTournament, tTeams, tFixtures).slice(0, 5);
  }, [featuredTournament, getTeamsForTournament, getFixturesForTournament]);

  const latestResultMatch = resultMatches[0] || null;
  const scoreboardMatch =
    tab === 'results' ? latestResultMatch : nextUpcomingMatch;
  const heroTeamColor = scoreboardMatch
    ? getTeamById(scoreboardMatch.teamId)?.color || '#10B981'
    : '#10B981';

  const resultAnalytics = useMemo(() => {
    let wins = 0;
    let losses = 0;
    let draws = 0;
    const momCounts = new Map<string, number>();
    const recentForm: Array<{ id: string; code: 'জ' | 'হা' | 'ড্র'; outcome: MatchOutcome }> = [];

    for (const m of resultMatches) {
      const outcome = m.result?.outcome;
      if (!outcome) continue;
      if (outcome === MatchOutcome.WIN) wins += 1;
      else if (outcome === MatchOutcome.LOSS) losses += 1;
      else if (outcome === MatchOutcome.DRAW) draws += 1;

      if (recentForm.length < 5) {
        recentForm.push({
          id: m.id,
          code:
            outcome === MatchOutcome.WIN
              ? 'জ'
              : outcome === MatchOutcome.LOSS
                ? 'হা'
                : 'ড্র',
          outcome,
        });
      }

      const mom = m.result?.manOfTheMatchName?.trim();
      if (mom) momCounts.set(mom, (momCounts.get(mom) ?? 0) + 1);
    }

    const topPerformers = Array.from(momCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({
        key: name,
        label: name,
        value: count,
        color: CHART_COLORS.income,
      }));

    return { wins, losses, draws, total: wins + losses + draws, recentForm, topPerformers };
  }, [resultMatches]);

  return (
    <div className="space-y-4">
      {/* Compact Navigation Chips + Single Mobile Create Action (no duplicate H1/search) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto no-scrollbar px-1 pb-0.5">
          {TAB_ITEMS.map((item) => {
            const active = tab === item.key;
            return (
              <Link
                key={item.key}
                to={item.to}
                className={`tap-scale inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-4 text-sm font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                    : 'border-white bg-white/90 text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        {canEditSports && (
          <button
            type="button"
            onClick={handleAddClick}
            className="tap-scale inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46] lg:hidden"
          >
            <Plus className="h-4 w-4" />
            <span>{addButtonLabel}</span>
          </button>
        )}
      </div>

      {/* Always-Styled Dark Emerald Scoreboard Band (Upcoming & Results) */}
      {(tab === 'upcoming' || tab === 'results') && (
        <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] to-[#022C22] p-5 text-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold">
              <CalendarClock className="h-3.5 w-3.5" />
              <span>
                {scoreboardMatch
                  ? `${tab === 'results' ? 'সর্বশেষ ফলাফল' : 'পরবর্তী ম্যাচ'} · ${scoreboardMatch.sport}`
                  : tab === 'results'
                    ? 'ফলাফল স্কোরবোর্ড'
                    : 'ম্যাচ স্কোরবোর্ড'}
              </span>
            </span>
            {scoreboardMatch ? (
              <div className="flex items-center gap-1.5">
                <span className="rounded-lg bg-white/12 px-2.5 py-1 text-[11px] font-semibold">
                  {MATCH_TYPE_META[scoreboardMatch.matchType]?.label}
                </span>
                <span className="rounded-lg bg-emerald-400/20 px-2.5 py-1 text-[11px] font-bold text-emerald-100">
                  {tab === 'results' && scoreboardMatch.result
                    ? MATCH_OUTCOME_META[scoreboardMatch.result.outcome].label
                    : MATCH_STATUS_META[getEffectiveMatchStatus(scoreboardMatch)].label}
                </span>
              </div>
            ) : (
              <span className="rounded-lg bg-white/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-100">
                সূচি প্রস্তুত
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl bg-black/20 px-4 py-4">
            <div className="flex min-w-0 flex-col items-center text-center">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm ring-2 ring-white/25"
                style={{ backgroundColor: heroTeamColor }}
              >
                <Shield className="h-5 w-5" />
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-bold leading-snug sm:text-base">
                {scoreboardMatch ? scoreboardMatch.teamName : 'আমাদের দল'}
              </p>
              {tab === 'results' && scoreboardMatch?.result && (
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-200">
                  {toBanglaDigits(scoreboardMatch.result.ourScore)}
                </p>
              )}
            </div>

            <div className="flex flex-col items-center px-2">
              <span className="rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-sm font-extrabold tracking-widest text-emerald-100">
                VS
              </span>
            </div>

            <div className="flex min-w-0 flex-col items-center text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-sm font-extrabold text-white ring-2 ring-white/20">
                {scoreboardMatch ? scoreboardMatch.opponent.slice(0, 1) || 'প্র' : 'প্র'}
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-bold leading-snug sm:text-base">
                {scoreboardMatch ? scoreboardMatch.opponent : 'প্রতিপক্ষ দল'}
              </p>
              {tab === 'results' && scoreboardMatch?.result && (
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-white">
                  {toBanglaDigits(scoreboardMatch.result.opponentScore)}
                </p>
              )}
            </div>
          </div>

          {scoreboardMatch ? (
            <Link
              to={`/sports/matches/${scoreboardMatch.id}`}
              className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-100 hover:text-white sm:text-sm"
            >
              <span className="font-semibold tabular-nums">
                {formatMeetingDateTimeBnEn(scoreboardMatch.dateTime)}
              </span>
              <span className="flex min-w-0 items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0" />
                <span className="truncate">{scoreboardMatch.venue}</span>
              </span>
            </Link>
          ) : (
            <div className="mt-3 rounded-xl border border-white/12 bg-black/20 px-4 py-3 text-center">
              <p className="text-sm font-bold text-white">
                {tab === 'results' ? 'এখনো কোনো ফলাফল নেই' : 'কোনো আসন্ন ম্যাচ নেই'}
              </p>
              <p className="mt-0.5 text-xs text-emerald-100/85">
                {tab === 'results'
                  ? 'ম্যাচ শেষ হওয়ার পর ফলাফল সংরক্ষণ করলে স্কোরকার্ড এখানে দেখা যাবে।'
                  : canEditSports
                    ? 'নতুন ম্যাচ যোগ করতে উপরের "+ নতুন" মেনু ব্যবহার করুন।'
                    : 'বর্তমানে কোনো আসন্ন বা নির্ধারিত ম্যাচ তালিকায় নেই।'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Toggle archived / removed where relevant */}
      {tab === 'teams' && teams.some((t) => t.archived) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowArchivedTeams((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white bg-white/85 px-4 text-xs font-semibold text-[#47635A]"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{showArchivedTeams ? 'সংরক্ষিত লুকান' : 'সংরক্ষিত দল দেখুন'}</span>
          </button>
        </div>
      )}
      {tab === 'players' && canEditSports && players.some((p) => p.removed) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowRemovedPlayers((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white bg-white/85 px-4 text-xs font-semibold text-[#47635A]"
          >
            <span>{showRemovedPlayers ? 'বাদ দেওয়া খেলোয়াড় লুকান' : 'বাদ দেওয়া খেলোয়াড় দেখুন'}</span>
          </button>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <SkeletonCards count={3} />
      ) : tab === 'upcoming' ? (
        upcomingMatches.length === 0 ? null : (
          <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
            {upcomingMatches.map((m) => {
              const eff = getEffectiveMatchStatus(m);
              const statusMeta = MATCH_STATUS_META[eff];
              const teamColor = getTeamById(m.teamId)?.color || '#059669';
              return (
                <Link
                  key={m.id}
                  to={`/sports/matches/${m.id}`}
                  className="list-card card-hover tap-scale flex h-full flex-col overflow-hidden rounded-[22px] transition-colors hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/6 px-4 py-2.5">
                    <span className="text-xs font-bold text-[#065F46]">
                      {m.sport} · {MATCH_TYPE_META[m.matchType]?.label}
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  {/* Scoreboard Clash Strip */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: teamColor }}
                      >
                        <Shield className="h-4 w-4" />
                      </span>
                      <span className="truncate text-sm font-bold text-[#10231C]">
                        {m.teamName}
                      </span>
                    </div>

                    <span className="rounded-lg bg-[#F4F7F6] px-2.5 py-1 text-[11px] font-extrabold text-[#47635A]">
                      VS
                    </span>

                    <div className="flex min-w-0 items-center justify-end gap-2.5 text-right">
                      <span className="truncate text-sm font-bold text-[#10231C]">
                        {m.opponent}
                      </span>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-xs font-extrabold text-[#47635A]">
                        {m.opponent.slice(0, 1) || 'প্র'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 bg-[#F8FAF9] px-4 py-2.5 text-xs text-[#47635A]">
                    <span className="truncate font-semibold tabular-nums">
                      {formatMeetingDateTimeBnEn(m.dateTime)} · {m.venue}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </div>

                  {(eff === MatchStatus.CANCELLED || eff === MatchStatus.POSTPONED) && m.statusReason && (
                    <p className="border-t border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-800">
                      কারণ: {m.statusReason}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        )
      ) : tab === 'results' ? (
        resultMatches.length === 0 ? null : (
          <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
            {resultMatches.map((m) => {
              const outMeta = m.result ? MATCH_OUTCOME_META[m.result.outcome] : null;
              const teamColor = getTeamById(m.teamId)?.color || '#059669';
              const isWin = m.result?.outcome === MatchOutcome.WIN;
              const isLoss = m.result?.outcome === MatchOutcome.LOSS;
              return (
                <Link
                  key={m.id}
                  to={`/sports/matches/${m.id}`}
                  className="list-card card-hover tap-scale flex h-full flex-col overflow-hidden rounded-[22px] transition-colors hover:bg-white"
                >
                  {/* Scoreboard Top Header */}
                  <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 bg-[#F8FAF9] px-4 py-2.5">
                    <span className="text-xs font-bold text-[#47635A]">
                      {m.sport} · {MATCH_TYPE_META[m.matchType]?.label}
                    </span>
                    {outMeta && (
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${outMeta.badgeBg} ${outMeta.badgeText}`}
                      >
                        {outMeta.label}
                      </span>
                    )}
                  </div>

                  {/* Visual Scoreboard Block */}
                  <div className="p-4">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-[#F4F7F6] p-3.5">
                      <div className="min-w-0 text-center">
                        <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ backgroundColor: teamColor }}>
                          <Shield className="h-4 w-4" />
                        </div>
                        <p className="mt-1.5 truncate text-xs font-bold text-[#10231C]">
                          {m.teamName}
                        </p>
                        {m.result && (
                          <p
                            className={`mt-1 text-2xl font-extrabold tabular-nums leading-none ${
                              isWin ? 'text-[#059669]' : 'text-[#10231C]'
                            }`}
                          >
                            {toBanglaDigits(m.result.ourScore)}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col items-center px-1 text-center">
                        <span className="text-xs font-bold text-[#47635A]">বনাম</span>
                        <span className="mt-1 text-[10px] font-semibold text-[#47635A]/80">
                          চূড়ান্ত স্কোর
                        </span>
                      </div>

                      <div className="min-w-0 text-center">
                        <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-white text-xs font-extrabold text-[#47635A] ring-1 ring-[#10231C]/10">
                          {m.opponent.slice(0, 1) || 'প্র'}
                        </div>
                        <p className="mt-1.5 truncate text-xs font-bold text-[#10231C]">
                          {m.opponent}
                        </p>
                        {m.result && (
                          <p
                            className={`mt-1 text-2xl font-extrabold tabular-nums leading-none ${
                              isLoss ? 'text-rose-700' : 'text-[#10231C]'
                            }`}
                          >
                            {toBanglaDigits(m.result.opponentScore)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Result Banner / Man of the Match */}
                    {m.result?.manOfTheMatchName ? (
                      <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3 py-2 text-xs font-bold text-[#065F46]">
                        <Award className="h-4 w-4 shrink-0 text-[#059669]" />
                        <span className="truncate">
                          ম্যান অব দ্য ম্যাচ: {m.result.manOfTheMatchName}
                        </span>
                      </div>
                    ) : outMeta ? (
                      <div
                        className={`mt-3 rounded-xl px-3 py-2 text-center text-xs font-bold ${outMeta.badgeBg} ${outMeta.badgeText}`}
                      >
                        ফলাফল: {m.teamName} ({outMeta.label})
                      </div>
                    ) : null}
                  </div>

                  {/* Match Date & Venue Strip */}
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#10231C]/6 px-4 py-2.5 text-xs text-[#47635A]">
                    <span className="truncate tabular-nums">
                      {formatMeetingDateTimeBnEn(m.dateTime)}
                      {m.venue ? ` · ${m.venue}` : ''}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </div>
                </Link>
              );
            })}
          </div>
        )
      ) : tab === 'players' ? (
        filteredPlayers.length === 0 ? (
          <EmptyState
            icon={UserRound}
            title="এখনো কোনো খেলোয়াড় নেই"
            description={
              canEditSports
                ? 'সদস্য তালিকা থেকে খেলোয়াড় যুক্ত করতে "+ নতুন খেলোয়াড়" বাটনে ট্যাপ করুন।'
                : 'ক্রীড়া সম্পাদক খেলোয়াড় যুক্ত করলে এখানে দেখা যাবে।'
            }
          />
        ) : (
          <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0 xl:grid-cols-3">
            {filteredPlayers.map((p) => {
              const photo = photoMap[p.memberId];
              const team = p.teamId ? getTeamById(p.teamId) : undefined;
              const statusMeta = PLAYER_STATUS_META[p.status];
              return (
                <Link
                  key={p.id}
                  to={`/sports/players/${p.id}`}
                  className={`list-card card-hover tap-scale flex min-h-[74px] items-center gap-3 rounded-[20px] p-3.5 transition-colors hover:bg-white ${
                    p.removed ? 'opacity-65' : ''
                  }`}
                >
                  {photo ? (
                    <img
                      src={photo}
                      alt={p.memberName}
                      className="h-12 w-12 shrink-0 rounded-full border border-white object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-base font-bold text-emerald-700">
                      {p.memberName.slice(0, 1) || <UserRound className="h-5 w-5" />}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[15px] font-bold text-[#10231C]">
                        {p.memberName}
                      </p>
                      {p.removed && (
                        <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          বাদ দেওয়া
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {p.sport}
                      </span>
                      {p.position && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#47635A]">
                          {p.position}
                        </span>
                      )}
                      {p.status !== 'active' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
                        >
                          {statusMeta.label}
                        </span>
                      )}
                    </div>
                    {team && (
                      <p className="mt-0.5 truncate text-[11px] text-[#47635A]">{team.name}</p>
                    )}
                  </div>

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#059669]/25 bg-[#ECFDF5] text-sm font-bold tabular-nums text-[#065F46]">
                    {p.jerseyNumber}
                  </div>
                </Link>
              );
            })}
          </div>
        )
      ) : filteredTeams.length === 0 ? (
        <EmptyState
          icon={Shield}
          title="এখনো কোনো দল তৈরি হয়নি"
          description={
            canEditSports
              ? 'নতুন দল তৈরি করতে "+ নতুন দল" বাটনে ট্যাপ করুন।'
              : 'ক্রীড়া সম্পাদক দল তৈরি করলে এখানে দেখা যাবে।'
          }
        />
      ) : (
        <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
          {filteredTeams.map((t) => {
            const summary = calculateTeamSummary(t.id, matches);
            const squadCount = players.filter((p) => !p.removed && p.teamId === t.id).length;
            const captain = t.captainPlayerId ? getPlayerById(t.captainPlayerId) : undefined;
            return (
              <Link
                key={t.id}
                to={`/sports/teams/${t.id}`}
                className={`list-card card-hover tap-scale flex h-full flex-col rounded-[22px] p-4 transition-colors hover:bg-white ${
                  t.archived ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs"
                      style={{ backgroundColor: t.color || '#059669' }}
                    >
                      <Shield className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="truncate text-[15px] font-bold text-[#10231C]">
                          {t.name}
                        </h2>
                        {t.archived && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            সংরক্ষিত
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#47635A]">
                        {t.sport} ·{' '}
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" /> {toBanglaDigits(squadCount)} জন
                        </span>
                        {captain ? ` · অধিনায়ক: ${captain.memberName}` : ''}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]" />
                </div>

                {summary.played > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold tabular-nums">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                      জয় {toBanglaDigits(summary.wins)}
                    </span>
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800">
                      হার {toBanglaDigits(summary.losses)}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                      ড্র {toBanglaDigits(summary.draws)}
                    </span>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}

      {/* Sports Analytics Strip: W/L/D Donut, Form Pills, Top Performers */}
      {!loading && (tab === 'upcoming' || tab === 'results') && (resultAnalytics.total > 0 || featuredStandings.length > 0) && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="list-card rounded-[22px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#10231C]">ম্যাচ ফলাফল পরিসংখ্যান</h2>
              {resultAnalytics.recentForm.length > 0 && (
                <div className="flex items-center gap-1" aria-label="সাম্প্রতিক ফর্ম">
                  <span className="mr-1 text-[11px] font-semibold text-[#47635A]">ফর্ম:</span>
                  {resultAnalytics.recentForm.map((f) => (
                    <span
                      key={f.id}
                      className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-md px-1 text-[11px] font-bold ${
                        f.outcome === MatchOutcome.WIN
                          ? 'bg-[#059669] text-white'
                          : f.outcome === MatchOutcome.LOSS
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-400 text-amber-950'
                      }`}
                    >
                      {f.code}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <DonutChart
              segments={[
                { key: 'win', label: 'জয়', value: resultAnalytics.wins, color: CHART_COLORS.income },
                { key: 'loss', label: 'হার', value: resultAnalytics.losses, color: CHART_COLORS.expense },
                { key: 'draw', label: 'ড্র', value: resultAnalytics.draws, color: CHART_COLORS.warning },
              ]}
              centerLabel="মোট ম্যাচ"
              valueFormat="count"
              size={152}
              emptyMessage="ফলাফল সংরক্ষণ হলে জয়-হারের চিত্র দেখাবে"
            />
          </div>

          <div className="list-card rounded-[22px] p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#10231C]">
              {featuredStandings.length > 0 ? 'দলীয় পয়েন্ট চার্ট' : 'সেরা পারফর্মার (ম্যান অব দ্য ম্যাচ)'}
            </h2>
            {featuredStandings.length > 0 ? (
              <GroupedBarChart
                data={featuredStandings.map((row) => ({
                  key: row.entryId,
                  label: row.teamName,
                  shortLabel: row.teamName.slice(0, 8),
                  values: { points: row.points },
                }))}
                series={[
                  {
                    key: 'points',
                    label: 'পয়েন্ট',
                    color: CHART_COLORS.incomeDark,
                    gradientTo: CHART_COLORS.incomeLight,
                  },
                ]}
                valueFormat="count"
                showLegend={false}
                height={160}
              />
            ) : (
              <HorizontalBarChart
                items={resultAnalytics.topPerformers}
                valueFormat="count"
                emptyMessage="ম্যান অব দ্য ম্যাচ তথ্য যুক্ত হলে এখানে দেখাবে"
              />
            )}
          </div>
        </section>
      )}

      {/* Styled Points Table Band (Upcoming & Results) */}
      {!loading && (tab === 'upcoming' || tab === 'results') && (
        <section className="list-card overflow-hidden rounded-[22px]">
          <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="h-4 w-4 shrink-0 text-[#059669]" />
              <h2 className="truncate text-sm font-bold text-[#10231C]">
                {featuredTournament ? `${featuredTournament.name} · পয়েন্ট টেবিল` : 'টুর্নামেন্ট পয়েন্ট টেবিল'}
              </h2>
            </div>
            <Link
              to={featuredTournament ? `/sports/tournaments/${featuredTournament.id}/table` : '/sports/tournaments'}
              className="shrink-0 text-xs font-bold text-[#059669] hover:underline"
            >
              {featuredTournament ? 'পূর্ণ টেবিল' : 'টুর্নামেন্ট'}
            </Link>
          </div>
          <div className="grid grid-cols-[26px_minmax(0,1fr)_32px_32px_32px_32px_38px] items-center gap-1.5 bg-[#064E3B] px-4 py-2 text-[11px] font-bold text-emerald-50">
            <span className="text-center">#</span>
            <span>দল</span>
            <span className="text-center">ম্যা</span>
            <span className="text-center">জ</span>
            <span className="text-center">ড্র</span>
            <span className="text-center">হা</span>
            <span className="text-right">প.</span>
          </div>
          {featuredStandings.length > 0 ? (
            <div className="divide-y divide-[#10231C]/8">
              {featuredStandings.map((row) => (
                <div
                  key={row.entryId}
                  className="grid grid-cols-[26px_minmax(0,1fr)_32px_32px_32px_32px_38px] items-center gap-1.5 bg-white px-4 py-2.5 text-xs"
                >
                  <span className="text-center font-bold tabular-nums text-[#47635A]">{toBanglaDigits(row.rank)}</span>
                  <span className="truncate font-bold text-[#10231C]">{row.teamName}</span>
                  <span className="text-center tabular-nums text-[#47635A]">{toBanglaDigits(row.played)}</span>
                  <span className="text-center font-bold tabular-nums text-[#059669]">{toBanglaDigits(row.won)}</span>
                  <span className="text-center tabular-nums text-[#47635A]">{toBanglaDigits(row.drawn)}</span>
                  <span className="text-center tabular-nums text-rose-700">{toBanglaDigits(row.lost)}</span>
                  <span className="text-right font-extrabold tabular-nums text-[#065F46]">{toBanglaDigits(row.points)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-4 py-3 text-center text-xs text-[#47635A]">
              টুর্নামেন্টের ম্যাচ সম্পন্ন হলে পয়েন্ট টেবিল স্বয়ংক্রিয়ভাবে এখানে সাজানো থাকবে।
            </div>
          )}
        </section>
      )}

      {/* Bottom Sheet Forms */}
      <PlayerFormSheet
        open={playerSheetOpen}
        onClose={() => setPlayerSheetOpen(false)}
        onSaved={(msg) => onToast('success', msg)}
      />
      <TeamFormSheet
        open={teamSheetOpen}
        onClose={() => setTeamSheetOpen(false)}
        onSaved={(msg, created) => {
          onToast('success', msg);
          if (created) navigate(`/sports/teams/${created.id}`);
        }}
      />
      <MatchFormSheet
        open={matchSheetOpen}
        onClose={() => setMatchSheetOpen(false)}
        onSaved={(msg, created) => {
          onToast('success', msg);
          if (created) navigate(`/sports/matches/${created.id}`);
        }}
      />
    </div>
  );
}
