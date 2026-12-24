import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CalendarHeart,
  Camera,
  CheckCircle2,
  ClipboardCopy,
  HandHelping,
  ImagePlus,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import { EventFormSheet } from '../components/EventFormSheet';
import {
  ExpenseRequestDetailSheet,
  ExpenseRequestFormSheet,
} from '../components/ExpenseRequestModals';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { formatMeetingDateTimeBnEn } from '../lib/datetime';
import { formatMoney } from '../lib/finance';
import { compressImageToDataUrl } from '../lib/image';
import { ROLE_META } from '../lib/roles';
import { MemberStatus, OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import {
  EVENT_LIMITS,
  EVENT_STATUS_META,
  EVENT_TYPE_META,
  EventAttendanceStatus,
  EventStatus,
  VolunteerStatus,
  getBudgetBarTone,
  getEffectiveEventStatus,
  isEventStarted,
  type EventFormInput,
  type EventPhotoRecord,
} from '../types/event';
import {
  EXPENSE_REQUEST_STATUS_META,
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';

interface EventDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function EventDetailPage({ onToast }: EventDetailPageProps) {
  const { eventId } = useParams<{ eventId: string }>();
  const { profile, clubProfile } = useAuth();
  const { members } = useMembers();
  const {
    entries,
    expenseRequests,
    getFundName,
    canManageFinance,
    canRequestExpense,
    isCommittee,
  } = useFinance();
  const {
    coversMap,
    volunteersByEvent,
    attendanceByEvent,
    photosByEvent,
    loading,
    canManageEvents,
    canManageEventPeople,
    getEventById,
    getEventFinance,
    getMyVolunteerRecord,
    updateEvent,
    cancelEvent,
    signupVolunteer,
    withdrawVolunteer,
    confirmVolunteer,
    removeVolunteer,
    setEventAttendance,
    updateEventGuestCount,
    uploadEventPhoto,
    deleteEventPhoto,
  } = useEvents();

  const event = eventId ? getEventById(eventId) : undefined;
  const canPeople = canManageEventPeople(event);

  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  const [entryFormOpen, setEntryFormOpen] = useState(false);
  const [entryInitialType, setEntryInitialType] = useState<MoneyEntryType>(MoneyEntryType.EXPENSE);
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);

  const [reqFormOpen, setReqFormOpen] = useState(false);
  const [selectedReq, setSelectedReq] = useState<ExpenseRequestRecord | null>(null);
  const [resubmitFrom, setResubmitFrom] = useState<ExpenseRequestRecord | null>(null);

  const [volBusy, setVolBusy] = useState(false);
  const [attSearch, setAttSearch] = useState('');
  const [attBusyId, setAttBusyId] = useState<string | null>(null);
  const [guestDraft, setGuestDraft] = useState<string | null>(null);
  const [guestSaving, setGuestSaving] = useState(false);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<EventPhotoRecord | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const eventEntries = useMemo(() => {
    if (!event) return [];
    return entries.filter((e) => e.eventId === event.id);
  }, [entries, event]);

  const incomeEntries = useMemo(
    () =>
      eventEntries.filter(
        (e) =>
          e.type === MoneyEntryType.INCOME ||
          e.type === MoneyEntryType.DONATION ||
          e.type === MoneyEntryType.CHANDA,
      ),
    [eventEntries],
  );

  const expenseEntries = useMemo(
    () => eventEntries.filter((e) => e.type === MoneyEntryType.EXPENSE),
    [eventEntries],
  );

  const donorEntries = useMemo(
    () =>
      eventEntries.filter(
        (e) => e.status === MoneyEntryStatus.ACTIVE && e.type === MoneyEntryType.DONATION,
      ),
    [eventEntries],
  );

  const pendingRequests = useMemo(() => {
    if (!event) return [];
    return expenseRequests.filter(
      (r) =>
        r.eventId === event.id &&
        (r.status === ExpenseRequestStatus.PENDING ||
          r.status === ExpenseRequestStatus.APPROVED),
    );
  }, [expenseRequests, event]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  const filteredMembers = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q),
    );
  }, [activeMembers, attSearch]);

  if (loading) {
    return (
      <div className="list-card rounded-[22px] p-10 text-center">
        <div className="mx-auto h-8 w-8 rounded-full border-3 border-rose-200 border-t-rose-600 animate-spin" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="space-y-4">
        <Link
          to="/events"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>অনুষ্ঠানের তালিকায় ফিরুন</span>
        </Link>
        <div className="list-card rounded-[22px] p-8 text-center">
          <p className="text-base font-bold text-[#10231C]">অনুষ্ঠানটি পাওয়া যায়নি</p>
        </div>
      </div>
    );
  }

  const effStatus = getEffectiveEventStatus(event);
  const statusMeta = EVENT_STATUS_META[effStatus];
  const typeMeta = EVENT_TYPE_META[event.type];
  const coverUrl = coversMap[event.id] || null;
  const fin = getEventFinance(event);
  const barTone = getBudgetBarTone(fin.usedPct);
  const barWidth = Math.min(100, Math.max(0, fin.usedPct));
  const started = isEventStarted(event);
  const isCompleted = effStatus === EventStatus.COMPLETED;
  const isCancelled = effStatus === EventStatus.CANCELLED;

  const volunteers = volunteersByEvent[event.id] || [];
  const confirmedVolunteers = volunteers.filter((v) => v.status === VolunteerStatus.CONFIRMED);
  const myVol = getMyVolunteerRecord(event.id);

  const attendanceList = attendanceByEvent[event.id] || [];
  const attendanceMap = new Map(attendanceList.map((a) => [a.memberId, a]));
  const presentCount = attendanceList.filter(
    (a) => a.status === EventAttendanceStatus.PRESENT,
  ).length;

  const photos = photosByEvent[event.id] || [];

  const handleUpdate = async (input: EventFormInput) => {
    await updateEvent(event, input);
    onToast('success', 'অনুষ্ঠানের তথ্য হালনাগাদ করা হয়েছে।');
  };

  const handleCancel = async () => {
    if (!cancelReason.trim()) {
      onToast('error', 'বাতিলের কারণ লিখুন।');
      return;
    }
    setCancelBusy(true);
    try {
      await cancelEvent(event, cancelReason);
      setCancelOpen(false);
      setCancelReason('');
      onToast('success', 'অনুষ্ঠানটি বাতিল করা হয়েছে (হিসাব ও ইতিহাস সংরক্ষিত আছে)।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'বাতিল করা যায়নি।');
    } finally {
      setCancelBusy(false);
    }
  };

  const handleToggleVolunteer = async () => {
    setVolBusy(true);
    try {
      if (myVol) {
        await withdrawVolunteer(event.id);
        onToast('success', 'স্বেচ্ছাসেবী তালিকা থেকে নাম প্রত্যাহার করা হয়েছে।');
      } else {
        await signupVolunteer(event, profile?.phone || '');
        onToast('success', 'স্বেচ্ছাসেবী হিসেবে আবেদন পাঠানো হয়েছে।');
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'কাজটি করা যায়নি।');
    } finally {
      setVolBusy(false);
    }
  };

  const handleToggleAttendance = async (memberId: string, name: string, number: string) => {
    if (!canPeople) return;
    const current = attendanceMap.get(memberId)?.status;
    const next =
      current === EventAttendanceStatus.PRESENT
        ? EventAttendanceStatus.ABSENT
        : EventAttendanceStatus.PRESENT;
    setAttBusyId(memberId);
    try {
      await setEventAttendance(event, memberId, name, number, next);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'হাজিরা সংরক্ষণ করা যায়নি।');
    } finally {
      setAttBusyId(null);
    }
  };

  const handleSaveGuestCount = async () => {
    const val = Math.max(0, Math.round(Number(guestDraft ?? event.guestCount) || 0));
    setGuestSaving(true);
    try {
      await updateEventGuestCount(event, val);
      setGuestDraft(null);
      onToast('success', 'অতিথির সংখ্যা সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setGuestSaving(false);
    }
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setPhotoUploading(true);
    let uploaded = 0;
    try {
      for (const file of files.slice(0, 6)) {
        const dataUrl = await compressImageToDataUrl(file, EVENT_LIMITS.photoMaxChars, 480);
        await uploadEventPhoto(event, dataUrl, '');
        uploaded += 1;
      }
      onToast('success', `${uploaded}টি ছবি আপলোড করা হয়েছে।`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleCopyFinalReport = async () => {
    const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
    const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
    const netText =
      fin.net >= 0
        ? `উদ্বৃত্ত: ${formatMoney(fin.net)} (ক্লাব তহবিলে সংরক্ষিত)`
        : `ঘাটতি: ${formatMoney(Math.abs(fin.net))}`;
    const lines = [
      clubNameEn,
      clubNameBn,
      `অনুষ্ঠানের চূড়ান্ত রিপোর্ট`,
      `────────────────────`,
      `অনুষ্ঠান: ${event.name}`,
      `তারিখ: ${formatMeetingDateTimeBnEn(event.dateTime)}`,
      `স্থান: ${event.place}`,
      `তহবিল: ${getFundName(event.fundId)}`,
      ...(event.budget > 0 ? [`বাজেট: ${formatMoney(event.budget)}`] : []),
      `মোট আয়: ${formatMoney(fin.income)}`,
      `মোট ব্যয়: ${formatMoney(fin.expense)}`,
      netText,
      `উপস্থিত সদস্য: ${presentCount} জন`,
      `অতিথি: ${event.guestCount} জন`,
      `স্বেচ্ছাসেবী: ${confirmedVolunteers.length} জন`,
    ];
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      onToast('success', 'চূড়ান্ত রিপোর্টের সারসংক্ষেপ কপি হয়েছে।');
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  const canAddMoney = canManageFinance;
  const showRequestBtn = canRequestExpense;

  return (
    <div className="space-y-4 pb-6">
      {/* Top Bar */}
      <div className="no-print flex items-center justify-between gap-2">
        <Link
          to="/events"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>অনুষ্ঠান</span>
        </Link>

        {canManageEvents && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-white bg-white/90 px-3.5 text-sm font-bold text-[#065F46] shadow-sm"
            >
              <Pencil className="h-4 w-4" />
              <span>সম্পাদনা</span>
            </button>
            {!isCancelled && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 text-sm font-bold text-rose-700 shadow-sm"
              >
                <Ban className="h-4 w-4" />
                <span>বাতিল</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Hero Header (Cover photo OR rose-to-amber gradient strip) */}
      <section className="overflow-hidden rounded-[24px] shadow-lg shadow-rose-900/10">
        <div className="relative">
          {coverUrl ? (
            <div className="relative h-56 w-full bg-slate-900 sm:h-64">
              <img
                src={coverUrl}
                alt={event.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-sm">
                    {typeMeta.label}
                  </span>
                  <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#10231C]">
                    {statusMeta.label}
                  </span>
                </div>
                <h1 className="text-2xl font-bold leading-snug break-words">{event.name}</h1>
                <p className="mt-1 text-sm font-medium text-white/90 tabular-nums">
                  {formatMeetingDateTimeBnEn(event.dateTime)}
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-gradient-to-br from-rose-600 via-rose-500 to-amber-500 p-5 text-white sm:p-6">
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-bold">
                  {typeMeta.label}
                </span>
                <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#10231C]">
                  {statusMeta.label}
                </span>
              </div>
              <h1 className="text-2xl font-bold leading-snug break-words sm:text-3xl">
                {event.name}
              </h1>
              <p className="mt-1.5 text-sm font-medium text-rose-50 tabular-nums">
                {formatMeetingDateTimeBnEn(event.dateTime)}
              </p>
            </div>
          )}
        </div>

        <div className="glass-surface divide-y divide-[#10231C]/8 px-5 py-2 text-sm">
          <div className="flex items-start gap-2.5 py-3">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span className="font-semibold text-[#10231C]">{event.place}</span>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3">
            <span className="text-[#47635A]">খরচের তহবিল</span>
            <span className="font-bold text-[#10231C]">{getFundName(event.fundId)}</span>
          </div>
          {event.inChargeName && (
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <span className="text-[#47635A]">দায়িত্বে</span>
              <span className="font-bold text-[#10231C]">{event.inChargeName}</span>
            </div>
          )}
          {event.linkedNoticeId && (
            <div className="py-3 no-print">
              <Link
                to={`/notices/${event.linkedNoticeId}`}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-800 hover:underline"
              >
                <span>সংশ্লিষ্ট নোটিশ দেখুন →</span>
              </Link>
            </div>
          )}
          {event.details && (
            <div className="py-3">
              <p className="text-xs font-semibold text-[#47635A]">বিস্তারিত</p>
              <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed text-[#10231C]">
                {event.details}
              </p>
            </div>
          )}
        </div>
      </section>

      {isCancelled && event.cancelReason && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-bold">অনুষ্ঠানটি বাতিল করা হয়েছে</p>
          <p className="mt-0.5">কারণ: {event.cancelReason}</p>
          <p className="mt-1 text-xs text-red-800/80">
            পূর্বের সকল আয়-ব্যয় ও ইতিহাস সংরক্ষিত রয়েছে।
          </p>
        </div>
      )}

      {/* Final Report Card (when completed) */}
      {isCompleted && (
        <section className="list-card rounded-[24px] border-2 border-emerald-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#065F46]">চূড়ান্ত রিপোর্ট</h2>
              <p className="text-xs text-[#47635A]">
                সর্বশেষ হিসাব ও উপস্থিতি থেকে স্বয়ংক্রিয়ভাবে তৈরি
              </p>
            </div>
            <div className="no-print flex gap-2">
              <button
                type="button"
                onClick={() => void handleCopyFinalReport()}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#065F46]"
              >
                <ClipboardCopy className="h-4 w-4" />
                <span>সারসংক্ষেপ কপি করুন</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#065F46] px-3 text-xs font-bold text-white"
              >
                <Printer className="h-4 w-4" />
                <span>প্রিন্ট</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {event.budget > 0 && (
              <div className="rounded-xl bg-slate-50 p-3 border border-[#10231C]/8">
                <p className="text-xs text-[#47635A]">বাজেট</p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C]">
                  {formatMoney(event.budget)}
                </p>
              </div>
            )}
            <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-100">
              <p className="text-xs text-emerald-800">মোট আয়</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-700">
                {formatMoney(fin.income)}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3 border border-rose-100">
              <p className="text-xs text-rose-800">মোট ব্যয়</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-rose-700">
                {formatMoney(fin.expense)}
              </p>
            </div>
            <div
              className={`rounded-xl p-3 border ${
                fin.net >= 0
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-red-50 border-red-200'
              }`}
            >
              <p className={`text-xs ${fin.net >= 0 ? 'text-emerald-800' : 'text-red-800'}`}>
                {fin.net >= 0 ? 'উদ্বৃত্ত' : 'ঘাটতি'}
              </p>
              <p
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  fin.net >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatMoney(Math.abs(fin.net))}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-100">
              <p className="text-xs text-emerald-800">উপস্থিতি + অতিথি</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-900">
                {presentCount} + {event.guestCount}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 border border-amber-100">
              <p className="text-xs text-amber-800">স্বেচ্ছাসেবী</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-amber-900">
                {confirmedVolunteers.length} জন
              </p>
            </div>
          </div>

          <p className="text-xs text-[#47635A]">
            নোট: উদ্বৃত্ত টাকা আলাদা ক্যাশ নয় — ক্লাবের {getFundName(event.fundId)} ব্যালেন্সেই সংরক্ষিত আছে।
          </p>
        </section>
      )}

      {/* Event Accounts (Single Money System) */}
      <section className="list-card rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#10231C]">অনুষ্ঠানের হিসাব</h2>
            <p className="text-xs text-[#47635A]">
              মূল হিসাব বইয়ের সাথে যুক্ত ({getFundName(event.fundId)}) — দ্বিগুণ হিসাব হয় না।
            </p>
          </div>
        </div>

        {/* Summary Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#10231C]/8 bg-slate-50 p-3">
            <p className="text-xs font-semibold text-[#47635A]">বাজেট</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">
              {event.budget > 0 ? formatMoney(event.budget) : 'নির্ধারিত নয়'}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 p-3">
            <p className="text-xs font-semibold text-emerald-800">মোট আয়</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-700">
              {formatMoney(fin.income)}
            </p>
          </div>
          <div className="rounded-2xl border border-rose-100 bg-rose-50/80 p-3">
            <p className="text-xs font-semibold text-rose-800">মোট ব্যয়</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-700">
              {formatMoney(fin.expense)}
            </p>
          </div>
          <div
            className={`rounded-2xl border p-3 ${
              fin.net >= 0
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-red-200 bg-red-50'
            }`}
          >
            <p
              className={`text-xs font-semibold ${
                fin.net >= 0 ? 'text-emerald-800' : 'text-red-800'
              }`}
            >
              {fin.net >= 0 ? 'উদ্বৃত্ত' : 'ঘাটতি'}
            </p>
            <p
              className={`mt-0.5 text-lg font-bold tabular-nums ${
                fin.net >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {formatMoney(Math.abs(fin.net))}
            </p>
          </div>
        </div>

        {/* Budget Bar */}
        {event.budget > 0 && (
          <div className="space-y-1.5 rounded-2xl border border-[#10231C]/8 bg-white/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
              <span className={barTone.textClass}>
                {barTone.label} ({fin.usedPct}%)
              </span>
              <span className="text-[#10231C]">
                {formatMoney(fin.expense)} / {formatMoney(event.budget)}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${barTone.barClass}`}
                style={{ width: `${barWidth}%` }}
              />
            </div>
          </div>
        )}

        {/* Action buttons for finance entries / expense requests */}
        {(canAddMoney || showRequestBtn) && (
          <div className="no-print flex flex-wrap gap-2">
            {canAddMoney && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntry(null);
                    setEditingReceipt(null);
                    setEntryInitialType(MoneyEntryType.INCOME);
                    setEntryFormOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>আয় যোগ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntry(null);
                    setEditingReceipt(null);
                    setEntryInitialType(MoneyEntryType.DONATION);
                    setEntryFormOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-teal-600 px-4 text-sm font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>অনুদান</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntry(null);
                    setEditingReceipt(null);
                    setEntryInitialType(MoneyEntryType.EXPENSE);
                    setEntryFormOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>ব্যয় যোগ</span>
                </button>
              </>
            )}
            {showRequestBtn && (
              <button
                type="button"
                onClick={() => {
                  setResubmitFrom(null);
                  setReqFormOpen(true);
                }}
                className="tap-scale inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 text-sm font-bold text-amber-900"
              >
                <Plus className="h-4 w-4" />
                <span>খরচের আবেদন</span>
              </button>
            )}
          </div>
        )}

        {isCompleted && canAddMoney && (
          <p className="text-xs font-semibold text-amber-800">
            সম্পন্ন অনুষ্ঠানে নতুন এন্ট্রি করলে নোট লেখা বাধ্যতামূলক এবং চূড়ান্ত রিপোর্ট স্বয়ংক্রিয়ভাবে হালনাগাদ হবে।
          </p>
        )}

        {/* Pending / Approved-unpaid Expense Requests (NOT counted in spent yet) */}
        {pendingRequests.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-amber-900">অনুমোদনের অপেক্ষায়</p>
              <span className="text-sm font-bold tabular-nums text-amber-900">
                {formatMoney(fin.pendingRequestsAmount)}
              </span>
            </div>
            <p className="text-[11px] text-amber-800">
              পরিশোধ না হওয়া পর্যন্ত এই টাকা মোট ব্যয়ে যোগ করা হয়নি।
            </p>
            <div className="space-y-2 pt-1">
              {pendingRequests.map((req) => {
                const rm = EXPENSE_REQUEST_STATUS_META[req.status];
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => setSelectedReq(req)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-left text-sm shadow-xs"
                  >
                    <div className="min-w-0">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${rm.badgeBg} ${rm.badgeText}`}>
                        {rm.label}
                      </span>
                      <p className="mt-0.5 truncate font-semibold text-[#10231C]">{req.category}</p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-[#10231C]">
                      {formatMoney(req.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Income Entries List */}
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-emerald-800">
            আয় ও অনুদান ({incomeEntries.length})
          </h3>
          {incomeEntries.length === 0 ? (
            <p className="text-xs text-[#47635A]">এখনো কোনো আয় বা অনুদান যুক্ত হয়নি।</p>
          ) : (
            <div className="space-y-2">
              {incomeEntries.map((entry) => (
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

        {/* Expense Entries List */}
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-rose-800">
            ব্যয় ({expenseEntries.length})
          </h3>
          {expenseEntries.length === 0 ? (
            <p className="text-xs text-[#47635A]">এখনো কোনো ব্যয় যুক্ত হয়নি।</p>
          ) : (
            <div className="space-y-2">
              {expenseEntries.map((entry) => (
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

        {/* Event Donor List */}
        {donorEntries.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#10231C]/8">
            <h3 className="text-sm font-bold text-teal-800">
              এই অনুষ্ঠানের দাতাদের তালিকা ({donorEntries.length})
            </h3>
            <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/85">
              {donorEntries.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedEntry(d)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm"
                >
                  <span className="truncate font-semibold text-[#10231C]">
                    {d.personName || 'অজ্ঞাত দাতা'}
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-teal-700">
                    {formatMoney(d.amount)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Volunteers Section */}
      <section className="list-card rounded-[24px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HandHelping className="h-5 w-5 text-rose-600" />
            <h2 className="text-lg font-bold text-[#10231C]">
              স্বেচ্ছাসেবী ({confirmedVolunteers.length})
            </h2>
          </div>

          {!started && !isCancelled && (
            <button
              type="button"
              disabled={volBusy}
              onClick={() => void handleToggleVolunteer()}
              className={`tap-scale min-h-[44px] rounded-2xl px-4 text-sm font-bold disabled:opacity-60 ${
                myVol
                  ? 'border border-rose-200 bg-rose-50 text-rose-700'
                  : 'bg-rose-600 text-white'
              }`}
            >
              {myVol
                ? myVol.status === VolunteerStatus.CONFIRMED
                  ? 'নিশ্চিত (প্রত্যাহার)'
                  : 'আবেদন বাতিল করুন'
                : 'স্বেচ্ছাসেবী হতে চাই'}
            </button>
          )}
        </div>

        {volunteers.length === 0 ? (
          <p className="text-sm text-[#47635A]">এখনো কোনো স্বেচ্ছাসেবী যুক্ত হয়নি।</p>
        ) : (
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/90">
            {volunteers.map((v) => {
              const roleLabel = ROLE_META[v.userRole]?.label || 'সদস্য';
              const isConfirmed = v.status === VolunteerStatus.CONFIRMED;
              return (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-[#10231C]">{v.userName}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isConfirmed
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isConfirmed ? 'নিশ্চিত' : 'অপেক্ষমাণ'}
                      </span>
                    </div>
                    <p className="text-xs text-[#47635A]">
                      {roleLabel}
                      {isCommittee && v.mobile ? ` · ${v.mobile}` : ''}
                    </p>
                  </div>

                  <div className="no-print flex items-center gap-2">
                    {isCommittee && v.mobile && (
                      <a
                        href={`tel:${v.mobile}`}
                        aria-label="কল করুন"
                        className="tap-scale flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"
                      >
                        <Phone className="h-4 w-4" />
                      </a>
                    )}
                    {canPeople && !isConfirmed && (
                      <button
                        type="button"
                        onClick={() => void confirmVolunteer(v).then(() => onToast('success', 'স্বেচ্ছাসেবী নিশ্চিত হয়েছে।')).catch((e) => onToast('error', e.message))}
                        className="tap-scale inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>নিশ্চিত</span>
                      </button>
                    )}
                    {canPeople && (
                      <button
                        type="button"
                        onClick={() => void removeVolunteer(v).then(() => onToast('success', 'স্বেচ্ছাসেবী বাদ দেওয়া হয়েছে।')).catch((e) => onToast('error', e.message))}
                        aria-label="বাদ দিন"
                        className="tap-scale flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Attendance & Guest Count Section */}
      <section className="list-card rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#065F46]" />
            <h2 className="text-lg font-bold text-[#10231C]">উপস্থিতি ও অতিথি</h2>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold tabular-nums text-emerald-800">
            সদস্য: {presentCount} · অতিথি: {event.guestCount}
          </span>
        </div>

        {/* Guest Count */}
        <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-[#10231C]/8 bg-white/90 p-3.5">
          <div className="min-w-[140px] flex-1">
            <label htmlFor="guest-count" className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#47635A]">
              <Users className="h-3.5 w-3.5" />
              <span>অতিথির সংখ্যা</span>
            </label>
            {canPeople ? (
              <input
                id="guest-count"
                type="number"
                min={0}
                max={EVENT_LIMITS.maxGuests}
                value={guestDraft ?? String(event.guestCount)}
                onChange={(e) => setGuestDraft(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-base font-bold tabular-nums text-[#10231C]"
              />
            ) : (
              <p className="text-lg font-bold tabular-nums text-[#10231C]">
                {event.guestCount} জন
              </p>
            )}
          </div>
          {canPeople && guestDraft !== null && (
            <button
              type="button"
              disabled={guestSaving}
              onClick={() => void handleSaveGuestCount()}
              className="tap-scale min-h-[46px] rounded-xl bg-[#059669] px-4 text-sm font-bold text-white disabled:opacity-60"
            >
              {guestSaving ? 'হচ্ছে…' : 'সংরক্ষণ'}
            </button>
          )}
        </div>

        {canPeople && (
          <div className="no-print space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={attSearch}
                onChange={(e) => setAttSearch(e.target.value)}
                placeholder="যেমন: সদস্যের নাম বা নম্বর"
                className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-10 pr-4 text-sm text-[#10231C]"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/90">
              {filteredMembers.map((m) => {
                const isPresent =
                  attendanceMap.get(m.id)?.status === EventAttendanceStatus.PRESENT;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={attBusyId === m.id}
                    onClick={() => void handleToggleAttendance(m.id, m.name, m.memberNumber)}
                    className="flex min-h-[52px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left hover:bg-emerald-50/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C]">{m.name}</p>
                      <p className="text-[11px] text-[#47635A] tabular-nums">{m.memberNumber}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                        isPresent
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-[#47635A]'
                      }`}
                    >
                      {isPresent ? 'উপস্থিত' : 'অনুপস্থিত'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Event Photos Gallery */}
      <section className="list-card rounded-[24px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-rose-600" />
            <h2 className="text-lg font-bold text-[#10231C]">ছবি গ্যালারি ({photos.length})</h2>
          </div>

          {canPeople && (
            <>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <button
                type="button"
                disabled={photoUploading}
                onClick={() => photoInputRef.current?.click()}
                className="no-print tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-rose-600 px-3.5 text-sm font-bold text-white disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{photoUploading ? 'আপলোড হচ্ছে…' : 'ছবি যোগ করুন'}</span>
              </button>
            </>
          )}
        </div>

        {photos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#10231C]/15 bg-white/60 p-6 text-center">
            <CalendarHeart className="mx-auto h-7 w-7 text-rose-300" />
            <p className="mt-2 text-sm text-[#47635A]">এখনো কোনো ছবি আপলোড করা হয়নি।</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightboxPhoto(photo)}
                className="tap-scale group relative aspect-square overflow-hidden rounded-2xl border border-[#10231C]/10 bg-slate-100"
              >
                <img
                  src={photo.dataUrl}
                  alt={photo.caption || event.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Edit Event Sheet */}
      <EventFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingEvent={event}
        existingCoverUrl={coverUrl}
        onSubmit={handleUpdate}
      />

      {/* Cancel Event Sheet */}
      <BottomSheet
        open={cancelOpen}
        onClose={() => {
          if (!cancelBusy) setCancelOpen(false);
        }}
        title="অনুষ্ঠান বাতিল করুন"
        subtitle="হিসাব ও ইতিহাস মুছে যাবে না — শুধু বাতিল হিসেবে চিহ্নিত হবে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              disabled={cancelBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              onClick={() => void handleCancel()}
              disabled={cancelBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-60"
            >
              {cancelBusy ? 'হচ্ছে…' : 'বাতিল নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <div className="space-y-2 pb-2">
          <label htmlFor="event-cancel-reason" className="block text-sm font-bold text-[#10231C]">
            বাতিলের কারণ <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="event-cancel-reason"
            rows={3}
            maxLength={EVENT_LIMITS.cancelReasonMax}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="যেমন: বৈরী আবহাওয়ার কারণে স্থগিত"
            className="w-full rounded-2xl border border-rose-300 bg-white px-4 py-3 text-base text-[#10231C]"
          />
        </div>
      </BottomSheet>

      {/* Finance Entry Form Sheet */}
      <EntryFormSheet
        open={entryFormOpen}
        onClose={() => setEntryFormOpen(false)}
        initialType={entryInitialType}
        editingEntry={editingEntry}
        initialReceiptUrl={editingReceipt}
        defaultFundId={event.fundId}
        presetEventId={event.id}
        presetEventName={event.name}
        requireNote={isCompleted && !editingEntry}
        onSaved={(msg) => onToast('success', msg)}
      />

      {/* Finance Entry Detail Sheet */}
      <EntryDetailSheet
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onEdit={(entry, receiptUrl) => {
          setSelectedEntry(null);
          setEditingEntry(entry);
          setEditingReceipt(receiptUrl);
          setEntryFormOpen(true);
        }}
        onToast={onToast}
      />

      {/* Expense Request Form & Detail */}
      <ExpenseRequestFormSheet
        open={reqFormOpen}
        onClose={() => setReqFormOpen(false)}
        resubmitFrom={resubmitFrom}
        defaultFundId={event.fundId}
        presetEventId={event.id}
        presetEventName={event.name}
        onSaved={(msg) => onToast('success', msg)}
      />

      <ExpenseRequestDetailSheet
        request={selectedReq}
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        onResubmit={(req) => {
          setResubmitFrom(req);
          setReqFormOpen(true);
        }}
        onToast={onToast}
      />

      {/* Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="mb-3 flex w-full max-w-2xl items-center justify-between gap-2 text-white">
            <span className="truncate text-xs text-white/80">
              আপলোড: {lightboxPhoto.uploadedByName}
            </span>
            <div className="flex items-center gap-2">
              {canPeople && (
                <button
                  type="button"
                  onClick={() => {
                    const target = lightboxPhoto;
                    setLightboxPhoto(null);
                    void deleteEventPhoto(target)
                      .then(() => onToast('success', 'ছবি মুছে ফেলা হয়েছে।'))
                      .catch((e) => onToast('error', e.message));
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-red-600 px-3 text-xs font-bold text-white"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>মুছুন</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="বন্ধ করুন"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <img
            src={lightboxPhoto.dataUrl}
            alt={lightboxPhoto.caption || event.name}
            referrerPolicy="no-referrer"
            className="max-h-[80dvh] w-full max-w-2xl rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
