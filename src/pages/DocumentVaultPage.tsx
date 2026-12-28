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
  X,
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
import { matchesAllWords } from '../lib/search';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/DemoProviders';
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
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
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
    if (isDemo && demoRichData) {
      setDocs(demoRichData.vaultDocs);
      return;
    }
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
  }, [effectiveClubId, isDemo, demoRichData]);

  const visibleDocs = useMemo(() => {
    return docs.filter((item) => {
      if (!isCommittee && item.visibility === 'committee') return false;
      if (!showArchived && item.archived) return false;
      if (showArchived && !item.archived) return false;
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (search.trim()) {
        return matchesAllWords(
          [
            item.title,
            item.description,
            item.versionLabel || '',
            CATEGORY_LABELS[item.category] || '',
          ],
          search,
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
    if (isDemo) {
      triggerReadOnly();
      return;
    }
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
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {(docs.length > 0 || search || catFilter !== 'all' || showArchived) ? (
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নথি খুঁজুন…"
                className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-9 text-sm text-[#10231C]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="খোঁজ মুছুন"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#47635A] hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | DocCategory)}
              className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] sm:text-sm"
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
                className={`min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-bold ${
                  showArchived
                    ? 'border-[#065F46] bg-[#065F46] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#47635A]'
                }`}
              >
                {showArchived ? 'আর্কাইভ' : 'আর্কাইভ দেখুন'}
              </button>
            )}
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#47635A]">
            <FolderOpen className="h-4 w-4 text-[#059669]" />
            <span>মোট নথি: ০</span>
          </div>
        )}

        {isCommittee && (
          <button
            type="button"
            onClick={() => openCreateModal('constitution')}
            className="tap-scale inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন নথি</span>
          </button>
        )}
      </div>

      {visibleDocs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={
            search.trim()
              ? 'কোনো ফলাফল পাওয়া যায়নি'
              : showArchived
                ? 'আর্কাইভে কোনো নথি নেই'
                : 'কোনো নথি নেই'
          }
          ctaLabel={
            search.trim()
              ? 'খোঁজ মুছুন'
              : isCommittee && !showArchived
                ? 'নতুন নথি'
                : undefined
          }
          onCtaClick={
            search.trim()
              ? () => setSearch('')
              : isCommittee && !showArchived
                ? () => openCreateModal('constitution')
                : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visibleDocs.map((item) => {
            const openHref = item.fileUrl || item.dataUrl;
            return (
              <article key={item.id} className="list-card flex flex-col justify-between gap-3 rounded-2xl p-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[#065F46]">
                      {CATEGORY_LABELS[item.category] || 'দলিল'}
                    </span>
                    {item.versionLabel && (
                      <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 tabular-nums text-[#065F46]">
                        {item.versionLabel}
                      </span>
                    )}
                    <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[#47635A]">
                      {item.visibility === 'committee' ? 'শুধু কমিটি' : 'সবার জন্য'}
                    </span>
                    {item.archived && (
                      <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[#47635A]">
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
        title={editingVersionDoc ? 'নথির নতুন সংস্করণ আপডেট' : 'নতুন নথি'}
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
