import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Award,
  Check,
  CheckCircle2,
  Clock,
  History,
  Image as ImageIcon,
  Lock,
  MessageSquareWarning,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import {
  AlbumFormSheet,
  AwardFormSheet,
  ComplaintFormSheet,
  HistoryFormSheet,
  LostFoundFormSheet,
} from '../components/GalleryFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { useElection } from '../context/ElectionContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import {
  AlbumLinkedType,
  AlbumVisibility,
  AwardRecipientType,
  COMPLAINT_CATEGORY_META,
  COMPLAINT_STATUS_META,
  ComplaintCategory,
  ComplaintStatus,
  GALLERY_LIMITS,
  LINKED_ALBUM_TYPE_LABEL,
  LOST_FOUND_STATUS_META,
  LostFoundKind,
  LostFoundStatus,
  daysLeftInTrash,
  isLostFoundArchived,
  type ClubAwardRecord,
  type ClubHistoryEntryRecord,
  type ComplaintRecord,
  type GalleryPhotoRecord,
  type LostFoundPostRecord,
} from '../types/gallery';

type SectionTab = 'gallery' | 'history' | 'awards' | 'lostfound' | 'complaints';
type GallerySubView = 'albums' | 'pending' | 'trash';

const TABS: Array<{ key: SectionTab; label: string }> = [
  { key: 'gallery', label: 'গ্যালারি' },
  { key: 'history', label: 'ইতিহাস' },
  { key: 'awards', label: 'পুরস্কার' },
  { key: 'lostfound', label: 'হারানো-পাওয়া' },
  { key: 'complaints', label: 'অভিযোগ' },
];

export function GalleryHistoryPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const rawTab = searchParams.get('tab') as SectionTab | null;
  const activeTab: SectionTab = TABS.some((t) => t.key === rawTab) ? (rawTab as SectionTab) : 'gallery';

  const { firebaseUser, clubProfile } = useAuth();
  const { members } = useMembers();
  const { committeeHistory } = useElection();
  const {
    albums,
    historyEntries,
    awards,
    lostFoundPosts,
    complaints,
    loading,
    isCommittee,
    isManager,
    pendingPhotos,
    trashPhotos,
    getAlbumPhotoCount,
    getAlbumCoverUrl,
    approvePhoto,
    movePhotoToTrash,
    restorePhotoFromTrash,
    permanentlyDeleteTrashPhoto,
    updateLostFoundStatus,
    updateComplaintByCommittee,
    replyToComplaintAsMember,
  } = useGallery();

  const [gallerySub, setGallerySub] = useState<GallerySubView>('albums');
  const [albumSheetOpen, setAlbumSheetOpen] = useState(false);
  const [confirmPermDeleteId, setConfirmPermDeleteId] = useState<string | null>(null);
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null);

  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [editingHistory, setEditingHistory] = useState<ClubHistoryEntryRecord | null>(null);

  const [awardSheetOpen, setAwardSheetOpen] = useState(false);
  const [editingAward, setEditingAward] = useState<ClubAwardRecord | null>(null);

  const [lfSheetOpen, setLfSheetOpen] = useState(false);
  const [lfQuery, setLfQuery] = useState('');
  const [lfShowArchive, setLfShowArchive] = useState(false);
  const [lfActionPost, setLfActionPost] = useState<LostFoundPostRecord | null>(null);
  const [lfNextStatus, setLfNextStatus] = useState<LostFoundStatus>(LostFoundStatus.RESOLVED);
  const [lfNote, setLfNote] = useState('');
  const [lfBusy, setLfBusy] = useState(false);

  const [complaintSheetOpen, setComplaintSheetOpen] = useState(false);
  const [cmpFilter, setCmpFilter] = useState<'all' | ComplaintStatus>('all');
  const [selectedCmp, setSelectedCmp] = useState<ComplaintRecord | null>(null);
  const [cmpStatusDraft, setCmpStatusDraft] = useState<ComplaintStatus>(ComplaintStatus.SEEN);
  const [cmpNoteDraft, setCmpNoteDraft] = useState('');
  const [cmpReplyDraft, setCmpReplyDraft] = useState('');
  const [cmpBusy, setCmpBusy] = useState(false);
  const [cmpError, setCmpError] = useState('');

  const switchTab = (tab: SectionTab) => {
    setSearchParams({ tab }, { replace: true });
  };

  // Merge real foundedDate, Prompt 13 committeeHistory tenures, and custom clubHistory entries
  const timelineItems = useMemo(() => {
    const items: Array<{
      id: string;
      year: string;
      date: string;
      kind: 'founded' | 'committee' | 'custom';
      title: string;
      details: string;
      photoDataUrl?: string;
      rawHistory?: ClubHistoryEntryRecord;
      members?: Array<{ postTitle: string; name: string }>;
    }> = [];

    if (clubProfile?.foundedDate) {
      const yearMatch = clubProfile.foundedDate.match(/\b(19|20)\d{2}\b/);
      items.push({
        id: 'founded_club',
        year: yearMatch ? yearMatch[0] : 'শুরু',
        date: yearMatch ? `${yearMatch[0]}-01-01` : '0000-01-01',
        kind: 'founded',
        title: 'ক্লাবের প্রতিষ্ঠা',
        details: `প্রতিষ্ঠার তারিখ: ${clubProfile.foundedDate}${clubProfile.address ? ` · ${clubProfile.address}` : ''}`,
      });
    }

    for (const ch of committeeHistory) {
      const d = ch.toDate || '';
      const y = d.slice(0, 4) || (ch.term.match(/(19|20)\d{2}/)?.[0] || '—');
      items.push({
        id: `comm_${ch.id}`,
        year: y,
        date: d,
        kind: 'committee',
        title: `${ch.electionName} — কমিটি মেয়াদ (${ch.term})`,
        details: ch.note || `${ch.fromLabel ? `${ch.fromLabel} থেকে ` : ''}${ch.toDate} পর্যন্ত`,
        members: (ch.members || []).map((m) => ({ postTitle: m.roleLabel, name: m.name })),
      });
    }

    for (const h of historyEntries) {
      items.push({
        id: h.id,
        year: h.year || (h.date || '').slice(0, 4) || '—',
        date: h.date || '',
        kind: 'custom',
        title: h.title,
        details: h.details,
        photoDataUrl: h.photoDataUrl,
        rawHistory: h,
      });
    }

    return items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [clubProfile?.address, clubProfile?.foundedDate, committeeHistory, historyEntries]);

  const filteredLostFound = useMemo(() => {
    const q = lfQuery.trim().toLowerCase();
    return lostFoundPosts.filter((p) => {
      const archived = isLostFoundArchived(p);
      if (lfShowArchive ? !archived : archived) return false;
      if (!q) return true;
      return (
        p.itemName.toLowerCase().includes(q) ||
        p.whereWhen.toLowerCase().includes(q)
      );
    });
  }, [lfQuery, lfShowArchive, lostFoundPosts]);

  const filteredComplaints = useMemo(
    () =>
      cmpFilter === 'all'
        ? complaints
        : complaints.filter((c) => c.status === cmpFilter),
    [cmpFilter, complaints],
  );

  const complaintCountsByCategory = useMemo(() => {
    const counts: Record<ComplaintCategory, number> = {
      [ComplaintCategory.SPORTS]: 0,
      [ComplaintCategory.FINANCE]: 0,
      [ComplaintCategory.BEHAVIOR]: 0,
      [ComplaintCategory.FACILITY]: 0,
      [ComplaintCategory.OTHER]: 0,
    };
    for (const c of complaints) {
      counts[c.category] = (counts[c.category] || 0) + 1;
    }
    return counts;
  }, [complaints]);

  const newComplaintCount = useMemo(
    () => complaints.filter((c) => c.status === ComplaintStatus.NEW).length,
    [complaints],
  );

  const handlePhotoAction = async (
    photo: GalleryPhotoRecord,
    action: 'approve' | 'trash' | 'restore' | 'delete',
  ) => {
    setPhotoBusyId(photo.id);
    try {
      if (action === 'approve') {
        await approvePhoto(photo);
        onToast('success', 'ছবিটি অনুমোদন করা হয়েছে।');
      } else if (action === 'trash') {
        await movePhotoToTrash(photo);
        onToast('success', 'ছবিটি ৩০ দিনের জন্য মুছে ফেলা তালিকায় সরানো হয়েছে।');
      } else if (action === 'restore') {
        await restorePhotoFromTrash(photo);
        onToast('success', 'ছবিটি পুনরায় গ্যালারিতে ফিরিয়ে আনা হয়েছে।');
      } else if (action === 'delete') {
        await permanentlyDeleteTrashPhoto(photo);
        setConfirmPermDeleteId(null);
        onToast('success', 'ছবিটি স্থায়ীভাবে মুছে ফেলা হয়েছে।');
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'কাজটি সম্পন্ন হয়নি।');
    } finally {
      setPhotoBusyId(null);
    }
  };

  const handleUpdateLf = async (e: FormEvent) => {
    e.preventDefault();
    if (!lfActionPost || lfBusy) return;
    setLfBusy(true);
    try {
      await updateLostFoundStatus(lfActionPost, lfNextStatus, lfNote);
      setLfActionPost(null);
      setLfNote('');
      onToast('success', 'অবস্থা হালনাগাদ করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'আপডেট হয়নি।');
    } finally {
      setLfBusy(false);
    }
  };

  const openComplaintDetail = (c: ComplaintRecord) => {
    setSelectedCmp(c);
    setCmpStatusDraft(
      c.status === ComplaintStatus.NEW && isManager ? ComplaintStatus.SEEN : c.status,
    );
    setCmpNoteDraft(c.committeeNote || '');
    setCmpReplyDraft('');
    setCmpError('');
  };

  const handleComplaintSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCmp || cmpBusy) return;
    setCmpError('');
    setCmpBusy(true);
    try {
      if (isManager) {
        await updateComplaintByCommittee(
          selectedCmp,
          cmpStatusDraft,
          cmpNoteDraft,
          cmpReplyDraft,
        );
        onToast('success', 'অভিযোগের অবস্থা ও উত্তর সংরক্ষণ হয়েছে।');
      } else {
        if (!cmpReplyDraft.trim()) {
          setCmpError('উত্তর লিখুন।');
          setCmpBusy(false);
          return;
        }
        await replyToComplaintAsMember(selectedCmp, cmpReplyDraft);
        onToast('success', 'আপনার উত্তর পাঠানো হয়েছে।');
      }
      setSelectedCmp(null);
    } catch (err) {
      setCmpError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setCmpBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Emerald Header Card */}
      <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#047857] p-5 text-white shadow-lg shadow-[#065F46]/20">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-snug">গ্যালারি ও ইতিহাস</h1>
            <p className="mt-1 text-xs font-medium text-emerald-100">
              ছবির অ্যালবাম, ক্লাবের ইতিহাস, পুরস্কার, হারানো-পাওয়া ও অভিযোগ বক্স
            </p>
          </div>
          <Link
            to="/club/summary"
            className="tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl bg-white/20 px-3 text-xs font-bold text-white hover:bg-white/30"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>আমাদের ক্লাব</span>
          </Link>
        </div>

        {/* 5-Segment Tabs */}
        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {TABS.map((t) => {
            const active = activeTab === t.key;
            const badge =
              t.key === 'gallery' && isCommittee && pendingPhotos.length > 0
                ? pendingPhotos.length
                : t.key === 'complaints' && isManager && newComplaintCount > 0
                  ? newComplaintCount
                  : 0;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                className={`tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-[#065F46] shadow-sm'
                    : 'bg-white/18 text-white hover:bg-white/28'
                }`}
              >
                <span>{t.label}</span>
                {badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                      active ? 'bg-[#059669] text-white' : 'bg-black/25 text-white'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB: GALLERY */}
      {activeTab === 'gallery' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isCommittee ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'albums' as const, label: `অ্যালবাম (${albums.length})` },
                  { key: 'pending' as const, label: `সদস্যদের ছবি (${pendingPhotos.length})` },
                ].map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setGallerySub(s.key)}
                    className={`tap-scale min-h-[48px] shrink-0 rounded-full border px-3.5 text-xs font-bold whitespace-nowrap ${
                      gallerySub === s.key
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : 'border-[#10231C]/12 bg-white text-[#47635A]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm font-bold text-[#10231C]">
                অ্যালবামসমূহ ({albums.length})
              </p>
            )}

            <div className="flex items-center gap-2">
              {isCommittee && (
                <button
                  type="button"
                  onClick={() => setGallerySub(gallerySub === 'trash' ? 'albums' : 'trash')}
                  title="মুছে ফেলা ছবি"
                  aria-label={`মুছে ফেলা ছবি (${trashPhotos.length})`}
                  className={`tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold whitespace-nowrap ${
                    gallerySub === 'trash'
                      ? 'border-slate-700 bg-slate-700 text-white'
                      : 'border-[#10231C]/12 bg-white text-[#47635A] hover:bg-slate-50'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>ট্র্যাশ ({trashPhotos.length})</span>
                </button>
              )}

              {isManager && gallerySub === 'albums' && (
                <button
                  type="button"
                  onClick={() => setAlbumSheetOpen(true)}
                  className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-[#059669] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#065F46]"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন অ্যালবাম</span>
                </button>
              )}
            </div>
          </div>

          {gallerySub === 'albums' && (
            <>
              {loading && albums.length === 0 ? (
                <SkeletonCards count={3} />
              ) : albums.length === 0 ? (
                <div className="list-card rounded-[22px] p-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-base font-bold text-[#10231C]">
                    এখনো কোনো অ্যালবাম তৈরি হয়নি
                  </p>
                  <p className="mt-1 text-xs text-[#47635A]">
                    {isManager
                      ? 'উপরের "নতুন অ্যালবাম" বাটনে ট্যাপ করে প্রথম অ্যালবাম তৈরি করুন।'
                      : 'কমিটি অ্যালবাম তৈরি করলে এখানে দেখা যাবে।'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4">
                  {albums.map((alb) => {
                    const cover = getAlbumCoverUrl(alb);
                    const count = getAlbumPhotoCount(alb);
                    return (
                      <Link
                        key={alb.id}
                        to={`/gallery/albums/${alb.id}`}
                        className="group list-card card-hover tap-scale overflow-hidden rounded-[22px] hover:bg-white"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-amber-50">
                          {cover ? (
                            <img
                              src={cover}
                              alt={alb.name}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-amber-400">
                              <ImageIcon className="h-10 w-10" />
                            </div>
                          )}
                          <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
                            {alb.visibility === AlbumVisibility.COMMITTEE && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                <Lock className="h-3 w-3" />
                                <span>শুধু কমিটি</span>
                              </span>
                            )}
                            {alb.linkedType !== AlbumLinkedType.NONE && (
                              <span className="rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                {LINKED_ALBUM_TYPE_LABEL[alb.linkedType]}
                              </span>
                            )}
                          </div>
                          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
                            {count}টি ছবি
                          </span>
                        </div>
                        <div className="p-4">
                          <h2 className="truncate text-base font-bold text-[#10231C]">
                            {alb.name}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
                            {alb.date}
                            {alb.linkedTitle ? ` · ${alb.linkedTitle}` : ''}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {isCommittee && gallerySub === 'pending' && (
            <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              {pendingPhotos.length === 0 ? (
                <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A] lg:col-span-full">
                  অনুমোদনের অপেক্ষায় কোনো ছবি নেই।
                </div>
              ) : (
                pendingPhotos.map((p) => {
                  const alb = albums.find((a) => a.id === p.albumId);
                  return (
                    <div
                      key={p.id}
                      className="list-card flex items-start gap-3 rounded-[20px] p-3"
                    >
                      <img
                        src={p.thumbDataUrl}
                        alt={p.caption || 'ছবি'}
                        loading="lazy"
                        className="h-20 w-20 shrink-0 rounded-xl object-cover bg-amber-50"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {p.caption || 'ক্যাপশন নেই'}
                        </p>
                        <p className="text-[11px] text-[#47635A]">
                          আপলোড: {p.uploadedByName} · অ্যালবাম: {alb?.name || '—'}
                        </p>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={photoBusyId === p.id}
                            onClick={() => void handlePhotoAction(p, 'approve')}
                            className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>অনুমোদন</span>
                          </button>
                          <button
                            type="button"
                            disabled={photoBusyId === p.id}
                            onClick={() => void handlePhotoAction(p, 'trash')}
                            className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-rose-50 px-3 text-xs font-bold text-rose-700 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>বাদ দিন</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {isCommittee && gallerySub === 'trash' && (
            <div className="space-y-2.5">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                মোছা ছবিগুলো ৩০ দিন এখানে থাকে। এখান থেকে ফেরত আনতে বা স্থায়ীভাবে মুছতে পারবেন।
              </div>
              {trashPhotos.length === 0 ? (
                <div className="list-card rounded-[22px] p-6 text-center text-sm text-[#47635A]">
                  মুছে ফেলা তালিকা খালি আছে।
                </div>
              ) : (
                <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
                {trashPhotos.map((p) => {
                  const left = daysLeftInTrash(p);
                  return (
                    <div
                      key={p.id}
                      className="list-card flex items-start gap-3 rounded-[20px] p-3"
                    >
                      <img
                        src={p.thumbDataUrl}
                        alt=""
                        loading="lazy"
                        className="h-20 w-20 shrink-0 rounded-xl object-cover opacity-75 bg-slate-100"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {p.caption || 'ক্যাপশন নেই'}
                        </p>
                        <p className="text-[11px] text-[#47635A] tabular-nums">
                          বাদ দিয়েছেন: {p.deletedByName || '—'} · বাকি {left} দিন
                        </p>
                        {confirmPermDeleteId === p.id ? (
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setConfirmPermDeleteId(null)}
                              className="min-h-[36px] rounded-xl bg-slate-100 px-3 text-xs font-bold text-[#47635A]"
                            >
                              না
                            </button>
                            <button
                              type="button"
                              disabled={photoBusyId === p.id}
                              onClick={() => void handlePhotoAction(p, 'delete')}
                              className="min-h-[36px] rounded-xl bg-rose-600 px-3 text-xs font-bold text-white"
                            >
                              স্থায়ীভাবে মুছুন
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              disabled={photoBusyId === p.id}
                              onClick={() => void handlePhotoAction(p, 'restore')}
                              className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-100 px-3 text-xs font-bold text-emerald-800"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>ফেরত আনুন</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmPermDeleteId(p.id)}
                              className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-rose-50 px-3 text-xs font-bold text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>স্থায়ী মোছা</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              to="/club/summary"
              className="tap-scale inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-900"
            >
              <Sparkles className="h-4 w-4" />
              <span>আমাদের ক্লাব সারাংশ দেখুন</span>
            </Link>
            {isManager && (
              <button
                type="button"
                onClick={() => {
                  setEditingHistory(null);
                  setHistorySheetOpen(true);
                }}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-600 px-4 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>ঘটনা যোগ</span>
              </button>
            )}
          </div>

          {timelineItems.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <History className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-bold text-[#10231C]">
                ইতিহাস এখনো যুক্ত করা হয়নি
              </p>
              <p className="mt-1 text-xs text-[#47635A]">
                ক্লাব প্রোফাইলে প্রতিষ্ঠার তারিখ দিলে অথবা নতুন ঘটনা যোগ করলে সময়রেখা এখানে তৈরি হবে।
              </p>
            </div>
          ) : (
            <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-0.5 before:bg-amber-300">
              {timelineItems.map((item) => (
                <article
                  key={item.id}
                  className="list-card relative rounded-[22px] p-4"
                >
                  <span
                    className={`absolute -left-[22px] top-5 flex h-4 w-4 rounded-full border-2 border-white shadow-sm ${
                      item.kind === 'founded'
                        ? 'bg-emerald-600'
                        : item.kind === 'committee'
                          ? 'bg-emerald-600'
                          : 'bg-amber-500'
                    }`}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-900">
                        {item.year}
                        {item.kind === 'committee'
                          ? ' · কমিটি'
                          : item.kind === 'founded'
                            ? ' · প্রতিষ্ঠা'
                            : ''}
                      </span>
                      <h3 className="mt-2 break-words text-base font-bold text-[#10231C]">
                        {item.title}
                      </h3>
                    </div>
                    {isManager && item.rawHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHistory(item.rawHistory || null);
                          setHistorySheetOpen(true);
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800"
                        aria-label="সম্পাদনা"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {item.details && (
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#47635A]">
                      {item.details}
                    </p>
                  )}
                  {item.members && item.members.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {item.members.map((m, i) => (
                        <div
                          key={`${item.id}_${i}`}
                          className="rounded-xl bg-emerald-50/70 px-3 py-1.5 text-xs"
                        >
                          <span className="font-semibold text-emerald-800">{m.postTitle}:</span>{' '}
                          <span className="font-bold text-[#10231C]">{m.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {item.photoDataUrl && (
                    <img
                      src={item.photoDataUrl}
                      alt={item.title}
                      loading="lazy"
                      className="mt-3 max-h-56 w-full rounded-2xl object-cover"
                    />
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: AWARDS */}
      {activeTab === 'awards' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#10231C]">
              মোট পুরস্কার ও সম্মাননা ({awards.length})
            </h2>
            {isManager && (
              <button
                type="button"
                onClick={() => {
                  setEditingAward(null);
                  setAwardSheetOpen(true);
                }}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-600 px-4 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>পুরস্কার যোগ</span>
              </button>
            )}
          </div>

          {awards.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Trophy className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-bold text-[#10231C]">
                এখনো কোনো পুরস্কার যুক্ত করা হয়নি
              </p>
              <p className="mt-1 text-xs text-[#47635A]">
                টুর্নামেন্টের পুরস্কার পাতা থেকেও এক ট্যাপে এখানে যোগ করতে পারবেন।
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {awards.map((aw) => (
                <article
                  key={aw.id}
                  className="card-hover overflow-hidden rounded-[22px] border border-amber-300/70 bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/70 p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-white shadow-sm">
                        <Award className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="break-words text-base font-bold text-amber-950">
                          {aw.title}
                        </h3>
                        <p className="mt-0.5 text-sm font-semibold text-[#10231C]">
                          {aw.recipientType === AwardRecipientType.MEMBER && aw.recipientMemberId ? (
                            <Link
                              to={`/members/${aw.recipientMemberId}`}
                              className="text-amber-800 underline decoration-amber-400 underline-offset-2"
                            >
                              {aw.recipientName}
                            </Link>
                          ) : (
                            aw.recipientName
                          )}
                        </p>
                        <p className="mt-1 text-xs text-[#47635A] tabular-nums">
                          {aw.awardedDate}
                          {aw.sourceLabel ? ` · ${aw.sourceLabel}` : ''}
                        </p>
                      </div>
                    </div>
                    {isManager && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAward(aw);
                          setAwardSheetOpen(true);
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800"
                        aria-label="সম্পাদনা"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {aw.note && (
                    <p className="mt-2 rounded-xl bg-white/80 px-3 py-1.5 text-xs text-[#47635A]">
                      {aw.note}
                    </p>
                  )}
                  {aw.photoDataUrl && (
                    <img
                      src={aw.photoDataUrl}
                      alt={aw.title}
                      loading="lazy"
                      className="mt-3 max-h-52 w-full rounded-2xl object-cover border border-amber-200"
                    />
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: LOST & FOUND */}
      {activeTab === 'lostfound' && (
        <div className="space-y-3.5">
          <div className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>
              মূল্যবান জিনিসের পুরো বিবরণ/নম্বর প্রকাশ্যে লিখবেন না, মালিককে যাচাই করে ফেরত দিন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={lfQuery}
                onChange={(e) => setLfQuery(e.target.value)}
                placeholder="যেমন: চশমা, চাবি, মানিব্যাগ…"
                className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/12 bg-white pl-10 pr-3 text-sm text-[#10231C] focus:border-amber-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setLfSheetOpen(true)}
              className="tap-scale inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl bg-amber-600 px-4 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>পোস্ট করুন</span>
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setLfShowArchive(false)}
              className={`tap-scale min-h-[38px] rounded-full border px-3.5 text-xs font-bold ${
                !lfShowArchive
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-[#10231C]/12 bg-white text-[#47635A]'
              }`}
            >
              চলমান
            </button>
            <button
              type="button"
              onClick={() => setLfShowArchive(true)}
              className={`tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold ${
                lfShowArchive
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-[#10231C]/12 bg-white text-[#47635A]'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>আর্কাইভ (৩০+ দিন)</span>
            </button>
          </div>

          {filteredLostFound.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
              {lfShowArchive
                ? '৩০ দিনের পুরনো কোনো আর্কাইভ পোস্ট নেই।'
                : 'এই মুহূর্তে কোনো হারানো-পাওয়া পোস্ট নেই।'}
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {filteredLostFound.map((post) => {
                const stMeta = LOST_FOUND_STATUS_META[post.status];
                const canUpdate = isManager || post.authorUid === firebaseUser?.uid;
                return (
                  <article key={post.id} className="list-card card-hover flex h-full flex-col justify-between rounded-[22px] p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            post.kind === LostFoundKind.LOST
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {post.kind === LostFoundKind.LOST ? 'হারিয়েছে' : 'পাওয়া গেছে'}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${stMeta.badgeBg} ${stMeta.badgeText}`}
                        >
                          {stMeta.label}
                        </span>
                      </div>
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => {
                            setLfActionPost(post);
                            setLfNextStatus(
                              post.status === LostFoundStatus.OPEN
                                ? LostFoundStatus.RESOLVED
                                : post.status,
                            );
                            setLfNote(post.resolveNote || '');
                          }}
                          className="rounded-xl bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900"
                        >
                          অবস্থা বদলান
                        </button>
                      )}
                    </div>

                    <div className="flex items-start gap-3">
                      {post.photoDataUrl && (
                        <img
                          src={post.photoDataUrl}
                          alt={post.itemName}
                          loading="lazy"
                          className="h-20 w-20 shrink-0 rounded-xl object-cover border border-[#10231C]/10"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-base font-bold text-[#10231C]">
                          {post.itemName}
                        </h3>
                        <p className="mt-0.5 text-xs font-semibold text-[#47635A]">
                          {post.whereWhen}
                        </p>
                        {post.description && (
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[#10231C]">
                            {post.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-2 text-xs text-[#47635A]">
                      <span>পোস্ট করেছেন: {post.authorName}</span>
                      {post.contactPhone && post.status === LostFoundStatus.OPEN && (
                        <a
                          href={`tel:${post.contactPhone}`}
                          className="inline-flex items-center gap-1 font-bold text-emerald-700 tabular-nums"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>{post.contactPhone}</span>
                        </a>
                      )}
                    </div>
                    {post.resolveNote && (
                      <p className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900">
                        নোট: {post.resolveNote}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: COMPLAINTS */}
      {activeTab === 'complaints' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#47635A]">
              {isManager
                ? 'কমিটি ইনবক্স (শুধু সভাপতি ও সাধারণ সম্পাদক)'
                : 'আপনার জমা দেওয়া অভিযোগ ও উত্তর'}
            </p>
            <button
              type="button"
              onClick={() => setComplaintSheetOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-600 px-4 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>অভিযোগ জমা দিন</span>
            </button>
          </div>

          {isManager && (
            <>
              {/* Category counts — NO names! */}
              <div className="list-card rounded-[20px] p-3.5">
                <p className="mb-2 text-[11px] font-bold text-[#47635A]">
                  ধরন অনুযায়ী সংখ্যা (কোনো নাম দেখানো হয় না)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(ComplaintCategory).map((cat) => {
                    const meta = COMPLAINT_CATEGORY_META[cat];
                    return (
                      <span
                        key={cat}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${meta.badgeBg} ${meta.badgeText}`}
                      >
                        {meta.label}: {complaintCountsByCategory[cat]}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {[
                  { key: 'all' as const, label: 'সব' },
                  ...Object.values(ComplaintStatus).map((st) => ({
                    key: st,
                    label: COMPLAINT_STATUS_META[st].label,
                  })),
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setCmpFilter(f.key)}
                    className={`tap-scale min-h-[36px] shrink-0 rounded-full border px-3 text-xs font-bold ${
                      cmpFilter === f.key
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-[#10231C]/12 bg-white text-[#47635A]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {filteredComplaints.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <MessageSquareWarning className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-bold text-[#10231C]">
                কোনো অভিযোগ নেই
              </p>
              <p className="mt-1 text-xs text-[#47635A]">
                ক্লাবের উন্নয়নে যেকোনো সমস্যা বা পরামর্শ গোপনে বা নামে জমা দিতে পারেন।
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0 xl:grid-cols-3">
              {filteredComplaints.map((c) => {
                const cMeta = COMPLAINT_CATEGORY_META[c.category];
                const sMeta = COMPLAINT_STATUS_META[c.status];
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openComplaintDetail(c)}
                    className="list-card card-hover tap-scale flex h-full w-full flex-col justify-between rounded-[22px] p-4 text-left hover:bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${cMeta.badgeBg} ${cMeta.badgeText}`}
                        >
                          {cMeta.label}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${sMeta.badgeBg} ${sMeta.badgeText}`}
                        >
                          {sMeta.label}
                        </span>
                        {c.anonymous && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-700">
                            <Lock className="h-3 w-3" />
                            <span>গোপন</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-[#47635A] tabular-nums">
                        {c.replies?.length || 0} উত্তর
                      </span>
                    </div>
                    <h3 className="mt-2 break-words text-base font-bold text-[#10231C]">
                      {c.subject}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-[#47635A]">
                      {c.details}
                    </p>
                    <p className="mt-2 text-[11px] font-semibold text-[#47635A]">
                      প্রেরক: {c.anonymous ? 'গোপন সদস্য' : c.authorName}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SHEETS */}
      {isManager && (
        <AlbumFormSheet
          open={albumSheetOpen}
          onClose={() => setAlbumSheetOpen(false)}
          onSaved={(alb, msg) => {
            onToast('success', msg);
            navigate(`/gallery/albums/${alb.id}`);
          }}
        />
      )}

      {isManager && (
        <HistoryFormSheet
          open={historySheetOpen}
          onClose={() => setHistorySheetOpen(false)}
          existing={editingHistory}
          onSaved={(msg) => onToast('success', msg)}
        />
      )}

      {isManager && (
        <AwardFormSheet
          open={awardSheetOpen}
          onClose={() => setAwardSheetOpen(false)}
          members={members}
          existing={editingAward}
          onSaved={(msg) => onToast('success', msg)}
        />
      )}

      <LostFoundFormSheet
        open={lfSheetOpen}
        onClose={() => setLfSheetOpen(false)}
        onSaved={(msg) => onToast('success', msg)}
      />

      <ComplaintFormSheet
        open={complaintSheetOpen}
        onClose={() => setComplaintSheetOpen(false)}
        onSaved={(msg) => onToast('success', msg)}
      />

      {/* Lost & Found Status Sheet */}
      <BottomSheet
        open={Boolean(lfActionPost)}
        onClose={() => {
          if (!lfBusy) setLfActionPost(null);
        }}
        title="পোস্টের অবস্থা পরিবর্তন"
        subtitle={lfActionPost?.itemName}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setLfActionPost(null)}
              disabled={lfBusy}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="lf-status-form"
              disabled={lfBusy}
              className="tap-scale min-h-[48px] rounded-2xl bg-amber-600 text-sm font-bold text-white"
            >
              {lfBusy ? 'হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="lf-status-form" onSubmit={handleUpdateLf} className="space-y-3 pb-2">
          <div className="grid grid-cols-3 gap-2">
            {Object.values(LostFoundStatus).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setLfNextStatus(st)}
                className={`tap-scale min-h-[44px] rounded-xl border px-2 text-xs font-bold ${
                  lfNextStatus === st
                    ? 'border-amber-600 bg-amber-50 text-amber-900'
                    : 'border-[#10231C]/12 bg-white text-[#47635A]'
                }`}
              >
                {LOST_FOUND_STATUS_META[st].label}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            maxLength={GALLERY_LIMITS.LF_NOTE_MAX}
            value={lfNote}
            onChange={(e) => setLfNote(e.target.value)}
            placeholder="যেমন: মালিককে যাচাই করে ফেরত দেওয়া হয়েছে"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm"
          />
        </form>
      </BottomSheet>

      {/* Complaint Detail & Reply Sheet */}
      <BottomSheet
        open={Boolean(selectedCmp)}
        onClose={() => {
          if (!cmpBusy) setSelectedCmp(null);
        }}
        title={selectedCmp?.subject || 'অভিযোগ'}
        subtitle={
          selectedCmp
            ? `${COMPLAINT_CATEGORY_META[selectedCmp.category].label} · প্রেরক: ${selectedCmp.anonymous ? 'গোপন সদস্য' : selectedCmp.authorName}`
            : ''
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSelectedCmp(null)}
              disabled={cmpBusy}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বন্ধ করুন
            </button>
            <button
              type="submit"
              form="cmp-reply-form"
              disabled={cmpBusy}
              className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-amber-600 text-sm font-bold text-white"
            >
              <Send className="h-4 w-4" />
              <span>{cmpBusy ? 'পাঠানো হচ্ছে…' : isManager ? 'সংরক্ষণ করুন' : 'উত্তর পাঠান'}</span>
            </button>
          </div>
        }
      >
        {selectedCmp && (
          <form id="cmp-reply-form" onSubmit={handleComplaintSave} className="space-y-3.5 pb-2">
            {cmpError && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
                {cmpError}
              </div>
            )}
            <div className="rounded-2xl bg-slate-50 p-3.5 text-sm leading-relaxed text-[#10231C] whitespace-pre-wrap break-words">
              {selectedCmp.details}
            </div>

            {selectedCmp.committeeNote && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <p className="font-bold">কমিটির নোট:</p>
                <p className="mt-0.5 whitespace-pre-wrap">{selectedCmp.committeeNote}</p>
              </div>
            )}

            {/* Replies */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#47635A]">
                কথোপকথন ({selectedCmp.replies?.length || 0})
              </p>
              {(selectedCmp.replies || []).length === 0 ? (
                <p className="text-xs text-[#47635A]">এখনো কোনো উত্তর নেই।</p>
              ) : (
                selectedCmp.replies.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-2xl p-3 text-xs ${
                      r.from === 'committee'
                        ? 'bg-emerald-50 text-emerald-950 border border-emerald-200'
                        : 'bg-white text-[#10231C] border border-[#10231C]/10'
                    }`}
                  >
                    <p className="font-bold flex items-center gap-1">
                      {r.from === 'committee' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      <span>{r.authorLabel}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{r.text}</p>
                  </div>
                ))
              )}
            </div>

            {isManager && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#10231C]">অবস্থা</label>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.values(ComplaintStatus).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setCmpStatusDraft(st)}
                        className={`tap-scale min-h-[40px] rounded-xl border text-xs font-bold ${
                          cmpStatusDraft === st
                            ? 'border-amber-600 bg-amber-50 text-amber-900'
                            : 'border-[#10231C]/12 bg-white text-[#47635A]'
                        }`}
                      >
                        {COMPLAINT_STATUS_META[st].label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="cmp-note" className="mb-1 block text-xs font-bold text-[#10231C]">
                    কমিটির নোট {cmpStatusDraft === ComplaintStatus.CLOSED ? '(বন্ধ করতে বাধ্যতামূলক)' : '(ঐচ্ছিক)'}
                  </label>
                  <input
                    id="cmp-note"
                    type="text"
                    maxLength={GALLERY_LIMITS.COMPLAINT_NOTE_MAX}
                    value={cmpNoteDraft}
                    onChange={(e) => setCmpNoteDraft(e.target.value)}
                    placeholder="যেমন: বিষয়টি সমাধান করা হয়েছে"
                    className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="cmp-rep" className="mb-1 block text-xs font-bold text-[#10231C]">
                {isManager ? 'অ্যাপের ভেতর উত্তর (ঐচ্ছিক)' : 'আপনার উত্তর'}
              </label>
              <textarea
                id="cmp-rep"
                rows={2}
                maxLength={GALLERY_LIMITS.COMPLAINT_REPLY_MAX}
                value={cmpReplyDraft}
                onChange={(e) => setCmpReplyDraft(e.target.value)}
                placeholder="যেমন: আপনার অভিযোগের বিষয়ে আমরা পদক্ষেপ নিচ্ছি"
                className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-2.5 text-sm"
              />
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
