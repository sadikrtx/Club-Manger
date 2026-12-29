import type { Timestamp } from 'firebase/firestore';
import type { ClubRole } from './club';

export enum ChatRoomId {
  GENERAL = 'general',
  COMMITTEE = 'committee',
}

export enum ChatMessageType {
  TEXT = 'text',
  PHOTO = 'photo',
  SYSTEM = 'system',
  POLL = 'poll',
}

export enum ChatDeletedByType {
  NONE = '',
  SELF = 'self',
  MODERATION = 'moderation',
}

export interface ChatRoomMeta {
  id: ChatRoomId;
  name: string;
  subtitle: string;
}

export const CHAT_GENERAL_ROOM: ChatRoomMeta = {
  id: ChatRoomId.GENERAL,
  name: 'সাধারণ চ্যাট',
  subtitle: 'ক্লাবের সব সদস্যদের দলগত আলোচনা',
};

export const CHAT_COMMITTEE_ROOM: ChatRoomMeta = {
  id: ChatRoomId.COMMITTEE,
  name: 'কমিটি চ্যাট',
  subtitle: 'শুধু কার্যনির্বাহী কমিটির আলোচনা',
};

export const CHAT_LIMITS = {
  textMax: 2000,
  photoMaxChars: 240000,
  editWindowMs: 15 * 60 * 1000,
  pageSize: 50,
  maxPinnedItems: 10,
} as const;

export const DELETED_MESSAGE_TEXT = 'বার্তাটি মুছে ফেলা হয়েছে';

export interface ChatPinnedItem {
  messageId: string;
  type: 'text' | 'photo' | 'poll';
  pollId?: string;
  text: string;
  senderUid: string;
  senderName: string;
  pinnedByUid: string;
  pinnedByName: string;
  pinnedAtMs: number;
}

export interface ChatRoomRecord {
  id: ChatRoomId;
  pinnedMessageId: string;
  pinnedText: string;
  pinnedSenderName: string;
  pinnedBy: string;
  pinnedAt?: Timestamp | null;
  pinnedList?: ChatPinnedItem[];
  lastMessageId: string;
  lastMessageText: string;
  lastMessageSenderName: string;
  lastMessageType: '' | ChatMessageType;
  lastMessageAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChatMessageRecord {
  id: string;
  roomId: ChatRoomId;
  type: ChatMessageType;
  text: string;
  hasPhoto: boolean;
  pollId?: string;
  senderUid: string;
  senderName: string;
  senderRole: '' | ClubRole;
  replyToId: string;
  replyToSenderName: string;
  replyToText: string;
  edited: boolean;
  editedAt?: Timestamp | null;
  deleted: boolean;
  deletedBy: string;
  deletedByType: ChatDeletedByType;
  deletedAt?: Timestamp | null;
  pinned: boolean;
  reportJson?: string;
  seenCount?: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChatSeenRecord {
  uid: string;
  memberId?: string;
  name: string;
  role: '' | ClubRole | string;
  seenAt?: Timestamp | null;
}

export interface ChatReaderCursorRecord {
  uid: string;
  room?: 'general' | 'committee';
  memberId?: string;
  name: string;
  role: '' | ClubRole | string;
  lastMessageId: string;
  seenAt?: Timestamp | null;
}

export interface ChatPhotoRecord {
  messageId: string;
  roomId: ChatRoomId;
  dataUrl: string;
  senderUid: string;
  createdAt?: Timestamp | null;
}

export interface ChatReadStateRecord {
  id: string;
  roomId: ChatRoomId;
  uid: string;
  lastReadAt?: Timestamp | null;
  muted: boolean;
  updatedAt?: Timestamp | null;
}

export interface ChatModerationLogRecord {
  id: string;
  roomId: ChatRoomId;
  messageId: string;
  originalSenderUid: string;
  originalSenderName: string;
  deletedByUid: string;
  deletedByName: string;
  deletedByRole: ClubRole;
  createdAt?: Timestamp | null;
}

export interface ReplyDraft {
  id: string;
  senderName: string;
  text: string;
  isPhoto: boolean;
}

export interface PendingChatMessage {
  clientId: string;
  roomId: ChatRoomId;
  type: ChatMessageType.TEXT | ChatMessageType.PHOTO;
  text: string;
  file?: File | null;
  photoPreviewUrl?: string | null;
  replyTo?: ReplyDraft | null;
  status: 'sending' | 'failed';
  progress: number;
  progressLabel: string;
  error?: string;
  createdAtMs: number;
}
