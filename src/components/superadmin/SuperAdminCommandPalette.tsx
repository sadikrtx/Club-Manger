import { useEffect, useMemo, useState } from 'react';
import { Building2, Search, Users, X, type LucideIcon } from 'lucide-react';
import type { ClubRecord } from '../../types/platform';
import type { UserProfile } from '../../types/club';

interface PaletteNavItem {
  id: string;
  label: string;
  group: string;
  icon: LucideIcon;
}

interface Props {
  open: boolean;
  onClose: () => void;
  navItems: PaletteNavItem[];
  clubs: ClubRecord[];
  users: UserProfile[];
  onSelectTab: (tabId: string) => void;
  onSelectClub: (club: ClubRecord) => void;
}

export function SuperAdminCommandPalette({
  open,
  onClose,
  navItems,
  clubs,
  users,
  onSelectTab,
  onSelectClub,
}: Props) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const matchedTabs = useMemo(
    () =>
      navItems
        .filter((it) => !q || it.label.toLowerCase().includes(q) || it.group.toLowerCase().includes(q))
        .slice(0, 6),
    [navItems, q],
  );

  const matchedClubs = useMemo(
    () =>
      q
        ? clubs
            .filter(
              (c) =>
                (c.nameBn || '').toLowerCase().includes(q) ||
                (c.nameEn || '').toLowerCase().includes(q) ||
                (c.district || '').toLowerCase().includes(q) ||
                (c.presidentName || '').toLowerCase().includes(q),
            )
            .slice(0, 5)
        : [],
    [clubs, q],
  );

  const matchedUsers = useMemo(
    () =>
      q
        ? users
            .filter(
              (u) =>
                (u.name || '').toLowerCase().includes(q) ||
                (u.email || '').toLowerCase().includes(q),
            )
            .slice(0, 4)
        : [],
    [users, q],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-[#021712]/60 px-4 pt-16 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#10231C]/12 bg-white shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
        <div className="flex items-center gap-3 border-b border-[#10231C]/8 px-4 py-3.5 dark:border-white/10">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#059669] dark:text-emerald-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ট্যাব, ক্লাব বা ব্যবহারকারী খুঁজুন..."
            className="flex-1 bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/70 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="rounded-lg p-1 text-[#47635A] hover:bg-[#F4F7F6] dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-2">
          {matchedTabs.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-bold text-[#47635A] dark:text-slate-400">নেভিগেশন</p>
              {matchedTabs.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#ECFDF5] dark:hover:bg-emerald-500/15"
                  >
                    <span className="flex items-center gap-2.5 font-semibold text-[#10231C] dark:text-slate-100">
                      <Icon className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
                      {item.label}
                    </span>
                    <span className="text-[11px] text-[#47635A] dark:text-slate-400">{item.group}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchedClubs.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-bold text-[#47635A] dark:text-slate-400">ক্লাব</p>
              {matchedClubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectClub(c);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#ECFDF5] dark:hover:bg-emerald-500/15"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Building2 className="h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" />
                    <span className="truncate font-semibold text-[#10231C] dark:text-slate-100">{c.nameBn}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-[#47635A] dark:text-slate-400">{c.district || '—'}</span>
                </button>
              ))}
            </div>
          )}

          {matchedUsers.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-bold text-[#47635A] dark:text-slate-400">ব্যবহারকারী</p>
              {matchedUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => {
                    onSelectTab('users');
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#ECFDF5] dark:hover:bg-emerald-500/15"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Users className="h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" />
                    <span className="truncate font-semibold text-[#10231C] dark:text-slate-100">{u.name}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-[#47635A] dark:text-slate-400">{u.email}</span>
                </button>
              ))}
            </div>
          )}

          {matchedTabs.length === 0 && matchedClubs.length === 0 && matchedUsers.length === 0 && (
            <p className="py-6 text-center text-xs text-[#47635A] dark:text-slate-400">কোনো ফলাফল পাওয়া যায়নি।</p>
          )}
        </div>
      </div>
    </div>
  );
}
