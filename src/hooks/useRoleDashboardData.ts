import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getLocalTodayIso } from '../lib/format';
import { DEMO_CLUB_ID } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import type { ClubNotificationType } from '../lib/clubScope';
import type { MemberRecord } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';

export interface DashboardTaskItem {
  id: string;
  clubId: string;
  title: string;
  description: string;
  assigneeMemberId: string;
  assigneeUid: string;
  assigneeName: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  status: 'todo' | 'in_progress' | 'done';
}

export interface DashboardAttendanceItem {
  id: string;
  clubId?: string;
  sessionKey: string;
  sessionType: 'meeting' | 'event' | 'practice';
  sessionLabel: string;
  date: string;
  memberId: string;
  status: 'present' | 'absent';
}

export interface DashboardVolunteerSlot {
  id: string;
  clubId: string;
  eventId: string;
  eventName: string;
  date: string;
  roleTitle: string;
  shiftTime: string;
  capacity: number;
  signups: Array<{ uid: string; name: string; mobile: string }>;
}

export interface DashboardHonorItem {
  id: string;
  clubId: string;
  month: string;
  category: 'best_member' | 'best_player' | 'top_contributor';
  memberId: string;
  memberName: string;
  reason: string;
}

export interface DashboardNotificationItem {
  id: string;
  clubId: string;
  recipientUid: string;
  audience: 'all' | 'committee' | 'user';
  type: ClubNotificationType;
  title: string;
  body: string;
  linkTo: string;
  readByUids: string[];
  createdAt?: Timestamp | null;
}

export interface DashboardCampaignItem {
  id: string;
  clubId: string;
  title: string;
  targetAmount: number;
  deadline: string;
  status: 'active' | 'completed' | 'closed';
  fundId: string;
}

export interface RoleDashboardData {
  tasks: DashboardTaskItem[];
  myOpenTasks: DashboardTaskItem[];
  myDoneTasks: DashboardTaskItem[];
  allOpenTasks: DashboardTaskItem[];
  overdueTasks: DashboardTaskItem[];
  attendanceRecords: DashboardAttendanceItem[];
  clubAttendancePercent: number | null;
  myAttendancePercent: number | null;
  myAttendancePresent: number;
  myAttendanceTotal: number;
  volunteerSlots: DashboardVolunteerSlot[];
  myVolunteerSignupCount: number;
  honors: DashboardHonorItem[];
  myHonors: DashboardHonorItem[];
  notifications: DashboardNotificationItem[];
  unreadNotifCount: number;
  campaigns: DashboardCampaignItem[];
  loading: boolean;
}

/**
 * Bounded real-data hook for all role dashboards.
 * Queries only real Firestore collections respecting club isolation & audience rules.
 * Never fabricates fake percentages — returns null when no sessions/records exist.
 */
export function useRoleDashboardData(params: {
  activeClubId?: string | null;
  uid?: string | null;
  isCommittee: boolean;
  myMemberRecord?: MemberRecord | null;
  includeCampaigns?: boolean;
}): RoleDashboardData {
  const { activeClubId, uid, isCommittee, myMemberRecord, includeCampaigns = false } = params;
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const demoRichData = useDemoRichData();

  const [tasks, setTasks] = useState<DashboardTaskItem[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<DashboardAttendanceItem[]>([]);
  const [volunteerSlots, setVolunteerSlots] = useState<DashboardVolunteerSlot[]>([]);
  const [honors, setHonors] = useState<DashboardHonorItem[]>([]);
  const [allNotifs, setAllNotifs] = useState<DashboardNotificationItem[]>([]);
  const [committeeNotifs, setCommitteeNotifs] = useState<DashboardNotificationItem[]>([]);
  const [personalNotifs, setPersonalNotifs] = useState<DashboardNotificationItem[]>([]);
  const [campaigns, setCampaigns] = useState<DashboardCampaignItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return;
    }
    if (effectiveClubId === DEMO_CLUB_ID && demoRichData) {
      setTasks(demoRichData.tasks as DashboardTaskItem[]);
      setAttendanceRecords(demoRichData.attendanceRecords as DashboardAttendanceItem[]);
      setVolunteerSlots(demoRichData.volunteerSlots as DashboardVolunteerSlot[]);
      setHonors(demoRichData.monthlyHonors as DashboardHonorItem[]);
      setAllNotifs(demoRichData.notifications.filter((n) => n.audience === 'all'));
      setCommitteeNotifs(
        isCommittee ? demoRichData.notifications.filter((n) => n.audience === 'committee') : [],
      );
      setPersonalNotifs(
        demoRichData.notifications.filter((n) => n.audience === 'user' && n.recipientUid === uid),
      );
      setCampaigns(
        includeCampaigns ? (demoRichData.campaigns as DashboardCampaignItem[]) : [],
      );
      setLoading(false);
      return;
    }
    setLoading(true);
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 2) setLoading(false);
    };

    const unsubTasks = onSnapshot(
      query(
        collection(db, 'clubTasks'),
        where('clubId', '==', effectiveClubId),
        limit(120),
      ),
      (snap) => {
        setTasks(snap.docs.map((d) => d.data() as DashboardTaskItem));
        markSettled();
      },
      () => {
        setTasks([]);
        markSettled();
      },
    );

    const attQuery =
      effectiveClubId === OWNER_CLUB_ID
        ? query(collection(db, 'attendanceRecords'), limit(250))
        : query(
            collection(db, 'attendanceRecords'),
            where('clubId', '==', effectiveClubId),
            limit(250),
          );
    const unsubAtt = onSnapshot(
      attQuery,
      (snap) => {
        setAttendanceRecords(snap.docs.map((d) => d.data() as DashboardAttendanceItem));
        markSettled();
      },
      () => {
        setAttendanceRecords([]);
        markSettled();
      },
    );

    const unsubVol = onSnapshot(
      query(
        collection(db, 'volunteerSlots'),
        where('clubId', '==', effectiveClubId),
        limit(60),
      ),
      (snap) => {
        setVolunteerSlots(snap.docs.map((d) => d.data() as DashboardVolunteerSlot));
      },
      () => setVolunteerSlots([]),
    );

    const unsubHonors = onSnapshot(
      query(
        collection(db, 'clubMonthlyHonors'),
        where('clubId', '==', effectiveClubId),
        limit(40),
      ),
      (snap) => {
        setHonors(snap.docs.map((d) => d.data() as DashboardHonorItem));
      },
      () => setHonors([]),
    );

    const unsubNotifAll = onSnapshot(
      query(
        collection(db, 'clubNotifications'),
        where('clubId', '==', effectiveClubId),
        where('audience', '==', 'all'),
        limit(20),
      ),
      (snap) => {
        setAllNotifs(snap.docs.map((d) => d.data() as DashboardNotificationItem));
      },
      () => setAllNotifs([]),
    );

    const unsubNotifCommittee = isCommittee
      ? onSnapshot(
          query(
            collection(db, 'clubNotifications'),
            where('clubId', '==', effectiveClubId),
            where('audience', '==', 'committee'),
            limit(20),
          ),
          (snap) => {
            setCommitteeNotifs(snap.docs.map((d) => d.data() as DashboardNotificationItem));
          },
          () => setCommitteeNotifs([]),
        )
      : () => {
          setCommitteeNotifs([]);
        };

    const unsubNotifUser = onSnapshot(
      query(
        collection(db, 'clubNotifications'),
        where('clubId', '==', effectiveClubId),
        where('audience', '==', 'user'),
        where('recipientUid', '==', uid),
        limit(20),
      ),
      (snap) => {
        setPersonalNotifs(snap.docs.map((d) => d.data() as DashboardNotificationItem));
      },
      () => setPersonalNotifs([]),
    );

    const unsubCampaigns = includeCampaigns
      ? onSnapshot(
          query(
            collection(db, 'fundraisingCampaigns'),
            where('clubId', '==', effectiveClubId),
            limit(20),
          ),
          (snap) => {
            setCampaigns(snap.docs.map((d) => d.data() as DashboardCampaignItem));
          },
          () => setCampaigns([]),
        )
      : () => {
          setCampaigns([]);
        };

    return () => {
      unsubTasks();
      unsubAtt();
      unsubVol();
      unsubHonors();
      unsubNotifAll();
      unsubNotifCommittee();
      unsubNotifUser();
      unsubCampaigns();
    };
  }, [effectiveClubId, uid, isCommittee, includeCampaigns, demoRichData]);

  return useMemo(() => {
    const todayIso = getLocalTodayIso();
    const myMemberId = myMemberRecord?.id || '';

    const isMine = (t: DashboardTaskItem) =>
      (Boolean(uid) && t.assigneeUid === uid) ||
      (Boolean(myMemberId) && t.assigneeMemberId === myMemberId);

    const allOpenTasks = tasks
      .filter((t) => t.status !== 'done')
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    const overdueTasks = allOpenTasks.filter((t) => Boolean(t.dueDate) && t.dueDate < todayIso);
    const myOpenTasks = allOpenTasks.filter(isMine);
    const myDoneTasks = tasks.filter((t) => isMine(t) && t.status === 'done');

    const clubAttTotal = attendanceRecords.length;
    const clubAttPresent = attendanceRecords.filter((r) => r.status === 'present').length;
    const clubAttendancePercent =
      clubAttTotal > 0 ? Math.round((clubAttPresent / clubAttTotal) * 100) : null;

    const myAtt = myMemberId
      ? attendanceRecords.filter((r) => r.memberId === myMemberId)
      : [];
    const myAttendanceTotal = myAtt.length;
    const myAttendancePresent = myAtt.filter((r) => r.status === 'present').length;
    const myAttendancePercent =
      myAttendanceTotal > 0 ? Math.round((myAttendancePresent / myAttendanceTotal) * 100) : null;

    const myVolunteerSignupCount = uid
      ? volunteerSlots.reduce(
          (acc, slot) => acc + (slot.signups?.some((s) => s.uid === uid) ? 1 : 0),
          0,
        )
      : 0;

    const myHonors = myMemberId
      ? honors.filter((h) => h.memberId === myMemberId)
      : [];

    // Merge & deduplicate audience-aligned notifications, newest first
    const notifMap = new Map<string, DashboardNotificationItem>();
    for (const n of [...personalNotifs, ...committeeNotifs, ...allNotifs]) {
      if (n && n.id) notifMap.set(n.id, n);
    }
    const notifications = Array.from(notifMap.values()).sort((a, b) => {
      const am = a.createdAt?.toMillis?.() ?? 0;
      const bm = b.createdAt?.toMillis?.() ?? 0;
      return bm - am;
    });
    const unreadNotifCount = uid
      ? notifications.filter((n) => !(n.readByUids || []).includes(uid)).length
      : 0;

    return {
      tasks,
      myOpenTasks,
      myDoneTasks,
      allOpenTasks,
      overdueTasks,
      attendanceRecords,
      clubAttendancePercent,
      myAttendancePercent,
      myAttendancePresent,
      myAttendanceTotal,
      volunteerSlots,
      myVolunteerSignupCount,
      honors,
      myHonors,
      notifications,
      unreadNotifCount,
      campaigns,
      loading,
    };
  }, [
    tasks,
    attendanceRecords,
    volunteerSlots,
    honors,
    allNotifs,
    committeeNotifs,
    personalNotifs,
    campaigns,
    uid,
    myMemberRecord?.id,
    loading,
  ]);
}
