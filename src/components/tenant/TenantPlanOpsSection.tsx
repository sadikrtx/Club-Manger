import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  CheckSquare,
  ClipboardCheck,
  Plus,
} from 'lucide-react';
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
import { CHART_COLORS, DonutChart, GroupedBarChart, type GroupedDatum } from '../Charts';
import { db } from '../../lib/firebase';
import { getCurrentMonth, shiftMonth } from '../../lib/finance';
import { formatMonthShortBn, getLocalTodayIso, toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { isCoreCommitteeRole } from '../../lib/rolePermissions';
import { ClubRole } from '../../types/club';
import type { TenantEntry, TenantMember, TenantNotice } from '../../types/platform';
import type {
  TenantEvent,
  TenantMeeting,
  TenantSectionSharedProps,
  TenantSportMatch,
  TenantTab,
} from './tenantTypes';

interface ClubTask {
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

interface ClubNotification {
  id: string;
  clubId: string;
  recipientUid: string;
  audience: 'all' | 'committee' | 'user';
  type: 'approval' | 'task' | 'mention' | 'volunteer' | 'reminder' | 'notice';
  title: string;
  body: string;
  linkTo: string;
  readByUids: string[];
  createdByName: string;
}

interface AttendanceRec {
  id: string;
  clubId: string;
  date: string;
  memberId: string;
  memberName: string;
  memberNumber: string;
  status: 'present' | 'absent';
  note: string;
}

interface Props extends TenantSectionSharedProps {
  mode: 'calendar' | 'tasks' | 'notifications' | 'attendance' | 'insights';
  entries: TenantEntry[];
  notices: TenantNotice[];
  meetings: TenantMeeting[];
  events: TenantEvent[];
  matches: TenantSportMatch[];
  myMember: TenantMember | null;
  pendingApprovalsCount: number;
  onSelectTab: (tab: TenantTab) => void;
}

export function TenantPlanOpsSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  members,
  entries,
  notices,
  meetings,
  events,
  matches,
  myMember,
  pendingApprovalsCount,
  onSelectTab,
  showNotice,
}: Props) {
  const canManageTasks =
    userRole === ClubRole.PRESIDENT || userRole === ClubRole.GENERAL_SECRETARY;
  const isCommittee = isCoreCommitteeRole(userRole) || userRole === ClubRole.VICE_PRESIDENT;
  const canMarkAttendance = isCoreCommitteeRole(userRole);

  const [tasks, setTasks] = useState<ClubTask[]>([]);
  const [notifs, setNotifs] = useState<ClubNotification[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRec[]>([]);

  // Calendar filter
  const [calFilter, setCalFilter] = useState<'all' | 'meeting' | 'event' | 'match' | 'task'>('all');

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDue, setTaskDue] = useState(getTodayIso());
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [taskBusy, setTaskBusy] = useState(false);

  // Notification broadcast form
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifAudience, setNotifAudience] = useState<'all' | 'committee'>('all');
  const [notifBusy, setNotifBusy] = useState(false);

  // Attendance date + draft
  const [attDate, setAttDate] = useState(getLocalTodayIso());
  const [attBusy, setAttBusy] = useState(false);

  useEffect(() => {
    if (!club.id) return;
    if (mode === 'tasks' || mode === 'calendar' || mode === 'insights') {
      const uT = onSnapshot(
        query(collection(db, 'clubTasks'), where('clubId', '==', club.id), limit(100)),
        (s) => setTasks(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubTask, 'id'>) }))),
        () => setTasks([]),
      );
      if (mode !== 'insights') return () => uT();
      const uA = onSnapshot(
        query(collection(db, 'attendanceRecords'), where('clubId', '==', club.id), limit(250)),
        (s) => setAttendance(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRec, 'id'>) }))),
        () => setAttendance([]),
      );
      return () => {
        uT();
        uA();
      };
    }
    if (mode === 'notifications') {
      return onSnapshot(
        query(collection(db, 'clubNotifications'), where('clubId', '==', club.id), limit(80)),
        (s) => setNotifs(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubNotification, 'id'>) }))),
        () => setNotifs([]),
      );
    }
    if (mode === 'attendance') {
      return onSnapshot(
        query(collection(db, 'attendanceRecords'), where('clubId', '==', club.id), limit(300)),
        (s) => setAttendance(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRec, 'id'>) }))),
        () => setAttendance([]),
      );
    }
    return undefined;
  }, [club.id, mode]);

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageTasks || isReadOnly || !taskTitle.trim()) return;
    setTaskBusy(true);
    try {
      const assignee = members.find((m) => m.id === taskAssigneeId);
      const ref = doc(collection(db, 'clubTasks'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: taskTitle.trim().slice(0, 160),
        description: '',
        assigneeMemberId: assignee?.id || '',
        assigneeUid: assignee?.uid || '',
        assigneeName: assignee?.name || 'কমিটি',
        dueDate: taskDue || '',
        priority: taskPriority,
        status: 'todo',
        reminderSentAt: null,
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTaskTitle('');
      showNotice('success', 'নতুন কাজ বণ্টন করা হয়েছে।');
    } catch {
      showNotice('error', 'কাজ সংরক্ষণ করা যায়নি।');
    } finally {
      setTaskBusy(false);
    }
  };

  const handleToggleTask = async (t: ClubTask) => {
    if (isReadOnly) return;
    const canToggle = canManageTasks || t.assigneeUid === uid;
    if (!canToggle) return;
    const nextStatus: ClubTask['status'] = t.status === 'done' ? 'todo' : 'done';
    try {
      await updateDoc(doc(db, 'clubTasks', t.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showNotice('success', nextStatus === 'done' ? 'কাজ সম্পন্ন হয়েছে।' : 'কাজ চলমান তালিকায় ফিরেছে।');
    } catch {
      showNotice('error', 'কাজের অবস্থা আপডেট করা যায়নি।');
    }
  };

  const handleSendNotif = async (e: FormEvent) => {
    e.preventDefault();
    if (!canMarkAttendance || isReadOnly || !notifTitle.trim()) return;
    setNotifBusy(true);
    try {
      const ref = doc(collection(db, 'clubNotifications'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        recipientUid: '',
        audience: notifAudience,
        type: 'notice',
        title: notifTitle.trim().slice(0, 160),
        body: notifBody.trim().slice(0, 500),
        linkTo: '',
        readByUids: [uid],
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
      });
      setNotifTitle('');
      setNotifBody('');
      showNotice('success', 'ক্লাব নোটিফিকেশন পাঠানো হয়েছে।');
    } catch {
      showNotice('error', 'নোটিফিকেশন পাঠানো যায়নি।');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleMarkNotifRead = async (n: ClubNotification) => {
    if (n.readByUids?.includes(uid)) return;
    try {
      await updateDoc(doc(db, 'clubNotifications', n.id), {
        readByUids: [...(n.readByUids || []), uid],
      });
    } catch {
      // non-blocking
    }
  };

  const handleMarkMemberAttendance = async (member: TenantMember, status: 'present' | 'absent') => {
    if (!canMarkAttendance || isReadOnly) return;
    setAttBusy(true);
    try {
      const recId = `${club.id}_${attDate}_${member.id}`.replace(/[^a-zA-Z0-9_.-]/g, '_');
      await setDoc(
        doc(db, 'attendanceRecords', recId),
        {
          id: recId,
          clubId: club.id,
          date: attDate,
          memberId: member.id,
          memberName: member.name.slice(0, 120),
          memberNumber: (member.memberNumber || '').slice(0, 30),
          status,
          note: '',
          markedByUid: uid,
          markedByName: userName.slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      showNotice('success', `${member.name}: ${status === 'present' ? 'উপস্থিত' : 'অনুপস্থিত'}।`);
    } catch {
      showNotice('error', 'হাজিরা সংরক্ষণ করা যায়নি।');
    } finally {
      setAttBusy(false);
    }
  };

  const handleMarkAllPresent = async () => {
    if (!canMarkAttendance || isReadOnly) return;
    const active = members.filter((m) => m.status === 'active');
    if (active.length === 0) return;
    setAttBusy(true);
    try {
      const batch = writeBatch(db);
      for (const m of active.slice(0, 100)) {
        const recId = `${club.id}_${attDate}_${m.id}`.replace(/[^a-zA-Z0-9_.-]/g, '_');
        batch.set(
          doc(db, 'attendanceRecords', recId),
          {
            id: recId,
            clubId: club.id,
            date: attDate,
            memberId: m.id,
            memberName: m.name.slice(0, 120),
            memberNumber: (m.memberNumber || '').slice(0, 30),
            status: 'present',
            note: '',
            markedByUid: uid,
            markedByName: userName.slice(0, 100),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
      await batch.commit();
      showNotice('success', `${toBanglaDigits(active.length)} জন সদস্যকে উপস্থিত করা হয়েছে।`);
    } catch {
      showNotice('error', 'হাজিরা সংরক্ষণ করা যায়নি।');
    } finally {
      setAttBusy(false);
    }
  };

  const calendarItems = useMemo(() => {
    const rows: Array<{
      id: string;
      kind: 'meeting' | 'event' | 'match' | 'task';
      kindLabel: string;
      title: string;
      date: string;
      meta: string;
      tab: TenantTab;
    }> = [];
    for (const mt of meetings) {
      if (mt.status === 'cancelled') continue;
      rows.push({
        id: `mt_${mt.id}`,
        kind: 'meeting',
        kindLabel: 'সভা',
        title: mt.title,
        date: mt.date || '',
        meta: `${mt.time || ''} ${mt.place ? `· ${mt.place}` : ''}`.trim(),
        tab: 'meetings',
      });
    }
    for (const ev of events) {
      if (ev.status === 'cancelled') continue;
      rows.push({
        id: `ev_${ev.id}`,
        kind: 'event',
        kindLabel: 'অনুষ্ঠান',
        title: ev.title,
        date: ev.date || '',
        meta: ev.venue || '',
        tab: 'events',
      });
    }
    for (const sm of matches) {
      if (sm.status === 'cancelled') continue;
      rows.push({
        id: `sm_${sm.id}`,
        kind: 'match',
        kindLabel: 'খেলা',
        title: sm.title || `${sm.teamA} বনাম ${sm.teamB}`,
        date: sm.date || '',
        meta: sm.venue || sm.sportType || '',
        tab: 'sports',
      });
    }
    for (const t of tasks) {
      if (!t.dueDate || t.status === 'done') continue;
      rows.push({
        id: `tk_${t.id}`,
        kind: 'task',
        kindLabel: 'কাজ',
        title: t.title,
        date: t.dueDate,
        meta: `দায়িত্ব: ${t.assigneeName}`,
        tab: 'tasks',
      });
    }
    return rows
      .filter((r) => calFilter === 'all' || r.kind === calFilter)
      .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  }, [meetings, events, matches, tasks, calFilter]);

  const insightsData = useMemo(() => {
    const cur = getCurrentMonth();
    const months = Array.from({ length: 6 }, (_, i) => shiftMonth(cur, i - 5));
    const bucket = new Map<string, { income: number; expense: number }>();
    for (const m of months) bucket.set(m, { income: 0, expense: 0 });
    for (const en of entries) {
      if (!en.date) continue;
      const m = en.date.slice(0, 7);
      const b = bucket.get(m);
      if (!b) continue;
      if (en.type === 'income') b.income += Number(en.amount || 0);
      if (en.type === 'expense') b.expense += Number(en.amount || 0);
    }
    const bar: GroupedDatum[] = months.map((m) => {
      const idx = Math.max(0, Math.min(11, Number(m.split('-')[1] || 1) - 1));
      const v = bucket.get(m) || { income: 0, expense: 0 };
      return {
        key: m,
        label: formatMonthShortBn(idx),
        shortLabel: formatMonthShortBn(idx),
        values: { income: v.income, expense: v.expense },
      };
    });

    const activeM = members.filter((m) => m.status === 'active').length;
    const inactiveM = Math.max(0, members.length - activeM);
    const presentCnt = attendance.filter((a) => a.status === 'present').length;
    const attPct = attendance.length > 0 ? Math.round((presentCnt / attendance.length) * 100) : 0;
    const doneTasks = tasks.filter((t) => t.status === 'done').length;

    return {
      bar,
      activeM,
      inactiveM,
      attPct,
      doneTasks,
      totalTasks: tasks.length,
    };
  }, [entries, members, attendance, tasks]);

  if (mode === 'calendar') {
    return (
      <div className="space-y-4">
        <section className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <CalendarDays className="h-5 w-5 text-[#059669]" />
              <span>ক্লাব ক্যালেন্ডার ও সময়সূচি</span>
            </h2>
            <p className="text-xs text-[#47635A]">সকল সভা, অনুষ্ঠান, খেলা ও কাজের সমন্বিত সূচি</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'সব'],
                ['meeting', 'সভা'],
                ['event', 'অনুষ্ঠান'],
                ['match', 'খেলা'],
                ['task', 'কাজ'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCalFilter(k)}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-bold whitespace-nowrap ${
                  calFilter === k
                    ? 'bg-[#059669] text-white'
                    : 'border border-[#065F46]/15 bg-white text-[#47635A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-2.5">
          {calendarItems.length === 0 ? (
            <div className="glass-surface rounded-[22px] p-8 text-center">
              <CalendarDays className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো আসন্ন বা নির্ধারিত সময়সূচি নেই</p>
            </div>
          ) : (
            calendarItems.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => onSelectTab(row.tab)}
                className="list-card flex w-full flex-wrap items-center justify-between gap-2 rounded-[18px] p-4 text-left transition hover:border-[#059669]/40"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#059669]">
                    {row.kindLabel} · <span className="tabular-nums">{row.date || 'তারিখ নেই'}</span>
                  </p>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#10231C]">{row.title}</p>
                  {row.meta && <p className="text-xs text-[#47635A]">{row.meta}</p>}
                </div>
                <span className="shrink-0 text-xs font-bold text-[#065F46]">দেখুন →</span>
              </button>
            ))
          )}
        </section>
      </div>
    );
  }

  if (mode === 'tasks') {
    return (
      <div className="space-y-4">
        {canManageTasks && !isReadOnly && (
          <form onSubmit={handleAddTask} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <CheckSquare className="h-5 w-5 text-[#059669]" />
              <span>নতুন কাজ ও দায়িত্ব বণ্টন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="কাজের শিরোনাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm lg:col-span-2"
              />
              <select
                value={taskAssigneeId}
                onChange={(e) => setTaskAssigneeId(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="">দায়িত্বপ্রাপ্ত নির্বাচন</option>
                {members.filter((m) => m.status === 'active').map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-2 text-xs"
                />
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as ClubTask['priority'])}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-2 text-xs"
                >
                  <option value="high">জরুরি</option>
                  <option value="medium">সাধারণ</option>
                  <option value="low">কম</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={taskBusy || !taskTitle.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{taskBusy ? 'সংরক্ষণ হচ্ছে…' : 'কাজ বণ্টন করুন'}</span>
            </button>
          </form>
        )}

        <section className="space-y-2.5">
          {tasks.length === 0 ? (
            <div className="glass-surface rounded-[22px] p-8 text-center">
              <CheckSquare className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো কাজ এখনো বণ্টন করা হয়নি</p>
            </div>
          ) : (
            tasks.map((t) => {
              const canToggle = !isReadOnly && (canManageTasks || t.assigneeUid === uid);
              return (
                <article key={t.id} className="list-card flex flex-wrap items-center justify-between gap-2 rounded-[18px] p-4">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold text-[#10231C] ${t.status === 'done' ? 'line-through opacity-60' : ''}`}>
                      {t.title}
                    </p>
                    <p className="text-xs text-[#47635A]">
                      দায়িত্ব: {t.assigneeName} · {t.priority === 'high' ? 'জরুরি' : t.priority === 'low' ? 'সহজ' : 'সাধারণ'}
                      {t.dueDate ? ` · শেষ: ${t.dueDate}` : ''}
                    </p>
                  </div>
                  {canToggle ? (
                    <button
                      type="button"
                      onClick={() => void handleToggleTask(t)}
                      className={`min-h-[40px] rounded-xl px-3.5 text-xs font-bold whitespace-nowrap ${
                        t.status === 'done'
                          ? 'bg-emerald-100 text-[#065F46]'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {t.status === 'done' ? 'সম্পন্ন ✓' : 'সম্পন্ন চিহ্ন দিন'}
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-[#065F46]">
                      {t.status === 'done' ? 'সম্পন্ন' : 'চলমান'}
                    </span>
                  )}
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  if (mode === 'notifications') {
    const visible = notifs.filter(
      (n) =>
        n.audience === 'all' ||
        (n.audience === 'committee' && isCommittee) ||
        (n.audience === 'user' && n.recipientUid === uid),
    );
    return (
      <div className="space-y-4">
        {canMarkAttendance && !isReadOnly && (
          <form onSubmit={handleSendNotif} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <Bell className="h-5 w-5 text-[#059669]" />
              <span>তাৎক্ষণিক নোটিফিকেশন পাঠান</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="শিরোনাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
              />
              <select
                value={notifAudience}
                onChange={(e) => setNotifAudience(e.target.value as 'all' | 'committee')}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="all">সকল সদস্য</option>
                <option value="committee">শুধু কমিটি</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={notifBody}
              onChange={(e) => setNotifBody(e.target.value)}
              placeholder="সংক্ষিপ্ত বার্তা…"
              className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
            />
            <button
              type="submit"
              disabled={notifBusy || !notifTitle.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Bell className="h-4 w-4" />
              <span>বার্তা পাঠান</span>
            </button>
          </form>
        )}

        <section className="space-y-2.5">
          {pendingApprovalsCount > 0 && userRole === ClubRole.PRESIDENT && (
            <button
              type="button"
              onClick={() => onSelectTab('applications')}
              className="flex w-full items-center justify-between rounded-[18px] border border-amber-300 bg-amber-50 p-4 text-left text-xs font-bold text-amber-950"
            >
              <span>{toBanglaDigits(pendingApprovalsCount)}টি সদস্য যোগদানের আবেদন অনুমোদনের অপেক্ষায় আছে</span>
              <span>পর্যালোচনা করুন →</span>
            </button>
          )}
          {visible.length === 0 && notices.length === 0 ? (
            <div className="glass-surface rounded-[22px] p-8 text-center">
              <Bell className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো নতুন নোটিফিকেশন নেই</p>
            </div>
          ) : (
            visible.map((n) => {
              const isRead = (n.readByUids || []).includes(uid);
              return (
                <article
                  key={n.id}
                  onClick={() => void handleMarkNotifRead(n)}
                  className={`list-card cursor-pointer space-y-1 rounded-[18px] p-4 ${
                    isRead ? 'opacity-80' : 'border-emerald-300 bg-emerald-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#10231C]">{n.title}</p>
                    <span className="text-[11px] font-semibold text-[#065F46]">
                      {isRead ? 'পঠিত' : 'নতুন'}
                    </span>
                  </div>
                  {n.body && <p className="text-xs text-[#47635A]">{n.body}</p>}
                  <p className="text-[11px] text-[#47635A]/80">প্রেরক: {n.createdByName}</p>
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  if (mode === 'attendance') {
    const activeMembers = members.filter((m) => m.status === 'active');
    const dayRecords = attendance.filter((a) => a.date === attDate);
    const byMember = new Map(dayRecords.map((a) => [a.memberId, a]));

    const myRecords = myMember
      ? attendance.filter((a) => a.memberId === myMember.id)
      : [];
    const myPresent = myRecords.filter((a) => a.status === 'present').length;

    return (
      <div className="space-y-4">
        <section className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <ClipboardCheck className="h-5 w-5 text-[#059669]" />
              <span>ক্লাব উপস্থিতি ও হাজিরা খাতা</span>
            </h2>
            <p className="text-xs text-[#47635A]">
              {canMarkAttendance
                ? 'তারিখ নির্বাচন করে সদস্যদের উপস্থিতি লিপিবদ্ধ করুন'
                : `আপনার মোট উপস্থিতি: ${toBanglaDigits(myPresent)} / ${toBanglaDigits(myRecords.length)} দিন`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={attDate}
              onChange={(e) => setAttDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            {canMarkAttendance && !isReadOnly && (
              <button
                type="button"
                disabled={attBusy || activeMembers.length === 0}
                onClick={() => void handleMarkAllPresent()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                <CheckCheck className="h-4 w-4" />
                <span>সবাই উপস্থিত</span>
              </button>
            )}
          </div>
        </section>

        {canMarkAttendance ? (
          <section className="space-y-2">
            {activeMembers.length === 0 ? (
              <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
                হাজিরার জন্য এখনো কোনো সক্রিয় সদস্য নেই।
              </div>
            ) : (
              activeMembers.map((m) => {
                const rec = byMember.get(m.id);
                return (
                  <div
                    key={m.id}
                    className="list-card flex flex-wrap items-center justify-between gap-2 rounded-[18px] p-3.5 text-xs"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#10231C]">{m.name}</p>
                      <p className="text-[#47635A] tabular-nums">{m.memberNumber}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={attBusy || isReadOnly}
                        onClick={() => void handleMarkMemberAttendance(m, 'present')}
                        className={`min-h-[40px] rounded-xl px-3.5 font-bold ${
                          rec?.status === 'present'
                            ? 'bg-[#059669] text-white'
                            : 'border border-[#065F46]/15 bg-white text-[#065F46]'
                        }`}
                      >
                        <Check className="mr-1 inline h-3.5 w-3.5" />
                        উপস্থিত
                      </button>
                      <button
                        type="button"
                        disabled={attBusy || isReadOnly}
                        onClick={() => void handleMarkMemberAttendance(m, 'absent')}
                        className={`min-h-[40px] rounded-xl px-3.5 font-bold ${
                          rec?.status === 'absent'
                            ? 'bg-rose-600 text-white'
                            : 'border border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        অনুপস্থিত
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        ) : (
          <section className="space-y-2">
            {myRecords.length === 0 ? (
              <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
                আপনার হাজিরা রেকর্ড এখনো যুক্ত হয়নি।
              </div>
            ) : (
              myRecords.map((r) => (
                <div key={r.id} className="list-card flex items-center justify-between rounded-[16px] p-3.5 text-xs">
                  <span className="font-bold tabular-nums text-[#10231C]">{r.date}</span>
                  <span className={`font-bold ${r.status === 'present' ? 'text-[#059669]' : 'text-rose-700'}`}>
                    {r.status === 'present' ? 'উপস্থিত' : 'অনুপস্থিত'}
                  </span>
                </div>
              ))
            )}
          </section>
        )}
      </div>
    );
  }

  // INSIGHTS & ANALYTICS TAB
  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="list-card rounded-[20px] p-4">
          <p className="text-xs font-semibold text-[#47635A]">সক্রিয় সদস্য</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
            {toBanglaDigits(insightsData.activeM)} জন
          </p>
        </article>
        <article className="list-card rounded-[20px] p-4">
          <p className="text-xs font-semibold text-[#47635A]">গড় হাজিরা হার</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
            {toBanglaDigits(insightsData.attPct)}%
          </p>
        </article>
        <article className="list-card rounded-[20px] p-4">
          <p className="text-xs font-semibold text-[#47635A]">সম্পন্ন কাজ</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
            {toBanglaDigits(insightsData.doneTasks)} / {toBanglaDigits(insightsData.totalTasks)}
          </p>
        </article>
        <article className="list-card rounded-[20px] p-4">
          <p className="text-xs font-semibold text-[#47635A]">মোট কার্যক্রম</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#10231C]">
            {toBanglaDigits(events.length + matches.length + meetings.length)}
          </p>
        </article>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="glass-surface rounded-[22px] p-5 lg:col-span-7">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#10231C]">
            <BarChart3 className="h-4 w-4 text-[#059669]" />
            <span>গত ৬ মাসের আর্থিক প্রবণতা</span>
          </h3>
          <GroupedBarChart
            data={insightsData.bar}
            series={[
              { key: 'income', label: 'আয়', color: CHART_COLORS.income, gradientTo: '#34D399' },
              { key: 'expense', label: 'ব্যয়', color: CHART_COLORS.expense, gradientTo: '#FB7185' },
            ]}
            valueFormat="money"
            height={190}
            emptyMessage="এখনো লেনদেনের তথ্য নেই"
          />
        </section>

        <section className="glass-surface flex flex-col items-center justify-center rounded-[22px] p-5 lg:col-span-5">
          <h3 className="mb-3 w-full text-left text-sm font-bold text-[#10231C]">সদস্য অবস্থা বিভাজন</h3>
          <DonutChart
            segments={[
              { key: 'active', label: 'সক্রিয়', value: insightsData.activeM, color: CHART_COLORS.income },
              { key: 'inactive', label: 'নিষ্ক্রিয়', value: insightsData.inactiveM, color: CHART_COLORS.neutral },
            ]}
            centerValue={toBanglaDigits(members.length)}
            centerLabel="মোট সদস্য"
            valueFormat="count"
            size={160}
            emptyMessage="কোনো সদস্য নেই"
          />
        </section>
      </div>
    </div>
  );
}
