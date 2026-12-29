import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Eye,
  History,
  Lightbulb,
  Lock,
  MessageSquarePlus,
  Plus,
  Trophy,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import {
  ElectionFormSheet,
  PollFormSheet,
  PollSuggestionSheet,
  ReasonConfirmSheet,
} from '../components/ElectionFormSheets';
import {
  ElectionStatusBadge,
  TurnoutProgressRing,
} from '../components/elections/ElectionVisuals';
import {
  PollCountdownBadge,
  PollStatusBadge,
  parsePollOptionIds,
} from '../components/elections/PollVisuals';
import { SkeletonCards } from '../components/SkeletonCards';
import { useElection } from '../context/ElectionContext';
import { formatDateShortBnEn, formatMeetingDateTimeBnEn } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';
import {
  CandidateStatus,
  ElectionStatus,
  PollAudience,
  PollPrivacy,
  PollResultVisibility,
  PollSuggestionStatus,
  getEffectiveElectionStatus,
  isPollEnded,
  type PollSuggestionRecord,
} from '../types/election';

type TabKey = 'elections' | 'polls' | 'history' | 'suggestions';

export function ElectionsPollsPage({
  onToast,
  defaultTab = 'elections',
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
  defaultTab?: TabKey;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab') as TabKey | null;
  const activeTab: TabKey =
    paramTab === 'elections' ||
    paramTab === 'polls' ||
    paramTab === 'history' ||
    paramTab === 'suggestions'
      ? paramTab
      : defaultTab;

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab }, { replace: true });
  };

  const {
    elections,
    committeeHistory,
    polls,
    pollSuggestions,
    loading,
    isManager,
    getElectionCandidates,
    getElectionTurnout,
    hasUserVotedElection,
    getPollTurnoutSecret,
    hasUserVotedPollSecret,
    fetchPollBallots,
    fetchPollPublicVotes,
    fetchMyPollPublicVote,
    createElection,
    createPoll,
    submitPollSuggestion,
    dismissPollSuggestion,
  } = useElection();

  const [electionSheetOpen, setElectionSheetOpen] = useState(false);
  const [pollSheetOpen, setPollSheetOpen] = useState(false);
  const [suggestionSheetOpen, setSuggestionSheetOpen] = useState(false);
  const [pollFilter, setPollFilter] = useState<'open' | 'closed'>('open');
  const [convertingSuggestion, setConvertingSuggestion] =
    useState<PollSuggestionRecord | null>(null);
  const [dismissingSuggestion, setDismissingSuggestion] =
    useState<PollSuggestionRecord | null>(null);
  const [pollSummaryMap, setPollSummaryMap] = useState<
    Record<
      string,
      {
        voted: boolean;
        totalVotes: number | null;
        leadText: string;
        leadPercent: number;
        leadVotes: number;
      }
    >
  >({});

  const openPollsList = useMemo(
    () => polls.filter((p) => !isPollEnded(p)),
    [polls],
  );
  const closedPollsList = useMemo(
    () => polls.filter((p) => isPollEnded(p)),
    [polls],
  );
  const visiblePolls = pollFilter === 'open' ? openPollsList : closedPollsList;

  useEffect(() => {
    if (activeTab !== 'polls' || polls.length === 0) return;
    let cancelled = false;
    const loadSummaries = async () => {
      const entries = await Promise.all(
        polls.map(async (poll) => {
          const ended = isPollEnded(poll);
          const isSecret = poll.privacy === PollPrivacy.SECRET;
          let voted = isSecret ? hasUserVotedPollSecret(poll.id) : false;
          let totalVotes: number | null = isSecret ? getPollTurnoutSecret(poll.id) : null;
          let leadText = '';
          let leadPercent = 0;
          let leadVotes = 0;

          if (!isSecret) {
            try {
              const myVote = await fetchMyPollPublicVote(poll.id);
              voted = Boolean(myVote);
            } catch {
              voted = false;
            }
          }

          const canReadResults =
            ended || (poll.resultVisibility === PollResultVisibility.AFTER_VOTE && voted);

          if (canReadResults) {
            try {
              const counts = new Map<string, number>();
              if (isSecret) {
                const ballots = await fetchPollBallots(poll.id);
                for (const b of ballots) {
                  for (const oid of parsePollOptionIds(b.optionId)) {
                    counts.set(oid, (counts.get(oid) || 0) + 1);
                  }
                }
                totalVotes = ballots.length;
              } else {
                const votes = await fetchPollPublicVotes(poll.id);
                for (const v of votes) {
                  for (const oid of parsePollOptionIds(v.optionId)) {
                    counts.set(oid, (counts.get(oid) || 0) + 1);
                  }
                }
                totalVotes = votes.length;
              }
              const sumCounts = Array.from(counts.values()).reduce((s, n) => s + n, 0);
              for (const opt of poll.options) {
                const c = counts.get(opt.id) || 0;
                if (c > leadVotes) {
                  leadVotes = c;
                  leadText = opt.text;
                  leadPercent = sumCounts > 0 ? Math.round((c / sumCounts) * 100) : 0;
                }
              }
            } catch {
              // Keep privacy-safe summary when rules block reading before vote
            }
          }

          return [
            poll.id,
            { voted, totalVotes, leadText, leadPercent, leadVotes },
          ] as const;
        }),
      );
      if (!cancelled) {
        setPollSummaryMap(Object.fromEntries(entries));
      }
    };
    void loadSummaries();
    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    fetchMyPollPublicVote,
    fetchPollBallots,
    fetchPollPublicVotes,
    getPollTurnoutSecret,
    hasUserVotedPollSecret,
    polls,
  ]);

  const pendingSuggestionsCount = useMemo(
    () =>
      pollSuggestions.filter((s) => s.status === PollSuggestionStatus.PENDING)
        .length,
    [pollSuggestions],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav
          aria-label="নির্বাচন ও ভোট"
          className="grid flex-1 grid-cols-4 gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1"
        >
          {(
            [
              { key: 'elections', label: 'নির্বাচন', icon: Vote },
              { key: 'polls', label: 'মতামত', icon: BarChart3 },
              { key: 'history', label: 'ইতিহাস', icon: History },
              {
                key: 'suggestions',
                label: 'প্রস্তাব',
                icon: Lightbulb,
                badge: isManager ? pendingSuggestionsCount : 0,
              },
            ] as Array<{
              key: TabKey;
              label: string;
              icon: typeof Vote;
              badge?: number;
            }>
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`relative flex min-h-[38px] min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-center transition-colors ${
                  active
                    ? 'bg-white text-[#065F46] shadow-xs'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate text-[12px] font-bold leading-tight">
                  {t.label}
                </span>
                {t.badge && t.badge > 0 ? (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#065F46] px-1 text-[9px] font-bold tabular-nums text-white">
                    {toBanglaDigits(t.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {activeTab === 'elections' && isManager && (
          <button
            type="button"
            onClick={() => setElectionSheetOpen(true)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#065F46] px-3.5 text-[13px] font-bold text-white transition-colors hover:bg-[#047857]"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন নির্বাচন</span>
          </button>
        )}
      </div>

      {loading ? <SkeletonCards count={4} /> : null}

      {/* TAB: ELECTIONS */}
      {!loading && activeTab === 'elections' && (
        <div className="space-y-3">
          {elections.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-4 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
                  <Vote className="h-5 w-5" />
                </span>
                <p className="text-sm font-bold text-[#10231C]">এখনো কোনো নির্বাচন তৈরি হয়নি</p>
              </div>
              {isManager && (
                <button
                  type="button"
                  onClick={() => setElectionSheetOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#065F46] px-3.5 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>নতুন নির্বাচন</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {elections.map((election) => {
                const effStatus = getEffectiveElectionStatus(election);
                const turnout = getElectionTurnout(election.id);
                const voted = hasUserVotedElection(election.id);
                const activeCandsCount = getElectionCandidates(election.id).filter(
                  (c) => c.status === CandidateStatus.ACTIVE,
                ).length;
                const pct =
                  election.voterCount > 0
                    ? Math.min(100, Math.round((turnout / election.voterCount) * 100))
                    : 0;
                const hasVotingDates =
                  Boolean(election.votingStartAt) || Boolean(election.votingEndAt);
                const showTurnoutRing =
                  (effStatus === ElectionStatus.VOTING ||
                    effStatus === ElectionStatus.PUBLISHED) &&
                  election.voterCount > 0;

                return (
                  <article
                    key={election.id}
                    className={`list-card card-hover flex h-full flex-col justify-between rounded-[20px] p-4 sm:p-5 ${
                      effStatus === ElectionStatus.VOTING
                        ? 'border-[#059669]/35 ring-1 ring-[#059669]/15'
                        : ''
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <ElectionStatusBadge status={effStatus} />
                          {election.parentElectionId && (
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200/80">
                              পুনঃভোট
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-[#47635A] tabular-nums">
                          মেয়াদ {election.term}
                        </span>
                      </div>

                      <div className="mt-3 flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1 space-y-2">
                          <Link
                            to={`/elections/${election.id}`}
                            className="block break-words text-lg font-bold leading-snug text-[#10231C] hover:text-[#065F46]"
                          >
                            {election.name}
                          </Link>

                          {hasVotingDates && (
                            <div className="flex items-start gap-1.5 text-xs text-[#47635A] tabular-nums">
                              <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                              <span>
                                {formatMeetingDateTimeBnEn(election.votingStartAt)} –{' '}
                                {formatMeetingDateTimeBnEn(election.votingEndAt)}
                              </span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#47635A] tabular-nums">
                            <span>পদ: {toBanglaDigits(election.posts.length)}টি</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-[#059669]" />
                              প্রার্থী: {toBanglaDigits(activeCandsCount)} জন
                            </span>
                            {showTurnoutRing && (
                              <span>
                                ভোট: {toBanglaDigits(turnout)}/{toBanglaDigits(election.voterCount)} জন
                              </span>
                            )}
                          </div>
                        </div>

                        {showTurnoutRing && (
                          <div className="flex shrink-0 flex-col items-center gap-1">
                            <TurnoutProgressRing
                              percent={pct}
                              size={68}
                              strokeWidth={6}
                              tone={effStatus === ElectionStatus.PUBLISHED ? 'gold' : 'emerald'}
                            />
                            <span className="text-[10px] font-bold text-[#47635A]">
                              ভোট পড়েছে
                            </span>
                          </div>
                        )}
                      </div>

                      {effStatus === ElectionStatus.CANCELLED && election.cancelReason && (
                        <p className="mt-2.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 border border-rose-200/80">
                          কারণ: {election.cancelReason}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#10231C]/8 pt-3.5">
                      {effStatus === ElectionStatus.VOTING ? (
                        voted ? (
                          <>
                            <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800">
                              <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                              <span>ভোট দিয়েছেন</span>
                            </span>
                            <Link
                              to={`/elections/${election.id}`}
                              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-sm font-bold text-white hover:bg-[#047857]"
                            >
                              <span>বিস্তারিত দেখুন</span>
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          </>
                        ) : (
                          <>
                            <Link
                              to={`/elections/${election.id}/vote`}
                              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#047857]"
                            >
                              <Vote className="h-4 w-4" />
                              <span>এখনই ভোট দিন</span>
                            </Link>
                            <Link
                              to={`/elections/${election.id}`}
                              className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:border-[#059669]/40"
                            >
                              <span>বিস্তারিত</span>
                            </Link>
                          </>
                        )
                      ) : effStatus === ElectionStatus.PUBLISHED ? (
                        <Link
                          to={`/elections/${election.id}`}
                          className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-sm font-bold text-white hover:bg-[#047857]"
                        >
                          <span>ফলাফল দেখুন</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      ) : (
                        <Link
                          to={`/elections/${election.id}`}
                          className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-[#F4F7F6] px-4 text-sm font-bold text-[#10231C] hover:border-[#059669]/40 hover:bg-white"
                        >
                          <span>বিস্তারিত ও প্রার্থী তালিকা</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: OPINION POLLS */}
      {!loading && activeTab === 'polls' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="মতামত জরিপের অবস্থা"
              className="inline-grid grid-cols-2 gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 dark:border-emerald-800/40 dark:bg-emerald-950/50"
            >
              <button
                type="button"
                role="tab"
                aria-selected={pollFilter === 'open'}
                onClick={() => setPollFilter('open')}
                className={`min-h-[38px] rounded-lg px-4 text-xs font-bold tabular-nums transition-colors ${
                  pollFilter === 'open'
                    ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#0F2920] dark:text-emerald-200'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-200/70'
                }`}
              >
                চলতি ({toBanglaDigits(openPollsList.length)})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pollFilter === 'closed'}
                onClick={() => setPollFilter('closed')}
                className={`min-h-[38px] rounded-lg px-4 text-xs font-bold tabular-nums transition-colors ${
                  pollFilter === 'closed'
                    ? 'bg-white text-[#065F46] shadow-xs dark:bg-[#0F2920] dark:text-emerald-200'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-200/70'
                }`}
              >
                শেষ ({toBanglaDigits(closedPollsList.length)})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSuggestionSheetOpen(true)}
                className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:border-[#059669]/40 dark:border-emerald-800/40 dark:bg-[#0F2920] dark:text-emerald-50"
              >
                <MessageSquarePlus className="h-4 w-4 text-[#065F46] dark:text-emerald-300" />
                <span>বিষয় প্রস্তাব</span>
              </button>
              {isManager && (
                <button
                  type="button"
                  onClick={() => {
                    setConvertingSuggestion(null);
                    setPollSheetOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-xs font-bold text-white hover:bg-[#047857]"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন জরিপ</span>
                </button>
              )}
            </div>
          </div>

          {visiblePolls.length === 0 ? (
            <div className="list-card flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-5 py-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46] dark:bg-emerald-950/60 dark:text-emerald-300">
                  <BarChart3 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
                    {pollFilter === 'open'
                      ? 'কোনো চলতি মতামত জরিপ নেই'
                      : 'কোনো সম্পন্ন মতামত জরিপ নেই'}
                  </p>
                  {pollFilter === 'open' && closedPollsList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPollFilter('closed')}
                      className="mt-1 text-xs font-bold text-[#065F46] hover:underline dark:text-emerald-300"
                    >
                      শেষ হওয়া {toBanglaDigits(closedPollsList.length)}টি জরিপ দেখুন →
                    </button>
                  )}
                </div>
              </div>
              {isManager && pollFilter === 'open' && (
                <button
                  type="button"
                  onClick={() => {
                    setConvertingSuggestion(null);
                    setPollSheetOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন জরিপ</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {visiblePolls.map((poll) => {
                const ended = isPollEnded(poll);
                const isSecret = poll.privacy === PollPrivacy.SECRET;
                const summary = pollSummaryMap[poll.id];
                const voted = summary?.voted ?? (isSecret && hasUserVotedPollSecret(poll.id));
                const totalVotes =
                  summary?.totalVotes ?? (isSecret ? getPollTurnoutSecret(poll.id) : null);
                const hasLead = Boolean(summary && summary.leadText && summary.leadVotes > 0);

                return (
                  <Link
                    key={poll.id}
                    to={`/polls/${poll.id}`}
                    className={`list-card card-hover tap-scale group flex h-full flex-col justify-between gap-3.5 rounded-[22px] p-4 transition-colors sm:p-5 ${
                      ended
                        ? 'border-amber-200/70 dark:border-amber-800/40'
                        : 'border-[#059669]/25 hover:border-[#059669]/50 dark:border-emerald-800/60'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <PollStatusBadge ended={ended} compact />
                        <PollCountdownBadge poll={poll} />
                      </div>

                      <h3 className="break-words text-[17px] font-bold leading-snug text-[#10231C] transition-colors group-hover:text-[#065F46] dark:text-emerald-50 dark:group-hover:text-emerald-300">
                        {poll.question}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#47635A] dark:text-emerald-200/75">
                        <span className="inline-flex items-center gap-1">
                          {isSecret ? (
                            <Lock className="h-3.5 w-3.5 text-[#065F46] dark:text-emerald-400" />
                          ) : (
                            <Eye className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                          )}
                          <span>{isSecret ? 'গোপন' : 'প্রকাশ্য'}</span>
                        </span>
                        <span>
                          {poll.audience === PollAudience.COMMITTEE
                            ? 'শুধু কমিটি'
                            : 'সব সদস্য'}
                        </span>
                        <span className="tabular-nums">
                          {toBanglaDigits(poll.options.length)}টি বিকল্প
                        </span>
                      </div>

                      {hasLead && summary ? (
                        <div className="space-y-1.5 rounded-xl bg-[#F4F7F6]/90 p-3 dark:bg-emerald-950/45">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[#10231C] dark:text-emerald-50">
                              {ended && (
                                <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                              )}
                              <span className="truncate">{summary.leadText}</span>
                            </span>
                            <span
                              className={`shrink-0 font-bold tabular-nums ${
                                ended
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-[#065F46] dark:text-emerald-300'
                              }`}
                            >
                              {toBanglaDigits(summary.leadPercent)}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-200/90 dark:bg-emerald-900/60">
                            <div
                              className={`chart-bar-grow-x h-full rounded-full ${
                                ended ? 'bg-amber-500' : 'bg-[#059669]'
                              }`}
                              style={{ width: `${summary.leadPercent}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5 rounded-xl bg-[#F4F7F6]/70 p-3 dark:bg-emerald-950/35">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#47635A] dark:text-emerald-200/75">
                            <span className="truncate">
                              {poll.options[0]?.text || 'বিকল্পসমূহ দেখুন'}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              শেষ {formatDateShortBnEn(poll.endDate)}
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-emerald-900/50">
                            <div className="h-full w-1/4 rounded-full bg-[#059669]/25" />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[#10231C]/8 pt-3 dark:border-emerald-800/40">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                        {voted ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#065F46] dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>আমার ভোট দেওয়া হয়েছে</span>
                          </span>
                        ) : totalVotes !== null ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[#47635A] dark:text-emerald-200/80">
                            <Users className="h-3.5 w-3.5 shrink-0" />
                            <span>{toBanglaDigits(totalVotes)}টি ভোট</span>
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-[#47635A] dark:text-emerald-200/80">
                            ভোট দিয়ে ফলাফল দেখুন
                          </span>
                        )}
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold ${
                          ended
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-[#065F46] dark:text-emerald-300'
                        }`}
                      >
                        <span>{ended || voted ? 'ফলাফল' : 'ভোট দিন'}</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: COMMITTEE HISTORY */}
      {!loading && activeTab === 'history' && (
        <div className="space-y-3">
          {committeeHistory.length === 0 ? (
            <div className="flex items-center gap-3 rounded-[16px] border border-[#10231C]/10 bg-white px-4 py-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
                <History className="h-4 w-4" />
              </span>
              <p className="text-sm font-bold text-[#10231C]">পূর্ববর্তী কমিটির ইতিহাস নেই</p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {committeeHistory.map((hist) => (
              <article key={hist.id} className="list-card rounded-[22px] p-4 space-y-3">
                <div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    {hist.term}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-[#10231C]">
                    {hist.electionName}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#47635A]">
                    হস্তান্তরের তারিখ: {formatDateShortBnEn(hist.toDate)} · নিশ্চিতকারী:{' '}
                    {hist.handoverByName}
                  </p>
                </div>

                {hist.members.length === 0 ? (
                  <p className="text-xs text-[#47635A]">কোনো পূর্ববর্তী সদস্য নথিভুক্ত নেই।</p>
                ) : (
                  <div className="divide-y divide-[#10231C]/8 rounded-2xl bg-slate-50/80 px-3">
                    {hist.members.map((m, idx) => (
                      <div
                        key={`${m.memberId}-${idx}`}
                        className="flex items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{m.name}</p>
                          <p className="text-xs text-[#47635A] tabular-nums">
                            {m.memberNumber}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-emerald-700 border border-emerald-100">
                          {m.roleLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {hist.note && (
                  <p className="rounded-2xl bg-amber-50 px-3 py-2 text-xs text-amber-900 border border-amber-200">
                    {hist.note}
                  </p>
                )}
              </article>
            ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SUGGESTIONS */}
      {!loading && activeTab === 'suggestions' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setSuggestionSheetOpen(true)}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#065F46] px-3.5 text-[13px] font-bold text-white hover:bg-[#047857]"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>নতুন প্রস্তাব</span>
            </button>
          </div>

          {pollSuggestions.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#10231C]/10 bg-white px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
                  <Lightbulb className="h-4 w-4" />
                </span>
                <p className="text-sm font-bold text-[#10231C]">কোনো প্রস্তাবনা নেই</p>
              </div>
              <button
                type="button"
                onClick={() => setSuggestionSheetOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#10231C]/15 bg-[#F3F6F5] px-3 text-xs font-bold text-[#10231C]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>প্রস্তাব দিন</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {pollSuggestions.map((s) => (
                <article key={s.id} className="list-card card-hover flex h-full flex-col justify-between rounded-[22px] p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        s.status === PollSuggestionStatus.CONVERTED
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.status === PollSuggestionStatus.DISMISSED
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {s.status === PollSuggestionStatus.CONVERTED
                        ? 'ভোটে রূপান্তরিত'
                        : s.status === PollSuggestionStatus.DISMISSED
                          ? 'বাতিল'
                          : 'অপেক্ষমাণ'}
                    </span>
                    <span className="text-xs text-[#47635A]">{s.authorName}</span>
                  </div>

                  <p className="break-words text-sm font-bold leading-relaxed text-[#10231C]">
                    {s.text}
                  </p>

                  {s.status === PollSuggestionStatus.DISMISSED && s.dismissReason && (
                    <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      কারণ: {s.dismissReason}
                    </p>
                  )}

                  {s.status === PollSuggestionStatus.CONVERTED && s.linkedPollId && (
                    <Link
                      to={`/polls/${s.linkedPollId}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                    >
                      <span>মতামত ভোট দেখুন</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}

                  {isManager && s.status === PollSuggestionStatus.PENDING && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConvertingSuggestion(s);
                          setPollSheetOpen(true);
                        }}
                        className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>ভোট তৈরি করুন</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDismissingSuggestion(s)}
                        className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>বাতিল করুন</span>
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sheets */}
      <ElectionFormSheet
        open={electionSheetOpen}
        onClose={() => setElectionSheetOpen(false)}
        onSubmit={async (input) => {
          await createElection(input);
          onToast('success', 'নতুন নির্বাচন তৈরি হয়েছে।');
        }}
      />

      <PollFormSheet
        open={pollSheetOpen}
        onClose={() => {
          setPollSheetOpen(false);
          setConvertingSuggestion(null);
        }}
        initialQuestion={convertingSuggestion?.text}
        fromSuggestionId={convertingSuggestion?.id}
        onSubmit={async (input) => {
          await createPoll(input);
          onToast('success', 'মতামত ভোট চালু হয়েছে।');
          setTab('polls');
        }}
      />

      <PollSuggestionSheet
        open={suggestionSheetOpen}
        onClose={() => setSuggestionSheetOpen(false)}
        onSubmit={async (text) => {
          await submitPollSuggestion(text);
          onToast('success', 'আপনার প্রস্তাবনা পাঠানো হয়েছে।');
        }}
      />

      <ReasonConfirmSheet
        open={Boolean(dismissingSuggestion)}
        onClose={() => setDismissingSuggestion(null)}
        title="প্রস্তাবনা বাতিল করুন"
        subtitle={dismissingSuggestion?.text}
        placeholder="যেমন: এই বিষয়ে আগে সিদ্ধান্ত হয়েছে"
        confirmLabel="বাতিল নিশ্চিত করুন"
        danger
        onConfirm={async (reason) => {
          if (!dismissingSuggestion) return;
          await dismissPollSuggestion(dismissingSuggestion, reason);
          onToast('success', 'প্রস্তাবনা বাতিল করা হয়েছে।');
        }}
      />
    </div>
  );
}
