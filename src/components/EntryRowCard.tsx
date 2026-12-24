import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  HeartHandshake,
  Paperclip,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatDateBnEn, formatSignedMoney } from '../lib/finance';
import {
  ENTRY_TYPE_META,
  MoneyEntryStatus,
  MoneyEntryType,
  getPaymentMethodLabel,
  type MoneyEntryRecord,
} from '../types/finance';

interface EntryRowCardProps {
  entry: MoneyEntryRecord;
  fundName: string;
  toFundName?: string;
  contextFundId?: string;
  onClick: () => void;
}

export function EntryRowCard({
  entry,
  fundName,
  toFundName,
  contextFundId,
  onClick,
}: EntryRowCardProps) {
  const { isCommittee } = useFinance();
  const isVoided = entry.status === MoneyEntryStatus.VOIDED;
  const meta = ENTRY_TYPE_META[entry.type];

  let direction: 'in' | 'out' | 'neutral' = 'in';
  if (entry.type === MoneyEntryType.EXPENSE) {
    direction = 'out';
  } else if (entry.type === MoneyEntryType.TRANSFER) {
    if (contextFundId) {
      direction = entry.fundId === contextFundId ? 'out' : 'in';
    } else {
      direction = 'neutral';
    }
  }

  let Icon = ArrowDownLeft;
  let circleClass = 'bg-emerald-100 text-emerald-700';
  if (entry.type === MoneyEntryType.EXPENSE) {
    Icon = ArrowUpRight;
    circleClass = 'bg-rose-100 text-rose-700';
  } else if (entry.type === MoneyEntryType.TRANSFER) {
    Icon = ArrowLeftRight;
    circleClass = 'bg-blue-100 text-blue-700';
  } else if (entry.type === MoneyEntryType.DONATION) {
    Icon = HeartHandshake;
    circleClass = 'bg-teal-100 text-teal-700';
  } else if (entry.type === MoneyEntryType.CHANDA) {
    Icon = Wallet;
    circleClass = 'bg-sky-100 text-sky-700';
  } else if (entry.type === MoneyEntryType.OPENING) {
    Icon = Sparkles;
    circleClass = 'bg-emerald-100 text-emerald-700';
  }

  if (isVoided) {
    circleClass = 'bg-slate-200 text-slate-600';
  }

  const displayPersonName =
    entry.donorAnonymous && !isCommittee ? 'নাম প্রকাশে অনিচ্ছুক' : entry.personName;

  const title =
    entry.type === MoneyEntryType.TRANSFER
      ? `${fundName} → ${toFundName || ''}`
      : displayPersonName
        ? `${entry.category} · ${displayPersonName}`
        : entry.category;

  const amountColor = isVoided
    ? 'text-slate-500 line-through'
    : direction === 'in'
      ? 'text-emerald-700'
      : direction === 'out'
        ? 'text-rose-700'
        : 'text-blue-700';

  return (
    <button
      type="button"
      onClick={onClick}
      className="list-card tap-scale flex w-full items-center gap-3 rounded-[20px] p-3.5 text-left hover:bg-white"
    >
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${circleClass}`}
      >
        <Icon className="h-5 w-5" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className={`truncate text-sm font-bold ${
              isVoided ? 'text-slate-500 line-through' : 'text-[#10231C]'
            }`}
          >
            {title}
          </p>
          {entry.hasReceipt && (
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-[#47635A]" aria-label="রসিদ যুক্ত আছে" />
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#47635A]">
          <span>
            {entry.type === MoneyEntryType.TRANSFER ? meta.shortLabel : fundName}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatDateBnEn(entry.date)}</span>
          {isVoided && (
            <span className="ml-1 inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
              বাতিল
            </span>
          )}
          {entry.type === MoneyEntryType.EXPENSE && entry.isPresidentDirectExpense && (
            <span className="ml-0.5 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
              সভাপতির সরাসরি খরচ
            </span>
          )}
          {entry.eventId && entry.eventName && (
            <span className="ml-0.5 inline-flex max-w-[140px] truncate rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
              {entry.eventName}
            </span>
          )}
          {entry.matchId && entry.matchName && (
            <span className="ml-0.5 inline-flex max-w-[140px] truncate rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 text-[10px] font-bold text-orange-800">
              ম্যাচ: {entry.matchName}
            </span>
          )}
          {entry.inventoryItemId && entry.inventoryItemName && (
            <span className="ml-0.5 inline-flex max-w-[140px] truncate rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 text-[10px] font-bold text-orange-800">
              জিনিস: {entry.inventoryItemName}
            </span>
          )}
          {entry.aidCaseId && entry.aidCaseTitle && (
            <span className="ml-0.5 inline-flex max-w-[150px] truncate rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
              সাহায্য: {entry.aidCaseTitle}
            </span>
          )}
          {entry.socialActivityId && entry.socialActivityName && (
            <span className="ml-0.5 inline-flex max-w-[150px] truncate rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
              কার্যক্রম: {entry.socialActivityName}
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 text-right">
        <p className={`text-sm font-bold tabular-nums sm:text-base ${amountColor}`}>
          {formatSignedMoney(entry.amount, direction)}
        </p>
        <p className="text-[11px] font-medium text-[#47635A]">
          {getPaymentMethodLabel(entry.paymentMethod)}
        </p>
      </div>
    </button>
  );
}
