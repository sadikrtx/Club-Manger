import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  ExternalLink,
  FileText,
  FolderOpen,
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
  type Timestamp,
} from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { logClubAudit } from '../lib/audit';
import { getSaveErrorMessage } from '../lib/errors';
import { formatTimestampBnEn } from '../lib/finance';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';

type DocCategory = 'constitution' | 'registration' | 'minutes' | 'audit' | 'other';

interface ClubDocumentRecord {
  id: string;
  title: string;
  category: DocCategory;
  visibility: 'all' | 'committee';
  description: string;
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
  audit: 'আর্থিক অডিট রিপোর্ট',
  other: 'অন্যান্য দলিল',
};

interface DocumentVaultPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function DocumentVaultPage({ onToast }: DocumentVaultPageProps) {
  const { profile, firebaseUser } = useAuth();
  const role = profile?.role as ClubRole | undefined;
  const isCommittee = Boolean(role && COMMITTEE_ROLES.includes(role));

  const [docs, setDocs] = useState<ClubDocumentRecord[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | DocCategory>('all');
  const [showArchived, setShowArchived] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocCategory>('constitution');
  const [visibility, setVisibility] = useState<'all' | 'committee'>('all');
  const [description, setDescription] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [dataUrl, setDataUrl] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const qDocs = query(collection(db, 'clubDocuments'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      qDocs,
      (snap) => {
        const list: ClubDocumentRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<ClubDocumentRecord, 'id'>) });
        });
        setDocs(list);
      },
      () => {
        // permission/index fallback
      },
    );
    return () => unsub();
  }, []);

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
          (CATEGORY_LABELS[item.category] || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [docs, isCommittee, showArchived, catFilter, search]);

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
      const ref = await addDoc(collection(db, 'clubDocuments'), {
        title: title.trim().slice(0, 140),
        category,
        visibility,
        description: description.trim().slice(0, 500),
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
      setTitle('');
      setDescription('');
      setFileUrl('');
      setFileName('');
      setDataUrl('');
      setFormOpen(false);
      onToast('success', 'নথি ডকুমেন্ট ভল্টে সংরক্ষিত হয়েছে।');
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
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
              <FolderOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#10231C]">ডকুমেন্ট ভল্ট</h1>
              <p className="text-xs text-[#47635A]">
                গঠনতন্ত্র, নিবন্ধন, কার্যবিবরণী ও অডিট রিপোর্ট — কোনো নথি স্থায়ীভাবে মুছে ফেলা হয় না।
              </p>
            </div>
          </div>
          {isCommittee && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#047857]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন নথি</span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নথির নাম বা বিবরণ খুঁজুন…"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-4 text-sm text-[#10231C]"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | DocCategory)}
            className="min-h-[48px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm font-semibold text-[#10231C]"
          >
            <option value="all">সব ধরন</option>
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
      </section>

      {visibleDocs.length === 0 ? (
        <div className="list-card rounded-[24px] p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-emerald-400" />
          <p className="mt-3 text-base font-bold text-[#10231C]">কোনো নথি পাওয়া যায়নি</p>
          <p className="mt-1 text-sm text-[#47635A]">
            {isCommittee ? 'উপরের "নতুন নথি" বাটন থেকে ক্লাবের গুরুত্বপূর্ণ PDF বা দলিল যুক্ত করুন।' : 'কমিটি নথি যুক্ত করলে এখানে দেখা যাবে।'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visibleDocs.map((item) => {
            const openHref = item.fileUrl || item.dataUrl;
            return (
              <article key={item.id} className="list-card flex flex-col justify-between gap-3 rounded-[22px] p-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[#065F46]">
                      {CATEGORY_LABELS[item.category] || 'দলিল'}
                    </span>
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
                      className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>{item.dataUrl ? 'নথি খুলুন / ডাউনলোড' : 'PDF / লিংক খুলুন'}</span>
                    </a>
                  )}
                  {isCommittee && (
                    <button
                      type="button"
                      onClick={() => void toggleArchive(item)}
                      className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#47635A]"
                    >
                      <Archive className="h-4 w-4" />
                      <span>{item.archived ? 'পুনরুদ্ধার' : 'আর্কাইভ'}</span>
                    </button>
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
        title="ডকুমেন্ট ভল্টে নতুন নথি"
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
              <label className="mb-1 block text-xs font-bold text-[#10231C]">ধরন</label>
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
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
