import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { logClubAudit } from '../lib/audit';
import { compressImageToDataUrl } from '../lib/image';
import { isClubRole } from '../lib/roles';
import { firstLinePreview } from '../lib/chatTime';
import { useAuth } from './AuthContext';
import { useMembers } from './MembersContext';
import { useRoleView } from './RoleViewContext';
import { OWNER_CLUB_ID } from '../types/platform';
import {
  AccountStatus,
  ClubRole,
  OperationType,
} from '../types/club';
import {
  CHAT_LIMITS,
  ChatDeletedByType,
  ChatMessageType,
  ChatRoomId,
  DELETED_MESSAGE_TEXT,
  type ChatMessageRecord,
  type ChatModerationLogRecord,
  type ChatPinnedItem,
  type ChatReadStateRecord,
  type ChatRoomRecord,
  type PendingChatMessage,
  type ReplyDraft,
} from '../types/chat';

const DRAFT_STORAGE_PREFIX = 'bgsc_chat_draft_v1_';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function readDraft(roomId: ChatRoomId): string {
  try {
    return window.sessionStorage.getItem(`${DRAFT_STORAGE_PREFIX}${roomId}`) || '';
  } catch {
    return '';
  }
}

function writeDraft(roomId: ChatRoomId, text: string): void {
  try {
    if (!text) {
      window.sessionStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${roomId}`);
    } else {
      window.sessionStorage.setItem(`${DRAFT_STORAGE_PREFIX}${roomId}`, text);
    }
  } catch {
    // Ignore storage errors on restricted mobile browsers
  }
}

function countUnread(
  messages: ChatMessageRecord[],
  uid: string,
  lastReadAt?: Timestamp | null,
): number {
  const readMs = lastReadAt && typeof lastReadAt.toMillis === 'function' ? lastReadAt.toMillis() : 0;
  let total = 0;
  for (const msg of messages) {
    if (msg.type === ChatMessageType.SYSTEM) continue;
    if (msg.senderUid === uid) continue;
    const msgMs =
      msg.createdAt && typeof msg.createdAt.toMillis === 'function'
        ? msg.createdAt.toMillis()
        : Number.MAX_SAFE_INTEGER;
    if (msgMs > readMs) {
      total += 1;
    }
  }
  return total;
}

export interface SendMessageInput {
  roomId: ChatRoomId;
  text: string;
  file?: File | null;
  photoPreviewUrl?: string | null;
  replyTo?: ReplyDraft | null;
  retryClientId?: string;
}

export interface ChatContextValue {
  isCommittee: boolean;
  isManager: boolean;
  accessibleRooms: ChatRoomId[];
  roomMeta: Partial<Record<ChatRoomId, ChatRoomRecord>>;
  readStates: Partial<Record<ChatRoomId, ChatReadStateRecord>>;
  recentMessagesByRoom: Record<ChatRoomId, ChatMessageRecord[]>;
  recentOldestDocByRoom: Partial<Record<ChatRoomId, QueryDocumentSnapshot | null>>;
  recentLoadedByRoom: Record<ChatRoomId, boolean>;
  unreadCounts: Record<ChatRoomId, number>;
  totalUnreadBadge: number;
  moderationLogs: ChatModerationLogRecord[];
  pendingByRoom: Record<ChatRoomId, PendingChatMessage[]>;
  drafts: Record<ChatRoomId, string>;
  setDraft: (roomId: ChatRoomId, text: string) => void;
  markRoomRead: (roomId: ChatRoomId) => Promise<void>;
  toggleRoomMute: (roomId: ChatRoomId) => Promise<boolean>;
  sendMessage: (input: SendMessageInput) => Promise<boolean>;
  sendPollMessage: (roomId: ChatRoomId, pollId: string, question: string) => Promise<boolean>;
  dismissPending: (roomId: ChatRoomId, clientId: string) => void;
  editMessage: (roomId: ChatRoomId, msg: ChatMessageRecord, nextText: string) => Promise<void>;
  deleteMessage: (roomId: ChatRoomId, msg: ChatMessageRecord, isModeration: boolean) => Promise<void>;
  pinMessage: (roomId: ChatRoomId, msg: ChatMessageRecord) => Promise<void>;
  unpinMessage: (roomId: ChatRoomId, targetMessageId?: string) => Promise<void>;
  loadChatPhoto: (roomId: ChatRoomId, messageId: string) => Promise<string | null>;
  getCachedPhoto: (roomId: ChatRoomId, messageId: string) => string | undefined;
  resolveSenderPhoto: (senderUid: string, senderName: string) => string | undefined;
  checkReplyDeleted: (roomId: ChatRoomId, messageId: string) => Promise<boolean>;
  getCachedDeletedStatus: (roomId: ChatRoomId, messageId: string) => boolean | undefined;
}

export const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile, avatarUrl } = useAuth();
  const { effectiveRole } = useRoleView();
  const { members, photoMap } = useMembers();

  const uid = firebaseUser?.uid || '';
  const actualRole = isClubRole(profile?.role) ? profile.role : null;
  const isApproved = Boolean(
    firebaseUser && profile?.status === AccountStatus.APPROVED && actualRole,
  );
  const COMMITTEE_LIST = [
    ClubRole.PRESIDENT,
    ClubRole.GENERAL_SECRETARY,
    ClubRole.CASHIER,
    ClubRole.SPORTS_SECRETARY,
    ClubRole.SOCIAL_WELFARE_SECRETARY,
  ];
  const isActualCommittee =
    isApproved && actualRole !== null && COMMITTEE_LIST.includes(actualRole);
  const isCommittee = isApproved && COMMITTEE_LIST.includes(effectiveRole);
  const isManager =
    isApproved &&
    (effectiveRole === ClubRole.PRESIDENT ||
      effectiveRole === ClubRole.GENERAL_SECRETARY);

  const accessibleRooms = useMemo<ChatRoomId[]>(() => {
    if (!isApproved) return [];
    return isCommittee
      ? [ChatRoomId.GENERAL, ChatRoomId.COMMITTEE]
      : [ChatRoomId.GENERAL];
  }, [isApproved, isCommittee]);

  const [roomMeta, setRoomMeta] = useState<Partial<Record<ChatRoomId, ChatRoomRecord>>>({});
  const [readStates, setReadStates] = useState<Partial<Record<ChatRoomId, ChatReadStateRecord>>>({});
  const [recentMessagesByRoom, setRecentMessagesByRoom] = useState<
    Record<ChatRoomId, ChatMessageRecord[]>
  >({
    [ChatRoomId.GENERAL]: [],
    [ChatRoomId.COMMITTEE]: [],
  });
  const [recentOldestDocByRoom, setRecentOldestDocByRoom] = useState<
    Partial<Record<ChatRoomId, QueryDocumentSnapshot | null>>
  >({});
  const [recentLoadedByRoom, setRecentLoadedByRoom] = useState<Record<ChatRoomId, boolean>>({
    [ChatRoomId.GENERAL]: false,
    [ChatRoomId.COMMITTEE]: false,
  });
  const [moderationLogs, setModerationLogs] = useState<ChatModerationLogRecord[]>([]);
  const [pendingByRoom, setPendingByRoom] = useState<Record<ChatRoomId, PendingChatMessage[]>>({
    [ChatRoomId.GENERAL]: [],
    [ChatRoomId.COMMITTEE]: [],
  });
  const [drafts, setDrafts] = useState<Record<ChatRoomId, string>>(() => ({
    [ChatRoomId.GENERAL]: readDraft(ChatRoomId.GENERAL),
    [ChatRoomId.COMMITTEE]: readDraft(ChatRoomId.COMMITTEE),
  }));

  const photoCacheRef = useRef<Map<string, string | null>>(new Map());
  const photoInflightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const [photoCacheVersion, setPhotoCacheVersion] = useState(0);

  const deletedCacheRef = useRef<Map<string, boolean>>(new Map());
  const deletedInflightRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const readStatesRef = useRef(readStates);
  readStatesRef.current = readStates;

  // Unique member name -> photo map for sender avatar lookup
  const uniqueMemberPhotoByName = useMemo(() => {
    const counts = new Map<string, number>();
    const ids = new Map<string, string>();
    for (const m of members) {
      const key = m.name.trim().toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
      ids.set(key, m.id);
    }
    const result = new Map<string, string>();
    for (const [key, count] of counts.entries()) {
      if (count !== 1) continue;
      const memberId = ids.get(key);
      if (memberId && photoMap[memberId]) {
        result.set(key, photoMap[memberId]);
      }
    }
    return result;
  }, [members, photoMap]);

  const resolveSenderPhoto = useCallback(
    (senderUid: string, senderName: string): string | undefined => {
      if (senderUid && senderUid === uid && avatarUrl) {
        return avatarUrl;
      }
      const key = senderName.trim().toLowerCase();
      if (!key) return undefined;
      return uniqueMemberPhotoByName.get(key);
    },
    [uid, avatarUrl, uniqueMemberPhotoByName],
  );

  // Room metadata listeners (strictly per-doc get, NEVER list)
  useEffect(() => {
    if (!isApproved || !uid) {
      setRoomMeta({});
      setReadStates({});
      setRecentMessagesByRoom({
        [ChatRoomId.GENERAL]: [],
        [ChatRoomId.COMMITTEE]: [],
      });
      setRecentOldestDocByRoom({});
      setRecentLoadedByRoom({
        [ChatRoomId.GENERAL]: false,
        [ChatRoomId.COMMITTEE]: false,
      });
      return;
    }

    const unsubs: Array<() => void> = [];

    const subscribeRoom = (roomId: ChatRoomId) => {
      unsubs.push(
        onSnapshot(
          doc(db, 'chatRooms', roomId),
          (snap) => {
            setRoomMeta((prev) => {
              const next = { ...prev };
              if (snap.exists()) {
                next[roomId] = snap.data() as ChatRoomRecord;
              } else {
                delete next[roomId];
              }
              return next;
            });
          },
          (err) => {
            console.warn(`chatRooms/${roomId} listener error`, err);
          },
        ),
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'chatReadStates', `${roomId}_${uid}`),
          (snap) => {
            setReadStates((prev) => {
              const next = { ...prev };
              if (snap.exists()) {
                next[roomId] = snap.data() as ChatReadStateRecord;
              } else {
                delete next[roomId];
              }
              return next;
            });
          },
          (err) => {
            console.warn(`chatReadStates/${roomId}_${uid} listener error`, err);
          },
        ),
      );

      const recentQ = query(
        collection(db, 'chatRooms', roomId, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(CHAT_LIMITS.pageSize),
      );
      unsubs.push(
        onSnapshot(
          recentQ,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ChatMessageRecord);
            for (const msg of list) {
              deletedCacheRef.current.set(`${roomId}:${msg.id}`, msg.deleted);
            }
            setRecentMessagesByRoom((prev) => ({ ...prev, [roomId]: list }));
            setRecentOldestDocByRoom((prev) => ({
              ...prev,
              [roomId]: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
            }));
            setRecentLoadedByRoom((prev) => (prev[roomId] ? prev : { ...prev, [roomId]: true }));
          },
          (err) => {
            setRecentLoadedByRoom((prev) => (prev[roomId] ? prev : { ...prev, [roomId]: true }));
            console.warn(`chatRooms/${roomId}/messages unread listener error`, err);
          },
        ),
      );
    };

    subscribeRoom(ChatRoomId.GENERAL);
    if (isCommittee) {
      subscribeRoom(ChatRoomId.COMMITTEE);
    } else {
      // Clear any stale committee data immediately upon demotion
      setRoomMeta((prev) => {
        const next = { ...prev };
        delete next[ChatRoomId.COMMITTEE];
        return next;
      });
      setReadStates((prev) => {
        const next = { ...prev };
        delete next[ChatRoomId.COMMITTEE];
        return next;
      });
      setRecentMessagesByRoom((prev) => ({
        ...prev,
        [ChatRoomId.COMMITTEE]: [],
      }));
      setRecentOldestDocByRoom((prev) => ({
        ...prev,
        [ChatRoomId.COMMITTEE]: null,
      }));
      setRecentLoadedByRoom((prev) => ({
        ...prev,
        [ChatRoomId.COMMITTEE]: false,
      }));
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [isApproved, isCommittee, uid]);

  // Moderation logs listener (strictly president / general_secretary only)
  useEffect(() => {
    if (!isManager) {
      setModerationLogs([]);
      return;
    }

    const q = query(
      collection(db, 'chatModerationLogs'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setModerationLogs(snap.docs.map((d) => d.data() as ChatModerationLogRecord));
      },
      (err) => {
        console.warn('chatModerationLogs listener error', err);
      },
    );
    return () => unsub();
  }, [isManager]);

  const unreadCounts = useMemo<Record<ChatRoomId, number>>(() => {
    return {
      [ChatRoomId.GENERAL]: uid
        ? countUnread(
            recentMessagesByRoom[ChatRoomId.GENERAL],
            uid,
            readStates[ChatRoomId.GENERAL]?.lastReadAt,
          )
        : 0,
      [ChatRoomId.COMMITTEE]:
        isCommittee && uid
          ? countUnread(
              recentMessagesByRoom[ChatRoomId.COMMITTEE],
              uid,
              readStates[ChatRoomId.COMMITTEE]?.lastReadAt,
            )
          : 0,
    };
  }, [recentMessagesByRoom, readStates, uid, isCommittee]);

  const totalUnreadBadge = useMemo(() => {
    let total = 0;
    if (!readStates[ChatRoomId.GENERAL]?.muted) {
      total += unreadCounts[ChatRoomId.GENERAL];
    }
    if (isCommittee && !readStates[ChatRoomId.COMMITTEE]?.muted) {
      total += unreadCounts[ChatRoomId.COMMITTEE];
    }
    return total;
  }, [unreadCounts, readStates, isCommittee]);

  const setDraft = useCallback((roomId: ChatRoomId, text: string) => {
    writeDraft(roomId, text);
    setDrafts((prev) => (prev[roomId] === text ? prev : { ...prev, [roomId]: text }));
  }, []);

  const markRoomRead = useCallback(
    async (roomId: ChatRoomId) => {
      if (!uid || !isApproved) return;
      if (roomId === ChatRoomId.COMMITTEE && !isActualCommittee) return;
      const stateId = `${roomId}_${uid}`;
      const existingMuted = Boolean(readStatesRef.current[roomId]?.muted);
      try {
        await setDoc(
          doc(db, 'chatReadStates', stateId),
          {
            id: stateId,
            roomId,
            uid,
            lastReadAt: serverTimestamp(),
            muted: existingMuted,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (err) {
        console.warn('markRoomRead failed', err);
      }
    },
    [uid, isApproved, isActualCommittee],
  );

  const toggleRoomMute = useCallback(
    async (roomId: ChatRoomId): Promise<boolean> => {
      if (!uid || !isApproved) return false;
      if (roomId === ChatRoomId.COMMITTEE && !isActualCommittee) return false;
      const stateId = `${roomId}_${uid}`;
      const currentState = readStatesRef.current[roomId];
      const nextMuted = !Boolean(currentState?.muted);
      const existingLastRead = currentState?.lastReadAt ?? null;
      try {
        const payload: Record<string, unknown> = {
          id: stateId,
          roomId,
          uid,
          muted: nextMuted,
          updatedAt: serverTimestamp(),
        };
        if (existingLastRead) {
          payload.lastReadAt = existingLastRead;
        }
        await setDoc(doc(db, 'chatReadStates', stateId), payload, { merge: true });
        return nextMuted;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `chatReadStates/${stateId}`);
        throw err;
      }
    },
    [uid, isApproved, isActualCommittee],
  );

  const updatePending = useCallback(
    (
      roomId: ChatRoomId,
      clientId: string,
      updater: (curr: PendingChatMessage) => PendingChatMessage | null,
    ) => {
      setPendingByRoom((prev) => {
        const list = prev[roomId] || [];
        const nextList: PendingChatMessage[] = [];
        for (const item of list) {
          if (item.clientId === clientId) {
            const updated = updater(item);
            if (updated) nextList.push(updated);
          } else {
            nextList.push(item);
          }
        }
        return { ...prev, [roomId]: nextList };
      });
    },
    [],
  );

  const dismissPending = useCallback(
    (roomId: ChatRoomId, clientId: string) => {
      updatePending(roomId, clientId, () => null);
    },
    [updatePending],
  );

  const sendMessage = useCallback(
    async (input: SendMessageInput): Promise<boolean> => {
      if (!uid || !profile || !actualRole || !isApproved) return false;
      if (input.roomId === ChatRoomId.COMMITTEE && !isCommittee && !isActualCommittee) {
        return false;
      }

      const trimmedText = input.text.trim();
      const hasFile = Boolean(input.file);
      if (!hasFile && !trimmedText) return false;
      if (trimmedText.length > CHAT_LIMITS.textMax) {
        throw new Error(`বার্তাটি সর্বোচ্চ ${CHAT_LIMITS.textMax} অক্ষরের হতে পারে।`);
      }

      const clientId = input.retryClientId || makeId('msg');
      const msgType = hasFile ? ChatMessageType.PHOTO : ChatMessageType.TEXT;

      const pendingItem: PendingChatMessage = {
        clientId,
        roomId: input.roomId,
        type: msgType,
        text: trimmedText,
        file: input.file || null,
        photoPreviewUrl: input.photoPreviewUrl || null,
        replyTo: input.replyTo || null,
        status: 'sending',
        progress: hasFile ? 15 : 50,
        progressLabel: hasFile ? 'ছবি প্রস্তুত হচ্ছে…' : 'পাঠানো হচ্ছে…',
        createdAtMs: Date.now(),
      };

      setPendingByRoom((prev) => {
        const existing = prev[input.roomId] || [];
        const filtered = existing.filter((p) => p.clientId !== clientId);
        return { ...prev, [input.roomId]: [...filtered, pendingItem] };
      });

      try {
        let compressedPhoto: string | null = null;
        if (input.file) {
          updatePending(input.roomId, clientId, (c) => ({
            ...c,
            progress: 35,
            progressLabel: 'ছবি সংকুচিত হচ্ছে…',
          }));
          compressedPhoto = await compressImageToDataUrl(
            input.file,
            CHAT_LIMITS.photoMaxChars,
            900,
          );
          updatePending(input.roomId, clientId, (c) => ({
            ...c,
            photoPreviewUrl: compressedPhoto,
            progress: 70,
            progressLabel: 'পাঠানো হচ্ছে…',
          }));
        }

        const msgRef = doc(db, 'chatRooms', input.roomId, 'messages', clientId);
        const roomRef = doc(db, 'chatRooms', input.roomId);
        const photoRef = doc(db, 'chatRooms', input.roomId, 'photos', clientId);

        const messagePayload = {
          id: clientId,
          roomId: input.roomId,
          type: msgType,
          text: trimmedText,
          hasPhoto: Boolean(compressedPhoto),
          senderUid: uid,
          senderName: profile.name,
          senderRole: actualRole,
          replyToId: input.replyTo?.id || '',
          replyToSenderName: input.replyTo?.senderName || '',
          replyToText: input.replyTo
            ? (input.replyTo.isPhoto && !input.replyTo.text
                ? 'ছবি'
                : firstLinePreview(input.replyTo.text, 140))
            : '',
          edited: false,
          deleted: false,
          deletedBy: '',
          deletedByType: ChatDeletedByType.NONE,
          pinned: false,
          seenCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        const previewText =
          msgType === ChatMessageType.PHOTO
            ? trimmedText
              ? `ছবি: ${firstLinePreview(trimmedText, 120)}`
              : 'ছবি'
            : firstLinePreview(trimmedText, 160);

        let roomExists = Boolean(roomMeta[input.roomId]);
        if (!roomExists) {
          const roomSnap = await getDoc(roomRef).catch(() => null);
          roomExists = Boolean(roomSnap?.exists());
        }

        const batch = writeBatch(db);
        batch.set(msgRef, messagePayload);
        if (compressedPhoto) {
          batch.set(photoRef, {
            messageId: clientId,
            roomId: input.roomId,
            dataUrl: compressedPhoto,
            senderUid: uid,
            createdAt: serverTimestamp(),
          });
        }

        if (roomExists) {
          batch.update(roomRef, {
            lastMessageId: clientId,
            lastMessageText: previewText,
            lastMessageSenderName: profile.name,
            lastMessageType: msgType,
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(roomRef, {
            id: input.roomId,
            pinnedMessageId: '',
            pinnedText: '',
            pinnedSenderName: '',
            pinnedBy: '',
            lastMessageId: clientId,
            lastMessageText: previewText,
            lastMessageSenderName: profile.name,
            lastMessageType: msgType,
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
        } catch (batchErr) {
          console.warn('Chat room batch commit failed, retrying direct message write:', batchErr);
          const fallbackBatch = writeBatch(db);
          fallbackBatch.set(msgRef, messagePayload);
          if (compressedPhoto) {
            fallbackBatch.set(photoRef, {
              messageId: clientId,
              roomId: input.roomId,
              dataUrl: compressedPhoto,
              senderUid: uid,
              createdAt: serverTimestamp(),
            });
          }
          await fallbackBatch.commit();
        }

        // Warm photo cache immediately so zero flicker after send
        if (compressedPhoto) {
          photoCacheRef.current.set(`${input.roomId}:${clientId}`, compressedPhoto);
          setPhotoCacheVersion((v) => v + 1);
        }

        updatePending(input.roomId, clientId, () => null);
        // Keep sender's own read pointer up to date
        void markRoomRead(input.roomId);
        return true;
      } catch (err) {
        console.warn('sendMessage failed:', err);
        const msg =
          err instanceof Error && /[\u0980-\u09FF]/.test(err.message)
            ? err.message
            : 'বার্তা পাঠানো যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।';
        updatePending(input.roomId, clientId, (c) => ({
          ...c,
          status: 'failed',
          progress: 0,
          progressLabel: 'পাঠানো যায়নি',
          error: msg,
        }));
        return false;
      }
    },
    [uid, profile, actualRole, isApproved, isCommittee, isActualCommittee, roomMeta, updatePending, markRoomRead],
  );

  const sendPollMessage = useCallback(
    async (roomId: ChatRoomId, pollId: string, question: string): Promise<boolean> => {
      if (!uid || !profile || !actualRole || !isApproved) return false;
      if (roomId === ChatRoomId.COMMITTEE && !isCommittee && !isActualCommittee) {
        return false;
      }
      const msgId = makeId('pollmsg');
      const trimmedQuestion = question.trim().slice(0, CHAT_LIMITS.textMax);
      const previewText = `জরিপ: ${firstLinePreview(trimmedQuestion, 140)}`;
      const msgRef = doc(db, 'chatRooms', roomId, 'messages', msgId);
      const roomRef = doc(db, 'chatRooms', roomId);

      const messagePayload = {
        id: msgId,
        roomId,
        type: ChatMessageType.POLL,
        text: trimmedQuestion,
        hasPhoto: false,
        pollId,
        senderUid: uid,
        senderName: profile.name,
        senderRole: actualRole,
        replyToId: '',
        replyToSenderName: '',
        replyToText: '',
        edited: false,
        deleted: false,
        deletedBy: '',
        deletedByType: ChatDeletedByType.NONE,
        pinned: false,
        seenCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      let roomExists = Boolean(roomMeta[roomId]);
      if (!roomExists) {
        const roomSnap = await getDoc(roomRef).catch(() => null);
        roomExists = Boolean(roomSnap?.exists());
      }

      const batch = writeBatch(db);
      batch.set(msgRef, messagePayload);
      if (roomExists) {
        batch.update(roomRef, {
          lastMessageId: msgId,
          lastMessageText: previewText,
          lastMessageSenderName: profile.name,
          lastMessageType: ChatMessageType.POLL,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(roomRef, {
          id: roomId,
          pinnedMessageId: '',
          pinnedText: '',
          pinnedSenderName: '',
          pinnedBy: '',
          pinnedList: [],
          lastMessageId: msgId,
          lastMessageText: previewText,
          lastMessageSenderName: profile.name,
          lastMessageType: ChatMessageType.POLL,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      void markRoomRead(roomId);
      return true;
    },
    [uid, profile, actualRole, isApproved, isCommittee, isActualCommittee, roomMeta, markRoomRead],
  );

  const editMessage = useCallback(
    async (roomId: ChatRoomId, msg: ChatMessageRecord, nextText: string) => {
      if (!uid || !isApproved) throw new Error('অনুমতি নেই।');
      if (
        msg.senderUid !== uid ||
        msg.deleted ||
        msg.type === ChatMessageType.SYSTEM ||
        msg.type === ChatMessageType.POLL
      ) {
        throw new Error('এই বার্তাটি সম্পাদনা করা যাবে না।');
      }
      const createdMs = msg.createdAt?.toMillis?.() ?? 0;
      if (createdMs && Date.now() - createdMs > CHAT_LIMITS.editWindowMs) {
        throw new Error('১৫ মিনিট পার হয়ে গেছে, তাই বার্তাটি আর সম্পাদনা করা যাবে না।');
      }
      const trimmed = nextText.trim();
      if (msg.type === ChatMessageType.TEXT && !trimmed) {
        throw new Error('ফাঁকা বার্তা সংরক্ষণ করা যাবে না।');
      }
      if (trimmed.length > CHAT_LIMITS.textMax) {
        throw new Error(`বার্তাটি সর্বোচ্চ ${CHAT_LIMITS.textMax} অক্ষরের হতে পারে।`);
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'chatRooms', roomId, 'messages', msg.id), {
        text: trimmed,
        edited: true,
        editedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const currentMeta = roomMeta[roomId];
      if (currentMeta && currentMeta.lastMessageId === msg.id) {
        const preview =
          msg.type === ChatMessageType.PHOTO
            ? trimmed
              ? `ছবি: ${firstLinePreview(trimmed, 120)}`
              : 'ছবি'
            : firstLinePreview(trimmed, 160);
        batch.update(doc(db, 'chatRooms', roomId), {
          lastMessageText: preview,
          updatedAt: serverTimestamp(),
        });
      }

      if (currentMeta && currentMeta.pinnedMessageId === msg.id && isManager) {
        batch.update(doc(db, 'chatRooms', roomId), {
          pinnedText:
            msg.type === ChatMessageType.PHOTO && !trimmed
              ? 'ছবি'
              : firstLinePreview(trimmed, 220),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${roomId}/messages/${msg.id}`);
        throw new Error('বার্তা সম্পাদনা করা যায়নি। ১৫ মিনিটের সময়সীমা শেষ হতে পারে।');
      }
    },
    [uid, isApproved, roomMeta, isManager],
  );

  const deleteMessage = useCallback(
    async (roomId: ChatRoomId, msg: ChatMessageRecord, isModeration: boolean) => {
      if (!uid || !profile || !actualRole || !isApproved) throw new Error('অনুমতি নেই।');
      if (msg.deleted || msg.type === ChatMessageType.SYSTEM) return;
      if (isModeration && !isManager) throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক এটি করতে পারবেন।');
      if (!isModeration && msg.senderUid !== uid) throw new Error('আপনি শুধু নিজের বার্তা মুছতে পারবেন।');

      const batch = writeBatch(db);
      const msgRef = doc(db, 'chatRooms', roomId, 'messages', msg.id);
      batch.update(msgRef, {
        text: '',
        hasPhoto: false,
        deleted: true,
        deletedBy: uid,
        deletedByType: isModeration
          ? ChatDeletedByType.MODERATION
          : ChatDeletedByType.SELF,
        deletedAt: serverTimestamp(),
        pinned: false,
        updatedAt: serverTimestamp(),
      });

      if (msg.hasPhoto) {
        batch.delete(doc(db, 'chatRooms', roomId, 'photos', msg.id));
      }

      const currentMeta = roomMeta[roomId];
      const roomUpdates: Record<string, unknown> = {};
      if (currentMeta?.lastMessageId === msg.id) {
        roomUpdates.lastMessageText = DELETED_MESSAGE_TEXT;
        roomUpdates.lastMessageType = ChatMessageType.TEXT;
      }
      const existingPins = Array.isArray(currentMeta?.pinnedList) ? currentMeta.pinnedList : [];
      const hadPinInList = existingPins.some((p) => p.messageId === msg.id);
      if (currentMeta?.pinnedMessageId === msg.id || hadPinInList) {
        const nextPins = existingPins.filter((p) => p.messageId !== msg.id);
        const top = nextPins[0];
        roomUpdates.pinnedList = nextPins;
        roomUpdates.pinnedMessageId = top?.messageId || '';
        roomUpdates.pinnedText = top?.text || '';
        roomUpdates.pinnedSenderName = top?.senderName || '';
        roomUpdates.pinnedBy = top?.pinnedByUid || '';
        roomUpdates.pinnedAt = top ? serverTimestamp() : null;
      }
      if (Object.keys(roomUpdates).length > 0) {
        roomUpdates.updatedAt = serverTimestamp();
        batch.update(doc(db, 'chatRooms', roomId), roomUpdates);
      }

      if (isModeration) {
        const logId = makeId('mod');
        batch.set(doc(db, 'chatModerationLogs', logId), {
          id: logId,
          roomId,
          messageId: msg.id,
          originalSenderUid: msg.senderUid,
          originalSenderName: msg.senderName,
          deletedByUid: uid,
          deletedByName: profile.name,
          deletedByRole: actualRole,
          createdAt: serverTimestamp(),
        });

        const sysId = makeId('sys');
        batch.set(doc(db, 'chatRooms', roomId, 'messages', sysId), {
          id: sysId,
          roomId,
          type: ChatMessageType.SYSTEM,
          text: `${profile.name} একটি বার্তা মুছে ফেলেছেন`,
          hasPhoto: false,
          senderUid: 'system',
          senderName: 'সিস্টেম',
          senderRole: '',
          replyToId: '',
          replyToSenderName: '',
          replyToText: '',
          edited: false,
          deleted: false,
          deletedBy: '',
          deletedByType: ChatDeletedByType.NONE,
          pinned: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        photoCacheRef.current.delete(`${roomId}:${msg.id}`);
        deletedCacheRef.current.set(`${roomId}:${msg.id}`, true);
        setPhotoCacheVersion((v) => v + 1);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${roomId}/messages/${msg.id}`);
        throw new Error('বার্তাটি মুছে ফেলা যায়নি। আবার চেষ্টা করুন।');
      }
    },
    [uid, profile, actualRole, isApproved, isManager, roomMeta],
  );

  const pinMessage = useCallback(
    async (roomId: ChatRoomId, msg: ChatMessageRecord) => {
      if (!uid || !profile || !actualRole) {
        throw new Error('লগইন করা প্রয়োজন।');
      }
      if (!isManager && msg.senderUid !== uid) {
        throw new Error('শুধু সভাপতি, সাধারণ সম্পাদক বা বার্তাদাতা পিন করতে পারবেন।');
      }
      if (msg.deleted || msg.type === ChatMessageType.SYSTEM) return;

      const currentMeta = roomMeta[roomId];
      const existingPins: ChatPinnedItem[] = Array.isArray(currentMeta?.pinnedList)
        ? [...currentMeta.pinnedList]
        : currentMeta?.pinnedMessageId
          ? [
              {
                messageId: currentMeta.pinnedMessageId,
                type: 'text',
                text: currentMeta.pinnedText,
                senderUid: '',
                senderName: currentMeta.pinnedSenderName,
                pinnedByUid: currentMeta.pinnedBy,
                pinnedByName: '',
                pinnedAtMs: currentMeta.pinnedAt?.toMillis?.() ?? Date.now() - 1000,
              },
            ]
          : [];

      const pinnedText =
        msg.type === ChatMessageType.PHOTO && !msg.text
          ? 'ছবি'
          : msg.type === ChatMessageType.POLL
            ? firstLinePreview(msg.text || 'মতামত জরিপ', 200)
            : firstLinePreview(msg.text || 'ছবি', 200);

      const newPinEntry: ChatPinnedItem = {
        messageId: msg.id,
        type:
          msg.type === ChatMessageType.POLL
            ? 'poll'
            : msg.type === ChatMessageType.PHOTO
              ? 'photo'
              : 'text',
        ...(msg.pollId ? { pollId: msg.pollId } : {}),
        text: pinnedText,
        senderUid: msg.senderUid,
        senderName: msg.senderName,
        pinnedByUid: uid,
        pinnedByName: profile.name,
        pinnedAtMs: Date.now(),
      };

      const deduped = [
        newPinEntry,
        ...existingPins.filter((p) => p.messageId !== msg.id),
      ].slice(0, CHAT_LIMITS.maxPinnedItems);

      const batch = writeBatch(db);
      batch.update(doc(db, 'chatRooms', roomId, 'messages', msg.id), {
        pinned: true,
        updatedAt: serverTimestamp(),
      });

      const roomRef = doc(db, 'chatRooms', roomId);
      if (currentMeta) {
        batch.update(roomRef, {
          pinnedMessageId: msg.id,
          pinnedText,
          pinnedSenderName: msg.senderName,
          pinnedBy: uid,
          pinnedAt: serverTimestamp(),
          pinnedList: deduped,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(roomRef, {
          id: roomId,
          pinnedMessageId: msg.id,
          pinnedText,
          pinnedSenderName: msg.senderName,
          pinnedBy: uid,
          pinnedAt: serverTimestamp(),
          pinnedList: deduped,
          lastMessageId: msg.id,
          lastMessageText: pinnedText,
          lastMessageSenderName: msg.senderName,
          lastMessageType: msg.type,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const isPoll = msg.type === ChatMessageType.POLL;
      const sysId = makeId('sys');
      batch.set(doc(db, 'chatRooms', roomId, 'messages', sysId), {
        id: sysId,
        roomId,
        type: ChatMessageType.SYSTEM,
        text: isPoll
          ? `${profile.name} একটি পোল পিন করেছেন`
          : `${profile.name} একটি বার্তা পিন করেছেন`,
        hasPhoto: false,
        senderUid: 'system',
        senderName: 'সিস্টেম',
        senderRole: '',
        replyToId: '',
        replyToSenderName: '',
        replyToText: '',
        edited: false,
        deleted: false,
        deletedBy: '',
        deletedByType: ChatDeletedByType.NONE,
        pinned: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        void logClubAudit({
          action: isPoll ? 'chat_poll_pin' : 'chat_message_pin',
          category: 'committee',
          targetId: msg.pollId || msg.id,
          targetName: pinnedText.slice(0, 120),
          summary: `${profile.name} (${roomId === ChatRoomId.COMMITTEE ? 'কমিটি' : 'সাধারণ'} চ্যাট) একটি ${isPoll ? 'পোল' : 'বার্তা'} পিন করেছেন`,
          actorUid: uid,
          actorName: profile.name,
          actorRole: actualRole,
          clubId: OWNER_CLUB_ID,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${roomId}`);
        throw new Error('পিন করা যায়নি।');
      }
    },
    [uid, profile, actualRole, isManager, roomMeta],
  );

  const unpinMessage = useCallback(
    async (roomId: ChatRoomId, targetMessageId?: string) => {
      if (!uid || !profile || !actualRole) {
        throw new Error('লগইন করা প্রয়োজন।');
      }
      const currentMeta = roomMeta[roomId];
      const existingPins: ChatPinnedItem[] = Array.isArray(currentMeta?.pinnedList)
        ? [...currentMeta.pinnedList]
        : currentMeta?.pinnedMessageId
          ? [
              {
                messageId: currentMeta.pinnedMessageId,
                type: 'text',
                text: currentMeta.pinnedText,
                senderUid: '',
                senderName: currentMeta.pinnedSenderName,
                pinnedByUid: currentMeta.pinnedBy,
                pinnedByName: '',
                pinnedAtMs: currentMeta.pinnedAt?.toMillis?.() ?? 0,
              },
            ]
          : [];

      const messageIdToRemove = targetMessageId || existingPins[0]?.messageId || currentMeta?.pinnedMessageId;
      if (!messageIdToRemove) return;

      const targetItem = existingPins.find((p) => p.messageId === messageIdToRemove);
      const isCreator =
        targetItem?.senderUid === uid ||
        targetItem?.pinnedByUid === uid ||
        currentMeta?.pinnedBy === uid;
      if (!isManager && !isCreator) {
        throw new Error('শুধু সভাপতি, সাধারণ সম্পাদক বা পিনকারী আনপিন করতে পারবেন।');
      }

      const nextPins = existingPins.filter((p) => p.messageId !== messageIdToRemove);
      const top = nextPins[0];

      const batch = writeBatch(db);
      try {
        const prevRef = doc(db, 'chatRooms', roomId, 'messages', messageIdToRemove);
        const prevSnap = await getDoc(prevRef);
        if (prevSnap.exists() && !prevSnap.data().deleted) {
          batch.update(prevRef, {
            pinned: false,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore if doc unreadable
      }

      batch.update(doc(db, 'chatRooms', roomId), {
        pinnedList: nextPins,
        pinnedMessageId: top?.messageId || '',
        pinnedText: top?.text || '',
        pinnedSenderName: top?.senderName || '',
        pinnedBy: top?.pinnedByUid || '',
        pinnedAt: top ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
      });

      const isPoll = targetItem?.type === 'poll';
      const sysId = makeId('sys');
      batch.set(doc(db, 'chatRooms', roomId, 'messages', sysId), {
        id: sysId,
        roomId,
        type: ChatMessageType.SYSTEM,
        text: isPoll
          ? `${profile.name} পিন করা পোলটি সরিয়েছেন`
          : `${profile.name} পিন করা বার্তাটি সরিয়েছেন`,
        hasPhoto: false,
        senderUid: 'system',
        senderName: 'সিস্টেম',
        senderRole: '',
        replyToId: '',
        replyToSenderName: '',
        replyToText: '',
        edited: false,
        deleted: false,
        deletedBy: '',
        deletedByType: ChatDeletedByType.NONE,
        pinned: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        void logClubAudit({
          action: isPoll ? 'chat_poll_unpin' : 'chat_message_unpin',
          category: 'committee',
          targetId: targetItem?.pollId || messageIdToRemove,
          targetName: (targetItem?.text || '').slice(0, 120),
          summary: `${profile.name} (${roomId === ChatRoomId.COMMITTEE ? 'কমিটি' : 'সাধারণ'} চ্যাট) একটি ${isPoll ? 'পোল' : 'বার্তা'} আনপিন করেছেন`,
          actorUid: uid,
          actorName: profile.name,
          actorRole: actualRole,
          clubId: OWNER_CLUB_ID,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${roomId}`);
        throw new Error('পিন সরানো যায়নি।');
      }
    },
    [uid, profile, actualRole, isManager, roomMeta],
  );

  const loadChatPhoto = useCallback(
    async (roomId: ChatRoomId, messageId: string): Promise<string | null> => {
      const key = `${roomId}:${messageId}`;
      if (photoCacheRef.current.has(key)) {
        return photoCacheRef.current.get(key) ?? null;
      }
      const existing = photoInflightRef.current.get(key);
      if (existing) return existing;

      const promise = (async () => {
        try {
          const snap = await getDoc(doc(db, 'chatRooms', roomId, 'photos', messageId));
          const url = snap.exists() ? (snap.data().dataUrl as string) || null : null;
          photoCacheRef.current.set(key, url);
          setPhotoCacheVersion((v) => v + 1);
          return url;
        } catch {
          return null;
        } finally {
          photoInflightRef.current.delete(key);
        }
      })();

      photoInflightRef.current.set(key, promise);
      return promise;
    },
    [],
  );

  const getCachedPhoto = useCallback(
    (roomId: ChatRoomId, messageId: string): string | undefined => {
      // Touch photoCacheVersion so consumers re-render when cache populates
      void photoCacheVersion;
      const val = photoCacheRef.current.get(`${roomId}:${messageId}`);
      return val || undefined;
    },
    [photoCacheVersion],
  );

  const checkReplyDeleted = useCallback(
    async (roomId: ChatRoomId, messageId: string): Promise<boolean> => {
      const key = `${roomId}:${messageId}`;
      if (deletedCacheRef.current.has(key)) {
        return deletedCacheRef.current.get(key) ?? false;
      }
      const existing = deletedInflightRef.current.get(key);
      if (existing) return existing;

      const promise = (async () => {
        try {
          const snap = await getDoc(doc(db, 'chatRooms', roomId, 'messages', messageId));
          const deleted = snap.exists() ? Boolean(snap.data().deleted) : false;
          deletedCacheRef.current.set(key, deleted);
          return deleted;
        } catch {
          return false;
        } finally {
          deletedInflightRef.current.delete(key);
        }
      })();

      deletedInflightRef.current.set(key, promise);
      return promise;
    },
    [],
  );

  const getCachedDeletedStatus = useCallback(
    (roomId: ChatRoomId, messageId: string): boolean | undefined => {
      return deletedCacheRef.current.get(`${roomId}:${messageId}`);
    },
    [],
  );

  const value = useMemo<ChatContextValue>(
    () => ({
      isCommittee,
      isManager,
      accessibleRooms,
      roomMeta,
      readStates,
      recentMessagesByRoom,
      recentOldestDocByRoom,
      recentLoadedByRoom,
      unreadCounts,
      totalUnreadBadge,
      moderationLogs,
      pendingByRoom,
      drafts,
      setDraft,
      markRoomRead,
      toggleRoomMute,
      sendMessage,
      sendPollMessage,
      dismissPending,
      editMessage,
      deleteMessage,
      pinMessage,
      unpinMessage,
      loadChatPhoto,
      getCachedPhoto,
      resolveSenderPhoto,
      checkReplyDeleted,
      getCachedDeletedStatus,
    }),
    [
      isCommittee,
      isManager,
      accessibleRooms,
      roomMeta,
      readStates,
      recentMessagesByRoom,
      recentOldestDocByRoom,
      recentLoadedByRoom,
      unreadCounts,
      totalUnreadBadge,
      moderationLogs,
      pendingByRoom,
      drafts,
      setDraft,
      markRoomRead,
      toggleRoomMute,
      sendMessage,
      sendPollMessage,
      dismissPending,
      editMessage,
      deleteMessage,
      pinMessage,
      unpinMessage,
      loadChatPhoto,
      getCachedPhoto,
      resolveSenderPhoto,
      checkReplyDeleted,
      getCachedDeletedStatus,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within ChatProvider');
  }
  return ctx;
}
