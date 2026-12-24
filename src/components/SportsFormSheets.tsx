import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BottomSheet } from './BottomSheet';
import { useMembers } from '../context/MembersContext';
import {
  useSports,
  type MatchFormInput,
  type PlayerFormInput,
  type TeamFormInput,
} from '../context/SportsContext';
import { getDefaultFutureDateTime, getTodayLocalDate, isPastDateOrTime } from '../lib/datetime';
import { MemberStatus } from '../types/club';
import {
  DEFAULT_SPORTS,
  MATCH_STATUS_META,
  MATCH_TYPE_META,
  MatchStatus,
  MatchType,
  PLAYER_STATUS_META,
  POSITION_SUGGESTIONS,
  PlayerStatus,
  SPORTS_TEAM_COLORS,
  type SportsMatchRecord,
  type SportsPlayerRecord,
  type SportsTeamRecord,
} from '../types/sports';
import { BanglaDateInput } from './BanglaDateInput';

// ------------------------------------------------------------------
// PlayerFormSheet
// ------------------------------------------------------------------
export function PlayerFormSheet({
  open,
  onClose,
  editing = null,
  defaultSport = 'ক্রিকেট',
  defaultTeamId = '',
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing?: SportsPlayerRecord | null;
  defaultSport?: string;
  defaultTeamId?: string;
  onSaved: (message: string) => void;
}) {
  const { members } = useMembers();
  const { activeTeams, allSportNames, findJerseyConflict, savePlayer } = useSports();

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  const [memberId, setMemberId] = useState('');
  const [sport, setSport] = useState(defaultSport);
  const [customSport, setCustomSport] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [position, setPosition] = useState('');
  const [teamId, setTeamId] = useState(defaultTeamId);
  const [status, setStatus] = useState<PlayerStatus>(PlayerStatus.ACTIVE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setMemberId(editing.memberId);
      const isPreset = DEFAULT_SPORTS.includes(editing.sport as (typeof DEFAULT_SPORTS)[number]);
      setSport(isPreset ? editing.sport : '__custom__');
      setCustomSport(isPreset ? '' : editing.sport);
      setJerseyNumber(editing.jerseyNumber);
      setPosition(editing.position);
      setTeamId(editing.teamId || '');
      setStatus(editing.status);
    } else {
      setMemberId('');
      const isPreset = DEFAULT_SPORTS.includes(defaultSport as (typeof DEFAULT_SPORTS)[number]);
      setSport(isPreset ? defaultSport : '__custom__');
      setCustomSport(isPreset ? '' : defaultSport);
      setJerseyNumber('');
      setPosition('');
      setTeamId(defaultTeamId);
      setStatus(PlayerStatus.ACTIVE);
    }
    setSaving(false);
    setError(null);
  }, [open, editing, defaultSport, defaultTeamId]);

  const effectiveSport = sport === '__custom__' ? customSport.trim() : sport;
  const sportTeams = useMemo(
    () =>
      activeTeams.filter(
        (t) => t.sport.trim().toLowerCase() === effectiveSport.trim().toLowerCase(),
      ),
    [activeTeams, effectiveSport],
  );
  const suggestions = POSITION_SUGGESTIONS[effectiveSport] || [];

  const conflict = useMemo(
    () =>
      effectiveSport && jerseyNumber.trim()
        ? findJerseyConflict(effectiveSport, teamId, jerseyNumber, editing?.id)
        : undefined,
    [effectiveSport, teamId, jerseyNumber, editing?.id, findJerseyConflict],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosenMember = editing
      ? { id: editing.memberId, name: editing.memberName, memberNumber: editing.memberNumber }
      : activeMembers.find((m) => m.id === memberId);
    if (!chosenMember) {
      setError('তালিকা থেকে একজন সদস্য নির্বাচন করুন।');
      return;
    }
    if (!effectiveSport) {
      setError('খেলার নাম নির্বাচন বা লিখুন।');
      return;
    }
    if (!jerseyNumber.trim()) {
      setError('জার্সি নম্বর লিখুন।');
      return;
    }

    setSaving(true);
    try {
      const payload: PlayerFormInput = {
        memberId: chosenMember.id,
        memberName: chosenMember.name,
        memberNumber: chosenMember.memberNumber || '',
        sport: effectiveSport,
        jerseyNumber: jerseyNumber.trim(),
        position: position.trim(),
        teamId,
        status,
      };
      await savePlayer(payload, editing);
      onSaved(editing ? 'খেলোয়াড়ের তথ্য হালনাগাদ হয়েছে।' : 'নতুন খেলোয়াড় যুক্ত হয়েছে।');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => !saving && onClose()}
      title={editing ? 'খেলোয়াড় সম্পাদনা' : 'নতুন খেলোয়াড় যোগ করুন'}
      subtitle="বিদ্যমান সদস্য তালিকা থেকে নির্বাচন করুন — নাম বা ছবি নতুন করে লিখতে হবে না।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="sports-player-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="sports-player-form" onSubmit={handleSubmit} className="space-y-4 pb-2">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="plr-member" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            সদস্য নির্বাচন <span className="text-rose-600">*</span>
          </label>
          {editing ? (
            <div className="rounded-2xl border border-[#10231C]/10 bg-slate-50 px-4 py-3 text-sm font-bold text-[#10231C]">
              {editing.memberName}{' '}
              {editing.memberNumber && (
                <span className="font-normal text-[#47635A]">({editing.memberNumber})</span>
              )}
            </div>
          ) : (
            <select
              id="plr-member"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3.5 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            >
              <option value="">সদস্য বেছে নিন…</option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.memberNumber ? `(${m.memberNumber})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-sm font-semibold text-[#10231C]">
            খেলা <span className="text-rose-600">*</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...DEFAULT_SPORTS, ...allSportNames])).map((sp) => {
              const active =
                sport === sp || (sport === '__custom__' && customSport.trim() === sp);
              return (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    if (DEFAULT_SPORTS.includes(sp as (typeof DEFAULT_SPORTS)[number])) {
                      setSport(sp);
                      setCustomSport('');
                    } else {
                      setSport('__custom__');
                      setCustomSport(sp);
                    }
                    setTeamId('');
                  }}
                  className={`tap-scale min-h-[44px] rounded-full border px-4 text-sm font-semibold ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {sp}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setSport('__custom__');
                setCustomSport('');
                setTeamId('');
              }}
              className={`tap-scale min-h-[44px] rounded-full border px-4 text-sm font-semibold ${
                sport === '__custom__' && !allSportNames.includes(customSport.trim())
                  ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                  : 'border-dashed border-[#10231C]/25 bg-white text-[#47635A]'
              }`}
            >
              অন্যান্য
            </button>
          </div>
          {sport === '__custom__' && (
            <input
              type="text"
              value={customSport}
              onChange={(e) => setCustomSport(e.target.value)}
              maxLength={40}
              placeholder="যেমন: ব্যাডমিন্টন"
              className="mt-2 min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="plr-jersey" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              জার্সি নম্বর <span className="text-rose-600">*</span>
            </label>
            <input
              id="plr-jersey"
              type="text"
              inputMode="numeric"
              value={jerseyNumber}
              onChange={(e) => setJerseyNumber(e.target.value)}
              maxLength={6}
              placeholder="যেমন: 10"
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-bold tabular-nums text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="plr-status" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              অবস্থা
            </label>
            <select
              id="plr-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as PlayerStatus)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            >
              {Object.values(PlayerStatus).map((st) => (
                <option key={st} value={st}>
                  {PLAYER_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {conflict && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            জার্সি নম্বর {jerseyNumber.trim()} ইতিমধ্যেই {conflict.memberName}-এর নামে আছে।
          </div>
        )}

        <div>
          <label htmlFor="plr-pos" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            পজিশন
          </label>
          <input
            id="plr-pos"
            type="text"
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            maxLength={60}
            placeholder={
              effectiveSport === 'ফুটবল'
                ? 'যেমন: স্ট্রাইকার'
                : 'যেমন: অলরাউন্ডার'
            }
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => setPosition(sug)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                    position === sug
                      ? 'border-emerald-500 bg-emerald-100 text-emerald-900'
                      : 'border-[#10231C]/12 bg-white text-[#47635A]'
                  }`}
                >
                  {sug}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="plr-team" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            দল (ঐচ্ছিক)
          </label>
          <select
            id="plr-team"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3.5 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          >
            <option value="">দল নেই</option>
            {sportTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </form>
    </BottomSheet>
  );
}

// ------------------------------------------------------------------
// TeamFormSheet
// ------------------------------------------------------------------
export function TeamFormSheet({
  open,
  onClose,
  editing = null,
  defaultSport = 'ক্রিকেট',
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing?: SportsTeamRecord | null;
  defaultSport?: string;
  onSaved: (message: string, createdTeam?: SportsTeamRecord) => void;
}) {
  const { activePlayers, allSportNames, saveTeam } = useSports();

  const [name, setName] = useState('');
  const [sport, setSport] = useState(defaultSport);
  const [customSport, setCustomSport] = useState('');
  const [captainPlayerId, setCaptainPlayerId] = useState('');
  const [viceCaptainPlayerId, setViceCaptainPlayerId] = useState('');
  const [color, setColor] = useState<string>(SPORTS_TEAM_COLORS[0].value);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      const isPreset = DEFAULT_SPORTS.includes(editing.sport as (typeof DEFAULT_SPORTS)[number]);
      setSport(isPreset ? editing.sport : '__custom__');
      setCustomSport(isPreset ? '' : editing.sport);
      setCaptainPlayerId(editing.captainPlayerId || '');
      setViceCaptainPlayerId(editing.viceCaptainPlayerId || '');
      setColor(editing.color || SPORTS_TEAM_COLORS[0].value);
      setDescription(editing.description || '');
    } else {
      setName('');
      const isPreset = DEFAULT_SPORTS.includes(defaultSport as (typeof DEFAULT_SPORTS)[number]);
      setSport(isPreset ? defaultSport : '__custom__');
      setCustomSport(isPreset ? '' : defaultSport);
      setCaptainPlayerId('');
      setViceCaptainPlayerId('');
      setColor(SPORTS_TEAM_COLORS[0].value);
      setDescription('');
    }
    setSaving(false);
    setError(null);
  }, [open, editing, defaultSport]);

  const effectiveSport = sport === '__custom__' ? customSport.trim() : sport;
  const eligiblePlayers = useMemo(
    () =>
      activePlayers.filter(
        (p) => p.sport.trim().toLowerCase() === effectiveSport.trim().toLowerCase(),
      ),
    [activePlayers, effectiveSport],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('দলের নাম লিখুন।');
      return;
    }
    if (!effectiveSport) {
      setError('খেলার নাম লিখুন।');
      return;
    }
    setSaving(true);
    try {
      const payload: TeamFormInput = {
        name: name.trim(),
        sport: effectiveSport,
        captainPlayerId,
        viceCaptainPlayerId: viceCaptainPlayerId === captainPlayerId ? '' : viceCaptainPlayerId,
        color,
        description: description.trim(),
      };
      const result = await saveTeam(payload, editing);
      onSaved(editing ? 'দলের তথ্য হালনাগাদ হয়েছে।' : 'নতুন দল তৈরি হয়েছে।', result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'দল সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => !saving && onClose()}
      title={editing ? 'দল সম্পাদনা' : 'নতুন দল তৈরি করুন'}
      subtitle="দলের নাম, খেলা, অধিনায়ক ও জার্সির রঙ নির্ধারণ করুন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="sports-team-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="sports-team-form" onSubmit={handleSubmit} className="space-y-4 pb-2">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="team-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            দলের নাম <span className="text-rose-600">*</span>
          </label>
          <input
            id="team-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            placeholder="যেমন: বানবাড়িয়া জিনিয়াস ক্রিকেট দল"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-semibold text-[#10231C]">
            খেলা <span className="text-rose-600">*</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...DEFAULT_SPORTS, ...allSportNames])).map((sp) => {
              const active =
                sport === sp || (sport === '__custom__' && customSport.trim() === sp);
              return (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    if (DEFAULT_SPORTS.includes(sp as (typeof DEFAULT_SPORTS)[number])) {
                      setSport(sp);
                      setCustomSport('');
                    } else {
                      setSport('__custom__');
                      setCustomSport(sp);
                    }
                    setCaptainPlayerId('');
                    setViceCaptainPlayerId('');
                  }}
                  className={`tap-scale min-h-[44px] rounded-full border px-4 text-sm font-semibold ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {sp}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setSport('__custom__');
                setCustomSport('');
              }}
              className="tap-scale min-h-[44px] rounded-full border border-dashed border-[#10231C]/25 bg-white px-4 text-sm font-semibold text-[#47635A]"
            >
              অন্যান্য
            </button>
          </div>
          {sport === '__custom__' && (
            <input
              type="text"
              value={customSport}
              onChange={(e) => setCustomSport(e.target.value)}
              maxLength={40}
              placeholder="যেমন: ব্যাডমিন্টন"
              className="mt-2 min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="team-cap" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              অধিনায়ক
            </label>
            <select
              id="team-cap"
              value={captainPlayerId}
              onChange={(e) => setCaptainPlayerId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            >
              <option value="">নির্বাচন করুন…</option>
              {eligiblePlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.jerseyNumber} {p.memberName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="team-vc" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              সহ-অধিনায়ক (ঐচ্ছিক)
            </label>
            <select
              id="team-vc"
              value={viceCaptainPlayerId}
              onChange={(e) => setViceCaptainPlayerId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            >
              <option value="">নেই</option>
              {eligiblePlayers
                .filter((p) => p.id !== captainPlayerId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.jerseyNumber} {p.memberName}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">দলের রঙ / জার্সির রঙ</p>
          <div className="flex flex-wrap items-center gap-2.5">
            {SPORTS_TEAM_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                aria-label={c.label}
                title={c.label}
                className={`tap-scale h-10 w-10 rounded-full border-2 transition-transform ${
                  color === c.value ? 'scale-110 border-[#10231C] ring-2 ring-emerald-200' : 'border-white shadow-xs'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="team-desc" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            বিবরণ (ঐচ্ছিক)
          </label>
          <textarea
            id="team-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            placeholder="যেমন: গ্রামের প্রীতি ও চ্যালেঞ্জ ম্যাচের মূল দল"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </form>
    </BottomSheet>
  );
}

// ------------------------------------------------------------------
// MatchFormSheet
// ------------------------------------------------------------------
export function MatchFormSheet({
  open,
  onClose,
  editing = null,
  defaultSport = 'ক্রিকেট',
  defaultTeamId = '',
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing?: SportsMatchRecord | null;
  defaultSport?: string;
  defaultTeamId?: string;
  onSaved: (message: string, createdMatch?: SportsMatchRecord) => void;
}) {
  const { activeTeams, allSportNames, saveMatch } = useSports();

  const [sport, setSport] = useState(defaultSport);
  const [customSport, setCustomSport] = useState('');
  const [teamId, setTeamId] = useState(defaultTeamId);
  const [opponent, setOpponent] = useState('');
  const [date, setDate] = useState(() => getDefaultFutureDateTime(15).date);
  const [time, setTime] = useState('15:30');
  const [venue, setVenue] = useState('');
  const [matchType, setMatchType] = useState<MatchType>(MatchType.FRIENDLY);
  const [status, setStatus] = useState<MatchStatus>(MatchStatus.UPCOMING);
  const [statusReason, setStatusReason] = useState('');
  const [postNotice, setPostNotice] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const isPreset = DEFAULT_SPORTS.includes(editing.sport as (typeof DEFAULT_SPORTS)[number]);
      setSport(isPreset ? editing.sport : '__custom__');
      setCustomSport(isPreset ? '' : editing.sport);
      setTeamId(editing.teamId || '');
      setOpponent(editing.opponent);
      setDate(editing.dateTime.slice(0, 10) || getTodayLocalDate());
      setTime(editing.dateTime.slice(11, 16) || '15:30');
      setVenue(editing.venue);
      setMatchType(editing.matchType);
      setStatus(editing.status);
      setStatusReason(editing.statusReason || '');
      setPostNotice(Boolean(editing.linkedNoticeId));
    } else {
      const isPreset = DEFAULT_SPORTS.includes(defaultSport as (typeof DEFAULT_SPORTS)[number]);
      setSport(isPreset ? defaultSport : '__custom__');
      setCustomSport(isPreset ? '' : defaultSport);
      setTeamId(defaultTeamId);
      const def = getDefaultFutureDateTime(15);
      setOpponent('');
      setDate(def.date);
      setTime('15:30');
      setVenue('');
      setMatchType(MatchType.FRIENDLY);
      setStatus(MatchStatus.UPCOMING);
      setStatusReason('');
      setPostNotice(true);
    }
    setSaving(false);
    setError(null);
  }, [open, editing, defaultSport, defaultTeamId]);

  const effectiveSport = sport === '__custom__' ? customSport.trim() : sport;
  const sportTeams = useMemo(
    () =>
      activeTeams.filter(
        (t) => t.sport.trim().toLowerCase() === effectiveSport.trim().toLowerCase(),
      ),
    [activeTeams, effectiveSport],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!effectiveSport) {
      setError('খেলার নাম লিখুন।');
      return;
    }
    if (!opponent.trim()) {
      setError('প্রতিপক্ষ দলের নাম লিখুন।');
      return;
    }
    if (!date || !time) {
      setError('তারিখ ও সময় নির্বাচন করুন।');
      return;
    }
    if (!venue.trim()) {
      setError('মাঠ বা স্থান লিখুন।');
      return;
    }
    if (
      (status === MatchStatus.CANCELLED || status === MatchStatus.POSTPONED) &&
      !statusReason.trim()
    ) {
      setError('বাতিল বা স্থগিত করার কারণ লিখুন।');
      return;
    }

    const pickedTeam = sportTeams.find((t) => t.id === teamId);
    const payload: MatchFormInput = {
      sport: effectiveSport,
      teamId: pickedTeam ? pickedTeam.id : '',
      teamName: pickedTeam ? pickedTeam.name : 'ক্লাব দল',
      opponent: opponent.trim(),
      dateTime: `${date}T${time}`,
      venue: venue.trim(),
      matchType,
      status,
      manualStatus: Boolean(editing && status !== MatchStatus.UPCOMING),
      statusReason: statusReason.trim(),
      postNotice,
    };

    setSaving(true);
    try {
      const saved = await saveMatch(payload, editing);
      onSaved(editing ? 'ম্যাচের তথ্য হালনাগাদ হয়েছে।' : 'নতুন ম্যাচ যোগ করা হয়েছে।', saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ম্যাচ সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => !saving && onClose()}
      title={editing ? 'ম্যাচ সম্পাদনা' : 'নতুন ম্যাচ যোগ করুন'}
      subtitle="তারিখ, প্রতিপক্ষ ও মাঠ লিখে সংরক্ষণ করুন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="sports-match-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="sports-match-form" onSubmit={handleSubmit} className="space-y-4 pb-2">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        <div>
          <p className="mb-1.5 text-sm font-semibold text-[#10231C]">
            খেলা <span className="text-rose-600">*</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...DEFAULT_SPORTS, ...allSportNames])).map((sp) => {
              const active =
                sport === sp || (sport === '__custom__' && customSport.trim() === sp);
              return (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    if (DEFAULT_SPORTS.includes(sp as (typeof DEFAULT_SPORTS)[number])) {
                      setSport(sp);
                      setCustomSport('');
                    } else {
                      setSport('__custom__');
                      setCustomSport(sp);
                    }
                    setTeamId('');
                  }}
                  className={`tap-scale min-h-[44px] rounded-full border px-4 text-sm font-semibold ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {sp}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setSport('__custom__');
                setCustomSport('');
              }}
              className="tap-scale min-h-[44px] rounded-full border border-dashed border-[#10231C]/25 bg-white px-4 text-sm font-semibold text-[#47635A]"
            >
              অন্যান্য
            </button>
          </div>
          {sport === '__custom__' && (
            <input
              type="text"
              value={customSport}
              onChange={(e) => setCustomSport(e.target.value)}
              maxLength={40}
              placeholder="যেমন: ব্যাডমিন্টন"
              className="mt-2 min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          )}
        </div>

        <div>
          <label htmlFor="mtc-team" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            আমাদের দল
          </label>
          <select
            id="mtc-team"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3.5 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          >
            <option value="">ক্লাব দল</option>
            {sportTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="mtc-opp" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            প্রতিপক্ষের নাম <span className="text-rose-600">*</span>
          </label>
          <input
            id="mtc-opp"
            type="text"
            value={opponent}
            onChange={(e) => setOpponent(e.target.value)}
            maxLength={120}
            placeholder="যেমন: সবুজ সংঘ"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="mtc-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              তারিখ <span className="text-rose-600">*</span>
            </label>
            <BanglaDateInput
              id="mtc-date"
              value={date}
              onChange={(val) => setDate(val)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="mtc-time" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              সময় <span className="text-rose-600">*</span>
            </label>
            <input
              id="mtc-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none"
            />
          </div>
        </div>

        {date && isPastDateOrTime(date, time) && status === MatchStatus.UPCOMING && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            সতর্কতা: আপনি অতীতের একটি তারিখ বা সময় নির্বাচন করেছেন।
          </div>
        )}

        <div>
          <label htmlFor="mtc-venue" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            মাঠ / স্থান <span className="text-rose-600">*</span>
          </label>
          <input
            id="mtc-venue"
            type="text"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            maxLength={200}
            placeholder="যেমন: বানবাড়িয়া হাই স্কুল মাঠ"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="mtc-type" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ধরন
            </label>
            <select
              id="mtc-type"
              value={matchType}
              onChange={(e) => setMatchType(e.target.value as MatchType)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            >
              {Object.values(MatchType).map((t) => (
                <option key={t} value={t}>
                  {MATCH_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>
          {editing && (
            <div>
              <label htmlFor="mtc-status" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                অবস্থা
              </label>
              <select
                id="mtc-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as MatchStatus)}
                className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
              >
                {Object.values(MatchStatus).map((st) => (
                  <option key={st} value={st}>
                    {MATCH_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {editing && (status === MatchStatus.CANCELLED || status === MatchStatus.POSTPONED) && (
          <div>
            <label htmlFor="mtc-reason" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              বাতিল/স্থগিত করার কারণ <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="mtc-reason"
              rows={2}
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              maxLength={300}
              placeholder="যেমন: বৃষ্টির কারণে মাঠ খেলার উপযোগী নয়"
              className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}

        <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5">
          <input
            type="checkbox"
            checked={postNotice}
            onChange={(e) => setPostNotice(e.target.checked)}
            className="h-5 w-5 rounded accent-orange-600"
          />
          <div>
            <p className="text-sm font-bold text-emerald-900">নোটিশ দিন</p>
            <p className="text-xs text-emerald-800/80">
              {editing?.linkedNoticeId
                ? 'সংরক্ষণের সাথে যুক্ত খেলা নোটিশটি হালনাগাদ হবে।'
                : 'নোটিশ বোর্ডে এই ম্যাচের একটি খেলা নোটিশ স্বয়ংক্রিয়ভাবে পোস্ট হবে।'}
            </p>
          </div>
        </label>
      </form>
    </BottomSheet>
  );
}
