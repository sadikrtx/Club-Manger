import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Calendar,
  ExternalLink,
  Flag,
  History,
  MapPin,
  Pencil,
  Trophy,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { FixtureFormSheet } from '../components/TournamentFormSheets';
import { useSports } from '../context/SportsContext';
import { useTournament } from '../context/TournamentContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { toEnglishDigits } from '../lib/members';
import {
  isCricketSport,
  isFootballSport,
  type MatchSquadEntry,
} from '../types/sports';
import {
  TOURNAMENT_FIXTURE_STATUS_META,
  TOURNAMENT_STAGE_META,
  getFixtureTeamNameById,
  getFixtureWinnerEntryId,
  parseScoreLeadingInt,
  type TournamentFixtureOutcome,
  type TournamentPlayerStat,
} from '../types/tournament';

function formatMsBnEn(ms: number): string {
  if (!ms) return '';
  const dt = new Date(ms);
  const months = [
    'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
    'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
  ];
  const hh = dt.getHours();
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const period =
    hh >= 5 && hh < 12 ? 'সকাল' : hh >= 12 && hh < 15 ? 'দুপুর' : hh >= 15 && hh < 18 ? 'বিকাল' : hh >= 18 && hh < 20 ? 'সন্ধ্যা' : 'রাত';
  return `${dt.getDate()} ${months[dt.getMonth()]} ${dt.getFullYear()}, ${period} ${h12}:${mm}`;
}

function parseOptionalNonNegInt(str: string): number | null {
  const cleaned = toEnglishDigits(str || '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.floor(num);
}

export function TournamentFixtureDetailPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { tournamentId, fixtureId } = useParams<{
    tournamentId: string;
    fixtureId: string;
  }>();
  const { activePlayers } = useSports();
  const {
    canEditTournament,
    getTournamentById,
    getTeamsForTournament,
    getFixtureById,
    cancelFixture,
    recordWalkover,
    saveFixtureResult,
  } = useTournament();

  const tournament = tournamentId ? getTournamentById(tournamentId) : undefined;
  const teams = tournament ? getTeamsForTournament(tournament.id) : [];
  const fixture = fixtureId ? getFixtureById(fixtureId) : undefined;

  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [walkoverOpen, setWalkoverOpen] = useState(false);
  const [walkoverWinner, setWalkoverWinner] = useState('');
  const [walkoverReason, setWalkoverReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Result sheet state
  const [resultOpen, setResultOpen] = useState(false);
  const [homeScore, setHomeScore] = useState('');
  const [awayScore, setAwayScore] = useState('');
  const [outcome, setOutcome] = useState<TournamentFixtureOutcome>('home_win');
  const [outcomeTouched, setOutcomeTouched] = useState(false);
  const [tieBreakWinner, setTieBreakWinner] = useState('');
  const [tieBreakNote, setTieBreakNote] = useState('');
  const [winMarginNote, setWinMarginNote] = useState('');
  const [motmPlayerId, setMotmPlayerId] = useState('');
  const [topPerformerText, setTopPerformerText] = useState('');
  const [summary, setSummary] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [statsMap, setStatsMap] = useState<
    Record<string, { runs: string; wickets: string; goals: string }>
  >({});
  const [resultError, setResultError] = useState<string | null>(null);
  const [resultBusy, setResultBusy] = useState(false);

  // Club players participating in this fixture (home club team and/or away club team)
  const fixtureClubPlayers = useMemo(() => {
    if (!fixture) return [];
    const sKey = fixture.sport.trim().toLowerCase();
    const clubIds = new Set<string>();
    if (fixture.homeTeamKind === 'club' && fixture.homeClubTeamId) {
      clubIds.add(fixture.homeClubTeamId);
    }
    if (fixture.awayTeamKind === 'club' && fixture.awayClubTeamId) {
      clubIds.add(fixture.awayClubTeamId);
    }
    if (clubIds.size === 0) return [];
    return activePlayers
      .filter(
        (p) =>
          p.sport.trim().toLowerCase() === sKey &&
          clubIds.has(p.teamId),
      )
      .sort((a, b) => a.memberName.localeCompare(b.memberName));
  }, [activePlayers, fixture]);

  // Auto-suggest outcome from scores for new result
  useEffect(() => {
    if (!resultOpen || outcomeTouched || !fixture) return;
    if (!isCricketSport(fixture.sport) && !isFootballSport(fixture.sport)) return;
    const h = parseScoreLeadingInt(homeScore);
    const a = parseScoreLeadingInt(awayScore);
    if (h === null || a === null) return;
    if (h > a) setOutcome('home_win');
    else if (a > h) setOutcome('away_win');
    else setOutcome('draw');
  }, [resultOpen, outcomeTouched, fixture, homeScore, awayScore]);

  if (!tournament || !fixture) {
    return (
      <div className="space-y-4">
        <Link
          to={tournamentId ? `/sports/tournaments/${tournamentId}` : '/sports/tournaments'}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          ম্যাচটি পাওয়া যায়নি।
        </div>
      </div>
    );
  }

  const isCricket = isCricketSport(fixture.sport);
  const isFootball = isFootballSport(fixture.sport);
  const isKnockout = fixture.stage !== 'league';
  const hasClubTeam = Boolean(
    (fixture.homeTeamKind === 'club' && fixture.homeClubTeamId) ||
      (fixture.awayTeamKind === 'club' && fixture.awayClubTeamId),
  );
  const teamsAssigned = Boolean(fixture.homeEntryId && fixture.awayEntryId);
  const fMeta = TOURNAMENT_FIXTURE_STATUS_META[fixture.status];
  const winnerId = getFixtureWinnerEntryId(fixture);
  const winnerName = getFixtureTeamNameById(fixture, winnerId);

  const openResultSheet = () => {
    const r = fixture.result;
    setHomeScore(r?.homeScore || '');
    setAwayScore(r?.awayScore || '');
    setOutcome(r?.outcome || 'home_win');
    setOutcomeTouched(Boolean(r));
    setTieBreakWinner(r?.tieBreakWinnerEntryId || '');
    setTieBreakNote(r?.tieBreakNote || '');
    setWinMarginNote(r?.winMarginNote || '');
    setMotmPlayerId(r?.manOfTheMatchPlayerId || '');
    setTopPerformerText(r?.topPerformerText || '');
    setSummary(r?.summary || '');
    setCorrectionReason('');
    const nextStats: Record<string, { runs: string; wickets: string; goals: string }> = {};
    for (const p of fixtureClubPlayers) {
      const existingStat = r?.playerStats?.find((s) => s.playerId === p.id);
      nextStats[p.id] = {
        runs:
          existingStat && existingStat.runs !== null && existingStat.runs !== undefined
            ? String(existingStat.runs)
            : '',
        wickets:
          existingStat &&
          existingStat.wickets !== null &&
          existingStat.wickets !== undefined
            ? String(existingStat.wickets)
            : '',
        goals:
          existingStat && existingStat.goals !== null && existingStat.goals !== undefined
            ? String(existingStat.goals)
            : '',
      };
    }
    setStatsMap(nextStats);
    setResultError(null);
    setResultOpen(true);
  };

  const handleSaveResult = async (e: FormEvent) => {
    e.preventDefault();
    setResultError(null);
    if (!homeScore.trim() || !awayScore.trim()) {
      setResultError('দুই দলের স্কোর লিখুন।');
      return;
    }
    if (isKnockout && outcome === 'draw' && !tieBreakWinner) {
      setResultError('নকআউট ম্যাচে ড্র হলে টাই-ব্রেকার বিজয়ী দল নির্বাচন করুন।');
      return;
    }
    if (fixture.resultSaved && !correctionReason.trim()) {
      setResultError('ফলাফল সংশোধনের কারণ লেখা বাধ্যতামূলক।');
      return;
    }

    const playerStats: TournamentPlayerStat[] = [];
    const squadForLinkedMatch: MatchSquadEntry[] = [];

    for (const p of fixtureClubPlayers) {
      const row = statsMap[p.id] || { runs: '', wickets: '', goals: '' };
      const runs = isCricket ? parseOptionalNonNegInt(row.runs) : null;
      const wickets = isCricket ? parseOptionalNonNegInt(row.wickets) : null;
      const goals = isFootball ? parseOptionalNonNegInt(row.goals) : null;
      const teamEntryId =
        p.teamId === fixture.homeClubTeamId
          ? fixture.homeEntryId
          : p.teamId === fixture.awayClubTeamId
            ? fixture.awayEntryId
            : '';

      if (runs !== null || wickets !== null || goals !== null || p.id === motmPlayerId) {
        playerStats.push({
          playerId: p.id,
          memberName: p.memberName,
          teamEntryId,
          runs,
          wickets,
          goals,
        });
        squadForLinkedMatch.push({
          playerId: p.id,
          memberId: p.memberId,
          playerName: p.memberName,
          jerseyNumber: p.jerseyNumber,
          position: p.position,
          role: 'xi',
          isCaptain: false,
        });
      }
    }

    const motmPlayer = fixtureClubPlayers.find((p) => p.id === motmPlayerId);

    setResultBusy(true);
    try {
      await saveFixtureResult(tournament, fixture, {
        homeScore,
        awayScore,
        outcome,
        tieBreakWinnerEntryId: outcome === 'draw' ? tieBreakWinner : '',
        tieBreakNote: outcome === 'draw' ? tieBreakNote : '',
        winMarginNote,
        manOfTheMatchPlayerId: motmPlayerId,
        manOfTheMatchName: motmPlayer?.memberName || '',
        topPerformerText,
        summary,
        playerStats,
        squadForLinkedMatch,
        correctionReason: fixture.resultSaved ? correctionReason : '',
      });
      onToast(
        'success',
        fixture.resultSaved
          ? 'ফলাফল সংশোধন করা হয়েছে। পয়েন্ট টেবিল ও পরিসংখ্যান আপডেট হয়েছে।'
          : 'ফলাফল সংরক্ষণ করা হয়েছে।',
      );
      setResultOpen(false);
    } catch (err) {
      setResultError(err instanceof Error ? err.message : 'ফলাফল সংরক্ষণ হয়নি।');
    } finally {
      setResultBusy(false);
    }
  };

  const handleWalkover = async (e: FormEvent) => {
    e.preventDefault();
    if (!walkoverWinner) {
      onToast('error', 'জয়ী দল নির্বাচন করুন।');
      return;
    }
    if (!walkoverReason.trim()) {
      onToast('error', 'ওয়াকওভারের কারণ লিখুন।');
      return;
    }
    setActionBusy(true);
    try {
      await recordWalkover(tournament, fixture, walkoverWinner, walkoverReason);
      onToast('success', 'ওয়াকওভার সংরক্ষণ করা হয়েছে।');
      setWalkoverOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelReason.trim()) {
      onToast('error', 'বাতিলের কারণ লিখুন।');
      return;
    }
    setActionBusy(true);
    try {
      await cancelFixture(fixture, cancelReason);
      onToast('success', 'ম্যাচটি বাতিল করা হয়েছে।');
      setCancelOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'বাতিল করা যায়নি।');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/sports/tournaments/${tournament.id}`}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>সূচিতে ফিরুন</span>
        </Link>
        {canEditTournament && !fixture.resultSaved && !fixture.walkover && fixture.status !== 'cancelled' && (
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 text-xs font-bold text-[#10231C]"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>সম্পাদনা</span>
          </button>
        )}
      </div>

      {/* Match Header Card */}
      <section className="rounded-[26px] bg-gradient-to-br from-emerald-600 via-emerald-600 to-amber-600 p-5 text-white shadow-lg shadow-emerald-600/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
              {fixture.stage === 'league'
                ? `লিগ · রাউন্ড ${fixture.roundNumber}`
                : TOURNAMENT_STAGE_META[fixture.stage].label}
            </span>
            {fixture.walkover && (
              <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                ওয়াকওভার
              </span>
            )}
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${fMeta.badgeBg} ${fMeta.badgeText}`}
          >
            {fMeta.label}
          </span>
        </div>

        <h1 className="mt-3 text-xl font-bold leading-snug">
          {fixture.homeTeamName || 'নির্ধারিত হয়নি'}{' '}
          <span className="text-emerald-200">VS</span>{' '}
          {fixture.awayTeamName || 'নির্ধারিত হয়নি'}
        </h1>

        {fixture.resultSaved && fixture.result && (
          <div className="mt-3 rounded-2xl bg-white/15 px-4 py-3 text-center">
            <p className="text-2xl font-extrabold tabular-nums">
              {fixture.result.homeScore} — {fixture.result.awayScore}
            </p>
            <p className="mt-1 text-xs font-bold text-emerald-50">
              {winnerName
                ? `জয়ী: ${winnerName}${
                    fixture.result.tieBreakNote
                      ? ` (${fixture.result.tieBreakNote})`
                      : ''
                  }`
                : fixture.result.outcome === 'draw'
                  ? 'ম্যাচ ড্র'
                  : ''}
              {fixture.result.winMarginNote ? ` · ${fixture.result.winMarginNote}` : ''}
            </p>
          </div>
        )}

        {fixture.walkover && winnerName && (
          <div className="mt-3 rounded-2xl bg-amber-400/25 px-4 py-3 text-xs font-bold text-white">
            ওয়াকওভার জয়ী: {winnerName}
            {fixture.statusReason ? ` — কারণ: ${fixture.statusReason}` : ''}
          </div>
        )}

        <div className="mt-3 space-y-1 text-xs text-emerald-50">
          <p className="flex items-center gap-1.5 tabular-nums">
            <Calendar className="h-3.5 w-3.5" />
            {fixture.dateTime
              ? formatMeetingDateTimeBnEn(fixture.dateTime)
              : 'তারিখ ও সময় এখনো নির্ধারিত হয়নি'}
          </p>
          {fixture.venue && (
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              {fixture.venue}
            </p>
          )}
        </div>
      </section>

      {/* Link to real Prompt 8 Match Record */}
      {fixture.linkedMatchId && hasClubTeam && (
        <Link
          to={`/sports/matches/${fixture.linkedMatchId}`}
          className="list-card tap-scale flex min-h-[54px] items-center justify-between gap-3 rounded-[20px] px-4 text-sm font-bold text-emerald-800"
        >
          <span>ক্লাব ম্যাচ পেজ (স্কোয়াড, ছবি ও ম্যাচ খরচ)</span>
          <ExternalLink className="h-4 w-4 shrink-0" />
        </Link>
      )}

      {/* Action Buttons for Sports Editor */}
      {canEditTournament && teamsAssigned && fixture.status !== 'cancelled' && (
        <div className="flex flex-wrap gap-2">
          {!fixture.walkover && (
            <button
              type="button"
              onClick={openResultSheet}
              className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white"
            >
              <Trophy className="h-4 w-4" />
              <span>{fixture.resultSaved ? 'ফলাফল সংশোধন করুন' : 'ফলাফল লিখুন'}</span>
            </button>
          )}
          {!fixture.resultSaved && !fixture.walkover && (
            <>
              <button
                type="button"
                onClick={() => {
                  setWalkoverWinner(fixture.homeEntryId);
                  setWalkoverReason('');
                  setWalkoverOpen(true);
                }}
                className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-900"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>ওয়াকওভার</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCancelReason('');
                  setCancelOpen(true);
                }}
                className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-700"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>বাতিল</span>
              </button>
            </>
          )}
        </div>
      )}

      {fixture.status === 'cancelled' && fixture.statusReason && (
        <div className="rounded-[20px] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <strong>বাতিলের কারণ:</strong> {fixture.statusReason}
        </div>
      )}

      {/* Result Details */}
      {fixture.resultSaved && fixture.result && (
        <section className="list-card space-y-3 rounded-[22px] p-4">
          <h2 className="text-sm font-bold text-[#10231C]">ফলাফলের বিবরণ</h2>

          {fixture.result.manOfTheMatchName && (
            <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">
              ম্যান অব দ্য ম্যাচ: {fixture.result.manOfTheMatchName}
            </div>
          )}

          {!hasClubTeam && fixture.result.topPerformerText && (
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm font-semibold text-[#10231C]">
              সেরা পারফরমার: {fixture.result.topPerformerText}
            </div>
          )}

          {fixture.result.summary && (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#47635A]">
              {fixture.result.summary}
            </p>
          )}

          {fixture.result.playerStats && fixture.result.playerStats.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#47635A]">খেলোয়াড়ের পরিসংখ্যান</p>
              {fixture.result.playerStats.map((ps) => {
                const parts: string[] = [];
                if (ps.runs !== null && ps.runs !== undefined) parts.push(`রান ${ps.runs}`);
                if (ps.wickets !== null && ps.wickets !== undefined) {
                  parts.push(`উইকেট ${ps.wickets}`);
                }
                if (ps.goals !== null && ps.goals !== undefined) parts.push(`গোল ${ps.goals}`);
                if (parts.length === 0) return null;
                return (
                  <div
                    key={ps.playerId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-[#10231C]">{ps.memberName}</span>
                    <span className="font-semibold tabular-nums text-emerald-700">
                      {parts.join(' · ')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Correction History (Always visible when corrected) */}
      {fixture.result?.corrections && fixture.result.corrections.length > 0 && (
        <section className="list-card space-y-2.5 rounded-[22px] p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-emerald-800">
            <History className="h-4 w-4" />
            <span>সংশোধনের ইতিহাস ({fixture.result.corrections.length})</span>
          </h2>
          {fixture.result.corrections.map((c, idx) => (
            <div
              key={`${c.changedAtMs}_${idx}`}
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950"
            >
              <p className="font-bold">{c.summary}</p>
              <p className="mt-0.5 text-emerald-900">কারণ: {c.reason}</p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                {c.changedByName} · {formatMsBnEn(c.changedAtMs)}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Fixture Edit Sheet */}
      <FixtureFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        tournament={tournament}
        teams={teams}
        existing={fixture}
        onSaved={(msg) => onToast('success', msg)}
      />

      {/* Result Entry / Correction Sheet */}
      <BottomSheet
        open={resultOpen}
        onClose={() => {
          if (!resultBusy) setResultOpen(false);
        }}
        title={fixture.resultSaved ? 'ফলাফল সংশোধন' : 'ম্যাচের ফলাফল লিখুন'}
        subtitle="ফাঁকা ঘর মানে রেকর্ড করা হয়নি — কখনো 0 হিসেবে গণনা হবে না।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setResultOpen(false)}
              disabled={resultBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="trn-result-form"
              disabled={resultBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60"
            >
              {resultBusy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="trn-result-form" onSubmit={handleSaveResult} className="space-y-4 pb-2" noValidate>
          {resultError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {resultError}
            </div>
          )}

          {fixture.resultSaved && (
            <div>
              <label htmlFor="res-corr" className="mb-1 block text-xs font-bold text-rose-700">
                সংশোধনের কারণ *
              </label>
              <input
                id="res-corr"
                type="text"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="যেমন: স্কোরকার্ড মিলিয়ে রান সংশোধন"
                className="min-h-[48px] w-full rounded-2xl border border-rose-300 bg-rose-50/40 px-4 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="res-home" className="mb-1 block text-xs font-semibold text-[#10231C]">
                {fixture.homeTeamName} স্কোর *
              </label>
              <input
                id="res-home"
                type="text"
                value={homeScore}
                onChange={(e) => setHomeScore(e.target.value)}
                placeholder={isCricket ? 'যেমন: 145/6' : 'যেমন: 2'}
                className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-bold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="res-away" className="mb-1 block text-xs font-semibold text-[#10231C]">
                {fixture.awayTeamName} স্কোর *
              </label>
              <input
                id="res-away"
                type="text"
                value={awayScore}
                onChange={(e) => setAwayScore(e.target.value)}
                placeholder={isCricket ? 'যেমন: 132/8' : 'যেমন: 1'}
                className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-[#10231C]">ফলাফল</p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'home_win' as const, label: `${fixture.homeTeamName.slice(0, 10)} জয়` },
                { key: 'away_win' as const, label: `${fixture.awayTeamName.slice(0, 10)} জয়` },
                { key: 'draw' as const, label: 'ড্র' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setOutcomeTouched(true);
                    setOutcome(opt.key);
                  }}
                  className={`tap-scale min-h-[44px] rounded-xl border px-2 text-xs font-bold ${
                    outcome === opt.key
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#10231C]/15 bg-white text-[#47635A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {isKnockout && outcome === 'draw' && (
            <div className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
              <p className="text-xs font-bold text-amber-900">
                নকআউট টাই-ব্রেকার (বাধ্যতামূলক)
              </p>
              <select
                value={tieBreakWinner}
                onChange={(e) => setTieBreakWinner(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm font-semibold"
              >
                <option value="">টাই-ব্রেকার বিজয়ী নির্বাচন করুন…</option>
                <option value={fixture.homeEntryId}>{fixture.homeTeamName}</option>
                <option value={fixture.awayEntryId}>{fixture.awayTeamName}</option>
              </select>
              <input
                type="text"
                value={tieBreakNote}
                onChange={(e) => setTieBreakNote(e.target.value)}
                placeholder="যেমন: সুপার ওভারে জয় / পেনাল্টিতে 4-3"
                className="min-h-[46px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="res-margin" className="mb-1 block text-xs font-semibold text-[#47635A]">
              জয়ের ব্যবধান (ঐচ্ছিক)
            </label>
            <input
              id="res-margin"
              type="text"
              value={winMarginNote}
              onChange={(e) => setWinMarginNote(e.target.value)}
              placeholder="যেমন: 13 রানে জয়"
              className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>

          {hasClubTeam && fixtureClubPlayers.length > 0 ? (
            <>
              <div>
                <label htmlFor="res-motm" className="mb-1 block text-xs font-semibold text-[#10231C]">
                  ম্যান অব দ্য ম্যাচ (ঐচ্ছিক)
                </label>
                <select
                  id="res-motm"
                  value={motmPlayerId}
                  onChange={(e) => setMotmPlayerId(e.target.value)}
                  className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-semibold"
                >
                  <option value="">নির্বাচন করুন…</option>
                  {fixtureClubPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.memberName} (#{p.jerseyNumber})
                    </option>
                  ))}
                </select>
              </div>

              {(isCricket || isFootball) && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#10231C]">
                    খেলোয়াড়ের পারফরম্যান্স (ফাঁকা রাখলে গণনা হবে না)
                  </p>
                  <div className="space-y-2">
                    {fixtureClubPlayers.map((p) => {
                      const row = statsMap[p.id] || { runs: '', wickets: '', goals: '' };
                      return (
                        <div
                          key={p.id}
                          className="rounded-xl border border-[#10231C]/10 bg-white p-2.5"
                        >
                          <p className="mb-1.5 text-xs font-bold text-[#10231C]">
                            {p.memberName} <span className="text-[#47635A]">#{p.jerseyNumber}</span>
                          </p>
                          {isCricket ? (
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={row.runs}
                                onChange={(e) =>
                                  setStatsMap((prev) => ({
                                    ...prev,
                                    [p.id]: { ...row, runs: e.target.value },
                                  }))
                                }
                                placeholder="যেমন: রান 42"
                                className="min-h-[42px] rounded-xl border border-[#10231C]/15 px-3 text-xs tabular-nums"
                              />
                              <input
                                type="text"
                                inputMode="numeric"
                                value={row.wickets}
                                onChange={(e) =>
                                  setStatsMap((prev) => ({
                                    ...prev,
                                    [p.id]: { ...row, wickets: e.target.value },
                                  }))
                                }
                                placeholder="যেমন: উইকেট 2"
                                className="min-h-[42px] rounded-xl border border-[#10231C]/15 px-3 text-xs tabular-nums"
                              />
                            </div>
                          ) : (
                            <input
                              type="text"
                              inputMode="numeric"
                              value={row.goals}
                              onChange={(e) =>
                                setStatsMap((prev) => ({
                                  ...prev,
                                  [p.id]: { ...row, goals: e.target.value },
                                }))
                              }
                              placeholder="যেমন: গোল 1"
                              className="min-h-[42px] w-full rounded-xl border border-[#10231C]/15 px-3 text-xs tabular-nums"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div>
              <label htmlFor="res-top" className="mb-1 block text-xs font-semibold text-[#10231C]">
                সেরা পারফরমার (টেক্সট, ঐচ্ছিক)
              </label>
              <input
                id="res-top"
                type="text"
                value={topPerformerText}
                onChange={(e) => setTopPerformerText(e.target.value)}
                placeholder="যেমন: রাফি — 55 রান"
                className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="res-sum" className="mb-1 block text-xs font-semibold text-[#47635A]">
              মন্তব্য / সারসংক্ষেপ (ঐচ্ছিক)
            </label>
            <textarea
              id="res-sum"
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="যেমন: উত্তেজনাপূর্ণ শেষ ওভারে জয়।"
              className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 py-2.5 text-sm"
            />
          </div>
        </form>
      </BottomSheet>

      {/* Walkover Sheet */}
      <BottomSheet
        open={walkoverOpen}
        onClose={() => {
          if (!actionBusy) setWalkoverOpen(false);
        }}
        title="ওয়াকওভার দিন"
        subtitle="জয়ী দল পুরো পয়েন্ট পাবে এবং ম্যাচে ওয়াকওভার ব্যাজ দেখাবে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setWalkoverOpen(false)}
              disabled={actionBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="walkover-form"
              disabled={actionBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-amber-500 text-sm font-bold text-white disabled:opacity-60"
            >
              {actionBusy ? 'সংরক্ষণ হচ্ছে…' : 'নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <form id="walkover-form" onSubmit={handleWalkover} className="space-y-3 pb-2">
          <div>
            <p className="mb-2 text-xs font-semibold text-[#10231C]">জয়ী দল নির্বাচন করুন</p>
            <div className="space-y-2">
              {[
                { id: fixture.homeEntryId, name: fixture.homeTeamName },
                { id: fixture.awayEntryId, name: fixture.awayTeamName },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWalkoverWinner(t.id)}
                  className={`tap-scale min-h-[48px] w-full rounded-2xl border px-4 text-left text-sm font-bold ${
                    walkoverWinner === t.id
                      ? 'border-amber-500 bg-amber-100 text-amber-950'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={2}
            value={walkoverReason}
            onChange={(e) => setWalkoverReason(e.target.value)}
            placeholder="যেমন: প্রতিপক্ষ দল মাঠে উপস্থিত হয়নি"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm"
          />
        </form>
      </BottomSheet>

      {/* Cancel Fixture Sheet */}
      <BottomSheet
        open={cancelOpen}
        onClose={() => {
          if (!actionBusy) setCancelOpen(false);
        }}
        title="ম্যাচ বাতিল করুন"
        subtitle="ম্যাচ মুছে ফেলা হয় না — কারণসহ বাতিল হিসেবে সংরক্ষিত থাকে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              disabled={actionBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="submit"
              form="cancel-fix-form"
              disabled={actionBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 text-sm font-bold text-white disabled:opacity-60"
            >
              {actionBusy ? 'হচ্ছে…' : 'বাতিল করুন'}
            </button>
          </div>
        }
      >
        <form id="cancel-fix-form" onSubmit={handleCancel} className="pb-2">
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="যেমন: বৃষ্টির কারণে খেলা সম্ভব হয়নি"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm"
          />
        </form>
      </BottomSheet>
    </div>
  );
}
