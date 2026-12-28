import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarHeart, MapPin, Plus, Search, X } from 'lucide-react';
import { EventFormSheet } from '../components/EventFormSheet';
import { SkeletonCards } from '../components/SkeletonCards';
import { useEvents } from '../context/EventsContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { formatMoney } from '../lib/finance';
import { matchesAllWords } from '../lib/search';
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
    return events.filter((ev) => {
      const eff = getEffectiveEventStatus(ev);
      if (segment === 'upcoming') {
        if (eff !== EventStatus.UPCOMING && eff !== EventStatus.ONGOING) return false;
      } else if (segment === 'completed') {
        if (eff !== EventStatus.COMPLETED && eff !== EventStatus.CANCELLED) return false;
      }
      if (!searchQuery.trim()) return true;
      return matchesAllWords(
        [ev.name, ev.place, EVENT_TYPE_META[ev.type].label],
        searchQuery,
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
      {/* Toolbar: Segments + Search + New Action */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1">
          {SEGMENTS.map((s) => {
            const active = segment === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setSegment(s.key)}
                className={`min-h-[36px] rounded-lg px-3.5 text-[13px] font-bold transition-colors ${
                  active
                    ? 'bg-white text-[#065F46] shadow-xs'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="অনুষ্ঠান খুঁজুন..."
            className="min-h-[42px] w-full rounded-xl border border-[#10231C]/10 bg-white pl-9 pr-9 text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#065F46] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="খোঁজ মুছুন"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#47635A]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {canManageEvents && (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            aria-label="নতুন অনুষ্ঠান"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#065F46] px-4 text-[13px] font-bold text-white hover:bg-[#047857]"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন অনুষ্ঠান</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Event List */}
      {loading ? (
        <SkeletonCards count={4} />
      ) : sorted.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#10231C]/10 bg-white px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
              <CalendarHeart className="h-4 w-4" />
            </span>
            <p className="text-sm font-bold text-[#10231C]">
              {searchQuery.trim() ? 'কোনো ফলাফল পাওয়া যায়নি' : 'কোনো অনুষ্ঠান নেই'}
            </p>
          </div>
          {searchQuery.trim() ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <X className="h-3.5 w-3.5" />
              <span>খোঁজ মুছুন</span>
            </button>
          ) : canManageEvents && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-[#065F46] px-3.5 text-xs font-bold text-white hover:bg-[#047857]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>নতুন অনুষ্ঠান</span>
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
            const evDate = ev.dateTime ? new Date(ev.dateTime) : null;
            const validDate = evDate && !Number.isNaN(evDate.getTime());

            return (
              <Link
                key={ev.id}
                to={`/events/${ev.id}`}
                className="flex h-full gap-3.5 overflow-hidden rounded-[16px] border border-[#10231C]/10 bg-white p-3.5 transition-colors hover:border-[#059669]/40"
              >
                {/* Date Tile or Cover Photo */}
                {cover ? (
                  <img
                    src={cover}
                    alt={ev.name}
                    referrerPolicy="no-referrer"
                    className="h-24 w-24 shrink-0 rounded-xl border border-[#10231C]/10 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-20 shrink-0 flex-col items-center justify-center rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] px-1 text-center">
                    {validDate ? (
                      <>
                        <span className="text-xl font-extrabold leading-none text-[#065F46] tabular-nums">
                          {evDate.toLocaleDateString('bn-BD', { day: 'numeric' })}
                        </span>
                        <span className="mt-1 text-[11px] font-bold text-[#10231C]">
                          {evDate.toLocaleDateString('bn-BD', { month: 'short' })}
                        </span>
                      </>
                    ) : (
                      <CalendarHeart className="h-6 w-6 text-[#065F46]" />
                    )}
                    <span className="mt-1.5 line-clamp-1 text-[10px] font-semibold text-[#47635A]">
                      {typeMeta.label}
                    </span>
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[10px] font-bold text-[#47635A]">
                      {typeMeta.label}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <h2 className="line-clamp-2 break-words text-[15px] font-bold leading-snug text-[#10231C]">
                    {ev.name}
                  </h2>

                  <p className="text-xs font-medium text-[#47635A] tabular-nums">
                    {formatMeetingDateTimeBnEn(ev.dateTime)}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-[#47635A]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#065F46]" />
                    <span className="truncate">{ev.place}</span>
                  </p>

                  {ev.budget > 0 ? (
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tabular-nums">
                        <span className="text-[#47635A]">
                          খরচ: <strong className="text-[#10231C]">{formatMoney(fin.expense)}</strong>
                        </span>
                        <span className="text-[#47635A]">বাজেট: {formatMoney(ev.budget)}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAF1EE]">
                        <div
                          className={`h-full rounded-full ${barTone.barClass}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  ) : (fin.income > 0 || fin.expense > 0) ? (
                    <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-bold tabular-nums">
                      <span className="text-[#065F46]">আয়: {formatMoney(fin.income)}</span>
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
