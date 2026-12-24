import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Pencil,
  RotateCcw,
  Trash2,
  UserRound,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { PlayerFormSheet } from '../components/SportsFormSheets';
import { useMembers } from '../context/MembersContext';
import { useSports } from '../context/SportsContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import {
  MATCH_OUTCOME_META,
  MatchStatus,
  PLAYER_STATUS_META,
  buildMatchDisplayTitle,
  calculatePlayerTotals,
  isCricketSport,
  isFootballSport,
} from '../types/sports';

interface SportsPlayerProfilePageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function SportsPlayerProfilePage({ onToast }: SportsPlayerProfilePageProps) {
  const { playerId } = useParams<{ playerId: string }>();
  const navigate = useNavigate();
  const { photoMap } = useMembers();
  const {
    players,
    matches,
    canEditSports,
    getPlayerById,
    getTeamById,
    removePlayerFromSport,
    restorePlayer,
  } = useSports();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);

  const player = playerId ? getPlayerById(playerId) : undefined;

  const totals = useMemo(
    () => (player ? calculatePlayerTotals(player.id, matches) : null),
    [player, matches],
  );

  // Other sports for the same member
  const otherSportProfiles = useMemo(
    () =>
      player
        ? players.filter(
            (p) => p.memberId === player.memberId && p.id !== player.id && !p.removed,
          )
        : [],
    [player, players],
  );

  // Played matches for this player record
  const playedMatches = useMemo(() => {
    if (!player) return [];
    return matches
      .filter((m) => {
        if (!m.resultSaved || !m.result) return false;
        if (m.status === MatchStatus.CANCELLED || m.status === MatchStatus.POSTPONED) return false;
        return (
          m.squad.some((s) => s.playerId === player.id) ||
          Boolean(m.result.playerStats?.some((s) => s.playerId === player.id)) ||
          m.result.manOfTheMatchPlayerId === player.id
        );
      })
      .sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  }, [player, matches]);

  if (!player || !totals) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/sports/players')}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>খেলোয়াড় তালিকায় ফিরুন</span>
        </button>
        <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
          খেলোয়াড়টি পাওয়া যায়নি।
        </div>
      </div>
    );
  }

  const photo = photoMap[player.memberId];
  const team = player.teamId ? getTeamById(player.teamId) : undefined;
  const statusMeta = PLAYER_STATUS_META[player.status];
  const isCricket = isCricketSport(player.sport);
  const isFootball = isFootballSport(player.sport);

  const handleRemove = async () => {
    setBusy(true);
    try {
      await removePlayerFromSport(player);
      setConfirmRemove(false);
      onToast('success', 'খেলোয়াড়কে এই খেলা থেকে বাদ দেওয়া হয়েছে (পুরোনো ইতিহাস অক্ষুণ্ণ আছে)।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'কাজটি করা যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    setBusy(true);
    try {
      await restorePlayer(player);
      onToast('success', 'খেলোয়াড়কে পুনরায় সক্রিয় করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ফিরিয়ে আনা যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/sports/players"
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>খেলোয়াড়</span>
        </Link>

        {canEditSports && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 text-sm font-semibold text-[#10231C]"
            >
              <Pencil className="h-4 w-4 text-emerald-600" />
              <span>সম্পাদনা</span>
            </button>
            {player.removed ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRestore()}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-sm font-bold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                <span>ফেরান</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                aria-label="বাদ দিন"
                className="tap-scale flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Hero Profile Card */}
      <div className="glass-surface rounded-[24px] p-5">
        <div className="flex items-center gap-4">
          {photo ? (
            <img
              src={photo}
              alt={player.memberName}
              className="h-18 w-18 shrink-0 rounded-full border-2 border-white object-cover shadow-sm"
            />
          ) : (
            <div className="flex h-18 w-18 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700 border-2 border-white">
              {player.memberName.slice(0, 1) || <UserRound className="h-7 w-7" />}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words text-xl font-bold text-[#10231C]">
                {player.memberName}
              </h1>
              <span className="flex h-8 min-w-[32px] items-center justify-center rounded-full bg-emerald-600 px-2 text-sm font-bold tabular-nums text-white">
                {player.jerseyNumber}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                {player.sport}
              </span>
              {player.position && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#47635A]">
                  {player.position}
                </span>
              )}
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
              >
                {statusMeta.label}
              </span>
              {player.removed && (
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                  বাদ দেওয়া
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#47635A]">
              {team && (
                <Link
                  to={`/sports/teams/${team.id}`}
                  className="font-semibold text-emerald-700 underline underline-offset-2"
                >
                  দল: {team.name}
                </Link>
              )}
              <Link
                to={`/members/${player.memberId}`}
                className="font-medium text-[#065F46] underline underline-offset-2"
              >
                সদস্য প্রোফাইল দেখুন
              </Link>
            </div>
          </div>
        </div>

        {otherSportProfiles.length > 0 && (
          <div className="mt-4 border-t border-[#10231C]/8 pt-3">
            <p className="mb-1.5 text-xs font-semibold text-[#47635A]">অন্যান্য খেলা:</p>
            <div className="flex flex-wrap gap-1.5">
              {otherSportProfiles.map((op) => (
                <Link
                  key={op.id}
                  to={`/sports/players/${op.id}`}
                  className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800"
                >
                  {op.sport} (#{op.jerseyNumber})
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Honest Calculated Totals */}
      <div className="glass-surface rounded-[22px] p-4">
        <h2 className="text-sm font-bold text-[#10231C]">মোট পরিসংখ্যান (ম্যাচের ফলাফল থেকে)</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl bg-white/90 p-3 text-center border border-white">
            <p className="text-[11px] font-semibold text-[#47635A]">ম্যাচ খেলেছে</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#10231C]">
              {totals.matchesPlayed}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-3 text-center border border-emerald-100">
            <p className="text-[11px] font-semibold text-emerald-800">জয়</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-emerald-700">
              {totals.wins}
            </p>
          </div>
          <div className="rounded-2xl bg-rose-50 p-3 text-center border border-rose-100">
            <p className="text-[11px] font-semibold text-rose-800">হার</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-rose-700">
              {totals.losses}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-3 text-center border border-amber-100">
            <p className="text-[11px] font-semibold text-amber-800">ড্র</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-amber-700">
              {totals.draws}
            </p>
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl bg-emerald-50 p-3 text-center border border-emerald-100">
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
              <Award className="h-3.5 w-3.5" />
              <span>ম্যান অব দ্য ম্যাচ</span>
            </p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-emerald-700">
              {totals.motmCount}
            </p>
          </div>

          {isCricket && (
            <>
              <div className="rounded-2xl bg-white/90 p-3 text-center border border-white">
                <p className="text-[11px] font-semibold text-[#47635A]">মোট রান</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#065F46]">
                  {totals.hasRunsRecorded ? totals.totalRuns : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-white/90 p-3 text-center border border-white">
                <p className="text-[11px] font-semibold text-[#47635A]">মোট উইকেট</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#065F46]">
                  {totals.hasWicketsRecorded ? totals.totalWickets : '—'}
                </p>
              </div>
            </>
          )}

          {isFootball && (
            <div className="rounded-2xl bg-white/90 p-3 text-center border border-white">
              <p className="text-[11px] font-semibold text-[#47635A]">মোট গোল</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#065F46]">
                {totals.hasGoalsRecorded ? totals.totalGoals : '—'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Match History */}
      <div className="space-y-2.5">
        <h2 className="px-1 text-base font-bold text-[#10231C]">ম্যাচের ইতিহাস</h2>
        {playedMatches.length === 0 ? (
          <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
            এখনো কোনো সম্পন্ন ম্যাচে অংশ নেননি।
          </div>
        ) : (
          playedMatches.map((m) => {
            const outMeta = m.result ? MATCH_OUTCOME_META[m.result.outcome] : null;
            const stat = m.result?.playerStats?.find((s) => s.playerId === player.id);
            const isMotm = m.result?.manOfTheMatchPlayerId === player.id;
            return (
              <Link
                key={m.id}
                to={`/sports/matches/${m.id}`}
                className="list-card tap-scale block rounded-[20px] p-4 hover:bg-white"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#10231C]">{buildMatchDisplayTitle(m)}</p>
                  {outMeta && (
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${outMeta.badgeBg} ${outMeta.badgeText}`}
                    >
                      {outMeta.label}
                    </span>
                  )}
                </div>
                {m.result && (
                  <p className="mt-0.5 text-xs font-semibold tabular-nums text-[#065F46]">
                    {m.result.ourScore} বনাম {m.result.opponentScore}
                  </p>
                )}
                <p className="mt-0.5 text-[11px] tabular-nums text-[#47635A]">
                  {formatMeetingDateTimeBnEn(m.dateTime)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold tabular-nums">
                  {isMotm && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                      ম্যান অব দ্য ম্যাচ
                    </span>
                  )}
                  {stat && stat.runs !== null && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[#10231C]">
                      রান: {stat.runs}
                    </span>
                  )}
                  {stat && stat.wickets !== null && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[#10231C]">
                      উইকেট: {stat.wickets}
                    </span>
                  )}
                  {stat && stat.goals !== null && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[#10231C]">
                      গোল: {stat.goals}
                    </span>
                  )}
                </div>
              </Link>
            );
          })
        )}
      </div>

      <PlayerFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editing={player}
        onSaved={(msg) => onToast('success', msg)}
      />

      <BottomSheet
        open={confirmRemove}
        onClose={() => !busy && setConfirmRemove(false)}
        title="খেলোয়াড়কে বাদ দেবেন?"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmRemove(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRemove()}
              className="tap-scale min-h-[48px] rounded-2xl bg-rose-600 text-sm font-bold text-white"
            >
              {busy ? 'অপেক্ষা করুন…' : 'বাদ দিন'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#47635A]">
          <strong>{player.memberName}</strong>-কে {player.sport} থেকে বাদ দিলে নতুন স্কোয়াড
          তালিকায় আসবেন না, তবে পুরোনো সব ম্যাচের ইতিহাস ও পরিসংখ্যান অক্ষুণ্ণ থাকবে। সদস্য রেকর্ড
          পরিবর্তন হবে না।
        </p>
      </BottomSheet>
    </div>
  );
}
