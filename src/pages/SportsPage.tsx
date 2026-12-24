import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Archive,
  CalendarClock,
  ChevronRight,
  MapPin,
  Plus,
  Search,
  Shield,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react';
import { SkeletonCards } from '../components/SkeletonCards';
import {
  MatchFormSheet,
  PlayerFormSheet,
  TeamFormSheet,
} from '../components/SportsFormSheets';
import { useMembers } from '../context/MembersContext';
import { useSports } from '../context/SportsContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import {
  MATCH_OUTCOME_META,
  MATCH_STATUS_META,
  MATCH_TYPE_META,
  MatchStatus,
  PLAYER_STATUS_META,
  buildMatchDisplayTitle,
  calculateTeamSummary,
  getEffectiveMatchStatus,
} from '../types/sports';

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

  const [search, setSearch] = useState('');
  const [showArchivedTeams, setShowArchivedTeams] = useState(false);
  const [showRemovedPlayers, setShowRemovedPlayers] = useState(false);

  const [playerSheetOpen, setPlayerSheetOpen] = useState(false);
  const [teamSheetOpen, setTeamSheetOpen] = useState(false);
  const [matchSheetOpen, setMatchSheetOpen] = useState(false);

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
      ? 'খেলোয়াড়'
      : tab === 'teams'
        ? 'দল'
        : 'ম্যাচ';

  return (
    <div className="space-y-4">
      {/* Header + Add */}
      <div className="glass-surface flex items-center justify-between gap-3 rounded-[22px] p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-[#10231C]">খেলা</h1>
            <p className="truncate text-xs text-[#47635A]">
              খেলোয়াড়, দল, ম্যাচের সূচি ও ফলাফল
            </p>
          </div>
        </div>
        {canEditSports && (
          <button
            type="button"
            onClick={handleAddClick}
            className="tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full bg-[#059669] px-4 text-sm font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-[#065F46]"
          >
            <Plus className="h-4 w-4" />
            <span>{addButtonLabel}</span>
          </button>
        )}
      </div>

      {/* Filter Chips (URL-backed, scrollable row on mobile so labels never clip) */}
      <div className="-mx-1 flex gap-2 overflow-x-auto no-scrollbar px-1 pb-1">
        {TAB_ITEMS.map((item) => {
          const active = tab === item.key;
          return (
            <Link
              key={item.key}
              to={item.to}
              className={`tap-scale inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full px-4 text-sm font-bold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#059669] text-white shadow-sm shadow-emerald-600/20'
                  : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* Hero Card: Next Upcoming Match (ONLY on upcoming tab) */}
      {tab === 'upcoming' &&
        (nextUpcomingMatch ? (
          <Link
            to={`/sports/matches/${nextUpcomingMatch.id}`}
            className="tap-scale block overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-white shadow-lg shadow-emerald-700/20"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
                <CalendarClock className="h-3.5 w-3.5" />
                <span>পরবর্তী ম্যাচ · {nextUpcomingMatch.sport}</span>
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">
                {MATCH_STATUS_META[getEffectiveMatchStatus(nextUpcomingMatch)].label}
              </span>
            </div>

            <p className="mt-3 text-xl font-bold leading-snug sm:text-2xl">
              {nextUpcomingMatch.teamName} <span className="text-emerald-200">বনাম</span>{' '}
              {nextUpcomingMatch.opponent}
            </p>

            <div className="mt-3 space-y-1 text-sm text-emerald-50">
              <p className="font-semibold tabular-nums">
                {formatMeetingDateTimeBnEn(nextUpcomingMatch.dateTime)}
              </p>
              <p className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0" />
                <span className="truncate">{nextUpcomingMatch.venue}</span>
              </p>
            </div>
          </Link>
        ) : (
          <div className="glass-surface rounded-[22px] p-5 text-center">
            <p className="text-sm font-bold text-[#10231C]">কোনো আসন্ন ম্যাচ নির্ধারিত নেই</p>
            <p className="mt-1 text-xs text-[#47635A]">
              {canEditSports
                ? 'নতুন ম্যাচ যোগ করতে উপরের "+ ম্যাচ" বাটনে ট্যাপ করুন।'
                : 'নতুন ম্যাচ নির্ধারিত হলে এখানে দেখা যাবে।'}
            </p>
          </div>
        ))}

      {/* Search */}
      <div className="list-card flex min-h-[48px] items-center gap-2.5 rounded-full px-4">
        <Search className="h-4 w-4 shrink-0 text-[#059669]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="খেলোয়াড়, দল বা প্রতিপক্ষ খুঁজুন…"
          className="w-full min-w-0 bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none"
        />
      </div>

      {/* Toggle archived / removed where relevant */}
      {tab === 'teams' && teams.some((t) => t.archived) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowArchivedTeams((v) => !v)}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-xs font-semibold text-[#47635A]"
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
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-xs font-semibold text-[#47635A]"
          >
            <span>{showRemovedPlayers ? 'বাদ দেওয়া খেলোয়াড় লুকান' : 'বাদ দেওয়া খেলোয়াড় দেখুন'}</span>
          </button>
        </div>
      )}

      {/* Loading */}
      {loading ? (
        <SkeletonCards count={3} />
      ) : tab === 'upcoming' ? (
        upcomingMatches.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-sm font-bold text-[#10231C]">কোনো আসন্ন ম্যাচ নেই</p>
            <p className="mt-1 text-xs text-[#47635A]">
              {canEditSports
                ? 'নতুন ম্যাচ সূচি যোগ করতে উপরের বাটনে ট্যাপ করুন।'
                : 'বর্তমানে কোনো আসন্ন বা বাতিল ম্যাচ তালিকায় নেই।'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
            {upcomingMatches.map((m) => {
              const eff = getEffectiveMatchStatus(m);
              const statusMeta = MATCH_STATUS_META[eff];
              return (
                <Link
                  key={m.id}
                  to={`/sports/matches/${m.id}`}
                  className="list-card card-hover tap-scale flex h-full flex-col rounded-[22px] p-4 transition-colors hover:bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
                        {m.sport}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#47635A]">
                        {MATCH_TYPE_META[m.matchType]?.label}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <p className="mt-2.5 text-base font-bold text-[#10231C]">
                    {buildMatchDisplayTitle(m)}
                  </p>
                  <p className="mt-1 text-xs font-semibold tabular-nums text-[#47635A]">
                    {formatMeetingDateTimeBnEn(m.dateTime)}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[#47635A]">
                    <span className="flex min-w-0 items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-600" />
                      <span className="truncate">{m.venue}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </div>
                  {(eff === MatchStatus.CANCELLED || eff === MatchStatus.POSTPONED) && m.statusReason && (
                    <p className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
                      কারণ: {m.statusReason}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        )
      ) : tab === 'results' ? (
        resultMatches.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-sm font-bold text-[#10231C]">এখনো কোনো ফলাফল নেই</p>
            <p className="mt-1 text-xs text-[#47635A]">
              ম্যাচ শেষ হওয়ার পর ফলাফল সংরক্ষণ করলে এখানে দেখা যাবে।
            </p>
          </div>
        ) : (
          <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
            {resultMatches.map((m) => {
              const outMeta = m.result ? MATCH_OUTCOME_META[m.result.outcome] : null;
              return (
                <Link
                  key={m.id}
                  to={`/sports/matches/${m.id}`}
                  className="list-card card-hover tap-scale flex h-full flex-col rounded-[22px] p-4 transition-colors hover:bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
                      {m.sport}
                    </span>
                    {outMeta && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${outMeta.badgeBg} ${outMeta.badgeText}`}
                      >
                        {outMeta.label}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-base font-bold text-[#10231C]">
                    {buildMatchDisplayTitle(m)}
                  </p>

                  {m.result && (
                    <p className="mt-1 text-sm font-bold tabular-nums text-[#065F46]">
                      {m.result.ourScore}{' '}
                      <span className="font-normal text-[#47635A]">বনাম</span>{' '}
                      {m.result.opponentScore}
                    </p>
                  )}

                  <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#47635A]">
                    <span className="truncate tabular-nums">
                      {formatMeetingDateTimeBnEn(m.dateTime)}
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
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-sm font-bold text-[#10231C]">এখনো কোনো খেলোয়াড় নেই</p>
            <p className="mt-1 text-xs text-[#47635A]">
              {canEditSports
                ? 'সদস্য তালিকা থেকে খেলোয়াড় যুক্ত করতে "+ খেলোয়াড়" বাটনে ট্যাপ করুন।'
                : 'ক্রীড়া সম্পাদক খেলোয়াড় যুক্ত করলে এখানে দেখা যাবে।'}
            </p>
          </div>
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
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-orange-100 text-base font-bold text-orange-700">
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
                      <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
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

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#059669] text-sm font-bold tabular-nums text-white shadow-xs">
                    {p.jerseyNumber}
                  </div>
                </Link>
              );
            })}
          </div>
        )
      ) : filteredTeams.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <p className="text-sm font-bold text-[#10231C]">এখনো কোনো দল তৈরি হয়নি</p>
          <p className="mt-1 text-xs text-[#47635A]">
            {canEditSports
              ? 'নতুন দল তৈরি করতে "+ দল" বাটনে ট্যাপ করুন।'
              : 'ক্রীড়া সম্পাদক দল তৈরি করলে এখানে দেখা যাবে।'}
          </p>
        </div>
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
                      style={{ backgroundColor: t.color || '#EA580C' }}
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
                          <Users className="h-3 w-3" /> {squadCount} জন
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
                      জয় {summary.wins}
                    </span>
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800">
                      হার {summary.losses}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                      ড্র {summary.draws}
                    </span>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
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
