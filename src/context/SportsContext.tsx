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
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { isClubRole } from '../lib/roles';
import { useAuth } from './AuthContext';
import { AccountStatus, ClubRole, OperationType } from '../types/club';
import {
  AudienceScope,
  NoticeCategory,
  NoticeStatus,
} from '../types/noticeMeeting';
import {
  MATCH_OUTCOME_META,
  MATCH_STATUS_META,
  MATCH_TYPE_META,
  MatchOutcome,
  MatchStatus,
  MatchType,
  PlayerStatus,
  getEffectiveMatchStatus,
  type MatchPlayerStat,
  type MatchResult,
  type MatchResultCorrection,
  type MatchSquadEntry,
  type SportsMatchRecord,
  type SportsPlayerRecord,
  type SportsTeamRecord,
} from '../types/sports';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function normSport(sport: string): string {
  return (sport || '').trim().toLowerCase();
}

function normJersey(val: string): string {
  return (val || '')
    .trim()
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

function buildSportsNoticePayload(match: {
  sport: string;
  teamName: string;
  opponent: string;
  dateTime: string;
  venue: string;
  matchType: MatchType;
  status: MatchStatus;
  statusReason: string;
  result?: MatchResult | null;
}) {
  const baseTitle = `${match.sport}: ${match.teamName} বনাম ${match.opponent}`;
  let title = baseTitle;
  const lines: string[] = [];

  if (match.status === MatchStatus.CANCELLED) {
    title = `[বাতিল] ${baseTitle}`;
    lines.push('এই ম্যাচটি বাতিল করা হয়েছে।');
    if (match.statusReason.trim()) lines.push(`কারণ: ${match.statusReason.trim()}`);
    lines.push('');
  } else if (match.status === MatchStatus.POSTPONED) {
    title = `[স্থগিত] ${baseTitle}`;
    lines.push('এই ম্যাচটি স্থগিত করা হয়েছে।');
    if (match.statusReason.trim()) lines.push(`কারণ: ${match.statusReason.trim()}`);
    lines.push('');
  } else if (match.status === MatchStatus.COMPLETED && match.result) {
    const outLabel = MATCH_OUTCOME_META[match.result.outcome]?.label || '';
    title = `[ফলাফল: ${outLabel}] ${baseTitle}`;
    lines.push(`ফলাফল: ${outLabel}`);
    lines.push(`স্কোর: ${match.teamName} ${match.result.ourScore} বনাম ${match.opponent} ${match.result.opponentScore}`);
    if (match.result.manOfTheMatchName) {
      lines.push(`ম্যান অব দ্য ম্যাচ: ${match.result.manOfTheMatchName}`);
    }
    if (match.result.summary.trim()) {
      lines.push('');
      lines.push(match.result.summary.trim());
    }
    if (match.result.corrections?.length) {
      const latest = match.result.corrections[match.result.corrections.length - 1];
      lines.push('');
      lines.push(`সংশোধিত ফলাফল (${latest.changedByName}): ${latest.reason}`);
    }
    lines.push('');
  }

  lines.push(`খেলা: ${match.sport}`);
  lines.push(`ধরন: ${MATCH_TYPE_META[match.matchType]?.label || match.matchType}`);
  lines.push(`দল: ${match.teamName} বনাম ${match.opponent}`);
  lines.push(`তারিখ ও সময়: ${formatMeetingDateTimeBnEn(match.dateTime)}`);
  lines.push(`মাঠ/স্থান: ${match.venue}`);

  return {
    title: title.slice(0, 160),
    body: lines.join('\n').slice(0, 3000),
  };
}

export interface PlayerFormInput {
  memberId: string;
  memberName: string;
  memberNumber: string;
  sport: string;
  jerseyNumber: string;
  position: string;
  teamId: string;
  status: PlayerStatus;
}

export interface TeamFormInput {
  name: string;
  sport: string;
  captainPlayerId: string;
  viceCaptainPlayerId: string;
  color: string;
  description: string;
}

export interface MatchFormInput {
  sport: string;
  teamId: string;
  teamName: string;
  opponent: string;
  dateTime: string;
  venue: string;
  matchType: MatchType;
  status: MatchStatus;
  manualStatus: boolean;
  statusReason: string;
  postNotice: boolean;
}

export interface MatchResultInput {
  ourScore: string;
  opponentScore: string;
  outcome: MatchOutcome;
  manOfTheMatchPlayerId: string;
  manOfTheMatchName: string;
  summary: string;
  playerStats: MatchPlayerStat[];
  photoDataUrl: string | null;
  photoChanged: boolean;
  correctionReason?: string;
}

export interface SportsContextValue {
  players: SportsPlayerRecord[];
  activePlayers: SportsPlayerRecord[];
  teams: SportsTeamRecord[];
  activeTeams: SportsTeamRecord[];
  matches: SportsMatchRecord[];
  nextUpcomingMatch: SportsMatchRecord | null;
  loading: boolean;
  canEditSports: boolean;
  canAdminSports: boolean;
  allSportNames: string[];
  getPlayerById: (id: string) => SportsPlayerRecord | undefined;
  getTeamById: (id: string) => SportsTeamRecord | undefined;
  getMatchById: (id: string) => SportsMatchRecord | undefined;
  findJerseyConflict: (
    sport: string,
    teamId: string,
    jerseyNumber: string,
    excludePlayerId?: string,
  ) => SportsPlayerRecord | undefined;
  savePlayer: (input: PlayerFormInput, existing?: SportsPlayerRecord | null) => Promise<SportsPlayerRecord>;
  removePlayerFromSport: (player: SportsPlayerRecord) => Promise<void>;
  restorePlayer: (player: SportsPlayerRecord) => Promise<void>;
  assignPlayerTeam: (player: SportsPlayerRecord, nextTeamId: string) => Promise<void>;
  saveTeam: (input: TeamFormInput, existing?: SportsTeamRecord | null) => Promise<SportsTeamRecord>;
  archiveTeam: (team: SportsTeamRecord, archived: boolean) => Promise<void>;
  saveMatch: (input: MatchFormInput, existing?: SportsMatchRecord | null) => Promise<SportsMatchRecord>;
  updateMatchStatus: (match: SportsMatchRecord, nextStatus: MatchStatus, reason: string) => Promise<void>;
  saveMatchSquad: (match: SportsMatchRecord, squad: MatchSquadEntry[]) => Promise<void>;
  saveMatchResult: (match: SportsMatchRecord, input: MatchResultInput) => Promise<void>;
  loadMatchPhoto: (matchId: string) => Promise<string | null>;
}

export const SportsContext = createContext<SportsContextValue | null>(null);

export function SportsProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();

  const uid = firebaseUser?.uid || '';
  const role = isClubRole(profile?.role) ? profile.role : null;
  const actorName = (profile?.name || '').trim().slice(0, 100);
  const isApproved = Boolean(firebaseUser && profile?.status === AccountStatus.APPROVED && role);

  const canEditSports =
    isApproved &&
    role !== null &&
    [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.SPORTS_SECRETARY].includes(role);

  const canAdminSports =
    isApproved &&
    role !== null &&
    [ClubRole.PRESIDENT, ClubRole.SPORTS_SECRETARY].includes(role);

  const [players, setPlayers] = useState<SportsPlayerRecord[]>([]);
  const [teams, setTeams] = useState<SportsTeamRecord[]>([]);
  const [matches, setMatches] = useState<SportsMatchRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const isSportsRole = role === ClubRole.SPORTS_SECRETARY;
  const shouldSubscribe = useIdleActivation(
    isApproved,
    ['/sports', '/gallery', '/achievements', '/calendar'],
    isSportsRole,
    650,
  );

  useEffect(() => {
    if (!isApproved) {
      setPlayers([]);
      setTeams([]);
      setMatches([]);
      setLoading(false);
      return;
    }
    if (!shouldSubscribe) {
      return;
    }

    setLoading(true);
    let playersReady = false;
    let teamsReady = false;
    let matchesReady = false;
    const checkDone = () => {
      if (playersReady && teamsReady && matchesReady) {
        setLoading(false);
      }
    };

    const unsubPlayers = onSnapshot(
      query(collection(db, 'sportsPlayers'), orderBy('memberName', 'asc'), limit(250)),
      (snap) => {
        setPlayers(snap.docs.map((d) => d.data() as SportsPlayerRecord));
        playersReady = true;
        checkDone();
      },
      (err) => {
        console.warn('sportsPlayers listener error', err);
        playersReady = true;
        checkDone();
      },
    );

    const unsubTeams = onSnapshot(
      query(collection(db, 'sportsTeams'), orderBy('name', 'asc'), limit(120)),
      (snap) => {
        setTeams(snap.docs.map((d) => d.data() as SportsTeamRecord));
        teamsReady = true;
        checkDone();
      },
      (err) => {
        console.warn('sportsTeams listener error', err);
        teamsReady = true;
        checkDone();
      },
    );

    const unsubMatches = onSnapshot(
      query(collection(db, 'sportsMatches'), orderBy('dateTime', 'desc'), limit(200)),
      (snap) => {
        setMatches(snap.docs.map((d) => d.data() as SportsMatchRecord));
        matchesReady = true;
        checkDone();
      },
      (err) => {
        console.warn('sportsMatches listener error', err);
        matchesReady = true;
        checkDone();
      },
    );

    return () => {
      unsubPlayers();
      unsubTeams();
      unsubMatches();
    };
  }, [isApproved, shouldSubscribe]);

  const activePlayers = useMemo(
    () => players.filter((p) => !p.removed),
    [players],
  );

  const activeTeams = useMemo(
    () => teams.filter((t) => !t.archived),
    [teams],
  );

  const allSportNames = useMemo(() => {
    const set = new Set<string>(['ক্রিকেট', 'ফুটবল']);
    for (const p of players) if (p.sport.trim()) set.add(p.sport.trim());
    for (const t of teams) if (t.sport.trim()) set.add(t.sport.trim());
    for (const m of matches) if (m.sport.trim()) set.add(m.sport.trim());
    return Array.from(set);
  }, [players, teams, matches]);

  const nextUpcomingMatch = useMemo(() => {
    const candidates = matches
      .filter((m) => {
        if (m.resultSaved) return false;
        const eff = getEffectiveMatchStatus(m);
        return eff === MatchStatus.UPCOMING || eff === MatchStatus.ONGOING;
      })
      .sort((a, b) => a.dateTime.localeCompare(b.dateTime));
    return candidates[0] || null;
  }, [matches]);

  const getPlayerById = useCallback(
    (id: string) => players.find((p) => p.id === id),
    [players],
  );

  const getTeamById = useCallback(
    (id: string) => teams.find((t) => t.id === id),
    [teams],
  );

  const getMatchById = useCallback(
    (id: string) => matches.find((m) => m.id === id),
    [matches],
  );

  const findJerseyConflict = useCallback(
    (sport: string, teamId: string, jerseyNumber: string, excludePlayerId?: string) => {
      const sKey = normSport(sport);
      const jKey = normJersey(jerseyNumber);
      if (!sKey || !jKey) return undefined;
      return players.find(
        (p) =>
          !p.removed &&
          p.id !== excludePlayerId &&
          normSport(p.sport) === sKey &&
          (p.teamId || '') === (teamId || '') &&
          normJersey(p.jerseyNumber) === jKey,
      );
    },
    [players],
  );

  const savePlayer = useCallback(
    async (input: PlayerFormInput, existing?: SportsPlayerRecord | null) => {
      if (!uid || !canEditSports) {
        throw new Error('খেলোয়াড় যোগ বা সম্পাদনার অনুমতি নেই।');
      }
      const cleanSport = input.sport.trim().slice(0, 40);
      const cleanJersey = normJersey(input.jerseyNumber).slice(0, 6);
      const cleanPos = input.position.trim().slice(0, 60);
      if (!input.memberId) throw new Error('একজন সদস্য নির্বাচন করুন।');
      if (!cleanSport) throw new Error('খেলার নাম লিখুন।');
      if (!cleanJersey) throw new Error('জার্সি নম্বর লিখুন।');

      // Check duplicate jersey within same sport + team
      const conflict = findJerseyConflict(cleanSport, input.teamId, cleanJersey, existing?.id);
      if (conflict) {
        const teamLabel = input.teamId
          ? getTeamById(input.teamId)?.name || 'এই দলে'
          : 'দল ছাড়া';
        throw new Error(
          `জার্সি নম্বর ${cleanJersey} ইতিমধ্যেই ${conflict.memberName}-এর নামে আছে (${cleanSport}, ${teamLabel})।`,
        );
      }

      // Check duplicate member + sport when adding new
      if (!existing) {
        const dup = players.find(
          (p) =>
            !p.removed &&
            p.memberId === input.memberId &&
            normSport(p.sport) === normSport(cleanSport),
        );
        if (dup) {
          throw new Error(
            `${input.memberName} ইতিমধ্যেই ${cleanSport}-এর খেলোয়াড় হিসেবে যুক্ত আছেন (জার্সি #${dup.jerseyNumber})।`,
          );
        }
      }

      const id = existing?.id || makeId('plr');
      const batch = writeBatch(db);

      if (existing) {
        // Clear old team captaincy if moved to another team
        if (existing.teamId && existing.teamId !== input.teamId) {
          const oldTeam = getTeamById(existing.teamId);
          if (
            oldTeam &&
            (oldTeam.captainPlayerId === existing.id ||
              oldTeam.viceCaptainPlayerId === existing.id)
          ) {
            batch.update(doc(db, 'sportsTeams', oldTeam.id), {
              captainPlayerId: oldTeam.captainPlayerId === existing.id ? '' : oldTeam.captainPlayerId,
              viceCaptainPlayerId:
                oldTeam.viceCaptainPlayerId === existing.id ? '' : oldTeam.viceCaptainPlayerId,
              updatedAt: serverTimestamp(),
            });
          }
        }

        batch.update(doc(db, 'sportsPlayers', id), {
          memberName: input.memberName.trim().slice(0, 120),
          memberNumber: input.memberNumber.trim().slice(0, 24),
          sport: cleanSport,
          jerseyNumber: cleanJersey,
          position: cleanPos,
          teamId: input.teamId || '',
          status: input.status,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'sportsPlayers', id), {
          id,
          memberId: input.memberId,
          memberName: input.memberName.trim().slice(0, 120),
          memberNumber: input.memberNumber.trim().slice(0, 24),
          sport: cleanSport,
          jerseyNumber: cleanJersey,
          position: cleanPos,
          teamId: input.teamId || '',
          status: input.status,
          removed: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `sportsPlayers/${id}`);
        throw new Error('খেলোয়াড় সংরক্ষণ করা যায়নি।');
      }

      return {
        id,
        memberId: input.memberId,
        memberName: input.memberName.trim().slice(0, 120),
        memberNumber: input.memberNumber.trim().slice(0, 24),
        sport: cleanSport,
        jerseyNumber: cleanJersey,
        position: cleanPos,
        teamId: input.teamId || '',
        status: input.status,
        removed: existing?.removed ?? false,
        createdBy: existing?.createdBy || uid,
        createdByName: existing?.createdByName || actorName,
      };
    },
    [uid, canEditSports, actorName, players, findJerseyConflict, getTeamById],
  );

  const removePlayerFromSport = useCallback(
    async (player: SportsPlayerRecord) => {
      if (!uid || !canEditSports) throw new Error('অনুমতি নেই।');
      const batch = writeBatch(db);
      batch.update(doc(db, 'sportsPlayers', player.id), {
        removed: true,
        updatedAt: serverTimestamp(),
      });
      if (player.teamId) {
        const team = getTeamById(player.teamId);
        if (
          team &&
          (team.captainPlayerId === player.id || team.viceCaptainPlayerId === player.id)
        ) {
          batch.update(doc(db, 'sportsTeams', team.id), {
            captainPlayerId: team.captainPlayerId === player.id ? '' : team.captainPlayerId,
            viceCaptainPlayerId:
              team.viceCaptainPlayerId === player.id ? '' : team.viceCaptainPlayerId,
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sportsPlayers/${player.id}`);
        throw new Error('খেলোয়াড়কে সরানো যায়নি।');
      }
    },
    [uid, canEditSports, getTeamById],
  );

  const restorePlayer = useCallback(
    async (player: SportsPlayerRecord) => {
      if (!uid || !canEditSports) throw new Error('অনুমতি নেই।');
      const conflict = findJerseyConflict(
        player.sport,
        player.teamId,
        player.jerseyNumber,
        player.id,
      );
      if (conflict) {
        throw new Error(
          `জার্সি নম্বর ${player.jerseyNumber} এখন ${conflict.memberName}-এর নামে আছে। আগে জার্সি নম্বর পরিবর্তন করুন।`,
        );
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'sportsPlayers', player.id), {
        removed: false,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sportsPlayers/${player.id}`);
        throw new Error('খেলোয়াড়কে ফিরিয়ে আনা যায়নি।');
      }
    },
    [uid, canEditSports, findJerseyConflict],
  );

  const assignPlayerTeam = useCallback(
    async (player: SportsPlayerRecord, nextTeamId: string) => {
      if (!uid || !canEditSports) throw new Error('অনুমতি নেই।');
      if ((player.teamId || '') === (nextTeamId || '')) return;

      if (nextTeamId) {
        const conflict = findJerseyConflict(
          player.sport,
          nextTeamId,
          player.jerseyNumber,
          player.id,
        );
        if (conflict) {
          throw new Error(
            `নতুন দলে জার্সি নম্বর ${player.jerseyNumber} ইতিমধ্যেই ${conflict.memberName}-এর নামে আছে।`,
          );
        }
      }

      const batch = writeBatch(db);
      if (player.teamId) {
        const oldTeam = getTeamById(player.teamId);
        if (
          oldTeam &&
          (oldTeam.captainPlayerId === player.id ||
            oldTeam.viceCaptainPlayerId === player.id)
        ) {
          batch.update(doc(db, 'sportsTeams', oldTeam.id), {
            captainPlayerId: oldTeam.captainPlayerId === player.id ? '' : oldTeam.captainPlayerId,
            viceCaptainPlayerId:
              oldTeam.viceCaptainPlayerId === player.id ? '' : oldTeam.viceCaptainPlayerId,
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.update(doc(db, 'sportsPlayers', player.id), {
        teamId: nextTeamId || '',
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sportsPlayers/${player.id}`);
        throw new Error('দল পরিবর্তন করা যায়নি।');
      }
    },
    [uid, canEditSports, findJerseyConflict, getTeamById],
  );

  const saveTeam = useCallback(
    async (input: TeamFormInput, existing?: SportsTeamRecord | null) => {
      if (!uid || !canEditSports) throw new Error('দল তৈরির বা সম্পাদনার অনুমতি নেই।');
      const cleanName = input.name.trim().slice(0, 120);
      const cleanSport = input.sport.trim().slice(0, 40);
      if (!cleanName) throw new Error('দলের নাম লিখুন।');
      if (!cleanSport) throw new Error('খেলার নাম লিখুন।');

      const id = existing?.id || makeId('team');
      const batch = writeBatch(db);

      if (existing) {
        batch.update(doc(db, 'sportsTeams', id), {
          name: cleanName,
          sport: cleanSport,
          captainPlayerId: input.captainPlayerId || '',
          viceCaptainPlayerId: input.viceCaptainPlayerId || '',
          color: input.color || '#EA580C',
          description: input.description.trim().slice(0, 500),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'sportsTeams', id), {
          id,
          name: cleanName,
          sport: cleanSport,
          captainPlayerId: input.captainPlayerId || '',
          viceCaptainPlayerId: input.viceCaptainPlayerId || '',
          color: input.color || '#EA580C',
          description: input.description.trim().slice(0, 500),
          archived: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Ensure picked captain / vice-captain are assigned to this team if they have no team conflict
      for (const pid of [input.captainPlayerId, input.viceCaptainPlayerId]) {
        if (!pid) continue;
        const p = getPlayerById(pid);
        if (p && !p.removed && p.teamId !== id) {
          batch.update(doc(db, 'sportsPlayers', pid), {
            teamId: id,
            updatedAt: serverTimestamp(),
          });
        }
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `sportsTeams/${id}`);
        throw new Error('দল সংরক্ষণ করা যায়নি।');
      }

      return {
        id,
        name: cleanName,
        sport: cleanSport,
        captainPlayerId: input.captainPlayerId || '',
        viceCaptainPlayerId: input.viceCaptainPlayerId || '',
        color: input.color || '#EA580C',
        description: input.description.trim().slice(0, 500),
        archived: existing?.archived ?? false,
        createdBy: existing?.createdBy || uid,
        createdByName: existing?.createdByName || actorName,
      };
    },
    [uid, canEditSports, actorName, getPlayerById],
  );

  const archiveTeam = useCallback(
    async (team: SportsTeamRecord, archived: boolean) => {
      if (!uid || !canAdminSports) {
        throw new Error('শুধু সভাপতি বা ক্রীড়া সম্পাদক দল সংরক্ষিত করতে পারবেন।');
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'sportsTeams', team.id), {
        archived,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sportsTeams/${team.id}`);
        throw new Error('দলের অবস্থা পরিবর্তন করা যায়নি।');
      }
    },
    [uid, canAdminSports],
  );

  const saveMatch = useCallback(
    async (input: MatchFormInput, existing?: SportsMatchRecord | null) => {
      if (!uid || !role || !canEditSports) {
        throw new Error('ম্যাচ যোগ বা সম্পাদনার অনুমতি নেই।');
      }
      if (existing?.resultSaved && !canAdminSports) {
        throw new Error('ফলাফল সংরক্ষিত হওয়ার পর শুধু সভাপতি বা ক্রীড়া সম্পাদক পরিবর্তন করতে পারবেন।');
      }

      const cleanSport = input.sport.trim().slice(0, 40);
      const cleanTeamName = (input.teamName || 'ক্লাব দল').trim().slice(0, 120);
      const cleanOpponent = input.opponent.trim().slice(0, 120);
      const cleanVenue = input.venue.trim().slice(0, 200);
      if (!cleanSport) throw new Error('খেলার নাম লিখুন।');
      if (!cleanOpponent) throw new Error('প্রতিপক্ষ দলের নাম লিখুন।');
      if (!input.dateTime || input.dateTime.length !== 16) {
        throw new Error('ম্যাচের তারিখ ও সময় নির্বাচন করুন।');
      }
      if (!cleanVenue) throw new Error('মাঠ বা স্থান লিখুন।');

      const dateStr = input.dateTime.slice(0, 10);
      const id = existing?.id || makeId('match');
      let linkedNoticeId = existing?.linkedNoticeId || '';
      const batch = writeBatch(db);

      const noticePayload = buildSportsNoticePayload({
        sport: cleanSport,
        teamName: cleanTeamName,
        opponent: cleanOpponent,
        dateTime: input.dateTime,
        venue: cleanVenue,
        matchType: input.matchType,
        status: input.status,
        statusReason: input.statusReason,
        result: existing?.result || null,
      });

      if (input.postNotice) {
        if (!linkedNoticeId) {
          linkedNoticeId = makeId('ntc');
          batch.set(doc(db, 'notices', linkedNoticeId), {
            id: linkedNoticeId,
            title: noticePayload.title,
            body: noticePayload.body,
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
        } else {
          batch.update(doc(db, 'notices', linkedNoticeId), {
            title: noticePayload.title,
            body: noticePayload.body,
            editedBy: uid,
            editedByName: actorName,
            editedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (existing) {
        batch.update(doc(db, 'sportsMatches', id), {
          sport: cleanSport,
          teamId: input.teamId || '',
          teamName: cleanTeamName,
          opponent: cleanOpponent,
          dateTime: input.dateTime,
          date: dateStr,
          venue: cleanVenue,
          matchType: input.matchType,
          status: input.status,
          manualStatus: input.manualStatus,
          statusReason: input.statusReason.trim().slice(0, 300),
          linkedNoticeId,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'sportsMatches', id), {
          id,
          sport: cleanSport,
          teamId: input.teamId || '',
          teamName: cleanTeamName,
          opponent: cleanOpponent,
          dateTime: input.dateTime,
          date: dateStr,
          venue: cleanVenue,
          matchType: input.matchType,
          status: input.status,
          manualStatus: input.manualStatus,
          statusReason: input.statusReason.trim().slice(0, 300),
          linkedNoticeId,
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
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `sportsMatches/${id}`);
        throw new Error('ম্যাচ সংরক্ষণ করা যায়নি।');
      }

      return {
        id,
        sport: cleanSport,
        teamId: input.teamId || '',
        teamName: cleanTeamName,
        opponent: cleanOpponent,
        dateTime: input.dateTime,
        date: dateStr,
        venue: cleanVenue,
        matchType: input.matchType,
        status: input.status,
        manualStatus: input.manualStatus,
        statusReason: input.statusReason.trim().slice(0, 300),
        linkedNoticeId,
        squad: existing?.squad || [],
        squadCorrected: existing?.squadCorrected || false,
        squadCorrectedByName: existing?.squadCorrectedByName || '',
        squadCorrectedAtMs: existing?.squadCorrectedAtMs || 0,
        resultSaved: existing?.resultSaved || false,
        result: existing?.result || null,
        createdBy: existing?.createdBy || uid,
        createdByName: existing?.createdByName || actorName,
      };
    },
    [uid, role, actorName, canEditSports, canAdminSports],
  );

  const updateMatchStatus = useCallback(
    async (match: SportsMatchRecord, nextStatus: MatchStatus, reason: string) => {
      if (!uid || !canEditSports) throw new Error('অনুমতি নেই।');
      if (match.resultSaved && !canAdminSports) {
        throw new Error('শুধু সভাপতি বা ক্রীড়া সম্পাদক এটি পরিবর্তন করতে পারবেন।');
      }
      const cleanReason = reason.trim().slice(0, 300);
      if (
        (nextStatus === MatchStatus.CANCELLED || nextStatus === MatchStatus.POSTPONED) &&
        !cleanReason
      ) {
        throw new Error('বাতিল বা স্থগিত করার কারণ লিখুন।');
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'sportsMatches', match.id), {
        status: nextStatus,
        manualStatus: true,
        statusReason: cleanReason,
        updatedAt: serverTimestamp(),
      });

      if (match.linkedNoticeId) {
        const noticePayload = buildSportsNoticePayload({
          ...match,
          status: nextStatus,
          statusReason: cleanReason,
        });
        batch.update(doc(db, 'notices', match.linkedNoticeId), {
          title: noticePayload.title,
          body: noticePayload.body,
          editedBy: uid,
          editedByName: actorName,
          editedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sportsMatches/${match.id}`);
        throw new Error(`অবস্থা "${MATCH_STATUS_META[nextStatus].label}" করা যায়নি।`);
      }
    },
    [uid, actorName, canEditSports, canAdminSports],
  );

  const saveMatchSquad = useCallback(
    async (match: SportsMatchRecord, squad: MatchSquadEntry[]) => {
      if (!uid || !canEditSports) throw new Error('অনুমতি নেই।');
      if (match.resultSaved && !canAdminSports) {
        throw new Error('ফলাফল সংরক্ষণের পর স্কোয়াড বদলাতে সভাপতি বা ক্রীড়া সম্পাদক প্রয়োজন।');
      }

      const batch = writeBatch(db);
      const isCorrection = match.resultSaved;
      batch.update(doc(db, 'sportsMatches', match.id), {
        squad: squad.slice(0, 40),
        squadCorrected: match.squadCorrected || isCorrection,
        squadCorrectedByName: isCorrection ? actorName : match.squadCorrectedByName,
        squadCorrectedAtMs: isCorrection ? Date.now() : match.squadCorrectedAtMs,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sportsMatches/${match.id}`);
        throw new Error('স্কোয়াড সংরক্ষণ করা যায়নি।');
      }
    },
    [uid, actorName, canEditSports, canAdminSports],
  );

  const saveMatchResult = useCallback(
    async (match: SportsMatchRecord, input: MatchResultInput) => {
      if (!uid || !canEditSports) throw new Error('ফলাফল সংরক্ষণের অনুমতি নেই।');
      const isCorrection = match.resultSaved && Boolean(match.result);
      if (isCorrection && !canAdminSports) {
        throw new Error('শুধু সভাপতি বা ক্রীড়া সম্পাদক ফলাফল সংশোধন করতে পারবেন।');
      }

      const cleanOur = input.ourScore.trim().slice(0, 60);
      const cleanOpp = input.opponentScore.trim().slice(0, 60);
      if (!cleanOur || !cleanOpp) {
        throw new Error('আমাদের ও প্রতিপক্ষের স্কোর লিখুন।');
      }
      const cleanReason = (input.correctionReason || '').trim().slice(0, 300);
      if (isCorrection && !cleanReason) {
        throw new Error('ফলাফল সংশোধনের কারণ লেখা বাধ্যতামূলক।');
      }

      const prev = match.result || null;
      const corrections: MatchResultCorrection[] = prev?.corrections ? [...prev.corrections] : [];
      if (isCorrection && prev) {
        const changes: string[] = [];
        if (prev.ourScore !== cleanOur || prev.opponentScore !== cleanOpp) {
          changes.push(`স্কোর: ${prev.ourScore}–${prev.opponentScore} → ${cleanOur}–${cleanOpp}`);
        }
        if (prev.outcome !== input.outcome) {
          changes.push(
            `ফলাফল: ${MATCH_OUTCOME_META[prev.outcome].label} → ${MATCH_OUTCOME_META[input.outcome].label}`,
          );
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

      const finalHasPhoto = input.photoChanged ? Boolean(input.photoDataUrl) : Boolean(prev?.hasPhoto);
      const result: MatchResult = {
        ourScore: cleanOur,
        opponentScore: cleanOpp,
        outcome: input.outcome,
        manOfTheMatchPlayerId: input.manOfTheMatchPlayerId || '',
        manOfTheMatchName: input.manOfTheMatchName || '',
        summary: input.summary.trim().slice(0, 1000),
        hasPhoto: finalHasPhoto,
        playerStats: input.playerStats,
        enteredBy: prev?.enteredBy || uid,
        enteredByName: prev?.enteredByName || actorName,
        enteredAtMs: prev?.enteredAtMs || Date.now(),
        corrections,
      };

      const batch = writeBatch(db);
      batch.update(doc(db, 'sportsMatches', match.id), {
        status: MatchStatus.COMPLETED,
        manualStatus: true,
        resultSaved: true,
        result,
        updatedAt: serverTimestamp(),
      });

      if (input.photoChanged) {
        const photoRef = doc(db, 'sportsMatchPhotos', match.id);
        if (input.photoDataUrl) {
          batch.set(photoRef, {
            matchId: match.id,
            dataUrl: input.photoDataUrl,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
        } else if (prev?.hasPhoto && canAdminSports) {
          batch.delete(photoRef);
        }
      }

      if (match.linkedNoticeId) {
        const noticePayload = buildSportsNoticePayload({
          ...match,
          status: MatchStatus.COMPLETED,
          result,
        });
        batch.update(doc(db, 'notices', match.linkedNoticeId), {
          title: noticePayload.title,
          body: noticePayload.body,
          editedBy: uid,
          editedByName: actorName,
          editedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sportsMatches/${match.id}`);
        throw new Error('ফলাফল সংরক্ষণ করা যায়নি।');
      }
    },
    [uid, actorName, canEditSports, canAdminSports],
  );

  const loadMatchPhoto = useCallback(async (matchId: string): Promise<string | null> => {
    try {
      const snap = await getDoc(doc(db, 'sportsMatchPhotos', matchId));
      return snap.exists() ? (snap.data().dataUrl as string) || null : null;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<SportsContextValue>(
    () => ({
      players,
      activePlayers,
      teams,
      activeTeams,
      matches,
      nextUpcomingMatch,
      loading,
      canEditSports,
      canAdminSports,
      allSportNames,
      getPlayerById,
      getTeamById,
      getMatchById,
      findJerseyConflict,
      savePlayer,
      removePlayerFromSport,
      restorePlayer,
      assignPlayerTeam,
      saveTeam,
      archiveTeam,
      saveMatch,
      updateMatchStatus,
      saveMatchSquad,
      saveMatchResult,
      loadMatchPhoto,
    }),
    [
      players,
      activePlayers,
      teams,
      activeTeams,
      matches,
      nextUpcomingMatch,
      loading,
      canEditSports,
      canAdminSports,
      allSportNames,
      getPlayerById,
      getTeamById,
      getMatchById,
      findJerseyConflict,
      savePlayer,
      removePlayerFromSport,
      restorePlayer,
      assignPlayerTeam,
      saveTeam,
      archiveTeam,
      saveMatch,
      updateMatchStatus,
      saveMatchSquad,
      saveMatchResult,
      loadMatchPhoto,
    ],
  );

  return <SportsContext.Provider value={value}>{children}</SportsContext.Provider>;
}

export function useSports(): SportsContextValue {
  const ctx = useContext(SportsContext);
  if (!ctx) {
    throw new Error('useSports must be used within SportsProvider');
  }
  return ctx;
}
