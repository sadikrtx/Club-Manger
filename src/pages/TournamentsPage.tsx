import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  ChevronRight,
  MapPin,
  Plus,
  Trophy,
  Users,
} from 'lucide-react';
import { TournamentFormSheet } from '../components/TournamentFormSheets';
import { useTournament } from '../context/TournamentContext';
import { formatDateBnEn } from '../lib/finance';
import {
  TOURNAMENT_FORMAT_META,
  TOURNAMENT_STATUS_META,
  TournamentStatus,
  calculateTournamentTable,
  getChampionFromFixtures,
} from '../types/tournament';

const SPORTS_TABS = [
  { key: 'upcoming', label: 'আসন্ন ম্যাচ', to: '/sports' },
  { key: 'results', label: 'ফলাফল', to: '/sports/results' },
  { key: 'players', label: 'খেলোয়াড়', to: '/sports/players' },
  { key: 'teams', label: 'দল', to: '/sports/teams' },
  { key: 'inventory', label: 'জিনিসপত্র', to: '/sports/inventory' },
  { key: 'tournaments', label: 'টুর্নামেন্ট', to: '/sports/tournaments' },
];

export function TournamentsPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const navigate = useNavigate();
  const {
    tournaments,
    loading,
    canEditTournament,
    getTeamsForTournament,
    getFixturesForTournament,
  } = useTournament();

  const [statusFilter, setStatusFilter] = useState<'all' | TournamentStatus>('all');
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return tournaments;
    return tournaments.filter((t) => t.status === statusFilter);
  }, [tournaments, statusFilter]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass-surface flex items-center justify-between gap-3 rounded-[22px] p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-[#10231C]">টুর্নামেন্ট</h1>
            <p className="truncate text-xs text-[#47635A]">
              দল এন্ট্রি, সূচি, পয়েন্ট টেবিল ও চ্যাম্পিয়ন
            </p>
          </div>
        </div>
        {canEditTournament && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full bg-orange-600 px-4 text-sm font-bold text-white shadow-md shadow-orange-600/20 hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন</span>
          </button>
        )}
      </div>

      {/* Sports Segment Navigation */}
      <div className="flex flex-wrap gap-2">
        {SPORTS_TABS.map((item) => {
          const active = item.key === 'tournaments';
          return (
            <Link
              key={item.key}
              to={item.to}
              className={`tap-scale inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-bold transition-colors ${
                active
                  ? 'bg-orange-600 text-white shadow-sm shadow-orange-600/20'
                  : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* Status Filter Chips */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all' as const, label: 'সব' },
          { key: TournamentStatus.ONGOING, label: 'চলমান' },
          { key: TournamentStatus.UPCOMING, label: 'আসন্ন' },
          { key: TournamentStatus.COMPLETED, label: 'সম্পন্ন' },
          { key: TournamentStatus.CANCELLED, label: 'বাতিল' },
        ].map((chip) => {
          const active = statusFilter === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => setStatusFilter(chip.key)}
              className={`tap-scale min-h-[40px] rounded-full px-3.5 text-xs font-bold ${
                active
                  ? 'bg-[#10231C] text-white'
                  : 'border border-white bg-white/80 text-[#47635A]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          লোড হচ্ছে…
        </div>
      ) : filtered.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-orange-100 text-orange-600">
            <Trophy className="h-7 w-7" />
          </div>
          <p className="text-base font-bold text-[#10231C]">
            এখনো কোনো টুর্নামেন্ট নেই
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
            {canEditTournament
              ? 'লিগ, নকআউট বা লিগ + নকআউট টুর্নামেন্ট তৈরি করতে নিচের বাটনে ট্যাপ করুন।'
              : 'ক্রীড়া সম্পাদক নতুন টুর্নামেন্ট তৈরি করলে এখানে দেখা যাবে।'}
          </p>
          {canEditTournament && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="tap-scale mt-4 inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-orange-600 px-5 text-sm font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>টুর্নামেন্ট তৈরি করুন</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((trn) => {
            const teams = getTeamsForTournament(trn.id);
            const fix = getFixturesForTournament(trn.id);
            const doneCount = fix.filter((f) => f.resultSaved || f.walkover).length;
            const tableRows = calculateTournamentTable(trn, teams, fix);
            const champ = getChampionFromFixtures(trn, fix, tableRows);
            const statusMeta = TOURNAMENT_STATUS_META[trn.status];

            return (
              <Link
                key={trn.id}
                to={`/sports/tournaments/${trn.id}`}
                className="list-card tap-scale block rounded-[22px] p-4 transition-colors hover:bg-white"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
                      {trn.sport}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#47635A]">
                      {TOURNAMENT_FORMAT_META[trn.format].shortLabel}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                <h2 className="mt-2.5 text-base font-bold leading-snug text-[#10231C]">
                  {trn.name}
                </h2>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#47635A]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3.5 w-3.5 text-orange-600" />
                    {teams.length} দল
                  </span>
                  <span className="tabular-nums">
                    ম্যাচ: {doneCount}/{fix.length}
                  </span>
                  {trn.startDate && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-orange-600" />
                      {formatDateBnEn(trn.startDate)}
                    </span>
                  )}
                </div>

                {trn.venue && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#47635A]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-600" />
                    <span className="truncate">{trn.venue}</span>
                  </p>
                )}

                {champ.championName && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 px-3 py-2 text-xs font-bold text-amber-900">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
                      <span className="truncate">চ্যাম্পিয়ন: {champ.championName}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" />
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <TournamentFormSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={(msg, created) => {
          onToast('success', msg);
          if (created) navigate(`/sports/tournaments/${created.id}`);
        }}
      />
    </div>
  );
}
