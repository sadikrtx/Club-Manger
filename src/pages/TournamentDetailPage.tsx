import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Copy,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import {
  ExpenseRequestDetailSheet,
  ExpenseRequestFormSheet,
} from '../components/ExpenseRequestModals';
import {
  FixtureFormSheet,
  OutsideTeamFormSheet,
  TournamentFormSheet,
} from '../components/TournamentFormSheets';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { useGallery } from '../context/GalleryContext';
import { useSports } from '../context/SportsContext';
import { useTournament } from '../context/TournamentContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import { ClubRole } from '../types/club';
import { AwardRecipientType } from '../types/gallery';
import {
  EXPENSE_REQUEST_STATUS_META,
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import { isCricketSport, isFootballSport } from '../types/sports';
import {
  TOURNAMENT_FIXTURE_STATUS_META,
  TOURNAMENT_FORMAT_META,
  TOURNAMENT_STAGE_META,
  TOURNAMENT_STATUS_META,
  TournamentFormat,
  TournamentStatus,
  buildTournamentSummaryCopyText,
  calculateTournamentTable,
  calculateTournamentTopPerformers,
  getChampionFromFixtures,
  getFixtureTeamNameById,
  getFixtureWinnerEntryId,
  getTableRuleLabel,
  hasAnyFixtureResult,
  type TournamentAwards,
  type TournamentTeamEntryRecord,
} from '../types/tournament';
import { BanglaDateInput } from '../components/BanglaDateInput';

export type TournamentDetailTab = 'fixtures' | 'table' | 'teams' | 'awards';

export function TournamentDetailPage({
  tab,
  onToast,
}: {
  tab: TournamentDetailTab;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const { profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { activeTeams: clubSportsTeams } = useSports();
  const {
    entries,
    expenseRequests,
    canManageFinance,
    canRequestExpense,
    getFundName,
  } = useFinance();
  const {
    teamSecretsMap,
    canEditTournament,
    isCommittee,
    getTournamentById,
    getTeamsForTournament,
    getFixturesForTournament,
    addClubTeamToTournament,
    removeTeamFromTournament,
    generateLeagueFixtures,
    generateKnockoutFixtures,
    completeTournament,
    cancelTournament,
    postTournamentNotice,
  } = useTournament();
  const {
    isManager: canAddClubAwards,
    isTournamentAwardAdded,
    saveAward,
  } = useGallery();
  const [awardSyncKey, setAwardSyncKey] = useState<string | null>(null);

  const tournament = tournamentId ? getTournamentById(tournamentId) : undefined;
  const teams = tournament ? getTeamsForTournament(tournament.id) : [];
  const fixtures = tournament ? getFixturesForTournament(tournament.id) : [];

  const isSportsSec = effectiveRole === ClubRole.SPORTS_SECRETARY;
  const canRequestTournamentExpense = isSportsSec && canRequestExpense;

  // Sheet states
  const [editOpen, setEditOpen] = useState(false);
  const [clubTeamPickerOpen, setClubTeamPickerOpen] = useState(false);
  const [outsideSheetOpen, setOutsideSheetOpen] = useState(false);
  const [editingOutsideTeam, setEditingOutsideTeam] =
    useState<TournamentTeamEntryRecord | null>(null);
  const [fixtureFormOpen, setFixtureFormOpen] = useState(false);

  const [leagueGenOpen, setLeagueGenOpen] = useState(false);
  const [leagueSelectedIds, setLeagueSelectedIds] = useState<string[]>([]);
  const [doubleRound, setDoubleRound] = useState(false);
  const [leagueStartDate, setLeagueStartDate] = useState('');
  const [leagueVenue, setLeagueVenue] = useState('');
  const [genBusy, setGenBusy] = useState(false);

  const [knockoutConfirmOpen, setKnockoutConfirmOpen] = useState(false);
  const [koVenue, setKoVenue] = useState('');

  const [completeOpen, setCompleteOpen] = useState(false);
  const [bestPlayerName, setBestPlayerName] = useState('');
  const [bestPlayerNote, setBestPlayerNote] = useState('');
  const [postChampNotice, setPostChampNotice] = useState(true);
  const [completeBusy, setCompleteBusy] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  const [noticeBusy, setNoticeBusy] = useState(false);

  // Finance sheet states
  const [entryFormOpen, setEntryFormOpen] = useState(false);
  const [entryInitialType, setEntryInitialType] = useState<MoneyEntryType>(
    MoneyEntryType.INCOME,
  );
  const [entryFeeTargetTeam, setEntryFeeTargetTeam] =
    useState<TournamentTeamEntryRecord | null>(null);
  const [reqFormOpen, setReqFormOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [selectedReq, setSelectedReq] = useState<ExpenseRequestRecord | null>(null);

  const taggedEntries = useMemo(
    () =>
      tournament
        ? entries
            .filter((e) => e.tournamentId === tournament.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [entries, tournament],
  );

  const taggedRequests = useMemo(
    () =>
      tournament
        ? expenseRequests.filter(
            (r) =>
              r.tournamentId === tournament.id &&
              (r.status === ExpenseRequestStatus.PENDING ||
                r.status === ExpenseRequestStatus.APPROVED),
          )
        : [],
    [expenseRequests, tournament],
  );

  // Real accounts calculated strictly from ACTIVE moneyEntries
  const financeSummary = useMemo(() => {
    const teamPaidMap: Record<string, number> = {};
    let entryFeeCollected = 0;
    let totalIncome = 0;
    let totalExpense = 0;

    for (const e of taggedEntries) {
      if (e.status !== MoneyEntryStatus.ACTIVE) continue;
      if (e.type === MoneyEntryType.EXPENSE) {
        totalExpense += e.amount;
      } else if (
        e.type === MoneyEntryType.INCOME ||
        e.type === MoneyEntryType.DONATION
      ) {
        totalIncome += e.amount;
        if (e.tournamentTeamId || e.category === 'এন্ট্রি ফি') {
          entryFeeCollected += e.amount;
        }
        if (e.tournamentTeamId) {
          teamPaidMap[e.tournamentTeamId] =
            (teamPaidMap[e.tournamentTeamId] || 0) + e.amount;
        }
      }
    }

    const expectedTotalFee = (tournament?.entryFee || 0) * teams.length;
    const totalDue = Math.max(0, expectedTotalFee - entryFeeCollected);

    return {
      teamPaidMap,
      entryFeeCollected,
      expectedTotalFee,
      totalDue,
      totalIncome,
      totalExpense,
      net: totalIncome - totalExpense,
    };
  }, [taggedEntries, tournament?.entryFee, teams.length]);

  const tableRows = useMemo(
    () => (tournament ? calculateTournamentTable(tournament, teams, fixtures) : []),
    [tournament, teams, fixtures],
  );

  const topPerformers = useMemo(
    () => calculateTournamentTopPerformers(teams, fixtures),
    [teams, fixtures],
  );

  const champInfo = useMemo(
    () =>
      tournament
        ? getChampionFromFixtures(tournament, fixtures, tableRows)
        : {
            championTeamId: '',
            championName: '',
            runnerUpTeamId: '',
            runnerUpName: '',
            finalFixture: null,
            finalScoreText: '',
          },
    [tournament, fixtures, tableRows],
  );

  if (!tournament) {
    return (
      <div className="space-y-4">
        <Link
          to="/sports/tournaments"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>টুর্নামেন্টে ফিরুন</span>
        </Link>
        <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          টুর্নামেন্টটি পাওয়া যায়নি।
        </div>
      </div>
    );
  }

  const baseUrl = `/sports/tournaments/${tournament.id}`;
  const statusMeta = TOURNAMENT_STATUS_META[tournament.status];
  const isCricket = isCricketSport(tournament.sport);
  const isFootball = isFootballSport(tournament.sport);
  const anyResultExists = hasAnyFixtureResult(fixtures);
  const leagueFixtures = fixtures.filter((f) => f.stage === 'league');
  const koFixtures = fixtures.filter((f) => f.stage !== 'league');
  const allLeagueDone =
    leagueFixtures.length > 0 &&
    leagueFixtures.every(
      (f) => f.resultSaved || f.walkover || f.status === 'cancelled',
    );
  const completedCount = fixtures.filter((f) => f.resultSaved || f.walkover).length;
  const availableClubTeams = clubSportsTeams.filter(
    (ct) =>
      !teams.some((t) => t.teamKind === 'club' && t.clubTeamId === ct.id) &&
      ct.sport.trim().toLowerCase() === tournament.sport.trim().toLowerCase(),
  );
  const otherSportClubTeams = clubSportsTeams.filter(
    (ct) =>
      !teams.some((t) => t.teamKind === 'club' && t.clubTeamId === ct.id) &&
      ct.sport.trim().toLowerCase() !== tournament.sport.trim().toLowerCase(),
  );

  const openLeagueGenerator = () => {
    if (anyResultExists) {
      onToast(
        'error',
        'ইতিমধ্যেই ফলাফল সংরক্ষিত আছে — এখন সূচি নতুন করে তৈরি করা যাবে না। প্রয়োজনে ম্যানুয়ালি ম্যাচ যোগ করুন।',
      );
      return;
    }
    setLeagueSelectedIds(teams.map((t) => t.id));
    setDoubleRound(tournament.doubleRound);
    setLeagueStartDate(tournament.startDate || '');
    setLeagueVenue(tournament.venue || '');
    setLeagueGenOpen(true);
  };

  const handleGenerateLeague = async (e: FormEvent) => {
    e.preventDefault();
    const chosen = teams.filter((t) => leagueSelectedIds.includes(t.id));
    if (chosen.length < 2) {
      onToast('error', 'কমপক্ষে ২টি দল নির্বাচন করুন।');
      return;
    }
    setGenBusy(true);
    try {
      const count = await generateLeagueFixtures(tournament, chosen, {
        doubleRound,
        startDate: leagueStartDate,
        defaultVenue: leagueVenue,
      });
      onToast('success', `${count}টি লিগ ম্যাচের সূচি তৈরি করা হয়েছে।`);
      setLeagueGenOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সূচি তৈরি হয়নি।');
    } finally {
      setGenBusy(false);
    }
  };

  const handleGenerateKnockout = async () => {
    const qualifyCount =
      tournament.format === TournamentFormat.LEAGUE_KNOCKOUT
        ? tournament.qualifyCount || 4
        : teams.length >= 4
          ? 4
          : 2;

    let seeded: TournamentTeamEntryRecord[] = [];
    if (tournament.format === TournamentFormat.LEAGUE_KNOCKOUT && tableRows.length > 0) {
      seeded = tableRows
        .slice(0, qualifyCount)
        .map((r) => teams.find((t) => t.id === r.entryId))
        .filter((t): t is TournamentTeamEntryRecord => Boolean(t));
    } else {
      seeded = teams.slice(0, qualifyCount);
    }

    if (seeded.length < 2) {
      onToast('error', 'নকআউট তৈরি করতে কমপক্ষে ২টি দল প্রয়োজন।');
      return;
    }

    setGenBusy(true);
    try {
      const count = await generateKnockoutFixtures(
        tournament,
        seeded,
        koVenue || tournament.venue,
      );
      onToast('success', `নকআউট সূচি (${count}টি ম্যাচ) তৈরি হয়েছে।`);
      setKnockoutConfirmOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'নকআউট তৈরি করা যায়নি।');
    } finally {
      setGenBusy(false);
    }
  };

  const openCompleteSheet = () => {
    setBestPlayerName(
      tournament.awards?.bestPlayerName || topPerformers.topMotm[0]?.name || '',
    );
    setBestPlayerNote(tournament.awards?.bestPlayerNote || '');
    setPostChampNotice(true);
    setCompleteOpen(true);
  };

  const handleCompleteTournament = async (e: FormEvent) => {
    e.preventDefault();
    setCompleteBusy(true);
    try {
      const awards: TournamentAwards = {
        championTeamId: champInfo.championTeamId,
        championName: champInfo.championName,
        runnerUpTeamId: champInfo.runnerUpTeamId,
        runnerUpName: champInfo.runnerUpName,
        bestPlayerName: bestPlayerName.trim().slice(0, 120),
        bestPlayerNote: bestPlayerNote.trim().slice(0, 300),
        topRunsName: topPerformers.topRuns[0]?.name || '',
        topRunsValue: topPerformers.topRuns[0]
          ? String(topPerformers.topRuns[0].value)
          : '',
        topWicketsName: topPerformers.topWickets[0]?.name || '',
        topWicketsValue: topPerformers.topWickets[0]
          ? String(topPerformers.topWickets[0].value)
          : '',
        topGoalsName: topPerformers.topGoals[0]?.name || '',
        topGoalsValue: topPerformers.topGoals[0]
          ? String(topPerformers.topGoals[0].value)
          : '',
        finalizedAtMs: Date.now(),
      };
      const summaryText = buildTournamentSummaryCopyText(
        { ...tournament, awards },
        teams.length,
        completedCount,
        champInfo.championName,
        champInfo.runnerUpName,
        topPerformers,
        champInfo.finalScoreText,
      );
      await completeTournament(tournament, awards, postChampNotice, summaryText);
      onToast('success', 'টুর্নামেন্ট সম্পন্ন ও পুরস্কার সংরক্ষণ করা হয়েছে।');
      setCompleteOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সম্পন্ন করা যায়নি।');
    } finally {
      setCompleteBusy(false);
    }
  };

  const handleCopySummary = async () => {
    const text = buildTournamentSummaryCopyText(
      tournament,
      teams.length,
      completedCount,
      champInfo.championName || tournament.awards?.championName || '',
      champInfo.runnerUpName || tournament.awards?.runnerUpName || '',
      topPerformers,
      champInfo.finalScoreText,
    );
    try {
      await navigator.clipboard.writeText(text);
      onToast('success', 'টুর্নামেন্টের সারসংক্ষেপ কপি করা হয়েছে।');
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  const handlePostFixtureNotice = async () => {
    setNoticeBusy(true);
    try {
      const lines = [
        `${tournament.name} — সূচি ও সর্বশেষ তথ্য`,
        `খেলা: ${tournament.sport} · দল: ${teams.length} · ম্যাচ: ${fixtures.length}`,
      ];
      if (tournament.venue) lines.push(`মাঠ/স্থান: ${tournament.venue}`);
      if (champInfo.championName) {
        lines.push(`চ্যাম্পিয়ন: ${champInfo.championName}`);
      } else {
        const upcoming = fixtures
          .filter((f) => f.status === 'upcoming' && !f.resultSaved)
          .slice(0, 5);
        if (upcoming.length > 0) {
          lines.push('', 'আসন্ন ম্যাচ:');
          upcoming.forEach((f) => {
            const dt = f.dateTime ? formatMeetingDateTimeBnEn(f.dateTime) : 'তারিখ শীঘ্রই';
            lines.push(`• ${f.homeTeamName} বনাম ${f.awayTeamName} (${dt})`);
          });
        }
      }
      await postTournamentNotice(
        tournament,
        `${tournament.name} — আপডেট`,
        lines.join('\n'),
      );
      onToast('success', 'নোটিশ বোর্ডে পোস্ট করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'নোটিশ পোস্ট করা যায়নি।');
    } finally {
      setNoticeBusy(false);
    }
  };

  const handleCancelTournament = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelReason.trim()) {
      onToast('error', 'বাতিলের কারণ লিখুন।');
      return;
    }
    setCancelBusy(true);
    try {
      await cancelTournament(tournament, cancelReason);
      onToast('success', 'টুর্নামেন্ট বাতিল হিসেবে চিহ্নিত হয়েছে।');
      setCancelOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'বাতিল করা যায়নি।');
    } finally {
      setCancelBusy(false);
    }
  };

  const detailTabs: Array<{ key: TournamentDetailTab; label: string; to: string }> = [
    { key: 'fixtures', label: 'সূচি', to: baseUrl },
    { key: 'table', label: 'পয়েন্ট টেবিল', to: `${baseUrl}/table` },
    { key: 'teams', label: 'দল ও হিসাব', to: `${baseUrl}/teams` },
    { key: 'awards', label: 'পুরস্কার', to: `${baseUrl}/awards` },
  ];

  const renderFixtureCard = (f: (typeof fixtures)[number]) => {
    const fMeta = TOURNAMENT_FIXTURE_STATUS_META[f.status];
    const winnerId = getFixtureWinnerEntryId(f);
    const winnerName = getFixtureTeamNameById(f, winnerId);
    const isCorrected = Boolean(f.result?.corrections?.length);

    return (
      <Link
        key={f.id}
        to={`${baseUrl}/fixtures/${f.id}`}
        className="list-card tap-scale block rounded-[22px] p-4 transition-colors hover:bg-white"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              {f.stage === 'league'
                ? `রাউন্ড ${f.roundNumber}`
                : TOURNAMENT_STAGE_META[f.stage].label}
            </span>
            {f.walkover && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                ওয়াকওভার
              </span>
            )}
            {isCorrected && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                সংশোধিত
              </span>
            )}
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${fMeta.badgeBg} ${fMeta.badgeText}`}
          >
            {fMeta.label}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-[#10231C]">
            <span>{f.homeTeamName || 'নির্ধারিত হয়নি'}</span>{' '}
            <span className="text-xs font-extrabold text-emerald-600">VS</span>{' '}
            <span>{f.awayTeamName || 'নির্ধারিত হয়নি'}</span>
          </p>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]" />
        </div>

        {f.resultSaved && f.result && (
          <div className="mt-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 tabular-nums">
            <span>
              {f.result.homeScore} — {f.result.awayScore}
            </span>
            {winnerName ? (
              <span className="ml-2 font-semibold text-emerald-700">
                (জয়ী: {winnerName}
                {f.result.tieBreakNote ? ` · ${f.result.tieBreakNote}` : ''})
              </span>
            ) : f.result.outcome === 'draw' ? (
              <span className="ml-2 font-semibold text-amber-800">(ড্র)</span>
            ) : null}
          </div>
        )}

        {f.walkover && winnerName && (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
            ওয়াকওভার জয়ী: {winnerName}
          </p>
        )}

        {f.status === 'cancelled' && f.statusReason && (
          <p className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
            বাতিল: {f.statusReason}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#47635A]">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Calendar className="h-3.5 w-3.5 text-emerald-600" />
            {f.dateTime ? formatMeetingDateTimeBnEn(f.dateTime) : 'তারিখ নির্ধারিত হয়নি'}
          </span>
          {f.venue && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span className="truncate">{f.venue}</span>
            </span>
          )}
        </div>
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/sports/tournaments"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>সব টুর্নামেন্ট</span>
        </Link>
        {canEditTournament && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={noticeBusy}
              onClick={handlePostFixtureNotice}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 text-xs font-bold text-emerald-700 disabled:opacity-60"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>নোটিশ দিন</span>
            </button>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="tap-scale inline-flex min-h-[44px] w-[44px] items-center justify-center rounded-full border border-white bg-white/90 text-[#10231C]"
              aria-label="টুর্নামেন্ট সম্পাদনা"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Hero Card */}
      <section className="rounded-[26px] bg-gradient-to-br from-emerald-600 via-emerald-600 to-amber-600 p-5 text-white shadow-lg shadow-emerald-600/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
              {tournament.sport}
            </span>
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
              {TOURNAMENT_FORMAT_META[tournament.format].label}
            </span>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <h1 className="mt-3 text-xl font-bold leading-snug sm:text-2xl">
          {tournament.name}
        </h1>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-50">
          {tournament.startDate && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Calendar className="h-3.5 w-3.5" />
              শুরু: {formatDateBnEn(tournament.startDate)}
            </span>
          )}
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Users className="h-3.5 w-3.5" />
            {teams.length} দল · {completedCount}/{fixtures.length} ম্যাচ
          </span>
          {tournament.entryFee > 0 && (
            <span className="tabular-nums">
              এন্ট্রি ফি: {formatMoney(tournament.entryFee)}
            </span>
          )}
        </div>
        {tournament.venue && (
          <p className="mt-1.5 flex items-center gap-1 text-xs text-emerald-50">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{tournament.venue}</span>
          </p>
        )}
        {tournament.prizeText && (
          <p className="mt-2 rounded-2xl bg-white/15 px-3 py-2 text-xs font-semibold text-white">
            পুরস্কার: {tournament.prizeText}
          </p>
        )}
        {tournament.status === TournamentStatus.CANCELLED && tournament.cancelReason && (
          <p className="mt-2 rounded-2xl bg-rose-900/40 px-3 py-2 text-xs font-semibold text-white">
            বাতিলের কারণ: {tournament.cancelReason}
          </p>
        )}
      </section>

      {/* Champion Banner when available */}
      {(champInfo.championName || tournament.awards?.championName) && (
        <div className="flex items-center justify-between gap-3 rounded-[22px] border border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 p-4 shadow-xs">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-white shadow-sm">
              <Trophy className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-amber-700">চ্যাম্পিয়ন</p>
              <p className="truncate text-base font-bold text-amber-950">
                {champInfo.championName || tournament.awards?.championName}
              </p>
              {champInfo.finalScoreText && (
                <p className="text-xs font-semibold tabular-nums text-amber-800">
                  {champInfo.finalScoreText}
                </p>
              )}
            </div>
          </div>
          <Link
            to={`${baseUrl}/awards`}
            className="shrink-0 rounded-full bg-amber-500 px-3.5 py-2 text-xs font-bold text-white"
          >
            পুরস্কার
          </Link>
        </div>
      )}

      {/* Real Money Summary (Strictly from tagged Prompt 3 entries) */}
      <section className="list-card rounded-[22px] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-[#10231C]">
              হিসাব ({getFundName(tournament.fundId || 'sports')})
            </h2>
          </div>
          {canManageFinance && (
            <button
              type="button"
              onClick={() => {
                setEntryFeeTargetTeam(null);
                setEntryInitialType(MoneyEntryType.EXPENSE);
                setEntryFormOpen(true);
              }}
              className="tap-scale rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800"
            >
              + এন্ট্রি
            </button>
          )}
          {!canManageFinance && canRequestTournamentExpense && (
            <button
              type="button"
              onClick={() => setReqFormOpen(true)}
              className="tap-scale rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800"
            >
              + খরচের আবেদন
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl bg-emerald-50/90 p-3">
            <p className="text-[11px] font-semibold text-emerald-700">
              এন্ট্রি ফি সংগ্রহ
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-900">
              {formatMoney(financeSummary.entryFeeCollected)}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50/90 p-3">
            <p className="text-[11px] font-semibold text-amber-700">বাকি</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-amber-900">
              {formatMoney(financeSummary.totalDue)}
            </p>
          </div>
          <div className="rounded-2xl bg-rose-50/90 p-3">
            <p className="text-[11px] font-semibold text-rose-700">মোট খরচ</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-rose-900">
              {formatMoney(financeSummary.totalExpense)}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/90 p-3">
            <p className="text-[11px] font-semibold text-emerald-700">নিট</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-900">
              {formatMoney(financeSummary.net)}
            </p>
          </div>
        </div>
      </section>

      {/* URL-backed Sub-tabs */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-white bg-white/80 p-1.5">
        {detailTabs.map((t) => {
          const active = tab === t.key;
          return (
            <Link
              key={t.key}
              to={t.to}
              className={`tap-scale flex min-h-[44px] items-center justify-center rounded-xl px-1 text-center text-xs font-bold transition-colors ${
                active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>

      {/* TAB: FIXTURES */}
      {tab === 'fixtures' && (
        <div className="space-y-4">
          {canEditTournament && tournament.status !== TournamentStatus.CANCELLED && (
            <div className="flex flex-wrap gap-2">
              {tournament.format !== TournamentFormat.KNOCKOUT && (
                <button
                  type="button"
                  onClick={openLeagueGenerator}
                  className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-bold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>লিগ সূচি তৈরি</span>
                </button>
              )}
              {tournament.format !== TournamentFormat.LEAGUE && (
                <button
                  type="button"
                  onClick={() => {
                    setKoVenue(tournament.venue || '');
                    setKnockoutConfirmOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-500 px-4 text-xs font-bold text-white"
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>নকআউট তৈরি করুন</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFixtureFormOpen(true)}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 text-xs font-bold text-emerald-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ম্যানুয়াল ম্যাচ</span>
              </button>
            </div>
          )}

          {fixtures.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <p className="text-sm font-bold text-[#10231C]">এখনো কোনো ম্যাচ সূচি তৈরি হয়নি</p>
              <p className="mt-1 text-xs text-[#47635A]">
                {teams.length < 2
                  ? 'আগে "দল ও হিসাব" ট্যাব থেকে কমপক্ষে ২টি দল যুক্ত করুন।'
                  : canEditTournament
                    ? 'উপরের বাটন থেকে লিগ বা নকআউট সূচি তৈরি করুন।'
                    : 'ক্রীড়া সম্পাদক সূচি প্রকাশ করলে এখানে দেখা যাবে।'}
              </p>
              {teams.length < 2 && canEditTournament && (
                <Link
                  to={`${baseUrl}/teams`}
                  className="tap-scale mt-4 inline-flex min-h-[46px] items-center rounded-full bg-emerald-600 px-5 text-sm font-bold text-white"
                >
                  দল যুক্ত করুন
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {koFixtures.length > 0 && (
                <div className="space-y-2.5">
                  <h2 className="text-sm font-bold text-amber-800">নকআউট পর্ব</h2>
                  {koFixtures.map(renderFixtureCard)}
                </div>
              )}
              {leagueFixtures.length > 0 && (
                <div className="space-y-2.5">
                  <h2 className="text-sm font-bold text-[#10231C]">
                    লিগ পর্ব ({leagueFixtures.length} ম্যাচ)
                  </h2>
                  {leagueFixtures.map(renderFixtureCard)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: POINT TABLE & TOP PERFORMERS */}
      {tab === 'table' && (
        <div className="space-y-5">
          {tournament.format === TournamentFormat.KNOCKOUT ? (
            <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
              এটি নকআউট টুর্নামেন্ট — পয়েন্ট টেবিল প্রযোজ্য নয়। সূচি ট্যাবে নকআউট ম্যাচ দেখুন।
            </div>
          ) : tableRows.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
              এখনো কোনো দল যুক্ত করা হয়নি।
            </div>
          ) : (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#10231C]">পয়েন্ট টেবিল</h2>
                <span className="text-[11px] font-semibold text-[#47635A] tabular-nums">
                  জয় {tournament.pointsWin} · ড্র {tournament.pointsDraw} · হার{' '}
                  {tournament.pointsLoss}
                </span>
              </div>

              {/* Visual Standings Table (fits 360px cleanly with zero horizontal scroll) */}
              <div className="list-card overflow-hidden rounded-[22px]">
                <div className="grid grid-cols-[26px_minmax(0,1fr)_28px_28px_28px_28px_38px] items-center gap-1.5 bg-[#064E3B] px-3 py-2.5 text-[11px] font-bold text-emerald-50 sm:grid-cols-[34px_minmax(0,1fr)_38px_38px_38px_38px_46px_52px] sm:px-4">
                  <span className="text-center">#</span>
                  <span>দল</span>
                  <span className="text-center">ম্যা</span>
                  <span className="text-center">জ</span>
                  <span className="text-center">ড্র</span>
                  <span className="text-center">হা</span>
                  {isFootball ? (
                    <span className="hidden text-center sm:block">গো.পা</span>
                  ) : (
                    <span className="hidden text-center sm:block">ধরন</span>
                  )}
                  <span className="text-right">প.</span>
                </div>

                <div className="divide-y divide-[#10231C]/8">
                  {tableRows.map((row) => (
                    <div
                      key={row.entryId}
                      className={`grid grid-cols-[26px_minmax(0,1fr)_28px_28px_28px_28px_38px] items-center gap-1.5 px-3 py-3 text-xs sm:grid-cols-[34px_minmax(0,1fr)_38px_38px_38px_38px_46px_52px] sm:px-4 sm:text-sm ${
                        row.qualified
                          ? 'border-l-4 border-[#059669] bg-emerald-50/45'
                          : 'bg-white'
                      }`}
                    >
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold tabular-nums sm:h-7 sm:w-7 ${
                          row.qualified
                            ? 'bg-[#059669] text-white'
                            : 'bg-[#F3F6F5] text-[#47635A]'
                        }`}
                      >
                        {row.rank}
                      </span>

                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: row.color || '#059669' }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{row.teamName}</p>
                          {isFootball && (
                            <p className="text-[10px] font-semibold tabular-nums text-[#47635A] sm:hidden">
                              গো.পা {row.goalDiff >= 0 ? `+${row.goalDiff}` : row.goalDiff}
                            </p>
                          )}
                        </div>
                      </div>

                      <span className="text-center font-semibold tabular-nums text-[#10231C]">
                        {row.played}
                      </span>
                      <span className="text-center font-bold tabular-nums text-[#059669]">
                        {row.won}
                      </span>
                      <span className="text-center font-medium tabular-nums text-[#47635A]">
                        {row.drawn}
                      </span>
                      <span className="text-center font-medium tabular-nums text-rose-700">
                        {row.lost}
                      </span>
                      {isFootball ? (
                        <span className="hidden text-center text-xs font-semibold tabular-nums text-[#47635A] sm:block">
                          {row.goalDiff >= 0 ? `+${row.goalDiff}` : row.goalDiff}
                        </span>
                      ) : (
                        <span className="hidden text-center text-[11px] font-medium text-[#47635A] sm:block">
                          {row.teamKind === 'club' ? 'ক্লাব' : 'বাহির'}
                        </span>
                      )}
                      <span className="text-right text-base font-extrabold tabular-nums text-[#065F46] sm:text-lg">
                        {row.points}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#47635A]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#065F46]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                  সবুজ চিহ্নিত দলগুলো পরবর্তী রাউন্ডের যোগ্য
                </span>
                <span>{getTableRuleLabel(tournament.sport)}</span>
              </div>
            </section>
          )}

          {/* Top Performers */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#10231C]">সেরা পারফরমার (শীর্ষ 5)</h2>

            {isCricket && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TopListCard
                  title="সর্বোচ্চ রান"
                  unit="রান"
                  items={topPerformers.topRuns}
                />
                <TopListCard
                  title="সর্বোচ্চ উইকেট"
                  unit="উইকেট"
                  items={topPerformers.topWickets}
                />
              </div>
            )}

            {isFootball && (
              <TopListCard
                title="সর্বোচ্চ গোল"
                unit="গোল"
                items={topPerformers.topGoals}
              />
            )}

            <TopListCard
              title="ম্যান অব দ্য ম্যাচ"
              unit="বার"
              items={topPerformers.topMotm}
            />
          </section>
        </div>
      )}

      {/* TAB: TEAMS & ACCOUNTS */}
      {tab === 'teams' && (
        <div className="space-y-5">
          {canEditTournament && tournament.status !== TournamentStatus.CANCELLED && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setClubTeamPickerOpen(true)}
                className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 text-xs font-bold text-white"
              >
                <Shield className="h-4 w-4" />
                <span>ক্লাব দল যোগ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingOutsideTeam(null);
                  setOutsideSheetOpen(true);
                }}
                className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-white px-3 text-xs font-bold text-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>বাইরের দল যোগ</span>
              </button>
            </div>
          )}

          {teams.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
              এখনো কোনো দল এন্ট্রি করা হয়নি।
            </div>
          ) : (
            <div className="space-y-2.5">
              {teams.map((t) => {
                const paid = financeSummary.teamPaidMap[t.id] || 0;
                const due = Math.max(0, (tournament.entryFee || 0) - paid);
                const isPaid = tournament.entryFee <= 0 || due <= 0;
                const secret = isCommittee ? teamSecretsMap[t.id] : undefined;
                const hasFix = fixtures.some(
                  (f) => f.homeEntryId === t.id || f.awayEntryId === t.id,
                );

                return (
                  <div key={t.id} className="list-card rounded-[20px] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: t.color || '#EA580C' }}
                        >
                          <Shield className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-bold text-[#10231C]">
                            {t.name}
                          </p>
                          <p className="text-[11px] font-semibold text-[#47635A]">
                            {t.teamKind === 'club' ? 'ক্লাব দল' : 'বাইরের দল'}
                          </p>
                        </div>
                      </div>

                      {tournament.entryFee > 0 && (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isPaid
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {isPaid ? 'পরিশোধিত' : `বাকি ${formatMoney(due)}`}
                        </span>
                      )}
                    </div>

                    {/* Committee-ONLY outside captain details */}
                    {isCommittee && t.teamKind === 'outside' && secret && (secret.captainName || secret.captainMobile) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#47635A]">
                        {secret.captainName && (
                          <span>অধিনায়ক: <strong className="text-[#10231C]">{secret.captainName}</strong></span>
                        )}
                        {secret.captainMobile && (
                          <a
                            href={`tel:${secret.captainMobile}`}
                            className="inline-flex items-center gap-1 font-semibold tabular-nums text-emerald-700"
                          >
                            <Phone className="h-3 w-3" />
                            {secret.captainMobile}
                          </a>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {canManageFinance && tournament.entryFee > 0 && due > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEntryFeeTargetTeam(t);
                            setEntryInitialType(MoneyEntryType.INCOME);
                            setEntryFormOpen(true);
                          }}
                          className="tap-scale rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white"
                        >
                          এন্ট্রি ফি নিন ({formatMoney(due)})
                        </button>
                      )}
                      {canEditTournament && t.teamKind === 'outside' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOutsideTeam(t);
                            setOutsideSheetOpen(true);
                          }}
                          className="tap-scale rounded-full border border-[#10231C]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#47635A]"
                        >
                          সম্পাদনা
                        </button>
                      )}
                      {canEditTournament && !hasFix && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await removeTeamFromTournament(t, fixtures);
                              onToast('success', `"${t.name}" সরানো হয়েছে।`);
                            } catch (err) {
                              onToast(
                                'error',
                                err instanceof Error ? err.message : 'সরানো যায়নি।',
                              );
                            }
                          }}
                          className="tap-scale inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                        >
                          <Trash2 className="h-3 w-3" />
                          সরান
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pending expense requests */}
          {taggedRequests.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-[#10231C]">অপেক্ষমাণ খরচের আবেদন</h2>
              {taggedRequests.map((req) => {
                const meta = EXPENSE_REQUEST_STATUS_META[req.status];
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => setSelectedReq(req)}
                    className="list-card tap-scale flex w-full items-center justify-between gap-3 rounded-[18px] p-3.5 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#10231C]">
                        {req.reason}
                      </p>
                      <p className="text-xs text-[#47635A]">{req.category}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold tabular-nums text-[#10231C]">
                        {formatMoney(req.amount)}
                      </p>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </section>
          )}

          {/* Tagged Fund Entries */}
          <section className="space-y-2">
            <h2 className="text-sm font-bold text-[#10231C]">
              যুক্ত লেনদেন ({taggedEntries.length})
            </h2>
            {taggedEntries.length === 0 ? (
              <div className="list-card rounded-[20px] p-5 text-center text-xs text-[#47635A]">
                এই টুর্নামেন্টে এখনো কোনো আয় বা ব্যয় এন্ট্রি হয়নি।
              </div>
            ) : (
              taggedEntries.map((entry) => (
                <EntryRowCard
                  key={entry.id}
                  entry={entry}
                  fundName={getFundName(entry.fundId)}
                  onClick={() => setSelectedEntry(entry)}
                />
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB: AWARDS & FINAL */}
      {tab === 'awards' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-[24px] border border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50 to-amber-100 p-5 text-amber-950 shadow-sm">
            <div className="flex items-center gap-2 text-amber-700">
              <Trophy className="h-5 w-5" />
              <span className="text-xs font-bold">চ্যাম্পিয়ন ও পুরস্কার</span>
            </div>

            {champInfo.championName || tournament.awards?.championName ? (
              <div className="mt-3 space-y-2">
                <div>
                  <p className="text-xs font-semibold text-amber-800">চ্যাম্পিয়ন</p>
                  <p className="text-2xl font-extrabold text-amber-950">
                    {champInfo.championName || tournament.awards?.championName}
                  </p>
                </div>
                {(champInfo.runnerUpName || tournament.awards?.runnerUpName) && (
                  <p className="text-sm font-bold text-amber-900">
                    রানার্স-আপ:{' '}
                    {champInfo.runnerUpName || tournament.awards?.runnerUpName}
                  </p>
                )}
                {champInfo.finalScoreText && (
                  <p className="text-xs font-semibold tabular-nums text-amber-800">
                    ফাইনাল স্কোর: {champInfo.finalScoreText}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm font-semibold text-amber-900">
                ফাইনাল ম্যাচের ফলাফল সংরক্ষণ হলে চ্যাম্পিয়ন ও রানার্স-আপ স্বয়ংক্রিয়ভাবে এখানে দেখানো হবে।
              </p>
            )}
          </div>

          <div className="list-card space-y-3 rounded-[22px] p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#10231C]">
              <Award className="h-4 w-4 text-amber-600" />
              <span>অন্যান্য পুরস্কার</span>
            </h2>
            <AwardRow
              label="সেরা খেলোয়াড়"
              value={
                tournament.awards?.bestPlayerName ||
                topPerformers.topMotm[0]?.name ||
                'নির্ধারিত হয়নি'
              }
              note={tournament.awards?.bestPlayerNote}
            />
            {isCricket && (
              <>
                <AwardRow
                  label="সর্বোচ্চ রান"
                  value={
                    topPerformers.topRuns[0]
                      ? `${topPerformers.topRuns[0].name} (${topPerformers.topRuns[0].value})`
                      : 'রেকর্ড নেই'
                  }
                />
                <AwardRow
                  label="সর্বোচ্চ উইকেট"
                  value={
                    topPerformers.topWickets[0]
                      ? `${topPerformers.topWickets[0].name} (${topPerformers.topWickets[0].value})`
                      : 'রেকর্ড নেই'
                  }
                />
              </>
            )}
            {isFootball && (
              <AwardRow
                label="সর্বোচ্চ গোল"
                value={
                  topPerformers.topGoals[0]
                    ? `${topPerformers.topGoals[0].name} (${topPerformers.topGoals[0].value})`
                    : 'রেকর্ড নেই'
                }
              />
            )}
          </div>

          {canAddClubAwards && (() => {
            const champName = champInfo.championName || tournament.awards?.championName || '';
            const bestName = tournament.awards?.bestPlayerName || topPerformers.topMotm[0]?.name || '';
            const candidates: Array<{
              key: string;
              label: string;
              title: string;
              recipientType: AwardRecipientType;
              recipientName: string;
              note: string;
            }> = [];
            if (champName) {
              candidates.push({
                key: 'champion',
                label: `চ্যাম্পিয়ন: ${champName}`,
                title: `${tournament.name} — চ্যাম্পিয়ন`,
                recipientType: AwardRecipientType.TEAM,
                recipientName: champName,
                note: champInfo.finalScoreText ? `ফাইনাল স্কোর: ${champInfo.finalScoreText}` : '',
              });
            }
            if (bestName) {
              candidates.push({
                key: 'best_player',
                label: `সেরা খেলোয়াড়: ${bestName}`,
                title: `${tournament.name} — সেরা খেলোয়াড়`,
                recipientType: AwardRecipientType.TEAM,
                recipientName: bestName,
                note: tournament.awards?.bestPlayerNote || '',
              });
            }
            if (isCricket && topPerformers.topRuns[0]) {
              const p = topPerformers.topRuns[0];
              candidates.push({
                key: 'top_runs',
                label: `সর্বোচ্চ রান: ${p.name} (${p.value})`,
                title: `${tournament.name} — সর্বোচ্চ রান`,
                recipientType: AwardRecipientType.TEAM,
                recipientName: p.name,
                note: `${p.value} রান`,
              });
            }
            if (isCricket && topPerformers.topWickets[0]) {
              const p = topPerformers.topWickets[0];
              candidates.push({
                key: 'top_wickets',
                label: `সর্বোচ্চ উইকেট: ${p.name} (${p.value})`,
                title: `${tournament.name} — সর্বোচ্চ উইকেট`,
                recipientType: AwardRecipientType.TEAM,
                recipientName: p.name,
                note: `${p.value} উইকেট`,
              });
            }
            if (isFootball && topPerformers.topGoals[0]) {
              const p = topPerformers.topGoals[0];
              candidates.push({
                key: 'top_goals',
                label: `সর্বোচ্চ গোল: ${p.name} (${p.value})`,
                title: `${tournament.name} — সর্বোচ্চ গোল`,
                recipientType: AwardRecipientType.TEAM,
                recipientName: p.name,
                note: `${p.value} গোল`,
              });
            }
            if (candidates.length === 0) return null;
            return (
              <div className="list-card space-y-2 rounded-[22px] p-4">
                <p className="text-xs font-bold text-[#10231C]">
                  ক্লাবের পুরস্কার তালিকায় যোগ করুন (এক ট্যাপে)
                </p>
                {candidates.map((cand) => {
                  const added = isTournamentAwardAdded(tournament.id, cand.key);
                  return (
                    <div
                      key={cand.key}
                      className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/70 px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-amber-950">
                        {cand.label}
                      </span>
                      <button
                        type="button"
                        disabled={added || awardSyncKey === cand.key}
                        onClick={async () => {
                          setAwardSyncKey(cand.key);
                          try {
                            await saveAward({
                              title: cand.title,
                              recipientType: cand.recipientType,
                              recipientMemberId: '',
                              recipientName: cand.recipientName,
                              awardedDate: tournament.startDate || new Date().toISOString().slice(0, 10),
                              sourceLabel: tournament.name,
                              photoDataUrl: '',
                              linkedTournamentId: tournament.id,
                              linkedTournamentAwardKey: cand.key,
                              note: cand.note,
                            });
                            onToast('success', 'ক্লাবের পুরস্কার তালিকায় যোগ হয়েছে।');
                          } catch (err) {
                            onToast('error', err instanceof Error ? err.message : 'যোগ করা যায়নি।');
                          } finally {
                            setAwardSyncKey(null);
                          }
                        }}
                        className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                          added
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-60'
                        }`}
                      >
                        {added ? 'যুক্ত আছে' : awardSyncKey === cand.key ? 'যোগ হচ্ছে…' : '+ যোগ করুন'}
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          <button
            type="button"
            onClick={handleCopySummary}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-white text-sm font-bold text-amber-900"
          >
            <Copy className="h-4 w-4" />
            <span>সারসংক্ষেপ কপি করুন</span>
          </button>

          {canEditTournament &&
            tournament.status !== TournamentStatus.COMPLETED &&
            tournament.status !== TournamentStatus.CANCELLED && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={openCompleteSheet}
                  className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-bold text-white"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>টুর্নামেন্ট সম্পন্ন করুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCancelReason('');
                    setCancelOpen(true);
                  }}
                  className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 text-sm font-bold text-rose-700"
                >
                  বাতিল করুন
                </button>
              </div>
            )}
        </div>
      )}

      {/* SHEETS */}
      <TournamentFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        existing={tournament}
        onSaved={(msg) => onToast('success', msg)}
      />

      {/* Club Team Picker */}
      <BottomSheet
        open={clubTeamPickerOpen}
        onClose={() => setClubTeamPickerOpen(false)}
        title="ক্লাব দল নির্বাচন করুন"
        subtitle="Prompt 8-এ তৈরি করা দল থেকে যোগ করুন।"
      >
        <div className="space-y-2 pb-2">
          {availableClubTeams.length === 0 && otherSportClubTeams.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 p-5 text-center text-sm text-[#47635A]">
              যোগ করার মতো নতুন কোনো ক্লাব দল নেই।
            </div>
          ) : (
            <>
              {[...availableClubTeams, ...otherSportClubTeams].map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  onClick={async () => {
                    try {
                      await addClubTeamToTournament(tournament, ct);
                      onToast('success', `"${ct.name}" যুক্ত করা হয়েছে।`);
                      setClubTeamPickerOpen(false);
                    } catch (err) {
                      onToast(
                        'error',
                        err instanceof Error ? err.message : 'যোগ করা যায়নি।',
                      );
                    }
                  }}
                  className="tap-scale flex min-h-[54px] w-full items-center gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-4 text-left"
                >
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: ct.color || '#EA580C' }}
                  >
                    <Shield className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#10231C]">{ct.name}</p>
                    <p className="text-xs text-[#47635A]">{ct.sport}</p>
                  </div>
                </button>
              ))}
            </>
          )}
        </div>
      </BottomSheet>

      <OutsideTeamFormSheet
        open={outsideSheetOpen}
        onClose={() => {
          setOutsideSheetOpen(false);
          setEditingOutsideTeam(null);
        }}
        tournament={tournament}
        existing={editingOutsideTeam}
        existingSecret={
          editingOutsideTeam ? teamSecretsMap[editingOutsideTeam.id] || null : null
        }
        onSaved={(msg) => onToast('success', msg)}
      />

      <FixtureFormSheet
        open={fixtureFormOpen}
        onClose={() => setFixtureFormOpen(false)}
        tournament={tournament}
        teams={teams}
        onSaved={(msg) => onToast('success', msg)}
      />

      {/* League Generator Sheet */}
      <BottomSheet
        open={leagueGenOpen}
        onClose={() => {
          if (!genBusy) setLeagueGenOpen(false);
        }}
        title="লিগ সূচি তৈরি করুন"
        subtitle="নির্বাচিত দলগুলো একে অপরের সাথে খেলবে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setLeagueGenOpen(false)}
              disabled={genBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="league-gen-form"
              disabled={genBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60"
            >
              {genBusy ? 'তৈরি হচ্ছে…' : 'সূচি তৈরি করুন'}
            </button>
          </div>
        }
      >
        <form id="league-gen-form" onSubmit={handleGenerateLeague} className="space-y-4 pb-2">
          <div>
            <p className="mb-2 text-sm font-semibold text-[#10231C]">
              দল নির্বাচন করুন ({leagueSelectedIds.length})
            </p>
            <div className="space-y-1.5">
              {teams.map((t) => {
                const checked = leagueSelectedIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className={`flex min-h-[46px] cursor-pointer items-center gap-3 rounded-2xl border px-3.5 ${
                      checked
                        ? 'border-emerald-400 bg-emerald-50'
                        : 'border-[#10231C]/10 bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setLeagueSelectedIds((prev) =>
                          prev.includes(t.id)
                            ? prev.filter((id) => id !== t.id)
                            : [...prev, t.id],
                        )
                      }
                      className="h-4 w-4 accent-orange-600"
                    />
                    <span className="text-sm font-semibold text-[#10231C]">{t.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex min-h-[46px] cursor-pointer items-center gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-3.5">
            <input
              type="checkbox"
              checked={doubleRound}
              onChange={(e) => setDoubleRound(e.target.checked)}
              className="h-4 w-4 accent-orange-600"
            />
            <span className="text-sm font-semibold text-[#10231C]">
              ডাবল রাউন্ড (হোম / অ্যাওয়ে — দুইবার খেলা)
            </span>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lg-start" className="mb-1 block text-xs font-semibold text-[#47635A]">
                শুরুর তারিখ
              </label>
              <BanglaDateInput
                id="lg-start"
                value={leagueStartDate}
                onChange={(val) => setLeagueStartDate(val)}
                className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="lg-venue" className="mb-1 block text-xs font-semibold text-[#47635A]">
                মাঠ / স্থান
              </label>
              <input
                id="lg-venue"
                type="text"
                value={leagueVenue}
                onChange={(e) => setLeagueVenue(e.target.value)}
                placeholder="যেমন: বানবাড়িয়া মাঠ"
                className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
              />
            </div>
          </div>
        </form>
      </BottomSheet>

      {/* Knockout Confirm Sheet */}
      <BottomSheet
        open={knockoutConfirmOpen}
        onClose={() => {
          if (!genBusy) setKnockoutConfirmOpen(false);
        }}
        title="নকআউট তৈরি করুন"
        subtitle={
          tournament.format === TournamentFormat.LEAGUE_KNOCKOUT
            ? 'পয়েন্ট টেবিল থেকে সেরা দল নিয়ে সেমিফাইনাল (1 vs 4, 2 vs 3) ও ফাইনাল স্লট তৈরি হবে।'
            : 'নির্বাচিত দলগুলো নিয়ে নকআউট সেমিফাইনাল ও ফাইনাল তৈরি হবে।'
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setKnockoutConfirmOpen(false)}
              disabled={genBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={genBusy}
              onClick={handleGenerateKnockout}
              className="tap-scale min-h-[50px] rounded-2xl bg-amber-500 text-sm font-bold text-white disabled:opacity-60"
            >
              {genBusy ? 'তৈরি হচ্ছে…' : 'নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <div className="space-y-3 pb-2">
          {tournament.format === TournamentFormat.LEAGUE_KNOCKOUT && !allLeagueDone && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                লিগ পর্বের সব ম্যাচ এখনো শেষ হয়নি। তবুও বর্তমান পয়েন্ট টেবিল অনুযায়ী নকআউট তৈরি করতে চাইলে নিশ্চিত করুন।
              </p>
            </div>
          )}

          <div>
            <label htmlFor="ko-venue" className="mb-1 block text-xs font-semibold text-[#47635A]">
              মাঠ / স্থান
            </label>
            <input
              id="ko-venue"
              type="text"
              value={koVenue}
              onChange={(e) => setKoVenue(e.target.value)}
              placeholder="যেমন: বানবাড়িয়া উচ্চ বিদ্যালয় মাঠ"
              className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>

          <div className="rounded-2xl bg-slate-50 p-3 text-xs text-[#47635A]">
            {tableRows.length >= 4 && tournament.format === TournamentFormat.LEAGUE_KNOCKOUT ? (
              <div className="space-y-1 font-semibold text-[#10231C]">
                <p>সেমিফাইনাল ১: {tableRows[0].teamName} VS {tableRows[3].teamName}</p>
                <p>সেমিফাইনাল ২: {tableRows[1].teamName} VS {tableRows[2].teamName}</p>
              </div>
            ) : (
              <p>দল সংখ্যা অনুযায়ী সেমিফাইনাল/ফাইনাল ম্যাচ তৈরি হবে।</p>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Complete Tournament Sheet */}
      <BottomSheet
        open={completeOpen}
        onClose={() => {
          if (!completeBusy) setCompleteOpen(false);
        }}
        title="টুর্নামেন্ট সম্পন্ন করুন"
        subtitle="চ্যাম্পিয়ন ও রানার্স-আপ ফাইনাল ফলাফল থেকে স্বয়ংক্রিয়ভাবে নেওয়া হয়েছে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCompleteOpen(false)}
              disabled={completeBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="complete-trn-form"
              disabled={completeBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60"
            >
              {completeBusy ? 'সংরক্ষণ হচ্ছে…' : 'সম্পন্ন করুন'}
            </button>
          </div>
        }
      >
        <form id="complete-trn-form" onSubmit={handleCompleteTournament} className="space-y-3.5 pb-2">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">
            <p>চ্যাম্পিয়ন: {champInfo.championName || 'নির্ধারিত হয়নি'}</p>
            <p className="mt-0.5">রানার্স-আপ: {champInfo.runnerUpName || 'নির্ধারিত হয়নি'}</p>
          </div>

          <div>
            <label htmlFor="aw-bp" className="mb-1 block text-xs font-semibold text-[#10231C]">
              সেরা খেলোয়াড় (ম্যান অব দ্য টুর্নামেন্ট)
            </label>
            <input
              id="aw-bp"
              type="text"
              value={bestPlayerName}
              onChange={(e) => setBestPlayerName(e.target.value)}
              placeholder="যেমন: তানভীর হাসান"
              className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="aw-note" className="mb-1 block text-xs font-semibold text-[#10231C]">
              নোট (ঐচ্ছিক)
            </label>
            <input
              id="aw-note"
              type="text"
              value={bestPlayerNote}
              onChange={(e) => setBestPlayerNote(e.target.value)}
              placeholder="যেমন: পুরো টুর্নামেন্টে দারুণ অলরাউন্ড পারফরম্যান্স"
              className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm"
            />
          </div>

          <label className="flex min-h-[46px] cursor-pointer items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 px-3.5">
            <input
              type="checkbox"
              checked={postChampNotice}
              onChange={(e) => setPostChampNotice(e.target.checked)}
              className="h-4 w-4 accent-amber-600"
            />
            <span className="text-xs font-semibold text-[#10231C]">
              চ্যাম্পিয়ন ঘোষণা নোটিশ বোর্ডে পোস্ট করুন
            </span>
          </label>
        </form>
      </BottomSheet>

      {/* Cancel Tournament Sheet */}
      <BottomSheet
        open={cancelOpen}
        onClose={() => {
          if (!cancelBusy) setCancelOpen(false);
        }}
        title="টুর্নামেন্ট বাতিল করুন"
        subtitle="বাতিলের কারণ লেখা বাধ্যতামূলক।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              disabled={cancelBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="submit"
              form="cancel-trn-form"
              disabled={cancelBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 text-sm font-bold text-white disabled:opacity-60"
            >
              {cancelBusy ? 'হচ্ছে…' : 'বাতিল নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <form id="cancel-trn-form" onSubmit={handleCancelTournament} className="pb-2">
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="যেমন: বৈরী আবহাওয়ার কারণে বাতিল"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm"
          />
        </form>
      </BottomSheet>

      {/* Finance Modals */}
      <EntryFormSheet
        open={entryFormOpen}
        onClose={() => {
          setEntryFormOpen(false);
          setEntryFeeTargetTeam(null);
        }}
        initialType={entryInitialType}
        defaultFundId={tournament.fundId || 'sports'}
        presetAmount={entryFeeTargetTeam ? tournament.entryFee : undefined}
        presetTournamentId={tournament.id}
        presetTournamentName={tournament.name}
        presetTournamentTeamId={entryFeeTargetTeam?.id}
        presetTournamentTeamName={entryFeeTargetTeam?.name}
        presetCategory={entryFeeTargetTeam ? 'এন্ট্রি ফি' : undefined}
        presetPersonName={entryFeeTargetTeam?.name}
        presetNote={
          entryFeeTargetTeam ? `${tournament.name} — এন্ট্রি ফি` : undefined
        }
        onSaved={(msg) => onToast('success', msg)}
      />

      <ExpenseRequestFormSheet
        open={reqFormOpen}
        onClose={() => setReqFormOpen(false)}
        defaultFundId={tournament.fundId || 'sports'}
        presetTournamentId={tournament.id}
        presetTournamentName={tournament.name}
        onSaved={(msg) => onToast('success', msg)}
      />

      <EntryDetailSheet
        open={Boolean(selectedEntry)}
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        onEdit={() => setSelectedEntry(null)}
        onToast={onToast}
      />

      <ExpenseRequestDetailSheet
        open={Boolean(selectedReq)}
        request={selectedReq}
        onClose={() => setSelectedReq(null)}
        onResubmit={() => setSelectedReq(null)}
        onToast={onToast}
      />
    </div>
  );
}

function TopListCard({
  title,
  unit,
  items,
}: {
  title: string;
  unit: string;
  items: Array<{ playerId: string; name: string; teamName: string; value: number }>;
}) {
  return (
    <div className="list-card rounded-[20px] p-4">
      <h3 className="text-sm font-bold text-[#10231C]">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-[#47635A]">এখনো কোনো তথ্য রেকর্ড হয়নি।</p>
      ) : (
        <div className="mt-2.5 space-y-2">
          {items.map((item, idx) => (
            <div
              key={item.playerId}
              className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                    idx === 0
                      ? 'bg-amber-400 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#10231C]">
                    {item.name}
                  </p>
                  {item.teamName && (
                    <p className="truncate text-[10px] text-[#47635A]">
                      {item.teamName}
                    </p>
                  )}
                </div>
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-emerald-700">
                {item.value} {unit}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AwardRow({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-white/80 px-3 py-2.5">
      <span className="text-xs font-semibold text-[#47635A]">{label}</span>
      <div className="min-w-0 text-right">
        <p className="text-sm font-bold text-[#10231C]">{value}</p>
        {note && <p className="mt-0.5 text-[11px] text-[#47635A]">{note}</p>}
      </div>
    </div>
  );
}
