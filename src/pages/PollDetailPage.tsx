import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  Lock,
  StopCircle,
  Users,
} from 'lucide-react';
import { ReasonConfirmSheet } from '../components/ElectionFormSheets';
import { useElection } from '../context/ElectionContext';
import { formatDateShortBnEn } from '../lib/datetime';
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

  const poll = useMemo(
    () => polls.find((p) => p.id === pollId) || null,
    [pollId, polls],
  );

  const [selectedOptionId, setSelectedOptionId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [secretBallots, setSecretBallots] = useState<PollBallot[]>([]);
  const [publicVotes, setPublicVotes] = useState<PollPublicVote[]>([]);
  const [myPublicVote, setMyPublicVote] = useState<PollPublicVote | null>(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [changingPublicVote, setChangingPublicVote] = useState(false);
  const [closeSheetOpen, setCloseSheetOpen] = useState(false);

  const ended = poll ? isPollEnded(poll) : false;
  const isSecret = poll?.privacy === PollPrivacy.SECRET;
  const votedSecret = poll && isSecret ? hasUserVotedPollSecret(poll.id) : false;
  const votedPublic = Boolean(myPublicVote);
  const hasVoted = isSecret ? votedSecret : votedPublic;

  const canSeeResults = Boolean(
    poll &&
      (ended || (poll.resultVisibility === PollResultVisibility.AFTER_VOTE && hasVoted)),
  );

  useEffect(() => {
    if (!poll || poll.privacy !== PollPrivacy.PUBLIC) {
      setMyPublicVote(null);
      return;
    }
    void fetchMyPollPublicVote(poll.id)
      .then((v) => {
        setMyPublicVote(v);
        if (v) setSelectedOptionId(v.optionId);
      })
      .catch((err) => console.error('My public vote load error:', err));
  }, [fetchMyPollPublicVote, poll]);

  useEffect(() => {
    if (!poll || !canSeeResults) {
      setSecretBallots([]);
      setPublicVotes([]);
      return;
    }
    setResultsLoading(true);
    if (poll.privacy === PollPrivacy.SECRET) {
      void fetchPollBallots(poll.id)
        .then(setSecretBallots)
        .catch((err) => {
          console.error('Poll ballots load error:', err);
          setSecretBallots([]);
        })
        .finally(() => setResultsLoading(false));
    } else {
      void fetchPollPublicVotes(poll.id)
        .then(setPublicVotes)
        .catch((err) => {
          console.error('Public votes load error:', err);
          setPublicVotes([]);
        })
        .finally(() => setResultsLoading(false));
    }
  }, [canSeeResults, fetchPollBallots, fetchPollPublicVotes, poll]);

  const resultStats = useMemo(() => {
    if (!poll) return { rows: [], total: 0, maxVotes: 0 };
    const counts = new Map<string, number>();
    const votersByOption = new Map<string, string[]>();

    if (poll.privacy === PollPrivacy.SECRET) {
      for (const b of secretBallots) {
        counts.set(b.optionId, (counts.get(b.optionId) || 0) + 1);
      }
    } else {
      for (const v of publicVotes) {
        counts.set(v.optionId, (counts.get(v.optionId) || 0) + 1);
        const list = votersByOption.get(v.optionId) || [];
        list.push(v.userName);
        votersByOption.set(v.optionId, list);
      }
    }

    const total = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
    const maxVotes = Math.max(0, ...Array.from(counts.values()));
    const rows = poll.options.map((o) => {
      const votes = counts.get(o.id) || 0;
      const percent = total > 0 ? Math.round((votes / total) * 100) : 0;
      return {
        option: o,
        votes,
        percent,
        isTop: maxVotes > 0 && votes === maxVotes,
        voterNames: votersByOption.get(o.id) || [],
      };
    });

    return { rows, total, maxVotes };
  }, [poll, publicVotes, secretBallots]);

  if (loading) {
    return (
      <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
        তথ্য লোড হচ্ছে...
      </div>
    );
  }

  if (!poll) {
    return (
      <div className="list-card rounded-[22px] p-8 text-center space-y-3">
        <p className="text-base font-bold text-[#10231C]">মতামত ভোটটি পাওয়া যায়নি</p>
        <Link
          to="/elections?tab=polls"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-violet-600 px-5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>তালিকায় ফিরুন</span>
        </Link>
      </div>
    );
  }

  const secretTurnout = isSecret ? getPollTurnoutSecret(poll.id) : 0;
  const showVoteForm =
    !ended && (!hasVoted || (!isSecret && poll.allowVoteChange && changingPublicVote));

  const handleSubmitVote = async () => {
    if (!selectedOptionId || submitting) return;
    setSubmitting(true);
    try {
      if (isSecret) {
        await submitSecretPollVote(poll, selectedOptionId);
        onToast('success', 'আপনার গোপন মতামত জমা হয়েছে।');
      } else {
        const isUpdate = Boolean(myPublicVote);
        await submitPublicPollVote(poll, selectedOptionId, isUpdate);
        const fresh = await fetchMyPollPublicVote(poll.id);
        setMyPublicVote(fresh);
        setChangingPublicVote(false);
        if (canSeeResults || poll.resultVisibility === PollResultVisibility.AFTER_VOTE) {
          const allPub = await fetchPollPublicVotes(poll.id);
          setPublicVotes(allPub);
        }
        onToast('success', isUpdate ? 'আপনার মতামত পরিবর্তন হয়েছে।' : 'আপনার মতামত জমা হয়েছে।');
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ভোট জমা দেওয়া যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Link
        to="/elections?tab=polls"
        className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-white/85 px-4 text-sm font-bold text-[#10231C] shadow-sm"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>সব মতামত ভোট</span>
      </Link>

      <section className="glass-surface overflow-hidden rounded-[24px]">
        <div className="bg-gradient-to-br from-violet-700 via-violet-600 to-indigo-600 p-5 text-white">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
              {isSecret ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  গোপন ভোট
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  প্রকাশ্য ভোট
                </>
              )}
            </span>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
              {poll.audience === PollAudience.COMMITTEE ? 'শুধু কমিটি' : 'সব সদস্য'}
            </span>
            {ended && (
              <span className="rounded-full bg-slate-900/50 px-2.5 py-0.5 text-xs font-bold">
                শেষ হয়েছে
              </span>
            )}
          </div>
          <h1 className="mt-2.5 break-words text-xl font-bold leading-snug sm:text-2xl">
            {poll.question}
          </h1>
          <p className="mt-2 text-xs text-violet-100 tabular-nums">
            শেষ তারিখ: {formatDateShortBnEn(poll.endDate)}
            {isSecret ? ` · মোট ভোট: ${secretTurnout} জন` : ''}
          </p>
        </div>

        {/* Privacy warning BEFORE voting */}
        {showVoteForm && (
          <div
            className={`px-4 py-3 text-xs font-medium border-b ${
              isSecret
                ? 'bg-violet-50 text-violet-900 border-violet-100'
                : 'bg-amber-50 text-amber-950 border-amber-200'
            }`}
          >
            {isSecret
              ? 'গোপন ভোট: আপনার পরিচয় ও পছন্দ আলাদা রাখা হয়। জমা দেওয়ার পর তা বদলানো বা দেখা যাবে না।'
              : 'সতর্কতা — প্রকাশ্য ভোট: ফলাফল দেখার সময় কে কোন বিকল্পে ভোট দিয়েছেন তা নামসহ সবার কাছে দৃশ্যমান থাকবে।'}
          </div>
        )}
      </section>

      {poll.closedReason && ended && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          বন্ধের কারণ: {poll.closedReason}
        </div>
      )}

      {/* Voting Form */}
      {showVoteForm && (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {poll.options.map((opt) => {
              const selected = selectedOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOptionId(opt.id)}
                  className={`tap-scale flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[20px] border-2 bg-white px-4 py-3.5 text-left shadow-sm transition-all ${
                    selected
                      ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-400/50'
                      : 'border-transparent hover:border-violet-200'
                  }`}
                >
                  <span className="break-words text-base font-bold text-[#10231C]">
                    {opt.text}
                  </span>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                      selected
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {selected && <Check className="h-4 w-4" />}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!selectedOptionId || submitting}
            onClick={() => void handleSubmitVote()}
            className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 text-base font-bold text-white shadow-md shadow-violet-600/25 disabled:opacity-45"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>
              {submitting
                ? 'জমা হচ্ছে...'
                : changingPublicVote
                  ? 'পরিবর্তিত মতামত জমা দিন'
                  : 'মতামত জমা দিন'}
            </span>
          </button>
        </div>
      )}

      {/* Voted confirmation */}
      {hasVoted && !showVoteForm && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>আপনার মতামত গৃহীত হয়েছে</span>
          </div>
          {!ended && !isSecret && poll.allowVoteChange && (
            <button
              type="button"
              onClick={() => setChangingPublicVote(true)}
              className="tap-scale shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-bold text-emerald-800 border border-emerald-200"
            >
              বদলান
            </button>
          )}
        </div>
      )}

      {/* Results Area */}
      {canSeeResults ? (
        <section className="list-card rounded-[22px] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#10231C]">ফলাফল</h2>
            <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[#47635A]">
              <Users className="h-3.5 w-3.5" />
              মোট ভোট: {resultStats.total} জন
            </span>
          </div>

          {resultsLoading ? (
            <p className="py-4 text-center text-sm text-[#47635A]">ফলাফল লোড হচ্ছে...</p>
          ) : (
            <div className="space-y-3.5">
              {resultStats.rows.map((r) => (
                <div key={r.option.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="break-words text-sm font-bold text-[#10231C]">
                      {r.option.text}
                    </span>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-[#10231C]">
                      {r.votes} ({r.percent}%)
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all ${
                        r.isTop ? 'bg-emerald-600' : 'bg-slate-400'
                      }`}
                      style={{ width: `${r.percent}%` }}
                    />
                  </div>
                  {!isSecret && r.voterNames.length > 0 && (
                    <p className="text-xs text-[#47635A]">
                      ভোটদাতা: {r.voterNames.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="list-card rounded-[22px] p-4 text-center text-sm text-[#47635A]">
          {poll.resultVisibility === PollResultVisibility.AFTER_END
            ? 'এই ভোটের ফলাফল শেষ হওয়ার পর দেখা যাবে।'
            : 'মতামত দেওয়ার পরপরই ফলাফল দেখতে পারবেন।'}
        </div>
      )}

      {poll.linkedNoticeId && (
        <Link
          to={`/notices/${poll.linkedNoticeId}`}
          className="list-card tap-scale block rounded-[20px] px-4 py-3 text-sm font-bold text-violet-700"
        >
          যুক্ত নোটিশটি দেখুন →
        </Link>
      )}

      {isManager && !ended && (
        <button
          type="button"
          onClick={() => setCloseSheetOpen(true)}
          className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700"
        >
          <StopCircle className="h-4 w-4" />
          <span>ভোট বন্ধ করুন</span>
        </button>
      )}

      <ReasonConfirmSheet
        open={closeSheetOpen}
        onClose={() => setCloseSheetOpen(false)}
        title="মতামত ভোট বন্ধ করুন"
        subtitle="বন্ধ করার পর ফলাফল স্থায়ীভাবে পঠনযোগ্য থাকবে।"
        placeholder="যেমন: প্রয়োজনীয় মতামত পাওয়া গেছে"
        confirmLabel="বন্ধ নিশ্চিত করুন"
        required={false}
        onConfirm={async (reason) => {
          await closePoll(poll, reason);
          onToast('success', 'মতামত ভোট বন্ধ করা হয়েছে।');
        }}
      />
    </div>
  );
}
