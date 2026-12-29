import type { Timestamp } from 'firebase/firestore';
import { ClubRole, type MemberRecord } from './club';
import { ROLE_META } from '../lib/roles';

export enum ElectionStatus {
  UPCOMING = 'upcoming',
  NOMINATION = 'nomination',
  VOTING = 'voting',
  PUBLISHED = 'published',
  CANCELLED = 'cancelled',
}

export enum CandidateStatus {
  ACTIVE = 'active',
  WITHDRAWN = 'withdrawn',
}

export enum PollStatus {
  OPEN = 'open',
  CLOSED = 'closed',
}

export enum PollAudience {
  ALL = 'all',
  COMMITTEE = 'committee',
}

export enum PollResultVisibility {
  AFTER_VOTE = 'after_vote',
  AFTER_END = 'after_end',
}

export enum PollPrivacy {
  SECRET = 'secret',
  PUBLIC = 'public',
}

export enum PollSuggestionStatus {
  PENDING = 'pending',
  CONVERTED = 'converted',
  DISMISSED = 'dismissed',
}

export const ELECTION_FIELD_LIMITS = {
  NAME_MAX: 140,
  TERM_MAX: 60,
  POST_TITLE_MAX: 80,
  SYMBOL_MAX: 24,
  STATEMENT_MAX: 300,
  REASON_MAX: 300,
  POSTS_MAX: 12,
  POLL_QUESTION_MAX: 200,
  POLL_OPTION_MAX: 100,
  POLL_OPTIONS_MIN: 2,
  POLL_OPTIONS_MAX: 6,
  SUGGESTION_MAX: 240,
} as const;

export interface ElectionPost {
  id: string;
  title: string;
  roleKey: ClubRole | '';
  order: number;
  isCustom: boolean;
}

export const DEFAULT_COMMITTEE_POSTS: ElectionPost[] = [
  {
    id: 'post_president',
    title: ROLE_META[ClubRole.PRESIDENT].label,
    roleKey: ClubRole.PRESIDENT,
    order: 0,
    isCustom: false,
  },
  {
    id: 'post_general_secretary',
    title: ROLE_META[ClubRole.GENERAL_SECRETARY].label,
    roleKey: ClubRole.GENERAL_SECRETARY,
    order: 1,
    isCustom: false,
  },
  {
    id: 'post_cashier',
    title: ROLE_META[ClubRole.CASHIER].label,
    roleKey: ClubRole.CASHIER,
    order: 2,
    isCustom: false,
  },
  {
    id: 'post_sports_secretary',
    title: ROLE_META[ClubRole.SPORTS_SECRETARY].label,
    roleKey: ClubRole.SPORTS_SECRETARY,
    order: 3,
    isCustom: false,
  },
  {
    id: 'post_social_welfare_secretary',
    title: ROLE_META[ClubRole.SOCIAL_WELFARE_SECRETARY].label,
    roleKey: ClubRole.SOCIAL_WELFARE_SECRETARY,
    order: 4,
    isCustom: false,
  },
];

export interface ElectionRecord {
  id: string;
  name: string;
  term: string;
  nominationEndDate: string; // YYYY-MM-DD
  votingStartAt: string; // YYYY-MM-DDTHH:mm
  votingEndAt: string; // YYYY-MM-DDTHH:mm
  votingEndTimestamp?: Timestamp;
  status: ElectionStatus;
  posts: ElectionPost[];
  voterCount: number;
  unaccountedMemberCount: number;
  parentElectionId: string;
  reVotePostTitle: string;
  closedEarly: boolean;
  closeReason: string;
  closedBy: string;
  closedByName: string;
  cancelReason: string;
  cancelledBy: string;
  cancelledByName: string;
  handoverDone: boolean;
  handoverBy: string;
  handoverByName: string;
  handoverAt?: Timestamp;
  handoverNoticeId: string;
  handoverNote: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ElectionCandidate {
  id: string;
  electionId: string;
  postId: string;
  postTitle: string;
  memberId: string;
  memberNumber: string;
  name: string;
  symbol: string;
  statement: string;
  status: CandidateStatus;
  withdrawReason: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ElectionVoterSnapshot {
  electionId: string;
  voterUids: string[];
  voterCount: number;
  unaccountedMemberCount: number;
  frozenBy: string;
  frozenByName: string;
  frozenAt?: Timestamp;
}

/** Records ONLY that a voter participated — NEVER stores any choice. */
export interface ElectionVoterMark {
  id: string; // `${electionId}_${uid}`
  electionId: string;
  uid: string;
  submittedAt?: Timestamp;
}

/** Unlinked anonymous ballot — NO uid, NO email, NO timestamp correlation. */
export interface ElectionBallot {
  id: string; // random ID
  electionId: string;
  postId: string;
  candidateId: string; // '' means "ভোট দেব না" (skip)
}

export interface CommitteeHistoryMember {
  memberId: string;
  memberNumber: string;
  name: string;
  role: ClubRole;
  roleLabel: string;
}

export interface CommitteeHistoryRecord {
  id: string;
  electionId: string;
  electionName: string;
  term: string;
  fromLabel: string;
  toDate: string; // YYYY-MM-DD
  members: CommitteeHistoryMember[];
  handoverBy: string;
  handoverByName: string;
  note: string;
  createdAt?: Timestamp;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface PollRecord {
  id: string;
  question: string;
  options: PollOption[];
  endDate: string; // YYYY-MM-DD
  endTimestamp?: Timestamp;
  audience: PollAudience;
  resultVisibility: PollResultVisibility;
  privacy: PollPrivacy;
  allowVoteChange: boolean;
  allowMultiple?: boolean;
  linkedNoticeId: string;
  status: PollStatus;
  closedReason: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Secret poll participation lock — NO optionId. */
export interface PollVoterMark {
  id: string; // `${pollId}_${uid}`
  pollId: string;
  uid: string;
  votedAt?: Timestamp;
}

/** Unlinked anonymous poll ballot — NO uid, NO timestamp. */
export interface PollBallot {
  id: string; // random ID
  pollId: string;
  optionId: string;
}

/** Public poll vote — visible with voter name (warned before voting). */
export interface PollPublicVote {
  id: string; // `${pollId}_${uid}`
  pollId: string;
  uid: string;
  userName: string;
  optionId: string;
  updatedAt?: Timestamp;
}

export interface PollSuggestionRecord {
  id: string;
  text: string;
  status: PollSuggestionStatus;
  dismissReason: string;
  linkedPollId: string;
  authorUid: string;
  authorName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const ELECTION_STATUS_META: Record<
  ElectionStatus,
  { label: string; badgeBg: string; badgeText: string; dotBg: string }
> = {
  [ElectionStatus.UPCOMING]: {
    label: 'আসন্ন',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
    dotBg: 'bg-sky-500',
  },
  [ElectionStatus.NOMINATION]: {
    label: 'মনোনয়ন চলছে',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
    dotBg: 'bg-amber-500',
  },
  [ElectionStatus.VOTING]: {
    label: 'ভোট চলছে',
    badgeBg: 'bg-violet-100',
    badgeText: 'text-violet-800',
    dotBg: 'bg-violet-600',
  },
  [ElectionStatus.PUBLISHED]: {
    label: 'ফলাফল প্রকাশিত',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
    dotBg: 'bg-emerald-600',
  },
  [ElectionStatus.CANCELLED]: {
    label: 'বাতিল',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
    dotBg: 'bg-rose-500',
  },
};

export interface PostCandidateResult {
  candidate: ElectionCandidate;
  votes: number;
  percent: number;
  isWinner: boolean;
  isTie: boolean;
}

export interface PostResultSummary {
  post: ElectionPost;
  results: PostCandidateResult[];
  skipVotes: number;
  totalCandidateVotes: number;
  totalBallots: number;
  turnoutPercent: number;
  hasTie: boolean;
  winners: ElectionCandidate[];
  topVotes: number;
}

export function getEffectiveElectionStatus(
  election: Pick<ElectionRecord, 'status' | 'votingEndTimestamp' | 'votingEndAt'>,
  nowMs = Date.now(),
): ElectionStatus {
  if (election.status === ElectionStatus.VOTING) {
    const endMs = election.votingEndTimestamp
      ? election.votingEndTimestamp.toMillis()
      : parseLocalDateTimeToMs(election.votingEndAt);
    if (endMs > 0 && nowMs >= endMs) {
      return ElectionStatus.PUBLISHED;
    }
  }
  return election.status;
}

export function isPollEnded(
  poll: Pick<PollRecord, 'status' | 'endTimestamp' | 'endDate'>,
  nowMs = Date.now(),
): boolean {
  if (poll.status === PollStatus.CLOSED) return true;
  if (poll.endTimestamp) {
    return nowMs >= poll.endTimestamp.toMillis();
  }
  if (!poll.endDate) return false;
  const end = parseLocalDateEndMs(poll.endDate);
  return end > 0 && nowMs >= end;
}

export function parseLocalDateTimeToMs(dateTimeStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec((dateTimeStr || '').trim());
  if (!match) return 0;
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  ).getTime();
}

export function parseLocalDateEndMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return 0;
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    23,
    59,
    59,
    999,
  ).getTime();
}

export function computePostResults(
  election: ElectionRecord,
  candidates: ElectionCandidate[],
  ballots: ElectionBallot[],
): PostResultSummary[] {
  return election.posts.map((post) => {
    const activeCandidates = candidates.filter(
      (c) => c.postId === post.id && c.status === CandidateStatus.ACTIVE,
    );
    const postBallots = ballots.filter((b) => b.postId === post.id);
    const counts = new Map<string, number>();
    let skipVotes = 0;

    for (const b of postBallots) {
      if (!b.candidateId) {
        skipVotes += 1;
      } else {
        counts.set(b.candidateId, (counts.get(b.candidateId) || 0) + 1);
      }
    }

    const totalCandidateVotes = activeCandidates.reduce(
      (sum, c) => sum + (counts.get(c.id) || 0),
      0,
    );
    const totalBallots = postBallots.length;
    const turnoutPercent =
      election.voterCount > 0
        ? Math.min(100, Math.round((totalBallots / election.voterCount) * 100))
        : 0;

    const sorted = [...activeCandidates].sort((a, b) => {
      const diff = (counts.get(b.id) || 0) - (counts.get(a.id) || 0);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, 'bn');
    });

    const topVotes = sorted.length > 0 ? counts.get(sorted[0].id) || 0 : 0;
    const winners =
      topVotes > 0 ? sorted.filter((c) => (counts.get(c.id) || 0) === topVotes) : [];
    const hasTie = winners.length > 1;

    const results: PostCandidateResult[] = sorted.map((c) => {
      const votes = counts.get(c.id) || 0;
      const percent =
        totalCandidateVotes > 0
          ? Math.round((votes / totalCandidateVotes) * 100)
          : 0;
      const isTop = topVotes > 0 && votes === topVotes;
      return {
        candidate: c,
        votes,
        percent,
        isWinner: isTop && !hasTie,
        isTie: isTop && hasTie,
      };
    });

    return {
      post,
      results,
      skipVotes,
      totalCandidateVotes,
      totalBallots,
      turnoutPercent,
      hasTie,
      winners,
      topVotes,
    };
  });
}

export function buildCommitteeElectionNoticeBody(
  electionName: string,
  term: string,
  members: CommitteeHistoryMember[],
): string {
  const lines = [
    `${electionName} (${term}) সম্পন্ন হয়েছে এবং নতুন কমিটি দায়িত্ব গ্রহণ করেছে।`,
    '',
    'নতুন কমিটির তালিকা:',
  ];
  for (const m of members) {
    lines.push(`• ${m.roleLabel}: ${m.name} (${m.memberNumber})`);
  }
  return lines.join('\n').slice(0, 3000);
}

export function formatShortElectionRole(member: MemberRecord): string {
  return ROLE_META[member.role]?.label || 'সদস্য';
}
