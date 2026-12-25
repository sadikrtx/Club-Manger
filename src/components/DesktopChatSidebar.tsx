import { Link } from 'react-router-dom';
import { BellOff, Lock, MessageCircle, Users } from 'lucide-react';
import { useChat } from '../context/ChatContext';
import { formatRoomPreviewTime } from '../lib/chatTime';
import { toBanglaDigits } from '../lib/format';
import {
  CHAT_COMMITTEE_ROOM,
  CHAT_GENERAL_ROOM,
  ChatRoomId,
  type ChatRoomMeta,
} from '../types/chat';

interface DesktopChatSidebarProps {
  activeRoomId?: ChatRoomId;
  className?: string;
}

export function DesktopChatSidebar({
  activeRoomId,
  className = '',
}: DesktopChatSidebarProps) {
  const { isCommittee, roomMeta, readStates, unreadCounts } = useChat();

  const rooms: Array<{ meta: ChatRoomMeta; isCommitteeRoom: boolean }> = isCommittee
    ? [
        { meta: CHAT_GENERAL_ROOM, isCommitteeRoom: false },
        { meta: CHAT_COMMITTEE_ROOM, isCommitteeRoom: true },
      ]
    : [{ meta: CHAT_GENERAL_ROOM, isCommitteeRoom: false }];

  return (
    <aside
      className={`glass-surface flex min-h-0 flex-col rounded-[24px] p-3 ${className}`}
      aria-label="চ্যাট রুমের তালিকা"
    >
      <div className="flex items-center gap-2.5 border-b border-[#10231C]/8 px-2 pb-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
          <MessageCircle className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-[#10231C]">ক্লাব চ্যাট</h2>
          <p className="text-[11px] text-[#47635A]">দলগত আলোচনা</p>
        </div>
      </div>

      <div className="mt-3 flex-1 space-y-2 overflow-y-auto">
        {rooms.map(({ meta, isCommitteeRoom }) => {
          const info = roomMeta[meta.id];
          const unread = unreadCounts[meta.id] || 0;
          const isMuted = Boolean(readStates[meta.id]?.muted);
          const isActive = activeRoomId === meta.id;
          const timeText = formatRoomPreviewTime(info?.lastMessageAt);
          const preview = info?.lastMessageId
            ? info.lastMessageType === 'system'
              ? info.lastMessageText
              : `${info.lastMessageSenderName}: ${info.lastMessageText}`
            : 'এখনো কোনো বার্তা নেই।';

          return (
            <Link
              key={meta.id}
              to={`/chat/${meta.id}`}
              className={`flex min-h-[72px] items-center gap-3 rounded-[18px] p-3 transition-colors ${
                isActive
                  ? 'bg-emerald-50 ring-1 ring-[#065F46]/20'
                  : 'bg-white/70 hover:bg-white'
              }`}
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  isCommitteeRoom
                    ? 'bg-emerald-100 text-[#065F46]'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {meta.id === ChatRoomId.COMMITTEE ? (
                  <Lock className="h-4.5 w-4.5" />
                ) : (
                  <Users className="h-4.5 w-4.5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1">
                    <span
                      className={`truncate text-sm font-bold ${
                        isActive ? 'text-[#065F46]' : 'text-[#10231C]'
                      }`}
                    >
                      {meta.name}
                    </span>
                    {isMuted && (
                      <BellOff
                        className="h-3.5 w-3.5 shrink-0 text-[#47635A]"
                        aria-label="শব্দ বন্ধ"
                      />
                    )}
                  </div>
                  {timeText && (
                    <span
                      className={`shrink-0 text-[10px] font-medium tabular-nums ${
                        unread > 0 && !isMuted ? 'text-[#065F46]' : 'text-[#47635A]'
                      }`}
                    >
                      {timeText}
                    </span>
                  )}
                </div>

                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="truncate text-xs text-[#47635A]">{preview}</p>
                  {unread > 0 && (
                    <span
                      className={`min-w-[20px] shrink-0 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold leading-none tabular-nums ${
                        isMuted
                          ? 'bg-slate-200 text-[#47635A]'
                          : 'bg-[#059669] text-white'
                      }`}
                    >
                      {unread > 99 ? '৯৯+' : toBanglaDigits(unread)}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
