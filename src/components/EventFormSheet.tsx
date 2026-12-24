import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { getDefaultFutureDateTime, isPastDateOrTime, splitDateTime } from '../lib/datetime';
import { compressImageToDataUrl } from '../lib/image';
import { toEnglishDigits } from '../lib/members';
import { MemberStatus } from '../types/club';
import {
  EVENT_LIMITS,
  EVENT_STATUS_META,
  EVENT_TYPE_META,
  EventStatus,
  EventType,
  type EventFormInput,
  type EventRecord,
} from '../types/event';
import { BanglaDateInput } from './BanglaDateInput';

interface EventFormSheetProps {
  open: boolean;
  onClose: () => void;
  editingEvent?: EventRecord | null;
  existingCoverUrl?: string | null;
  onSubmit: (input: EventFormInput) => Promise<void>;
}

const EVENT_TYPE_LIST: EventType[] = [
  EventType.SPORTS,
  EventType.CULTURAL,
  EventType.SOCIAL,
  EventType.RELIGIOUS,
  EventType.EDUCATIONAL,
  EventType.OTHER,
];

const MANUAL_STATUS_LIST: EventStatus[] = [
  EventStatus.UPCOMING,
  EventStatus.ONGOING,
  EventStatus.COMPLETED,
];

export function EventFormSheet({
  open,
  onClose,
  editingEvent = null,
  existingCoverUrl = null,
  onSubmit,
}: EventFormSheetProps) {
  const { funds } = useFinance();
  const { members } = useMembers();
  const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);

  const [name, setName] = useState('');
  const [type, setType] = useState<EventType>(EventType.CULTURAL);
  const [date, setDate] = useState(() => getDefaultFutureDateTime(16).date);
  const [time, setTime] = useState('16:00');
  const [place, setPlace] = useState('');
  const [details, setDetails] = useState('');
  const [budgetStr, setBudgetStr] = useState('');
  const [fundId, setFundId] = useState('main');
  const [inChargeMemberId, setInChargeMemberId] = useState('');
  const [postNotice, setPostNotice] = useState(true);
  const [manualStatus, setManualStatus] = useState(false);
  const [status, setStatus] = useState<EventStatus>(EventStatus.UPCOMING);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [coverChanged, setCoverChanged] = useState(false);
  const [removeCover, setRemoveCover] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingEvent) {
      const parts = splitDateTime(editingEvent.dateTime);
      setName(editingEvent.name);
      setType(editingEvent.type);
      setDate(parts.date);
      setTime(parts.time);
      setPlace(editingEvent.place);
      setDetails(editingEvent.details);
      setBudgetStr(editingEvent.budget > 0 ? String(editingEvent.budget) : '');
      setFundId(editingEvent.fundId || funds[0]?.id || 'main');
      setInChargeMemberId(editingEvent.inChargeMemberId || '');
      setPostNotice(false);
      setManualStatus(editingEvent.manualStatus);
      setStatus(editingEvent.status);
      setCoverDataUrl(existingCoverUrl || null);
    } else {
      const def = getDefaultFutureDateTime(16);
      setName('');
      setType(EventType.CULTURAL);
      setDate(def.date);
      setTime(def.time);
      setPlace('');
      setDetails('');
      setBudgetStr('');
      setFundId(funds[0]?.id || 'main');
      setInChargeMemberId('');
      setPostNotice(true);
      setManualStatus(false);
      setStatus(EventStatus.UPCOMING);
      setCoverDataUrl(null);
    }
    setCoverChanged(false);
    setRemoveCover(false);
    setCoverBusy(false);
    setSaving(false);
    setError(null);
  }, [open, editingEvent, existingCoverUrl]);

  const handleCoverPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCoverBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        EVENT_LIMITS.coverMaxChars,
        420,
      );
      setCoverDataUrl(compressed);
      setCoverChanged(true);
      setRemoveCover(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'কভার ছবি নেওয়া যায়নি।');
    } finally {
      setCoverBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedPlace = place.trim();
    if (!trimmedName) {
      setError('অনুষ্ঠানের নাম লিখুন।');
      return;
    }
    if (!trimmedPlace) {
      setError('অনুষ্ঠানের স্থান লিখুন।');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
      setError('সঠিক তারিখ ও সময় নির্বাচন করুন।');
      return;
    }

    let budget = 0;
    if (budgetStr.trim() !== '') {
      const cleaned = toEnglishDigits(budgetStr).replace(/,/g, '').trim();
      const parsed = Number(cleaned);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > EVENT_LIMITS.maxBudget) {
        setError('সঠিক বাজেট পরিমাণ লিখুন (0 বা তার বেশি)।');
        return;
      }
      budget = Math.round(parsed);
    }

    setSaving(true);
    try {
      await onSubmit({
        name: trimmedName,
        type,
        dateTime: `${date}T${time}`,
        place: trimmedPlace,
        details: details.trim(),
        budget,
        fundId: fundId || 'main',
        inChargeMemberId,
        status: editingEvent && editingEvent.status === EventStatus.CANCELLED
          ? EventStatus.CANCELLED
          : status,
        manualStatus,
        postNotice,
        coverDataUrl: coverChanged ? coverDataUrl : undefined,
        removeCover,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const previewCover = removeCover ? null : coverDataUrl;

  return (
    <BottomSheet
      open={open}
      size="lg"
      onClose={() => {
        if (!saving && !coverBusy) onClose();
      }}
      title={editingEvent ? 'অনুষ্ঠান সম্পাদনা' : 'নতুন অনুষ্ঠান যোগ করুন'}
      subtitle="তথ্য পূরণ করে সংরক্ষণ করুন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || coverBusy}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="event-form"
            disabled={saving || coverBusy}
            className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : editingEvent ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="event-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        <div>
          <label htmlFor="event-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            অনুষ্ঠানের নাম <span className="text-rose-600">*</span>
          </label>
          <input
            id="event-name"
            type="text"
            maxLength={EVENT_LIMITS.nameMax}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: বার্ষিক ক্রীড়া প্রতিযোগিতা 2026"
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">ধরন</p>
          <div className="flex flex-wrap gap-2">
            {EVENT_TYPE_LIST.map((t) => {
              const active = type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`tap-scale min-h-[44px] rounded-2xl border px-3.5 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {EVENT_TYPE_META[t].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="event-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              তারিখ <span className="text-rose-600">*</span>
            </label>
            <BanglaDateInput
              id="event-date"
              value={date}
              onChange={(val) => setDate(val)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-3 text-base text-[#10231C]"
            />
          </div>
          <div>
            <label htmlFor="event-time" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              সময় <span className="text-rose-600">*</span>
            </label>
            <input
              id="event-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-3 text-base text-[#10231C]"
            />
          </div>
        </div>

        {date && isPastDateOrTime(date, time) && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            সতর্কতা: আপনি অতীতের একটি তারিখ বা সময় নির্বাচন করেছেন।
          </div>
        )}

        <div>
          <label htmlFor="event-place" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            স্থান <span className="text-rose-600">*</span>
          </label>
          <input
            id="event-place"
            type="text"
            maxLength={EVENT_LIMITS.placeMax}
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="যেমন: বানবাড়িয়া উচ্চ বিদ্যালয় মাঠ"
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="event-budget" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              বাজেট (৳, ঐচ্ছিক)
            </label>
            <input
              id="event-budget"
              type="text"
              inputMode="numeric"
              value={budgetStr}
              onChange={(e) => setBudgetStr(e.target.value)}
              placeholder="যেমন: 15000"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base tabular-nums text-[#10231C] placeholder:text-[#47635A]/60"
            />
          </div>
          <div>
            <label htmlFor="event-fund" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              কোন তহবিল থেকে খরচ হবে
            </label>
            <select
              id="event-fund"
              value={fundId}
              onChange={(e) => setFundId(e.target.value)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-3 text-base text-[#10231C]"
            >
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="event-incharge" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            দায়িত্বে কে (ঐচ্ছিক)
          </label>
          <select
            id="event-incharge"
            value={inChargeMemberId}
            onChange={(e) => setInChargeMemberId(e.target.value)}
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-3 text-base text-[#10231C]"
          >
            <option value="">নির্বাচন করুন</option>
            {(activeMembers.length > 0 ? activeMembers : members).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.memberNumber})
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-[#47635A]">
            দায়িত্বপ্রাপ্ত সদস্য এই অনুষ্ঠানের স্বেচ্ছাসেবী, হাজিরা ও ছবি পরিচালনা করতে পারবেন।
          </p>
        </div>

        <div>
          <label htmlFor="event-details" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            বিস্তারিত (ঐচ্ছিক)
          </label>
          <textarea
            id="event-details"
            rows={3}
            maxLength={EVENT_LIMITS.detailsMax}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="যেমন: কর্মসূচির বিবরণ, নিয়মাবলী ও বিশেষ নির্দেশনা"
            className="w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 py-3 text-base text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        {editingEvent && editingEvent.status !== EventStatus.CANCELLED && (
          <div className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-white/90 p-3.5">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-[#10231C]">
              <input
                type="checkbox"
                checked={manualStatus}
                onChange={(e) => setManualStatus(e.target.checked)}
                className="h-5 w-5 rounded accent-rose-600"
              />
              <span>অবস্থা ম্যানুয়ালি পরিবর্তন করুন</span>
            </label>
            {manualStatus && (
              <div className="flex flex-wrap gap-2 pt-1">
                {MANUAL_STATUS_LIST.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`tap-scale min-h-[42px] rounded-xl border px-3.5 text-sm font-semibold ${
                      status === st
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-[#10231C]/12 bg-white text-[#10231C]'
                    }`}
                  >
                    {EVENT_STATUS_META[st].label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Cover Photo */}
        <div className="flex items-center gap-3.5 rounded-2xl border border-[#065F46]/12 bg-white/90 p-3.5">
          {previewCover ? (
            <img
              src={previewCover}
              alt="কভার ছবি"
              referrerPolicy="no-referrer"
              className="h-16 w-24 shrink-0 rounded-xl border border-[#10231C]/10 object-cover"
            />
          ) : (
            <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white">
              <Camera className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#10231C]">
              {previewCover ? 'কভার ছবি যুক্ত আছে' : 'কভার ছবি (ঐচ্ছিক)'}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleCoverPick}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={coverBusy || saving}
                className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-100 px-3 text-xs font-semibold text-rose-800"
              >
                <Camera className="h-4 w-4" />
                <span>{coverBusy ? 'প্রক্রিয়া হচ্ছে…' : previewCover ? 'পরিবর্তন' : 'ছবি দিন'}</span>
              </button>
              {previewCover && (
                <button
                  type="button"
                  onClick={() => {
                    setCoverDataUrl(null);
                    setCoverChanged(false);
                    setRemoveCover(true);
                  }}
                  disabled={coverBusy || saving}
                  className="tap-scale inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>মুছুন</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Linked notice toggle */}
        {(!editingEvent || !editingEvent.linkedNoticeId) && (
          <label className="flex min-h-[48px] items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
            <input
              type="checkbox"
              checked={postNotice}
              onChange={(e) => setPostNotice(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded accent-rose-600"
            />
            <span>
              <span className="block font-bold">নোটিশ দিন</span>
              <span className="block text-xs text-amber-900/80">
                নোটিশ বোর্ডে অনুষ্ঠানের নাম, তারিখ ও স্থানসহ একটি সাধারণ নোটিশ স্বয়ংক্রিয়ভাবে পোস্ট হবে।
              </span>
            </span>
          </label>
        )}
      </form>
    </BottomSheet>
  );
}
