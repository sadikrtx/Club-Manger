import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  HeartHandshake,
  Paperclip,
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
  let circleClass = 'bg-[#ECFDF5] text-[#059669]';
  if (entry.type === MoneyEntryType.EXPENSE) {
    Icon = ArrowUpRight;
    circleClass = 'bg-rose-50 text-rose-700';
  } else if (entry.type === MoneyEntryType.TRANSFER) {
    Icon = ArrowLeftRight;
    circleClass = 'bg-[#F3F6F5] text-[#47635A]';
  } else if (entry.type === MoneyEntryType.DONATION) {
    Icon = HeartHandshake;
  } else if (entry.type === MoneyEntryType.CHANDA) {
    Icon = Wallet;
  }

  if (isVoided) {
    circleClass = 'bg-[#F3F6F5] text-[#47635A]/60';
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
    ? 'text-[#47635A] line-through'
    : direction === 'in'
      ? 'text-[#059669]'
      : direction === 'out'
        ? 'text-rose-700'
        : 'text-[#47635A]';

  const contextLabel =
    entry.eventName ||
    (entry.matchName ? `ম্যাচ: ${entry.matchName}` : '') ||
    (entry.inventoryItemName ? `জিনিস: ${entry.inventoryItemName}` : '') ||
    (entry.aidCaseTitle ? `সাহায্য: ${entry.aidCaseTitle}` : '') ||
    (entry.socialActivityName ? `কার্যক্রম: ${entry.socialActivityName}` : '');

  return (
    <button
      type="button"
      onClick={onClick}
      className="list-card tap-scale flex w-full items-center gap-3 rounded-[18px] p-3.5 text-left transition-colors hover:border-[#059669]/30"
    >
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${circleClass}`}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className={`truncate text-sm font-semibold ${
              isVoided ? 'text-[#47635A] line-through' : 'text-[#10231C]'
            }`}
          >
            {title}
          </p>
          {entry.hasReceipt && (
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-[#47635A]" aria-label="রসিদ যুক্ত আছে" />
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-[#47635A]">
          {entry.type === MoneyEntryType.TRANSFER ? meta.shortLabel : fundName}
          {' · '}
          {formatDateBnEn(entry.date)}
          {isVoided ? ' · বাতিল' : ''}
          {!isVoided && entry.type === MoneyEntryType.EXPENSE && entry.isPresidentDirectExpense
            ? ' · সরাসরি খরচ'
            : ''}
          {contextLabel ? ` · ${contextLabel}` : ''}
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p className={`text-sm font-bold tabular-nums sm:text-base ${amountColor}`}>
          {formatSignedMoney(entry.amount, direction)}
        </p>
        <p className="text-[11px] text-[#47635A]">
          {getPaymentMethodLabel(entry.paymentMethod)}
        </p>
      </div>
    </button>
  );
}
