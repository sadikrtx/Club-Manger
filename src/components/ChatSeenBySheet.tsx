import { useEffect } from 'react';
import { Eye, Loader2, X } from 'lucide-react';
import { formatChatTime, dateKeyFromDate } from '../lib/chatTime';
import { formatTimestampBnEn } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';
import { ROLE_META, isClubRole } from '../lib/roles';
import { usePresence } from '../context/PresenceContext';
import { PresenceDot } from './PresenceDot';
import type { ChatSeenDetailsResult, ChatSeenDisplayItem } from '../lib/chatSeen';

interface ChatSeenBySheetProps {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  error: boolean;
  onRetry?: () => void;
  details: ChatSeenDetailsResult | null;
}

function formatSeenTimestamp(seenAt: ChatSeenDisplayItem['seenAt']): string {
  if (!seenAt || typeof seenAt.toDate !== 'function') return '';
  const dt = seenAt.toDate();
  if (dateKeyFromDate(dt) === dateKeyFromDate(new Date())) {
    return formatChatTime(seenAt);
  }
  return formatTimestampBnEn(seenAt);
}

function SeenMemberRow({
  item,
  showTime,
}: {
  item: ChatSeenDisplayItem;
  showTime?: boolean;
}) {
  const { getMemberPresence } = usePresence();
  const roleMeta = isClubRole(item.role) ? ROLE_META[item.role] : ROLE_META.member;
  const initial = (item.name || '?').trim().slice(0, 1);
  const timeStr = showTime ? formatSeenTimestamp(item.seenAt) : '';
  const presence = getMemberPresence({ uid: item.uid, memberId: item.memberId });

  return (
    <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#10231C]/6 bg-[#F8FBFA] px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="relative shrink-0">
          {item.photo ? (
            <img
              src={item.photo}
              alt={item.name}
              className="h-9 w-9 shrink-0 rounded-full border border-white object-cover shadow-xs"
            />
          ) : (
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white text-xs font-bold shadow-xs ${roleMeta.circleBg} ${roleMeta.circleText}`}
            >
              {initial}
            </div>
          )}
          <PresenceDot
            online={presence.online}
            size="xs"
            ring
            className="absolute bottom-0 right-0"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-[#10231C]">{item.name}</p>
          <span
            className={`mt-0.5 inline-block whitespace-nowrap rounded-full px-1.5 py-[1px] text-[10px] font-semibold leading-tight ${roleMeta.badgeBg} ${roleMeta.badgeText}`}
          >
            {roleMeta.label}
          </span>
        </div>
      </div>
      {timeStr && (
        <span className="shrink-0 text-right text-[11px] font-medium text-[#47635A] tabular-nums">
          {timeStr}
        </span>
      )}
    </div>
  );
}

export function ChatSeenBySheet({
  open,
  onClose,
  loading,
  error,
  onRetry,
  details,
}: ChatSeenBySheetProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const seenCount = details?.seen.length ?? 0;
  const unseenCount = details?.unseen.length ?? 0;

  return (
    <div
      className="backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#10231C]/40 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="কারা দেখেছে"
      onClick={onClose}
    >
      <div
        className="sheet-enter flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-[26px] border border-white bg-white p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex shrink-0 justify-center md:hidden" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-[#10231C]/15" />
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#10231C]/8 pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-[#065F46]">
              <Eye className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#10231C]">কারা দেখেছে</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[#47635A] hover:bg-slate-200 hover:text-[#10231C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-0.5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs font-medium text-[#47635A]">
              <Loader2 className="h-5 w-5 animate-spin text-[#059669]" />
              <span>লোড হচ্ছে…</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-8 text-center">
              <p className="text-sm font-medium text-[#47635A]">তথ্য লোড করা যায়নি</p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="tap-scale rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
                >
                  আবার চেষ্টা করুন
                </button>
              )}
            </div>
          ) : details ? (
            <>
              <section>
                <h3 className="mb-2 flex items-center justify-between text-xs font-bold text-[#065F46]">
                  <span>দেখেছে</span>
                  <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 tabular-nums">
                    {toBanglaDigits(seenCount)} জন
                  </span>
                </h3>
                {details.seen.length === 0 ? (
                  <p className="rounded-2xl bg-[#F3F6F5] px-3 py-3 text-center text-xs font-medium text-[#47635A]">
                    এখনো কেউ দেখেনি
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {details.seen.map((item) => (
                      <SeenMemberRow key={item.key} item={item} showTime />
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-2 flex items-center justify-between text-xs font-bold text-[#47635A]">
                  <span>দেখেনি</span>
                  <span className="rounded-full bg-[#F3F6F5] px-2 py-0.5 tabular-nums">
                    {toBanglaDigits(unseenCount)} জন
                  </span>
                </h3>
                {details.unseen.length === 0 ? (
                  <p className="rounded-2xl bg-[#ECFDF5]/60 px-3 py-3 text-center text-xs font-medium text-[#065F46]">
                    সবাই দেখেছে
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {details.unseen.map((item) => (
                      <SeenMemberRow key={item.key} item={item} />
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <p className="py-8 text-center text-xs font-medium text-[#47635A]">তথ্য নেই</p>
          )}
        </div>
      </div>
    </div>
  );
}
