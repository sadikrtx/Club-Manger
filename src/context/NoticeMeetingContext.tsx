import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  buildMeetingNoticeBody,
  getMeetingPhase,
  isNoticeExpired,
  parseLocalDateTimeMs,
} from '../lib/datetime';
import { normalizeEmail } from '../lib/errors';
import { db, handleFirestoreError } from '../lib/firebase';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { useAuth } from './AuthContext';
import { useMembers } from './MembersContext';
import {
  AccountStatus,
  COMMITTEE_ROLES,
  ClubRole,
  type MemberRecord,
  OperationType,
} from '../types/club';
import {
  AttendanceStatus,
  AudienceScope,
  DecisionStatus,
  MeetingStatus,
  NOTICE_FIELD_LIMITS,
  NoticeCategory,
  NoticeStatus,
  type MeetingAttendanceRecord,
  type MeetingDecisionRecord,
  type MeetingFormInput,
  type MeetingRecord,
  type MeetingRsvpRecord,
  type NoticeFormInput,
  type NoticeReadRecord,
  type NoticeRecord,
  type RsvpChoice,
} from '../types/noticeMeeting';

export type NoticesSegment = 'notices' | 'meetings';
export type NoticeFilter = 'all' | 'urgent' | 'meeting' | 'janaza';

const UI_STATE_KEY = 'bgsc_notices_ui_state_v1';

interface SavedNoticesUiState {
  segment: NoticesSegment;
  search: string;
  filter: NoticeFilter;
  showArchive: boolean;
}

function loadUiState(): SavedNoticesUiState {
  try {
    const raw = window.sessionStorage.getItem(UI_STATE_KEY);
    if (!raw) {
      return { segment: 'notices', search: '', filter: 'all', showArchive: false };
    }
    const parsed = JSON.parse(raw) as Partial<SavedNoticesUiState>;
    const segment: NoticesSegment = parsed.segment === 'meetings' ? 'meetings' : 'notices';
    const filter: NoticeFilter =
      parsed.filter === 'urgent' ||
      parsed.filter === 'meeting' ||
      parsed.filter === 'janaza'
        ? parsed.filter
        : 'all';
    return {
      segment,
      search: typeof parsed.search === 'string' ? parsed.search : '',
      filter,
      showArchive: Boolean(parsed.showArchive),
    };
  } catch {
    return { segment: 'notices', search: '', filter: 'all', showArchive: false };
  }
}

export interface MemberAttendanceStats {
  presentCount: number;
  absentCount: number;
  totalMeetings: number;
}

export interface NoticeMeetingContextValue {
  notices: NoticeRecord[];
  activeNotices: NoticeRecord[];
  archivedNotices: NoticeRecord[];
  photoMap: Record<string, string>;
  readsByNotice: Record<string, NoticeReadRecord[]>;
  readNoticeIds: Set<string>;
  meetings: MeetingRecord[];
  rsvpsByMeeting: Record<string, MeetingRsvpRecord[]>;
  attendanceByMeeting: Record<string, Record<string, MeetingAttendanceRecord>>;
  decisions: MeetingDecisionRecord[];
  pendingDecisions: MeetingDecisionRecord[];
  unreadNoticeCount: number;
  latestHomeNotice: NoticeRecord | null;
  nextUpcomingMeeting: MeetingRecord | null;
  loading: boolean;
  canManage: boolean;
  isPresident: boolean;
  isCommittee: boolean;

  segment: NoticesSegment;
  searchQuery: string;
  noticeFilter: NoticeFilter;
  showArchive: boolean;
  setSegment: (value: NoticesSegment) => void;
  setSearchQuery: (value: string) => void;
  setNoticeFilter: (value: NoticeFilter) => void;
  setShowArchive: (value: boolean) => void;

  createNotice: (input: NoticeFormInput) => Promise<string>;
  updateNotice: (notice: NoticeRecord, input: NoticeFormInput) => Promise<void>;
  archiveNotice: (notice: NoticeRecord) => Promise<void>;
  markNoticeRead: (notice: NoticeRecord) => Promise<void>;
  isNoticeReadByMe: (noticeId: string) => boolean;

  createMeeting: (input: MeetingFormInput) => Promise<string>;
  updateMeeting: (meeting: MeetingRecord, input: MeetingFormInput) => Promise<void>;
  saveMeetingMinutes: (
    meeting: MeetingRecord,
    minutesText: string,
    minutesStatus: 'draft' | 'finalized',
  ) => Promise<void>;
  cancelMeeting: (meeting: MeetingRecord, reason: string) => Promise<void>;
  submitRsvp: (meeting: MeetingRecord, choice: RsvpChoice) => Promise<void>;
  getMyRsvp: (meetingId: string) => RsvpChoice | null;

  setAttendanceStatus: (
    meeting: MeetingRecord,
    member: MemberRecord,
    status: AttendanceStatus,
  ) => Promise<void>;
  markAllPresent: (meeting: MeetingRecord, targetMembers: MemberRecord[]) => Promise<void>;
  getMemberAttendanceStats: (memberId: string) => MemberAttendanceStats;

  createDecision: (input: {
    meeting: MeetingRecord;
    text: string;
    responsibleMember: MemberRecord | null;
    deadline: string;
  }) => Promise<void>;
  markDecisionDone: (decision: MeetingDecisionRecord) => Promise<void>;
  reopenDecision: (decision: MeetingDecisionRecord) => Promise<void>;
  canCompleteDecision: (decision: MeetingDecisionRecord) => boolean;
}

export const NoticeMeetingContext = createContext<NoticeMeetingContextValue | null>(null);

function tsMillis(ts?: { toMillis?: () => number; seconds?: number } | null): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') {
    try {
      return ts.toMillis();
    } catch {
      return 0;
    }
  }
  if (typeof ts.seconds === 'number') {
    return ts.seconds * 1000;
  }
  return 0;
}

export function NoticeMeetingProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const { members } = useMembers();

  const isApproved =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const role = profile?.role;
  const isPresident = isApproved && role === ClubRole.PRESIDENT;
  const canManage =
    isApproved &&
    (role === ClubRole.PRESIDENT || role === ClubRole.GENERAL_SECRETARY);
  const isCommittee =
    isApproved && Boolean(role) && COMMITTEE_ROLES.includes(role as ClubRole);

  const [notices, setNotices] = useState<NoticeRecord[]>([]);
  const [photoMap, setPhotoMap] = useState<Record<string, string>>({});
  const [noticeReads, setNoticeReads] = useState<NoticeReadRecord[]>([]);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [rsvps, setRsvps] = useState<MeetingRsvpRecord[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<MeetingAttendanceRecord[]>([]);
  const [decisions, setDecisions] = useState<MeetingDecisionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [segment, setSegment] = useState<NoticesSegment>(() => loadUiState().segment);
  const [searchQuery, setSearchQuery] = useState<string>(() => loadUiState().search);
  const [noticeFilter, setNoticeFilter] = useState<NoticeFilter>(() => loadUiState().filter);
  const [showArchive, setShowArchive] = useState<boolean>(() => loadUiState().showArchive);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        UI_STATE_KEY,
        JSON.stringify({
          segment,
          search: searchQuery,
          filter: noticeFilter,
          showArchive,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [segment, searchQuery, noticeFilter, showArchive]);

  const shouldSubscribeSecondaryNotices = useIdleActivation(
    Boolean(firebaseUser) && isApproved,
    ['/notices', '/meetings', '/attendance'],
    false,
    700,
  );

  useEffect(() => {
    if (!firebaseUser || !isApproved) {
      setNotices([]);
      setNoticeReads([]);
      setMeetings([]);
      setLoading(false);
      return;
    }

    const noticesCacheKey = `cm_swr_notices_v1_${firebaseUser.uid}`;
    const meetingsCacheKey = `cm_swr_meetings_v1_${firebaseUser.uid}`;
    const cachedNotices = readSwrCache<NoticeRecord[]>(noticesCacheKey);
    const cachedMeetings = readSwrCache<MeetingRecord[]>(meetingsCacheKey);

    if (cachedNotices) setNotices(cachedNotices);
    if (cachedMeetings) setMeetings(cachedMeetings);

    if (cachedNotices && cachedMeetings) {
      setLoading(false);
    } else {
      setLoading(true);
    }

    let noticesDone = Boolean(cachedNotices);
    let meetingsDone = Boolean(cachedMeetings);
    const markReady = () => {
      if (noticesDone && meetingsDone) setLoading(false);
    };

    // Role-scoped queries matching firestore.rules strictly
    const noticesQuery = canManage
      ? query(collection(db, 'notices'), limit(250))
      : isCommittee
        ? query(
            collection(db, 'notices'),
            where('status', '==', NoticeStatus.ACTIVE),
            limit(250),
          )
        : query(
            collection(db, 'notices'),
            where('status', '==', NoticeStatus.ACTIVE),
            where('audience', '==', AudienceScope.ALL),
            limit(250),
          );

    const readsQuery = isCommittee
      ? query(collection(db, 'noticeReads'), limit(1500))
      : query(
          collection(db, 'noticeReads'),
          where('audience', '==', AudienceScope.ALL),
          limit(1500),
        );

    const meetingsQuery = isCommittee
      ? query(collection(db, 'meetings'), limit(200))
      : query(
          collection(db, 'meetings'),
          where('audience', '==', AudienceScope.ALL),
          limit(200),
        );

    const unsubNotices = onSnapshot(
      noticesQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as NoticeRecord);
        setNotices(list);
        writeSwrCache(noticesCacheKey, list, 180_000);
        noticesDone = true;
        markReady();
      },
      (error) => {
        noticesDone = true;
        markReady();
        handleFirestoreError(error, OperationType.LIST, 'notices');
      },
    );

    const unsubReads = onSnapshot(
      readsQuery,
      (snap) => {
        setNoticeReads(snap.docs.map((d) => d.data() as NoticeReadRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'noticeReads');
      },
    );

    const unsubMeetings = onSnapshot(
      meetingsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MeetingRecord);
        setMeetings(list);
        writeSwrCache(meetingsCacheKey, list, 180_000);
        meetingsDone = true;
        markReady();
      },
      (error) => {
        meetingsDone = true;
        markReady();
        handleFirestoreError(error, OperationType.LIST, 'meetings');
      },
    );

    return () => {
      unsubNotices();
      unsubReads();
      unsubMeetings();
    };
  }, [firebaseUser, isApproved, canManage, isCommittee]);

  // Defer notice photos, RSVPs, meeting attendance & decisions until idle or notices/meetings/attendance visit
  useEffect(() => {
    if (!shouldSubscribeSecondaryNotices || !firebaseUser || !isApproved) {
      if (!firebaseUser || !isApproved) {
        setPhotoMap({});
        setRsvps([]);
        setAttendanceRecords([]);
        setDecisions([]);
      }
      return;
    }

    const photosQuery = isCommittee
      ? query(collection(db, 'noticePhotos'), limit(250))
      : query(
          collection(db, 'noticePhotos'),
          where('audience', '==', AudienceScope.ALL),
          limit(250),
        );

    const rsvpsQuery = isCommittee
      ? query(collection(db, 'meetingRsvps'), limit(1500))
      : query(
          collection(db, 'meetingRsvps'),
          where('audience', '==', AudienceScope.ALL),
          limit(1500),
        );

    const attendanceQuery = query(collection(db, 'meetingAttendance'), limit(2000));

    const decisionsQuery = isCommittee
      ? query(collection(db, 'meetingDecisions'), limit(500))
      : query(
          collection(db, 'meetingDecisions'),
          where('audience', '==', AudienceScope.ALL),
          limit(500),
        );

    const unsubPhotos = onSnapshot(
      photosQuery,
      (snap) => {
        const next: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { noticeId?: string; dataUrl?: string };
          if (data.dataUrl) {
            next[data.noticeId || d.id] = data.dataUrl;
          }
        });
        setPhotoMap(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'noticePhotos');
      },
    );

    const unsubRsvps = onSnapshot(
      rsvpsQuery,
      (snap) => {
        setRsvps(snap.docs.map((d) => d.data() as MeetingRsvpRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'meetingRsvps');
      },
    );

    const unsubAttendance = onSnapshot(
      attendanceQuery,
      (snap) => {
        setAttendanceRecords(snap.docs.map((d) => d.data() as MeetingAttendanceRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'meetingAttendance');
      },
    );

    const unsubDecisions = onSnapshot(
      decisionsQuery,
      (snap) => {
        setDecisions(snap.docs.map((d) => d.data() as MeetingDecisionRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'meetingDecisions');
      },
    );

    return () => {
      unsubPhotos();
      unsubRsvps();
      unsubAttendance();
      unsubDecisions();
    };
  }, [shouldSubscribeSecondaryNotices, firebaseUser, isApproved, isCommittee]);

  const sortedNotices = useMemo(() => {
    return [...notices].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return tsMillis(b.createdAt) - tsMillis(a.createdAt);
    });
  }, [notices]);

  const activeNotices = useMemo(
    () =>
      sortedNotices.filter(
        (n) => n.status === NoticeStatus.ACTIVE && !isNoticeExpired(n),
      ),
    [sortedNotices],
  );

  const archivedNotices = useMemo(
    () =>
      sortedNotices.filter(
        (n) => n.status === NoticeStatus.ARCHIVED || isNoticeExpired(n),
      ),
    [sortedNotices],
  );

  const readsByNotice = useMemo(() => {
    const map: Record<string, NoticeReadRecord[]> = {};
    for (const r of noticeReads) {
      if (!map[r.noticeId]) map[r.noticeId] = [];
      map[r.noticeId].push(r);
    }
    return map;
  }, [noticeReads]);

  const readNoticeIds = useMemo(() => {
    const set = new Set<string>();
    const uid = firebaseUser?.uid;
    if (!uid) return set;
    for (const r of noticeReads) {
      if (r.uid === uid) set.add(r.noticeId);
    }
    return set;
  }, [noticeReads, firebaseUser?.uid]);

  const unreadNoticeCount = useMemo(() => {
    return activeNotices.filter((n) => !readNoticeIds.has(n.id)).length;
  }, [activeNotices, readNoticeIds]);

  const latestHomeNotice = useMemo(() => {
    if (activeNotices.length === 0) return null;
    const pinnedUnread = activeNotices.find((n) => n.pinned && !readNoticeIds.has(n.id));
    if (pinnedUnread) return pinnedUnread;
    const anyUnread = activeNotices.find((n) => !readNoticeIds.has(n.id));
    if (anyUnread) return anyUnread;
    const pinned = activeNotices.find((n) => n.pinned);
    return pinned || activeNotices[0];
  }, [activeNotices, readNoticeIds]);

  const sortedMeetings = useMemo(() => {
    return [...meetings].sort((a, b) => {
      const aPhase = getMeetingPhase(a);
      const bPhase = getMeetingPhase(b);
      const rank = (p: ReturnType<typeof getMeetingPhase>) => {
        if (p === 'today') return 0;
        if (p === 'upcoming') return 1;
        if (p === 'past') return 2;
        return 3;
      };
      const ra = rank(aPhase);
      const rb = rank(bPhase);
      if (ra !== rb) return ra - rb;
      const ma = parseLocalDateTimeMs(a.dateTime);
      const mb = parseLocalDateTimeMs(b.dateTime);
      // Upcoming sorted soonest first; past/cancelled sorted newest first
      if (ra <= 1) return ma - mb;
      return mb - ma;
    });
  }, [meetings]);

  const nextUpcomingMeeting = useMemo(() => {
    const candidates = sortedMeetings.filter((m) => {
      const p = getMeetingPhase(m);
      return p === 'today' || p === 'upcoming';
    });
    return candidates[0] || null;
  }, [sortedMeetings]);

  const rsvpsByMeeting = useMemo(() => {
    const map: Record<string, MeetingRsvpRecord[]> = {};
    for (const r of rsvps) {
      if (!map[r.meetingId]) map[r.meetingId] = [];
      map[r.meetingId].push(r);
    }
    return map;
  }, [rsvps]);

  const attendanceByMeeting = useMemo(() => {
    const map: Record<string, Record<string, MeetingAttendanceRecord>> = {};
    for (const a of attendanceRecords) {
      if (!map[a.meetingId]) map[a.meetingId] = {};
      map[a.meetingId][a.memberId] = a;
    }
    return map;
  }, [attendanceRecords]);

  const pendingDecisions = useMemo(() => {
    return [...decisions]
      .filter((d) => d.status === DecisionStatus.PENDING)
      .sort((a, b) => {
        // Oldest first as required
        const ca = tsMillis(a.createdAt);
        const cb = tsMillis(b.createdAt);
        return ca - cb;
      });
  }, [decisions]);

  const isNoticeReadByMe = useCallback(
    (noticeId: string) => readNoticeIds.has(noticeId),
    [readNoticeIds],
  );

  const markNoticeRead = useCallback(
    async (notice: NoticeRecord) => {
      if (!firebaseUser || !profile?.role) return;
      if (readNoticeIds.has(notice.id)) return;
      const readId = `${notice.id}_${firebaseUser.uid}`;
      try {
        await setDoc(doc(db, 'noticeReads', readId), {
          id: readId,
          noticeId: notice.id,
          uid: firebaseUser.uid,
          userName: (profile.name || 'সদস্য').slice(0, 100),
          userRole: profile.role,
          audience: notice.audience,
          readAt: serverTimestamp(),
        });
      } catch (error) {
        // Ignore duplicate creation race silently, report other failures
        const code = (error as { code?: string })?.code;
        if (code !== 'permission-denied' && code !== 'already-exists') {
          console.error('markNoticeRead failed:', error);
        }
      }
    },
    [firebaseUser, profile, readNoticeIds],
  );

  const createNotice = useCallback(
    async (input: NoticeFormInput): Promise<string> => {
      if (!firebaseUser || !profile?.role || !canManage) {
        throw new Error('permission-denied');
      }
      const noticeRef = doc(collection(db, 'notices'));
      const noticeId = noticeRef.id;
      const hasPhoto = Boolean(input.photoDataUrl);
      const isJanaza = input.category === NoticeCategory.JANAZA;

      try {
        const batch = writeBatch(db);
        batch.set(noticeRef, {
          id: noticeId,
          title: input.title.trim().slice(0, NOTICE_FIELD_LIMITS.TITLE_MAX),
          body: input.body.trim().slice(0, NOTICE_FIELD_LIMITS.BODY_MAX),
          category: input.category,
          audience: input.audience,
          pinned: input.pinned,
          hasPhoto,
          expiryDate: input.expiryDate.trim(),
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          deceasedName: isJanaza
            ? input.deceasedName.trim().slice(0, NOTICE_FIELD_LIMITS.DECEASED_NAME_MAX)
            : '',
          janazaTime: isJanaza
            ? input.janazaTime.trim().slice(0, NOTICE_FIELD_LIMITS.JANAZA_TIME_MAX)
            : '',
          janazaPlace: isJanaza
            ? input.janazaPlace.trim().slice(0, NOTICE_FIELD_LIMITS.JANAZA_PLACE_MAX)
            : '',
          authorUid: firebaseUser.uid,
          authorName: (profile.name || '').slice(0, 100),
          authorRole: profile.role,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (hasPhoto && input.photoDataUrl) {
          batch.set(doc(db, 'noticePhotos', noticeId), {
            noticeId,
            audience: input.audience,
            dataUrl: input.photoDataUrl,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
        return noticeId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `notices/${noticeId}`);
        throw error;
      }
    },
    [firebaseUser, profile, canManage],
  );

  const updateNotice = useCallback(
    async (notice: NoticeRecord, input: NoticeFormInput): Promise<void> => {
      if (!firebaseUser || !profile?.role || !canManage) {
        throw new Error('permission-denied');
      }
      const isJanaza = input.category === NoticeCategory.JANAZA;
      const finalHasPhoto = input.photoRemoved
        ? false
        : input.photoChanged
          ? Boolean(input.photoDataUrl)
          : Boolean(notice.hasPhoto);

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'notices', notice.id), {
          title: input.title.trim().slice(0, NOTICE_FIELD_LIMITS.TITLE_MAX),
          body: input.body.trim().slice(0, NOTICE_FIELD_LIMITS.BODY_MAX),
          category: input.category,
          audience: input.audience,
          pinned: input.pinned,
          hasPhoto: finalHasPhoto,
          expiryDate: input.expiryDate.trim(),
          deceasedName: isJanaza
            ? input.deceasedName.trim().slice(0, NOTICE_FIELD_LIMITS.DECEASED_NAME_MAX)
            : '',
          janazaTime: isJanaza
            ? input.janazaTime.trim().slice(0, NOTICE_FIELD_LIMITS.JANAZA_TIME_MAX)
            : '',
          janazaPlace: isJanaza
            ? input.janazaPlace.trim().slice(0, NOTICE_FIELD_LIMITS.JANAZA_PLACE_MAX)
            : '',
          editedBy: firebaseUser.uid,
          editedByName: (profile.name || '').slice(0, 100),
          editedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (input.photoChanged && input.photoDataUrl) {
          batch.set(doc(db, 'noticePhotos', notice.id), {
            noticeId: notice.id,
            audience: input.audience,
            dataUrl: input.photoDataUrl,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else if (input.photoRemoved && notice.hasPhoto) {
          batch.delete(doc(db, 'noticePhotos', notice.id));
        } else if (notice.hasPhoto && notice.audience !== input.audience) {
          // Keep photo audience strictly synced with notice audience
          batch.update(doc(db, 'noticePhotos', notice.id), {
            audience: input.audience,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `notices/${notice.id}`);
        throw error;
      }
    },
    [firebaseUser, profile, canManage],
  );

  const archiveNotice = useCallback(
    async (notice: NoticeRecord): Promise<void> => {
      if (!firebaseUser || !profile?.role || !canManage) {
        throw new Error('permission-denied');
      }
      try {
        await updateDoc(doc(db, 'notices', notice.id), {
          status: NoticeStatus.ARCHIVED,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `notices/${notice.id}`);
        throw error;
      }
    },
    [firebaseUser, profile, canManage],
  );

  const createMeeting = useCallback(
    async (input: MeetingFormInput): Promise<string> => {
      if (!firebaseUser || !profile?.role || !canManage) {
        throw new Error('permission-denied');
      }
      const meetingRef = doc(collection(db, 'meetings'));
      const noticeRef = doc(collection(db, 'notices'));
      const meetingId = meetingRef.id;
      const noticeId = noticeRef.id;

      const cleanTitle = input.title.trim().slice(0, NOTICE_FIELD_LIMITS.TITLE_MAX);
      const cleanPlace = input.place.trim().slice(0, NOTICE_FIELD_LIMITS.PLACE_MAX);
      const cleanAgenda = input.agenda.trim().slice(0, NOTICE_FIELD_LIMITS.AGENDA_MAX);
      const dateTime = `${input.date}T${input.time}`;
      const noticeBody = buildMeetingNoticeBody({
        dateTime,
        place: cleanPlace,
        agenda: cleanAgenda,
        audience: input.audience,
      });

      try {
        const batch = writeBatch(db);
        batch.set(meetingRef, {
          id: meetingId,
          title: cleanTitle,
          dateTime,
          date: input.date,
          place: cleanPlace,
          agenda: cleanAgenda,
          audience: input.audience,
          status: MeetingStatus.ACTIVE,
          cancelReason: '',
          linkedNoticeId: noticeId,
          authorUid: firebaseUser.uid,
          authorName: (profile.name || '').slice(0, 100),
          authorRole: profile.role,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(noticeRef, {
          id: noticeId,
          title: `সভা: ${cleanTitle}`.slice(0, NOTICE_FIELD_LIMITS.TITLE_MAX),
          body: noticeBody,
          category: NoticeCategory.MEETING,
          audience: input.audience,
          pinned: false,
          hasPhoto: false,
          expiryDate: '',
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: meetingId,
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: firebaseUser.uid,
          authorName: (profile.name || '').slice(0, 100),
          authorRole: profile.role,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        return meetingId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `meetings/${meetingId}`);
        throw error;
      }
    },
    [firebaseUser, profile, canManage],
  );

  const updateMeeting = useCallback(
    async (meeting: MeetingRecord, input: MeetingFormInput): Promise<void> => {
      if (!firebaseUser || !profile?.role || !canManage) {
        throw new Error('permission-denied');
      }

      const cleanTitle = input.title.trim().slice(0, NOTICE_FIELD_LIMITS.TITLE_MAX);
      const cleanPlace = input.place.trim().slice(0, NOTICE_FIELD_LIMITS.PLACE_MAX);
      const cleanAgenda = input.agenda.trim().slice(0, NOTICE_FIELD_LIMITS.AGENDA_MAX);
      const dateTime = `${input.date}T${input.time}`;
      const noticeBody = buildMeetingNoticeBody({
        dateTime,
        place: cleanPlace,
        agenda: cleanAgenda,
        audience: input.audience,
        cancelReason: meeting.cancelReason || undefined,
      });

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'meetings', meeting.id), {
          title: cleanTitle,
          dateTime,
          date: input.date,
          place: cleanPlace,
          agenda: cleanAgenda,
          audience: input.audience,
          updatedAt: serverTimestamp(),
        });

        if (meeting.linkedNoticeId) {
          batch.update(doc(db, 'notices', meeting.linkedNoticeId), {
            title: `${meeting.status === MeetingStatus.CANCELLED ? '[বাতিল] ' : ''}সভা: ${cleanTitle}`.slice(
              0,
              NOTICE_FIELD_LIMITS.TITLE_MAX,
            ),
            body: noticeBody,
            audience: input.audience,
            editedBy: firebaseUser.uid,
            editedByName: (profile.name || '').slice(0, 100),
            editedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `meetings/${meeting.id}`);
        throw error;
      }
    },
    [firebaseUser, profile, canManage],
  );

  const saveMeetingMinutes = useCallback(
    async (
      meeting: MeetingRecord,
      minutesText: string,
      minutesStatus: 'draft' | 'finalized',
    ): Promise<void> => {
      if (!firebaseUser || !profile?.role || !canManage) {
        throw new Error('permission-denied');
      }
      const cleanMinutes = minutesText.trim().slice(0, NOTICE_FIELD_LIMITS.MINUTES_MAX);
      try {
        await updateDoc(doc(db, 'meetings', meeting.id), {
          minutesText: cleanMinutes,
          minutesStatus,
          minutesUpdatedBy: firebaseUser.uid,
          minutesUpdatedByName: (profile.name || '').slice(0, 100),
          minutesUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `meetings/${meeting.id}`);
        throw error;
      }
    },
    [firebaseUser, profile, canManage],
  );

  const cancelMeeting = useCallback(
    async (meeting: MeetingRecord, reason: string): Promise<void> => {
      if (!firebaseUser || !profile?.role || !canManage) {
        throw new Error('permission-denied');
      }
      const cleanReason = reason.trim().slice(0, NOTICE_FIELD_LIMITS.CANCEL_REASON_MAX);
      const noticeBody = buildMeetingNoticeBody({
        dateTime: meeting.dateTime,
        place: meeting.place,
        agenda: meeting.agenda,
        audience: meeting.audience,
        cancelReason: cleanReason,
      });

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'meetings', meeting.id), {
          status: MeetingStatus.CANCELLED,
          cancelReason: cleanReason,
          updatedAt: serverTimestamp(),
        });

        if (meeting.linkedNoticeId) {
          batch.update(doc(db, 'notices', meeting.linkedNoticeId), {
            title: `[বাতিল] সভা: ${meeting.title}`.slice(0, NOTICE_FIELD_LIMITS.TITLE_MAX),
            body: noticeBody,
            editedBy: firebaseUser.uid,
            editedByName: (profile.name || '').slice(0, 100),
            editedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `meetings/${meeting.id}`);
        throw error;
      }
    },
    [firebaseUser, profile, canManage],
  );

  const submitRsvp = useCallback(
    async (meeting: MeetingRecord, choice: RsvpChoice): Promise<void> => {
      if (!firebaseUser || !profile?.role) {
        throw new Error('permission-denied');
      }
      const rsvpId = `${meeting.id}_${firebaseUser.uid}`;
      try {
        await setDoc(doc(db, 'meetingRsvps', rsvpId), {
          id: rsvpId,
          meetingId: meeting.id,
          uid: firebaseUser.uid,
          userName: (profile.name || 'সদস্য').slice(0, 100),
          userRole: profile.role,
          response: choice,
          audience: meeting.audience,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `meetingRsvps/${rsvpId}`);
        throw error;
      }
    },
    [firebaseUser, profile],
  );

  const getMyRsvp = useCallback(
    (meetingId: string): RsvpChoice | null => {
      const uid = firebaseUser?.uid;
      if (!uid) return null;
      const match = (rsvpsByMeeting[meetingId] || []).find((r) => r.uid === uid);
      return match ? match.response : null;
    },
    [firebaseUser?.uid, rsvpsByMeeting],
  );

  const setAttendanceStatus = useCallback(
    async (
      meeting: MeetingRecord,
      member: MemberRecord,
      status: AttendanceStatus,
    ): Promise<void> => {
      if (!firebaseUser || !canManage) {
        throw new Error('permission-denied');
      }
      const attId = `${meeting.id}_${member.id}`;
      try {
        await setDoc(doc(db, 'meetingAttendance', attId), {
          id: attId,
          meetingId: meeting.id,
          memberId: member.id,
          memberName: member.name.slice(0, 100),
          memberNumber: member.memberNumber.slice(0, 20),
          status,
          markedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `meetingAttendance/${attId}`);
        throw error;
      }
    },
    [firebaseUser, canManage],
  );

  const markAllPresent = useCallback(
    async (meeting: MeetingRecord, targetMembers: MemberRecord[]): Promise<void> => {
      if (!firebaseUser || !canManage) {
        throw new Error('permission-denied');
      }
      try {
        // Chunk writes safely under Firestore's 500-op batch limit
        for (let i = 0; i < targetMembers.length; i += 400) {
          const batch = writeBatch(db);
          const slice = targetMembers.slice(i, i + 400);
          for (const member of slice) {
            const attId = `${meeting.id}_${member.id}`;
            batch.set(doc(db, 'meetingAttendance', attId), {
              id: attId,
              meetingId: meeting.id,
              memberId: member.id,
              memberName: member.name.slice(0, 100),
              memberNumber: member.memberNumber.slice(0, 20),
              status: AttendanceStatus.PRESENT,
              markedBy: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'meetingAttendance');
        throw error;
      }
    },
    [firebaseUser, canManage],
  );

  const getMemberAttendanceStats = useCallback(
    (memberId: string): MemberAttendanceStats => {
      let presentCount = 0;
      let absentCount = 0;
      for (const rec of attendanceRecords) {
        if (rec.memberId !== memberId) continue;
        if (rec.status === AttendanceStatus.PRESENT) presentCount += 1;
        else if (rec.status === AttendanceStatus.ABSENT) absentCount += 1;
      }
      return {
        presentCount,
        absentCount,
        totalMeetings: presentCount + absentCount,
      };
    },
    [attendanceRecords],
  );

  const createDecision = useCallback(
    async (input: {
      meeting: MeetingRecord;
      text: string;
      responsibleMember: MemberRecord | null;
      deadline: string;
    }): Promise<void> => {
      if (!firebaseUser || !canManage) {
        throw new Error('permission-denied');
      }
      const ref = doc(collection(db, 'meetingDecisions'));
      const cleanEmailLower = input.responsibleMember?.email
        ? normalizeEmail(input.responsibleMember.email).slice(0, 128)
        : '';

      try {
        await setDoc(ref, {
          id: ref.id,
          meetingId: input.meeting.id,
          meetingTitle: input.meeting.title.slice(0, NOTICE_FIELD_LIMITS.TITLE_MAX),
          text: input.text.trim().slice(0, NOTICE_FIELD_LIMITS.DECISION_TEXT_MAX),
          responsibleMemberId: input.responsibleMember?.id || '',
          responsibleMemberName: input.responsibleMember?.name.slice(0, 100) || '',
          responsibleEmailLower: cleanEmailLower,
          deadline: input.deadline.trim(),
          status: DecisionStatus.PENDING,
          audience: input.meeting.audience,
          createdBy: firebaseUser.uid,
          completedBy: '',
          completedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `meetingDecisions/${ref.id}`);
        throw error;
      }
    },
    [firebaseUser, canManage],
  );

  const canCompleteDecision = useCallback(
    (decision: MeetingDecisionRecord): boolean => {
      if (!firebaseUser || !profile) return false;
      if (canManage) return true;
      if (decision.status !== DecisionStatus.PENDING) return false;
      const myEmail = normalizeEmail(profile.email || '');
      if (myEmail && decision.responsibleEmailLower && myEmail === decision.responsibleEmailLower) {
        return true;
      }
      return false;
    },
    [firebaseUser, profile, canManage],
  );

  const markDecisionDone = useCallback(
    async (decision: MeetingDecisionRecord): Promise<void> => {
      if (!firebaseUser || !profile) {
        throw new Error('permission-denied');
      }
      try {
        await updateDoc(doc(db, 'meetingDecisions', decision.id), {
          status: DecisionStatus.DONE,
          completedBy: firebaseUser.uid,
          completedByName: (profile.name || '').slice(0, 100),
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `meetingDecisions/${decision.id}`);
        throw error;
      }
    },
    [firebaseUser, profile],
  );

  const reopenDecision = useCallback(
    async (decision: MeetingDecisionRecord): Promise<void> => {
      if (!firebaseUser || !canManage) {
        throw new Error('permission-denied');
      }
      try {
        await updateDoc(doc(db, 'meetingDecisions', decision.id), {
          status: DecisionStatus.PENDING,
          completedBy: '',
          completedByName: '',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `meetingDecisions/${decision.id}`);
        throw error;
      }
    },
    [firebaseUser, canManage],
  );

  // Suppress unused import warning when checking member-linked emails elsewhere
  void members;

  const value = useMemo<NoticeMeetingContextValue>(
    () => ({
      notices: sortedNotices,
      activeNotices,
      archivedNotices,
      photoMap,
      readsByNotice,
      readNoticeIds,
      meetings: sortedMeetings,
      rsvpsByMeeting,
      attendanceByMeeting,
      decisions,
      pendingDecisions,
      unreadNoticeCount,
      latestHomeNotice,
      nextUpcomingMeeting,
      loading,
      canManage,
      isPresident,
      isCommittee,
      segment,
      searchQuery,
      noticeFilter,
      showArchive,
      setSegment,
      setSearchQuery,
      setNoticeFilter,
      setShowArchive,
      createNotice,
      updateNotice,
      archiveNotice,
      markNoticeRead,
      isNoticeReadByMe,
      createMeeting,
      updateMeeting,
      saveMeetingMinutes,
      cancelMeeting,
      submitRsvp,
      getMyRsvp,
      setAttendanceStatus,
      markAllPresent,
      getMemberAttendanceStats,
      createDecision,
      markDecisionDone,
      reopenDecision,
      canCompleteDecision,
    }),
    [
      sortedNotices,
      activeNotices,
      archivedNotices,
      photoMap,
      readsByNotice,
      readNoticeIds,
      sortedMeetings,
      rsvpsByMeeting,
      attendanceByMeeting,
      decisions,
      pendingDecisions,
      unreadNoticeCount,
      latestHomeNotice,
      nextUpcomingMeeting,
      loading,
      canManage,
      isPresident,
      isCommittee,
      segment,
      searchQuery,
      noticeFilter,
      showArchive,
      createNotice,
      updateNotice,
      archiveNotice,
      markNoticeRead,
      isNoticeReadByMe,
      createMeeting,
      updateMeeting,
      saveMeetingMinutes,
      cancelMeeting,
      submitRsvp,
      getMyRsvp,
      setAttendanceStatus,
      markAllPresent,
      getMemberAttendanceStats,
      createDecision,
      markDecisionDone,
      reopenDecision,
      canCompleteDecision,
    ],
  );

  return (
    <NoticeMeetingContext.Provider value={value}>
      {children}
    </NoticeMeetingContext.Provider>
  );
}

export function useNoticeMeeting(): NoticeMeetingContextValue {
  const ctx = useContext(NoticeMeetingContext);
  if (!ctx) {
    throw new Error('useNoticeMeeting must be used inside NoticeMeetingProvider');
  }
  return ctx;
}
