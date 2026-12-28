import { useMemo, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Medal, Plus, Trophy, Users } from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { ClubRole } from '../../types/club';
import type {
  TenantSectionSharedProps,
  TenantSportMatch,
  TenantTournament,
} from './tenantTypes';

interface Props extends TenantSectionSharedProps {
  mode: 'sports' | 'tournaments';
  matches: TenantSportMatch[];
  tournaments: TenantTournament[];
}

export function TenantSportsTournamentSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  accessCan,
  matches,
  tournaments,
  showNotice,
}: Props) {
  const canEdit = accessCan
    ? accessCan.create || accessCan.edit || accessCan.delete
    : userRole === ClubRole.PRESIDENT ||
      userRole === ClubRole.GENERAL_SECRETARY ||
      userRole === ClubRole.SPORTS_SECRETARY;

  // Match form
  const [sportType, setSportType] = useState('ফুটবল');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [matchDate, setMatchDate] = useState(getTodayIso());
  const [matchVenue, setMatchVenue] = useState('');
  const [matchBusy, setMatchBusy] = useState(false);

  // Score modal inline
  const [scoreEditId, setScoreEditId] = useState<string | null>(null);
  const [scoreA, setScoreA] = useState('0');
  const [scoreB, setScoreB] = useState('0');
  const [manOfMatch, setManOfMatch] = useState('');

  // Tournament form
  const [trName, setTrName] = useState('');
  const [trSport, setTrSport] = useState('ফুটবল');
  const [trFormat, setTrFormat] = useState<'league' | 'knockout'>('league');
  const [trDate, setTrDate] = useState(getTodayIso());
  const [trBusy, setTrBusy] = useState(false);

  // Add team / fixture state per tournament
  const [newTeamByTr, setNewTeamByTr] = useState<Record<string, string>>({});
  const [fixtureTeamAByTr, setFixtureTeamAByTr] = useState<Record<string, string>>({});
  const [fixtureTeamBByTr, setFixtureTeamBByTr] = useState<Record<string, string>>({});
  const [fixtureDateByTr, setFixtureDateByTr] = useState<Record<string, string>>({});
  const [fxScoreA, setFxScoreA] = useState<Record<string, string>>({});
  const [fxScoreB, setFxScoreB] = useState<Record<string, string>>({});

  const handleCreateMatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || isReadOnly || !teamA.trim() || !teamB.trim()) return;
    setMatchBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'sports'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        sportType,
        title: `${teamA.trim()} বনাম ${teamB.trim()}`,
        teamA: teamA.trim().slice(0, 80),
        teamB: teamB.trim().slice(0, 80),
        scoreA: '',
        scoreB: '',
        date: matchDate || getTodayIso(),
        venue: matchVenue.trim().slice(0, 140),
        status: 'upcoming',
        resultSummary: '',
        manOfMatch: '',
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTeamA('');
      setTeamB('');
      setMatchVenue('');
      showNotice('success', 'নতুন ম্যাচ যোগ হয়েছে।');
    } catch {
      showNotice('error', 'ম্যাচ সংরক্ষণ করা যায়নি।');
    } finally {
      setMatchBusy(false);
    }
  };

  const handleSaveScore = async (m: TenantSportMatch) => {
    if (!canEdit || isReadOnly) return;
    const summary = `${m.teamA} ${toBanglaDigits(scoreA || '0')} - ${toBanglaDigits(scoreB || '0')} ${m.teamB}`;
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'sports', m.id), {
        scoreA: scoreA.trim() || '0',
        scoreB: scoreB.trim() || '0',
        manOfMatch: manOfMatch.trim().slice(0, 100),
        resultSummary: summary,
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
      setScoreEditId(null);
      showNotice('success', 'ম্যাচের ফলাফল সংরক্ষিত হয়েছে!');
    } catch {
      showNotice('error', 'ফলাফল সংরক্ষণ করা যায়নি।');
    }
  };

  const handleCreateTournament = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || isReadOnly || !trName.trim()) return;
    setTrBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'tournaments'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        name: trName.trim().slice(0, 140),
        sportType: trSport,
        format: trFormat,
        startDate: trDate || getTodayIso(),
        status: 'ongoing',
        championTeam: '',
        teams: [],
        fixtures: [],
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTrName('');
      showNotice('success', 'টুর্নামেন্ট তৈরি হয়েছে। এবার দল যোগ করুন।');
    } catch {
      showNotice('error', 'টুর্নামেন্ট তৈরি করা যায়নি।');
    } finally {
      setTrBusy(false);
    }
  };

  const handleAddTournamentTeam = async (tr: TenantTournament) => {
    const name = (newTeamByTr[tr.id] || '').trim();
    if (!canEdit || isReadOnly || !name) return;
    const nextTeams = [...(tr.teams || []), { id: `t_${Date.now()}`, name: name.slice(0, 60), captain: '' }];
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'tournaments', tr.id), {
        teams: nextTeams,
        updatedAt: serverTimestamp(),
      });
      setNewTeamByTr((p) => ({ ...p, [tr.id]: '' }));
    } catch {
      showNotice('error', 'দল যোগ করা যায়নি।');
    }
  };

  const handleAddFixture = async (tr: TenantTournament) => {
    const tA = fixtureTeamAByTr[tr.id] || '';
    const tB = fixtureTeamBByTr[tr.id] || '';
    if (!canEdit || isReadOnly || !tA || !tB || tA === tB) {
      showNotice('error', 'দুটি আলাদা দল নির্বাচন করুন।');
      return;
    }
    const nextFixtures = [
      ...(tr.fixtures || []),
      {
        id: `fx_${Date.now()}`,
        teamA: tA,
        teamB: tB,
        scoreA: '',
        scoreB: '',
        date: fixtureDateByTr[tr.id] || getTodayIso(),
        completed: false,
      },
    ];
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'tournaments', tr.id), {
        fixtures: nextFixtures,
        updatedAt: serverTimestamp(),
      });
    } catch {
      showNotice('error', 'ফিক্সচার যোগ করা যায়নি।');
    }
  };

  const handleSaveFixtureResult = async (tr: TenantTournament, fixtureId: string) => {
    if (!canEdit || isReadOnly) return;
    const sA = fxScoreA[fixtureId] ?? '0';
    const sB = fxScoreB[fixtureId] ?? '0';
    const nextFixtures = (tr.fixtures || []).map((f) =>
      f.id === fixtureId ? { ...f, scoreA: String(sA), scoreB: String(sB), completed: true } : f,
    );
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'tournaments', tr.id), {
        fixtures: nextFixtures,
        updatedAt: serverTimestamp(),
      });
      showNotice('success', 'ম্যাচ স্কোর আপডেট হয়েছে।');
    } catch {
      showNotice('error', 'স্কোর সংরক্ষণ করা যায়নি।');
    }
  };

  const handleSetChampion = async (tr: TenantTournament, teamName: string) => {
    if (!canEdit || isReadOnly || !teamName) return;
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'tournaments', tr.id), {
        championTeam: teamName,
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
      showNotice('success', `${teamName} চ্যাম্পিয়ন হিসেবে সংরক্ষিত হয়েছে!`);
    } catch {
      showNotice('error', 'চ্যাম্পিয়ন আপডেট করা যায়নি।');
    }
  };

  const pointsByTournament = useMemo(() => {
    const out: Record<
      string,
      Array<{ team: string; p: number; w: number; d: number; l: number; pts: number }>
    > = {};
    for (const tr of tournaments) {
      const map = new Map<string, { team: string; p: number; w: number; d: number; l: number; pts: number }>();
      for (const t of tr.teams || []) {
        map.set(t.name, { team: t.name, p: 0, w: 0, d: 0, l: 0, pts: 0 });
      }
      for (const fx of tr.fixtures || []) {
        if (!fx.completed) continue;
        const a = Number(fx.scoreA || 0);
        const b = Number(fx.scoreB || 0);
        const rowA = map.get(fx.teamA);
        const rowB = map.get(fx.teamB);
        if (!rowA || !rowB) continue;
        rowA.p += 1;
        rowB.p += 1;
        if (a > b) {
          rowA.w += 1;
          rowA.pts += 3;
          rowB.l += 1;
        } else if (b > a) {
          rowB.w += 1;
          rowB.pts += 3;
          rowA.l += 1;
        } else {
          rowA.d += 1;
          rowB.d += 1;
          rowA.pts += 1;
          rowB.pts += 1;
        }
      }
      out[tr.id] = [...map.values()].sort((x, y) => y.pts - x.pts || y.w - x.w);
    }
    return out;
  }, [tournaments]);

  if (mode === 'sports') {
    return (
      <div className="space-y-4">
        {canEdit && !isReadOnly && (
          <form onSubmit={handleCreateMatch} className="glass-surface space-y-3 rounded-[24px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <Trophy className="h-5 w-5 text-[#059669]" />
              <span>নতুন ম্যাচ যোগ করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={sportType}
                onChange={(e) => setSportType(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="ফুটবল">ফুটবল</option>
                <option value="ক্রিকেট">ক্রিকেট</option>
                <option value="ব্যাডমিন্টন">ব্যাডমিন্টন</option>
                <option value="ভলিবল">ভলিবল</option>
                <option value="অন্যান্য">অন্যান্য</option>
              </select>
              <input
                type="text"
                value={teamA}
                onChange={(e) => setTeamA(e.target.value)}
                placeholder="দল ১ *"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={teamB}
                onChange={(e) => setTeamB(e.target.value)}
                placeholder="দল ২ *"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="date"
                value={matchDate}
                onChange={(e) => setMatchDate(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={matchVenue}
                onChange={(e) => setMatchVenue(e.target.value)}
                placeholder="মাঠ / ভেন্যু"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={matchBusy || !teamA.trim() || !teamB.trim()}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{matchBusy ? 'যোগ হচ্ছে…' : 'ম্যাচ সূচি যোগ করুন'}</span>
            </button>
          </form>
        )}

        <section className="space-y-3">
          {matches.length === 0 ? (
            <div className="glass-surface rounded-[24px] p-8 text-center">
              <Trophy className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">এখনো কোনো খেলা রেকর্ড করা হয়নি</p>
              <p className="mt-1 text-xs text-[#47635A]">ম্যাচের সময়সূচি ও ফলাফল এখানে সংরক্ষিত থাকবে।</p>
            </div>
          ) : (
            matches.map((m) => (
              <article key={m.id} className="list-card space-y-3 rounded-[22px] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                      {m.sportType}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-[#10231C]">
                      {m.teamA} বনাম {m.teamB}
                    </h3>
                    <p className="text-xs text-[#47635A]">
                      {m.date} {m.venue ? `· মাঠ: ${m.venue}` : ''}
                    </p>
                  </div>
                  {m.status === 'completed' ? (
                    <div className="rounded-2xl bg-emerald-50 px-3.5 py-2 text-right">
                      <p className="text-sm font-extrabold text-[#065F46]">
                        {toBanglaDigits(m.scoreA || 0)} - {toBanglaDigits(m.scoreB || 0)}
                      </p>
                      {m.manOfMatch && (
                        <p className="text-[11px] text-[#47635A]">সেরা: {m.manOfMatch}</p>
                      )}
                    </div>
                  ) : (
                    canEdit &&
                    !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setScoreEditId(scoreEditId === m.id ? null : m.id);
                          setScoreA('0');
                          setScoreB('0');
                          setManOfMatch('');
                        }}
                        className="rounded-xl bg-[#059669] px-3.5 py-2 text-xs font-bold text-white"
                      >
                        ফলাফল লিখুন
                      </button>
                    )
                  )}
                </div>

                {scoreEditId === m.id && canEdit && (
                  <div className="grid grid-cols-1 gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 sm:grid-cols-4">
                    <input
                      type="text"
                      value={scoreA}
                      onChange={(e) => setScoreA(e.target.value)}
                      placeholder={`${m.teamA} স্কোর`}
                      className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={scoreB}
                      onChange={(e) => setScoreB(e.target.value)}
                      placeholder={`${m.teamB} স্কোর`}
                      className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={manOfMatch}
                      onChange={(e) => setManOfMatch(e.target.value)}
                      placeholder="ম্যান অব দ্য ম্যাচ"
                      className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveScore(m)}
                      className="min-h-[42px] rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white"
                    >
                      ফলাফল সংরক্ষণ
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </div>
    );
  }

  // TOURNAMENTS TAB
  return (
    <div className="space-y-4">
      {canEdit && !isReadOnly && (
        <form onSubmit={handleCreateTournament} className="glass-surface space-y-3 rounded-[24px] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <Medal className="h-5 w-5 text-[#059669]" />
            <span>নতুন টুর্নামেন্ট শুরু করুন</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={trName}
              onChange={(e) => setTrName(e.target.value)}
              placeholder="টুর্নামেন্টের নাম *"
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
            />
            <select
              value={trSport}
              onChange={(e) => setTrSport(e.target.value)}
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              <option value="ফুটবল">ফুটবল</option>
              <option value="ক্রিকেট">ক্রিকেট</option>
              <option value="ব্যাডমিন্টন">ব্যাডমিন্টন</option>
              <option value="ভলিবল">ভলিবল</option>
            </select>
            <select
              value={trFormat}
              onChange={(e) => setTrFormat(e.target.value as 'league' | 'knockout')}
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              <option value="league">লিগ (পয়েন্ট টেবিল)</option>
              <option value="knockout">নকআউট</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="date"
              value={trDate}
              onChange={(e) => setTrDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <button
              type="submit"
              disabled={trBusy || !trName.trim()}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{trBusy ? 'তৈরি হচ্ছে…' : 'টুর্নামেন্ট তৈরি করুন'}</span>
            </button>
          </div>
        </form>
      )}

      {tournaments.length === 0 ? (
        <div className="glass-surface rounded-[24px] p-8 text-center">
          <Medal className="mx-auto h-9 w-9 text-[#059669]/50" />
          <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো টুর্নামেন্ট তৈরি হয়নি</p>
          <p className="mt-1 text-xs text-[#47635A]">টুর্নামেন্ট তৈরি করে দল, ফিক্সচার ও পয়েন্ট টেবিল পরিচালনা করুন।</p>
        </div>
      ) : (
        tournaments.map((tr) => {
          const standings = pointsByTournament[tr.id] || [];
          return (
            <section key={tr.id} className="glass-surface space-y-4 rounded-[24px] p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-[#10231C]">{tr.name}</h3>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                      {tr.sportType} · {tr.format === 'league' ? 'লিগ' : 'নকআউট'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#47635A]">
                    শুরু: {tr.startDate} · দল: {toBanglaDigits((tr.teams || []).length)} · ম্যাচ:{' '}
                    {toBanglaDigits((tr.fixtures || []).length)}
                  </p>
                </div>
                {tr.championTeam && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                    <Award className="h-4 w-4" />
                    চ্যাম্পিয়ন: {tr.championTeam}
                  </span>
                )}
              </div>

              {canEdit && !isReadOnly && tr.status !== 'completed' && (
                <div className="grid grid-cols-1 gap-3 rounded-2xl bg-[#F3F6F5] p-3.5 md:grid-cols-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTeamByTr[tr.id] || ''}
                      onChange={(e) => setNewTeamByTr((p) => ({ ...p, [tr.id]: e.target.value }))}
                      placeholder="নতুন দলের নাম যোগ করুন"
                      className="min-h-[42px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddTournamentTeam(tr)}
                      className="rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white"
                    >
                      দল যোগ
                    </button>
                  </div>

                  {(tr.teams || []).length >= 2 && (
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={fixtureTeamAByTr[tr.id] || ''}
                        onChange={(e) =>
                          setFixtureTeamAByTr((p) => ({ ...p, [tr.id]: e.target.value }))
                        }
                        className="min-h-[42px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-2 text-xs"
                      >
                        <option value="">দল ১</option>
                        {tr.teams.map((t) => (
                          <option key={t.id} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={fixtureTeamBByTr[tr.id] || ''}
                        onChange={(e) =>
                          setFixtureTeamBByTr((p) => ({ ...p, [tr.id]: e.target.value }))
                        }
                        className="min-h-[42px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-2 text-xs"
                      >
                        <option value="">দল ২</option>
                        {tr.teams.map((t) => (
                          <option key={t.id} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={fixtureDateByTr[tr.id] || getTodayIso()}
                        onChange={(e) =>
                          setFixtureDateByTr((p) => ({ ...p, [tr.id]: e.target.value }))
                        }
                        className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddFixture(tr)}
                        className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white"
                      >
                        ফিক্সচার
                      </button>
                    </div>
                  )}
                </div>
              )}

              {standings.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-[#10231C]/10 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-emerald-50/70 text-[#065F46]">
                      <tr>
                        <th className="px-3 py-2">দল</th>
                        <th className="px-2 py-2 text-center">ম্যাচ</th>
                        <th className="px-2 py-2 text-center">জয়</th>
                        <th className="px-2 py-2 text-center">ড্র</th>
                        <th className="px-2 py-2 text-center">হার</th>
                        <th className="px-3 py-2 text-right">পয়েন্ট</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#10231C]/8">
                      {standings.map((row) => (
                        <tr key={row.team}>
                          <td className="px-3 py-2 font-bold text-[#10231C]">{row.team}</td>
                          <td className="px-2 py-2 text-center">{toBanglaDigits(row.p)}</td>
                          <td className="px-2 py-2 text-center">{toBanglaDigits(row.w)}</td>
                          <td className="px-2 py-2 text-center">{toBanglaDigits(row.d)}</td>
                          <td className="px-2 py-2 text-center">{toBanglaDigits(row.l)}</td>
                          <td className="px-3 py-2 text-right font-extrabold text-[#065F46]">
                            {toBanglaDigits(row.pts)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(tr.fixtures || []).length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#47635A]">ম্যাচ ফিক্সচার ও স্কোর</p>
                  {tr.fixtures.map((fx) => (
                    <div
                      key={fx.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10231C]/10 bg-white px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#10231C]">
                          {fx.teamA} বনাম {fx.teamB}
                        </p>
                        <p className="text-[11px] text-[#47635A]">{fx.date}</p>
                      </div>
                      {fx.completed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 font-bold text-[#065F46]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {toBanglaDigits(fx.scoreA)} - {toBanglaDigits(fx.scoreB)}
                        </span>
                      ) : canEdit && !isReadOnly ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            value={fxScoreA[fx.id] ?? ''}
                            onChange={(e) => setFxScoreA((p) => ({ ...p, [fx.id]: e.target.value }))}
                            placeholder="০"
                            className="w-12 rounded-lg border border-[#065F46]/15 px-2 py-1 text-center"
                          />
                          <span>-</span>
                          <input
                            type="number"
                            value={fxScoreB[fx.id] ?? ''}
                            onChange={(e) => setFxScoreB((p) => ({ ...p, [fx.id]: e.target.value }))}
                            placeholder="০"
                            className="w-12 rounded-lg border border-[#065F46]/15 px-2 py-1 text-center"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveFixtureResult(tr, fx.id)}
                            className="rounded-lg bg-[#059669] px-2.5 py-1 font-bold text-white"
                          >
                            সংরক্ষণ
                          </button>
                        </div>
                      ) : (
                        <span className="text-[#47635A]">অপেক্ষমাণ</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {canEdit && !isReadOnly && tr.status !== 'completed' && (tr.teams || []).length >= 2 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#10231C]/10 pt-3 text-xs">
                  <span className="font-semibold text-[#47635A]">চ্যাম্পিয়ন ঘোষণা:</span>
                  {tr.teams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void handleSetChampion(tr, t.name)}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1 font-bold text-amber-900 hover:bg-amber-100"
                    >
                      <Users className="h-3 w-3" />
                      {t.name}
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
