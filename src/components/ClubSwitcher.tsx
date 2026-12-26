import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Check, ChevronDown, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { ROLE_META, isClubRole } from '../lib/roles';
import { toBanglaDigits } from '../lib/format';
import { AccountStatus, ClubRole, OFFICIAL_CLUB_NAME_BN } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';

interface ClubSwitcherProps {
  compact?: boolean;
}

export function ClubSwitcher({ compact = false }: ClubSwitcherProps) {
  const navigate = useNavigate();
  const { profile, clubProfile } = useAuth();
  const { memberships, activeClubId, switchClub } = usePlatform();
  const [open, setOpen] = useState(false);

  const hasBanbaria =
    profile?.status === AccountStatus.APPROVED && Boolean(profile?.role);

  const items: Array<{ id: string; nameBn: string; role: ClubRole }> = [];
  if (hasBanbaria) {
    items.push({
      id: OWNER_CLUB_ID,
      nameBn: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
      role: isClubRole(profile?.role) ? profile.role : ClubRole.MEMBER,
    });
  }
  for (const m of memberships) {
    if (!items.some((x) => x.id === m.clubId)) {
      items.push({
        id: m.clubId,
        nameBn: m.clubNameBn,
        role: isClubRole(m.role) ? m.role : ClubRole.MEMBER,
      });
    }
  }

  if (items.length === 0) return null;
  const current = items.find((i) => i.id === activeClubId) || items[0];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`tap-scale flex w-full items-center justify-between gap-2 rounded-2xl border border-[#065F46]/15 bg-white/85 px-3 text-left shadow-sm hover:bg-white ${
          compact ? 'min-h-[38px] py-1.5' : 'min-h-[44px] py-2'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Building2 className="h-4 w-4 shrink-0 text-[#059669]" />
          <span className="truncate text-xs font-bold text-[#10231C]">
            {current.nameBn}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#47635A] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-2xl border border-[#065F46]/15 bg-white p-1.5 shadow-xl">
            <p className="px-2.5 py-1 text-[11px] font-bold text-[#47635A]">
              আমার ক্লাবসমূহ ({toBanglaDigits(items.length)})
            </p>
            <div className="max-h-56 space-y-0.5 overflow-y-auto">
              {items.map((club) => {
                const selected = club.id === current.id;
                const roleLabel = ROLE_META[club.role]?.label || 'সদস্য';
                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => {
                      switchClub(club.id);
                      setOpen(false);
                      navigate(club.id === OWNER_CLUB_ID ? '/home' : '/club-app');
                    }}
                    className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                      selected
                        ? 'bg-emerald-50 text-[#065F46]'
                        : 'text-[#10231C] hover:bg-slate-50'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold">{club.nameBn}</span>
                      <span className="block text-[11px] text-[#47635A]">{roleLabel}</span>
                    </span>
                    {selected && <Check className="h-4 w-4 shrink-0 text-[#059669]" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-1 space-y-1 border-t border-slate-100 pt-1">
              <Link
                to="/join"
                onClick={() => setOpen(false)}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#059669]/20 bg-white px-2.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>অন্য ক্লাবে যোগ দিন</span>
              </Link>
              <Link
                to="/create-club"
                onClick={() => setOpen(false)}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-50/80 px-2.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন ক্লাব খুলুন</span>
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
