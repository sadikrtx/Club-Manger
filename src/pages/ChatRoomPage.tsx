import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  ArrowDown,
  Bell,
  BellOff,
  CornerUpLeft,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Pin,
  PinOff,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ChatBubble, PendingChatBubble } from '../components/ChatBubble';
import { ChatSeenBySheet } from '../components/ChatSeenBySheet';
import { DesktopChatSidebar } from '../components/DesktopChatSidebar';
import { ReportFullViewerModal } from '../components/ReportChartCard';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import type { UniversalReportPayload } from '../types/feed';
import { useChat } from '../context/ChatContext';
import { useMembers } from '../context/MembersContext';
import { usePresence } from '../context/PresenceContext';
import { PresenceDot } from '../components/PresenceDot';
import {
  fetchChatSeenDetails,
  useChatSeenObserver,
  type ChatSeenDetailsResult,
} from '../lib/chatSeen';
import { db } from '../lib/firebase';
import { isClubRole } from '../lib/roles';
import {
  dateFromTimestamp,
  dateKeyFromDate,
  firstLinePreview,
  formatChatDateLabel,
} from '../lib/chatTime';
import { formatTimestampBnEn } from '../lib/datetime';
import { formatCountBn } from '../lib/format';
import {
  CHAT_COMMITTEE_ROOM,
  CHAT_GENERAL_ROOM,
  CHAT_LIMITS,
  ChatMessageType,
  ChatRoomId,
  DELETED_MESSAGE_TEXT,
  type ChatMessageRecord,
  type PendingChatMessage,
  type ReplyDraft,
} from '../types/chat';
import { ClubChatExternalButtons } from '../components/ClubQuickLinks';
import { ClubRole, MemberStatus } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';

interface ChatRoomPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function ChatRoomPage({ onToast }: ChatRoomPageProps) {
  const { roomId: rawRoomId } = useParams<{ roomId: string }>();
  const { firebaseUser, profile, clubProfile, clubLogoUrl } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { members, photoMap } = useMembers();
  const { getMemberPresence } = usePresence();
  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );
  const committeeMembers = useMemo(
    () => activeMembers.filter((m) => m.role !== ClubRole.MEMBER),
    [activeMembers],
  );
  const onlineCommitteeCount = useMemo(
    () => committeeMembers.filter((m) => getMemberPresence({ memberId: m.id }).online).length,
    [committeeMembers, getMemberPresence],
  );
  const onlineAllCount = useMemo(
    () => activeMembers.filter((m) => getMemberPresence({ memberId: m.id }).online).length,
    [activeMembers, getMemberPresence],
  );
  const currentMember = useMemo(() => {
    const email = (profile?.email || firebaseUser?.email || '').trim().toLowerCase();
    const name = (profile?.name || '').trim().toLowerCase();
    return (
      activeMembers.find((m) => email && (m.email || '').trim().toLowerCase() === email) ||
      activeMembers.find((m) => name && m.name.trim().toLowerCase() === name) ||
      null
    );
  }, [activeMembers, profile?.email, profile?.name, firebaseUser?.email]);
  const {
    isCommittee,
    isManager,
    roomMeta,
    readStates,
    moderationLogs,
    pendingByRoom,
    drafts,
    setDraft,
    markRoomRead,
    toggleRoomMute,
    sendMessage,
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
  } = useChat();

  const uid = firebaseUser?.uid || '';

  // Determine validated room without ever exposing committee room to members
  const isValidGeneral = rawRoomId === ChatRoomId.GENERAL;
  const isValidCommittee = rawRoomId === ChatRoomId.COMMITTEE && isCommittee;
  const roomId: ChatRoomId | null = isValidGeneral
    ? ChatRoomId.GENERAL
    : isValidCommittee
      ? ChatRoomId.COMMITTEE
      : null;

  const meta =
    roomId === ChatRoomId.COMMITTEE ? CHAT_COMMITTEE_ROOM : CHAT_GENERAL_ROOM;
  const currentRoomInfo = roomId ? roomMeta[roomId] : undefined;
  const isMuted = Boolean(roomId ? readStates[roomId]?.muted : false);
  const pendingMessages = roomId ? pendingByRoom[roomId] || [] : [];

  // Messages state: latest real-time batch + older paginated batches
  const [liveMessages, setLiveMessages] = useState<ChatMessageRecord[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const oldestDocRef = useRef<QueryDocumentSnapshot | null>(null);
  const liveOldestDocRef = useRef<QueryDocumentSnapshot | null>(null);

  // Scroll state
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollRootEl, setScrollRootEl] = useState<HTMLDivElement | null>(null);
  const setScrollContainerNode = useCallback((el: HTMLDivElement | null) => {
    scrollContainerRef.current = el;
    setScrollRootEl(el);
  }, []);
  const isNearBottomRef = useRef(true);
  const shouldInitialScrollRef = useRef(true);
  const prevScrollHeightRef = useRef<number | null>(null);
  const [showNewPill, setShowNewPill] = useState(false);
  const prevNewestIdRef = useRef<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Reply / Edit / Composer state
  const [replyDraft, setReplyDraft] = useState<ReplyDraft | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessageRecord | null>(null);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Action sheet, delete confirm, lightbox, moderation sheet, seen-by sheet
  const [actionMessage, setActionMessage] = useState<ChatMessageRecord | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    message: ChatMessageRecord;
    isModeration: boolean;
  } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; caption: string } | null>(null);
  const [viewingReport, setViewingReport] = useState<UniversalReportPayload | null>(null);
  const [showModLogs, setShowModLogs] = useState(false);
  const [seenTargetMessage, setSeenTargetMessage] = useState<ChatMessageRecord | null>(null);
  const [seenDetails, setSeenDetails] = useState<ChatSeenDetailsResult | null>(null);
  const [seenLoading, setSeenLoading] = useState(false);
  const [seenError, setSeenError] = useState(false);
  const seenReqIdRef = useRef(0);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPool, setSearchPool] = useState<ChatMessageRecord[] | null>(null);
  const [searchingRemote, setSearchingRemote] = useState(false);

  // Reply-deleted lookup refresh tick
  const [deletedTick, setDeletedTick] = useState(0);

  const actualViewerRole = isClubRole(profile?.role) ? profile.role : ClubRole.MEMBER;
  const { registerSeenTarget } = useChatSeenObserver({
    enabled: Boolean(roomId && uid && !loadingInitial && !isDemo),
    target: roomId ? { kind: 'owner', roomId } : null,
    viewer: uid
      ? {
          uid,
          memberId: currentMember?.id,
          name: profile?.name || currentMember?.name || 'সদস্য',
          role: actualViewerRole,
        }
      : null,
    scrollRoot: scrollRootEl,
  });

  const loadSeenByDetails = useCallback(
    async (msg: ChatMessageRecord) => {
      if (!roomId) return;
      const reqId = ++seenReqIdRef.current;
      setSeenTargetMessage(msg);
      setSeenLoading(true);
      setSeenError(false);
      if (isDemo && demoRichData) {
        setSeenDetails(demoRichData.buildChatSeenDetailsForMessage(msg, roomId === ChatRoomId.COMMITTEE));
        setSeenLoading(false);
        return;
      }
      try {
        const res = await fetchChatSeenDetails({
          target: { kind: 'owner', roomId },
          messageId: msg.id,
          senderUid: msg.senderUid,
          senderName: msg.senderName,
          senderMemberId: msg.senderUid === uid ? currentMember?.id : undefined,
          senderEmail: msg.senderUid === uid ? (profile?.email || firebaseUser?.email || '') : undefined,
          isCommitteeRoom: roomId === ChatRoomId.COMMITTEE,
          members: activeMembers.map((m) => ({
            id: m.id,
            name: m.name,
            email: m.email,
            role: m.role,
            status: m.status,
            photo: photoMap[m.id],
          })),
          resolveFallbackPhoto: resolveSenderPhoto,
        });
        if (seenReqIdRef.current === reqId) {
          setSeenDetails(res);
        }
      } catch (err) {
        console.warn('fetchChatSeenDetails error:', err);
        if (seenReqIdRef.current === reqId) {
          setSeenError(true);
        }
      } finally {
        if (seenReqIdRef.current === reqId) {
          setSeenLoading(false);
        }
      }
    },
    [
      roomId,
      uid,
      currentMember?.id,
      profile?.email,
      firebaseUser?.email,
      activeMembers,
      photoMap,
      resolveSenderPhoto,
      isDemo,
      demoRichData,
    ],
  );

  // Combine older + live messages chronologically, deduplicated
  const messages = useMemo(() => {
    const map = new Map<string, ChatMessageRecord>();
    for (const m of olderMessages) map.set(m.id, m);
    for (const m of liveMessages) map.set(m.id, m);
    const merged = Array.from(map.values());
    merged.sort((a, b) => {
      const am = a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
      const bm = b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
      if (am !== bm) return am - bm;
      return a.id.localeCompare(b.id);
    });
    return merged;
  }, [olderMessages, liveMessages]);

  const messageMap = useMemo(() => {
    const m = new Map<string, ChatMessageRecord>();
    for (const item of messages) m.set(item.id, item);
    return m;
  }, [messages]);

  const visiblePendingMessages = useMemo(
    () => pendingMessages.filter((p) => !messageMap.has(p.clientId)),
    [pendingMessages, messageMap],
  );

  // Reset per-room state when switching rooms
  useEffect(() => {
    if (!roomId) return;
    setLiveMessages([]);
    setOlderMessages([]);
    setLoadingInitial(true);
    setHasMoreOlder(false);
    oldestDocRef.current = null;
    liveOldestDocRef.current = null;
    shouldInitialScrollRef.current = true;
    prevNewestIdRef.current = null;
    setShowNewPill(false);
    setReplyDraft(null);
    setEditingMessage(null);
    setEditText('');
    setSelectedFile(null);
    setSelectedFilePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setActionMessage(null);
    setConfirmDeleteTarget(null);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchPool(null);
    setHighlightedId(null);
    setSeenTargetMessage(null);
    setSeenDetails(null);
    setSeenError(false);
    try {
      localStorage.setItem('clubmanager_last_chat_room', roomId);
      if (uid) {
        localStorage.setItem(`clubmanager_last_chat_room_${uid}`, roomId);
      }
    } catch {
      // ignore storage errors
    }
  }, [roomId, uid]);

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      if (selectedFilePreview) URL.revokeObjectURL(selectedFilePreview);
    };
  }, [selectedFilePreview]);

  // Real-time listener on latest 50 messages in the active room
  useEffect(() => {
    if (!roomId) return;
    if (isDemo && demoRichData) {
      const demoMsgs = demoRichData.chatMessagesByRoom[roomId] || [];
      setLiveMessages([...demoMsgs].reverse());
      setLoadingInitial(false);
      setHasMoreOlder(false);
      return;
    }

    const q = query(
      collection(db, 'chatRooms', roomId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(CHAT_LIMITS.pageSize),
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMessageRecord);
        setLiveMessages(list);
        setLoadingInitial(false);
        if (snap.docs.length > 0) {
          liveOldestDocRef.current = snap.docs[snap.docs.length - 1];
          if (!oldestDocRef.current) {
            oldestDocRef.current = snap.docs[snap.docs.length - 1];
            setHasMoreOlder(snap.docs.length === CHAT_LIMITS.pageSize);
          }
        } else {
          setHasMoreOlder(false);
        }
        // Mark room read while open
        void markRoomRead(roomId);
      },
      (err) => {
        setLoadingInitial(false);
        console.warn('Chat room listener error', err);
        onToast('error', 'বার্তাগুলো লোড করা যায়নি।');
      },
    );

    return () => unsub();
  }, [roomId, markRoomRead, onToast, isDemo, demoRichData]);

  // Lazy lookup for reply quotes referencing unloaded older messages
  useEffect(() => {
    if (!roomId || isDemo) return;
    let active = true;
    const toCheck: string[] = [];
    for (const msg of messages) {
      if (
        msg.replyToId &&
        !msg.deleted &&
        !messageMap.has(msg.replyToId) &&
        getCachedDeletedStatus(roomId, msg.replyToId) === undefined
      ) {
        toCheck.push(msg.replyToId);
      }
    }
    if (toCheck.length === 0) return;
    const unique = Array.from(new Set(toCheck)).slice(0, 15);
    void Promise.all(unique.map((id) => checkReplyDeleted(roomId, id))).then(() => {
      if (active) setDeletedTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, [roomId, messages, messageMap, checkReplyDeleted, getCachedDeletedStatus, isDemo]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setShowNewPill(false);
  }, []);

  // Preserve scroll position after prepending older messages
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (prevScrollHeightRef.current !== null) {
      const delta = el.scrollHeight - prevScrollHeightRef.current;
      el.scrollTop += delta;
      prevScrollHeightRef.current = null;
    }
  }, [olderMessages]);

  // Auto-scroll on initial load & on incoming newest message when near bottom
  useEffect(() => {
    if (loadingInitial) return;
    if (shouldInitialScrollRef.current && (messages.length > 0 || pendingMessages.length > 0)) {
      shouldInitialScrollRef.current = false;
      requestAnimationFrame(() => scrollToBottom('auto'));
      const newest = messages[messages.length - 1];
      prevNewestIdRef.current = newest?.id ?? null;
      return;
    }

    const newest = messages[messages.length - 1];
    if (!newest) return;
    if (prevNewestIdRef.current && newest.id !== prevNewestIdRef.current) {
      prevNewestIdRef.current = newest.id;
      if (newest.senderUid === uid || isNearBottomRef.current) {
        requestAnimationFrame(() => scrollToBottom('smooth'));
      } else if (newest.type !== ChatMessageType.SYSTEM) {
        setShowNewPill(true);
      }
    } else if (!prevNewestIdRef.current) {
      prevNewestIdRef.current = newest.id;
    }
  }, [messages, pendingMessages.length, loadingInitial, uid, scrollToBottom]);

  // Keep textarea height synced to draft or edit text
  const composerValue = editingMessage ? editText : roomId ? drafts[roomId] || '' : '';
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [composerValue]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom <= 140;
    isNearBottomRef.current = near;
    if (near && showNewPill) {
      setShowNewPill(false);
    }
  }, [showNewPill]);

  const handleLoadOlder = useCallback(async () => {
    if (isDemo || !roomId || loadingOlder || !hasMoreOlder) return;
    const cursor = oldestDocRef.current || liveOldestDocRef.current;
    if (!cursor) {
      setHasMoreOlder(false);
      return;
    }
    setLoadingOlder(true);
    const el = scrollContainerRef.current;
    prevScrollHeightRef.current = el ? el.scrollHeight : null;

    try {
      const q = query(
        collection(db, 'chatRooms', roomId, 'messages'),
        orderBy('createdAt', 'desc'),
        startAfter(cursor),
        limit(CHAT_LIMITS.pageSize),
      );
      const snap = await getDocs(q);
      if (snap.docs.length > 0) {
        oldestDocRef.current = snap.docs[snap.docs.length - 1];
        const batch = snap.docs.map((d) => d.data() as ChatMessageRecord);
        setOlderMessages((prev) => {
          const map = new Map<string, ChatMessageRecord>();
          for (const item of batch) map.set(item.id, item);
          for (const item of prev) map.set(item.id, item);
          return Array.from(map.values());
        });
        setHasMoreOlder(snap.docs.length === CHAT_LIMITS.pageSize);
      } else {
        setHasMoreOlder(false);
        prevScrollHeightRef.current = null;
      }
    } catch (err) {
      prevScrollHeightRef.current = null;
      console.warn('loadOlder failed', err);
      onToast('error', 'আগের বার্তাগুলো আনা যায়নি।');
    } finally {
      setLoadingOlder(false);
    }
  }, [isDemo, roomId, loadingOlder, hasMoreOlder, onToast]);

  const handleJumpToMessage = useCallback(
    (targetId: string) => {
      if (!targetId) return;
      const el = document.getElementById(`chat-msg-${targetId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedId(targetId);
        window.setTimeout(() => {
          setHighlightedId((curr) => (curr === targetId ? null : curr));
        }, 1800);
        return;
      }
      // If found in remote search pool, merge it into olderMessages temporarily then scroll
      if (searchPool) {
        const found = searchPool.find((m) => m.id === targetId);
        if (found) {
          setOlderMessages((prev) =>
            prev.some((p) => p.id === found.id) ? prev : [found, ...prev],
          );
          requestAnimationFrame(() => {
            window.setTimeout(() => {
              const targetEl = document.getElementById(`chat-msg-${targetId}`);
              if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setHighlightedId(targetId);
                window.setTimeout(() => {
                  setHighlightedId((curr) => (curr === targetId ? null : curr));
                }, 1800);
              }
            }, 80);
          });
          return;
        }
      }
      onToast('error', 'মূল বার্তাটি দেখতে "আগের বার্তা দেখুন" চাপুন।');
    },
    [searchPool, onToast],
  );

  // Remote search loader (scans up to 500 recent messages in this room for accurate Bangla substring search)
  useEffect(() => {
    if (!searchOpen || !roomId) return;
    if (isDemo) {
      setSearchPool(messages);
      setSearchingRemote(false);
      return;
    }
    if (searchPool !== null) return;
    let active = true;
    setSearchingRemote(true);
    const q = query(
      collection(db, 'chatRooms', roomId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(500),
    );
    void getDocs(q)
      .then((snap) => {
        if (!active) return;
        setSearchPool(snap.docs.map((d) => d.data() as ChatMessageRecord));
      })
      .catch((err) => {
        console.warn('search fetch error', err);
      })
      .finally(() => {
        if (active) setSearchingRemote(false);
      });
    return () => {
      active = false;
    };
  }, [searchOpen, roomId, searchPool, isDemo, messages]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const source = searchPool && searchPool.length >= messages.length ? searchPool : messages;
    return source
      .filter(
        (m) =>
          !m.deleted &&
          m.type !== ChatMessageType.SYSTEM &&
          (m.text.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q)),
      )
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  }, [searchQuery, searchPool, messages]);

  const handleToggleMute = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!roomId) return;
    try {
      const next = await toggleRoomMute(roomId);
      onToast('success', next ? 'এই রুমের শব্দ বন্ধ করা হয়েছে।' : 'এই রুমের শব্দ চালু হয়েছে।');
    } catch {
      onToast('error', 'সেটিংস পরিবর্তন করা যায়নি।');
    }
  };

  const handleSelectPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('error', 'শুধু JPG, PNG অথবা WebP ছবি দিন।');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onToast('error', 'ছবির আকার ১০ এমবি-এর কম হতে হবে।');
      return;
    }
    setSelectedFilePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setSelectedFile(file);
    setEditingMessage(null);
    textareaRef.current?.focus();
  };

  const clearSelectedPhoto = () => {
    setSelectedFile(null);
    setSelectedFilePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!roomId) return;
    if (isDemo) {
      triggerReadOnly();
      return;
    }

    if (editingMessage) {
      setSavingEdit(true);
      try {
        await editMessage(roomId, editingMessage, editText);
        setEditingMessage(null);
        setEditText('');
        onToast('success', 'বার্তাটি সম্পাদনা করা হয়েছে।');
      } catch (err) {
        onToast(
          'error',
          err instanceof Error ? err.message : 'বার্তাটি সম্পাদনা করা যায়নি।',
        );
      } finally {
        setSavingEdit(false);
      }
      return;
    }

    const currentDraft = drafts[roomId] || '';
    const trimmed = currentDraft.trim();
    if (!selectedFile && !trimmed) return;

    const fileToSend = selectedFile;
    const previewToSend = selectedFilePreview;
    const replyToSend = replyDraft;

    // Clear composer immediately for snappy mobile feel
    setDraft(roomId, '');
    setReplyDraft(null);
    setSelectedFile(null);
    setSelectedFilePreview(null);

    try {
      await sendMessage({
        roomId,
        text: trimmed,
        file: fileToSend,
        photoPreviewUrl: previewToSend,
        replyTo: replyToSend,
      });
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'বার্তা পাঠানো যায়নি।',
      );
    }
  };

  const handleRetryPending = (pending: PendingChatMessage) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    void sendMessage({
      roomId: pending.roomId,
      text: pending.text,
      file: pending.file || null,
      photoPreviewUrl: pending.photoPreviewUrl || null,
      replyTo: pending.replyTo || null,
      retryClientId: pending.clientId,
    });
  };

  const handleStartReply = (msg: ChatMessageRecord) => {
    setActionMessage(null);
    setEditingMessage(null);
    setReplyDraft({
      id: msg.id,
      senderName: msg.senderName,
      text: msg.text,
      isPhoto: msg.type === ChatMessageType.PHOTO,
    });
    textareaRef.current?.focus();
  };

  const handleStartEdit = (msg: ChatMessageRecord) => {
    setActionMessage(null);
    setReplyDraft(null);
    clearSelectedPhoto();
    setEditingMessage(msg);
    setEditText(msg.text);
    textareaRef.current?.focus();
  };

  const handleConfirmDelete = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!roomId || !confirmDeleteTarget) return;
    setDeletingBusy(true);
    try {
      await deleteMessage(
        roomId,
        confirmDeleteTarget.message,
        confirmDeleteTarget.isModeration,
      );
      setConfirmDeleteTarget(null);
      onToast('success', 'বার্তাটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'বার্তাটি মুছে ফেলা যায়নি।',
      );
    } finally {
      setDeletingBusy(false);
    }
  };

  const handlePinToggle = async (msg: ChatMessageRecord) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!roomId) return;
    setActionMessage(null);
    const isCurrentlyPinned = currentRoomInfo?.pinnedMessageId === msg.id;
    try {
      if (isCurrentlyPinned) {
        await unpinMessage(roomId);
        onToast('success', 'পিন সরানো হয়েছে।');
      } else {
        await pinMessage(roomId, msg);
        onToast('success', 'বার্তাটি পিন করা হয়েছে।');
      }
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'কাজটি করা যায়নি।',
      );
    }
  };

  // Redirect unauthorized / unknown room cleanly without mentioning committee room name
  if (!roomId) {
    return <Navigate to="/chat/general" replace />;
  }

  const canEditMessage = (msg: ChatMessageRecord): boolean => {
    if (msg.senderUid !== uid || msg.deleted || msg.type === ChatMessageType.SYSTEM) {
      return false;
    }
    const createdMs = msg.createdAt?.toMillis?.() ?? 0;
    if (!createdMs) return true;
    return Date.now() - createdMs <= CHAT_LIMITS.editWindowMs;
  };

  const roomModLogs = moderationLogs.filter((l) => l.roomId === roomId);

  return (
    <div
      className={
        isCommittee
          ? 'lg:grid lg:h-[calc(100dvh-7rem)] lg:grid-cols-[300px_1fr] lg:gap-4'
          : ''
      }
    >
      {isCommittee && (
        <DesktopChatSidebar activeRoomId={roomId} className="hidden lg:flex lg:h-full" />
      )}
      <div
        className={`flex h-[calc(100dvh-3rem)] min-h-0 flex-col overflow-hidden md:h-[calc(100dvh-2.5rem)] ${
          isCommittee ? 'lg:h-full' : 'lg:h-[calc(100dvh-7rem)]'
        }`}
      >
        {/* Glass Room Header */}
        <div className="glass-surface z-20 mx-3 mt-2 shrink-0 rounded-[20px] px-3 py-2 md:mx-0 md:mt-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                roomId === ChatRoomId.COMMITTEE
                  ? 'bg-emerald-100 text-[#065F46]'
                  : 'bg-emerald-50 text-[#059669]'
              }`}
            >
              {roomId === ChatRoomId.COMMITTEE ? (
                <Lock className="h-4.5 w-4.5" />
              ) : (
                <Users className="h-4.5 w-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-bold text-[#10231C]">
                {meta.name}
              </h2>
              <p className="inline-flex items-center gap-1.5 truncate text-[11px] text-[#47635A]">
                {isMuted ? (
                  <span>শব্দ বন্ধ আছে</span>
                ) : (
                  <>
                    <span>
                      {formatCountBn(
                        roomId === ChatRoomId.COMMITTEE
                          ? committeeMembers.length
                          : activeMembers.length,
                      )}{' '}
                      জন সদস্য
                    </span>
                    <span aria-hidden="true">·</span>
                    <PresenceDot
                      online={
                        (roomId === ChatRoomId.COMMITTEE ? onlineCommitteeCount : onlineAllCount) > 0
                      }
                      size="xs"
                    />
                    <span className="font-semibold text-[#065F46]">
                      {formatCountBn(
                        roomId === ChatRoomId.COMMITTEE ? onlineCommitteeCount : onlineAllCount,
                      )}{' '}
                      জন অনলাইন
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setSearchQuery('');
              }}
              aria-label="বার্তা খুঁজুন"
              title="বার্তা খুঁজুন"
              className={`tap-scale flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                searchOpen
                  ? 'border-[#059669]/40 bg-emerald-100 text-[#065F46]'
                  : 'border-white bg-white/80 text-[#47635A]'
              }`}
            >
              <Search className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
              title={isMuted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
              className={`tap-scale inline-flex h-12 min-w-[48px] items-center justify-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors ${
                isMuted
                  ? 'border-amber-200 bg-amber-100 text-amber-800'
                  : 'border-white bg-white/80 text-[#47635A]'
              }`}
            >
              {isMuted ? <BellOff className="h-4 w-4 shrink-0" /> : <Bell className="h-4 w-4 shrink-0" />}
              <span className="hidden sm:inline">{isMuted ? 'চালু' : 'নীরব'}</span>
            </button>

            {isManager && (
              <button
                type="button"
                onClick={() => setShowModLogs(true)}
                aria-label="মুছে ফেলা বার্তার তালিকা"
                title="মুছে ফেলা বার্তার তালিকা"
                className="tap-scale relative inline-flex h-12 min-w-[48px] items-center justify-center gap-1 rounded-full border border-white bg-white/80 px-2.5 text-xs font-semibold text-[#47635A]"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">মুছে ফেলা</span>
              </button>
            )}
          </div>
        </div>

        <ClubChatExternalButtons clubId={OWNER_CLUB_ID} className="mt-2" />

        {/* Mobile Room Switcher for Committee Members (remembered on /chat) */}
        {isCommittee && (
          <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[#10231C]/8 pt-2 lg:hidden">
            <Link
              to="/chat/general"
              className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                roomId === ChatRoomId.GENERAL
                  ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                  : 'border-transparent bg-[#F3F6F5] text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>সাধারণ চ্যাট</span>
            </Link>
            <Link
              to="/chat/committee"
              className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                roomId === ChatRoomId.COMMITTEE
                  ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                  : 'border-transparent bg-[#F3F6F5] text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>কমিটি চ্যাট</span>
            </Link>
          </div>
        )}

        {/* In-room search panel */}
        {searchOpen && (
          <div className="mt-2 border-t border-[#10231C]/8 pt-2">
            <div className="flex items-center gap-2 rounded-full border border-[#059669]/30 bg-white/95 px-3 py-1.5">
              <Search className="h-4 w-4 shrink-0 text-[#059669]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="বার্তা বা নাম লিখে খুঁজুন…"
                autoFocus
                className="w-full min-w-0 bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="মুছে দিন"
                  className="text-[#47635A]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {searchQuery.trim() && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-2xl border border-white bg-white/95 p-1.5 shadow-sm">
                {searchingRemote && searchResults.length === 0 ? (
                  <p className="px-3 py-2 text-center text-xs text-[#47635A]">খোঁজা হচ্ছে…</p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-2 text-center text-xs text-[#47635A]">
                    "{searchQuery.trim()}" নামে কোনো বার্তা পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.slice(0, 20).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          handleJumpToMessage(item.id);
                          setSearchOpen(false);
                        }}
                        className="block w-full rounded-xl px-3 py-2 text-left transition-colors hover:bg-emerald-50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-[#065F46]">
                            {item.senderName}
                          </span>
                          <span className="shrink-0 text-[10px] text-[#47635A] tabular-nums">
                            {formatTimestampBnEn(item.createdAt)}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[#10231C]">
                          {item.type === ChatMessageType.PHOTO && !item.text
                            ? 'ছবি'
                            : item.text}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Slim Pinned Message Bar */}
      {currentRoomInfo?.pinnedMessageId && (
        <div className="z-10 mx-3 mt-1.5 flex shrink-0 items-center gap-2 rounded-2xl border border-[#059669]/25 bg-white/90 px-3 py-2 shadow-xs md:mx-0">
          <Pin className="h-4 w-4 shrink-0 text-[#059669]" />
          <button
            type="button"
            onClick={() => handleJumpToMessage(currentRoomInfo.pinnedMessageId)}
            className="min-w-0 flex-1 text-left"
          >
            <p className="truncate text-[11px] font-bold text-[#065F46]">
              পিন করা · {currentRoomInfo.pinnedSenderName}
            </p>
            <p className="truncate text-xs text-[#10231C]">{currentRoomInfo.pinnedText}</p>
          </button>
          {isManager && (
            <button
              type="button"
              onClick={() => {
                void unpinMessage(roomId).then(
                  () => onToast('success', 'পিন সরানো হয়েছে।'),
                  () => onToast('error', 'পিন সরানো যায়নি।'),
                );
              }}
              aria-label="পিন সরান"
              className="tap-scale flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[#065F46]"
            >
              <PinOff className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Scrollable Messages Area */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={setScrollContainerNode}
          onScroll={handleScroll}
          className="h-full overflow-y-auto px-3 pb-3 pt-3 md:px-1"
        >
          {/* Load older button */}
          {hasMoreOlder && (
            <div className="mb-3 flex justify-center">
              <button
                type="button"
                onClick={handleLoadOlder}
                disabled={loadingOlder}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/90 px-4 text-xs font-semibold text-[#065F46] shadow-xs disabled:opacity-60"
              >
                {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{loadingOlder ? 'লোড হচ্ছে…' : 'আগের বার্তা দেখুন'}</span>
              </button>
            </div>
          )}

          {/* Initial loading */}
          {loadingInitial ? (
            <div className="py-2">
              <SkeletonCards count={4} />
            </div>
          ) : messages.length === 0 && visiblePendingMessages.length === 0 ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-emerald-100 text-[#065F46]">
                <MessageCircle className="h-7 w-7" />
              </div>
              <p className="mt-3 text-[15px] font-bold text-[#10231C]">
                এখনো কোনো বার্তা নেই
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {messages.map((msg, idx) => {
                const prev = idx > 0 ? messages[idx - 1] : null;
                const msgDate = dateFromTimestamp(msg.createdAt);
                const prevDate = prev ? dateFromTimestamp(prev.createdAt) : null;
                const showDatePill =
                  !prevDate || dateKeyFromDate(msgDate) !== dateKeyFromDate(prevDate);

                const isOwn = msg.senderUid === uid;
                const showSenderInfo =
                  !isOwn &&
                  msg.type !== ChatMessageType.SYSTEM &&
                  (showDatePill ||
                    !prev ||
                    prev.type === ChatMessageType.SYSTEM ||
                    prev.senderUid !== msg.senderUid);

                // Resolve live deleted state of reply target
                void deletedTick;
                const replyLive = msg.replyToId ? messageMap.get(msg.replyToId) : undefined;
                const replyDeleted = msg.replyToId
                  ? replyLive
                    ? replyLive.deleted
                    : Boolean(getCachedDeletedStatus(roomId, msg.replyToId))
                  : false;

                const senderPhoto =
                  !isOwn && showSenderInfo
                    ? resolveSenderPhoto(msg.senderUid, msg.senderName)
                    : undefined;

                return (
                  <div key={msg.id} className={showSenderInfo && !showDatePill ? 'pt-2' : ''}>
                    {showDatePill && (
                      <div className="my-3 flex justify-center">
                        <span className="glass-surface rounded-full px-3 py-1 text-[11px] font-semibold text-[#47635A]">
                          {formatChatDateLabel(msgDate)}
                        </span>
                      </div>
                    )}
                    <ChatBubble
                      message={msg}
                      isOwn={isOwn}
                      showSenderInfo={showSenderInfo}
                      senderPhoto={senderPhoto}
                      senderOnline={
                        !isOwn && msg.type !== ChatMessageType.SYSTEM
                          ? getMemberPresence({ uid: msg.senderUid }).online
                          : undefined
                      }
                      replyDeleted={replyDeleted}
                      photoUrl={getCachedPhoto(roomId, msg.id)}
                      onLoadPhoto={() => {
                        void loadChatPhoto(roomId, msg.id);
                      }}
                      onOpenPhoto={(url, caption) => setLightbox({ url, caption })}
                      onOpenReport={(payload) => setViewingReport(payload)}
                      onJumpToMessage={handleJumpToMessage}
                      onOpenActions={(m) => setActionMessage(m)}
                      onQuickReply={handleStartReply}
                      highlighted={highlightedId === msg.id}
                      searchQuery={searchOpen ? searchQuery : ''}
                      bubbleRef={registerSeenTarget(
                        msg.id,
                        !isOwn && !msg.deleted && msg.type !== ChatMessageType.SYSTEM,
                      )}
                      onOpenSeenBy={(targetMsg) => {
                        void loadSeenByDetails(targetMsg);
                      }}
                    />
                  </div>
                );
              })}

              {/* Optimistic sending / failed messages (deduplicated against live snapshot) */}
              {visiblePendingMessages.map((pending) => (
                <div key={pending.clientId} className="pt-1">
                  <PendingChatBubble
                    pending={pending}
                    onRetry={handleRetryPending}
                    onDismiss={(id) => dismissPending(roomId, id)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* New message jump pill */}
        {showNewPill && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="tap-scale absolute bottom-3 left-1/2 z-20 inline-flex min-h-[44px] -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#059669] px-4 text-xs font-bold text-white shadow-lg shadow-[#059669]/30"
          >
            <span>নতুন বার্তা</span>
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Floating Glass Input Bar above Bottom Navigation */}
      <div className="z-20 mx-3 mb-[calc(5rem+env(safe-area-inset-bottom))] mt-1 shrink-0 md:mx-0 md:mb-0">
        {/* Reply / Edit preview strip */}
        {(replyDraft || editingMessage || selectedFilePreview) && (
          <div className="glass-surface mb-1.5 rounded-[18px] px-3 py-2">
            {replyDraft && (
              <div className="flex items-center justify-between gap-2 border-l-2 border-[#059669] pl-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold text-[#065F46]">
                    উত্তর: {replyDraft.senderName}
                  </p>
                  <p className="truncate text-xs text-[#47635A]">
                    {replyDraft.isPhoto && !replyDraft.text
                      ? 'ছবি'
                      : firstLinePreview(replyDraft.text, 100)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyDraft(null)}
                  aria-label="উত্তর বাতিল করুন"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#47635A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {editingMessage && (
              <div className="flex items-center justify-between gap-2 border-l-2 border-emerald-500 pl-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold text-[#065F46]">
                    বার্তা সম্পাদনা করছেন
                  </p>
                  <p className="truncate text-xs text-[#47635A]">
                    {firstLinePreview(editingMessage.text || 'ছবি', 100)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMessage(null);
                    setEditText('');
                  }}
                  aria-label="সম্পাদনা বাতিল করুন"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#47635A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {selectedFilePreview && (
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <img
                    src={selectedFilePreview}
                    alt="নির্বাচিত ছবি"
                    className="h-12 w-12 shrink-0 rounded-xl object-cover border border-white"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#10231C]">ছবি যুক্ত হয়েছে</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearSelectedPhoto}
                  aria-label="ছবি সরান"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#47635A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="glass-nav flex items-end gap-1.5 rounded-[26px] p-1.5"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleSelectPhoto}
            className="hidden"
          />

          {!editingMessage && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="ছবি যোগ করুন"
              className="tap-scale flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#065F46] transition-colors hover:bg-emerald-50"
            >
              <ImagePlus className="h-5 w-5" />
            </button>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={composerValue}
            onChange={(e) => {
              if (editingMessage) {
                setEditText(e.target.value);
              } else {
                setDraft(roomId, e.target.value);
              }
            }}
            onKeyDown={(e) => {
              // Desktop Enter sends; Shift+Enter inserts newline
              if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            maxLength={CHAT_LIMITS.textMax}
            placeholder={editingMessage ? 'বার্তা সম্পাদনা করুন…' : 'বার্তা লিখুন…'}
            className="max-h-[120px] min-h-[44px] flex-1 resize-none bg-transparent py-2.5 pl-1 pr-1 text-[15px] leading-snug text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none"
          />

          <button
            type="submit"
            disabled={
              savingEdit ||
              (editingMessage
                ? editingMessage.type === ChatMessageType.TEXT && !editText.trim()
                : !selectedFile && !(drafts[roomId] || '').trim())
            }
            aria-label={editingMessage ? 'সংরক্ষণ করুন' : 'পাঠান'}
            className="tap-scale flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#059669] text-white shadow-md shadow-[#059669]/25 transition-opacity disabled:opacity-45"
          >
            {savingEdit ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </button>
        </form>
      </div>

      {/* Action Bottom Sheet */}
      {actionMessage && (
        <div
          className="backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#10231C]/35 md:items-center md:p-4"
          onClick={() => setActionMessage(null)}
        >
          <div
            className="sheet-enter w-full max-w-md rounded-t-[26px] border border-white bg-white/95 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#10231C]/8 pb-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#10231C]">
                  {actionMessage.senderName}
                </p>
                <p className="truncate text-xs text-[#47635A]">
                  {actionMessage.deleted
                    ? DELETED_MESSAGE_TEXT
                    : firstLinePreview(actionMessage.text || 'ছবি', 80)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionMessage(null)}
                aria-label="বন্ধ করুন"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#47635A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => handleStartReply(actionMessage)}
                className="tap-scale flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-semibold text-[#10231C] hover:bg-emerald-50"
              >
                <CornerUpLeft className="h-4.5 w-4.5 text-[#059669]" />
                <span>উত্তর দিন</span>
              </button>

              {canEditMessage(actionMessage) && (
                <button
                  type="button"
                  onClick={() => handleStartEdit(actionMessage)}
                  className="tap-scale flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-semibold text-[#10231C] hover:bg-emerald-50"
                >
                  <Pencil className="h-4.5 w-4.5 text-[#059669]" />
                  <span>সম্পাদনা করুন</span>
                </button>
              )}

              {isManager && (
                <button
                  type="button"
                  onClick={() => void handlePinToggle(actionMessage)}
                  className="tap-scale flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-semibold text-[#10231C] hover:bg-emerald-50"
                >
                  {currentRoomInfo?.pinnedMessageId === actionMessage.id ? (
                    <>
                      <PinOff className="h-4.5 w-4.5 text-[#059669]" />
                      <span>পিন সরান</span>
                    </>
                  ) : (
                    <>
                      <Pin className="h-4.5 w-4.5 text-[#059669]" />
                      <span>পিন করুন</span>
                    </>
                  )}
                </button>
              )}

              {(actionMessage.senderUid === uid || isManager) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = actionMessage;
                    const isMod = target.senderUid !== uid && isManager;
                    setActionMessage(null);
                    setConfirmDeleteTarget({ message: target, isModeration: isMod });
                  }}
                  className="tap-scale flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-4.5 w-4.5" />
                  <span>
                    {actionMessage.senderUid === uid
                      ? 'বার্তা মুছে ফেলুন'
                      : 'বার্তা মুছে ফেলুন'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Bottom Sheet */}
      {confirmDeleteTarget && (
        <div
          className="backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#10231C]/40 md:items-center md:p-4"
          onClick={() => !deletingBusy && setConfirmDeleteTarget(null)}
        >
          <div
            className="sheet-enter w-full max-w-md rounded-t-[26px] border border-white bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-[#10231C]">বার্তাটি মুছে ফেলবেন?</h2>
            <p className="mt-1.5 text-sm text-[#47635A]">
              {confirmDeleteTarget.isModeration
                ? `সবার জন্য "${DELETED_MESSAGE_TEXT}" দেখাবে এবং মুছে ফেলা বার্তার তালিকায় তা সংরক্ষিত থাকবে।`
                : `সবার জন্য "${DELETED_MESSAGE_TEXT}" দেখাবে। এটি ফিরিয়ে আনা যাবে না।`}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setConfirmDeleteTarget(null)}
                className="tap-scale min-h-[48px] rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#47635A]"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-rose-600 text-sm font-semibold text-white disabled:opacity-60"
              >
                {deletingBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>মুছে ফেলুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Moderation Logs Bottom Sheet (Managers only) */}
      {isManager && showModLogs && (
        <div
          className="backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#10231C]/40 md:items-center md:p-4"
          onClick={() => setShowModLogs(false)}
        >
          <div
            className="sheet-enter flex max-h-[78dvh] w-full max-w-md flex-col rounded-t-[26px] border border-white bg-white p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-[#065F46]" />
                <h2 className="text-base font-bold text-[#10231C]">মুছে ফেলা বার্তার তালিকা</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModLogs(false)}
                aria-label="বন্ধ করুন"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[#47635A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto space-y-2">
              {roomModLogs.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#47635A]">
                  এই রুমে কোনো মডারেশন রেকর্ড নেই।
                </p>
              ) : (
                roomModLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-xs"
                  >
                    <p className="font-semibold text-[#10231C]">
                      {log.deletedByName}{' '}
                      <span className="font-normal text-[#47635A]">
                        — {log.originalSenderName}-এর একটি বার্তা মুছে ফেলেছেন
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-[#47635A]">
                      {formatTimestampBnEn(log.createdAt)} · আইডি: {log.messageId.slice(-8)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-screen Photo Lightbox */}
      {lightbox && (
        <div
          className="backdrop-enter fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/92 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="বন্ধ করুন"
            className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.caption || 'চ্যাটের ছবি'}
            className="max-h-[78dvh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          {lightbox.caption && (
            <p className="mt-3 max-w-lg rounded-2xl bg-black/60 px-4 py-2 text-center text-sm text-white">
              {lightbox.caption}
            </p>
          )}
        </div>
      )}

      <ReportFullViewerModal
        open={Boolean(viewingReport)}
        onClose={() => setViewingReport(null)}
        payload={viewingReport}
        brand={{
          clubNameBn: clubProfile?.nameBn || 'ক্লাব ম্যানেজার',
          clubNameEn: clubProfile?.nameEn,
          clubLogoUrl: clubLogoUrl || '',
        }}
      />

      <ChatSeenBySheet
        open={Boolean(seenTargetMessage)}
        onClose={() => {
          setSeenTargetMessage(null);
          setSeenDetails(null);
          setSeenError(false);
        }}
        loading={seenLoading}
        error={seenError}
        onRetry={
          seenTargetMessage
            ? () => {
                void loadSeenByDetails(seenTargetMessage);
              }
            : undefined
        }
        details={seenDetails}
      />
      </div>
    </div>
  );
}
