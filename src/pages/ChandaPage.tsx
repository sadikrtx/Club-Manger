import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { ChandaSettingsSheet } from '../components/FundModals';
import { MemberAvatar } from '../components/MemberAvatar';
import { FinanceSegments } from './FinancePage';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import {
  formatMoney,
  formatMonthLabel,
  getChandaStatusForMonth,
  getCurrentMonth,
  shiftMonth,
} from '../lib/finance';
import { normalizeMobile } from '../lib/members';
import { MemberStatus, type MemberRecord } from '../types/club';
import { MoneyEntryType } from '../types/finance';

interface ChandaPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function ChandaPage({ onToast }: ChandaPageProps) {
  const { members, photoMap } = useMembers();
  const {
    chandaSettings,
    chandaLedgers,
    chandaMonth,
    chandaSearch,
    setChandaMonth,
    setChandaSearch,
    canManageFinance,
    getFundName,
  } = useFinance();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const [collectMember, setCollectMember] = useState<MemberRecord | null>(null);
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'partial' | 'paid'>('all');

  const currentMonth = getCurrentMonth();
  const isFutureMonth = chandaMonth > currentMonth;

  useEffect(() => {
    setChandaMonth(getCurrentMonth());
    // Intentionally reset only on entering the Dues screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const monthlyFee = chandaSettings?.amount ?? 0;

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  const summary = useMemo(() => {
    let collected = 0;
    let remaining = 0;
    let paidCount = 0;

    for (const m of activeMembers) {
      const ledger = chandaLedgers[m.id];
      if (!ledger) continue;
      const st = getChandaStatusForMonth(ledger, chandaMonth, monthlyFee);
      collected += st.applied;
      remaining += st.due;
      if (st.status === 'paid' || st.status === 'advance') {
        paidCount += 1;
      }
    }
    return { collected, remaining, paidCount, total: activeMembers.length };
  }, [activeMembers, chandaLedgers, chandaMonth, monthlyFee]);

  const filteredMembers = useMemo(() => {
    const q = chandaSearch.trim().toLowerCase();
    const qDigits = normalizeMobile(q);
    return activeMembers.filter((m) => {
      if (q) {
        const matches =
          m.name.toLowerCase().includes(q) ||
          m.memberNumber.toLowerCase().includes(q) ||
          m.mobile.toLowerCase().includes(q) ||
          (qDigits.length > 0 && m.mobileNormalized.includes(qDigits));
        if (!matches) return false;
      }
      if (statusFilter === 'all') return true;
      const ledger = chandaLedgers[m.id];
      if (!ledger || monthlyFee <= 0) return false;
      const st = getChandaStatusForMonth(ledger, chandaMonth, monthlyFee);
      if (statusFilter === 'due') return st.status === 'due' || st.status === 'partial';
      if (statusFilter === 'partial') return st.status === 'partial';
      if (statusFilter === 'paid') return st.status === 'paid' || st.status === 'advance';
      return true;
    });
  }, [activeMembers, chandaSearch, statusFilter, chandaLedgers, chandaMonth, monthlyFee]);

  const handleOpenCollect = (member: MemberRecord, prefillAmount: number) => {
    if (!canManageFinance || monthlyFee <= 0) return;
    setCollectMember(member);
    setCollectAmount(prefillAmount > 0 ? prefillAmount : monthlyFee);
    setCollectOpen(true);
  };

  return (
    <div className="space-y-4">
      <FinanceSegments active="chanda" />

      {/* Month Picker + Setting Button */}
      <section className="glass-surface rounded-[24px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setChandaMonth(shiftMonth(chandaMonth, -1))}
            aria-label="আগের মাস"
            className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl bg-white/85 text-[#10231C]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="text-center">
            <h1 className="text-lg font-bold text-[#065F46]">
              {formatMonthLabel(chandaMonth)}
            </h1>
            <p className="text-xs text-[#47635A]">
              {monthlyFee > 0
                ? `মাসিক চাঁদা: ${formatMoney(monthlyFee)} (${getFundName(chandaSettings?.fundId || 'main')})`
                : 'মাসিক চাঁদার পরিমাণ এখনো নির্ধারিত হয়নি'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setChandaMonth(shiftMonth(chandaMonth, 1))}
            aria-label="পরের মাস"
            className="tap-scale flex h-11 w-11 items-center justify-center rounded-xl bg-white/85 text-[#10231C]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white bg-white/80 p-2.5 text-center">
            <p className="text-base font-bold tabular-nums text-emerald-700">
              {formatMoney(summary.collected)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#47635A]">এই মাসে আদায়</p>
          </div>
          <div className="rounded-2xl border border-white bg-white/80 p-2.5 text-center">
            <p className="text-base font-bold tabular-nums text-rose-700">
              {formatMoney(summary.remaining)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#47635A]">বাকি</p>
          </div>
          <div className="rounded-2xl border border-white bg-white/80 p-2.5 text-center">
            <p className="text-base font-bold tabular-nums text-[#10231C]">
              {summary.paidCount}/{summary.total}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#47635A]">দিয়েছে</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Link
            to="/finance/dues"
            className="tap-scale inline-flex min-h-[48px] items-center justify-center rounded-xl bg-amber-100 px-4 text-xs font-bold text-amber-800"
          >
            বকেয়া তালিকা দেখুন
          </Link>
          {canManageFinance && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#065F46] shadow-sm"
            >
              <Settings className="h-4 w-4" />
              <span>চাঁদা সেটিং</span>
            </button>
          )}
        </div>
      </section>

      {/* Inline set-amount prompt when monthly fee is unset */}
      {monthlyFee <= 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-amber-300 bg-amber-50 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-amber-950">
              মাসিক চাঁদার পরিমাণ নির্ধারণ করা হয়নি
            </p>
            <p className="mt-0.5 text-xs text-amber-900">
              আদায় শুরু করার আগে প্রতি মাসের চাঁদার পরিমাণ ও তহবিল নির্ধারণ করুন।
            </p>
          </div>
          {canManageFinance && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="tap-scale inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
            >
              <Settings className="h-4 w-4" />
              <span>পরিমাণ সেট করুন</span>
            </button>
          )}
        </section>
      )}

      {/* Status Filter Chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { key: 'all', label: 'সবাই' },
            { key: 'due', label: 'বকেয়া' },
            { key: 'partial', label: 'আংশিক' },
            { key: 'paid', label: 'পরিশোধিত' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setStatusFilter(opt.key)}
            className={`tap-scale min-h-[48px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors ${
              statusFilter === opt.key
                ? 'bg-[#059669] text-white shadow-sm'
                : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#47635A]" />
        <input
          type="search"
          value={chandaSearch}
          onChange={(e) => setChandaSearch(e.target.value)}
          placeholder="যেমন: নাম, মোবাইল বা BGSC-001"
          className="min-h-[50px] w-full rounded-2xl border border-white bg-white/90 pl-12 pr-12 text-base text-[#10231C] shadow-sm placeholder:text-[#47635A]/60"
        />
        {chandaSearch && (
          <button
            type="button"
            onClick={() => setChandaSearch('')}
            aria-label="মুছুন"
            className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Member Subscription List */}
      <section className="space-y-2.5">
        {activeMembers.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <Users className="mx-auto h-10 w-10 text-[#47635A]" />
            <p className="mt-3 text-base font-bold text-[#10231C]">
              কোনো সক্রিয় সদস্য নেই
            </p>
            <p className="mt-1 text-sm text-[#47635A]">
              আগে সদস্য তালিকা থেকে সদস্য যুক্ত করুন।
            </p>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-base font-bold text-[#10231C]">
              কোনো সদস্য পাওয়া যায়নি
            </p>
          </div>
        ) : (
          <>
            {/* Mobile cards (unchanged ≤1023px) */}
            <div className="space-y-2.5 lg:hidden">
              {filteredMembers.map((member) => {
                const ledger = chandaLedgers[member.id];
                const st = ledger
                  ? getChandaStatusForMonth(ledger, chandaMonth, monthlyFee)
                  : null;

                let badgeLabel = 'বাকি';
                let badgeCls = 'bg-rose-100 text-rose-800';
                let subText = '';

                if (!st || st.status === 'exempt') {
                  badgeLabel =
                    monthlyFee === 0
                      ? 'সেটিং নেই'
                      : isFutureMonth
                        ? 'আগামী মাস'
                        : 'প্রযোজ্য নয়';
                  badgeCls = isFutureMonth
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-slate-100 text-slate-700';
                } else if (st.status === 'advance') {
                  badgeLabel = `অগ্রিম ${formatMoney(st.carryInAdvance || st.advanceOut)}`;
                  badgeCls = 'bg-emerald-100 text-emerald-800';
                  subText = 'আগের মাসের অগ্রিম থেকে পরিশোধিত';
                } else if (st.status === 'paid') {
                  badgeLabel = 'পরিশোধিত';
                  badgeCls = 'bg-emerald-100 text-emerald-800';
                  if (st.advanceOut > 0) {
                    subText = `অগ্রিম জমা: ${formatMoney(st.advanceOut)}`;
                  }
                } else if (st.status === 'partial') {
                  badgeLabel = 'আংশিক';
                  badgeCls = 'bg-amber-100 text-amber-800';
                  subText = `জমা ${formatMoney(st.applied)} · বাকি ${formatMoney(st.due)}`;
                } else {
                  badgeLabel = 'বাকি';
                  badgeCls = 'bg-rose-100 text-rose-800';
                  subText = `বাকি: ${formatMoney(st.due)}`;
                }

                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => handleOpenCollect(member, st?.due ?? monthlyFee)}
                    disabled={!canManageFinance || monthlyFee <= 0}
                    className={`list-card flex w-full items-center gap-3 rounded-[20px] p-3.5 text-left ${
                      canManageFinance && monthlyFee > 0 ? 'tap-scale hover:bg-white' : 'opacity-80'
                    }`}
                  >
                    <MemberAvatar
                      photoUrl={member.hasPhoto ? photoMap[member.id] : null}
                      name={member.name}
                      size="md"
                      tintClass="bg-emerald-100 text-emerald-700"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-bold text-[#10231C]">
                        {member.name}
                      </p>
                      <p className="text-xs font-medium tabular-nums text-[#47635A]">
                        {member.memberNumber} · {member.mobile}
                      </p>
                      {subText && (
                        <p className="mt-0.5 text-xs font-semibold tabular-nums text-[#47635A]">
                          {subText}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold tabular-nums ${badgeCls}`}
                    >
                      {badgeLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Desktop table (≥1024px) */}
            <div className="glass-surface hidden overflow-hidden rounded-[22px] lg:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 border-b border-[#10231C]/10 bg-white/80 text-xs font-bold text-[#47635A]">
                    <tr>
                      <th className="px-4 py-3">সদস্য</th>
                      <th className="px-4 py-3">মাস</th>
                      <th className="px-4 py-3">অবস্থা</th>
                      <th className="px-4 py-3 text-right">জমা</th>
                      <th className="px-4 py-3 text-right">বাকি</th>
                      {canManageFinance && <th className="px-4 py-3 text-right">অ্যাকশন</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#10231C]/6">
                    {filteredMembers.map((member) => {
                      const ledger = chandaLedgers[member.id];
                      const st = ledger
                        ? getChandaStatusForMonth(ledger, chandaMonth, monthlyFee)
                        : null;
                      let badgeLabel = 'বাকি';
                      let badgeCls = 'bg-rose-100 text-rose-800';
                      if (!st || st.status === 'exempt') {
                        badgeLabel =
                          monthlyFee === 0
                            ? 'সেটিং নেই'
                            : isFutureMonth
                              ? 'আগামী মাস'
                              : 'প্রযোজ্য নয়';
                        badgeCls = isFutureMonth
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-slate-100 text-slate-700';
                      } else if (st.status === 'advance') {
                        badgeLabel = 'অগ্রিম';
                        badgeCls = 'bg-emerald-100 text-emerald-800';
                      } else if (st.status === 'paid') {
                        badgeLabel = 'পরিশোধিত';
                        badgeCls = 'bg-emerald-100 text-emerald-800';
                      } else if (st.status === 'partial') {
                        badgeLabel = 'আংশিক';
                        badgeCls = 'bg-amber-100 text-amber-800';
                      }

                      return (
                        <tr key={member.id} className="transition-colors hover:bg-emerald-50/45">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <MemberAvatar
                                photoUrl={member.hasPhoto ? photoMap[member.id] : null}
                                name={member.name}
                                size="sm"
                                tintClass="bg-emerald-100 text-emerald-700"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[#10231C]">{member.name}</p>
                                <p className="text-xs tabular-nums text-[#47635A]">
                                  {member.memberNumber} · {member.mobile}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#47635A]">
                            {formatMonthLabel(chandaMonth)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeCls}`}>
                              {badgeLabel}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-emerald-700">
                            {formatMoney(st?.applied ?? 0)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-rose-700">
                            {formatMoney(st?.due ?? 0)}
                          </td>
                          {canManageFinance && (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <button
                                type="button"
                                disabled={monthlyFee <= 0}
                                onClick={() => handleOpenCollect(member, st?.due ?? monthlyFee)}
                                className="tap-scale inline-flex min-h-[48px] items-center rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                {st?.status === 'paid' || st?.status === 'advance' ? 'অগ্রিম নিন' : 'আদায় করুন'}
                              </button>
                            </td>
                          )}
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

      <ChandaSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onToast={onToast}
      />

      <EntryFormSheet
        open={collectOpen}
        onClose={() => setCollectOpen(false)}
        initialType={MoneyEntryType.CHANDA}
        defaultFundId={chandaSettings?.fundId || 'main'}
        presetMemberId={collectMember?.id}
        presetChandaMonth={chandaMonth}
        presetAmount={collectAmount}
        onSaved={(msg) => onToast('success', msg)}
      />
    </div>
  );
}
