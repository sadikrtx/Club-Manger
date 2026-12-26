import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Ban,
  Camera,
  Check,
  Clock,
  ExternalLink,
  History,
  MapPin,
  MessageSquareText,
  Pencil,
  Plus,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import {
  ExpenseRequestDetailSheet,
  ExpenseRequestFormSheet,
} from '../components/ExpenseRequestModals';
import { MatchFormSheet } from '../components/SportsFormSheets';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { useSms } from '../context/SmsContext';
import { useSports } from '../context/SportsContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { SmsRecipientGroup, SmsTemplateKey } from '../types/sms';
import { formatMoney } from '../lib/finance';
import { compressImageToDataUrl } from '../lib/image';
import { toEnglishDigits } from '../lib/members';
import { ClubRole } from '../types/club';
import {
  EXPENSE_REQUEST_STATUS_META,
  ExpenseRequestStatus,
  FINANCE_LIMITS,
  MoneyEntryStatus,
  MoneyEntryType,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import {
  MATCH_OUTCOME_META,
  MATCH_STATUS_META,
  MATCH_TYPE_META,
  MatchOutcome,
  MatchStatus,
  buildMatchDisplayTitle,
  getEffectiveMatchStatus,
  isCricketSport,
  isFootballSport,
  suggestOutcomeFromScores,
  type MatchPlayerStat,
  type MatchSquadEntry,
} from '../types/sports';

function formatMsBnEn(ms: number): string {
  if (!ms) return '';
  const dt = new Date(ms);
  const months = [
    'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
    'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
  ];
  const hh = dt.getHours();
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const period =
    hh >= 5 && hh < 12
      ? 'সকাল'
      : hh >= 12 && hh < 15
        ? 'দুপুর'
        : hh >= 15 && hh < 18
          ? 'বিকাল'
          : hh >= 18 && hh < 20
            ? 'সন্ধ্যা'
            : 'রাত';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${dt.getDate()} ${months[dt.getMonth()]} ${dt.getFullYear()}, ${period} ${h12}:${mm}`;
}

interface SportsMatchDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function SportsMatchDetailPage({ onToast }: SportsMatchDetailPageProps) {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { canSendDirect, canDraftOnly, applyQuickSend } = useSms();
  const {
    activePlayers,
    canEditSports,
    canAdminSports,
    getMatchById,
    updateMatchStatus,
    saveMatchSquad,
    saveMatchResult,
    loadMatchPhoto,
  } = useSports();
  const {
    entries,
    expenseRequests,
    canManageFinance,
    canRequestExpense,
    getFundName,
  } = useFinance();

  const match = matchId ? getMatchById(matchId) : undefined;
  const role = effectiveRole;
  const isSportsSec = role === ClubRole.SPORTS_SECRETARY;
  const canTagMoney = canManageFinance || (isSportsSec && canRequestExpense);

  // Sheets & modals
  const [editMatchOpen, setEditMatchOpen] = useState(false);
  const [statusSheetMode, setStatusSheetMode] = useState<MatchStatus.CANCELLED | MatchStatus.POSTPONED | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);

  const [squadOpen, setSquadOpen] = useState(false);
  const [draftSquad, setDraftSquad] = useState<MatchSquadEntry[]>([]);
  const [squadBusy, setSquadBusy] = useState(false);

  const [resultOpen, setResultOpen] = useState(false);
  const [ourScore, setOurScore] = useState('');
  const [opponentScore, setOpponentScore] = useState('');
  const [outcome, setOutcome] = useState<MatchOutcome>(MatchOutcome.WIN);
  const [outcomeTouched, setOutcomeTouched] = useState(false);
  const [motmId, setMotmId] = useState('');
  const [summary, setSummary] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [statsMap, setStatsMap] = useState<
    Record<string, { runs: string; wickets: string; goals: string }>
  >({});
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [resultBusy, setResultBusy] = useState(false);
  const [resultError, setResultError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [savedPhotoUrl, setSavedPhotoUrl] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Money sheets
  const [entryFormOpen, setEntryFormOpen] = useState(false);
  const [entryInitialType, setEntryInitialType] = useState<MoneyEntryType>(MoneyEntryType.EXPENSE);
  const [reqFormOpen, setReqFormOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [selectedReq, setSelectedReq] = useState<ExpenseRequestRecord | null>(null);

  // Load saved result photo
  useEffect(() => {
    if (!match?.id || !match.result?.hasPhoto) {
      setSavedPhotoUrl(null);
      return;
    }
    let active = true;
    void loadMatchPhoto(match.id).then((url) => {
      if (active) setSavedPhotoUrl(url);
    });
    return () => {
      active = false;
    };
  }, [match?.id, match?.result?.hasPhoto, loadMatchPhoto]);

  // Tagged finance entries & expense requests (single existing money system!)
  const matchEntries = useMemo(
    () =>
      match
        ? entries
            .filter((e) => e.matchId === match.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [entries, match],
  );

  const matchPendingRequests = useMemo(
    () =>
      match
        ? expenseRequests.filter(
            (r) =>
              r.matchId === match.id &&
              (r.status === ExpenseRequestStatus.PENDING ||
                r.status === ExpenseRequestStatus.APPROVED),
          )
        : [],
    [expenseRequests, match],
  );

  const moneySummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const e of matchEntries) {
      if (e.status !== MoneyEntryStatus.ACTIVE) continue;
      if (e.type === MoneyEntryType.EXPENSE) expense += e.amount;
      else if (
        e.type === MoneyEntryType.INCOME ||
        e.type === MoneyEntryType.DONATION
      ) {
        income += e.amount;
      }
    }
    return { income, expense, net: income - expense };
  }, [matchEntries]);

  const hasMoneyData = matchEntries.length > 0 || matchPendingRequests.length > 0;

  // Eligible players for squad selection
  const eligiblePlayers = useMemo(() => {
    if (!match) return [];
    const sKey = match.sport.trim().toLowerCase();
    return activePlayers
      .filter((p) => p.sport.trim().toLowerCase() === sKey)
      .sort((a, b) => {
        // Put players belonging to this match's team first
        const aInTeam = match.teamId && a.teamId === match.teamId ? 0 : 1;
        const bInTeam = match.teamId && b.teamId === match.teamId ? 0 : 1;
        if (aInTeam !== bInTeam) return aInTeam - bInTeam;
        return a.memberName.localeCompare(b.memberName);
      });
  }, [activePlayers, match]);

  // Suggest outcome when typing scores for new result
  useEffect(() => {
    if (!match || !resultOpen || outcomeTouched) return;
    const suggested = suggestOutcomeFromScores(match.sport, ourScore, opponentScore);
    if (suggested) setOutcome(suggested);
  }, [match, resultOpen, outcomeTouched, ourScore, opponentScore]);

  if (!match) {
    return (
      <div className="space-y-4">
        <Link
          to="/sports"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>খেলায় ফিরুন</span>
        </Link>
        <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          ম্যাচটি পাওয়া যায়নি।
        </div>
      </div>
    );
  }

  const effStatus = getEffectiveMatchStatus(match);
  const statusMeta = MATCH_STATUS_META[effStatus];
  const isCricket = isCricketSport(match.sport);
  const isFootball = isFootballSport(match.sport);
  const matchTitle = buildMatchDisplayTitle(match);
  const canEditSquad = match.resultSaved ? canAdminSports : canEditSports;
  const canSaveOrCorrectResult = match.resultSaved ? canAdminSports : canEditSports;

  const openSquadSheet = () => {
    setDraftSquad(match.squad.map((s) => ({ ...s })));
    setSquadOpen(true);
  };

  const togglePlayerInSquad = (playerId: string) => {
    const exists = draftSquad.some((s) => s.playerId === playerId);
    if (exists) {
      setDraftSquad((prev) => prev.filter((s) => s.playerId !== playerId));
      return;
    }
    const p = activePlayers.find((x) => x.id === playerId);
    if (!p) return;
    setDraftSquad((prev) => [
      ...prev,
      {
        playerId: p.id,
        memberId: p.memberId,
        playerName: p.memberName,
        jerseyNumber: p.jerseyNumber,
        position: p.position,
        role: 'xi',
        isCaptain: false,
      },
    ]);
  };

  const toggleSquadRole = (playerId: string) => {
    setDraftSquad((prev) =>
      prev.map((s) =>
        s.playerId === playerId ? { ...s, role: s.role === 'xi' ? 'sub' : 'xi' } : s,
      ),
    );
  };

  const toggleSquadCaptain = (playerId: string) => {
    setDraftSquad((prev) =>
      prev.map((s) => ({ ...s, isCaptain: s.playerId === playerId ? !s.isCaptain : false })),
    );
  };

  const handleSaveSquad = async () => {
    setSquadBusy(true);
    try {
      await saveMatchSquad(match, draftSquad);
      setSquadOpen(false);
      onToast('success', match.resultSaved ? 'স্কোয়াড সংশোধন করা হয়েছে।' : 'স্কোয়াড সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'স্কোয়াড সংরক্ষণ করা যায়নি।');
    } finally {
      setSquadBusy(false);
    }
  };

  const openResultSheet = () => {
    const prev = match.result;
    setOurScore(prev?.ourScore || '');
    setOpponentScore(prev?.opponentScore || '');
    setOutcome(prev?.outcome || MatchOutcome.WIN);
    setOutcomeTouched(Boolean(prev));
    setMotmId(prev?.manOfTheMatchPlayerId || '');
    setSummary(prev?.summary || '');
    setCorrectionReason('');
    setPhotoDataUrl(savedPhotoUrl);
    setPhotoChanged(false);
    setResultError(null);

    const map: Record<string, { runs: string; wickets: string; goals: string }> = {};
    for (const s of match.squad) {
      const existingStat = prev?.playerStats?.find((ps) => ps.playerId === s.playerId);
      map[s.playerId] = {
        runs: existingStat?.runs !== null && existingStat?.runs !== undefined ? String(existingStat.runs) : '',
        wickets:
          existingStat?.wickets !== null && existingStat?.wickets !== undefined
            ? String(existingStat.wickets)
            : '',
        goals: existingStat?.goals !== null && existingStat?.goals !== undefined ? String(existingStat.goals) : '',
      };
    }
    setStatsMap(map);
    setResultOpen(true);
  };

  const handlePhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setResultError(null);
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        FINANCE_LIMITS.RECEIPT_DATA_URL_MAX,
        720,
      );
      setPhotoDataUrl(dataUrl);
      setPhotoChanged(true);
    } catch (err) {
      setResultError(err instanceof Error ? err.message : 'ছবিটি নেওয়া যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSaveResult = async (e: FormEvent) => {
    e.preventDefault();
    setResultError(null);

    const parseOptionalNum = (raw: string): number | null => {
      const cleaned = toEnglishDigits(raw || '').trim();
      if (!cleaned) return null;
      const n = Number(cleaned);
      if (!Number.isFinite(n) || n < 0) return null;
      return Math.round(n);
    };

    const playerStats: MatchPlayerStat[] = match.squad
      .map((s) => {
        const row = statsMap[s.playerId];
        if (!row) return null;
        const runs = isCricket ? parseOptionalNum(row.runs) : null;
        const wickets = isCricket ? parseOptionalNum(row.wickets) : null;
        const goals = isFootball ? parseOptionalNum(row.goals) : null;
        if (runs === null && wickets === null && goals === null) return null;
        return { playerId: s.playerId, runs, wickets, goals };
      })
      .filter((x): x is MatchPlayerStat => x !== null);

    const motmEntry = match.squad.find((s) => s.playerId === motmId);

    setResultBusy(true);
    try {
      await saveMatchResult(match, {
        ourScore,
        opponentScore,
        outcome,
        manOfTheMatchPlayerId: motmEntry ? motmEntry.playerId : '',
        manOfTheMatchName: motmEntry ? motmEntry.playerName : '',
        summary,
        playerStats,
        photoDataUrl,
        photoChanged,
        correctionReason,
      });
      if (photoChanged) setSavedPhotoUrl(photoDataUrl);
      setResultOpen(false);
      onToast(
        'success',
        match.resultSaved ? 'ফলাফল সংশোধন করা হয়েছে।' : 'ম্যাচের ফলাফল সংরক্ষণ করা হয়েছে।',
      );
    } catch (err) {
      setResultError(err instanceof Error ? err.message : 'ফলাফল সংরক্ষণ করা যায়নি।');
    } finally {
      setResultBusy(false);
    }
  };

  const handleStatusConfirm = async () => {
    if (!statusSheetMode) return;
    if (!statusReason.trim()) {
      onToast('error', 'কারণ লেখা বাধ্যতামূলক।');
      return;
    }
    setStatusBusy(true);
    try {
      await updateMatchStatus(match, statusSheetMode, statusReason);
      setStatusSheetMode(null);
      setStatusReason('');
      onToast('success', `ম্যাচ "${MATCH_STATUS_META[statusSheetMode].label}" করা হয়েছে।`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'অবস্থা পরিবর্তন করা যায়নি।');
    } finally {
      setStatusBusy(false);
    }
  };

  const openAddMoney = (type: MoneyEntryType) => {
    if (canManageFinance) {
      setEntryInitialType(type);
      setEntryFormOpen(true);
    } else if (isSportsSec) {
      setReqFormOpen(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={match.resultSaved ? '/sports/results' : '/sports'}
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{match.resultSaved ? 'ফলাফল' : 'আসন্ন ম্যাচ'}</span>
        </Link>

        {canEditSports && (!match.resultSaved || canAdminSports) && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditMatchOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 text-sm font-semibold text-[#10231C]"
            >
              <Pencil className="h-4 w-4 text-emerald-600" />
              <span>সম্পাদনা</span>
            </button>
            {!match.resultSaved && effStatus !== MatchStatus.CANCELLED && (
              <button
                type="button"
                onClick={() => {
                  setStatusReason('');
                  setStatusSheetMode(MatchStatus.CANCELLED);
                }}
                aria-label="বাতিল করুন"
                className="tap-scale flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-700"
              >
                <Ban className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Match Header Card */}
      <div className="glass-surface rounded-[24px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
              {match.sport}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#47635A]">
              {MATCH_TYPE_META[match.matchType]?.label}
            </span>
          </div>
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <h1 className="mt-3 text-xl font-bold leading-snug text-[#10231C]">
          {match.teamName} <span className="font-normal text-[#47635A]">বনাম</span>{' '}
          {match.opponent}
        </h1>

        <div className="mt-2.5 space-y-1 text-sm text-[#47635A]">
          <p className="font-semibold tabular-nums">{formatMeetingDateTimeBnEn(match.dateTime)}</p>
          <p className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{match.venue}</span>
          </p>
        </div>

        {(effStatus === MatchStatus.CANCELLED || effStatus === MatchStatus.POSTPONED) &&
          match.statusReason && (
            <div className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {statusMeta.label} করার কারণ: {match.statusReason}
            </div>
          )}

        <div className="mt-3 flex flex-wrap gap-2">
          {match.teamId && (
            <Link
              to={`/sports/teams/${match.teamId}`}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 text-xs font-bold text-emerald-800"
            >
              <span>দলের পেজ</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
          {match.linkedNoticeId && (
            <Link
              to={`/notices/${match.linkedNoticeId}`}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 text-xs font-bold text-emerald-800"
            >
              <span>খেলা নোটিশ</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
          {(canSendDirect || canDraftOnly) && effStatus !== MatchStatus.CANCELLED && (
            <button
              type="button"
              onClick={() => {
                const squadMemberIds = Array.from(
                  new Set(match.squad.map((s) => s.memberId).filter(Boolean)),
                );
                applyQuickSend({
                  group: SmsRecipientGroup.MATCH_PLAYERS,
                  templateKey: SmsTemplateKey.MATCH_NEWS,
                  selectedMemberIds: squadMemberIds,
                  message: `ম্যাচ: ${match.teamName} বনাম ${match.opponent}। সময়: ${formatMeetingDateTimeBnEn(match.dateTime)}। স্থান: ${match.venue}। সময়মতো মাঠে উপস্থিত থাকুন।`,
                  contextLabel: `ম্যাচ: ${matchTitle}`,
                });
                navigate('/sms');
              }}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>খেলোয়াড়দের SMS করুন</span>
            </button>
          )}
          {!match.resultSaved &&
            canEditSports &&
            effStatus !== MatchStatus.POSTPONED &&
            effStatus !== MatchStatus.CANCELLED && (
              <button
                type="button"
                onClick={() => {
                  setStatusReason('');
                  setStatusSheetMode(MatchStatus.POSTPONED);
                }}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-800"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>স্থগিত করুন</span>
              </button>
            )}
        </div>
      </div>

      {/* Result Card */}
      {match.resultSaved && match.result ? (
        <div className="glass-surface overflow-hidden rounded-[24px] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-bold text-[#10231C]">ম্যাচের ফলাফল</h2>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                MATCH_OUTCOME_META[match.result.outcome].badgeBg
              } ${MATCH_OUTCOME_META[match.result.outcome].badgeText}`}
            >
              {MATCH_OUTCOME_META[match.result.outcome].label}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-2xl bg-white/90 p-3 border border-white">
              <p className="truncate text-xs font-semibold text-[#47635A]">{match.teamName}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#065F46]">
                {match.result.ourScore}
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 p-3 border border-white">
              <p className="truncate text-xs font-semibold text-[#47635A]">{match.opponent}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#10231C]">
                {match.result.opponentScore}
              </p>
            </div>
          </div>

          {match.result.manOfTheMatchName && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-900">
              <Award className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
              <span>ম্যান অব দ্য ম্যাচ: {match.result.manOfTheMatchName}</span>
            </div>
          )}

          {match.result.summary && (
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#47635A]">
              {match.result.summary}
            </p>
          )}

          {savedPhotoUrl && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="mt-3 block w-full overflow-hidden rounded-2xl"
            >
              <img
                src={savedPhotoUrl}
                alt="ম্যাচের ছবি"
                className="max-h-64 w-full object-cover"
              />
            </button>
          )}

          {canSaveOrCorrectResult && (
            <button
              type="button"
              onClick={openResultSheet}
              className="tap-scale mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-sm font-bold text-emerald-800"
            >
              <Pencil className="h-4 w-4" />
              <span>ফলাফল সংশোধন করুন</span>
            </button>
          )}

          {/* Visible Correction History */}
          {match.result.corrections?.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-[#10231C]/8 pt-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <History className="h-3.5 w-3.5" />
                <span>সংশোধনের ইতিহাস</span>
              </p>
              {match.result.corrections.map((c, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-amber-200 bg-amber-50/75 px-3 py-2 text-xs text-amber-950"
                >
                  <p className="font-semibold">
                    {c.changedByName} · {formatMsBnEn(c.changedAtMs)}
                  </p>
                  <p className="mt-0.5">কারণ: {c.reason}</p>
                  {c.summary && <p className="mt-0.5 text-[11px] opacity-85">{c.summary}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        canEditSports &&
        effStatus !== MatchStatus.CANCELLED && (
          <button
            type="button"
            onClick={openResultSheet}
            className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[22px] bg-emerald-600 text-base font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700"
          >
            <Trophy className="h-5 w-5" />
            <span>ফলাফল দিন</span>
          </button>
        )
      )}

      {/* Squad Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-emerald-600" />
            <h2 className="text-base font-bold text-[#10231C]">
              একাদশ / স্কোয়াড ({match.squad.length})
            </h2>
            {match.squadCorrected && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                সংশোধিত
              </span>
            )}
          </div>
          {canEditSquad && (
            <button
              type="button"
              onClick={openSquadSheet}
              className="tap-scale inline-flex min-h-[40px] items-center gap-1 rounded-full bg-emerald-100 px-3.5 text-xs font-bold text-emerald-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{match.squad.length > 0 ? 'পরিবর্তন' : 'নির্বাচন'}</span>
            </button>
          )}
        </div>

        {match.squad.length === 0 ? (
          <div className="list-card rounded-[22px] p-5 text-center text-xs text-[#47635A]">
            এখনো স্কোয়াড নির্বাচন করা হয়নি।
          </div>
        ) : (
          <div className="space-y-2">
            {match.squad.map((s) => {
              const stat = match.result?.playerStats?.find((ps) => ps.playerId === s.playerId);
              return (
                <Link
                  key={s.playerId}
                  to={`/sports/players/${s.playerId}`}
                  className="list-card tap-scale flex items-center justify-between gap-3 rounded-[18px] p-3 hover:bg-white"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold tabular-nums text-white">
                      {s.jerseyNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {s.playerName}
                        </p>
                        {s.isCaptain && (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            C
                          </span>
                        )}
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            s.role === 'sub'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {s.role === 'sub' ? 'বদলি' : 'একাদশ'}
                        </span>
                      </div>
                      {s.position && (
                        <p className="truncate text-[11px] text-[#47635A]">{s.position}</p>
                      )}
                    </div>
                  </div>

                  {stat && (
                    <div className="flex shrink-0 flex-wrap justify-end gap-1 text-[11px] font-bold tabular-nums">
                      {stat.runs !== null && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[#10231C]">
                          {stat.runs} রান
                        </span>
                      )}
                      {stat.wickets !== null && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[#10231C]">
                          {stat.wickets} উই.
                        </span>
                      )}
                      {stat.goals !== null && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[#10231C]">
                          {stat.goals} গোল
                        </span>
                      )}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Match Money Section — ONE money system, no clutter when empty */}
      {hasMoneyData ? (
        <div className="glass-surface space-y-3 rounded-[22px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-4.5 w-4.5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">ম্যাচের হিসাব</h2>
            </div>
            {canTagMoney && (
              <button
                type="button"
                onClick={() => openAddMoney(MoneyEntryType.EXPENSE)}
                className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-full bg-emerald-600 px-3 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>খরচ/আয়</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-emerald-50 p-2.5 border border-emerald-100">
              <p className="text-[11px] font-semibold text-emerald-800">মোট আয়</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700">
                {formatMoney(moneySummary.income)}
              </p>
            </div>
            <div className="rounded-2xl bg-rose-50 p-2.5 border border-rose-100">
              <p className="text-[11px] font-semibold text-rose-800">মোট ব্যয়</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-rose-700">
                {formatMoney(moneySummary.expense)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 p-2.5 border border-white">
              <p className="text-[11px] font-semibold text-[#47635A]">নিট</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-[#10231C]">
                {formatMoney(moneySummary.net)}
              </p>
            </div>
          </div>

          {matchPendingRequests.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-amber-800">
                অনুমোদনের অপেক্ষায় (পরিশোধের পর ব্যালেন্সে যুক্ত হবে)
              </p>
              {matchPendingRequests.map((req) => (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedReq(req)}
                  className="list-card tap-scale flex w-full items-center justify-between gap-2 rounded-2xl p-3 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          EXPENSE_REQUEST_STATUS_META[req.status].badgeBg
                        } ${EXPENSE_REQUEST_STATUS_META[req.status].badgeText}`}
                      >
                        {EXPENSE_REQUEST_STATUS_META[req.status].label}
                      </span>
                      <span className="truncate text-xs font-bold text-[#10231C]">
                        {req.category}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-[#47635A]">
                      {getFundName(req.fundId)} · {req.reason}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-amber-800">
                    {formatMoney(req.amount)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchEntries.length > 0 && (
            <div className="space-y-2">
              {matchEntries.map((entry) => (
                <EntryRowCard
                  key={entry.id}
                  entry={entry}
                  fundName={getFundName(entry.fundId)}
                  onClick={() => setSelectedEntry(entry)}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        canTagMoney && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openAddMoney(MoneyEntryType.EXPENSE)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-200 bg-white/90 px-4 text-xs font-bold text-[#065F46] shadow-xs"
            >
              <Wallet className="h-4 w-4" />
              <span>খরচ/আয় যোগ করুন</span>
            </button>
          </div>
        )
      )}

      {/* Edit Match Sheet */}
      <MatchFormSheet
        open={editMatchOpen}
        onClose={() => setEditMatchOpen(false)}
        editing={match}
        onSaved={(msg) => onToast('success', msg)}
      />

      {/* Cancel / Postpone Reason Sheet */}
      <BottomSheet
        open={Boolean(statusSheetMode)}
        onClose={() => !statusBusy && setStatusSheetMode(null)}
        title={
          statusSheetMode === MatchStatus.POSTPONED
            ? 'ম্যাচ স্থগিত করুন'
            : 'ম্যাচ বাতিল করুন'
        }
        subtitle="কারণ লিখুন — যুক্ত খেলা নোটিশটিও স্বয়ংক্রিয়ভাবে হালনাগাদ হবে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={statusBusy}
              onClick={() => setStatusSheetMode(null)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              disabled={statusBusy}
              onClick={() => void handleStatusConfirm()}
              className="tap-scale min-h-[48px] rounded-2xl bg-rose-600 text-sm font-bold text-white"
            >
              {statusBusy ? 'অপেক্ষা করুন…' : 'নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <textarea
          rows={3}
          value={statusReason}
          onChange={(e) => setStatusReason(e.target.value)}
          maxLength={300}
          placeholder="যেমন: বৃষ্টির কারণে মাঠ খেলার উপযোগী নয়"
          className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm text-[#10231C] focus:border-rose-500 focus:outline-none"
        />
      </BottomSheet>

      {/* Squad Picker Sheet */}
      <BottomSheet
        open={squadOpen}
        onClose={() => !squadBusy && setSquadOpen(false)}
        title="একাদশ / স্কোয়াড নির্বাচন"
        subtitle={
          match.resultSaved
            ? 'ফলাফল সংরক্ষণের পর পরিবর্তন করলে তা সংশোধিত হিসেবে দেখাবে।'
            : `${match.sport}-এর খেলোয়াড় বেছে নিন (একাদশ/বদলি ও অধিনায়ক)`
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={squadBusy}
              onClick={() => setSquadOpen(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={squadBusy}
              onClick={() => void handleSaveSquad()}
              className="tap-scale min-h-[48px] rounded-2xl bg-emerald-600 text-sm font-bold text-white"
            >
              {squadBusy ? 'সংরক্ষণ হচ্ছে…' : `সংরক্ষণ (${draftSquad.length})`}
            </button>
          </div>
        }
      >
        {eligiblePlayers.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#47635A]">
            {match.sport}-এর কোনো সক্রিয় খেলোয়াড় এখনো যুক্ত হয়নি।
          </p>
        ) : (
          <div className="space-y-2 pb-2">
            {eligiblePlayers.map((p) => {
              const entry = draftSquad.find((s) => s.playerId === p.id);
              const selected = Boolean(entry);
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-2.5 transition-colors ${
                    selected
                      ? 'border-emerald-400 bg-emerald-50/70'
                      : 'border-[#10231C]/10 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => togglePlayerInSquad(p.id)}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {p.memberName} (#{p.jerseyNumber})
                        </p>
                        {p.position && (
                          <p className="truncate text-[11px] text-[#47635A]">{p.position}</p>
                        )}
                      </div>
                    </div>
                  </button>

                  {entry && (
                    <div className="mt-2 flex items-center gap-2 pl-8">
                      <button
                        type="button"
                        onClick={() => toggleSquadRole(p.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          entry.role === 'sub'
                            ? 'bg-slate-200 text-slate-800'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {entry.role === 'sub' ? 'বদলি' : 'একাদশ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSquadCaptain(p.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          entry.isCaptain
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {entry.isCaptain ? 'অধিনায়ক ✓' : 'অধিনায়ক'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Result Entry / Correction Sheet */}
      <BottomSheet
        open={resultOpen}
        onClose={() => !resultBusy && !photoBusy && setResultOpen(false)}
        title={match.resultSaved ? 'ফলাফল সংশোধন করুন' : 'ফলাফল দিন'}
        subtitle="খেলোয়াড়ের পরিসংখ্যানই প্রোফাইলের মোট হিসাব তৈরি করবে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={resultBusy || photoBusy}
              onClick={() => setResultOpen(false)}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="sports-result-form"
              disabled={resultBusy || photoBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60"
            >
              {resultBusy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="sports-result-form" onSubmit={handleSaveResult} className="space-y-4 pb-2">
          {resultError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {resultError}
            </div>
          )}

          {match.resultSaved && (
            <div>
              <label htmlFor="res-reason" className="mb-1.5 block text-sm font-bold text-amber-900">
                সংশোধনের কারণ <span className="text-rose-600">*</span>
              </label>
              <input
                id="res-reason"
                type="text"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                maxLength={300}
                placeholder="যেমন: স্কোরশিট পুনরায় দেখে রাহিমের রান সংশোধন"
                className="min-h-[48px] w-full rounded-2xl border border-amber-300 bg-amber-50/50 px-4 text-sm text-[#10231C] focus:border-amber-600 focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="res-our" className="mb-1.5 block text-xs font-bold text-[#10231C]">
                আমাদের স্কোর ({match.teamName}) *
              </label>
              <input
                id="res-our"
                type="text"
                value={ourScore}
                onChange={(e) => setOurScore(e.target.value)}
                maxLength={60}
                placeholder={isFootball ? 'যেমন: 3' : 'যেমন: 185/6 (20 ওভার)'}
                className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-semibold tabular-nums text-[#10231C] focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="res-opp" className="mb-1.5 block text-xs font-bold text-[#10231C]">
                প্রতিপক্ষের স্কোর ({match.opponent}) *
              </label>
              <input
                id="res-opp"
                type="text"
                value={opponentScore}
                onChange={(e) => setOpponentScore(e.target.value)}
                maxLength={60}
                placeholder={isFootball ? 'যেমন: 1' : 'যেমন: 170/8 (20 ওভার)'}
                className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-semibold tabular-nums text-[#10231C] focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-semibold text-[#10231C]">ফলাফল</p>
            <div className="grid grid-cols-3 gap-2">
              {Object.values(MatchOutcome).map((o) => {
                const m = MATCH_OUTCOME_META[o];
                const active = outcome === o;
                return (
                  <button
                    key={o}
                    type="button"
                    onClick={() => {
                      setOutcome(o);
                      setOutcomeTouched(true);
                    }}
                    className={`tap-scale min-h-[46px] rounded-2xl border text-sm font-bold ${
                      active
                        ? o === MatchOutcome.WIN
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : o === MatchOutcome.LOSS
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-amber-500 bg-amber-500 text-white'
                        : 'border-[#10231C]/12 bg-white text-[#10231C]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {match.squad.length > 0 && (
            <>
              <div>
                <label htmlFor="res-motm" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                  ম্যান অব দ্য ম্যাচ (ঐচ্ছিক)
                </label>
                <select
                  id="res-motm"
                  value={motmId}
                  onChange={(e) => setMotmId(e.target.value)}
                  className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">নির্বাচন করুন…</option>
                  {match.squad.map((s) => (
                    <option key={s.playerId} value={s.playerId}>
                      #{s.jerseyNumber} {s.playerName}
                    </option>
                  ))}
                </select>
              </div>

              {(isCricket || isFootball) && (
                <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-xs font-bold text-emerald-900">
                    খেলোয়াড়ের পরিসংখ্যান (ঐচ্ছিক — ফাঁকা রাখলে হিসাব হবে না)
                  </p>
                  {match.squad.map((s) => {
                    const row = statsMap[s.playerId] || { runs: '', wickets: '', goals: '' };
                    return (
                      <div
                        key={s.playerId}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white p-2 border border-white"
                      >
                        <span className="min-w-0 flex-1 truncate text-xs font-bold text-[#10231C]">
                          #{s.jerseyNumber} {s.playerName}
                        </span>
                        {isCricket && (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={row.runs}
                              onChange={(e) =>
                                setStatsMap((prev) => ({
                                  ...prev,
                                  [s.playerId]: { ...row, runs: e.target.value },
                                }))
                              }
                              placeholder="রান"
                              className="w-16 rounded-xl border border-slate-200 px-2 py-1.5 text-center text-xs font-bold tabular-nums"
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              value={row.wickets}
                              onChange={(e) =>
                                setStatsMap((prev) => ({
                                  ...prev,
                                  [s.playerId]: { ...row, wickets: e.target.value },
                                }))
                              }
                              placeholder="উইকেট"
                              className="w-16 rounded-xl border border-slate-200 px-2 py-1.5 text-center text-xs font-bold tabular-nums"
                            />
                          </div>
                        )}
                        {isFootball && (
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row.goals}
                            onChange={(e) =>
                              setStatsMap((prev) => ({
                                ...prev,
                                [s.playerId]: { ...row, goals: e.target.value },
                              }))
                            }
                            placeholder="গোল"
                            className="w-16 rounded-xl border border-slate-200 px-2 py-1.5 text-center text-xs font-bold tabular-nums"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          <div>
            <label htmlFor="res-summary" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ম্যাচের সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)
            </label>
            <textarea
              id="res-summary"
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={1000}
              placeholder="যেমন: শেষ ওভারে দারুণ বোলিংয়ে জয় নিশ্চিত হয়েছে।"
              className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoPick}
              className="hidden"
            />
            {photoDataUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-white">
                <img src={photoDataUrl} alt="ফলাফলের ছবি" className="max-h-48 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(null);
                    setPhotoChanged(true);
                  }}
                  aria-label="ছবি সরান"
                  className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => photoInputRef.current?.click()}
                className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 text-sm font-semibold text-emerald-800"
              >
                <Camera className="h-4 w-4" />
                <span>{photoBusy ? 'ছবি প্রস্তুত হচ্ছে…' : 'ফলাফলের ছবি যোগ করুন (ঐচ্ছিক)'}</span>
              </button>
            )}
          </div>
        </form>
      </BottomSheet>

      {/* Money Sheets (reuse existing Prompts 3–4 sheets!) */}
      <EntryFormSheet
        open={entryFormOpen}
        onClose={() => setEntryFormOpen(false)}
        initialType={entryInitialType}
        defaultFundId="sports"
        presetMatchId={match.id}
        presetMatchName={matchTitle}
        onSaved={(msg) => onToast('success', msg)}
      />

      <ExpenseRequestFormSheet
        open={reqFormOpen}
        onClose={() => setReqFormOpen(false)}
        defaultFundId="sports"
        presetMatchId={match.id}
        presetMatchName={matchTitle}
        onSaved={(msg) => onToast('success', msg)}
      />

      <EntryDetailSheet
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onEdit={() => setSelectedEntry(null)}
        onToast={onToast}
      />

      <ExpenseRequestDetailSheet
        request={selectedReq}
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        onResubmit={() => setSelectedReq(null)}
        onToast={onToast}
      />

      {/* Full-screen photo lightbox */}
      {lightboxOpen && savedPhotoUrl && (
        <div
          className="backdrop-enter fixed inset-0 z-[60] flex items-center justify-center bg-black/92 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="বন্ধ করুন"
            className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={savedPhotoUrl}
            alt="ম্যাচের ছবি"
            className="max-h-[82dvh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
