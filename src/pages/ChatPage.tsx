import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BellOff, ChevronRight, Lock, MessageCircle, Users } from 'lucide-react';
import { useChat } from '../context/ChatContext';
import { formatRoomPreviewTime } from '../lib/chatTime';
import {
  CHAT_COMMITTEE_ROOM,
  CHAT_GENERAL_ROOM,
  ChatRoomId,
  type ChatRoomMeta,
} from '../types/chat';

export function ChatPage() {
  const navigate = useNavigate();
  const { isCommittee, roomMeta, readStates, unreadCounts } = useChat();

  // Regular member goes straight into সবার চ্যাট — never see committee room
  useEffect(() => {
    if (!isCommittee) {
      navigate('/chat/general', { replace: true });
    }
  }, [isCommittee, navigate]);

  if (!isCommittee) {
    return null;
  }

  const rooms: Array<{ meta: ChatRoomMeta; isCommitteeRoom: boolean }> = [
    { meta: CHAT_GENERAL_ROOM, isCommitteeRoom: false },
    { meta: CHAT_COMMITTEE_ROOM, isCommitteeRoom: true },
  ];

  return (
    <div className="space-y-4">
      <div className="glass-surface rounded-[22px] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-[#10231C]">ক্লাব চ্যাট</h1>
            <p className="text-xs text-[#47635A]">দলগত আলোচনার রুম বেছে নিন</p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {rooms.map(({ meta, isCommitteeRoom }) => {
          const info = roomMeta[meta.id];
          const unread = unreadCounts[meta.id] || 0;
          const isMuted = Boolean(readStates[meta.id]?.muted);
          const timeText = formatRoomPreviewTime(info?.lastMessageAt);
          const preview = info?.lastMessageId
            ? info.lastMessageType === 'system'
              ? info.lastMessageText
              : `${info.lastMessageSenderName}: ${info.lastMessageText}`
            : 'এখনো কোনো বার্তা নেই। প্রথম বার্তাটি লিখুন।';

          return (
            <Link
              key={meta.id}
              to={`/chat/${meta.id}`}
              className="list-card tap-scale flex min-h-[76px] items-center gap-3 rounded-[20px] p-4 transition-colors hover:bg-white"
            >
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  isCommitteeRoom
                    ? 'bg-emerald-100 text-[#065F46]'
                    : 'bg-sky-100 text-sky-700'
                }`}
              >
                {meta.id === ChatRoomId.COMMITTEE ? (
                  <Lock className="h-5 w-5" />
                ) : (
                  <Users className="h-5 w-5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h2 className="truncate text-[15px] font-bold text-[#10231C]">
                      {meta.name}
                    </h2>
                    {isMuted && (
                      <BellOff
                        className="h-3.5 w-3.5 shrink-0 text-[#47635A]"
                        aria-label="শব্দ বন্ধ"
                      />
                    )}
                  </div>
                  {timeText && (
                    <span
                      className={`shrink-0 text-[11px] font-medium tabular-nums ${
                        unread > 0 && !isMuted ? 'text-sky-700' : 'text-[#47635A]'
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
                      className={`min-w-[22px] shrink-0 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none tabular-nums ${
                        isMuted
                          ? 'bg-slate-200 text-[#47635A]'
                          : 'bg-sky-600 text-white'
                      }`}
                    >
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </div>
              </div>

              <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
