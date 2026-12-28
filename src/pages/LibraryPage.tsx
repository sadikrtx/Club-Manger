import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { matchesAllWords } from '../lib/search';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn } from '../lib/finance';
import { getTodayIso } from '../lib/members';
import { COMMITTEE_ROLES, MemberStatus } from '../types/club';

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
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

interface LibraryLoan {
  id: string;
  clubId: string;
  bookId: string;
  bookTitle: string;
  memberId: string;
  memberName: string;
  memberMobile: string;
  borrowDate: string;
  dueDate: string;
  returnedDate: string;
  status: 'borrowed' | 'returned';
  issuedBy: string;
  issuedByName: string;
  createdAt?: Timestamp | null;
}

const BOOK_CATEGORIES = [
  'ইসলামিক ও নৈতিক',
  'উপন্যাস ও সাহিত্য',
  'পাঠ্য ও একাডেমিক',
  'বিজ্ঞান ও প্রযুক্তি',
  'ইতিহাস ও জীবনী',
  'অন্যান্য',
];

interface LibraryPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function LibraryPage({ onToast }: LibraryPageProps) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { members } = useMembers();

  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);

  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [tab, setTab] = useState<'catalog' | 'loans'>('catalog');
  const [search, setSearch] = useState('');

  // Add book
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState(BOOK_CATEGORIES[0]);
  const [code, setCode] = useState('');
  const [totalCopies, setTotalCopies] = useState('1');
  const [shelfLocation, setShelfLocation] = useState('');
  const [busy, setBusy] = useState(false);

  // Lend book
  const [lendBook, setLendBook] = useState<LibraryBook | null>(null);
  const [memberId, setMemberId] = useState('');
  const [dueDate, setDueDate] = useState('');

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === MemberStatus.ACTIVE)
        .sort((a, b) => a.name.localeCompare(b.name, 'bn')),
    [members],
  );

  useEffect(() => {
    if (isDemo && demoRichData) {
      setBooks(
        [...(demoRichData.libraryBooks as unknown as LibraryBook[])]
          .filter((b) => !b.archived)
          .sort((a, b) => a.title.localeCompare(b.title, 'bn')),
      );
      setLoans(
        [...(demoRichData.libraryLoans as unknown as LibraryLoan[])].sort((a, b) =>
          b.borrowDate.localeCompare(a.borrowDate),
        ),
      );
      return;
    }
    const qBooks = query(
      collection(db, 'libraryBooks'),
      where('clubId', '==', effectiveClubId),
    );
    const unsubBooks = onSnapshot(
      qBooks,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as LibraryBook)
          .filter((b) => !b.archived)
          .sort((a, b) => a.title.localeCompare(b.title, 'bn'));
        setBooks(list);
      },
      () => {},
    );

    const qLoans = query(
      collection(db, 'libraryLoans'),
      where('clubId', '==', effectiveClubId),
    );
    const unsubLoans = onSnapshot(
      qLoans,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as LibraryLoan)
          .sort((a, b) => b.borrowDate.localeCompare(a.borrowDate));
        setLoans(list);
      },
      () => {},
    );

    return () => {
      unsubBooks();
      unsubLoans();
    };
  }, [effectiveClubId, isDemo, demoRichData]);

  const today = getTodayIso();
  const activeLoans = useMemo(
    () => loans.filter((l) => l.status === 'borrowed'),
    [loans],
  );
  const overdueLoans = useMemo(
    () => activeLoans.filter((l) => l.dueDate < today),
    [activeLoans, today],
  );

  const filteredBooks = useMemo(() => {
    if (!search.trim()) return books;
    return books.filter((b) =>
      matchesAllWords([b.title, b.author, b.code, b.category], search),
    );
  }, [books, search]);

  const handleAddBook = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile || !isCommittee) return;
    if (!title.trim() || !author.trim()) {
      onToast('error', 'বইয়ের নাম ও লেখকের নাম লিখুন।');
      return;
    }
    const copies = Math.max(1, Math.round(Number(totalCopies) || 1));
    setBusy(true);
    try {
      const ref = doc(collection(db, 'libraryBooks'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        clubId: effectiveClubId,
        title: title.trim().slice(0, 160),
        author: author.trim().slice(0, 120),
        category: category.slice(0, 60),
        code: code.trim().slice(0, 40),
        totalCopies: copies,
        availableCopies: copies,
        shelfLocation: shelfLocation.trim().slice(0, 100),
        archived: false,
        createdBy: firebaseUser.uid,
        createdByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setTitle('');
      setAuthor('');
      setCode('');
      setTotalCopies('1');
      setShelfLocation('');
      setAddOpen(false);
      onToast('success', 'বইটি লাইব্রেরি ক্যাটালগে যুক্ত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLendBook = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile || !isCommittee || !lendBook) return;
    const member = activeMembers.find((m) => m.id === memberId);
    if (!member) {
      onToast('error', 'সদস্য নির্বাচন করুন।');
      return;
    }
    if (!dueDate) {
      onToast('error', 'ফেরতের তারিখ নির্বাচন করুন।');
      return;
    }
    if (lendBook.availableCopies <= 0) {
      onToast('error', 'এই বইটির কোনো কপি বর্তমানে লাইব্রেরিতে নেই।');
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(db);
      const loanRef = doc(collection(db, 'libraryLoans'));
      batch.set(loanRef, {
        id: loanRef.id,
        clubId: effectiveClubId,
        bookId: lendBook.id,
        bookTitle: lendBook.title,
        memberId: member.id,
        memberName: member.name,
        memberMobile: member.mobile || '',
        borrowDate: today,
        dueDate,
        returnedDate: '',
        status: 'borrowed',
        issuedBy: firebaseUser.uid,
        issuedByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'libraryBooks', lendBook.id), {
        availableCopies: Math.max(0, lendBook.availableCopies - 1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setLendBook(null);
      setMemberId('');
      setDueDate('');
      onToast('success', `${member.name}-কে বইটি ধার দেওয়া হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReturnBook = async (loan: LibraryLoan) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!isCommittee) return;
    const book = books.find((b) => b.id === loan.bookId);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'libraryLoans', loan.id), {
        status: 'returned',
        returnedDate: today,
        updatedAt: serverTimestamp(),
      });
      if (book) {
        batch.update(doc(db, 'libraryBooks', book.id), {
          availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onToast('success', `${loan.bookTitle} ফেরত নেওয়া সম্পন্ন হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <section className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
        <div className="grid grid-cols-3 divide-x divide-[#10231C]/8">
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট বই</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">{books.length}</p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">ধারে আছে</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">{activeLoans.length}</p>
          </div>
          <div className={`p-3.5 ${overdueLoans.length > 0 ? 'bg-rose-50/70' : ''}`}>
            <p className={`text-[11px] font-semibold ${overdueLoans.length > 0 ? 'text-rose-700' : 'text-[#47635A]'}`}>সময় পেরিয়েছে</p>
            <p className={`mt-0.5 text-lg font-bold tabular-nums ${overdueLoans.length > 0 ? 'text-rose-700' : 'text-[#10231C]'}`}>{overdueLoans.length}</p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 sm:inline-flex">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`min-h-[38px] rounded-lg px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'catalog' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            বই ({books.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('loans')}
            className={`min-h-[38px] rounded-lg px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'loans' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            ধার ও ফেরত ({activeLoans.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'catalog' && books.length > 0 && (
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="বই খুঁজুন…"
                className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-9 text-sm"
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
          )}
          {isCommittee && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন বই</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'catalog' ? (
        filteredBooks.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={search.trim() ? 'কোনো ফলাফল পাওয়া যায়নি' : 'লাইব্রেরিতে কোনো বই নেই'}
            ctaLabel={search.trim() ? 'খোঁজ মুছুন' : isCommittee ? 'নতুন বই' : undefined}
            onCtaClick={search.trim() ? () => setSearch('') : isCommittee ? () => setAddOpen(true) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredBooks.map((book) => (
              <article key={book.id} className="list-card rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[11px] font-bold text-[#47635A]">
                      {book.category}
                    </span>
                    <h2 className="mt-1.5 text-base font-bold text-[#10231C]">{book.title}</h2>
                    <p className="text-xs text-[#47635A]">লেখক: {book.author}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                      book.availableCopies > 0
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#F3F6F5] text-[#47635A]'
                    }`}
                  >
                    {book.availableCopies}/{book.totalCopies} কপি
                  </span>
                </div>

                {(book.code || book.shelfLocation) && (
                  <p className="text-[11px] text-[#47635A]">
                    {book.code ? `কোড: ${book.code}` : ''}
                    {book.code && book.shelfLocation ? ' · ' : ''}
                    {book.shelfLocation ? `তাক: ${book.shelfLocation}` : ''}
                  </p>
                )}

                {isCommittee && book.availableCopies > 0 && (
                  <button
                    type="button"
                    onClick={() => setLendBook(book)}
                    className="tap-scale inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#059669] text-xs font-bold text-white"
                  >
                    <span>সদস্যকে ধার দিন</span>
                  </button>
                )}
              </article>
            ))}
          </div>
        )
      ) : loans.length === 0 ? (
        <EmptyState
          icon={RotateCcw}
          title="কোনো বই ধার দেওয়া হয়নি"
        />
      ) : (
        <div className="space-y-2.5">
          {loans.map((loan) => {
            const borrowed = loan.status === 'borrowed';
            const overdue = borrowed && loan.dueDate < today;
            return (
              <article
                key={loan.id}
                className={`list-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ${
                  overdue ? 'border border-rose-200 bg-rose-50/40' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-bold text-[#10231C]">{loan.bookTitle}</p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        overdue
                          ? 'bg-rose-600 text-white'
                          : borrowed
                            ? 'bg-[#F3F6F5] text-[#47635A]'
                            : 'bg-[#ECFDF5] text-[#065F46]'
                      }`}
                    >
                      {overdue && <AlertTriangle className="h-3 w-3" />}
                      {overdue ? 'মেয়াদ উত্তীর্ণ' : borrowed ? 'ধারে আছে' : 'ফেরত এসেছে'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
                    পাঠক: {loan.memberName} · নেওয়া: {formatDateBnEn(loan.borrowDate)} · ফেরত:{' '}
                    {formatDateBnEn(loan.dueDate)}
                  </p>
                </div>
                {isCommittee && borrowed && (
                  <button
                    type="button"
                    onClick={() => void handleReturnBook(loan)}
                    className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>ফেরত নিন</span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={addOpen}
        onClose={() => !busy && setAddOpen(false)}
        title="লাইব্রেরিতে নতুন বই যোগ করুন"
      >
        <form onSubmit={handleAddBook} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">বইয়ের নাম *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">লেখকের নাম *</label>
            <input
              type="text"
              required
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">বিভাগ</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                {BOOK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">মোট কপি</label>
              <input
                type="number"
                min={1}
                value={totalCopies}
                onChange={(e) => setTotalCopies(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">বই কোড (ঐচ্ছিক)</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="LIB-01"
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">তাক/অবস্থান</label>
              <input
                type="text"
                value={shelfLocation}
                onChange={(e) => setShelfLocation(e.target.value)}
                placeholder="তাক নং ২"
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(lendBook)}
        onClose={() => !busy && setLendBook(null)}
        title="বই ধার দিন"
      >
        <form onSubmit={handleLendBook} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">পাঠক (সদস্য) *</label>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
            >
              <option value="">নির্বাচন করুন</option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.memberNumber})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">ফেরত দেওয়ার শেষ তারিখ *</label>
            <BanglaDateInput
              value={dueDate}
              onChange={setDueDate}
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'নিশ্চিত হচ্ছে…' : 'ধার নিশ্চিত করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
