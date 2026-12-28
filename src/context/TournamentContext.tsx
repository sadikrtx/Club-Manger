import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { formatDateBnEn } from '../lib/finance';
import { isClubRole } from '../lib/roles';
import { useAuth } from './AuthContext';
import { AccountStatus, ClubRole, OperationType } from '../types/club';
import {
  AudienceScope,
  NoticeCategory,
  NoticeStatus,
} from '../types/noticeMeeting';
import {
  MatchOutcome,
  MatchStatus,
  MatchType,
  type MatchPlayerStat,
  type MatchResult,
  type MatchSquadEntry,
  type SportsTeamRecord,
} from '../types/sports';
import {
  EMPTY_TOURNAMENT_AWARDS,
  TOURNAMENT_FORMAT_META,
  TOURNAMENT_LIMITS,
  TournamentFormat,
  TournamentStatus,
  generateLeaguePairs,
  getFixtureTeamNameById,
  getFixtureWinnerEntryId,
  hasAnyFixtureResult,
  type TournamentAwards,
  type TournamentFixtureOutcome,
  type TournamentFixtureRecord,
  type TournamentFixtureResult,
  type TournamentPlayerStat,
  type TournamentRecord,
  type TournamentResultCorrection,
  type TournamentStage,
  type TournamentTeamEntryRecord,
  type TournamentTeamSecretRecord,
} from '../types/tournament';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function getFallbackDateTime(dateStr?: string): string {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return `${dateStr}T15:00`;
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}T15:00`;
}

function toSportsMatchOutcome(
  fixture: TournamentFixtureRecord,
  outcome: TournamentFixtureOutcome,
  tieBreakWinnerEntryId: string,
  clubIsHome: boolean,
): MatchOutcome {
  if (outcome === 'home_win') {
    return clubIsHome ? MatchOutcome.WIN : MatchOutcome.LOSS;
  }
  if (outcome === 'away_win') {
    return clubIsHome ? MatchOutcome.LOSS : MatchOutcome.WIN;
  }
  if (tieBreakWinnerEntryId) {
    const clubEntryId = clubIsHome ? fixture.homeEntryId : fixture.awayEntryId;
    return tieBreakWinnerEntryId === clubEntryId
      ? MatchOutcome.WIN
      : MatchOutcome.LOSS;
  }
  return MatchOutcome.DRAW;
}

export interface TournamentFormInput {
  name: string;
  sport: string;
  format: TournamentFormat;
  startDate: string;
  venue: string;
  entryFee: number;
  fundId: string;
  prizeText: string;
  status: TournamentStatus;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  qualifyCount: 2 | 4;
  doubleRound: boolean;
  postNotice: boolean;
}

export interface OutsideTeamInput {
  name: string;
  color: string;
  captainName: string;
  captainMobile: string;
}

export interface ManualFixtureInput {
  stage: TournamentStage;
  roundNumber: number;
  homeEntryId: string;
  awayEntryId: string;
  dateTime: string;
  venue: string;
}

export interface TournamentResultInput {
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
  squadForLinkedMatch: MatchSquadEntry[];
  correctionReason?: string;
}

export interface TournamentContextValue {
  tournaments: TournamentRecord[];
  teamEntries: TournamentTeamEntryRecord[];
  teamSecretsMap: Record<string, TournamentTeamSecretRecord>;
  fixtures: TournamentFixtureRecord[];
  loading: boolean;
  canEditTournament: boolean;
  isCommittee: boolean;
  getTournamentById: (id: string) => TournamentRecord | undefined;
  getTeamsForTournament: (tournamentId: string) => TournamentTeamEntryRecord[];
  getFixturesForTournament: (tournamentId: string) => TournamentFixtureRecord[];
  getFixtureById: (fixtureId: string) => TournamentFixtureRecord | undefined;
  saveTournament: (
    input: TournamentFormInput,
    existing?: TournamentRecord | null,
  ) => Promise<TournamentRecord>;
  postTournamentNotice: (
    tournament: TournamentRecord,
    title: string,
    body: string,
  ) => Promise<void>;
  addClubTeamToTournament: (
    tournament: TournamentRecord,
    clubTeam: SportsTeamRecord,
  ) => Promise<void>;
  addOutsideTeamToTournament: (
    tournament: TournamentRecord,
    input: OutsideTeamInput,
  ) => Promise<void>;
  updateOutsideTeam: (
    entry: TournamentTeamEntryRecord,
    input: OutsideTeamInput,
  ) => Promise<void>;
  removeTeamFromTournament: (
    entry: TournamentTeamEntryRecord,
    tournamentFixtures: TournamentFixtureRecord[],
  ) => Promise<void>;
  generateLeagueFixtures: (
    tournament: TournamentRecord,
    teams: TournamentTeamEntryRecord[],
    options: { doubleRound: boolean; startDate: string; defaultVenue: string },
  ) => Promise<number>;
  generateKnockoutFixtures: (
    tournament: TournamentRecord,
    seededTeams: TournamentTeamEntryRecord[],
    defaultVenue: string,
    allowEarly?: boolean,
  ) => Promise<number>;
  saveFixture: (
    tournament: TournamentRecord,
    input: ManualFixtureInput,
    teams: TournamentTeamEntryRecord[],
    existing?: TournamentFixtureRecord | null,
  ) => Promise<TournamentFixtureRecord>;
  cancelFixture: (fixture: TournamentFixtureRecord, reason: string) => Promise<void>;
  recordWalkover: (
    tournament: TournamentRecord,
    fixture: TournamentFixtureRecord,
    winnerEntryId: string,
    reason: string,
  ) => Promise<void>;
  saveFixtureResult: (
    tournament: TournamentRecord,
    fixture: TournamentFixtureRecord,
    input: TournamentResultInput,
  ) => Promise<void>;
  completeTournament: (
    tournament: TournamentRecord,
    awards: TournamentAwards,
    postNotice: boolean,
    summaryText: string,
  ) => Promise<void>;
  cancelTournament: (tournament: TournamentRecord, reason: string) => Promise<void>;
}

export const TournamentContext = createContext<TournamentContextValue | null>(null);

export function TournamentProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const uid = firebaseUser?.uid || '';
  const role = isClubRole(profile?.role) ? profile.role : null;
  const actorName = (profile?.name || '').trim().slice(0, 100);
  const isApproved = Boolean(
    firebaseUser && profile?.status === AccountStatus.APPROVED && role,
  );
  const isCommittee = isApproved && role !== ClubRole.MEMBER;
  const canEditTournament =
    isApproved &&
    role !== null &&
    [
      ClubRole.PRESIDENT,
      ClubRole.GENERAL_SECRETARY,
      ClubRole.SPORTS_SECRETARY,
    ].includes(role);

  const [tournaments, setTournaments] = useState<TournamentRecord[]>([]);
  const [teamEntries, setTeamEntries] = useState<TournamentTeamEntryRecord[]>([]);
  const [teamSecretsMap, setTeamSecretsMap] = useState<
    Record<string, TournamentTeamSecretRecord>
  >({});
  const [fixtures, setFixtures] = useState<TournamentFixtureRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const isSportsRole = role === ClubRole.SPORTS_SECRETARY;
  const shouldSubscribe = useIdleActivation(
    isApproved,
    ['/sports/tournaments', '/sports', '/achievements'],
    isSportsRole,
    750,
  );

  useEffect(() => {
    if (!isApproved) {
      setTournaments([]);
      setTeamEntries([]);
      setTeamSecretsMap({});
      setFixtures([]);
      setLoading(false);
      return;
    }
    if (!shouldSubscribe) {
      return;
    }

    setLoading(true);
    let tReady = false;
    let teamsReady = false;
    let fixReady = false;
    const checkDone = () => {
      if (tReady && teamsReady && fixReady) setLoading(false);
    };

    const unsubT = onSnapshot(
      query(collection(db, 'tournaments'), limit(150)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as TournamentRecord)
          .sort((a, b) => {
            const ta = b.createdAt?.toMillis?.() ?? 0;
            const tb = a.createdAt?.toMillis?.() ?? 0;
            return ta - tb || (b.startDate || '').localeCompare(a.startDate || '');
          });
        setTournaments(list);
        tReady = true;
        checkDone();
      },
      (err) => {
        console.warn('tournaments listener error', err);
        tReady = true;
        checkDone();
      },
    );

    const unsubTeams = onSnapshot(
      query(collection(db, 'tournamentTeams'), limit(500)),
      (snap) => {
        setTeamEntries(
          snap.docs.map((d) => d.data() as TournamentTeamEntryRecord),
        );
        teamsReady = true;
        checkDone();
      },
      (err) => {
        console.warn('tournamentTeams listener error', err);
        teamsReady = true;
        checkDone();
      },
    );

    const unsubFix = onSnapshot(
      query(collection(db, 'tournamentFixtures'), limit(1000)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as TournamentFixtureRecord)
          .sort((a, b) => a.matchOrder - b.matchOrder);
        setFixtures(list);
        fixReady = true;
        checkDone();
      },
      (err) => {
        console.warn('tournamentFixtures listener error', err);
        fixReady = true;
        checkDone();
      },
    );

    // Outside captain mobile numbers are STRICTLY committee-only
    const unsubSecrets = isCommittee
      ? onSnapshot(
          query(collection(db, 'tournamentTeamSecrets'), limit(500)),
          (snap) => {
            const map: Record<string, TournamentTeamSecretRecord> = {};
            snap.docs.forEach((d) => {
              const data = d.data() as TournamentTeamSecretRecord;
              map[data.entryId || d.id] = data;
            });
            setTeamSecretsMap(map);
          },
          (err) => console.warn('tournamentTeamSecrets listener error', err),
        )
      : () => {};

    if (!isCommittee) setTeamSecretsMap({});

    return () => {
      unsubT();
      unsubTeams();
      unsubFix();
      unsubSecrets();
    };
  }, [isApproved, shouldSubscribe, isCommittee]);

  const getTournamentById = useCallback(
    (id: string) => tournaments.find((t) => t.id === id),
    [tournaments],
  );

  const getTeamsForTournament = useCallback(
    (tournamentId: string) =>
      teamEntries.filter((t) => t.tournamentId === tournamentId && !t.removed),
    [teamEntries],
  );

  const getFixturesForTournament = useCallback(
    (tournamentId: string) =>
      fixtures
        .filter((f) => f.tournamentId === tournamentId)
        .sort((a, b) => a.matchOrder - b.matchOrder),
    [fixtures],
  );

  const getFixtureById = useCallback(
    (fixtureId: string) => fixtures.find((f) => f.id === fixtureId),
    [fixtures],
  );

  const postTournamentNotice = useCallback(
    async (tournament: TournamentRecord, title: string, body: string) => {
      if (!uid || !role || !canEditTournament) {
        throw new Error('নোটিশ পোস্ট করার অনুমতি নেই।');
      }
      const noticeId = makeId('ntc');
      const batch = writeBatch(db);
      batch.set(doc(db, 'notices', noticeId), {
        id: noticeId,
        title: title.trim().slice(0, 160),
        body: body.trim().slice(0, 3000),
        category: NoticeCategory.SPORTS,
        audience: AudienceScope.ALL,
        pinned: false,
        hasPhoto: false,
        expiryDate: '',
        status: NoticeStatus.ACTIVE,
        linkedMeetingId: '',
        deceasedName: '',
        janazaTime: '',
        janazaPlace: '',
        authorUid: uid,
        authorName: actorName,
        authorRole: role,
        editedBy: '',
        editedByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'tournaments', tournament.id), {
        linkedNoticeId: noticeId,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `notices/${noticeId}`);
        throw new Error('নোটিশ পোস্ট করা যায়নি।');
      }
    },
    [uid, role, actorName, canEditTournament],
  );

  const saveTournament = useCallback(
    async (
      input: TournamentFormInput,
      existing?: TournamentRecord | null,
    ): Promise<TournamentRecord> => {
      if (!uid || !role || !canEditTournament) {
        throw new Error('টুর্নামেন্ট তৈরি বা সম্পাদনার অনুমতি নেই।');
      }
      const cleanName = input.name.trim().slice(0, TOURNAMENT_LIMITS.NAME_MAX);
      const cleanSport = input.sport.trim().slice(0, TOURNAMENT_LIMITS.SPORT_MAX);
      if (!cleanName) throw new Error('টুর্নামেন্টের নাম লিখুন।');
      if (!cleanSport) throw new Error('খেলার নাম লিখুন।');

      // Lock point settings after first result exists
      const existingFix = existing ? getFixturesForTournament(existing.id) : [];
      const hasResults = hasAnyFixtureResult(existingFix);
      const pointsWin =
        existing && hasResults ? existing.pointsWin : Math.max(0, input.pointsWin);
      const pointsDraw =
        existing && hasResults ? existing.pointsDraw : Math.max(0, input.pointsDraw);
      const pointsLoss =
        existing && hasResults ? existing.pointsLoss : Math.max(0, input.pointsLoss);

      const id = existing?.id || makeId('trn');
      let linkedNoticeId = existing?.linkedNoticeId || '';
      const batch = writeBatch(db);

      if (!existing && input.postNotice) {
        linkedNoticeId = makeId('ntc');
        const lines: string[] = [
          `নতুন টুর্নামেন্ট: ${cleanName}`,
          `খেলা: ${cleanSport} · ধরন: ${TOURNAMENT_FORMAT_META[input.format].label}`,
        ];
        if (input.startDate) lines.push(`শুরুর তারিখ: ${formatDateBnEn(input.startDate)}`);
        if (input.venue.trim()) lines.push(`মাঠ/স্থান: ${input.venue.trim()}`);
        if (input.entryFee > 0) lines.push(`দল প্রতি এন্ট্রি ফি: ৳ ${input.entryFee}`);
        if (input.prizeText.trim()) lines.push(`পুরস্কার: ${input.prizeText.trim()}`);

        batch.set(doc(db, 'notices', linkedNoticeId), {
          id: linkedNoticeId,
          title: `টুর্নামেন্ট: ${cleanName}`.slice(0, 160),
          body: lines.join('\n').slice(0, 3000),
          category: NoticeCategory.SPORTS,
          audience: AudienceScope.ALL,
          pinned: false,
          hasPhoto: false,
          expiryDate: '',
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: uid,
          authorName: actorName,
          authorRole: role,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const payload = {
        name: cleanName,
        sport: cleanSport,
        format: existing && hasResults ? existing.format : input.format,
        startDate: input.startDate || '',
        venue: input.venue.trim().slice(0, TOURNAMENT_LIMITS.VENUE_MAX),
        entryFee: Math.max(0, Math.round(input.entryFee * 100) / 100),
        fundId: input.fundId || 'sports',
        prizeText: input.prizeText.trim().slice(0, TOURNAMENT_LIMITS.PRIZE_MAX),
        status: existing ? input.status : TournamentStatus.UPCOMING,
        cancelReason: existing?.cancelReason || '',
        pointsWin,
        pointsDraw,
        pointsLoss,
        qualifyCount: input.qualifyCount === 2 ? (2 as const) : (4 as const),
        doubleRound: Boolean(input.doubleRound),
        linkedNoticeId,
        awards: existing?.awards || EMPTY_TOURNAMENT_AWARDS,
      };

      if (existing) {
        batch.update(doc(db, 'tournaments', id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'tournaments', id), {
          id,
          ...payload,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `tournaments/${id}`,
        );
        throw new Error('টুর্নামেন্ট সংরক্ষণ করা যায়নি।');
      }

      return {
        id,
        ...payload,
        createdBy: existing?.createdBy || uid,
        createdByName: existing?.createdByName || actorName,
      };
    },
    [uid, role, actorName, canEditTournament, getFixturesForTournament],
  );

  const addClubTeamToTournament = useCallback(
    async (tournament: TournamentRecord, clubTeam: SportsTeamRecord) => {
      if (!uid || !canEditTournament) throw new Error('দল যোগ করার অনুমতি নেই।');
      const existingTeams = getTeamsForTournament(tournament.id);
      if (existingTeams.some((t) => t.teamKind === 'club' && t.clubTeamId === clubTeam.id)) {
        throw new Error(`"${clubTeam.name}" ইতিমধ্যেই এই টুর্নামেন্টে যুক্ত আছে।`);
      }
      const entryId = makeId('tteam');
      const batch = writeBatch(db);
      batch.set(doc(db, 'tournamentTeams', entryId), {
        id: entryId,
        tournamentId: tournament.id,
        teamKind: 'club',
        clubTeamId: clubTeam.id,
        name: clubTeam.name.slice(0, TOURNAMENT_LIMITS.TEAM_NAME_MAX),
        color: clubTeam.color || '#EA580C',
        removed: false,
        createdBy: uid,
        createdByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tournamentTeams/${entryId}`);
        throw new Error('ক্লাব দল যুক্ত করা যায়নি।');
      }
    },
    [uid, actorName, canEditTournament, getTeamsForTournament],
  );

  const addOutsideTeamToTournament = useCallback(
    async (tournament: TournamentRecord, input: OutsideTeamInput) => {
      if (!uid || !canEditTournament) throw new Error('দল যোগ করার অনুমতি নেই।');
      const cleanName = input.name.trim().slice(0, TOURNAMENT_LIMITS.TEAM_NAME_MAX);
      if (!cleanName) throw new Error('দলের নাম লিখুন।');
      const entryId = makeId('tteam');
      const batch = writeBatch(db);
      batch.set(doc(db, 'tournamentTeams', entryId), {
        id: entryId,
        tournamentId: tournament.id,
        teamKind: 'outside',
        clubTeamId: '',
        name: cleanName,
        color: input.color || '#0284C7',
        removed: false,
        createdBy: uid,
        createdByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      // Captain name & mobile strictly isolated to committee-only collection
      batch.set(doc(db, 'tournamentTeamSecrets', entryId), {
        entryId,
        tournamentId: tournament.id,
        captainName: input.captainName.trim().slice(0, TOURNAMENT_LIMITS.CAPTAIN_NAME_MAX),
        captainMobile: input.captainMobile.trim().slice(0, TOURNAMENT_LIMITS.MOBILE_MAX),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tournamentTeams/${entryId}`);
        throw new Error('বাইরের দল যুক্ত করা যায়নি।');
      }
    },
    [uid, actorName, canEditTournament],
  );

  const updateOutsideTeam = useCallback(
    async (entry: TournamentTeamEntryRecord, input: OutsideTeamInput) => {
      if (!uid || !canEditTournament) throw new Error('সম্পাদনার অনুমতি নেই।');
      const cleanName = input.name.trim().slice(0, TOURNAMENT_LIMITS.TEAM_NAME_MAX);
      if (!cleanName) throw new Error('দলের নাম লিখুন।');
      const batch = writeBatch(db);
      batch.update(doc(db, 'tournamentTeams', entry.id), {
        name: cleanName,
        color: input.color || entry.color || '#0284C7',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'tournamentTeamSecrets', entry.id), {
        entryId: entry.id,
        tournamentId: entry.tournamentId,
        captainName: input.captainName.trim().slice(0, TOURNAMENT_LIMITS.CAPTAIN_NAME_MAX),
        captainMobile: input.captainMobile.trim().slice(0, TOURNAMENT_LIMITS.MOBILE_MAX),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournamentTeams/${entry.id}`);
        throw new Error('দলের তথ্য হালনাগাদ করা যায়নি।');
      }
    },
    [uid, canEditTournament],
  );

  const removeTeamFromTournament = useCallback(
    async (
      entry: TournamentTeamEntryRecord,
      tournamentFixtures: TournamentFixtureRecord[],
    ) => {
      if (!uid || !canEditTournament) throw new Error('দল সরানোর অনুমতি নেই।');
      const used = tournamentFixtures.some(
        (f) => f.homeEntryId === entry.id || f.awayEntryId === entry.id,
      );
      if (used) {
        throw new Error(
          'এই দলের নামে ম্যাচ সূচি তৈরি আছে, তাই এটি সরানো যাবে না।',
        );
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'tournamentTeams', entry.id), {
        removed: true,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournamentTeams/${entry.id}`);
        throw new Error('দলটি সরানো যায়নি।');
      }
    },
    [uid, canEditTournament],
  );

  const createLinkedSportsMatchInBatch = useCallback(
    (
      batch: ReturnType<typeof writeBatch>,
      sport: string,
      home: Pick<TournamentTeamEntryRecord, 'name' | 'teamKind' | 'clubTeamId'> | null,
      away: Pick<TournamentTeamEntryRecord, 'name' | 'teamKind' | 'clubTeamId'> | null,
      dateTime: string,
      venue: string,
    ): string => {
      if (!home && !away) return '';
      const hasClub =
        (home?.teamKind === 'club' && home.clubTeamId) ||
        (away?.teamKind === 'club' && away.clubTeamId);
      if (!hasClub) return '';

      const primary =
        home?.teamKind === 'club' && home.clubTeamId ? home : away!;
      const opp = primary === home ? away : home;
      const matchId = makeId('match');
      const dt = dateTime && dateTime.length === 16 ? dateTime : getFallbackDateTime();
      const dateStr = dt.slice(0, 10);

      batch.set(doc(db, 'sportsMatches', matchId), {
        id: matchId,
        sport: sport.slice(0, 40),
        teamId: primary.clubTeamId,
        teamName: (primary.name || 'ক্লাব দল').slice(0, 120),
        opponent: (opp?.name || 'নির্ধারিত হয়নি').slice(0, 120),
        dateTime: dt,
        date: dateStr,
        venue: (venue || 'নির্ধারিত হয়নি').slice(0, 200),
        matchType: MatchType.CHALLENGE,
        status: MatchStatus.UPCOMING,
        manualStatus: false,
        statusReason: '',
        linkedNoticeId: '',
        squad: [],
        squadCorrected: false,
        squadCorrectedByName: '',
        squadCorrectedAtMs: 0,
        resultSaved: false,
        createdBy: uid,
        createdByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return matchId;
    },
    [uid, actorName],
  );

  const generateLeagueFixtures = useCallback(
    async (
      tournament: TournamentRecord,
      teams: TournamentTeamEntryRecord[],
      options: { doubleRound: boolean; startDate: string; defaultVenue: string },
    ): Promise<number> => {
      if (!uid || !canEditTournament) throw new Error('সূচি তৈরির অনুমতি নেই।');
      if (teams.length < 2) {
        throw new Error('সূচি তৈরি করতে কমপক্ষে ২টি দল নির্বাচন করুন।');
      }

      const existingFix = getFixturesForTournament(tournament.id);
      if (hasAnyFixtureResult(existingFix)) {
        throw new Error(
          'ইতিমধ্যেই ফলাফল সংরক্ষিত আছে — এখন সূচি নতুন করে তৈরি করা যাবে না। প্রয়োজনে ম্যানুয়ালি ম্যাচ যোগ করুন।',
        );
      }

      const pairs = generateLeaguePairs(teams, options.doubleRound);
      const batch = writeBatch(db);

      // Delete old unplayed league fixtures (only allowed when no result/walkover/cancelled)
      for (const old of existingFix) {
        if (
          old.stage === 'league' &&
          !old.resultSaved &&
          !old.walkover &&
          old.status !== 'cancelled'
        ) {
          batch.delete(doc(db, 'tournamentFixtures', old.id));
        }
      }

      const baseDate = options.startDate || tournament.startDate || '';
      const venue = (options.defaultVenue || tournament.venue || 'নির্ধারিত হয়নি').slice(
        0,
        TOURNAMENT_LIMITS.VENUE_MAX,
      );

      for (const pair of pairs) {
        let dt = '';
        let dateStr = '';
        if (baseDate && /^\d{4}-\d{2}-\d{2}$/.test(baseDate)) {
          const [y, m, d] = baseDate.split('-').map(Number);
          const dateObj = new Date(y, m - 1, d + (pair.roundNumber - 1));
          const yy = dateObj.getFullYear();
          const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
          const dd = String(dateObj.getDate()).padStart(2, '0');
          dateStr = `${yy}-${mm}-${dd}`;
          dt = `${dateStr}T15:00`;
        }

        const linkedMatchId = createLinkedSportsMatchInBatch(
          batch,
          tournament.sport,
          pair.home,
          pair.away,
          dt,
          venue,
        );

        const fixId = makeId('tfix');
        batch.set(doc(db, 'tournamentFixtures', fixId), {
          id: fixId,
          tournamentId: tournament.id,
          sport: tournament.sport,
          stage: 'league' as TournamentStage,
          roundNumber: pair.roundNumber,
          matchOrder: pair.matchOrder,
          homeEntryId: pair.home.id,
          homeTeamName: pair.home.name,
          homeTeamKind: pair.home.teamKind,
          homeClubTeamId: pair.home.clubTeamId,
          awayEntryId: pair.away.id,
          awayTeamName: pair.away.name,
          awayTeamKind: pair.away.teamKind,
          awayClubTeamId: pair.away.clubTeamId,
          dateTime: dt,
          date: dateStr,
          venue,
          status: 'upcoming',
          statusReason: '',
          walkover: false,
          walkoverWinnerEntryId: '',
          linkedMatchId,
          resultSaved: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'tournaments', tournament.id), {
        doubleRound: options.doubleRound,
        status:
          tournament.status === TournamentStatus.UPCOMING
            ? TournamentStatus.ONGOING
            : tournament.status,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'tournamentFixtures');
        throw new Error('লিগ সূচি তৈরি করা যায়নি।');
      }
      return pairs.length;
    },
    [uid, actorName, canEditTournament, getFixturesForTournament, createLinkedSportsMatchInBatch],
  );

  const generateKnockoutFixtures = useCallback(
    async (
      tournament: TournamentRecord,
      seededTeams: TournamentTeamEntryRecord[],
      defaultVenue: string,
    ): Promise<number> => {
      if (!uid || !canEditTournament) throw new Error('নকআউট সূচি তৈরির অনুমতি নেই।');
      if (seededTeams.length < 2) {
        throw new Error('নকআউট শুরু করতে কমপক্ষে ২টি দল প্রয়োজন।');
      }

      const existingFix = getFixturesForTournament(tournament.id);
      const koExisting = existingFix.filter((f) => f.stage !== 'league');
      if (hasAnyFixtureResult(koExisting)) {
        throw new Error(
          'নকআউট পর্বের ফলাফল ইতিমধ্যেই সংরক্ষিত আছে — নতুন করে তৈরি করা যাবে না।',
        );
      }

      const batch = writeBatch(db);
      for (const old of koExisting) {
        if (!old.resultSaved && !old.walkover && old.status !== 'cancelled') {
          batch.delete(doc(db, 'tournamentFixtures', old.id));
        }
      }

      const baseOrder = existingFix.filter((f) => f.stage === 'league').length;
      const venue = (defaultVenue || tournament.venue || 'নির্ধারিত হয়নি').slice(
        0,
        TOURNAMENT_LIMITS.VENUE_MAX,
      );
      let createdCount = 0;

      if (seededTeams.length >= 4) {
        // 1 vs 4 (Semi 1), 2 vs 3 (Semi 2), Final (TBD)
        const s1Home = seededTeams[0];
        const s1Away = seededTeams[3];
        const s2Home = seededTeams[1];
        const s2Away = seededTeams[2];

        const s1MatchId = createLinkedSportsMatchInBatch(
          batch,
          tournament.sport,
          s1Home,
          s1Away,
          '',
          venue,
        );
        const s1Id = makeId('tfix');
        batch.set(doc(db, 'tournamentFixtures', s1Id), {
          id: s1Id,
          tournamentId: tournament.id,
          sport: tournament.sport,
          stage: 'semi_1' as TournamentStage,
          roundNumber: 1,
          matchOrder: baseOrder + 1,
          homeEntryId: s1Home.id,
          homeTeamName: s1Home.name,
          homeTeamKind: s1Home.teamKind,
          homeClubTeamId: s1Home.clubTeamId,
          awayEntryId: s1Away.id,
          awayTeamName: s1Away.name,
          awayTeamKind: s1Away.teamKind,
          awayClubTeamId: s1Away.clubTeamId,
          dateTime: '',
          date: '',
          venue,
          status: 'upcoming',
          statusReason: '',
          walkover: false,
          walkoverWinnerEntryId: '',
          linkedMatchId: s1MatchId,
          resultSaved: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdCount++;

        const s2MatchId = createLinkedSportsMatchInBatch(
          batch,
          tournament.sport,
          s2Home,
          s2Away,
          '',
          venue,
        );
        const s2Id = makeId('tfix');
        batch.set(doc(db, 'tournamentFixtures', s2Id), {
          id: s2Id,
          tournamentId: tournament.id,
          sport: tournament.sport,
          stage: 'semi_2' as TournamentStage,
          roundNumber: 1,
          matchOrder: baseOrder + 2,
          homeEntryId: s2Home.id,
          homeTeamName: s2Home.name,
          homeTeamKind: s2Home.teamKind,
          homeClubTeamId: s2Home.clubTeamId,
          awayEntryId: s2Away.id,
          awayTeamName: s2Away.name,
          awayTeamKind: s2Away.teamKind,
          awayClubTeamId: s2Away.clubTeamId,
          dateTime: '',
          date: '',
          venue,
          status: 'upcoming',
          statusReason: '',
          walkover: false,
          walkoverWinnerEntryId: '',
          linkedMatchId: s2MatchId,
          resultSaved: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdCount++;

        // Final placeholder (auto-fills when semis finish!)
        const fId = makeId('tfix');
        batch.set(doc(db, 'tournamentFixtures', fId), {
          id: fId,
          tournamentId: tournament.id,
          sport: tournament.sport,
          stage: 'final' as TournamentStage,
          roundNumber: 2,
          matchOrder: baseOrder + 3,
          homeEntryId: '',
          homeTeamName: 'সেমি ১ বিজয়ী',
          homeTeamKind: '',
          homeClubTeamId: '',
          awayEntryId: '',
          awayTeamName: 'সেমি ২ বিজয়ী',
          awayTeamKind: '',
          awayClubTeamId: '',
          dateTime: '',
          date: '',
          venue,
          status: 'upcoming',
          statusReason: '',
          walkover: false,
          walkoverWinnerEntryId: '',
          linkedMatchId: '',
          resultSaved: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdCount++;
      } else {
        // Direct final (2 teams)
        const home = seededTeams[0];
        const away = seededTeams[1];
        const fMatchId = createLinkedSportsMatchInBatch(
          batch,
          tournament.sport,
          home,
          away,
          '',
          venue,
        );
        const fId = makeId('tfix');
        batch.set(doc(db, 'tournamentFixtures', fId), {
          id: fId,
          tournamentId: tournament.id,
          sport: tournament.sport,
          stage: 'final' as TournamentStage,
          roundNumber: 1,
          matchOrder: baseOrder + 1,
          homeEntryId: home.id,
          homeTeamName: home.name,
          homeTeamKind: home.teamKind,
          homeClubTeamId: home.clubTeamId,
          awayEntryId: away.id,
          awayTeamName: away.name,
          awayTeamKind: away.teamKind,
          awayClubTeamId: away.clubTeamId,
          dateTime: '',
          date: '',
          venue,
          status: 'upcoming',
          statusReason: '',
          walkover: false,
          walkoverWinnerEntryId: '',
          linkedMatchId: fMatchId,
          resultSaved: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdCount++;
      }

      if (tournament.status === TournamentStatus.UPCOMING) {
        batch.update(doc(db, 'tournaments', tournament.id), {
          status: TournamentStatus.ONGOING,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'tournamentFixtures');
        throw new Error('নকআউট সূচি তৈরি করা যায়নি।');
      }
      return createdCount;
    },
    [uid, actorName, canEditTournament, getFixturesForTournament, createLinkedSportsMatchInBatch],
  );

  const saveFixture = useCallback(
    async (
      tournament: TournamentRecord,
      input: ManualFixtureInput,
      teams: TournamentTeamEntryRecord[],
      existing?: TournamentFixtureRecord | null,
    ): Promise<TournamentFixtureRecord> => {
      if (!uid || !canEditTournament) throw new Error('ম্যাচ সূচি সম্পাদনার অনুমতি নেই।');
      const home = teams.find((t) => t.id === input.homeEntryId) || null;
      const away = teams.find((t) => t.id === input.awayEntryId) || null;
      if (input.homeEntryId && input.awayEntryId && input.homeEntryId === input.awayEntryId) {
        throw new Error('দুটি আলাদা দল নির্বাচন করুন।');
      }
      if (!existing && (!home || !away)) {
        throw new Error('উভয় দল নির্বাচন করুন।');
      }

      const id = existing?.id || makeId('tfix');
      const cleanDt =
        input.dateTime && input.dateTime.length === 16 ? input.dateTime : '';
      const cleanDate = cleanDt ? cleanDt.slice(0, 10) : '';
      const cleanVenue = (input.venue || tournament.venue || 'নির্ধারিত হয়নি').trim().slice(
        0,
        TOURNAMENT_LIMITS.VENUE_MAX,
      );

      const batch = writeBatch(db);
      let linkedMatchId = existing?.linkedMatchId || '';

      const homeName = home?.name || existing?.homeTeamName || 'নির্ধারিত হয়নি';
      const awayName = away?.name || existing?.awayTeamName || 'নির্ধারিত হয়নি';
      const homeKind = home?.teamKind || existing?.homeTeamKind || '';
      const awayKind = away?.teamKind || existing?.awayTeamKind || '';
      const homeClubId = home?.clubTeamId || existing?.homeClubTeamId || '';
      const awayClubId = away?.clubTeamId || existing?.awayClubTeamId || '';

      const hasClubTeam = Boolean(
        (homeKind === 'club' && homeClubId) || (awayKind === 'club' && awayClubId),
      );

      if (!linkedMatchId && hasClubTeam) {
        linkedMatchId = createLinkedSportsMatchInBatch(
          batch,
          tournament.sport,
          { name: homeName, teamKind: homeKind === 'club' ? 'club' : 'outside', clubTeamId: homeClubId },
          { name: awayName, teamKind: awayKind === 'club' ? 'club' : 'outside', clubTeamId: awayClubId },
          cleanDt,
          cleanVenue,
        );
      } else if (linkedMatchId && hasClubTeam && !existing?.resultSaved) {
        const clubIsHome = homeKind === 'club' && Boolean(homeClubId);
        const dt = cleanDt || getFallbackDateTime();
        batch.update(doc(db, 'sportsMatches', linkedMatchId), {
          teamId: clubIsHome ? homeClubId : awayClubId,
          teamName: (clubIsHome ? homeName : awayName).slice(0, 120),
          opponent: (clubIsHome ? awayName : homeName).slice(0, 120),
          dateTime: dt,
          date: dt.slice(0, 10),
          venue: cleanVenue,
          updatedAt: serverTimestamp(),
        });
      }

      const existingFix = getFixturesForTournament(tournament.id);
      const matchOrder = existing?.matchOrder || existingFix.length + 1;

      const payload = {
        tournamentId: tournament.id,
        sport: tournament.sport,
        stage: existing?.resultSaved ? existing.stage : input.stage,
        roundNumber: Math.max(1, input.roundNumber || 1),
        matchOrder,
        homeEntryId: existing?.resultSaved ? existing.homeEntryId : input.homeEntryId,
        homeTeamName: existing?.resultSaved ? existing.homeTeamName : homeName,
        homeTeamKind: existing?.resultSaved ? existing.homeTeamKind : homeKind,
        homeClubTeamId: existing?.resultSaved ? existing.homeClubTeamId : homeClubId,
        awayEntryId: existing?.resultSaved ? existing.awayEntryId : input.awayEntryId,
        awayTeamName: existing?.resultSaved ? existing.awayTeamName : awayName,
        awayTeamKind: existing?.resultSaved ? existing.awayTeamKind : awayKind,
        awayClubTeamId: existing?.resultSaved ? existing.awayClubTeamId : awayClubId,
        dateTime: cleanDt,
        date: cleanDate,
        venue: cleanVenue,
        status: existing?.status || 'upcoming',
        statusReason: existing?.statusReason || '',
        walkover: existing?.walkover || false,
        walkoverWinnerEntryId: existing?.walkoverWinnerEntryId || '',
        linkedMatchId,
        resultSaved: existing?.resultSaved || false,
      };

      if (existing) {
        batch.update(doc(db, 'tournamentFixtures', id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'tournamentFixtures', id), {
          id,
          ...payload,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `tournamentFixtures/${id}`,
        );
        throw new Error('ম্যাচ সূচি সংরক্ষণ করা যায়নি।');
      }

      return {
        id,
        ...payload,
        result: existing?.result || null,
        createdBy: existing?.createdBy || uid,
        createdByName: existing?.createdByName || actorName,
      };
    },
    [uid, actorName, canEditTournament, createLinkedSportsMatchInBatch, getFixturesForTournament],
  );

  const cancelFixture = useCallback(
    async (fixture: TournamentFixtureRecord, reason: string) => {
      if (!uid || !canEditTournament) throw new Error('অনুমতি নেই।');
      const cleanReason = reason.trim().slice(0, TOURNAMENT_LIMITS.REASON_MAX);
      if (!cleanReason) throw new Error('বাতিলের কারণ লিখুন।');
      const batch = writeBatch(db);
      batch.update(doc(db, 'tournamentFixtures', fixture.id), {
        status: 'cancelled',
        statusReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      if (fixture.linkedMatchId && !fixture.resultSaved) {
        batch.update(doc(db, 'sportsMatches', fixture.linkedMatchId), {
          status: MatchStatus.CANCELLED,
          manualStatus: true,
          statusReason: cleanReason,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournamentFixtures/${fixture.id}`);
        throw new Error('ম্যাচটি বাতিল করা যায়নি।');
      }
    },
    [uid, canEditTournament],
  );

  const propagateSemiWinnerToFinal = useCallback(
    (
      batch: ReturnType<typeof writeBatch>,
      tournament: TournamentRecord,
      fixture: TournamentFixtureRecord,
      winnerEntryId: string,
    ) => {
      if (!winnerEntryId || (fixture.stage !== 'semi_1' && fixture.stage !== 'semi_2')) {
        return;
      }
      const allFix = getFixturesForTournament(tournament.id);
      const finalFix = allFix.find((f) => f.stage === 'final');
      if (!finalFix || finalFix.resultSaved || finalFix.walkover) return;

      const isHomeWinner = winnerEntryId === fixture.homeEntryId;
      const wName = isHomeWinner ? fixture.homeTeamName : fixture.awayTeamName;
      const wKind = isHomeWinner ? fixture.homeTeamKind : fixture.awayTeamKind;
      const wClubId = isHomeWinner ? fixture.homeClubTeamId : fixture.awayClubTeamId;

      const nextHomeEntryId =
        fixture.stage === 'semi_1' ? winnerEntryId : finalFix.homeEntryId;
      const nextHomeName =
        fixture.stage === 'semi_1' ? wName : finalFix.homeTeamName;
      const nextHomeKind =
        fixture.stage === 'semi_1' ? wKind : finalFix.homeTeamKind;
      const nextHomeClubId =
        fixture.stage === 'semi_1' ? wClubId : finalFix.homeClubTeamId;

      const nextAwayEntryId =
        fixture.stage === 'semi_2' ? winnerEntryId : finalFix.awayEntryId;
      const nextAwayName =
        fixture.stage === 'semi_2' ? wName : finalFix.awayTeamName;
      const nextAwayKind =
        fixture.stage === 'semi_2' ? wKind : finalFix.awayTeamKind;
      const nextAwayClubId =
        fixture.stage === 'semi_2' ? wClubId : finalFix.awayClubTeamId;

      let nextLinkedMatchId = finalFix.linkedMatchId || '';
      const hasClub = Boolean(
        (nextHomeKind === 'club' && nextHomeClubId) ||
          (nextAwayKind === 'club' && nextAwayClubId),
      );
      if (!nextLinkedMatchId && hasClub && nextHomeEntryId && nextAwayEntryId) {
        nextLinkedMatchId = createLinkedSportsMatchInBatch(
          batch,
          tournament.sport,
          {
            name: nextHomeName,
            teamKind: nextHomeKind === 'club' ? 'club' : 'outside',
            clubTeamId: nextHomeClubId,
          },
          {
            name: nextAwayName,
            teamKind: nextAwayKind === 'club' ? 'club' : 'outside',
            clubTeamId: nextAwayClubId,
          },
          finalFix.dateTime,
          finalFix.venue,
        );
      }

      batch.update(doc(db, 'tournamentFixtures', finalFix.id), {
        homeEntryId: nextHomeEntryId,
        homeTeamName: nextHomeName,
        homeTeamKind: nextHomeKind,
        homeClubTeamId: nextHomeClubId,
        awayEntryId: nextAwayEntryId,
        awayTeamName: nextAwayName,
        awayTeamKind: nextAwayKind,
        awayClubTeamId: nextAwayClubId,
        linkedMatchId: nextLinkedMatchId,
        updatedAt: serverTimestamp(),
      });
    },
    [getFixturesForTournament, createLinkedSportsMatchInBatch],
  );

  const recordWalkover = useCallback(
    async (
      tournament: TournamentRecord,
      fixture: TournamentFixtureRecord,
      winnerEntryId: string,
      reason: string,
    ) => {
      if (!uid || !canEditTournament) throw new Error('অনুমতি নেই।');
      if (!winnerEntryId) throw new Error('জয়ী দল নির্বাচন করুন।');
      const cleanReason = reason.trim().slice(0, TOURNAMENT_LIMITS.REASON_MAX);
      if (!cleanReason) throw new Error('ওয়াকওভারের কারণ লিখুন।');

      const batch = writeBatch(db);
      batch.update(doc(db, 'tournamentFixtures', fixture.id), {
        status: 'completed',
        statusReason: cleanReason,
        walkover: true,
        walkoverWinnerEntryId: winnerEntryId,
        updatedAt: serverTimestamp(),
      });

      if (fixture.linkedMatchId) {
        const clubIsHome =
          fixture.homeTeamKind === 'club' && Boolean(fixture.homeClubTeamId);
        const clubWon =
          (clubIsHome && winnerEntryId === fixture.homeEntryId) ||
          (!clubIsHome && winnerEntryId === fixture.awayEntryId);
        batch.update(doc(db, 'sportsMatches', fixture.linkedMatchId), {
          status: MatchStatus.CANCELLED,
          manualStatus: true,
          statusReason: `ওয়াকওভার (${clubWon ? 'জয়' : 'হার'}): ${cleanReason}`.slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      }

      propagateSemiWinnerToFinal(batch, tournament, fixture, winnerEntryId);

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournamentFixtures/${fixture.id}`);
        throw new Error('ওয়াকওভার সংরক্ষণ করা যায়নি।');
      }
    },
    [uid, canEditTournament, propagateSemiWinnerToFinal],
  );

  const saveFixtureResult = useCallback(
    async (
      tournament: TournamentRecord,
      fixture: TournamentFixtureRecord,
      input: TournamentResultInput,
    ) => {
      if (!uid || !canEditTournament) throw new Error('ফলাফল সংরক্ষণের অনুমতি নেই।');
      const cleanHome = input.homeScore.trim().slice(0, TOURNAMENT_LIMITS.SCORE_MAX);
      const cleanAway = input.awayScore.trim().slice(0, TOURNAMENT_LIMITS.SCORE_MAX);
      if (!cleanHome || !cleanAway) {
        throw new Error('দুই দলের স্কোর লিখুন।');
      }

      const isKnockout = fixture.stage !== 'league';
      if (isKnockout && input.outcome === 'draw' && !input.tieBreakWinnerEntryId) {
        throw new Error(
          'নকআউট ম্যাচে ড্র হলে টাই-ব্রেকার বিজয়ী দল নির্বাচন করা বাধ্যতামূলক।',
        );
      }

      const isCorrection = fixture.resultSaved && Boolean(fixture.result);
      const cleanReason = (input.correctionReason || '')
        .trim()
        .slice(0, TOURNAMENT_LIMITS.REASON_MAX);
      if (isCorrection && !cleanReason) {
        throw new Error('ফলাফল সংশোধনের কারণ লেখা বাধ্যতামূলক।');
      }

      const prev = fixture.result || null;
      const corrections: TournamentResultCorrection[] = prev?.corrections
        ? [...prev.corrections]
        : [];
      if (isCorrection && prev) {
        const changes: string[] = [];
        if (prev.homeScore !== cleanHome || prev.awayScore !== cleanAway) {
          changes.push(
            `স্কোর: ${prev.homeScore}–${prev.awayScore} → ${cleanHome}–${cleanAway}`,
          );
        }
        if (prev.outcome !== input.outcome) {
          const outcomeLabel = (o: TournamentFixtureOutcome) =>
            o === 'home_win'
              ? `${fixture.homeTeamName} জয়`
              : o === 'away_win'
                ? `${fixture.awayTeamName} জয়`
                : 'ড্র';
          changes.push(`ফলাফল: ${outcomeLabel(prev.outcome)} → ${outcomeLabel(input.outcome)}`);
        }
        if (prev.manOfTheMatchPlayerId !== input.manOfTheMatchPlayerId) {
          changes.push(
            `ম্যান অব দ্য ম্যাচ: ${prev.manOfTheMatchName || 'নেই'} → ${input.manOfTheMatchName || 'নেই'}`,
          );
        }
        corrections.push({
          reason: cleanReason,
          changedBy: uid,
          changedByName: actorName,
          changedAtMs: Date.now(),
          summary: changes.join(', ') || 'খেলোয়াড়ের পরিসংখ্যান বা বিবরণ সংশোধিত',
        });
      }

      const result: TournamentFixtureResult = {
        homeScore: cleanHome,
        awayScore: cleanAway,
        outcome: input.outcome,
        tieBreakWinnerEntryId:
          input.outcome === 'draw' ? input.tieBreakWinnerEntryId : '',
        tieBreakNote:
          input.outcome === 'draw' ? input.tieBreakNote.trim().slice(0, 120) : '',
        winMarginNote: input.winMarginNote.trim().slice(0, 120),
        manOfTheMatchPlayerId: input.manOfTheMatchPlayerId || '',
        manOfTheMatchName: input.manOfTheMatchName || '',
        topPerformerText: input.topPerformerText.trim().slice(0, 160),
        summary: input.summary.trim().slice(0, TOURNAMENT_LIMITS.NOTE_MAX),
        playerStats: input.playerStats,
        enteredBy: prev?.enteredBy || uid,
        enteredByName: prev?.enteredByName || actorName,
        enteredAtMs: prev?.enteredAtMs || Date.now(),
        corrections,
      };

      const batch = writeBatch(db);
      batch.update(doc(db, 'tournamentFixtures', fixture.id), {
        status: 'completed',
        walkover: false,
        walkoverWinnerEntryId: '',
        resultSaved: true,
        result,
        updatedAt: serverTimestamp(),
      });

      // Sync linked Prompt 8 sportsMatch so player totals update automatically everywhere!
      const hasClubTeam = Boolean(
        (fixture.homeTeamKind === 'club' && fixture.homeClubTeamId) ||
          (fixture.awayTeamKind === 'club' && fixture.awayClubTeamId),
      );
      if (fixture.linkedMatchId && hasClubTeam) {
        const clubIsHome =
          fixture.homeTeamKind === 'club' && Boolean(fixture.homeClubTeamId);
        const matchSnap = await getDoc(doc(db, 'sportsMatches', fixture.linkedMatchId));
        if (matchSnap.exists()) {
          const sportsPlayerStats: MatchPlayerStat[] = input.playerStats.map((ps) => ({
            playerId: ps.playerId,
            runs: ps.runs,
            wickets: ps.wickets,
            goals: ps.goals,
          }));
          const linkedResult: MatchResult = {
            ourScore: clubIsHome ? cleanHome : cleanAway,
            opponentScore: clubIsHome ? cleanAway : cleanHome,
            outcome: toSportsMatchOutcome(
              fixture,
              input.outcome,
              result.tieBreakWinnerEntryId,
              clubIsHome,
            ),
            manOfTheMatchPlayerId: result.manOfTheMatchPlayerId,
            manOfTheMatchName: result.manOfTheMatchName,
            summary: result.summary || `${tournament.name}`,
            hasPhoto: Boolean(matchSnap.data()?.result?.hasPhoto),
            playerStats: sportsPlayerStats,
            enteredBy: result.enteredBy,
            enteredByName: result.enteredByName,
            enteredAtMs: result.enteredAtMs,
            corrections: result.corrections,
          };
          const existingSquad = (matchSnap.data()?.squad as MatchSquadEntry[]) || [];
          const nextSquad =
            input.squadForLinkedMatch.length > 0
              ? input.squadForLinkedMatch
              : existingSquad;
          batch.update(doc(db, 'sportsMatches', fixture.linkedMatchId), {
            status: MatchStatus.COMPLETED,
            manualStatus: true,
            squad: nextSquad.slice(0, 40),
            resultSaved: true,
            result: linkedResult,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Auto-fill final slot when semi-final result is saved or corrected
      const winnerId = getFixtureWinnerEntryId({
        ...fixture,
        status: 'completed',
        walkover: false,
        walkoverWinnerEntryId: '',
        resultSaved: true,
        result,
      });
      if (winnerId) {
        propagateSemiWinnerToFinal(batch, tournament, fixture, winnerId);
      }

      // Update tournament status to ongoing if still upcoming
      if (tournament.status === TournamentStatus.UPCOMING) {
        batch.update(doc(db, 'tournaments', tournament.id), {
          status: TournamentStatus.ONGOING,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournamentFixtures/${fixture.id}`);
        throw new Error('ফলাফল সংরক্ষণ করা যায়নি।');
      }
    },
    [uid, actorName, canEditTournament, propagateSemiWinnerToFinal],
  );

  const completeTournament = useCallback(
    async (
      tournament: TournamentRecord,
      awards: TournamentAwards,
      postNotice: boolean,
      summaryText: string,
    ) => {
      if (!uid || !role || !canEditTournament) throw new Error('অনুমতি নেই।');
      const batch = writeBatch(db);
      let linkedNoticeId = tournament.linkedNoticeId || '';

      if (postNotice) {
        const noticeId = makeId('ntc');
        linkedNoticeId = noticeId;
        batch.set(doc(db, 'notices', noticeId), {
          id: noticeId,
          title: `চ্যাম্পিয়ন: ${awards.championName || tournament.name}`.slice(0, 160),
          body: summaryText.slice(0, 3000),
          category: NoticeCategory.SPORTS,
          audience: AudienceScope.ALL,
          pinned: false,
          hasPhoto: false,
          expiryDate: '',
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: uid,
          authorName: actorName,
          authorRole: role,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'tournaments', tournament.id), {
        status: TournamentStatus.COMPLETED,
        awards: {
          ...awards,
          finalizedAtMs: Date.now(),
        },
        linkedNoticeId,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournament.id}`);
        throw new Error('টুর্নামেন্ট সম্পন্ন করা যায়নি।');
      }
    },
    [uid, role, actorName, canEditTournament],
  );

  const cancelTournament = useCallback(
    async (tournament: TournamentRecord, reason: string) => {
      if (!uid || !canEditTournament) throw new Error('অনুমতি নেই।');
      const cleanReason = reason.trim().slice(0, TOURNAMENT_LIMITS.REASON_MAX);
      if (!cleanReason) throw new Error('বাতিলের কারণ লিখুন।');
      const batch = writeBatch(db);
      batch.update(doc(db, 'tournaments', tournament.id), {
        status: TournamentStatus.CANCELLED,
        cancelReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournament.id}`);
        throw new Error('টুর্নামেন্ট বাতিল করা যায়নি।');
      }
    },
    [uid, canEditTournament],
  );

  // Unused import guard helper kept explicit
  void getFixtureTeamNameById;

  const value = useMemo<TournamentContextValue>(
    () => ({
      tournaments,
      teamEntries,
      teamSecretsMap,
      fixtures,
      loading,
      canEditTournament,
      isCommittee,
      getTournamentById,
      getTeamsForTournament,
      getFixturesForTournament,
      getFixtureById,
      saveTournament,
      postTournamentNotice,
      addClubTeamToTournament,
      addOutsideTeamToTournament,
      updateOutsideTeam,
      removeTeamFromTournament,
      generateLeagueFixtures,
      generateKnockoutFixtures,
      saveFixture,
      cancelFixture,
      recordWalkover,
      saveFixtureResult,
      completeTournament,
      cancelTournament,
    }),
    [
      tournaments,
      teamEntries,
      teamSecretsMap,
      fixtures,
      loading,
      canEditTournament,
      isCommittee,
      getTournamentById,
      getTeamsForTournament,
      getFixturesForTournament,
      getFixtureById,
      saveTournament,
      postTournamentNotice,
      addClubTeamToTournament,
      addOutsideTeamToTournament,
      updateOutsideTeam,
      removeTeamFromTournament,
      generateLeagueFixtures,
      generateKnockoutFixtures,
      saveFixture,
      cancelFixture,
      recordWalkover,
      saveFixtureResult,
      completeTournament,
      cancelTournament,
    ],
  );

  return (
    <TournamentContext.Provider value={value}>
      {children}
    </TournamentContext.Provider>
  );
}

export function useTournament(): TournamentContextValue {
  const ctx = useContext(TournamentContext);
  if (!ctx) {
    throw new Error('useTournament must be used within TournamentProvider');
  }
  return ctx;
}
