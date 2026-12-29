import { useEffect, useState, type FormEvent } from 'react';
import { BarChart3, Loader2, Plus, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useDemoMode } from '../context/DemoModeContext';
import { useElection } from '../context/ElectionContext';
import { useChat } from '../context/ChatContext';
import { toBanglaDigits } from '../lib/format';
import { ChatRoomId } from '../types/chat';
import {
  ELECTION_FIELD_LIMITS,
  PollAudience,
  PollPrivacy,
  PollResultVisibility,
  parseLocalDateTimeToMs,
} from '../types/election';

interface ChatCreatePollSheetProps {
  open: boolean;
  roomId: ChatRoomId;
  onClose: () => void;
  onCreated?: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

function defaultFutureDate(days = 7): string {
  const dt = new Date(Date.now() + days * 86400000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ChatCreatePollSheet({
  open,
  roomId,
  onClose,
  onCreated,
  onToast,
}: ChatCreatePollSheetProps) {
  const { isDemo, triggerReadOnly } = useDemoMode();
  const { createPoll } = useElection();
  const { sendPollMessage } = useChat();

  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [multipleChoice, setMultipleChoice] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [allowVoteChange, setAllowVoteChange] = useState(true);
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuestion('');
    setOptions(['', '']);
    setMultipleChoice(false);
    setAnonymous(false);
    setAllowVoteChange(true);
    setEndDate('');
    setEndTime('');
    setSubmitting(false);
  }, [open]);

  const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
  const isValid =
    question.trim().length >= 3 &&
    cleanOptions.length >= ELECTION_FIELD_LIMITS.POLL_OPTIONS_MIN;

  const handleAddOption = () => {
    if (options.length >= ELECTION_FIELD_LIMITS.POLL_OPTIONS_MAX) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= ELECTION_FIELD_LIMITS.POLL_OPTIONS_MIN) return;
    setOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleOptionChange = (index: number, value: string) => {
    setOptions((prev) => prev.map((o, i) => (i === index ? value : o)));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValid || submitting) return;
    if (isDemo) {
      triggerReadOnly();
      return;
    }

    const effectiveEndDate = endDate.trim() || defaultFutureDate(7);
    let endTimestampMs: number | undefined;
    if (endDate.trim() && endTime.trim()) {
      const ms = parseLocalDateTimeToMs(`${endDate.trim()}T${endTime.trim()}`);
      if (ms > 0) {
        if (ms <= Date.now()) {
          onToast('error', 'শেষের সময় অবশ্যই বর্তমান সময়ের পরের হতে হবে।');
          return;
        }
        endTimestampMs = ms;
      }
    }

    setSubmitting(true);
    try {
      const poll = await createPoll({
        question: question.trim(),
        options: cleanOptions.map((text, idx) => ({
          id: `opt_${idx + 1}`,
          text,
        })),
        endDate: effectiveEndDate,
        endTimestampMs,
        audience:
          roomId === ChatRoomId.COMMITTEE
            ? PollAudience.COMMITTEE
            : PollAudience.ALL,
        resultVisibility: PollResultVisibility.AFTER_VOTE,
        privacy: anonymous ? PollPrivacy.SECRET : PollPrivacy.PUBLIC,
        allowVoteChange: anonymous ? false : allowVoteChange,
        multipleChoice,
        publishNotice: false,
      });

      await sendPollMessage(roomId, poll.id, poll.question);
      onToast('success', 'চ্যাটে নতুন মতামত জরিপ প্রকাশ করা হয়েছে।');
      onClose();
      onCreated?.();
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'মতামত জরিপ তৈরি করা যায়নি।',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="চ্যাটে পোল তৈরি করুন"
      subtitle={
        roomId === ChatRoomId.COMMITTEE
          ? 'কমিটি চ্যাট · মতামত জরিপ ট্যাবেও যুক্ত হবে'
          : 'সাধারণ চ্যাট · মতামত জরিপ ট্যাবেও যুক্ত হবে'
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Question */}
        <div>
          <label
            htmlFor="chat-poll-question"
            className="mb-1.5 block text-xs font-bold text-[#10231C] dark:text-emerald-50"
          >
            প্রশ্ন <span className="text-rose-600">*</span>
          </label>
          <input
            id="chat-poll-question"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={ELECTION_FIELD_LIMITS.POLL_QUESTION_MAX}
            placeholder="যেমন: আগামী শুক্রবারের সভা কখন হলে ভালো হয়?"
            className="w-full min-h-[46px] rounded-xl border border-[#10231C]/15 bg-[#F8FAF9] px-3.5 text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-50"
          />
        </div>

        {/* Options */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-bold text-[#10231C] dark:text-emerald-50">
              বিকল্পসমূহ ({toBanglaDigits(options.length)}/{toBanglaDigits(ELECTION_FIELD_LIMITS.POLL_OPTIONS_MAX)})
            </span>
            {options.length < ELECTION_FIELD_LIMITS.POLL_OPTIONS_MAX && (
              <button
                type="button"
                onClick={handleAddOption}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>বিকল্প যোগ করুন</span>
              </button>
            )}
          </div>
          <div className="space-y-2">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold tabular-nums text-[#065F46] dark:bg-emerald-900/60 dark:text-emerald-200">
                  {toBanglaDigits(idx + 1)}
                </span>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => handleOptionChange(idx, e.target.value)}
                  maxLength={ELECTION_FIELD_LIMITS.POLL_OPTION_MAX}
                  placeholder={`বিকল্প ${toBanglaDigits(idx + 1)}`}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#10231C]/15 bg-[#F8FAF9] px-3 text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-50"
                />
                {options.length > ELECTION_FIELD_LIMITS.POLL_OPTIONS_MIN && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOption(idx)}
                    aria-label="বিকল্প মুছুন"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6]/70 p-3 dark:border-emerald-800/40 dark:bg-emerald-950/30">
          <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[#10231C] dark:text-emerald-50">
              একাধিক বিকল্প নির্বাচন
            </span>
            <input
              type="checkbox"
              checked={multipleChoice}
              onChange={(e) => setMultipleChoice(e.target.checked)}
              className="h-5 w-5 accent-[#059669]"
            />
          </label>
          <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 border-t border-[#10231C]/8 pt-2 dark:border-emerald-800/40">
            <span className="text-sm font-semibold text-[#10231C] dark:text-emerald-50">
              গোপন ভোট (নাম লুকানো থাকবে)
            </span>
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(e) => setAnonymous(e.target.checked)}
              className="h-5 w-5 accent-[#059669]"
            />
          </label>
          {!anonymous && (
            <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 border-t border-[#10231C]/8 pt-2 dark:border-emerald-800/40">
              <span className="text-sm font-semibold text-[#10231C] dark:text-emerald-50">
                ভোট পরিবর্তনের অনুমতি
              </span>
              <input
                type="checkbox"
                checked={allowVoteChange}
                onChange={(e) => setAllowVoteChange(e.target.checked)}
                className="h-5 w-5 accent-[#059669]"
              />
            </label>
          )}
        </div>

        {/* Optional End Date + Time */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="chat-poll-enddate"
              className="mb-1 block text-xs font-bold text-[#47635A] dark:text-emerald-200/80"
            >
              শেষ তারিখ (ঐচ্ছিক)
            </label>
            <input
              id="chat-poll-enddate"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-[#F8FAF9] px-3 text-sm text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-50"
            />
          </div>
          <div>
            <label
              htmlFor="chat-poll-endtime"
              className="mb-1 block text-xs font-bold text-[#47635A] dark:text-emerald-200/80"
            >
              শেষ সময় (ঐচ্ছিক)
            </label>
            <input
              id="chat-poll-endtime"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              disabled={!endDate}
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-[#F8FAF9] px-3 text-sm text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none disabled:opacity-50 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-50"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!isValid || submitting}
          className={`tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-colors ${
            !isValid || submitting
              ? 'cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-emerald-950/60 dark:text-emerald-200/40'
              : 'bg-[#059669] text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46]'
          }`}
        >
          {submitting ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin" />
          ) : (
            <BarChart3 className="h-4.5 w-4.5" />
          )}
          <span>পোল প্রকাশ করুন</span>
        </button>
      </form>
    </BottomSheet>
  );
}
