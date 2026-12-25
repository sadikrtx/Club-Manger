import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  FileText,
  Megaphone,
  UserPlus,
} from 'lucide-react';
import {
  DashboardCard,
  DashboardKpiTile,
  DashboardProfileHeader,
  QuickActionStrip,
  RoleNotificationsCard,
  TodayWorkCard,
  formatPctOrDash,
  type TodayActionItem,
} from '../../components/RoleDashboardWidgets';
import { useCardApplication } from '../../context/CardApplicationContext';
import { useEvents } from '../../context/EventsContext';
import { useNoticeMeeting } from '../../context/NoticeMeetingContext';
import { usePlatform } from '../../context/PlatformContext';
import { useRoleDashboardData } from '../../hooks/useRoleDashboardData';
import { formatDateBnEn } from '../../lib/finance';
import { getLocalTodayIso, toBanglaDigits } from '../../lib/format';
import { isManagerRole } from '../../lib/rolePermissions';
import type { ClubProfile, ClubRole, UserProfile } from '../../types/club';
import { MeetingStatus } from '../../types/noticeMeeting';

export function GeneralSecretaryDashboard({
  profile,
  clubProfile,
  effectiveRole,
}: {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
  effectiveRole: ClubRole;
}) {
  const canManageApps = isManagerRole(effectiveRole);
  const { activeClubId } = usePlatform();
  const {
    activeNotices,
    unreadNoticeCount,
    meetings,
    decisions,
    pendingDecisions,
  } = useNoticeMeeting();
  const { events } = useEvents();
  const { applications, pendingApplicationsCount, myMemberRecord } = useCardApplication();

  const live = useRoleDashboardData({
    activeClubId,
    uid: profile.uid,
    isCommittee: true,
    myMemberRecord,
  });

  const todayIso = getLocalTodayIso();
  const next7Iso = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 7);
    return getLocalTodayIso(dt);
  }, []);

  const upcomingMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.status !== MeetingStatus.CANCELLED && m.date >= todayIso)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [meetings, todayIso],
  );

  // 7-day calendar snapshot
  const calendarWeek = useMemo(() => {
    const items: Array<{ id: string; date: string; title: string; kind: string; to: string }> = [];
    for (const m of upcomingMeetings) {
      if (m.date <= next7Iso) {
        items.push({ id: `m-${m.id}`, date: m.date, title: m.title, kind: 'সভা', to: `/meetings/${m.id}` });
      }
    }
    for (const ev of events) {
      if (ev.status !== 'cancelled' && ev.date >= todayIso && ev.date <= next7Iso) {
        items.push({ id: `e-${ev.id}`, date: ev.date, title: ev.name, kind: 'অনুষ্ঠান', to: `/events/${ev.id}` });
      }
    }
    for (const t of live.allOpenTasks) {
      if (t.dueDate && t.dueDate >= todayIso && t.dueDate <= next7Iso) {
        items.push({ id: `t-${t.id}`, date: t.dueDate, title: t.title, kind: 'কাজ', to: '/tasks' });
      }
    }
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  }, [upcomingMeetings, events, live.allOpenTasks, todayIso, next7Iso]);

  const decisionCompletionPct = useMemo(() => {
    if (decisions.length === 0) return null;
    const done = decisions.length - pendingDecisions.length;
    return Math.round((done / decisions.length) * 100);
  }, [decisions.length, pendingDecisions.length]);

  const taskCompletionPct = useMemo(() => {
    if (live.tasks.length === 0) return null;
    const done = live.tasks.length - live.allOpenTasks.length;
    return Math.round((done / live.tasks.length) * 100);
  }, [live.tasks.length, live.allOpenTasks.length]);

  const workItems = useMemo<TodayActionItem[]>(() => {
    const list: TodayActionItem[] = [];
    if (canManageApps && pendingApplicationsCount > 0) {
      list.push({
        id: 'pending-apps',
        title: 'সদস্য আবেদন যাচাই',
        subtitle: 'নতুন সদস্যদের আবেদন পর্যালোচনা করুন',
        to: '/applications',
        icon: UserPlus,
        tone: 'amber',
        count: pendingApplicationsCount,
      });
    }
    if (live.overdueTasks.length > 0) {
      list.push({
        id: 'overdue-tasks',
        title: 'মেয়াদোত্তীর্ণ কাজ',
        subtitle: 'দায়িত্বপ্রাপ্তদের রিমাইন্ডার দিন',
        to: '/tasks',
        icon: AlertTriangle,
        tone: 'rose',
        count: live.overdueTasks.length,
      });
    }
    if (pendingDecisions.length > 0) {
      list.push({
        id: 'decisions',
        title: 'বাকি সিদ্ধান্ত ট্র্যাকার',
        subtitle: 'সভার সিদ্ধান্ত বাস্তবায়ন হালনাগাদ করুন',
        to: '/notices/decisions',
        icon: ClipboardList,
        tone: 'amber',
        count: pendingDecisions.length,
      });
    }
    for (const t of live.myOpenTasks.slice(0, 3)) {
      list.push({
        id: `task-${t.id}`,
        title: t.title,
        subtitle: t.dueDate ? `শেষ তারিখ: ${formatDateBnEn(t.dueDate)}` : 'আমার দায়িত্ব',
        to: '/tasks',
        icon: CheckSquare,
        tone: t.dueDate && t.dueDate < todayIso ? 'rose' : 'emerald',
      });
    }
    return list;
  }, [
    canManageApps,
    pendingApplicationsCount,
    live.overdueTasks.length,
    live.myOpenTasks,
    pendingDecisions.length,
    todayIso,
  ]);

  const pendingAppsPreview = useMemo(
    () => applications.filter((a) => a.status === 'pending').slice(0, 4),
    [applications],
  );

  return (
    <div className="space-y-5">
      <DashboardProfileHeader
        profile={profile}
        clubProfile={clubProfile}
        myMemberRecord={myMemberRecord}
        ringPercent={decisionCompletionPct ?? taskCompletionPct}
        ringLabel="বাস্তবায়ন হার"
        ringCaption={
          decisions.length > 0
            ? `${toBanglaDigits(decisions.length - pendingDecisions.length)}/${toBanglaDigits(decisions.length)} সিদ্ধান্ত সম্পন্ন`
            : 'সভার সিদ্ধান্ত যোগ হয়নি'
        }
        bars={[
          {
            key: 'decisions',
            label: 'সিদ্ধান্ত বাস্তবায়ন',
            valueLabel: formatPctOrDash(decisionCompletionPct),
            percent: decisionCompletionPct,
          },
          {
            key: 'tasks',
            label: 'কাজ সমাপ্তির হার',
            valueLabel: formatPctOrDash(taskCompletionPct),
            percent: taskCompletionPct,
            color: '#0D9488',
          },
          {
            key: 'attendance',
            label: 'সদস্য উপস্থিতি',
            valueLabel: formatPctOrDash(live.clubAttendancePercent),
            percent: live.clubAttendancePercent,
            color: '#065F46',
          },
        ]}
      />

      <QuickActionStrip
        actions={[
          { label: 'নতুন নোটিশ', to: '/notices?add=1', icon: Megaphone, primary: true },
          { label: 'সভা নির্ধারণ', to: '/notices?tab=meetings', icon: CalendarClock },
          { label: 'কাজ বণ্টন', to: '/tasks', icon: CheckSquare },
          ...(canManageApps
            ? [{ label: 'সদস্য আবেদন', to: '/applications', icon: UserPlus }]
            : [{ label: 'নথি ও আর্কাইভ', to: '/vault', icon: FileText }]),
        ]}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardKpiTile
          label="আসন্ন সভা"
          value={toBanglaDigits(upcomingMeetings.length)}
          sublabel={
            upcomingMeetings[0]
              ? `পরবর্তী: ${formatDateBnEn(upcomingMeetings[0].date)}`
              : 'নির্ধারিত সভা নেই'
          }
          to="/notices?tab=meetings"
          icon={CalendarClock}
        />
        <DashboardKpiTile
          label="সক্রিয় নোটিশ"
          value={toBanglaDigits(activeNotices.length)}
          sublabel={unreadNoticeCount > 0 ? `${toBanglaDigits(unreadNoticeCount)}টি অপঠিত` : 'সব পঠিত'}
          to="/notices"
          icon={Megaphone}
        />
        <DashboardKpiTile
          label="বাকি সিদ্ধান্ত"
          value={toBanglaDigits(pendingDecisions.length)}
          sublabel={`মোট ${toBanglaDigits(decisions.length)}টি সিদ্ধান্ত`}
          to="/notices/decisions"
          tone={pendingDecisions.length > 0 ? 'amber' : 'default'}
          icon={ClipboardList}
        />
        <DashboardKpiTile
          label="চলমান / বিলম্বিত কাজ"
          value={toBanglaDigits(live.allOpenTasks.length)}
          sublabel={
            live.overdueTasks.length > 0
              ? `${toBanglaDigits(live.overdueTasks.length)}টি মেয়াদোত্তীর্ণ`
              : 'সব সময়মতো চলছে'
          }
          to="/tasks"
          tone={live.overdueTasks.length > 0 ? 'rose' : 'emerald'}
          icon={CheckSquare}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <DashboardCard title="সিদ্ধান্ত ট্র্যাকার" actionLabel="সব সিদ্ধান্ত" actionTo="/notices/decisions">
            {pendingDecisions.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                কোনো অসমাপ্ত সিদ্ধান্ত নেই। সভার কার্যবিবরণী থেকে নতুন সিদ্ধান্ত যোগ করুন।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {pendingDecisions.slice(0, 5).map((d) => {
                  const overdue = Boolean(d.deadline) && d.deadline < todayIso;
                  return (
                    <Link
                      key={d.id}
                      to={`/meetings/${d.meetingId}`}
                      className="flex min-h-[54px] items-center justify-between gap-3 py-2.5 hover:opacity-85"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                          {d.text}
                        </p>
                        <p className="mt-0.5 text-xs text-[#47635A] dark:text-emerald-100/70">
                          {d.responsibleMemberName || 'কমিটি'}
                          {d.deadline && (
                            <span className={overdue ? ' font-semibold text-rose-700' : ''}>
                              {' '}· শেষ: {formatDateBnEn(d.deadline)}
                            </span>
                          )}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            )}
          </DashboardCard>

          <DashboardCard title="আগামী ৭ দিনের ক্যালেন্ডার" actionLabel="পূর্ণ ক্যালেন্ডার" actionTo="/calendar">
            {calendarWeek.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                আগামী ৭ দিনে কোনো সভা, অনুষ্ঠান বা কাজের তারিখ নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {calendarWeek.map((item) => (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="flex min-h-[48px] items-center justify-between gap-3 py-2 hover:opacity-85"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <CalendarDays className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#10231C] dark:text-white">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#47635A] dark:text-emerald-100/70">
                          {item.kind} · {item.date === todayIso ? 'আজ' : formatDateBnEn(item.date)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </DashboardCard>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <TodayWorkCard
            title="আজ আমার কাজ"
            items={workItems}
            emptyText="কোনো অপেক্ষমাণ দাপ্তরিক কাজ নেই।"
            viewAllTo="/tasks"
          />

          {canManageApps && (
            <DashboardCard title="নতুন সদস্য আবেদন" actionLabel="সব আবেদন" actionTo="/applications">
              {pendingAppsPreview.length === 0 ? (
                <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                  এখন কোনো অপেক্ষমাণ আবেদন নেই।
                </p>
              ) : (
                <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                  {pendingAppsPreview.map((app) => (
                    <Link
                      key={app.id}
                      to="/applications"
                      className="flex min-h-[48px] items-center justify-between gap-2 py-2 hover:opacity-85"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                          {app.name}
                        </p>
                        <p className="truncate text-[11px] text-[#47635A] tabular-nums">
                          {toBanglaDigits(app.mobile || '')}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#065F46]">যাচাই</span>
                    </Link>
                  ))}
                </div>
              )}
            </DashboardCard>
          )}

          <RoleNotificationsCard
            notifications={live.notifications}
            uid={profile.uid}
            extraNoticeTitle="অপঠিত নোটিশ"
            extraNoticeTo="/notices"
            extraNoticeCount={unreadNoticeCount}
          />
        </div>
      </div>
    </div>
  );
}
