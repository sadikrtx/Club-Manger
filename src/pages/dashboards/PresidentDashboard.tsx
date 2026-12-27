import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  Megaphone,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  CHART_COLORS,
  GroupedBarChart,
  ProgressRing,
  type GroupedDatum,
} from '../../components/Charts';
import { SetupChecklistCard, type SetupStepItem } from '../../components/DesignSystem';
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
import { useFinance } from '../../context/FinanceContext';
import { useMembers } from '../../context/MembersContext';
import { useNoticeMeeting } from '../../context/NoticeMeetingContext';
import { usePlatform } from '../../context/PlatformContext';
import { useRoleDashboardData } from '../../hooks/useRoleDashboardData';
import { formatDateBnEn, getCurrentMonth, shiftMonth } from '../../lib/finance';
import {
  formatCompactMoneyBn,
  formatMonthShortBn,
  formatPercentBn,
  getLocalTodayIso,
  toBanglaDigits,
} from '../../lib/format';
import { isPresidentOnly } from '../../lib/rolePermissions';
import { ClubRole, MemberStatus, type ClubProfile, type UserProfile } from '../../types/club';
import { MoneyEntryStatus, MoneyEntryType } from '../../types/finance';
import { MeetingStatus } from '../../types/noticeMeeting';

export function PresidentDashboard({
  profile,
  clubProfile,
  pendingCount,
  effectiveRole,
}: {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
  pendingCount: number;
  effectiveRole: ClubRole;
}) {
  const canPresidentApprove = isPresidentOnly(effectiveRole);
  const { activeClubId } = usePlatform();
  const { members } = useMembers();
  const {
    totals,
    entries,
    funds,
    totalDueAmount,
    dueMemberCount,
    pendingRequestCount,
    approvedUnpaidCount,
    chandaLedgers,
    chandaSettings,
  } = useFinance();
  const {
    notices,
    activeNotices,
    unreadNoticeCount,
    meetings,
    pendingDecisions,
  } = useNoticeMeeting();
  const { events } = useEvents();
  const { pendingApplicationsCount, myMemberRecord } = useCardApplication();

  const live = useRoleDashboardData({
    activeClubId,
    uid: profile.uid,
    isCommittee: true,
    myMemberRecord,
  });

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );
  const paidMemberPercent = useMemo(() => {
    const ledgerCount = Object.keys(chandaLedgers).length;
    if (
      activeMembers.length === 0 ||
      !(chandaSettings && chandaSettings.amount > 0) ||
      ledgerCount === 0
    ) {
      return null;
    }
    const paid = Math.max(0, activeMembers.length - dueMemberCount);
    return Math.round((paid / activeMembers.length) * 100);
  }, [activeMembers.length, dueMemberCount, chandaSettings, chandaLedgers]);

  // 6-month real income vs expense trend
  const sixMonthData = useMemo<GroupedDatum[]>(() => {
    const cur = getCurrentMonth();
    const months = Array.from({ length: 6 }, (_, i) => shiftMonth(cur, i - 5));
    const map = new Map<string, { income: number; expense: number }>();
    for (const m of months) map.set(m, { income: 0, expense: 0 });
    for (const e of entries) {
      if (e.status !== MoneyEntryStatus.ACTIVE || !e.date) continue;
      const m = e.date.slice(0, 7);
      const bucket = map.get(m);
      if (!bucket) continue;
      if (e.type === MoneyEntryType.INCOME) bucket.income += e.amount;
      if (e.type === MoneyEntryType.EXPENSE) bucket.expense += e.amount;
    }
    return months.map((m) => {
      const idx = Math.max(0, Math.min(11, Number(m.split('-')[1] || 1) - 1));
      const b = map.get(m) || { income: 0, expense: 0 };
      return {
        key: m,
        label: formatMonthShortBn(idx),
        shortLabel: formatMonthShortBn(idx),
        values: { income: b.income, expense: b.expense },
      };
    });
  }, [entries]);

  // Today's club agenda (real meetings, events, tasks due today/upcoming)
  const todayIso = getLocalTodayIso();
  const todayAgenda = useMemo(() => {
    const rows: Array<{ id: string; title: string; meta: string; to: string; kind: string }> = [];
    for (const mt of meetings) {
      if (mt.status === MeetingStatus.CANCELLED) continue;
      if (mt.date === todayIso || mt.date > todayIso) {
        rows.push({
          id: `mt-${mt.id}`,
          title: mt.title,
          meta: `${mt.date === todayIso ? 'আজ' : formatDateBnEn(mt.date)} · ${mt.place || 'সভা'}`,
          to: `/meetings/${mt.id}`,
          kind: 'সভা',
        });
      }
    }
    for (const ev of events) {
      if (ev.status === 'cancelled' || ev.status === 'completed') continue;
      if (ev.date >= todayIso) {
        rows.push({
          id: `ev-${ev.id}`,
          title: ev.name,
          meta: `${ev.date === todayIso ? 'আজ' : formatDateBnEn(ev.date)} · ${ev.place || 'অনুষ্ঠান'}`,
          to: `/events/${ev.id}`,
          kind: 'অনুষ্ঠান',
        });
      }
    }
    return rows.sort((a, b) => a.meta.localeCompare(b.meta)).slice(0, 5);
  }, [meetings, events, todayIso]);

  // Setup checklist for new clubs (shown only until setup is mostly complete)
  const setupSteps = useMemo<SetupStepItem[]>(
    () => [
      {
        id: 'club-info',
        title: 'ক্লাবের পরিচিতি ও ঠিকানা যোগ করুন',
        hint: 'ক্লাবের নাম, ঠিকানা ও লোগো সেট করুন',
        done: Boolean(clubProfile?.nameBn && clubProfile?.address),
        to: '/club',
      },
      {
        id: 'chanda-setup',
        title: 'মাসিক চাঁদার হার নির্ধারণ করুন',
        hint: 'মাসিক চাঁদা ও ডিফল্ট তহবিল ঠিক করুন',
        done: Boolean(chandaSettings && chandaSettings.amount > 0),
        to: '/finance/chanda',
      },
      {
        id: 'members-add',
        title: 'প্রথম সদস্য যোগ করুন বা আমন্ত্রণ লিংক শেয়ার করুন',
        hint: 'কমিটি ও সাধারণ সদস্যদের যুক্ত করুন',
        done: members.length >= 2,
        to: '/members?add=1',
      },
      {
        id: 'first-notice',
        title: 'প্রথম নোটিশ প্রকাশ করুন',
        hint: 'সদস্যদের জন্য স্বাগত নোটিশ দিন',
        done: notices.length > 0,
        to: '/notices?add=1',
      },
      {
        id: 'public-page',
        title: 'পাবলিক পেজ ও আমন্ত্রণ লিংক চালু করুন',
        hint: 'নতুন সদস্যরা যেন QR বা লিংকে আবেদন করতে পারেন',
        done: Boolean(clubProfile?.hasLogo),
        to: '/public-page',
      },
    ],
    [
      clubProfile?.nameBn,
      clubProfile?.address,
      clubProfile?.hasLogo,
      chandaSettings,
      members.length,
      notices.length,
    ],
  );
  const showSetupChecklist = setupSteps.some((s) => !s.done);

  // 'আজ আমার কাজ' real items
  const workItems = useMemo<TodayActionItem[]>(() => {
    const items: TodayActionItem[] = [];
    if (canPresidentApprove && pendingCount > 0) {
      items.push({
        id: 'approvals',
        title: 'অ্যাকাউন্ট প্রবেশ অনুমোদন',
        subtitle: 'নতুন লগইন অনুরোধ যাচাইয়ের অপেক্ষায়',
        to: '/approvals',
        icon: ShieldCheck,
        tone: 'amber',
        count: pendingCount,
      });
    }
    if (canPresidentApprove && pendingApplicationsCount > 0) {
      items.push({
        id: 'applications',
        title: 'নতুন সদস্য আবেদন',
        subtitle: 'অনুমোদন ও পদবি নির্ধারণ বাকি',
        to: '/applications',
        icon: UserPlus,
        tone: 'emerald',
        count: pendingApplicationsCount,
      });
    }
    if (canPresidentApprove && pendingRequestCount > 0) {
      items.push({
        id: 'expense-req',
        title: 'খরচের অনুমোদন বাকি',
        subtitle: 'কমিটির খরচের আবেদন যাচাই করুন',
        to: '/finance/approvals',
        icon: Wallet,
        tone: 'amber',
        count: pendingRequestCount,
      });
    }
    if (live.overdueTasks.length > 0) {
      items.push({
        id: 'overdue-tasks',
        title: 'মেয়াদোত্তীর্ণ কাজ',
        subtitle: 'দ্রুত ফলো-আপ প্রয়োজন',
        to: '/tasks',
        icon: AlertTriangle,
        tone: 'rose',
        count: live.overdueTasks.length,
      });
    }
    for (const t of live.myOpenTasks.slice(0, 2)) {
      items.push({
        id: `task-${t.id}`,
        title: t.title,
        subtitle: t.dueDate ? `শেষ তারিখ: ${formatDateBnEn(t.dueDate)}` : 'চলমান কাজ',
        to: '/tasks',
        icon: CheckSquare,
        tone: t.dueDate && t.dueDate < todayIso ? 'rose' : 'emerald',
      });
    }
    if (pendingDecisions.length > 0) {
      items.push({
        id: 'decisions',
        title: 'অসমাপ্ত সভার সিদ্ধান্ত',
        subtitle: 'বাস্তবায়ন অগ্রগতি দেখুন',
        to: '/notices/decisions',
        icon: ClipboardList,
        tone: 'amber',
        count: pendingDecisions.length,
      });
    }
    return items;
  }, [
    canPresidentApprove,
    pendingCount,
    pendingApplicationsCount,
    pendingRequestCount,
    live.overdueTasks.length,
    live.myOpenTasks,
    pendingDecisions.length,
    todayIso,
  ]);

  const totalPendingQueues =
    (canPresidentApprove ? pendingCount + pendingApplicationsCount + pendingRequestCount : 0) +
    pendingDecisions.length;

  const performanceBars = [
    {
      key: 'dues',
      label: 'চাঁদা আদায়ের হার',
      valueLabel: formatPctOrDash(paidMemberPercent),
      percent: paidMemberPercent,
      color: CHART_COLORS.income,
    },
    {
      key: 'attendance',
      label: 'গড় উপস্থিতি',
      valueLabel: formatPctOrDash(live.clubAttendancePercent),
      percent: live.clubAttendancePercent,
      color: '#0D9488',
    },
    {
      key: 'tasks',
      label: 'কাজের অগ্রগতি',
      valueLabel:
        live.tasks.length > 0
          ? `${toBanglaDigits(live.tasks.length - live.allOpenTasks.length)}/${toBanglaDigits(live.tasks.length)}`
          : '—',
      percent:
        live.tasks.length > 0
          ? Math.round(((live.tasks.length - live.allOpenTasks.length) / live.tasks.length) * 100)
          : null,
      color: '#065F46',
    },
  ];

  const fundRows = useMemo(
    () =>
      funds.slice(0, 5).map((f) => ({
        id: f.id,
        name: f.name,
        balance: totals.fundSummaries[f.id]?.balance ?? 0,
      })),
    [funds, totals.fundSummaries],
  );

  return (
    <div className="space-y-5">
      <DashboardProfileHeader
        profile={profile}
        clubProfile={clubProfile}
        myMemberRecord={myMemberRecord}
        ringPercent={paidMemberPercent}
        ringLabel="ক্লাব স্বাস্থ্য"
        ringCaption={
          paidMemberPercent !== null
            ? `${toBanglaDigits(activeMembers.length - dueMemberCount)} জন নিয়মিত`
            : 'এখনো চাঁদার তথ্য নেই'
        }
        bars={performanceBars}
      />

      <QuickActionStrip
        actions={[
          { label: 'নতুন নোটিশ', to: '/notices?add=1', icon: Megaphone, primary: true },
          { label: 'সভা ডাকুন', to: '/notices?tab=meetings', icon: CalendarClock },
          { label: 'কাজ দিন', to: '/tasks', icon: CheckSquare },
          ...(canPresidentApprove
            ? [{ label: 'অনুমোদন কিউ', to: '/approvals', icon: ShieldCheck }]
            : [{ label: 'ইনসাইট দেখুন', to: '/insights', icon: TrendingUp }]),
        ]}
      />

      {showSetupChecklist && (
        <SetupChecklistCard steps={setupSteps} heading="ক্লাব সেটআপ চেকলিস্ট" />
      )}

      {/* Primary KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardKpiTile
          label="মোট তহবিল"
          value={formatCompactMoneyBn(totals.totalBalance)}
          sublabel={`এ মাসের আয় ${formatCompactMoneyBn(totals.monthIncome)}`}
          to={canPresidentApprove ? '/finance' : '/finance/reports'}
          tone="emerald"
          icon={Wallet}
        />
        <DashboardKpiTile
          label="সক্রিয় সদস্য"
          value={toBanglaDigits(activeMembers.length)}
          sublabel={
            dueMemberCount > 0
              ? `বকেয়া ${toBanglaDigits(dueMemberCount)} জন (${formatCompactMoneyBn(totalDueAmount)})`
              : 'সবাই পরিশোধিত'
          }
          to="/members"
          icon={Users}
        />
        <DashboardKpiTile
          label="অপেক্ষমাণ অনুমোদন"
          value={toBanglaDigits(totalPendingQueues)}
          sublabel={
            approvedUnpaidCount > 0
              ? `অনুমোদিত অপরিশোধিত: ${toBanglaDigits(approvedUnpaidCount)}`
              : 'আবেদন, খরচ ও সিদ্ধান্ত'
          }
          to={canPresidentApprove ? '/approvals' : '/notices/decisions'}
          tone={totalPendingQueues > 0 ? 'amber' : 'default'}
          icon={ShieldCheck}
        />
        <DashboardKpiTile
          label="গড় উপস্থিতি"
          value={live.clubAttendancePercent === null ? '—' : formatPercentBn(live.clubAttendancePercent)}
          sublabel={
            live.attendanceRecords.length > 0
              ? `${toBanglaDigits(live.attendanceRecords.length)}টি রেকর্ডের ভিত্তিতে`
              : 'হাজিরা শুরু হয়নি'
          }
          to="/attendance"
          icon={CalendarClock}
        />
      </div>

      {/* Main content 2-column grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <DashboardCard
            title="আয় বনাম ব্যয় (গত ৬ মাস)"
            actionLabel="বিস্তারিত ইনসাইট"
            actionTo="/insights"
          >
            <GroupedBarChart
              data={sixMonthData}
              series={[
                { key: 'income', label: 'আয়', color: CHART_COLORS.income, gradientTo: '#34D399' },
                { key: 'expense', label: 'ব্যয়', color: CHART_COLORS.expense, gradientTo: '#FB7185' },
              ]}
              valueFormat="money"
              height={200}
              emptyMessage="এখনো লেনদেনের তথ্য নেই"
              emptyCtaLabel={canPresidentApprove ? 'প্রথম লেনদেন যোগ করুন' : undefined}
              emptyCtaTo={canPresidentApprove ? '/finance/entries' : undefined}
            />
          </DashboardCard>

          <DashboardCard title="আজকের ক্লাব এজেন্ডা" actionLabel="ক্যালেন্ডার" actionTo="/calendar">
            {todayAgenda.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                আসন্ন কোনো সভা বা অনুষ্ঠান নির্ধারিত নেই।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {todayAgenda.map((row) => (
                  <Link
                    key={row.id}
                    to={row.to}
                    className="flex min-h-[52px] items-center justify-between gap-3 py-2.5 hover:opacity-85"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                        {row.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#47635A] dark:text-emerald-100/70">
                        {row.kind} · {row.meta}
                      </p>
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
            emptyText="সব অনুমোদন ও কাজ হালনাগাদ আছে।"
            viewAllTo="/tasks"
          />

          <DashboardCard title="তহবিল ও আদায় সারসংক্ষেপ" actionLabel="সব তহবিল" actionTo="/finance">
            <div className="mb-4 flex items-center gap-4 rounded-xl bg-[#F4F7F6] p-3.5 dark:bg-emerald-950/40">
              <ProgressRing percent={paidMemberPercent} size={58} strokeWidth={6} />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#10231C] dark:text-white">মাসিক চাঁদা আদায়</p>
                <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-emerald-100/70 tabular-nums">
                  মোট বকেয়া: {formatCompactMoneyBn(totalDueAmount)} · {toBanglaDigits(dueMemberCount)} জন
                </p>
              </div>
            </div>
            {fundRows.length === 0 ? (
              <p className="text-xs text-[#47635A]">কোনো তহবিল তৈরি হয়নি।</p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {fundRows.map((f) => (
                  <Link
                    key={f.id}
                    to={`/finance/funds/${f.id}`}
                    className="flex items-center justify-between py-2 text-sm hover:opacity-80"
                  >
                    <span className="truncate font-medium text-[#10231C] dark:text-white">{f.name}</span>
                    <span className="shrink-0 font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                      {formatCompactMoneyBn(f.balance)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </DashboardCard>

          <RoleNotificationsCard
            notifications={live.notifications}
            uid={profile.uid}
            extraNoticeTitle={`অপঠিত নোটিশ (${activeNotices.length}টি সক্রিয়)`}
            extraNoticeTo="/notices"
            extraNoticeCount={unreadNoticeCount}
          />
        </div>
      </div>
    </div>
  );
}
