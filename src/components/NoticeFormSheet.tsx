import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Eye, ImagePlus, Pin, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { getSaveErrorMessage } from '../lib/errors';
import { compressImageToDataUrl } from '../lib/image';
import {
  AUDIENCE_LABEL,
  AudienceScope,
  NOTICE_CATEGORY_LIST,
  NOTICE_CATEGORY_META,
  NOTICE_FIELD_LIMITS,
  NoticeCategory,
  type NoticeRecord,
} from '../types/noticeMeeting';
import { BanglaDateInput } from './BanglaDateInput';

export interface NoticeFormPreset {
  title: string;
  body: string;
  category: NoticeCategory;
  pinned?: boolean;
}

interface NoticeFormSheetProps {
  open: boolean;
  onClose: () => void;
  editingNotice?: NoticeRecord | null;
  initialPhotoUrl?: string | null;
  initialPreset?: NoticeFormPreset | null;
  onSaved: (message: string, noticeId?: string) => void;
}

export function NoticeFormSheet({
  open,
  onClose,
  editingNotice = null,
  initialPhotoUrl = null,
  initialPreset = null,
  onSaved,
}: NoticeFormSheetProps) {
  const { createNotice, updateNotice } = useNoticeMeeting();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NoticeCategory>(NoticeCategory.GENERAL);
  const [audience, setAudience] = useState<AudienceScope>(AudienceScope.ALL);
  const [pinned, setPinned] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [deceasedName, setDeceasedName] = useState('');
  const [janazaTime, setJanazaTime] = useState('');
  const [janazaPlace, setJanazaPlace] = useState('');

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setShowPreview(false);
    setSubmitting(false);
    setPhotoBusy(false);
    setPhotoChanged(false);
    setPhotoRemoved(false);

    if (editingNotice) {
      setTitle(editingNotice.title);
      setBody(editingNotice.body);
      setCategory(editingNotice.category);
      setAudience(editingNotice.audience);
      setPinned(Boolean(editingNotice.pinned));
      setExpiryDate(editingNotice.expiryDate || '');
      setDeceasedName(editingNotice.deceasedName || '');
      setJanazaTime(editingNotice.janazaTime || '');
      setJanazaPlace(editingNotice.janazaPlace || '');
      setPhotoPreview(initialPhotoUrl || null);
    } else if (initialPreset) {
      setTitle(initialPreset.title);
      setBody(initialPreset.body);
      setCategory(initialPreset.category);
      setAudience(AudienceScope.ALL);
      setPinned(Boolean(initialPreset.pinned));
      setExpiryDate('');
      setDeceasedName('');
      setJanazaTime('');
      setJanazaPlace('');
      setPhotoPreview(null);
    } else {
      setTitle('');
      setBody('');
      setCategory(NoticeCategory.GENERAL);
      setAudience(AudienceScope.ALL);
      setPinned(false);
      setExpiryDate('');
      setDeceasedName('');
      setJanazaTime('');
      setJanazaPlace('');
      setPhotoPreview(null);
    }
  }, [open, editingNotice, initialPhotoUrl, initialPreset]);

  const handlePhotoPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setPhotoBusy(true);
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        NOTICE_FIELD_LIMITS.PHOTO_DATA_URL_MAX,
        420,
      );
      setPhotoPreview(dataUrl);
      setPhotoChanged(true);
      setPhotoRemoved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি যুক্ত করা যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoPreview(null);
    setPhotoChanged(false);
    setPhotoRemoved(true);
  };

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle) {
      setError('নোটিশের শিরোনাম লিখুন।');
      return;
    }
    if (!cleanBody) {
      setError('নোটিশের বিস্তারিত লিখুন।');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        title: cleanTitle,
        body: cleanBody,
        category,
        audience,
        pinned,
        expiryDate: expiryDate.trim(),
        deceasedName,
        janazaTime,
        janazaPlace,
        photoDataUrl: photoChanged ? photoPreview : null,
        photoChanged,
        photoRemoved,
      };

      if (editingNotice) {
        await updateNotice(editingNotice, payload);
        onSaved('নোটিশটি সফলভাবে আপডেট হয়েছে।', editingNotice.id);
      } else {
        const newId = await createNotice(payload);
        onSaved('নতুন নোটিশ প্রকাশ করা হয়েছে।', newId);
      }
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const isJanaza = category === NoticeCategory.JANAZA;

  return (
    <BottomSheet
      open={open}
      size="lg"
      onClose={() => {
        if (!submitting && !photoBusy) onClose();
      }}
      title={editingNotice ? 'নোটিশ সম্পাদনা করুন' : 'নতুন নোটিশ লিখুন'}
      subtitle="প্রকাশের পর সংশ্লিষ্ট সদস্যরা নোটিশ বোর্ডে এটি দেখতে পাবেন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting || photoBusy}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting || photoBusy}
            className="tap-scale min-h-[50px] rounded-2xl bg-amber-600 px-4 text-base font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
          >
            {submitting
              ? 'সংরক্ষণ হচ্ছে…'
              : editingNotice
                ? 'আপডেট করুন'
                : 'প্রকাশ করুন'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3.5 text-xs font-bold text-amber-800"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{showPreview ? 'ফর্মে ফিরুন' : 'প্রিভিউ দেখুন'}</span>
          </button>
        </div>

        {showPreview && (
          <div className="rounded-2xl border border-amber-200 bg-white p-4 space-y-2 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${NOTICE_CATEGORY_META[category].chipActiveBg} ${NOTICE_CATEGORY_META[category].chipActiveText}`}
              >
                {NOTICE_CATEGORY_META[category].label}
              </span>
              <span className="text-[11px] font-semibold text-[#47635A]">
                {AUDIENCE_LABEL[audience]}
              </span>
            </div>
            <h3 className="text-base font-bold text-[#10231C]">
              {title.trim() || 'নোটিশের শিরোনাম'}
            </h3>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#47635A]">
              {body.trim() || 'এখানে নোটিশের মূল বিবরণ দেখাবে।'}
            </p>
            {photoPreview && !photoRemoved && (
              <img
                src={photoPreview}
                alt="প্রিভিউ ছবি"
                className="max-h-44 w-full rounded-xl object-cover"
              />
            )}
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        {/* Title */}
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            শিরোনাম <span className="text-rose-600">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={NOTICE_FIELD_LIMITS.TITLE_MAX}
            placeholder="যেমন: জরুরি সাধারণ সভার আহ্বান"
            className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
        </div>

        {/* Category */}
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            ধরন
          </label>
          <div className="grid grid-cols-2 gap-2">
            {NOTICE_CATEGORY_LIST.map((cat) => {
              const meta = NOTICE_CATEGORY_META[cat];
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-bold transition-colors ${
                    selected
                      ? `${meta.chipActiveBg} ${meta.chipActiveText} border-transparent shadow-sm`
                      : 'border-[#10231C]/12 bg-white text-[#47635A] hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${selected ? 'bg-white' : meta.dotBg}`}
                  />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Janaza Helper Fields */}
        {isJanaza && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5">
            <p className="text-xs font-bold text-slate-700">
              মৃত্যু / জানাজা সংক্রান্ত তথ্য (ঐচ্ছিক)
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                মৃত ব্যক্তির নাম
              </label>
              <input
                type="text"
                value={deceasedName}
                onChange={(e) => setDeceasedName(e.target.value)}
                maxLength={NOTICE_FIELD_LIMITS.DECEASED_NAME_MAX}
                placeholder="যেমন: আলহাজ্ব আব্দুর রহমান"
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#10231C] focus:border-slate-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                জানাজার সময়
              </label>
              <input
                type="text"
                value={janazaTime}
                onChange={(e) => setJanazaTime(e.target.value)}
                maxLength={NOTICE_FIELD_LIMITS.JANAZA_TIME_MAX}
                placeholder="যেমন: বাদ আসর, বিকাল 4:30"
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#10231C] focus:border-slate-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                জানাজার স্থান
              </label>
              <input
                type="text"
                value={janazaPlace}
                onChange={(e) => setJanazaPlace(e.target.value)}
                maxLength={NOTICE_FIELD_LIMITS.JANAZA_PLACE_MAX}
                placeholder="যেমন: বানবাড়িয়া কেন্দ্রীয় ঈদগাহ মাঠ"
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#10231C] focus:border-slate-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Body */}
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            বিস্তারিত <span className="text-rose-600">*</span>
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={NOTICE_FIELD_LIMITS.BODY_MAX}
            rows={5}
            placeholder="যেমন: সকল সদস্যকে নির্ধারিত সময়ে উপস্থিত থাকার জন্য অনুরোধ করা হচ্ছে।"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-base leading-relaxed text-[#10231C] placeholder:text-[#47635A]/60 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
        </div>

        {/* Audience */}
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
                      ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
                      : 'border-[#10231C]/12 bg-white text-[#47635A] hover:bg-amber-50'
                  }`}
                >
                  {AUDIENCE_LABEL[scope]}
                </button>
              );
            })}
          </div>
          {audience === AudienceScope.COMMITTEE && (
            <p className="mt-1.5 text-xs font-medium text-amber-800">
              শুধু কমিটির সদস্যরাই এই নোটিশটি দেখতে পাবেন।
            </p>
          )}
        </div>

        {/* Pin Toggle */}
        <button
          type="button"
          onClick={() => setPinned((p) => !p)}
          className={`tap-scale flex min-h-[52px] w-full items-center justify-between rounded-2xl border px-4 transition-colors ${
            pinned
              ? 'border-amber-400 bg-amber-50 text-amber-900'
              : 'border-[#10231C]/12 bg-white text-[#10231C]'
          }`}
        >
          <span className="flex items-center gap-2.5 text-sm font-bold">
            <Pin className={`h-4 w-4 ${pinned ? 'text-amber-600' : 'text-[#47635A]'}`} />
            <span>গুরুত্বপূর্ণ হিসেবে উপরে পিন করুন</span>
          </span>
          <span
            className={`relative h-6 w-11 rounded-full transition-colors ${
              pinned ? 'bg-amber-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                pinned ? 'left-5.5' : 'left-0.5'
              }`}
            />
          </span>
        </button>

        {/* Expiry Date */}
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            মেয়াদ শেষের তারিখ (ঐচ্ছিক)
          </label>
          <BanglaDateInput
            value={expiryDate}
            onChange={(val) => setExpiryDate(val)}
            className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
          <p className="mt-1 text-xs text-[#47635A]">
            মেয়াদ শেষ হলে নোটিশটি স্বয়ংক্রিয়ভাবে আর্কাইভে চলে যাবে।
          </p>
        </div>

        {/* Optional Photo */}
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            ছবি (ঐচ্ছিক)
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handlePhotoPick(e)}
            className="hidden"
          />

          {photoPreview ? (
            <div className="space-y-2 rounded-2xl border border-[#10231C]/12 bg-white p-3">
              <img
                src={photoPreview}
                alt="নোটিশের সংযুক্ত ছবি"
                className="max-h-56 w-full rounded-xl object-contain bg-slate-50"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={photoBusy}
                  className="tap-scale flex-1 min-h-[48px] rounded-xl bg-amber-50 text-sm font-bold text-amber-800 hover:bg-amber-100"
                >
                  ছবি বদলান
                </button>
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  disabled={photoBusy}
                  className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>মুছুন</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoBusy}
              className="tap-scale flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-amber-400 bg-amber-50/50 px-4 text-sm font-bold text-amber-800 hover:bg-amber-50"
            >
              <ImagePlus className="h-5 w-5" />
              <span>{photoBusy ? 'ছবি প্রস্তুত হচ্ছে…' : 'ছবি যুক্ত করুন'}</span>
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
