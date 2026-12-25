import { useEffect, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import {
  formatMeetingDateTimeBnEn,
  getDefaultFutureDateTime,
  isPastDateOrTime,
  splitDateTime,
} from '../lib/datetime';
import { getSaveErrorMessage } from '../lib/errors';
import {
  AUDIENCE_LABEL,
  AudienceScope,
  NOTICE_FIELD_LIMITS,
  type MeetingRecord,
} from '../types/noticeMeeting';
import { BanglaDateInput } from './BanglaDateInput';
import { BanglaTimeInput } from './BanglaTimeInput';

export interface MeetingFormPreset {
  title: string;
  place: string;
  agenda: string;
  audience?: AudienceScope;
}

interface MeetingFormSheetProps {
  open: boolean;
  onClose: () => void;
  editingMeeting?: MeetingRecord | null;
  initialPreset?: MeetingFormPreset | null;
  onSaved: (message: string, meetingId?: string) => void;
}

export function MeetingFormSheet({
  open,
  onClose,
  editingMeeting = null,
  initialPreset = null,
  onSaved,
}: MeetingFormSheetProps) {
  const { createMeeting, updateMeeting } = useNoticeMeeting();

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('16:00');
  const [place, setPlace] = useState('');
  const [agenda, setAgenda] = useState('');
  const [audience, setAudience] = useState<AudienceScope>(AudienceScope.ALL);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubmitting(false);

    if (editingMeeting) {
      const parts = splitDateTime(editingMeeting.dateTime);
      setTitle(editingMeeting.title);
      setDate(parts.date);
      setTime(parts.time);
      setPlace(editingMeeting.place);
      setAgenda(editingMeeting.agenda || '');
      setAudience(editingMeeting.audience);
    } else if (initialPreset) {
      const def = getDefaultFutureDateTime(16);
      setTitle(initialPreset.title);
      setDate(def.date);
      setTime(def.time);
      setPlace(initialPreset.place);
      setAgenda(initialPreset.agenda);
      setAudience(initialPreset.audience ?? AudienceScope.ALL);
    } else {
      const def = getDefaultFutureDateTime(16);
      setTitle('');
      setDate(def.date);
      setTime(def.time);
      setPlace('');
      setAgenda('');
      setAudience(AudienceScope.ALL);
    }
  }, [open, editingMeeting, initialPreset]);

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    const cleanPlace = place.trim();

    if (!cleanTitle) {
      setError('সভার শিরোনাম লিখুন।');
      return;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('সভার সঠিক তারিখ নির্বাচন করুন।');
      return;
    }
    if (!time || !/^\d{2}:\d{2}$/.test(time)) {
      setError('সভার সঠিক সময় নির্বাচন করুন।');
      return;
    }
    if (!cleanPlace) {
      setError('সভার স্থান লিখুন।');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        title: cleanTitle,
        date,
        time,
        place: cleanPlace,
        agenda,
        audience,
      };
      if (editingMeeting) {
        await updateMeeting(editingMeeting, payload);
        onSaved('সভার তথ্য ও সংশ্লিষ্ট নোটিশ আপডেট হয়েছে।', editingMeeting.id);
      } else {
        const meetingId = await createMeeting(payload);
        onSaved('নতুন সভা তৈরি ও নোটিশ বোর্ডে প্রকাশিত হয়েছে।', meetingId);
      }
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={editingMeeting ? 'সভা সম্পাদনা করুন' : 'নতুন সভা তৈরি করুন'}
      subtitle={
        editingMeeting
          ? 'সভা আপডেট করলে সংযুক্ত সভা নোটিশটিও স্বয়ংক্রিয়ভাবে আপডেট হবে।'
          : 'সভা তৈরি করলে নোটিশ বোর্ডে স্বয়ংক্রিয়ভাবে একটি "সভা" নোটিশ যুক্ত হবে।'
      }
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="tap-scale min-h-[50px] rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-600 px-4 text-base font-bold text-white shadow-sm hover:from-emerald-700 hover:to-emerald-700 disabled:opacity-60"
          >
            {submitting
              ? 'সংরক্ষণ হচ্ছে…'
              : editingMeeting
                ? 'আপডেট করুন'
                : 'সভা তৈরি করুন'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            সভার শিরোনাম <span className="text-rose-600">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={NOTICE_FIELD_LIMITS.TITLE_MAX}
            placeholder="যেমন: মাসিক কার্যনির্বাহী সভা"
            className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              তারিখ <span className="text-rose-600">*</span>
            </label>
            <BanglaDateInput
              value={date}
              onChange={(val) => setDate(val)}
              className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              সময় <span className="text-rose-600">*</span>
            </label>
            <BanglaTimeInput
              value={time}
              onChange={(val) => setTime(val)}
              className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>
        </div>

        {date && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) && (
          <div className="rounded-2xl border border-emerald-200 bg-[#ECFDF5]/70 px-3.5 py-2 text-xs font-bold text-[#065F46]">
            নির্ধারিত সময়: {formatMeetingDateTimeBnEn(`${date}T${time}`)}
          </div>
        )}

        {date && isPastDateOrTime(date, time) && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            সতর্কতা: আপনি অতীতের একটি তারিখ বা সময় নির্বাচন করেছেন। আসন্ন সভার জন্য ভবিষ্যতের তারিখ বেছে নিন।
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            স্থান <span className="text-rose-600">*</span>
          </label>
          <input
            type="text"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            maxLength={NOTICE_FIELD_LIMITS.PLACE_MAX}
            placeholder="যেমন: বানবাড়িয়া ক্লাব অফিস কক্ষ"
            className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            আলোচ্য বিষয় (এজেন্ডা)
          </label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {[
              {
                label: 'সাধারণ সভা',
                text: '১. বিগত সভার কার্যবিবরণী অনুমোদন\n২. মাসিক চাঁদা ও তহবিল পর্যালোচনা\n৩. আসন্ন কার্যক্রম ও অনুষ্ঠান পরিকল্পনা\n৪. বিবিধ আলোচনা',
              },
              {
                label: 'জরুরি সভা',
                text: '১. জরুরি বিষয়ের বিবরণ\n২. তাৎক্ষণিক সিদ্ধান্ত গ্রহণ\n৩. দায়িত্ব বণ্টন ও সময়সীমা',
              },
              {
                label: 'বার্ষিক সাধারণ সভা',
                text: '১. বার্ষিক কার্যক্রম প্রতিবেদন\n২. বার্ষিক আয়-ব্যয় ও অডিট রিপোর্ট\n৩. নতুন কমিটি নির্বাচন / দায়িত্ব হস্তান্তর\n৪. আগামী বছরের পরিকল্পনা',
              },
              {
                label: 'বাজেট সভা',
                text: '১. বর্তমান তহবিল স্থিতি\n২. প্রস্তাবিত আয় ও ব্যয় বাজেট\n৩. অনুমোদন ও তদারকি কমিটি',
              },
            ].map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => setAgenda((prev) => (prev.trim() ? `${prev.trim()}\n\n${tpl.text}` : tpl.text))}
                className="tap-scale min-h-[38px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
          <textarea
            value={agenda}
            onChange={(e) => setAgenda(e.target.value)}
            maxLength={NOTICE_FIELD_LIMITS.AGENDA_MAX}
            rows={4}
            placeholder="যেমন: ১. বিগত সভার সিদ্ধান্ত পর্যালোচনা&#10;২. চাঁদা ও হিসাব বিবরণী"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-base leading-relaxed text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            কাদের জন্য
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[AudienceScope.ALL, AudienceScope.COMMITTEE].map((scope) => {
              const selected = audience === scope;
              return (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setAudience(scope)}
                  className={`tap-scale min-h-[48px] rounded-2xl border px-3 text-sm font-bold transition-colors ${
                    selected
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                      : 'border-[#10231C]/12 bg-white text-[#47635A] hover:bg-emerald-50'
                  }`}
                >
                  {AUDIENCE_LABEL[scope]}
                </button>
              );
            })}
          </div>
          {audience === AudienceScope.COMMITTEE && (
            <p className="mt-1.5 text-xs font-medium text-emerald-800">
              শুধু কমিটির সদস্যরাই এই সভা ও সংযুক্ত নোটিশ দেখতে পাবেন।
            </p>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
