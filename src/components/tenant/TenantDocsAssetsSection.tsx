import { useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  FileCheck2,
  FolderOpen,
  IdCard,
  Package,
  Plus,
  Printer,
  QrCode,
  Search,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BrandMark } from '../BrandMark';
import { TenantInventorySocialSection } from './TenantInventorySocialSection';
import { deriveClubMonogram } from '../../lib/clubBranding';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { isCoreCommitteeRole } from '../../lib/rolePermissions';
import { ROLE_META } from '../../lib/roles';
import { ClubRole } from '../../types/club';
import type {
  TenantInventoryItem,
  TenantSectionSharedProps,
  TenantSocialRecord,
} from './tenantTypes';

interface VaultDoc {
  id: string;
  clubId?: string;
  title: string;
  urlOrNote: string;
  visibility: 'all' | 'committee';
  archived?: boolean;
  uploadedByName?: string;
}

interface ConstitutionAck {
  id: string;
  clubId: string;
  uid: string;
  memberName: string;
  version: string;
}

interface LibraryBook {
  id: string;
  clubId: string;
  title: string;
  author: string;
  category: string;
  code: string;
  totalCopies: number;
  availableCopies: number;
  shelfLocation: string;
  archived: boolean;
}

interface LibraryLoan {
  id: string;
  clubId: string;
  bookId: string;
  bookTitle: string;
  memberName: string;
  borrowDate: string;
  dueDate: string;
  status: 'borrowed' | 'returned';
}

interface AssetIssue {
  id: string;
  clubId: string;
  assetId: string;
  assetName: string;
  qty: number;
  memberName: string;
  issuedDate: string;
  status: 'open' | 'returned';
}

interface ClubAssetItem {
  id: string;
  clubId: string;
  name: string;
  category: string;
  qtyTotal: number;
  qtyOut: number;
  condition: 'good' | 'fair' | 'repair' | 'damaged';
  unitValue: number;
  location: string;
  note: string;
  archived: boolean;
}

interface Props extends TenantSectionSharedProps {
  mode: 'vault' | 'constitution' | 'certificates' | 'assets' | 'library';
  inventory: TenantInventoryItem[];
  socialItems: TenantSocialRecord[];
}

export function TenantDocsAssetsSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  members,
  inventory,
  socialItems,
  showNotice,
}: Props) {
  const isPresident = userRole === ClubRole.PRESIDENT;
  const isGS = userRole === ClubRole.GENERAL_SECRETARY;
  const isSports = userRole === ClubRole.SPORTS_SECRETARY;
  const canManageDocs = isPresident || isGS;
  const canManageAssets = isPresident || isGS || isSports;
  const isCommittee = isCoreCommitteeRole(userRole) || userRole === ClubRole.VICE_PRESIDENT;

  // Vault
  const [docsList, setDocsList] = useState<VaultDoc[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docNote, setDocNote] = useState('');
  const [docVis, setDocVis] = useState<'all' | 'committee'>('all');
  const [docBusy, setDocBusy] = useState(false);

  // Constitution
  const [constVersion, setConstVersion] = useState('১.০');
  const [constBody, setConstBody] = useState('');
  const [constAcks, setConstAcks] = useState<ConstitutionAck[]>([]);
  const [constBusy, setConstBusy] = useState(false);

  // Assets Issues
  const [assetSub, setAssetSub] = useState<'inventory' | 'issues'>('inventory');
  const [assetItems, setAssetItems] = useState<ClubAssetItem[]>([]);
  const [assetIssues, setAssetIssues] = useState<AssetIssue[]>([]);
  const [asName, setAsName] = useState('');
  const [asCat, setAsCat] = useState('সাধারণ সম্পদ');
  const [asQty, setAsQty] = useState('1');
  const [issAssetId, setIssAssetId] = useState('');
  const [issMemberName, setIssMemberName] = useState('');
  const [issQty, setIssQty] = useState('1');
  const [asBusy, setAsBusy] = useState(false);

  // Library
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [bkTitle, setBkTitle] = useState('');
  const [bkAuthor, setBkAuthor] = useState('');
  const [bkCat, setBkCat] = useState('সাহিত্য');
  const [bkCopies, setBkCopies] = useState('1');
  const [bkBusy, setBkBusy] = useState(false);
  const [lnBookId, setLnBookId] = useState('');
  const [lnMemberName, setLnMemberName] = useState('');
  const [lnBusy, setLnBusy] = useState(false);

  // Certificates & ID
  const [selectedMemId, setSelectedMemId] = useState('');
  const [certQrUrl, setCertQrUrl] = useState('');
  const [verifyQuery, setVerifyQuery] = useState('');

  useEffect(() => {
    if (!club.id) return;
    if (mode === 'vault') {
      return onSnapshot(
        query(collection(db, 'clubDocuments'), where('clubId', '==', club.id), limit(80)),
        (s) => setDocsList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VaultDoc, 'id'>) }))),
        () => setDocsList([]),
      );
    }
    if (mode === 'constitution') {
      const u1 = onSnapshot(
        doc(db, 'constitutionDocs', club.id),
        (s) => {
          if (s.exists()) {
            const d = s.data() as { body?: string; version?: string };
            setConstBody(d.body || '');
            setConstVersion(d.version || '১.০');
          }
        },
        () => {},
      );
      const u2 = onSnapshot(
        query(collection(db, 'constitutionAcks'), where('clubId', '==', club.id), limit(150)),
        (s) => setConstAcks(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConstitutionAck, 'id'>) }))),
        () => setConstAcks([]),
      );
      return () => {
        u1();
        u2();
      };
    }
    if (mode === 'assets') {
      const u1 = onSnapshot(
        query(collection(db, 'clubAssetsItems'), where('clubId', '==', club.id), limit(80)),
        (s) => {
          const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubAssetItem, 'id'>) }));
          setAssetItems(list);
          if (!issAssetId && list[0]) setIssAssetId(list[0].id);
        },
        () => setAssetItems([]),
      );
      const u2 = onSnapshot(
        query(collection(db, 'clubAssetIssues'), where('clubId', '==', club.id), limit(80)),
        (s) => setAssetIssues(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssetIssue, 'id'>) }))),
        () => setAssetIssues([]),
      );
      return () => {
        u1();
        u2();
      };
    }
    if (mode === 'library') {
      const u1 = onSnapshot(
        query(collection(db, 'libraryBooks'), where('clubId', '==', club.id), limit(100)),
        (s) => {
          const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryBook, 'id'>) }));
          setBooks(list);
          if (!lnBookId && list[0]) setLnBookId(list[0].id);
        },
        () => setBooks([]),
      );
      const u2 = onSnapshot(
        query(collection(db, 'libraryLoans'), where('clubId', '==', club.id), limit(100)),
        (s) => setLoans(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryLoan, 'id'>) }))),
        () => setLoans([]),
      );
      return () => {
        u1();
        u2();
      };
    }
    return undefined;
  }, [club.id, mode, issAssetId, lnBookId]);

  useEffect(() => {
    if (mode !== 'certificates') return;
    const active = members.filter((m) => m.status === 'active');
    const chosen = active.find((m) => m.id === selectedMemId) || active[0];
    if (chosen && !selectedMemId) setSelectedMemId(chosen.id);
    if (!chosen) return;
    let alive = true;
    const payload = `${window.location.origin}/c/${club.slug}?member=${encodeURIComponent(chosen.memberNumber || chosen.id)}`;
    QRCode.toDataURL(payload, { width: 240, margin: 1, color: { dark: '#064E3B', light: '#FFFFFF' } })
      .then((u) => {
        if (alive) setCertQrUrl(u);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mode, club.slug, members, selectedMemId]);

  const handleAddDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageDocs || isReadOnly || !docTitle.trim()) return;
    setDocBusy(true);
    try {
      const ref = doc(collection(db, 'clubDocuments'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: docTitle.trim().slice(0, 140),
        urlOrNote: docNote.trim().slice(0, 1000),
        visibility: docVis,
        archived: false,
        uploadedByUid: uid,
        uploadedByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
      });
      setDocTitle('');
      setDocNote('');
      showNotice('success', 'নথি আর্কাইভে সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'নথি সংরক্ষণ করা যায়নি।');
    } finally {
      setDocBusy(false);
    }
  };

  const handleSaveConst = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageDocs || isReadOnly || !constBody.trim()) return;
    setConstBusy(true);
    try {
      await setDoc(doc(db, 'constitutionDocs', club.id), {
        clubId: club.id,
        version: constVersion.trim().slice(0, 40) || '১.০',
        title: `${club.nameBn} — গঠনতন্ত্র ও নিয়মাবলি`.slice(0, 160),
        body: constBody.trim().slice(0, 20000),
        effectiveDate: getTodayIso(),
        updatedBy: uid,
        updatedByName: userName.slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      showNotice('success', 'গঠনতন্ত্র সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'গঠনতন্ত্র সংরক্ষণ করা যায়নি।');
    } finally {
      setConstBusy(false);
    }
  };

  const handleAckConst = async () => {
    if (isReadOnly || !constBody.trim()) return;
    try {
      const ackId = `${club.id}_${uid}_${Date.now()}`.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 120);
      await setDoc(doc(db, 'constitutionAcks', ackId), {
        id: ackId,
        clubId: club.id,
        uid,
        memberName: userName.slice(0, 120),
        version: constVersion.trim().slice(0, 40) || '১.০',
        ackAt: serverTimestamp(),
      });
      showNotice('success', 'গঠনতন্ত্র পাঠ ও সম্মতি নথিভুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'সম্মতি সংরক্ষণ করা যায়নি।');
    }
  };

  const handleAddAssetItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageAssets || isReadOnly || !asName.trim()) return;
    setAsBusy(true);
    try {
      const ref = doc(collection(db, 'clubAssetsItems'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        name: asName.trim().slice(0, 140),
        category: asCat.trim().slice(0, 80),
        qtyTotal: Math.max(1, Math.round(Number(asQty) || 1)),
        qtyOut: 0,
        condition: 'good',
        unitValue: 0,
        location: 'ক্লাব অফিস',
        note: '',
        archived: false,
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAsName('');
      showNotice('success', 'ক্লাব সম্পদ তালিকাভুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'সম্পদ যোগ করা যায়নি।');
    } finally {
      setAsBusy(false);
    }
  };

  const handleIssueAsset = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageAssets || isReadOnly || !issAssetId || !issMemberName.trim()) return;
    const item = assetItems.find((a) => a.id === issAssetId);
    if (!item) return;
    const q = Math.max(1, Math.round(Number(issQty) || 1));
    if (item.qtyOut + q > item.qtyTotal) {
      showNotice('error', 'পর্যাপ্ত স্টক নেই।');
      return;
    }
    setAsBusy(true);
    try {
      const batch = writeBatch(db);
      const ref = doc(collection(db, 'clubAssetIssues'));
      batch.set(ref, {
        id: ref.id,
        clubId: club.id,
        assetId: item.id,
        assetName: item.name,
        qty: q,
        memberId: '',
        memberName: issMemberName.trim().slice(0, 120),
        memberMobile: '',
        issuedDate: getTodayIso(),
        dueDate: '',
        returnedDate: '',
        returnCondition: '',
        purpose: '',
        status: 'open',
        issuedBy: uid,
        issuedByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'clubAssetsItems', item.id), {
        qtyOut: item.qtyOut + q,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setIssMemberName('');
      showNotice('success', 'সম্পদ ইস্যু করা হয়েছে।');
    } catch {
      showNotice('error', 'ইস্যু করা যায়নি।');
    } finally {
      setAsBusy(false);
    }
  };

  const handleReturnAsset = async (iss: AssetIssue) => {
    if (!canManageAssets || isReadOnly) return;
    const item = assetItems.find((a) => a.id === iss.assetId);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'clubAssetIssues', iss.id), {
        status: 'returned',
        returnedDate: getTodayIso(),
        returnCondition: 'good',
        updatedAt: serverTimestamp(),
      });
      if (item) {
        batch.update(doc(db, 'clubAssetsItems', item.id), {
          qtyOut: Math.max(0, item.qtyOut - iss.qty),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showNotice('success', 'সম্পদ ফেরত গ্রহণ করা হয়েছে।');
    } catch {
      showNotice('error', 'ফেরত গ্রহণ করা যায়নি।');
    }
  };

  const handleAddBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageDocs || isReadOnly || !bkTitle.trim() || !bkAuthor.trim()) return;
    setBkBusy(true);
    try {
      const copies = Math.max(1, Math.min(500, Math.round(Number(bkCopies) || 1)));
      const ref = doc(collection(db, 'libraryBooks'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: bkTitle.trim().slice(0, 160),
        author: bkAuthor.trim().slice(0, 120),
        category: bkCat.trim().slice(0, 60) || 'সাধারণ',
        code: '',
        totalCopies: copies,
        availableCopies: copies,
        shelfLocation: '',
        archived: false,
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setBkTitle('');
      setBkAuthor('');
      showNotice('success', 'বই লাইব্রেরিতে যুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'বই যোগ করা যায়নি।');
    } finally {
      setBkBusy(false);
    }
  };

  const handleBorrowBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageDocs || isReadOnly || !lnBookId || !lnMemberName.trim()) return;
    const book = books.find((b) => b.id === lnBookId);
    if (!book || book.availableCopies < 1) {
      showNotice('error', 'এই বইটির কপি বর্তমানে খালি নেই।');
      return;
    }
    setLnBusy(true);
    try {
      const batch = writeBatch(db);
      const ref = doc(collection(db, 'libraryLoans'));
      batch.set(ref, {
        id: ref.id,
        clubId: club.id,
        bookId: book.id,
        bookTitle: book.title,
        memberId: '',
        memberName: lnMemberName.trim().slice(0, 120),
        memberMobile: '',
        borrowDate: getTodayIso(),
        dueDate: getTodayIso(),
        returnedDate: '',
        status: 'borrowed',
        issuedBy: uid,
        issuedByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'libraryBooks', book.id), {
        availableCopies: Math.max(0, book.availableCopies - 1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setLnMemberName('');
      showNotice('success', 'বই ধার দেওয়া হয়েছে।');
    } catch {
      showNotice('error', 'বই ধার দেওয়া যায়নি।');
    } finally {
      setLnBusy(false);
    }
  };

  const handleReturnBook = async (ln: LibraryLoan) => {
    if (!canManageDocs || isReadOnly) return;
    const book = books.find((b) => b.id === ln.bookId);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'libraryLoans', ln.id), {
        status: 'returned',
        returnedDate: getTodayIso(),
        updatedAt: serverTimestamp(),
      });
      if (book) {
        batch.update(doc(db, 'libraryBooks', book.id), {
          availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showNotice('success', 'বই ফেরত নেওয়া হয়েছে।');
    } catch {
      showNotice('error', 'ফেরত নেওয়া যায়নি।');
    }
  };

  if (mode === 'vault') {
    const visibleDocs = docsList.filter((d) => !d.archived && (isCommittee || d.visibility === 'all'));
    return (
      <div className="space-y-4">
        {canManageDocs && !isReadOnly && (
          <form onSubmit={handleAddDoc} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <FolderOpen className="h-5 w-5 text-[#059669]" />
              <span>নথি ও আর্কাইভে যোগ করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="নথির শিরোনাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
              />
              <select
                value={docVis}
                onChange={(e) => setDocVis(e.target.value as 'all' | 'committee')}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="all">সকল সদস্য দেখবেন</option>
                <option value="committee">শুধু কমিটি</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={docNote}
              onChange={(e) => setDocNote(e.target.value)}
              placeholder="ফাইল লিংক, রেজিস্ট্রেশন নম্বর বা সংক্ষিপ্ত বিবরণ…"
              className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
            />
            <button
              type="submit"
              disabled={docBusy || !docTitle.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>ভল্টে সংরক্ষণ করুন</span>
            </button>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleDocs.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <FolderOpen className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">নথি ভল্ট এখনো খালি</p>
            </div>
          ) : (
            visibleDocs.map((d) => (
              <article key={d.id} className="list-card space-y-1.5 rounded-[18px] p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#10231C]">{d.title}</p>
                  <span className="shrink-0 font-semibold text-[#065F46]">
                    {d.visibility === 'committee' ? 'কমিটি' : 'সবার জন্য'}
                  </span>
                </div>
                {d.urlOrNote && <p className="break-all text-[#47635A]">{d.urlOrNote}</p>}
                {d.uploadedByName && <p className="text-[11px] text-[#47635A]/80">সংরক্ষক: {d.uploadedByName}</p>}
              </article>
            ))
          )}
        </section>
      </div>
    );
  }

  if (mode === 'constitution') {
    const iAcked = constAcks.some((a) => a.uid === uid && a.version === constVersion);
    return (
      <div className="space-y-4">
        <form onSubmit={handleSaveConst} className="glass-surface space-y-3 rounded-[22px] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <FileCheck2 className="h-5 w-5 text-[#059669]" />
              <span>{club.nameBn} — গঠনতন্ত্র ও নিয়মাবলি</span>
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#47635A]">সংস্করণ:</span>
              {canManageDocs && !isReadOnly ? (
                <input
                  type="text"
                  value={constVersion}
                  onChange={(e) => setConstVersion(e.target.value)}
                  className="w-20 rounded-lg border border-[#065F46]/15 bg-white px-2 py-1 text-xs font-bold"
                />
              ) : (
                <span className="text-xs font-bold text-[#065F46]">{constVersion}</span>
              )}
            </div>
          </div>

          <textarea
            rows={10}
            disabled={!canManageDocs || isReadOnly}
            value={constBody}
            onChange={(e) => setConstBody(e.target.value)}
            placeholder="ক্লাবের গঠনতন্ত্র, সদস্যদের নিয়মাবলি ও দায়িত্ব এখানে লিখুন…"
            className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3.5 text-sm leading-relaxed disabled:bg-slate-50"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            {canManageDocs && !isReadOnly && (
              <button
                type="submit"
                disabled={constBusy}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white"
              >
                <Check className="h-4 w-4" />
                <span>{constBusy ? 'সংরক্ষণ হচ্ছে…' : 'গঠনতন্ত্র সংরক্ষণ'}</span>
              </button>
            )}
            {constBody.trim() && !isReadOnly && (
              <button
                type="button"
                disabled={iAcked}
                onClick={() => void handleAckConst()}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold ${
                  iAcked
                    ? 'bg-emerald-50 text-[#065F46]'
                    : 'border border-[#059669] bg-white text-[#059669]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{iAcked ? 'পাঠ ও সম্মতি নিশ্চিত ✓' : 'আমি গঠনতন্ত্র পড়েছি ও মেনে চলব'}</span>
              </button>
            )}
          </div>
        </form>

        <section className="glass-surface rounded-[22px] p-5">
          <h3 className="text-sm font-bold text-[#10231C]">
            সম্মতি প্রদানকারী সদস্য ({toBanglaDigits(constAcks.length)} জন)
          </h3>
          {constAcks.length === 0 ? (
            <p className="mt-2 text-xs text-[#47635A]">এখনো কোনো সদস্য সম্মতি দেননি।</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {constAcks.slice(0, 40).map((a) => (
                <span key={a.id} className="text-xs font-semibold text-[#065F46]">
                  ✓ {a.memberName}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (mode === 'assets') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAssetSub('inventory')}
            className={`min-h-[42px] rounded-xl px-4 text-xs font-bold whitespace-nowrap ${
              assetSub === 'inventory'
                ? 'bg-[#059669] text-white'
                : 'border border-[#065F46]/15 bg-white text-[#47635A]'
            }`}
          >
            ক্রীড়া ও সরঞ্জাম স্টক
          </button>
          <button
            type="button"
            onClick={() => setAssetSub('issues')}
            className={`min-h-[42px] rounded-xl px-4 text-xs font-bold whitespace-nowrap ${
              assetSub === 'issues'
                ? 'bg-[#059669] text-white'
                : 'border border-[#065F46]/15 bg-white text-[#47635A]'
            }`}
          >
            সাধারণ সম্পদ ও ইস্যু খাতা ({toBanglaDigits(assetIssues.filter((x) => x.status === 'open').length)})
          </button>
        </div>

        {assetSub === 'inventory' ? (
          <TenantInventorySocialSection
            mode="inventory"
            club={club}
            uid={uid}
            userName={userName}
            userRole={userRole}
            isReadOnly={isReadOnly}
            members={members}
            inventory={inventory}
            socialItems={socialItems}
            showNotice={showNotice}
          />
        ) : (
          <div className="space-y-4">
            {canManageAssets && !isReadOnly && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <form onSubmit={handleAddAssetItem} className="glass-surface space-y-3 rounded-[22px] p-5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#10231C]">
                    <Package className="h-4 w-4 text-[#059669]" />
                    <span>নতুন সম্পদ নিবন্ধন</span>
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <input
                      type="text"
                      value={asName}
                      onChange={(e) => setAsName(e.target.value)}
                      placeholder="সম্পদের নাম *"
                      className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
                    />
                    <input
                      type="number"
                      value={asQty}
                      onChange={(e) => setAsQty(e.target.value)}
                      placeholder="সংখ্যা"
                      className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={asCat}
                      onChange={(e) => setAsCat(e.target.value)}
                      placeholder="ধরন (আসবাব, মাইক ইত্যাদি)"
                      className="min-h-[44px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={asBusy || !asName.trim()}
                      className="min-h-[44px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                    >
                      যোগ করুন
                    </button>
                  </div>
                </form>

                <form onSubmit={handleIssueAsset} className="glass-surface space-y-3 rounded-[22px] p-5">
                  <h3 className="text-sm font-bold text-[#10231C]">সদস্যকে সম্পদ ইস্যু করুন</h3>
                  <select
                    value={issAssetId}
                    onChange={(e) => setIssAssetId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  >
                    <option value="">সম্পদ নির্বাচন করুন</option>
                    {assetItems.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (মজুত: {toBanglaDigits(a.qtyTotal - a.qtyOut)})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={issMemberName}
                      onChange={(e) => setIssMemberName(e.target.value)}
                      placeholder="গ্রহীতার নাম *"
                      className="col-span-2 min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                    <input
                      type="number"
                      value={issQty}
                      onChange={(e) => setIssQty(e.target.value)}
                      placeholder="সংখ্যা"
                      className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={asBusy || assetItems.length === 0}
                    className="min-h-[44px] rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white disabled:opacity-50"
                  >
                    ইস্যু করুন
                  </button>
                </form>
              </div>
            )}

            <section className="space-y-2">
              {assetIssues.length === 0 ? (
                <div className="glass-surface rounded-[22px] p-8 text-center text-sm text-[#47635A]">
                  কোনো সম্পদ ইস্যুর রেকর্ড নেই।
                </div>
              ) : (
                assetIssues.map((iss) => (
                  <div key={iss.id} className="list-card flex flex-wrap items-center justify-between gap-2 rounded-[18px] p-3.5 text-xs">
                    <div>
                      <p className="text-sm font-bold text-[#10231C]">
                        {iss.assetName} ({toBanglaDigits(iss.qty)}টি)
                      </p>
                      <p className="text-[#47635A]">গ্রহীতা: {iss.memberName} · তারিখ: {iss.issuedDate}</p>
                    </div>
                    {iss.status === 'open' && canManageAssets && !isReadOnly ? (
                      <button
                        type="button"
                        onClick={() => void handleReturnAsset(iss)}
                        className="min-h-[38px] rounded-xl bg-[#059669] px-3.5 font-bold text-white"
                      >
                        ফেরত নিন
                      </button>
                    ) : (
                      <span className="font-bold text-[#065F46]">
                        {iss.status === 'returned' ? 'ফেরত পাওয়া গেছে ✓' : 'বাইরে আছে'}
                      </span>
                    )}
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'library') {
    return (
      <div className="space-y-4">
        {canManageDocs && !isReadOnly && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form onSubmit={handleAddBook} className="glass-surface space-y-3 rounded-[22px] p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                <BookOpen className="h-5 w-5 text-[#059669]" />
                <span>লাইব্রেরিতে বই যোগ করুন</span>
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={bkTitle}
                  onChange={(e) => setBkTitle(e.target.value)}
                  placeholder="বইয়ের নাম *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="text"
                  value={bkAuthor}
                  onChange={(e) => setBkAuthor(e.target.value)}
                  placeholder="লেখকের নাম *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="text"
                  value={bkCat}
                  onChange={(e) => setBkCat(e.target.value)}
                  placeholder="বিভাগ (সাহিত্য, ইতিহাস)"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="number"
                  value={bkCopies}
                  onChange={(e) => setBkCopies(e.target.value)}
                  placeholder="মোট কপি"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={bkBusy || !bkTitle.trim() || !bkAuthor.trim()}
                className="min-h-[44px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                বই যোগ করুন
              </button>
            </form>

            <form onSubmit={handleBorrowBook} className="glass-surface space-y-3 rounded-[22px] p-5">
              <h3 className="text-base font-bold text-[#10231C]">সদস্যকে বই ধার দিন</h3>
              <select
                value={lnBookId}
                onChange={(e) => setLnBookId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="">বই নির্বাচন করুন</option>
                {books.filter((b) => !b.archived).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} (খালি: {toBanglaDigits(b.availableCopies)})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={lnMemberName}
                onChange={(e) => setLnMemberName(e.target.value)}
                placeholder="পাঠক / সদস্যের নাম *"
                className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <button
                type="submit"
                disabled={lnBusy || books.length === 0}
                className="min-h-[44px] rounded-xl bg-[#064E3B] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                ধার এন্ট্রি করুন
              </button>
            </form>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="glass-surface space-y-2.5 rounded-[22px] p-5">
            <h3 className="text-sm font-bold text-[#10231C]">বইয়ের তালিকা ({toBanglaDigits(books.length)})</h3>
            {books.length === 0 ? (
              <p className="text-xs text-[#47635A]">লাইব্রেরিতে এখনো কোনো বই নেই।</p>
            ) : (
              books.map((b) => (
                <div key={b.id} className="list-card flex items-center justify-between rounded-xl p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#10231C]">{b.title}</p>
                    <p className="text-[#47635A]">{b.author} · {b.category}</p>
                  </div>
                  <span className="font-bold tabular-nums text-[#065F46]">
                    {toBanglaDigits(b.availableCopies)}/{toBanglaDigits(b.totalCopies)}
                  </span>
                </div>
              ))
            )}
          </section>

          <section className="glass-surface space-y-2.5 rounded-[22px] p-5">
            <h3 className="text-sm font-bold text-[#10231C]">ধার নেওয়া বই ({toBanglaDigits(loans.filter((l) => l.status === 'borrowed').length)})</h3>
            {loans.length === 0 ? (
              <p className="text-xs text-[#47635A]">কোনো বই ধারের রেকর্ড নেই।</p>
            ) : (
              loans.map((l) => (
                <div key={l.id} className="list-card flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#10231C]">{l.bookTitle}</p>
                    <p className="text-[#47635A]">{l.memberName} · {l.borrowDate}</p>
                  </div>
                  {l.status === 'borrowed' && canManageDocs && !isReadOnly ? (
                    <button
                      type="button"
                      onClick={() => void handleReturnBook(l)}
                      className="min-h-[36px] rounded-xl bg-[#059669] px-3 font-bold text-white"
                    >
                      ফেরত নিন
                    </button>
                  ) : (
                    <span className="font-bold text-[#065F46]">
                      {l.status === 'returned' ? 'ফেরত ✓' : 'চলমান'}
                    </span>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    );
  }

  // CERTIFICATES & ID SHEET HUB
  const activeMembers = members.filter((m) => m.status === 'active');
  const selectedMember = activeMembers.find((m) => m.id === selectedMemId) || activeMembers[0] || null;
  const verifyHits = verifyQuery.trim()
    ? members.filter((m) => {
        const q = verifyQuery.trim().toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          (m.memberNumber || '').toLowerCase().includes(q) ||
          (m.mobile || '').includes(q)
        );
      })
    : [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="glass-surface space-y-4 rounded-[22px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <IdCard className="h-5 w-5 text-[#059669]" />
            <span>সদস্য ID কার্ড ও সার্টিফিকেট প্রিন্ট</span>
          </h2>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-xs font-bold text-[#065F46]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>প্রিন্ট / PDF</span>
          </button>
        </div>

        <select
          value={selectedMember?.id || ''}
          onChange={(e) => setSelectedMemId(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
        >
          {activeMembers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.memberNumber})
            </option>
          ))}
        </select>

        {selectedMember && (
          <div className="overflow-hidden rounded-[20px] border border-emerald-200 bg-white">
            <div
              className="flex items-center gap-3 px-4 py-3 text-white"
              style={{ backgroundColor: club.themeColor || '#059669' }}
            >
              <BrandMark
                logoUrl={club.logoDataUrl || undefined}
                monogram={deriveClubMonogram(club.nameEn, club.nameBn)}
                size="sm"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{club.nameBn}</p>
                <p className="truncate text-[11px] opacity-90">{club.district} · অফিসিয়াল সদস্য কার্ড</p>
              </div>
            </div>
            <div className="grid grid-cols-[1fr_auto] items-center gap-4 p-4">
              <div className="space-y-1 text-xs">
                <p className="text-base font-extrabold text-[#10231C]">{selectedMember.name}</p>
                <p className="font-semibold text-[#059669]">{ROLE_META[selectedMember.role]?.label}</p>
                <p className="text-[#47635A] tabular-nums">সদস্য নং: <strong>{selectedMember.memberNumber}</strong></p>
                <p className="text-[#47635A]">রক্তের গ্রুপ: <strong>{selectedMember.bloodGroup || '—'}</strong></p>
              </div>
              {certQrUrl && (
                <img src={certQrUrl} alt="QR যাচাই" className="h-24 w-24 rounded-xl border border-[#10231C]/10 p-1" />
              )}
            </div>
          </div>
        )}
      </section>

      <section className="glass-surface space-y-4 rounded-[22px] p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
          <QrCode className="h-5 w-5 text-[#059669]" />
          <span>তাৎক্ষণিক সদস্য কার্ড যাচাই</span>
        </h2>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
          <input
            type="search"
            value={verifyQuery}
            onChange={(e) => setVerifyQuery(e.target.value)}
            placeholder="সদস্য নম্বর, নাম বা মোবাইল লিখুন…"
            className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-10 pr-3 text-sm"
          />
        </div>
        {verifyQuery.trim() ? (
          verifyHits.length === 0 ? (
            <p className="text-xs font-semibold text-rose-700">এই ক্লাবে কোনো সদস্য পাওয়া যায়নি।</p>
          ) : (
            <div className="space-y-2">
              {verifyHits.slice(0, 6).map((m) => (
                <div key={m.id} className="list-card flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-[#10231C]">{m.name}</p>
                    <p className="text-[#47635A] tabular-nums">{m.memberNumber} · {ROLE_META[m.role]?.label}</p>
                  </div>
                  <span className="font-bold text-[#059669]">
                    {m.status === 'active' ? 'বৈধ সক্রিয় সদস্য' : 'নিষ্ক্রিয়'}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : (
          <p className="text-xs text-[#47635A]">
            QR বা সদস্য নম্বর দিয়ে ক্লাবের যেকোনো সদস্যের পরিচয়পত্র ও সক্রিয় অবস্থা যাচাই করুন।
          </p>
        )}
      </section>
    </div>
  );
}
