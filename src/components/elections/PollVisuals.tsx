import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  MessageCircle,
  Newspaper,
  Share2,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BottomSheet } from '../BottomSheet';
import { formatDateShortBnEn } from '../../lib/datetime';
import { toBanglaDigits } from '../../lib/format';
import {
  isPollEnded,
  parseLocalDateEndMs,
  type PollRecord,
} from '../../types/election';

export interface PollVoterAvatarEntry {
  uid: string;
  name: string;
  photoUrl?: string | null;
  optionId: string;
  optionText: string;
}

export function parsePollOptionIds(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function encodePollOptionIds(ids: string[]): string {
  return Array.from(new Set(ids.map((s) => s.trim()).filter(Boolean))).join(',');
}

export function isPollMultiSelect(poll: PollRecord | null | undefined): boolean {
  if (!poll) return false;
  return Boolean((poll as PollRecord & { allowMultiple?: boolean }).allowMultiple);
}

export function getPollEndMs(
  poll: Pick<PollRecord, 'endTimestamp' | 'endDate'>,
): number {
  if (poll.endTimestamp) {
    try {
      return poll.endTimestamp.toMillis();
    } catch {
      return parseLocalDateEndMs(poll.endDate);
    }
  }
  return parseLocalDateEndMs(poll.endDate);
}

export function getPollCountdownText(
  poll: Pick<PollRecord, 'status' | 'endTimestamp' | 'endDate'>,
  nowMs = Date.now(),
): { label: string; ended: boolean; urgent: boolean } {
  if (isPollEnded(poll, nowMs)) {
    return { label: 'শেষ হয়েছে', ended: true, urgent: false };
  }
  const endMs = getPollEndMs(poll);
  if (!endMs) {
    return { label: 'চলমান', ended: false, urgent: false };
  }
  const diffMs = Math.max(0, endMs - nowMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 1) {
    return {
      label: `বাকি ${toBanglaDigits(days)} দিন`,
      ended: false,
      urgent: days <= 1,
    };
  }
  if (hours >= 1) {
    return {
      label: `বাকি ${toBanglaDigits(hours)} ঘণ্টা`,
      ended: false,
      urgent: true,
    };
  }
  if (minutes >= 1) {
    return {
      label: `বাকি ${toBanglaDigits(minutes)} মিনিট`,
      ended: false,
      urgent: true,
    };
  }
  return { label: 'শীঘ্রই শেষ', ended: false, urgent: true };
}

export function getPollShareUrl(pollId: string): string {
  const isDemo =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/demo' || window.location.pathname.startsWith('/demo/'));
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${isDemo ? '/demo' : ''}/polls/${pollId}`;
}

export function buildPollShareMessage(
  poll: Pick<PollRecord, 'id' | 'question' | 'endDate' | 'options'>,
  totalVotes?: number,
): string {
  const lines = [
    `মতামত জরিপ: ${poll.question}`,
    ...poll.options.map((o, i) => `${toBanglaDigits(i + 1)}. ${o.text}`),
    `শেষ তারিখ: ${formatDateShortBnEn(poll.endDate)}${
      typeof totalVotes === 'number' && totalVotes > 0
        ? ` · মোট ভোট: ${toBanglaDigits(totalVotes)}`
        : ''
    }`,
    `ভোট দিন: ${getPollShareUrl(poll.id)}`,
  ];
  return lines.join('\n');
}

export function PollStatusBadge({
  ended,
  compact = false,
}: {
  ended: boolean;
  compact?: boolean;
}) {
  if (ended) {
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-50 font-bold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-200 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        <span>শেষ</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50 font-bold text-[#065F46] dark:border-emerald-700/60 dark:bg-emerald-950/70 dark:text-emerald-200 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      }`}
    >
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <span>চলমান</span>
    </span>
  );
}

export function PollCountdownBadge({
  poll,
}: {
  poll: Pick<PollRecord, 'status' | 'endTimestamp' | 'endDate'>;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (isPollEnded(poll)) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, [poll]);

  const info = getPollCountdownText(poll, nowMs);

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums ${
        info.ended
          ? 'text-[#47635A] dark:text-emerald-200/70'
          : info.urgent
            ? 'text-amber-700 dark:text-amber-300'
            : 'text-[#47635A] dark:text-emerald-200/80'
      }`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>{info.label}</span>
    </span>
  );
}

const AVATAR_TINTS = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-100',
  'bg-teal-100 text-teal-800 dark:bg-teal-900/70 dark:text-teal-100',
  'bg-amber-100 text-amber-800 dark:bg-amber-900/70 dark:text-amber-100',
  'bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-100',
  'bg-rose-100 text-rose-800 dark:bg-rose-900/70 dark:text-rose-100',
];

function MiniVoterCircle({
  name,
  photoUrl,
  sizeClass = 'h-7 w-7 text-[11px]',
  colorIdx = 0,
}: {
  name: string;
  photoUrl?: string | null;
  sizeClass?: string;
  colorIdx?: number;
}) {
  const [broken, setBroken] = useState(false);
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  const tint = AVATAR_TINTS[colorIdx % AVATAR_TINTS.length];

  if (photoUrl && !broken) {
    return (
      <img
        src={photoUrl}
        alt={name}
        width={28}
        height={28}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={`${sizeClass} shrink-0 rounded-full border-2 border-white object-cover dark:border-[#0B1F17]`}
      />
    );
  }
  return (
    <span
      className={`${sizeClass} ${tint} inline-flex shrink-0 items-center justify-center rounded-full border-2 border-white font-bold dark:border-[#0B1F17]`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

export function PollVoterAvatarsRow({
  voters,
  maxShown = 6,
  onOpenSheet,
}: {
  voters: PollVoterAvatarEntry[];
  maxShown?: number;
  onOpenSheet: () => void;
}) {
  if (voters.length === 0) return null;
  const shown = voters.slice(0, maxShown);
  const remaining = Math.max(0, voters.length - shown.length);

  return (
    <button
      type="button"
      onClick={onOpenSheet}
      className="tap-scale flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6]/70 px-3 py-2 text-left transition-colors hover:border-[#059669]/35 hover:bg-emerald-50/50 dark:border-emerald-800/40 dark:bg-emerald-950/35 dark:hover:border-emerald-600/50"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex -space-x-2">
          {shown.map((v, idx) => (
            <MiniVoterCircle
              key={`${v.uid}-${v.optionId}-${idx}`}
              name={v.name}
              photoUrl={v.photoUrl}
              colorIdx={idx}
            />
          ))}
          {remaining > 0 && (
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#065F46] text-[10px] font-bold tabular-nums text-white dark:border-[#0B1F17]">
              +{toBanglaDigits(remaining)}
            </span>
          )}
        </div>
        <span className="truncate text-xs font-bold text-[#10231C] dark:text-emerald-50">
          {toBanglaDigits(voters.length)} জন ভোট দিয়েছেন
        </span>
      </div>
      <span className="shrink-0 text-xs font-bold text-[#065F46] dark:text-emerald-300">
        তালিকা দেখুন
      </span>
    </button>
  );
}

export function PollVotersSheet({
  open,
  onClose,
  question,
  rows,
  voters,
}: {
  open: boolean;
  onClose: () => void;
  question: string;
  rows: Array<{ optionId: string; optionText: string; votes: number; percent: number }>;
  voters: PollVoterAvatarEntry[];
}) {
  const [filterOptionId, setFilterOptionId] = useState<string>('all');

  useEffect(() => {
    if (open) setFilterOptionId('all');
  }, [open]);

  const filtered =
    filterOptionId === 'all'
      ? voters
      : voters.filter((v) => parsePollOptionIds(v.optionId).includes(filterOptionId));

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="ভোটদাতাদের তালিকা"
      subtitle={question}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterOptionId('all')}
            className={`min-h-[34px] rounded-full px-3 text-xs font-bold transition-colors ${
              filterOptionId === 'all'
                ? 'bg-[#065F46] text-white'
                : 'border border-[#10231C]/12 bg-white text-[#47635A] dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            সবাই ({toBanglaDigits(voters.length)})
          </button>
          {rows.map((r) => (
            <button
              key={r.optionId}
              type="button"
              onClick={() => setFilterOptionId(r.optionId)}
              className={`min-h-[34px] max-w-full rounded-full px-3 text-xs font-bold transition-colors ${
                filterOptionId === r.optionId
                  ? 'bg-[#065F46] text-white'
                  : 'border border-[#10231C]/12 bg-white text-[#47635A] dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-200'
              }`}
            >
              <span className="inline-block max-w-[160px] truncate align-bottom">
                {r.optionText}
              </span>{' '}
              ({toBanglaDigits(r.votes)})
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] px-4 py-6 text-sm text-[#47635A] dark:border-emerald-800/40 dark:bg-emerald-950/30 dark:text-emerald-200/75">
            <Users className="h-4 w-4" />
            <span>এই বিকল্পে এখনো কোনো ভোট পড়েনি।</span>
          </div>
        ) : (
          <ul className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/10 bg-white dark:divide-emerald-800/40 dark:border-emerald-800/40 dark:bg-[#0F2920]">
            {filtered.map((v, idx) => (
              <li
                key={`${v.uid}-${idx}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <MiniVoterCircle
                    name={v.name}
                    photoUrl={v.photoUrl}
                    sizeClass="h-9 w-9 text-xs"
                    colorIdx={idx}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#10231C] dark:text-emerald-50">
                      {v.name}
                    </p>
                    <p className="truncate text-xs text-[#47635A] dark:text-emerald-200/75">
                      {v.optionText}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}

export function PollShareActions({
  poll,
  totalVotes,
  onToast,
}: {
  poll: Pick<PollRecord, 'id' | 'question' | 'endDate' | 'options'>;
  totalVotes?: number;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const copyText = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  const handleCopyLink = async () => {
    const url = getPollShareUrl(poll.id);
    const ok = await copyText(url);
    if (ok) {
      setCopied(true);
      onToast('success', 'জরিপের লিংক কপি হয়েছে।');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onToast('error', 'লিংক কপি করা যায়নি।');
    }
  };

  const handleShareToFeed = async () => {
    const msg = buildPollShareMessage(poll, totalVotes);
    const ok = await copyText(msg);
    onToast(
      'success',
      ok ? 'জরিপের তথ্য কপি হয়েছে — ফিডে পেস্ট করে পোস্ট করুন।' : 'ফিড খোলা হচ্ছে।',
    );
    navigate('/feed');
  };

  const handleShareToChat = async () => {
    const msg = buildPollShareMessage(poll, totalVotes);
    const ok = await copyText(msg);
    onToast(
      'success',
      ok ? 'জরিপের তথ্য কপি হয়েছে — চ্যাটে পেস্ট করে পাঠান।' : 'চ্যাট খোলা হচ্ছে।',
    );
    navigate('/chat/general');
  };

  const handleNativeShare = async () => {
    const url = getPollShareUrl(poll.id);
    const text = buildPollShareMessage(poll, totalVotes);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: poll.question, text, url });
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    void handleCopyLink();
  };

  return (
    <div className="list-card rounded-2xl p-3.5">
      <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[#47635A] dark:text-emerald-200/80">
        <Share2 className="h-3.5 w-3.5 text-[#065F46] dark:text-emerald-400" />
        <span>শেয়ার করুন</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => void handleShareToFeed()}
          className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-2.5 text-xs font-bold text-[#10231C] transition-colors hover:border-[#059669]/40 hover:bg-emerald-50/70 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-50"
        >
          <Newspaper className="h-4 w-4 shrink-0 text-[#065F46] dark:text-emerald-300" />
          <span className="truncate">ফিডে শেয়ার</span>
        </button>
        <button
          type="button"
          onClick={() => void handleShareToChat()}
          className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-2.5 text-xs font-bold text-[#10231C] transition-colors hover:border-[#059669]/40 hover:bg-emerald-50/70 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-50"
        >
          <MessageCircle className="h-4 w-4 shrink-0 text-[#065F46] dark:text-emerald-300" />
          <span className="truncate">চ্যাটে শেয়ার</span>
        </button>
        <button
          type="button"
          onClick={() => void handleNativeShare()}
          className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-2.5 text-xs font-bold text-[#10231C] transition-colors hover:border-[#059669]/40 hover:bg-emerald-50/70 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-50"
        >
          {copied ? (
            <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
          ) : (
            <Copy className="h-4 w-4 shrink-0 text-[#065F46] dark:text-emerald-300" />
          )}
          <span className="truncate">{copied ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
        </button>
      </div>
    </div>
  );
}
