import { useMemo } from 'react';
import {
  CalendarClock,
  CalendarHeart,
  Check,
  CheckSquare,
  ChevronRight,
  Globe,
  HeartHandshake,
  IdCard,
  Images,
  Medal,
  Megaphone,
  MessageCircle,
  Newspaper,
  Package,
  Settings,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  Vote,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { CHART_COLORS, GroupedBarChart, type GroupedDatum } from '../Charts';
import { getCurrentMonth, shiftMonth } from '../../lib/finance';
import { formatMonthShortBn, getLocalTodayIso, toBanglaDigits } from '../../lib/format';
import { ClubRole } from '../../types/club';
import type { ClubRecord, TenantEntry, TenantMember, TenantNotice } from '../../types/platform';
import {
  canSeeTenantTab,
  type TenantEvent,
  type TenantMeeting,
  type TenantTab,
} from './tenantTypes';

interface Props {
  club: ClubRecord;
  userRole: ClubRole;
  members: TenantMember[];
  entries: TenantEntry[];
  notices: TenantNotice[];
  meetings: TenantMeeting[];
  events: TenantEvent[];
  pendingApprovalsCount: number;
  onSelectTab: (tab: TenantTab) => void;
}

export function TenantDashboardHomeExtras({
  club,
  userRole,
  members,
  entries,
  notices,
  meetings,
  events,
  pendingApprovalsCount,
  onSelectTab,
}: Props) {
  const isPresident = userRole === ClubRole.PRESIDENT;
  const isGS = userRole === ClubRole.GENERAL_SECRETARY;
  const isCashier = userRole === ClubRole.CASHIER;

  // Real 6-month income vs expense chart
  const sixMonthData = useMemo<GroupedDatum[]>(() => {
    const cur = getCurrentMonth();
    const months = Array.from({ length: 6 }, (_, i) => shiftMonth(cur, i - 5));
    const map = new Map<string, { income: number; expense: number }>();
    for (const m of months) map.set(m, { income: 0, expense: 0 });
    for (const e of entries) {
      if (!e.date) continue;
      const m = e.date.slice(0, 7);
      const bucket = map.get(m);
      if (!bucket) continue;
      if (e.type === 'income') bucket.income += Number(e.amount || 0);
      if (e.type === 'expense') bucket.expense += Number(e.amount || 0);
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

  const todayIso = getLocalTodayIso();
  const agenda = useMemo(() => {
    const list: Array<{ id: string; title: string; meta: string; tab: TenantTab }> = [];
    for (const mt of meetings) {
      if (mt.status === 'cancelled') continue;
      if (mt.date >= todayIso) {
        list.push({
          id: `mt_${mt.id}`,
          title: mt.title,
          meta: `সভা · ${mt.date} ${mt.time || ''}`,
          tab: 'meetings',
        });
      }
    }
    for (const ev of events) {
      if (ev.status === 'cancelled' || ev.status === 'completed') continue;
      if (ev.date >= todayIso) {
        list.push({
          id: `ev_${ev.id}`,
          title: ev.title,
          meta: `অনুষ্ঠান · ${ev.date}`,
          tab: 'events',
        });
      }
    }
    return list.slice(0, 5);
  }, [meetings, events, todayIso]);

  const setupSteps: Array<{ id: string; title: string; done: boolean; tab: TenantTab }> = [
    {
      id: 'profile',
      title: 'ক্লাবের পরিচিতি ও লোগো সেট করুন',
      done: Boolean(club.hasLogo || club.about),
      tab: 'clubProfile',
    },
    {
      id: 'chanda',
      title: 'মাসিক চাঁদার হার নির্ধারণ করুন',
      done: Number(club.chandaAmount || 0) > 0,
      tab: 'settings',
    },
    {
      id: 'members',
      title: 'সদস্য যোগ করুন বা আমন্ত্রণ শেয়ার করুন',
      done: members.length >= 2,
      tab: 'members',
    },
    {
      id: 'notice',
      title: 'প্রথম নোটিশ প্রকাশ করুন',
      done: notices.length > 0,
      tab: 'notices',
    },
  ];
  const showSetup = isPresident && setupSteps.some((s) => !s.done);

  const rawModules: Array<{
    id: TenantTab;
    label: string;
    sub: string;
    icon: LucideIcon;
    badge?: number;
  }> = [
    { id: 'feed', label: 'নিউজ ফিড', sub: 'পোস্ট, লাইক ও শেয়ার', icon: Newspaper },
    { id: 'card', label: 'আমার কার্ড', sub: 'ডিজিটাল ID ও QR', icon: IdCard },
    { id: 'members', label: 'সদস্যবৃন্দ', sub: 'সদস্য ডিরেক্টরি ও যোগ', icon: Users },
    {
      id: 'applications',
      label: 'সদস্য আবেদন',
      sub: 'নতুন যোগদান ও পদ নির্ধারণ',
      icon: UserCheck,
      badge: pendingApprovalsCount,
    },
    {
      id: 'approvals',
      label: 'অনুমোদন ও কমিটি',
      sub: 'দায়িত্ব বদল ও মাসিক রিপোর্ট',
      icon: ShieldCheck,
      badge: pendingApprovalsCount,
    },
    { id: 'finance', label: userRole === ClubRole.MEMBER ? 'আমার চাঁদা' : 'হিসাব ও চাঁদা', sub: 'তহবিল, চাঁদা ও ব্যয়', icon: Wallet },
    { id: 'notices', label: 'নোটিশ ও সভা', sub: 'বিজ্ঞপ্তি, সভা ও RSVP', icon: Megaphone },
    { id: 'events', label: 'অনুষ্ঠান', sub: 'বাজেট ও স্বেচ্ছাসেবক', icon: CalendarHeart },
    { id: 'chat', label: 'ক্লাব চ্যাট', sub: 'সাধারণ ও কমিটি কক্ষ', icon: MessageCircle },
    { id: 'sports', label: 'খেলাধুলা ও টুর্নামেন্ট', sub: 'ম্যাচ সূচি ও ফলাফল', icon: Trophy },
    { id: 'inventory', label: 'ইনভেন্টরি / জিনিসপত্র', sub: 'ছবি, স্টক, অবস্থা, ইস্যু ও ফেরত', icon: Package },
    { id: 'assets', label: 'ক্লাব সম্পদ', sub: 'সরঞ্জাম, স্টক ও ইস্যু', icon: Package },
    { id: 'social', label: 'সামাজিক কাজ', sub: 'রক্তদাতা ও মানবিক সহায়তা', icon: HeartHandshake },
    { id: 'elections', label: 'নির্বাচন ও পোল', sub: 'ভোট গ্রহণ ও মতামত জরিপ', icon: Vote },
    { id: 'gallery', label: 'গ্যালারি ও ইতিহাস', sub: 'অ্যালবাম ও মাইলফলক', icon: Images },
    { id: 'tasks', label: 'কাজ ও দায়িত্ব', sub: 'কাজ বণ্টন ও অনুসরণ', icon: CheckSquare },
    { id: 'attendance', label: 'হাজিরা খাতা', sub: 'সদস্য উপস্থিতি রেকর্ড', icon: CalendarClock },
    { id: 'fundraising', label: 'তহবিল সংগ্রহ', sub: 'বিশেষ ক্যাম্পেইন ও দাতা', icon: Medal },
    { id: 'publicPage', label: 'পাবলিক ক্লাব পেজ', sub: 'ব্র্যান্ডিং ও /c/ লিংক', icon: Globe },
    { id: 'settings', label: 'সেটিংস ও ব্যাকআপ', sub: 'চাঁদা ও ডেটা এক্সপোর্ট', icon: Settings },
  ];

  const allModules = rawModules.filter((m) => canSeeTenantTab(m.id, userRole, true));

  return (
    <div className="space-y-4">
      {showSetup && (
        <section className="glass-surface rounded-[24px] p-5">
          <h3 className="text-sm font-bold text-[#065F46]">নতুন ক্লাব সেটআপ চেকলিস্ট</h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {setupSteps.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectTab(s.tab)}
                className={`flex min-h-[44px] items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                  s.done
                    ? 'border-emerald-200 bg-emerald-50/70 text-[#065F46]'
                    : 'border-[#10231C]/10 bg-white text-[#10231C] hover:border-[#059669]/40'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      s.done ? 'bg-[#059669] text-white' : 'bg-[#F3F6F5] text-[#47635A]'
                    }`}
                  >
                    {s.done ? <Check className="h-3 w-3" /> : '•'}
                  </span>
                  <span className={s.done ? 'line-through opacity-75' : ''}>{s.title}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
              </button>
            ))}
          </div>
        </section>
      )}

      {(isPresident || isGS || isCashier) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className="glass-surface rounded-[24px] p-5 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#10231C]">আয় বনাম ব্যয় (গত ৬ মাস)</h3>
              <button
                type="button"
                onClick={() => onSelectTab('finance')}
                className="text-xs font-bold text-[#059669] hover:underline"
              >
                সব হিসাব →
              </button>
            </div>
            <GroupedBarChart
              data={sixMonthData}
              series={[
                { key: 'income', label: 'আয়', color: CHART_COLORS.income, gradientTo: '#34D399' },
                { key: 'expense', label: 'ব্যয়', color: CHART_COLORS.expense, gradientTo: '#FB7185' },
              ]}
              valueFormat="money"
              height={180}
              emptyMessage="এখনো লেনদেনের তথ্য নেই"
            />
          </section>

          <section className="glass-surface rounded-[24px] p-5 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#10231C]">আজ ও আসন্ন এজেন্ডা</h3>
              <button
                type="button"
                onClick={() => onSelectTab('meetings')}
                className="text-xs font-bold text-[#059669] hover:underline"
              >
                সব সভা →
              </button>
            </div>
            {agenda.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A]">
                আসন্ন কোনো সভা বা অনুষ্ঠান নির্ধারিত নেই।
              </p>
            ) : (
              <div className="space-y-2">
                {agenda.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onSelectTab(row.tab)}
                    className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#10231C]/8 bg-white px-3.5 py-2.5 text-left text-xs hover:border-[#059669]/30"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#10231C]">{row.title}</p>
                      <p className="text-[11px] text-[#47635A]">{row.meta}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* All Club Modules Quick Grid */}
      <section className="glass-surface rounded-[24px] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#10231C]">ক্লাবের বিভাগ ও দ্রুত মেনু</h3>
          <span className="text-[11px] font-semibold tabular-nums text-[#47635A]">
            {toBanglaDigits(allModules.length)}টি মডিউল
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {allModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onSelectTab(mod.id)}
                className="tap-scale relative flex min-h-[96px] flex-col items-start rounded-2xl border border-[#065F46]/12 bg-white p-3.5 text-left transition hover:border-[#059669]/40 hover:bg-emerald-50/40"
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#059669]">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  {Boolean(mod.badge && mod.badge > 0) && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white">
                      {toBanglaDigits(mod.badge!)}
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-xs font-bold text-[#10231C]">{mod.label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#47635A]">{mod.sub}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
