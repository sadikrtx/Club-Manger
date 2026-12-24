import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Eye,
  History,
  Lightbulb,
  Lock,
  MessageSquarePlus,
  Plus,
  Vote,
  XCircle,
} from 'lucide-react';
import {
  ElectionFormSheet,
  PollFormSheet,
  PollSuggestionSheet,
  ReasonConfirmSheet,
} from '../components/ElectionFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { useElection } from '../context/ElectionContext';
import { formatDateShortBnEn, formatMeetingDateTimeBnEn } from '../lib/datetime';
import {
  ELECTION_STATUS_META,
  ElectionStatus,
  PollAudience,
  PollPrivacy,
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
    getElectionTurnout,
    hasUserVotedElection,
    getPollTurnoutSecret,
    hasUserVotedPollSecret,
    createElection,
    createPoll,
    submitPollSuggestion,
    dismissPollSuggestion,
  } = useElection();

  const [electionSheetOpen, setElectionSheetOpen] = useState(false);
  const [pollSheetOpen, setPollSheetOpen] = useState(false);
  const [suggestionSheetOpen, setSuggestionSheetOpen] = useState(false);
  const [convertingSuggestion, setConvertingSuggestion] =
    useState<PollSuggestionRecord | null>(null);
  const [dismissingSuggestion, setDismissingSuggestion] =
    useState<PollSuggestionRecord | null>(null);

  const openElections = useMemo(
    () =>
      elections.filter(
        (e) => getEffectiveElectionStatus(e) === ElectionStatus.VOTING,
      ),
    [elections],
  );
  const openPollsList = useMemo(
    () => polls.filter((p) => !isPollEnded(p)),
    [polls],
  );
  const closedPollsList = useMemo(
    () => polls.filter((p) => isPollEnded(p)),
    [polls],
  );
  const pendingSuggestionsCount = useMemo(
    () =>
      pollSuggestions.filter((s) => s.status === PollSuggestionStatus.PENDING)
        .length,
    [pollSuggestions],
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="glass-surface overflow-hidden rounded-[24px]">
        <div className="bg-gradient-to-br from-[#065F46] via-[#059669] to-[#047857] p-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-xs font-bold text-emerald-50">
                <Vote className="h-3.5 w-3.5" />
                <span>গোপন ব্যালট ও মতামত</span>
              </div>
              <h1 className="mt-2 text-2xl font-bold leading-snug">নির্বাচন ও ভোট</h1>
              <p className="mt-1 text-sm text-emerald-100">
                কমিটি নির্বাচন, মতামত ভোট এবং পূর্ববর্তী কমিটির ইতিহাস
              </p>
            </div>
            {(openElections.length > 0 || openPollsList.length > 0) && (
              <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#065F46]">
                ভোট চলছে
              </span>
            )}
          </div>
        </div>

        {/* Clean 4-tab bar */}
        <div className="grid grid-cols-4 gap-1 p-2">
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
                className={`tap-scale relative flex min-h-[48px] min-w-0 flex-col items-center justify-center rounded-2xl px-1 py-1.5 text-center transition-colors ${
                  active
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'text-[#47635A] hover:bg-emerald-50'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="mt-0.5 truncate text-[11px] font-bold leading-tight">
                  {t.label}
                </span>
                {t.badge && t.badge > 0 ? (
                  <span
                    className={`absolute right-1.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold tabular-nums ${
                      active ? 'bg-white text-[#065F46]' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Voting & Anonymity Explanation */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#059669]/20 bg-emerald-50/75 px-4 py-3 text-xs leading-relaxed text-[#065F46]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong>গোপন ব্যালট:</strong> কমিটি নির্বাচন ও গোপন ভোটে কে কাকে ভোট দিয়েছেন তা সভাপতি বা কেউই দেখতে পারেন না।{' '}
          <strong>প্রকাশ্য ভোট:</strong> মতামতে সবার নাম ও পছন্দ দৃশ্যমান থাকে।
        </p>
      </div>

      {loading ? <SkeletonCards count={4} /> : null}

      {/* TAB: ELECTIONS */}
      {!loading && activeTab === 'elections' && (
        <div className="space-y-3">
          {isManager && (
            <button
              type="button"
              onClick={() => setElectionSheetOpen(true)}
              className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/20 hover:bg-[#065F46]"
            >
              <Plus className="h-5 w-5" />
              <span>নতুন কমিটি নির্বাচন</span>
            </button>
          )}

          {elections.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                <Vote className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-[#10231C]">
                এখনো কোনো নির্বাচন তৈরি হয়নি
              </h2>
              <p className="mt-1 text-sm text-[#47635A]">
                {isManager
                  ? 'উপরের বাটন চেপে গোপন ব্যালটে নতুন কমিটি নির্বাচন শুরু করুন।'
                  : 'কমিটি নির্বাচন শুরু হলে এখানে দেখতে ও ভোট দিতে পারবেন।'}
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {elections.map((election) => {
                const effStatus = getEffectiveElectionStatus(election);
                const meta = ELECTION_STATUS_META[effStatus];
                const turnout = getElectionTurnout(election.id);
                const voted = hasUserVotedElection(election.id);
                const pct =
                  election.voterCount > 0
                    ? Math.min(100, Math.round((turnout / election.voterCount) * 100))
                    : 0;

                return (
                  <Link
                    key={election.id}
                    to={`/elections/${election.id}`}
                    className={`list-card card-hover tap-scale flex h-full flex-col rounded-[22px] p-4 hover:bg-white ${
                      effStatus === ElectionStatus.VOTING
                        ? 'ring-1 ring-[#059669]/35'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${meta.dotBg}`} />
                          {meta.label}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {election.term}
                        </span>
                        {election.parentElectionId && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            পুনঃভোট
                          </span>
                        )}
                      </div>
                      <ArrowRight className="h-5 w-5 shrink-0 text-[#47635A]" />
                    </div>

                    <h3 className="mt-2 break-words text-lg font-bold leading-snug text-[#10231C]">
                      {election.name}
                    </h3>

                    <p className="mt-1 text-xs text-[#47635A] tabular-nums">
                      পদ: {election.posts.length}টি · ভোট শেষ:{' '}
                      {formatMeetingDateTimeBnEn(election.votingEndAt)}
                    </p>

                    {(effStatus === ElectionStatus.VOTING ||
                      effStatus === ElectionStatus.PUBLISHED) &&
                      election.voterCount > 0 && (
                        <div className="mt-3 rounded-2xl bg-emerald-50/80 px-3 py-2.5">
                          <div className="flex items-center justify-between text-xs font-bold text-[#065F46]">
                            <span>
                              ভোট পড়েছে: {turnout} / {election.voterCount} জন ({pct}%)
                            </span>
                            {voted && (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                ভোট দিয়েছেন
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-emerald-200/70">
                            <div
                              className="h-full rounded-full bg-[#059669] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )}

                    {effStatus === ElectionStatus.CANCELLED && election.cancelReason && (
                      <p className="mt-2 text-xs font-medium text-rose-700">
                        বাতিলের কারণ: {election.cancelReason}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: OPINION POLLS */}
      {!loading && activeTab === 'polls' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            {isManager && (
              <button
                type="button"
                onClick={() => {
                  setConvertingSuggestion(null);
                  setPollSheetOpen(true);
                }}
                className="tap-scale flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-md shadow-[#059669]/20 hover:bg-[#065F46]"
              >
                <Plus className="h-5 w-5" />
                <span>নতুন মতামত ভোট</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSuggestionSheetOpen(true)}
              className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[#059669]/25 bg-white px-4 text-sm font-bold text-[#065F46]"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>বিষয় প্রস্তাব</span>
            </button>
          </div>

          {polls.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                <BarChart3 className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-[#10231C]">
                এখনো কোনো মতামত ভোট নেই
              </h2>
              <p className="mt-1 text-sm text-[#47635A]">
                ক্লাবের কোনো সিদ্ধান্তে মতামত নিতে প্রশ্ন প্রস্তাব করুন বা নতুন ভোট চালু করুন।
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {openPollsList.length > 0 && (
                <div className="space-y-2.5">
                  <h2 className="px-1 text-sm font-bold text-[#47635A]">
                    চলমান মতামত ভোট ({openPollsList.length})
                  </h2>
                  <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
                  {openPollsList.map((poll) => {
                    const isSecret = poll.privacy === PollPrivacy.SECRET;
                    const voted = isSecret && hasUserVotedPollSecret(poll.id);
                    const count = isSecret ? getPollTurnoutSecret(poll.id) : null;
                    return (
                      <Link
                        key={poll.id}
                        to={`/polls/${poll.id}`}
                        className="list-card card-hover tap-scale flex h-full flex-col rounded-[22px] p-4 ring-1 ring-[#059669]/30 hover:bg-white"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800">
                              {isSecret ? (
                                <>
                                  <Lock className="h-3 w-3" />
                                  গোপন ভোট
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3" />
                                  প্রকাশ্য ভোট
                                </>
                              )}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {poll.audience === PollAudience.COMMITTEE
                                ? 'শুধু কমিটি'
                                : 'সব সদস্য'}
                            </span>
                            {voted && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                ভোট দিয়েছেন
                              </span>
                            )}
                          </div>
                          <ArrowRight className="h-5 w-5 shrink-0 text-[#47635A]" />
                        </div>
                        <h3 className="mt-2 break-words text-base font-bold leading-snug text-[#10231C]">
                          {poll.question}
                        </h3>
                        <p className="mt-1.5 text-xs text-[#47635A] tabular-nums">
                          {poll.options.length}টি বিকল্প · শেষ তারিখ:{' '}
                          {formatDateShortBnEn(poll.endDate)}
                          {count !== null ? ` · মোট ভোট: ${count} জন` : ''}
                        </p>
                      </Link>
                    );
                  })}
                  </div>
                </div>
              )}

              {closedPollsList.length > 0 && (
                <div className="space-y-2.5">
                  <h2 className="px-1 text-sm font-bold text-[#47635A]">
                    সম্পন্ন ও সংরক্ষিত ভোট ({closedPollsList.length})
                  </h2>
                  <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
                  {closedPollsList.map((poll) => (
                    <Link
                      key={poll.id}
                      to={`/polls/${poll.id}`}
                      className="list-card card-hover tap-scale flex h-full flex-col rounded-[22px] p-4 opacity-90 hover:bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                          শেষ হয়েছে (পঠনযোগ্য)
                        </span>
                        <ArrowRight className="h-5 w-5 shrink-0 text-[#47635A]" />
                      </div>
                      <h3 className="mt-2 break-words text-base font-bold text-[#10231C]">
                        {poll.question}
                      </h3>
                      <p className="mt-1 text-xs text-[#47635A]">
                        শেষ তারিখ: {formatDateShortBnEn(poll.endDate)}
                      </p>
                    </Link>
                  ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: COMMITTEE HISTORY */}
      {!loading && activeTab === 'history' && (
        <div className="space-y-3">
          {committeeHistory.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                <History className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-[#10231C]">
                এখনো কোনো পূর্ববর্তী কমিটির ইতিহাস নেই
              </h2>
              <p className="mt-1 text-sm text-[#47635A]">
                নির্বাচনের পর নতুন কমিটি কার্যকর করলে পুরোনো কমিটির তালিকা এখানে সংরক্ষিত থাকবে।
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {committeeHistory.map((hist) => (
              <article key={hist.id} className="list-card rounded-[22px] p-4 space-y-3">
                <div>
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800">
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
                        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-violet-700 border border-violet-100">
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
          <button
            type="button"
            onClick={() => setSuggestionSheetOpen(true)}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/20 hover:bg-[#065F46]"
          >
            <MessageSquarePlus className="h-5 w-5" />
            <span>নতুন বিষয় প্রস্তাব করুন</span>
          </button>

          {pollSuggestions.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                <Lightbulb className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-[#10231C]">
                কোনো প্রস্তাবনা নেই
              </h2>
              <p className="mt-1 text-sm text-[#47635A]">
                মতামত ভোটের জন্য নতুন কোনো বিষয় প্রস্তাব করতে উপরের বাটনে ট্যাপ করুন।
              </p>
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
                      className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:underline"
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
