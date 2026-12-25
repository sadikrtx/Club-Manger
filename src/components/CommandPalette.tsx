import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarHeart,
  Megaphone,
  Search,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/format';

export interface CommandPaletteRoute {
  to: string;
  label: string;
  group: string;
  icon: LucideIcon;
}

export interface CommandPaletteMember {
  id: string;
  name: string;
  memberNumber?: string;
  mobile?: string;
}

export interface CommandPaletteNotice {
  id: string;
  title: string;
}

export interface CommandPaletteEvent {
  id: string;
  name: string;
}

export interface CommandPaletteSportHit {
  id: string;
  title: string;
  subtitle: string;
  to: string;
}

interface SearchHit {
  id: string;
  label: string;
  subtitle: string;
  to: string;
  section: string;
  icon: LucideIcon;
}

export function CommandPalette({
  open,
  onClose,
  routes,
  members,
  notices,
  events,
  sports,
}: {
  open: boolean;
  onClose: () => void;
  routes: CommandPaletteRoute[];
  members: CommandPaletteMember[];
  notices: CommandPaletteNotice[];
  events: CommandPaletteEvent[];
  sports: CommandPaletteSportHit[];
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const result: SearchHit[] = [];

    if (!q) {
      return routes.slice(0, 10).map((r) => ({
        id: `route-${r.to}`,
        label: r.label,
        subtitle: r.group,
        to: r.to,
        section: 'দ্রুত নেভিগেশন',
        icon: r.icon,
      }));
    }

    for (const r of routes) {
      if (
        r.label.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q) ||
        r.to.toLowerCase().includes(q)
      ) {
        result.push({
          id: `route-${r.to}`,
          label: r.label,
          subtitle: r.group,
          to: r.to,
          section: 'পৃষ্ঠা ও মেনু',
          icon: r.icon,
        });
      }
      if (result.length >= 6) break;
    }

    let memberCount = 0;
    for (const m of members) {
      if (
        m.name.toLowerCase().includes(q) ||
        (m.memberNumber || '').toLowerCase().includes(q) ||
        (m.mobile || '').includes(q)
      ) {
        result.push({
          id: `member-${m.id}`,
          label: m.name,
          subtitle: m.memberNumber ? `সদস্য নং ${m.memberNumber}` : 'সদস্য',
          to: `/members/${m.id}`,
          section: 'সদস্য',
          icon: Users,
        });
        memberCount += 1;
        if (memberCount >= 5) break;
      }
    }

    let noticeCount = 0;
    for (const n of notices) {
      if (n.title.toLowerCase().includes(q)) {
        result.push({
          id: `notice-${n.id}`,
          label: n.title,
          subtitle: 'নোটিশ',
          to: `/notices/${n.id}`,
          section: 'নোটিশ',
          icon: Megaphone,
        });
        noticeCount += 1;
        if (noticeCount >= 4) break;
      }
    }

    let eventCount = 0;
    for (const ev of events) {
      if (ev.name.toLowerCase().includes(q)) {
        result.push({
          id: `event-${ev.id}`,
          label: ev.name,
          subtitle: 'অনুষ্ঠান',
          to: `/events/${ev.id}`,
          section: 'অনুষ্ঠান',
          icon: CalendarHeart,
        });
        eventCount += 1;
        if (eventCount >= 4) break;
      }
    }

    let sportCount = 0;
    for (const sp of sports) {
      if (
        sp.title.toLowerCase().includes(q) ||
        sp.subtitle.toLowerCase().includes(q)
      ) {
        result.push({
          id: `sport-${sp.id}`,
          label: sp.title,
          subtitle: sp.subtitle,
          to: sp.to,
          section: 'খেলাধুলা',
          icon: Trophy,
        });
        sportCount += 1;
        if (sportCount >= 4) break;
      }
    }

    return result;
  }, [query, routes, members, notices, events, sports]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (hits.length === 0 ? 0 : (prev + 1) % hits.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          hits.length === 0 ? 0 : (prev - 1 + hits.length) % hits.length,
        );
      } else if (e.key === 'Enter' && hits[activeIndex]) {
        e.preventDefault();
        navigate(hits[activeIndex].to);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, hits, activeIndex, navigate, onClose]);

  if (!open) return null;

  return (
    <div
      className="backdrop-enter fixed inset-0 z-[90] flex items-start justify-center bg-[#071410]/45 px-4 pt-[10vh] backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="দ্রুত অনুসন্ধান"
    >
      <div className="sheet-enter w-full max-w-xl overflow-hidden rounded-[22px] border border-[#10231C]/12 bg-white shadow-2xl dark:border-emerald-200/18 dark:bg-[#0D221B]">
        <div className="flex items-center gap-3 border-b border-[#10231C]/8 px-4 py-3">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#059669]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="পৃষ্ঠা, সদস্য, নোটিশ, অনুষ্ঠান বা খেলা খুঁজুন..."
            className="h-9 flex-1 bg-transparent text-sm font-medium text-[#10231C] placeholder:text-[#47635A]/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-[#F3F6F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {hits.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-semibold text-[#10231C]">কিছু পাওয়া যায়নি</p>
              <p className="mt-1 text-xs text-[#47635A]">
                অন্য কোনো নাম, নম্বর বা মেনু শব্দ দিয়ে চেষ্টা করুন
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {hits.map((hit, idx) => {
                const Icon = hit.icon;
                const active = idx === activeIndex;
                const prevSection = idx > 0 ? hits[idx - 1].section : null;
                return (
                  <div key={hit.id}>
                    {hit.section !== prevSection && (
                      <p className="px-3 pb-1 pt-2 text-[11px] font-bold text-[#47635A]">
                        {hit.section}
                      </p>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        navigate(hit.to);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-900/50'
                          : 'text-[#10231C] hover:bg-[#F4F7F6]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F4F7F6] text-[#059669] dark:bg-emerald-950/70">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{hit.label}</span>
                          <span className="block truncate text-xs text-[#47635A]">{hit.subtitle}</span>
                        </span>
                      </span>
                      <ArrowRight
                        className={`h-4 w-4 shrink-0 transition-opacity ${
                          active ? 'opacity-100 text-[#059669]' : 'opacity-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#10231C]/8 bg-[#F4F7F6]/70 px-4 py-2 text-[11px] font-medium text-[#47635A] dark:bg-[#091A15]">
          <span>↑↓ নির্বাচন · Enter খুলুন · Esc বন্ধ</span>
          <span className="tabular-nums">{toBanglaDigits(hits.length)}টি ফলাফল</span>
        </div>
      </div>
    </div>
  );
}
