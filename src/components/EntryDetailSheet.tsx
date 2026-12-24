import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, History, Pencil, Printer } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { PrintableReceiptSheet } from './PrintableReceiptSheet';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { getSaveErrorMessage } from '../lib/errors';
import {
  formatDateBnEn,
  formatMoney,
  formatMonthLabel,
  formatTimestampBnEn,
} from '../lib/finance';
import {
  ENTRY_TYPE_META,
  FINANCE_LIMITS,
  MoneyEntryStatus,
  MoneyEntryType,
  getPaymentMethodLabel,
  type MoneyEntryRecord,
} from '../types/finance';

interface EntryDetailSheetProps {
  entry: MoneyEntryRecord | null;
  open: boolean;
  onClose: () => void;
  onEdit: (entry: MoneyEntryRecord, receiptUrl: string | null) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function EntryDetailSheet({
  entry,
  open,
  onClose,
  onEdit,
  onToast,
}: EntryDetailSheetProps) {
  const { clubProfile } = useAuth();
  const { audits, receiptMap, getFundName, canManageFinance, isPresident, isCommittee, voidEntry } =
    useFinance();

  const [voidMode, setVoidMode] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidBusy, setVoidBusy] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  const entryAudits = useMemo(
    () => (entry ? audits.filter((a) => a.entryId === entry.id) : []),
    [audits, entry],
  );

  if (!entry) return null;

  const isVoided = entry.status === MoneyEntryStatus.VOIDED;
  const meta = ENTRY_TYPE_META[entry.type];
  const receiptUrl = entry.hasReceipt ? receiptMap[entry.id] || null : null;

  const handleClose = () => {
    if (voidBusy) return;
    setVoidMode(false);
    setVoidReason('');
    setVoidError(null);
    onClose();
  };

  const handleConfirmVoid = async () => {
    if (!voidReason.trim()) {
      setVoidError('বাতিল করার কারণ লিখুন।');
      return;
    }
    setVoidBusy(true);
    setVoidError(null);
    try {
      await voidEntry(entry, voidReason);
      setVoidMode(false);
      setVoidReason('');
      onToast('success', 'লেনদেনটি বাতিল করা হয়েছে।');
      onClose();
    } catch (err) {
      setVoidError(getSaveErrorMessage(err));
    } finally {
      setVoidBusy(false);
    }
  };

  return (
    <>
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="লেনদেনের বিবরণ"
      subtitle={meta.label}
      footer={
        voidMode ? (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setVoidMode(false);
                setVoidError(null);
              }}
              disabled={voidBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmVoid()}
              disabled={voidBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {voidBusy ? 'বাতিল হচ্ছে…' : 'বাতিল নিশ্চিত করুন'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#059669]/25 bg-emerald-50 px-4 text-sm font-bold text-[#065F46] hover:bg-emerald-100"
            >
              <Printer className="h-4 w-4" />
              <span>রসিদ প্রিন্ট / PDF</span>
            </button>
            {!isVoided && (canManageFinance || isPresident) && (
              <div className={`grid gap-3 ${isPresident ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {canManageFinance && (
                  <button
                    type="button"
                    onClick={() => onEdit(entry, receiptUrl)}
                    className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>সম্পাদনা করুন</span>
                  </button>
                )}
                {isPresident && (
                  <button
                    type="button"
                    onClick={() => setVoidMode(true)}
                    className="tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Ban className="h-4 w-4" />
                    <span>বাতিল করুন</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )
      }
    >
      <div className="space-y-4 pb-2">
        {/* Amount banner */}
        <div
          className={`rounded-2xl p-4 text-center ${
            isVoided
              ? 'bg-slate-100 text-slate-600'
              : entry.type === MoneyEntryType.EXPENSE
                ? 'bg-rose-50 text-rose-800'
                : entry.type === MoneyEntryType.TRANSFER
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-emerald-50 text-[#065F46]'
          }`}
        >
          <p className="text-xs font-semibold">{meta.label}</p>
          <p className={`mt-1 text-3xl font-bold tabular-nums ${isVoided ? 'line-through' : ''}`}>
            {formatMoney(entry.amount)}
          </p>
          {isVoided && (
            <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-0.5 text-xs font-bold text-rose-700">
              <Ban className="h-3.5 w-3.5" />
              <span>বাতিল</span>
            </div>
          )}
          {entry.type === MoneyEntryType.EXPENSE && entry.isPresidentDirectExpense && (
            <div className="mt-2 inline-flex items-center rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-900">
              সভাপতির সরাসরি খরচ
            </div>
          )}
          {entry.requestId && (
            <div className="mt-2 inline-flex items-center rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-900">
              অনুমোদিত খরচের আবেদন থেকে পরিশোধিত
            </div>
          )}
          {entry.eventId && entry.eventName && (
            <div className="mt-2">
              <Link
                to={`/events/${entry.eventId}`}
                onClick={handleClose}
                className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                অনুষ্ঠান: {entry.eventName}
              </Link>
            </div>
          )}
          {entry.matchId && entry.matchName && (
            <div className="mt-2">
              <Link
                to={`/sports/matches/${entry.matchId}`}
                onClick={handleClose}
                className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                ম্যাচ: {entry.matchName}
              </Link>
            </div>
          )}
          {entry.inventoryItemId && entry.inventoryItemName && (
            <div className="mt-2">
              <Link
                to={`/sports/inventory/${entry.inventoryItemId}`}
                onClick={handleClose}
                className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                জিনিস: {entry.inventoryItemName}
              </Link>
            </div>
          )}
          {entry.aidCaseId && entry.aidCaseTitle && (
            <div className="mt-2">
              <Link
                to={`/social/aid/${entry.aidCaseId}`}
                onClick={handleClose}
                className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                সাহায্যের কেস: {entry.aidCaseTitle}
              </Link>
            </div>
          )}
          {entry.socialActivityId && entry.socialActivityName && (
            <div className="mt-2">
              <Link
                to={`/social/activities/${entry.socialActivityId}`}
                onClick={handleClose}
                className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                কার্যক্রম: {entry.socialActivityName}
              </Link>
            </div>
          )}
        </div>

        {isVoided && isCommittee && entry.voidReason && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <p className="font-bold">বাতিলের কারণ:</p>
            <p className="mt-0.5">{entry.voidReason}</p>
          </div>
        )}

        {voidMode && (
          <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
            <label htmlFor="void-reason" className="block text-sm font-bold text-rose-900">
              বাতিল করার কারণ <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="void-reason"
              rows={2}
              maxLength={FINANCE_LIMITS.VOID_REASON_MAX}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="যেমন: ভুল পরিমাণ লেখা হয়েছিল"
              className="w-full rounded-xl border border-rose-300 bg-white px-3.5 py-2.5 text-sm text-[#10231C]"
            />
            {voidError && <p className="text-xs font-semibold text-rose-700">{voidError}</p>}
          </div>
        )}

        {/* Details */}
        <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/85 px-4">
          <div className="flex justify-between gap-3 py-3 text-sm">
            <span className="text-[#47635A]">তারিখ</span>
            <span className="font-semibold text-[#10231C]">{formatDateBnEn(entry.date)}</span>
          </div>
          <div className="flex justify-between gap-3 py-3 text-sm">
            <span className="text-[#47635A]">তহবিল</span>
            <span className="text-right font-semibold text-[#10231C]">
              {entry.type === MoneyEntryType.TRANSFER
                ? `${getFundName(entry.fundId)} → ${getFundName(entry.toFundId)}`
                : getFundName(entry.fundId)}
            </span>
          </div>
          <div className="flex justify-between gap-3 py-3 text-sm">
            <span className="text-[#47635A]">খাত</span>
            <span className="font-semibold text-[#10231C]">{entry.category}</span>
          </div>
          {entry.chandaMonth && (
            <div className="flex justify-between gap-3 py-3 text-sm">
              <span className="text-[#47635A]">চাঁদার মাস</span>
              <span className="font-semibold text-[#10231C]">
                {formatMonthLabel(entry.chandaMonth)}
              </span>
            </div>
          )}
          {entry.personName && (
            <div className="flex justify-between gap-3 py-3 text-sm">
              <span className="text-[#47635A]">
                {entry.type === MoneyEntryType.EXPENSE ? 'কাকে' : 'কার কাছ থেকে'}
              </span>
              <span className="break-words text-right font-semibold text-[#10231C]">
                {entry.donorAnonymous && !isCommittee
                  ? 'নাম প্রকাশে অনিচ্ছুক'
                  : entry.personName}
                {entry.donorAnonymous && isCommittee && (
                  <span className="ml-1.5 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    নাম গোপন
                  </span>
                )}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-3 py-3 text-sm">
            <span className="text-[#47635A]">পেমেন্ট মাধ্যম</span>
            <span className="font-semibold text-[#10231C]">
              {getPaymentMethodLabel(entry.paymentMethod)}
            </span>
          </div>
          <div className="flex justify-between gap-3 py-3 text-sm">
            <span className="text-[#47635A]">এন্ট্রি করেছেন</span>
            <span className="text-right font-semibold text-[#10231C]">
              {entry.createdByName}
            </span>
          </div>
          {entry.note && (
            <div className="py-3 text-sm">
              <p className="text-[#47635A]">নোট</p>
              <p className="mt-1 whitespace-pre-wrap break-words font-medium text-[#10231C]">
                {entry.note}
              </p>
            </div>
          )}
        </div>

        {/* Receipt Photo */}
        {receiptUrl && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[#10231C]">রসিদের ছবি</p>
            <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
              <img
                src={receiptUrl}
                alt="লেনদেনের রসিদ"
                referrerPolicy="no-referrer"
                className="max-h-72 w-full object-contain"
              />
            </div>
          </div>
        )}

        {/* Audit History (committee-only — hides who voided/edited from regular members) */}
        {isCommittee && entryAudits.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#10231C]">
              <History className="h-4 w-4 text-[#47635A]" />
              <span>পরিবর্তনের ইতিহাস</span>
            </div>
            <div className="space-y-2">
              {entryAudits.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-[#10231C]/8 bg-white/80 px-3.5 py-2.5 text-xs text-[#47635A]"
                >
                  <p className="font-semibold text-[#10231C]">{a.summary}</p>
                  <p className="mt-0.5">
                    {a.actorName}
                    {a.createdAt ? ` · ${formatTimestampBnEn(a.createdAt)}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
    <PrintableReceiptSheet
      receipt={
        printOpen
          ? {
              receiptNumber: entry.id.slice(0, 10).toUpperCase(),
              title: entry.category || meta.label,
              memberName: entry.personName || undefined,
              amount: entry.amount,
              date: entry.date,
              paymentMethod: entry.paymentMethod,
              category: entry.chandaMonth
                ? `${meta.label} (${formatMonthLabel(entry.chandaMonth)})`
                : meta.label,
              fundName: getFundName(entry.fundId),
              note: entry.note || undefined,
              collectedBy: entry.createdByName || undefined,
              clubNameBn: clubProfile?.nameBn,
              clubNameEn: clubProfile?.nameEn,
            }
          : null
      }
      onClose={() => setPrintOpen(false)}
    />
    </>
  );
}
