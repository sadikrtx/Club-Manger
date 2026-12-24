import { useMemo } from 'react';
import {
  Activity,
  BarChart3,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { formatMoney, formatMonthLabel, shiftMonth, getCurrentMonth } from '../lib/finance';
import { ClubRole, MemberStatus } from '../types/club';
import { MoneyEntryStatus, MoneyEntryType } from '../types/finance';
import { AttendanceStatus } from '../types/noticeMeeting';

export function InsightsAnalyticsPage() {
  const { profile } = useAuth();
  const { members } = useMembers();
  const { entries, chandaSettings } = useFinance();
  const { meetings, attendanceByMeeting } = useNoticeMeeting();

  const isPresident = profile?.role === ClubRole.PRESIDENT;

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
  const memberGrowthSeries = useMemo(() => {
    return months6.map((ym) => {
      const count = activeMembers.filter((m) => (m.joinedDate || '').slice(0, 7) <= ym).length;
      return { ym, label: formatMonthLabel(ym), count };
    });
  }, [activeMembers, months6]);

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
      return { ym, label: formatMonthLabel(ym), collected, pct };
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

  const maxGrowth = Math.max(1, ...memberGrowthSeries.map((d) => d.count));

  return (
    <div className="space-y-5 pb-8">
      <section className="glass-surface rounded-[24px] p-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
          <BarChart3 className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#10231C]">ইনসাইট ও বিশ্লেষণ</h1>
          <p className="text-xs text-[#47635A]">
            সদস্য বৃদ্ধি, মাসিক চাঁদা আদায় %, উপস্থিতির ধারা ও সক্রিয় সদস্যদের বাস্তব পরিসংখ্যান।
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Member Growth Chart */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">সদস্য বৃদ্ধির ধারা (৬ মাস)</h2>
            </div>
            <span className="text-sm font-bold tabular-nums text-[#065F46]">
              মোট {activeMembers.length} জন
            </span>
          </div>
          <div className="grid grid-cols-6 items-end gap-2 pt-4" style={{ height: 180 }}>
            {memberGrowthSeries.map((item) => {
              const hPct = Math.max(10, Math.round((item.count / maxGrowth) * 100));
              return (
                <div key={item.ym} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="text-[11px] font-bold tabular-nums text-[#065F46]">
                    {item.count}
                  </span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="w-full rounded-t-xl bg-[#059669] transition-all"
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span className="truncate text-[10px] font-semibold text-[#47635A]">
                    {item.label.split(' ')[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Monthly Dues Collection % */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">মাসিক চাঁদা আদায়ের হার</h2>
            </div>
            <span className="text-xs font-semibold text-[#47635A]">গত ৬ মাস</span>
          </div>
          <div className="space-y-2.5">
            {duesSeries.map((row) => (
              <div key={row.ym} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#10231C]">{row.label}</span>
                  <span className="font-bold tabular-nums text-[#065F46]">
                    {formatMoney(row.collected)} ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#10231C]/8">
                  <div
                    className="h-full rounded-full bg-[#059669]"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Attendance Trend */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#059669]" />
            <h2 className="text-base font-bold text-[#10231C]">সভায় উপস্থিতির ধারা</h2>
          </div>
          {attendanceTrend.length === 0 ? (
            <p className="rounded-2xl bg-[#F3F6F5] px-4 py-6 text-center text-sm text-[#47635A]">
              এখনো কোনো সভার হাজিরা রেকর্ড করা হয়নি।
            </p>
          ) : (
            <div className="space-y-3">
              {attendanceTrend.map((m, idx) => (
                <div key={`${m.title}_${idx}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-[#10231C]">{m.title}</span>
                    <span className="shrink-0 font-bold tabular-nums text-[#065F46]">
                      {m.present}/{m.total} ({m.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#10231C]/8">
                    <div
                      className="h-full rounded-full bg-[#059669]"
                      style={{ width: `${m.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Top Active Members */}
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#059669]" />
            <h2 className="text-base font-bold text-[#10231C]">সবচেয়ে সক্রিয় সদস্য</h2>
          </div>
          {topActiveMembers.length === 0 ? (
            <p className="rounded-2xl bg-[#F3F6F5] px-4 py-6 text-center text-sm text-[#47635A]">
              সদস্য যুক্ত হলে এখানে সক্রিয়তার সারসংক্ষেপ দেখাবে।
            </p>
          ) : (
            <div className="divide-y divide-[#10231C]/8">
              {topActiveMembers.map((row, idx) => (
                <div key={row.member.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold tabular-nums text-[#065F46]">
                      {idx + 1}
                    </span>
                    <span className="truncate font-bold text-[#10231C]">{row.member.name}</span>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-[#47635A]">
                    উপস্থিতি {row.present} · চাঁদা {row.paid}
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
