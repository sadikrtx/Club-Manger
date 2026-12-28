import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  HandHelping,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { useEvents } from '../context/EventsContext';
import { usePlatform } from '../context/PlatformContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { pushClubNotification, resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn } from '../lib/finance';
import { getTodayIso } from '../lib/members';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';

interface VolunteerSignup {
  uid: string;
  name: string;
  mobile: string;
}

interface VolunteerSlot {
  id: string;
  clubId: string;
  eventId: string;
  eventName: string;
  date: string;
  roleTitle: string;
  shiftTime: string;
  capacity: number;
  signups: VolunteerSignup[];
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

interface VolunteerRosterPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function VolunteerRosterPage({ onToast }: VolunteerRosterPageProps) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { events } = useEvents();

  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);
  const isPresident = role === ClubRole.PRESIDENT;

  const [slots, setSlots] = useState<VolunteerSlot[]>([]);
  const [formOpen, setFormOpen] = useState(false);

  const [eventId, setEventId] = useState('');
  const [eventName, setEventName] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [roleTitle, setRoleTitle] = useState('');
  const [shiftTime, setShiftTime] = useState('');
  const [capacity, setCapacity] = useState('5');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isDemo && demoRichData) {
      const list = [...(demoRichData.volunteerSlots as unknown as VolunteerSlot[])].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      setSlots(list);
      return;
    }
    const qSlots = query(
      collection(db, 'volunteerSlots'),
      where('clubId', '==', effectiveClubId),
    );
    const unsub = onSnapshot(
      qSlots,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as VolunteerSlot)
          .sort((a, b) => a.date.localeCompare(b.date));
        setSlots(list);
      },
      () => {},
    );
    return () => unsub();
  }, [effectiveClubId, isDemo, demoRichData]);

  const upcomingEvents = useMemo(
    () => events.filter((ev) => ev.status !== 'cancelled'),
    [events],
  );

  const handleSelectEvent = (id: string) => {
    setEventId(id);
    const ev = events.find((e) => e.id === id);
    if (ev) {
      setEventName(ev.name);
      if (ev.date) setDate(ev.date);
    }
  };

  const handleCreateSlot = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile || !isCommittee) return;
    if (!roleTitle.trim() || !(eventName.trim() || eventId)) {
      onToast('error', 'অনুষ্ঠান এবং দায়িত্বের নাম লিখুন।');
      return;
    }
    const cap = Math.max(1, Math.min(100, Math.round(Number(capacity) || 1)));
    setBusy(true);
    try {
      const ref = doc(collection(db, 'volunteerSlots'));
      const evLabel = eventName.trim() || 'ক্লাব কার্যক্রম';
      await setDoc(ref, {
        id: ref.id,
        clubId: effectiveClubId,
        eventId: eventId || '',
        eventName: evLabel.slice(0, 160),
        date,
        roleTitle: roleTitle.trim().slice(0, 120),
        shiftTime: shiftTime.trim().slice(0, 80),
        capacity: cap,
        signups: [],
        note: note.trim().slice(0, 300),
        createdBy: firebaseUser.uid,
        createdByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRoleTitle('');
      setShiftTime('');
      setNote('');
      setFormOpen(false);
      onToast('success', 'স্বেচ্ছাসেবী দায়িত্বের স্লট তৈরি হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleSignup = async (slot: VolunteerSlot) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile) return;
    const uid = firebaseUser.uid;
    const joined = slot.signups.some((s) => s.uid === uid);
    if (!joined && slot.signups.length >= slot.capacity) {
      onToast('error', 'এই দায়িত্বের সব আসন পূর্ণ হয়ে গেছে।');
      return;
    }
    const nextSignups = joined
      ? slot.signups.filter((s) => s.uid !== uid)
      : [
          ...slot.signups,
          {
            uid,
            name: (profile.name || 'সদস্য').slice(0, 80),
            mobile: (profile.phone || '').slice(0, 24),
          },
        ];
    try {
      await updateDoc(doc(db, 'volunteerSlots', slot.id), {
        signups: nextSignups,
        updatedAt: serverTimestamp(),
      });
      onToast('success', joined ? 'দায়িত্ব থেকে নাম সরানো হয়েছে।' : 'স্বেচ্ছাসেবী হিসেবে নাম যুক্ত হয়েছে!');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  const handleSendReminder = async (slot: VolunteerSlot) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile || !isCommittee) return;
    try {
      await pushClubNotification({
        clubId: effectiveClubId,
        audience: 'all',
        type: 'volunteer',
        title: `স্বেচ্ছাসেবী রিমাইন্ডার: ${slot.roleTitle}`,
        body: `${slot.eventName} (${formatDateBnEn(slot.date)})${
          slot.shiftTime ? ` · সময়: ${slot.shiftTime}` : ''
        } — স্লটে ${slot.signups.length}/${slot.capacity} জন যুক্ত হয়েছেন।`,
        linkTo: '/volunteers',
        createdBy: firebaseUser.uid,
        createdByName: profile.name || 'কমিটি',
      });
      onToast('success', 'সব স্বেচ্ছাসেবীকে নোটিফিকেশন রিমাইন্ডার পাঠানো হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  const handleDeleteSlot = async (slot: VolunteerSlot) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!isPresident) return;
    try {
      await deleteDoc(doc(db, 'volunteerSlots', slot.id));
      onToast('success', 'স্লটটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#47635A]">
          <HandHelping className="h-4 w-4 text-[#059669]" />
          <span>মোট স্লট: {slots.length}</span>
        </div>
        {isCommittee && (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>দায়িত্ব স্লট যোগ</span>
          </button>
        )}
      </div>

      {slots.length === 0 ? (
        <EmptyState
          icon={Users}
          title="কোনো স্বেচ্ছাসেবী স্লট নেই"
          ctaLabel={isCommittee ? 'দায়িত্ব স্লট যোগ' : undefined}
          onCtaClick={isCommittee ? () => setFormOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {slots.map((slot) => {
            const uid = firebaseUser?.uid || '';
            const joined = slot.signups.some((s) => s.uid === uid);
            const full = slot.signups.length >= slot.capacity;
            const pct = Math.min(100, Math.round((slot.signups.length / slot.capacity) * 100));

            return (
              <article key={slot.id} className="list-card rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#065F46]">
                      {slot.eventName}
                    </span>
                    <h2 className="mt-1.5 text-base font-bold text-[#10231C]">{slot.roleTitle}</h2>
                    <p className="text-xs text-[#47635A] tabular-nums">
                      {formatDateBnEn(slot.date)}
                      {slot.shiftTime ? ` · সময়: ${slot.shiftTime}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                      full ? 'bg-[#059669] text-white' : 'bg-[#F3F6F5] text-[#065F46]'
                    }`}
                  >
                    {slot.signups.length}/{slot.capacity} জন
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-[#10231C]/8">
                  <div className="h-full rounded-full bg-[#059669]" style={{ width: `${pct}%` }} />
                </div>

                {slot.signups.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {slot.signups.map((s) => (
                      <span
                        key={s.uid}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F3F6F5] px-2 py-0.5 text-[11px] font-semibold text-[#10231C]"
                      >
                        <CheckCircle2 className="h-3 w-3 text-[#059669]" />
                        {s.name}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!joined && full}
                    onClick={() => void toggleSignup(slot)}
                    className={`tap-scale inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold ${
                      joined
                        ? 'border border-[#10231C]/15 bg-white text-[#47635A]'
                        : full
                          ? 'bg-slate-100 text-slate-500 cursor-not-allowed'
                          : 'bg-[#059669] text-white'
                    }`}
                  >
                    {joined ? (
                      <>
                        <UserMinus className="h-4 w-4" />
                        <span>নাম সরান</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        <span>{full ? 'আসন পূর্ণ' : 'আমি থাকব'}</span>
                      </>
                    )}
                  </button>

                  {isCommittee && (
                    <button
                      type="button"
                      onClick={() => void handleSendReminder(slot)}
                      title="রিমাইন্ডার পাঠান"
                      className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#065F46]"
                    >
                      <Bell className="h-4 w-4" />
                      <span>রিমাইন্ডার</span>
                    </button>
                  )}

                  {isPresident && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSlot(slot)}
                      aria-label="মুছুন"
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={formOpen}
        onClose={() => !busy && setFormOpen(false)}
        title="নতুন স্বেচ্ছাসেবী দায়িত্ব স্লট"
      >
        <form onSubmit={handleCreateSlot} className="space-y-4">
          {upcomingEvents.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">অনুষ্ঠান নির্বাচন (ঐচ্ছিক)</label>
              <select
                value={eventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                <option value="">কাস্টম অনুষ্ঠান / সাধারণ কাজ</option>
                {upcomingEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">অনুষ্ঠান / কাজের নাম *</label>
            <input
              type="text"
              required
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="যেমন: বার্ষিক পুরস্কার বিতরণী"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">দায়িত্বের নাম *</label>
            <input
              type="text"
              required
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="যেমন: গেট শৃঙ্খলা / খাবার বিতরণ"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#10231C]">তারিখ *</label>
              <BanglaDateInput
                value={date}
                onChange={setDate}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">প্রয়োজন (জন)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">সময় / শিফট (ঐচ্ছিক)</label>
            <input
              type="text"
              value={shiftTime}
              onChange={(e) => setShiftTime(e.target.value)}
              placeholder="সকাল ৯টা – দুপুর ১টা"
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'স্লট প্রকাশ করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
