import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  BarChart3,
  CornerUpLeft,
  Eye,
  Image as ImageIcon,
  MoreVertical,
  Pin,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { UniversalReportPayload } from '../types/feed';
import { ROLE_META, isClubRole } from '../lib/roles';
import { toBanglaDigits } from '../lib/format';
import { formatChatTime } from '../lib/chatTime';
import { PresenceDot } from './PresenceDot';
import {
  ChatMessageType,
  DELETED_MESSAGE_TEXT,
  type ChatMessageRecord,
  type PendingChatMessage,
} from '../types/chat';

function highlightMatches(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded bg-amber-200 px-0.5 text-[#10231C]">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

interface ChatBubbleProps {
  message: ChatMessageRecord;
  isOwn: boolean;
  showSenderInfo: boolean;
  senderPhoto?: string;
  senderOnline?: boolean;
  replyDeleted: boolean;
  photoUrl?: string;
  onLoadPhoto: () => void;
  onOpenPhoto: (url: string, caption: string) => void;
  onOpenReport?: (payload: UniversalReportPayload) => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenActions: (message: ChatMessageRecord) => void;
  onQuickReply: (message: ChatMessageRecord) => void;
  highlighted?: boolean;
  searchQuery?: string;
  bubbleRef?: (el: HTMLElement | null) => void;
  onOpenSeenBy?: (message: ChatMessageRecord) => void;
}

function parseChatReport(raw?: string): UniversalReportPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as UniversalReportPayload;
    return parsed && parsed.reportType && parsed.title ? parsed : null;
  } catch {
    return null;
  }
}

export function ChatBubble({
  message,
  isOwn,
  showSenderInfo,
  senderPhoto,
  senderOnline,
  replyDeleted,
  photoUrl,
  onLoadPhoto,
  onOpenPhoto,
  onOpenReport,
  onJumpToMessage,
  onOpenActions,
  onQuickReply,
  highlighted = false,
  searchQuery = '',
  bubbleRef,
  onOpenSeenBy,
}: ChatBubbleProps) {
  const reportPayload = parseChatReport(message.reportJson);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const didLongPress = useRef(false);
  const [swipeOffset, setSwipeOffset] = useState(0);

  useEffect(() => {
    if (message.hasPhoto && !message.deleted && !photoUrl) {
      onLoadPhoto();
    }
  }, [message.hasPhoto, message.deleted, photoUrl, onLoadPhoto]);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        window.clearTimeout(longPressTimer.current);
      }
    };
  }, []);

  if (message.type === ChatMessageType.SYSTEM) {
    return (
      <div className="my-2 flex justify-center px-4">
        <span className="max-w-[90%] rounded-full bg-white/75 px-3 py-1 text-center text-[11px] font-medium text-[#47635A] border border-white/80">
          {message.text}
        </span>
      </div>
    );
  }

  const roleMeta = isClubRole(message.senderRole) ? ROLE_META[message.senderRole] : null;
  const senderInitial = (message.senderName || '?').trim().slice(0, 1);
  const timeText = formatChatTime(message.createdAt);

  const clearLongPress = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (message.deleted) return;
    const t = e.touches[0];
    touchStartX.current = t.clientX;
    touchStartY.current = t.clientY;
    didLongPress.current = false;
    longPressTimer.current = window.setTimeout(() => {
      didLongPress.current = true;
      onOpenActions(message);
    }, 480);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartX.current;
    const dy = t.clientY - touchStartY.current;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      clearLongPress();
    }
    if (Math.abs(dx) > Math.abs(dy) && dx > 6 && dx < 72) {
      setSwipeOffset(dx * 0.65);
    }
  };

  const handleTouchEnd = () => {
    clearLongPress();
    if (swipeOffset >= 32 && !message.deleted && !didLongPress.current) {
      onQuickReply(message);
    }
    setSwipeOffset(0);
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const replyPreview = replyDeleted ? DELETED_MESSAGE_TEXT : message.replyToText || 'বার্তা';

  return (
    <div
      id={`chat-msg-${message.id}`}
      ref={bubbleRef}
      className={`group flex w-full items-end gap-2 transition-colors ${
        isOwn ? 'justify-end' : 'justify-start'
      } ${highlighted ? 'rounded-2xl bg-emerald-100/75 p-1 -mx-1' : ''}`}
    >
      {/* Others' avatar */}
      {!isOwn && (
        <div className="w-8 shrink-0">
          {showSenderInfo ? (
            <div className="relative inline-flex">
              {senderPhoto ? (
                <img
                  src={senderPhoto}
                  alt={message.senderName}
                  className="h-8 w-8 rounded-full border border-white object-cover shadow-xs"
                />
              ) : (
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full border border-white text-xs font-bold shadow-xs ${
                    roleMeta ? `${roleMeta.circleBg} ${roleMeta.circleText}` : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {senderInitial}
                </div>
              )}
              {senderOnline !== undefined && (
                <PresenceDot
                  online={senderOnline}
                  size="xs"
                  ring
                  className="absolute -bottom-0.5 -right-0.5"
                />
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Action trigger (own message, left side) */}
      {isOwn && !message.deleted && (
        <button
          type="button"
          onClick={() => onOpenActions(message)}
          aria-label="বার্তার অপশন"
          className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#47635A]/60 transition-colors hover:bg-white/80 hover:text-[#10231C] focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      )}

      {/* Bubble column */}
      <div
        className={`relative max-w-[82%] min-w-0 sm:max-w-[74%] ${
          isOwn ? 'items-end' : 'items-start'
        } flex flex-col`}
        style={swipeOffset > 0 ? { transform: `translateX(${swipeOffset}px)` } : undefined}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {swipeOffset > 18 && (
          <div className="pointer-events-none absolute -left-8 top-1/2 -translate-y-1/2 text-emerald-600">
            <CornerUpLeft className="h-4 w-4" />
          </div>
        )}

        {/* Sender name + role badge on EVERY message */}
        {!message.deleted && (
          <div
            className={`mb-0.5 flex flex-wrap items-center gap-1.5 ${
              isOwn ? 'mr-1 justify-end' : 'ml-1 justify-start'
            }`}
          >
            {!isOwn && showSenderInfo && (
              <span className="inline-flex items-center gap-1 truncate text-[12px] font-semibold text-[#10231C]">
                {senderOnline !== undefined && <PresenceDot online={senderOnline} size="xs" />}
                <span>{message.senderName}</span>
              </span>
            )}
            {roleMeta && (
              <span
                className={`whitespace-nowrap rounded-full px-1.5 py-[1px] text-[10px] font-semibold leading-tight ${roleMeta.badgeBg} ${roleMeta.badgeText}`}
              >
                {roleMeta.label}
              </span>
            )}
          </div>
        )}

        {/* Bubble body — solid emerald (own) / white 80% semi-solid (others), NO blur */}
        <div
          className={`relative min-w-[76px] overflow-hidden break-words px-3 py-2 text-[14.5px] leading-snug shadow-xs ${
            isOwn
              ? 'rounded-[18px] rounded-br-[5px] bg-[#059669] text-white'
              : 'rounded-[18px] rounded-bl-[5px] border border-white/95 bg-white/80 text-[#10231C]'
          } ${message.deleted ? 'opacity-80' : ''}`}
        >
          {/* Quoted reply */}
          {!message.deleted && message.replyToId && (
            <button
              type="button"
              onClick={() => onJumpToMessage(message.replyToId)}
              className={`mb-1.5 block w-full rounded-xl border-l-2 px-2.5 py-1.5 text-left text-[12px] transition-opacity hover:opacity-90 ${
                isOwn
                  ? 'border-white/85 bg-[#065F46]/65 text-emerald-50'
                  : 'border-emerald-500 bg-emerald-50/90 text-[#10231C]'
              }`}
            >
              <p className={`truncate text-[11px] font-bold ${isOwn ? 'text-white' : 'text-emerald-700'}`}>
                {message.replyToSenderName || 'বার্তা'}
              </p>
              <p className={`truncate ${replyDeleted ? 'italic opacity-80' : 'opacity-90'}`}>
                {replyPreview}
              </p>
            </button>
          )}

          {/* Deleted placeholder */}
          {message.deleted ? (
            <div
              className={`flex items-center gap-1.5 text-[13px] italic ${
                isOwn ? 'text-emerald-50' : 'text-[#47635A]'
              }`}
            >
              <Ban className="h-3.5 w-3.5 shrink-0" />
              <span>{DELETED_MESSAGE_TEXT}</span>
            </div>
          ) : (
            <>
              {/* Photo / Chart Image Card attachment */}
              {message.hasPhoto && (
                <div className={message.text ? 'mb-1.5' : ''}>
                  {photoUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (reportPayload && onOpenReport) {
                          onOpenReport(reportPayload);
                        } else {
                          onOpenPhoto(photoUrl, message.text);
                        }
                      }}
                      className="block overflow-hidden rounded-xl text-left"
                    >
                      <img
                        src={photoUrl}
                        alt={message.text || 'চার্ট রিপোর্ট'}
                        className={`w-full rounded-xl object-contain ${
                          reportPayload ? 'max-h-72 max-w-[300px] bg-white' : 'max-h-64 min-w-[160px] max-w-[260px] object-cover'
                        }`}
                      />
                      {reportPayload && (
                        <div className="mt-1 flex items-center justify-center gap-1.5 rounded-lg bg-black/15 px-2.5 py-1 text-[11px] font-bold">
                          <BarChart3 className="h-3.5 w-3.5" />
                          <span>রিপোর্ট খুলুন</span>
                        </div>
                      )}
                    </button>
                  ) : (
                    <div
                      className={`flex h-36 w-[200px] items-center justify-center rounded-xl text-xs ${
                        isOwn ? 'bg-[#065F46]/60 text-emerald-50' : 'bg-slate-100 text-[#47635A]'
                      }`}
                    >
                      <ImageIcon className="mr-1.5 h-4 w-4" />
                      <span>ছবি লোড হচ্ছে…</span>
                    </div>
                  )}
                </div>
              )}

              {/* Message text */}
              {message.text && (
                <p className="whitespace-pre-wrap break-words">
                  {highlightMatches(message.text, searchQuery)}
                </p>
              )}
            </>
          )}

          {/* Footer meta */}
          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] leading-none ${
              isOwn ? 'text-emerald-100' : 'text-[#47635A]'
            }`}
          >
            {message.pinned && !message.deleted && (
              <Pin className="h-2.5 w-2.5 shrink-0" aria-label="পিন করা" />
            )}
            {message.edited && !message.deleted && <span>সম্পাদিত</span>}
            <span className="tabular-nums">{timeText}</span>
          </div>
        </div>

        {/* Quiet seen-by indicator under own sent messages */}
        {isOwn && !message.deleted && onOpenSeenBy && (
          <button
            type="button"
            onClick={() => onOpenSeenBy(message)}
            className="mt-0.5 mr-0.5 inline-flex min-h-[24px] items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-[#47635A] transition-colors hover:bg-white/75 hover:text-[#065F46]"
          >
            <Eye className="h-3 w-3 shrink-0" />
            <span>
              {typeof message.seenCount === 'number'
                ? message.seenCount > 0
                  ? `${toBanglaDigits(message.seenCount)} জন দেখেছে`
                  : 'এখনো কেউ দেখেনি'
                : 'তথ্য নেই'}
            </span>
          </button>
        )}
      </div>

      {/* Action trigger (other user's message, right side) */}
      {!isOwn && !message.deleted && (
        <button
          type="button"
          onClick={() => onOpenActions(message)}
          aria-label="বার্তার অপশন"
          className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#47635A]/60 transition-colors hover:bg-white/80 hover:text-[#10231C] focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

interface PendingChatBubbleProps {
  pending: PendingChatMessage;
  onRetry: (pending: PendingChatMessage) => void;
  onDismiss: (clientId: string) => void;
}

export function PendingChatBubble({
  pending,
  onRetry,
  onDismiss,
}: PendingChatBubbleProps) {
  const isFailed = pending.status === 'failed';
  return (
    <div className="flex w-full items-end justify-end gap-2">
      <div className="flex max-w-[82%] min-w-0 flex-col items-end sm:max-w-[74%]">
        <div
          className={`relative min-w-[96px] overflow-hidden break-words rounded-[18px] rounded-br-[5px] px-3 py-2 text-[14.5px] leading-snug text-white shadow-xs ${
            isFailed ? 'bg-rose-600' : 'bg-[#059669]/80'
          }`}
        >
          {pending.replyTo && (
            <div className="mb-1.5 rounded-xl border-l-2 border-white/80 bg-black/15 px-2.5 py-1.5 text-[12px]">
              <p className="truncate text-[11px] font-bold">{pending.replyTo.senderName}</p>
              <p className="truncate opacity-90">
                {pending.replyTo.isPhoto && !pending.replyTo.text ? 'ছবি' : pending.replyTo.text}
              </p>
            </div>
          )}

          {pending.photoPreviewUrl && (
            <img
              src={pending.photoPreviewUrl}
              alt="পাঠানো হচ্ছে"
              className={`max-h-56 w-full max-w-[240px] rounded-xl object-cover ${
                pending.text ? 'mb-1.5' : ''
              } ${isFailed ? 'opacity-70' : 'opacity-85'}`}
            />
          )}

          {pending.text && <p className="whitespace-pre-wrap break-words">{pending.text}</p>}

          {/* Upload / send progress */}
          {!isFailed && (
            <div className="mt-1.5">
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-all duration-200"
                  style={{ width: `${Math.max(10, pending.progress)}%` }}
                />
              </div>
              <p className="mt-1 text-right text-[10px] text-emerald-50">{pending.progressLabel}</p>
            </div>
          )}

          {isFailed && (
            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-50">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>পাঠানো যায়নি</span>
            </div>
          )}
        </div>

        {isFailed && (
          <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5">
            {pending.error && (
              <span className="max-w-[240px] text-right text-[11px] text-rose-700">
                {pending.error}
              </span>
            )}
            <button
              type="button"
              onClick={() => onRetry(pending)}
              className="tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-semibold text-rose-700 shadow-xs border border-rose-200"
            >
              <RotateCcw className="h-3 w-3" />
              <span>আবার চেষ্টা করুন</span>
            </button>
            <button
              type="button"
              onClick={() => onDismiss(pending.clientId)}
              aria-label="বাতিল করুন"
              className="tap-scale inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full bg-white text-[#47635A] shadow-xs border border-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
