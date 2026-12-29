import { useEffect, useState, type ReactNode } from 'react';
import { Plus, Trash2, Lock, Eye } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { getCurrentLocalTime, getTodayLocalDate } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';
import { MemberStatus, type MemberRecord } from '../types/club';
import {
  DEFAULT_COMMITTEE_POSTS,
  ELECTION_FIELD_LIMITS,
  PollAudience,
  PollPrivacy,
  PollResultVisibility,
  type ElectionPost,
  type ElectionRecord,
  type PollOption,
} from '../types/election';
import type {
  AddCandidateInput,
  CreateElectionInput,
  CreatePollInput,
} from '../context/ElectionContext';
import { BanglaDateInput } from './BanglaDateInput';
import {
  ELECTION_SYMBOL_PRESETS,
  ElectionSymbolEmblem,
} from './elections/ElectionVisuals';

function addDaysLocalDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ElectionFormSheet({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: CreateElectionInput) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [term, setTerm] = useState('');
  const [nominationEndDate, setNominationEndDate] = useState(addDaysLocalDate(3));
  const [votingStartDate, setVotingStartDate] = useState(addDaysLocalDate(4));
  const [votingStartTime, setVotingStartTime] = useState('09:00');
  const [votingEndDate, setVotingEndDate] = useState(addDaysLocalDate(5));
  const [votingEndTime, setVotingEndTime] = useState('21:00');
  const [enabledDefaultIds, setEnabledDefaultIds] = useState<string[]>(
    DEFAULT_COMMITTEE_POSTS.map((p) => p.id),
  );
  const [customPosts, setCustomPosts] = useState<string[]>([]);
  const [newCustomPost, setNewCustomPost] = useState('');
  const [startInNomination, setStartInNomination] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      setNominationEndDate(addDaysLocalDate(3));
      setVotingStartDate(addDaysLocalDate(4));
      setVotingEndDate(addDaysLocalDate(5));
    }
  }, [open]);

  const toggleDefault = (id: string) => {
    setEnabledDefaultIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const addCustomPost = () => {
    const trimmed = newCustomPost.trim();
    if (!trimmed) return;
    if (enabledDefaultIds.length + customPosts.length >= ELECTION_FIELD_LIMITS.POSTS_MAX) {
      setError(`সর্বোচ্চ ${ELECTION_FIELD_LIMITS.POSTS_MAX}টি পদ যোগ করা যাবে।`);
      return;
    }
    setCustomPosts((prev) => [...prev, trimmed.slice(0, ELECTION_FIELD_LIMITS.POST_TITLE_MAX)]);
    setNewCustomPost('');
    setError('');
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('নির্বাচনের নাম লিখুন।');
      return;
    }
    if (!term.trim()) {
      setError('মেয়াদ লিখুন।');
      return;
    }
    const posts: ElectionPost[] = [
      ...DEFAULT_COMMITTEE_POSTS.filter((p) => enabledDefaultIds.includes(p.id)),
      ...customPosts.map((title, idx) => ({
        id: `custom_${Date.now()}_${idx}`,
        title,
        roleKey: '' as const,
        order: DEFAULT_COMMITTEE_POSTS.length + idx,
        isCustom: true,
      })),
    ].map((p, i) => ({ ...p, order: i }));

    if (posts.length === 0) {
      setError('কমপক্ষে একটি পদ নির্বাচন করুন।');
      return;
    }
    const votingStartAt = `${votingStartDate}T${votingStartTime || '09:00'}`;
    const votingEndAt = `${votingEndDate}T${votingEndTime || '21:00'}`;
    if (votingEndAt <= votingStartAt) {
      setError('ভোট শেষের সময় শুরুর সময়ের পরের হতে হবে।');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        term: term.trim(),
        nominationEndDate,
        votingStartAt,
        votingEndAt,
        posts,
        startInNomination,
      });
      setName('');
      setTerm('');
      setCustomPosts([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'নির্বাচন তৈরি করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="নতুন কমিটি নির্বাচন"
      subtitle="গোপন ব্যালটে নতুন নির্বাচন তৈরি করুন"
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white shadow-md shadow-emerald-600/25 disabled:opacity-60"
        >
          {saving ? 'সংরক্ষণ হচ্ছে...' : 'নির্বাচন তৈরি করুন'}
        </button>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 border border-rose-200">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            নির্বাচনের নাম *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={ELECTION_FIELD_LIMITS.NAME_MAX}
            placeholder="যেমন: কমিটি নির্বাচন 2027"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            মেয়াদ *
          </label>
          <input
            type="text"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            maxLength={ELECTION_FIELD_LIMITS.TERM_MAX}
            placeholder="যেমন: 2027–2028"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            মনোনয়ন শেষের তারিখ
          </label>
          <BanglaDateInput
            value={nominationEndDate}
            onChange={(val) => setNominationEndDate(val)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              ভোট শুরুর তারিখ
            </label>
            <BanglaDateInput
              value={votingStartDate}
              onChange={(val) => setVotingStartDate(val)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              শুরুর সময়
            </label>
            <input
              type="time"
              value={votingStartTime}
              onChange={(e) => setVotingStartTime(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              ভোট শেষের তারিখ
            </label>
            <BanglaDateInput
              value={votingEndDate}
              onChange={(val) => setVotingEndDate(val)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              শেষের সময়
            </label>
            <input
              type="time"
              value={votingEndTime}
              onChange={(e) => setVotingEndTime(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-bold text-[#10231C]">নির্বাচনের পদসমূহ</p>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_COMMITTEE_POSTS.map((post) => {
              const active = enabledDefaultIds.includes(post.id);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => toggleDefault(post.id)}
                  className={`tap-scale min-h-[44px] rounded-2xl border px-3.5 text-sm font-bold transition-colors ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#10231C]/15 bg-white text-[#47635A]'
                  }`}
                >
                  {post.title}
                </button>
              );
            })}
          </div>

          {customPosts.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {customPosts.map((cp, idx) => (
                <span
                  key={`${cp}-${idx}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-emerald-100 pl-3 pr-1.5 text-sm font-bold text-emerald-800"
                >
                  <span>{cp}</span>
                  <button
                    type="button"
                    aria-label="পদ বাদ দিন"
                    onClick={() =>
                      setCustomPosts((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={newCustomPost}
              onChange={(e) => setNewCustomPost(e.target.value)}
              maxLength={ELECTION_FIELD_LIMITS.POST_TITLE_MAX}
              placeholder="যেমন: সহ-সভাপতি"
              className="min-h-[48px] flex-1 rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={addCustomPost}
              className="tap-scale flex min-h-[48px] shrink-0 items-center gap-1 rounded-2xl bg-emerald-100 px-4 text-sm font-bold text-emerald-800"
            >
              <Plus className="h-4 w-4" />
              <span>যোগ</span>
            </button>
          </div>
        </div>

        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl bg-white px-4 py-2.5 border border-[#10231C]/10">
          <span className="text-sm font-bold text-[#10231C]">
            এখনই মনোনয়ন চালু করুন
          </span>
          <input
            type="checkbox"
            checked={startInNomination}
            onChange={(e) => setStartInNomination(e.target.checked)}
            className="h-5 w-5 accent-violet-600"
          />
        </label>
      </div>
    </BottomSheet>
  );
}

export function CandidateFormSheet({
  open,
  onClose,
  election,
  members,
  takenMemberIds,
  defaultPostId,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  election: ElectionRecord;
  members: MemberRecord[];
  takenMemberIds: Set<string>;
  defaultPostId?: string;
  onSubmit: (input: AddCandidateInput) => Promise<void>;
}) {
  const [postId, setPostId] = useState(defaultPostId || election.posts[0]?.id || '');
  const [memberId, setMemberId] = useState('');
  const [symbol, setSymbol] = useState('তারা');
  const [statement, setStatement] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPostId(defaultPostId || election.posts[0]?.id || '');
      setMemberId('');
      setSymbol('তারা');
      setStatement('');
      setError('');
    }
  }, [defaultPostId, election.posts, open]);

  const availableMembers = members.filter(
    (m) => m.status === MemberStatus.ACTIVE && !takenMemberIds.has(m.id),
  );

  const handleSave = async () => {
    const post = election.posts.find((p) => p.id === postId);
    if (!post) {
      setError('পদ নির্বাচন করুন।');
      return;
    }
    if (!memberId) {
      setError('একজন সদস্য নির্বাচন করুন।');
      return;
    }
    if (!symbol.trim()) {
      setError('প্রতীক (চিহ্ন বা লেখা) দিন।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        election,
        post,
        memberId,
        symbol: symbol.trim(),
        statement: statement.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'প্রার্থী যোগ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="প্রার্থী যোগ করুন"
      subtitle="এক নির্বাচনে একজন সদস্য একটি পদেই দাঁড়াতে পারবেন"
      footer={
        <button
          type="button"
          disabled={saving || availableMembers.length === 0}
          onClick={() => void handleSave()}
          className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white shadow-md shadow-emerald-600/25 disabled:opacity-60"
        >
          {saving ? 'যোগ হচ্ছে...' : 'প্রার্থী সংরক্ষণ করুন'}
        </button>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 border border-rose-200">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">পদ *</label>
          <select
            value={postId}
            onChange={(e) => setPostId(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
          >
            {election.posts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            সদস্য নির্বাচন করুন *
          </label>
          {availableMembers.length === 0 ? (
            <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 border border-amber-200">
              যোগ করার মতো কোনো সক্রিয় সদস্য বাকি নেই।
            </p>
          ) : (
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
            >
              <option value="">সদস্য বেছে নিন...</option>
              {availableMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.memberNumber})
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            প্রতীক (চিহ্ন বা ছোট নাম) *
          </label>
          <div className="mb-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {ELECTION_SYMBOL_PRESETS.map((sym) => (
              <button
                key={sym.value}
                type="button"
                onClick={() => setSymbol(sym.value)}
                className={`tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 transition-colors ${
                  symbol === sym.value
                    ? 'border-[#059669] bg-emerald-50 ring-2 ring-[#059669]/30'
                    : 'border-[#10231C]/12 bg-white hover:border-[#059669]/40'
                }`}
              >
                <ElectionSymbolEmblem symbol={sym.value} size="xs" />
              </button>
            ))}
          </div>
          <input
            type="text"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            maxLength={ELECTION_FIELD_LIMITS.SYMBOL_MAX}
            placeholder="যেমন: তারা, সূর্য বা কলম"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            সংক্ষিপ্ত বক্তব্য (ঐচ্ছিক, সর্বোচ্চ 300 অক্ষর)
          </label>
          <textarea
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            maxLength={ELECTION_FIELD_LIMITS.STATEMENT_MAX}
            rows={3}
            placeholder="যেমন: ক্লাবের সবাইকে নিয়ে স্বচ্ছভাবে কাজ করতে চাই।"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
          <p className="mt-1 text-right text-xs text-[#47635A] tabular-nums">
            {statement.length}/{ELECTION_FIELD_LIMITS.STATEMENT_MAX}
          </p>
        </div>
      </div>
    </BottomSheet>
  );
}

function PollToggleRow({
  label,
  checked,
  onChange,
  icon,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="tap-scale flex min-h-[50px] w-full items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-4 py-2.5 text-left transition-colors hover:border-[#059669]/35 dark:border-emerald-800/40 dark:bg-[#0F2920]"
    >
      <span className="inline-flex min-w-0 items-center gap-2 text-sm font-bold text-[#10231C] dark:text-emerald-50">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#065F46]' : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export function PollFormSheet({
  open,
  onClose,
  onSubmit,
  initialQuestion,
  fromSuggestionId,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: CreatePollInput) => Promise<void>;
  initialQuestion?: string;
  fromSuggestionId?: string;
}) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [endDate, setEndDate] = useState(addDaysLocalDate(3));
  const [audience, setAudience] = useState<PollAudience>(PollAudience.ALL);
  const [resultVisibility, setResultVisibility] = useState<PollResultVisibility>(
    PollResultVisibility.AFTER_VOTE,
  );
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [multipleChoice, setMultipleChoice] = useState(false);
  const [allowVoteChange, setAllowVoteChange] = useState(false);
  const [publishToFeed, setPublishToFeed] = useState(true);
  const [publishNotice, setPublishNotice] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setQuestion(initialQuestion || '');
      setOptions(['', '']);
      setEndDate(addDaysLocalDate(3));
      setAudience(PollAudience.ALL);
      setResultVisibility(PollResultVisibility.AFTER_VOTE);
      setIsAnonymous(true);
      setMultipleChoice(false);
      setAllowVoteChange(false);
      setPublishToFeed(true);
      setPublishNotice(true);
      setError('');
    }
  }, [initialQuestion, open]);

  const privacy = isAnonymous ? PollPrivacy.SECRET : PollPrivacy.PUBLIC;

  const updateOption = (idx: number, val: string) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? val : o)));
  };

  const addOption = () => {
    if (options.length >= ELECTION_FIELD_LIMITS.POLL_OPTIONS_MAX) return;
    setOptions((prev) => [...prev, '']);
  };

  const removeOption = (idx: number) => {
    if (options.length <= ELECTION_FIELD_LIMITS.POLL_OPTIONS_MIN) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    if (!question.trim()) {
      setError('প্রশ্ন লিখুন।');
      return;
    }
    const cleanOptions: PollOption[] = options
      .map((text, idx) => ({ id: `opt_${idx + 1}`, text: text.trim() }))
      .filter((o) => o.text.length > 0);
    if (cleanOptions.length < ELECTION_FIELD_LIMITS.POLL_OPTIONS_MIN) {
      setError('কমপক্ষে ২টি বিকল্প লিখুন।');
      return;
    }
    if (!endDate || endDate < getTodayLocalDate()) {
      setError('সঠিক শেষের তারিখ নির্বাচন করুন।');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSubmit({
        question: question.trim(),
        options: cleanOptions,
        endDate,
        audience,
        resultVisibility,
        privacy,
        allowVoteChange: privacy === PollPrivacy.PUBLIC ? allowVoteChange : false,
        multipleChoice,
        publishToFeed,
        publishNotice,
        fromSuggestionId,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মতামত জরিপ তৈরি করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="নতুন মতামত জরিপ"
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#065F46] px-5 text-base font-bold text-white shadow-md shadow-emerald-900/20 hover:bg-[#047857] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
        >
          {saving ? 'প্রকাশ হচ্ছে...' : 'জরিপ চালু করুন'}
        </button>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C] dark:text-emerald-50">
            প্রশ্ন *
          </label>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={ELECTION_FIELD_LIMITS.POLL_QUESTION_MAX}
            rows={2}
            placeholder="যেমন: আগামী বার্ষিক পিকনিক কোথায় হবে?"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-base text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-sm font-bold text-[#10231C] dark:text-emerald-50">
              বিকল্পসমূহ *
            </p>
            <span className="text-xs font-semibold tabular-nums text-[#47635A] dark:text-emerald-200/75">
              {toBanglaDigits(options.length)}/{toBanglaDigits(ELECTION_FIELD_LIMITS.POLL_OPTIONS_MAX)}
            </span>
          </div>
          <div className="space-y-2">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F3F6F5] text-xs font-bold tabular-nums text-[#47635A] dark:bg-emerald-950/60 dark:text-emerald-200">
                  {toBanglaDigits(idx + 1)}
                </span>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => updateOption(idx, e.target.value)}
                  maxLength={ELECTION_FIELD_LIMITS.POLL_OPTION_MAX}
                  placeholder={`বিকল্প ${toBanglaDigits(idx + 1)}`}
                  className="min-h-[48px] flex-1 rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
                />
                {options.length > ELECTION_FIELD_LIMITS.POLL_OPTIONS_MIN && (
                  <button
                    type="button"
                    aria-label="বিকল্প মুছুন"
                    onClick={() => removeOption(idx)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-200/70 bg-rose-50 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {options.length < ELECTION_FIELD_LIMITS.POLL_OPTIONS_MAX && (
            <button
              type="button"
              onClick={addOption}
              className="tap-scale mt-2.5 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
            >
              <Plus className="h-4 w-4" />
              <span>বিকল্প যোগ করুন</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C] dark:text-emerald-50">
              শেষের তারিখ *
            </label>
            <BanglaDateInput
              value={endDate}
              min={getTodayLocalDate()}
              onChange={(val) => setEndDate(val)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-emerald-800/50 dark:bg-[#0F2920] dark:text-emerald-50"
            />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-bold text-[#10231C] dark:text-emerald-50">
              অংশগ্রহণকারী
            </p>
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 dark:border-emerald-800/40 dark:bg-emerald-950/50">
              {[
                { value: PollAudience.ALL, label: 'সব সদস্য' },
                { value: PollAudience.COMMITTEE, label: 'শুধু কমিটি' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setAudience(item.value)}
                  className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                    audience === item.value
                      ? 'bg-[#065F46] text-white'
                      : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-200/75'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-bold text-[#10231C] dark:text-emerald-50">
            ফলাফল প্রকাশ
          </p>
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 dark:border-emerald-800/40 dark:bg-emerald-950/50">
            {[
              { value: PollResultVisibility.AFTER_VOTE, label: 'ভোটের পরপরই' },
              { value: PollResultVisibility.AFTER_END, label: 'শেষ হওয়ার পর' },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setResultVisibility(item.value)}
                className={`min-h-[42px] rounded-xl text-xs font-bold transition-colors ${
                  resultVisibility === item.value
                    ? 'bg-[#065F46] text-white'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-200/75'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <PollToggleRow
            label="একাধিক পছন্দ নির্বাচন"
            checked={multipleChoice}
            onChange={setMultipleChoice}
          />
          <PollToggleRow
            label="গোপন ভোট (পরিচয় গোপন)"
            checked={isAnonymous}
            onChange={(next) => {
              setIsAnonymous(next);
              if (next) setAllowVoteChange(false);
            }}
            icon={
              isAnonymous ? (
                <Lock className="h-4 w-4 shrink-0 text-[#065F46] dark:text-emerald-400" />
              ) : (
                <Eye className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )
            }
          />
          {!isAnonymous && (
            <PollToggleRow
              label="ভোট বদলানো যাবে"
              checked={allowVoteChange}
              onChange={setAllowVoteChange}
            />
          )}
          <PollToggleRow
            label="ফিডে প্রকাশ করুন"
            checked={publishToFeed}
            onChange={setPublishToFeed}
          />
          <PollToggleRow
            label="নোটিশ বোর্ডে ঘোষণা দিন"
            checked={publishNotice}
            onChange={setPublishNotice}
          />
        </div>
      </div>
    </BottomSheet>
  );
}

export function PollSuggestionSheet({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setText('');
      setError('');
    }
  }, [open]);

  const handleSave = async () => {
    if (!text.trim()) {
      setError('মতামত ভোটের প্রস্তাবিত বিষয় লিখুন।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit(text.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'প্রস্তাবনা পাঠানো যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="মতামত ভোটের প্রস্তাব দিন"
      subtitle="সভাপতি ও সাধারণ সম্পাদক প্রস্তাবটি দেখে মতামত ভোট তৈরি করবেন"
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white disabled:opacity-60"
        >
          {saving ? 'পাঠানো হচ্ছে...' : 'প্রস্তাবনা পাঠান'}
        </button>
      }
    >
      <div className="space-y-3">
        {error && (
          <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 border border-rose-200">
            {error}
          </div>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={ELECTION_FIELD_LIMITS.SUGGESTION_MAX}
          rows={3}
          placeholder="যেমন: আগামী মাসে ক্লাবের জার্সির রঙ কী হবে?"
          className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
        />
        <p className="text-right text-xs text-[#47635A] tabular-nums">
          {text.length}/{ELECTION_FIELD_LIMITS.SUGGESTION_MAX}
        </p>
      </div>
    </BottomSheet>
  );
}

export function ReasonConfirmSheet({
  open,
  onClose,
  title,
  subtitle,
  placeholder,
  confirmLabel,
  danger,
  required = true,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  placeholder: string;
  confirmLabel: string;
  danger?: boolean;
  required?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);

  const handleConfirm = async () => {
    if (required && !reason.trim()) {
      setError('কারণ লেখা বাধ্যতামূলক।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সম্পন্ন করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleConfirm()}
          className={`tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl px-5 text-base font-bold text-white disabled:opacity-60 ${
            danger ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {saving ? 'অপেক্ষা করুন...' : confirmLabel}
        </button>
      }
    >
      <div className="space-y-3">
        {error && (
          <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 border border-rose-200">
            {error}
          </div>
        )}
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={ELECTION_FIELD_LIMITS.REASON_MAX}
          rows={3}
          placeholder={placeholder}
          className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
        />
      </div>
    </BottomSheet>
  );
}

export function ReVoteSheet({
  open,
  onClose,
  postTitle,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  postTitle: string;
  onConfirm: (votingStartAt: string, votingEndAt: string) => Promise<void>;
}) {
  const [startDate, setStartDate] = useState(getTodayLocalDate());
  const [startTime, setStartTime] = useState(getCurrentLocalTime());
  const [endDate, setEndDate] = useState(addDaysLocalDate(1));
  const [endTime, setEndTime] = useState('21:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setStartDate(getTodayLocalDate());
      setStartTime(getCurrentLocalTime());
      setEndDate(addDaysLocalDate(1));
      setEndTime('21:00');
      setError('');
    }
  }, [open]);

  const handleSave = async () => {
    const startAt = `${startDate}T${startTime}`;
    const endAt = `${endDate}T${endTime}`;
    if (endAt <= startAt) {
      setError('শেষের সময় শুরুর সময়ের পরের হতে হবে।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onConfirm(startAt, endAt);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পুনঃভোট তৈরি করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="পুনঃভোট তৈরি করুন"
      subtitle={`পদ: ${postTitle} (সমান ভোট পাওয়া প্রার্থীদের নিয়ে)`}
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white disabled:opacity-60"
        >
          {saving ? 'তৈরি হচ্ছে...' : 'পুনঃভোট তৈরি করুন'}
        </button>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 border border-rose-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              শুরুর তারিখ
            </label>
            <BanglaDateInput
              value={startDate}
              onChange={(val) => setStartDate(val)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">সময়</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              শেষের তারিখ
            </label>
            <BanglaDateInput
              value={endDate}
              onChange={(val) => setEndDate(val)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">সময়</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
