import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarHeart, MapPin, Plus, Search, X } from 'lucide-react';
import { EventFormSheet } from '../components/EventFormSheet';
import { SkeletonCards } from '../components/SkeletonCards';
import { useEvents } from '../context/EventsContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { formatMoney } from '../lib/finance';
import {
  EVENT_STATUS_META,
  EVENT_TYPE_META,
  EventStatus,
  getBudgetBarTone,
  getEffectiveEventStatus,
  type EventFormInput,
  type EventsSegment,
} from '../types/event';

interface EventsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

const SEGMENTS: Array<{ key: EventsSegment; label: string }> = [
  { key: 'upcoming', label: 'আসন্ন' },
  { key: 'completed', label: 'সম্পন্ন' },
  { key: 'all', label: 'সব' },
];

export function EventsPage({ onToast }: EventsPageProps) {
  const navigate = useNavigate();
  const {
    events,
    coversMap,
    loading,
    error,
    canManageEvents,
    segment,
    setSegment,
    searchQuery,
    setSearchQuery,
    getEventFinance,
    createEvent,
  } = useEvents();

  const [searchParams, setSearchParams] = useSearchParams();
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('add') === '1' && canManageEvents) {
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, canManageEvents]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const eff = getEffectiveEventStatus(ev);
      if (segment === 'upcoming') {
        if (eff !== EventStatus.UPCOMING && eff !== EventStatus.ONGOING) return false;
      } else if (segment === 'completed') {
        if (eff !== EventStatus.COMPLETED && eff !== EventStatus.CANCELLED) return false;
      }
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.place.toLowerCase().includes(q) ||
        EVENT_TYPE_META[ev.type].label.toLowerCase().includes(q)
      );
    });
  }, [events, segment, searchQuery]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    if (segment === 'upcoming') {
      arr.sort((a, b) => (a.dateTime || '').localeCompare(b.dateTime || ''));
    } else {
      arr.sort((a, b) => (b.dateTime || '').localeCompare(a.dateTime || ''));
    }
    return arr;
  }, [filtered, segment]);

  const handleCreate = async (input: EventFormInput) => {
    const id = await createEvent(input);
    onToast('success', input.postNotice ? 'অনুষ্ঠান ও নোটিশ তৈরি হয়েছে।' : 'অনুষ্ঠান তৈরি হয়েছে।');
    navigate(`/events/${id}`);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46]">
              <CalendarHeart className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-[#10231C]">অনুষ্ঠান</h1>
              <p className="mt-0.5 text-sm text-[#47635A]">
                ক্লাবের সকল অনুষ্ঠান, বাজেট ও হিসাব
              </p>
            </div>
          </div>

          {canManageEvents && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              aria-label="নতুন অনুষ্ঠান যোগ করুন"
              className="tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Plus className="h-5 w-5" />
              <span>নতুন</span>
            </button>
          )}
        </div>

        {/* Segments */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {SEGMENTS.map((s) => {
            const active = segment === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setSegment(s.key)}
                className={`tap-scale min-h-[48px] rounded-xl text-sm font-bold transition-colors ${
                  active
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'border border-white bg-white/80 text-[#47635A]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#47635A]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="যেমন: ক্রীড়া, ইফতার বা স্কুল মাঠ"
          className="min-h-[50px] w-full rounded-2xl border border-white bg-white/90 pl-12 pr-12 text-base text-[#10231C] shadow-sm placeholder:text-[#47635A]/60"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="খোঁজ মুছুন"
            className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Event List */}
      {loading ? (
        <SkeletonCards count={4} />
      ) : sorted.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-500">
            <CalendarHeart className="h-6 w-6" />
          </div>
          <p className="mt-3 text-base font-bold text-[#10231C]">কোনো অনুষ্ঠান পাওয়া যায়নি</p>
          <p className="mt-1 text-sm text-[#47635A]">
            {searchQuery
              ? 'অন্য নাম বা স্থান দিয়ে খুঁজে দেখুন।'
              : segment === 'upcoming'
                ? 'এই মুহূর্তে কোনো আসন্ন অনুষ্ঠান নির্ধারিত নেই।'
                : 'এখনো কোনো অনুষ্ঠানের তথ্য যুক্ত করা হয়নি।'}
          </p>
          {canManageEvents && !searchQuery && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="tap-scale mt-4 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন অনুষ্ঠান তৈরি করুন</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
          {sorted.map((ev) => {
            const effStatus = getEffectiveEventStatus(ev);
            const statusMeta = EVENT_STATUS_META[effStatus];
            const typeMeta = EVENT_TYPE_META[ev.type];
            const fin = getEventFinance(ev);
            const cover = coversMap[ev.id];
            const barTone = getBudgetBarTone(fin.usedPct);
            const barWidth = Math.min(100, Math.max(0, fin.usedPct));

            return (
              <Link
                key={ev.id}
                to={`/events/${ev.id}`}
                className="list-card card-hover tap-scale flex h-full gap-3.5 overflow-hidden rounded-[22px] p-3.5 hover:bg-white"
              >
                {/* Thumb */}
                {cover ? (
                  <img
                    src={cover}
                    alt={ev.name}
                    referrerPolicy="no-referrer"
                    className="h-24 w-24 shrink-0 rounded-2xl object-cover border border-[#10231C]/8"
                  />
                ) : (
                  <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 p-2 text-center text-white">
                    <CalendarHeart className="h-7 w-7 opacity-95" />
                    <span className="mt-1 text-[11px] font-bold leading-tight">
                      {typeMeta.label}
                    </span>
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
                    >
                      {typeMeta.label}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <h2 className="line-clamp-2 break-words text-base font-bold leading-snug text-[#10231C]">
                    {ev.name}
                  </h2>

                  <p className="text-xs font-medium text-[#47635A] tabular-nums">
                    {formatMeetingDateTimeBnEn(ev.dateTime)}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-[#47635A]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                    <span className="truncate">{ev.place}</span>
                  </p>

                  {ev.budget > 0 ? (
                    <div className="pt-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tabular-nums">
                        <span className="text-[#47635A]">
                          খরচ: <strong className="text-rose-700">{formatMoney(fin.expense)}</strong>
                        </span>
                        <span className="text-[#47635A]">বাজেট: {formatMoney(ev.budget)}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${barTone.barClass}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  ) : (fin.income > 0 || fin.expense > 0) ? (
                    <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-bold tabular-nums">
                      <span className="text-emerald-700">আয়: {formatMoney(fin.income)}</span>
                      <span className="text-rose-700">ব্যয়: {formatMoney(fin.expense)}</span>
                    </div>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <EventFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleCreate}
      />
    </div>
  );
}
