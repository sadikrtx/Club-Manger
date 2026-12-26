import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, Plus, Search, X } from 'lucide-react';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import { SkeletonCards } from '../components/SkeletonCards';
import { FinanceSegments } from './FinancePage';
import { type EntryFilterType, useFinance } from '../context/FinanceContext';
import { downloadCsv } from '../lib/export';
import { formatDateBnEn, formatMoney, formatMonthLabel, shiftMonth } from '../lib/finance';
import {
  ENTRY_TYPE_META,
  MoneyEntryType,
  getPaymentMethodLabel,
  type MoneyEntryRecord,
} from '../types/finance';

interface AllEntriesPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

const FILTER_CHIPS: Array<{ key: EntryFilterType; label: string }> = [
  { key: 'all', label: 'সব' },
  { key: 'income', label: 'আয়' },
  { key: 'expense', label: 'ব্যয়' },
  { key: 'donation', label: 'অনুদান' },
  { key: 'chanda', label: 'চাঁদা' },
  { key: 'transfer', label: 'স্থানান্তর' },
];

export function AllEntriesPage({ onToast }: AllEntriesPageProps) {
  const {
    entries,
    loading,
    canManageFinance,
    selectedMonth,
    entryFilter,
    entrySearch,
    setSelectedMonth,
    setEntryFilter,
    setEntrySearch,
    getFundName,
  } = useFinance();

  const [searchParams] = useSearchParams();
  const [showAllMonths, setShowAllMonths] = useState(true);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    const qType = searchParams.get('type');
    if (
      qType === 'income' ||
      qType === 'expense' ||
      qType === 'donation' ||
      qType === 'chanda' ||
      qType === 'transfer' ||
      qType === 'all'
    ) {
      setEntryFilter(qType);
    }
  }, [searchParams, setEntryFilter]);

  const filtered = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return entries.filter((e) => {
      if (!showAllMonths && !e.date.startsWith(selectedMonth)) return false;
      if (entryFilter !== 'all' && e.type !== entryFilter) return false;
      if (!q) return true;
      return (
        e.personName.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.note.toLowerCase().includes(q) ||
        (e.eventName || '').toLowerCase().includes(q) ||
        getFundName(e.fundId).toLowerCase().includes(q)
      );
    });
  }, [entries, showAllMonths, selectedMonth, entryFilter, entrySearch, getFundName]);

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      onToast('error', 'এক্সপোর্ট করার মতো কোনো লেনদেন নেই।');
      return;
    }
    downloadCsv(
      `club-entries-${showAllMonths ? 'all' : selectedMonth}.csv`,
      ['date', 'type', 'fund', 'category', 'personName', 'amount', 'paymentMethod', 'note'],
      filtered.map((e) => [
        e.date,
        ENTRY_TYPE_META[e.type]?.shortLabel || e.type,
        getFundName(e.fundId),
        e.category || '',
        e.personName || '',
        String(e.amount),
        getPaymentMethodLabel(e.paymentMethod),
        e.note || '',
      ]),
    );
    onToast('success', 'লেনদেন তালিকা CSV ডাউনলোড হয়েছে।');
  };

  return (
    <div className="space-y-4">
      <FinanceSegments active="entries" />

      {/* Month Picker */}
      <section className="glass-surface flex items-center justify-between gap-2 rounded-2xl p-2">
        <button
          type="button"
          onClick={() => {
            setShowAllMonths(false);
            setSelectedMonth(shiftMonth(selectedMonth, -1));
          }}
          aria-label="আগের মাস"
          className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl bg-white/85 text-[#10231C]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => setShowAllMonths((p) => !p)}
          className="tap-scale min-h-[44px] flex-1 rounded-xl px-3 text-center text-sm font-bold text-[#065F46]"
        >
          {showAllMonths ? 'সব সময়ের লেনদেন' : formatMonthLabel(selectedMonth)}
          <span className="block text-[11px] font-medium text-[#47635A]">
            {showAllMonths ? 'মাস অনুযায়ী দেখতে ট্যাপ করুন' : 'সব দেখতে ট্যাপ করুন'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowAllMonths(false);
            setSelectedMonth(shiftMonth(selectedMonth, 1));
          }}
          aria-label="পরের মাস"
          className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl bg-white/85 text-[#10231C]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </section>

      {/* Search & Filter Chips */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative lg:w-80 xl:w-96">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#47635A]" />
          <input
            type="search"
            value={entrySearch}
            onChange={(e) => setEntrySearch(e.target.value)}
            placeholder="যেমন: নাম, খাত বা নোট"
            className="min-h-[50px] w-full rounded-2xl border border-white bg-white/90 pl-12 pr-12 text-base text-[#10231C] shadow-sm placeholder:text-[#47635A]/60 lg:min-h-[44px] lg:text-sm"
          />
          {entrySearch && (
            <button
              type="button"
              onClick={() => setEntrySearch('')}
              aria-label="মুছুন"
              className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2.5">
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {FILTER_CHIPS.map((chip) => {
              const active = entryFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setEntryFilter(chip.key)}
                  className={`tap-scale min-h-[48px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold lg:min-h-[40px] ${
                    active
                      ? 'bg-[#065F46] text-white shadow-sm'
                      : 'border border-white bg-white/85 text-[#47635A]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="tap-scale inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-emerald-50"
            >
              <Download className="h-4 w-4" />
              <span>CSV</span>
            </button>
            {canManageFinance && (
              <button
                type="button"
                onClick={() => {
                  setEditingEntry(null);
                  setEditingReceipt(null);
                  setFormOpen(true);
                }}
                className="tap-scale hidden lg:inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
              >
                <Plus className="h-4 w-4" />
                <span>নতুন লেনদেন</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* List */}
      <section className="space-y-2.5">
        {loading ? (
          <SkeletonCards count={4} />
        ) : filtered.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-base font-bold text-[#10231C]">কোনো লেনদেন পাওয়া যায়নি</p>
          </div>
        ) : (
          <>
            <div className="space-y-2.5 lg:hidden">
              {filtered.map((entry) => (
                <EntryRowCard
                  key={entry.id}
                  entry={entry}
                  fundName={getFundName(entry.fundId)}
                  toFundName={entry.toFundId ? getFundName(entry.toFundId) : undefined}
                  onClick={() => setSelectedEntry(entry)}
                />
              ))}
            </div>

            <div className="glass-surface hidden overflow-hidden rounded-[22px] lg:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 border-b border-[#10231C]/10 bg-white/80 text-xs font-bold text-[#47635A]">
                    <tr>
                      <th className="px-4 py-3">তারিখ</th>
                      <th className="px-4 py-3">ধরন</th>
                      <th className="px-4 py-3">তহবিল</th>
                      <th className="px-4 py-3">খাত / ব্যক্তি</th>
                      <th className="px-4 py-3">মাধ্যম</th>
                      <th className="px-4 py-3 text-right">পরিমাণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#10231C]/6">
                    {filtered.map((entry) => {
                      const meta = ENTRY_TYPE_META[entry.type];
                      const isOut = entry.type === MoneyEntryType.EXPENSE;
                      const isTransfer = entry.type === MoneyEntryType.TRANSFER;
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => setSelectedEntry(entry)}
                          className="cursor-pointer transition-colors hover:bg-emerald-50/45"
                        >
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[#47635A]">
                            {formatDateBnEn(entry.date)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badgeBg} ${meta.badgeText}`}>
                              {meta.shortLabel}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-[#10231C]">
                            {getFundName(entry.fundId)}
                            {entry.toFundId ? ` → ${getFundName(entry.toFundId)}` : ''}
                          </td>
                          <td className="max-w-[260px] truncate px-4 py-3">
                            <span className="font-semibold text-[#10231C]">
                              {entry.personName || entry.category || '—'}
                            </span>
                            {entry.note && (
                              <span className="block truncate text-xs text-[#47635A]">{entry.note}</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#47635A]">
                            {getPaymentMethodLabel(entry.paymentMethod)}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums ${
                              isTransfer
                                ? 'text-slate-600'
                                : isOut
                                  ? 'text-rose-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {isTransfer ? '' : isOut ? '-' : '+'}
                            {formatMoney(entry.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>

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

      {canManageFinance && (
        <button
          type="button"
          onClick={() => {
            setEditingEntry(null);
            setEditingReceipt(null);
            setFormOpen(true);
          }}
          aria-label="নতুন লেনদেন যোগ করুন"
          className="tap-scale fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-white bg-[#059669] text-white shadow-xl shadow-[#059669]/35 hover:bg-[#065F46] md:bottom-8 md:right-8 lg:hidden"
        >
          <Plus className="h-7 w-7" />
        </button>
      )}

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
