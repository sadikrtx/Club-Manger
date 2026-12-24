import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  UserMinus,
  UserRound,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { MatchFormSheet, TeamFormSheet } from '../components/SportsFormSheets';
import { useMembers } from '../context/MembersContext';
import { useSports } from '../context/SportsContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import {
  MATCH_OUTCOME_META,
  MATCH_STATUS_META,
  MatchStatus,
  buildMatchDisplayTitle,
  calculateTeamSummary,
  getEffectiveMatchStatus,
  type SportsPlayerRecord,
} from '../types/sports';

interface SportsTeamDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function SportsTeamDetailPage({ onToast }: SportsTeamDetailPageProps) {
  const { teamId } = useParams<{ teamId: string }>();
  const navigate = useNavigate();
  const { photoMap } = useMembers();
  const {
    activePlayers,
    matches,
    canEditSports,
    canAdminSports,
    getTeamById,
    getPlayerById,
    assignPlayerTeam,
    archiveTeam,
  } = useSports();

  const [editOpen, setEditOpen] = useState(false);
  const [matchSheetOpen, setMatchSheetOpen] = useState(false);
  const [addPlayerOpen, setAddPlayerOpen] = useState(false);
  const [moveConfirmPlayer, setMoveConfirmPlayer] = useState<SportsPlayerRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const team = teamId ? getTeamById(teamId) : undefined;

  const squadPlayers = useMemo(
    () =>
      team
        ? activePlayers.filter((p) => p.teamId === team.id)
        : [],
    [activePlayers, team],
  );

  const eligibleToAdd = useMemo(() => {
    if (!team) return [];
    const sKey = team.sport.trim().toLowerCase();
    return activePlayers.filter(
      (p) => p.sport.trim().toLowerCase() === sKey && p.teamId !== team.id,
    );
  }, [activePlayers, team]);

  const teamMatches = useMemo(
    () => (team ? matches.filter((m) => m.teamId === team.id) : []),
    [matches, team],
  );

  const upcomingMatches = useMemo(
    () =>
      teamMatches
        .filter((m) => !m.resultSaved && getEffectiveMatchStatus(m) !== MatchStatus.COMPLETED)
        .sort((a, b) => a.dateTime.localeCompare(b.dateTime)),
    [teamMatches],
  );

  const pastMatches = useMemo(
    () =>
      teamMatches
        .filter((m) => m.resultSaved || getEffectiveMatchStatus(m) === MatchStatus.COMPLETED)
        .sort((a, b) => b.dateTime.localeCompare(a.dateTime)),
    [teamMatches],
  );

  const summary = useMemo(
    () => (team ? calculateTeamSummary(team.id, matches) : { played: 0, wins: 0, losses: 0, draws: 0 }),
    [team, matches],
  );

  if (!team) {
    return (
      <div className="space-y-4">
        <Link
          to="/sports/teams"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>দলের তালিকায় ফিরুন</span>
        </Link>
        <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          দলটি পাওয়া যায়নি।
        </div>
      </div>
    );
  }

  const captain = team.captainPlayerId ? getPlayerById(team.captainPlayerId) : undefined;
  const viceCaptain = team.viceCaptainPlayerId
    ? getPlayerById(team.viceCaptainPlayerId)
    : undefined;

  const handleAssignPlayer = async (player: SportsPlayerRecord, skipConfirm = false) => {
    if (!skipConfirm && player.teamId && player.teamId !== team.id) {
      setAddPlayerOpen(false);
      setMoveConfirmPlayer(player);
      return;
    }
    setBusy(true);
    try {
      await assignPlayerTeam(player, team.id);
      setMoveConfirmPlayer(null);
      setAddPlayerOpen(false);
      onToast('success', `${player.memberName}-কে দলে যুক্ত করা হয়েছে।`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'দলে যুক্ত করা যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFromTeam = async (player: SportsPlayerRecord) => {
    setBusy(true);
    try {
      await assignPlayerTeam(player, '');
      onToast('success', `${player.memberName}-কে দল থেকে সরানো হয়েছে।`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সরানো যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveToggle = async () => {
    setBusy(true);
    try {
      await archiveTeam(team, !team.archived);
      onToast('success', team.archived ? 'দলটি পুনরায় সক্রিয় করা হয়েছে।' : 'দলটি সংরক্ষিত করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'কাজটি করা যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/sports/teams"
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>দল</span>
        </Link>

        <div className="flex items-center gap-2">
          {canEditSports && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 text-sm font-semibold text-[#10231C]"
            >
              <Pencil className="h-4 w-4 text-emerald-600" />
              <span>সম্পাদনা</span>
            </button>
          )}
          {canAdminSports && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleArchiveToggle()}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 text-sm font-semibold text-[#47635A]"
            >
              {team.archived ? (
                <>
                  <RotateCcw className="h-4 w-4 text-emerald-600" />
                  <span>ফেরান</span>
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4 text-amber-700" />
                  <span>সংরক্ষিত</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Team Hero Card */}
      <div className="glass-surface rounded-[24px] p-5">
        <div className="flex items-start gap-3.5">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
            style={{ backgroundColor: team.color || '#EA580C' }}
          >
            <Shield className="h-7 w-7" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words text-xl font-bold text-[#10231C]">{team.name}</h1>
              {team.archived && (
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                  সংরক্ষিত
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs font-semibold text-emerald-700">{team.sport}</p>
            {team.description && (
              <p className="mt-1.5 text-xs text-[#47635A]">{team.description}</p>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-2xl bg-white/85 px-3 py-2 border border-white">
            <p className="text-[#47635A]">অধিনায়ক</p>
            <p className="mt-0.5 truncate font-bold text-[#10231C]">
              {captain ? `${captain.memberName} (#${captain.jerseyNumber})` : 'নির্ধারিত নয়'}
            </p>
          </div>
          <div className="rounded-2xl bg-white/85 px-3 py-2 border border-white">
            <p className="text-[#47635A]">সহ-অধিনায়ক</p>
            <p className="mt-0.5 truncate font-bold text-[#10231C]">
              {viceCaptain ? `${viceCaptain.memberName} (#${viceCaptain.jerseyNumber})` : 'নির্ধারিত নয়'}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          <div className="rounded-2xl bg-white/85 p-2.5 border border-white">
            <p className="text-[10px] font-semibold text-[#47635A]">ম্যাচ</p>
            <p className="text-lg font-bold tabular-nums text-[#10231C]">{summary.played}</p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-2.5 border border-emerald-100">
            <p className="text-[10px] font-semibold text-emerald-800">জয়</p>
            <p className="text-lg font-bold tabular-nums text-emerald-700">{summary.wins}</p>
          </div>
          <div className="rounded-2xl bg-rose-50 p-2.5 border border-rose-100">
            <p className="text-[10px] font-semibold text-rose-800">হার</p>
            <p className="text-lg font-bold tabular-nums text-rose-700">{summary.losses}</p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-2.5 border border-amber-100">
            <p className="text-[10px] font-semibold text-amber-800">ড্র</p>
            <p className="text-lg font-bold tabular-nums text-amber-700">{summary.draws}</p>
          </div>
        </div>
      </div>

      {/* Squad Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold text-[#10231C]">
            দলের স্কোয়াড ({squadPlayers.length})
          </h2>
          {canEditSports && !team.archived && (
            <button
              type="button"
              onClick={() => setAddPlayerOpen(true)}
              className="tap-scale inline-flex min-h-[40px] items-center gap-1 rounded-full bg-emerald-600 px-3.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>খেলোয়াড় যোগ</span>
            </button>
          )}
        </div>

        {squadPlayers.length === 0 ? (
          <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
            এই দলে এখনো কোনো খেলোয়াড় যুক্ত হয়নি।
          </div>
        ) : (
          <div className="space-y-2">
            {squadPlayers.map((p) => {
              const photo = photoMap[p.memberId];
              const isCap = team.captainPlayerId === p.id;
              const isVc = team.viceCaptainPlayerId === p.id;
              return (
                <div
                  key={p.id}
                  className="list-card flex items-center gap-3 rounded-[20px] p-3"
                >
                  <Link
                    to={`/sports/players/${p.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    {photo ? (
                      <img
                        src={photo}
                        alt={p.memberName}
                        className="h-11 w-11 shrink-0 rounded-full border border-white object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700">
                        {p.memberName.slice(0, 1) || <UserRound className="h-4 w-4" />}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {p.memberName}
                        </p>
                        {isCap && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            অধিনায়ক
                          </span>
                        )}
                        {isVc && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            সহ-অধিনায়ক
                          </span>
                        )}
                      </div>
                      {p.position && (
                        <p className="truncate text-xs text-[#47635A]">{p.position}</p>
                      )}
                    </div>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold tabular-nums text-white">
                      {p.jerseyNumber}
                    </div>
                  </Link>
                  {canEditSports && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemoveFromTeam(p)}
                      aria-label="দল থেকে সরান"
                      className="tap-scale flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700"
                    >
                      <UserMinus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming Matches */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold text-[#10231C]">আসন্ন ম্যাচ</h2>
          {canEditSports && !team.archived && (
            <button
              type="button"
              onClick={() => setMatchSheetOpen(true)}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>ম্যাচ</span>
            </button>
          )}
        </div>
        {upcomingMatches.length === 0 ? (
          <div className="list-card rounded-[20px] p-5 text-center text-xs text-[#47635A]">
            এই দলের কোনো আসন্ন ম্যাচ নেই।
          </div>
        ) : (
          upcomingMatches.map((m) => (
            <Link
              key={m.id}
              to={`/sports/matches/${m.id}`}
              className="list-card tap-scale block rounded-[20px] p-4 hover:bg-white"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#10231C]">{buildMatchDisplayTitle(m)}</p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    MATCH_STATUS_META[getEffectiveMatchStatus(m)].badgeBg
                  } ${MATCH_STATUS_META[getEffectiveMatchStatus(m)].badgeText}`}
                >
                  {MATCH_STATUS_META[getEffectiveMatchStatus(m)].label}
                </span>
              </div>
              <p className="mt-1 text-xs tabular-nums text-[#47635A]">
                {formatMeetingDateTimeBnEn(m.dateTime)} · {m.venue}
              </p>
            </Link>
          ))
        )}
      </div>

      {/* Past Results */}
      {pastMatches.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="px-1 text-base font-bold text-[#10231C]">পূর্ববর্তী ফলাফল</h2>
          {pastMatches.map((m) => {
            const outMeta = m.result ? MATCH_OUTCOME_META[m.result.outcome] : null;
            return (
              <Link
                key={m.id}
                to={`/sports/matches/${m.id}`}
                className="list-card tap-scale block rounded-[20px] p-4 hover:bg-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#10231C]">{buildMatchDisplayTitle(m)}</p>
                  {outMeta && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${outMeta.badgeBg} ${outMeta.badgeText}`}
                    >
                      {outMeta.label}
                    </span>
                  )}
                </div>
                {m.result && (
                  <p className="mt-1 text-xs font-bold tabular-nums text-[#065F46]">
                    {m.result.ourScore} বনাম {m.result.opponentScore}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      )}

      {/* Add Player Sheet */}
      <BottomSheet
        open={addPlayerOpen}
        onClose={() => setAddPlayerOpen(false)}
        title="দলে খেলোয়াড় যুক্ত করুন"
        subtitle={`${team.sport}-এর খেলোয়াড় নির্বাচন করুন`}
      >
        {eligibleToAdd.length === 0 ? (
          <div className="py-6 text-center text-sm text-[#47635A]">
            যুক্ত করার মতো অন্য কোনো {team.sport} খেলোয়াড় নেই।
          </div>
        ) : (
          <div className="space-y-2 pb-2">
            {eligibleToAdd.map((p) => {
              const otherTeam = p.teamId ? getTeamById(p.teamId) : undefined;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAssignPlayer(p)}
                  className="list-card tap-scale flex w-full items-center justify-between gap-3 rounded-2xl p-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#10231C]">
                      {p.memberName} (#{p.jerseyNumber})
                    </p>
                    <p className="truncate text-xs text-[#47635A]">
                      {p.position || p.sport}
                      {otherTeam ? ` · বর্তমানে: ${otherTeam.name}` : ' · দল নেই'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    {otherTeam ? 'স্থানান্তর' : 'যুক্ত করুন'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Move Team Confirmation Sheet */}
      <BottomSheet
        open={Boolean(moveConfirmPlayer)}
        onClose={() => !busy && setMoveConfirmPlayer(null)}
        title="খেলোয়াড়কে দল পরিবর্তন করবেন?"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setMoveConfirmPlayer(null)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => moveConfirmPlayer && void handleAssignPlayer(moveConfirmPlayer, true)}
              className="tap-scale min-h-[48px] rounded-2xl bg-emerald-600 text-sm font-bold text-white"
            >
              {busy ? 'অপেক্ষা করুন…' : 'নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        {moveConfirmPlayer && (
          <p className="text-sm text-[#47635A]">
            <strong>{moveConfirmPlayer.memberName}</strong> বর্তমানে{' '}
            <strong>{getTeamById(moveConfirmPlayer.teamId)?.name || 'অন্য দলে'}</strong> আছেন।{' '}
            <strong>{team.name}</strong>-এ নিলে আগের দল থেকে সরে যাবেন। পুরোনো ম্যাচের স্কোয়াড
            অপরিবর্তিত থাকবে।
          </p>
        )}
      </BottomSheet>

      <TeamFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editing={team}
        onSaved={(msg) => onToast('success', msg)}
      />

      <MatchFormSheet
        open={matchSheetOpen}
        onClose={() => setMatchSheetOpen(false)}
        defaultSport={team.sport}
        defaultTeamId={team.id}
        onSaved={(msg, created) => {
          onToast('success', msg);
          if (created) navigate(`/sports/matches/${created.id}`);
        }}
      />
    </div>
  );
}
