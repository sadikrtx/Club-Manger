import { useEffect, useState } from 'react';
import { BookOpenCheck, Calendar, CheckCircle2, MapPin, Plus, Users } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateUnified, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';
import type { TrainingCourse, TrainingParticipant } from '../types/features2';

interface Props {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function TrainingCoursesPage({ onToast }: Props) {
  const { firebaseUser, profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const isCommittee = COMMITTEE_ROLES.includes(effectiveRole);

  const [courses, setCourses] = useState<TrainingCourse[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [trainer, setTrainer] = useState('');
  const [category, setCategory] = useState('দক্ষতা উন্নয়ন');
  const [date, setDate] = useState(getLocalTodayIso());
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [capacity, setCapacity] = useState('40');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!activeClubId || !firebaseUser) return;
    return onSnapshot(
      query(collection(db, 'trainingCourses'), where('clubId', '==', activeClubId), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TrainingCourse);
        list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setCourses(list);
      },
      () => setCourses([]),
    );
  }, [activeClubId, firebaseUser]);

  const handleCreate = async () => {
    if (!activeClubId || !firebaseUser || !title.trim()) {
      onToast('error', 'প্রশিক্ষণের শিরোনাম লিখুন।');
      return;
    }
    setSaving(true);
    try {
      const ref = doc(collection(db, 'trainingCourses'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClubId,
        title: title.trim().slice(0, 160),
        trainer: trainer.trim().slice(0, 100),
        category: category.trim().slice(0, 80),
        date: date || getLocalTodayIso(),
        time: time.trim().slice(0, 40),
        venue: venue.trim().slice(0, 180),
        capacity: Math.max(1, Math.min(500, Number(capacity) || 40)),
        participants: [],
        status: 'upcoming',
        note: note.trim().slice(0, 600),
        createdBy: firebaseUser.uid,
        createdByName: (profile?.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSheetOpen(false);
      setTitle('');
      setTrainer('');
      setVenue('');
      setNote('');
      onToast('success', 'নতুন প্রশিক্ষণ/কোর্স যুক্ত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleEnroll = async (course: TrainingCourse) => {
    if (!firebaseUser) return;
    const exists = course.participants.some((p) => p.uid === firebaseUser.uid);
    let next: TrainingParticipant[];
    if (exists) {
      next = course.participants.filter((p) => p.uid !== firebaseUser.uid);
    } else {
      if (course.participants.length >= course.capacity) {
        onToast('error', 'আসন সংখ্যা পূর্ণ হয়ে গেছে।');
        return;
      }
      next = [
        ...course.participants,
        {
          uid: firebaseUser.uid,
          name: profile?.name || 'সদস্য',
          completed: false,
          joinedAt: getLocalTodayIso(),
        },
      ];
    }
    try {
      await updateDoc(doc(db, 'trainingCourses', course.id), {
        participants: next,
        updatedAt: serverTimestamp(),
      });
      onToast('success', exists ? 'নাম প্রত্যাহার করা হয়েছে।' : 'নিবন্ধন সম্পন্ন হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  const markCompleted = async (course: TrainingCourse) => {
    try {
      await updateDoc(doc(db, 'trainingCourses', course.id), {
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'কোর্সটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4 pb-10">
      <section className="glass-surface flex flex-col gap-3 rounded-[22px] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#10231C]">প্রশিক্ষণ ও কোর্স</h1>
          <p className="text-xs text-[#47635A]">কর্মশালা, কোচিং ক্যাম্প ও দক্ষতা উন্নয়ন নিবন্ধন</p>
        </div>
        {isCommittee && (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="tap-scale inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন কোর্স</span>
          </button>
        )}
      </section>

      {courses.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="এখনো কোনো প্রশিক্ষণ বা কোর্স নেই"
          description="প্রাথমিক চিকিৎসা, নেতৃত্ব, খেলাধুলার কোচিং বা আইটি কর্মশালা যুক্ত করুন।"
          ctaLabel={isCommittee ? 'প্রথম কোর্স যোগ করুন' : undefined}
          onCtaClick={isCommittee ? () => setSheetOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {courses.map((c) => {
            const joined = Boolean(firebaseUser && c.participants.some((p) => p.uid === firebaseUser.uid));
            return (
              <article key={c.id} className="list-card rounded-[20px] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-[#10231C]">{c.title}</p>
                    <p className="text-xs text-[#47635A]">
                      {c.category} {c.trainer ? `· প্রশিক্ষক: ${c.trainer}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${c.status === 'completed' ? 'bg-slate-100 text-slate-700' : 'bg-[#ECFDF5] text-[#065F46]'}`}>
                    {c.status === 'completed' ? 'সম্পন্ন' : 'আসন্ন'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#47635A]">
                  <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{formatDateUnified(c.date)}{c.time ? ` · ${c.time}` : ''}</span>
                  {c.venue && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{c.venue}</span>}
                  <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{toBanglaDigits(c.participants.length)}/{toBanglaDigits(c.capacity)} জন</span>
                </div>
                {c.note && <p className="text-xs text-[#47635A]">{c.note}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  {c.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => void toggleEnroll(c)}
                      className={`min-h-[38px] rounded-xl px-3.5 text-xs font-bold ${
                        joined
                          ? 'border border-emerald-200 bg-[#ECFDF5] text-[#065F46]'
                          : 'bg-[#059669] text-white'
                      }`}
                    >
                      {joined ? 'নিবন্ধিত ✓ (বাতিল করুন)' : 'অংশগ্রহণ করুন'}
                    </button>
                  )}
                  {isCommittee && c.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => void markCompleted(c)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>সম্পন্ন</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => !saving && setSheetOpen(false)}
        title="নতুন প্রশিক্ষণ / কোর্স"
        footer={
          <button type="button" disabled={saving} onClick={() => void handleCreate()} className="min-h-[46px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60">
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'প্রকাশ করুন'}
          </button>
        }
      >
        <div className="space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="কোর্স / কর্মশালার নাম *" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input value={trainer} onChange={(e) => setTrainer(e.target.value)} placeholder="প্রশিক্ষকের নাম" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="বিষয়" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-2 text-xs" />
            <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="সময় (বিকাল ৪টা)" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-2 text-xs" />
            <input type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="আসন" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-2 text-xs" />
          </div>
          <input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="স্থান" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="বিস্তারিত" className="w-full rounded-xl border border-[#10231C]/12 bg-white px-3 py-2 text-sm" />
        </div>
      </BottomSheet>
    </div>
  );
}
