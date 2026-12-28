import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarHeart, History, Megaphone, Plus } from 'lucide-react';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { NoticeFormSheet } from '../components/NoticeFormSheet';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { usePlatform } from '../context/PlatformContext';
import { useRoleView } from '../context/RoleViewContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import type { RoleChangeHistoryEntry } from '../lib/roleGovernance';
import { ROLE_META } from '../lib/roles';
import { ClubRole } from '../types/club';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { MonthlyRolePerformanceReport } from '../components/MonthlyRolePerformanceReport';

interface CommitteeHistoryEntry {
  id: string;
  termLabel: string;
  startDate: string;
  endDate: string;
  presidentName: string;
  secretaryName: string;
  cashierName: string;
  handoverNote: string;
  photoUrl?: string;
  createdAt?: Timestamp | null;
}

interface CommitteeHistoryPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function CommitteeHistoryPage({ onToast }: CommitteeHistoryPageProps) {
  const { profile, firebaseUser, clubProfile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { activeClubId } = usePlatform();
  const { effectiveRole } = useRoleView();
  const isPresident = effectiveRole === ClubRole.PRESIDENT;
  const currentClubId = resolveEffectiveClubId(activeClubId);

  const [history, setHistory] = useState<CommitteeHistoryEntry[]>([]);
  const [roleLogs, setRoleLogs] = useState<RoleChangeHistoryEntry[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [noticeDraftOpen, setNoticeDraftOpen] = useState(false);

  const [termLabel, setTermLabel] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [presidentName, setPresidentName] = useState('');
  const [secretaryName, setSecretaryName] = useState('');
  const [cashierName, setCashierName] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isDemo && demoRichData) {
      const manualTerms: CommitteeHistoryEntry[] = demoRichData.committeeTerms.map((t) => ({
        id: `t_${t.id}`,
        termLabel: t.termLabel,
        startDate: t.startDate,
        endDate: t.endDate,
        presidentName: t.presidentName,
        secretaryName: t.secretaryName,
        cashierName: t.cashierName,
        handoverNote: t.handoverNote,
        photoUrl: t.photoUrl || '',
        createdAt: t.createdAt || null,
      }));
      const electionTerms: CommitteeHistoryEntry[] = demoRichData.committeeHistory.map((h) => {
        const pick = (r: string) => (h.members || []).find((m) => m.role === r)?.name || '';
        return {
          id: `h_${h.id}`,
          termLabel: h.term || 'নির্বাচিত কমিটি',
          startDate: h.fromLabel || '',
          endDate: h.toDate || '',
          presidentName: pick('president') || '—',
          secretaryName: pick('general_secretary'),
          cashierName: pick('cashier'),
          handoverNote: h.note || '',
          createdAt: h.createdAt || null,
        };
      });
      setHistory(
        [...manualTerms, ...electionTerms].sort(
          (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
        ),
      );
      setRoleLogs([...demoRichData.roleChangeHistory]);
      return;
    }
    let manualList: CommitteeHistoryEntry[] = [];
    let electionList: CommitteeHistoryEntry[] = [];
    const sync = () => {
      setHistory([...manualList, ...electionList].sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)));
    };
    const u1 = onSnapshot(
      query(collection(db, 'committeeTerms'), orderBy('createdAt', 'desc')),
      (snap) => {
        manualList = snap.docs.map((d) => ({
          id: `t_${d.id}`,
          ...(d.data() as Omit<CommitteeHistoryEntry, 'id'>),
        }));
        sync();
      },
      () => {},
    );
    const u2 = onSnapshot(
      query(collection(db, 'committeeHistory'), orderBy('createdAt', 'desc')),
      (snap) => {
        electionList = snap.docs.map((d) => {
          const data = d.data() as {
            term?: string;
            fromLabel?: string;
            toDate?: string;
            note?: string;
            members?: Array<{ name?: string; role?: string }>;
            createdAt?: Timestamp | null;
          };
          const pick = (r: string) => (data.members || []).find((m) => m.role === r)?.name || '';
          return {
            id: `h_${d.id}`,
            termLabel: data.term || 'নির্বাচিত কমিটি',
            startDate: data.fromLabel || '',
            endDate: data.toDate || '',
            presidentName: pick('president') || '—',
            secretaryName: pick('general_secretary'),
            cashierName: pick('cashier'),
            handoverNote: data.note || '',
            createdAt: data.createdAt || null,
          };
        });
        sync();
      },
      () => {},
    );
    const u3 = onSnapshot(
      query(
        collection(db, 'roleChangeHistory'),
        where('clubId', '==', currentClubId),
        limit(60),
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoleChangeHistoryEntry, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setRoleLogs(list);
      },
      () => setRoleLogs([]),
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [currentClubId, isDemo, demoRichData]);

  // Founding-day / anniversary calculation from clubProfile.establishedDate or foundedYear
  const anniversaryInfo = useMemo(() => {
    const raw = (clubProfile as { foundedDate?: string; foundedYear?: string } | null)?.foundedDate || '';
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return null;
    }
    const [fy, fm, fd] = raw.split('-').map(Number);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let nextAnniv = new Date(now.getFullYear(), fm - 1, fd);
    if (nextAnniv < todayStart) {
      nextAnniv = new Date(now.getFullYear() + 1, fm - 1, fd);
    }
    const daysLeft = Math.round(
      (nextAnniv.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24),
    );
    const years = nextAnniv.getFullYear() - fy;
    return { foundedDate: raw, daysLeft, years };
  }, [clubProfile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!isPresident || !firebaseUser || !profile) return;
    if (!termLabel.trim() || !presidentName.trim()) {
      onToast('error', 'মেয়াদের নাম ও সভাপতির নাম লিখুন।');
      return;
    }
    setBusy(true);
    try {
      const ref = await addDoc(collection(db, 'committeeTerms'), {
        termLabel: termLabel.trim().slice(0, 80),
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        presidentName: presidentName.trim().slice(0, 120),
        secretaryName: secretaryName.trim().slice(0, 120),
        cashierName: cashierName.trim().slice(0, 120),
        handoverNote: handoverNote.trim().slice(0, 800),
        photoUrl: photoUrl.trim().slice(0, 400),
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      void logClubAudit({
        action: 'committee_history_added',
        category: 'committee',
        targetId: ref.id,
        targetName: termLabel.trim(),
        summary: `কমিটি মেয়াদ ও হস্তান্তর রেকর্ড যুক্ত: ${termLabel.trim()}`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'সভাপতি',
        actorRole: profile.role || '',
      });
      setTermLabel('');
      setStartDate('');
      setEndDate('');
      setPresidentName('');
      setSecretaryName('');
      setCashierName('');
      setHandoverNote('');
      setPhotoUrl('');
      setFormOpen(false);
      onToast('success', 'কমিটির ইতিহাস ও হস্তান্তর রেকর্ড সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#10231C]">কমিটির ইতিহাস ও মেয়াদ</h1>
              <p className="text-xs text-[#47635A]">
                পূর্ববর্তী কমিটির টাইমলাইন, দায়িত্ব হস্তান্তর রেকর্ড ও প্রতিষ্ঠাবার্ষিকী রিমাইন্ডার।
              </p>
            </div>
          </div>
          {isPresident && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#047857]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন মেয়াদ যোগ করুন</span>
            </button>
          )}
        </div>
      </section>

      {/* Founding-day Anniversary Reminder Card */}
      <section className="list-card rounded-[22px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <CalendarHeart className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#10231C]">প্রতিষ্ঠাবার্ষিকী ও শুভেচ্ছা নোটিশ</h2>
            <p className="text-xs text-[#47635A]">
              {anniversaryInfo
                ? anniversaryInfo.daysLeft === 0
                  ? `আজ ক্লাবের ${anniversaryInfo.years}তম প্রতিষ্ঠাবার্ষিকী!`
                  : `পরবর্তী প্রতিষ্ঠাবার্ষিকী (${anniversaryInfo.years} বছর পূর্তি) আসতে আর ${anniversaryInfo.daysLeft} দিন বাকি।`
                : 'ক্লাব প্রোফাইলে প্রতিষ্ঠার তারিখ সেট করলে স্বয়ংক্রিয় কাউন্টডাউন দেখা যাবে।'}
            </p>
          </div>
        </div>
        {isPresident && (
          <button
            type="button"
            onClick={() => setNoticeDraftOpen(true)}
            className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#059669]/25 bg-emerald-50 px-4 text-xs font-bold text-[#065F46]"
          >
            <Megaphone className="h-4 w-4" />
            <span>বার্ষিকী নোটিশ খসড়া তৈরি করুন</span>
          </button>
        )}
      </section>

      {/* Automatic Role & Committee Change Log */}
      {roleLogs.length > 0 && (
        <section className="list-card rounded-[22px] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C]">স্বয়ংক্রিয় পদবি পরিবর্তন লগ</h2>
              <p className="text-xs text-[#47635A]">সভাপতি কর্তৃক প্রতিটি পদবি নিয়োগ, পরিবর্তন ও ভারপ্রাপ্ত মেয়াদের রেকর্ড।</p>
            </div>
          </div>
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/10 bg-white/85">
            {roleLogs.map((log) => (
              <div key={log.id} className="space-y-1 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#10231C]">
                    {log.targetName}:{' '}
                    <span className="text-[#47635A]">{ROLE_META[log.fromRole]?.label || log.fromRole}</span> →{' '}
                    <span className="text-[#065F46]">{ROLE_META[log.toRole]?.label || log.toRole}</span>
                    {log.isActing && (
                      <span className="ml-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        ভারপ্রাপ্ত{log.actingUntil ? ` (${log.actingUntil})` : ''}
                      </span>
                    )}
                  </p>
                  {log.noticeId && (
                    <Link to={`/notices/${log.noticeId}`} className="font-semibold text-[#059669] hover:underline">
                      নোটিশ
                    </Link>
                  )}
                </div>
                <p className="text-[#47635A]">কারণ: {log.reason}</p>
                {(log.termStart || log.termEnd) && (
                  <p className="text-[11px] text-[#5B7068]">
                    মেয়াদ: {log.termStart || '—'} → {log.termEnd || 'চলমান'}
                  </p>
                )}
                {log.electionRef && (
                  <p className="text-[11px] text-[#065F46]">সূত্র: {log.electionRef}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Timeline */}
      {history.length === 0 ? (
        <div className="list-card rounded-[24px] p-10 text-center">
          <Award className="mx-auto h-10 w-10 text-emerald-400" />
          <p className="mt-3 text-base font-bold text-[#10231C]">এখনো কোনো পূর্ববর্তী কমিটির রেকর্ড নেই</p>
          <p className="mt-1 text-sm text-[#47635A]">
            কমিটির মেয়াদ শেষ হলে সভাপতি এখান থেকে দায়িত্ব হস্তান্তরের রেকর্ড ও ছবি সংরক্ষণ করতে পারবেন।
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((item) => (
            <article key={item.id} className="list-card overflow-hidden rounded-[22px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-[#065F46]">{item.termLabel}</h3>
                <span className="rounded-lg bg-emerald-50 px-3 py-1 text-xs font-bold tabular-nums text-[#065F46]">
                  {item.startDate || '—'} → {item.endDate || 'চলমান'}
                </span>
              </div>
              {item.photoUrl && (
                <img
                  src={item.photoUrl}
                  alt={item.termLabel}
                  className="max-h-64 w-full rounded-2xl object-cover"
                />
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-sm">
                <div className="rounded-xl bg-emerald-50/60 p-3">
                  <p className="text-[11px] font-semibold text-[#47635A]">সভাপতি</p>
                  <p className="font-bold text-[#10231C]">{item.presidentName}</p>
                </div>
                <div className="rounded-xl bg-emerald-50/60 p-3">
                  <p className="text-[11px] font-semibold text-[#47635A]">সাধারণ সম্পাদক</p>
                  <p className="font-bold text-[#10231C]">{item.secretaryName || '—'}</p>
                </div>
                <div className="rounded-xl bg-emerald-50/60 p-3">
                  <p className="text-[11px] font-semibold text-[#47635A]">ক্যাশিয়ার</p>
                  <p className="font-bold text-[#10231C]">{item.cashierName || '—'}</p>
                </div>
              </div>
              {item.handoverNote && (
                <div className="rounded-xl border border-[#10231C]/10 bg-white/80 p-3 text-xs leading-relaxed text-[#47635A]">
                  <p className="font-bold text-[#10231C]">হস্তান্তর নোট:</p>
                  <p className="mt-1 whitespace-pre-wrap">{item.handoverNote}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <BottomSheet
        open={formOpen}
        onClose={() => !busy && setFormOpen(false)}
        title="পূর্ববর্তী কমিটি ও হস্তান্তর রেকর্ড"
        subtitle="মেয়াদের তারিখ, নেতৃত্ব ও দায়িত্ব হস্তান্তরের বিবরণ"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <input
            type="text"
            required
            value={termLabel}
            onChange={(e) => setTermLabel(e.target.value)}
            placeholder="মেয়াদ (যেমন: ২০২৪–২০২৫ কার্যনির্বাহী কমিটি)"
            className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A]">শুরু</label>
              <BanglaDateInput
                value={startDate}
                onChange={(val) => setStartDate(val)}
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A]">শেষ</label>
              <BanglaDateInput
                value={endDate}
                onChange={(val) => setEndDate(val)}
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              />
            </div>
          </div>
          <input
            type="text"
            required
            value={presidentName}
            onChange={(e) => setPresidentName(e.target.value)}
            placeholder="সভাপতির নাম *"
            className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
          />
          <input
            type="text"
            value={secretaryName}
            onChange={(e) => setSecretaryName(e.target.value)}
            placeholder="সাধারণ সম্পাদকের নাম"
            className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
          />
          <input
            type="text"
            value={cashierName}
            onChange={(e) => setCashierName(e.target.value)}
            placeholder="ক্যাশিয়ারের নাম"
            className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
          />
          <input
            type="url"
            value={photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
            placeholder="গ্রুপ ছবির লিংক (ঐচ্ছিক https://...)"
            className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
          />
          <textarea
            rows={3}
            value={handoverNote}
            onChange={(e) => setHandoverNote(e.target.value)}
            placeholder="দায়িত্ব হস্তান্তরের নোট, তহবিল স্থিতি বা উল্লেখযোগ্য অর্জন..."
            className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>

      <MonthlyRolePerformanceReport
        clubId={currentClubId}
        clubNameBn={clubProfile?.nameBn || 'ক্লাব'}
      />

      <NoticeFormSheet
        open={noticeDraftOpen}
        onClose={() => setNoticeDraftOpen(false)}
        onSaved={(msg) => onToast('success', msg)}
      />
    </div>
  );
}
