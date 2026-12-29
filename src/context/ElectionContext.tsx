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
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { normalizeEmail } from '../lib/errors';
import { publishClubPost } from '../lib/clubFeed';
import { logClubAudit } from '../lib/audit';
import { formatDateShortBnEn, getTodayLocalDate } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';
import { ROLE_META } from '../lib/roles';
import { OWNER_CLUB_ID, OWNER_CLUB_SLUG } from '../types/platform';
import { useAuth } from './AuthContext';
import { useMembers } from './MembersContext';
import {
  AccountStatus,
  COMMITTEE_ROLES,
  ClubRole,
  MemberStatus,
  type UserProfile,
} from '../types/club';
import { AudienceScope, NoticeCategory, NoticeStatus } from '../types/noticeMeeting';
import {
  CandidateStatus,
  ElectionStatus,
  PollAudience,
  PollPrivacy,
  PollResultVisibility,
  PollStatus,
  PollSuggestionStatus,
  buildCommitteeElectionNoticeBody,
  getEffectiveElectionStatus,
  isPollEnded,
  parseLocalDateEndMs,
  parseLocalDateTimeToMs,
  type CommitteeHistoryMember,
  type CommitteeHistoryRecord,
  type ElectionBallot,
  type ElectionCandidate,
  type ElectionPost,
  type ElectionRecord,
  type ElectionVoterMark,
  type ElectionVoterSnapshot,
  type PollBallot,
  type PollOption,
  type PollPublicVote,
  type PollRecord,
  type PollSuggestionRecord,
  type PollVoterMark,
} from '../types/election';

export interface CreateElectionInput {
  name: string;
  term: string;
  nominationEndDate: string;
  votingStartAt: string;
  votingEndAt: string;
  posts: ElectionPost[];
  startInNomination: boolean;
}

export interface AddCandidateInput {
  election: ElectionRecord;
  post: ElectionPost;
  memberId: string;
  symbol: string;
  statement: string;
}

export interface CreatePollInput {
  question: string;
  options: PollOption[];
  endDate: string;
  endTimestampMs?: number;
  audience: PollAudience;
  resultVisibility: PollResultVisibility;
  privacy: PollPrivacy;
  allowVoteChange: boolean;
  publishNotice: boolean;
  publishToFeed?: boolean;
  multipleChoice?: boolean;
  fromSuggestionId?: string;
}

export interface VoterEligibilityPreview {
  eligibleUsers: Array<{ uid: string; email: string; name: string; memberId: string }>;
  unaccountedActiveMembers: number;
  totalActiveMembers: number;
}

export interface ElectionContextValue {
  elections: ElectionRecord[];
  candidates: ElectionCandidate[];
  voterMarks: ElectionVoterMark[];
  committeeHistory: CommitteeHistoryRecord[];
  polls: PollRecord[];
  pollVoterMarks: PollVoterMark[];
  pollSuggestions: PollSuggestionRecord[];
  loading: boolean;
  isManager: boolean;
  isPresident: boolean;
  isCommittee: boolean;
  openVotingElections: ElectionRecord[];
  openPolls: PollRecord[];
  hasOpenVotingShortcut: boolean;
  getElectionCandidates: (electionId: string) => ElectionCandidate[];
  getElectionTurnout: (electionId: string) => number;
  hasUserVotedElection: (electionId: string) => boolean;
  getPollTurnoutSecret: (pollId: string) => number;
  hasUserVotedPollSecret: (pollId: string) => boolean;
  fetchElectionSnapshot: (electionId: string) => Promise<ElectionVoterSnapshot | null>;
  fetchElectionBallots: (electionId: string) => Promise<ElectionBallot[]>;
  fetchPollBallots: (pollId: string) => Promise<PollBallot[]>;
  fetchPollPublicVotes: (pollId: string) => Promise<PollPublicVote[]>;
  fetchMyPollPublicVote: (pollId: string) => Promise<PollPublicVote | null>;
  previewVoterEligibility: () => Promise<VoterEligibilityPreview>;
  createElection: (input: CreateElectionInput) => Promise<ElectionRecord>;
  setElectionStatus: (election: ElectionRecord, nextStatus: ElectionStatus) => Promise<void>;
  addCandidate: (input: AddCandidateInput) => Promise<void>;
  withdrawCandidate: (
    election: ElectionRecord,
    candidate: ElectionCandidate,
    reason: string,
  ) => Promise<void>;
  startElectionVoting: (election: ElectionRecord) => Promise<ElectionVoterSnapshot>;
  submitElectionBallot: (
    election: ElectionRecord,
    choices: Record<string, string>,
  ) => Promise<void>;
  closeElectionAndPublish: (election: ElectionRecord, reason: string) => Promise<void>;
  cancelElection: (election: ElectionRecord, reason: string) => Promise<void>;
  createReVoteElection: (
    parentElection: ElectionRecord,
    post: ElectionPost,
    tiedCandidates: ElectionCandidate[],
    votingStartAt: string,
    votingEndAt: string,
  ) => Promise<ElectionRecord>;
  executeHandover: (
    election: ElectionRecord,
    winnersByPost: Array<{ post: ElectionPost; candidate: ElectionCandidate }>,
  ) => Promise<{ note: string; noticeId: string }>;
  createPoll: (input: CreatePollInput) => Promise<PollRecord>;
  closePoll: (poll: PollRecord, reason: string) => Promise<void>;
  submitSecretPollVote: (poll: PollRecord, optionId: string) => Promise<void>;
  submitPublicPollVote: (
    poll: PollRecord,
    optionId: string,
    isUpdate: boolean,
  ) => Promise<void>;
  submitPollSuggestion: (text: string) => Promise<void>;
  dismissPollSuggestion: (suggestion: PollSuggestionRecord, reason: string) => Promise<void>;
}

export const ElectionContext = createContext<ElectionContextValue | null>(null);

function makeRandomBallotId(prefix: string): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function ElectionProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const { members } = useMembers();

  const uid = firebaseUser?.uid || '';
  const isApproved =
    Boolean(uid) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const isPresident = isApproved && profile?.role === ClubRole.PRESIDENT;
  const isManager =
    isApproved &&
    (profile?.role === ClubRole.PRESIDENT ||
      profile?.role === ClubRole.GENERAL_SECRETARY);
  const isCommittee =
    isApproved && Boolean(profile?.role && COMMITTEE_ROLES.includes(profile.role as ClubRole));

  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [candidates, setCandidates] = useState<ElectionCandidate[]>([]);
  const [voterMarks, setVoterMarks] = useState<ElectionVoterMark[]>([]);
  const [committeeHistory, setCommitteeHistory] = useState<CommitteeHistoryRecord[]>([]);
  const [polls, setPolls] = useState<PollRecord[]>([]);
  const [pollVoterMarks, setPollVoterMarks] = useState<PollVoterMark[]>([]);
  const [pollSuggestions, setPollSuggestions] = useState<PollSuggestionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const shouldSubscribe = useIdleActivation(
    isApproved,
    ['/elections', '/polls', '/chat', '/committee-history', '/more'],
    false,
    650,
  );

  useEffect(() => {
    if (!isApproved) {
      setElections([]);
      setCandidates([]);
      setVoterMarks([]);
      setCommitteeHistory([]);
      setPolls([]);
      setPollVoterMarks([]);
      setPollSuggestions([]);
      setLoading(false);
      return;
    }
    if (!shouldSubscribe) {
      return;
    }

    setLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 4) setLoading(false);
    };

    const unsubElections = onSnapshot(
      query(collection(db, 'elections'), limit(80)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ElectionRecord)
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setElections(list);
        markReady();
      },
      (err) => {
        console.error('Elections listen error:', err);
        markReady();
      },
    );

    const unsubCandidates = onSnapshot(
      query(collection(db, 'electionCandidates'), limit(250)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ElectionCandidate)
          .sort((a, b) => (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0));
        setCandidates(list);
        markReady();
      },
      (err) => {
        console.error('Election candidates listen error:', err);
        markReady();
      },
    );

    const unsubMarks = onSnapshot(
      query(collection(db, 'electionVoterMarks'), limit(400)),
      (snap) => {
        setVoterMarks(snap.docs.map((d) => d.data() as ElectionVoterMark));
      },
      (err) => {
        console.error('Election voter marks listen error:', err);
      },
    );

    const unsubHistory = onSnapshot(
      query(collection(db, 'committeeHistory'), limit(80)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CommitteeHistoryRecord)
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setCommitteeHistory(list);
        markReady();
      },
      (err) => {
        console.error('Committee history listen error:', err);
        markReady();
      },
    );

    const pollsQuery = isCommittee
      ? query(collection(db, 'polls'), limit(100))
      : query(collection(db, 'polls'), where('audience', '==', PollAudience.ALL), limit(100));
    const unsubPolls = onSnapshot(
      pollsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PollRecord)
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setPolls(list);
        markReady();
      },
      (err) => {
        console.error('Polls listen error:', err);
        markReady();
      },
    );

    const unsubPollMarks = onSnapshot(
      query(collection(db, 'pollVoterMarks'), limit(400)),
      (snap) => {
        setPollVoterMarks(snap.docs.map((d) => d.data() as PollVoterMark));
      },
      (err) => {
        console.error('Poll voter marks listen error:', err);
      },
    );

    const suggestionsQuery = isManager
      ? query(collection(db, 'pollSuggestions'), limit(100))
      : query(collection(db, 'pollSuggestions'), where('authorUid', '==', uid), limit(100));
    const unsubSuggestions = onSnapshot(
      suggestionsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PollSuggestionRecord)
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setPollSuggestions(list);
      },
      (err) => {
        console.error('Poll suggestions listen error:', err);
      },
    );

    return () => {
      unsubElections();
      unsubCandidates();
      unsubMarks();
      unsubHistory();
      unsubPolls();
      unsubPollMarks();
      unsubSuggestions();
    };
  }, [isApproved, shouldSubscribe, isCommittee, isManager, uid]);

  const openVotingElections = useMemo(
    () =>
      elections.filter(
        (e) => getEffectiveElectionStatus(e) === ElectionStatus.VOTING,
      ),
    [elections],
  );

  const openPolls = useMemo(
    () => polls.filter((p) => !isPollEnded(p)),
    [polls],
  );

  const hasOpenVotingShortcut = openVotingElections.length > 0 || openPolls.length > 0;

  const getElectionCandidates = useCallback(
    (electionId: string) => candidates.filter((c) => c.electionId === electionId),
    [candidates],
  );

  const getElectionTurnout = useCallback(
    (electionId: string) => voterMarks.filter((m) => m.electionId === electionId).length,
    [voterMarks],
  );

  const hasUserVotedElection = useCallback(
    (electionId: string) =>
      Boolean(uid) &&
      voterMarks.some((m) => m.electionId === electionId && m.uid === uid),
    [uid, voterMarks],
  );

  const getPollTurnoutSecret = useCallback(
    (pollId: string) => pollVoterMarks.filter((m) => m.pollId === pollId).length,
    [pollVoterMarks],
  );

  const hasUserVotedPollSecret = useCallback(
    (pollId: string) =>
      Boolean(uid) &&
      pollVoterMarks.some((m) => m.pollId === pollId && m.uid === uid),
    [uid, pollVoterMarks],
  );

  const fetchElectionSnapshot = useCallback(
    async (electionId: string): Promise<ElectionVoterSnapshot | null> => {
      const snap = await getDoc(doc(db, 'electionVoterSnapshots', electionId));
      return snap.exists() ? (snap.data() as ElectionVoterSnapshot) : null;
    },
    [],
  );

  const fetchElectionBallots = useCallback(
    async (electionId: string): Promise<ElectionBallot[]> => {
      const q = query(
        collection(db, 'electionBallots'),
        where('electionId', '==', electionId),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as ElectionBallot);
    },
    [],
  );

  const fetchPollBallots = useCallback(
    async (pollId: string): Promise<PollBallot[]> => {
      const q = query(
        collection(db, 'pollBallots'),
        where('pollId', '==', pollId),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as PollBallot);
    },
    [],
  );

  const fetchPollPublicVotes = useCallback(
    async (pollId: string): Promise<PollPublicVote[]> => {
      const q = query(
        collection(db, 'pollPublicVotes'),
        where('pollId', '==', pollId),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as PollPublicVote);
    },
    [],
  );

  const fetchMyPollPublicVote = useCallback(
    async (pollId: string): Promise<PollPublicVote | null> => {
      if (!uid) return null;
      const snap = await getDoc(doc(db, 'pollPublicVotes', `${pollId}_${uid}`));
      return snap.exists() ? (snap.data() as PollPublicVote) : null;
    },
    [uid],
  );

  const previewVoterEligibility = useCallback(async (): Promise<VoterEligibilityPreview> => {
    const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);
    const approvedUsersSnap = await getDocs(
      query(collection(db, 'users'), where('status', '==', AccountStatus.APPROVED)),
    );
    const userByEmail = new Map<string, UserProfile>();
    for (const d of approvedUsersSnap.docs) {
      const u = d.data() as UserProfile;
      if (u.email) userByEmail.set(normalizeEmail(u.email), u);
    }

    const eligibleUsers: VoterEligibilityPreview['eligibleUsers'] = [];
    const seenUids = new Set<string>();
    let unaccountedActiveMembers = 0;

    for (const m of activeMembers) {
      const email = normalizeEmail(m.email || '');
      const matched = email ? userByEmail.get(email) : undefined;
      if (matched && !seenUids.has(matched.uid)) {
        seenUids.add(matched.uid);
        eligibleUsers.push({
          uid: matched.uid,
          email: matched.email,
          name: m.name,
          memberId: m.id,
        });
      } else {
        unaccountedActiveMembers += 1;
      }
    }

    return {
      eligibleUsers,
      unaccountedActiveMembers,
      totalActiveMembers: activeMembers.length,
    };
  }, [members]);

  const createElection = useCallback(
    async (input: CreateElectionInput): Promise<ElectionRecord> => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক নির্বাচন তৈরি করতে পারবেন।');
      }
      const ref = doc(collection(db, 'elections'));
      const endMs = parseLocalDateTimeToMs(input.votingEndAt);
      const record: Record<string, unknown> = {
        id: ref.id,
        name: input.name.trim(),
        term: input.term.trim(),
        nominationEndDate: input.nominationEndDate.trim(),
        votingStartAt: input.votingStartAt.trim(),
        votingEndAt: input.votingEndAt.trim(),
        status: input.startInNomination
          ? ElectionStatus.NOMINATION
          : ElectionStatus.UPCOMING,
        posts: input.posts,
        voterCount: 0,
        unaccountedMemberCount: 0,
        parentElectionId: '',
        reVotePostTitle: '',
        closedEarly: false,
        closeReason: '',
        closedBy: '',
        closedByName: '',
        cancelReason: '',
        cancelledBy: '',
        cancelledByName: '',
        handoverDone: false,
        handoverBy: '',
        handoverByName: '',
        handoverNoticeId: '',
        handoverNote: '',
        createdBy: uid,
        createdByName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (endMs > 0) {
        record.votingEndTimestamp = Timestamp.fromMillis(endMs);
      }

      const batch = writeBatch(db);
      batch.set(ref, record);
      await batch.commit();
      return record as unknown as ElectionRecord;
    },
    [isManager, profile, uid],
  );

  const setElectionStatus = useCallback(
    async (election: ElectionRecord, nextStatus: ElectionStatus) => {
      if (!isManager) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক অবস্থা পরিবর্তন করতে পারবেন।');
      }
      await updateDoc(doc(db, 'elections', election.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    },
    [isManager],
  );

  const addCandidate = useCallback(
    async (input: AddCandidateInput) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক প্রার্থী যোগ করতে পারবেন।');
      }
      const member = members.find((m) => m.id === input.memberId);
      if (!member) {
        throw new Error('নির্বাচিত সদস্য পাওয়া যায়নি।');
      }
      const alreadyActive = candidates.find(
        (c) =>
          c.electionId === input.election.id &&
          c.memberId === member.id &&
          c.status === CandidateStatus.ACTIVE,
      );
      if (alreadyActive) {
        throw new Error(
          `${member.name} ইতিমধ্যেই "${alreadyActive.postTitle}" পদে প্রার্থী আছেন। এক নির্বাচনে একজন সদস্য একটি পদেই দাঁড়াতে পারবেন।`,
        );
      }

      const ref = doc(collection(db, 'electionCandidates'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        electionId: input.election.id,
        postId: input.post.id,
        postTitle: input.post.title,
        memberId: member.id,
        memberNumber: member.memberNumber,
        name: member.name,
        symbol: input.symbol.trim(),
        statement: input.statement.trim().slice(0, 300),
        status: CandidateStatus.ACTIVE,
        withdrawReason: '',
        createdBy: uid,
        createdByName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [candidates, isManager, members, profile, uid],
  );

  const withdrawCandidate = useCallback(
    async (
      election: ElectionRecord,
      candidate: ElectionCandidate,
      reason: string,
    ) => {
      if (!isManager) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক প্রত্যাহার নথিভুক্ত করতে পারবেন।');
      }
      if (
        election.status !== ElectionStatus.UPCOMING &&
        election.status !== ElectionStatus.NOMINATION
      ) {
        throw new Error('ভোট শুরু হওয়ার পর প্রার্থী পরিবর্তন করা যায় না।');
      }
      await updateDoc(doc(db, 'electionCandidates', candidate.id), {
        status: CandidateStatus.WITHDRAWN,
        withdrawReason: reason.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    },
    [isManager],
  );

  const startElectionVoting = useCallback(
    async (election: ElectionRecord): Promise<ElectionVoterSnapshot> => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক ভোট শুরু করতে পারবেন।');
      }
      const preview = await previewVoterEligibility();
      if (preview.eligibleUsers.length === 0) {
        throw new Error(
          'ভোট দেওয়ার মতো কোনো অনুমোদিত লগইন অ্যাকাউন্টযুক্ত সক্রিয় সদস্য পাওয়া যায়নি। সদস্য প্রোফাইলে লগইন ইমেইল যুক্ত আছে কিনা যাচাই করুন।',
        );
      }

      const endMs = parseLocalDateTimeToMs(election.votingEndAt);
      if (endMs <= Date.now()) {
        throw new Error('ভোট শেষের সময় অবশ্যই বর্তমান সময়ের পরের হতে হবে।');
      }

      const voterUids = preview.eligibleUsers.map((u) => u.uid);
      const snapshotRef = doc(db, 'electionVoterSnapshots', election.id);
      const electionRef = doc(db, 'elections', election.id);

      const batch = writeBatch(db);
      batch.set(snapshotRef, {
        electionId: election.id,
        voterUids,
        voterCount: voterUids.length,
        unaccountedMemberCount: preview.unaccountedActiveMembers,
        frozenBy: uid,
        frozenByName: profile.name,
        frozenAt: serverTimestamp(),
      });
      batch.update(electionRef, {
        status: ElectionStatus.VOTING,
        voterCount: voterUids.length,
        unaccountedMemberCount: preview.unaccountedActiveMembers,
        votingEndTimestamp: Timestamp.fromMillis(endMs),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        electionId: election.id,
        voterUids,
        voterCount: voterUids.length,
        unaccountedMemberCount: preview.unaccountedActiveMembers,
        frozenBy: uid,
        frozenByName: profile.name,
      };
    },
    [isManager, previewVoterEligibility, profile, uid],
  );

  const submitElectionBallot = useCallback(
    async (election: ElectionRecord, choices: Record<string, string>) => {
      if (!uid) throw new Error('লগইন করা প্রয়োজন।');

      const markRef = doc(db, 'electionVoterMarks', `${election.id}_${uid}`);
      const existingMark = await getDoc(markRef);
      if (existingMark.exists()) {
        throw new Error('আপনি ইতিমধ্যেই এই নির্বাচনে ভোট দিয়েছেন।');
      }

      const batch = writeBatch(db);
      // 1) Participation lock — strictly NO choice/post/candidate data
      batch.set(markRef, {
        id: `${election.id}_${uid}`,
        electionId: election.id,
        uid,
        submittedAt: serverTimestamp(),
      });

      // 2) Unlinked anonymous ballot docs — random ID, NO uid, NO email, NO timestamp
      for (const post of election.posts) {
        const ballotId = makeRandomBallotId('blt');
        const ballotRef = doc(db, 'electionBallots', ballotId);
        const choiceId = choices[post.id] || '';
        batch.set(ballotRef, {
          id: ballotId,
          electionId: election.id,
          postId: post.id,
          candidateId: choiceId,
        });
      }

      await batch.commit();
    },
    [uid],
  );

  const closeElectionAndPublish = useCallback(
    async (election: ElectionRecord, reason: string) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক ভোট বন্ধ করতে পারবেন।');
      }
      const endMs = election.votingEndTimestamp
        ? election.votingEndTimestamp.toMillis()
        : parseLocalDateTimeToMs(election.votingEndAt);
      const isEarly = endMs > Date.now();
      if (isEarly && !reason.trim()) {
        throw new Error('নির্ধারিত সময়ের আগে ভোট বন্ধ করতে কারণ লেখা বাধ্যতামূলক।');
      }

      await updateDoc(doc(db, 'elections', election.id), {
        status: ElectionStatus.PUBLISHED,
        closedEarly: isEarly,
        closeReason: reason.trim().slice(0, 300),
        closedBy: uid,
        closedByName: profile.name,
        updatedAt: serverTimestamp(),
      });
    },
    [isManager, profile, uid],
  );

  const cancelElection = useCallback(
    async (election: ElectionRecord, reason: string) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক নির্বাচন বাতিল করতে পারবেন।');
      }
      if (getEffectiveElectionStatus(election) === ElectionStatus.PUBLISHED) {
        throw new Error('ফলাফল প্রকাশের পর নির্বাচন বাতিল করা যাবে না।');
      }
      if (!reason.trim()) {
        throw new Error('বাতিলের কারণ লেখা বাধ্যতামূলক।');
      }

      await updateDoc(doc(db, 'elections', election.id), {
        status: ElectionStatus.CANCELLED,
        cancelReason: reason.trim().slice(0, 300),
        cancelledBy: uid,
        cancelledByName: profile.name,
        updatedAt: serverTimestamp(),
      });
    },
    [isManager, profile, uid],
  );

  const createReVoteElection = useCallback(
    async (
      parentElection: ElectionRecord,
      post: ElectionPost,
      tiedCandidates: ElectionCandidate[],
      votingStartAt: string,
      votingEndAt: string,
    ): Promise<ElectionRecord> => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক পুনঃভোট তৈরি করতে পারবেন।');
      }
      const endMs = parseLocalDateTimeToMs(votingEndAt);
      if (endMs <= Date.now()) {
        throw new Error('ভোট শেষের সময় বর্তমান সময়ের পরের হতে হবে।');
      }

      const ref = doc(collection(db, 'elections'));
      const batch = writeBatch(db);
      const record: Record<string, unknown> = {
        id: ref.id,
        name: `${parentElection.name} — পুনঃভোট (${post.title})`.slice(0, 140),
        term: parentElection.term,
        nominationEndDate: '',
        votingStartAt,
        votingEndAt,
        votingEndTimestamp: Timestamp.fromMillis(endMs),
        status: ElectionStatus.NOMINATION,
        posts: [{ ...post, order: 0 }],
        voterCount: 0,
        unaccountedMemberCount: 0,
        parentElectionId: parentElection.id,
        reVotePostTitle: post.title,
        closedEarly: false,
        closeReason: '',
        closedBy: '',
        closedByName: '',
        cancelReason: '',
        cancelledBy: '',
        cancelledByName: '',
        handoverDone: false,
        handoverBy: '',
        handoverByName: '',
        handoverNoticeId: '',
        handoverNote: '',
        createdBy: uid,
        createdByName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, record);

      for (const c of tiedCandidates) {
        const cRef = doc(collection(db, 'electionCandidates'));
        batch.set(cRef, {
          id: cRef.id,
          electionId: ref.id,
          postId: post.id,
          postTitle: post.title,
          memberId: c.memberId,
          memberNumber: c.memberNumber,
          name: c.name,
          symbol: c.symbol,
          statement: c.statement,
          status: CandidateStatus.ACTIVE,
          withdrawReason: '',
          createdBy: uid,
          createdByName: profile.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return record as unknown as ElectionRecord;
    },
    [isManager, profile, uid],
  );

  const executeHandover = useCallback(
    async (
      election: ElectionRecord,
      winnersByPost: Array<{ post: ElectionPost; candidate: ElectionCandidate }>,
    ): Promise<{ note: string; noticeId: string }> => {
      if (!isPresident || !profile) {
        throw new Error('শুধু বর্তমান সভাপতি নতুন কমিটি কার্যকর করতে পারবেন।');
      }
      if (election.handoverDone) {
        throw new Error('এই নির্বাচনের দায়িত্ব হস্তান্তর ইতিমধ্যেই সম্পন্ন হয়েছে।');
      }

      // Fetch all users to sync login account roles
      const usersSnap = await getDocs(collection(db, 'users'));
      const userByEmail = new Map<string, UserProfile>();
      for (const d of usersSnap.docs) {
        const u = d.data() as UserProfile;
        if (u.email) userByEmail.set(normalizeEmail(u.email), u);
      }

      // Save outgoing committee members before updating
      const outgoingCommittee: CommitteeHistoryMember[] = members
        .filter((m) => m.status === MemberStatus.ACTIVE && COMMITTEE_ROLES.includes(m.role))
        .map((m) => ({
          memberId: m.id,
          memberNumber: m.memberNumber,
          name: m.name,
          role: m.role,
          roleLabel: ROLE_META[m.role]?.label || m.role,
        }));

      const newRoleByMemberId = new Map<string, ClubRole>();
      const newCommitteeSummary: CommitteeHistoryMember[] = [];
      for (const { post, candidate } of winnersByPost) {
        if (post.roleKey && COMMITTEE_ROLES.includes(post.roleKey as ClubRole)) {
          const role = post.roleKey as ClubRole;
          newRoleByMemberId.set(candidate.memberId, role);
          newCommitteeSummary.push({
            memberId: candidate.memberId,
            memberNumber: candidate.memberNumber,
            name: candidate.name,
            role,
            roleLabel: post.title,
          });
        }
      }

      const batch = writeBatch(db);
      let presidentDelta = 0;
      let keptSelfAsPresident = false;
      const updatedUserUids = new Set<string>();

      // Update outgoing committee member records not retaining a role
      for (const m of members) {
        if (m.status !== MemberStatus.ACTIVE) continue;
        const nextRole = newRoleByMemberId.get(m.id);
        const wasCommittee = COMMITTEE_ROLES.includes(m.role);

        if (nextRole && nextRole !== m.role) {
          batch.update(doc(db, 'members', m.id), {
            role: nextRole,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
        } else if (!nextRole && wasCommittee) {
          // Only demote non-president roles or other presidents if not current self-lockout
          const mEmail = normalizeEmail(m.email || '');
          const matchedUser = mEmail ? userByEmail.get(mEmail) : undefined;
          const isSelf = matchedUser?.uid === uid;
          if (!isSelf || m.role !== ClubRole.PRESIDENT) {
            batch.update(doc(db, 'members', m.id), {
              role: ClubRole.MEMBER,
              updatedBy: uid,
              updatedAt: serverTimestamp(),
            });
          }
        }

        // Sync matching login user account role
        const mEmail = normalizeEmail(m.email || '');
        const matchedUser = mEmail ? userByEmail.get(mEmail) : undefined;
        if (!matchedUser || matchedUser.status !== AccountStatus.APPROVED) continue;
        if (updatedUserUids.has(matchedUser.uid)) continue;

        const targetRole: ClubRole | null =
          nextRole ?? (wasCommittee ? ClubRole.MEMBER : null);
        if (!targetRole || matchedUser.role === targetRole) continue;

        if (matchedUser.uid === uid && targetRole !== ClubRole.PRESIDENT) {
          keptSelfAsPresident = true;
          continue;
        }

        if (
          matchedUser.role !== ClubRole.PRESIDENT &&
          targetRole === ClubRole.PRESIDENT
        ) {
          presidentDelta += 1;
        } else if (
          matchedUser.role === ClubRole.PRESIDENT &&
          targetRole !== ClubRole.PRESIDENT
        ) {
          presidentDelta -= 1;
        }

        updatedUserUids.add(matchedUser.uid);
        batch.update(doc(db, 'users', matchedUser.uid), {
          role: targetRole,
          status: AccountStatus.APPROVED,
          updatedAt: serverTimestamp(),
        });
      }

      if (presidentDelta !== 0) {
        batch.update(doc(db, 'system', 'bootstrap'), {
          presidentCount: increment(presidentDelta),
          updatedAt: serverTimestamp(),
        });
      }

      const note = keptSelfAsPresident
        ? 'নতুন সভাপতিকে দায়িত্ব দেওয়া হয়েছে। নিরাপত্তার কারণে আপনার বর্তমান সভাপতি অ্যাকাউন্টটি স্বয়ংক্রিয়ভাবে নামানো হয়নি—প্রয়োজনে নতুন সভাপতি অনুমোদন পাতা থেকে পরিবর্তন করতে পারবেন।'
        : 'নতুন কমিটি সফলভাবে কার্যকর হয়েছে।';

      // Save outgoing committee in committeeHistory
      const historyRef = doc(collection(db, 'committeeHistory'));
      batch.set(historyRef, {
        id: historyRef.id,
        electionId: election.id,
        electionName: election.name,
        term: `পূর্বের কমিটি (মেয়াদ শেষ: ${election.term})`.slice(0, 60),
        fromLabel: 'পূর্বের দায়িত্বকাল',
        toDate: getTodayLocalDate(),
        members: outgoingCommittee,
        handoverBy: uid,
        handoverByName: profile.name,
        note: note.slice(0, 400),
        createdAt: serverTimestamp(),
      });

      // Publish notice with new committee
      const noticeRef = doc(collection(db, 'notices'));
      batch.set(noticeRef, {
        id: noticeRef.id,
        title: `নতুন কমিটি ঘোষণা — ${election.term}`.slice(0, 160),
        body: buildCommitteeElectionNoticeBody(
          election.name,
          election.term,
          newCommitteeSummary,
        ),
        category: NoticeCategory.GENERAL,
        audience: AudienceScope.ALL,
        pinned: true,
        hasPhoto: false,
        expiryDate: '',
        status: NoticeStatus.ACTIVE,
        linkedMeetingId: '',
        deceasedName: '',
        janazaTime: '',
        janazaPlace: '',
        authorUid: uid,
        authorName: profile.name,
        authorRole: profile.role,
        editedBy: '',
        editedByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'elections', election.id), {
        handoverDone: true,
        handoverBy: uid,
        handoverByName: profile.name,
        handoverAt: serverTimestamp(),
        handoverNoticeId: noticeRef.id,
        handoverNote: note.slice(0, 400),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      return { note, noticeId: noticeRef.id };
    },
    [isPresident, members, profile, uid],
  );

  const createPoll = useCallback(
    async (input: CreatePollInput): Promise<PollRecord> => {
      const canCreate =
        isManager ||
        (input.audience === PollAudience.ALL && isApproved) ||
        (input.audience === PollAudience.COMMITTEE && isCommittee);
      if (!canCreate || !profile) {
        throw new Error('এই রুমে মতামত জরিপ তৈরি করার অনুমতি আপনার নেই।');
      }
      const parsedEndMs =
        typeof input.endTimestampMs === 'number' && input.endTimestampMs > 0
          ? input.endTimestampMs
          : parseLocalDateEndMs(input.endDate);
      const pollRef = doc(collection(db, 'polls'));
      const allowVoteChange =
        input.privacy === PollPrivacy.PUBLIC ? input.allowVoteChange : false;

      let linkedNoticeId = '';
      const batch = writeBatch(db);

      if (input.publishNotice && isManager) {
        const noticeRef = doc(collection(db, 'notices'));
        linkedNoticeId = noticeRef.id;
        const optionLines = input.options.map((o, i) => `${toBanglaDigits(i + 1)}. ${o.text}`).join('\n');
        const modeHint = input.multipleChoice ? '\n(একাধিক বিকল্প নির্বাচন করা যাবে)' : '';
        batch.set(noticeRef, {
          id: noticeRef.id,
          title: `মতামত জরিপ: ${input.question}`.slice(0, 160),
          body: `নতুন মতামত জরিপ চালু হয়েছে। শেষ তারিখ: ${formatDateShortBnEn(input.endDate)}${modeHint}\n\nবিকল্পসমূহ:\n${optionLines}\n\nনির্বাচন ও ভোট অংশে গিয়ে আপনার মতামত দিন।`.slice(
            0,
            3000,
          ),
          category: NoticeCategory.GENERAL,
          audience:
            input.audience === PollAudience.COMMITTEE
              ? AudienceScope.COMMITTEE
              : AudienceScope.ALL,
          pinned: false,
          hasPhoto: false,
          expiryDate: input.endDate,
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: uid,
          authorName: profile.name,
          authorRole: profile.role,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const record: Record<string, unknown> = {
        id: pollRef.id,
        question: input.question.trim(),
        options: input.options.map((o) => ({ id: o.id, text: o.text.trim() })),
        endDate: input.endDate,
        endTimestamp: Timestamp.fromMillis(parsedEndMs > 0 ? parsedEndMs : Date.now() + 7 * 86400000),
        audience: input.audience,
        resultVisibility: input.resultVisibility,
        privacy: input.privacy,
        allowVoteChange,
        allowMultiple: Boolean(input.multipleChoice),
        linkedNoticeId,
        status: PollStatus.OPEN,
        closedReason: '',
        createdBy: uid,
        createdByName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(pollRef, record);

      if (input.fromSuggestionId) {
        batch.update(doc(db, 'pollSuggestions', input.fromSuggestionId), {
          status: PollSuggestionStatus.CONVERTED,
          linkedPollId: pollRef.id,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      if (input.publishToFeed) {
        const optionLines = input.options
          .map((o, i) => `${toBanglaDigits(i + 1)}. ${o.text}`)
          .join('\n');
        const shareUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/polls/${pollRef.id}`;
        try {
          let clubNameBn = 'ক্লাব';
          let clubLogoUrl = '';
          try {
            const clubSnap = await getDoc(doc(db, 'clubs', OWNER_CLUB_ID));
            if (clubSnap.exists()) {
              const cd = clubSnap.data() as { nameBn?: string; logoUrl?: string; logoDataUrl?: string };
              clubNameBn = cd.nameBn || 'ক্লাব';
              clubLogoUrl = cd.logoUrl || cd.logoDataUrl || '';
            }
          } catch {
            // Fall back to default label
          }
          await publishClubPost({
            clubId: OWNER_CLUB_ID,
            clubNameBn,
            clubSlug: OWNER_CLUB_SLUG,
            clubLogoUrl,
            authorUid: uid,
            authorName: profile.name,
            authorRole: profile.role,
            visibility: 'club',
            sourceType: 'manual',
            title: `মতামত জরিপ: ${input.question.trim()}`.slice(0, 140),
            text: `${optionLines}\n\nশেষ তারিখ: ${formatDateShortBnEn(input.endDate)}${
              input.multipleChoice ? '\nএকাধিক বিকল্প নির্বাচন করা যাবে।' : ''
            }\nভোট দিন: ${shareUrl}`.slice(0, 2000),
          });
        } catch (err) {
          console.error('Poll feed publish skipped:', err);
        }
      }

      return record as unknown as PollRecord;
    },
    [isApproved, isCommittee, isManager, profile, uid],
  );

  const closePoll = useCallback(
    async (poll: PollRecord, reason: string) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক ভোট বন্ধ করতে পারবেন।');
      }
      const trimmedReason = reason.trim().slice(0, 300);
      await updateDoc(doc(db, 'polls', poll.id), {
        status: PollStatus.CLOSED,
        closedReason: trimmedReason,
        updatedAt: serverTimestamp(),
      });
      void logClubAudit({
        action: 'poll_close',
        category: 'committee',
        targetId: poll.id,
        targetName: poll.question.slice(0, 120),
        summary: `${profile.name} একটি মতামত জরিপ বন্ধ করেছেন${trimmedReason ? `: ${trimmedReason}` : ''}`,
        actorUid: uid,
        actorName: profile.name,
        actorRole: profile.role,
        clubId: OWNER_CLUB_ID,
      });
    },
    [isManager, profile, uid],
  );

  const submitSecretPollVote = useCallback(
    async (poll: PollRecord, optionId: string) => {
      if (!uid) throw new Error('লগইন করা প্রয়োজন।');
      const markRef = doc(db, 'pollVoterMarks', `${poll.id}_${uid}`);
      const existing = await getDoc(markRef);
      if (existing.exists()) {
        throw new Error('আপনি ইতিমধ্যেই এই মতামত ভোটে অংশ নিয়েছেন।');
      }
      const ballotId = makeRandomBallotId('pblt');
      const ballotRef = doc(db, 'pollBallots', ballotId);

      const batch = writeBatch(db);
      batch.set(markRef, {
        id: `${poll.id}_${uid}`,
        pollId: poll.id,
        uid,
        votedAt: serverTimestamp(),
      });
      batch.set(ballotRef, {
        id: ballotId,
        pollId: poll.id,
        optionId,
      });
      await batch.commit();
    },
    [uid],
  );

  const submitPublicPollVote = useCallback(
    async (poll: PollRecord, optionId: string, isUpdate: boolean) => {
      if (!uid || !profile) throw new Error('লগইন করা প্রয়োজন।');
      const voteRef = doc(db, 'pollPublicVotes', `${poll.id}_${uid}`);
      if (isUpdate) {
        await updateDoc(voteRef, {
          optionId,
          userName: profile.name,
          updatedAt: serverTimestamp(),
        });
      } else {
        const batch = writeBatch(db);
        batch.set(voteRef, {
          id: `${poll.id}_${uid}`,
          pollId: poll.id,
          uid,
          userName: profile.name,
          optionId,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    },
    [profile, uid],
  );

  const submitPollSuggestion = useCallback(
    async (text: string) => {
      if (!uid || !profile) throw new Error('লগইন করা প্রয়োজন।');
      const ref = doc(collection(db, 'pollSuggestions'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        text: text.trim().slice(0, 240),
        status: PollSuggestionStatus.PENDING,
        dismissReason: '',
        linkedPollId: '',
        authorUid: uid,
        authorName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [profile, uid],
  );

  const dismissPollSuggestion = useCallback(
    async (suggestion: PollSuggestionRecord, reason: string) => {
      if (!isManager) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক প্রস্তাবনা বাতিল করতে পারবেন।');
      }
      if (!reason.trim()) {
        throw new Error('বাতিলের কারণ লেখা বাধ্যতামূলক।');
      }
      await updateDoc(doc(db, 'pollSuggestions', suggestion.id), {
        status: PollSuggestionStatus.DISMISSED,
        dismissReason: reason.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    },
    [isManager],
  );

  const value = useMemo<ElectionContextValue>(
    () => ({
      elections,
      candidates,
      voterMarks,
      committeeHistory,
      polls,
      pollVoterMarks,
      pollSuggestions,
      loading,
      isManager,
      isPresident,
      isCommittee,
      openVotingElections,
      openPolls,
      hasOpenVotingShortcut,
      getElectionCandidates,
      getElectionTurnout,
      hasUserVotedElection,
      getPollTurnoutSecret,
      hasUserVotedPollSecret,
      fetchElectionSnapshot,
      fetchElectionBallots,
      fetchPollBallots,
      fetchPollPublicVotes,
      fetchMyPollPublicVote,
      previewVoterEligibility,
      createElection,
      setElectionStatus,
      addCandidate,
      withdrawCandidate,
      startElectionVoting,
      submitElectionBallot,
      closeElectionAndPublish,
      cancelElection,
      createReVoteElection,
      executeHandover,
      createPoll,
      closePoll,
      submitSecretPollVote,
      submitPublicPollVote,
      submitPollSuggestion,
      dismissPollSuggestion,
    }),
    [
      addCandidate,
      cancelElection,
      candidates,
      closeElectionAndPublish,
      closePoll,
      committeeHistory,
      createElection,
      createPoll,
      createReVoteElection,
      dismissPollSuggestion,
      elections,
      executeHandover,
      fetchElectionBallots,
      fetchElectionSnapshot,
      fetchMyPollPublicVote,
      fetchPollBallots,
      fetchPollPublicVotes,
      getElectionCandidates,
      getElectionTurnout,
      getPollTurnoutSecret,
      hasOpenVotingShortcut,
      hasUserVotedElection,
      hasUserVotedPollSecret,
      isCommittee,
      isManager,
      isPresident,
      loading,
      openPolls,
      openVotingElections,
      pollSuggestions,
      pollVoterMarks,
      polls,
      previewVoterEligibility,
      setElectionStatus,
      startElectionVoting,
      submitElectionBallot,
      submitPollSuggestion,
      submitPublicPollVote,
      submitSecretPollVote,
      voterMarks,
      withdrawCandidate,
    ],
  );

  return (
    <ElectionContext.Provider value={value}>{children}</ElectionContext.Provider>
  );
}

export function useElection() {
  const ctx = useContext(ElectionContext);
  if (!ctx) {
    throw new Error('useElection must be used within ElectionProvider');
  }
  return ctx;
}
