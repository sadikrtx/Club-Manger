import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Banknote,
  Camera,
  CheckCircle2,
  Clock,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BottomSheet } from './BottomSheet';
import { EVENT_EXPENSE_CATEGORIES } from '../types/event';
import { SPORTS_EXPENSE_CATEGORIES } from '../types/sports';
import { TOURNAMENT_EXPENSE_CATEGORIES } from '../types/tournament';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn, formatMoney, formatTimestampBnEn } from '../lib/finance';
import { compressImageToDataUrl } from '../lib/image';
import { getTodayIso, toEnglishDigits } from '../lib/members';
import {
  EXPENSE_REQUEST_STATUS_META,
  ExpenseRequestStatus,
  FINANCE_LIMITS,
  PAYMENT_METHODS,
  getPaymentMethodLabel,
  type ExpenseRequestRecord,
  type PaymentMethod,
} from '../types/finance';
import { BanglaDateInput } from './BanglaDateInput';

export function ApprovalThresholdSheet({
  open,
  onClose,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { approvalThreshold, saveApprovalThreshold, isPresident } = useFinance();
  const [valStr, setValStr] = useState(String(approvalThreshold));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValStr(String(approvalThreshold));
      setSaving(false);
      setError(null);
    }
  }, [open, approvalThreshold]);

  if (!isPresident) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = toEnglishDigits(valStr).replace(/,/g, '').trim();
    const num = Number(cleaned);
    if (cleaned === '' || !Number.isFinite(num) || num < 0) {
      setError('0 বা তার বেশি সঠিক পরিমাণ লিখুন।');
      return;
    }
    setSaving(true);
    try {
      await saveApprovalThreshold(num);
      onToast(
        'success',
        num === 0
          ? 'সেটিং সংরক্ষণ হয়েছে: এখন থেকে প্রতিটি খরচে অনুমোদন লাগবে।'
          : `অনুমোদনের সীমা ${formatMoney(num)} নির্ধারণ করা হয়েছে।`,
      );
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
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
      title="অনুমোদন লাগবে সীমা"
      subtitle="এই পরিমাণের বেশি খরচের জন্য সভাপতির অনুমোদন বাধ্যতামূলক হবে।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="approval-threshold-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="approval-threshold-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="threshold-amount" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            অনুমোদন লাগবে সীমা (৳)
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-[#065F46]">
              ৳
            </span>
            <input
              id="threshold-amount"
              type="text"
              inputMode="decimal"
              value={valStr}
              onChange={(e) => setValStr(e.target.value)}
              placeholder="যেমন: 500"
              className="min-h-[54px] w-full rounded-2xl border border-[#065F46]/20 bg-white pl-10 pr-4 text-xl font-bold tabular-nums text-[#10231C]"
            />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#47635A]">
            যেমন: 500 দিলে ৳ 500 পর্যন্ত খরচ ক্যাশিয়ার সরাসরি এন্ট্রি করতে পারবেন, কিন্তু তার বেশি
            খরচে আবেদন ও সভাপতির অনুমোদন লাগবে। <strong>0</strong> দিলে প্রতিটি খরচেই অনুমোদন লাগবে।
          </p>
        </div>
      </form>
    </BottomSheet>
  );
}

export function ExpenseRequestFormSheet({
  open,
  onClose,
  resubmitFrom = null,
  initialAmount,
  defaultFundId,
  presetEventId,
  presetEventName,
  presetMatchId,
  presetMatchName,
  presetAidCaseId,
  presetAidCaseTitle,
  presetSocialActivityId,
  presetSocialActivityName,
  presetTournamentId,
  presetTournamentName,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  resubmitFrom?: ExpenseRequestRecord | null;
  initialAmount?: number;
  defaultFundId?: string;
  presetEventId?: string;
  presetEventName?: string;
  presetMatchId?: string;
  presetMatchName?: string;
  presetAidCaseId?: string;
  presetAidCaseTitle?: string;
  presetSocialActivityId?: string;
  presetSocialActivityName?: string;
  presetTournamentId?: string;
  presetTournamentName?: string;
  onSaved: (message: string) => void;
}) {
  const { funds, totals, expenseCategories, createExpenseRequest } = useFinance();

  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState('');
  const [fundId, setFundId] = useState('main');
  const [personName, setPersonName] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [proofDataUrl, setProofDataUrl] = useState<string | null>(null);
  const [proofBusy, setProofBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (resubmitFrom) {
      setAmountStr(String(resubmitFrom.amount));
      setCategory(resubmitFrom.category);
      setFundId(resubmitFrom.fundId);
      setPersonName(resubmitFrom.personName);
      setReason(resubmitFrom.reason);
      setDate(getTodayIso());
    } else {
      setAmountStr(initialAmount && initialAmount > 0 ? String(initialAmount) : '');
      setCategory(
        presetTournamentId
          ? 'টুর্নামেন্ট খরচ'
          : presetMatchId
            ? 'খেলাধুলা'
            : presetEventId
              ? 'অনুষ্ঠান'
              : presetAidCaseId || presetSocialActivityId
                ? 'সামাজিক কাজ'
                : expenseCategories[0] || 'অন্যান্য খরচ',
      );
      setFundId(defaultFundId || funds[0]?.id || 'main');
      setPersonName('');
      setReason('');
      setDate(getTodayIso());
    }
    setProofDataUrl(null);
    setProofBusy(false);
    setSaving(false);
    setError(null);
  }, [open, resubmitFrom, initialAmount, defaultFundId, presetEventId, presetMatchId, presetAidCaseId, presetSocialActivityId, presetTournamentId]);

  const handleProofPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setProofBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        FINANCE_LIMITS.RECEIPT_DATA_URL_MAX,
        420,
      );
      setProofDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবিটি নেওয়া যায়নি।');
    } finally {
      setProofBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = toEnglishDigits(amountStr).replace(/,/g, '').trim();
    const amount = Number(cleaned);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('0-এর চেয়ে বড় সঠিক পরিমাণ লিখুন।');
      return;
    }
    if (!reason.trim()) {
      setError('খরচের কারণ (কেন লাগবে) লেখা বাধ্যতামূলক।');
      return;
    }
    if (!date) {
      setError('তারিখ নির্বাচন করুন।');
      return;
    }
    setSaving(true);
    try {
      await createExpenseRequest({
        amount: Math.round(amount * 100) / 100,
        category,
        fundId,
        personName,
        reason,
        date,
        proofDataUrl,
        resubmittedFromId: resubmitFrom?.id || '',
        eventId: resubmitFrom?.eventId || presetEventId || '',
        eventName: resubmitFrom?.eventName || presetEventName || '',
        matchId: resubmitFrom?.matchId || presetMatchId || '',
        matchName: resubmitFrom?.matchName || presetMatchName || '',
        ...(resubmitFrom?.inventoryItemId
          ? {
              inventoryItemId: resubmitFrom.inventoryItemId,
              inventoryItemName: resubmitFrom.inventoryItemName || '',
              inventoryPurchaseId: resubmitFrom.inventoryPurchaseId || '',
              inventoryRepairId: resubmitFrom.inventoryRepairId || '',
              inventoryActionQty: resubmitFrom.inventoryActionQty ?? 0,
            }
          : {}),
        ...(resubmitFrom?.aidCaseId || presetAidCaseId
          ? {
              aidCaseId: resubmitFrom?.aidCaseId || presetAidCaseId || '',
              aidCaseTitle: resubmitFrom?.aidCaseTitle || presetAidCaseTitle || '',
            }
          : {}),
        ...(resubmitFrom?.socialActivityId || presetSocialActivityId
          ? {
              socialActivityId: resubmitFrom?.socialActivityId || presetSocialActivityId || '',
              socialActivityName: resubmitFrom?.socialActivityName || presetSocialActivityName || '',
            }
          : {}),
        ...(resubmitFrom?.tournamentId || presetTournamentId
          ? {
              tournamentId: resubmitFrom?.tournamentId || presetTournamentId || '',
              tournamentName: resubmitFrom?.tournamentName || presetTournamentName || '',
            }
          : {}),
      });
      onSaved(
        resubmitFrom
          ? 'নতুন খরচের আবেদন জমা দেওয়া হয়েছে (পুরোনোটি ইতিহাসে সংরক্ষিত আছে)।'
          : `খরচের আবেদন পাঠানো হয়েছে (${formatMoney(amount)})।`,
      );
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving && !proofBusy) onClose();
      }}
      title={resubmitFrom ? 'পুনরায় খরচের আবেদন' : 'নতুন খরচের আবেদন'}
      subtitle="আবেদন করলে ব্যালেন্স পরিবর্তন হবে না; অনুমোদন ও পরিশোধের পর ব্যয় হিসেবে যুক্ত হবে।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || proofBusy}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="expense-request-form"
            disabled={saving || proofBusy}
            className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {saving ? 'পাঠানো হচ্ছে…' : 'আবেদন পাঠান'}
          </button>
        </div>
      }
    >
      <form id="expense-request-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {Boolean(resubmitFrom?.eventId || presetEventId) && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-semibold text-rose-900">
            অনুষ্ঠানের সাথে যুক্ত:{' '}
            <span className="font-bold">{resubmitFrom?.eventName || presetEventName}</span>
          </div>
        )}
        {Boolean(resubmitFrom?.matchId || presetMatchId) && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            ম্যাচের সাথে যুক্ত:{' '}
            <span className="font-bold">{resubmitFrom?.matchName || presetMatchName}</span>
          </div>
        )}
        {Boolean(resubmitFrom?.tournamentId || presetTournamentId) && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            টুর্নামেন্টের সাথে যুক্ত:{' '}
            <span className="font-bold">{resubmitFrom?.tournamentName || presetTournamentName}</span>
          </div>
        )}
        {Boolean(resubmitFrom?.inventoryItemId) && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            খেলার জিনিসের সাথে যুক্ত:{' '}
            <span className="font-bold">{resubmitFrom?.inventoryItemName}</span>
          </div>
        )}
        {Boolean(resubmitFrom?.aidCaseId || presetAidCaseId) && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-semibold text-rose-900">
            সাহায্যের কেসের সাথে যুক্ত:{' '}
            <span className="font-bold">{resubmitFrom?.aidCaseTitle || presetAidCaseTitle}</span>
          </div>
        )}
        {Boolean(resubmitFrom?.socialActivityId || presetSocialActivityId) && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-semibold text-rose-900">
            সামাজিক কার্যক্রমের সাথে যুক্ত:{' '}
            <span className="font-bold">{resubmitFrom?.socialActivityName || presetSocialActivityName}</span>
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="req-amount" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            পরিমাণ (৳) <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-[#065F46]">
              ৳
            </span>
            <input
              id="req-amount"
              type="text"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="যেমন: 800"
              className="min-h-[54px] w-full rounded-2xl border border-[#065F46]/20 bg-white pl-10 pr-4 text-xl font-bold tabular-nums text-[#10231C]"
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">কোন তহবিল থেকে</p>
          <div className="flex flex-wrap gap-2">
            {funds.map((f) => {
              const active = fundId === f.id;
              const bal = totals.fundSummaries[f.id]?.balance ?? 0;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFundId(f.id)}
                  className={`tap-scale min-h-[48px] rounded-2xl border px-3.5 py-1.5 text-left ${
                    active
                      ? 'border-[#059669] bg-[#065F46] text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  <span className="block text-sm font-bold leading-tight">{f.name}</span>
                  <span
                    className={`block text-[11px] tabular-nums ${
                      active ? 'text-emerald-100' : 'text-[#47635A]'
                    }`}
                  >
                    {formatMoney(bal)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">খাত</p>
          <div className="flex flex-wrap gap-2">
            {(Boolean(resubmitFrom?.tournamentId || presetTournamentId)
              ? Array.from(new Set([...TOURNAMENT_EXPENSE_CATEGORIES, ...expenseCategories]))
              : Boolean(resubmitFrom?.matchId || presetMatchId)
                ? Array.from(new Set([...SPORTS_EXPENSE_CATEGORIES, ...expenseCategories]))
                : Boolean(resubmitFrom?.eventId || presetEventId)
                  ? Array.from(new Set(['অনুষ্ঠান', ...EVENT_EXPENSE_CATEGORIES, ...expenseCategories]))
                  : expenseCategories
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`tap-scale min-h-[44px] rounded-2xl border px-3.5 text-sm font-semibold ${
                  category === cat
                    ? 'border-[#059669] bg-emerald-100 text-emerald-900'
                    : 'border-[#10231C]/12 bg-white text-[#10231C]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="req-person" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            কাকে দেওয়া হবে (ঐচ্ছিক)
          </label>
          <input
            id="req-person"
            type="text"
            maxLength={FINANCE_LIMITS.PERSON_NAME_MAX}
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            placeholder="যেমন: বাজার দোকানদার বা সরবরাহকারীর নাম"
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
          />
        </div>

        <div>
          <label htmlFor="req-reason" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            কেন লাগবে (কারণ) <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="req-reason"
            rows={3}
            maxLength={FINANCE_LIMITS.NOTE_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="যেমন: খেলার জন্য নতুন ফুটবল ও নেট কেনার খরচ"
            className="w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 py-3 text-base text-[#10231C]"
          />
        </div>

        <div>
          <label htmlFor="req-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            তারিখ
          </label>
          <BanglaDateInput
            id="req-date"
            value={date}
            onChange={(val) => setDate(val)}
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
          />
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-[#065F46]/12 bg-white/90 p-3.5">
          {proofDataUrl ? (
            <img
              src={proofDataUrl}
              alt="আবেদনের কাগজ"
              referrerPolicy="no-referrer"
              className="h-16 w-16 shrink-0 rounded-xl border border-[#10231C]/10 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#065F46]">
              <Camera className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#10231C]">
              {proofDataUrl ? 'ছবি/কাগজ যুক্ত আছে' : 'ছবি/কাগজ (ঐচ্ছিক)'}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleProofPick}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={proofBusy || saving}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-100 px-3 text-xs font-semibold text-emerald-800"
              >
                <Camera className="h-4 w-4" />
                <span>{proofBusy ? 'প্রক্রিয়া হচ্ছে…' : proofDataUrl ? 'পরিবর্তন করুন' : 'ছবি বেছে নিন'}</span>
              </button>
              {proofDataUrl && (
                <button
                  type="button"
                  onClick={() => setProofDataUrl(null)}
                  className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>মুছুন</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}

export function ExpenseRequestDetailSheet({
  request,
  open,
  onClose,
  onResubmit,
  onToast,
}: {
  request: ExpenseRequestRecord | null;
  open: boolean;
  onClose: () => void;
  onResubmit: (req: ExpenseRequestRecord) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { firebaseUser } = useAuth();
  const {
    totals,
    getFundName,
    isPresident,
    canManageFinance,
    approveExpenseRequest,
    rejectExpenseRequest,
    payExpenseRequest,
    fetchRequestProof,
  } = useFinance();

  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState(false);

  const [mode, setMode] = useState<'view' | 'reject' | 'pay'>('view');
  const [rejectReason, setRejectReason] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [payDate, setPayDate] = useState(getTodayIso());
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [overdraftWarning, setOverdraftWarning] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const receiptRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !request) return;
    setMode('view');
    setRejectReason('');
    setPaymentMethod('Cash');
    setPayDate(getTodayIso());
    setReceiptDataUrl(null);
    setOverdraftWarning(null);
    setError(null);
    setBusy(false);

    if (request.hasProof) {
      setProofLoading(true);
      void fetchRequestProof(request.id)
        .then((url) => setProofUrl(url))
        .finally(() => setProofLoading(false));
    } else {
      setProofUrl(null);
    }
  }, [open, request, fetchRequestProof]);

  if (!request) return null;

  const statusMeta = EXPENSE_REQUEST_STATUS_META[request.status];
  const isOwner = Boolean(firebaseUser && request.requestedBy === firebaseUser.uid);
  const canApproveOrReject = isPresident && request.status === ExpenseRequestStatus.PENDING && !isOwner;
  const canPay = canManageFinance && request.status === ExpenseRequestStatus.APPROVED;
  const canResubmit = isOwner && request.status === ExpenseRequestStatus.REJECTED;
  const currentFundBal = totals.fundSummaries[request.fundId]?.balance ?? 0;

  const handleClose = () => {
    if (busy || receiptBusy) return;
    setMode('view');
    setError(null);
    setOverdraftWarning(null);
    onClose();
  };

  const handleApprove = async () => {
    setBusy(true);
    setError(null);
    try {
      await approveExpenseRequest(request);
      onToast('success', 'খরচের আবেদন অনুমোদন করা হয়েছে। ক্যাশিয়ার এখন পরিশোধ করতে পারবেন।');
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      setError('বাতিল করার কারণ লিখুন।');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rejectExpenseRequest(request, rejectReason);
      onToast('success', 'খরচের আবেদন বাতিল করা হয়েছে।');
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setReceiptBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        FINANCE_LIMITS.RECEIPT_DATA_URL_MAX,
        420,
      );
      setReceiptDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'রসিদের ছবিটি নেওয়া যায়নি।');
    } finally {
      setReceiptBusy(false);
    }
  };

  const executePay = async () => {
    setBusy(true);
    setError(null);
    try {
      await payExpenseRequest(request, paymentMethod, payDate, receiptDataUrl);
      onToast(
        'success',
        `পরিশোধ সম্পন্ন হয়েছে (${formatMoney(request.amount)})। ব্যয় এন্ট্রি হিসাব বইয়ে যুক্ত হয়েছে।`,
      );
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePaySubmit = async () => {
    if (!payDate) {
      setError('তারিখ নির্বাচন করুন।');
      return;
    }
    if (request.amount > currentFundBal && overdraftWarning === null) {
      setOverdraftWarning(currentFundBal);
      return;
    }
    await executePay();
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="খরচের আবেদনের বিবরণ"
      subtitle={statusMeta.label}
      footer={
        mode === 'reject' ? (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setMode('view');
                setError(null);
              }}
              disabled={busy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              onClick={() => void handleReject()}
              disabled={busy}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {busy ? 'বাতিল হচ্ছে…' : 'বাতিল নিশ্চিত করুন'}
            </button>
          </div>
        ) : mode === 'pay' ? (
          overdraftWarning !== null ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setOverdraftWarning(null)}
                disabled={busy}
                className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={() => void executePay()}
                disabled={busy}
                className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy ? 'পরিশোধ হচ্ছে…' : 'তবুও পরিশোধ করুন'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode('view');
                  setError(null);
                }}
                disabled={busy || receiptBusy}
                className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={() => void handlePaySubmit()}
                disabled={busy || receiptBusy}
                className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
              >
                {busy ? 'পরিশোধ হচ্ছে…' : 'পরিশোধ নিশ্চিত করুন'}
              </button>
            </div>
          )
        ) : canApproveOrReject ? (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('reject')}
              disabled={busy}
              className="tap-scale flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700"
            >
              <XCircle className="h-4 w-4" />
              <span>বাতিল</span>
            </button>
            <button
              type="button"
              onClick={() => void handleApprove()}
              disabled={busy}
              className="tap-scale flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{busy ? 'হচ্ছে…' : 'অনুমোদন করুন'}</span>
            </button>
          </div>
        ) : canPay ? (
          <button
            type="button"
            onClick={() => setMode('pay')}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-base font-bold text-white hover:bg-[#065F46]"
          >
            <Banknote className="h-5 w-5" />
            <span>পরিশোধ করুন</span>
          </button>
        ) : canResubmit ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onResubmit(request);
            }}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-base font-bold text-white hover:bg-[#065F46]"
          >
            <RotateCcw className="h-5 w-5" />
            <span>সম্পাদনা করে পুনরায় আবেদন করুন</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-4 pb-2">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Amount Banner */}
        <div className="rounded-2xl bg-slate-50 p-4 text-center border border-[#10231C]/8">
          <span
            className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
          >
            {statusMeta.label}
          </span>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#10231C]">
            {formatMoney(request.amount)}
          </p>
          <p className="mt-1 text-sm font-semibold text-[#47635A]">
            {request.category} · {getFundName(request.fundId)}
          </p>
          {request.eventId && request.eventName && (
            <Link
              to={`/events/${request.eventId}`}
              onClick={handleClose}
              className="mt-2 inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              অনুষ্ঠান: {request.eventName}
            </Link>
          )}
          {request.matchId && request.matchName && (
            <Link
              to={`/sports/matches/${request.matchId}`}
              onClick={handleClose}
              className="mt-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              ম্যাচ: {request.matchName}
            </Link>
          )}
          {request.inventoryItemId && request.inventoryItemName && (
            <Link
              to={`/sports/inventory/${request.inventoryItemId}`}
              onClick={handleClose}
              className="mt-2 ml-1.5 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              জিনিস: {request.inventoryItemName}
            </Link>
          )}
          {request.aidCaseId && request.aidCaseTitle && (
            <Link
              to={`/social/aid/${request.aidCaseId}`}
              onClick={handleClose}
              className="mt-2 ml-1.5 inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              সাহায্য: {request.aidCaseTitle}
            </Link>
          )}
          {request.socialActivityId && request.socialActivityName && (
            <Link
              to={`/social/activities/${request.socialActivityId}`}
              onClick={handleClose}
              className="mt-2 ml-1.5 inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              কার্যক্রম: {request.socialActivityName}
            </Link>
          )}
        </div>

        {/* Reject Input */}
        {mode === 'reject' && (
          <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
            <label htmlFor="req-reject-reason" className="block text-sm font-bold text-rose-900">
              বাতিলের কারণ <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="req-reject-reason"
              rows={2}
              maxLength={FINANCE_LIMITS.VOID_REASON_MAX}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="যেমন: এই মাসে বাজেট নেই বা তথ্য অসম্পূর্ণ"
              className="w-full rounded-xl border border-rose-300 bg-white px-3.5 py-2.5 text-sm text-[#10231C]"
            />
          </div>
        )}

        {/* Pay Form */}
        {mode === 'pay' && (
          <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            {overdraftWarning !== null && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="font-bold">তহবিল ব্যালেন্সের চেয়ে বেশি খরচ!</p>
                  <p className="mt-0.5">
                    {getFundName(request.fundId)}-এর বর্তমান ব্যালেন্স{' '}
                    <strong className="tabular-nums">{formatMoney(overdraftWarning)}</strong>।
                    আপনি কি তবুও পরিশোধ করতে চান?
                  </p>
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-sm font-semibold text-[#10231C]">পেমেন্ট মাধ্যম</p>
              <div className="grid grid-cols-4 gap-2">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`tap-scale min-h-[44px] rounded-xl border text-xs font-bold ${
                      paymentMethod === pm
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : 'border-[#10231C]/12 bg-white text-[#10231C]'
                    }`}
                  >
                    {getPaymentMethodLabel(pm)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="pay-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                পরিশোধের তারিখ
              </label>
              <BanglaDateInput
                id="pay-date"
                value={payDate}
                onChange={(val) => setPayDate(val)}
                className="min-h-[48px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-sm text-[#10231C]"
              />
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-[#065F46]/12 bg-white p-3">
              {receiptDataUrl ? (
                <img
                  src={receiptDataUrl}
                  alt="রসিদ"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#065F46]">
                  <Camera className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#10231C]">
                  {receiptDataUrl ? 'রসিদের ছবি যুক্ত আছে' : 'রসিদের ছবি (ঐচ্ছিক)'}
                </p>
                <input
                  ref={receiptRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleReceiptPick}
                />
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => receiptRef.current?.click()}
                    disabled={receiptBusy || busy}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-100 px-2.5 text-xs font-semibold text-emerald-800"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{receiptBusy ? 'হচ্ছে…' : 'রসিদ তুলুন'}</span>
                  </button>
                  {receiptDataUrl && (
                    <button
                      type="button"
                      onClick={() => setReceiptDataUrl(null)}
                      className="inline-flex min-h-[38px] items-center rounded-lg bg-rose-50 px-2.5 text-xs font-semibold text-rose-700"
                    >
                      মুছুন
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Details */}
        <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/90 px-4">
          <div className="flex justify-between gap-3 py-3 text-sm">
            <span className="text-[#47635A]">তারিখ</span>
            <span className="font-semibold text-[#10231C]">{formatDateBnEn(request.date)}</span>
          </div>
          <div className="flex justify-between gap-3 py-3 text-sm">
            <span className="text-[#47635A]">তহবিল (বর্তমান ব্যালেন্স)</span>
            <span className="text-right font-semibold text-[#10231C] tabular-nums">
              {getFundName(request.fundId)} ({formatMoney(currentFundBal)})
            </span>
          </div>
          {request.personName && (
            <div className="flex justify-between gap-3 py-3 text-sm">
              <span className="text-[#47635A]">কাকে দেওয়া হবে</span>
              <span className="break-words text-right font-semibold text-[#10231C]">
                {request.personName}
              </span>
            </div>
          )}
          <div className="py-3 text-sm">
            <p className="text-[#47635A]">কারণ (কেন লাগবে)</p>
            <p className="mt-1 whitespace-pre-wrap break-words font-medium text-[#10231C]">
              {request.reason}
            </p>
          </div>
          {request.rejectReason && (
            <div className="py-3 text-sm text-rose-800">
              <p className="font-bold">বাতিলের কারণ</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{request.rejectReason}</p>
            </div>
          )}
        </div>

        {/* Attached Proof */}
        {(proofLoading || proofUrl) && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[#10231C]">সংযুক্ত কাগজ/ছবি</p>
            {proofLoading ? (
              <div className="rounded-2xl border border-[#10231C]/10 bg-white p-6 text-center text-xs text-[#47635A]">
                ছবি লোড হচ্ছে…
              </div>
            ) : proofUrl ? (
              <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
                <img
                  src={proofUrl}
                  alt="আবেদনের কাগজ"
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-full object-contain"
                />
              </div>
            ) : null}
          </div>
        )}

        {/* Full Timeline */}
        <div className="space-y-2">
          <p className="text-sm font-bold text-[#10231C]">আবেদনের ধাপ ও সময়রেখা</p>
          <div className="space-y-2.5 rounded-2xl border border-[#10231C]/8 bg-white/90 p-3.5 text-sm">
            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <p className="font-semibold text-[#10231C]">
                  আবেদন করেছেন: {request.requestedByName}
                </p>
                {request.requestedAt && (
                  <p className="text-xs text-[#47635A] tabular-nums">
                    {formatTimestampBnEn(request.requestedAt)}
                  </p>
                )}
              </div>
            </div>

            {request.approvedBy && (
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="font-semibold text-emerald-800">
                    অনুমোদন করেছেন: {request.approvedByName}
                  </p>
                  {request.approvedAt && (
                    <p className="text-xs text-[#47635A] tabular-nums">
                      {formatTimestampBnEn(request.approvedAt)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {request.rejectedBy && (
              <div className="flex items-start gap-2.5">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div className="min-w-0">
                  <p className="font-semibold text-rose-800">
                    বাতিল করেছেন: {request.rejectedByName}
                  </p>
                  {request.rejectReason && (
                    <p className="text-xs text-rose-700">কারণ: {request.rejectReason}</p>
                  )}
                  {request.rejectedAt && (
                    <p className="text-xs text-[#47635A] tabular-nums">
                      {formatTimestampBnEn(request.rejectedAt)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {request.paidBy && (
              <div className="flex items-start gap-2.5">
                <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="font-semibold text-emerald-800">
                    পরিশোধ করেছেন: {request.paidByName} ({getPaymentMethodLabel(request.paymentMethod)})
                  </p>
                  {request.paidAt && (
                    <p className="text-xs text-[#47635A] tabular-nums">
                      {formatTimestampBnEn(request.paidAt)}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
