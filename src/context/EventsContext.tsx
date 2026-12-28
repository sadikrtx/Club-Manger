import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { useAuth } from './AuthContext';
import { useMembers } from './MembersContext';
import { useFinance } from './FinanceContext';
import { useNoticeMeeting } from './NoticeMeetingContext';
import { AccountStatus, ClubRole } from '../types/club';
import {
  AudienceScope,
  NoticeCategory,
  NoticeStatus,
} from '../types/noticeMeeting';
import {
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
} from '../types/finance';
import {
  EVENT_TYPE_META,
  EventAttendanceStatus,
  EventStatus,
  VolunteerStatus,
  getEffectiveEventStatus,
  isEventStarted,
  type EventAttendanceRecord,
  type EventCoverRecord,
  type EventFormInput,
  type EventPhotoRecord,
  type EventRecord,
  type EventVolunteerRecord,
  type EventsSegment,
} from '../types/event';
import {
  formatMeetingDateTimeBnEn,
  splitDateTime,
} from '../lib/datetime';

export interface EventFinanceSummary {
  eventId: string;
  income: number;
  expense: number;
  net: number; // income - expense (surplus >= 0, deficit < 0)
  pendingRequestsAmount: number;
  pendingRequestsCount: number;
  entriesCount: number;
  usedPct: number;
}

export interface EventsContextValue {
  events: EventRecord[];
  coversMap: Record<string, string>;
  volunteersByEvent: Record<string, EventVolunteerRecord[]>;
  attendanceByEvent: Record<string, EventAttendanceRecord[]>;
  photosByEvent: Record<string, EventPhotoRecord[]>;
  loading: boolean;
  error: string | null;
  // Permissions
  canManageEvents: boolean;
  isInChargeOfEvent: (event: EventRecord | null | undefined) => boolean;
  canManageEventPeople: (event: EventRecord | null | undefined) => boolean;
  // Computed selectors
  nextUpcomingEvent: EventRecord | null;
  getEventById: (eventId: string) => EventRecord | undefined;
  getEventFinance: (event: EventRecord) => EventFinanceSummary;
  getMyVolunteerRecord: (eventId: string) => EventVolunteerRecord | undefined;
  // Persisted UI filters
  segment: EventsSegment;
  setSegment: (seg: EventsSegment) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  // Event mutations
  createEvent: (input: EventFormInput) => Promise<string>;
  updateEvent: (event: EventRecord, input: EventFormInput) => Promise<void>;
  updateEventStatus: (event: EventRecord, status: EventStatus) => Promise<void>;
  cancelEvent: (event: EventRecord, reason: string) => Promise<void>;
  // Volunteer mutations
  signupVolunteer: (event: EventRecord, mobileOverride?: string) => Promise<void>;
  withdrawVolunteer: (eventId: string) => Promise<void>;
  confirmVolunteer: (vol: EventVolunteerRecord) => Promise<void>;
  removeVolunteer: (vol: EventVolunteerRecord) => Promise<void>;
  // Attendance & guest count
  setEventAttendance: (
    event: EventRecord,
    memberId: string,
    memberName: string,
    memberNumber: string,
    status: EventAttendanceStatus,
  ) => Promise<void>;
  updateEventGuestCount: (event: EventRecord, count: number) => Promise<void>;
  // Photos
  uploadEventPhoto: (event: EventRecord, dataUrl: string, caption: string) => Promise<void>;
  deleteEventPhoto: (photo: EventPhotoRecord) => Promise<void>;
}

export const EventsContext = createContext<EventsContextValue | null>(null);

const SEGMENT_KEY = 'bgsc_events_segment';
const SEARCH_KEY = 'bgsc_events_search';

function mapPermissionError(err: unknown, fallback: string): Error {
  const code = (err as { code?: string })?.code || '';
  if (code === 'permission-denied') {
    return new Error('এই কাজটি করার অনুমতি আপনার নেই।');
  }
  if (code === 'unavailable' || code === 'network-request-failed') {
    return new Error('ইন্টারনেট সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
  }
  if (err instanceof Error && err.message && !err.message.includes('Firebase')) {
    return err;
  }
  return new Error(fallback);
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function buildEventNoticeBody(input: {
  name: string;
  type: EventFormInput['type'];
  dateTime: string;
  place: string;
  details: string;
  cancelReason?: string;
}): string {
  const typeLabel = EVENT_TYPE_META[input.type]?.label || 'অনুষ্ঠান';
  const lines: string[] = [];
  if (input.cancelReason) {
    lines.push('এই অনুষ্ঠানটি বাতিল করা হয়েছে।');
    lines.push(`কারণ: ${input.cancelReason}`);
    lines.push('');
  }
  lines.push(`ধরন: ${typeLabel}`);
  lines.push(`তারিখ ও সময়: ${formatMeetingDateTimeBnEn(input.dateTime)}`);
  lines.push(`স্থান: ${input.place}`);
  if (input.details.trim()) {
    lines.push('');
    lines.push('বিস্তারিত:');
    lines.push(input.details.trim());
  }
  return lines.join('\n').slice(0, 3000);
}

export const EventsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, profile } = useAuth();
  const isApproved =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const { members } = useMembers();
  const { entries, expenseRequests } = useFinance();
  const { notices } = useNoticeMeeting();

  const [events, setEvents] = useState<EventRecord[]>([]);
  const [coversMap, setCoversMap] = useState<Record<string, string>>({});
  const [volunteersByEvent, setVolunteersByEvent] = useState<Record<string, EventVolunteerRecord[]>>({});
  const [attendanceByEvent, setAttendanceByEvent] = useState<Record<string, EventAttendanceRecord[]>>({});
  const [photosByEvent, setPhotosByEvent] = useState<Record<string, EventPhotoRecord[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [segment, setSegmentState] = useState<EventsSegment>(() => {
    try {
      const saved = sessionStorage.getItem(SEGMENT_KEY);
      if (saved === 'upcoming' || saved === 'completed' || saved === 'all') return saved;
    } catch {
      // ignore storage errors
    }
    return 'upcoming';
  });

  const [searchQuery, setSearchQueryState] = useState<string>(() => {
    try {
      return sessionStorage.getItem(SEARCH_KEY) || '';
    } catch {
      return '';
    }
  });

  const setSegment = useCallback((seg: EventsSegment) => {
    setSegmentState(seg);
    try {
      sessionStorage.setItem(SEGMENT_KEY, seg);
    } catch {
      // ignore
    }
  }, []);

  const setSearchQuery = useCallback((q: string) => {
    setSearchQueryState(q);
    try {
      sessionStorage.setItem(SEARCH_KEY, q);
    } catch {
      // ignore
    }
  }, []);

  const role = profile?.role;
  const isPresident = isApproved && role === ClubRole.PRESIDENT;
  const canManageEvents =
    isApproved && (role === ClubRole.PRESIDENT || role === ClubRole.GENERAL_SECRETARY);

  const userEmailLower = useMemo(
    () => (firebaseUser?.email || profile?.email || '').trim().toLowerCase(),
    [firebaseUser?.email, profile?.email],
  );

  const isInChargeOfEvent = useCallback(
    (event: EventRecord | null | undefined) => {
      if (!isApproved || !event || !userEmailLower || !event.inChargeEmailLower) return false;
      return userEmailLower === event.inChargeEmailLower.trim().toLowerCase();
    },
    [isApproved, userEmailLower],
  );

  const canManageEventPeople = useCallback(
    (event: EventRecord | null | undefined) => {
      return canManageEvents || isInChargeOfEvent(event);
    },
    [canManageEvents, isInChargeOfEvent],
  );

  const shouldSubscribeHeavyEventData = useIdleActivation(
    isApproved && Boolean(firebaseUser),
    ['/events', '/calendar', '/gallery'],
    false,
    600,
  );

  useEffect(() => {
    if (!isApproved || !firebaseUser) {
      setEvents([]);
      setVolunteersByEvent({});
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const unsubEvents = onSnapshot(
      query(collection(db, 'events'), limit(150)),
      (snap) => {
        const list: EventRecord[] = snap.docs.map((d) => d.data() as EventRecord);
        list.sort((a, b) => (b.dateTime || '').localeCompare(a.dateTime || ''));
        setEvents(list);
        setLoading(false);
      },
      () => {
        setError('অনুষ্ঠানের তথ্য লোড করা যায়নি।');
        setLoading(false);
      },
    );

    const unsubVolunteers = onSnapshot(
      query(collection(db, 'eventVolunteers'), limit(300)),
      (snap) => {
        const grouped: Record<string, EventVolunteerRecord[]> = {};
        snap.docs.forEach((d) => {
          const rec = d.data() as EventVolunteerRecord;
          if (!rec.eventId) return;
          if (!grouped[rec.eventId]) grouped[rec.eventId] = [];
          grouped[rec.eventId].push(rec);
        });
        Object.values(grouped).forEach((arr) =>
          arr.sort((a, b) => {
            if (a.status !== b.status) {
              return a.status === VolunteerStatus.CONFIRMED ? -1 : 1;
            }
            return (a.userName || '').localeCompare(b.userName || '');
          }),
        );
        setVolunteersByEvent(grouped);
      },
      () => {
        // non-fatal
      },
    );

    return () => {
      unsubEvents();
      unsubVolunteers();
    };
  }, [isApproved, firebaseUser]);

  useEffect(() => {
    if (!isApproved || !firebaseUser) {
      setCoversMap({});
      setAttendanceByEvent({});
      setPhotosByEvent({});
      return;
    }
    if (!shouldSubscribeHeavyEventData) {
      return;
    }

    const unsubCovers = onSnapshot(
      query(collection(db, 'eventCovers'), limit(120)),
      (snap) => {
        const map: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as EventCoverRecord;
          if (data.eventId && data.dataUrl) {
            map[data.eventId] = data.dataUrl;
          }
        });
        setCoversMap(map);
      },
      () => {
        // non-fatal
      },
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, 'eventAttendance'), limit(350)),
      (snap) => {
        const grouped: Record<string, EventAttendanceRecord[]> = {};
        snap.docs.forEach((d) => {
          const rec = d.data() as EventAttendanceRecord;
          if (!rec.eventId) return;
          if (!grouped[rec.eventId]) grouped[rec.eventId] = [];
          grouped[rec.eventId].push(rec);
        });
        setAttendanceByEvent(grouped);
      },
      () => {
        // non-fatal
      },
    );

    const unsubPhotos = onSnapshot(
      query(collection(db, 'eventPhotos'), limit(200)),
      (snap) => {
        const grouped: Record<string, EventPhotoRecord[]> = {};
        snap.docs.forEach((d) => {
          const rec = d.data() as EventPhotoRecord;
          if (!rec.eventId) return;
          if (!grouped[rec.eventId]) grouped[rec.eventId] = [];
          grouped[rec.eventId].push(rec);
        });
        Object.values(grouped).forEach((arr) =>
          arr.sort((a, b) => {
            const am = a.createdAt?.toMillis?.() ?? 0;
            const bm = b.createdAt?.toMillis?.() ?? 0;
            return bm - am;
          }),
        );
        setPhotosByEvent(grouped);
      },
      () => {
        // non-fatal
      },
    );

    return () => {
      unsubCovers();
      unsubAttendance();
      unsubPhotos();
    };
  }, [isApproved, firebaseUser, shouldSubscribeHeavyEventData]);

  const getEventById = useCallback(
    (eventId: string) => events.find((e) => e.id === eventId),
    [events],
  );

  const nextUpcomingEvent = useMemo(() => {
    const activeUpcoming = events.filter((e) => {
      const eff = getEffectiveEventStatus(e);
      return eff === EventStatus.UPCOMING || eff === EventStatus.ONGOING;
    });
    if (activeUpcoming.length === 0) return null;
    activeUpcoming.sort((a, b) => (a.dateTime || '').localeCompare(b.dateTime || ''));
    return activeUpcoming[0];
  }, [events]);

  const getEventFinance = useCallback(
    (event: EventRecord): EventFinanceSummary => {
      let income = 0;
      let expense = 0;
      let entriesCount = 0;

      entries.forEach((entry) => {
        if (entry.eventId !== event.id) return;
        entriesCount += 1;
        if (entry.status !== MoneyEntryStatus.ACTIVE) return;
        if (
          entry.type === MoneyEntryType.INCOME ||
          entry.type === MoneyEntryType.DONATION ||
          entry.type === MoneyEntryType.CHANDA
        ) {
          income += entry.amount;
        } else if (entry.type === MoneyEntryType.EXPENSE) {
          expense += entry.amount;
        }
      });

      let pendingRequestsAmount = 0;
      let pendingRequestsCount = 0;
      expenseRequests.forEach((req) => {
        if (req.eventId !== event.id) return;
        if (
          req.status === ExpenseRequestStatus.PENDING ||
          req.status === ExpenseRequestStatus.APPROVED
        ) {
          pendingRequestsAmount += req.amount;
          pendingRequestsCount += 1;
        }
      });

      const usedPct = event.budget > 0 ? Math.round((expense / event.budget) * 100) : 0;

      return {
        eventId: event.id,
        income,
        expense,
        net: income - expense,
        pendingRequestsAmount,
        pendingRequestsCount,
        entriesCount,
        usedPct,
      };
    },
    [entries, expenseRequests],
  );

  const getMyVolunteerRecord = useCallback(
    (eventId: string) => {
      if (!firebaseUser) return undefined;
      const list = volunteersByEvent[eventId] || [];
      return list.find((v) => v.uid === firebaseUser.uid);
    },
    [firebaseUser, volunteersByEvent],
  );

  const resolveInCharge = useCallback(
    (memberId: string) => {
      if (!memberId) {
        return { inChargeMemberId: '', inChargeName: '', inChargeEmailLower: '' };
      }
      const m = members.find((item) => item.id === memberId);
      if (!m) {
        return { inChargeMemberId: '', inChargeName: '', inChargeEmailLower: '' };
      }
      return {
        inChargeMemberId: m.id,
        inChargeName: m.name,
        inChargeEmailLower: (m.email || '').trim().toLowerCase(),
      };
    },
    [members],
  );

  const createEvent = useCallback(
    async (input: EventFormInput): Promise<string> => {
      if (!firebaseUser || !profile || !canManageEvents) {
        throw new Error('অনুষ্ঠান তৈরি করার অনুমতি আপনার নেই।');
      }
      const name = input.name.trim();
      const place = input.place.trim();
      if (!name) throw new Error('অনুষ্ঠানের নাম দিন।');
      if (!place) throw new Error('স্থান লিখুন।');
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.dateTime)) {
        throw new Error('সঠিক তারিখ ও সময় নির্বাচন করুন।');
      }
      const budget = Math.max(0, Math.round(Number(input.budget) || 0));
      const { date } = splitDateTime(input.dateTime);
      const eventId = makeId('evt');
      const noticeId = input.postNotice ? makeId('ntc') : '';
      const inCharge = resolveInCharge(input.inChargeMemberId);
      const hasCover = Boolean(input.coverDataUrl);

      const batch = writeBatch(db);

      batch.set(doc(db, 'events', eventId), {
        id: eventId,
        name: name.slice(0, 160),
        type: input.type,
        dateTime: input.dateTime,
        date,
        place: place.slice(0, 200),
        details: input.details.trim().slice(0, 3000),
        hasCover,
        budget,
        fundId: input.fundId || 'main',
        status: EventStatus.UPCOMING,
        manualStatus: false,
        cancelReason: '',
        inChargeMemberId: inCharge.inChargeMemberId,
        inChargeName: inCharge.inChargeName,
        inChargeEmailLower: inCharge.inChargeEmailLower,
        guestCount: 0,
        linkedNoticeId: noticeId,
        createdBy: firebaseUser.uid,
        createdByName: profile.name.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (hasCover && input.coverDataUrl) {
        batch.set(doc(db, 'eventCovers', eventId), {
          eventId,
          dataUrl: input.coverDataUrl,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      if (noticeId) {
        batch.set(doc(db, 'notices', noticeId), {
          id: noticeId,
          title: `অনুষ্ঠান: ${name}`.slice(0, 160),
          body: buildEventNoticeBody({
            name,
            type: input.type,
            dateTime: input.dateTime,
            place,
            details: input.details,
          }),
          category: NoticeCategory.GENERAL,
          audience: AudienceScope.ALL,
          pinned: false,
          hasPhoto: false,
          expiryDate: date,
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: firebaseUser.uid,
          authorName: profile.name.slice(0, 100),
          authorRole: profile.role === ClubRole.PRESIDENT ? ClubRole.PRESIDENT : ClubRole.GENERAL_SECRETARY,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        return eventId;
      } catch (err) {
        throw mapPermissionError(err, 'অনুষ্ঠান তৈরি করা যায়নি।');
      }
    },
    [firebaseUser, profile, canManageEvents, resolveInCharge],
  );

  const updateEvent = useCallback(
    async (event: EventRecord, input: EventFormInput): Promise<void> => {
      if (!firebaseUser || !profile || !canManageEvents) {
        throw new Error('অনুষ্ঠান সম্পাদনার অনুমতি আপনার নেই।');
      }
      const name = input.name.trim();
      const place = input.place.trim();
      if (!name) throw new Error('অনুষ্ঠানের নাম দিন।');
      if (!place) throw new Error('স্থান লিখুন।');
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.dateTime)) {
        throw new Error('সঠিক তারিখ ও সময় নির্বাচন করুন।');
      }

      const budget = Math.max(0, Math.round(Number(input.budget) || 0));
      const { date } = splitDateTime(input.dateTime);
      const inCharge = resolveInCharge(input.inChargeMemberId);
      const nextStatus = input.status ?? event.status;
      const nextManual =
        input.manualStatus !== undefined ? input.manualStatus : event.manualStatus;

      const hasCover = input.removeCover
        ? false
        : input.coverDataUrl
          ? true
          : event.hasCover;

      const batch = writeBatch(db);
      let linkedNoticeId = event.linkedNoticeId;

      if (!linkedNoticeId && input.postNotice) {
        linkedNoticeId = makeId('ntc');
        batch.set(doc(db, 'notices', linkedNoticeId), {
          id: linkedNoticeId,
          title: `অনুষ্ঠান: ${name}`.slice(0, 160),
          body: buildEventNoticeBody({
            name,
            type: input.type,
            dateTime: input.dateTime,
            place,
            details: input.details,
          }),
          category: NoticeCategory.GENERAL,
          audience: AudienceScope.ALL,
          pinned: false,
          hasPhoto: false,
          expiryDate: date,
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: firebaseUser.uid,
          authorName: profile.name.slice(0, 100),
          authorRole: profile.role === ClubRole.PRESIDENT ? ClubRole.PRESIDENT : ClubRole.GENERAL_SECRETARY,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (linkedNoticeId) {
        const existingNotice = notices.find((n) => n.id === linkedNoticeId);
        if (
          existingNotice &&
          (isPresident || existingNotice.authorUid === firebaseUser.uid)
        ) {
          batch.update(doc(db, 'notices', linkedNoticeId), {
            title: `অনুষ্ঠান: ${name}`.slice(0, 160),
            body: buildEventNoticeBody({
              name,
              type: input.type,
              dateTime: input.dateTime,
              place,
              details: input.details,
              cancelReason:
                nextStatus === EventStatus.CANCELLED ? event.cancelReason : undefined,
            }),
            expiryDate: date,
            editedBy: firebaseUser.uid,
            editedByName: profile.name.slice(0, 100),
            editedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.update(doc(db, 'events', event.id), {
        name: name.slice(0, 160),
        type: input.type,
        dateTime: input.dateTime,
        date,
        place: place.slice(0, 200),
        details: input.details.trim().slice(0, 3000),
        hasCover,
        budget,
        fundId: input.fundId || event.fundId || 'main',
        status: nextStatus,
        manualStatus: nextManual,
        inChargeMemberId: inCharge.inChargeMemberId,
        inChargeName: inCharge.inChargeName,
        inChargeEmailLower: inCharge.inChargeEmailLower,
        linkedNoticeId,
        updatedAt: serverTimestamp(),
      });

      if (input.coverDataUrl) {
        batch.set(doc(db, 'eventCovers', event.id), {
          eventId: event.id,
          dataUrl: input.coverDataUrl,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else if (input.removeCover && event.hasCover) {
        batch.delete(doc(db, 'eventCovers', event.id));
      }

      try {
        await batch.commit();
      } catch (err) {
        throw mapPermissionError(err, 'অনুষ্ঠান হালনাগাদ করা যায়নি।');
      }
    },
    [firebaseUser, profile, canManageEvents, isPresident, notices, resolveInCharge],
  );

  const updateEventStatus = useCallback(
    async (event: EventRecord, status: EventStatus): Promise<void> => {
      if (!firebaseUser || !canManageEvents) {
        throw new Error('অবস্থা পরিবর্তনের অনুমতি আপনার নেই।');
      }
      if (status === EventStatus.CANCELLED) {
        throw new Error('অনুষ্ঠান বাতিল করতে কারণ লিখুন।');
      }
      try {
        await updateDoc(doc(db, 'events', event.id), {
          status,
          manualStatus: true,
          cancelReason: '',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw mapPermissionError(err, 'অনুষ্ঠানের অবস্থা পরিবর্তন করা যায়নি।');
      }
    },
    [firebaseUser, canManageEvents],
  );

  const cancelEvent = useCallback(
    async (event: EventRecord, reason: string): Promise<void> => {
      if (!firebaseUser || !profile || !canManageEvents) {
        throw new Error('অনুষ্ঠান বাতিল করার অনুমতি আপনার নেই।');
      }
      const trimmed = reason.trim();
      if (!trimmed) throw new Error('বাতিলের কারণ লিখুন।');

      const batch = writeBatch(db);
      batch.update(doc(db, 'events', event.id), {
        status: EventStatus.CANCELLED,
        manualStatus: true,
        cancelReason: trimmed.slice(0, 300),
        updatedAt: serverTimestamp(),
      });

      if (event.linkedNoticeId) {
        const existingNotice = notices.find((n) => n.id === event.linkedNoticeId);
        if (
          existingNotice &&
          (isPresident || existingNotice.authorUid === firebaseUser.uid)
        ) {
          batch.update(doc(db, 'notices', event.linkedNoticeId), {
            title: `[বাতিল] ${event.name}`.slice(0, 160),
            body: buildEventNoticeBody({
              name: event.name,
              type: event.type,
              dateTime: event.dateTime,
              place: event.place,
              details: event.details,
              cancelReason: trimmed.slice(0, 300),
            }),
            editedBy: firebaseUser.uid,
            editedByName: profile.name.slice(0, 100),
            editedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      try {
        await batch.commit();
      } catch (err) {
        throw mapPermissionError(err, 'অনুষ্ঠান বাতিল করা যায়নি।');
      }
    },
    [firebaseUser, profile, canManageEvents, isPresident, notices],
  );

  const signupVolunteer = useCallback(
    async (event: EventRecord, mobileOverride?: string): Promise<void> => {
      if (!firebaseUser || !profile || !isApproved) {
        throw new Error('স্বেচ্ছাসেবী হতে লগইন ও অনুমোদন প্রয়োজন।');
      }
      if (isEventStarted(event)) {
        throw new Error('অনুষ্ঠান শুরু হয়ে গেছে বা শেষ হয়েছে।');
      }
      const volId = `${event.id}_${firebaseUser.uid}`;
      const mobile = (mobileOverride ?? profile.phone ?? '').trim().slice(0, 30);
      try {
        await setDoc(doc(db, 'eventVolunteers', volId), {
          id: volId,
          eventId: event.id,
          uid: firebaseUser.uid,
          userName: profile.name.slice(0, 100),
          userRole: profile.role,
          mobile,
          status: VolunteerStatus.PENDING,
          confirmedBy: '',
          confirmedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw mapPermissionError(err, 'স্বেচ্ছাসেবী হিসেবে নাম দেওয়া যায়নি।');
      }
    },
    [firebaseUser, profile, isApproved],
  );

  const withdrawVolunteer = useCallback(
    async (eventId: string): Promise<void> => {
      if (!firebaseUser || !isApproved) return;
      const volId = `${eventId}_${firebaseUser.uid}`;
      try {
        await deleteDoc(doc(db, 'eventVolunteers', volId));
      } catch (err) {
        throw mapPermissionError(err, 'নাম প্রত্যাহার করা যায়নি।');
      }
    },
    [firebaseUser, isApproved],
  );

  const confirmVolunteer = useCallback(
    async (vol: EventVolunteerRecord): Promise<void> => {
      if (!firebaseUser || !profile) return;
      const ev = getEventById(vol.eventId);
      if (!canManageEventPeople(ev)) {
        throw new Error('স্বেচ্ছাসেবী নিশ্চিত করার অনুমতি আপনার নেই।');
      }
      try {
        await updateDoc(doc(db, 'eventVolunteers', vol.id), {
          status: VolunteerStatus.CONFIRMED,
          confirmedBy: firebaseUser.uid,
          confirmedByName: profile.name.slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw mapPermissionError(err, 'স্বেচ্ছাসেবী নিশ্চিত করা যায়নি।');
      }
    },
    [firebaseUser, profile, getEventById, canManageEventPeople],
  );

  const removeVolunteer = useCallback(
    async (vol: EventVolunteerRecord): Promise<void> => {
      if (!firebaseUser) return;
      const ev = getEventById(vol.eventId);
      if (!canManageEventPeople(ev)) {
        throw new Error('স্বেচ্ছাসেবী বাদ দেওয়ার অনুমতি আপনার নেই।');
      }
      try {
        await deleteDoc(doc(db, 'eventVolunteers', vol.id));
      } catch (err) {
        throw mapPermissionError(err, 'স্বেচ্ছাসেবী বাদ দেওয়া যায়নি।');
      }
    },
    [firebaseUser, getEventById, canManageEventPeople],
  );

  const setEventAttendance = useCallback(
    async (
      event: EventRecord,
      memberId: string,
      memberName: string,
      memberNumber: string,
      status: EventAttendanceStatus,
    ): Promise<void> => {
      if (!firebaseUser || !canManageEventPeople(event)) {
        throw new Error('হাজিরা দেওয়ার অনুমতি আপনার নেই।');
      }
      const attId = `${event.id}_${memberId}`;
      try {
        await setDoc(doc(db, 'eventAttendance', attId), {
          id: attId,
          eventId: event.id,
          memberId,
          memberName: memberName.slice(0, 100),
          memberNumber: memberNumber.slice(0, 20),
          status,
          markedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw mapPermissionError(err, 'হাজিরা সংরক্ষণ করা যায়নি।');
      }
    },
    [firebaseUser, canManageEventPeople],
  );

  const updateEventGuestCount = useCallback(
    async (event: EventRecord, count: number): Promise<void> => {
      if (!firebaseUser || !canManageEventPeople(event)) {
        throw new Error('অতিথির সংখ্যা পরিবর্তনের অনুমতি আপনার নেই।');
      }
      const safeCount = Math.max(0, Math.min(100000, Math.round(Number(count) || 0)));
      try {
        await updateDoc(doc(db, 'events', event.id), {
          guestCount: safeCount,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw mapPermissionError(err, 'অতিথির সংখ্যা সংরক্ষণ করা যায়নি।');
      }
    },
    [firebaseUser, canManageEventPeople],
  );

  const uploadEventPhoto = useCallback(
    async (event: EventRecord, dataUrl: string, caption: string): Promise<void> => {
      if (!firebaseUser || !profile || !canManageEventPeople(event)) {
        throw new Error('ছবি আপলোড করার অনুমতি আপনার নেই।');
      }
      const photoId = makeId('ep');
      try {
        await setDoc(doc(db, 'eventPhotos', photoId), {
          id: photoId,
          eventId: event.id,
          dataUrl,
          caption: caption.trim().slice(0, 200),
          uploadedBy: firebaseUser.uid,
          uploadedByName: profile.name.slice(0, 100),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        throw mapPermissionError(err, 'ছবি আপলোড করা যায়নি।');
      }
    },
    [firebaseUser, profile, canManageEventPeople],
  );

  const deleteEventPhoto = useCallback(
    async (photo: EventPhotoRecord): Promise<void> => {
      if (!firebaseUser) return;
      const ev = getEventById(photo.eventId);
      if (!canManageEventPeople(ev)) {
        throw new Error('ছবি মুছে ফেলার অনুমতি আপনার নেই।');
      }
      try {
        await deleteDoc(doc(db, 'eventPhotos', photo.id));
      } catch (err) {
        throw mapPermissionError(err, 'ছবি মুছে ফেলা যায়নি।');
      }
    },
    [firebaseUser, getEventById, canManageEventPeople],
  );

  const value = useMemo<EventsContextValue>(
    () => ({
      events,
      coversMap,
      volunteersByEvent,
      attendanceByEvent,
      photosByEvent,
      loading,
      error,
      canManageEvents,
      isInChargeOfEvent,
      canManageEventPeople,
      nextUpcomingEvent,
      getEventById,
      getEventFinance,
      getMyVolunteerRecord,
      segment,
      setSegment,
      searchQuery,
      setSearchQuery,
      createEvent,
      updateEvent,
      updateEventStatus,
      cancelEvent,
      signupVolunteer,
      withdrawVolunteer,
      confirmVolunteer,
      removeVolunteer,
      setEventAttendance,
      updateEventGuestCount,
      uploadEventPhoto,
      deleteEventPhoto,
    }),
    [
      events,
      coversMap,
      volunteersByEvent,
      attendanceByEvent,
      photosByEvent,
      loading,
      error,
      canManageEvents,
      isInChargeOfEvent,
      canManageEventPeople,
      nextUpcomingEvent,
      getEventById,
      getEventFinance,
      getMyVolunteerRecord,
      segment,
      setSegment,
      searchQuery,
      setSearchQuery,
      createEvent,
      updateEvent,
      updateEventStatus,
      cancelEvent,
      signupVolunteer,
      withdrawVolunteer,
      confirmVolunteer,
      removeVolunteer,
      setEventAttendance,
      updateEventGuestCount,
      uploadEventPhoto,
      deleteEventPhoto,
    ],
  );

  return <EventsContext.Provider value={value}>{children}</EventsContext.Provider>;
};

export function useEvents(): EventsContextValue {
  const ctx = useContext(EventsContext);
  if (!ctx) {
    throw new Error('useEvents must be used inside EventsProvider');
  }
  return ctx;
}
