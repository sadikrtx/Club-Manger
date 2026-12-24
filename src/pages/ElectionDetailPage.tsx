import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Lock,
  Megaphone,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  StopCircle,
  Trophy,
  UserMinus,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import {
  CandidateFormSheet,
  ReVoteSheet,
  ReasonConfirmSheet,
} from '../components/ElectionFormSheets';
import { MemberAvatar } from '../components/MemberAvatar';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import {
  useElection,
  type VoterEligibilityPreview,
} from '../context/ElectionContext';
import { useMembers } from '../context/MembersContext';
import { formatDateShortBnEn, formatMeetingDateTimeBnEn } from '../lib/datetime';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';
import {
  CandidateStatus,
  ELECTION_STATUS_META,
  ElectionStatus,
  computePostResults,
  getEffectiveElectionStatus,
  parseLocalDateTimeToMs,
  type ElectionBallot,
  type ElectionCandidate,
  type ElectionPost,
  type ElectionVoterSnapshot,
} from '../types/election';

export function ElectionDetailPage({
  mode = 'detail',
  onToast,
}: {
  mode?: 'detail' | 'vote';
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { electionId = '' } = useParams();
  const navigate = useNavigate();
  const { firebaseUser } = useAuth();
  const { members, photoMap } = useMembers();
  const {
    elections,
    loading,
    isManager,
    isPresident,
    getElectionCandidates,
    getElectionTurnout,
    hasUserVotedElection,
    fetchElectionSnapshot,
    fetchElectionBallots,
    previewVoterEligibility,
    setElectionStatus,
    addCandidate,
    withdrawCandidate,
    startElectionVoting,
    submitElectionBallot,
    closeElectionAndPublish,
    cancelElection,
    createReVoteElection,
    executeHandover,
  } = useElection();

  const election = useMemo(
    () => elections.find((e) => e.id === electionId) || null,
    [electionId, elections],
  );
  const electionCandidates = useMemo(
    () => (election ? getElectionCandidates(election.id) : []),
    [election, getElectionCandidates],
  );

  const effStatus = election ? getEffectiveElectionStatus(election) : null;
  const turnout = election ? getElectionTurnout(election.id) : 0;
  const alreadyVoted = election ? hasUserVotedElection(election.id) : false;
  const uid = firebaseUser?.uid || '';

  const [snapshot, setSnapshot] = useState<ElectionVoterSnapshot | null>(null);
  const [ballots, setBallots] = useState<ElectionBallot[]>([]);
  const [ballotsLoading, setBallotsLoading] = useState(false);

  // Sheets & dialogs
  const [candidateSheetOpen, setCandidateSheetOpen] = useState(false);
  const [defaultPostId, setDefaultPostId] = useState<string | undefined>(undefined);
  const [withdrawingCandidate, setWithdrawingCandidate] =
    useState<ElectionCandidate | null>(null);
  const [startSheetOpen, setStartSheetOpen] = useState(false);
  const [eligibilityPreview, setEligibilityPreview] =
    useState<VoterEligibilityPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [startingVoting, setStartingVoting] = useState(false);
  const [closeSheetOpen, setCloseSheetOpen] = useState(false);
  const [cancelSheetOpen, setCancelSheetOpen] = useState(false);
  const [reVotePost, setReVotePost] = useState<{
    post: ElectionPost;
    tied: ElectionCandidate[];
  } | null>(null);
  const [handoverSheetOpen, setHandoverSheetOpen] = useState(false);
  const [handoverBusy, setHandoverBusy] = useState(false);

  // Voting wizard state (strictly local memory — half-finished ballot never saved!)
  const [stepIndex, setStepIndex] = useState(0);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [submittingVote, setSubmittingVote] = useState(false);
  const [voteSuccess, setVoteSuccess] = useState(false);
  const [voteError, setVoteError] = useState('');

  useEffect(() => {
    if (!election || !effStatus) return;
    if (effStatus === ElectionStatus.VOTING || effStatus === ElectionStatus.PUBLISHED) {
      void fetchElectionSnapshot(election.id)
        .then(setSnapshot)
        .catch((err) => console.error('Snapshot load error:', err));
    }
  }, [election, effStatus, fetchElectionSnapshot]);

  // STRICT: Only fetch ballots when results are published / voting ended!
  useEffect(() => {
    if (!election || effStatus !== ElectionStatus.PUBLISHED) {
      setBallots([]);
      return;
    }
    setBallotsLoading(true);
    void fetchElectionBallots(election.id)
      .then(setBallots)
      .catch((err) => {
        console.error('Ballots load error:', err);
        setBallots([]);
      })
      .finally(() => setBallotsLoading(false));
  }, [election, effStatus, fetchElectionBallots]);

  const takenMemberIds = useMemo(
    () =>
      new Set(
        electionCandidates
          .filter((c) => c.status === CandidateStatus.ACTIVE)
          .map((c) => c.memberId),
      ),
    [electionCandidates],
  );

  const isEligibleVoter = useMemo(() => {
    if (!snapshot || !uid) return false;
    return snapshot.voterUids.includes(uid);
  }, [snapshot, uid]);

  const postResults = useMemo(() => {
    if (!election || effStatus !== ElectionStatus.PUBLISHED) return [];
    return computePostResults(election, electionCandidates, ballots);
  }, [ballots, effStatus, election, electionCandidates]);

  const mappedCommitteeWinners = useMemo(() => {
    return postResults
      .filter(
        (pr) =>
          pr.post.roleKey &&
          COMMITTEE_ROLES.includes(pr.post.roleKey as ClubRole) &&
          !pr.hasTie &&
          pr.winners.length === 1,
      )
      .map((pr) => ({ post: pr.post, candidate: pr.winners[0] }));
  }, [postResults]);

  const hasUnresolvedCommitteeTie = useMemo(
    () =>
      postResults.some(
        (pr) =>
          pr.post.roleKey &&
          COMMITTEE_ROLES.includes(pr.post.roleKey as ClubRole) &&
          pr.hasTie,
      ),
    [postResults],
  );

  if (loading) {
    return <SkeletonCards count={4} />;
  }

  if (!election || !effStatus) {
    return (
      <div className="list-card rounded-[22px] p-8 text-center space-y-3">
        <p className="text-base font-bold text-[#10231C]">নির্বাচনটি পাওয়া যায়নি</p>
        <Link
          to="/elections"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>তালিকায় ফিরুন</span>
        </Link>
      </div>
    );
  }

  const meta = ELECTION_STATUS_META[effStatus];
  const turnoutPct =
    election.voterCount > 0
      ? Math.min(100, Math.round((turnout / election.voterCount) * 100))
      : 0;
  const endMs = election.votingEndTimestamp
    ? election.votingEndTimestamp.toMillis()
    : parseLocalDateTimeToMs(election.votingEndAt);
  const isEarlyClose = endMs > Date.now();

  const openStartVotingPreview = async () => {
    setStartSheetOpen(true);
    setPreviewBusy(true);
    try {
      const preview = await previewVoterEligibility();
      setEligibilityPreview(preview);
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'ভোটার তালিকা যাচাই করা যায়নি।',
      );
    } finally {
      setPreviewBusy(false);
    }
  };

  // ==========================================
  // VOTING WIZARD (/elections/:electionId/vote)
  // ==========================================
  if (mode === 'vote') {
    const totalPosts = election.posts.length;
    const isReviewStep = stepIndex >= totalPosts;
    const currentPost = !isReviewStep ? election.posts[stepIndex] : null;
    const currentPostCandidates = currentPost
      ? electionCandidates.filter(
          (c) =>
            c.postId === currentPost.id && c.status === CandidateStatus.ACTIVE,
        )
      : [];

    if (voteSuccess || alreadyVoted) {
      return (
        <div className="space-y-4">
          <div className="glass-surface overflow-hidden rounded-[26px] p-6 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="text-2xl font-bold text-[#10231C]">
              আপনার ভোট গৃহীত হয়েছে
            </h1>
            <p className="text-sm text-[#47635A]">
              গোপন ব্যালটে আপনার পছন্দ নিরাপদে আলাদা করে জমা নেওয়া হয়েছে। গোপনীয়তার স্বার্থে আপনার দেওয়া পছন্দ আর দেখানো হবে না।
            </p>
            <div className="rounded-2xl bg-emerald-50 p-4">
              <p className="text-xs font-bold text-emerald-700">মোট ভোট পড়েছে</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">
                {turnout} / {election.voterCount} জন ({turnoutPct}%)
              </p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-emerald-200">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${turnoutPct}%` }}
                />
              </div>
            </div>
            <Link
              to={`/elections/${election.id}`}
              className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white"
            >
              নির্বাচনের পাতায় ফিরুন
            </Link>
          </div>
        </div>
      );
    }

    if (effStatus !== ElectionStatus.VOTING || (snapshot && !isEligibleVoter)) {
      return (
        <div className="list-card rounded-[24px] p-6 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#10231C]">
            {effStatus !== ElectionStatus.VOTING
              ? 'বর্তমানে ভোটগ্রহণ চালু নেই'
              : 'আপনি এই নির্বাচনের ভোটার তালিকায় নেই'}
          </h1>
          <p className="text-sm text-[#47635A]">
            {effStatus !== ElectionStatus.VOTING
              ? 'ভোট শুরুর আগে বা শেষ হওয়ার পর ভোট দেওয়া যায় না।'
              : 'ভোট শুরুর সময় অনুমোদিত লগইন অ্যাকাউন্টযুক্ত সক্রিয় সদস্যদের তালিকা স্থির করা হয়।'}
          </p>
          <Link
            to={`/elections/${election.id}`}
            className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-emerald-600 px-5 text-sm font-bold text-white"
          >
            নির্বাচনের পাতায় ফিরুন
          </Link>
        </div>
      );
    }

    const handleConfirmSubmit = async () => {
      if (submittingVote) return;
      setSubmittingVote(true);
      setVoteError('');
      try {
        await submitElectionBallot(election, choices);
        setVoteSuccess(true);
        setChoices({}); // Clear memory immediately so choices are never shown again
        onToast('success', 'আপনার ভোট গৃহীত হয়েছে।');
      } catch (err) {
        setVoteError(
          err instanceof Error ? err.message : 'ভোট জমা দেওয়া যায়নি। আবার চেষ্টা করুন।',
        );
      } finally {
        setSubmittingVote(false);
      }
    };

    const currentChoice = currentPost ? choices[currentPost.id] : undefined;

    return (
      <div className="space-y-4 pb-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (stepIndex > 0) setStepIndex((s) => s - 1);
              else navigate(`/elections/${election.id}`);
            }}
            className="tap-scale flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-white/85 px-4 text-sm font-bold text-[#10231C] shadow-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{stepIndex > 0 ? 'আগের পদ' : 'ফিরুন'}</span>
          </button>
          <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold tabular-nums text-emerald-800">
            {isReviewStep ? 'চূড়ান্ত যাচাই' : `ধাপ ${stepIndex + 1} / ${totalPosts}`}
          </span>
        </div>

        {/* Progress bar */}
        <div className="h-2 overflow-hidden rounded-full bg-emerald-100">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{
              width: `${Math.round(((stepIndex + 1) / (totalPosts + 1)) * 100)}%`,
            }}
          />
        </div>

        {voteError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {voteError}
          </div>
        )}

        {!isReviewStep && currentPost ? (
          <div className="space-y-3">
            <div className="glass-surface rounded-[24px] p-5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <Lock className="h-3.5 w-3.5" />
                <span>গোপন ব্যালট</span>
              </div>
              <h1 className="mt-2 text-2xl font-bold text-[#10231C]">
                {currentPost.title}
              </h1>
              <p className="mt-1 text-sm text-[#47635A]">
                একজন প্রার্থী নির্বাচন করুন অথবা “ভোট দেব না” বেছে নিন।
              </p>
            </div>

            <div className="space-y-2.5">
              {currentPostCandidates.map((cand) => {
                const selected = currentChoice === cand.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() =>
                      setChoices((prev) => ({
                        ...prev,
                        [currentPost.id]: cand.id,
                      }))
                    }
                    className={`tap-scale flex w-full items-center gap-3.5 rounded-[22px] border-2 bg-white p-4 text-left shadow-sm transition-all ${
                      selected
                        ? 'border-emerald-500 ring-2 ring-emerald-400/50 bg-emerald-50/60'
                        : 'border-transparent hover:border-emerald-200'
                    }`}
                  >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-3xl font-bold text-emerald-800">
                      {cand.symbol}
                    </div>
                    <MemberAvatar
                      photoUrl={photoMap[cand.memberId]}
                      name={cand.name}
                      size="md"
                      tintClass="bg-emerald-100 text-emerald-700"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-base font-bold text-[#10231C]">
                        {cand.name}
                      </p>
                      <p className="text-xs text-[#47635A] tabular-nums">
                        {cand.memberNumber}
                      </p>
                      {cand.statement && (
                        <p className="mt-1 line-clamp-2 text-xs text-[#47635A]">
                          {cand.statement}
                        </p>
                      )}
                    </div>
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                        selected
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {selected && <Check className="h-5 w-5" />}
                    </div>
                  </button>
                );
              })}

              {/* Skip option */}
              <button
                type="button"
                onClick={() =>
                  setChoices((prev) => ({
                    ...prev,
                    [currentPost.id]: '',
                  }))
                }
                className={`tap-scale flex min-h-[64px] w-full items-center justify-between gap-3 rounded-[22px] border-2 bg-white px-4 py-3 text-left shadow-sm transition-all ${
                  currentChoice === ''
                    ? 'border-emerald-500 ring-2 ring-emerald-400/50 bg-emerald-50/50'
                    : 'border-dashed border-slate-300'
                }`}
              >
                <div>
                  <p className="text-base font-bold text-[#47635A]">ভোট দেব না</p>
                  <p className="text-xs text-[#47635A]">এই পদের ভোট এড়িয়ে যান</p>
                </div>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                    currentChoice === ''
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {currentChoice === '' && <Check className="h-5 w-5" />}
                </div>
              </button>
            </div>

            <button
              type="button"
              disabled={currentChoice === undefined}
              onClick={() => setStepIndex((s) => s + 1)}
              className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white shadow-md shadow-emerald-600/25 disabled:opacity-45"
            >
              <span>
                {stepIndex + 1 < totalPosts ? 'পরবর্তী পদ' : 'চূড়ান্ত যাচাই করুন'}
              </span>
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="glass-surface rounded-[24px] p-5">
              <h1 className="text-2xl font-bold text-[#10231C]">ভোট চূড়ান্ত যাচাই</h1>
              <p className="mt-1 text-sm text-[#47635A]">
                জমা দেওয়ার আগে প্রতিটি পদের পছন্দ মিলিয়ে নিন।
              </p>
            </div>

            <div className="list-card divide-y divide-[#10231C]/8 rounded-[22px] px-4">
              {election.posts.map((post, idx) => {
                const cid = choices[post.id] || '';
                const cand = cid
                  ? electionCandidates.find((c) => c.id === cid)
                  : null;
                return (
                  <div
                    key={post.id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-emerald-700">{post.title}</p>
                      <p className="mt-0.5 break-words text-base font-bold text-[#10231C]">
                        {cand ? `${cand.symbol} ${cand.name}` : 'ভোট দেব না'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStepIndex(idx)}
                      className="tap-scale min-h-[40px] shrink-0 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-emerald-700"
                    >
                      বদলান
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="flex items-start gap-2 font-bold">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <span>
                  নিশ্চিত করার পর আপনার ভোট আর বদলানো যাবে না। গোপন ব্যালটে আপনার পরিচয় ও পছন্দ আলাদাভাবে সংরক্ষিত হবে।
                </span>
              </p>
            </div>

            <button
              type="button"
              disabled={submittingVote}
              onClick={() => void handleConfirmSubmit()}
              className="tap-scale flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white shadow-lg shadow-emerald-600/25 disabled:opacity-60"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>{submittingVote ? 'জমা হচ্ছে...' : 'ভোট নিশ্চিত ও জমা দিন'}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // DETAIL / NOMINATION / TURNOUT / RESULTS
  // ==========================================
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/elections"
          className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-white/85 px-4 text-sm font-bold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>সব নির্বাচন</span>
        </Link>
        {election.parentElectionId && (
          <Link
            to={`/elections/${election.parentElectionId}`}
            className="tap-scale inline-flex min-h-[44px] items-center rounded-2xl bg-amber-100 px-3 text-xs font-bold text-amber-800"
          >
            মূল নির্বাচন দেখুন
          </Link>
        )}
      </div>

      {/* Hero summary */}
      <section className="glass-surface overflow-hidden rounded-[24px]">
        <div className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-emerald-600 p-5 text-white">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badgeBg} ${meta.badgeText}`}>
              <span className={`h-2 w-2 rounded-full ${meta.dotBg}`} />
              {meta.label}
            </span>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
              মেয়াদ: {election.term}
            </span>
            {election.reVotePostTitle && (
              <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                পুনঃভোট: {election.reVotePostTitle}
              </span>
            )}
          </div>
          <h1 className="mt-2.5 break-words text-2xl font-bold leading-snug">
            {election.name}
          </h1>
          <div className="mt-2 space-y-0.5 text-xs text-emerald-100 tabular-nums">
            {election.nominationEndDate && (
              <p>মনোনয়ন শেষ: {formatDateShortBnEn(election.nominationEndDate)}</p>
            )}
            <p>ভোট শুরু: {formatMeetingDateTimeBnEn(election.votingStartAt)}</p>
            <p>ভোট শেষ: {formatMeetingDateTimeBnEn(election.votingEndAt)}</p>
          </div>
        </div>

        {/* Turnout-only meter during voting */}
        {effStatus === ElectionStatus.VOTING && (
          <div className="space-y-3 p-4">
            <div className="rounded-2xl bg-emerald-50 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-sm font-bold text-emerald-950">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-emerald-700" />
                  ভোট পড়েছে (গোপন ব্যালট)
                </span>
                <span className="tabular-nums">
                  {turnout} / {election.voterCount} জন ({turnoutPct}%)
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-emerald-200">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${turnoutPct}%` }}
                />
              </div>
              <p className="text-xs text-emerald-800">
                ভোট চলাকালীন সভাপতি বা কমিটিসহ কেউই কোনো প্রার্থীর ভোটসংখ্যা দেখতে পারবেন না। ভোট শেষ হলে ফলাফল প্রকাশ হবে।
              </p>
            </div>

            {alreadyVoted ? (
              <div className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-emerald-50 px-4 text-sm font-bold text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="h-5 w-5" />
                <span>আপনার ভোট গৃহীত হয়েছে</span>
              </div>
            ) : snapshot && !isEligibleVoter ? (
              <div className="rounded-2xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 border border-amber-200">
                ভোট শুরুর সময় আপনার অ্যাকাউন্ট ভোটার তালিকায় যুক্ত ছিল না। লগইন অ্যাকাউন্ট ছাড়া সদস্যরা অ্যাপের ভেতর ভোট দিতে পারবেন না।
              </div>
            ) : (
              <Link
                to={`/elections/${election.id}/vote`}
                className="tap-scale flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white shadow-lg shadow-emerald-600/25"
              >
                <Vote className="h-5 w-5" />
                <span>এখনই ভোট দিন</span>
              </Link>
            )}
          </div>
        )}

        {effStatus === ElectionStatus.CANCELLED && (
          <div className="p-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <p className="font-bold">এই নির্বাচন বাতিল করা হয়েছে</p>
              {election.cancelReason && (
                <p className="mt-1">কারণ: {election.cancelReason}</p>
              )}
              {election.cancelledByName && (
                <p className="mt-1 text-xs">বাতিলকারী: {election.cancelledByName}</p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Honest voter note when started */}
      {election.unaccountedMemberCount > 0 &&
        (effStatus === ElectionStatus.VOTING || effStatus === ElectionStatus.PUBLISHED) && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            ভোটার তালিকা স্থির করার সময় {election.unaccountedMemberCount} জন সক্রিয় সদস্যের অনুমোদিত লগইন অ্যাকাউন্ট না থাকায় তাঁরা অ্যাপের মাধ্যমে ভোট দিতে পারবেন না। প্রক্সি ভোটের ব্যবস্থা নেই।
          </div>
        )}

      {/* Manager Controls */}
      {isManager &&
        effStatus !== ElectionStatus.CANCELLED &&
        effStatus !== ElectionStatus.PUBLISHED && (
          <div className="list-card rounded-[22px] p-4 space-y-2.5">
            <p className="text-xs font-bold text-[#47635A]">নির্বাচন পরিচালনা</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {effStatus === ElectionStatus.UPCOMING && (
                <button
                  type="button"
                  onClick={() => {
                    void setElectionStatus(election, ElectionStatus.NOMINATION)
                      .then(() => onToast('success', 'মনোনয়ন চালু হয়েছে।'))
                      .catch((err) =>
                        onToast(
                          'error',
                          err instanceof Error ? err.message : 'ব্যর্থ হয়েছে।',
                        ),
                      );
                  }}
                  className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 text-sm font-bold text-white"
                >
                  <Megaphone className="h-4 w-4" />
                  <span>মনোনয়ন চালু করুন</span>
                </button>
              )}

              {(effStatus === ElectionStatus.UPCOMING ||
                effStatus === ElectionStatus.NOMINATION) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDefaultPostId(election.posts[0]?.id);
                      setCandidateSheetOpen(true);
                    }}
                    className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-100 px-4 text-sm font-bold text-emerald-800"
                  >
                    <Plus className="h-4 w-4" />
                    <span>প্রার্থী যোগ করুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openStartVotingPreview()}
                    className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white"
                  >
                    <Play className="h-4 w-4" />
                    <span>ভোট শুরু করুন</span>
                  </button>
                </>
              )}

              {effStatus === ElectionStatus.VOTING && (
                <button
                  type="button"
                  onClick={() => setCloseSheetOpen(true)}
                  className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white"
                >
                  <StopCircle className="h-4 w-4" />
                  <span>ভোট বন্ধ ও ফলাফল প্রকাশ</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCancelSheetOpen(true)}
                className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700"
              >
                <XCircle className="h-4 w-4" />
                <span>নির্বাচন বাতিল করুন</span>
              </button>
            </div>
          </div>
        )}

      {/* Published Results View */}
      {effStatus === ElectionStatus.PUBLISHED && (
        <div className="space-y-4">
          <div className="list-card rounded-[22px] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-800">
                <Trophy className="h-4 w-4 text-emerald-600" />
                <span>চূড়ান্ত ফলাফল</span>
              </span>
              <span className="text-xs font-bold tabular-nums text-[#47635A]">
                ভোট পড়েছে: {turnout} / {election.voterCount} ({turnoutPct}%)
              </span>
            </div>
            {election.closedEarly && election.closeReason && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 border border-amber-200">
                নির্ধারিত সময়ের আগে ভোট বন্ধের কারণ: {election.closeReason}
                {election.closedByName ? ` (${election.closedByName})` : ''}
              </p>
            )}
          </div>

          {ballotsLoading ? (
            <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
              ব্যালট গণনা হচ্ছে...
            </div>
          ) : (
            postResults.map((pr) => (
              <section key={pr.post.id} className="list-card rounded-[22px] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#10231C]">
                      {pr.post.title}
                    </h2>
                    <p className="text-xs text-[#47635A] tabular-nums">
                      মোট ব্যালট: {pr.totalBallots} · প্রার্থীদের ভোট:{' '}
                      {pr.totalCandidateVotes} · ভোট দেব না: {pr.skipVotes}
                    </p>
                  </div>
                  {pr.hasTie && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      সমান ভোট
                    </span>
                  )}
                </div>

                {pr.hasTie && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
                    <p className="font-bold">
                      সমান ভোট পড়েছে — ক্লাবের নিয়ম অনুযায়ী লটারি বা পুনঃভোটের মাধ্যমে কমিটি সিদ্ধান্ত নেবে।
                    </p>
                    {isManager && (
                      <button
                        type="button"
                        onClick={() =>
                          setReVotePost({ post: pr.post, tied: pr.winners })
                        }
                        className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>এই পদে পুনঃভোট তৈরি করুন</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  {pr.results.map((r) => (
                    <div key={r.candidate.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="text-2xl leading-none">
                            {r.candidate.symbol}
                          </span>
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-[#10231C]">
                              <span className="truncate">{r.candidate.name}</span>
                              {r.isWinner && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                  বিজয়ী
                                </span>
                              )}
                              {r.isTie && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                  সমান ভোট
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-bold tabular-nums text-[#10231C]">
                          {r.votes} ({r.percent}%)
                        </span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all ${
                            r.isWinner
                              ? 'bg-emerald-600'
                              : r.isTie
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                          }`}
                          style={{ width: `${r.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}

          {/* Committee Handover */}
          {election.handoverDone ? (
            <div className="rounded-[22px] border border-emerald-200 bg-emerald-50 p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <span>নতুন কমিটি কার্যকর করা হয়েছে</span>
              </p>
              <p className="text-xs text-emerald-800">
                নিশ্চিত করেছেন: {election.handoverByName}
              </p>
              {election.handoverNote && (
                <p className="text-xs text-amber-900 bg-amber-50 rounded-xl p-2.5 border border-amber-200">
                  {election.handoverNote}
                </p>
              )}
              {election.handoverNoticeId && (
                <Link
                  to={`/notices/${election.handoverNoticeId}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 underline"
                >
                  প্রকাশিত ঘোষণা নোটিশ দেখুন
                </Link>
              )}
            </div>
          ) : (
            isPresident &&
            !election.parentElectionId &&
            mappedCommitteeWinners.length > 0 && (
              <div className="list-card rounded-[22px] p-4 space-y-3 ring-1 ring-[#059669]/35">
                <div>
                  <h3 className="text-base font-bold text-[#10231C]">
                    দায়িত্ব হস্তান্তর
                  </h3>
                  <p className="mt-1 text-xs text-[#47635A]">
                    নিশ্চিত করার আগে পুরোনো কমিটির পদবি বহাল থাকবে। কার্যকর করলে নতুন কমিটি সদস্য তালিকা ও লগইন ভূমিকায় আপডেট হবে, পুরোনো কমিটি ইতিহাসে সংরক্ষিত হবে এবং নোটিশ বোর্ডে ঘোষণা যাবে।
                  </p>
                </div>
                {hasUnresolvedCommitteeTie ? (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 border border-amber-200">
                    কমিটি পদে সমান ভোট থাকায় আগে মীমাংসা/পুনঃভোট সম্পন্ন করুন।
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setHandoverSheetOpen(true)}
                    className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-md shadow-emerald-600/20"
                  >
                    <ShieldCheck className="h-5 w-5" />
                    <span>নতুন কমিটি কার্যকর করুন</span>
                  </button>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Candidate List by Post */}
      {effStatus !== ElectionStatus.PUBLISHED && (
        <div className="space-y-3">
          {election.posts.map((post) => {
            const list = electionCandidates.filter((c) => c.postId === post.id);
            return (
              <section key={post.id} className="list-card rounded-[22px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#10231C]">{post.title}</h2>
                  {isManager &&
                    (effStatus === ElectionStatus.UPCOMING ||
                      effStatus === ElectionStatus.NOMINATION) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDefaultPostId(post.id);
                          setCandidateSheetOpen(true);
                        }}
                        className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-100 px-3 text-xs font-bold text-emerald-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>প্রার্থী</span>
                      </button>
                    )}
                </div>

                {list.length === 0 ? (
                  <p className="text-sm text-[#47635A]">
                    এই পদে এখনো কোনো প্রার্থী যোগ হয়নি।
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {list.map((cand) => {
                      const withdrawn = cand.status === CandidateStatus.WITHDRAWN;
                      return (
                        <div
                          key={cand.id}
                          className={`flex items-start gap-3 rounded-2xl border p-3.5 ${
                            withdrawn
                              ? 'border-rose-200 bg-rose-50/50 opacity-80'
                              : 'border-[#10231C]/8 bg-slate-50/70'
                          }`}
                        >
                          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">
                            {cand.symbol}
                          </div>
                          <MemberAvatar
                            photoUrl={photoMap[cand.memberId]}
                            name={cand.name}
                            size="md"
                            tintClass="bg-emerald-100 text-emerald-700"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={`break-words text-base font-bold ${
                                  withdrawn
                                    ? 'line-through text-slate-500'
                                    : 'text-[#10231C]'
                                }`}
                              >
                                {cand.name}
                              </p>
                              {withdrawn && (
                                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                                  প্রত্যাহার
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#47635A] tabular-nums">
                              {cand.memberNumber}
                            </p>
                            {cand.statement && !withdrawn && (
                              <p className="mt-1 break-words text-xs leading-relaxed text-[#47635A]">
                                {cand.statement}
                              </p>
                            )}
                            {withdrawn && cand.withdrawReason && (
                              <p className="mt-1 text-xs text-rose-700">
                                কারণ: {cand.withdrawReason}
                              </p>
                            )}
                            {isManager &&
                              !withdrawn &&
                              (effStatus === ElectionStatus.UPCOMING ||
                                effStatus === ElectionStatus.NOMINATION) && (
                                <button
                                  type="button"
                                  onClick={() => setWithdrawingCandidate(cand)}
                                  className="tap-scale mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white px-2.5 text-xs font-bold text-rose-600 border border-rose-200"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  <span>প্রত্যাহার</span>
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Sheets */}
      <CandidateFormSheet
        open={candidateSheetOpen}
        onClose={() => setCandidateSheetOpen(false)}
        election={election}
        members={members}
        takenMemberIds={takenMemberIds}
        defaultPostId={defaultPostId}
        onSubmit={async (input) => {
          await addCandidate(input);
          onToast('success', 'প্রার্থী যোগ হয়েছে।');
        }}
      />

      <ReasonConfirmSheet
        open={Boolean(withdrawingCandidate)}
        onClose={() => setWithdrawingCandidate(null)}
        title="প্রার্থিতা প্রত্যাহার"
        subtitle={withdrawingCandidate?.name}
        placeholder="যেমন: ব্যক্তিগত কারণে প্রার্থিতা প্রত্যাহার"
        confirmLabel="প্রত্যাহার নিশ্চিত করুন"
        danger
        onConfirm={async (reason) => {
          if (!withdrawingCandidate) return;
          await withdrawCandidate(election, withdrawingCandidate, reason);
          onToast('success', 'প্রার্থিতা প্রত্যাহার নথিভুক্ত হয়েছে।');
        }}
      />

      {/* Start Voting Preview Sheet */}
      <BottomSheet
        open={startSheetOpen}
        onClose={() => setStartSheetOpen(false)}
        title="ভোটগ্রহণ শুরু করুন"
        subtitle="ভোট শুরু হলে প্রার্থী তালিকা লক হয়ে যাবে"
        footer={
          <button
            type="button"
            disabled={
              previewBusy ||
              startingVoting ||
              !eligibilityPreview ||
              eligibilityPreview.eligibleUsers.length === 0
            }
            onClick={() => {
              setStartingVoting(true);
              void startElectionVoting(election)
                .then((snap) => {
                  setSnapshot(snap);
                  setStartSheetOpen(false);
                  onToast(
                    'success',
                    `ভোট শুরু হয়েছে! মোট ভোটার ${snap.voterCount} জন।`,
                  );
                })
                .catch((err) =>
                  onToast(
                    'error',
                    err instanceof Error ? err.message : 'ভোট শুরু করা যায়নি।',
                  ),
                )
                .finally(() => setStartingVoting(false));
            }}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white disabled:opacity-50"
          >
            {startingVoting ? 'শুরু হচ্ছে...' : 'ভোটগ্রহণ নিশ্চিত ও শুরু করুন'}
          </button>
        }
      >
        {previewBusy ? (
          <p className="py-6 text-center text-sm text-[#47635A]">
            যোগ্য ভোটার তালিকা যাচাই হচ্ছে...
          </p>
        ) : eligibilityPreview ? (
          <div className="space-y-3">
            <div className="rounded-2xl bg-emerald-50 p-4 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Users className="h-5 w-5" />
              </div>
              <p className="mt-2 text-xs font-bold text-emerald-700">মোট যোগ্য ভোটার</p>
              <p className="text-3xl font-bold tabular-nums text-emerald-950">
                {eligibilityPreview.eligibleUsers.length} জন
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                মোট সক্রিয় সদস্য: {eligibilityPreview.totalActiveMembers} জন
              </p>
            </div>
            {eligibilityPreview.unaccountedActiveMembers > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                {eligibilityPreview.unaccountedActiveMembers} জন সক্রিয় সদস্যের অনুমোদিত লগইন অ্যাকাউন্ট না থাকায় তাঁরা অ্যাপের ভেতর ভোট দিতে পারবেন না। কোনো প্রক্সি ভোটের ব্যবস্থা নেই।
              </div>
            )}
            <p className="text-xs text-[#47635A]">
              ভোট শুরু হলে প্রার্থী যোগ/প্রত্যাহার বন্ধ হবে এবং গোপন ব্যালটে ভোটগ্রহণ চলবে।
            </p>
          </div>
        ) : null}
      </BottomSheet>

      <ReasonConfirmSheet
        open={closeSheetOpen}
        onClose={() => setCloseSheetOpen(false)}
        title="ভোট বন্ধ ও ফলাফল প্রকাশ"
        subtitle={
          isEarlyClose
            ? 'নির্ধারিত সময়ের আগে বন্ধ করতে কারণ লেখা বাধ্যতামূলক।'
            : 'ভোট শেষ করে চূড়ান্ত ফলাফল সবার জন্য প্রকাশ করুন।'
        }
        placeholder="যেমন: সবার ভোট গ্রহণ সম্পন্ন হয়েছে"
        confirmLabel="ফলাফল প্রকাশ করুন"
        required={isEarlyClose}
        onConfirm={async (reason) => {
          await closeElectionAndPublish(election, reason);
          onToast('success', 'ফলাফল প্রকাশিত হয়েছে।');
        }}
      />

      <ReasonConfirmSheet
        open={cancelSheetOpen}
        onClose={() => setCancelSheetOpen(false)}
        title="নির্বাচন বাতিল করুন"
        subtitle="বাতিল হলেও রেকর্ড ইতিহাস হিসেবে সংরক্ষিত থাকবে।"
        placeholder="যেমন: কোরাম পূর্ণ না হওয়ায় বাতিল"
        confirmLabel="বাতিল নিশ্চিত করুন"
        danger
        onConfirm={async (reason) => {
          await cancelElection(election, reason);
          onToast('success', 'নির্বাচন বাতিল করা হয়েছে।');
        }}
      />

      <ReVoteSheet
        open={Boolean(reVotePost)}
        onClose={() => setReVotePost(null)}
        postTitle={reVotePost?.post.title || ''}
        onConfirm={async (startAt, endAt) => {
          if (!reVotePost) return;
          const created = await createReVoteElection(
            election,
            reVotePost.post,
            reVotePost.tied,
            startAt,
            endAt,
          );
          onToast('success', 'পুনঃভোট তৈরি হয়েছে।');
          navigate(`/elections/${created.id}`);
        }}
      />

      <BottomSheet
        open={handoverSheetOpen}
        onClose={() => setHandoverSheetOpen(false)}
        title="নতুন কমিটি কার্যকর করুন"
        subtitle="দায়িত্ব হস্তান্তর নিশ্চিত করুন"
        footer={
          <button
            type="button"
            disabled={handoverBusy}
            onClick={() => {
              setHandoverBusy(true);
              void executeHandover(election, mappedCommitteeWinners)
                .then((res) => {
                  setHandoverSheetOpen(false);
                  onToast('success', res.note);
                })
                .catch((err) =>
                  onToast(
                    'error',
                    err instanceof Error ? err.message : 'হস্তান্তর ব্যর্থ হয়েছে।',
                  ),
                )
                .finally(() => setHandoverBusy(false));
            }}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white disabled:opacity-60"
          >
            {handoverBusy ? 'কার্যকর হচ্ছে...' : 'নিশ্চিত করুন ও নোটিশ দিন'}
          </button>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-[#47635A]">
            নিচের বিজয়ী প্রার্থীদের নতুন কমিটির দায়িত্ব দেওয়া হবে এবং পুরোনো কমিটি ইতিহাসে সংরক্ষিত হবে:
          </p>
          <div className="divide-y divide-[#10231C]/8 rounded-2xl bg-slate-50 px-3">
            {mappedCommitteeWinners.map(({ post, candidate }) => (
              <div
                key={post.id}
                className="flex items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span className="font-bold text-[#10231C]">{candidate.name}</span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  {post.title}
                </span>
              </div>
            ))}
          </div>
          <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            নিরাপত্তার কারণে বর্তমান সভাপতি অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে নামানো হয় না; নতুন সভাপতি দায়িত্ব পাওয়ার পর প্রয়োজন হলে অনুমোদন পাতা থেকে পূর্বের সভাপতির ভূমিকা পরিবর্তন করতে পারবেন।
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}
