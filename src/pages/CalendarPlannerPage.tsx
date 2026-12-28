import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Cake,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trophy,
  Vote,
  Wallet,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { EmptyState, SectionBar } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { useElection } from '../context/ElectionContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { usePlatform } from '../context/PlatformContext';
import { useSports } from '../context/SportsContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { formatDateBnEn } from '../lib/finance';
import { BANGLA_MONTHS, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { COMMITTEE_ROLES, MemberStatus } from '../types/club';

const BN_DAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const BD_NATIONAL_HOLIDAYS: Array<{ mmDd: string; title: string; subtitle: string }> = [
  { mmDd: '02-21', title: 'শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস', subtitle: 'জাতীয় দিবস ও সরকারি ছুটি' },
  { mmDd: '03-26', title: 'স্বাধীনতা ও জাতীয় দিবস', subtitle: 'জাতীয় দিবস ও সরকারি ছুটি' },
  { mmDd: '04-14', title: 'পহেলা বৈশাখ (বাংলা নববর্ষ)', subtitle: 'বাংলা নববর্ষ ও সরকারি ছুটি' },
  { mmDd: '05-01', title: 'মে দিবস (আন্তর্জাতিক শ্রমিক দিবস)', subtitle: 'আন্তর্জাতিক দিবস ও সরকারি ছুটি' },
  { mmDd: '08-05', title: 'জুলাই গণঅভ্যুত্থান দিবস', subtitle: 'জাতীয় দিবস' },
  { mmDd: '12-16', title: 'বিজয় দিবস', subtitle: 'জাতীয় দিবস ও সরকারি ছুটি' },
  { mmDd: '12-25', title: 'বড়দিন', subtitle: 'সরকারি ছুটি' },
];

type CalendarItemKind =
  | 'meeting'
  | 'event'
  | 'match'
  | 'dues'
  | 'birthday'
  | 'election'
  | 'task'
  | 'holiday';

interface CalendarItem {
  id: string;
  date: string; // YYYY-MM-DD
  kind: CalendarItemKind;
  title: string;
  subtitle: string;
  to: string;
}

interface TaskCalendarLite {
  id: string;
  title: string;
  dueDate: string;
  assigneeName: string;
  status: 'todo' | 'in_progress' | 'done';
}

const KIND_META: Record<
  CalendarItemKind,
  { label: string; badgeClass: string; dotClass: string }
> = {
  meeting: {
    label: 'সভা',
    badgeClass: 'bg-[#ECFDF5] text-[#065F46]',
    dotClass: 'bg-[#059669]',
  },
  event: {
    label: 'অনুষ্ঠান',
    badgeClass: 'bg-[#ECFDF5] text-[#065F46]',
    dotClass: 'bg-[#065F46]',
  },
  match: {
    label: 'খেলা',
    badgeClass: 'bg-[#F3F6F5] text-[#10231C]',
    dotClass: 'bg-[#10231C]',
  },
  dues: {
    label: 'চাঁদা',
    badgeClass: 'bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  birthday: {
    label: 'জন্মদিন',
    badgeClass: 'bg-[#F3F6F5] text-[#47635A]',
    dotClass: 'bg-[#47635A]',
  },
  election: {
    label: 'নির্বাচন/ভোট',
    badgeClass: 'bg-[#ECFDF5] text-[#065F46]',
    dotClass: 'bg-emerald-700',
  },
  task: {
    label: 'কাজ',
    badgeClass: 'bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-600',
  },
  holiday: {
    label: 'জাতীয় দিবস',
    badgeClass: 'bg-rose-50 text-rose-700',
    dotClass: 'bg-rose-500',
  },
};

function renderKindIcon(kind: CalendarItemKind) {
  switch (kind) {
    case 'meeting':
      return <CalendarClock className="h-4 w-4" />;
    case 'event':
      return <CalendarHeart className="h-4 w-4" />;
    case 'match':
      return <Trophy className="h-4 w-4" />;
    case 'dues':
      return <Wallet className="h-4 w-4" />;
    case 'birthday':
      return <Cake className="h-4 w-4" />;
    case 'election':
      return <Vote className="h-4 w-4" />;
    case 'task':
      return <CheckSquare className="h-4 w-4" />;
    case 'holiday':
      return <CalendarDays className="h-4 w-4" />;
  }
}

function isoDate(y: number, mZeroBased: number, d: number): string {
  return `${y}-${String(mZeroBased + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function CalendarPlannerPage({
  onToast: _onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const navigate = useNavigate();
  const { isDemo } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const clubId = resolveEffectiveClubId(activeClubId);

  const { meetings } = useNoticeMeeting();
  const { events } = useEvents();
  const { matches } = useSports();
  const { chandaSettings } = useFinance();
  const { members } = useMembers();
  const { elections, polls } = useElection();

  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const [cursorDate, setCursorDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string>(todayIso);
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [filterKind, setFilterKind] = useState<'all' | CalendarItemKind>('all');
  const [tasks, setTasks] = useState<TaskCalendarLite[]>([]);

  useEffect(() => {
    if (isDemo && demoRichData) {
      const list: TaskCalendarLite[] = [];
      demoRichData.tasks.forEach((t) => {
        if (t.dueDate) {
          list.push({
            id: t.id,
            title: t.title,
            dueDate: t.dueDate,
            assigneeName: t.assigneeName || '',
            status: t.status || 'todo',
          });
        }
      });
      setTasks(list);
      return;
    }
    const qTasks = query(
      collection(db, 'clubTasks'),
      where('clubId', '==', clubId),
    );
    const unsub = onSnapshot(
      qTasks,
      (snap) => {
        const list: TaskCalendarLite[] = [];
        snap.forEach((d) => {
          const data = d.data() as TaskCalendarLite;
          if (data.dueDate) {
            list.push({
              id: d.id,
              title: data.title,
              dueDate: data.dueDate,
              assigneeName: data.assigneeName || '',
              status: data.status || 'todo',
            });
          }
        });
        setTasks(list);
      },
      () => {},
    );
    return () => unsub();
  }, [clubId, isDemo, demoRichData]);

  const year = cursorDate.getFullYear();
  const monthIdx = cursorDate.getMonth();

  const monthDays = useMemo(() => {
    const firstWeekday = new Date(year, monthIdx, 1).getDay();
    const totalDays = new Date(year, monthIdx + 1, 0).getDate();
    const cells: Array<{ date: string; day: number; weekday: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      cells.push({
        date: isoDate(year, monthIdx, d),
        day: d,
        weekday: new Date(year, monthIdx, d).getDay(),
      });
    }
    return cells;
  }, [year, monthIdx]);

  const weekDays = useMemo(() => {
    const base = new Date(`${selectedDay}T00:00:00`);
    const dayOfWeek = Number.isNaN(base.getTime()) ? 0 : base.getDay();
    const sunday = new Date(base);
    sunday.setDate(base.getDate() - dayOfWeek);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(sunday);
      dt.setDate(sunday.getDate() + i);
      return {
        date: getLocalTodayIso(dt),
        day: dt.getDate(),
        weekday: dt.getDay(),
      };
    });
  }, [selectedDay]);

  const allItems = useMemo(() => {
    const items: CalendarItem[] = [];

    meetings.forEach((m) => {
      if (!m.date) return;
      items.push({
        id: `mtg_${m.id}`,
        date: m.date,
        kind: 'meeting',
        title: m.title,
        subtitle: `স্থান: ${m.place}`,
        to: `/meetings/${m.id}`,
      });
    });

    events.forEach((ev) => {
      if (!ev.date) return;
      items.push({
        id: `evt_${ev.id}`,
        date: ev.date,
        kind: 'event',
        title: ev.name,
        subtitle: ev.place || 'ক্লাব অনুষ্ঠান',
        to: `/events/${ev.id}`,
      });
    });

    matches.forEach((match) => {
      if (!match.date) return;
      items.push({
        id: `mat_${match.id}`,
        date: match.date,
        kind: 'match',
        title: `${match.teamName} বনাম ${match.opponent}`,
        subtitle: `${match.sport} · ${match.venue}`,
        to: `/sports/matches/${match.id}`,
      });
    });

    if (chandaSettings && chandaSettings.amount > 0) {
      // Mark monthly chanda due reminder on the 10th of displayed month
      const duesDay = isoDate(year, monthIdx, 10);
      items.push({
        id: `dues_${year}_${monthIdx + 1}`,
        date: duesDay,
        kind: 'dues',
        title: 'মাসিক চাঁদা পরিশোধের শেষ সময়',
        subtitle: `${BANGLA_MONTHS[monthIdx]} মাসের চাঁদা`,
        to: '/finance/chanda',
      });
    }

    const holidayMonthPrefix = `${String(monthIdx + 1).padStart(2, '0')}-`;
    BD_NATIONAL_HOLIDAYS.forEach((hol) => {
      if (!hol.mmDd.startsWith(holidayMonthPrefix)) return;
      const dayNum = Number(hol.mmDd.slice(3, 5));
      items.push({
        id: `hol_${year}_${hol.mmDd}`,
        date: isoDate(year, monthIdx, dayNum),
        kind: 'holiday',
        title: hol.title,
        subtitle: hol.subtitle,
        to: '',
      });
    });

    const activeMonthMm = String(monthIdx + 1).padStart(2, '0');
    members.forEach((mem) => {
      if (mem.status !== MemberStatus.ACTIVE || !mem.dateOfBirth || mem.dateOfBirth.length < 10) {
        return;
      }
      const mmDd = mem.dateOfBirth.slice(5, 10);
      if (mmDd.startsWith(`${activeMonthMm}-`)) {
        const dd = Number(mmDd.slice(3, 5));
        if (dd >= 1 && dd <= 31) {
          items.push({
            id: `bday_${mem.id}_${year}_${activeMonthMm}`,
            date: isoDate(year, monthIdx, dd),
            kind: 'birthday',
            title: `${mem.name}-এর জন্মদিন`,
            subtitle: mem.memberNumber,
            to: `/members/${mem.id}`,
          });
        }
      }
    });

    elections.forEach((el) => {
      const targetDate =
        (el.votingStartAt ? el.votingStartAt.slice(0, 10) : '') ||
        el.nominationEndDate ||
        '';
      if (targetDate) {
        items.push({
          id: `elec_${el.id}`,
          date: targetDate,
          kind: 'election',
          title: el.name,
          subtitle: 'কমিটি নির্বাচন',
          to: `/elections/${el.id}`,
        });
      }
    });

    polls.forEach((p) => {
      if (p.endDate) {
        items.push({
          id: `poll_${p.id}`,
          date: p.endDate,
          kind: 'election',
          title: `জরিপ শেষ: ${p.question}`,
          subtitle: 'মতামত জরিপ',
          to: `/polls/${p.id}`,
        });
      }
    });

    tasks.forEach((t) => {
      if (t.status === 'done') return;
      items.push({
        id: `task_${t.id}`,
        date: t.dueDate,
        kind: 'task',
        title: t.title,
        subtitle: t.assigneeName ? `দায়িত্বে: ${t.assigneeName}` : 'কাজ',
        to: '/tasks',
      });
    });

    return filterKind === 'all' ? items : items.filter((i) => i.kind === filterKind);
  }, [
    meetings,
    events,
    matches,
    chandaSettings,
    year,
    monthIdx,
    members,
    elections,
    polls,
    tasks,
    filterKind,
  ]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of allItems) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [allItems]);

  const selectedItems = itemsByDate.get(selectedDay) || [];

  const stepMonth = (delta: number) => {
    if (viewMode === 'week') {
      const dt = new Date(`${selectedDay}T00:00:00`);
      dt.setDate(dt.getDate() + delta * 7);
      const nextIso = getLocalTodayIso(dt);
      setSelectedDay(nextIso);
      setCursorDate(new Date(dt.getFullYear(), dt.getMonth(), 1));
      return;
    }
    const next = new Date(year, monthIdx + delta, 1);
    setCursorDate(next);
    setSelectedDay(isoDate(next.getFullYear(), next.getMonth(), 1));
  };

  const jumpToToday = () => {
    const now = new Date();
    setCursorDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDay(todayIso);
  };

  return (
    <div className="space-y-5">
      {/* Top Controls Bar */}
      <section className="glass-surface flex flex-col gap-3 rounded-[22px] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            aria-label="আগের"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#10231C]/10 bg-white text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-[140px] text-center">
            <p className="text-base font-bold text-[#10231C]">
              {BANGLA_MONTHS[monthIdx]} {toBanglaDigits(year)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => stepMonth(1)}
            aria-label="পরের"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#10231C]/10 bg-white text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={jumpToToday}
            className="ml-1 min-h-[38px] rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
          >
            আজ
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
                viewMode === 'month' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
              }`}
            >
              মাস
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
                viewMode === 'week' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
              }`}
            >
              সপ্তাহ
            </button>
          </div>

          {isCommittee && (
            <button
              type="button"
              onClick={() => navigate(`/tasks?due=${selectedDay}`)}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46] lg:hidden"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>নতুন কাজ</span>
            </button>
          )}
        </div>
      </section>

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { key: 'all', label: 'সব' },
            { key: 'meeting', label: 'সভা' },
            { key: 'event', label: 'অনুষ্ঠান' },
            { key: 'match', label: 'খেলা' },
            { key: 'dues', label: 'চাঁদা' },
            { key: 'birthday', label: 'জন্মদিন' },
            { key: 'election', label: 'নির্বাচন/ভোট' },
            { key: 'task', label: 'কাজ' },
            { key: 'holiday', label: 'জাতীয় দিবস' },
          ] as const
        ).map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilterKind(f.key)}
            className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors ${
              filterKind === f.key
                ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#10231C]/10 bg-white text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Color Dot Legend */}
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-[#10231C]/8 bg-white/75 px-3.5 py-2 text-[11px] font-semibold text-[#47635A] dark:border-emerald-200/10 dark:bg-[#0D221B]/60 dark:text-emerald-100/80"
        aria-label="ক্যালেন্ডার রঙের নির্দেশিকা"
      >
        {(Object.keys(KIND_META) as CalendarItemKind[]).map((kind) => (
          <span key={kind} className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${KIND_META[kind].dotClass}`}
              aria-hidden="true"
            />
            <span>{KIND_META[kind].label}</span>
          </span>
        ))}
      </div>

      {/* Main Split Grid: Calendar Grid + Selected Day Agenda */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        <section className="list-card rounded-[22px] p-4 lg:col-span-7 xl:col-span-8">
          {/* Weekday headers (Friday highlighted) */}
          <div className="grid grid-cols-7 gap-1 pb-2 text-center">
            {BN_DAYS.map((dayName, idx) => (
              <div
                key={dayName}
                className={`rounded-lg py-1.5 text-xs font-bold ${
                  idx === 5
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : 'text-[#47635A]'
                }`}
              >
                {dayName}
              </div>
            ))}
          </div>

          {viewMode === 'month' ? (
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {monthDays.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty_${idx}`} className="min-h-[54px] sm:min-h-[72px]" />;
                }
                const dayItems = itemsByDate.get(cell.date) || [];
                const isToday = cell.date === todayIso;
                const isSelected = cell.date === selectedDay;
                const isFriday = cell.weekday === 5;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDay(cell.date)}
                    aria-label={
                      dayItems.length > 0
                        ? `${formatDateBnEn(cell.date)} — ${dayItems.map((it) => `${KIND_META[it.kind].label}: ${it.title}`).join(', ')}`
                        : formatDateBnEn(cell.date)
                    }
                    title={
                      dayItems.length > 0
                        ? dayItems.map((it) => `${KIND_META[it.kind].label}: ${it.title}`).join(' · ')
                        : formatDateBnEn(cell.date)
                    }
                    className={`tap-scale flex min-h-[54px] flex-col items-center justify-between rounded-xl border p-1.5 text-left transition-colors sm:min-h-[72px] sm:items-start sm:p-2 ${
                      isSelected
                        ? 'border-[#059669] bg-[#ECFDF5] ring-1 ring-[#059669]/30'
                        : isFriday
                          ? 'border-emerald-100 bg-emerald-50/35 hover:bg-[#ECFDF5]/60'
                          : 'border-[#10231C]/8 bg-white hover:bg-[#F3F6F5]'
                    }`}
                  >
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        isToday
                          ? 'border-2 border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                          : isFriday
                            ? 'text-[#065F46]'
                            : 'text-[#10231C]'
                      }`}
                    >
                      {toBanglaDigits(cell.day)}
                    </span>

                    {dayItems.length > 0 && (
                      <div className="mt-1 flex w-full flex-wrap items-center justify-center gap-1 sm:justify-start">
                        {dayItems.slice(0, 3).map((it) => (
                          <span
                            key={it.id}
                            title={`${KIND_META[it.kind].label}: ${it.title}`}
                            aria-label={`${KIND_META[it.kind].label}: ${it.title}`}
                            className={`h-2 w-2 rounded-full ${KIND_META[it.kind].dotClass}`}
                          />
                        ))}
                        {dayItems.length > 3 && (
                          <span className="text-[11px] font-bold text-[#065F46] tabular-nums">
                            +{toBanglaDigits(dayItems.length - 3)}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {weekDays.map((cell) => {
                const dayItems = itemsByDate.get(cell.date) || [];
                const isToday = cell.date === todayIso;
                const isSelected = cell.date === selectedDay;
                const isFriday = cell.weekday === 5;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDay(cell.date)}
                    className={`tap-scale flex min-h-[120px] flex-col items-center justify-start gap-2 rounded-xl border p-2 transition-colors ${
                      isSelected
                        ? 'border-[#059669] bg-[#ECFDF5]'
                        : isFriday
                          ? 'border-emerald-100 bg-emerald-50/40'
                          : 'border-[#10231C]/8 bg-white hover:bg-[#F3F6F5]'
                    }`}
                  >
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        isToday ? 'border-2 border-[#059669] bg-[#ECFDF5] text-[#065F46]' : 'text-[#10231C]'
                      }`}
                    >
                      {toBanglaDigits(cell.day)}
                    </span>
                    <span className="text-[11px] font-bold text-[#065F46] tabular-nums">
                      {dayItems.length > 0 ? `${toBanglaDigits(dayItems.length)}টি` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Selected Day Agenda */}
        <section className="list-card rounded-[22px] p-4 lg:col-span-5 xl:col-span-4 space-y-3">
          <SectionBar
            title={formatDateBnEn(selectedDay)}
            meta={`${toBanglaDigits(selectedItems.length)}টি নির্ধারিত কার্যক্রম`}
          />

          {selectedItems.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="এই দিনে কোনো কার্যক্রম নেই"
              description="উপরের তারিখ বদলান অথবা উপরের '+ নতুন' থেকে নতুন কার্যক্রম যুক্ত করুন।"
            />
          ) : (
            <div className="space-y-2.5">
              {selectedItems.map((item) => {
                const meta = KIND_META[item.kind];
                const body = (
                  <>
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.badgeClass}`}
                    >
                      {renderKindIcon(item.kind)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-[#10231C]">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-[#47635A]">{item.subtitle}</p>
                    </div>
                  </>
                );
                if (!item.to) {
                  return (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 rounded-xl border border-[#10231C]/8 bg-rose-50/45 p-3"
                    >
                      {body}
                    </div>
                  );
                }
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="flex items-start gap-3 rounded-xl border border-[#10231C]/8 bg-[#F4F7F6]/70 p-3 transition-colors hover:bg-[#ECFDF5]/60"
                  >
                    {body}
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
