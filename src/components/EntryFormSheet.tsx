import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Camera, Plus, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMoney, getCurrentMonth } from '../lib/finance';
import { compressImageToDataUrl } from '../lib/image';
import { getTodayIso, toEnglishDigits } from '../lib/members';
import { MemberStatus } from '../types/club';
import {
  ENTRY_TYPE_META,
  FINANCE_LIMITS,
  MoneyEntryType,
  PAYMENT_METHODS,
  getPaymentMethodLabel,
  type MoneyEntryFormInput,
  type MoneyEntryRecord,
  type PaymentMethod,
} from '../types/finance';
import {
  EVENT_EXPENSE_CATEGORIES,
  EVENT_INCOME_CATEGORIES,
} from '../types/event';
import {
  SPORTS_EXPENSE_CATEGORIES,
  SPORTS_INCOME_CATEGORIES,
} from '../types/sports';
import {
  TOURNAMENT_EXPENSE_CATEGORIES,
  TOURNAMENT_INCOME_CATEGORIES,
} from '../types/tournament';
import { BanglaDateInput } from './BanglaDateInput';

interface EntryFormSheetProps {
  open: boolean;
  onClose: () => void;
  initialType?: MoneyEntryType;
  editingEntry?: MoneyEntryRecord | null;
  initialReceiptUrl?: string | null;
  defaultFundId?: string;
  presetMemberId?: string;
  presetChandaMonth?: string;
  presetAmount?: number;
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
  presetTournamentTeamId?: string;
  presetTournamentTeamName?: string;
  presetCategory?: string;
  presetPersonName?: string;
  presetNote?: string;
  requireNote?: boolean;
  onSaved: (message: string) => void;
}

const CREATABLE_TYPES: MoneyEntryType[] = [
  MoneyEntryType.INCOME,
  MoneyEntryType.EXPENSE,
  MoneyEntryType.DONATION,
  MoneyEntryType.CHANDA,
  MoneyEntryType.TRANSFER,
];

export function EntryFormSheet({
  open,
  onClose,
  initialType = MoneyEntryType.INCOME,
  editingEntry = null,
  initialReceiptUrl = null,
  defaultFundId,
  presetMemberId,
  presetChandaMonth,
  presetAmount,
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
  presetTournamentTeamId,
  presetTournamentTeamName,
  presetCategory,
  presetPersonName,
  presetNote,
  requireNote = false,
  onSaved,
}: EntryFormSheetProps) {
  const {
    funds,
    totals,
    incomeCategories,
    expenseCategories,
    chandaSettings,
    approvalThreshold,
    isCashier,
    isPresident,
    addCategory,
    createEntry,
    updateEntry,
  } = useFinance();
  const { members } = useMembers();

  const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);

  const [type, setType] = useState<MoneyEntryType>(initialType);
  const [amountStr, setAmountStr] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [fundId, setFundId] = useState('main');
  const [toFundId, setToFundId] = useState('sports');
  const [category, setCategory] = useState('');
  const [personName, setPersonName] = useState('');
  const [memberId, setMemberId] = useState('');
  const [chandaMonth, setChandaMonth] = useState(getCurrentMonth());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [donorAnonymous, setDonorAnonymous] = useState(false);
  const [note, setNote] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptChanged, setReceiptChanged] = useState(false);
  const [receiptRemoved, setReceiptRemoved] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);

  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overdraftWarning, setOverdraftWarning] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      setType(editingEntry.type);
      setAmountStr(String(editingEntry.amount));
      setDate(editingEntry.date);
      setFundId(editingEntry.fundId);
      setToFundId(editingEntry.toFundId || (editingEntry.fundId === 'main' ? 'sports' : 'main'));
      setCategory(editingEntry.category);
      setPersonName(editingEntry.personName);
      setMemberId(editingEntry.memberId);
      setChandaMonth(editingEntry.chandaMonth || getCurrentMonth());
      setPaymentMethod(editingEntry.paymentMethod);
      setDonorAnonymous(Boolean(editingEntry.donorAnonymous));
      setNote(editingEntry.note);
      setReceiptDataUrl(initialReceiptUrl || null);
    } else {
      const firstFund =
        defaultFundId ||
        (initialType === MoneyEntryType.CHANDA && chandaSettings?.fundId
          ? chandaSettings.fundId
          : funds[0]?.id || 'main');
      const altFund = funds.find((f) => f.id !== firstFund)?.id || 'sports';

      setType(initialType);
      setAmountStr(presetAmount && presetAmount > 0 ? String(presetAmount) : '');
      setDate(getTodayIso());
      setFundId(firstFund);
      setToFundId(altFund);
      const isEventTagged = Boolean(presetEventId);
      const isMatchTagged = Boolean(presetMatchId);
      const isSocialTagged = Boolean(presetAidCaseId || presetSocialActivityId);
      const isTournamentTagged = Boolean(presetTournamentId);
      setCategory(
        presetCategory
          ? presetCategory
          : initialType === MoneyEntryType.EXPENSE
            ? isTournamentTagged
              ? 'টুর্নামেন্ট খরচ'
              : isMatchTagged
                ? 'খেলাধুলা'
                : isEventTagged
                  ? 'অনুষ্ঠান'
                  : isSocialTagged
                    ? 'সামাজিক কাজ'
                    : expenseCategories[0] || 'অন্যান্য খরচ'
            : initialType === MoneyEntryType.INCOME
              ? isTournamentTagged
                ? presetTournamentTeamId
                  ? 'এন্ট্রি ফি'
                  : 'খেলা'
                : isMatchTagged
                  ? 'খেলা'
                  : isEventTagged || isSocialTagged
                    ? 'অনুদান'
                    : incomeCategories[2] || 'অন্যান্য আয়'
              : ENTRY_TYPE_META[initialType].label,
      );
      const linkedMember = presetMemberId
        ? members.find((m) => m.id === presetMemberId)
        : undefined;
      setMemberId(presetMemberId || '');
      setPersonName(
        presetPersonName
          ? presetPersonName
          : linkedMember
            ? linkedMember.name
            : presetTournamentTeamName || '',
      );
      setChandaMonth(presetChandaMonth || getCurrentMonth());
      setPaymentMethod('Cash');
      setDonorAnonymous(false);
      setNote(presetNote || '');
      setReceiptDataUrl(null);
    }
    setReceiptChanged(false);
    setReceiptRemoved(false);
    setReceiptBusy(false);
    setAddingCat(false);
    setNewCatName('');
    setSaving(false);
    setError(null);
    setOverdraftWarning(null);
  }, [
    open,
    editingEntry,
    initialType,
    initialReceiptUrl,
    defaultFundId,
    presetMemberId,
    presetChandaMonth,
    presetAmount,
    presetEventId,
    presetMatchId,
    presetAidCaseId,
    presetSocialActivityId,
    presetTournamentId,
    presetTournamentTeamId,
    presetTournamentTeamName,
    presetCategory,
    presetPersonName,
    presetNote,
    chandaSettings?.fundId,
  ]);

  const handleTypeSwitch = (nextType: MoneyEntryType) => {
    setType(nextType);
    setOverdraftWarning(null);
    setError(null);
    const isEventTagged = Boolean(editingEntry?.eventId || presetEventId);
    const isMatchTagged = Boolean(editingEntry?.matchId || presetMatchId);
    if (nextType === MoneyEntryType.EXPENSE) {
      setCategory(
        isMatchTagged
          ? 'খেলাধুলা'
          : isEventTagged
            ? 'অনুষ্ঠান'
            : expenseCategories[0] || 'অন্যান্য খরচ',
      );
    } else if (nextType === MoneyEntryType.INCOME) {
      setCategory(
        isMatchTagged
          ? 'খেলা'
          : isEventTagged
            ? 'অনুদান'
            : incomeCategories[2] || 'অন্যান্য আয়',
      );
    } else {
      setCategory(ENTRY_TYPE_META[nextType].label);
    }
    if (nextType === MoneyEntryType.CHANDA && chandaSettings?.fundId) {
      setFundId(chandaSettings.fundId);
    }
    if (nextType === MoneyEntryType.TRANSFER && toFundId === fundId) {
      const alt = funds.find((f) => f.id !== fundId)?.id;
      if (alt) setToFundId(alt);
    }
  };

  const handleAddCategory = async () => {
    const clean = newCatName.trim();
    if (!clean) return;
    setCatBusy(true);
    try {
      const kind = type === MoneyEntryType.EXPENSE ? 'expense' : 'income';
      await addCategory(clean, kind);
      setCategory(clean);
      setNewCatName('');
      setAddingCat(false);
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setCatBusy(false);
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
      setReceiptChanged(true);
      setReceiptRemoved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'রসিদের ছবিটি নেওয়া যায়নি।');
    } finally {
      setReceiptBusy(false);
    }
  };

  const parseAmount = (): number => {
    const cleaned = toEnglishDigits(amountStr).replace(/,/g, '').trim();
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : NaN;
  };

  // Compute available balance in fundId (if editing an existing entry from the same fund, add back its old effect)
  const getEffectiveFundBalance = (targetFundId: string): number => {
    let bal = totals.fundSummaries[targetFundId]?.balance ?? 0;
    if (editingEntry && editingEntry.status === 'active') {
      if (editingEntry.type === MoneyEntryType.EXPENSE && editingEntry.fundId === targetFundId) {
        bal += editingEntry.amount;
      } else if (editingEntry.type === MoneyEntryType.TRANSFER) {
        if (editingEntry.fundId === targetFundId) bal += editingEntry.amount;
        if (editingEntry.toFundId === targetFundId) bal -= editingEntry.amount;
      }
    }
    return bal;
  };

  const commitSave = async (parsedAmount: number) => {
    setSaving(true);
    setError(null);
    const input: MoneyEntryFormInput = {
      type,
      amount: parsedAmount,
      date,
      fundId,
      toFundId: type === MoneyEntryType.TRANSFER ? toFundId : '',
      category,
      personName,
      memberId,
      chandaMonth: type === MoneyEntryType.CHANDA ? chandaMonth : '',
      paymentMethod,
      note,
      receiptDataUrl: receiptRemoved ? null : receiptDataUrl,
      receiptChanged,
      receiptRemoved,
      ...(editingEntry
        ? editingEntry.eventId
          ? { eventId: editingEntry.eventId, eventName: editingEntry.eventName || '' }
          : {}
        : presetEventId
          ? { eventId: presetEventId, eventName: presetEventName || '' }
          : {}),
      ...(editingEntry
        ? editingEntry.matchId
          ? { matchId: editingEntry.matchId, matchName: editingEntry.matchName || '' }
          : {}
        : presetMatchId
          ? { matchId: presetMatchId, matchName: presetMatchName || '' }
          : {}),
      ...(editingEntry
        ? editingEntry.aidCaseId
          ? {
              aidCaseId: editingEntry.aidCaseId,
              aidCaseTitle: editingEntry.aidCaseTitle || '',
              donorAnonymous: type === MoneyEntryType.DONATION ? donorAnonymous : Boolean(editingEntry.donorAnonymous),
            }
          : {}
        : presetAidCaseId
          ? {
              aidCaseId: presetAidCaseId,
              aidCaseTitle: presetAidCaseTitle || '',
              donorAnonymous: type === MoneyEntryType.DONATION ? donorAnonymous : false,
            }
          : {}),
      ...(editingEntry
        ? editingEntry.socialActivityId
          ? {
              socialActivityId: editingEntry.socialActivityId,
              socialActivityName: editingEntry.socialActivityName || '',
            }
          : {}
        : presetSocialActivityId
          ? {
              socialActivityId: presetSocialActivityId,
              socialActivityName: presetSocialActivityName || '',
            }
          : {}),
      ...(editingEntry
        ? editingEntry.tournamentId
          ? {
              tournamentId: editingEntry.tournamentId,
              tournamentName: editingEntry.tournamentName || '',
              tournamentTeamId: editingEntry.tournamentTeamId || '',
              tournamentTeamName: editingEntry.tournamentTeamName || '',
            }
          : {}
        : presetTournamentId
          ? {
              tournamentId: presetTournamentId,
              tournamentName: presetTournamentName || '',
              tournamentTeamId: presetTournamentTeamId || '',
              tournamentTeamName: presetTournamentTeamName || '',
            }
          : {}),
    };

    try {
      if (editingEntry) {
        await updateEntry(editingEntry, input);
        onSaved('লেনদেন হালনাগাদ করা হয়েছে।');
      } else {
        await createEntry(input);
        onSaved(`${ENTRY_TYPE_META[type].label} সংরক্ষণ করা হয়েছে (${formatMoney(parsedAmount)})।`);
      }
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = parseAmount();
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('অনুগ্রহ করে 0-এর চেয়ে বড় সঠিক পরিমাণ লিখুন।');
      return;
    }
    if (!date) {
      setError('তারিখ নির্বাচন করুন।');
      return;
    }
    if (type === MoneyEntryType.TRANSFER) {
      if (!toFundId || toFundId === fundId) {
        setError('দুটি আলাদা তহবিল নির্বাচন করুন।');
        return;
      }
      const available = getEffectiveFundBalance(fundId);
      if (parsed > available) {
        setError(
          `এই তহবিলে পর্যাপ্ত ব্যালেন্স নেই। বর্তমান ব্যালেন্স: ${formatMoney(available)}।`,
        );
        return;
      }
    }
    if (type === MoneyEntryType.CHANDA && !memberId) {
      setError('অনুগ্রহ করে সদস্য নির্বাচন করুন।');
      return;
    }
    if (type === MoneyEntryType.DONATION && !personName.trim()) {
      setError('অনুগ্রহ করে দাতার নাম লিখুন।');
      return;
    }
    if (type === MoneyEntryType.EXPENSE) {
      if (!editingEntry && isCashier && parsed > approvalThreshold) {
        setError(
          `এই খরচ অনুমোদনের সীমা (${formatMoney(approvalThreshold)}) ছাড়িয়ে গেছে। সরাসরি এন্ট্রি করা যাবে না — অনুগ্রহ করে "খরচের আবেদন" পাঠান।`,
        );
        return;
      }
      const available = getEffectiveFundBalance(fundId);
      if (parsed > available && overdraftWarning === null) {
        setOverdraftWarning(available);
        return;
      }
    }

    if (requireNote && !note.trim()) {
      setError('সম্পন্ন অনুষ্ঠানের এন্ট্রির জন্য নোট লেখা বাধ্যতামূলক।');
      return;
    }

    setOverdraftWarning(null);
    await commitSave(parsed);
  };

  const isEventTagged = Boolean(editingEntry?.eventId || presetEventId);
  const activeEventName = editingEntry?.eventName || presetEventName || '';
  const isMatchTagged = Boolean(editingEntry?.matchId || presetMatchId);
  const activeMatchName = editingEntry?.matchName || presetMatchName || '';
  const isTournamentTagged = Boolean(editingEntry?.tournamentId || presetTournamentId);
  const activeTournamentName = editingEntry?.tournamentName || presetTournamentName || '';
  const activeTournamentTeamName =
    editingEntry?.tournamentTeamName || presetTournamentTeamName || '';
  const availableCategories =
    type === MoneyEntryType.EXPENSE
      ? isTournamentTagged
        ? Array.from(new Set([...TOURNAMENT_EXPENSE_CATEGORIES, ...expenseCategories]))
        : isMatchTagged
          ? Array.from(new Set([...SPORTS_EXPENSE_CATEGORIES, ...expenseCategories]))
          : isEventTagged
            ? Array.from(new Set(['অনুষ্ঠান', ...EVENT_EXPENSE_CATEGORIES, ...expenseCategories]))
            : expenseCategories
      : isTournamentTagged
        ? Array.from(new Set([...TOURNAMENT_INCOME_CATEGORIES, ...incomeCategories]))
        : isMatchTagged
          ? Array.from(new Set([...SPORTS_INCOME_CATEGORIES, ...incomeCategories]))
          : isEventTagged
            ? Array.from(new Set([...EVENT_INCOME_CATEGORIES, ...incomeCategories]))
            : incomeCategories;
  const previewReceipt = receiptRemoved ? null : receiptDataUrl;
  const title = editingEntry
    ? 'লেনদেন সম্পাদনা'
    : type === MoneyEntryType.TRANSFER
      ? 'তহবিল স্থানান্তর'
      : type === MoneyEntryType.CHANDA
        ? 'চাঁদা আদায়'
        : type === MoneyEntryType.DONATION
          ? 'অনুদান যোগ করুন'
          : type === MoneyEntryType.EXPENSE
            ? 'ব্যয় যোগ করুন'
            : 'আয় যোগ করুন';

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving && !receiptBusy) onClose();
      }}
      size="lg"
      title={title}
      subtitle="সব তথ্য যাচাই করে সংরক্ষণ করুন।"
      footer={
        overdraftWarning !== null ? (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setOverdraftWarning(null)}
              disabled={saving}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              onClick={() => void commitSave(parseAmount())}
              disabled={saving}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'তবুও সংরক্ষণ করুন'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || receiptBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="money-entry-form"
              disabled={saving || receiptBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        )
      }
    >
      <form id="money-entry-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {error && (
          <div
            role="alert"
            className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <p>{error}</p>
            {isCashier && type === MoneyEntryType.EXPENSE && !editingEntry && parseAmount() > approvalThreshold && (
              <Link
                to="/finance/approvals"
                onClick={onClose}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white"
              >
                খরচের আবেদন পাঠান
              </Link>
            )}
          </div>
        )}

        {isEventTagged && activeEventName && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-semibold text-rose-900">
            অনুষ্ঠানের সাথে যুক্ত: <span className="font-bold">{activeEventName}</span>
          </div>
        )}
        {isMatchTagged && activeMatchName && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            ম্যাচের সাথে যুক্ত: <span className="font-bold">{activeMatchName}</span>
          </div>
        )}
        {isTournamentTagged && activeTournamentName && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            টুর্নামেন্টের সাথে যুক্ত:{' '}
            <span className="font-bold">{activeTournamentName}</span>
            {activeTournamentTeamName ? (
              <span> · দল: <span className="font-bold">{activeTournamentTeamName}</span></span>
            ) : null}
          </div>
        )}
        {Boolean(editingEntry?.aidCaseId || presetAidCaseId) && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-semibold text-rose-900">
            সাহায্যের কেসের সাথে যুক্ত:{' '}
            <span className="font-bold">{editingEntry?.aidCaseTitle || presetAidCaseTitle}</span>
          </div>
        )}
        {Boolean(editingEntry?.socialActivityId || presetSocialActivityId) && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-semibold text-rose-900">
            সামাজিক কার্যক্রমের সাথে যুক্ত:{' '}
            <span className="font-bold">{editingEntry?.socialActivityName || presetSocialActivityName}</span>
          </div>
        )}

        {type === MoneyEntryType.EXPENSE && !editingEntry && isPresident && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs font-semibold leading-relaxed text-amber-900">
            {approvalThreshold === 0
              ? 'নিয়ম: সব খরচেই অনুমোদন নীতি প্রযোজ্য। সভাপতি হিসেবে এই খরচটি সরাসরি অনুমোদিত ও অডিট লগড হবে এবং রিপোর্টে "সভাপতির সরাসরি খরচ" ব্যাজ দেখা যাবে।'
              : `নিয়ম: ${formatMoney(approvalThreshold)}-এর বেশি খরচে অনুমোদন নীতি প্রযোজ্য। সভাপতির সরাসরি এন্ট্রিগুলো অডিট লগড হয়ে "সভাপতির সরাসরি খরচ" ব্যাজসহ দেখা যাবে।`}
          </div>
        )}

        {type === MoneyEntryType.EXPENSE && !editingEntry && isCashier && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs font-semibold leading-relaxed text-emerald-900">
            {approvalThreshold === 0
              ? 'নিয়ম: প্রতিটি খরচেই সভাপতির অনুমোদন লাগবে। আবেদন পাঠাতে "হিসাব → খরচের আবেদন" এ যান।'
              : `নিয়ম: ${formatMoney(approvalThreshold)} পর্যন্ত সরাসরি এন্ট্রি করা যাবে; এর বেশি খরচে সভাপতির অনুমোদনের জন্য আবেদন লাগবে।`}
          </div>
        )}

        {overdraftWarning !== null && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">তহবিল ব্যালেন্সের চেয়ে বেশি খরচ!</p>
              <p className="mt-0.5">
                বর্তমান ব্যালেন্স <strong className="tabular-nums">{formatMoney(overdraftWarning)}</strong>।
                আপনি কি তবুও এই ব্যয়টি সংরক্ষণ করতে চান?
              </p>
            </div>
          </div>
        )}

        {/* Type Picker Chips (hidden when editing existing type) */}
        {!editingEntry && (
          <div>
            <p className="mb-2 text-sm font-semibold text-[#10231C]">ধরন</p>
            <div className="flex flex-wrap gap-2">
              {CREATABLE_TYPES.map((t) => {
                const active = type === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTypeSwitch(t)}
                    className={`tap-scale min-h-[44px] rounded-2xl border px-3.5 text-sm font-semibold transition-colors ${
                      active
                        ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                        : 'border-[#10231C]/12 bg-white text-[#10231C]'
                    }`}
                  >
                    {ENTRY_TYPE_META[t].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Amount & Date (2 columns on desktop) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="entry-amount" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              পরিমাণ (৳) <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-[#065F46]">
                ৳
              </span>
              <input
                id="entry-amount"
                type="text"
                inputMode="decimal"
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value);
                  if (overdraftWarning !== null) setOverdraftWarning(null);
                }}
                placeholder="যেমন: 500"
                className="min-h-[54px] w-full rounded-2xl border border-[#065F46]/20 bg-white pl-10 pr-4 text-xl font-bold tabular-nums text-[#10231C] placeholder:text-base placeholder:font-normal placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>
          </div>

          <div className="hidden lg:block">
            <label htmlFor="entry-date-desktop" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              তারিখ
            </label>
            <BanglaDateInput
              id="entry-date-desktop"
              value={date}
              onChange={(val) => setDate(val)}
              className="min-h-[54px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
            />
          </div>
        </div>

        {/* Fund Picker */}
        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">
            {type === MoneyEntryType.TRANSFER ? 'কোন তহবিল থেকে' : 'কোন তহবিল'}
          </p>
          <div className="flex flex-wrap gap-2">
            {funds.map((f) => {
              const active = fundId === f.id;
              const bal = totals.fundSummaries[f.id]?.balance ?? 0;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setFundId(f.id);
                    setOverdraftWarning(null);
                  }}
                  className={`tap-scale min-h-[48px] rounded-2xl border px-3.5 py-1.5 text-left transition-colors ${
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

        {/* Destination Fund for Transfer */}
        {type === MoneyEntryType.TRANSFER && (
          <div>
            <p className="mb-2 text-sm font-semibold text-[#10231C]">কোন তহবিলে</p>
            <div className="flex flex-wrap gap-2">
              {funds
                .filter((f) => f.id !== fundId)
                .map((f) => {
                  const active = toFundId === f.id;
                  const bal = totals.fundSummaries[f.id]?.balance ?? 0;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setToFundId(f.id)}
                      className={`tap-scale min-h-[48px] rounded-2xl border px-3.5 py-1.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-700 text-white'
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
        )}

        {/* Category Chips for Income/Expense */}
        {(type === MoneyEntryType.INCOME || type === MoneyEntryType.EXPENSE) && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-[#10231C]">খাত</p>
              <button
                type="button"
                onClick={() => setAddingCat((p) => !p)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-emerald-50 px-2.5 text-xs font-semibold text-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন খাত</span>
              </button>
            </div>
            {addingCat && (
              <div className="mb-2 flex gap-2">
                <input
                  type="text"
                  maxLength={FINANCE_LIMITS.CATEGORY_NAME_MAX}
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="যেমন: বিদ্যুৎ বিল"
                  className="min-h-[46px] flex-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void handleAddCategory()}
                  disabled={catBusy || !newCatName.trim()}
                  className="tap-scale min-h-[46px] rounded-xl bg-[#059669] px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  যোগ
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {availableCategories.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`tap-scale min-h-[44px] rounded-2xl border px-3.5 text-sm font-semibold ${
                      active
                        ? 'border-[#059669] bg-emerald-100 text-emerald-900'
                        : 'border-[#10231C]/12 bg-white text-[#10231C]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Member Picker for Chanda */}
        {type === MoneyEntryType.CHANDA && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="entry-member" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                সদস্য <span className="text-rose-600">*</span>
              </label>
              <select
                id="entry-member"
                value={memberId}
                onChange={(e) => {
                  const id = e.target.value;
                  setMemberId(id);
                  const m = members.find((item) => item.id === id);
                  setPersonName(m ? m.name : '');
                }}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
              >
                <option value="">সদস্য নির্বাচন করুন</option>
                {(activeMembers.length > 0 ? activeMembers : members).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.memberNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="entry-chanda-month" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                কোন মাসের চাঁদা
              </label>
              <input
                id="entry-chanda-month"
                type="month"
                value={chandaMonth}
                onChange={(e) => setChandaMonth(e.target.value)}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
              />
            </div>
          </div>
        )}

        {/* Donor name (Donation) with optional member picker */}
        {type === MoneyEntryType.DONATION && (
          <div className="space-y-3">
            <div>
              <label htmlFor="entry-donor-member" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                সদস্য থেকে নির্বাচন (ঐচ্ছিক)
              </label>
              <select
                id="entry-donor-member"
                value={memberId}
                onChange={(e) => {
                  const id = e.target.value;
                  setMemberId(id);
                  const m = members.find((item) => item.id === id);
                  if (m) setPersonName(m.name);
                }}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
              >
                <option value="">বাইরের দাতা / নিজে লিখুন</option>
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.memberNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="entry-donor-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                দাতার নাম <span className="text-rose-600">*</span>
              </label>
              <input
                id="entry-donor-name"
                type="text"
                maxLength={FINANCE_LIMITS.PERSON_NAME_MAX}
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="যেমন: আলহাজ্ব করিম সাহেব"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60"
              />
            </div>
            {Boolean(editingEntry?.aidCaseId || presetAidCaseId) && (
              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5">
                <input
                  type="checkbox"
                  checked={donorAnonymous}
                  onChange={(e) => setDonorAnonymous(e.target.checked)}
                  className="h-5 w-5 accent-rose-600"
                />
                <span className="text-sm font-semibold text-rose-900">
                  নাম গোপন রাখুন (সদস্যরা “নাম প্রকাশে অনিচ্ছুক” দেখবেন)
                </span>
              </label>
            )}
          </div>
        )}

        {/* Person Name for Income / Expense */}
        {(type === MoneyEntryType.INCOME || type === MoneyEntryType.EXPENSE) && (
          <div>
            <label htmlFor="entry-person" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              {type === MoneyEntryType.INCOME ? 'কার কাছ থেকে' : 'কাকে দেওয়া হয়েছে'}
            </label>
            <input
              id="entry-person"
              type="text"
              maxLength={FINANCE_LIMITS.PERSON_NAME_MAX}
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="যেমন: ব্যক্তির নাম বা প্রতিষ্ঠানের নাম"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60"
            />
          </div>
        )}

        {/* Payment Method & Date */}
        {type !== MoneyEntryType.OPENING && (
          <div>
            <p className="mb-2 text-sm font-semibold text-[#10231C]">পেমেন্ট মাধ্যম</p>
            <div className="grid grid-cols-4 gap-2">
              {PAYMENT_METHODS.map((pm) => {
                const active = paymentMethod === pm;
                return (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`tap-scale min-h-[46px] rounded-2xl border text-sm font-semibold ${
                      active
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : 'border-[#10231C]/12 bg-white text-[#10231C]'
                    }`}
                  >
                    {getPaymentMethodLabel(pm)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="lg:hidden">
          <label htmlFor="entry-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            তারিখ
          </label>
          <BanglaDateInput
            id="entry-date"
            value={date}
            onChange={(val) => setDate(val)}
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
          />
        </div>

        {/* Note */}
        <div>
          <label htmlFor="entry-note" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            {requireNote ? (
              <>
                নোট <span className="text-rose-600">*</span>
              </>
            ) : (
              'নোট (ঐচ্ছিক)'
            )}
          </label>
          <textarea
            id="entry-note"
            rows={2}
            maxLength={FINANCE_LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              requireNote
                ? 'যেমন: অনুষ্ঠান শেষের পর প্রাপ্ত বিল সমন্বয়'
                : 'যেমন: সংক্ষিপ্ত বিবরণ বা ভাউচার নম্বর'
            }
            className="w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 py-3 text-base text-[#10231C] placeholder:text-[#47635A]/60"
          />
        </div>

        {/* Receipt Photo Upload */}
        {type !== MoneyEntryType.OPENING && (
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#065F46]/12 bg-white/90 p-3.5">
            {previewReceipt ? (
              <img
                src={previewReceipt}
                alt="রসিদ"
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
                {previewReceipt ? 'রসিদের ছবি যুক্ত আছে' : 'রসিদের ছবি (ঐচ্ছিক)'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleReceiptPick}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={receiptBusy || saving}
                  className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-100 px-3 text-xs font-semibold text-emerald-800"
                >
                  <Camera className="h-4 w-4" />
                  <span>
                    {receiptBusy
                      ? 'প্রক্রিয়া হচ্ছে…'
                      : previewReceipt
                        ? 'পরিবর্তন করুন'
                        : 'ছবি তুলুন / বেছে নিন'}
                  </span>
                </button>
                {previewReceipt && (
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptDataUrl(null);
                      setReceiptRemoved(true);
                      setReceiptChanged(false);
                    }}
                    disabled={receiptBusy || saving}
                    className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>মুছুন</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </form>
    </BottomSheet>
  );
}
