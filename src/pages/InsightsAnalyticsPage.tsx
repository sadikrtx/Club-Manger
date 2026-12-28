import { useMemo } from 'react';
import {
  Activity,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AreaSparklineChart,
  CHART_COLORS,
  ChartEmptyGhost,
  GroupedBarChart,
  MiniSparkline,
} from '../components/Charts';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { formatMoney, formatMonthLabel, getCurrentMonth, shiftMonth } from '../lib/finance';
import { formatPercentBn, toBanglaDigits } from '../lib/format';
import { ClubRole, MemberStatus } from '../types/club';
import { MoneyEntryStatus, MoneyEntryType } from '../types/finance';
import { AttendanceStatus } from '../types/noticeMeeting';

function deltaPct(curr: number, prev: number): number | null {
  if (prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 100);
}

export function InsightsAnalyticsPage() {
  const { effectiveRole } = useRoleView();
  const { members } = useMembers();
  const { entries, chandaSettings } = useFinance();
  const { meetings, attendanceByMeeting } = useNoticeMeeting();

  const isPresident = effectiveRole === ClubRole.PRESIDENT;

  // Last 6 months timeline
  const months6 = useMemo(() => {
    const cur = getCurrentMonth();
    return [-5, -4, -3, -2, -1, 0].map((d) => shiftMonth(cur, d));
  }, []);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  // 1. Cumulative member growth per month (last 6 months)
  const memberGrowthSeries = useMemo(
    () =>
      months6.map((ym) => {
        const count = activeMembers.filter((m) => (m.joinedDate || '').slice(0, 7) <= ym).length;
        const lbl = formatMonthLabel(ym);
        return {
          key: ym,
          label: lbl,
          shortLabel: lbl.split(' ')[0],
          value: count,
        };
      }),
    [activeMembers, months6],
  );

  // 2. Monthly dues collection % + total collected per month (last 6 months)
  const duesSeries = useMemo(() => {
    const monthlyFee = chandaSettings?.amount ?? 0;
    const expectedTotal = Math.max(1, activeMembers.length * (monthlyFee || 100));
    return months6.map((ym) => {
      let collected = 0;
      entries.forEach((e) => {
        if (e.status === MoneyEntryStatus.VOIDED) return;
        if (e.type === MoneyEntryType.CHANDA && (e.chandaMonth === ym || e.date.startsWith(ym))) {
          collected += e.amount;
        }
      });
      const pct = monthlyFee > 0 ? Math.min(100, Math.round((collected / expectedTotal) * 100)) : 0;
      const lbl = formatMonthLabel(ym);
      return {
        ym,
        label: lbl,
        shortLabel: lbl.split(' ')[0],
        collected,
        pct,
      };
    });
  }, [activeMembers.length, chandaSettings, entries, months6]);

  // 3. Meeting attendance trend (latest 6 recorded meetings)
  const attendanceTrend = useMemo(() => {
    const list: Array<{ title: string; date: string; pct: number; present: number; total: number }> = [];
    meetings
      .slice()
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
      .forEach((m) => {
        const recMap = attendanceByMeeting[m.id];
        if (!recMap) return;
        const recs = Object.values(recMap);
        if (recs.length === 0) return;
        const present = recs.filter((r) => r.status === AttendanceStatus.PRESENT).length;
        list.push({
          title: m.title,
          date: m.date || '',
          pct: Math.round((present / recs.length) * 100),
          present,
          total: recs.length,
        });
      });
    return list.slice(-6);
  }, [meetings, attendanceByMeeting]);

  // 4. Top active members across attendance & dues
  const topActiveMembers = useMemo(() => {
    const scores: Record<string, { present: number; paid: number }> = {};
    activeMembers.forEach((m) => {
      scores[m.id] = { present: 0, paid: 0 };
    });
    Object.values(attendanceByMeeting).forEach((recMap) => {
      Object.values(recMap).forEach((rec) => {
        if (rec.status === AttendanceStatus.PRESENT && scores[rec.memberId]) {
          scores[rec.memberId].present += 1;
        }
      });
    });
    entries.forEach((e) => {
      if (e.status !== MoneyEntryStatus.VOIDED && e.memberId && scores[e.memberId]) {
        if (e.type === MoneyEntryType.CHANDA) scores[e.memberId].paid += 1;
      }
    });
    return activeMembers
      .map((m) => ({
        member: m,
        present: scores[m.id].present,
        paid: scores[m.id].paid,
        score: scores[m.id].present * 10 + scores[m.id].paid * 8,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [activeMembers, attendanceByMeeting, entries]);

  if (!isPresident) {
    return (
      <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-6 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-900">শুধু সভাপতির জন্য</h2>
        <p className="mt-1 text-sm text-rose-800">
          ক্লাব ইনসাইট ও বিশ্লেষণ ড্যাশবোর্ড শুধুমাত্র ক্লাব সভাপতির জন্য নির্ধারিত।
        </p>
      </div>
    );
  }

  const memberDelta = deltaPct(
    memberGrowthSeries[memberGrowthSeries.length - 1]?.value ?? 0,
    memberGrowthSeries[memberGrowthSeries.length - 2]?.value ?? 0,
  );
  const duesLatest = duesSeries[duesSeries.length - 1];
  const duesPrev = duesSeries[duesSeries.length - 2];
  const duesDelta = deltaPct(duesLatest?.collected ?? 0, duesPrev?.collected ?? 0);
  const avgAttendance =
    attendanceTrend.length > 0
      ? Math.round(attendanceTrend.reduce((s, t) => s + t.pct, 0) / attendanceTrend.length)
      : null;

  const memberSparkValues = memberGrowthSeries.map((d) => d.value);
  const duesSparkValues = duesSeries.map((d) => d.collected);
  const attendanceSparkValues = attendanceTrend.map((d) => d.pct);
  const hasRealMemberSpark = memberSparkValues.filter((v) => v > 0).length >= 2;
  const hasRealDuesSpark = duesSparkValues.filter((v) => v > 0).length >= 2;
  const hasRealAttendanceSpark = attendanceSparkValues.filter((v) => v > 0).length >= 2;

  return (
    <div className="space-y-5 pb-8">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 divide-y divide-[#10231C]/8 overflow-hidden rounded-[16px] border border-[#10231C]/10 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#47635A]">সক্রিয় সদস্য</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#10231C]">
                {toBanglaDigits(activeMembers.length)} জন
              </p>
            </div>
            {memberDelta !== null && (
              <span
                className={`text-[11px] font-bold tabular-nums ${
                  memberDelta >= 0 ? 'text-[#065F46]' : 'text-rose-700'
                }`}
              >
                {memberDelta >= 0 ? `+${toBanglaDigits(memberDelta)}%` : `${toBanglaDigits(memberDelta)}%`}
              </span>
            )}
          </div>
          {hasRealMemberSpark && (
            <MiniSparkline
              values={memberSparkValues}
              color={CHART_COLORS.users}
              height={28}
            />
          )}
        </div>

        <div className="p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#47635A]">এই মাসের চাঁদা</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#10231C]">
                {formatMoney(duesLatest?.collected ?? 0)}
              </p>
            </div>
            {duesDelta !== null && (
              <span
                className={`text-[11px] font-bold tabular-nums ${
                  duesDelta >= 0 ? 'text-[#065F46]' : 'text-rose-700'
                }`}
              >
                {duesDelta >= 0 ? `+${toBanglaDigits(duesDelta)}%` : `${toBanglaDigits(duesDelta)}%`}
              </span>
            )}
          </div>
          {hasRealDuesSpark && (
            <MiniSparkline
              values={duesSparkValues}
              color={CHART_COLORS.income}
              height={28}
            />
          )}
        </div>

        <div className="p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#47635A]">গড় উপস্থিতি</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#10231C]">
                {avgAttendance !== null ? formatPercentBn(avgAttendance) : '—'}
              </p>
            </div>
            {attendanceTrend.length > 0 && (
              <span className="text-[11px] font-semibold text-[#47635A]">
                {toBanglaDigits(attendanceTrend.length)}টি সভা
              </span>
            )}
          </div>
          {hasRealAttendanceSpark && (
            <MiniSparkline
              values={attendanceSparkValues}
              color={CHART_COLORS.incomeDark}
              height={28}
            />
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Member Growth Area Chart */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#0D9488]" />
              <h2 className="text-base font-bold text-[#10231C]">সদস্য বৃদ্ধির ধারা (৬ মাস)</h2>
            </div>
            <span className="text-xs font-bold tabular-nums text-[#065F46]">
              মোট {toBanglaDigits(activeMembers.length)} জন
            </span>
          </div>
          <AreaSparklineChart
            data={memberGrowthSeries}
            color={CHART_COLORS.users}
            gradientFrom={CHART_COLORS.usersLight}
            valueFormat="count"
            seriesLabel="সদস্য"
            showPeakCallout
            emptyMessage="এখনো কোনো সদস্য যুক্ত হয়নি"
            emptyCtaLabel="সদস্য যোগ করুন"
            emptyCtaTo="/members"
          />
        </section>

        {/* Monthly Dues Collection % Bars */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">মাসিক চাঁদা আদায়ের হার (%)</h2>
            </div>
            <span className="text-xs font-semibold text-[#47635A]">গত ৬ মাস</span>
          </div>
          <GroupedBarChart
            data={duesSeries.map((r) => ({
              key: r.ym,
              label: r.label,
              shortLabel: r.shortLabel,
              values: { pct: r.pct },
            }))}
            series={[
              {
                key: 'pct',
                label: 'আদায় %',
                color: CHART_COLORS.incomeDark,
                gradientTo: CHART_COLORS.incomeLight,
              },
            ]}
            valueFormat="percent"
            showLegend={false}
            thresholdValue={75}
            thresholdLabel="৭৫%"
            emptyMessage="চাঁদা আদায়ের তথ্য এখনো নেই"
            emptyCtaLabel="চাঁদা সেট করুন"
            emptyCtaTo="/finance/chanda"
          />
        </section>

        {/* Attendance Trend Bars */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#059669]" />
            <h2 className="text-base font-bold text-[#10231C]">সভায় উপস্থিতির ধারা (%)</h2>
          </div>
          <GroupedBarChart
            data={attendanceTrend.map((m, idx) => ({
              key: `${m.date}-${idx}`,
              label: `${m.title} (${toBanglaDigits(m.present)}/${toBanglaDigits(m.total)})`,
              shortLabel: m.title.slice(0, 7),
              values: { pct: m.pct },
            }))}
            series={[
              {
                key: 'pct',
                label: 'উপস্থিতি %',
                color: CHART_COLORS.users,
                gradientTo: CHART_COLORS.usersLight,
              },
            ]}
            valueFormat="percent"
            showLegend={false}
            thresholdValue={75}
            thresholdLabel="৭৫%"
            emptyMessage="এখনো কোনো সভার হাজিরা রেকর্ড করা হয়নি"
            emptyCtaLabel="হাজিরা নিন"
            emptyCtaTo="/attendance"
          />
        </section>

        {/* Top Active Members */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#059669]" />
            <h2 className="text-base font-bold text-[#10231C]">সবচেয়ে সক্রিয় সদস্য</h2>
          </div>
          {topActiveMembers.length === 0 ? (
            <ChartEmptyGhost
              message="সদস্য যুক্ত হলে এখানে সক্রিয়তার সারসংক্ষেপ দেখাবে"
              ctaLabel="সদস্য যোগ করুন"
              ctaTo="/members"
              variant="bars"
              heightClass="h-40"
            />
          ) : (
            <div className="divide-y divide-[#10231C]/8">
              {topActiveMembers.map((row, idx) => (
                <div key={row.member.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold tabular-nums text-[#065F46]">
                      {toBanglaDigits(idx + 1)}
                    </span>
                    <span className="truncate font-bold text-[#10231C]">{row.member.name}</span>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-[#47635A]">
                    উপস্থিতি {toBanglaDigits(row.present)} · চাঁদা {toBanglaDigits(row.paid)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
