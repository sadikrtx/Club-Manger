import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  ChevronRight,
  ListChecks,
  Pin,
  PinOff,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { toBanglaDigits } from '../lib/format';
import type { ChatPinnedItem, ChatRoomRecord } from '../types/chat';

interface ChatPinnedBarProps {
  roomInfo?: ChatRoomRecord;
  uid: string;
  isManager: boolean;
  onJumpToMessage: (messageId: string) => void;
  onUnpin: (messageId: string) => void;
}

export function ChatPinnedBar({
  roomInfo,
  uid,
  isManager,
  onJumpToMessage,
  onUnpin,
}: ChatPinnedBarProps) {
  const [listOpen, setListOpen] = useState(false);

  const pins = useMemo<ChatPinnedItem[]>(() => {
    if (Array.isArray(roomInfo?.pinnedList) && roomInfo.pinnedList.length > 0) {
      return roomInfo.pinnedList;
    }
    if (roomInfo?.pinnedMessageId) {
      return [
        {
          messageId: roomInfo.pinnedMessageId,
          type: 'text',
          text: roomInfo.pinnedText,
          senderUid: '',
          senderName: roomInfo.pinnedSenderName,
          pinnedByUid: roomInfo.pinnedBy,
          pinnedByName: '',
          pinnedAtMs: roomInfo.pinnedAt?.toMillis?.() ?? 0,
        },
      ];
    }
    return [];
  }, [roomInfo]);

  if (pins.length === 0) return null;

  const pinnedPoll = pins.find((p) => p.type === 'poll' && p.pollId);
  const topPin = pins[0];
  const hasMultiple = pins.length > 1;
  const canUnpinItem = (item: ChatPinnedItem) =>
    isManager || (Boolean(uid) && (item.senderUid === uid || item.pinnedByUid === uid));

  return (
    <>
      <div className="z-10 mx-3 mt-1.5 shrink-0 space-y-1 md:mx-0">
        {/* Primary pinned bar (shows latest pinned message or poll) */}
        <div className="flex items-center gap-2 rounded-2xl border border-[#059669]/25 bg-white/95 px-3 py-2 shadow-xs dark:border-emerald-700/50 dark:bg-[#0D241C]/95">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#059669] dark:bg-emerald-950/70 dark:text-emerald-300">
            {topPin.type === 'poll' ? (
              <BarChart3 className="h-4 w-4" />
            ) : (
              <Pin className="h-4 w-4" />
            )}
          </div>
          <button
            type="button"
            onClick={() => onJumpToMessage(topPin.messageId)}
            className="min-w-0 flex-1 text-left"
          >
            <p className="truncate text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
              {topPin.type === 'poll' ? 'পিন করা পোল' : 'পিন করা বার্তা'} · {topPin.senderName}
              {hasMultiple && (
                <span className="ml-1.5 font-semibold text-[#47635A] dark:text-emerald-200/75 tabular-nums">
                  ({toBanglaDigits(pins.length)}টি)
                </span>
              )}
            </p>
            <p className="truncate text-xs text-[#10231C] dark:text-emerald-50">
              {topPin.text}
            </p>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {topPin.type === 'poll' && topPin.pollId && (
              <Link
                to={`/polls/${topPin.pollId}`}
                className="tap-scale inline-flex min-h-[34px] items-center rounded-xl bg-[#059669] px-2.5 text-[11px] font-bold text-white shadow-xs hover:bg-[#065F46]"
              >
                ভোট দিন
              </Link>
            )}
            {hasMultiple && (
              <button
                type="button"
                onClick={() => setListOpen(true)}
                aria-label="সব পিন করা তালিকা দেখুন"
                className="tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-2 text-[11px] font-bold text-[#065F46] dark:border-emerald-700/50 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <ListChecks className="h-3.5 w-3.5" />
                <span>সব</span>
              </button>
            )}
            {canUnpinItem(topPin) && (
              <button
                type="button"
                onClick={() => onUnpin(topPin.messageId)}
                aria-label="পিন সরান"
                className="tap-scale flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[#065F46] hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300"
              >
                <PinOff className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Keep pinned poll visible right beneath top pinned message */}
        {pinnedPoll && pinnedPoll.messageId !== topPin.messageId && (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-300/70 bg-amber-50/90 px-3 py-1.5 shadow-xs dark:border-amber-700/60 dark:bg-amber-950/60">
            <BarChart3 className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
            <button
              type="button"
              onClick={() => onJumpToMessage(pinnedPoll.messageId)}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-[11.5px] font-bold text-amber-900 dark:text-amber-100">
                পিন করা পোল: {pinnedPoll.text}
              </p>
            </button>
            <Link
              to={`/polls/${pinnedPoll.pollId}`}
              className="tap-scale inline-flex min-h-[30px] shrink-0 items-center rounded-lg bg-[#059669] px-2.5 text-[11px] font-bold text-white hover:bg-[#065F46]"
            >
              ভোট দিন
            </Link>
          </div>
        )}
      </div>

      {/* Multiple Pinned Items Sheet */}
      <BottomSheet
        open={listOpen}
        onClose={() => setListOpen(false)}
        title={`পিন করা বার্তা ও পোল (${toBanglaDigits(pins.length)})`}
        subtitle="ট্যাপ করলে সরাসরি সেই বার্তায় চলে যাবে"
      >
        <div className="space-y-2">
          {pins.map((item) => (
            <div
              key={item.messageId}
              className="flex items-start gap-2.5 rounded-2xl border border-[#10231C]/10 bg-[#F8FAF9] p-3 dark:border-emerald-800/40 dark:bg-emerald-950/35"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46] dark:bg-emerald-900/60 dark:text-emerald-200">
                {item.type === 'poll' ? (
                  <BarChart3 className="h-4 w-4" />
                ) : (
                  <Pin className="h-4 w-4" />
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setListOpen(false);
                  onJumpToMessage(item.messageId);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <p className="text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
                  {item.type === 'poll' ? 'পোল' : 'বার্তা'} · {item.senderName}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-[#10231C] dark:text-emerald-50">
                  {item.text}
                </p>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                {item.type === 'poll' && item.pollId && (
                  <Link
                    to={`/polls/${item.pollId}`}
                    onClick={() => setListOpen(false)}
                    className="inline-flex min-h-[34px] items-center rounded-xl bg-[#059669] px-2.5 text-[11px] font-bold text-white"
                  >
                    ভোট দিন
                  </Link>
                )}
                {canUnpinItem(item) && (
                  <button
                    type="button"
                    onClick={() => {
                      onUnpin(item.messageId);
                      if (pins.length <= 1) setListOpen(false);
                    }}
                    aria-label="পিন সরান"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#47635A] hover:text-rose-600 dark:bg-emerald-950 dark:text-emerald-200"
                  >
                    <PinOff className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setListOpen(false);
                    onJumpToMessage(item.messageId);
                  }}
                  aria-label="বার্তায় যান"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#47635A] hover:bg-white dark:text-emerald-200"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </BottomSheet>
    </>
  );
}
