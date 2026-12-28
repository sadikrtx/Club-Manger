import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Plus,
  Printer,
  Send,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { PrintableReceiptSheet, type ReceiptData } from '../PrintableReceiptSheet';
import { compressImageToDataUrl } from '../../lib/clubTheme';
import { db } from '../../lib/firebase';
import { getCurrentMonth } from '../../lib/finance';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { ClubRole } from '../../types/club';
import type { DuesPaymentProof, DuesProofMethod } from '../../types/features2';
import type { TenantEntry, TenantFund, TenantMember } from '../../types/platform';
import type { TenantExpenseRequest, TenantSectionSharedProps } from './tenantTypes';

interface Props extends TenantSectionSharedProps {
  funds: TenantFund[];
  entries: TenantEntry[];
  expenseRequests: TenantExpenseRequest[];
  myMember: TenantMember | null;
}

type FinanceSubTab = 'overview' | 'dues' | 'verify' | 'entries' | 'approvals';

export function TenantFinanceHubSection({
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  accessCan,
  members,
  funds,
  entries,
  expenseRequests,
  myMember,
  showNotice,
}: Props) {
  const canManageFinance = accessCan
    ? accessCan.create || accessCan.edit
    : userRole === ClubRole.PRESIDENT || userRole === ClubRole.CASHIER;
  const canViewClubFinance =
    canManageFinance ||
    (accessCan ? accessCan.view : false) ||
    userRole === ClubRole.GENERAL_SECRETARY ||
    userRole === ClubRole.VICE_PRESIDENT;
  const canRequestExpense =
    canManageFinance ||
    userRole === ClubRole.GENERAL_SECRETARY ||
    userRole === ClubRole.SPORTS_SECRETARY ||
    userRole === ClubRole.SOCIAL_WELFARE_SECRETARY;
  const isPresident = userRole === ClubRole.PRESIDENT;

  const [subTab, setSubTab] = useState<FinanceSubTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [proofs, setProofs] = useState<DuesPaymentProof[]>([]);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  // Create Fund
  const [fundName, setFundName] = useState('');
  const [fundBusy, setFundBusy] = useState(false);

  // Add Entry
  const [entryType, setEntryType] = useState<'income' | 'expense'>('income');
  const [entryFundId, setEntryFundId] = useState('');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryCategory, setEntryCategory] = useState('মাসিক চাঁদা');
  const [entryNote, setEntryNote] = useState('');
  const [entryBusy, setEntryBusy] = useState(false);

  // Payment proof submit
  const [proofMonth, setProofMonth] = useState(getCurrentMonth());
  const [proofAmount, setProofAmount] = useState(String(club.chandaAmount || 100));
  const [proofMethod, setProofMethod] = useState<DuesProofMethod>('bKash');
  const [proofTrxId, setProofTrxId] = useState('');
  const [proofScreenshot, setProofScreenshot] = useState('');
  const [proofBusy, setProofBusy] = useState(false);

  // Expense request
  const [reqTitle, setReqTitle] = useState('');
  const [reqAmount, setReqAmount] = useState('');
  const [reqCategory, setReqCategory] = useState('অফিস / অনুষ্ঠান খরচ');
  const [reqReason, setReqReason] = useState('');
  const [reqBusy, setReqBusy] = useState(false);

  useEffect(() => {
    setProofAmount(String(club.chandaAmount || 100));
  }, [club.chandaAmount]);

  useEffect(() => {
    if (!entryFundId && funds[0]?.id) {
      setEntryFundId(funds[0].id);
    }
  }, [funds, entryFundId]);

  useEffect(() => {
    if (!club.id || !uid) return;
    const q = canManageFinance
      ? query(collection(db, 'duesPaymentProofs'), where('clubId', '==', club.id), limit(80))
      : query(
          collection(db, 'duesPaymentProofs'),
          where('clubId', '==', club.id),
          where('submittedBy', '==', uid),
          limit(40),
        );
    return onSnapshot(
      q,
      (snap) => {
        setProofs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<DuesPaymentProof, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setProofs([]),
    );
  }, [club.id, uid, canManageFinance]);

  const totalIncome = useMemo(
    () => entries.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.amount || 0), 0),
    [entries],
  );
  const totalExpense = useMemo(
    () => entries.filter((e) => e.type === 'expense').reduce((s, e) => s + Number(e.amount || 0), 0),
    [entries],
  );
  const totalBalance = totalIncome - totalExpense;

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members],
  );

  // Determine who paid chanda for `selectedMonth`
  const paidMemberSet = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.type !== 'income') continue;
      const monthMatch = (e.date || '').startsWith(selectedMonth) || (e.note || '').includes(selectedMonth);
      if (!monthMatch) continue;
      if (e.category === 'মাসিক চাঁদা' || e.category === 'চাঁদা') {
        if ((e as unknown as { memberId?: string }).memberId) {
          set.add(String((e as unknown as { memberId?: string }).memberId));
        }
        for (const m of activeMembers) {
          if ((e.note || '').includes(m.name)) set.add(m.id);
        }
      }
    }
    return set;
  }, [entries, selectedMonth, activeMembers]);

  const handleCreateFund = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageFinance || isReadOnly || !fundName.trim()) return;
    setFundBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'funds'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        name: fundName.trim().slice(0, 80),
        balance: 0,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFundName('');
      showNotice('success', 'নতুন তহবিল তৈরি হয়েছে।');
    } catch {
      showNotice('error', 'তহবিল তৈরি করা যায়নি।');
    } finally {
      setFundBusy(false);
    }
  };

  const handleAddEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageFinance || isReadOnly) return;
    const amt = Number(entryAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('error', 'সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    setEntryBusy(true);
    try {
      const fund = funds.find((f) => f.id === entryFundId) || funds[0];
      const entryRef = doc(collection(db, 'clubs', club.id, 'entries'));
      const batch = writeBatch(db);
      batch.set(entryRef, {
        id: entryRef.id,
        clubId: club.id,
        fundId: fund?.id || 'general',
        fundName: fund?.name || 'সাধারণ তহবিল',
        type: entryType,
        amount: amt,
        category: entryCategory.trim() || (entryType === 'income' ? 'আয়' : 'ব্যয়'),
        note: entryNote.trim().slice(0, 300),
        date: getTodayIso(),
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
      });
      if (fund) {
        batch.update(doc(db, 'clubs', club.id, 'funds', fund.id), {
          balance: increment(entryType === 'income' ? amt : -amt),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'clubs', club.id), {
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setEntryAmount('');
      setEntryNote('');
      showNotice('success', 'হিসাব এন্ট্রি সংরক্ষণ হয়েছে।');
    } catch {
      showNotice('error', 'হিসাব এন্ট্রি সংরক্ষণ করা যায়নি।');
    } finally {
      setEntryBusy(false);
    }
  };

  const handleQuickCollectChanda = async (m: TenantMember) => {
    if (!canManageFinance || isReadOnly) return;
    const amt = club.chandaAmount || 100;
    try {
      const fund = funds[0];
      const entryRef = doc(collection(db, 'clubs', club.id, 'entries'));
      const batch = writeBatch(db);
      batch.set(entryRef, {
        id: entryRef.id,
        clubId: club.id,
        fundId: fund?.id || 'general',
        fundName: fund?.name || 'সাধারণ তহবিল',
        type: 'income',
        amount: amt,
        category: 'মাসিক চাঁদা',
        memberId: m.id,
        note: `${m.name} (${selectedMonth})`,
        date: getTodayIso(),
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
      });
      if (fund) {
        batch.update(doc(db, 'clubs', club.id, 'funds', fund.id), {
          balance: increment(amt),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showNotice('success', `${m.name}-এর ${selectedMonth} মাসের চাঁদা ৳${toBanglaDigits(amt)} আদায় হয়েছে।`);
    } catch {
      showNotice('error', 'চাঁদা আদায় করা যায়নি।');
    }
  };

  const handleProofFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 900, 180000);
      setProofScreenshot(compressed);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'ছবি প্রক্রিয়া করা যায়নি।');
    }
  };

  const handleSubmitProof = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const amt = Number(proofAmount);
    if (!Number.isFinite(amt) || amt <= 0 || !proofTrxId.trim()) {
      showNotice('error', 'সঠিক টাকা এবং Transaction ID লিখুন।');
      return;
    }
    setProofBusy(true);
    try {
      const ref = doc(collection(db, 'duesPaymentProofs'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        memberId: myMember?.id || '',
        memberName: (myMember?.name || userName || 'সদস্য').slice(0, 120),
        month: proofMonth || getCurrentMonth(),
        amount: amt,
        method: proofMethod,
        trxId: proofTrxId.trim().slice(0, 60),
        screenshotDataUrl: proofScreenshot,
        status: 'pending',
        rejectReason: '',
        linkedEntryId: '',
        submittedBy: uid,
        reviewedBy: '',
        reviewedByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProofTrxId('');
      setProofScreenshot('');
      showNotice('success', 'পেমেন্ট প্রমাণ জমা হয়েছে — কমিটি যাচাই করবে।');
    } catch {
      showNotice('error', 'পেমেন্ট প্রমাণ জমা দেওয়া যায়নি।');
    } finally {
      setProofBusy(false);
    }
  };

  const handleApproveProof = async (p: DuesPaymentProof) => {
    if (!canManageFinance || isReadOnly) return;
    try {
      const fund = funds[0];
      const entryRef = doc(collection(db, 'clubs', club.id, 'entries'));
      const batch = writeBatch(db);
      batch.set(entryRef, {
        id: entryRef.id,
        clubId: club.id,
        fundId: fund?.id || 'general',
        fundName: fund?.name || 'সাধারণ তহবিল',
        type: 'income',
        amount: p.amount,
        category: 'মাসিক চাঁদা',
        memberId: p.memberId || '',
        note: `${p.memberName} (${p.month}) · ${p.method} TrxID: ${p.trxId}`,
        date: getTodayIso(),
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
      });
      if (fund) {
        batch.update(doc(db, 'clubs', club.id, 'funds', fund.id), {
          balance: increment(p.amount),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'duesPaymentProofs', p.id), {
        status: 'approved',
        linkedEntryId: entryRef.id,
        reviewedBy: uid,
        reviewedByName: userName.slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showNotice('success', 'পেমেন্ট অনুমোদিত হয়েছে ও তহবিলে যোগ হয়েছে!');
    } catch {
      showNotice('error', 'অনুমোদন করা যায়নি।');
    }
  };

  const handleSubmitExpenseRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!canRequestExpense || isReadOnly || !reqTitle.trim()) return;
    const amt = Number(reqAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('error', 'সঠিক খরচের পরিমাণ লিখুন।');
      return;
    }
    setReqBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'expenseRequests'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: reqTitle.trim().slice(0, 140),
        amount: amt,
        category: reqCategory,
        fundId: funds[0]?.id || 'general',
        reason: reqReason.trim().slice(0, 500),
        date: getTodayIso(),
        status: 'pending',
        requestedBy: uid,
        requestedByName: userName,
        requestedByRole: userRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReqTitle('');
      setReqAmount('');
      setReqReason('');
      showNotice('success', 'খরচের আবেদন জমা হয়েছে।');
    } catch {
      showNotice('error', 'আবেদন জমা দেওয়া যায়নি।');
    } finally {
      setReqBusy(false);
    }
  };

  const handleExpenseDecision = async (
    req: TenantExpenseRequest,
    nextStatus: 'approved' | 'rejected' | 'paid',
  ) => {
    if (!isPresident || isReadOnly) return;
    try {
      const batch = writeBatch(db);
      if (nextStatus === 'paid') {
        const fund = funds.find((f) => f.id === req.fundId) || funds[0];
        const entryRef = doc(collection(db, 'clubs', club.id, 'entries'));
        batch.set(entryRef, {
          id: entryRef.id,
          clubId: club.id,
          fundId: fund?.id || 'general',
          fundName: fund?.name || 'সাধারণ তহবিল',
          type: 'expense',
          amount: req.amount,
          category: req.category,
          note: `${req.title} (অনুমোদিত খরচ)`,
          date: getTodayIso(),
          createdBy: uid,
          createdByName: userName,
          createdAt: serverTimestamp(),
        });
        if (fund) {
          batch.update(doc(db, 'clubs', club.id, 'funds', fund.id), {
            balance: increment(-req.amount),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'clubs', club.id, 'expenseRequests', req.id), {
        status: nextStatus,
        reviewedBy: uid,
        reviewedByName: userName,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showNotice('success', 'খরচের আবেদন হালনাগাদ হয়েছে।');
    } catch {
      showNotice('error', 'আবেদন আপডেট করা যায়নি।');
    }
  };

  // Plain members see own dues + proof submission cleanly
  if (!canViewClubFinance) {
    return (
      <div className="space-y-4">
        <section className="glass-surface rounded-[24px] p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <Wallet className="h-5 w-5 text-[#059669]" />
            <span>আমার মাসিক চাঁদা</span>
          </h2>
          <p className="text-xs text-[#47635A]">
            নির্ধারিত মাসিক চাঁদা: <strong className="text-[#065F46]">৳{toBanglaDigits(club.chandaAmount || 0)}</strong>
          </p>
          {club.mobile && (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-[#065F46]">
              ক্লাবের মোবাইল নম্বর: <strong>{club.mobile}</strong> — bKash / Nagad পাঠিয়ে নিচে প্রমাণ জমা দিন।
            </p>
          )}
        </section>

        {!isReadOnly && (
          <form onSubmit={handleSubmitProof} className="glass-surface space-y-3 rounded-[24px] p-5">
            <h3 className="text-sm font-bold text-[#10231C]">bKash / Nagad পেমেন্ট প্রমাণ জমা দিন</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                type="month"
                value={proofMonth}
                onChange={(e) => setProofMonth(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="number"
                value={proofAmount}
                onChange={(e) => setProofAmount(e.target.value)}
                placeholder="টাকার পরিমাণ *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <select
                value={proofMethod}
                onChange={(e) => setProofMethod(e.target.value as DuesProofMethod)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
                <option value="Bank">Bank</option>
              </select>
              <input
                type="text"
                value={proofTrxId}
                onChange={(e) => setProofTrxId(e.target.value)}
                placeholder="Transaction ID (TrxID) *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-4 text-xs font-bold text-[#065F46]">
                <Upload className="h-4 w-4" />
                <span>{proofScreenshot ? 'স্ক্রিনশট যুক্ত ✓' : 'স্ক্রিনশট (ঐচ্ছিক)'}</span>
                <input type="file" accept="image/*" onChange={handleProofFile} className="hidden" />
              </label>
              <button
                type="submit"
                disabled={proofBusy}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>{proofBusy ? 'জমা হচ্ছে…' : 'প্রমাণ জমা দিন'}</span>
              </button>
            </div>
          </form>
        )}

        <section className="glass-surface rounded-[24px] p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#10231C]">আমার জমা দেওয়া পেমেন্ট ({toBanglaDigits(proofs.length)})</h3>
          {proofs.length === 0 ? (
            <p className="text-xs text-[#47635A]">এখনো কোনো পেমেন্ট প্রমাণ জমা হয়নি।</p>
          ) : (
            proofs.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#10231C]/10 bg-white px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-bold text-[#10231C]">
                    {p.month} · ৳{toBanglaDigits(p.amount)} ({p.method})
                  </p>
                  <p className="text-[#47635A]">TrxID: {p.trxId}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    p.status === 'approved'
                      ? 'bg-emerald-100 text-[#065F46]'
                      : p.status === 'rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {p.status === 'approved' ? 'অনুমোদিত' : p.status === 'rejected' ? 'বাতিল' : 'যাচাই চলছে'}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    );
  }

  const pendingProofsCount = proofs.filter((p) => p.status === 'pending').length;
  const pendingReqCount = expenseRequests.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'overview', label: 'সারাংশ ও তহবিল' },
            { id: 'dues', label: 'মাসিক চাঁদা ও বকেয়া' },
            {
              id: 'verify',
              label: `পেমেন্ট যাচাই${pendingProofsCount > 0 ? ` (${toBanglaDigits(pendingProofsCount)})` : ''}`,
            },
            { id: 'entries', label: 'আয়-ব্যয় ও রসিদ' },
            {
              id: 'approvals',
              label: `খরচের আবেদন${pendingReqCount > 0 ? ` (${toBanglaDigits(pendingReqCount)})` : ''}`,
            },
          ] as Array<{ id: FinanceSubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-bold transition ${
              subTab === t.id
                ? 'border-[#059669] bg-[#059669] text-white'
                : 'border-[#065F46]/15 bg-white text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="list-card rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#47635A]">মোট আয়</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                ৳{toBanglaDigits(totalIncome)}
              </p>
            </div>
            <div className="list-card rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#47635A]">মোট ব্যয়</p>
              <p className="mt-1 text-2xl font-extrabold text-rose-700">
                ৳{toBanglaDigits(totalExpense)}
              </p>
            </div>
            <div className="list-card rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#47635A]">নিট তহবিল</p>
              <p className="mt-1 text-2xl font-extrabold text-[#065F46]">
                ৳{toBanglaDigits(totalBalance)}
              </p>
            </div>
          </div>

          <section className="glass-surface space-y-3 rounded-[24px] p-5">
            <h3 className="text-base font-bold text-[#10231C]">ক্লাব তহবিলসমূহ</h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {funds.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-white px-4 py-3"
                >
                  <span className="text-sm font-bold text-[#10231C]">{f.name}</span>
                  <span className="text-sm font-extrabold text-[#065F46]">
                    ৳{toBanglaDigits(f.balance || 0)}
                  </span>
                </div>
              ))}
            </div>
            {canManageFinance && !isReadOnly && (
              <form onSubmit={handleCreateFund} className="flex flex-wrap gap-2 pt-2">
                <input
                  type="text"
                  value={fundName}
                  onChange={(e) => setFundName(e.target.value)}
                  placeholder="নতুন তহবিলের নাম (যেমন: ক্রীড়া তহবিল)"
                  className="min-h-[42px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={fundBusy || !fundName.trim()}
                  className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>নতুন তহবিল</span>
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {subTab === 'dues' && (
        <section className="glass-surface space-y-3 rounded-[24px] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#10231C]">মাসিক চাঁদা আদায় ও বকেয়া</h3>
              <p className="text-xs text-[#47635A]">
                নির্ধারিত হার: ৳{toBanglaDigits(club.chandaAmount || 0)} / মাস
              </p>
            </div>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold"
            />
          </div>
          <div className="space-y-2">
            {activeMembers.map((m) => {
              const paid = paidMemberSet.has(m.id);
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10231C]/10 bg-white px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#10231C]">{m.name}</p>
                    <p className="text-[#47635A]">{m.memberNumber}</p>
                  </div>
                  {paid ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 font-bold text-[#065F46]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> পরিশোধিত
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-bold text-rose-800">
                        বকেয়া ৳{toBanglaDigits(club.chandaAmount || 0)}
                      </span>
                      {canManageFinance && !isReadOnly && (
                        <button
                          type="button"
                          onClick={() => void handleQuickCollectChanda(m)}
                          className="rounded-xl bg-[#059669] px-3 py-1.5 font-bold text-white"
                        >
                          আদায় করুন
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {subTab === 'verify' && (
        <section className="glass-surface space-y-3 rounded-[24px] p-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <CreditCard className="h-5 w-5 text-[#059669]" />
            <span>bKash / Nagad পেমেন্ট প্রমাণ যাচাই</span>
          </h3>
          {proofs.length === 0 ? (
            <p className="text-xs text-[#47635A]">কোনো পেমেন্ট প্রমাণ জমা হয়নি।</p>
          ) : (
            proofs.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white p-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-[#10231C]">
                    {p.memberName} · ৳{toBanglaDigits(p.amount)} ({p.month})
                  </p>
                  <p className="text-[#47635A]">
                    {p.method} · TrxID: <strong>{p.trxId}</strong>
                  </p>
                  {p.screenshotDataUrl && (
                    <img src={p.screenshotDataUrl} alt="পেমেন্ট প্রমাণ" className="mt-2 h-24 rounded-lg border" />
                  )}
                </div>
                {p.status === 'pending' && canManageFinance && !isReadOnly ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleApproveProof(p)}
                      className="rounded-xl bg-[#059669] px-3 py-2 font-bold text-white"
                    >
                      অনুমোদন ও যোগ
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updateDoc(doc(db, 'duesPaymentProofs', p.id), {
                          status: 'rejected',
                          rejectReason: 'তথ্য মেলেনি',
                          reviewedBy: uid,
                          reviewedByName: userName,
                          updatedAt: serverTimestamp(),
                        })
                      }
                      className="rounded-xl bg-rose-50 px-3 py-2 font-bold text-rose-700"
                    >
                      বাতিল
                    </button>
                  </div>
                ) : (
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-bold ${
                      p.status === 'approved'
                        ? 'bg-emerald-100 text-[#065F46]'
                        : p.status === 'rejected'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {p.status === 'approved' ? 'অনুমোদিত' : p.status === 'rejected' ? 'বাতিল' : 'অপেক্ষমাণ'}
                  </span>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {subTab === 'entries' && (
        <div className="space-y-4">
          {canManageFinance && !isReadOnly && (
            <form onSubmit={handleAddEntry} className="glass-surface space-y-3 rounded-[24px] p-5">
              <h3 className="text-base font-bold text-[#10231C]">নতুন আয় / ব্যয় এন্ট্রি</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <select
                  value={entryType}
                  onChange={(e) => {
                    const v = e.target.value as 'income' | 'expense';
                    setEntryType(v);
                    setEntryCategory(v === 'income' ? 'মাসিক চাঁদা' : 'অনুষ্ঠান খরচ');
                  }}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                >
                  <option value="income">আয় (+)</option>
                  <option value="expense">ব্যয় (-)</option>
                </select>
                <select
                  value={entryFundId}
                  onChange={(e) => setEntryFundId(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                >
                  {funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(e.target.value)}
                  placeholder="টাকা *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="text"
                  value={entryCategory}
                  onChange={(e) => setEntryCategory(e.target.value)}
                  placeholder="খাত"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="text"
                  value={entryNote}
                  onChange={(e) => setEntryNote(e.target.value)}
                  placeholder="বিবরণ / নোট"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={entryBusy}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{entryBusy ? 'সংরক্ষণ হচ্ছে…' : 'হিসাব সংরক্ষণ করুন'}</span>
              </button>
            </form>
          )}

          <section className="glass-surface space-y-2 rounded-[24px] p-5">
            <h3 className="text-base font-bold text-[#10231C]">লেনদেন ও রসিদ ({toBanglaDigits(entries.length)})</h3>
            {entries.length === 0 ? (
              <p className="text-xs text-[#47635A]">কোনো লেনদেন রেকর্ড নেই।</p>
            ) : (
              entries.map((en) => (
                <div
                  key={en.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10231C]/10 bg-white px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#10231C]">
                      {en.category} {en.note ? `· ${en.note}` : ''}
                    </p>
                    <p className="text-[#47635A]">
                      {en.date} · {en.fundName || 'সাধারণ তহবিল'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-extrabold ${
                        en.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {en.type === 'income' ? '+' : '-'}৳{toBanglaDigits(en.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setReceipt({
                          receiptNumber: en.id.slice(0, 10).toUpperCase(),
                          title: en.category,
                          amount: en.amount,
                          date: en.date,
                          fundName: en.fundName,
                          note: en.note,
                          collectedBy: en.createdByName,
                          clubNameBn: club.nameBn,
                          clubNameEn: club.nameEn,
                        })
                      }
                      className="rounded-lg border border-[#065F46]/15 px-2.5 py-1 text-[11px] font-bold text-[#065F46]"
                    >
                      <Printer className="inline h-3 w-3 mr-1" />
                      রসিদ
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {subTab === 'approvals' && (
        <div className="space-y-4">
          {canRequestExpense && !isReadOnly && (
            <form onSubmit={handleSubmitExpenseRequest} className="glass-surface space-y-3 rounded-[24px] p-5">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                <ClipboardCheck className="h-5 w-5 text-[#059669]" />
                <span>নতুন খরচের আবেদন করুন</span>
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="খরচের শিরোনাম *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="number"
                  value={reqAmount}
                  onChange={(e) => setReqAmount(e.target.value)}
                  placeholder="টাকা *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="text"
                  value={reqCategory}
                  onChange={(e) => setReqCategory(e.target.value)}
                  placeholder="খরচের খাত"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
              </div>
              <input
                type="text"
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                placeholder="বিস্তারিত কারণ"
                className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <button
                type="submit"
                disabled={reqBusy || !reqTitle.trim()}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{reqBusy ? 'জমা হচ্ছে…' : 'অনুমোদনের জন্য পাঠান'}</span>
              </button>
            </form>
          )}

          <section className="space-y-2.5">
            {expenseRequests.length === 0 ? (
              <div className="glass-surface rounded-[24px] p-8 text-center">
                <p className="text-sm font-bold text-[#10231C]">কোনো খরচের আবেদন নেই</p>
              </div>
            ) : (
              expenseRequests.map((req) => (
                <article
                  key={req.id}
                  className="list-card flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-4 text-xs"
                >
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">
                      {req.title} · ৳{toBanglaDigits(req.amount)}
                    </p>
                    <p className="text-[#47635A]">
                      আবেদনকারী: {req.requestedByName} · {req.date} {req.reason ? `· ${req.reason}` : ''}
                    </p>
                  </div>
                  {isPresident && !isReadOnly && req.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleExpenseDecision(req, 'paid')}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#059669] px-3 py-2 font-bold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> অনুমোদন ও পরিশোধ
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExpenseDecision(req, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 font-bold text-rose-700"
                      >
                        <XCircle className="h-3.5 w-3.5" /> বাতিল
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`rounded-full px-3 py-1 font-bold ${
                        req.status === 'paid' || req.status === 'approved'
                          ? 'bg-emerald-100 text-[#065F46]'
                          : req.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {req.status === 'paid'
                        ? 'পরিশোধিত'
                        : req.status === 'approved'
                          ? 'অনুমোদিত'
                          : req.status === 'rejected'
                            ? 'বাতিল'
                            : 'অপেক্ষমাণ'}
                    </span>
                  )}
                </article>
              ))
            )}
          </section>
        </div>
      )}

      <PrintableReceiptSheet receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
