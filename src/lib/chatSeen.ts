import { useCallback, useEffect, useRef } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  serverTimestamp,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { isClubRole } from './roles';
import { ChatRoomId, type ChatSeenRecord } from '../types/chat';

export type ChatSeenTarget =
  | { kind: 'owner'; roomId: ChatRoomId }
  | { kind: 'tenant'; clubId: string; room: 'general' | 'committee' };

export interface ChatSeenViewerInfo {
  uid: string;
  memberId?: string;
  name: string;
  role: string;
}

export interface ChatSeenRosterMember {
  id: string;
  uid?: string;
  email?: string;
  name: string;
  role: string;
  status: string;
  photo?: string;
}

export interface ChatSeenDisplayItem {
  key: string;
  uid?: string;
  memberId?: string;
  name: string;
  role: string;
  photo?: string;
  seenAt?: Timestamp | null;
}

export interface ChatSeenDetailsResult {
  seen: ChatSeenDisplayItem[];
  unseen: ChatSeenDisplayItem[];
}

const SEEN_STORAGE_PREFIX = 'cm_chat_seen_v1_';
const MAX_STORED_IDS = 240;

const COMMITTEE_ROLES = new Set([
  'president',
  'general_secretary',
  'cashier',
  'sports_secretary',
  'social_welfare_secretary',
]);

function targetMessagesCollectionPath(target: ChatSeenTarget): [string, string, string] {
  if (target.kind === 'owner') {
    return ['chatRooms', target.roomId, 'messages'];
  }
  return [
    'clubs',
    target.clubId,
    target.room === 'committee' ? 'committeeChatMessages' : 'chatMessages',
  ];
}

export function getChatSeenTargetKey(target: ChatSeenTarget): string {
  return target.kind === 'owner'
    ? `owner_${target.roomId}`
    : `tenant_${target.clubId}_${target.room}`;
}

function readStoredSeenIds(storageKey: string): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

function persistStoredSeenIds(storageKey: string, ids: Set<string>): void {
  try {
    const arr = Array.from(ids);
    const trimmed = arr.length > MAX_STORED_IDS ? arr.slice(arr.length - MAX_STORED_IDS) : arr;
    window.sessionStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {
    // ignore storage limits on restricted mobile browsers
  }
}

/**
 * Observes visible message bubbles via IntersectionObserver and batches Firestore
 * seenBy/{uid} + seenCount writes cleanly without firing on every scroll pixel.
 */
export function useChatSeenObserver(params: {
  enabled: boolean;
  target: ChatSeenTarget | null;
  viewer: ChatSeenViewerInfo | null;
  scrollRoot: HTMLElement | null;
}) {
  const { enabled, target, viewer, scrollRoot } = params;
  const targetKey = target ? getChatSeenTargetKey(target) : '';
  const uid = viewer?.uid || '';
  const storageKey = uid && targetKey ? `${SEEN_STORAGE_PREFIX}${targetKey}_${uid}` : '';

  const seenSetRef = useRef<Set<string>>(new Set());
  const pendingSetRef = useRef<Set<string>>(new Set());
  const inflightSetRef = useRef<Set<string>>(new Set());
  const flushTimerRef = useRef<number | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const elementsRef = useRef<Map<string, HTMLElement>>(new Map());

  const latestRef = useRef({ enabled, target, viewer, storageKey });
  latestRef.current = { enabled, target, viewer, storageKey };

  // Reset local seen sets when room or active account changes
  useEffect(() => {
    seenSetRef.current = storageKey ? readStoredSeenIds(storageKey) : new Set();
    pendingSetRef.current.clear();
    inflightSetRef.current.clear();
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
  }, [storageKey]);

  const flushPending = useCallback(async () => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const { enabled: isOn, target: t, viewer: v, storageKey: sk } = latestRef.current;
    if (!isOn || !t || !v?.uid || pendingSetRef.current.size === 0) return;

    const batchIds = Array.from(pendingSetRef.current).slice(0, 12);
    for (const id of batchIds) {
      pendingSetRef.current.delete(id);
      inflightSetRef.current.add(id);
    }

    const [p1, p2, p3] = targetMessagesCollectionPath(t);
    const seenPayload = {
      uid: v.uid,
      memberId: (v.memberId || '').slice(0, 128),
      name: (v.name || 'সদস্য').trim().slice(0, 100) || 'সদস্য',
      role: isClubRole(v.role) ? v.role : 'member',
      seenAt: serverTimestamp(),
    };

    try {
      // Check once in parallel which ones still need seenBy/{uid}
      const checks = await Promise.all(
        batchIds.map(async (msgId) => {
          try {
            const snap = await getDoc(doc(db, p1, p2, p3, msgId, 'seenBy', v.uid));
            return { msgId, exists: snap.exists(), ok: true };
          } catch {
            return { msgId, exists: false, ok: false };
          }
        }),
      );

      const toCreate: string[] = [];
      for (const item of checks) {
        if (item.ok && item.exists) {
          seenSetRef.current.add(item.msgId);
        } else if (item.ok && !item.exists) {
          toCreate.push(item.msgId);
        }
      }

      if (toCreate.length > 0) {
        const writeMessageSeen = async (ids: string[]) => {
          const batch = writeBatch(db);
          for (const msgId of ids) {
            const msgRef = doc(db, p1, p2, p3, msgId);
            const seenRef = doc(db, p1, p2, p3, msgId, 'seenBy', v.uid);
            batch.set(seenRef, seenPayload);
            batch.update(
              msgRef,
              t.kind === 'owner'
                ? { seenCount: increment(1), updatedAt: serverTimestamp() }
                : { seenCount: increment(1) },
            );
          }
          await batch.commit();
        };

        try {
          await writeMessageSeen(toCreate);
          for (const id of toCreate) seenSetRef.current.add(id);
        } catch {
          // If one message in a batch was deleted/raced/denied, isolate individually so valid ones still succeed
          await Promise.all(
            toCreate.map(async (msgId) => {
              try {
                await writeMessageSeen([msgId]);
                seenSetRef.current.add(msgId);
              } catch {
                // ignore individual message error (e.g. deleted mid-scroll or already created)
              }
            }),
          );
        }
      }

      if (sk) {
        persistStoredSeenIds(sk, seenSetRef.current);
      }
    } finally {
      for (const id of batchIds) {
        inflightSetRef.current.delete(id);
      }
      if (pendingSetRef.current.size > 0 && latestRef.current.enabled) {
        flushTimerRef.current = window.setTimeout(() => {
          void flushPending();
        }, 450);
      }
    }
  }, []);

  const enqueueMessageId = useCallback(
    (msgId: string) => {
      if (
        !msgId ||
        seenSetRef.current.has(msgId) ||
        pendingSetRef.current.has(msgId) ||
        inflightSetRef.current.has(msgId)
      ) {
        return;
      }
      pendingSetRef.current.add(msgId);
      if (pendingSetRef.current.size >= 10) {
        void flushPending();
      } else if (flushTimerRef.current === null) {
        flushTimerRef.current = window.setTimeout(() => {
          void flushPending();
        }, 600);
      }
    },
    [flushPending],
  );

  // Set up IntersectionObserver scoped to chat scroll container
  useEffect(() => {
    if (!enabled || !target || !uid || !scrollRoot) {
      observerRef.current?.disconnect();
      observerRef.current = null;
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          const msgId = el.dataset.seenMsgId;
          if (msgId) {
            enqueueMessageId(msgId);
          }
          obs.unobserve(el);
        }
      },
      {
        root: scrollRoot,
        threshold: 0.3,
      },
    );
    observerRef.current = obs;

    for (const [msgId, el] of elementsRef.current.entries()) {
      if (!seenSetRef.current.has(msgId)) {
        obs.observe(el);
      }
    }

    return () => {
      obs.disconnect();
      if (observerRef.current === obs) {
        observerRef.current = null;
      }
    };
  }, [enabled, targetKey, uid, scrollRoot, enqueueMessageId]);

  // Flush any remaining visible pending records on unmount
  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      if (pendingSetRef.current.size > 0) {
        void flushPending();
      }
    };
  }, [flushPending]);

  const registerSeenTarget = useCallback(
    (msgId: string, eligible: boolean) => (el: HTMLElement | null) => {
      const prev = elementsRef.current.get(msgId);
      if (prev && prev !== el) {
        observerRef.current?.unobserve(prev);
        elementsRef.current.delete(msgId);
      }
      if (!el || !eligible) {
        if (prev) {
          observerRef.current?.unobserve(prev);
          elementsRef.current.delete(msgId);
        }
        return;
      }
      el.dataset.seenMsgId = msgId;
      elementsRef.current.set(msgId, el);
      if (!seenSetRef.current.has(msgId)) {
        observerRef.current?.observe(el);
      }
    },
    [],
  );

  return { registerSeenTarget };
}

/**
 * Fetches seenBy/{uid} records ONLY on tap and computes sorted দেখেছে + দেখেনি lists.
 * Strictly excludes the message sender from both lists.
 */
export async function fetchChatSeenDetails(params: {
  target: ChatSeenTarget;
  messageId: string;
  senderUid: string;
  senderName?: string;
  senderMemberId?: string;
  senderEmail?: string;
  isCommitteeRoom: boolean;
  members: ChatSeenRosterMember[];
  resolveFallbackPhoto?: (uid: string, name: string) => string | undefined;
}): Promise<ChatSeenDetailsResult> {
  const {
    target,
    messageId,
    senderUid,
    senderName = '',
    senderMemberId = '',
    senderEmail = '',
    isCommitteeRoom,
    members,
    resolveFallbackPhoto,
  } = params;

  const [p1, p2, p3] = targetMessagesCollectionPath(target);
  const snap = await getDocs(collection(db, p1, p2, p3, messageId, 'seenBy'));
  const rawRecords = snap.docs
    .map((d) => d.data() as ChatSeenRecord)
    .filter((r) => Boolean(r.uid) && r.uid !== senderUid);

  const memberById = new Map<string, ChatSeenRosterMember>();
  const memberByUid = new Map<string, ChatSeenRosterMember>();
  const memberByNameUnique = new Map<string, ChatSeenRosterMember | null>();

  for (const m of members) {
    memberById.set(m.id, m);
    if (m.uid) memberByUid.set(m.uid, m);
    const key = m.name.trim().toLowerCase();
    if (!key) continue;
    if (!memberByNameUnique.has(key)) {
      memberByNameUnique.set(key, m);
    } else {
      memberByNameUnique.set(key, null);
    }
  }

  const seenMemberIds = new Set<string>();
  const seenUids = new Set<string>();
  const seenNames = new Set<string>();

  const seen: ChatSeenDisplayItem[] = rawRecords
    .map((r) => {
      seenUids.add(r.uid);
      if (r.memberId) seenMemberIds.add(r.memberId);
      const normName = (r.name || '').trim().toLowerCase();
      if (normName) seenNames.add(normName);

      const matched =
        (r.memberId ? memberById.get(r.memberId) : undefined) ||
        memberByUid.get(r.uid) ||
        (normName ? memberByNameUnique.get(normName) ?? undefined : undefined);

      if (matched) seenMemberIds.add(matched.id);

      return {
        key: r.uid,
        uid: r.uid,
        memberId: matched?.id || r.memberId,
        name: matched?.name || r.name || 'সদস্য',
        role: matched?.role || r.role || 'member',
        photo: matched?.photo || resolveFallbackPhoto?.(r.uid, r.name || ''),
        seenAt: r.seenAt ?? null,
      };
    })
    .sort((a, b) => {
      const am = a.seenAt?.toMillis?.() ?? 0;
      const bm = b.seenAt?.toMillis?.() ?? 0;
      if (bm !== am) return bm - am;
      return a.name.localeCompare(b.name, 'bn');
    });

  const cleanSenderName = senderName.trim().toLowerCase();
  const cleanSenderEmail = senderEmail.trim().toLowerCase();

  const eligibleMembers = members.filter((m) => {
    if (m.status !== 'active') return false;
    if (isCommitteeRoom && !COMMITTEE_ROLES.has(m.role)) return false;
    return true;
  });

  const unseen: ChatSeenDisplayItem[] = [];
  for (const m of eligibleMembers) {
    if (m.uid && m.uid === senderUid) continue;
    if (senderMemberId && m.id === senderMemberId) continue;
    if (cleanSenderEmail && m.email && m.email.trim().toLowerCase() === cleanSenderEmail) continue;
    if (
      !m.uid &&
      !senderMemberId &&
      !cleanSenderEmail &&
      cleanSenderName &&
      m.name.trim().toLowerCase() === cleanSenderName
    ) {
      continue;
    }

    const normName = m.name.trim().toLowerCase();
    const isSeen =
      seenMemberIds.has(m.id) ||
      (m.uid ? seenUids.has(m.uid) : false) ||
      (normName && memberByNameUnique.get(normName) && seenNames.has(normName));

    if (!isSeen) {
      unseen.push({
        key: m.id,
        uid: m.uid,
        memberId: m.id,
        name: m.name,
        role: m.role,
        photo: m.photo || resolveFallbackPhoto?.(m.uid || '', m.name),
      });
    }
  }

  unseen.sort((a, b) => a.name.localeCompare(b.name, 'bn'));
  return { seen, unseen };
}
