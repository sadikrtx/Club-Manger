import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  Lock,
  StopCircle,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { ReasonConfirmSheet } from '../components/ElectionFormSheets';
import {
  PollCountdownBadge,
  PollShareActions,
  PollStatusBadge,
  PollVoterAvatarsRow,
  PollVotersSheet,
  encodePollOptionIds,
  isPollMultiSelect,
  parsePollOptionIds,
  type PollVoterAvatarEntry,
} from '../components/elections/PollVisuals';
import { SkeletonCards } from '../components/SkeletonCards';
import { useElection } from '../context/ElectionContext';
import { useMembers } from '../context/MembersContext';
import { formatDateShortBnEn, formatTimestampBnEn } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';
import {
  PollAudience,
  PollPrivacy,
  PollResultVisibility,
  isPollEnded,
  type PollBallot,
  type PollPublicVote,
} from '../types/election';

export function PollDetailPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { pollId = '' } = useParams();
  const {
    polls,
    loading,
    isManager,
    hasUserVotedPollSecret,
    getPollTurnoutSecret,
    fetchPollBallots,
    fetchPollPublicVotes,
    fetchMyPollPublicVote,
    submitSecretPollVote,
    submitPublicPollVote,
    closePoll,
  } = useElection();
  const { members, photoMap } = useMembers();

  const poll = useMemo(
    () => polls.find((p) => p.id === pollId) || null,
    [pollId, polls],
  );

  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [secretBallots, setSecretBallots] = useState<PollBallot[]>([]);
  const [publicVotes, setPublicVotes] = useState<PollPublicVote[]>([]);
  const [myPublicVote, setMyPublicVote] = useState<PollPublicVote | null>(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [changingPublicVote, setChangingPublicVote] = useState(false);
  const [closeSheetOpen, setCloseSheetOpen] = useState(false);
  const [votersSheetOpen, setVotersSheetOpen] = useState(false);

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

  const memberPhotoByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      const photo = photoMap[m.id] || '';
      if (photo) {
        map.set(`uid-${m.id}`, photo);
      }
    }
    return map;
  }, [members, photoMap]);

  const memberPhotoByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      const photo = photoMap[m.id] || '';
      if (photo && m.name) {
        map.set(m.name.trim(), photo);
      }
    }
    return map;
  }, [members, photoMap]);

  useEffect(() => {
    setSelectedOptionIds([]);
    setChangingPublicVote(false);
  }, [pollId]);

  useEffect(() => {
    if (!poll || poll.privacy !== PollPrivacy.PUBLIC) {
      setMyPublicVote(null);
      return;
    }
    let alive = true;
    void fetchMyPollPublicVote(poll.id)
      .then((v) => {
        if (!alive) return;
        setMyPublicVote(v);
        if (v) setSelectedOptionIds(parsePollOptionIds(v.optionId));
      })
      .catch((err) => console.error('My public vote load error:', err));
    return () => {
      alive = false;
    };
  }, [fetchMyPollPublicVote, poll]);

  useEffect(() => {
    if (!poll || !canSeeResults) {
      setSecretBallots([]);
      setPublicVotes([]);
      return;
    }
    let alive = true;
    setResultsLoading(true);
    if (poll.privacy === PollPrivacy.SECRET) {
      void fetchPollBallots(poll.id)
        .then((list) => {
          if (alive) setSecretBallots(list);
        })
        .catch((err) => {
          console.error('Poll ballots load error:', err);
          if (alive) setSecretBallots([]);
        })
        .finally(() => {
          if (alive) setResultsLoading(false);
        });
    } else {
      void fetchPollPublicVotes(poll.id)
        .then((list) => {
          if (alive) setPublicVotes(list);
        })
        .catch((err) => {
          console.error('Public votes load error:', err);
          if (alive) setPublicVotes([]);
        })
        .finally(() => {
          if (alive) setResultsLoading(false);
        });
    }
    return () => {
      alive = false;
    };
  }, [canSeeResults, fetchPollBallots, fetchPollPublicVotes, poll]);

  const myChosenIds = useMemo(() => {
    if (!isSecret && myPublicVote) {
      return new Set(parsePollOptionIds(myPublicVote.optionId));
    }
    return new Set<string>();
  }, [isSecret, myPublicVote]);

  const resultStats = useMemo(() => {
    if (!poll) {
      return {
        rows: [],
        totalVoters: 0,
        totalSelections: 0,
        maxVotes: 0,
        voters: [] as PollVoterAvatarEntry[],
      };
    }
    const counts = new Map<string, number>();
    const optionTextById = new Map(poll.options.map((o) => [o.id, o.text]));
    const voters: PollVoterAvatarEntry[] = [];
    let totalVoters = 0;

    if (poll.privacy === PollPrivacy.SECRET) {
      totalVoters = secretBallots.length;
      for (const b of secretBallots) {
        for (const oid of parsePollOptionIds(b.optionId)) {
          counts.set(oid, (counts.get(oid) || 0) + 1);
        }
      }
    } else {
      totalVoters = publicVotes.length;
      for (const v of publicVotes) {
        const ids = parsePollOptionIds(v.optionId);
        for (const oid of ids) {
          counts.set(oid, (counts.get(oid) || 0) + 1);
        }
        const photoUrl =
          memberPhotoByUid.get(v.uid) || memberPhotoByName.get(v.userName.trim()) || null;
        voters.push({
          uid: v.uid,
          name: v.userName,
          photoUrl,
          optionId: v.optionId,
          optionText: ids
            .map((id) => optionTextById.get(id) || '')
            .filter(Boolean)
            .join(', '),
        });
      }
    }

    const totalSelections = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
    const maxVotes = Math.max(0, ...Array.from(counts.values()));
    const rows = poll.options.map((o) => {
      const votes = counts.get(o.id) || 0;
      const denom = allowMultiple ? Math.max(totalVoters, totalSelections) : totalSelections;
      const percent = denom > 0 ? Math.round((votes / denom) * 100) : 0;
      return {
        option: o,
        optionId: o.id,
        optionText: o.text,
        votes,
        percent,
        isTop: maxVotes > 0 && votes === maxVotes,
        isMine: myChosenIds.has(o.id),
      };
    });

    return { rows, totalVoters, totalSelections, maxVotes, voters };
  }, [
    allowMultiple,
    memberPhotoByName,
    memberPhotoByUid,
    myChosenIds,
    poll,
    publicVotes,
    secretBallots,
  ]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl">
        <SkeletonCards count={4} />
      </div>
    );
  }

  if (!poll) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="list-card space-y-3 rounded-[22px] p-8 text-center">
          <p className="text-base font-bold text-[#10231C] dark:text-emerald-50">
            মতামত জরিপটি পাওয়া যায়নি
          </p>
          <Link
            to="/elections?tab=polls"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#065F46] px-5 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>তালিকায় ফিরুন</span>
          </Link>
        </div>
      </div>
    );
  }

  const secretTurnout = isSecret ? getPollTurnoutSecret(poll.id) : 0;
  const showVoteForm =
    !ended && (!hasVoted || (!isSecret && poll.allowVoteChange && changingPublicVote));
  const winnerRow =
    ended && resultStats.maxVotes > 0
      ? resultStats.rows.find((r) => r.votes === resultStats.maxVotes) || null
      : null;
  const createdLabel = poll.createdAt ? formatTimestampBnEn(poll.createdAt) : '';
  const encodedSelection = encodePollOptionIds(selectedOptionIds);
  const canSubmit = Boolean(encodedSelection) && !submitting;

  const toggleOption = (optionId: string) => {
    if (allowMultiple) {
      setSelectedOptionIds((prev) =>
        prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
      );
    } else {
      setSelectedOptionIds([optionId]);
    }
  };

  const handleSubmitVote = async () => {
    if (!encodedSelection || submitting) return;
    setSubmitting(true);
    try {
      if (isSecret) {
        await submitSecretPollVote(poll, encodedSelection);
        onToast('success', 'আপনার গোপন ভোট জমা হয়েছে।');
      } else {
        const isUpdate = Boolean(myPublicVote);
        await submitPublicPollVote(poll, encodedSelection, isUpdate);
        const fresh = await fetchMyPollPublicVote(poll.id);
        setMyPublicVote(fresh);
        setChangingPublicVote(false);
        if (canSeeResults || poll.resultVisibility === PollResultVisibility.AFTER_VOTE) {
          const allPub = await fetchPollPublicVotes(poll.id);
          setPublicVotes(allPub);
        }
        onToast(
          'success',
          isUpdate ? 'আপনার মতামত পরিবর্তন হয়েছে।' : 'আপনার ভোট জমা হয়েছে।',
        );
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ভোট জমা দেওয়া যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-24 sm:pb-10">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/elections?tab=polls"
          className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/10 bg-white px-3.5 text-sm font-bold text-[#10231C] hover:border-[#059669]/40 dark:border-emerald-800/40 dark:bg-[#0F2920] dark:text-emerald-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>সব মতামত জরিপ</span>
        </Link>
        <PollCountdownBadge poll={poll} />
      </div>

      {/* Question Header Card */}
      <section className="list-card overflow-hidden rounded-[22px]">
        <div
          className={`h-1.5 w-full ${
            ended
              ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500'
              : 'bg-gradient-to-r from-[#065F46] via-[#059669] to-teal-500'
          }`}
        />
        <div className="space-y-3 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <PollStatusBadge ended={ended} />
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#47635A] dark:text-emerald-200/80">
              {isSecret ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-[#065F46] dark:text-emerald-400" />
                  <span>গোপন ভোট</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>প্রকাশ্য ভোট</span>
                </>
              )}
            </span>
            <span className="text-xs font-semibold text-[#47635A] dark:text-emerald-200/75">
              · {poll.audience === PollAudience.COMMITTEE ? 'শুধু কমিটি' : 'সব সদস্য'}
            </span>
            {allowMultiple && (
              <span className="text-xs font-bold text-[#065F46] dark:text-emerald-300">
                · একাধিক পছন্দ
              </span>
            )}
          </div>

          <h1 className="break-words text-xl font-bold leading-snug text-[#10231C] sm:text-2xl dark:text-emerald-50">
            {poll.question}
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#10231C]/8 pt-3 text-xs text-[#47635A] dark:border-emerald-800/40 dark:text-emerald-200/75">
            {poll.createdByName && (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <User className="h-3.5 w-3.5 text-[#065F46] dark:text-emerald-400" />
                <span>তৈরি করেছেন: {poll.createdByName}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <CalendarDays className="h-3.5 w-3.5 text-[#065F46] dark:text-emerald-400" />
              <span>শেষ: {formatDateShortBnEn(poll.endDate)}</span>
            </span>
            {createdLabel && (
              <span className="tabular-nums opacity-85">প্রকাশ: {createdLabel}</span>
            )}
            {isSecret && (
              <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                <Users className="h-3.5 w-3.5" />
                <span>{toBanglaDigits(secretTurnout)} জন ভোট দিয়েছেন</span>
              </span>
            )}
          </div>

          {showVoteForm && (
            <p
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                isSecret
                  ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/55 dark:text-emerald-200'
                  : 'bg-amber-50 text-amber-900 dark:bg-amber-950/45 dark:text-amber-200'
              }`}
            >
              {isSecret
                ? 'আপনার পরিচয় সম্পূর্ণ গোপন রাখা হবে। জমা দেওয়ার পর পরিবর্তন করা যাবে না।'
                : 'প্রকাশ্য জরিপ — ফলাফল দেখার সময় কে কোন বিকল্প বেছে নিয়েছেন তা দেখা যাবে।'}
            </p>
          )}
        </div>
      </section>

      {poll.closedReason && ended && (
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs font-medium text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/35 dark:text-amber-200">
          ফলাফল নোট: {poll.closedReason}
        </div>
      )}

      {/* Voting Form — Left radio/checkbox beside option text */}
      {showVoteForm && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
              {allowMultiple ? 'পছন্দের বিকল্পগুলো বেছে নিন' : 'একটি বিকল্প বেছে নিন'}
            </h2>
            <span className="text-xs font-semibold tabular-nums text-[#47635A] dark:text-emerald-200/75">
              মোট {toBanglaDigits(poll.options.length)}টি
            </span>
          </div>

          <div
            role={allowMultiple ? 'group' : 'radiogroup'}
            aria-label={poll.question}
            className="space-y-2.5"
          >
            {poll.options.map((opt, idx) => {
              const selected = selectedOptionIds.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  role={allowMultiple ? 'checkbox' : 'radio'}
                  aria-checked={selected}
                  onClick={() => toggleOption(opt.id)}
                  className={`tap-scale flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left transition-all ${
                    selected
                      ? 'border-[#059669] bg-emerald-50/90 shadow-xs ring-2 ring-[#059669]/20 dark:border-emerald-400 dark:bg-emerald-950/65'
                      : 'border-[#10231C]/10 bg-white hover:border-[#059669]/40 dark:border-emerald-800/40 dark:bg-[#0F2920] dark:hover:border-emerald-600/60'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center border-2 transition-colors ${
                      allowMultiple ? 'rounded-md' : 'rounded-full'
                    } ${
                      selected
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : 'border-slate-300 bg-white dark:border-emerald-700 dark:bg-emerald-950/50'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>

                  <div className="min-w-0 flex-1">
                    <span
                      className={`block break-words text-[15px] font-bold leading-snug sm:text-base ${
                        selected
                          ? 'text-[#065F46] dark:text-emerald-100'
                          : 'text-[#10231C] dark:text-emerald-50'
                      }`}
                    >
                      {opt.text}
                    </span>
                  </div>

                  <span className="shrink-0 text-xs font-semibold tabular-nums text-[#47635A]/60 dark:text-emerald-200/45">
                    {toBanglaDigits(idx + 1)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Sticky bottom vote CTA on mobile, clean inline below on desktop */}
          <div className="sticky bottom-3 z-20 rounded-2xl bg-[#F4F7F6]/90 p-1.5 backdrop-blur-sm sm:static sm:bg-transparent sm:p-0 sm:backdrop-blur-none dark:bg-[#081A14]/90 dark:sm:bg-transparent">
            <div className="flex items-center gap-2">
              {changingPublicVote && (
                <button
                  type="button"
                  onClick={() => {
                    setChangingPublicVote(false);
                    setSelectedOptionIds(
                      myPublicVote ? parsePollOptionIds(myPublicVote.optionId) : [],
                    );
                  }}
                  className="tap-scale flex min-h-[50px] shrink-0 items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-bold text-[#47635A] dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-200"
                >
                  বাতিল
                </button>
              )}
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void handleSubmitVote()}
                className={`tap-scale flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-base font-bold transition-all ${
                  canSubmit
                    ? 'bg-[#065F46] text-white shadow-lg shadow-emerald-900/20 hover:bg-[#047857]'
                    : 'cursor-not-allowed bg-slate-200 text-slate-500 shadow-none dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>
                  {submitting
                    ? 'জমা হচ্ছে...'
                    : changingPublicVote
                      ? 'ভোট পরিবর্তন করুন'
                      : 'ভোট দিন'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voted Confirmation */}
      {hasVoted && !showVoteForm && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3.5 dark:border-emerald-700/60 dark:bg-emerald-950/60">
          <div className="flex items-center gap-2.5 text-sm font-bold text-[#065F46] dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#059669] dark:text-emerald-400" />
            <span>আমার ভোট দেওয়া হয়েছে</span>
          </div>
          {!ended && !isSecret && poll.allowVoteChange && (
            <button
              type="button"
              onClick={() => setChangingPublicVote(true)}
              className="tap-scale shrink-0 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-emerald-700 dark:bg-[#0F2920] dark:text-emerald-200"
            >
              ভোট বদলান
            </button>
          )}
        </div>
      )}

      {/* Results Section */}
      {canSeeResults ? (
        <section className="list-card space-y-5 rounded-[22px] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#10231C] dark:text-emerald-50">
              {ended ? 'চূড়ান্ত ফলাফল' : 'বর্তমান ফলাফল'}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#47635A] dark:text-emerald-200/80">
              <Users className="h-3.5 w-3.5 text-[#065F46] dark:text-emerald-400" />
              <span>মোট {toBanglaDigits(resultStats.totalVoters)} জন ভোট দিয়েছেন</span>
            </span>
          </div>

          {resultsLoading ? (
            <p className="py-6 text-center text-sm text-[#47635A] dark:text-emerald-200/75">
              ফলাফল লোড হচ্ছে...
            </p>
          ) : (
            <>
              {/* Gold Winner Card for Ended Polls */}
              {ended && winnerRow && (
                <div className="flex items-start gap-3 rounded-2xl border border-amber-300/90 bg-gradient-to-br from-amber-50 to-amber-100/60 p-4 dark:border-amber-600/60 dark:from-amber-950/55 dark:to-amber-900/35">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                    <Trophy className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                      বিজয়ী বিকল্প
                    </p>
                    <p className="mt-0.5 break-words text-base font-bold text-[#10231C] dark:text-amber-50">
                      {winnerRow.optionText}
                    </p>
                    <p className="mt-1 text-xs font-bold tabular-nums text-amber-800 dark:text-amber-300">
                      {toBanglaDigits(winnerRow.votes)} ভোট · {toBanglaDigits(winnerRow.percent)}%
                    </p>
                  </div>
                </div>
              )}

              {/* Animated Result Bars */}
              <div className="space-y-3.5">
                {resultStats.rows.map((r) => {
                  const isGoldWinner = ended && r.isTop;
                  const barClass = isGoldWinner
                    ? 'bg-gradient-to-r from-amber-500 to-amber-400'
                    : r.isTop || r.isMine
                      ? 'bg-[#059669]'
                      : 'bg-slate-400/80 dark:bg-emerald-700/70';

                  return (
                    <div
                      key={r.optionId}
                      className={`space-y-2 rounded-2xl border p-3.5 ${
                        isGoldWinner
                          ? 'border-amber-300 bg-amber-50/45 dark:border-amber-700/60 dark:bg-amber-950/25'
                          : r.isMine
                            ? 'border-[#059669]/45 bg-emerald-50/45 dark:border-emerald-600/60 dark:bg-emerald-950/35'
                            : 'border-[#10231C]/8 bg-[#F4F7F6]/45 dark:border-emerald-800/35 dark:bg-emerald-950/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="break-words text-sm font-bold text-[#10231C] dark:text-emerald-50">
                            {r.optionText}
                          </p>
                          {(isGoldWinner || r.isMine) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isGoldWinner && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                                  <Trophy className="h-3 w-3" />
                                  <span>বিজয়ী</span>
                                </span>
                              )}
                              {r.isMine && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#065F46] dark:bg-emerald-900/70 dark:text-emerald-200">
                                  <Check className="h-3 w-3" strokeWidth={3} />
                                  <span>আমার ভোট</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <p
                            className={`text-sm font-bold ${
                              isGoldWinner
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-[#10231C] dark:text-emerald-50'
                            }`}
                          >
                            {toBanglaDigits(r.percent)}%
                          </p>
                          <p className="text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/75">
                            {toBanglaDigits(r.votes)} ভোট
                          </p>
                        </div>
                      </div>

                      <div className="h-3 overflow-hidden rounded-full bg-slate-200/90 dark:bg-emerald-950">
                        <div
                          className={`chart-bar-grow-x h-full rounded-full transition-all duration-500 ${barClass}`}
                          style={{ width: `${Math.max(r.votes > 0 ? 4 : 0, r.percent)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Compact Visual Column Chart for Ended Polls */}
              {ended && resultStats.totalVoters > 0 && (
                <div className="border-t border-[#10231C]/8 pt-4 dark:border-emerald-800/40">
                  <p className="mb-3 text-xs font-bold text-[#47635A] dark:text-emerald-200/80">
                    তুলনামূলক চিত্র
                  </p>
                  <div
                    className="grid items-end gap-2.5"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, resultStats.rows.length)}, minmax(0, 1fr))`,
                    }}
                  >
                    {resultStats.rows.map((r, idx) => {
                      const heightPct =
                        resultStats.maxVotes > 0
                          ? Math.max(8, Math.round((r.votes / resultStats.maxVotes) * 100))
                          : 8;
                      return (
                        <div key={r.optionId} className="flex flex-col items-center gap-1.5">
                          <span className="text-xs font-bold tabular-nums text-[#10231C] dark:text-emerald-50">
                            {toBanglaDigits(r.votes)}
                          </span>
                          <div className="flex h-24 w-full items-end justify-center rounded-xl bg-[#F4F7F6] px-2 pt-2 dark:bg-emerald-950/50">
                            <div
                              className={`w-full max-w-[44px] rounded-t-lg transition-all duration-500 ${
                                r.isTop ? 'bg-amber-500' : 'bg-[#059669]/65'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="line-clamp-2 text-center text-[11px] font-semibold leading-tight text-[#47635A] dark:text-emerald-200/80">
                            {toBanglaDigits(idx + 1)}. {r.optionText}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Voter Avatars Row (Public Polls) */}
              {!isSecret && resultStats.voters.length > 0 && (
                <PollVoterAvatarsRow
                  voters={resultStats.voters}
                  onOpenSheet={() => setVotersSheetOpen(true)}
                />
              )}
            </>
          )}
        </section>
      ) : (
        <div className="list-card rounded-2xl px-4 py-4 text-center text-sm font-medium text-[#47635A] dark:text-emerald-200/80">
          {poll.resultVisibility === PollResultVisibility.AFTER_END
            ? 'এই জরিপের ফলাফল শেষ হওয়ার পর দেখা যাবে।'
            : 'ভোট দেওয়ার পরপরই ফলাফল ও ভোটদাতাদের তালিকা দেখা যাবে।'}
        </div>
      )}

      {/* Share Actions */}
      <PollShareActions
        poll={poll}
        totalVotes={canSeeResults ? resultStats.totalVoters : isSecret ? secretTurnout : undefined}
        onToast={onToast}
      />

      {/* Linked Notice */}
      {poll.linkedNoticeId && (
        <Link
          to={`/notices/${poll.linkedNoticeId}`}
          className="list-card tap-scale flex min-h-[48px] items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm font-bold text-[#065F46] hover:border-[#059669]/40 dark:text-emerald-300"
        >
          <span className="inline-flex items-center gap-2">
            <FileText className="h-4 w-4 shrink-0" />
            <span>যুক্ত নোটিশটি দেখুন</span>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      )}

      {/* Subtle Separated Admin Control */}
      {isManager && !ended && (
        <div className="flex items-center justify-end border-t border-[#10231C]/10 pt-3 dark:border-emerald-800/40">
          <button
            type="button"
            onClick={() => setCloseSheetOpen(true)}
            className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/75 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <StopCircle className="h-4 w-4" />
            <span>ভোট বন্ধ করুন</span>
          </button>
        </div>
      )}

      <PollVotersSheet
        open={votersSheetOpen}
        onClose={() => setVotersSheetOpen(false)}
        question={poll.question}
        rows={resultStats.rows}
        voters={resultStats.voters}
      />

      <ReasonConfirmSheet
        open={closeSheetOpen}
        onClose={() => setCloseSheetOpen(false)}
        title="মতামত জরিপ বন্ধ করুন"
        subtitle="বন্ধ করার পর ফলাফল স্থায়ীভাবে পঠনযোগ্য থাকবে।"
        placeholder="যেমন: প্রয়োজনীয় মতামত পাওয়া গেছে"
        confirmLabel="বন্ধ নিশ্চিত করুন"
        required={false}
        onConfirm={async (reason) => {
          await closePoll(poll, reason);
          onToast('success', 'মতামত জরিপ বন্ধ করা হয়েছে।');
        }}
      />
    </div>
  );
}
