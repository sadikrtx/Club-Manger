import { useEffect, useState } from 'react';
import {
  Armchair,
  Award,
  Bike,
  Bird,
  BookOpen,
  Check,
  Clock,
  Compass,
  Feather,
  Flame,
  Flower2,
  Glasses,
  Handshake,
  KeyRound,
  Leaf,
  Lightbulb,
  PenTool,
  Sailboat,
  Scale,
  Star,
  Sun,
  Target,
  Trophy,
  Umbrella,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import { toBanglaDigits } from '../../lib/format';
import { ElectionStatus } from '../../types/election';

export interface ElectionSymbolMatch {
  Icon: LucideIcon;
  label: string;
  accentClass: string;
  bgClass: string;
}

const SYMBOL_MAP: Array<{
  keys: string[];
  Icon: LucideIcon;
  label: string;
  accentClass: string;
  bgClass: string;
}> = [
  {
    keys: ['তারা', 'তারকা', 'star', '🌟', '⭐'],
    Icon: Star,
    label: 'তারা',
    accentClass: 'text-amber-600 dark:text-amber-300',
    bgClass: 'bg-amber-50 border-amber-200/80 dark:bg-amber-950/50 dark:border-amber-700/50',
  },
  {
    keys: ['সূর্য', 'sun', '☀️', '🌞'],
    Icon: Sun,
    label: 'সূর্য',
    accentClass: 'text-orange-600 dark:text-orange-300',
    bgClass: 'bg-orange-50 border-orange-200/80 dark:bg-orange-950/50 dark:border-orange-700/50',
  },
  {
    keys: ['কলম', 'pen', '✒️', '🖊️', '🖋️'],
    Icon: PenTool,
    label: 'কলম',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
  {
    keys: ['বই', 'book', '📚', '📖'],
    Icon: BookOpen,
    label: 'বই',
    accentClass: 'text-sky-700 dark:text-sky-300',
    bgClass: 'bg-sky-50 border-sky-200/80 dark:bg-sky-950/50 dark:border-sky-700/50',
  },
  {
    keys: ['তালা-চাবি', 'তালা', 'চাবি', 'key', 'lock', '🔑', '🔒'],
    Icon: KeyRound,
    label: 'তালা-চাবি',
    accentClass: 'text-teal-700 dark:text-teal-300',
    bgClass: 'bg-teal-50 border-teal-200/80 dark:bg-teal-950/50 dark:border-teal-700/50',
  },
  {
    keys: ['পাল্লা', 'দাঁড়িপাল্লা', 'scale', '⚖️'],
    Icon: Scale,
    label: 'পাল্লা',
    accentClass: 'text-indigo-700 dark:text-indigo-300',
    bgClass: 'bg-indigo-50 border-indigo-200/80 dark:bg-indigo-950/50 dark:border-indigo-700/50',
  },
  {
    keys: ['ঘড়ি', 'clock', 'watch', '⌚', '🕒'],
    Icon: Clock,
    label: 'ঘড়ি',
    accentClass: 'text-slate-700 dark:text-slate-200',
    bgClass: 'bg-slate-100 border-slate-200 dark:bg-slate-800/70 dark:border-slate-700',
  },
  {
    keys: ['প্রদীপ', 'মোমবাতি', 'আগুন', 'flame', '🔥', '🕯️'],
    Icon: Flame,
    label: 'প্রদীপ',
    accentClass: 'text-amber-700 dark:text-amber-300',
    bgClass: 'bg-amber-50 border-amber-200/80 dark:bg-amber-950/50 dark:border-amber-700/50',
  },
  {
    keys: ['বাতি', 'বাল্ব', 'আলো', 'bulb', '💡'],
    Icon: Lightbulb,
    label: 'আলো',
    accentClass: 'text-amber-600 dark:text-amber-300',
    bgClass: 'bg-amber-50 border-amber-200/80 dark:bg-amber-950/50 dark:border-amber-700/50',
  },
  {
    keys: ['চেয়ার', 'chair', '🪑'],
    Icon: Armchair,
    label: 'চেয়ার',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
  {
    keys: ['ছাতা', 'umbrella', '☂️', '☔'],
    Icon: Umbrella,
    label: 'ছাতা',
    accentClass: 'text-cyan-700 dark:text-cyan-300',
    bgClass: 'bg-cyan-50 border-cyan-200/80 dark:bg-cyan-950/50 dark:border-cyan-700/50',
  },
  {
    keys: ['গোলাপ', 'শাপলা', 'ফুল', 'flower', '🌹', '🪷', '🌸'],
    Icon: Flower2,
    label: 'ফুল',
    accentClass: 'text-rose-600 dark:text-rose-300',
    bgClass: 'bg-rose-50 border-rose-200/80 dark:bg-rose-950/50 dark:border-rose-700/50',
  },
  {
    keys: ['পাতা', 'গাছ', 'সবুজ', 'leaf', '🌿', '🌳'],
    Icon: Leaf,
    label: 'সবুজ পাতা',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
  {
    keys: ['নৌকা', 'boat', '⛵'],
    Icon: Sailboat,
    label: 'নৌকা',
    accentClass: 'text-sky-700 dark:text-sky-300',
    bgClass: 'bg-sky-50 border-sky-200/80 dark:bg-sky-950/50 dark:border-sky-700/50',
  },
  {
    keys: ['সাইকেল', 'বাইসাইকেল', 'bike', '🚲'],
    Icon: Bike,
    label: 'সাইকেল',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
  {
    keys: ['করমর্দন', 'হাত', 'handshake', '🤝'],
    Icon: Handshake,
    label: 'সম্প্রীতি',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
  {
    keys: ['চশমা', 'glasses', '👓'],
    Icon: Glasses,
    label: 'চশমা',
    accentClass: 'text-slate-700 dark:text-slate-200',
    bgClass: 'bg-slate-100 border-slate-200 dark:bg-slate-800/70 dark:border-slate-700',
  },
  {
    keys: ['ফুটবল', 'বল', 'খেলা', '⚽'],
    Icon: Target,
    label: 'ক্রীড়া',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
  {
    keys: ['লক্ষ্য', 'তীর', 'target', '🎯'],
    Icon: Target,
    label: 'লক্ষ্য',
    accentClass: 'text-rose-700 dark:text-rose-300',
    bgClass: 'bg-rose-50 border-rose-200/80 dark:bg-rose-950/50 dark:border-rose-700/50',
  },
  {
    keys: ['ট্রফি', 'কাপ', 'trophy', '🏆'],
    Icon: Trophy,
    label: 'ট্রফি',
    accentClass: 'text-amber-600 dark:text-amber-300',
    bgClass: 'bg-amber-50 border-amber-200/80 dark:bg-amber-950/50 dark:border-amber-700/50',
  },
  {
    keys: ['কবুতর', 'পাখি', 'bird', '🕊️'],
    Icon: Bird,
    label: 'কবুতর',
    accentClass: 'text-sky-700 dark:text-sky-300',
    bgClass: 'bg-sky-50 border-sky-200/80 dark:bg-sky-950/50 dark:border-sky-700/50',
  },
  {
    keys: ['পালক', 'কলম-দোয়াত', 'feather'],
    Icon: Feather,
    label: 'পালক',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
  {
    keys: ['কম্পাস', 'দিকনির্দেশক', 'compass', '🧭'],
    Icon: Compass,
    label: 'কম্পাস',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  },
];

export const ELECTION_SYMBOL_PRESETS = [
  { value: 'তারা', label: 'তারা' },
  { value: 'সূর্য', label: 'সূর্য' },
  { value: 'কলম', label: 'কলম' },
  { value: 'বই', label: 'বই' },
  { value: 'তালা-চাবি', label: 'তালা-চাবি' },
  { value: 'পাল্লা', label: 'পাল্লা' },
  { value: 'ঘড়ি', label: 'ঘড়ি' },
  { value: 'প্রদীপ', label: 'প্রদীপ' },
  { value: 'চেয়ার', label: 'চেয়ার' },
  { value: 'ছাতা', label: 'ছাতা' },
  { value: 'গোলাপ', label: 'গোলাপ' },
  { value: 'ফুটবল', label: 'ফুটবল' },
] as const;

export function resolveElectionSymbol(symbol?: string | null): ElectionSymbolMatch {
  const clean = (symbol || '').trim();
  const lower = clean.toLowerCase();
  for (const entry of SYMBOL_MAP) {
    if (entry.keys.some((k) => lower === k.toLowerCase() || lower.includes(k.toLowerCase()))) {
      return {
        Icon: entry.Icon,
        label: clean && !/^\p{Emoji_Presentation}|\uFE0F/u.test(clean) ? clean : entry.label,
        accentClass: entry.accentClass,
        bgClass: entry.bgClass,
      };
    }
  }
  return {
    Icon: Award,
    label: clean || 'প্রতীক',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-700/50',
  };
}

export function ElectionSymbolEmblem({
  symbol,
  size = 'md',
  showLabel = true,
  layout = 'inline',
}: {
  symbol?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  layout?: 'inline' | 'stacked';
}) {
  const { Icon, label, accentClass, bgClass } = resolveElectionSymbol(symbol);
  const boxDims =
    size === 'xs'
      ? 'h-7 w-7 rounded-lg'
      : size === 'sm'
        ? 'h-9 w-9 rounded-xl'
        : size === 'lg'
          ? 'h-12 w-12 rounded-2xl'
          : 'h-10 w-10 rounded-xl';
  const iconDims =
    size === 'xs'
      ? 'h-3.5 w-3.5'
      : size === 'sm'
        ? 'h-4 w-4'
        : size === 'lg'
          ? 'h-6 w-6'
          : 'h-5 w-5';

  if (layout === 'stacked') {
    return (
      <div className="flex shrink-0 flex-col items-center gap-1 text-center">
        <span
          className={`flex items-center justify-center border ${boxDims} ${bgClass} ${accentClass}`}
          title={label}
        >
          <Icon className={iconDims} strokeWidth={2} />
        </span>
        {showLabel && (
          <span className="max-w-[74px] truncate text-[11px] font-bold leading-tight text-[#47635A] dark:text-emerald-200/80">
            {label}
          </span>
        )}
      </div>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <span
        className={`flex items-center justify-center border ${boxDims} ${bgClass} ${accentClass}`}
        title={label}
      >
        <Icon className={iconDims} strokeWidth={2} />
      </span>
      {showLabel && (
        <span className="max-w-[96px] truncate text-xs font-bold text-[#47635A] dark:text-emerald-200/85">
          {label}
        </span>
      )}
    </span>
  );
}

export function TurnoutProgressRing({
  percent,
  size = 64,
  strokeWidth = 6,
  tone = 'emerald',
  sublabel,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'emerald' | 'gold' | 'light';
  sublabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const trackColor =
    tone === 'light'
      ? 'stroke-white/20'
      : tone === 'gold'
        ? 'stroke-amber-100 dark:stroke-amber-950/60'
        : 'stroke-emerald-100 dark:stroke-emerald-950/70';
  const ringColor =
    tone === 'light'
      ? 'stroke-amber-300'
      : tone === 'gold'
        ? 'stroke-amber-500'
        : 'stroke-[#059669]';
  const textColor =
    tone === 'light'
      ? 'text-white'
      : 'text-[#10231C] dark:text-emerald-50';

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`ভোট পড়েছে ${toBanglaDigits(clamped)} শতাংশ`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className={trackColor}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${ringColor} transition-[stroke-dashoffset] duration-700 ease-out`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={`text-[13px] font-bold tabular-nums ${textColor}`}>
          {toBanglaDigits(clamped)}%
        </span>
        {sublabel && (
          <span className="mt-0.5 text-[9px] font-semibold text-[#47635A] dark:text-emerald-200/75">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function getElectionStatusBadgeMeta(status: ElectionStatus): {
  label: string;
  className: string;
  dotClass: string;
  pulse?: boolean;
} {
  switch (status) {
    case ElectionStatus.VOTING:
      return {
        label: 'চলমান',
        className:
          'border border-emerald-200/90 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/70 dark:text-emerald-200',
        dotClass: 'bg-emerald-500',
        pulse: true,
      };
    case ElectionStatus.NOMINATION:
      return {
        label: 'মনোনয়ন চলছে',
        className:
          'border border-amber-200/90 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-200',
        dotClass: 'bg-amber-500',
      };
    case ElectionStatus.UPCOMING:
      return {
        label: 'আসন্ন',
        className:
          'border border-sky-200/90 bg-sky-50 text-sky-800 dark:border-sky-700/60 dark:bg-sky-950/60 dark:text-sky-200',
        dotClass: 'bg-sky-500',
      };
    case ElectionStatus.PUBLISHED:
      return {
        label: 'সমাপ্ত',
        className:
          'border border-slate-200 bg-slate-100 text-slate-700 dark:border-emerald-800/40 dark:bg-emerald-950/60 dark:text-emerald-200',
        dotClass: 'bg-emerald-600',
      };
    case ElectionStatus.CANCELLED:
      return {
        label: 'বাতিল',
        className:
          'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-200',
        dotClass: 'bg-rose-500',
      };
  }
}

export function ElectionStatusBadge({
  status,
  inverted = false,
}: {
  status: ElectionStatus;
  inverted?: boolean;
}) {
  const meta = getElectionStatusBadgeMeta(status);
  if (inverted) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-xs">
        <span className="relative flex h-2 w-2">
          {meta.pulse && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-80" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              status === ElectionStatus.VOTING
                ? 'bg-emerald-300'
                : status === ElectionStatus.PUBLISHED
                  ? 'bg-amber-300'
                  : 'bg-white'
            }`}
          />
        </span>
        <span>{meta.label}</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.className}`}
    >
      <span className="relative flex h-2 w-2">
        {meta.pulse && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${meta.dotClass}`}
          />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${meta.dotClass}`} />
      </span>
      <span>{meta.label}</span>
    </span>
  );
}

export function ElectionCountdown({
  targetMs,
  label,
}: {
  targetMs: number;
  label: string;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!targetMs || targetMs <= Date.now()) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetMs]);

  const diff = Math.max(0, targetMs - nowMs);
  if (!targetMs || diff <= 0) {
    return null;
  }

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const blocks = [
    { val: String(days).padStart(2, '0'), unit: 'দিন' },
    { val: String(hours).padStart(2, '0'), unit: 'ঘণ্টা' },
    { val: String(minutes).padStart(2, '0'), unit: 'মিনিট' },
    { val: String(seconds).padStart(2, '0'), unit: 'সেকেন্ড' },
  ];

  return (
    <div className="rounded-2xl border border-amber-300/25 bg-black/20 px-3.5 py-2.5 backdrop-blur-xs">
      <p className="text-[11px] font-semibold tracking-wide text-amber-200">{label}</p>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5 sm:gap-2">
        {blocks.map((b) => (
          <div
            key={b.unit}
            className="flex flex-col items-center rounded-xl border border-white/10 bg-white/10 px-1.5 py-1.5 text-center"
          >
            <span className="text-base font-bold leading-none tabular-nums text-white sm:text-lg">
              {toBanglaDigits(b.val)}
            </span>
            <span className="mt-0.5 text-[10px] font-medium text-emerald-100/85">
              {b.unit}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ElectionTimeline({
  status,
  hasCandidates,
}: {
  status: ElectionStatus;
  hasCandidates: boolean;
}) {
  if (status === ElectionStatus.CANCELLED) {
    return null;
  }

  // Stage indices: 0 = মনোনয়ন, 1 = প্রচারণা, 2 = ভোট, 3 = ফলাফল
  let activeStage = 0;
  let allDone = false;

  if (status === ElectionStatus.UPCOMING) {
    activeStage = 0;
  } else if (status === ElectionStatus.NOMINATION) {
    activeStage = hasCandidates ? 1 : 0;
  } else if (status === ElectionStatus.VOTING) {
    activeStage = 2;
  } else if (status === ElectionStatus.PUBLISHED) {
    activeStage = 3;
    allDone = true;
  }

  const stages = [
    { key: 'nomination', label: 'মনোনয়ন' },
    { key: 'campaign', label: 'প্রচারণা' },
    { key: 'voting', label: 'ভোট' },
    { key: 'result', label: 'ফলাফল' },
  ];

  return (
    <div className="list-card rounded-2xl px-4 py-3.5">
      <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
        {stages.map((st, idx) => {
          const isCompleted = allDone ? true : idx < activeStage;
          const isCurrent = !allDone && idx === activeStage;
          return (
            <div key={st.key} className="relative flex flex-col items-center text-center">
              {idx < stages.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`absolute left-[calc(50%+14px)] top-3.5 hidden h-0.5 w-[calc(100%-22px)] sm:block ${
                    idx < activeStage || allDone
                      ? 'bg-emerald-500'
                      : 'bg-slate-200 dark:bg-emerald-950'
                  }`}
                />
              )}
              <div
                className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                  isCompleted
                    ? 'bg-[#059669] text-white'
                    : isCurrent
                      ? 'border-2 border-amber-500 bg-amber-50 text-amber-800 ring-4 ring-amber-400/20 dark:bg-amber-950 dark:text-amber-200'
                      : 'border border-slate-200 bg-slate-50 text-slate-400 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200/40'
                }`}
              >
                {isCompleted ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                ) : (
                  <span className="tabular-nums">{toBanglaDigits(idx + 1)}</span>
                )}
              </div>
              <span
                className={`mt-1.5 text-[11px] font-bold leading-tight sm:text-xs ${
                  isCompleted || isCurrent
                    ? 'text-[#10231C] dark:text-emerald-50'
                    : 'text-[#47635A]/65 dark:text-emerald-200/50'
                }`}
              >
                {st.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function buildReceiptReference(electionId: string, uid?: string): string {
  const source = `${electionId}_${uid || 'voter'}`;
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) {
    hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  }
  const code = hash.toString(16).toUpperCase().padStart(6, '0').slice(0, 6);
  const prefix = electionId.replace(/[^a-zA-Z0-9]/g, '').slice(-3).toUpperCase() || 'ELC';
  return `CM-${prefix}-${code}`;
}

export function ElectionIconChip() {
  return <Vote className="h-4 w-4 text-[#059669]" />;
}
