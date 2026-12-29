import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Lock,
  Megaphone,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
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
import {
  ElectionCountdown,
  ElectionStatusBadge,
  ElectionSymbolEmblem,
  ElectionTimeline,
  TurnoutProgressRing,
  buildReceiptReference,
} from '../components/elections/ElectionVisuals';
import { MemberAvatar } from '../components/MemberAvatar';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import {
  useElection,
  type VoterEligibilityPreview,
} from '../context/ElectionContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { formatDateShortBnEn, formatMeetingDateTimeBnEn } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';
import {
  CandidateStatus,
  ElectionStatus,
  computePostResults,
  getEffectiveElectionStatus,
  parseLocalDateTimeToMs,
  type ElectionBallot,
  type ElectionCandidate,
  type ElectionPost,
  type ElectionVoterSnapshot,
} from '../types/election';
import { AudienceScope, NoticeCategory } from '../types/noticeMeeting';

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
  const { isDemo } = useDemoMode();
  const { members, photoMap } = useMembers();
  const { createNotice } = useNoticeMeeting();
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

  // Admin & modals state
  const [adminToolsOpen, setAdminToolsOpen] = useState(false);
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

  // President publish results notice state
  const [publishNoticeSheetOpen, setPublishNoticeSheetOpen] = useState(false);
  const [publishingNotice, setPublishingNotice] = useState(false);
  const [publishedNoticeId, setPublishedNoticeId] = useState('');

  // Voting wizard state (strictly local memory — half-finished ballot never saved!)
  const [stepIndex, setStepIndex] = useState(0);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [voteSuccess, setVoteSuccess] = useState(false);
  const [receiptCode, setReceiptCode] = useState('');
  const [receiptCopied, setReceiptCopied] = useState(false);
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

  const resultNoticePreview = useMemo(() => {
    if (!election) return { title: '', body: '' };
    const voterTotal = election.voterCount > 0 ? election.voterCount : turnout;
    const pct = voterTotal > 0 ? Math.min(100, Math.round((turnout / voterTotal) * 100)) : 0;
    const lines = [
      `${election.name} (${election.term}) এর ভোটগ্রহণ সম্পন্ন ও ফলাফল প্রকাশিত হয়েছে।`,
      `মোট ভোট পড়েছে: ${toBanglaDigits(turnout)} / ${toBanglaDigits(voterTotal)} জন (${toBanglaDigits(pct)}%)`,
      '',
      'পদ অনুযায়ী ফলাফল:',
    ];
    for (const pr of postResults) {
      if (pr.winners.length === 1 && !pr.hasTie) {
        const w = pr.winners[0];
        const topResult = pr.results.find((r) => r.candidate.id === w.id);
        lines.push(
          `• ${pr.post.title}: ${w.name} (${toBanglaDigits(topResult?.votes ?? 0)} ভোট, ${toBanglaDigits(topResult?.percent ?? 0)}%)`,
        );
      } else if (pr.hasTie) {
        lines.push(
          `• ${pr.post.title}: সমান ভোট (${pr.winners.map((w) => w.name).join(', ')})`,
        );
      } else {
        lines.push(`• ${pr.post.title}: কোনো ভোট পড়েনি`);
      }
    }
    return {
      title: `নির্বাচনের ফলাফল ঘোষণা — ${election.name}`.slice(0, 160),
      body: lines.join('\n').slice(0, 3000),
    };
  }, [election, postResults, turnout]);

  if (loading) {
    return <SkeletonCards count={4} />;
  }

  if (!election || !effStatus) {
    return (
      <div className="list-card mx-auto max-w-xl rounded-[22px] p-8 text-center space-y-3">
        <p className="text-base font-bold text-[#10231C]">নির্বাচনটি পাওয়া যায়নি</p>
        <Link
          to="/elections"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>তালিকায় ফিরুন</span>
        </Link>
      </div>
    );
  }

  const totalVotersDisplay =
    election.voterCount > 0
      ? election.voterCount
      : members.filter((m) => m.status === 'active').length;
  const turnoutPct =
    election.voterCount > 0
      ? Math.min(100, Math.round((turnout / election.voterCount) * 100))
      : 0;
  const remainingVoters = Math.max(0, election.voterCount - turnout);
  const startMs = parseLocalDateTimeToMs(election.votingStartAt);
  const endMs = election.votingEndTimestamp
    ? election.votingEndTimestamp.toMillis()
    : parseLocalDateTimeToMs(election.votingEndAt);
  const isEarlyClose = endMs > Date.now();
  const hasActiveCandidates = electionCandidates.some(
    (c) => c.status === CandidateStatus.ACTIVE,
  );
  const refCode = receiptCode || buildReceiptReference(election.id, uid);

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

  const handlePublishResultNotice = async () => {
    if (publishingNotice) return;
    setPublishingNotice(true);
    try {
      const noticeId = await createNotice({
        title: resultNoticePreview.title,
        body: resultNoticePreview.body,
        category: NoticeCategory.GENERAL,
        audience: AudienceScope.ALL,
        pinned: true,
        expiryDate: '',
        deceasedName: '',
        janazaTime: '',
        janazaPlace: '',
        photoDataUrl: null,
        photoChanged: false,
        photoRemoved: false,
      });
      setPublishedNoticeId(noticeId);
      setPublishNoticeSheetOpen(false);
      onToast('success', 'নির্বাচনের ফলাফল নোটিশ বোর্ডে প্রকাশিত হয়েছে।');
    } catch (err) {
      if (isDemo) {
        setPublishNoticeSheetOpen(false);
      } else {
        onToast(
          'error',
          err instanceof Error ? err.message : 'নোটিশ প্রকাশ করা যায়নি।',
        );
      }
    } finally {
      setPublishingNotice(false);
    }
  };

  const handleCopyReceipt = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setReceiptCopied(true);
      window.setTimeout(() => setReceiptCopied(false), 2000);
    } catch {
      /* ignore clipboard fallback */
    }
  };

  // ==========================================
  // STEP-BY-STEP VOTING WIZARD (/elections/:electionId/vote)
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

    if (voteSuccess) {
      return (
        <div className="mx-auto max-w-xl space-y-4 pb-8">
          <div className="glass-surface overflow-hidden rounded-[24px] border border-emerald-200/80 p-6 text-center sm:p-8">
            <div className="auth-check-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#059669] ring-4 ring-emerald-50">
              <CheckCircle2 className="h-9 w-9" />
            </div>

            <p className="mt-4 text-xs font-bold text-[#059669]">
              {election.name}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#10231C]">
              আপনার ভোট গ্রহণ করা হয়েছে
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              গোপন ব্যালটে আপনার পছন্দ নিরাপদে আলাদা করে জমা নেওয়া হয়েছে। গোপনীয়তার স্বার্থে প্রদত্ত পছন্দ আর দেখা যাবে না।
            </p>

            {/* Receipt Code Box */}
            <div className="mt-5 rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6] p-4 text-left">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-[#47635A]">
                    ভোট রসিদ নম্বর (অংশগ্রহণ যাচাই)
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold tracking-wider text-[#10231C] tabular-nums">
                    {refCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyReceipt(refCode)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:border-[#059669]/40"
                >
                  {receiptCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#059669]" />
                      <span>কপি হয়েছে</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>কপি</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Live Turnout Summary */}
            <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-4 text-left">
              <div>
                <p className="text-xs font-bold text-[#065F46]">মোট ভোট পড়েছে</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[#10231C]">
                  {toBanglaDigits(turnout)} / {toBanglaDigits(election.voterCount)} জন
                </p>
              </div>
              <TurnoutProgressRing percent={turnoutPct} size={62} strokeWidth={5} />
            </div>

            <Link
              to={`/elections/${election.id}`}
              className="tap-scale mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857]"
            >
              <span>নির্বাচনের পাতায় ফিরুন</span>
            </Link>
          </div>
        </div>
      );
    }

    if (alreadyVoted) {
      return (
        <div className="mx-auto max-w-xl space-y-4 pb-8">
          <div className="glass-surface overflow-hidden rounded-[24px] p-6 text-center sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <p className="mt-3 text-xs font-bold text-[#059669]">{election.name}</p>
            <h1 className="mt-1 text-2xl font-bold text-[#10231C]">
              আপনি ইতিমধ্যেই ভোট দিয়েছেন
            </h1>
            <p className="mt-2 text-sm text-[#47635A]">
              একজন ভোটার প্রতি নির্বাচনে একবারই ভোট দিতে পারেন। গোপন ব্যালটের নিয়ম অনুযায়ী আপনার পছন্দ আলাদা ও সুরক্ষিত রাখা হয়েছে।
            </p>

            <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6] px-4 py-3 text-left">
              <div>
                <p className="text-[11px] font-bold text-[#47635A]">অংশগ্রহণ রসিদ</p>
                <p className="font-mono text-sm font-bold text-[#10231C]">{refCode}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#065F46]">
                <Lock className="h-3.5 w-3.5" />
                গোপন ব্যালট
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-4 text-left">
              <div>
                <p className="text-xs font-bold text-[#065F46]">মোট ভোট পড়েছে</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[#10231C]">
                  {toBanglaDigits(turnout)} / {toBanglaDigits(election.voterCount)} জন
                </p>
              </div>
              <TurnoutProgressRing percent={turnoutPct} size={62} strokeWidth={5} />
            </div>

            <Link
              to={`/elections/${election.id}`}
              className="tap-scale mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#065F46] px-5 text-sm font-bold text-white hover:bg-[#047857]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>নির্বাচনের পাতায় ফিরুন</span>
            </Link>
          </div>
        </div>
      );
    }

    if (effStatus !== ElectionStatus.VOTING || (snapshot && !isEligibleVoter)) {
      return (
        <div className="mx-auto max-w-xl list-card rounded-[24px] p-6 text-center space-y-3">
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
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-bold text-white"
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
        const generated = `${buildReceiptReference(election.id, uid)}-${Math.random()
          .toString(16)
          .slice(2, 5)
          .toUpperCase()}`;
        setReceiptCode(generated);
        setConfirmModalOpen(false);
        setVoteSuccess(true);
        setChoices({}); // Clear memory immediately
        onToast('success', 'আপনার ভোট গ্রহণ করা হয়েছে।');
      } catch (err) {
        setConfirmModalOpen(false);
        if (!isDemo) {
          setVoteError(
            err instanceof Error
              ? err.message
              : 'ভোট জমা দেওয়া যায়নি। আবার চেষ্টা করুন।',
          );
        }
      } finally {
        setSubmittingVote(false);
      }
    };

    const currentChoice = currentPost ? choices[currentPost.id] : undefined;
    const progressPercent = Math.round(((stepIndex + 1) / (totalPosts + 1)) * 100);
    const chosenCount = election.posts.filter((p) => choices[p.id] !== undefined).length;
    const canProceed = currentChoice !== undefined;

    return (
      <div className="mx-auto max-w-2xl space-y-4 pb-8">
        {/* Ballot Top Bar: Election title + Step progress */}
        <div className="list-card rounded-[20px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (stepIndex > 0) setStepIndex((s) => s - 1);
                else navigate(`/elections/${election.id}`);
              }}
              className="tap-scale inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-3.5 text-xs font-bold text-[#10231C] hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{stepIndex > 0 ? 'পিছনে' : 'ফিরুন'}</span>
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-xs font-bold text-[#065F46]">
                {election.name}
              </p>
              <p className="text-[11px] font-semibold text-[#47635A] tabular-nums">
                {isReviewStep
                  ? 'চূড়ান্ত যাচাই'
                  : `ধাপ ${toBanglaDigits(stepIndex + 1)}/${toBanglaDigits(totalPosts)}`}
              </p>
            </div>

            <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-emerald-200/80 bg-emerald-50 px-2.5 text-[11px] font-bold text-[#065F46]">
              <Lock className="h-3 w-3" />
              <span>গোপন ব্যালট</span>
            </span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950">
            <div
              className="h-full rounded-full bg-[#059669] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Compact step indicator dots */}
          <div className="flex items-center justify-between gap-1.5 pt-0.5 text-[11px] font-semibold text-[#47635A]">
            <div className="flex flex-wrap items-center gap-1.5">
              {election.posts.map((p, idx) => {
                const answered = choices[p.id] !== undefined;
                const active = !isReviewStep && idx === stepIndex;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!answered && idx > stepIndex}
                    onClick={() => {
                      if (answered || idx <= stepIndex) setStepIndex(idx);
                    }}
                    className={`min-h-[28px] rounded-lg px-2 text-[11px] font-bold tabular-nums transition-colors ${
                      active
                        ? 'bg-[#065F46] text-white'
                        : answered
                          ? 'bg-emerald-100 text-[#065F46] hover:bg-emerald-200/70'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {toBanglaDigits(idx + 1)}
                  </button>
                );
              })}
            </div>
            <span className="tabular-nums text-[11px] text-[#47635A]">
              {toBanglaDigits(chosenCount)}/{toBanglaDigits(totalPosts)} সম্পন্ন
            </span>
          </div>
        </div>

        {voteError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {voteError}
          </div>
        )}

        {!isReviewStep && currentPost ? (
          <div className="space-y-3">
            {/* Post prompt header */}
            <div className="list-card rounded-[20px] px-5 py-4">
              <p className="text-xs font-bold text-[#059669]">
                পদ {toBanglaDigits(stepIndex + 1)} · আপনার পছন্দের প্রার্থী বেছে নিন
              </p>
              <h1 className="mt-1 text-2xl font-bold text-[#10231C]">
                {currentPost.title}
              </h1>
            </div>

            {/* Candidate cards */}
            <div className="space-y-3">
              {currentPostCandidates.map((cand) => {
                const selected = currentChoice === cand.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setChoices((prev) => ({
                        ...prev,
                        [currentPost.id]: cand.id,
                      }))
                    }
                    className={`tap-scale flex min-h-[88px] w-full items-center gap-3.5 rounded-[20px] p-4 text-left transition-all ${
                      selected
                        ? 'border-2 border-[#059669] bg-emerald-50/85 ring-2 ring-[#059669]/20 dark:bg-emerald-950/45'
                        : 'border border-[#10231C]/12 bg-white hover:border-[#059669]/45'
                    }`}
                  >
                    <ElectionSymbolEmblem
                      symbol={cand.symbol}
                      size="lg"
                      layout="stacked"
                    />

                    <MemberAvatar
                      photoUrl={photoMap[cand.memberId]}
                      name={cand.name}
                      size="md"
                      tintClass="bg-emerald-100 text-emerald-800"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words text-base font-bold text-[#10231C]">
                          {cand.name}
                        </p>
                        {selected && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#059669] px-2 py-0.5 text-[11px] font-bold text-white">
                            <Check className="h-3 w-3" strokeWidth={3} />
                            <span>নির্বাচিত</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-[#47635A] tabular-nums">
                        {cand.memberNumber}
                      </p>
                      {cand.statement && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#47635A]">
                          {cand.statement}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Skip option */}
              <button
                type="button"
                aria-pressed={currentChoice === ''}
                onClick={() =>
                  setChoices((prev) => ({
                    ...prev,
                    [currentPost.id]: '',
                  }))
                }
                className={`tap-scale flex min-h-[64px] w-full items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-left transition-all ${
                  currentChoice === ''
                    ? 'border-2 border-[#059669] bg-emerald-50/85 ring-2 ring-[#059669]/20 dark:bg-emerald-950/45'
                    : 'border border-dashed border-slate-300 bg-white hover:border-[#059669]/45'
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-[#10231C]">ভোট দেব না</p>
                  <p className="text-xs text-[#47635A]">এই পদের ভোট এড়িয়ে যান</p>
                </div>
                {currentChoice === '' && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#059669] px-2.5 py-1 text-[11px] font-bold text-white">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    <span>নির্বাচিত</span>
                  </span>
                )}
              </button>
            </div>

            {/* Navigation Footer */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (stepIndex > 0) setStepIndex((s) => s - 1);
                  else navigate(`/elections/${election.id}`);
                }}
                className="tap-scale flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-bold text-[#10231C] hover:border-[#10231C]/30"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{stepIndex > 0 ? 'পিছনে' : 'বাতিল'}</span>
              </button>

              <button
                type="button"
                disabled={!canProceed}
                onClick={() => setStepIndex((s) => s + 1)}
                className={`flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-colors ${
                  canProceed
                    ? 'tap-scale bg-[#059669] text-white shadow-sm hover:bg-[#047857]'
                    : 'cursor-not-allowed border border-slate-300/80 bg-slate-200 text-slate-500 shadow-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
                }`}
              >
                <span>
                  {stepIndex + 1 < totalPosts ? 'পরবর্তী' : 'চূড়ান্ত যাচাই'}
                </span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="list-card rounded-[20px] p-5">
              <h1 className="text-xl font-bold text-[#10231C]">
                আপনার ভোট যাচাই করুন
              </h1>
              <p className="mt-1 text-sm text-[#47635A]">
                জমা দেওয়ার আগে প্রতিটি পদের পছন্দ মিলিয়ে নিন। প্রয়োজনে বদলাতে পারবেন।
              </p>
            </div>

            <div className="list-card divide-y divide-[#10231C]/8 rounded-[20px] px-4">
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
                    <div className="flex min-w-0 items-center gap-3">
                      {cand ? (
                        <ElectionSymbolEmblem
                          symbol={cand.symbol}
                          size="sm"
                          showLabel={false}
                        />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-500">
                          <Vote className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#059669]">
                          {post.title}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-bold text-[#10231C]">
                          {cand ? cand.name : 'ভোট দেব না'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStepIndex(idx)}
                      className="tap-scale min-h-[40px] shrink-0 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-3 text-xs font-bold text-[#10231C] hover:border-[#059669]/40 hover:bg-white"
                    >
                      বদলান
                    </button>
                  </div>
                );
              })}
            </div>

            <p className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                গোপন ব্যালট: আপনার পরিচয় ও পছন্দের মধ্যে কোনো সংযোগ সংরক্ষণ করা হয় না।
              </span>
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStepIndex(Math.max(0, totalPosts - 1))}
                className="tap-scale flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-bold text-[#10231C]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>পিছনে</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmModalOpen(true)}
                className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#047857]"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>ভোট নিশ্চিত করুন</span>
              </button>
            </div>
          </div>
        )}

        {/* Final Ballot Confirm Modal */}
        <BottomSheet
          open={confirmModalOpen}
          onClose={() => {
            if (!submittingVote) setConfirmModalOpen(false);
          }}
          title="ভোট জমা নিশ্চিত করুন"
          subtitle={election.name}
          footer={
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submittingVote}
                onClick={() => setConfirmModalOpen(false)}
                className="min-h-[48px] rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-bold text-[#10231C] disabled:opacity-50"
              >
                ফিরে দেখুন
              </button>
              <button
                type="button"
                disabled={submittingVote}
                onClick={() => void handleConfirmSubmit()}
                className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{submittingVote ? 'জমা হচ্ছে...' : 'হ্যাঁ, জমা দিন'}</span>
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4">
              <p className="text-sm font-bold text-[#10231C]">
                {toBanglaDigits(totalPosts)}টি পদের ব্যালট প্রস্তুত
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                নিশ্চিত করার পর আপনার ব্যালট চূড়ান্তভাবে জমা হবে এবং আর পরিবর্তন করা যাবে না।
              </p>
            </div>
          </div>
        </BottomSheet>
      </div>
    );
  }

  // ==========================================
  // DETAIL / NOMINATION / TURNOUT / RESULTS
  // ==========================================
  return (
    <div className="space-y-4 pb-8">
      {/* Top Breadcrumb + Quiet Manager Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to="/elections"
            className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#10231C]/10 bg-white px-3.5 text-sm font-bold text-[#10231C] hover:border-[#059669]/40"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>সব নির্বাচন</span>
          </Link>
          {election.parentElectionId && (
            <Link
              to={`/elections/${election.parentElectionId}`}
              className="tap-scale inline-flex min-h-[44px] items-center rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-800"
            >
              মূল নির্বাচন
            </Link>
          )}
        </div>

        {isManager &&
          effStatus !== ElectionStatus.CANCELLED &&
          effStatus !== ElectionStatus.PUBLISHED && (
            <button
              type="button"
              onClick={() => setAdminToolsOpen((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#47635A] hover:border-[#059669]/40 hover:text-[#10231C]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>পরিচালনা</span>
              {adminToolsOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
      </div>

      {/* Collapsible Secondary Admin Toolbar (Separated from Primary Voter CTA) */}
      {adminToolsOpen &&
        isManager &&
        effStatus !== ElectionStatus.CANCELLED &&
        effStatus !== ElectionStatus.PUBLISHED && (
          <div className="list-card rounded-[18px] border-dashed border-[#065F46]/25 p-3.5">
            <p className="mb-2.5 text-xs font-bold text-[#47635A]">
              প্রশাসনিক নিয়ন্ত্রণ (শুধু সভাপতি ও সাধারণ সম্পাদক)
            </p>
            <div className="flex flex-wrap items-center gap-2">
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
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white"
                >
                  <Megaphone className="h-3.5 w-3.5" />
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
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-[#065F46]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>প্রার্থী যোগ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openStartVotingPreview()}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>ভোট শুরু করুন</span>
                  </button>
                </>
              )}

              {effStatus === ElectionStatus.VOTING && (
                <button
                  type="button"
                  onClick={() => setCloseSheetOpen(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-100 px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-200"
                >
                  <StopCircle className="h-3.5 w-3.5" />
                  <span>ভোট বন্ধ ও ফলাফল প্রকাশ</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCancelSheetOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>নির্বাচন বাতিল</span>
              </button>
            </div>
          </div>
        )}

      {/* Club Green + Gold Header Band + Compact Stats Row + Primary Voter CTA */}
      <section className="glass-surface overflow-hidden rounded-[22px]">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-300" />
        <div className="bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#044E3B] p-5 text-white sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <ElectionStatusBadge status={effStatus} inverted />
                <span className="text-xs font-semibold text-amber-200">
                  মেয়াদ: {election.term}
                </span>
                {election.reVotePostTitle && (
                  <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                    পুনঃভোট: {election.reVotePostTitle}
                  </span>
                )}
              </div>

              <h1 className="mt-2.5 break-words text-xl font-bold leading-snug sm:text-2xl">
                {election.name}
              </h1>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100/90 tabular-nums">
                {election.nominationEndDate && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5 text-amber-300" />
                    মনোনয়ন শেষ: {formatDateShortBnEn(election.nominationEndDate)}
                  </span>
                )}
                <span>
                  ভোট: {formatMeetingDateTimeBnEn(election.votingStartAt)} –{' '}
                  {formatMeetingDateTimeBnEn(election.votingEndAt)}
                </span>
              </div>
            </div>

            {effStatus === ElectionStatus.VOTING && endMs > Date.now() && (
              <div className="shrink-0 lg:w-[290px]">
                <ElectionCountdown targetMs={endMs} label="ভোট শেষ হতে বাকি" />
              </div>
            )}

            {(effStatus === ElectionStatus.UPCOMING ||
              effStatus === ElectionStatus.NOMINATION) &&
              startMs > Date.now() && (
                <div className="shrink-0 lg:w-[290px]">
                  <ElectionCountdown targetMs={startMs} label="ভোট শুরু হতে বাকি" />
                </div>
              )}
          </div>
        </div>

        {/* Compact Stats Row: মোট ভোটার / ভোট পড়েছে / বাকি */}
        <div className="grid grid-cols-3 divide-x divide-[#10231C]/8 border-b border-[#10231C]/8 bg-white dark:bg-[#0D221B]">
          <div className="px-3 py-3 text-center sm:px-5">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট ভোটার</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C] sm:text-xl">
              {toBanglaDigits(totalVotersDisplay)} জন
            </p>
          </div>
          <div className="px-3 py-3 text-center sm:px-5">
            <p className="text-[11px] font-semibold text-[#47635A]">ভোট পড়েছে</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#059669] sm:text-xl">
              {toBanglaDigits(turnout)} জন
              {election.voterCount > 0 ? ` (${toBanglaDigits(turnoutPct)}%)` : ''}
            </p>
          </div>
          <div className="px-3 py-3 text-center sm:px-5">
            <p className="text-[11px] font-semibold text-[#47635A]">বাকি</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C] sm:text-xl">
              {toBanglaDigits(
                election.voterCount > 0 ? remainingVoters : totalVotersDisplay,
              )}{' '}
              জন
            </p>
          </div>
        </div>

        {/* Focused Voter Action Area during VOTING */}
        {effStatus === ElectionStatus.VOTING && (
          <div className="flex flex-col gap-3 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:bg-[#0D221B]">
            <p className="flex items-center gap-2 text-xs font-medium text-[#47635A]">
              <Lock className="h-4 w-4 shrink-0 text-[#059669]" />
              <span>
                গোপন ব্যালট: ভোট চলাকালীন কারও প্রদত্ত ভোট দেখা যায় না।
              </span>
            </p>

            {alreadyVoted ? (
              <div className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold text-[#065F46]">
                <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                <span>আপনার ভোট গ্রহণ করা হয়েছে ({refCode})</span>
              </div>
            ) : snapshot && !isEligibleVoter ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
                ভোট শুরুর সময় আপনার অ্যাকাউন্ট ভোটার তালিকায় ছিল না।
              </div>
            ) : (
              <Link
                to={`/elections/${election.id}/vote`}
                className="tap-scale inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 text-sm font-bold text-white shadow-sm hover:bg-[#047857]"
              >
                <Vote className="h-4 w-4" />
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

      {/* Timeline Steps: মনোনয়ন → প্রচারণা → ভোট → ফলাফল */}
      <ElectionTimeline status={effStatus} hasCandidates={hasActiveCandidates} />

      {/* Setup quick bar when in UPCOMING/NOMINATION for manager */}
      {isManager &&
        (effStatus === ElectionStatus.UPCOMING ||
          effStatus === ElectionStatus.NOMINATION) && (
          <div className="list-card flex flex-wrap items-center justify-between gap-2 rounded-[18px] px-4 py-3">
            <p className="text-xs font-bold text-[#47635A]">
              প্রস্তুতি: {toBanglaDigits(electionCandidates.filter((c) => c.status === CandidateStatus.ACTIVE).length)} জন প্রার্থী যুক্ত হয়েছেন
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDefaultPostId(election.posts[0]?.id);
                  setCandidateSheetOpen(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>প্রার্থী যোগ করুন</span>
              </button>
              <button
                type="button"
                onClick={() => void openStartVotingPreview()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>ভোট শুরু করুন</span>
              </button>
            </div>
          </div>
        )}

      {/* Honest voter note when started */}
      {election.unaccountedMemberCount > 0 &&
        (effStatus === ElectionStatus.VOTING || effStatus === ElectionStatus.PUBLISHED) && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            ভোটার তালিকা স্থির করার সময় {toBanglaDigits(election.unaccountedMemberCount)} জন সক্রিয় সদস্যের অনুমোদিত লগইন অ্যাকাউন্ট না থাকায় তাঁরা অ্যাপের মাধ্যমে ভোট দিতে পারবেন না।
          </div>
        )}

      {/* ==========================================
          PUBLISHED RESULTS VIEW
         ========================================== */}
      {effStatus === ElectionStatus.PUBLISHED && (
        <div className="space-y-4">
          {/* Turnout Chart + President Publish Notice Action */}
          <section className="list-card rounded-[22px] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80">
                  <Trophy className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#10231C]">
                    চূড়ান্ত ফলাফল ও ভোটার উপস্থিতি
                  </h2>
                  <p className="text-xs text-[#47635A] tabular-nums">
                    {toBanglaDigits(turnout)} / {toBanglaDigits(election.voterCount)} জন ভোটার অংশ নিয়েছেন
                  </p>
                </div>
              </div>

              {isPresident && (
                publishedNoticeId ? (
                  <Link
                    to={`/notices/${publishedNoticeId}`}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-[#065F46]"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                    <span>নোটিশ প্রকাশিত — দেখুন</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPublishNoticeSheetOpen(true)}
                    className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-xs font-bold text-white hover:bg-[#047857]"
                  >
                    <Megaphone className="h-4 w-4" />
                    <span>নোটিশ হিসেবে প্রকাশ করুন</span>
                  </button>
                )
              )}
            </div>

            {/* Turnout Chart */}
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#10231C]/8 bg-[#F4F7F6] p-4 sm:grid-cols-[auto_1fr] sm:items-center">
              <div className="flex items-center gap-4">
                <TurnoutProgressRing
                  percent={turnoutPct}
                  size={86}
                  strokeWidth={7}
                  tone="gold"
                  sublabel="উপস্থিতি"
                />
                <div className="space-y-1.5 text-xs sm:hidden">
                  <p className="font-bold text-[#10231C]">
                    ভোট পড়েছে: {toBanglaDigits(turnout)} জন
                  </p>
                  <p className="text-[#47635A]">
                    অনুপস্থিত: {toBanglaDigits(remainingVoters)} জন
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#065F46]">
                    ভোট প্রদান: {toBanglaDigits(turnout)} জন ({toBanglaDigits(turnoutPct)}%)
                  </span>
                  <span className="text-[#47635A]">
                    বাকি: {toBanglaDigits(remainingVoters)} জন (
                    {toBanglaDigits(Math.max(0, 100 - turnoutPct))}%)
                  </span>
                </div>
                <div className="flex h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-emerald-950">
                  <div
                    className="chart-bar-grow-x h-full bg-gradient-to-r from-[#059669] to-amber-500"
                    style={{ width: `${turnoutPct}%` }}
                  />
                </div>
                {postResults.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-3">
                    {postResults.map((pr) => (
                      <div
                        key={pr.post.id}
                        className="flex items-center justify-between rounded-xl bg-white px-2.5 py-1.5 text-[11px] border border-[#10231C]/6"
                      >
                        <span className="truncate font-semibold text-[#47635A]">
                          {pr.post.title}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-[#10231C]">
                          {toBanglaDigits(pr.totalCandidateVotes)} ভোট
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {election.closedEarly && election.closeReason && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                নির্ধারিত সময়ের আগে ভোট বন্ধের কারণ: {election.closeReason}
                {election.closedByName ? ` (${election.closedByName})` : ''}
              </p>
            )}
          </section>

          {ballotsLoading ? (
            <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
              ব্যালট গণনা হচ্ছে...
            </div>
          ) : (
            <div className="space-y-4">
              {postResults.map((pr) => (
                <section
                  key={pr.post.id}
                  className="list-card rounded-[22px] p-4 sm:p-5 space-y-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-[#10231C]">
                        {pr.post.title}
                      </h2>
                      <p className="text-xs text-[#47635A] tabular-nums">
                        মোট ব্যালট: {toBanglaDigits(pr.totalBallots)} · প্রার্থীদের ভোট:{' '}
                        {toBanglaDigits(pr.totalCandidateVotes)} · ভোট দেব না:{' '}
                        {toBanglaDigits(pr.skipVotes)}
                      </p>
                    </div>
                    {pr.hasTie && (
                      <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                        সমান ভোট
                      </span>
                    )}
                  </div>

                  {pr.hasTie && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
                      <p className="font-bold">
                        সমান ভোট পড়েছে — ক্লাবের নিয়ম অনুযায়ী লটারি বা পুনঃভোটের মাধ্যমে সিদ্ধান্ত নেওয়া হবে।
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

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {pr.results.map((r) => (
                      <div
                        key={r.candidate.id}
                        className={`rounded-2xl border p-3.5 space-y-2.5 ${
                          r.isWinner
                            ? 'border-amber-400/80 bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40 dark:border-amber-500/50 dark:from-amber-950/35 dark:via-[#0D221B] dark:to-amber-950/20'
                            : r.isTie
                              ? 'border-amber-300/70 bg-amber-50/40'
                              : 'border-[#10231C]/10 bg-[#F9FBFA]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <MemberAvatar
                              photoUrl={photoMap[r.candidate.memberId]}
                              name={r.candidate.name}
                              size="md"
                              tintClass={
                                r.isWinner
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-700'
                              }
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-[#10231C]">
                                  {r.candidate.name}
                                </p>
                                {r.isWinner && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                    <Trophy className="h-3 w-3 text-amber-600" />
                                    <span>বিজয়ী</span>
                                  </span>
                                )}
                                {r.isTie && (
                                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                    সমান ভোট
                                  </span>
                                )}
                              </div>
                              <div className="mt-1">
                                <ElectionSymbolEmblem
                                  symbol={r.candidate.symbol}
                                  size="xs"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right tabular-nums">
                            <p className="text-sm font-bold text-[#10231C]">
                              {toBanglaDigits(r.votes)} ভোট
                            </p>
                            <p
                              className={`text-xs font-bold ${
                                r.isWinner ? 'text-amber-700' : 'text-[#47635A]'
                              }`}
                            >
                              {toBanglaDigits(r.percent)}%
                            </p>
                          </div>
                        </div>

                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-emerald-950">
                          <div
                            className={`chart-bar-grow-x h-full rounded-full ${
                              r.isWinner
                                ? 'bg-gradient-to-r from-[#059669] to-amber-500'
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
              ))}
            </div>
          )}

          {/* Committee Handover */}
          {election.handoverDone ? (
            <div className="rounded-[22px] border border-emerald-200 bg-emerald-50 p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                <ShieldCheck className="h-5 w-5 text-[#059669]" />
                <span>নতুন কমিটি কার্যকর করা হয়েছে</span>
              </p>
              <p className="text-xs text-emerald-800">
                নিশ্চিত করেছেন: {election.handoverByName}
              </p>
              {election.handoverNote && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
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
                    কার্যকর করলে নতুন কমিটি সদস্য তালিকা ও লগইন ভূমিকায় আপডেট হবে, পুরোনো কমিটি ইতিহাসে সংরক্ষিত হবে এবং নোটিশ বোর্ডে ঘোষণা যাবে।
                  </p>
                </div>
                {hasUnresolvedCommitteeTie ? (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
                    কমিটি পদে সমান ভোট থাকায় আগে মীমাংসা/পুনঃভোট সম্পন্ন করুন।
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setHandoverSheetOpen(true)}
                    className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#047857]"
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

      {/* ==========================================
          CANDIDATES GROUPED BY POST (Balanced 2-col grid)
         ========================================== */}
      {effStatus !== ElectionStatus.PUBLISHED && (
        <div className="space-y-4">
          {election.posts.map((post) => {
            const list = electionCandidates.filter((c) => c.postId === post.id);
            const activeCount = list.filter(
              (c) => c.status === CandidateStatus.ACTIVE,
            ).length;
            return (
              <section
                key={post.id}
                className="list-card rounded-[22px] p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 pb-2.5">
                  <div>
                    <h2 className="text-lg font-bold text-[#10231C]">
                      {post.title}
                    </h2>
                    <p className="text-xs font-semibold text-[#47635A] tabular-nums">
                      প্রার্থী: {toBanglaDigits(activeCount)} জন
                    </p>
                  </div>
                  {isManager &&
                    (effStatus === ElectionStatus.UPCOMING ||
                      effStatus === ElectionStatus.NOMINATION) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDefaultPostId(post.id);
                          setCandidateSheetOpen(true);
                        }}
                        className="tap-scale inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#065F46]"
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
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {list.map((cand) => {
                      const withdrawn = cand.status === CandidateStatus.WITHDRAWN;
                      return (
                        <article
                          key={cand.id}
                          className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 ${
                            withdrawn
                              ? 'border-rose-200 bg-rose-50/50 opacity-80'
                              : 'border-[#10231C]/10 bg-[#F9FBFA]'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <MemberAvatar
                              photoUrl={photoMap[cand.memberId]}
                              name={cand.name}
                              size="md"
                              tintClass="bg-emerald-100 text-emerald-700"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p
                                  className={`break-words text-base font-bold leading-snug ${
                                    withdrawn
                                      ? 'line-through text-slate-500'
                                      : 'text-[#10231C]'
                                  }`}
                                >
                                  {cand.name}
                                </p>
                                {withdrawn && (
                                  <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                                    প্রত্যাহার
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-medium text-[#47635A] tabular-nums">
                                {cand.memberNumber}
                              </p>
                              {cand.statement && !withdrawn && (
                                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#47635A]">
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
                                    className="tap-scale mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-bold text-rose-600"
                                  >
                                    <UserMinus className="h-3.5 w-3.5" />
                                    <span>প্রত্যাহার</span>
                                  </button>
                                )}
                            </div>
                          </div>

                          <div className="shrink-0 pl-1">
                            <ElectionSymbolEmblem
                              symbol={cand.symbol}
                              size="md"
                              layout="stacked"
                            />
                          </div>
                        </article>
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
                    `ভোট শুরু হয়েছে! মোট ভোটার ${toBanglaDigits(snap.voterCount)} জন।`,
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
            className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-xl bg-[#059669] px-5 text-base font-bold text-white disabled:opacity-50"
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
                {toBanglaDigits(eligibilityPreview.eligibleUsers.length)} জন
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                মোট সক্রিয় সদস্য: {toBanglaDigits(eligibilityPreview.totalActiveMembers)} জন
              </p>
            </div>
            {eligibilityPreview.unaccountedActiveMembers > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                {toBanglaDigits(eligibilityPreview.unaccountedActiveMembers)} জন সক্রিয় সদস্যের অনুমোদিত লগইন অ্যাকাউন্ট না থাকায় তাঁরা অ্যাপের ভেতর ভোট দিতে পারবেন না।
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

      {/* President Publish Results as Notice Sheet */}
      <BottomSheet
        open={publishNoticeSheetOpen}
        onClose={() => setPublishNoticeSheetOpen(false)}
        title="ফলাফল নোটিশ হিসেবে প্রকাশ"
        subtitle="ক্লাবের সকল সদস্যের নোটিশ বোর্ডে প্রকাশিত হবে"
        footer={
          <button
            type="button"
            disabled={publishingNotice}
            onClick={() => void handlePublishResultNotice()}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-base font-bold text-white disabled:opacity-60"
          >
            <Megaphone className="h-4 w-4" />
            <span>{publishingNotice ? 'প্রকাশ হচ্ছে...' : 'নোটিশ প্রকাশ করুন'}</span>
          </button>
        }
      >
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6] p-4 space-y-2">
            <p className="text-xs font-bold text-[#059669]">শিরোনাম</p>
            <p className="text-sm font-bold text-[#10231C]">{resultNoticePreview.title}</p>
            <p className="pt-1 text-xs font-bold text-[#059669]">বিস্তারিত</p>
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#47635A]">
              {resultNoticePreview.body}
            </pre>
          </div>
        </div>
      </BottomSheet>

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
            className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-xl bg-[#059669] px-5 text-base font-bold text-white disabled:opacity-60"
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
                <span className="rounded-md bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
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
