import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Loader2,
  Lock,
  Pin,
  RotateCcw,
  StopCircle,
  Trophy,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { useElection } from '../context/ElectionContext';
import { useMembers } from '../context/MembersContext';
import {
  PollPrivacy,
  PollResultVisibility,
  isPollEnded,
  type PollBallot,
  type PollPublicVote,
  type PollRecord,
} from '../types/election';
import {
  PollCountdownBadge,
  PollStatusBadge,
  encodePollOptionIds,
  isPollMultiSelect,
  parsePollOptionIds,
} from './elections/PollVisuals';

interface ChatPollCardProps {
  pollId: string;
  fallbackQuestion: string;
  pinned?: boolean;
  isOwn?: boolean;
  onToast: (type: 'success' | 'error', text: string) => void;
  onClosePollRequest?: (poll: PollRecord) => void;
}

const AVATAR_TINTS = [
  'bg-emerald-100 text-emerald-800',
  'bg-teal-100 text-teal-800',
  'bg-amber-100 text-amber-800',
  'bg-sky-100 text-sky-800',
  'bg-rose-100 text-rose-800',
];

export function ChatPollCard({
  pollId,
  fallbackQuestion,
  pinned = false,
  onToast,
  onClosePollRequest,
}: ChatPollCardProps) {
  const { firebaseUser } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const {
    polls,
    isManager,
    isPresident,
    hasUserVotedPollSecret,
    getPollTurnoutSecret,
    submitSecretPollVote,
    submitPublicPollVote,
  } = useElection();
  const { members, photoMap } = useMembers();

  const uid = firebaseUser?.uid || '';
  const poll = useMemo(
    () => polls.find((p) => p.id === pollId) || null,
    [polls, pollId],
  );

  const [publicVotes, setPublicVotes] = useState<PollPublicVote[]>([]);
  const [myPublicVote, setMyPublicVote] = useState<PollPublicVote | null>(null);
  const [secretBallots, setSecretBallots] = useState<PollBallot[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [changingVote, setChangingVote] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const ended = poll ? isPollEnded(poll) : false;
  const isSecret = poll?.privacy === PollPrivacy.SECRET;
  const allowMultiple = isPollMultiSelect(poll);
  const votedSecret = poll && isSecret ? hasUserVotedPollSecret(poll.id) : false;
  const votedPublic = Boolean(myPublicVote);
  const hasVoted = isSecret ? votedSecret : votedPublic;
  const canSeeResults = Boolean(
    poll &&
      (ended || (poll.resultVisibility === PollResultVisibility.AFTER_VOTE && hasVoted)),
  );

  // Sync Demo votes immediately
  useEffect(() => {
    if (!poll || !isDemo || !demoRichData) return;
    if (poll.privacy === PollPrivacy.PUBLIC) {
      const list = demoRichData.pollPublicVotesById[poll.id] || [];
      setPublicVotes(list);
      setMyPublicVote(list.find((v) => v.uid === uid) || null);
      setSecretBallots([]);
    } else {
      setSecretBallots(demoRichData.pollBallotsById[poll.id] || []);
      setPublicVotes([]);
      setMyPublicVote(null);
    }
  }, [poll, isDemo, demoRichData, uid]);

  // Real-time own public vote listener in Production
  useEffect(() => {
    if (!poll || isDemo || poll.privacy !== PollPrivacy.PUBLIC || !uid) {
      if (!isDemo) setMyPublicVote(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'pollPublicVotes', `${poll.id}_${uid}`),
      (snap) => {
        setMyPublicVote(snap.exists() ? (snap.data() as PollPublicVote) : null);
      },
      () => {},
    );
    return () => unsub();
  }, [poll, isDemo, uid]);

  // Real-time all votes listener once results are visible (Production)
  useEffect(() => {
    if (!poll || isDemo || !canSeeResults) return;
    if (poll.privacy === PollPrivacy.PUBLIC) {
      const q = query(
        collection(db, 'pollPublicVotes'),
        where('pollId', '==', poll.id),
      );
      return onSnapshot(
        q,
        (snap) => {
          setPublicVotes(snap.docs.map((d) => d.data() as PollPublicVote));
        },
        () => {},
      );
    }
    const q = query(
      collection(db, 'pollBallots'),
      where('pollId', '==', poll.id),
    );
    return onSnapshot(
      q,
      (snap) => {
        setSecretBallots(snap.docs.map((d) => d.data() as PollBallot));
      },
      () => {},
    );
  }, [poll, isDemo, canSeeResults]);

  const myVotedOptionIds = useMemo(
    () => (myPublicVote ? parsePollOptionIds(myPublicVote.optionId) : []),
    [myPublicVote],
  );

  const memberPhotoByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      if (photoMap[m.id]) map.set(`uid-${m.id}`, photoMap[m.id]);
    }
    return map;
  }, [members, photoMap]);

  const countsByOption = useMemo(() => {
    const counts = new Map<string, number>();
    if (!poll) return { counts, totalVotes: 0, totalVoters: 0, maxVotes: 0 };
    if (isSecret) {
      for (const b of secretBallots) {
        for (const oid of parsePollOptionIds(b.optionId)) {
          counts.set(oid, (counts.get(oid) || 0) + 1);
        }
      }
      const totalVoters = canSeeResults
        ? secretBallots.length
        : getPollTurnoutSecret(poll.id);
      const totalVotes = Array.from(counts.values()).reduce((s, n) => s + n, 0);
      const maxVotes = Math.max(0, ...Array.from(counts.values()));
      return { counts, totalVotes: totalVotes || totalVoters, totalVoters, maxVotes };
    }
    for (const v of publicVotes) {
      for (const oid of parsePollOptionIds(v.optionId)) {
        counts.set(oid, (counts.get(oid) || 0) + 1);
      }
    }
    const totalVoters = publicVotes.length;
    const totalVotes = Array.from(counts.values()).reduce((s, n) => s + n, 0);
    const maxVotes = Math.max(0, ...Array.from(counts.values()));
    return { counts, totalVotes: totalVotes || totalVoters, totalVoters, maxVotes };
  }, [poll, isSecret, secretBallots, publicVotes, canSeeResults, getPollTurnoutSecret]);

  const toggleOption = (optionId: string) => {
    if (!poll || ended) return;
    if (hasVoted && !changingVote) return;
    if (allowMultiple) {
      setSelectedIds((prev) =>
        prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
      );
    } else {
      setSelectedIds([optionId]);
    }
  };

  const handleSubmitVote = async () => {
    if (!poll || ended || selectedIds.length === 0) return;
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    const encoded = encodePollOptionIds(selectedIds);
    setSubmitting(true);
    try {
      if (isSecret) {
        await submitSecretPollVote(poll, encoded);
      } else {
        await submitPublicPollVote(poll, encoded, changingVote && votedPublic);
      }
      setChangingVote(false);
      setSelectedIds([]);
      onToast('success', 'আপনার ভোট গ্রহণ করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ভোট দেওয়া যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const showVotingMode = Boolean(poll && !ended && (!hasVoted || changingVote));
  const detailPath = `/polls/${pollId}`;
  const canCloseEarly = Boolean(poll && !ended && (isPresident || isManager));

  return (
    <div className="w-[min(86vw,340px)] overflow-hidden rounded-[20px] border border-[#059669]/25 bg-white text-[#10231C] shadow-sm dark:border-emerald-700/50 dark:bg-[#0D241C] dark:text-emerald-50">
      {/* Header Band */}
      <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 bg-[#F4F7F6] px-3.5 py-2.5 dark:border-emerald-800/40 dark:bg-emerald-950/60">
        <div className="flex min-w-0 items-center gap-1.5">
          <BarChart3 className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-emerald-400" />
          <span className="truncate text-[11px] font-bold text-[#065F46] dark:text-emerald-200">
            মতামত জরিপ
          </span>
          {pinned && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              <Pin className="h-2.5 w-2.5" />
              <span>পিন করা</span>
            </span>
          )}
        </div>
        {poll && <PollStatusBadge ended={ended} compact />}
      </div>

      {/* Body */}
      <div className="p-3.5">
        <Link
          to={detailPath}
          className="block text-[14.5px] font-bold leading-snug text-[#10231C] transition-colors hover:text-[#065F46] dark:text-emerald-50 dark:hover:text-emerald-300"
        >
          {poll?.question || fallbackQuestion}
        </Link>

        {poll && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#47635A] dark:text-emerald-200/75">
            <PollCountdownBadge poll={poll} />
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              {isSecret && <Lock className="h-3 w-3 shrink-0" />}
              <span>{isSecret ? 'গোপন ভোট' : 'প্রকাশ্য ভোট'}</span>
            </span>
            {allowMultiple && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#065F46] dark:text-emerald-300">
                  একাধিক পছন্দ
                </span>
              </>
            )}
          </div>
        )}

        {/* Loading fallback if poll record not synced yet */}
        {!poll ? (
          <div className="mt-3 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] px-3 py-3 text-center text-xs text-[#47635A] dark:border-emerald-800/40 dark:bg-emerald-950/30 dark:text-emerald-200/75">
            জরিপের তথ্য লোড হচ্ছে বা এটি মুছে ফেলা হয়েছে।
          </div>
        ) : (
          <>
            <div className="mt-3 space-y-2">
              {poll.options.map((opt) => {
                const votes = countsByOption.counts.get(opt.id) || 0;
                const pct =
                  countsByOption.totalVotes > 0
                    ? Math.round((votes / countsByOption.totalVotes) * 100)
                    : 0;
                const isSelected = selectedIds.includes(opt.id);
                const isMyChoice = myVotedOptionIds.includes(opt.id);
                const isWinner = ended && countsByOption.maxVotes > 0 && votes === countsByOption.maxVotes;

                if (showVotingMode) {
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleOption(opt.id)}
                      className={`tap-scale flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[13px] font-medium transition-all ${
                        isSelected
                          ? 'border-[#059669] bg-emerald-50 text-[#065F46] ring-1 ring-[#059669]/30 dark:border-emerald-400 dark:bg-emerald-900/50 dark:text-emerald-50'
                          : 'border-[#10231C]/12 bg-white text-[#10231C] hover:border-[#059669]/40 hover:bg-emerald-50/40 dark:border-emerald-800/40 dark:bg-emerald-950/30 dark:text-emerald-50'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center border transition-colors ${
                          allowMultiple ? 'rounded-md' : 'rounded-full'
                        } ${
                          isSelected
                            ? 'border-[#059669] bg-[#059669] text-white'
                            : 'border-slate-300 bg-white dark:border-emerald-700 dark:bg-emerald-950'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span className="min-w-0 flex-1 break-words leading-snug">{opt.text}</span>
                    </button>
                  );
                }

                // Result bar mode
                return (
                  <div
                    key={opt.id}
                    className={`relative overflow-hidden rounded-xl border px-3 py-2 ${
                      isWinner
                        ? 'border-amber-300 bg-amber-50/60 dark:border-amber-600/60 dark:bg-amber-950/30'
                        : isMyChoice
                          ? 'border-[#059669]/45 bg-emerald-50/60 dark:border-emerald-500/60 dark:bg-emerald-900/30'
                          : 'border-[#10231C]/10 bg-[#F8FAF9] dark:border-emerald-800/40 dark:bg-emerald-950/25'
                    }`}
                  >
                    {canSeeResults && (
                      <div
                        className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-500 ${
                          isWinner
                            ? 'bg-amber-200/55 dark:bg-amber-500/25'
                            : isMyChoice
                              ? 'bg-[#059669]/20 dark:bg-emerald-500/25'
                              : 'bg-emerald-100/75 dark:bg-emerald-800/35'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                    )}
                    <div className="relative flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {isWinner && (
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                        )}
                        <span
                          className={`truncate font-semibold ${
                            isWinner
                              ? 'text-amber-900 dark:text-amber-100'
                              : 'text-[#10231C] dark:text-emerald-50'
                          }`}
                        >
                          {opt.text}
                        </span>
                        {isMyChoice && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#065F46] px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            <span>আমার ভোট</span>
                          </span>
                        )}
                      </div>
                      {canSeeResults && (
                        <span className="shrink-0 text-xs font-bold tabular-nums text-[#065F46] dark:text-emerald-200">
                          {toBanglaDigits(pct)}%
                          <span className="ml-1 font-medium text-[#47635A] dark:text-emerald-200/70">
                            ({toBanglaDigits(votes)})
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Secret voted notice when results are hidden until end */}
            {hasVoted && !canSeeResults && (
              <p className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#065F46] dark:bg-emerald-950/50 dark:text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>আপনার ভোট জমা হয়েছে। সময় শেষে ফলাফল দেখা যাবে।</span>
              </p>
            )}

            {/* Submit / Change vote buttons */}
            {showVotingMode && (
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting || selectedIds.length === 0}
                  onClick={() => void handleSubmitVote()}
                  className={`tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                    selectedIds.length === 0
                      ? 'cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-emerald-950/60 dark:text-emerald-200/40'
                      : 'bg-[#059669] text-white shadow-sm hover:bg-[#065F46]'
                  }`}
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>{changingVote ? 'ভোট পরিবর্তন করুন' : 'ভোট দিন'}</span>
                </button>
                {changingVote && (
                  <button
                    type="button"
                    onClick={() => {
                      setChangingVote(false);
                      setSelectedIds([]);
                    }}
                    className="min-h-[44px] rounded-xl border border-[#10231C]/12 px-3 text-xs font-semibold text-[#47635A] dark:border-emerald-800/40 dark:text-emerald-200"
                  >
                    বাতিল
                  </button>
                )}
              </div>
            )}

            {/* Footer: avatars + total votes + actions */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-2.5 dark:border-emerald-800/40">
              <div className="flex min-w-0 items-center gap-2">
                {!isSecret && canSeeResults && publicVotes.length > 0 && (
                  <div className="flex -space-x-1.5">
                    {publicVotes.slice(0, 4).map((v, idx) => {
                      const photo = memberPhotoByUid.get(v.uid);
                      return photo ? (
                        <img
                          key={`${v.uid}-${idx}`}
                          src={photo}
                          alt={v.userName}
                          width={22}
                          height={22}
                          className="h-[22px] w-[22px] rounded-full object-cover ring-2 ring-white dark:ring-[#0D241C]"
                        />
                      ) : (
                        <span
                          key={`${v.uid}-${idx}`}
                          className={`inline-flex h-[22px] w-[22px] items-center justify-center rounded-full text-[9.5px] font-bold ring-2 ring-white dark:ring-[#0D241C] ${AVATAR_TINTS[idx % AVATAR_TINTS.length]}`}
                        >
                          {(v.userName || '?').trim().slice(0, 1)}
                        </span>
                      );
                    })}
                  </div>
                )}
                <span className="text-[11px] font-semibold tabular-nums text-[#47635A] dark:text-emerald-200/80">
                  মোট ভোট: {toBanglaDigits(countsByOption.totalVoters)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {hasVoted && !ended && !isSecret && poll.allowVoteChange && !changingVote && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds(myVotedOptionIds);
                      setChangingVote(true);
                    }}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-[#F4F7F6] px-2 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 dark:border-emerald-700/50 dark:bg-emerald-950/60 dark:text-emerald-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>বদলান</span>
                  </button>
                )}
                {canCloseEarly && onClosePollRequest && (
                  <button
                    type="button"
                    onClick={() => onClosePollRequest(poll)}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
                  >
                    <StopCircle className="h-3 w-3" />
                    <span>বন্ধ করুন</span>
                  </button>
                )}
                <Link
                  to={detailPath}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
                >
                  <span>বিস্তারিত</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
