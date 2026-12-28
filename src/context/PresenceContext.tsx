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
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { usePlatform } from './PlatformContext';
import { db } from '../lib/firebase';
import {
  PRESENCE_HEARTBEAT_MS,
  PRESENCE_TICK_MS,
  PRESENCE_VISIBILITY_DEBOUNCE_MS,
  registerPresenceOfflineHandler,
  resolveMemberPresence,
  type MemberPresenceInfo,
  type PresenceRecord,
} from '../lib/presence';
import { AccountStatus } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';

export interface PresenceContextValue {
  /** Whether current user's online status is visible to clubmates (default: true). */
  showOnlineStatus: boolean;
  /** Toggle visibility of own online status; saved in userPreferences/{uid}. */
  setShowOnlineStatus: (show: boolean) => Promise<void>;
  /** Register current user's club memberId so owner-club member cards match cleanly. */
  setMyMemberId: (memberId: string) => void;
  /** Fast O(1) lookup by uid and/or memberId. */
  getMemberPresence: (keys: { uid?: string | null; memberId?: string | null }) => MemberPresenceInfo;
  /** Count of currently online members from the active club presence map. */
  onlineCount: number;
  /** Monotonic local timestamp refreshed every 30s for staleness & relative times. */
  nowMs: number;
}

const OFFLINE_INFO: MemberPresenceInfo = {
  online: false,
  hidden: false,
  lastActiveMs: null,
  lastActiveLabel: '',
};

export const PresenceContext = createContext<PresenceContextValue>({
  showOnlineStatus: true,
  setShowOnlineStatus: async () => {},
  setMyMemberId: () => {},
  getMemberPresence: () => OFFLINE_INFO,
  onlineCount: 0,
  nowMs: Date.now(),
});

export function PresenceProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const { activeClubId, memberships } = usePlatform();

  const uid = firebaseUser?.uid || '';
  const targetClubId = (activeClubId || '').trim();

  // Only listen/write presence when the signed-in user is an active member of targetClubId
  const canUsePresence = useMemo(() => {
    if (!uid || !targetClubId) return false;
    if (targetClubId === OWNER_CLUB_ID) {
      return profile?.status === AccountStatus.APPROVED && Boolean(profile?.role);
    }
    return memberships.some((m) => m.clubId === targetClubId && m.status === 'active');
  }, [uid, targetClubId, profile?.status, profile?.role, memberships]);

  const [hideOnlineStatus, setHideOnlineStatus] = useState(false);
  const [myMemberId, setMyMemberIdState] = useState('');
  const [presenceByUid, setPresenceByUid] = useState<Record<string, PresenceRecord>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hideRef = useRef(hideOnlineStatus);
  hideRef.current = hideOnlineStatus;

  const memberIdRef = useRef(myMemberId);
  memberIdRef.current = myMemberId;

  const lastWriteAtRef = useRef<number>(0);
  const lastWrittenOnlineRef = useRef<boolean | null>(null);
  const lastWrittenHiddenRef = useRef<boolean | null>(null);
  const lastWrittenMemberIdRef = useRef<string>('');

  const setMyMemberId = useCallback((nextId: string) => {
    const clean = (nextId || '').trim().slice(0, 128);
    setMyMemberIdState((prev) => (prev === clean ? prev : clean));
  }, []);

  // Reset per-club memberId and presence map whenever user or club changes
  useEffect(() => {
    setPresenceByUid({});
    setMyMemberIdState('');
    lastWriteAtRef.current = 0;
    lastWrittenOnlineRef.current = null;
    lastWrittenHiddenRef.current = null;
    lastWrittenMemberIdRef.current = '';
  }, [uid, targetClubId]);

  // Listen to own privacy preference in userPreferences/{uid} (default: show online)
  useEffect(() => {
    if (!uid) {
      setHideOnlineStatus(false);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'userPreferences', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { hideOnlineStatus?: boolean };
          setHideOnlineStatus(Boolean(data.hideOnlineStatus));
        } else {
          setHideOnlineStatus(false);
        }
      },
      () => {
        // Keep default visible on transient read error
      },
    );
    return unsub;
  }, [uid]);

  const writePresence = useCallback(
    async (online: boolean, force = false, hiddenOverride?: boolean) => {
      if (!canUsePresence || !uid || !targetClubId) return;
      const hidden = hiddenOverride ?? hideRef.current;
      const effectiveOnline = hidden ? false : online;
      const cleanMemberId = (memberIdRef.current || '').slice(0, 128);
      const now = Date.now();

      if (
        !force &&
        lastWrittenOnlineRef.current === effectiveOnline &&
        lastWrittenHiddenRef.current === hidden &&
        lastWrittenMemberIdRef.current === cleanMemberId &&
        now - lastWriteAtRef.current < PRESENCE_HEARTBEAT_MS - 2000
      ) {
        return;
      }

      lastWriteAtRef.current = now;
      lastWrittenOnlineRef.current = effectiveOnline;
      lastWrittenHiddenRef.current = hidden;
      lastWrittenMemberIdRef.current = cleanMemberId;

      try {
        await setDoc(doc(db, 'clubs', targetClubId, 'presence', uid), {
          uid,
          online: effectiveOnline,
          hidden,
          memberId: cleanMemberId,
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Never disrupt UX on transient network/rule error
      }
    },
    [canUsePresence, uid, targetClubId],
  );

  // Register logout hook so AuthContext.logout() marks offline before signOut
  useEffect(() => {
    if (!canUsePresence || !uid || !targetClubId) {
      registerPresenceOfflineHandler(null);
      return;
    }
    registerPresenceOfflineHandler(async () => {
      await writePresence(false, true);
    });
    return () => {
      registerPresenceOfflineHandler(null);
    };
  }, [canUsePresence, uid, targetClubId, writePresence]);

  // Single club presence collection listener — cleaned up on unmount/club change
  useEffect(() => {
    if (!canUsePresence || !targetClubId) {
      setPresenceByUid({});
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'clubs', targetClubId, 'presence'), limit(300)),
      (snap) => {
        const next: Record<string, PresenceRecord> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as Partial<PresenceRecord>;
          next[d.id] = {
            uid: data.uid || d.id,
            online: Boolean(data.online),
            hidden: Boolean(data.hidden),
            memberId: typeof data.memberId === 'string' ? data.memberId : '',
            lastActiveAt: data.lastActiveAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        setPresenceByUid(next);
      },
      () => {
        setPresenceByUid({});
      },
    );
    return unsub;
  }, [canUsePresence, targetClubId]);

  // Heartbeat + visibility change + pagehide lifecycle
  useEffect(() => {
    if (!canUsePresence || !uid || !targetClubId) return;

    const isVisible = () =>
      typeof document === 'undefined' || document.visibilityState === 'visible';

    // Initial write when entering club workspace
    void writePresence(isVisible(), true);

    const heartbeatTimer = window.setInterval(() => {
      if (isVisible() && !hideRef.current) {
        void writePresence(true, true);
      }
    }, PRESENCE_HEARTBEAT_MS);

    const handleVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        if (now - lastWriteAtRef.current >= PRESENCE_VISIBILITY_DEBOUNCE_MS || lastWrittenOnlineRef.current === true) {
          void writePresence(false, true);
        }
      } else if (!hideRef.current) {
        if (now - lastWriteAtRef.current >= PRESENCE_VISIBILITY_DEBOUNCE_MS || lastWrittenOnlineRef.current === false) {
          void writePresence(true, true);
        }
      }
    };

    const handlePageHide = () => {
      void writePresence(false, true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [canUsePresence, uid, targetClubId, writePresence]);

  // Update presence doc once when myMemberId finishes resolving or privacy toggle changes
  useEffect(() => {
    if (!canUsePresence || !uid || !targetClubId) return;
    if (
      lastWrittenMemberIdRef.current !== myMemberId ||
      (lastWrittenHiddenRef.current !== null && lastWrittenHiddenRef.current !== hideOnlineStatus)
    ) {
      const isVisible =
        typeof document === 'undefined' || document.visibilityState === 'visible';
      void writePresence(isVisible, true, hideOnlineStatus);
    }
  }, [canUsePresence, uid, targetClubId, myMemberId, hideOnlineStatus, writePresence]);

  // Local 30s clock tick so stale users flip to offline smoothly with zero extra reads
  useEffect(() => {
    if (!canUsePresence) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, PRESENCE_TICK_MS);
    return () => window.clearInterval(timer);
  }, [canUsePresence]);

  const setShowOnlineStatus = useCallback(
    async (show: boolean) => {
      if (!uid) return;
      const nextHidden = !show;
      setHideOnlineStatus(nextHidden);
      await setDoc(
        doc(db, 'userPreferences', uid),
        {
          hideOnlineStatus: nextHidden,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      if (canUsePresence && targetClubId) {
        const isVisible =
          typeof document === 'undefined' || document.visibilityState === 'visible';
        await writePresence(isVisible && show, true, nextHidden);
      }
    },
    [uid, canUsePresence, targetClubId, writePresence],
  );

  // Build O(1) lookup index by memberId (choosing the freshest/online record if duplicates exist)
  const presenceByMemberId = useMemo(() => {
    const map: Record<string, PresenceRecord> = {};
    Object.values(presenceByUid).forEach((rec) => {
      if (!rec.memberId) return;
      const prev = map[rec.memberId];
      if (!prev) {
        map[rec.memberId] = rec;
        return;
      }
      const prevOnline = resolveMemberPresence(prev, nowMs).online;
      const currOnline = resolveMemberPresence(rec, nowMs).online;
      if (currOnline && !prevOnline) {
        map[rec.memberId] = rec;
      } else if (currOnline === prevOnline) {
        const prevMs = resolveMemberPresence(prev, nowMs).lastActiveMs ?? 0;
        const currMs = resolveMemberPresence(rec, nowMs).lastActiveMs ?? 0;
        if (currMs > prevMs) map[rec.memberId] = rec;
      }
    });
    return map;
  }, [presenceByUid, nowMs]);

  const getMemberPresence = useCallback(
    (keys: { uid?: string | null; memberId?: string | null }): MemberPresenceInfo => {
      const uidKey = (keys.uid || '').trim();
      if (uidKey && presenceByUid[uidKey]) {
        return resolveMemberPresence(presenceByUid[uidKey], nowMs);
      }
      const memKey = (keys.memberId || '').trim();
      if (memKey && presenceByMemberId[memKey]) {
        return resolveMemberPresence(presenceByMemberId[memKey], nowMs);
      }
      return OFFLINE_INFO;
    },
    [presenceByUid, presenceByMemberId, nowMs],
  );

  const onlineCount = useMemo(() => {
    let count = 0;
    Object.values(presenceByUid).forEach((rec) => {
      if (resolveMemberPresence(rec, nowMs).online) count += 1;
    });
    return count;
  }, [presenceByUid, nowMs]);

  const value = useMemo<PresenceContextValue>(
    () => ({
      showOnlineStatus: !hideOnlineStatus,
      setShowOnlineStatus,
      setMyMemberId,
      getMemberPresence,
      onlineCount,
      nowMs,
    }),
    [hideOnlineStatus, setShowOnlineStatus, setMyMemberId, getMemberPresence, onlineCount, nowMs],
  );

  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}

export function usePresence(): PresenceContextValue {
  return useContext(PresenceContext);
}
