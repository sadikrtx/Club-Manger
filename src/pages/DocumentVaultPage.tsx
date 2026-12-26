import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  CalendarClock,
  ExternalLink,
  FileText,
  FolderOpen,
  History,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { formatTimestampBnEn } from '../lib/finance';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';

type DocCategory =
  | 'constitution'
  | 'registration'
  | 'minutes'
  | 'letters'
  | 'receipts'
  | 'audit'
  | 'other';

interface ClubDocumentRecord {
  id: string;
  clubId?: string;
  title: string;
  category: DocCategory;
  visibility: 'all' | 'committee';
  description: string;
  versionLabel?: string;
  versionNote?: string;
  fileUrl: string;
  fileName: string;
  dataUrl: string;
  archived: boolean;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt?: Timestamp | null;
}

const CATEGORY_LABELS: Record<DocCategory, string> = {
  constitution: 'গঠনতন্ত্র ও বিধিমালা',
  registration: 'নিবন্ধন ও লাইসেন্স',
  minutes: 'সভার কার্যবিবরণী',
  letters: 'চিঠিপত্র ও স্মারক',
  receipts: 'রসিদ ও ভাউচার',
  audit: 'আর্থিক অডিট রিপোর্ট',
  other: 'অন্যান্য দলিল',
};

interface DocumentVaultPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function DocumentVaultPage({ onToast }: DocumentVaultPageProps) {
  const { profile, firebaseUser } = useAuth();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);

  const [docs, setDocs] = useState<ClubDocumentRecord[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | DocCategory>('all');
  const [showArchived, setShowArchived] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingVersionDoc, setEditingVersionDoc] = useState<ClubDocumentRecord | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocCategory>('constitution');
  const [visibility, setVisibility] = useState<'all' | 'committee'>('all');
  const [description, setDescription] = useState('');
  const [versionLabel, setVersionLabel] = useState('v1.0');
  const [versionNote, setVersionNote] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [dataUrl, setDataUrl] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const qDocs =
      effectiveClubId === OWNER_CLUB_ID
        ? query(collection(db, 'clubDocuments'), orderBy('createdAt', 'desc'))
        : query(
            collection(db, 'clubDocuments'),
            where('clubId', '==', effectiveClubId),
          );
    const unsub = onSnapshot(
      qDocs,
      (snap) => {
        const list: ClubDocumentRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<ClubDocumentRecord, 'id'>;
          if (!data.clubId && effectiveClubId !== OWNER_CLUB_ID) return;
          if (data.clubId && data.clubId !== effectiveClubId) return;
          list.push({ id: d.id, ...data });
        });
        list.sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
        );
        setDocs(list);
      },
      () => {},
    );
    return () => unsub();
  }, [effectiveClubId]);

  const visibleDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((item) => {
      if (!isCommittee && item.visibility === 'committee') return false;
      if (!showArchived && item.archived) return false;
      if (showArchived && !item.archived) return false;
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.versionLabel || '').toLowerCase().includes(q) ||
          (CATEGORY_LABELS[item.category] || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [docs, isCommittee, showArchived, catFilter, search]);

  const openCreateModal = (presetCategory: DocCategory = 'constitution', presetTitle = '') => {
    setEditingVersionDoc(null);
    setTitle(presetTitle);
    setCategory(presetCategory);
    setVisibility('all');
    setDescription('');
    setVersionLabel('v1.0');
    setVersionNote('');
    setFileUrl('');
    setFileName('');
    setDataUrl('');
    setFormOpen(true);
  };

  const openVersionModal = (item: ClubDocumentRecord) => {
    setEditingVersionDoc(item);
    setTitle(item.title);
    setCategory(item.category);
    setVisibility(item.visibility);
    setDescription(item.description || '');
    setVersionLabel(item.versionLabel || 'v1.1');
    setVersionNote('');
    setFileUrl(item.fileUrl || '');
    setFileName(item.fileName || '');
    setDataUrl(item.dataUrl || '');
    setFormOpen(true);
  };

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 600 * 1024) {
      onToast(
        'error',
        'সরাসরি আপলোডের জন্য ফাইলের আকার সর্বোচ্চ ৬০০KB হতে পারবে। বড় PDF হলে Google Drive লিংক দিন।',
      );
      e.target.value = '';
      return;
    }
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setDataUrl(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  };

  const isSafeUrl = (raw: string): boolean => {
    if (!raw.trim()) return true;
    try {
      const parsed = new URL(raw.trim());
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !isCommittee) return;
    if (!title.trim()) {
      onToast('error', 'নথির শিরোনাম লিখুন।');
      return;
    }
    if (!fileUrl.trim() && !dataUrl) {
      onToast('error', 'একটি PDF/ছবি ফাইল আপলোড করুন অথবা নিরাপদ https:// লিংক দিন।');
      return;
    }
    if (!isSafeUrl(fileUrl)) {
      onToast('error', 'সঠিক https:// লিংক লিখুন।');
      return;
    }

    setBusy(true);
    try {
      if (editingVersionDoc) {
        await updateDoc(doc(db, 'clubDocuments', editingVersionDoc.id), {
          title: title.trim().slice(0, 140),
          category,
          visibility,
          description: description.trim().slice(0, 500),
          versionLabel: versionLabel.trim().slice(0, 30) || 'v1.1',
          versionNote: versionNote.trim().slice(0, 200),
          fileUrl: fileUrl.trim().slice(0, 400),
          fileName: fileName.slice(0, 140),
          dataUrl,
          updatedAt: serverTimestamp(),
        });
        void logClubAudit({
          action: 'document_version_updated',
          category: 'document',
          targetId: editingVersionDoc.id,
          targetName: title.trim(),
          summary: `নথির সংস্করণ আপডেট (${versionLabel.trim() || 'v1.1'}): ${title.trim()}`,
          actorUid: firebaseUser.uid,
          actorName: profile.name || 'কমিটি',
          actorRole: profile.role || '',
        });
        onToast('success', 'নথির নতুন সংস্করণ সংরক্ষিত হয়েছে।');
      } else {
        const ref = await addDoc(collection(db, 'clubDocuments'), {
          clubId: effectiveClubId,
          title: title.trim().slice(0, 140),
          category,
          visibility,
          description: description.trim().slice(0, 500),
          versionLabel: versionLabel.trim().slice(0, 30) || 'v1.0',
          versionNote: versionNote.trim().slice(0, 200),
          fileUrl: fileUrl.trim().slice(0, 400),
          fileName: fileName.slice(0, 140),
          dataUrl,
          archived: false,
          uploadedByUid: firebaseUser.uid,
          uploadedByName: profile.name || 'কমিটি',
          createdAt: serverTimestamp(),
        });
        void logClubAudit({
          action: 'document_uploaded',
          category: 'document',
          targetId: ref.id,
          targetName: title.trim(),
          summary: `নথি যুক্ত: ${title.trim()} (${CATEGORY_LABELS[category]})`,
          actorUid: firebaseUser.uid,
          actorName: profile.name || 'কমিটি',
          actorRole: profile.role || '',
        });
        onToast('success', 'নথি ডকুমেন্ট ভল্টে সংরক্ষিত হয়েছে।');
      }

      setFormOpen(false);
      setEditingVersionDoc(null);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleArchive = async (item: ClubDocumentRecord) => {
    if (!firebaseUser || !profile || !isCommittee) return;
    try {
      await updateDoc(doc(db, 'clubDocuments', item.id), {
        archived: !item.archived,
        updatedAt: serverTimestamp(),
      });
      void logClubAudit({
        action: item.archived ? 'document_restored' : 'document_archived',
        category: 'document',
        targetId: item.id,
        targetName: item.title,
        summary: item.archived ? `নথি পুনরুদ্ধার: ${item.title}` : `নথি আর্কাইভ: ${item.title}`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
      });
      onToast('success', item.archived ? 'নথিটি পুনরায় সক্রিয় করা হয়েছে।' : 'নথিটি আর্কাইভে সরানো হয়েছে (মুছে ফেলা হয়নি)।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
              <FolderOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#10231C]">নথি ও আর্কাইভ</h1>
              <p className="text-xs text-[#47635A]">
                গঠনতন্ত্র, নিবন্ধন, কার্যবিবরণী, চিঠিপত্র, রসিদ ও অডিট রিপোর্ট — কোনো নথি স্থায়ীভাবে মুছে ফেলা হয় না।
              </p>
            </div>
          </div>
          {isCommittee && (
            <button
              type="button"
              onClick={() => openCreateModal('constitution')}
              className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন নথি</span>
            </button>
          )}
        </div>

        {(docs.length > 0 || search || catFilter !== 'all' || showArchived) && (
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নথির নাম, সংস্করণ বা বিবরণ খুঁজুন…"
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-4 text-sm text-[#10231C]"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | DocCategory)}
              className="min-h-[48px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm font-semibold text-[#10231C]"
            >
              <option value="all">সব ফোল্ডার</option>
              {(Object.keys(CATEGORY_LABELS) as DocCategory[]).map((k) => (
                <option key={k} value={k}>
                  {CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
            {isCommittee && (
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className={`min-h-[48px] shrink-0 rounded-xl border px-3.5 text-xs font-bold ${
                  showArchived
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#47635A]'
                }`}
              >
                {showArchived ? 'আর্কাইভ দেখছেন' : 'আর্কাইভ দেখুন'}
              </button>
            )}
          </div>
        )}
      </section>

      {visibleDocs.length === 0 ? (
        <div className="space-y-4">
          <EmptyState
            icon={FileText}
            title="কোনো নথি পাওয়া যায়নি"
            description={
              isCommittee
                ? 'ক্লাবের গঠনতন্ত্র, নিবন্ধন, চিঠিপত্র, রসিদ ও অডিট রিপোর্ট নিরাপদে সংরক্ষণ করুন।'
                : 'কমিটি নথি যুক্ত করলে এখানে দেখা যাবে।'
            }
            ctaLabel={isCommittee ? 'প্রথম নথি যুক্ত করুন' : undefined}
            onCtaClick={isCommittee ? () => openCreateModal('constitution') : undefined}
          />

          <section className="list-card rounded-[22px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#10231C]">প্রস্তাবিত নথি ফোল্ডার</h2>
                <p className="text-xs text-[#47635A]">
                  সঠিক ফোল্ডার বেছে সরাসরি দলিল বা Google Drive লিংক সংযুক্ত করুন
                </p>
              </div>
              <Link
                to="/notices?segment=meetings"
                className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>সভার লাইভ কার্যবিবরণী দেখুন →</span>
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  { cat: 'constitution' as DocCategory, sample: 'ক্লাবের গঠনতন্ত্র ও বিধিমালা', hint: 'সদস্যদের শপথ ও মৌলিক নিয়মাবলি PDF' },
                  { cat: 'registration' as DocCategory, sample: 'সরকারি নিবন্ধন ও অনুমোদন সনদ', hint: 'সমাজসেবা / ক্রীড়া সংস্থা রেজিস্ট্রেশন' },
                  { cat: 'minutes' as DocCategory, sample: 'সভার স্বাক্ষরিত কার্যবিবরণী সংকলন', hint: 'গুরুত্বপূর্ণ সভার স্ক্যানকৃত বা PDF রেজুলেশন' },
                  { cat: 'audit' as DocCategory, sample: 'বার্ষিক আর্থিক অডিট রিপোর্ট', hint: 'আয়-ব্যয় ও তহবিল হস্তান্তর বিবরণী' },
                  { cat: 'receipts' as DocCategory, sample: 'বড় ক্রয় ও বিল ভাউচার ফাইল', hint: 'সরঞ্জাম বা অনুষ্ঠানের মূল ভাউচার সংরক্ষণ' },
                  { cat: 'letters' as DocCategory, sample: 'আনুষ্ঠানিক চিঠিপত্র ও স্মারক', hint: 'স্পন্সরশিপ বা প্রশাসনিক চিঠির কপি' },
                ] as const
              ).map((folder) => (
                <div
                  key={folder.cat}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-[#10231C]/8 bg-[#F8FAF9] p-3.5"
                >
                  <div>
                    <p className="text-xs font-bold text-[#065F46]">{CATEGORY_LABELS[folder.cat]}</p>
                    <p className="mt-0.5 text-[11px] text-[#47635A]">{folder.hint}</p>
                  </div>
                  {isCommittee && (
                    <button
                      type="button"
                      onClick={() => openCreateModal(folder.cat, folder.sample)}
                      className="tap-scale inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[#059669]/25 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>যুক্ত করুন</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visibleDocs.map((item) => {
            const openHref = item.fileUrl || item.dataUrl;
            return (
              <article key={item.id} className="list-card flex flex-col justify-between gap-3 rounded-[22px] p-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-0.5 text-[#065F46]">
                      {CATEGORY_LABELS[item.category] || 'দলিল'}
                    </span>
                    {item.versionLabel && (
                      <span className="rounded-lg bg-[#F3F6F5] px-2 py-0.5 tabular-nums text-[#065F46]">
                        {item.versionLabel}
                      </span>
                    )}
                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-slate-700">
                      {item.visibility === 'committee' ? 'শুধু কমিটি' : 'সবার জন্য'}
                    </span>
                    {item.archived && (
                      <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-amber-800">
                        আর্কাইভড
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-[#10231C]">{item.title}</h2>
                  {item.description && (
                    <p className="text-xs leading-relaxed text-[#47635A]">{item.description}</p>
                  )}
                  {item.versionNote && (
                    <p className="text-[11px] font-semibold text-[#065F46]">
                      সংস্করণ নোট: {item.versionNote}
                    </p>
                  )}
                  <p className="text-[11px] text-[#47635A]">
                    আপলোড: {item.uploadedByName}
                    {item.createdAt ? ` · ${formatTimestampBnEn(item.createdAt)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {openHref && (
                    <a
                      href={openHref}
                      target="_blank"
                      rel="noreferrer"
                      download={item.dataUrl ? item.fileName || `${item.title}.pdf` : undefined}
                      className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>{item.dataUrl ? 'নথি খুলুন / ডাউনলোড' : 'PDF / লিংক খুলুন'}</span>
                    </a>
                  )}
                  {isCommittee && (
                    <>
                      <button
                        type="button"
                        onClick={() => openVersionModal(item)}
                        className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5]"
                      >
                        <History className="h-4 w-4" />
                        <span>নতুন সংস্করণ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleArchive(item)}
                        className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#47635A]"
                      >
                        <Archive className="h-4 w-4" />
                        <span>{item.archived ? 'পুনরুদ্ধার' : 'আর্কাইভ'}</span>
                      </button>
                    </>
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
        title={editingVersionDoc ? 'নথির নতুন সংস্করণ আপডেট' : 'ডকুমেন্ট ভল্টে নতুন নথি'}
        subtitle="৬০০KB পর্যন্ত সরাসরি আপলোড অথবা Google Drive / PDF লিংক"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">নথির শিরোনাম *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: ক্লাবের গঠনতন্ত্র ২০২৬"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">ফোল্ডার</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocCategory)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                {(Object.keys(CATEGORY_LABELS) as DocCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">কে দেখতে পারবে</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'all' | 'committee')}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                <option value="all">সব সদস্য</option>
                <option value="committee">শুধু কমিটি</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">সংস্করণ</label>
              <input
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="v1.0"
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#10231C]">সংস্করণ নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                placeholder="কী পরিবর্তন হয়েছে সংক্ষেপে"
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">সংক্ষিপ্ত বিবরণ</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">
              বাহ্যিক PDF / Google Drive লিংক (বড় ফাইলের জন্য)
            </label>
            <input
              type="url"
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <label className="flex min-h-[72px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[#059669]/30 bg-emerald-50/40 p-3 text-center">
            <Upload className="h-5 w-5 text-[#059669]" />
            <span className="text-xs font-bold text-[#065F46]">
              {fileName ? `নির্বাচিত: ${fileName}` : 'অথবা PDF/ছবি ফাইল আপলোড করুন (সর্বোচ্চ ৬০০KB)'}
            </span>
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={handleFilePick}
              className="sr-only"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : editingVersionDoc ? 'সংস্করণ আপডেট করুন' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
