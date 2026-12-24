import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  HeartHandshake,
  Wallet,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../context/FinanceContext';
import { getSaveErrorMessage } from '../lib/errors';
import { getTodayIso, toEnglishDigits } from '../lib/members';
import {
  FINANCE_LIMITS,
  FUND_COLOR_LIST,
  FUND_COLORS,
  MoneyEntryType,
  type FundColor,
  type FundRecord,
} from '../types/finance';
import { BanglaDateInput } from './BanglaDateInput';

export function QuickAddActionSheet({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (type: MoneyEntryType) => void;
}) {
  const options = [
    { type: MoneyEntryType.INCOME, label: 'আয় যোগ করুন', sub: 'যেকোনো আয় নথিভুক্ত করুন', icon: ArrowDownLeft, cls: 'bg-emerald-100 text-emerald-700' },
    { type: MoneyEntryType.EXPENSE, label: 'ব্যয় যোগ করুন', sub: 'খরচ ও ভাউচার সংরক্ষণ করুন', icon: ArrowUpRight, cls: 'bg-rose-100 text-rose-700' },
    { type: MoneyEntryType.DONATION, label: 'অনুদান', sub: 'দাতার অনুদান যোগ করুন', icon: HeartHandshake, cls: 'bg-teal-100 text-teal-700' },
    { type: MoneyEntryType.CHANDA, label: 'চাঁদা আদায়', sub: 'সদস্যের মাসিক চাঁদা গ্রহণ', icon: Wallet, cls: 'bg-emerald-100 text-emerald-700' },
    { type: MoneyEntryType.TRANSFER, label: 'তহবিল স্থানান্তর', sub: 'এক তহবিল থেকে অন্য তহবিলে স্থানান্তর', icon: ArrowLeftRight, cls: 'bg-emerald-100 text-emerald-700' },
  ];

  return (
    <BottomSheet open={open} onClose={onClose} title="নতুন হিসাব যোগ করুন">
      <div className="space-y-2 pb-2">
        {options.map((opt) => {
          const Icon = opt.icon;
          return (
            <button
              key={opt.type}
              type="button"
              onClick={() => {
                onClose();
                onSelect(opt.type);
              }}
              className="tap-scale flex min-h-[64px] w-full items-center gap-3.5 rounded-2xl border border-[#10231C]/8 bg-white p-3.5 text-left hover:bg-emerald-50/50"
            >
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${opt.cls}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">{opt.label}</p>
                <p className="text-xs text-[#47635A]">{opt.sub}</p>
              </div>
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}

export function FundFormSheet({
  open,
  onClose,
  editingFund,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  editingFund?: FundRecord | null;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { addFund, renameFund } = useFinance();
  const [name, setName] = useState('');
  const [color, setColor] = useState<FundColor>('emerald');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editingFund ? editingFund.name : '');
    setColor(editingFund ? editingFund.color : 'emerald');
    setError(null);
    setSaving(false);
  }, [open, editingFund]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('তহবিলের নাম লিখুন।');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingFund) {
        await renameFund(editingFund, name, color);
        onToast('success', 'তহবিল হালনাগাদ করা হয়েছে।');
      } else {
        await addFund(name, color);
        onToast('success', 'নতুন তহবিল যোগ করা হয়েছে।');
      }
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
      onClose={() => !saving && onClose()}
      title={editingFund ? 'তহবিল সম্পাদনা' : 'নতুন তহবিল যোগ করুন'}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="fund-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] text-base font-bold text-white disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="fund-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="fund-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            তহবিলের নাম
          </label>
          <input
            id="fund-name"
            type="text"
            maxLength={FINANCE_LIMITS.FUND_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: শিক্ষা সহায়তা তহবিল"
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base"
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">রঙ নির্বাচন করুন</p>
          <div className="flex flex-wrap gap-2">
            {FUND_COLOR_LIST.map((c) => {
              const active = color === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`tap-scale flex min-h-[44px] items-center gap-2 rounded-2xl border px-3.5 text-sm font-semibold ${
                    active
                      ? 'border-[#065F46] bg-[#065F46] text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  <span className={`h-3.5 w-3.5 rounded-full ${FUND_COLORS[c].dot} ${active ? 'ring-2 ring-white' : ''}`} />
                  <span>{FUND_COLORS[c].label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}

export function OpeningBalanceSheet({
  open,
  onClose,
  fund,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  fund: FundRecord | null;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { setOpeningBalance } = useFinance();
  const [amountStr, setAmountStr] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmountStr('');
    setDate(getTodayIso());
    setError(null);
    setSaving(false);
  }, [open, fund]);

  if (!fund) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(toEnglishDigits(amountStr).replace(/,/g, '').trim());
    if (!Number.isFinite(num) || num <= 0) {
      setError('0-এর চেয়ে বড় সঠিক পরিমাণ লিখুন।');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await setOpeningBalance(fund, Math.round(num * 100) / 100, date);
      onToast('success', `${fund.name}-এর শুরুর ব্যালেন্স সংরক্ষণ করা হয়েছে।`);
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
      onClose={() => !saving && onClose()}
      title="শুরুর ব্যালেন্স নির্ধারণ"
      subtitle={`${fund.name} — এটি একবারই "শুরুর ব্যালেন্স" লেনদেন হিসেবে সংরক্ষিত হবে।`}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="opening-balance-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] text-base font-bold text-white disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="opening-balance-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="opening-amount" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            শুরুর পরিমাণ (৳)
          </label>
          <input
            id="opening-amount"
            type="text"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="যেমন: 1000"
            className="min-h-[52px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-xl font-bold tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="opening-date" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            তারিখ
          </label>
          <BanglaDateInput
            id="opening-date"
            value={date}
            onChange={(val) => setDate(val)}
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base"
          />
        </div>
      </form>
    </BottomSheet>
  );
}

export function ChandaSettingsSheet({
  open,
  onClose,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { funds, chandaSettings, saveChandaSettings } = useFinance();
  const [amountStr, setAmountStr] = useState('');
  const [fundId, setFundId] = useState('main');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmountStr(chandaSettings ? String(chandaSettings.amount) : '');
    setFundId(chandaSettings?.fundId || 'main');
    setError(null);
    setSaving(false);
  }, [open, chandaSettings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = toEnglishDigits(amountStr).replace(/,/g, '').trim();
    const num = Number(cleaned);
    if (!cleaned || !Number.isFinite(num) || num <= 0) {
      setError('মাসিক চাঁদার পরিমাণ অবশ্যই ০-এর বেশি হতে হবে (যেমন: 200)।');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveChandaSettings(Math.round(num * 100) / 100, fundId);
      onToast('success', 'মাসিক চাঁদার সেটিং সংরক্ষণ করা হয়েছে।');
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
      onClose={() => !saving && onClose()}
      title="মাসিক চাঁদার সেটিং"
      subtitle="প্রতি মাসে নির্ধারিত চাঁদার পরিমাণ এবং কোন তহবিলে জমা হবে তা ঠিক করুন।"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-base font-semibold text-[#47635A]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="chanda-settings-form"
            disabled={saving}
            className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] text-base font-bold text-white disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      }
    >
      <form id="chanda-settings-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="chanda-fee" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            মাসিক চাঁদার পরিমাণ (৳)
          </label>
          <input
            id="chanda-fee"
            type="text"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="যেমন: 200"
            className="min-h-[52px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-xl font-bold tabular-nums"
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">চাঁদা কোন তহবিলে জমা হবে</p>
          <div className="flex flex-wrap gap-2">
            {funds.map((f) => {
              const active = fundId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFundId(f.id)}
                  className={`tap-scale min-h-[46px] rounded-2xl border px-3.5 text-sm font-semibold ${
                    active
                      ? 'border-[#059669] bg-[#065F46] text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C]'
                  }`}
                >
                  {f.name}
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
