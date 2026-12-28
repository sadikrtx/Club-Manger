import { useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CalendarHeart,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HandHelping,
  MapPin,
  Plus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { ClubRole } from '../../types/club';
import type {
  TenantEvent,
  TenantMeeting,
  TenantSectionSharedProps,
} from './tenantTypes';

interface Props extends TenantSectionSharedProps {
  mode: 'meetings' | 'events';
  meetings: TenantMeeting[];
  events: TenantEvent[];
}

export function TenantMeetingsEventsSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  accessCan,
  members,
  meetings,
  events,
  showNotice,
}: Props) {
  const canManage = accessCan
    ? accessCan.create || accessCan.edit || accessCan.delete
    : userRole === ClubRole.PRESIDENT || userRole === ClubRole.GENERAL_SECRETARY;

  // Meeting create state
  const [mtTitle, setMtTitle] = useState('');
  const [mtDate, setMtDate] = useState(getTodayIso());
  const [mtTime, setMtTime] = useState('16:00');
  const [mtPlace, setMtPlace] = useState('');
  const [mtAgenda, setMtAgenda] = useState('');
  const [mtAudience, setMtAudience] = useState<'all' | 'committee'>('all');
  const [mtBusy, setMtBusy] = useState(false);

  // Minutes / Attendance modal inline state
  const [expandedMeetingId, setExpandedMeetingId] = useState<string | null>(null);
  const [minutesDraft, setMinutesDraft] = useState('');
  const [savingMinutes, setSavingMinutes] = useState(false);

  // Event create state
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(getTodayIso());
  const [evVenue, setEvVenue] = useState('');
  const [evBudget, setEvBudget] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evBusy, setEvBusy] = useState(false);

  const handleCreateMeeting = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || isReadOnly || !mtTitle.trim()) return;
    setMtBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'meetings'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: mtTitle.trim().slice(0, 140),
        agenda: mtAgenda.trim().slice(0, 1200),
        date: mtDate || getTodayIso(),
        time: mtTime || '16:00',
        place: mtPlace.trim().slice(0, 140),
        audience: mtAudience,
        status: 'scheduled',
        minutesText: '',
        rsvps: {},
        attendanceMemberIds: [],
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setMtTitle('');
      setMtPlace('');
      setMtAgenda('');
      showNotice('success', 'নতুন সভা নির্ধারণ করা হয়েছে।');
    } catch {
      showNotice('error', 'সভা সংরক্ষণ করা যায়নি।');
    } finally {
      setMtBusy(false);
    }
  };

  const handleRsvp = async (meeting: TenantMeeting, choice: 'going' | 'not_going') => {
    if (isReadOnly) return;
    try {
      const nextRsvps = { ...(meeting.rsvps || {}), [uid]: choice };
      await updateDoc(doc(db, 'clubs', club.id, 'meetings', meeting.id), {
        rsvps: nextRsvps,
        updatedAt: serverTimestamp(),
      });
    } catch {
      showNotice('error', 'উপস্থিতি মতামত সংরক্ষণ করা যায়নি।');
    }
  };

  const handleToggleMemberAttendance = async (meeting: TenantMeeting, memberId: string) => {
    if (!canManage || isReadOnly) return;
    const current = new Set(meeting.attendanceMemberIds || []);
    if (current.has(memberId)) current.delete(memberId);
    else current.add(memberId);
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'meetings', meeting.id), {
        attendanceMemberIds: [...current],
        updatedAt: serverTimestamp(),
      });
    } catch {
      showNotice('error', 'হাজিরা আপডেট করা যায়নি।');
    }
  };

  const handleSaveMinutes = async (meeting: TenantMeeting, markCompleted: boolean) => {
    if (!canManage || isReadOnly) return;
    setSavingMinutes(true);
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'meetings', meeting.id), {
        minutesText: minutesDraft.trim().slice(0, 3000),
        status: markCompleted ? 'completed' : meeting.status,
        updatedAt: serverTimestamp(),
      });
      showNotice('success', markCompleted ? 'সভা সম্পন্ন ও কার্যবিবরণী সংরক্ষিত হয়েছে।' : 'কার্যবিবরণী সংরক্ষিত হয়েছে।');
      setExpandedMeetingId(null);
    } catch {
      showNotice('error', 'কার্যবিবরণী সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingMinutes(false);
    }
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || isReadOnly || !evTitle.trim()) return;
    setEvBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'events'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: evTitle.trim().slice(0, 140),
        description: evDesc.trim().slice(0, 1500),
        date: evDate || getTodayIso(),
        venue: evVenue.trim().slice(0, 160),
        budget: Math.max(0, Number(evBudget) || 0),
        status: 'upcoming',
        volunteers: [],
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setEvTitle('');
      setEvVenue('');
      setEvBudget('');
      setEvDesc('');
      showNotice('success', 'নতুন অনুষ্ঠান যোগ করা হয়েছে।');
    } catch {
      showNotice('error', 'অনুষ্ঠান সংরক্ষণ করা যায়নি।');
    } finally {
      setEvBusy(false);
    }
  };

  const handleToggleVolunteer = async (ev: TenantEvent) => {
    if (isReadOnly) return;
    const list = ev.volunteers || [];
    const exists = list.some((v) => v.uid === uid);
    const next = exists ? list.filter((v) => v.uid !== uid) : [...list, { uid, name: userName }];
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'events', ev.id), {
        volunteers: next,
        updatedAt: serverTimestamp(),
      });
      showNotice('success', exists ? 'স্বেচ্ছাসেবক তালিকা থেকে সরানো হয়েছে।' : 'আপনি স্বেচ্ছাসেবক হিসেবে যুক্ত হয়েছেন!');
    } catch {
      showNotice('error', 'স্বেচ্ছাসেবক আপডেট করা যায়নি।');
    }
  };

  const handleEventStatus = async (ev: TenantEvent, status: TenantEvent['status']) => {
    if (!canManage || isReadOnly) return;
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'events', ev.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      showNotice('success', 'অনুষ্ঠানের অবস্থা হালনাগাদ হয়েছে।');
    } catch {
      showNotice('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  if (mode === 'meetings') {
    const activeMembers = members.filter((m) => m.status === 'active');
    return (
      <div className="space-y-4">
        {canManage && !isReadOnly && (
          <form onSubmit={handleCreateMeeting} className="glass-surface space-y-3 rounded-[24px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <CalendarClock className="h-5 w-5 text-[#059669]" />
              <span>নতুন সভা ডাকুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={mtTitle}
                onChange={(e) => setMtTitle(e.target.value)}
                placeholder="সভার শিরোনাম *"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
              />
              <input
                type="date"
                value={mtDate}
                onChange={(e) => setMtDate(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="time"
                value={mtTime}
                onChange={(e) => setMtTime(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={mtPlace}
                onChange={(e) => setMtPlace(e.target.value)}
                placeholder="স্থান (যেমন: ক্লাব কার্যালয়)"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <select
                value={mtAudience}
                onChange={(e) => setMtAudience(e.target.value as 'all' | 'committee')}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="all">সকল সদস্যের সভা</option>
                <option value="committee">শুধু কার্যকরী কমিটি</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={mtAgenda}
              onChange={(e) => setMtAgenda(e.target.value)}
              placeholder="সভার আলোচ্য সূচি / এজেন্ডা…"
              className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
            />
            <button
              type="submit"
              disabled={mtBusy || !mtTitle.trim()}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{mtBusy ? 'সংরক্ষণ হচ্ছে…' : 'সভা নির্ধারণ করুন'}</span>
            </button>
          </form>
        )}

        <section className="space-y-3">
          {meetings.length === 0 ? (
            <div className="glass-surface rounded-[24px] p-8 text-center">
              <CalendarClock className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">এখনো কোনো সভা নির্ধারিত নেই</p>
              <p className="mt-1 text-xs text-[#47635A]">নতুন সভা ডাকলে সদস্যরা এখানে RSVP ও কার্যবিবরণী দেখতে পারবেন।</p>
            </div>
          ) : (
            meetings.map((m) => {
              const rsvpEntries = Object.values(m.rsvps || {});
              const goingCount = rsvpEntries.filter((x) => x === 'going').length;
              const myRsvp = m.rsvps?.[uid];
              const attSet = new Set(m.attendanceMemberIds || []);
              const expanded = expandedMeetingId === m.id;
              return (
                <article key={m.id} className="list-card space-y-3 rounded-[22px] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#10231C]">{m.title}</h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            m.status === 'completed'
                              ? 'bg-emerald-100 text-[#065F46]'
                              : m.status === 'cancelled'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.status === 'completed' ? 'সম্পন্ন' : m.status === 'cancelled' ? 'বাতিল' : 'নির্ধারিত'}
                        </span>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#47635A]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {m.date} · {m.time}
                        </span>
                        {m.place && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {m.place}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          যোগ দেবেন: {toBanglaDigits(goingCount)} জন
                        </span>
                      </p>
                    </div>
                  </div>

                  {m.agenda && (
                    <p className="rounded-xl bg-[#F3F6F5] px-3 py-2 text-xs leading-relaxed text-[#10231C]">
                      <strong>আলোচ্য সূচি:</strong> {m.agenda}
                    </p>
                  )}

                  {m.minutesText && (
                    <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs leading-relaxed text-[#064E3B]">
                      <strong>কার্যবিবরণী ও সিদ্ধান্ত:</strong> {m.minutesText}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {m.status === 'scheduled' && !isReadOnly && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleRsvp(m, 'going')}
                          className={`tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-3 text-xs font-bold ${
                            myRsvp === 'going'
                              ? 'border-[#059669] bg-[#059669] text-white'
                              : 'border-[#065F46]/15 bg-white text-[#065F46]'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>উপস্থিত থাকব</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRsvp(m, 'not_going')}
                          className={`tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-3 text-xs font-bold ${
                            myRsvp === 'not_going'
                              ? 'border-rose-600 bg-rose-600 text-white'
                              : 'border-[#065F46]/15 bg-white text-[#47635A]'
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>পারছি না</span>
                        </button>
                      </>
                    )}
                    {canManage && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedMeetingId(expanded ? null : m.id);
                          setMinutesDraft(m.minutesText || '');
                        }}
                        className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46]"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>{expanded ? 'বন্ধ করুন' : 'হাজিরা ও কার্যবিবরণী'}</span>
                      </button>
                    )}
                  </div>

                  {expanded && canManage && (
                    <div className="space-y-3 border-t border-[#10231C]/10 pt-3">
                      <div>
                        <p className="mb-1.5 text-xs font-bold text-[#065F46]">
                          সদস্য হাজিরা ({toBanglaDigits(attSet.size)}/{toBanglaDigits(activeMembers.length)})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {activeMembers.map((mem) => {
                            const present = attSet.has(mem.id);
                            return (
                              <button
                                key={mem.id}
                                type="button"
                                onClick={() => void handleToggleMemberAttendance(m, mem.id)}
                                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold ${
                                  present
                                    ? 'border-[#059669] bg-emerald-50 text-[#065F46]'
                                    : 'border-[#10231C]/10 bg-white text-[#47635A]'
                                }`}
                              >
                                {present && <Check className="h-3 w-3" />}
                                <span>{mem.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#065F46]">
                          কার্যবিবরণী ও গৃহীত সিদ্ধান্ত
                        </label>
                        <textarea
                          rows={3}
                          value={minutesDraft}
                          onChange={(e) => setMinutesDraft(e.target.value)}
                          placeholder="সভার মূল সিদ্ধান্তগুলো লিখুন…"
                          className="w-full rounded-xl border border-[#065F46]/15 bg-white p-2.5 text-xs"
                        />
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={savingMinutes}
                            onClick={() => void handleSaveMinutes(m, false)}
                            className="rounded-xl border border-[#065F46]/20 bg-white px-3 py-2 text-xs font-bold text-[#065F46]"
                          >
                            সংরক্ষণ
                          </button>
                          {m.status !== 'completed' && (
                            <button
                              type="button"
                              disabled={savingMinutes}
                              onClick={() => void handleSaveMinutes(m, true)}
                              className="rounded-xl bg-[#059669] px-3 py-2 text-xs font-bold text-white"
                            >
                              সভা সম্পন্ন ঘোষণা ও সংরক্ষণ
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  // EVENTS TAB
  return (
    <div className="space-y-4">
      {canManage && !isReadOnly && (
        <form onSubmit={handleCreateEvent} className="glass-surface space-y-3 rounded-[24px] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <CalendarHeart className="h-5 w-5 text-[#059669]" />
            <span>নতুন অনুষ্ঠান যোগ করুন</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="অনুষ্ঠানের নাম *"
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
            />
            <input
              type="date"
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <input
              type="number"
              value={evBudget}
              onChange={(e) => setEvBudget(e.target.value)}
              placeholder="বাজেট (৳)"
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
          </div>
          <input
            type="text"
            value={evVenue}
            onChange={(e) => setEvVenue(e.target.value)}
            placeholder="স্থান / ভেন্যু"
            className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
          />
          <textarea
            rows={2}
            value={evDesc}
            onChange={(e) => setEvDesc(e.target.value)}
            placeholder="অনুষ্ঠানের বিবরণ…"
            className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
          />
          <button
            type="submit"
            disabled={evBusy || !evTitle.trim()}
            className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{evBusy ? 'সংরক্ষণ হচ্ছে…' : 'অনুষ্ঠান তৈরি করুন'}</span>
          </button>
        </form>
      )}

      <section className="space-y-3">
        {events.length === 0 ? (
          <div className="glass-surface rounded-[24px] p-8 text-center">
            <CalendarHeart className="mx-auto h-9 w-9 text-[#059669]/50" />
            <p className="mt-2 text-sm font-bold text-[#10231C]">এখনো কোনো অনুষ্ঠান যোগ করা হয়নি</p>
            <p className="mt-1 text-xs text-[#47635A]">অনুষ্ঠান যোগ করলে স্বেচ্ছাসেবী তালিকা ও ক্লাব ফিড আপডেট পাবেন।</p>
          </div>
        ) : (
          events.map((ev) => {
            const volunteers = ev.volunteers || [];
            const isVol = volunteers.some((v) => v.uid === uid);
            return (
              <article key={ev.id} className="list-card space-y-3 rounded-[22px] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#10231C]">{ev.title}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          ev.status === 'completed'
                            ? 'bg-emerald-100 text-[#065F46]'
                            : ev.status === 'cancelled'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {ev.status === 'completed'
                          ? 'সম্পন্ন'
                          : ev.status === 'cancelled'
                            ? 'বাতিল'
                            : ev.status === 'ongoing'
                              ? 'চলমান'
                              : 'আসন্ন'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#47635A]">
                      তারিখ: {ev.date} {ev.venue ? `· স্থান: ${ev.venue}` : ''}
                      {ev.budget > 0 ? ` · বাজেট: ৳${toBanglaDigits(ev.budget)}` : ''}
                    </p>
                  </div>
                  <span className="rounded-xl bg-[#F3F6F5] px-2.5 py-1 text-xs font-bold text-[#065F46]">
                    স্বেচ্ছাসেবক: {toBanglaDigits(volunteers.length)} জন
                  </span>
                </div>

                {ev.description && (
                  <p className="text-xs leading-relaxed text-[#47635A]">{ev.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {ev.status !== 'cancelled' && ev.status !== 'completed' && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => void handleToggleVolunteer(ev)}
                      className={`tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                        isVol
                          ? 'border-[#059669] bg-[#059669] text-white'
                          : 'border-[#065F46]/15 bg-white text-[#065F46]'
                      }`}
                    >
                      <HandHelping className="h-3.5 w-3.5" />
                      <span>{isVol ? 'স্বেচ্ছাসেবক (যুক্ত আছেন)' : 'স্বেচ্ছাসেবক হিসেবে নাম দিন'}</span>
                    </button>
                  )}
                  {canManage && !isReadOnly && ev.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => void handleEventStatus(ev, 'completed')}
                      className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#065F46]"
                    >
                      সম্পন্ন চিহ্নিত করুন
                    </button>
                  )}
                  {canManage && !isReadOnly && ev.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => void handleEventStatus(ev, 'cancelled')}
                      className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                    >
                      বাতিল
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
