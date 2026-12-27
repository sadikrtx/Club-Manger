import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type TouchEvent } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  Loader2,
  Lock,
  Pencil,
  RotateCcw,
  Share2,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../context/EventsContext';
import { useGallery } from '../context/GalleryContext';
import { useSocial } from '../context/SocialContext';
import { useSports } from '../context/SportsContext';
import { useTournament } from '../context/TournamentContext';
import { deriveDownloadSlug } from '../lib/clubBranding';
import { getTodayLocalDate } from '../lib/datetime';
import { compressImageToDataUrl } from '../lib/image';
import { MemberStatus, type MemberRecord } from '../types/club';
import {
  AlbumLinkedType,
  AlbumVisibility,
  AwardRecipientType,
  COMPLAINT_CATEGORY_META,
  ComplaintCategory,
  GALLERY_LIMITS,
  GalleryPhotoStatus,
  LINKED_ALBUM_TYPE_LABEL,
  LostFoundKind,
  type ClubAwardRecord,
  type ClubHistoryEntryRecord,
  type DisplayGalleryPhoto,
  type GalleryAlbumRecord,
  type GalleryPhotoRecord,
} from '../types/gallery';
import { BanglaDateInput } from './BanglaDateInput';

const INPUT_CLASS =
  'min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20';

export function AlbumFormSheet({
  open,
  onClose,
  existing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  existing?: GalleryAlbumRecord | null;
  onSaved: (album: GalleryAlbumRecord, msg: string) => void;
}) {
  const { saveAlbum } = useGallery();
  const { events } = useEvents();
  const { matches } = useSports();
  const { tournaments } = useTournament();
  const { activities } = useSocial();

  const [name, setName] = useState('');
  const [date, setDate] = useState(getTodayLocalDate());
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<AlbumVisibility>(AlbumVisibility.ALL);
  const [linkedType, setLinkedType] = useState<AlbumLinkedType>(AlbumLinkedType.NONE);
  const [linkedId, setLinkedId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (existing) {
      setName(existing.name);
      setDate(existing.date || getTodayLocalDate());
      setDescription(existing.description || '');
      setVisibility(existing.visibility);
      setLinkedType(existing.linkedType || AlbumLinkedType.NONE);
      setLinkedId(existing.linkedId || '');
    } else {
      setName('');
      setDate(getTodayLocalDate());
      setDescription('');
      setVisibility(AlbumVisibility.ALL);
      setLinkedType(AlbumLinkedType.NONE);
      setLinkedId('');
    }
  }, [existing, open]);

  const linkedOptions: Array<{ id: string; title: string }> =
    linkedType === AlbumLinkedType.EVENT
      ? events.map((e) => ({ id: e.id, title: e.name }))
      : linkedType === AlbumLinkedType.SOCIAL
        ? activities.map((a) => ({ id: a.id, title: a.name }))
        : linkedType === AlbumLinkedType.MATCH
          ? matches.map((m) => ({
              id: m.id,
              title: `${m.teamName} বনাম ${m.opponent}`,
            }))
          : linkedType === AlbumLinkedType.TOURNAMENT
            ? tournaments.map((t) => ({ id: t.id, title: t.name }))
            : [];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('অ্যালবামের নাম লিখুন।');
      return;
    }
    const chosen = linkedOptions.find((o) => o.id === linkedId);
    const finalLinkedType = linkedId && chosen ? linkedType : AlbumLinkedType.NONE;
    setSaving(true);
    setError('');
    try {
      const saved = await saveAlbum({
        id: existing?.id,
        name: name.trim(),
        date: date || getTodayLocalDate(),
        description: description.trim(),
        visibility,
        linkedType: finalLinkedType,
        linkedId: finalLinkedType === AlbumLinkedType.NONE ? '' : linkedId,
        linkedTitle: finalLinkedType === AlbumLinkedType.NONE ? '' : chosen?.title || '',
      });
      onSaved(
        saved,
        existing ? 'অ্যালবাম হালনাগাদ করা হয়েছে।' : 'নতুন অ্যালবাম তৈরি হয়েছে।',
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
      title={existing ? 'অ্যালবাম সম্পাদনা' : 'নতুন অ্যালবাম তৈরি'}
      subtitle="অনুষ্ঠান, খেলা বা সামাজিক কাজের সাথে যুক্ত করলে ছবিগুলো নিজেই এখানে দেখাবে।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="album-form"
            disabled={saving}
            className="tap-scale min-h-[48px] rounded-2xl bg-amber-600 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : existing ? 'আপডেট করুন' : 'তৈরি করুন'}
          </button>
        </div>
      }
    >
      <form id="album-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="alb-name" className="mb-1 block text-xs font-bold text-[#10231C]">
            অ্যালবামের নাম
          </label>
          <input
            id="alb-name"
            type="text"
            maxLength={GALLERY_LIMITS.ALBUM_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: বার্ষিক ক্রীড়া প্রতিযোগিতা ২০২৬"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="alb-date" className="mb-1 block text-xs font-bold text-[#10231C]">
            তারিখ
          </label>
          <BanglaDateInput
            id="alb-date"
            value={date}
            onChange={(val) => setDate(val)}
            className={`${INPUT_CLASS} tabular-nums`}
          />
        </div>

        <div>
          <label htmlFor="alb-desc" className="mb-1 block text-xs font-bold text-[#10231C]">
            সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)
          </label>
          <textarea
            id="alb-desc"
            rows={2}
            maxLength={GALLERY_LIMITS.ALBUM_DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="যেমন: এই দিনের স্মরণীয় মুহূর্তগুলো"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold text-[#10231C]">কে দেখতে পারবে?</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setVisibility(AlbumVisibility.ALL)}
              className={`tap-scale min-h-[48px] rounded-2xl border px-3 text-xs font-bold ${
                visibility === AlbumVisibility.ALL
                  ? 'border-amber-500 bg-amber-50 text-amber-900'
                  : 'border-[#10231C]/12 bg-white text-[#47635A]'
              }`}
            >
              সব সদস্য
            </button>
            <button
              type="button"
              onClick={() => setVisibility(AlbumVisibility.COMMITTEE)}
              className={`tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-bold ${
                visibility === AlbumVisibility.COMMITTEE
                  ? 'border-amber-500 bg-amber-50 text-amber-900'
                  : 'border-[#10231C]/12 bg-white text-[#47635A]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>শুধু কমিটি</span>
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="alb-link-type" className="mb-1 block text-xs font-bold text-[#10231C]">
            অনুষ্ঠান / খেলা / কাজের সাথে যুক্ত করুন (ঐচ্ছিক)
          </label>
          <select
            id="alb-link-type"
            value={linkedType}
            onChange={(e) => {
              setLinkedType(e.target.value as AlbumLinkedType);
              setLinkedId('');
            }}
            className={INPUT_CLASS}
          >
            {Object.values(AlbumLinkedType).map((t) => (
              <option key={t || 'none'} value={t}>
                {LINKED_ALBUM_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>

        {linkedType !== AlbumLinkedType.NONE && (
          <div>
            <label htmlFor="alb-link-id" className="mb-1 block text-xs font-bold text-[#10231C]">
              কোন {LINKED_ALBUM_TYPE_LABEL[linkedType]}?
            </label>
            {linkedOptions.length === 0 ? (
              <p className="rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs text-[#47635A]">
                এই বিভাগে এখনো কোনো রেকর্ড নেই।
              </p>
            ) : (
              <select
                id="alb-link-id"
                value={linkedId}
                onChange={(e) => setLinkedId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">নির্বাচন করুন…</option>
                {linkedOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </form>
    </BottomSheet>
  );
}

interface UploadQueueItem {
  key: string;
  file: File;
  previewUrl: string;
  caption: string;
  status: 'pending' | 'uploading' | 'done' | 'failed';
  errorMsg: string;
}

export function MultiPhotoUploadSheet({
  open,
  onClose,
  album,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  album: GalleryAlbumRecord;
  onDone: (uploadedCount: number) => void;
}) {
  const { isCommittee, uploadSingleGalleryPhoto } = useGallery();
  const [items, setItems] = useState<UploadQueueItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      items.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      setItems([]);
      setUploading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handlePickFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const added: UploadQueueItem[] = files.slice(0, 12).map((file, idx) => ({
      key: `${Date.now()}_${idx}_${file.name}`,
      file,
      previewUrl: URL.createObjectURL(file),
      caption: '',
      status: 'pending',
      errorMsg: '',
    }));
    setItems((prev) => [...prev, ...added].slice(0, 20));
  };

  const removeItem = (key: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.key === key);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.key !== key);
    });
  };

  const uploadOne = async (item: UploadQueueItem): Promise<boolean> => {
    setItems((prev) =>
      prev.map((it) =>
        it.key === item.key ? { ...it, status: 'uploading', errorMsg: '' } : it,
      ),
    );
    try {
      await uploadSingleGalleryPhoto(album, item.file, item.caption);
      setItems((prev) =>
        prev.map((it) => (it.key === item.key ? { ...it, status: 'done' } : it)),
      );
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ছবি আপলোড হয়নি। আবার চেষ্টা করুন।';
      setItems((prev) =>
        prev.map((it) =>
          it.key === item.key ? { ...it, status: 'failed', errorMsg: msg } : it,
        ),
      );
      return false;
    }
  };

  const handleUploadAll = async () => {
    const targets = items.filter((it) => it.status === 'pending' || it.status === 'failed');
    if (targets.length === 0 || uploading) return;
    setUploading(true);
    let okCount = 0;
    for (const item of targets) {
      const ok = await uploadOne(item);
      if (ok) okCount += 1;
    }
    setUploading(false);
    const totalDone = items.filter((i) => i.status === 'done').length + okCount;
    if (okCount === targets.length) {
      onDone(totalDone);
      onClose();
    }
  };

  const doneCount = items.filter((i) => i.status === 'done').length;
  const remainingCount = items.filter((i) => i.status !== 'done').length;

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!uploading) onClose();
      }}
      title="ছবি আপলোড করুন"
      subtitle={album.name}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              if (doneCount > 0) onDone(doneCount);
              onClose();
            }}
            disabled={uploading}
            className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            {doneCount > 0 ? 'বন্ধ করুন' : 'বাতিল'}
          </button>
          <button
            type="button"
            onClick={() => void handleUploadAll()}
            disabled={uploading || remainingCount === 0}
            className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-amber-600 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="tabular-nums">
                  {doneCount}/{items.length} সম্পন্ন…
                </span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>
                  {items.some((i) => i.status === 'failed')
                    ? 'ব্যর্থ ছবি আবার দিন'
                    : 'আপলোড করুন'}
                </span>
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="space-y-3 pb-2">
        {!isCommittee && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            আপনার আপলোড করা ছবি কমিটির অনুমোদনের পর সবাই দেখতে পাবেন।
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={handlePickFiles}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="tap-scale flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50/70 px-4 text-sm font-bold text-amber-900 hover:bg-amber-100/70 disabled:opacity-60"
        >
          <ImagePlus className="h-5 w-5" />
          <span>ফোন থেকে ছবি বেছে নিন (একাধিক)</span>
        </button>

        {items.length > 0 && (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.key}
                className="flex items-start gap-3 rounded-2xl border border-[#10231C]/10 bg-white p-2.5"
              >
                <img
                  src={item.previewUrl}
                  alt=""
                  className="h-16 w-16 shrink-0 rounded-xl object-cover bg-slate-100"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <input
                    type="text"
                    disabled={item.status === 'done' || item.status === 'uploading'}
                    maxLength={GALLERY_LIMITS.CAPTION_MAX}
                    value={item.caption}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it) =>
                          it.key === item.key ? { ...it, caption: e.target.value } : it,
                        ),
                      )
                    }
                    placeholder="যেমন: ক্যাপশন (ঐচ্ছিক)"
                    className="min-h-[38px] w-full rounded-xl border border-[#10231C]/12 bg-slate-50/70 px-3 text-xs text-[#10231C] focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    {item.status === 'pending' && (
                      <span className="text-[#47635A]">অপেক্ষমাণ</span>
                    )}
                    {item.status === 'uploading' && (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        আপলোড হচ্ছে…
                      </span>
                    )}
                    {item.status === 'done' && (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        সম্পন্ন
                      </span>
                    )}
                    {item.status === 'failed' && (
                      <span className="truncate text-rose-700">{item.errorMsg || 'ব্যর্থ'}</span>
                    )}
                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === 'failed' && !uploading && (
                        <button
                          type="button"
                          onClick={() => void uploadOne(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-900"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>আবার দিন</span>
                        </button>
                      )}
                      {item.status !== 'uploading' && item.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          className="text-rose-600 hover:text-rose-800"
                          aria-label="বাদ দিন"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

export function PhotoViewerModal({
  photos,
  initialIndex,
  album,
  currentUid,
  onClose,
  onToast,
}: {
  photos: DisplayGalleryPhoto[];
  initialIndex: number;
  album: GalleryAlbumRecord | null;
  currentUid: string;
  onClose: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const {
    photos: nativePhotos,
    isCommittee,
    isManager,
    fetchPhotoFullUrl,
    updatePhotoCaption,
    setAlbumCover,
    movePhotoToTrash,
  } = useGallery();
  const { clubProfile } = useAuth();
  const activeClubLabel = clubProfile?.nameBn || clubProfile?.nameEn || 'ক্লাব';
  const filePrefix = deriveDownloadSlug(clubProfile?.nameEn, clubProfile?.nameBn);

  const [index, setIndex] = useState(initialIndex);
  const [fullUrlCache, setFullUrlCache] = useState<Record<string, string>>({});
  const [loadingFull, setLoadingFull] = useState(false);
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState('');
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [busy, setBusy] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const photo = photos[index] || null;
  const nativePhoto: GalleryPhotoRecord | undefined =
    photo?.source === 'gallery'
      ? nativePhotos.find((p) => p.id === photo.id)
      : undefined;

  useEffect(() => {
    setIndex(initialIndex);
  }, [initialIndex]);

  useEffect(() => {
    setEditingCaption(false);
    setConfirmTrash(false);
    if (!photo) return;
    setCaptionDraft(photo.caption || '');
    if (photo.source !== 'gallery' || photo.fullDataUrl || fullUrlCache[photo.id]) {
      return;
    }
    let active = true;
    setLoadingFull(true);
    fetchPhotoFullUrl(photo.id)
      .then((url) => {
        if (active && url) {
          setFullUrlCache((prev) => ({ ...prev, [photo.id]: url }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingFull(false);
      });
    return () => {
      active = false;
    };
  }, [fetchPhotoFullUrl, fullUrlCache, photo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < photos.length - 1) setIndex((i) => i + 1);
      if (e.key === 'ArrowLeft' && index > 0) setIndex((i) => i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, onClose, photos.length]);

  if (!photo) return null;

  const displaySrc = photo.fullDataUrl || fullUrlCache[photo.id] || photo.thumbDataUrl;
  const canEditCaption =
    Boolean(nativePhoto) && (isCommittee || photo.uploadedBy === currentUid);
  const canTrash =
    Boolean(nativePhoto) &&
    (isCommittee ||
      (photo.uploadedBy === currentUid && photo.status === GalleryPhotoStatus.PENDING));
  const canSetCover =
    Boolean(nativePhoto && album && isManager) &&
    photo.status === GalleryPhotoStatus.APPROVED &&
    album?.coverPhotoId !== photo.id;

  const handleTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 50) return;
    if (dx < 0 && index < photos.length - 1) setIndex((i) => i + 1);
    if (dx > 0 && index > 0) setIndex((i) => i - 1);
  };

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = displaySrc;
    a.download = `${filePrefix}-${photo.id}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onToast('success', 'ছবি ডাউনলোড শুরু হয়েছে।');
  };

  const handleShare = async () => {
    const shareText = photo.caption
      ? `${photo.caption} — ${activeClubLabel}`
      : `${activeClubLabel}-এর গ্যালারি ছবি`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (typeof navigator.canShare === 'function') {
          const ctrl = new AbortController();
          const timer = window.setTimeout(() => ctrl.abort(), 4000);
          try {
            const res = await fetch(displaySrc, { signal: ctrl.signal });
            const blob = await res.blob();
            const file = new File([blob], `${filePrefix}-${photo.id}.jpg`, { type: 'image/jpeg' });
            if (navigator.canShare({ files: [file] })) {
              await Promise.race([
                navigator.share({ title: album?.name || 'ক্লাব গ্যালারি', text: shareText, files: [file] }),
                new Promise<never>((_, rej) => window.setTimeout(() => rej(new Error('share_timeout')), 8000)),
              ]);
              onToast('success', 'ছবি শেয়ার করা হয়েছে।');
              return;
            }
          } finally {
            window.clearTimeout(timer);
          }
        }
        await Promise.race([
          navigator.share({ title: album?.name || 'ক্লাব গ্যালারি', text: shareText }),
          new Promise<never>((_, rej) => window.setTimeout(() => rej(new Error('share_timeout')), 8000)),
        ]);
        onToast('success', 'ছবির তথ্য শেয়ার করা হয়েছে।');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        // Fall through to clipboard copy fallback
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      onToast('success', 'ছবির তথ্য কপি করা হয়েছে।');
    } catch {
      onToast('error', 'শেয়ার করা যায়নি।');
    }
  };

  const handleSaveCaption = async () => {
    if (!nativePhoto || busy) return;
    setBusy(true);
    try {
      await updatePhotoCaption(nativePhoto, captionDraft);
      setEditingCaption(false);
      onToast('success', 'ক্যাপশন আপডেট হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ক্যাপশন আপডেট হয়নি।');
    } finally {
      setBusy(false);
    }
  };

  const handleSetCover = async () => {
    if (!album || !nativePhoto || busy) return;
    setBusy(true);
    try {
      await setAlbumCover(album.id, nativePhoto.id);
      onToast('success', 'অ্যালবামের কভার ছবি পরিবর্তন হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'কভার সেট হয়নি।');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveToTrash = async () => {
    if (!nativePhoto || busy) return;
    setBusy(true);
    try {
      await movePhotoToTrash(nativePhoto);
      onToast('success', 'ছবিটি ৩০ দিনের জন্য মুছে ফেলা তালিকায় সরানো হয়েছে।');
      setConfirmTrash(false);
      if (photos.length <= 1) {
        onClose();
      } else if (index >= photos.length - 1) {
        setIndex(Math.max(0, index - 1));
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'মুছে ফেলা তালিকায় সরানো যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="ছবি দেখুন"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tabular-nums">
            {index + 1} / {photos.length}
            {photo.source !== 'gallery' ? ` · ${photo.sourceLabel}` : ''}
          </p>
          {photo.uploaderName && (
            <p className="truncate text-[11px] text-white/70">
              আপলোড: {photo.uploaderName}
              {photo.dateLabel ? ` · ${photo.dateLabel}` : ''}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="tap-scale flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/22"
          aria-label="বন্ধ করুন"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main Swipeable Image */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden p-2 select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <img
          src={displaySrc}
          alt={photo.caption || 'গ্যালারির ছবি'}
          className="max-h-full max-w-full rounded-xl object-contain"
        />
        {loadingFull && (
          <span className="absolute top-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>পূর্ণ ছবি লোড হচ্ছে…</span>
          </span>
        )}
        {index > 0 && (
          <button
            type="button"
            onClick={() => setIndex((i) => i - 1)}
            className="tap-scale absolute left-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80"
            aria-label="আগের ছবি"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {index < photos.length - 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => i + 1)}
            className="tap-scale absolute right-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80"
            aria-label="পরের ছবি"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* Caption & Actions */}
      <div className="border-t border-white/10 bg-black/80 px-4 py-3 space-y-2.5">
        {editingCaption ? (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              maxLength={GALLERY_LIMITS.CAPTION_MAX}
              placeholder="যেমন: ক্যাপশন লিখুন"
              className="min-h-[44px] flex-1 rounded-xl border border-white/25 bg-white/10 px-3 text-sm text-white placeholder:text-white/50 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveCaption()}
              className="flex h-11 items-center gap-1 rounded-xl bg-amber-500 px-3 text-xs font-bold text-black"
            >
              <Check className="h-4 w-4" />
              <span>সংরক্ষণ</span>
            </button>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 text-sm text-white/95 break-words">
              {photo.caption || 'কোনো ক্যাপশন নেই'}
              {photo.status === GalleryPhotoStatus.PENDING && (
                <span className="ml-2 inline-block rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-black">
                  অনুমোদনের অপেক্ষায়
                </span>
              )}
            </p>
            {canEditCaption && (
              <button
                type="button"
                onClick={() => setEditingCaption(true)}
                className="shrink-0 rounded-lg bg-white/12 p-2 text-white/90 hover:bg-white/22"
                aria-label="ক্যাপশন সম্পাদনা"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {confirmTrash ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-950/90 border border-rose-500/40 px-3 py-2">
            <p className="text-xs font-semibold text-rose-100">
              ৩০ দিনের জন্য মুছে ফেলা তালিকায় সরাবেন?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmTrash(false)}
                className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white"
              >
                না
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleMoveToTrash()}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                হ্যাঁ, সরান
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/14 px-3 text-xs font-bold text-white hover:bg-white/22"
            >
              <Download className="h-4 w-4" />
              <span>ডাউনলোড</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/14 px-3 text-xs font-bold text-white hover:bg-white/22"
            >
              <Share2 className="h-4 w-4" />
              <span>শেয়ার</span>
            </button>
            {canSetCover && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSetCover()}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500/25 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/35"
              >
                <Star className="h-4 w-4" />
                <span>কভার করুন</span>
              </button>
            )}
            {canTrash && (
              <button
                type="button"
                onClick={() => setConfirmTrash(true)}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-500/25 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/35 ml-auto"
              >
                <Trash2 className="h-4 w-4" />
                <span>মুছে ফেলা</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function HistoryFormSheet({
  open,
  onClose,
  existing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  existing?: ClubHistoryEntryRecord | null;
  onSaved: (msg: string) => void;
}) {
  const { saveHistoryEntry } = useGallery();
  const [date, setDate] = useState(getTodayLocalDate());
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (existing) {
      setDate(existing.date || getTodayLocalDate());
      setTitle(existing.title);
      setDetails(existing.details);
      setPhotoDataUrl(existing.photoDataUrl || '');
    } else {
      setDate(getTodayLocalDate());
      setTitle('');
      setDetails('');
      setPhotoDataUrl('');
    }
  }, [existing, open]);

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImgBusy(true);
    setError('');
    try {
      const url = await compressImageToDataUrl(file, 140000, 640);
      setPhotoDataUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি নির্বাচন করা যায়নি।');
    } finally {
      setImgBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('ঘটনার শিরোনাম লিখুন।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveHistoryEntry({
        id: existing?.id,
        date: date || getTodayLocalDate(),
        title: title.trim(),
        details: details.trim(),
        photoDataUrl,
        galleryPhotoId: existing?.galleryPhotoId || '',
      });
      onSaved(existing ? 'ইতিহাস হালনাগাদ হয়েছে।' : 'নতুন ইতিহাস যুক্ত হয়েছে।');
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
        if (!saving && !imgBusy) onClose();
      }}
      title={existing ? 'ইতিহাস সম্পাদনা' : 'ইতিহাসে নতুন ঘটনা যোগ করুন'}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || imgBusy}
            className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="history-form"
            disabled={saving || imgBusy}
            className="tap-scale min-h-[48px] rounded-2xl bg-amber-600 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="history-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="hist-date" className="mb-1 block text-xs font-bold text-[#10231C]">
            তারিখ
          </label>
          <BanglaDateInput
            id="hist-date"
            value={date}
            onChange={(val) => setDate(val)}
            className={`${INPUT_CLASS} tabular-nums`}
          />
        </div>
        <div>
          <label htmlFor="hist-title" className="mb-1 block text-xs font-bold text-[#10231C]">
            শিরোনাম
          </label>
          <input
            id="hist-title"
            type="text"
            maxLength={GALLERY_LIMITS.HISTORY_TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="যেমন: প্রথম আন্তঃগ্রাম ফুটবল টুর্নামেন্ট আয়োজন"
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="hist-details" className="mb-1 block text-xs font-bold text-[#10231C]">
            বিস্তারিত বিবরণ
          </label>
          <textarea
            id="hist-details"
            rows={4}
            maxLength={GALLERY_LIMITS.HISTORY_DETAILS_MAX}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="যেমন: এলাকার ৮টি দল নিয়ে সফলভাবে সম্পন্ন হয়…"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm text-[#10231C] focus:border-amber-500 focus:outline-none"
          />
        </div>
        <div className="space-y-2">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickPhoto} />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={imgBusy}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-100 px-3.5 text-xs font-bold text-amber-900"
            >
              <Camera className="h-4 w-4" />
              <span>{imgBusy ? 'প্রক্রিয়া হচ্ছে…' : photoDataUrl ? 'ছবি পরিবর্তন' : 'ছবি যোগ করুন (ঐচ্ছিক)'}</span>
            </button>
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => setPhotoDataUrl('')}
                className="text-xs font-bold text-rose-600 px-2"
              >
                বাদ দিন
              </button>
            )}
          </div>
          {photoDataUrl && (
            <img src={photoDataUrl} alt="" className="h-32 w-full rounded-2xl object-cover border border-[#10231C]/10" />
          )}
        </div>
      </form>
    </BottomSheet>
  );
}

export function AwardFormSheet({
  open,
  onClose,
  members,
  existing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  members: MemberRecord[];
  existing?: ClubAwardRecord | null;
  onSaved: (msg: string) => void;
}) {
  const { saveAward } = useGallery();
  const [title, setTitle] = useState('');
  const [recipientType, setRecipientType] = useState<AwardRecipientType>(AwardRecipientType.CLUB);
  const [recipientMemberId, setRecipientMemberId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [awardedDate, setAwardedDate] = useState(getTodayLocalDate());
  const [sourceLabel, setSourceLabel] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (existing) {
      setTitle(existing.title);
      setRecipientType(existing.recipientType);
      setRecipientMemberId(existing.recipientMemberId || '');
      setRecipientName(existing.recipientName || '');
      setAwardedDate(existing.awardedDate || getTodayLocalDate());
      setSourceLabel(existing.sourceLabel || '');
      setNote(existing.note || '');
      setPhotoDataUrl(existing.photoDataUrl || '');
    } else {
      setTitle('');
      setRecipientType(AwardRecipientType.CLUB);
      setRecipientMemberId('');
      setRecipientName('');
      setAwardedDate(getTodayLocalDate());
      setSourceLabel('');
      setNote('');
      setPhotoDataUrl('');
    }
  }, [existing, open]);

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImgBusy(true);
    setError('');
    try {
      const url = await compressImageToDataUrl(file, 140000, 640);
      setPhotoDataUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি নির্বাচন করা যায়নি।');
    } finally {
      setImgBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('পুরস্কারের নাম লিখুন।');
      return;
    }
    const chosenMember =
      recipientType === AwardRecipientType.MEMBER
        ? activeMembers.find((m) => m.id === recipientMemberId)
        : undefined;
    const finalName =
      recipientType === AwardRecipientType.MEMBER
        ? chosenMember?.name || recipientName.trim()
        : recipientName.trim();
    if (!finalName) {
      setError('কে পুরস্কার পেয়েছেন তা নির্বাচন করুন বা লিখুন।');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await saveAward({
        id: existing?.id,
        title: title.trim(),
        recipientType,
        recipientMemberId:
          recipientType === AwardRecipientType.MEMBER ? recipientMemberId : '',
        recipientName: finalName,
        awardedDate: awardedDate || getTodayLocalDate(),
        sourceLabel: sourceLabel.trim(),
        photoDataUrl,
        note: note.trim(),
      });
      onSaved(existing ? 'পুরস্কার হালনাগাদ হয়েছে।' : 'নতুন পুরস্কার যুক্ত হয়েছে।');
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
        if (!saving && !imgBusy) onClose();
      }}
      title={existing ? 'পুরস্কার সম্পাদনা' : 'নতুন পুরস্কার ও সম্মাননা যোগ করুন'}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || imgBusy}
            className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="award-form"
            disabled={saving || imgBusy}
            className="tap-scale min-h-[48px] rounded-2xl bg-amber-600 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="award-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="aw-title" className="mb-1 block text-xs font-bold text-[#10231C]">
            পুরস্কারের নাম
          </label>
          <input
            id="aw-title"
            type="text"
            maxLength={GALLERY_LIMITS.AWARD_TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="যেমন: সেরা সামাজিক সংগঠন সম্মাননা"
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <p className="mb-1.5 text-xs font-bold text-[#10231C]">কে পেয়েছেন?</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { key: AwardRecipientType.CLUB, label: 'ক্লাব' },
              { key: AwardRecipientType.TEAM, label: 'দল' },
              { key: AwardRecipientType.MEMBER, label: 'সদস্য' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRecipientType(opt.key)}
                className={`tap-scale min-h-[44px] rounded-2xl border text-xs font-bold ${
                  recipientType === opt.key
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-[#10231C]/12 bg-white text-[#47635A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {recipientType === AwardRecipientType.MEMBER ? (
          <div>
            <label htmlFor="aw-mem" className="mb-1 block text-xs font-bold text-[#10231C]">
              সদস্য নির্বাচন করুন
            </label>
            <select
              id="aw-mem"
              value={recipientMemberId}
              onChange={(e) => setRecipientMemberId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">সদস্য বেছে নিন…</option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.memberNumber})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor="aw-rec" className="mb-1 block text-xs font-bold text-[#10231C]">
              {recipientType === AwardRecipientType.CLUB ? 'ক্লাবের নাম' : 'দলের নাম'}
            </label>
            <input
              id="aw-rec"
              type="text"
              maxLength={120}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder={
                recipientType === AwardRecipientType.CLUB
                  ? 'যেমন: আমাদের ক্লাব'
                  : 'যেমন: ক্লাব একাদশ'
              }
              className={INPUT_CLASS}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="aw-date" className="mb-1 block text-xs font-bold text-[#10231C]">
              কবে পেয়েছেন?
            </label>
            <BanglaDateInput
              id="aw-date"
              value={awardedDate}
              onChange={(val) => setAwardedDate(val)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="aw-src" className="mb-1 block text-xs font-bold text-[#10231C]">
              কোথা থেকে / উপলক্ষ
            </label>
            <input
              id="aw-src"
              type="text"
              maxLength={GALLERY_LIMITS.AWARD_SOURCE_MAX}
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
              placeholder="যেমন: উপজেলা ক্রীড়া সংস্থা"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="aw-note" className="mb-1 block text-xs font-bold text-[#10231C]">
            নোট (ঐচ্ছিক)
          </label>
          <input
            id="aw-note"
            type="text"
            maxLength={GALLERY_LIMITS.AWARD_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: ফাইনালে ম্যান অব দ্য ম্যাচ"
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-2">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickPhoto} />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={imgBusy}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-100 px-3.5 text-xs font-bold text-amber-900"
            >
              <Camera className="h-4 w-4" />
              <span>{imgBusy ? 'প্রক্রিয়া হচ্ছে…' : photoDataUrl ? 'ছবি পরিবর্তন' : 'ট্রফি/সনদের ছবি (ঐচ্ছিক)'}</span>
            </button>
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => setPhotoDataUrl('')}
                className="text-xs font-bold text-rose-600 px-2"
              >
                বাদ দিন
              </button>
            )}
          </div>
          {photoDataUrl && (
            <img src={photoDataUrl} alt="" className="h-32 w-full rounded-2xl object-cover border border-amber-200" />
          )}
        </div>
      </form>
    </BottomSheet>
  );
}

export function LostFoundFormSheet({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const { createLostFoundPost, isManager } = useGallery();
  const [kind, setKind] = useState<LostFoundKind>(LostFoundKind.LOST);
  const [itemName, setItemName] = useState('');
  const [description, setDescription] = useState('');
  const [whereWhen, setWhereWhen] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [publishNotice, setPublishNotice] = useState(false); // Strictly OFF by default
  const [saving, setSaving] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setKind(LostFoundKind.LOST);
    setItemName('');
    setDescription('');
    setWhereWhen('');
    setContactPhone('');
    setPhotoDataUrl('');
    setPublishNotice(false);
  }, [open]);

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImgBusy(true);
    setError('');
    try {
      const url = await compressImageToDataUrl(file, 140000, 640);
      setPhotoDataUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি নির্বাচন করা যায়নি।');
    } finally {
      setImgBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      setError('জিনিসের নাম লিখুন।');
      return;
    }
    if (!whereWhen.trim()) {
      setError('কোথায় ও কবে হারিয়েছে/পাওয়া গেছে লিখুন।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createLostFoundPost({
        kind,
        itemName: itemName.trim(),
        description: description.trim(),
        photoDataUrl,
        whereWhen: whereWhen.trim(),
        contactPhone: contactPhone.trim(),
        publishNotice: isManager ? publishNotice : false,
      });
      onSaved('পোস্টটি যুক্ত করা হয়েছে।');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পোস্ট করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving && !imgBusy) onClose();
      }}
      title="হারানো-পাওয়া পোস্ট করুন"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || imgBusy}
            className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="lf-form"
            disabled={saving || imgBusy}
            className="tap-scale min-h-[48px] rounded-2xl bg-amber-600 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? 'পোস্ট হচ্ছে…' : 'পোস্ট করুন'}
          </button>
        </div>
      }
    >
      <form id="lf-form" onSubmit={handleSubmit} className="space-y-3.5 pb-2" noValidate>
        <div className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>
            মূল্যবান জিনিসের পুরো বিবরণ/নম্বর প্রকাশ্যে লিখবেন না, মালিককে যাচাই করে ফেরত দিন।
          </p>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setKind(LostFoundKind.LOST)}
            className={`tap-scale min-h-[46px] rounded-2xl border text-sm font-bold ${
              kind === LostFoundKind.LOST
                ? 'border-rose-500 bg-rose-50 text-rose-800'
                : 'border-[#10231C]/12 bg-white text-[#47635A]'
            }`}
          >
            হারিয়েছে
          </button>
          <button
            type="button"
            onClick={() => setKind(LostFoundKind.FOUND)}
            className={`tap-scale min-h-[46px] rounded-2xl border text-sm font-bold ${
              kind === LostFoundKind.FOUND
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-[#10231C]/12 bg-white text-[#47635A]'
            }`}
          >
            পাওয়া গেছে
          </button>
        </div>

        <div>
          <label htmlFor="lf-item" className="mb-1 block text-xs font-bold text-[#10231C]">
            জিনিসের নাম
          </label>
          <input
            id="lf-item"
            type="text"
            maxLength={GALLERY_LIMITS.LF_ITEM_MAX}
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="যেমন: কালো চশমার কেস / চাবির গোছা"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="lf-where" className="mb-1 block text-xs font-bold text-[#10231C]">
            কোথায় ও কবে?
          </label>
          <input
            id="lf-where"
            type="text"
            maxLength={GALLERY_LIMITS.LF_PLACE_MAX}
            value={whereWhen}
            onChange={(e) => setWhereWhen(e.target.value)}
            placeholder="যেমন: স্কুল মাঠের পূর্ব পাশে, শুক্রবার বিকেলে"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="lf-desc" className="mb-1 block text-xs font-bold text-[#10231C]">
            সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)
          </label>
          <textarea
            id="lf-desc"
            rows={2}
            maxLength={GALLERY_LIMITS.LF_DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="যেমন: চেনার জন্য গোপন চিহ্ন মালিকের কাছ থেকে যাচাই করা হবে"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm text-[#10231C] focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="lf-phone" className="mb-1 block text-xs font-bold text-[#10231C]">
            যোগাযোগ মোবাইল নম্বর (শুধু অনুমোদিত সদস্যরা দেখবেন)
          </label>
          <input
            id="lf-phone"
            type="tel"
            inputMode="tel"
            maxLength={GALLERY_LIMITS.LF_PHONE_MAX}
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="যেমন: 017XXXXXXXX"
            className={`${INPUT_CLASS} tabular-nums`}
          />
        </div>

        <div className="space-y-2">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickPhoto} />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={imgBusy}
              className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-100 px-3 text-xs font-bold text-amber-900"
            >
              <Camera className="h-4 w-4" />
              <span>{imgBusy ? 'প্রক্রিয়া হচ্ছে…' : photoDataUrl ? 'ছবি পরিবর্তন' : 'ছবি (ঐচ্ছিক)'}</span>
            </button>
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => setPhotoDataUrl('')}
                className="text-xs font-bold text-rose-600 px-2"
              >
                বাদ দিন
              </button>
            )}
          </div>
          {photoDataUrl && (
            <img src={photoDataUrl} alt="" className="h-28 w-full rounded-2xl object-cover border border-[#10231C]/10" />
          )}
        </div>

        {isManager && (
          <label className="flex min-h-[46px] cursor-pointer items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 px-3.5">
            <input
              type="checkbox"
              checked={publishNotice}
              onChange={(e) => setPublishNotice(e.target.checked)}
              className="h-4 w-4 accent-amber-600"
            />
            <span className="text-xs font-semibold text-[#10231C]">
              পাশাপাশি নোটিশ বোর্ডেও জানিয়ে দিন (ঐচ্ছিক)
            </span>
          </label>
        )}
      </form>
    </BottomSheet>
  );
}

export function ComplaintFormSheet({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const { submitComplaint } = useGallery();
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>(ComplaintCategory.OTHER);
  const [anonymous, setAnonymous] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubject('');
    setDetails('');
    setCategory(ComplaintCategory.OTHER);
    setAnonymous(false);
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      setError('অভিযোগের বিষয় লিখুন।');
      return;
    }
    if (!details.trim()) {
      setError('বিস্তারিত লিখুন।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await submitComplaint({
        subject: subject.trim(),
        details: details.trim(),
        category,
        anonymous,
      });
      onSaved(
        anonymous
          ? 'আপনার গোপন অভিযোগ জমা হয়েছে। সভাপতি ও সাধারণ সম্পাদক শুধু বিষয়টি দেখবেন।'
          : 'আপনার অভিযোগ জমা হয়েছে।',
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'জমা দেওয়া যায়নি।');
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
      title="অভিযোগ বা পরামর্শ জমা দিন"
      subtitle="শুধু সভাপতি ও সাধারণ সম্পাদক এটি দেখতে ও উত্তর দিতে পারবেন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="complaint-form"
            disabled={saving}
            className="tap-scale min-h-[48px] rounded-2xl bg-amber-600 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? 'জমা হচ্ছে…' : 'জমা দিন'}
          </button>
        </div>
      }
    >
      <form id="complaint-form" onSubmit={handleSubmit} className="space-y-3.5 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="cmp-cat" className="mb-1 block text-xs font-bold text-[#10231C]">
            অভিযোগের ধরন
          </label>
          <select
            id="cmp-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
            className={INPUT_CLASS}
          >
            {Object.values(ComplaintCategory).map((c) => (
              <option key={c} value={c}>
                {COMPLAINT_CATEGORY_META[c].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="cmp-sub" className="mb-1 block text-xs font-bold text-[#10231C]">
            বিষয়
          </label>
          <input
            id="cmp-sub"
            type="text"
            maxLength={GALLERY_LIMITS.COMPLAINT_SUBJECT_MAX}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="যেমন: মাঠের আলোর ব্যবস্থা নিয়ে সমস্যা"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="cmp-det" className="mb-1 block text-xs font-bold text-[#10231C]">
            বিস্তারিত
          </label>
          <textarea
            id="cmp-det"
            rows={4}
            maxLength={GALLERY_LIMITS.COMPLAINT_DETAILS_MAX}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="যেমন: ঘটনাটি কবে ঘটেছে ও কী সমাধান চান তা সংক্ষেপে লিখুন"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm text-[#10231C] focus:border-amber-500 focus:outline-none"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-amber-600"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#10231C] flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-amber-700" />
              <span>নাম গোপন রাখুন</span>
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900">
              নাম গোপন রাখলে অভিযোগের নথিতে আপনার নাম বা আইডি সংরক্ষণ করা হয় না এবং অ্যাপ ও নিয়ম অনুযায়ী কমিটি আপনার পরিচয় দেখতে পাবেন না। তবে এটি ক্লায়েন্ট-সাইড Firestore হওয়ায় সম্পূর্ণ নেটওয়ার্ক-পর্যায়ের গোপনীয়তার জন্য আলাদা সার্ভার/ব্যাকএন্ড প্রয়োজন।
            </p>
          </div>
        </label>
      </form>
    </BottomSheet>
  );
}
