import type { Timestamp } from 'firebase/firestore';
import { isCricketSport, isFootballSport } from './sports';

export enum TournamentFormat {
  LEAGUE = 'league',
  KNOCKOUT = 'knockout',
  LEAGUE_KNOCKOUT = 'league_knockout',
}

export const TOURNAMENT_FORMAT_META: Record<
  TournamentFormat,
  { label: string; shortLabel: string; description: string }
> = {
  [TournamentFormat.LEAGUE]: {
    label: 'লিগ',
    shortLabel: 'লিগ',
    description: 'সব দল একে অপরের সাথে খেলে, পয়েন্ট টেবিলে র‍্যাঙ্কিং হয়।',
  },
  [TournamentFormat.KNOCKOUT]: {
    label: 'নকআউট',
    shortLabel: 'নকআউট',
    description: 'হারলেই বাদ — সেমিফাইনাল ও ফাইনালের মাধ্যমে চ্যাম্পিয়ন নির্ধারণ।',
  },
  [TournamentFormat.LEAGUE_KNOCKOUT]: {
    label: 'লিগ + নকআউট',
    shortLabel: 'লিগ + নকআউট',
    description: 'প্রথমে লিগ পর্ব, তারপর সেরা ২ বা ৪ দল নিয়ে সেমিফাইনাল ও ফাইনাল।',
  },
};

export enum TournamentStatus {
  UPCOMING = 'upcoming',
  ONGOING = 'ongoing',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export const TOURNAMENT_STATUS_META: Record<
  TournamentStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [TournamentStatus.UPCOMING]: {
    label: 'আসন্ন',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  [TournamentStatus.ONGOING]: {
    label: 'চলমান',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
  },
  [TournamentStatus.COMPLETED]: {
    label: 'সম্পন্ন',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [TournamentStatus.CANCELLED]: {
    label: 'বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};

export type TournamentStage = 'league' | 'semi_1' | 'semi_2' | 'final';

export const TOURNAMENT_STAGE_META: Record<TournamentStage, { label: string }> = {
  league: { label: 'লিগ পর্ব' },
  semi_1: { label: 'সেমিফাইনাল ১' },
  semi_2: { label: 'সেমিফাইনাল ২' },
  final: { label: 'ফাইনাল' },
};

export type TournamentFixtureStatus =
  | 'upcoming'
  | 'ongoing'
  | 'completed'
  | 'cancelled';

export const TOURNAMENT_FIXTURE_STATUS_META: Record<
  TournamentFixtureStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  upcoming: {
    label: 'আসন্ন',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  ongoing: {
    label: 'চলমান',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
  },
  completed: {
    label: 'সম্পন্ন',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  cancelled: {
    label: 'বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};

export type TournamentFixtureOutcome = 'home_win' | 'away_win' | 'draw';

export interface TournamentAwards {
  championTeamId: string;
  championName: string;
  runnerUpTeamId: string;
  runnerUpName: string;
  bestPlayerName: string;
  bestPlayerNote: string;
  topRunsName: string;
  topRunsValue: string;
  topWicketsName: string;
  topWicketsValue: string;
  topGoalsName: string;
  topGoalsValue: string;
  finalizedAtMs: number;
}

export const EMPTY_TOURNAMENT_AWARDS: TournamentAwards = {
  championTeamId: '',
  championName: '',
  runnerUpTeamId: '',
  runnerUpName: '',
  bestPlayerName: '',
  bestPlayerNote: '',
  topRunsName: '',
  topRunsValue: '',
  topWicketsName: '',
  topWicketsValue: '',
  topGoalsName: '',
  topGoalsValue: '',
  finalizedAtMs: 0,
};

export interface TournamentRecord {
  id: string;
  name: string;
  sport: string;
  format: TournamentFormat;
  startDate: string; // YYYY-MM-DD
  venue: string;
  entryFee: number; // per team, 0 = free
  fundId: string; // default 'sports'
  prizeText: string;
  status: TournamentStatus;
  cancelReason: string;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  qualifyCount: 2 | 4;
  doubleRound: boolean;
  linkedNoticeId: string;
  awards: TournamentAwards;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TournamentTeamEntryRecord {
  id: string;
  tournamentId: string;
  teamKind: 'club' | 'outside';
  clubTeamId: string; // '' for outside teams
  name: string;
  color: string;
  removed: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TournamentTeamSecretRecord {
  entryId: string;
  tournamentId: string;
  captainName: string;
  captainMobile: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface TournamentPlayerStat {
  playerId: string;
  memberName: string;
  teamEntryId: string;
  runs: number | null;
  wickets: number | null;
  goals: number | null;
}

export interface TournamentResultCorrection {
  reason: string;
  changedBy: string;
  changedByName: string;
  changedAtMs: number;
  summary: string;
}

export interface TournamentFixtureResult {
  homeScore: string;
  awayScore: string;
  outcome: TournamentFixtureOutcome;
  tieBreakWinnerEntryId: string;
  tieBreakNote: string;
  winMarginNote: string;
  manOfTheMatchPlayerId: string;
  manOfTheMatchName: string;
  topPerformerText: string;
  summary: string;
  playerStats: TournamentPlayerStat[];
  enteredBy: string;
  enteredByName: string;
  enteredAtMs: number;
  corrections: TournamentResultCorrection[];
}

export interface TournamentFixtureRecord {
  id: string;
  tournamentId: string;
  sport: string;
  stage: TournamentStage;
  roundNumber: number;
  matchOrder: number;
  homeEntryId: string;
  homeTeamName: string;
  homeTeamKind: '' | 'club' | 'outside';
  homeClubTeamId: string;
  awayEntryId: string;
  awayTeamName: string;
  awayTeamKind: '' | 'club' | 'outside';
  awayClubTeamId: string;
  dateTime: string; // '' or YYYY-MM-DDTHH:mm
  date: string; // '' or YYYY-MM-DD
  venue: string;
  status: TournamentFixtureStatus;
  statusReason: string;
  walkover: boolean;
  walkoverWinnerEntryId: string;
  linkedMatchId: string;
  resultSaved: boolean;
  result?: TournamentFixtureResult | null;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TournamentTableRow {
  rank: number;
  entryId: string;
  teamName: string;
  teamKind: 'club' | 'outside';
  color: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  qualified: boolean;
}

export interface TournamentTopPerformer {
  playerId: string;
  name: string;
  teamName: string;
  value: number;
  matches: number;
}

export interface TournamentTopPerformers {
  topRuns: TournamentTopPerformer[];
  topWickets: TournamentTopPerformer[];
  topGoals: TournamentTopPerformer[];
  topMotm: TournamentTopPerformer[];
}

export const TOURNAMENT_LIMITS = {
  NAME_MAX: 140,
  SPORT_MAX: 40,
  VENUE_MAX: 200,
  PRIZE_MAX: 400,
  TEAM_NAME_MAX: 120,
  CAPTAIN_NAME_MAX: 100,
  MOBILE_MAX: 30,
  REASON_MAX: 300,
  SCORE_MAX: 60,
  NOTE_MAX: 1000,
} as const;

export const TOURNAMENT_EXPENSE_CATEGORIES = [
  'টুর্নামেন্ট খরচ',
  'মাঠ ভাড়া',
  'পুরস্কার',
  'বল কেনা',
  'রেফারি/আম্পায়ার',
  'খাবার',
  'যাতায়াত',
  'মাইক ও সাজসজ্জা',
] as const;

export const TOURNAMENT_INCOME_CATEGORIES = [
  'এন্ট্রি ফি',
  'স্পন্সর/অনুদান',
  'খেলা',
  'অন্যান্য আয়',
] as const;

export function parseScoreLeadingInt(score: string): number | null {
  const cleaned = (score || '')
    .trim()
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  const m = /^\d+/.exec(cleaned);
  return m ? Number(m[0]) : null;
}

export function getFixtureWinnerEntryId(
  fixture: TournamentFixtureRecord,
): string {
  if (fixture.status === 'cancelled' && !fixture.walkover) return '';
  if (fixture.walkover && fixture.walkoverWinnerEntryId) {
    return fixture.walkoverWinnerEntryId;
  }
  if (!fixture.resultSaved || !fixture.result) return '';
  if (fixture.result.outcome === 'home_win') return fixture.homeEntryId;
  if (fixture.result.outcome === 'away_win') return fixture.awayEntryId;
  if (fixture.result.outcome === 'draw' && fixture.result.tieBreakWinnerEntryId) {
    return fixture.result.tieBreakWinnerEntryId;
  }
  return '';
}

export function getFixtureLoserEntryId(
  fixture: TournamentFixtureRecord,
): string {
  const winnerId = getFixtureWinnerEntryId(fixture);
  if (!winnerId) return '';
  if (winnerId === fixture.homeEntryId) return fixture.awayEntryId;
  if (winnerId === fixture.awayEntryId) return fixture.homeEntryId;
  return '';
}

export function getFixtureTeamNameById(
  fixture: TournamentFixtureRecord,
  entryId: string,
): string {
  if (!entryId) return '';
  if (entryId === fixture.homeEntryId) return fixture.homeTeamName;
  if (entryId === fixture.awayEntryId) return fixture.awayTeamName;
  return '';
}

export function hasAnyFixtureResult(fixtures: TournamentFixtureRecord[]): boolean {
  return fixtures.some((f) => f.resultSaved || f.walkover);
}

/**
 * Generates standard round-robin pairs using circle method.
 * If doubleRound is true, adds reverse home/away fixtures in round 2.
 */
export function generateLeaguePairs(
  teams: TournamentTeamEntryRecord[],
  doubleRound: boolean,
): Array<{
  roundNumber: number;
  matchOrder: number;
  home: TournamentTeamEntryRecord;
  away: TournamentTeamEntryRecord;
}> {
  if (teams.length < 2) return [];
  const slots: Array<TournamentTeamEntryRecord | null> = [...teams];
  if (slots.length % 2 === 1) slots.push(null);

  const n = slots.length;
  const totalRounds = n - 1;
  const half = n / 2;
  const firstLeg: Array<{
    roundNumber: number;
    home: TournamentTeamEntryRecord;
    away: TournamentTeamEntryRecord;
  }> = [];

  const rotating = [...slots];
  for (let r = 0; r < totalRounds; r++) {
    for (let i = 0; i < half; i++) {
      const a = rotating[i];
      const b = rotating[n - 1 - i];
      if (!a || !b) continue;
      const flip = r % 2 === 1 && i === 0;
      firstLeg.push({
        roundNumber: r + 1,
        home: flip ? b : a,
        away: flip ? a : b,
      });
    }
    // Rotate keeping index 0 fixed
    const last = rotating.pop()!;
    rotating.splice(1, 0, last);
  }

  const output: Array<{
    roundNumber: number;
    matchOrder: number;
    home: TournamentTeamEntryRecord;
    away: TournamentTeamEntryRecord;
  }> = [];

  let order = 1;
  for (const leg of firstLeg) {
    output.push({
      roundNumber: leg.roundNumber,
      matchOrder: order++,
      home: leg.home,
      away: leg.away,
    });
  }

  if (doubleRound) {
    for (const leg of firstLeg) {
      output.push({
        roundNumber: leg.roundNumber + totalRounds,
        matchOrder: order++,
        home: leg.away,
        away: leg.home,
      });
    }
  }

  return output;
}

/**
 * Calculates point table strictly from completed/walkover league fixtures.
 * Sort: points → wins → goal difference (football) → head-to-head points → team name.
 */
export function calculateTournamentTable(
  tournament: TournamentRecord,
  teams: TournamentTeamEntryRecord[],
  fixtures: TournamentFixtureRecord[],
): TournamentTableRow[] {
  const activeTeams = teams.filter((t) => !t.removed);
  const isFootball = isFootballSport(tournament.sport);
  const pWin = Number.isFinite(tournament.pointsWin) ? tournament.pointsWin : 2;
  const pDraw = Number.isFinite(tournament.pointsDraw) ? tournament.pointsDraw : 1;
  const pLoss = Number.isFinite(tournament.pointsLoss) ? tournament.pointsLoss : 0;

  const map = new Map<string, TournamentTableRow>();
  for (const t of activeTeams) {
    map.set(t.id, {
      rank: 0,
      entryId: t.id,
      teamName: t.name,
      teamKind: t.teamKind,
      color: t.color || '#EA580C',
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      points: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      qualified: false,
    });
  }

  const leagueCompleted = fixtures.filter(
    (f) =>
      f.stage === 'league' &&
      (f.resultSaved || f.walkover) &&
      (f.status !== 'cancelled' || f.walkover),
  );

  // Track head-to-head points per pair
  const h2hPoints = new Map<string, number>();
  const addH2H = (teamId: string, oppId: string, pts: number) => {
    const key = `${teamId}__${oppId}`;
    h2hPoints.set(key, (h2hPoints.get(key) || 0) + pts);
  };

  for (const f of leagueCompleted) {
    const home = map.get(f.homeEntryId);
    const away = map.get(f.awayEntryId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;

    if (f.walkover && f.walkoverWinnerEntryId) {
      if (f.walkoverWinnerEntryId === home.entryId) {
        home.won += 1;
        home.points += pWin;
        away.lost += 1;
        away.points += pLoss;
        addH2H(home.entryId, away.entryId, pWin);
        addH2H(away.entryId, home.entryId, pLoss);
      } else if (f.walkoverWinnerEntryId === away.entryId) {
        away.won += 1;
        away.points += pWin;
        home.lost += 1;
        home.points += pLoss;
        addH2H(away.entryId, home.entryId, pWin);
        addH2H(home.entryId, away.entryId, pLoss);
      }
      continue;
    }

    if (!f.result) continue;

    if (isFootball) {
      const hg = parseScoreLeadingInt(f.result.homeScore);
      const ag = parseScoreLeadingInt(f.result.awayScore);
      if (hg !== null && ag !== null) {
        home.goalsFor += hg;
        home.goalsAgainst += ag;
        away.goalsFor += ag;
        away.goalsAgainst += hg;
      }
    }

    if (f.result.outcome === 'home_win') {
      home.won += 1;
      home.points += pWin;
      away.lost += 1;
      away.points += pLoss;
      addH2H(home.entryId, away.entryId, pWin);
      addH2H(away.entryId, home.entryId, pLoss);
    } else if (f.result.outcome === 'away_win') {
      away.won += 1;
      away.points += pWin;
      home.lost += 1;
      home.points += pLoss;
      addH2H(away.entryId, home.entryId, pWin);
      addH2H(home.entryId, away.entryId, pLoss);
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += pDraw;
      away.points += pDraw;
      addH2H(home.entryId, away.entryId, pDraw);
      addH2H(away.entryId, home.entryId, pDraw);
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    goalDiff: r.goalsFor - r.goalsAgainst,
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (isFootball && b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
    const h2hAB = h2hPoints.get(`${a.entryId}__${b.entryId}`) || 0;
    const h2hBA = h2hPoints.get(`${b.entryId}__${a.entryId}`) || 0;
    if (h2hBA !== h2hAB) return h2hBA - h2hAB;
    return a.teamName.localeCompare(b.teamName);
  });

  const qualifyCount =
    tournament.format === TournamentFormat.LEAGUE_KNOCKOUT
      ? tournament.qualifyCount || 4
      : 0;

  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    qualified:
      qualifyCount > 0 && idx < Math.min(qualifyCount, rows.length),
  }));
}

export function getTableRuleLabel(sport: string): string {
  return isFootballSport(sport)
    ? 'ক্রম: পয়েন্ট → জয় → গোল পার্থক্য → মুখোমুখি ফলাফল → দলের নাম'
    : 'ক্রম: পয়েন্ট → জয় → মুখোমুখি ফলাফল → দলের নাম';
}

/**
 * Calculates top 5 lists strictly from saved player performances & MOTM.
 * Blank (null) stats are never counted as 0.
 */
export function calculateTournamentTopPerformers(
  teams: TournamentTeamEntryRecord[],
  fixtures: TournamentFixtureRecord[],
): TournamentTopPerformers {
  const teamNameMap = new Map(teams.map((t) => [t.id, t.name]));

  const runsMap = new Map<string, TournamentTopPerformer>();
  const wicketsMap = new Map<string, TournamentTopPerformer>();
  const goalsMap = new Map<string, TournamentTopPerformer>();
  const motmMap = new Map<string, TournamentTopPerformer>();

  for (const f of fixtures) {
    if (!f.resultSaved || !f.result || f.walkover || f.status === 'cancelled') {
      continue;
    }

    if (f.result.manOfTheMatchPlayerId && f.result.manOfTheMatchName) {
      const key = f.result.manOfTheMatchPlayerId;
      const existing = motmMap.get(key);
      if (existing) {
        existing.value += 1;
        existing.matches += 1;
      } else {
        motmMap.set(key, {
          playerId: key,
          name: f.result.manOfTheMatchName,
          teamName: '',
          value: 1,
          matches: 1,
        });
      }
    }

    for (const stat of f.result.playerStats || []) {
      if (!stat.playerId || !stat.memberName) continue;
      const tName = stat.teamEntryId ? teamNameMap.get(stat.teamEntryId) || '' : '';

      if (typeof stat.runs === 'number' && Number.isFinite(stat.runs)) {
        const cur = runsMap.get(stat.playerId);
        if (cur) {
          cur.value += stat.runs;
          cur.matches += 1;
        } else {
          runsMap.set(stat.playerId, {
            playerId: stat.playerId,
            name: stat.memberName,
            teamName: tName,
            value: stat.runs,
            matches: 1,
          });
        }
      }

      if (typeof stat.wickets === 'number' && Number.isFinite(stat.wickets)) {
        const cur = wicketsMap.get(stat.playerId);
        if (cur) {
          cur.value += stat.wickets;
          cur.matches += 1;
        } else {
          wicketsMap.set(stat.playerId, {
            playerId: stat.playerId,
            name: stat.memberName,
            teamName: tName,
            value: stat.wickets,
            matches: 1,
          });
        }
      }

      if (typeof stat.goals === 'number' && Number.isFinite(stat.goals)) {
        const cur = goalsMap.get(stat.playerId);
        if (cur) {
          cur.value += stat.goals;
          cur.matches += 1;
        } else {
          goalsMap.set(stat.playerId, {
            playerId: stat.playerId,
            name: stat.memberName,
            teamName: tName,
            value: stat.goals,
            matches: 1,
          });
        }
      }
    }
  }

  const sortTop = (map: Map<string, TournamentTopPerformer>) =>
    Array.from(map.values())
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, 5);

  return {
    topRuns: sortTop(runsMap),
    topWickets: sortTop(wicketsMap),
    topGoals: sortTop(goalsMap),
    topMotm: sortTop(motmMap),
  };
}

export function getChampionFromFixtures(
  tournament: TournamentRecord,
  fixtures: TournamentFixtureRecord[],
  tableRows: TournamentTableRow[],
): {
  championTeamId: string;
  championName: string;
  runnerUpTeamId: string;
  runnerUpName: string;
  finalFixture: TournamentFixtureRecord | null;
  finalScoreText: string;
} {
  if (tournament.format === TournamentFormat.LEAGUE) {
    if (
      tournament.status === TournamentStatus.COMPLETED &&
      tableRows.length >= 1
    ) {
      return {
        championTeamId: tableRows[0].entryId,
        championName: tableRows[0].teamName,
        runnerUpTeamId: tableRows[1]?.entryId || '',
        runnerUpName: tableRows[1]?.teamName || '',
        finalFixture: null,
        finalScoreText: `পয়েন্ট: ${tableRows[0].points}`,
      };
    }
    return {
      championTeamId: '',
      championName: '',
      runnerUpTeamId: '',
      runnerUpName: '',
      finalFixture: null,
      finalScoreText: '',
    };
  }

  const finalFixture = fixtures.find((f) => f.stage === 'final') || null;
  if (!finalFixture) {
    return {
      championTeamId: '',
      championName: '',
      runnerUpTeamId: '',
      runnerUpName: '',
      finalFixture: null,
      finalScoreText: '',
    };
  }

  const winnerId = getFixtureWinnerEntryId(finalFixture);
  const loserId = getFixtureLoserEntryId(finalFixture);
  if (!winnerId) {
    return {
      championTeamId: '',
      championName: '',
      runnerUpTeamId: '',
      runnerUpName: '',
      finalFixture,
      finalScoreText: '',
    };
  }

  const scoreText = finalFixture.walkover
    ? 'ওয়াকওভার'
    : finalFixture.result
      ? `${finalFixture.homeTeamName} ${finalFixture.result.homeScore} — ${finalFixture.awayTeamName} ${finalFixture.result.awayScore}${
          finalFixture.result.tieBreakNote
            ? ` (${finalFixture.result.tieBreakNote})`
            : ''
        }`
      : '';

  return {
    championTeamId: winnerId,
    championName: getFixtureTeamNameById(finalFixture, winnerId),
    runnerUpTeamId: loserId,
    runnerUpName: getFixtureTeamNameById(finalFixture, loserId),
    finalFixture,
    finalScoreText: scoreText,
  };
}

export function buildTournamentSummaryCopyText(
  tournament: TournamentRecord,
  teamsCount: number,
  completedMatchesCount: number,
  championName: string,
  runnerUpName: string,
  topPerformers: TournamentTopPerformers,
  finalScoreText: string,
): string {
  const lines: string[] = [
    `🏆 ${tournament.name}`,
    `খেলা: ${tournament.sport} · ধরন: ${TOURNAMENT_FORMAT_META[tournament.format].label}`,
    `মোট দল: ${teamsCount} · সম্পন্ন ম্যাচ: ${completedMatchesCount}`,
  ];
  if (tournament.venue) lines.push(`মাঠ/স্থান: ${tournament.venue}`);
  if (championName) lines.push(`চ্যাম্পিয়ন: ${championName}`);
  if (runnerUpName) lines.push(`রানার্স-আপ: ${runnerUpName}`);
  if (finalScoreText) lines.push(`ফাইনাল স্কোর: ${finalScoreText}`);

  const bestPlayer =
    tournament.awards?.bestPlayerName || topPerformers.topMotm[0]?.name || '';
  if (bestPlayer) lines.push(`সেরা খেলোয়াড়: ${bestPlayer}`);

  if (isCricketSport(tournament.sport)) {
    if (topPerformers.topRuns[0]) {
      lines.push(
        `সর্বোচ্চ রান: ${topPerformers.topRuns[0].name} (${topPerformers.topRuns[0].value})`,
      );
    }
    if (topPerformers.topWickets[0]) {
      lines.push(
        `সর্বোচ্চ উইকেট: ${topPerformers.topWickets[0].name} (${topPerformers.topWickets[0].value})`,
      );
    }
  } else if (isFootballSport(tournament.sport)) {
    if (topPerformers.topGoals[0]) {
      lines.push(
        `সর্বোচ্চ গোল: ${topPerformers.topGoals[0].name} (${topPerformers.topGoals[0].value})`,
      );
    }
  }

  return lines.join('\n');
}
