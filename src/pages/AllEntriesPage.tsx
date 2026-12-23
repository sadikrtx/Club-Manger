import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryRowCard } from '../components/EntryRowCard';
import { SkeletonCards } from '../components/SkeletonCards';
import { FinanceSegments } from './FinancePage';
import { type EntryFilterType, useFinance } from '../context/FinanceContext';
import { formatMonthLabel, shiftMonth } from '../lib/finance';
import { type MoneyEntryRecord } from '../types/finance';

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

  const [showAllMonths, setShowAllMonths] = useState(true);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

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

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#47635A]" />
        <input
          type="search"
          value={entrySearch}
          onChange={(e) => setEntrySearch(e.target.value)}
          placeholder="যেমন: নাম, খাত বা নোট"
          className="min-h-[50px] w-full rounded-2xl border border-white bg-white/90 pl-12 pr-12 text-base text-[#10231C] shadow-sm placeholder:text-[#47635A]/60"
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

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {FILTER_CHIPS.map((chip) => {
          const active = entryFilter === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => setEntryFilter(chip.key)}
              className={`tap-scale min-h-[48px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold ${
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

      {/* List */}
      <section className="space-y-2.5">
        {loading ? (
          <SkeletonCards count={4} />
        ) : filtered.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-base font-bold text-[#10231C]">কোনো লেনদেন পাওয়া যায়নি</p>
          </div>
        ) : (
          filtered.map((entry) => (
            <EntryRowCard
              key={entry.id}
              entry={entry}
              fundName={getFundName(entry.fundId)}
              toFundName={entry.toFundId ? getFundName(entry.toFundId) : undefined}
              onClick={() => setSelectedEntry(entry)}
            />
          ))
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
          className="tap-scale fixed bottom-[82px] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-white bg-[#059669] text-white shadow-xl shadow-[#059669]/35 hover:bg-[#065F46] md:bottom-8 md:right-8"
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
