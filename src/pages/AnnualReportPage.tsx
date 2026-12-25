import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarHeart, FileText, Landmark, Package, Printer, Users } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { db } from '../lib/firebase';
import { formatDateUnified, formatMoneyBn, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { MemberStatus, OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import { MoneyEntryStatus, MoneyEntryType } from '../types/finance';

export function AnnualReportPage() {
  const { clubProfile } = useAuth();
  const { activeClubId } = usePlatform();
  const { members } = useMembers();
  const { funds, entries, totals, totalDueAmount } = useFinance();
  const { events } = useEvents();

  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [handoverNote, setHandoverNote] = useState('');
  const [assetsCount, setAssetsCount] = useState(0);
  const [assetsValue, setAssetsValue] = useState(0);

  useEffect(() => {
    if (!activeClubId) return;
    return onSnapshot(
      query(collection(db, 'clubAssetsItems'), where('clubId', '==', activeClubId), limit(200)),
      (snap) => {
        let count = 0;
        let val = 0;
        snap.forEach((docSnap) => {
          const d = docSnap.data() as { qtyTotal?: number; unitValue?: number; archived?: boolean };
          if (d.archived) return;
          const q = Number(d.qtyTotal || 0);
          count += q;
          val += q * Number(d.unitValue || 0);
        });
        setAssetsCount(count);
        setAssetsValue(val);
      },
      () => {
        setAssetsCount(0);
        setAssetsValue(0);
      },
    );
  }, [activeClubId]);

  const yearEntries = useMemo(
    () =>
      entries.filter(
        (e) => e.status === MoneyEntryStatus.ACTIVE && (e.date || '').startsWith(selectedYear),
      ),
    [entries, selectedYear],
  );

  const yearStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    let chanda = 0;
    let donation = 0;
    for (const e of yearEntries) {
      if (e.type === MoneyEntryType.INCOME) income += e.amount;
      else if (e.type === MoneyEntryType.CHANDA) {
        income += e.amount;
        chanda += e.amount;
      } else if (e.type === MoneyEntryType.DONATION) {
        income += e.amount;
        donation += e.amount;
      } else if (e.type === MoneyEntryType.EXPENSE) expense += e.amount;
    }
    return { income, expense, chanda, donation, net: income - expense };
  }, [yearEntries]);

  const activeMembersCount = members.filter((m) => m.status === MemberStatus.ACTIVE).length;
  const inactiveMembersCount = members.filter((m) => m.status === MemberStatus.INACTIVE).length;
  const yearEvents = events.filter((ev) => (ev.date || '').startsWith(selectedYear));

  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2].map(String);

  return (
    <div className="space-y-4 pb-10">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/finance/reports"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3.5 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>রিপোর্ট</span>
        </Link>
        <div className="flex items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm font-bold text-[#10231C]"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {toBanglaDigits(y)} সাল
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
          >
            <Printer className="h-4 w-4" />
            <span>PDF / প্রিন্ট প্যাক</span>
          </button>
        </div>
      </div>

      <article className="mx-auto max-w-4xl space-y-6 rounded-[24px] border border-[#10231C]/10 bg-white p-6 shadow-sm sm:p-10 print:border-0 print:p-2 print:shadow-none">
        {/* Header */}
        <header className="border-b-2 border-[#065F46] pb-4 text-center">
          <p className="text-xs font-bold tracking-wider text-[#059669]">বার্ষিক অডিট ও কমিটি হ্যান্ডওভার প্যাক</p>
          <h1 className="mt-1 text-2xl font-bold text-[#065F46] sm:text-3xl">{clubNameBn}</h1>
          <p className="text-xs text-[#47635A]">{clubNameEn}</p>
          <p className="mt-2 text-sm font-semibold text-[#10231C]">
            বছর: {toBanglaDigits(selectedYear)} · প্রস্তুত তারিখ: {formatDateUnified(getLocalTodayIso())}
          </p>
        </header>

        {/* Financial Summary */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-[#065F46]">
            <Landmark className="h-5 w-5" />
            <h2 className="text-base font-bold">১. আর্থিক সারসংক্ষেপ ও তহবিল</h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-emerald-100 bg-[#ECFDF5] p-3">
              <p className="text-xs text-[#065F46]">মোট আয়</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">{formatMoneyBn(yearStats.income)}</p>
            </div>
            <div className="rounded-xl border border-rose-100 bg-rose-50 p-3">
              <p className="text-xs text-rose-800">মোট ব্যয়</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-800">{formatMoneyBn(yearStats.expense)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-[#47635A]">বার্ষিক নিট</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">{formatMoneyBn(yearStats.net)}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-3">
              <p className="text-xs text-[#47635A]">বর্তমান মোট ব্যালেন্স</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">{formatMoneyBn(totals.totalBalance)}</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#10231C]/10">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-[#47635A]">
                <tr>
                  <th className="px-3.5 py-2.5">তহবিলের নাম</th>
                  <th className="px-3.5 py-2.5 text-right">বর্তমান ব্যালেন্স</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#10231C]/6">
                {funds.map((f) => (
                  <tr key={f.id}>
                    <td className="px-3.5 py-2.5 font-medium text-[#10231C]">{f.name}</td>
                    <td className="px-3.5 py-2.5 text-right font-bold tabular-nums text-[#065F46]">
                      {formatMoneyBn(totals.fundSummaries[f.id]?.balance ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#47635A]">
            চাঁদা আদায়: {formatMoneyBn(yearStats.chanda)} · অনুদান: {formatMoneyBn(yearStats.donation)} · বর্তমান বকেয়া চাঁদা: {formatMoneyBn(totalDueAmount)}
          </p>
        </section>

        {/* Members, Events & Assets */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#10231C]/10 p-4">
            <div className="flex items-center gap-2 text-[#065F46]">
              <Users className="h-4 w-4" />
              <h3 className="text-sm font-bold">২. সদস্য সংখ্যা</h3>
            </div>
            <p className="mt-2 text-2xl font-bold text-[#10231C]">{toBanglaDigits(activeMembersCount)} জন</p>
            <p className="text-xs text-[#47635A]">সক্রিয় সদস্য · নিষ্ক্রিয়: {toBanglaDigits(inactiveMembersCount)} জন</p>
          </div>
          <div className="rounded-xl border border-[#10231C]/10 p-4">
            <div className="flex items-center gap-2 text-[#065F46]">
              <CalendarHeart className="h-4 w-4" />
              <h3 className="text-sm font-bold">৩. অনুষ্ঠান</h3>
            </div>
            <p className="mt-2 text-2xl font-bold text-[#10231C]">{toBanglaDigits(yearEvents.length)} টি</p>
            <p className="text-xs text-[#47635A]">{toBanglaDigits(selectedYear)} সালে আয়োজিত</p>
          </div>
          <div className="rounded-xl border border-[#10231C]/10 p-4">
            <div className="flex items-center gap-2 text-[#065F46]">
              <Package className="h-4 w-4" />
              <h3 className="text-sm font-bold">৪. ক্লাব সম্পদ</h3>
            </div>
            <p className="mt-2 text-2xl font-bold text-[#10231C]">{toBanglaDigits(assetsCount)} টি</p>
            <p className="text-xs text-[#47635A]">আনুমানিক মূল্য: {formatMoneyBn(assetsValue)}</p>
          </div>
        </section>

        {/* Handover Notes */}
        <section className="space-y-2">
          <div className="flex items-center gap-2 text-[#065F46]">
            <FileText className="h-4 w-4" />
            <h2 className="text-base font-bold">৫. দায়িত্ব হস্তান্তর নোট</h2>
          </div>
          <textarea
            rows={3}
            value={handoverNote}
            onChange={(e) => setHandoverNote(e.target.value)}
            placeholder="নতুন কমিটির জন্য গুরুত্বপূর্ণ নির্দেশনা, ব্যাংক হিসাব বা চলমান কাজের মন্তব্য লিখুন..."
            className="no-print w-full rounded-xl border border-[#10231C]/12 bg-white px-3.5 py-2.5 text-sm"
          />
          {handoverNote.trim() && (
            <p className="hidden whitespace-pre-wrap rounded-xl border border-[#10231C]/10 p-3 text-sm text-[#10231C] print:block">
              {handoverNote}
            </p>
          )}
        </section>

        {/* Signatures */}
        <footer className="grid grid-cols-3 gap-4 pt-12 text-center text-xs font-bold text-[#10231C]">
          <div>
            <div className="mx-auto w-28 border-t border-[#10231C]/40 pt-2">কোষাধ্যক্ষ</div>
          </div>
          <div>
            <div className="mx-auto w-28 border-t border-[#10231C]/40 pt-2">সাধারণ সম্পাদক</div>
          </div>
          <div>
            <div className="mx-auto w-28 border-t border-[#10231C]/40 pt-2">সভাপতি</div>
          </div>
        </footer>
      </article>
    </div>
  );
}
