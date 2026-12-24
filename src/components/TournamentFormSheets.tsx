import { useEffect, useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../context/FinanceContext';
import { useTournament } from '../context/TournamentContext';
import { toEnglishDigits } from '../lib/members';
import { DEFAULT_SPORTS, SPORTS_TEAM_COLORS } from '../types/sports';
import {
  TOURNAMENT_FORMAT_META,
  TOURNAMENT_LIMITS,
  TOURNAMENT_STAGE_META,
  TOURNAMENT_STATUS_META,
  TournamentFormat,
  TournamentStatus,
  hasAnyFixtureResult,
  type TournamentFixtureRecord,
  type TournamentRecord,
  type TournamentStage,
  type TournamentTeamEntryRecord,
  type TournamentTeamSecretRecord,
} from '../types/tournament';
import { BanglaDateInput } from './BanglaDateInput';

export function TournamentFormSheet({
  open,
  onClose,
  existing = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  existing?: TournamentRecord | null;
  onSaved: (message: string, created?: TournamentRecord) => void;
}) {
  const { funds } = useFinance();
  const { saveTournament, getFixturesForTournament } = useTournament();

  const existingFixtures = existing ? getFixturesForTournament(existing.id) : [];
  const rulesLocked = hasAnyFixtureResult(existingFixtures);

  const [name, setName] = useState('');
  const [sport, setSport] = useState<string>('ক্রিকেট');
  const [customSport, setCustomSport] = useState('');
  const [format, setFormat] = useState<TournamentFormat>(
    TournamentFormat.LEAGUE_KNOCKOUT,
  );
  const [startDate, setStartDate] = useState('');
  const [venue, setVenue] = useState('');
  const [entryFeeStr, setEntryFeeStr] = useState('');
  const [fundId, setFundId] = useState('sports');
  const [prizeText, setPrizeText] = useState('');
  const [status, setStatus] = useState<TournamentStatus>(TournamentStatus.UPCOMING);
  const [pointsWinStr, setPointsWinStr] = useState('2');
  const [pointsDrawStr, setPointsDrawStr] = useState('1');
  const [pointsLossStr, setPointsLossStr] = useState('0');
  const [qualifyCount, setQualifyCount] = useState<2 | 4>(4);
  const [postNotice, setPostNotice] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setName(existing.name);
      const isDefault = (DEFAULT_SPORTS as readonly string[]).includes(existing.sport);
      setSport(isDefault ? existing.sport : 'অন্যান্য');
      setCustomSport(isDefault ? '' : existing.sport);
      setFormat(existing.format);
      setStartDate(existing.startDate || '');
      setVenue(existing.venue || '');
      setEntryFeeStr(existing.entryFee > 0 ? String(existing.entryFee) : '');
      setFundId(existing.fundId || 'sports');
      setPrizeText(existing.prizeText || '');
      setStatus(existing.status);
      setPointsWinStr(String(existing.pointsWin));
      setPointsDrawStr(String(existing.pointsDraw));
      setPointsLossStr(String(existing.pointsLoss));
      setQualifyCount(existing.qualifyCount === 2 ? 2 : 4);
      setPostNotice(false);
    } else {
      setName('');
      setSport('ক্রিকেট');
      setCustomSport('');
      setFormat(TournamentFormat.LEAGUE_KNOCKOUT);
      setStartDate('');
      setVenue('');
      setEntryFeeStr('');
      setFundId(funds.some((f) => f.id === 'sports') ? 'sports' : funds[0]?.id || 'sports');
      setPrizeText('');
      setStatus(TournamentStatus.UPCOMING);
      setPointsWinStr('2');
      setPointsDrawStr('1');
      setPointsLossStr('0');
      setQualifyCount(4);
      setPostNotice(true);
    }
    setSaving(false);
    setError(null);
  }, [open, existing, funds]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const resolvedSport = sport === 'অন্যান্য' ? customSport.trim() : sport;
    if (!name.trim()) {
      setError('টুর্নামেন্টের নাম লিখুন।');
      return;
    }
    if (!resolvedSport) {
      setError('খেলার নাম লিখুন।');
      return;
    }
    const feeCleaned = toEnglishDigits(entryFeeStr).replace(/,/g, '').trim();
    const entryFee = feeCleaned ? Number(feeCleaned) : 0;
    if (!Number.isFinite(entryFee) || entryFee < 0) {
      setError('সঠিক এন্ট্রি ফি লিখুন (অথবা খালি রাখুন)।');
      return;
    }
    const pWin = Number(toEnglishDigits(pointsWinStr).trim());
    const pDraw = Number(toEnglishDigits(pointsDrawStr).trim());
    const pLoss = Number(toEnglishDigits(pointsLossStr).trim());
    if (
      !Number.isFinite(pWin) ||
      pWin < 0 ||
      !Number.isFinite(pDraw) ||
      pDraw < 0 ||
      !Number.isFinite(pLoss) ||
      pLoss < 0
    ) {
      setError('পয়েন্টের মান 0 বা তার বেশি হতে হবে।');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveTournament(
        {
          name,
          sport: resolvedSport,
          format,
          startDate,
          venue,
          entryFee,
          fundId,
          prizeText,
          status,
          pointsWin: pWin,
          pointsDraw: pDraw,
          pointsLoss: pLoss,
          qualifyCount,
          doubleRound: existing?.doubleRound ?? false,
          postNotice: !existing && postNotice,
        },
        existing,
      );
      onSaved(
        existing
          ? 'টুর্নামেন্টের তথ্য হালনাগাদ করা হয়েছে।'
          : 'নতুন টুর্নামেন্ট তৈরি করা হয়েছে।',
        existing ? undefined : saved,
      );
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
      onClose={() => {
        if (!saving) onClose();
      }}
      title={existing ? 'টুর্নামেন্ট সম্পাদনা' : 'নতুন টুর্নামেন্ট'}
      subtitle="দল এন্ট্রি, সূচি, ফলাফল ও হিসাব একসাথে পরিচালনা করুন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="tournament-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : existing ? 'হালনাগাদ করুন' : 'তৈরি করুন'}
          </button>
        </div>
      }
    >
      <form id="tournament-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="trn-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            টুর্নামেন্টের নাম *
          </label>
          <input
            id="trn-name"
            type="text"
            maxLength={TOURNAMENT_LIMITS.NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: শীতকালীন ক্রিকেট টুর্নামেন্ট 2026"
            className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">খেলা *</p>
          <div className="flex flex-wrap gap-2">
            {['ক্রিকেট', 'ফুটবল', 'অন্যান্য'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSport(s)}
                className={`tap-scale min-h-[44px] rounded-full px-4 text-sm font-bold ${
                  sport === s
                    ? 'bg-emerald-600 text-white'
                    : 'border border-[#10231C]/15 bg-white text-[#47635A]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          {sport === 'অন্যান্য' && (
            <input
              type="text"
              maxLength={TOURNAMENT_LIMITS.SPORT_MAX}
              value={customSport}
              onChange={(e) => setCustomSport(e.target.value)}
              placeholder="যেমন: ব্যাডমিন্টন"
              className="mt-2 min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/60"
            />
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[#10231C]">ধরন *</p>
            {rulesLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                <Lock className="h-3 w-3" /> ফলাফল আছে (লকড)
              </span>
            )}
          </div>
          <div className="space-y-2">
            {[
              TournamentFormat.LEAGUE_KNOCKOUT,
              TournamentFormat.LEAGUE,
              TournamentFormat.KNOCKOUT,
            ].map((f) => {
              const meta = TOURNAMENT_FORMAT_META[f];
              const active = format === f;
              return (
                <button
                  key={f}
                  type="button"
                  disabled={rulesLocked}
                  onClick={() => setFormat(f)}
                  className={`tap-scale w-full rounded-2xl border p-3 text-left transition-colors disabled:opacity-60 ${
                    active
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-[#10231C]/12 bg-white'
                  }`}
                >
                  <p className="text-sm font-bold text-[#10231C]">{meta.label}</p>
                  <p className="mt-0.5 text-xs text-[#47635A]">{meta.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {format === TournamentFormat.LEAGUE_KNOCKOUT && (
          <div>
            <p className="mb-2 text-sm font-semibold text-[#10231C]">
              নকআউটে কোয়ালিফাই করবে
            </p>
            <div className="grid grid-cols-2 gap-2">
              {([4, 2] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQualifyCount(q)}
                  className={`tap-scale min-h-[46px] rounded-2xl border text-sm font-bold ${
                    qualifyCount === q
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : 'border-[#10231C]/15 bg-white text-[#47635A]'
                  }`}
                >
                  সেরা {q} দল
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="trn-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              শুরুর তারিখ
            </label>
            <BanglaDateInput
              id="trn-date"
              value={startDate}
              onChange={(val) => setStartDate(val)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm tabular-nums text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="trn-fee" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              এন্ট্রি ফি (দল প্রতি, ৳)
            </label>
            <input
              id="trn-fee"
              type="text"
              inputMode="decimal"
              value={entryFeeStr}
              onChange={(e) => setEntryFeeStr(e.target.value)}
              placeholder="যেমন: 1000"
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm tabular-nums text-[#10231C] placeholder:text-[#47635A]/60"
            />
          </div>
        </div>

        <div>
          <label htmlFor="trn-venue" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            মাঠ / স্থান
          </label>
          <input
            id="trn-venue"
            type="text"
            maxLength={TOURNAMENT_LIMITS.VENUE_MAX}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="যেমন: বানবাড়িয়া উচ্চ বিদ্যালয় মাঠ"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        <div>
          <label htmlFor="trn-fund" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            হিসাবের তহবিল (ডিফল্ট: খেলার তহবিল)
          </label>
          <select
            id="trn-fund"
            value={fundId}
            onChange={(e) => setFundId(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C]"
          >
            {funds.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="trn-prize" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            পুরস্কার (ঐচ্ছিক)
          </label>
          <textarea
            id="trn-prize"
            rows={2}
            maxLength={TOURNAMENT_LIMITS.PRIZE_MAX}
            value={prizeText}
            onChange={(e) => setPrizeText(e.target.value)}
            placeholder="যেমন: চ্যাম্পিয়ন ট্রফি ও ৳ 5,000, রানার্স-আপ ট্রফি"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        {/* Points Settings */}
        {format !== TournamentFormat.KNOCKOUT && (
          <div className="rounded-2xl border border-[#10231C]/10 bg-white/80 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#10231C]">পয়েন্ট নিয়ম</p>
              {rulesLocked && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                  <Lock className="h-3 w-3" /> লকড
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="pts-win" className="mb-1 block text-xs text-[#47635A]">
                  জয়
                </label>
                <input
                  id="pts-win"
                  type="text"
                  inputMode="numeric"
                  disabled={rulesLocked}
                  value={pointsWinStr}
                  onChange={(e) => setPointsWinStr(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-center text-sm font-bold tabular-nums disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="pts-draw" className="mb-1 block text-xs text-[#47635A]">
                  ড্র
                </label>
                <input
                  id="pts-draw"
                  type="text"
                  inputMode="numeric"
                  disabled={rulesLocked}
                  value={pointsDrawStr}
                  onChange={(e) => setPointsDrawStr(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-center text-sm font-bold tabular-nums disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="pts-loss" className="mb-1 block text-xs text-[#47635A]">
                  হার
                </label>
                <input
                  id="pts-loss"
                  type="text"
                  inputMode="numeric"
                  disabled={rulesLocked}
                  value={pointsLossStr}
                  onChange={(e) => setPointsLossStr(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-center text-sm font-bold tabular-nums disabled:opacity-60"
                />
              </div>
            </div>
            <p className="mt-2 text-[11px] text-[#47635A]">
              প্রথম ফলাফল সংরক্ষণের পর পয়েন্ট নিয়ম পরিবর্তন করা যাবে না।
            </p>
          </div>
        )}

        {existing && (
          <div>
            <p className="mb-2 text-sm font-semibold text-[#10231C]">অবস্থা</p>
            <div className="flex flex-wrap gap-2">
              {[
                TournamentStatus.UPCOMING,
                TournamentStatus.ONGOING,
              ].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`tap-scale min-h-[42px] rounded-full px-4 text-xs font-bold ${
                    status === st
                      ? 'bg-emerald-600 text-white'
                      : 'border border-[#10231C]/15 bg-white text-[#47635A]'
                  }`}
                >
                  {TOURNAMENT_STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!existing && (
          <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5">
            <input
              type="checkbox"
              checked={postNotice}
              onChange={(e) => setPostNotice(e.target.checked)}
              className="h-5 w-5 rounded accent-orange-600"
            />
            <span className="text-sm font-semibold text-[#10231C]">
              একই সাথে নোটিশ বোর্ডে ঘোষণা দিন
            </span>
          </label>
        )}
      </form>
    </BottomSheet>
  );
}

export function OutsideTeamFormSheet({
  open,
  onClose,
  tournament,
  existing = null,
  existingSecret = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  tournament: TournamentRecord;
  existing?: TournamentTeamEntryRecord | null;
  existingSecret?: TournamentTeamSecretRecord | null;
  onSaved: (message: string) => void;
}) {
  const { addOutsideTeamToTournament, updateOutsideTeam } = useTournament();
  const [name, setName] = useState('');
  const [color, setColor] = useState('#0284C7');
  const [captainName, setCaptainName] = useState('');
  const [captainMobile, setCaptainMobile] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setName(existing.name);
      setColor(existing.color || '#0284C7');
      setCaptainName(existingSecret?.captainName || '');
      setCaptainMobile(existingSecret?.captainMobile || '');
    } else {
      setName('');
      setColor('#2563EB');
      setCaptainName('');
      setCaptainMobile('');
    }
    setSaving(false);
    setError(null);
  }, [open, existing, existingSecret]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('দলের নাম লিখুন।');
      return;
    }
    setSaving(true);
    try {
      if (existing) {
        await updateOutsideTeam(existing, {
          name,
          color,
          captainName,
          captainMobile: toEnglishDigits(captainMobile),
        });
        onSaved('দলের তথ্য হালনাগাদ করা হয়েছে।');
      } else {
        await addOutsideTeamToTournament(tournament, {
          name,
          color,
          captainName,
          captainMobile: toEnglishDigits(captainMobile),
        });
        onSaved(`"${name.trim()}" যুক্ত করা হয়েছে।`);
      }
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
      onClose={() => {
        if (!saving) onClose();
      }}
      title={existing ? 'বাইরের দল সম্পাদনা' : 'বাইরের দল যোগ করুন'}
      subtitle="অধিনায়কের নাম ও মোবাইল নম্বর শুধু কমিটি দেখতে পাবে।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="outside-team-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : existing ? 'হালনাগাদ' : 'যোগ করুন'}
          </button>
        </div>
      }
    >
      <form id="outside-team-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="ot-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            দলের নাম *
          </label>
          <input
            id="ot-name"
            type="text"
            maxLength={TOURNAMENT_LIMITS.TEAM_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: নবীন একাদশ"
            className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">দলের রঙ</p>
          <div className="flex flex-wrap gap-2">
            {SPORTS_TEAM_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                className={`tap-scale h-10 w-10 rounded-full border-2 ${
                  color === c.value ? 'border-[#10231C] scale-105' : 'border-white'
                }`}
                style={{ backgroundColor: c.value }}
                aria-label={c.label}
              />
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="ot-cap" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            অধিনায়কের নাম (কমিটি-অনলি)
          </label>
          <input
            id="ot-cap"
            type="text"
            maxLength={TOURNAMENT_LIMITS.CAPTAIN_NAME_MAX}
            value={captainName}
            onChange={(e) => setCaptainName(e.target.value)}
            placeholder="যেমন: রাফি আহমেদ"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        <div>
          <label htmlFor="ot-mob" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            অধিনায়কের মোবাইল নম্বর (কমিটি-অনলি)
          </label>
          <input
            id="ot-mob"
            type="tel"
            inputMode="tel"
            maxLength={TOURNAMENT_LIMITS.MOBILE_MAX}
            value={captainMobile}
            onChange={(e) => setCaptainMobile(e.target.value)}
            placeholder="যেমন: 017XXXXXXXX"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm tabular-nums text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>
      </form>
    </BottomSheet>
  );
}

export function FixtureFormSheet({
  open,
  onClose,
  tournament,
  teams,
  existing = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  tournament: TournamentRecord;
  teams: TournamentTeamEntryRecord[];
  existing?: TournamentFixtureRecord | null;
  onSaved: (message: string) => void;
}) {
  const { saveFixture } = useTournament();
  const [stage, setStage] = useState<TournamentStage>('league');
  const [roundNumberStr, setRoundNumberStr] = useState('1');
  const [homeEntryId, setHomeEntryId] = useState('');
  const [awayEntryId, setAwayEntryId] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [venue, setVenue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setStage(existing.stage);
      setRoundNumberStr(String(existing.roundNumber || 1));
      setHomeEntryId(existing.homeEntryId || '');
      setAwayEntryId(existing.awayEntryId || '');
      setDateTime(existing.dateTime || '');
      setVenue(existing.venue || tournament.venue || '');
    } else {
      setStage(
        tournament.format === TournamentFormat.KNOCKOUT ? 'semi_1' : 'league',
      );
      setRoundNumberStr('1');
      setHomeEntryId(teams[0]?.id || '');
      setAwayEntryId(teams[1]?.id || '');
      setDateTime(tournament.startDate ? `${tournament.startDate}T15:00` : '');
      setVenue(tournament.venue || '');
    }
    setSaving(false);
    setError(null);
  }, [open, existing, tournament, teams]);

  const swapTeams = () => {
    setHomeEntryId(awayEntryId);
    setAwayEntryId(homeEntryId);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!existing && (!homeEntryId || !awayEntryId)) {
      setError('দুইটি দল নির্বাচন করুন।');
      return;
    }
    if (homeEntryId && awayEntryId && homeEntryId === awayEntryId) {
      setError('দুটি আলাদা দল নির্বাচন করুন।');
      return;
    }
    const roundNumber = Math.max(1, Number(toEnglishDigits(roundNumberStr)) || 1);
    setSaving(true);
    try {
      await saveFixture(
        tournament,
        {
          stage,
          roundNumber,
          homeEntryId,
          awayEntryId,
          dateTime,
          venue,
        },
        teams,
        existing,
      );
      onSaved(existing ? 'ম্যাচ সূচি হালনাগাদ করা হয়েছে।' : 'নতুন ম্যাচ যোগ করা হয়েছে।');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const resultLocked = Boolean(existing?.resultSaved || existing?.walkover);

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={existing ? 'ম্যাচ সূচি সম্পাদনা' : 'ম্যানুয়াল ম্যাচ যোগ'}
      subtitle="তারিখ, সময়, মাঠ বা দল পরিবর্তন করে সংরক্ষণ করুন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="fixture-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-emerald-600 px-4 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="fixture-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="fix-stage" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              পর্ব
            </label>
            <select
              id="fix-stage"
              disabled={resultLocked}
              value={stage}
              onChange={(e) => setStage(e.target.value as TournamentStage)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-semibold disabled:opacity-60"
            >
              {(['league', 'semi_1', 'semi_2', 'final'] as TournamentStage[]).map((st) => (
                <option key={st} value={st}>
                  {TOURNAMENT_STAGE_META[st].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fix-round" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              রাউন্ড
            </label>
            <input
              id="fix-round"
              type="text"
              inputMode="numeric"
              value={roundNumberStr}
              onChange={(e) => setRoundNumberStr(e.target.value)}
              placeholder="যেমন: 1"
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-[#10231C]/10 bg-white/80 p-3.5">
          <div>
            <label htmlFor="fix-home" className="mb-1 block text-xs font-semibold text-[#47635A]">
              দল ১
            </label>
            <select
              id="fix-home"
              disabled={resultLocked}
              value={homeEntryId}
              onChange={(e) => setHomeEntryId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-semibold disabled:opacity-60"
            >
              <option value="">দল নির্বাচন করুন…</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {!resultLocked && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={swapTeams}
                className="tap-scale rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"
              >
                দল অদল-বদল করুন ⇅
              </button>
            </div>
          )}

          <div>
            <label htmlFor="fix-away" className="mb-1 block text-xs font-semibold text-[#47635A]">
              দল ২
            </label>
            <select
              id="fix-away"
              disabled={resultLocked}
              value={awayEntryId}
              onChange={(e) => setAwayEntryId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-3 text-sm font-semibold disabled:opacity-60"
            >
              <option value="">দল নির্বাচন করুন…</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="fix-dt" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            তারিখ ও সময়
          </label>
          <input
            id="fix-dt"
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm tabular-nums text-[#10231C]"
          />
        </div>

        <div>
          <label htmlFor="fix-venue" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            মাঠ / স্থান
          </label>
          <input
            id="fix-venue"
            type="text"
            maxLength={TOURNAMENT_LIMITS.VENUE_MAX}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="যেমন: বানবাড়িয়া উচ্চ বিদ্যালয় মাঠ"
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>
      </form>
    </BottomSheet>
  );
}
