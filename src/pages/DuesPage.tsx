import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardCopy,
  CreditCard,
  History,
  MessageCircle,
  MessageSquareText,
  Printer,
  ShieldCheck,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { MemberAvatar } from '../components/MemberAvatar';
import { PrintableReceiptSheet, type ReceiptData } from '../components/PrintableReceiptSheet';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { usePlatform } from '../context/PlatformContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useSms } from '../context/SmsContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { db } from '../lib/firebase';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMoney, formatMonthLabel } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { buildDuesReminderText, buildWhatsAppShareUrl } from '../lib/share';
import { MemberStatus, OFFICIAL_CLUB_NAME_BN } from '../types/club';
import { FINANCE_LIMITS, MoneyEntryStatus, MoneyEntryType } from '../types/finance';
import type { DuesPaymentProof, DuesProofMethod, DuesReminderLog } from '../types/features2';
import {
  DEFAULT_SMS_TEMPLATES,
  SmsRecipientGroup,
  SmsTemplateKey,
} from '../types/sms';

interface DuesPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function DuesPage({ onToast }: DuesPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { firebaseUser, profile, clubProfile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { activeClubId, platformSettings } = usePlatform();
  const sellModeEnabled = Boolean(platformSettings.sellModeEnabled);
  const { members, photoMap } = useMembers();
  const {
    chandaLedgers,
    totalDueAmount,
    chandaSettings,
    canManageFinance,
    isPresident,
    waiveChandaDue,
  } = useFinance();
  const { canSendDirect, templates, applyQuickSend } = useSms();

  const [tab, setTab] = useState<'list' | 'verify' | 'history'>('list');
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  // Payment proof submission & verification queue
  const [proofs, setProofs] = useState<DuesPaymentProof[]>([]);
  const [reminders, setReminders] = useState<DuesReminderLog[]>([]);
  const [proofSheetOpen, setProofSheetOpen] = useState(false);
  const [proofMemberId, setProofMemberId] = useState('');
  const [proofMemberName, setProofMemberName] = useState('');
  const [proofMonth, setProofMonth] = useState('');
  const [proofAmount, setProofAmount] = useState('');
  const [proofMethod, setProofMethod] = useState<DuesProofMethod>('bKash');
  const [proofTrxId, setProofTrxId] = useState('');
  const [proofScreenshot, setProofScreenshot] = useState('');
  const [proofBusy, setProofBusy] = useState(false);
  const [viewProofImg, setViewProofImg] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<DuesPaymentProof | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const proofFileRef = useRef<HTMLInputElement | null>(null);

  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const bkashNumber = clubProfile?.bkashNumber || '';

  useEffect(() => {
    if (isDemo && demoRichData) {
      setProofs([...demoRichData.duesProofs]);
      setReminders(canManageFinance ? [...demoRichData.duesReminders] : []);
      return;
    }
    if (!activeClubId || !firebaseUser) return;
    const proofQ = canManageFinance
      ? query(collection(db, 'duesPaymentProofs'), where('clubId', '==', activeClubId), limit(150))
      : query(
          collection(db, 'duesPaymentProofs'),
          where('clubId', '==', activeClubId),
          where('submittedBy', '==', firebaseUser.uid),
          limit(60),
        );
    const unsubProofs = onSnapshot(
      proofQ,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DuesPaymentProof);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setProofs(list);
      },
      () => setProofs([]),
    );

    let unsubRem = () => {};
    if (canManageFinance) {
      unsubRem = onSnapshot(
        query(collection(db, 'duesReminders'), where('clubId', '==', activeClubId), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as DuesReminderLog);
          list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setReminders(list);
        },
        () => setReminders([]),
      );
    }

    return () => {
      unsubProofs();
      unsubRem();
    };
  }, [activeClubId, firebaseUser, canManageFinance, isDemo, demoRichData]);

  const pendingProofCount = proofs.filter((p) => p.status === 'pending').length;

  const logReminder = async (
    channel: 'whatsapp' | 'sms',
    targetMemberId: string,
    targetName: string,
    recipientCount: number,
    summary: string,
  ) => {
    if (isDemo || !activeClubId || !firebaseUser || !canManageFinance) return;
    try {
      const ref = doc(collection(db, 'duesReminders'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClubId,
        channel,
        targetMemberId,
        targetName: targetName.slice(0, 120),
        recipientCount: Math.max(1, recipientCount),
        summary: summary.slice(0, 300),
        sentBy: firebaseUser.uid,
        sentByName: (profile?.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
      });
    } catch {
      // non-blocking log
    }
  };

  const chandaTemplateBody =
    templates.find((t) => t.key === SmsTemplateKey.CHANDA_REMINDER)?.body ||
    DEFAULT_SMS_TEMPLATES.find((t) => t.key === SmsTemplateKey.CHANDA_REMINDER)?.body ||
    '';

  const openDueSmsAll = () => {
    void logReminder(
      'sms',
      '',
      'সব বকেয়া সদস্য',
      dueRows.length,
      `${toBanglaDigits(dueRows.length)} জন বকেয়া সদস্যকে SMS রিমাইন্ডার খোলা হয়েছে`,
    );
    applyQuickSend({
      group: SmsRecipientGroup.DUE_MEMBERS,
      templateKey: SmsTemplateKey.CHANDA_REMINDER,
      message: chandaTemplateBody,
      contextLabel: `বকেয়া চাঁদা রিমাইন্ডার (${toBanglaDigits(dueRows.length)} জন)`,
    });
    navigate('/sms');
  };

  const openDueSmsMember = (memberId: string, memberName: string) => {
    void logReminder(
      'sms',
      memberId,
      memberName,
      1,
      `${memberName}-কে SMS রিমাইন্ডার পাঠানো হয়েছে`,
    );
    applyQuickSend({
      group: SmsRecipientGroup.SELECTED_MEMBERS,
      templateKey: SmsTemplateKey.CHANDA_REMINDER,
      selectedMemberIds: [memberId],
      message: chandaTemplateBody,
      contextLabel: `বকেয়া রিমাইন্ডার: ${memberName}`,
    });
    navigate('/sms');
  };

  // Handle PayVerify return or cancel query params
  useEffect(() => {
    const mode = searchParams.get('dues');
    const sessionId = searchParams.get('session');
    if (!mode || !sessionId || !firebaseUser) return;

    const cleanParams = () => {
      const next = new URLSearchParams(searchParams);
      next.delete('dues');
      next.delete('session');
      setSearchParams(next, { replace: true });
    };

    if (mode === 'cancel') {
      void (async () => {
        try {
          const token = await firebaseUser.getIdToken();
          await fetch('/api/dues/cancel', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ sessionId }),
          });
        } catch {
          // ignore
        }
        onToast('error', 'অনলাইন পেমেন্ট বাতিল করা হয়েছে। চাইলে আবার নতুন সেশনে চেষ্টা করতে পারবেন।');
        cleanParams();
      })();
      return;
    }

    if (mode === 'return') {
      void (async () => {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch(`/api/dues/session/${encodeURIComponent(sessionId)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error('session lookup failed');
          const data = (await res.json()) as {
            session?: {
              sessionId: string;
              memberId: string;
              memberName: string;
              month: string;
              amount: number;
              fundId: string;
              status: 'pending' | 'confirmed' | 'cancelled';
            };
          };
          const sess = data.session;
          if (!sess || sess.status !== 'confirmed') {
            onToast('error', 'পেমেন্ট এখনো নিশ্চিত হয়নি। কিছুক্ষণ পর রিফ্রেশ করুন।');
            cleanParams();
            return;
          }

          const deterministicId = `dues_pv_${sess.sessionId}`;
          const todayIso = new Date().toISOString().slice(0, 10);
          if (canManageFinance) {
            const entryRef = doc(db, 'moneyEntries', deterministicId);
            const existing = await getDoc(entryRef);
            if (!existing.exists()) {
              await setDoc(entryRef, {
                type: MoneyEntryType.CHANDA,
                status: MoneyEntryStatus.ACTIVE,
                amount: sess.amount,
                date: todayIso,
                fundId: sess.fundId || 'main',
                toFundId: '',
                category: 'মাসিক চাঁদা',
                memberId: sess.memberId,
                personName: sess.memberName,
                chandaMonth: sess.month,
                paymentMethod: 'bKash',
                note: `PayVerify অনলাইন পেমেন্ট (${sess.sessionId})`,
                hasReceipt: false,
                donorAnonymous: false,
                createdBy: firebaseUser.uid,
                createdByName: profile?.name || sess.memberName,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            const payRef = doc(db, 'onlineDuesPayments', sess.sessionId);
            const existingPay = await getDoc(payRef);
            if (!existingPay.exists()) {
              await setDoc(payRef, {
                sessionId: sess.sessionId,
                payerUid: firebaseUser.uid,
                memberId: sess.memberId,
                memberName: sess.memberName,
                month: sess.month,
                amount: sess.amount,
                fundId: sess.fundId || 'main',
                date: todayIso,
                status: 'webhook_confirmed',
                postedEntryId: '',
                createdAt: serverTimestamp(),
              });
            }
          }

          setReceiptData({
            receiptNumber: deterministicId.slice(0, 18).toUpperCase(),
            title: `মাসিক চাঁদা (${formatMonthLabel(sess.month)})`,
            memberName: sess.memberName,
            amount: sess.amount,
            date: todayIso,
            paymentMethod: 'bKash',
            category: 'অনলাইন চাঁদা (PayVerify)',
            clubNameBn,
            clubNameEn: clubProfile?.nameEn,
          });
          onToast('success', 'অনলাইন চাঁদা নিশ্চিত হয়েছে এবং রসিদ তৈরি হয়েছে!');
        } catch {
          onToast('error', 'পেমেন্ট নিশ্চিতকরণ যাচাই করা যায়নি।');
        } finally {
          cleanParams();
        }
      })();
    }
  }, [searchParams, setSearchParams, firebaseUser, profile, clubProfile, clubNameBn, canManageFinance, onToast]);

  const startOnlineDuesPayment = async (memberId: string, memberName: string, month: string, amount: number) => {
    if (!sellModeEnabled || !firebaseUser || onlineBusy) return;
    setOnlineBusy(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/dues/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          memberId,
          memberName,
          month,
          amount,
          fundId: chandaSettings?.fundId || 'main',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        checkoutUrl?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast('error', data.error || 'অনলাইন পেমেন্ট শুরু করা যায়নি।');
        return;
      }
      if (!data.configured || !data.checkoutUrl) {
        onToast('error', data.message || 'PayVerify গেটওয়ে এখনো কনফিগার করা হয়নি।');
        return;
      }
      window.location.assign(data.checkoutUrl);
    } catch {
      onToast('error', 'সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setOnlineBusy(false);
    }
  };

  const openProofModal = (memberId: string, memberName: string, month: string, amount: number) => {
    setProofMemberId(memberId);
    setProofMemberName(memberName);
    setProofMonth(month);
    setProofAmount(String(amount));
    setProofMethod('bKash');
    setProofTrxId('');
    setProofScreenshot('');
    setProofSheetOpen(true);
  };

  const handleProofFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file, 220000, 900);
      setProofScreenshot(url);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ছবি প্রক্রিয়া করা যায়নি।');
    }
  };

  const handleSubmitProof = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!activeClubId || !firebaseUser) return;
    const amt = Number(proofAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onToast('error', 'সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    if (!proofTrxId.trim()) {
      onToast('error', 'Transaction ID (TrxID) লিখুন।');
      return;
    }
    setProofBusy(true);
    try {
      const ref = doc(collection(db, 'duesPaymentProofs'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClubId,
        memberId: proofMemberId,
        memberName: (proofMemberName || profile?.name || 'সদস্য').slice(0, 120),
        month: proofMonth || new Date().toISOString().slice(0, 7),
        amount: amt,
        method: proofMethod,
        trxId: proofTrxId.trim().slice(0, 60),
        screenshotDataUrl: proofScreenshot,
        status: 'pending',
        rejectReason: '',
        linkedEntryId: '',
        submittedBy: firebaseUser.uid,
        reviewedBy: '',
        reviewedByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProofSheetOpen(false);
      setTab('verify');
      onToast('success', 'পেমেন্ট প্রমাণ জমা হয়েছে — কমিটি যাচাই করে অনুমোদন করবে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setProofBusy(false);
    }
  };

  const handleApproveProof = async (proof: DuesPaymentProof) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!canManageFinance || !firebaseUser || actionBusyId) return;
    setActionBusyId(proof.id);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const entryRef = doc(collection(db, 'moneyEntries'));
      const proofRef = doc(db, 'duesPaymentProofs', proof.id);
      const batch = writeBatch(db);
      batch.set(entryRef, {
        id: entryRef.id,
        type: MoneyEntryType.CHANDA,
        status: MoneyEntryStatus.ACTIVE,
        amount: proof.amount,
        date: todayIso,
        fundId: chandaSettings?.fundId || 'main',
        toFundId: '',
        category: 'মাসিক চাঁদা',
        personName: proof.memberName,
        memberId: proof.memberId,
        chandaMonth: proof.month,
        paymentMethod: proof.method,
        note: `${proof.method} যাচাইকৃত (TrxID: ${proof.trxId})`,
        hasReceipt: false,
        voidReason: '',
        voidedBy: '',
        donorAnonymous: false,
        createdBy: firebaseUser.uid,
        createdByName: profile?.name || 'কমিটি',
        updatedBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(proofRef, {
        status: 'approved',
        linkedEntryId: entryRef.id,
        reviewedBy: firebaseUser.uid,
        reviewedByName: (profile?.name || 'কমিটি').slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      onToast('success', 'পেমেন্ট অনুমোদিত হয়েছে এবং স্বয়ংক্রিয়ভাবে তহবিলে চাঁদা এন্ট্রি যোগ হয়েছে!');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectProof = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!rejectTarget || !rejectReason.trim() || !firebaseUser) return;
    setActionBusyId(rejectTarget.id);
    try {
      await updateDoc(doc(db, 'duesPaymentProofs', rejectTarget.id), {
        status: 'rejected',
        rejectReason: rejectReason.trim().slice(0, 300),
        reviewedBy: firebaseUser.uid,
        reviewedByName: (profile?.name || 'কমিটি').slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      setRejectTarget(null);
      setRejectReason('');
      onToast('success', 'পেমেন্ট প্রমাণ বাতিল করা হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setActionBusyId(null);
    }
  };

  const [collectTarget, setCollectTarget] = useState<{
    memberId: string;
    month: string;
    amount: number;
  } | null>(null);

  const [waiveTarget, setWaiveTarget] = useState<{
    memberId: string;
    memberName: string;
    month: string;
    amount: number;
  } | null>(null);
  const [waiveReason, setWaiveReason] = useState('');
  const [waiveBusy, setWaiveBusy] = useState(false);
  const [dueFilter, setDueFilter] = useState<'all' | 'multi' | 'partial'>('all');

  const dueRows = useMemo(() => {
    return members
      .map((m) => chandaLedgers[m.id])
      .filter((l): l is NonNullable<typeof l> => Boolean(l && l.totalDue > 0))
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [members, chandaLedgers]);

  const filteredDueRows = useMemo(() => {
    if (dueFilter === 'multi') return dueRows.filter((r) => r.dueMonths.length > 1);
    if (dueFilter === 'partial') {
      return dueRows.filter((r) =>
        r.dueMonths.some((d) => (r.months[d.month]?.applied ?? 0) > 0),
      );
    }
    return dueRows;
  }, [dueRows, dueFilter]);

  const handleConfirmWaive = async () => {
    if (!waiveTarget || !waiveReason.trim()) return;
    setWaiveBusy(true);
    try {
      await waiveChandaDue(
        waiveTarget.memberId,
        waiveTarget.month,
        waiveTarget.amount,
        waiveReason,
      );
      setWaiveTarget(null);
      setWaiveReason('');
      onToast('success', 'বকেয়া চাঁদা বাতিল করা হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setWaiveBusy(false);
    }
  };

  const copyPayNumber = async () => {
    if (!bkashNumber) return;
    try {
      await navigator.clipboard.writeText(bkashNumber);
      onToast('success', 'bKash/Nagad নম্বর কপি করা হয়েছে।');
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/finance/chanda"
          className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3.5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>চাঁদা</span>
        </Link>

        {bkashNumber && (
          <button
            type="button"
            onClick={() => void copyPayNumber()}
            className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46]"
          >
            <ClipboardCopy className="h-3.5 w-3.5" />
            <span>bKash/Nagad: {toBanglaDigits(bkashNumber)}</span>
          </button>
        )}
      </div>

      {/* Total Due Summary */}
      <section className="glass-surface flex flex-col gap-3 rounded-[22px] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${totalDueAmount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-[#ECFDF5] text-[#065F46]'}`}>
            <AlertCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#47635A]">বকেয়া রিমাইন্ডার সেন্টার · মোট বকেয়া</p>
            <h1 className={`text-2xl font-bold tabular-nums sm:text-3xl ${totalDueAmount > 0 ? 'text-amber-800' : 'text-[#065F46]'}`}>
              {formatMoney(totalDueAmount)}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canSendDirect && dueRows.length > 0 && (
            <button
              type="button"
              onClick={openDueSmsAll}
              className="tap-scale flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
            >
              <MessageSquareText className="h-4 w-4" />
              <span>সবাইকে SMS রিমাইন্ডার</span>
            </button>
          )}
        </div>
      </section>

      {/* Center Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100/90 p-1">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`min-h-[42px] rounded-xl text-xs font-bold transition sm:text-sm ${
            tab === 'list' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
          }`}
        >
          বকেয়া ({toBanglaDigits(dueRows.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('verify')}
          className={`min-h-[42px] rounded-xl text-xs font-bold transition sm:text-sm ${
            tab === 'verify' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
          }`}
        >
          যাচাই কিউ ({toBanglaDigits(pendingProofCount)})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`min-h-[42px] rounded-xl text-xs font-bold transition sm:text-sm ${
            tab === 'history' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
          }`}
        >
          ইতিহাস ({toBanglaDigits(reminders.length)})
        </button>
      </div>

      {/* TAB 1: Defaulter List */}
      {tab === 'list' && (
        <>
          {dueRows.length > 0 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { key: 'all', label: `সব বকেয়া (${toBanglaDigits(dueRows.length)})` },
                  { key: 'multi', label: 'একাধিক মাস বাকি' },
                  { key: 'partial', label: 'আংশিক পরিশোধিত' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDueFilter(opt.key)}
                  className={`tap-scale min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-bold transition-colors sm:text-sm ${
                    dueFilter === opt.key
                      ? 'bg-[#059669] text-white shadow-sm'
                      : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <section className="space-y-3">
            {filteredDueRows.length === 0 ? (
              <div className="space-y-3">
                <div className="list-card rounded-[22px] p-6 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                  <p className="mt-2 text-base font-bold text-[#10231C]">কোনো বকেয়া চাঁদা নেই</p>
                  <p className="mt-1 text-sm text-[#47635A]">
                    {dueFilter !== 'all'
                      ? 'এই ফিল্টারে কোনো সদস্য পাওয়া যায়নি।'
                      : 'সব সদস্যের বকেয়া পরিশোধিত আছে অথবা মাসিক চাঁদা এখনো নির্ধারণ করা হয়নি।'}
                  </p>
                  {dueFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setDueFilter('all')}
                      className="tap-scale mt-3 inline-flex min-h-[40px] items-center rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-bold text-[#065F46]"
                    >
                      সব বকেয়া দেখুন
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="list-card flex flex-col justify-between gap-3 rounded-[20px] p-4">
                    <div>
                      <p className="text-sm font-bold text-[#10231C]">
                        {canManageFinance ? 'মাসিক চাঁদার হার ও হিসাব' : 'আমার চাঁদা ও রসিদ'}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                        {canManageFinance
                          ? 'মাসিক চাঁদার পরিমাণ নির্ধারণ, বকেয়া হিসাব ও সদস্যভিত্তিক আদায় এখান থেকেই পরিচালনা করুন।'
                          : 'আপনার পরিশোধিত চাঁদার তালিকা ও ডিজিটাল রসিদ যেকোনো সময় দেখতে পারেন।'}
                      </p>
                    </div>
                    <Link
                      to={canManageFinance ? '/finance/chanda' : '/finance'}
                      className="tap-scale inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                    >
                      {canManageFinance ? 'চাঁদা সেটিংস ও আদায় →' : 'আমার হিসাব দেখুন →'}
                    </Link>
                  </div>

                  <div className="list-card flex flex-col justify-between gap-3 rounded-[20px] p-4">
                    <div>
                      <p className="text-sm font-bold text-[#10231C]">bKash / Nagad পেমেন্ট যাচাই</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                        {bkashNumber
                          ? `সদস্যরা ${toBanglaDigits(bkashNumber)} নম্বরে চাঁদা পাঠিয়ে TrxID ও স্ক্রিনশট জমা দিতে পারবেন।`
                          : 'ক্লাবের bKash/Nagad নম্বর সেট করলে সদস্যরা সহজে বকেয়া পাঠাতে পারবেন।'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('verify')}
                        className="tap-scale inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#065F46]"
                      >
                        যাচাই কিউ দেখুন
                      </button>
                      {canManageFinance && !bkashNumber && (
                        <Link
                          to="/settings"
                          className="tap-scale inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                        >
                          নম্বর সেট করুন
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              filteredDueRows.map((row) => {
                const { member } = row;
                const oldest = row.oldestDueMonth;
                const firstDueItem = row.dueMonths[0];
                const isSelf =
                  Boolean(member.email && profile?.email && member.email.toLowerCase() === profile.email.toLowerCase());

                return (
                  <article key={member.id} className="list-card rounded-[22px] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <MemberAvatar
                          photoUrl={member.hasPhoto ? photoMap[member.id] : null}
                          name={member.name}
                          size="md"
                          tintClass="bg-[#F3F6F5] text-[#47635A]"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-base font-bold text-[#10231C]">
                              {member.name}
                            </p>
                            {member.status === MemberStatus.INACTIVE && (
                              <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                নিষ্ক্রিয়
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-[#47635A]">
                            {toBanglaDigits(member.memberNumber)}
                            {oldest ? ` · পুরোনো বাকি: ${formatMonthLabel(oldest)}` : ''}
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 text-lg font-bold tabular-nums text-rose-700">
                        {formatMoney(row.totalDue)}
                      </p>
                    </div>

                    {firstDueItem && (
                      <div className="flex flex-wrap gap-2">
                        {canManageFinance && (
                          <button
                            type="button"
                            onClick={() =>
                              setCollectTarget({
                                memberId: member.id,
                                month: firstDueItem.month,
                                amount: firstDueItem.due,
                              })
                            }
                            className="tap-scale flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white sm:text-sm"
                          >
                            <Wallet className="h-4 w-4" />
                            <span>আদায়</span>
                          </button>
                        )}
                        {isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openProofModal(member.id, member.name, firstDueItem.month, firstDueItem.due)
                              }
                              className="tap-scale flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white sm:text-sm"
                            >
                              <Upload className="h-4 w-4" />
                              <span>bKash/Nagad প্রমাণ</span>
                            </button>
                            {sellModeEnabled && (
                              <button
                                type="button"
                                disabled={onlineBusy}
                                onClick={() =>
                                  void startOnlineDuesPayment(
                                    member.id,
                                    member.name,
                                    firstDueItem.month,
                                    firstDueItem.due,
                                  )
                                }
                                className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-[#065F46] disabled:opacity-60"
                              >
                                <CreditCard className="h-4 w-4" />
                                <span>অনলাইন</span>
                              </button>
                            )}
                          </>
                        )}
                        {canSendDirect && (
                          <button
                            type="button"
                            onClick={() => openDueSmsMember(member.id, member.name)}
                            className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                          >
                            <MessageSquareText className="h-4 w-4" />
                            <span>SMS</span>
                          </button>
                        )}
                        {canManageFinance && member.mobile && (
                          <a
                            href={buildWhatsAppShareUrl(
                              `${buildDuesReminderText({
                                clubName: clubNameBn,
                                memberName: member.name,
                                dueAmount: row.totalDue,
                                unpaidMonthsCount: row.dueMonths.length,
                              })}${bkashNumber ? `\nbKash/Nagad: ${bkashNumber}` : ''}`,
                              member.mobile,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() =>
                              void logReminder(
                                'whatsapp',
                                member.id,
                                member.name,
                                1,
                                `${member.name}-কে WhatsApp তাগাদা (${formatMoney(row.totalDue)})`,
                              )
                            }
                            className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-[#065F46]"
                          >
                            <MessageCircle className="h-4 w-4" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setReceiptData({
                              receiptNumber: `DUE-${member.memberNumber}`,
                              title: `বকেয়া চাঁদার হিসাব (${toBanglaDigits(row.dueMonths.length)} মাস)`,
                              memberName: member.name,
                              memberNumber: member.memberNumber,
                              amount: row.totalDue,
                              date: new Date().toISOString().slice(0, 10),
                              category: 'বকেয়া বিবরণী',
                              clubNameBn,
                              clubNameEn: clubProfile?.nameEn,
                            })
                          }
                          className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C]"
                        >
                          <Printer className="h-4 w-4" />
                          <span>রসিদ</span>
                        </button>
                        {isPresident && (
                          <button
                            type="button"
                            onClick={() => {
                              setWaiveTarget({
                                memberId: member.id,
                                memberName: member.name,
                                month: firstDueItem.month,
                                amount: firstDueItem.due,
                              });
                              setWaiveReason('');
                            }}
                            className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700"
                          >
                            <Ban className="h-4 w-4" />
                            <span>মওকুফ</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        </>
      )}

      {/* TAB 2: bKash/Nagad Proof Verification Queue */}
      {tab === 'verify' && (
        <section className="space-y-3">
          {!canManageFinance && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  openProofModal(
                    members.find((m) => m.email?.toLowerCase() === profile?.email?.toLowerCase())?.id || '',
                    profile?.name || '',
                    new Date().toISOString().slice(0, 7),
                    chandaSettings?.amount || 0,
                  )
                }
                className="tap-scale inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white"
              >
                <Upload className="h-4 w-4" />
                <span>পেমেন্ট প্রমাণ জমা দিন</span>
              </button>
            </div>
          )}

          {proofs.length === 0 ? (
            <div className="space-y-3">
              <div className="list-card rounded-[22px] p-6 text-center">
                <ShieldCheck className="mx-auto h-10 w-10 text-emerald-400" />
                <p className="mt-2 text-base font-bold text-[#10231C]">কোনো পেমেন্ট প্রমাণ জমা নেই</p>
                <p className="mt-1 text-sm text-[#47635A]">
                  সদস্যরা bKash/Nagad/Bank TrxID ও স্ক্রিনশট জমা দিলে এখানে যাচাইয়ের জন্য দেখাবে।
                </p>
              </div>
              <div className="list-card rounded-[20px] p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#065F46]">পেমেন্ট যাচাই কীভাবে কাজ করে?</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs text-[#47635A]">
                  <div className="rounded-xl bg-[#F4F7F6] p-3">
                    <p className="font-bold text-[#10231C]">১. TrxID ও স্ক্রিনশট জমা</p>
                    <p className="mt-0.5">সদস্য নিজের বকেয়া থেকে bKash/Nagad নম্বর দেখে টাকা পাঠিয়ে প্রমাণ জমা দেন।</p>
                  </div>
                  <div className="rounded-xl bg-[#F4F7F6] p-3">
                    <p className="font-bold text-[#10231C]">২. কোষাধ্যক্ষ যাচাই</p>
                    <p className="mt-0.5">মোবাইল মেসেজের TrxID ও টাকার অঙ্ক মিলিয়ে এখানে এক ক্লিকে যাচাই হয়।</p>
                  </div>
                  <div className="rounded-xl bg-[#F4F7F6] p-3">
                    <p className="font-bold text-[#10231C]">৩. স্বয়ংক্রিয় তহবিল এন্ট্রি</p>
                    <p className="mt-0.5">অনুমোদন দিলেই তহবিলের চাঁদা খাতায় জমা হয় ও রসিদ তৈরি হয়।</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            proofs.map((proof) => (
              <article key={proof.id} className="list-card rounded-[22px] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-[#10231C]">{proof.memberName}</p>
                    <p className="text-xs text-[#47635A]">
                      {proof.method} · TrxID: <strong className="text-[#10231C]">{proof.trxId}</strong> · {formatMonthLabel(proof.month)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold tabular-nums text-[#065F46]">
                      {formatMoney(proof.amount)}
                    </p>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        proof.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : proof.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {proof.status === 'approved'
                        ? 'অনুমোদিত'
                        : proof.status === 'rejected'
                          ? 'বাতিল'
                          : 'অপেক্ষমাণ'}
                    </span>
                  </div>
                </div>

                {proof.rejectReason && (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    কারণ: {proof.rejectReason}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {proof.screenshotDataUrl && (
                    <button
                      type="button"
                      onClick={() => setViewProofImg(proof.screenshotDataUrl)}
                      className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C]"
                    >
                      স্ক্রিনশট দেখুন
                    </button>
                  )}
                  {canManageFinance && proof.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={actionBusyId === proof.id}
                        onClick={() => void handleApproveProof(proof)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>অনুমোদন ও তহবিলে যোগ</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === proof.id}
                        onClick={() => {
                          setRejectTarget(proof);
                          setRejectReason('');
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>বাতিল</span>
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 3: Reminder History */}
      {tab === 'history' && (
        <section className="space-y-2.5">
          {!canManageFinance ? (
            <div className="list-card rounded-[22px] p-8 text-center text-sm text-[#47635A]">
              রিমাইন্ডার ইতিহাস শুধু সভাপতি ও কোষাধ্যক্ষ দেখতে পারবেন।
            </div>
          ) : reminders.length === 0 ? (
            <div className="space-y-3">
              <div className="list-card rounded-[22px] p-6 text-center">
                <History className="mx-auto h-10 w-10 text-emerald-400" />
                <p className="mt-2 text-base font-bold text-[#10231C]">এখনো কোনো রিমাইন্ডার পাঠানো হয়নি</p>
                <p className="mt-1 text-sm text-[#47635A]">
                  WhatsApp বা SMS রিমাইন্ডার পাঠালে তারিখ ও বিবরণ এখানে জমা থাকবে।
                </p>
              </div>
              <div className="list-card flex flex-wrap items-center justify-between gap-3 rounded-[20px] p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#10231C]">বকেয়া তাগাদা পাঠান এক ট্যাপে</p>
                  <p className="mt-0.5 text-xs text-[#47635A]">
                    বকেয়া তালিকা থেকে WhatsApp বা SendX SMS পাঠালে প্রতিটি লগ এখানে সংরক্ষিত হবে।
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('list')}
                    className="tap-scale min-h-[40px] rounded-xl bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46]"
                  >
                    বকেয়া তালিকায় যান
                  </button>
                  <Link
                    to="/sms"
                    className="tap-scale inline-flex min-h-[40px] items-center rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C]"
                  >
                    SMS সেন্টার →
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            reminders.map((log) => (
              <div key={log.id} className="list-card flex items-start justify-between gap-3 rounded-[20px] p-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#10231C]">{log.targetName}</p>
                  <p className="mt-0.5 text-xs text-[#47635A]">{log.summary}</p>
                  <p className="mt-1 text-[11px] text-[#5B7068]">
                    প্রেরক: {log.sentByName} · {toBanglaDigits(log.recipientCount)} জন
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
                  {log.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}
                </span>
              </div>
            ))
          )}
        </section>
      )}

      {/* Submit Payment Proof Modal */}
      <BottomSheet
        open={proofSheetOpen}
        onClose={() => !proofBusy && setProofSheetOpen(false)}
        title="bKash / Nagad পেমেন্ট প্রমাণ জমা"
        subtitle={bkashNumber ? `পাঠানোর নম্বর: ${bkashNumber}` : 'কমিটির যাচাইয়ের পর তহবিলে স্বয়ংক্রিয়ভাবে যোগ হবে'}
        footer={
          <button
            type="button"
            disabled={proofBusy}
            onClick={() => void handleSubmitProof()}
            className="min-h-[48px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {proofBusy ? 'জমা হচ্ছে…' : 'প্রমাণ জমা দিন'}
          </button>
        }
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            {(['bKash', 'Nagad', 'Bank'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setProofMethod(m)}
                className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                  proofMethod === m
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#10231C]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#10231C]">টাকার পরিমাণ (৳)</label>
              <input
                type="number"
                value={proofAmount}
                onChange={(e) => setProofAmount(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#10231C]">মাস</label>
              <input
                type="month"
                value={proofMonth}
                onChange={(e) => setProofMonth(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#10231C]">Transaction ID (TrxID) *</label>
            <input
              type="text"
              value={proofTrxId}
              onChange={(e) => setProofTrxId(e.target.value)}
              placeholder="যেমন: BKA1234XYZ"
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <input
              ref={proofFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleProofFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => proofFileRef.current?.click()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-[#ECFDF5]/60 text-xs font-bold text-[#065F46]"
            >
              <Upload className="h-4 w-4" />
              <span>{proofScreenshot ? 'স্ক্রিনশট বদলান' : 'স্ক্রিনশট আপলোড করুন (ঐচ্ছিক)'}</span>
            </button>
            {proofScreenshot && (
              <img src={proofScreenshot} alt="পেমেন্ট স্ক্রিনশট" className="mt-2 max-h-40 w-full rounded-xl object-contain bg-slate-50" />
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Screenshot Lightbox */}
      {viewProofImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setViewProofImg(null)}
        >
          <div className="relative max-h-[85vh] max-w-lg rounded-2xl bg-white p-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setViewProofImg(null)}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <img src={viewProofImg} alt="পেমেন্ট স্ক্রিনশট" className="max-h-[78vh] w-auto rounded-xl object-contain" />
          </div>
        </div>
      )}

      {/* Reject Proof Sheet */}
      <BottomSheet
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="পেমেন্ট প্রমাণ বাতিল"
        subtitle={rejectTarget ? `${rejectTarget.memberName} · ${formatMoney(rejectTarget.amount)}` : ''}
        footer={
          <button
            type="button"
            disabled={!rejectReason.trim()}
            onClick={() => void handleRejectProof()}
            className="min-h-[48px] w-full rounded-xl bg-rose-600 text-sm font-bold text-white disabled:opacity-50"
          >
            বাতিল নিশ্চিত করুন
          </button>
        }
      >
        <textarea
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="যেমন: TrxID মেলেনি"
          className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-sm"
        />
      </BottomSheet>

      <EntryFormSheet
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        initialType={MoneyEntryType.CHANDA}
        defaultFundId={chandaSettings?.fundId || 'main'}
        presetMemberId={collectTarget?.memberId}
        presetChandaMonth={collectTarget?.month}
        presetAmount={collectTarget?.amount}
        onSaved={(msg) => onToast('success', msg)}
      />

      <BottomSheet
        open={Boolean(waiveTarget)}
        onClose={() => !waiveBusy && setWaiveTarget(null)}
        title="পুরোনো বকেয়া বাতিল"
        subtitle={
          waiveTarget
            ? `${waiveTarget.memberName} · ${formatMonthLabel(waiveTarget.month)} (${formatMoney(waiveTarget.amount)})`
            : ''
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setWaiveTarget(null)}
              disabled={waiveBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmWaive()}
              disabled={waiveBusy || !waiveReason.trim()}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 text-sm font-bold text-white disabled:opacity-50"
            >
              {waiveBusy ? 'বাতিল হচ্ছে…' : 'নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <div>
          <label htmlFor="waive-reason" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            বাতিল করার কারণ <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="waive-reason"
            rows={3}
            maxLength={FINANCE_LIMITS.VOID_REASON_MAX}
            value={waiveReason}
            onChange={(e) => setWaiveReason(e.target.value)}
            placeholder="যেমন: কমিটির সিদ্ধান্তে মওকুফ করা হলো"
            className="w-full rounded-2xl border border-rose-200 bg-white px-4 py-3 text-base"
          />
        </div>
      </BottomSheet>

      <PrintableReceiptSheet
        receipt={receiptData}
        onClose={() => setReceiptData(null)}
      />
    </div>
  );
}
