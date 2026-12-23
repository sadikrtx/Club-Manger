import type { Timestamp } from 'firebase/firestore';

export const DEFAULT_SPORTS = ['ক্রিকেট', 'ফুটবল'] as const;

export const POSITION_SUGGESTIONS: Record<string, string[]> = {
  ক্রিকেট: ['ব্যাটসম্যান', 'বোলার', 'অলরাউন্ডার', 'উইকেটকিপার'],
  ফুটবল: ['গোলকিপার', 'ডিফেন্ডার', 'মিডফিল্ডার', 'স্ট্রাইকার'],
};

export const SPORTS_TEAM_COLORS = [
  { label: 'কমলা', value: '#EA580C' },
  { label: 'সবুজ', value: '#059669' },
  { label: 'নীল', value: '#2563EB' },
  { label: 'লাল', value: '#DC2626' },
  { label: 'বেগুনি', value: '#7C3AED' },
  { label: 'টিল', value: '#0D9488' },
  { label: 'হলুদ', value: '#D97706' },
  { label: 'গাঢ় ধূসর', value: '#334155' },
] as const;

export const SPORTS_EXPENSE_CATEGORIES = [
  'খেলাধুলা',
  'মাঠ ভাড়া',
  'বল কেনা',
  'যাতায়াত',
  'এন্ট্রি ফি',
  'পুরস্কার',
  'খাবার',
] as const;

export const SPORTS_INCOME_CATEGORIES = [
  'খেলা',
  'এন্ট্রি ফি',
  'অনুদান',
  'পুরস্কার',
  'অন্যান্য আয়',
] as const;

export enum PlayerStatus {
  ACTIVE = 'active',
  INJURED = 'injured',
  BREAK = 'break',
}

export const PLAYER_STATUS_META: Record<
  PlayerStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [PlayerStatus.ACTIVE]: {
    label: 'সক্রিয়',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [PlayerStatus.INJURED]: {
    label: 'ইনজুরি',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [PlayerStatus.BREAK]: {
    label: 'বিরতিতে',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
};

export enum MatchType {
  FRIENDLY = 'friendly',
  CHALLENGE = 'challenge',
  PRACTICE = 'practice',
}

export const MATCH_TYPE_META: Record<MatchType, { label: string }> = {
  [MatchType.FRIENDLY]: { label: 'প্রীতি ম্যাচ' },
  [MatchType.CHALLENGE]: { label: 'চ্যালেঞ্জ ম্যাচ' },
  [MatchType.PRACTICE]: { label: 'অনুশীলন ম্যাচ' },
};

export enum MatchStatus {
  UPCOMING = 'upcoming',
  ONGOING = 'ongoing',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  POSTPONED = 'postponed',
}

export const MATCH_STATUS_META: Record<
  MatchStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [MatchStatus.UPCOMING]: {
    label: 'আসন্ন',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
  },
  [MatchStatus.ONGOING]: {
    label: 'চলমান',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
  },
  [MatchStatus.COMPLETED]: {
    label: 'সম্পন্ন',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [MatchStatus.CANCELLED]: {
    label: 'বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [MatchStatus.POSTPONED]: {
    label: 'স্থগিত',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
};

export enum MatchOutcome {
  WIN = 'win',
  LOSS = 'loss',
  DRAW = 'draw',
}

export const MATCH_OUTCOME_META: Record<
  MatchOutcome,
  { label: string; badgeBg: string; badgeText: string }
> = {
  [MatchOutcome.WIN]: {
    label: 'জয়',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  [MatchOutcome.LOSS]: {
    label: 'হার',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
  [MatchOutcome.DRAW]: {
    label: 'ড্র',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
};

export interface SportsPlayerRecord {
  id: string;
  memberId: string;
  memberName: string;
  memberNumber: string;
  sport: string;
  jerseyNumber: string;
  position: string;
  teamId: string;
  status: PlayerStatus;
  removed: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SportsTeamRecord {
  id: string;
  name: string;
  sport: string;
  captainPlayerId: string;
  viceCaptainPlayerId: string;
  color: string;
  description: string;
  archived: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MatchSquadEntry {
  playerId: string;
  memberId: string;
  playerName: string;
  jerseyNumber: string;
  position: string;
  role: 'xi' | 'sub';
  isCaptain: boolean;
}

export interface MatchPlayerStat {
  playerId: string;
  runs: number | null;
  wickets: number | null;
  goals: number | null;
}

export interface MatchResultCorrection {
  reason: string;
  changedBy: string;
  changedByName: string;
  changedAtMs: number;
  summary: string;
}

export interface MatchResult {
  ourScore: string;
  opponentScore: string;
  outcome: MatchOutcome;
  manOfTheMatchPlayerId: string;
  manOfTheMatchName: string;
  summary: string;
  hasPhoto: boolean;
  playerStats: MatchPlayerStat[];
  enteredBy: string;
  enteredByName: string;
  enteredAtMs: number;
  corrections: MatchResultCorrection[];
}

export interface SportsMatchRecord {
  id: string;
  sport: string;
  teamId: string;
  teamName: string;
  opponent: string;
  dateTime: string; // YYYY-MM-DDTHH:mm
  date: string; // YYYY-MM-DD
  venue: string;
  matchType: MatchType;
  status: MatchStatus;
  manualStatus: boolean;
  statusReason: string;
  linkedNoticeId: string;
  squad: MatchSquadEntry[];
  squadCorrected: boolean;
  squadCorrectedByName: string;
  squadCorrectedAtMs: number;
  resultSaved: boolean;
  result?: MatchResult | null;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CalculatedPlayerTotals {
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  motmCount: number;
  totalRuns: number;
  hasRunsRecorded: boolean;
  totalWickets: number;
  hasWicketsRecorded: boolean;
  totalGoals: number;
  hasGoalsRecorded: boolean;
}

export interface CalculatedTeamSummary {
  played: number;
  wins: number;
  losses: number;
  draws: number;
}

export function isCricketSport(sport: string): boolean {
  const s = (sport || '').trim().toLowerCase();
  return s === 'ক্রিকেট' || s === 'cricket';
}

export function isFootballSport(sport: string): boolean {
  const s = (sport || '').trim().toLowerCase();
  return s === 'ফুটবল' || s === 'football';
}

export function getEffectiveMatchStatus(match: SportsMatchRecord): MatchStatus {
  if (
    match.resultSaved ||
    match.status === MatchStatus.COMPLETED ||
    match.status === MatchStatus.CANCELLED ||
    match.status === MatchStatus.POSTPONED
  ) {
    return match.resultSaved ? MatchStatus.COMPLETED : match.status;
  }
  if (match.manualStatus) return match.status;

  const dtMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(match.dateTime || '');
  if (!dtMatch) return match.status;
  const startMs = new Date(
    Number(dtMatch[1]),
    Number(dtMatch[2]) - 1,
    Number(dtMatch[3]),
    Number(dtMatch[4]),
    Number(dtMatch[5]),
  ).getTime();
  const now = Date.now();
  if (now >= startMs && now <= startMs + 5 * 60 * 60 * 1000) {
    return MatchStatus.ONGOING;
  }
  return MatchStatus.UPCOMING;
}

export function suggestOutcomeFromScores(
  sport: string,
  ourScore: string,
  opponentScore: string,
): MatchOutcome | null {
  const parseFirstInt = (str: string): number | null => {
    const cleaned = (str || '').trim().replace(/[০-৯]/g, (d) =>
      String('০১২৩৪৫৬৭৮৯'.indexOf(d)),
    );
    const m = /^\d+/.exec(cleaned);
    return m ? Number(m[0]) : null;
  };
  if (isCricketSport(sport) || isFootballSport(sport)) {
    const ours = parseFirstInt(ourScore);
    const opp = parseFirstInt(opponentScore);
    if (ours === null || opp === null) return null;
    if (ours > opp) return MatchOutcome.WIN;
    if (ours < opp) return MatchOutcome.LOSS;
    return MatchOutcome.DRAW;
  }
  return null;
}

export function buildMatchDisplayTitle(match: Pick<SportsMatchRecord, 'teamName' | 'opponent'>): string {
  return `${match.teamName} বনাম ${match.opponent}`;
}

export function calculatePlayerTotals(
  playerId: string,
  matches: SportsMatchRecord[],
): CalculatedPlayerTotals {
  let matchesPlayed = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let motmCount = 0;
  let totalRuns = 0;
  let hasRunsRecorded = false;
  let totalWickets = 0;
  let hasWicketsRecorded = false;
  let totalGoals = 0;
  let hasGoalsRecorded = false;

  for (const match of matches) {
    if (!match.resultSaved || !match.result) continue;
    if (match.status === MatchStatus.CANCELLED || match.status === MatchStatus.POSTPONED) continue;
    const inSquad = match.squad.some((s) => s.playerId === playerId);
    const stat = match.result.playerStats?.find((s) => s.playerId === playerId);
    const isMotm = match.result.manOfTheMatchPlayerId === playerId;
    if (!inSquad && !stat && !isMotm) continue;

    matchesPlayed += 1;
    if (match.result.outcome === MatchOutcome.WIN) wins += 1;
    else if (match.result.outcome === MatchOutcome.LOSS) losses += 1;
    else if (match.result.outcome === MatchOutcome.DRAW) draws += 1;

    if (isMotm) motmCount += 1;

    if (stat) {
      if (typeof stat.runs === 'number' && Number.isFinite(stat.runs)) {
        totalRuns += stat.runs;
        hasRunsRecorded = true;
      }
      if (typeof stat.wickets === 'number' && Number.isFinite(stat.wickets)) {
        totalWickets += stat.wickets;
        hasWicketsRecorded = true;
      }
      if (typeof stat.goals === 'number' && Number.isFinite(stat.goals)) {
        totalGoals += stat.goals;
        hasGoalsRecorded = true;
      }
    }
  }

  return {
    matchesPlayed,
    wins,
    losses,
    draws,
    motmCount,
    totalRuns,
    hasRunsRecorded,
    totalWickets,
    hasWicketsRecorded,
    totalGoals,
    hasGoalsRecorded,
  };
}

export function calculateTeamSummary(
  teamId: string,
  matches: SportsMatchRecord[],
): CalculatedTeamSummary {
  let played = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;

  for (const match of matches) {
    if (match.teamId !== teamId || !match.resultSaved || !match.result) continue;
    if (match.status === MatchStatus.CANCELLED || match.status === MatchStatus.POSTPONED) continue;
    played += 1;
    if (match.result.outcome === MatchOutcome.WIN) wins += 1;
    else if (match.result.outcome === MatchOutcome.LOSS) losses += 1;
    else if (match.result.outcome === MatchOutcome.DRAW) draws += 1;
  }

  return { played, wins, losses, draws };
}
