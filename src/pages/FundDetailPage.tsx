import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import { FundFormSheet, OpeningBalanceSheet } from '../components/FundModals';
import { useFinance } from '../context/FinanceContext';
import {
  calculateFinanceTotals,
  formatMoney,
  formatMonthLabel,
  getCurrentMonth,
  shiftMonth,
} from '../lib/finance';
import {
  MoneyEntryType,
  type MoneyEntryRecord,
} from '../types/finance';

interface FundDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function FundDetailPage({ onToast }: FundDetailPageProps) {
  const { fundId } = useParams<{ fundId: string }>();
  const { funds, entries, canManageFinance, getFundName } = useFinance();

  const [month, setMonth] = useState(getCurrentMonth());
  const [showAllMonths, setShowAllMonths] = useState(true);
  const [renameOpen, setRenameOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const fund = useMemo(
    () => funds.find((f) => f.id === fundId) || null,
    [funds, fundId],
  );

  const monthTotals = useMemo(
    () => calculateFinanceTotals(funds, entries, month),
    [funds, entries, month],
  );

  const fundEntries = useMemo(() => {
    if (!fund) return [];
    return entries.filter((e) => {
      const belongs =
        e.fundId === fund.id ||
        (e.type === MoneyEntryType.TRANSFER && e.toFundId === fund.id);
      if (!belongs) return false;
      if (!showAllMonths && !e.date.startsWith(month)) return false;
      return true;
    });
  }, [entries, fund, month, showAllMonths]);

  if (!fund) {
    return (
      <div className="space-y-4">
        <Link
          to="/finance"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>হিসাবে ফিরুন</span>
        </Link>
        <div className="list-card rounded-[22px] p-8 text-center">
          <p className="text-lg font-bold text-[#10231C]">তহবিল পাওয়া যায়নি</p>
        </div>
      </div>
    );
  }

  const summary = monthTotals.fundSummaries[fund.id];
  const balance = summary?.balance ?? 0;
  const monthIn = summary?.monthIn ?? 0;
  const monthOut = summary?.monthOut ?? 0;
  const hasOpeningEntry = entries.some(
    (e) => e.fundId === fund.id && e.type === MoneyEntryType.OPENING,
  );
  const canSetOpening = canManageFinance && !fund.hasOpeningBalance && !hasOpeningEntry;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/finance"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>হিসাব</span>
        </Link>
        {canManageFinance && (
          <button
            type="button"
            onClick={() => setRenameOpen(true)}
            className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#065F46] shadow-sm"
          >
            <Pencil className="h-4 w-4" />
            <span>নাম/রঙ</span>
          </button>
        )}
      </div>

      {/* Fund Hero Card */}
      <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-white shadow-lg shadow-[#065F46]/25">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/18">
            <Landmark className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-emerald-100">{fund.name}</p>
            <h1 className="text-3xl font-bold tabular-nums">{formatMoney(balance)}</h1>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/25 bg-white/14 p-3">
            <p className="text-xs text-emerald-50">জমা ({formatMonthLabel(month)})</p>
            <p className="mt-1 text-lg font-bold tabular-nums">+{formatMoney(monthIn)}</p>
          </div>
          <div className="rounded-2xl border border-white/25 bg-white/14 p-3">
            <p className="text-xs text-emerald-50">খরচ/স্থানান্তর ({formatMonthLabel(month)})</p>
            <p className="mt-1 text-lg font-bold tabular-nums">-{formatMoney(monthOut)}</p>
          </div>
        </div>

        {canSetOpening && (
          <button
            type="button"
            onClick={() => setOpeningOpen(true)}
            className="tap-scale mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-[#065F46] hover:bg-emerald-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>শুরুর ব্যালেন্স নির্ধারণ করুন</span>
          </button>
        )}
      </section>

      {/* Month Filter */}
      <section className="glass-surface flex items-center justify-between gap-2 rounded-2xl p-2">
        <button
          type="button"
          onClick={() => {
            setShowAllMonths(false);
            setMonth((m) => shiftMonth(m, -1));
          }}
          aria-label="আগের মাস"
          className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl bg-white/80 text-[#10231C]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => setShowAllMonths((p) => !p)}
          className="tap-scale min-h-[44px] flex-1 rounded-xl px-3 text-center text-sm font-bold text-[#065F46]"
        >
          {showAllMonths ? 'সব সময়ের লেনদেন' : formatMonthLabel(month)}
          <span className="block text-[11px] font-medium text-[#47635A]">
            {showAllMonths ? 'মাস অনুযায়ী দেখতে ট্যাপ করুন' : 'সব দেখতে ট্যাপ করুন'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowAllMonths(false);
            setMonth((m) => shiftMonth(m, 1));
          }}
          aria-label="পরের মাস"
          className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl bg-white/80 text-[#10231C]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </section>

      {/* Entries */}
      <section className="space-y-2.5">
        {fundEntries.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-base font-bold text-[#10231C]">এই তহবিলে কোনো লেনদেন নেই</p>
          </div>
        ) : (
          fundEntries.map((entry) => (
            <EntryRowCard
              key={entry.id}
              entry={entry}
              fundName={getFundName(entry.fundId)}
              toFundName={entry.toFundId ? getFundName(entry.toFundId) : undefined}
              contextFundId={fund.id}
              onClick={() => setSelectedEntry(entry)}
            />
          ))
        )}
      </section>

      <FundFormSheet
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        editingFund={fund}
        onToast={onToast}
      />

      <OpeningBalanceSheet
        open={openingOpen}
        onClose={() => setOpeningOpen(false)}
        fund={fund}
        onToast={onToast}
      />

      <EntryDetailSheet
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onEdit={(entry, receiptUrl) => {
          setSelectedEntry(null);
          setEditingEntry(entry);
          setEditingReceipt(receiptUrl);
          setFormOpen(true);
        }}
        onToast={onToast}
      />

      <EntryFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingEntry={editingEntry}
        initialReceiptUrl={editingReceipt}
        onSaved={(msg) => onToast('success', msg)}
      />
    </div>
  );
}
