import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Lock,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { BanglaDateInput } from '../BanglaDateInput';
import { db } from '../../lib/firebase';
import { downloadCsv } from '../../lib/export';
import {
  formatDateTimeUnified,
  formatMoneyBn,
  formatPhoneBn,
  getLocalTodayIso,
  getPlanNameBn,
  toBanglaDigits,
} from '../../lib/format';
import { resolveActivePaymentMode } from '../../lib/paymentMethodRule';
import { reconcilePayVerifyWebhooks } from '../../lib/payverifyReconcile';
import {
  getEffectiveClubStatus,
  PAYVERIFY_WORKER_BASE_URL,
  type ClubRecord,
  type PaymentStatus,
  type PayVerifyGatewayStatus,
  type PlatformPaymentMethod,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from '../../types/platform';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminConfirmModal,
  AdminEmptyState,
} from './AdminUI';

interface Props {
  payments: SubscriptionPayment[];
  paymentsLoading: boolean;
  clubs: ClubRecord[];
  plans: SubscriptionPlan[];
  paymentMethods?: PlatformPaymentMethod[];
  payverifyConnected?: boolean;
  payverifyAutoVerify?: boolean;
  payverifyMode?: 'test' | 'live';
  payverifyLastWebhookAt?: string | null;
  sellModeEnabled: boolean;
  adminUid: string;
  adminEmail: string;
  onOpenSettings: () => void;
  onOpenManualSettings?: () => void;
  onLogAudit: (
    action: string,
    targetType: 'payment' | 'club',
    targetId: string,
    targetName: string,
    reason: string,
  ) => Promise<void>;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const STATUS_META: Record<PaymentStatus, { label: string; badgeCls: string }> = {
  pending: {
    label: 'যাচাই চলছে',
    badgeCls: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300',
  },
  confirmed: {
    label: 'সফল',
    badgeCls: 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  failed: {
    label: 'ব্যর্থ',
    badgeCls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  },
  refunded: {
    label: 'ফেরত',
    badgeCls: 'bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-300',
  },
  cancelled: {
    label: 'বাতিল',
    badgeCls: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  },
};

const METHOD_BN: Record<string, string> = {
  bkash: 'বিকাশ',
  nagad: 'নগদ',
  rocket: 'রকেট',
  bank: 'ব্যাংক',
  payverify: 'PayVerify',
  manual: 'ম্যানুয়াল',
};

function resolveMethodLabel(p: SubscriptionPayment): string {
  if (p.methodLabel && METHOD_BN[p.methodLabel.toLowerCase()]) {
    return METHOD_BN[p.methodLabel.toLowerCase()];
  }
  if (p.methodLabel) return p.methodLabel;
  return METHOD_BN[p.provider] || p.provider;
}

function resolveTrxRef(p: SubscriptionPayment): string {
  return (p.trxId || p.providerRef || p.providerSessionId || '').trim();
}

function buildInvoiceNumber(p: SubscriptionPayment): string {
  if (p.invoiceNumber) return p.invoiceNumber;
  const ms = p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? Date.now();
  const d = new Date(ms);
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `INV-${ym}-${(p.id || '000000').slice(0, 6).toUpperCase()}`;
}

export function AdminPaymentsSection({
  payments,
  paymentsLoading,
  clubs,
  plans,
  paymentMethods,
  payverifyConnected,
  payverifyAutoVerify,
  payverifyMode,
  payverifyLastWebhookAt,
  sellModeEnabled,
  adminUid,
  adminEmail,
  onOpenSettings,
  onOpenManualSettings,
  onLogAudit,
  onRefresh,
  onToast,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount' | 'club'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [visibleCount, setVisibleCount] = useState(25);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<SubscriptionPayment | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [refundTarget, setRefundTarget] = useState<SubscriptionPayment | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundTypedName, setRefundTypedName] = useState('');
  const [refundExpireClub, setRefundExpireClub] = useState(true);
  const [refundBusy, setRefundBusy] = useState(false);

  const [invoicePayment, setInvoicePayment] = useState<SubscriptionPayment | null>(null);

  // Manual Activation Modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualClubId, setManualClubId] = useState('');
  const [manualPlanId, setManualPlanId] = useState('standard');
  const [manualCycle, setManualCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [manualMethod, setManualMethod] = useState<'manual' | 'bkash' | 'nagad' | 'bank'>('manual');
  const [manualTrxId, setManualTrxId] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  // PayVerify Gateway Status (Cloudflare Worker /status with graceful fallback to Firestore flags)
  const [pvStatus, setPvStatus] = useState<PayVerifyGatewayStatus | null>(null);
  const [pvLoading, setPvLoading] = useState(false);
  const reconcilingRef = useRef(false);

  const runWebhookReconcile = useCallback(async () => {
    if (reconcilingRef.current) return;
    if (paymentsLoading || !payments.some((p) => p.status === 'pending')) return;
    reconcilingRef.current = true;
    try {
      const result = await reconcilePayVerifyWebhooks({
        payments,
        clubs,
        plans,
        adminUid,
        adminName: adminEmail || 'PayVerify স্বয়ংক্রিয় যাচাই',
        onLogAudit,
      });
      if (result.activatedCount > 0) {
        onToast(
          'success',
          `PayVerify Webhook থেকে ${toBanglaDigits(result.activatedCount)}টি পেমেন্ট স্বয়ংক্রিয়ভাবে নিশ্চিত ও সক্রিয় হয়েছে।`,
        );
        onRefresh();
      }
    } finally {
      reconcilingRef.current = false;
    }
  }, [paymentsLoading, payments, clubs, plans, adminUid, adminEmail, onLogAudit, onToast, onRefresh]);

  const loadPayVerifyStatus = useCallback(async () => {
    setPvLoading(true);
    try {
      const res = await fetch(`${PAYVERIFY_WORKER_BASE_URL}/status`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as PayVerifyGatewayStatus;
        setPvStatus(data);
      } else {
        setPvStatus(null);
      }
    } catch {
      setPvStatus(null);
    } finally {
      setPvLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayVerifyStatus();
  }, [loadPayVerifyStatus]);

  useEffect(() => {
    void runWebhookReconcile();
  }, [runWebhookReconcile]);

  const activePaymentState = useMemo(
    () =>
      resolveActivePaymentMode({
        gatewayStatus: pvStatus,
        platformSettings: {
          paymentMethods,
          payverifyConnected,
          payverifyAutoVerify,
        },
      }),
    [pvStatus, paymentMethods, payverifyConnected, payverifyAutoVerify],
  );
  const configuredMethods = activePaymentState.manualMethods;

  const summary = useMemo(() => {
    const todayIso = getLocalTodayIso();
    const monthPrefix = todayIso.slice(0, 7);
    let todayConfirmed = 0;
    let monthConfirmed = 0;
    let totalConfirmed = 0;
    let refundedTotal = 0;
    let pendingCount = 0;
    let latestWebhookPaymentAt = '';

    for (const p of payments) {
      if (p.status === 'pending') pendingCount += 1;
      if (p.status === 'refunded') refundedTotal += Number(p.amount || 0);
      if (p.status === 'confirmed') {
        const amt = Number(p.amount || 0);
        totalConfirmed += amt;
        const dt = p.confirmedAt?.toDate?.() ?? p.createdAt?.toDate?.() ?? null;
        if (dt) {
          const iso = getLocalTodayIso(dt);
          if (iso === todayIso) todayConfirmed += amt;
          if (iso.startsWith(monthPrefix)) monthConfirmed += amt;
        }
      }
      if (p.webhookEventId && p.createdAt?.toDate && !latestWebhookPaymentAt) {
        latestWebhookPaymentAt = formatDateTimeUnified(p.createdAt.toDate(), 'bn');
      }
    }

    let mrr = 0;
    if (sellModeEnabled) {
      for (const c of clubs) {
        if (c.archived || c.isOwnerClub || c.lifetimeFree) continue;
        if (getEffectiveClubStatus(c) === 'active') {
          const plan = plans.find((pl) => pl.id === c.planId);
          if (plan) mrr += Number(plan.monthlyPrice || 0);
        }
      }
    }

    return {
      todayConfirmed,
      monthConfirmed,
      totalConfirmed,
      mrr,
      refundedTotal,
      pendingCount,
      latestWebhookPaymentAt,
    };
  }, [payments, clubs, plans, sellModeEnabled]);

  const pendingQueue = useMemo(
    () => payments.filter((p) => p.status === 'pending'),
    [payments],
  );

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (methodFilter !== 'all') {
        const mKey = (p.methodLabel || p.provider || '').toLowerCase();
        if (methodFilter === 'manual' && p.provider !== 'manual') return false;
        else if (methodFilter === 'payverify' && p.provider !== 'payverify') return false;
        else if (!['manual', 'payverify'].includes(methodFilter) && mKey !== methodFilter) return false;
      }
      if (dateFrom || dateTo) {
        const dt = p.createdAt?.toDate?.();
        const iso = dt ? getLocalTodayIso(dt) : '';
        if (dateFrom && (!iso || iso < dateFrom)) return false;
        if (dateTo && (!iso || iso > dateTo)) return false;
      }
      if (q) {
        const trx = resolveTrxRef(p).toLowerCase();
        const inv = buildInvoiceNumber(p).toLowerCase();
        const wh = (p.webhookEventId || '').toLowerCase();
        const match =
          (p.clubNameBn || '').toLowerCase().includes(q) ||
          (p.planName || '').toLowerCase().includes(q) ||
          trx.includes(q) ||
          inv.includes(q) ||
          wh.includes(q) ||
          (p.couponCode || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'amount') {
        cmp = Number(a.amount || 0) - Number(b.amount || 0);
      } else if (sortBy === 'club') {
        cmp = (a.clubNameBn || '').localeCompare(b.clubNameBn || '', 'bn');
      } else {
        cmp = (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [payments, search, statusFilter, methodFilter, dateFrom, dateTo, sortBy, sortDir]);

  const toggleSort = (col: 'date' | 'amount' | 'club') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'club' ? 'asc' : 'desc');
    }
  };

  const approvePending = async (p: SubscriptionPayment) => {
    setBusyId(p.id);
    try {
      const club = clubs.find((c) => c.id === p.clubId);
      const matchedPlan = plans.find((pl) => pl.id === p.planId);
      const days = p.billingCycle === 'yearly' ? 365 : 30;
      const baseMs = Math.max(Date.now(), club?.subscriptionEndsAt?.toMillis?.() ?? 0);
      const nextEnd = Timestamp.fromDate(new Date(baseMs + days * 86400000));
      const invNo = buildInvoiceNumber(p);

      await updateDoc(doc(db, 'subscriptionPayments', p.id), {
        status: 'confirmed',
        invoiceNumber: invNo,
        activatedBy: adminEmail || adminUid,
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (club) {
        await updateDoc(doc(db, 'clubs', club.id), {
          subscriptionStatus: 'active',
          planId: p.planId,
          planName: p.planName,
          ...(matchedPlan
            ? {
                memberLimit: matchedPlan.memberLimit,
                adminLimit: matchedPlan.adminLimit ?? 2,
                features: { ...matchedPlan.features },
              }
            : {}),
          subscriptionEndsAt: nextEnd,
          suspended: false,
          updatedAt: serverTimestamp(),
        });
      }

      if (p.couponId && p.couponCode) {
        const usageRef = doc(collection(db, 'couponUsages'));
        await setDoc(usageRef, {
          id: usageRef.id,
          couponId: p.couponId,
          couponCode: p.couponCode,
          clubId: p.clubId,
          clubNameBn: p.clubNameBn,
          userUid: p.presidentUid || adminUid,
          paymentId: p.id,
          originalAmount: Number(p.originalAmount ?? p.amount ?? 0),
          discountAmount: Number(p.discountAmount ?? 0),
          finalAmount: Number(p.amount ?? 0),
          usedAt: serverTimestamp(),
        }).catch(() => {});
        await updateDoc(doc(db, 'platformCoupons', p.couponId), {
          usedCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      await onLogAudit(
        'পেমেন্ট যাচাই ও অনুমোদন',
        'payment',
        p.id,
        p.clubNameBn,
        `${formatMoneyBn(p.amount)} · TrxID: ${resolveTrxRef(p) || 'ম্যানুয়াল'} · রসিদ: ${invNo}`,
      );
      onToast('success', `${p.clubNameBn}-এর পেমেন্ট যাচাই ও সক্রিয় হয়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'পেমেন্ট অনুমোদন করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const confirmRejectPending = async () => {
    if (!rejectTarget) return;
    const p = rejectTarget;
    setBusyId(p.id);
    try {
      const reasonText = rejectReason.trim() || 'লেনদেন তথ্য যাচাই করা যায়নি';
      await updateDoc(doc(db, 'subscriptionPayments', p.id), {
        status: 'failed',
        refundNote: reasonText.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'পেমেন্ট আবেদন বাতিল',
        'payment',
        p.id,
        p.clubNameBn,
        `${formatMoneyBn(p.amount)} · কারণ: ${reasonText}`,
      );
      onToast('success', 'পেমেন্ট আবেদন বাতিল করা হয়েছে।');
      setRejectTarget(null);
      setRejectReason('');
      onRefresh();
    } catch {
      onToast('error', 'বাতিল করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRefund = async (e: FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    if (!refundReason.trim()) {
      onToast('error', 'ফেরতের কারণ লিখুন।');
      return;
    }
    if (refundTypedName.trim() !== refundTarget.clubNameBn.trim()) {
      onToast('error', 'নিশ্চিত করতে ক্লাবের সঠিক নাম লিখুন।');
      return;
    }
    setRefundBusy(true);
    try {
      await updateDoc(doc(db, 'subscriptionPayments', refundTarget.id), {
        status: 'refunded',
        refundNote: refundReason.trim().slice(0, 300),
        refundedBy: adminEmail || adminUid,
        refundedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (refundExpireClub && refundTarget.clubId) {
        await updateDoc(doc(db, 'clubs', refundTarget.clubId), {
          subscriptionStatus: 'expired',
          subscriptionEndsAt: Timestamp.fromDate(new Date(Date.now() - 60000)),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await onLogAudit(
        `পেমেন্ট ফেরত (${formatMoneyBn(refundTarget.amount)})`,
        'payment',
        refundTarget.id,
        refundTarget.clubNameBn,
        `${refundReason.trim()}${refundExpireClub ? ' · প্ল্যান মেয়াদোত্তীর্ণ' : ''}`,
      );
      onToast('success', `${refundTarget.clubNameBn}-এর পেমেন্ট ফেরত হিসেবে চিহ্নিত হয়েছে।`);
      setRefundTarget(null);
      setRefundReason('');
      setRefundTypedName('');
      onRefresh();
    } catch {
      onToast('error', 'ফেরত রেকর্ড করা যায়নি।');
    } finally {
      setRefundBusy(false);
    }
  };

  const handleManualActivate = async (e: FormEvent) => {
    e.preventDefault();
    const club = clubs.find((c) => c.id === manualClubId);
    const plan = plans.find((p) => p.id === manualPlanId);
    if (!club || !plan || !manualReason.trim()) {
      onToast('error', 'ক্লাব, প্ল্যান এবং কারণ বা রসিদ নম্বর লিখুন।');
      return;
    }
    const amount = manualCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
    const days = manualCycle === 'yearly' ? 365 : 30;
    const newEnd = Timestamp.fromDate(new Date(Date.now() + days * 86400000));
    setManualBusy(true);
    try {
      const payRef = doc(collection(db, 'subscriptionPayments'));
      const invNo = `INV-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${payRef.id.slice(0, 6).toUpperCase()}`;
      await setDoc(payRef, {
        id: payRef.id,
        clubId: club.id,
        clubNameBn: club.nameBn,
        presidentUid: club.presidentUid || '',
        planId: plan.id,
        planName: plan.name,
        billingCycle: manualCycle,
        amount,
        originalAmount: amount,
        discountAmount: 0,
        currency: 'BDT',
        provider: 'manual',
        methodLabel: manualMethod,
        trxId: manualTrxId.trim().slice(0, 80),
        providerRef: manualTrxId.trim().slice(0, 80),
        invoiceNumber: invNo,
        status: 'confirmed',
        manualReason: manualReason.trim().slice(0, 300),
        activatedBy: adminEmail || adminUid,
        idempotencyKey: `manual_${payRef.id}`,
        createdAt: serverTimestamp(),
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'clubs', club.id), {
        planId: plan.id,
        planName: plan.name,
        memberLimit: plan.memberLimit,
        adminLimit: plan.adminLimit ?? 2,
        features: { ...plan.features },
        subscriptionStatus: 'active',
        subscriptionEndsAt: newEnd,
        suspended: false,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        `ম্যানুয়াল পেমেন্ট অ্যাক্টিভেশন (${formatMoneyBn(amount)})`,
        'payment',
        payRef.id,
        club.nameBn,
        `${manualReason.trim()}${manualTrxId.trim() ? ` · TrxID: ${manualTrxId.trim()}` : ''}`,
      );
      setManualOpen(false);
      setManualReason('');
      setManualTrxId('');
      onToast('success', `${club.nameBn} ক্লাবে ${getPlanNameBn(plan.name)} প্ল্যান সক্রিয় হয়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'ম্যানুয়াল অ্যাক্টিভেশন ব্যর্থ হয়েছে।');
    } finally {
      setManualBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredPayments.length === 0) {
      onToast('error', 'এক্সপোর্ট করার মতো কোনো পেমেন্ট নেই।');
      return;
    }
    const headers = [
      'রসিদ নম্বর',
      'ক্লাব',
      'প্ল্যান',
      'চক্র',
      'মূল টাকা',
      'কুপন কোড',
      'ছাড়',
      'পরিশোধিত টাকা (BDT)',
      'মাধ্যম',
      'TrxID',
      'Webhook ID',
      'অবস্থা',
      'তারিখ',
    ];
    const rows = filteredPayments.map((p) => [
      p.status === 'confirmed' ? buildInvoiceNumber(p) : '—',
      p.clubNameBn,
      getPlanNameBn(p.planName || p.planId),
      p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক',
      p.originalAmount ?? p.amount,
      p.couponCode || '—',
      p.discountAmount || 0,
      p.amount,
      resolveMethodLabel(p),
      resolveTrxRef(p) || '—',
      p.webhookEventId || '—',
      STATUS_META[p.status]?.label || p.status,
      p.createdAt?.toDate ? formatDateTimeUnified(p.createdAt.toDate(), 'bn') : '—',
    ]);
    downloadCsv(`payments-ledger-${getLocalTodayIso()}.csv`, headers, rows);
    onToast('success', `${toBanglaDigits(filteredPayments.length)}টি পেমেন্ট CSV ডাউনলোড হয়েছে।`);
  };

  const handleDownloadInvoiceHtml = (p: SubscriptionPayment) => {
    const inv = buildInvoiceNumber(p);
    const dtText = p.confirmedAt?.toDate
      ? formatDateTimeUnified(p.confirmedAt.toDate(), 'bn')
      : p.createdAt?.toDate
        ? formatDateTimeUnified(p.createdAt.toDate(), 'bn')
        : '—';
    const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${inv}</title><style>body{font-family:system-ui,-apple-system,sans-serif;padding:32px;color:#10231C;max-width:680px;margin:auto}h1{font-size:20px;color:#064E3B;margin:0}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border:1px solid #d1d5db;padding:10px;text-align:left;font-size:14px}.meta{margin-top:14px;font-size:13px;color:#47635A}</style></head><body><h1>পেমেন্ট রসিদ — ${inv}</h1><div class="meta"><div>ক্লাব: <strong>${p.clubNameBn}</strong></div><div>তারিখ: ${dtText}</div><div>অবস্থা: ${STATUS_META[p.status]?.label || p.status}</div></div><table><tr><th>প্ল্যান ও মেয়াদ</th><td>${getPlanNameBn(p.planName || p.planId)} (${p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})</td></tr><tr><th>মাধ্যম ও লেনদেন আইডি</th><td>${resolveMethodLabel(p)} · ${resolveTrxRef(p) || '—'}</td></tr>${p.couponCode ? `<tr><th>কুপন ছাড় (${p.couponCode})</th><td>-${formatMoneyBn(p.discountAmount || 0)}</td></tr>` : ''}<tr><th>মোট পরিশোধিত</th><td><strong>${formatMoneyBn(p.amount)}</strong></td></tr></table></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasFilters = Boolean(search || statusFilter !== 'all' || methodFilter !== 'all' || dateFrom || dateTo);

  return (
    <div className="space-y-5">
      {/* Sell Mode OFF Notice */}
      {!sellModeEnabled && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/90 px-4 py-3.5 text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100">
          <div className="flex items-start gap-2.5 text-xs">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <div>
              <p className="font-bold">বিক্রি বন্ধ — কোনো ক্লাব থেকে স্বয়ংক্রিয় পেমেন্ট নেওয়া হচ্ছে না</p>
              <p className="mt-0.5 text-[11px] opacity-85">
                ক্লাবগুলো এখনো সম্পূর্ণ ফ্রি। প্রয়োজনে এখানে পেমেন্ট মাধ্যম ও গেটওয়ে প্রস্তুতি দেখে রাখতে পারবেন।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/50 bg-white px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100/60 dark:border-amber-400/30 dark:bg-white/10 dark:text-amber-200"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>সেটিংসে যান</span>
          </button>
        </div>
      )}

      {/* Active Buyer Checkout Method Rule Badge */}
      <div className={`${ADMIN_CARD_CLS} flex flex-wrap items-center justify-between gap-2 px-4 py-3`}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-[#47635A] dark:text-slate-400">
            বর্তমানে সক্রিয় পেমেন্ট মাধ্যম:
          </span>
          <span className={`rounded-md px-2.5 py-1 text-xs font-bold ${activePaymentState.badgeCls}`}>
            {activePaymentState.label}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] hover:underline dark:text-emerald-300"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          <span>সেটিংসে যান</span>
        </button>
      </div>

      {/* Real Revenue Summary Strip (No fake zero cards) */}
      {payments.length > 0 || sellModeEnabled ? (
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              {
                label: 'আজকের আয়',
                value: formatMoneyBn(summary.todayConfirmed),
                filter: 'confirmed' as const,
                tone: 'text-[#064E3B] dark:text-emerald-300',
              },
              {
                label: 'এই মাসের আয়',
                value: formatMoneyBn(summary.monthConfirmed),
                filter: 'confirmed' as const,
                tone: 'text-[#064E3B] dark:text-emerald-300',
              },
              {
                label: 'মোট নিশ্চিত',
                value: formatMoneyBn(summary.totalConfirmed),
                filter: 'confirmed' as const,
                tone: 'text-[#072B22] dark:text-white',
              },
              {
                label: 'মাসিক MRR',
                value: formatMoneyBn(summary.mrr),
                filter: 'all' as const,
                tone: 'text-sky-700 dark:text-sky-300',
              },
              {
                label: 'ফেরত',
                value: formatMoneyBn(summary.refundedTotal),
                filter: 'refunded' as const,
                tone: 'text-violet-700 dark:text-violet-300',
              },
              {
                label: 'যাচাই চলছে',
                value: `${toBanglaDigits(summary.pendingCount)} টি`,
                filter: 'pending' as const,
                tone: summary.pendingCount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-[#47635A] dark:text-slate-300',
              },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setStatusFilter(item.filter)}
              className={`${ADMIN_CARD_CLS} flex flex-col justify-between p-3.5 text-left transition hover:border-[#059669]/35 ${
                statusFilter === item.filter && item.filter !== 'all' ? 'ring-1 ring-[#059669]/40' : ''
              }`}
            >
              <span className="text-[11px] font-semibold text-[#47635A] dark:text-slate-400">{item.label}</span>
              <span className={`mt-1 text-base font-extrabold tabular-nums sm:text-lg ${item.tone}`}>
                {item.value}
              </span>
            </button>
          ))}
        </section>
      ) : null}

      {/* Read-Only Receiving Methods (Settings Source) + PayVerify Gateway Status */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={`${ADMIN_CARD_CLS} space-y-3 p-4`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">গ্রহণের নম্বর ও মাধ্যম</h3>
            <button
              type="button"
              onClick={onOpenManualSettings || onOpenSettings}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] hover:underline dark:text-emerald-300"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>সেটিংসে সম্পাদনা</span>
            </button>
          </div>
          {configuredMethods.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {configuredMethods.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <p className="font-bold text-[#064E3B] dark:text-emerald-300">
                    {m.label} ({m.accountType})
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-[#10231C] dark:text-slate-200">{m.number}</p>
                  {m.accountName && (
                    <p className="truncate text-[11px] text-[#47635A] dark:text-slate-400">{m.accountName}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#10231C]/15 bg-[#F8FAF9] px-3 py-3 text-xs text-[#47635A] dark:border-white/12 dark:bg-white/[0.02] dark:text-slate-400">
              কোনো বিকাশ/নগদ/রকেট বা ব্যাংক নম্বর এখনো চালু নেই — সেটিংস থেকে যোগ করুন।
            </p>
          )}
        </div>

        <div className={`${ADMIN_CARD_CLS} space-y-3 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {activePaymentState.payverifyConnected ? (
                <Wifi className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
              ) : (
                <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-300" />
              )}
              <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
                PayVerify (অটো গেটওয়ে)
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1 rounded-lg border border-[#059669]/30 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-bold text-[#065F46] hover:bg-emerald-100/70 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <Settings className="h-3 w-3" />
                <span>সেটিংসে যান</span>
              </button>
              <button
                type="button"
                disabled={pvLoading}
                onClick={() => void loadPayVerifyStatus()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#10231C]/12 px-2.5 py-1 text-[11px] font-bold text-[#47635A] hover:text-[#10231C] dark:border-white/12 dark:text-slate-300"
              >
                <RefreshCw className={`h-3 w-3 ${pvLoading ? 'animate-spin' : ''}`} />
                <span>সংযোগ পরীক্ষা</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">API সংযোগ ও অটো-যাচাই</p>
              <p
                className={`mt-0.5 font-bold ${
                  activePaymentState.payverifyConnected ? 'text-[#065F46] dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {pvLoading ? 'যাচাই চলছে…' : activePaymentState.payverifyConnected ? 'সংযুক্ত' : 'সংযুক্ত নয়'}
                {' · '}
                {activePaymentState.payverifyAutoVerify ? 'অটো চালু' : 'অটো বন্ধ'}
                {payverifyMode ? ` (${payverifyMode === 'test' ? 'Test' : 'Live'})` : ''}
              </p>
            </div>
            <div className="rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">Webhook নিরাপত্তা ও সর্বশেষ ইভেন্ট</p>
              <p className="mt-0.5 font-bold text-[#10231C] dark:text-slate-200">
                {pvStatus?.webhookConfigured ? 'সুরক্ষিত' : 'সেট করা নেই'}
              </p>
              {(pvStatus?.lastWebhookAt || payverifyLastWebhookAt || summary.latestWebhookPaymentAt) && (
                <p className="mt-0.5 text-[10px] text-[#47635A] dark:text-slate-400">
                  সর্বশেষ:{' '}
                  {pvStatus?.lastWebhookAt
                    ? formatDateTimeUnified(new Date(pvStatus.lastWebhookAt), 'bn')
                    : payverifyLastWebhookAt
                      ? formatDateTimeUnified(new Date(payverifyLastWebhookAt), 'bn')
                      : summary.latestWebhookPaymentAt}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Pending TrxID Verification Queue */}
      <section className={`${ADMIN_CARD_CLS} space-y-3 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
              যাচাইয়ের অপেক্ষায় পেমেন্ট ({toBanglaDigits(pendingQueue.length)})
            </h3>
          </div>
          <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
            যাচাই ছাড়া প্ল্যান চালু হয় না
          </span>
        </div>

        {pendingQueue.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#10231C]/12 bg-[#F8FAF9] px-4 py-4 text-center text-xs font-semibold text-[#47635A] dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-400">
            যাচাইয়ের অপেক্ষায় কোনো TrxID বা আবেদন নেই
          </p>
        ) : (
          <div className="space-y-2.5">
            {pendingQueue.map((p) => {
              const trx = resolveTrxRef(p);
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-400/20 dark:bg-amber-500/5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#072B22] dark:text-white">{p.clubNameBn}</p>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                        {STATUS_META.pending.label}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#064E3B] tabular-nums dark:text-emerald-300">
                      {formatMoneyBn(p.amount)} · {getPlanNameBn(p.planName || p.planId)} (
                      {p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})
                      {p.couponCode ? ` · কুপন: ${p.couponCode} (-${formatMoneyBn(p.discountAmount || 0)})` : ''}
                    </p>
                    <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                      মাধ্যম: <strong>{resolveMethodLabel(p)}</strong> · TrxID:{' '}
                      <strong className="font-mono text-[#10231C] dark:text-slate-200">{trx || 'উল্লেখ নেই'}</strong>
                      {p.senderPhone ? ` · প্রেরক: ${formatPhoneBn(p.senderPhone)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {p.screenshotDataUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(p.screenshotDataUrl!)}
                        className="min-h-[36px] rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] dark:border-white/12 dark:bg-white/5 dark:text-slate-200"
                      >
                        স্ক্রিনশট
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => void approvePending(p)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>যাচাই ও অনুমোদন</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => {
                        setRejectTarget(p);
                        setRejectReason('');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>বাতিল</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ledger Toolbar */}
      <div className={`${ADMIN_CARD_CLS} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
            পেমেন্ট লেজার ({toBanglaDigits(filteredPayments.length)})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={paymentsLoading || filteredPayments.length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-[#0B1722] dark:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5" /> CSV এক্সপোর্ট
            </button>
            <button
              type="button"
              onClick={() => {
                setManualClubId(clubs.find((c) => !c.isOwnerClub && !c.archived)?.id || '');
                setManualOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-3.5 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> ম্যানুয়াল অ্যাক্টিভেশন
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ক্লাব, প্ল্যান, TrxID বা রসিদ খুঁজুন"
              className={`${ADMIN_INPUT_CLS} !pl-8 !text-xs`}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
            className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
          >
            <option value="all">সব অবস্থা</option>
            <option value="pending">যাচাই চলছে</option>
            <option value="confirmed">সফল</option>
            <option value="failed">ব্যর্থ</option>
            <option value="refunded">ফেরত</option>
            <option value="cancelled">বাতিল</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
          >
            <option value="all">সব মাধ্যম</option>
            <option value="payverify">PayVerify</option>
            <option value="manual">ম্যানুয়াল</option>
            <option value="bkash">বিকাশ</option>
            <option value="nagad">নগদ</option>
            <option value="rocket">রকেট</option>
            <option value="bank">ব্যাংক</option>
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <BanglaDateInput value={dateFrom} onChange={setDateFrom} placeholder="শুরু" className={`${ADMIN_INPUT_CLS} !px-2 !text-[11px]`} />
            <BanglaDateInput value={dateTo} onChange={setDateTo} placeholder="শেষ" className={`${ADMIN_INPUT_CLS} !px-2 !text-[11px]`} />
          </div>
        </div>

        {hasFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setMethodFilter('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs font-bold text-[#059669] hover:underline dark:text-emerald-300"
            >
              সব ফিল্টার রিসেট করুন
            </button>
          </div>
        )}
      </div>

      {/* Ledger Table (Desktop) + Cards (Mobile) */}
      {paymentsLoading ? (
        <div className={`${ADMIN_CARD_CLS} h-48 animate-pulse p-5`} />
      ) : filteredPayments.length === 0 ? (
        <AdminEmptyState
          icon={CreditCard}
          title="কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি"
          description={hasFilters ? 'ফিল্টার পরিবর্তন বা রিসেট করে আবার দেখুন।' : undefined}
        />
      ) : (
        <>
          <div className={`${ADMIN_CARD_CLS} hidden overflow-x-auto md:block`}>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#10231C]/10 bg-[#F4F7F6] text-[11px] font-bold text-[#47635A] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">
                    <button type="button" onClick={() => toggleSort('club')} className="inline-flex items-center gap-1">
                      ক্লাব ও রসিদ <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-3 py-3">প্ল্যান ও চক্র</th>
                  <th className="px-3 py-3">
                    <button type="button" onClick={() => toggleSort('amount')} className="inline-flex items-center gap-1">
                      টাকা ও ছাড় <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-3 py-3">মাধ্যম ও TrxID</th>
                  <th className="px-3 py-3">অবস্থা</th>
                  <th className="px-3 py-3">
                    <button type="button" onClick={() => toggleSort('date')} className="inline-flex items-center gap-1">
                      তারিখ <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">কাজ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                {filteredPayments.slice(0, visibleCount).map((p) => {
                  const meta = STATUS_META[p.status] || STATUS_META.pending;
                  const trx = resolveTrxRef(p);
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAF9] dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#072B22] dark:text-white">{p.clubNameBn}</p>
                        {p.status === 'confirmed' && (
                          <p className="font-mono text-[10px] text-[#47635A] dark:text-slate-400">
                            {buildInvoiceNumber(p)}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[#334B43] dark:text-slate-300">
                        <p className="font-semibold">{getPlanNameBn(p.planName || p.planId)}</p>
                        <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                          {p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'}
                        </p>
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        <p className="font-bold text-[#064E3B] dark:text-emerald-300">{formatMoneyBn(p.amount)}</p>
                        {p.couponCode && (
                          <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            {p.couponCode} (-{formatMoneyBn(p.discountAmount || 0)})
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[#334B43] dark:text-slate-300">
                        <p className="font-semibold">{resolveMethodLabel(p)}</p>
                        {trx && <p className="font-mono text-[10px] text-[#47635A] dark:text-slate-400">{trx}</p>}
                        {p.webhookEventId && (
                          <p className="font-mono text-[10px] text-sky-700 dark:text-sky-300">WH: {p.webhookEventId}</p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[11px] tabular-nums text-[#47635A] dark:text-slate-400">
                        {p.createdAt?.toDate ? formatDateTimeUnified(p.createdAt.toDate(), 'bn') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {p.status === 'confirmed' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setInvoicePayment(p)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
                              >
                                <FileText className="h-3.5 w-3.5" /> রসিদ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundTarget(p);
                                  setRefundReason('');
                                  setRefundTypedName('');
                                  setRefundExpireClub(true);
                                }}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                              >
                                <RotateCcw className="h-3.5 w-3.5" /> ফেরত
                              </button>
                            </>
                          )}
                          {p.status === 'refunded' && p.refundNote && (
                            <span className="max-w-[140px] truncate text-[10px] text-[#47635A] dark:text-slate-400" title={p.refundNote}>
                              {p.refundNote}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards (390px clean, zero horizontal scroll) */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {filteredPayments.slice(0, visibleCount).map((p) => {
              const meta = STATUS_META[p.status] || STATUS_META.pending;
              const trx = resolveTrxRef(p);
              return (
                <article key={p.id} className={`${ADMIN_CARD_CLS} space-y-2 p-3.5 text-xs`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#072B22] dark:text-white">{p.clubNameBn}</p>
                      <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                        {getPlanNameBn(p.planName || p.planId)} ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold tabular-nums text-[#064E3B] dark:text-emerald-300">
                        {formatMoneyBn(p.amount)}
                      </p>
                      <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}>
                        {meta.label}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#47635A] dark:text-slate-400">
                    <span>
                      {resolveMethodLabel(p)}
                      {trx ? ` · ${trx}` : ''}
                    </span>
                    <span className="tabular-nums">
                      {p.createdAt?.toDate ? formatDateTimeUnified(p.createdAt.toDate(), 'bn') : '—'}
                    </span>
                  </div>
                  {p.status === 'confirmed' && (
                    <div className="flex items-center justify-end gap-2 border-t border-[#10231C]/8 pt-2 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => setInvoicePayment(p)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-3 text-[11px] font-bold text-[#065F46] dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
                      >
                        <FileText className="h-3.5 w-3.5" /> রসিদ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRefundTarget(p);
                          setRefundReason('');
                          setRefundTypedName('');
                          setRefundExpireClub(true);
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[11px] font-bold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> ফেরত
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {filteredPayments.length > visibleCount && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 25)}
                className="min-h-[38px] rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
              >
                আরও দেখুন ({toBanglaDigits(filteredPayments.length - visibleCount)})
              </button>
            </div>
          )}
        </>
      )}

      {/* Screenshot Lightbox */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewImg(null)}
        >
          <div className="relative rounded-2xl border border-white/10 bg-white p-2 dark:bg-[#0B1722]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              aria-label="বন্ধ করুন"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <X className="h-4 w-4" />
            </button>
            <img src={previewImg} alt="পেমেন্ট স্ক্রিনশট" className="max-h-[75vh] w-auto rounded-xl object-contain" />
          </div>
        </div>
      )}

      {/* Reject Pending Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(rejectTarget)}
        title="পেমেন্ট আবেদন বাতিল করবেন?"
        message={
          rejectTarget
            ? `${rejectTarget.clubNameBn}-এর ${formatMoneyBn(rejectTarget.amount)} পেমেন্ট আবেদনটি ব্যর্থ হিসেবে চিহ্নিত হবে।`
            : ''
        }
        confirmText="বাতিল করুন"
        tone="danger"
        busy={Boolean(rejectTarget && busyId === rejectTarget.id)}
        onConfirm={() => void confirmRejectPending()}
        onCancel={() => setRejectTarget(null)}
      />

      {/* Refund Modal (Requires Club Name Typing Confirmation) */}
      {refundTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => !refundBusy && setRefundTarget(null)}
        >
          <form
            onSubmit={handleConfirmRefund}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-rose-200 bg-white p-5 shadow-2xl dark:border-rose-500/30 dark:bg-[#0B1722]"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#072B22] dark:text-white">পেমেন্ট ফেরত (Refund)</h2>
                <p className="mt-0.5 text-xs text-[#47635A] dark:text-slate-300">
                  {refundTarget.clubNameBn} · {formatMoneyBn(refundTarget.amount)}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">ফেরতের কারণ *</label>
              <input
                type="text"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="যেমন: ডাবল পেমেন্ট / গ্রাহকের অনুরোধে ফেরত"
                className={ADMIN_INPUT_CLS}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#10231C] dark:text-slate-200">
              <input
                type="checkbox"
                checked={refundExpireClub}
                onChange={(e) => setRefundExpireClub(e.target.checked)}
                className="h-4 w-4 accent-rose-600"
              />
              <span>সংশ্লিষ্ট ক্লাবের সাবস্ক্রিপশন মেয়াদ শেষ করুন</span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#10231C] dark:text-slate-200">
                নিশ্চিত করতে ক্লাবের নাম লিখুন: “{refundTarget.clubNameBn}”
              </label>
              <input
                type="text"
                value={refundTypedName}
                onChange={(e) => setRefundTypedName(e.target.value)}
                placeholder={refundTarget.clubNameBn}
                className={ADMIN_INPUT_CLS}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={refundBusy}
                onClick={() => setRefundTarget(null)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#47635A] dark:border-white/15 dark:text-slate-200"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={refundBusy || refundTypedName.trim() !== refundTarget.clubNameBn.trim() || !refundReason.trim()}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {refundBusy ? 'সংরক্ষণ হচ্ছে…' : 'ফেরত নিশ্চিত করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable / Downloadable Invoice Modal */}
      {invoicePayment && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setInvoicePayment(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[#10231C]/12 bg-white p-6 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#10231C]/10 pb-3 dark:border-white/10">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#059669] dark:text-emerald-300">
                  পেমেন্ট রসিদ / ইনভয়েস
                </p>
                <h2 className="mt-0.5 font-mono text-base font-bold text-[#072B22] dark:text-white">
                  {buildInvoiceNumber(invoicePayment)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInvoicePayment(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[#47635A] dark:text-slate-400">ক্লাব</dt>
                <dd className="font-bold text-[#072B22] dark:text-white">{invoicePayment.clubNameBn}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#47635A] dark:text-slate-400">প্ল্যান ও মেয়াদ</dt>
                <dd className="font-semibold text-[#10231C] dark:text-slate-200">
                  {getPlanNameBn(invoicePayment.planName || invoicePayment.planId)} (
                  {invoicePayment.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#47635A] dark:text-slate-400">মাধ্যম</dt>
                <dd className="font-semibold text-[#10231C] dark:text-slate-200">{resolveMethodLabel(invoicePayment)}</dd>
              </div>
              {resolveTrxRef(invoicePayment) && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#47635A] dark:text-slate-400">TrxID / রেফারেন্স</dt>
                  <dd className="font-mono font-semibold text-[#10231C] dark:text-slate-200">
                    {resolveTrxRef(invoicePayment)}
                  </dd>
                </div>
              )}
              {invoicePayment.couponCode && (
                <div className="flex justify-between gap-2 text-emerald-700 dark:text-emerald-300">
                  <dt>কুপন ছাড় ({invoicePayment.couponCode})</dt>
                  <dd className="font-bold tabular-nums">-{formatMoneyBn(invoicePayment.discountAmount || 0)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-[#47635A] dark:text-slate-400">তারিখ</dt>
                <dd className="tabular-nums text-[#10231C] dark:text-slate-200">
                  {invoicePayment.confirmedAt?.toDate
                    ? formatDateTimeUnified(invoicePayment.confirmedAt.toDate(), 'bn')
                    : invoicePayment.createdAt?.toDate
                      ? formatDateTimeUnified(invoicePayment.createdAt.toDate(), 'bn')
                      : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-[#10231C]/10 pt-2.5 text-sm font-extrabold text-[#064E3B] dark:border-white/10 dark:text-emerald-300">
                <dt>মোট পরিশোধিত</dt>
                <dd className="tabular-nums">{formatMoneyBn(invoicePayment.amount)}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap justify-end gap-2 pt-1 print:hidden">
              <button
                type="button"
                onClick={() => handleDownloadInvoiceHtml(invoicePayment)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
              >
                <Download className="h-3.5 w-3.5" /> ডাউনলোড
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857]"
              >
                <Printer className="h-3.5 w-3.5" /> প্রিন্ট
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Payment Activation Modal */}
      {manualOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => !manualBusy && setManualOpen(false)}
        >
          <form
            onSubmit={handleManualActivate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-3xl border border-[#10231C]/12 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">ম্যানুয়াল পেমেন্ট অ্যাক্টিভেশন</h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <select
              value={manualClubId}
              onChange={(e) => setManualClubId(e.target.value)}
              className={ADMIN_INPUT_CLS}
            >
              <option value="">ক্লাব নির্বাচন করুন</option>
              {clubs
                .filter((c) => !c.isOwnerClub && !c.archived)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameBn}
                  </option>
                ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={manualPlanId}
                onChange={(e) => setManualPlanId(e.target.value)}
                className={ADMIN_INPUT_CLS}
              >
                {plans
                  .filter((p) => !p.archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {getPlanNameBn(p.name)}
                    </option>
                  ))}
              </select>
              <select
                value={manualCycle}
                onChange={(e) => setManualCycle(e.target.value as 'monthly' | 'yearly')}
                className={ADMIN_INPUT_CLS}
              >
                <option value="monthly">মাসিক</option>
                <option value="yearly">বার্ষিক</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={manualMethod}
                onChange={(e) => setManualMethod(e.target.value as 'manual' | 'bkash' | 'nagad' | 'bank')}
                className={ADMIN_INPUT_CLS}
              >
                <option value="manual">নগদ / ম্যানুয়াল</option>
                <option value="bkash">বিকাশ</option>
                <option value="nagad">নগদ</option>
                <option value="bank">ব্যাংক</option>
              </select>
              <input
                type="text"
                value={manualTrxId}
                onChange={(e) => setManualTrxId(e.target.value)}
                placeholder="TrxID (ঐচ্ছিক)"
                className={`${ADMIN_INPUT_CLS} font-mono text-xs`}
              />
            </div>

            <input
              type="text"
              required
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="কারণ বা রসিদ তথ্য লিখুন *"
              className={ADMIN_INPUT_CLS}
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={manualBusy}
                onClick={() => setManualOpen(false)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#47635A] dark:border-white/15 dark:text-slate-200"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={manualBusy}
                className="min-h-[40px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                {manualBusy ? 'সক্রিয় হচ্ছে…' : 'সক্রিয় করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
