import { useEffect, useMemo, useState } from 'react';
import { BarChart3, FileText, Image as ImageIcon, Printer, TrendingDown, TrendingUp } from 'lucide-react';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { formatDateBnEn, formatMoney, formatMonthLabel, getCurrentMonth } from '../lib/finance';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { downloadReportPdf, downloadReportPng } from '../lib/reportChartCanvas';
import { ROLE_META, isClubRole } from '../lib/roles';
import type { RoleChangeHistoryEntry } from '../lib/roleGovernance';
import { DEMO_CLUB_ID } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import type { UniversalReportPayload } from '../types/feed';
import { OWNER_CLUB_ID } from '../types/platform';

interface MonthlyRolePerformanceReportProps {
  clubId: string;
  clubNameBn: string;
}

interface RawEntry {
  type?: string;
  amount?: number;
  date?: string;
  createdBy?: string;
  createdByName?: string;
  createdAt?: { toMillis?: () => number } | null;
}

interface RawDoc {
  createdBy?: string;
  authorUid?: string;
  authorName?: string;
  createdByName?: string;
  authorRole?: string;
  date?: string;
  createdAt?: { toMillis?: () => number } | null;
}

function monthOfDoc(item: { date?: string; createdAt?: { toMillis?: () => number } | null }): string {
  if (item.date && /^\d{4}-\d{2}/.test(item.date)) {
    return item.date.slice(0, 7);
  }
  const ms = item.createdAt?.toMillis?.();
  if (ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return '';
}

function prevMonthStr(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return getCurrentMonth();
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

interface PersonMetric {
  key: string;
  name: string;
  role: string;
  incomeTotal: number;
  expenseTotal: number;
  entryCount: number;
  noticeCount: number;
  postCount: number;
  commentCount: number;
  score: number;
}

function computeMonthSummary(params: {
  month: string;
  entries: RawEntry[];
  notices: RawDoc[];
  posts: RawDoc[];
  comments: RawDoc[];
  history: RoleChangeHistoryEntry[];
}) {
  const { month, entries, notices, posts, comments, history } = params;
  const mEntries = entries.filter((e) => monthOfDoc(e) === month);
  const mNotices = notices.filter((n) => monthOfDoc(n) === month);
  const mPosts = posts.filter((p) => monthOfDoc(p) === month);
  const mComments = comments.filter((c) => monthOfDoc(c) === month);

  const incomeTotal = mEntries
    .filter((e) => e.type === 'income')
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const expenseTotal = mEntries
    .filter((e) => e.type === 'expense')
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const map = new Map<string, PersonMetric>();
  const ensure = (uid: string, name: string, roleHint = 'member') => {
    const key = uid || name || 'unknown';
    const existing = map.get(key);
    if (existing) {
      if (existing.role === 'member' && roleHint !== 'member') existing.role = roleHint;
      return existing;
    }
    const created: PersonMetric = {
      key,
      name: name || 'সদস্য',
      role: roleHint,
      incomeTotal: 0,
      expenseTotal: 0,
      entryCount: 0,
      noticeCount: 0,
      postCount: 0,
      commentCount: 0,
      score: 0,
    };
    map.set(key, created);
    return created;
  };

  for (const e of mEntries) {
    const p = ensure(e.createdBy || '', e.createdByName || 'ক্যাশিয়ার', 'cashier');
    p.entryCount += 1;
    if (e.type === 'income') p.incomeTotal += Number(e.amount || 0);
    if (e.type === 'expense') p.expenseTotal += Number(e.amount || 0);
  }
  for (const n of mNotices) {
    const p = ensure(n.createdBy || n.authorUid || '', n.createdByName || n.authorName || 'কমিটি', n.authorRole || 'general_secretary');
    p.noticeCount += 1;
  }
  for (const po of mPosts) {
    const p = ensure(po.authorUid || '', po.authorName || 'কমিটি', po.authorRole || 'member');
    p.postCount += 1;
  }
  for (const c of mComments) {
    const p = ensure(c.authorUid || '', c.authorName || 'সদস্য', c.authorRole || 'member');
    p.commentCount += 1;
  }

  // Enrich with roleChangeHistory holders for the selected month
  for (const h of history) {
    const hMonth = (h.termStart || '').slice(0, 7) || (h.electionRef || '').slice(0, 7);
    if (hMonth === month && h.targetUid) {
      const p = ensure(h.targetUid, h.targetName, h.toRole);
      p.role = h.toRole;
    }
  }

  const people = [...map.values()]
    .map((p) => ({
      ...p,
      score: p.entryCount * 2 + p.noticeCount * 3 + p.postCount * 3 + p.commentCount,
    }))
    .sort((a, b) => b.score - a.score);

  return {
    incomeTotal,
    expenseTotal,
    entryCount: mEntries.length,
    noticeCount: mNotices.length,
    postCount: mPosts.length,
    commentCount: mComments.length,
    totalActions: mEntries.length + mNotices.length + mPosts.length + mComments.length,
    people,
  };
}

export function MonthlyRolePerformanceReport({
  clubId,
  clubNameBn,
}: MonthlyRolePerformanceReportProps) {
  const demoRichData = useDemoRichData();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [compareMonth, setCompareMonth] = useState(prevMonthStr(getCurrentMonth()));
  const [loading, setLoading] = useState(true);

  const [entries, setEntries] = useState<RawEntry[]>([]);
  const [notices, setNotices] = useState<RawDoc[]>([]);
  const [posts, setPosts] = useState<RawDoc[]>([]);
  const [comments, setComments] = useState<RawDoc[]>([]);
  const [history, setHistory] = useState<RoleChangeHistoryEntry[]>([]);

  useEffect(() => {
    if (!clubId) return;
    if (clubId === DEMO_CLUB_ID && demoRichData) {
      setEntries(demoRichData.entries as unknown as RawEntry[]);
      setNotices(demoRichData.notices as unknown as RawDoc[]);
      setPosts(demoRichData.feedPosts as unknown as RawDoc[]);
      setComments(demoRichData.feedCommentsList as unknown as RawDoc[]);
      setHistory(demoRichData.roleChangeHistory);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    const isOwner = clubId === OWNER_CLUB_ID;

    const entriesRef = isOwner
      ? collection(db, 'moneyEntries')
      : collection(db, 'clubs', clubId, 'entries');
    const noticesRef = isOwner
      ? collection(db, 'notices')
      : collection(db, 'clubs', clubId, 'notices');

    Promise.all([
      getDocs(query(entriesRef, limit(400))).catch(() => null),
      getDocs(query(noticesRef, limit(200))).catch(() => null),
      getDocs(query(collection(db, 'clubPosts'), where('clubId', '==', clubId), limit(200))).catch(() => null),
      getDocs(query(collection(db, 'clubPostComments'), where('clubId', '==', clubId), limit(300))).catch(() => null),
      getDocs(query(collection(db, 'roleChangeHistory'), where('clubId', '==', clubId), limit(100))).catch(() => null),
    ])
      .then(([eSnap, nSnap, pSnap, cSnap, hSnap]) => {
        if (!active) return;
        setEntries((eSnap?.docs || []).map((d) => d.data() as RawEntry));
        setNotices((nSnap?.docs || []).map((d) => d.data() as RawDoc));
        setPosts((pSnap?.docs || []).map((d) => d.data() as RawDoc));
        setComments((cSnap?.docs || []).map((d) => d.data() as RawDoc));
        setHistory(
          (hSnap?.docs || []).map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RoleChangeHistoryEntry, 'id'>),
          })),
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clubId, demoRichData]);

  const currentStats = useMemo(
    () =>
      computeMonthSummary({
        month: selectedMonth,
        entries,
        notices,
        posts,
        comments,
        history,
      }),
    [selectedMonth, entries, notices, posts, comments, history],
  );

  const compareStats = useMemo(
    () =>
      computeMonthSummary({
        month: compareMonth,
        entries,
        notices,
        posts,
        comments,
        history,
      }),
    [compareMonth, entries, notices, posts, comments, history],
  );

  const deltaPill = (curr: number, prev: number) => {
    const diff = curr - prev;
    if (diff === 0) return <span className="text-[11px] font-semibold text-[#47635A]">সমান</span>;
    const up = diff > 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
          up ? 'bg-emerald-100 text-[#065F46]' : 'bg-rose-100 text-rose-700'
        }`}
      >
        {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
        {up ? '+' : ''}{toBanglaDigits(diff)}
      </span>
    );
  };

  const [dlBusy, setDlBusy] = useState<'pdf' | 'png' | null>(null);

  const reportPayload = useMemo<UniversalReportPayload>(() => {
    const isEmpty = currentStats.totalActions === 0;
    return {
      reportType: 'committee_performance',
      title: 'কমিটি / পদবী মাসিক রিপোর্ট',
      periodKey: selectedMonth,
      periodLabel: formatMonthLabel(selectedMonth),
      generatedDate: formatDateBnEn(getLocalTodayIso()),
      isEmpty,
      emptyMessage: isEmpty ? `${formatMonthLabel(selectedMonth)} মাসে কোনো কার্যক্রম রেকর্ড হয়নি।` : undefined,
      chartKind: 'bar',
      chartTitle: 'মাসিক আয়, ব্যয় ও কার্যক্রম',
      metrics: [
        { label: 'মোট আয়', value: formatMoney(currentStats.incomeTotal), tone: 'emerald' },
        { label: 'মোট ব্যয়', value: formatMoney(currentStats.expenseTotal), tone: 'rose' },
        { label: 'নোটিশ', value: `${toBanglaDigits(currentStats.noticeCount)}টি`, tone: 'blue' },
        { label: 'পোস্ট ও মন্তব্য', value: `${toBanglaDigits(currentStats.postCount + currentStats.commentCount)}টি`, tone: 'amber' },
      ],
      series: currentStats.people.slice(0, 6).map((p, i) => ({
        label: p.name,
        value: p.score,
        displayValue: `${toBanglaDigits(p.score)} পয়েন্ট`,
        color: ['#059669', '#0D9488', '#2563EB', '#D97706', '#7C3AED', '#475569'][i % 6],
      })),
      tableHeaders: ['ব্যক্তি', 'হিসাব', 'নোটিশ', 'পোস্ট/মন্তব্য'],
      tableRows: currentStats.people.slice(0, 12).map((p) => [
        p.name,
        toBanglaDigits(p.entryCount),
        toBanglaDigits(p.noticeCount),
        toBanglaDigits(p.postCount + p.commentCount),
      ]),
    };
  }, [currentStats, selectedMonth]);

  return (
    <section className="glass-surface space-y-4 rounded-[24px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <BarChart3 className="h-5 w-5" />
          </div>
          <h3 className="text-base font-bold text-[#10231C]">মাসিক পারফরম্যান্স রিপোর্ট</h3>
        </div>
        <div className="print:hidden flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || dlBusy !== null}
            onClick={() => {
              setDlBusy('pdf');
              void downloadReportPdf(reportPayload, { clubNameBn }).finally(() => setDlBusy(null));
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#065F46] px-3 text-xs font-bold text-white disabled:opacity-60"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{dlBusy === 'pdf' ? 'তৈরি…' : 'PDF'}</span>
          </button>
          <button
            type="button"
            disabled={loading || dlBusy !== null}
            onClick={() => {
              setDlBusy('png');
              void downloadReportPng(reportPayload, { clubNameBn }).finally(() => setDlBusy(null));
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#065F46]/25 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46] disabled:opacity-60"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{dlBusy === 'png' ? 'তৈরি…' : 'PNG'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>প্রিন্ট</span>
          </button>
        </div>
      </div>

      {/* Month & Compare Selectors */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-[#47635A]">
          নির্বাচিত মাস
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm font-bold text-[#10231C]"
          />
        </label>
        <label className="text-xs font-semibold text-[#47635A]">
          তুলনার মাস
          <input
            type="month"
            value={compareMonth}
            onChange={(e) => setCompareMonth(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm font-bold text-[#10231C]"
          />
        </label>
      </div>

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
      ) : (
        <>
          {/* Comparison Summary Grid */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'মোট আয়', curr: currentStats.incomeTotal, prev: compareStats.incomeTotal, money: true },
              { label: 'মোট ব্যয়', curr: currentStats.expenseTotal, prev: compareStats.expenseTotal, money: true },
              { label: 'নোটিশ প্রকাশ', curr: currentStats.noticeCount, prev: compareStats.noticeCount, money: false },
              { label: 'পোস্ট ও মন্তব্য', curr: currentStats.postCount + currentStats.commentCount, prev: compareStats.postCount + compareStats.commentCount, money: false },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-[#10231C]/10 bg-white p-3.5">
                <p className="text-[11px] font-semibold text-[#47635A]">{item.label}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#10231C]">
                  {item.money ? `৳${toBanglaDigits(item.curr)}` : toBanglaDigits(item.curr)}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[#5B7068]">
                  <span>আগের মাস: {item.money ? `৳${toBanglaDigits(item.prev)}` : toBanglaDigits(item.prev)}</span>
                  {deltaPill(item.curr, item.prev)}
                </div>
              </div>
            ))}
          </div>

          {/* Per-Role Holder Performance Table */}
          {currentStats.people.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#10231C]/15 bg-white/70 px-4 py-8 text-center text-xs text-[#47635A]">
              {selectedMonth} মাসে এখনো কোনো বাস্তব কার্যক্রম রেকর্ড হয়নি।
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#10231C]/10 bg-white">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="border-b border-[#10231C]/10 bg-[#F4F8F6] text-[#47635A]">
                  <tr>
                    <th className="px-3.5 py-2.5 font-bold">ব্যক্তি ও পদবি</th>
                    <th className="px-3 py-2.5 text-center font-bold">হিসাব এন্ট্রি</th>
                    <th className="px-3 py-2.5 text-right font-bold">আয় / ব্যয়</th>
                    <th className="px-3 py-2.5 text-center font-bold">নোটিশ</th>
                    <th className="px-3 py-2.5 text-center font-bold">পোস্ট</th>
                    <th className="px-3 py-2.5 text-center font-bold">মন্তব্য</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#10231C]/8">
                  {currentStats.people.map((person) => {
                    const roleLabel = isClubRole(person.role)
                      ? ROLE_META[person.role]?.label || person.role
                      : 'সদস্য';
                    return (
                      <tr key={person.key} className="hover:bg-[#F7FAF8]">
                        <td className="px-3.5 py-2.5">
                          <p className="font-bold text-[#10231C]">{person.name}</p>
                          <p className="text-[11px] font-semibold text-[#065F46]">{roleLabel}</p>
                        </td>
                        <td className="px-3 py-2.5 text-center tabular-nums font-semibold">
                          {toBanglaDigits(person.entryCount)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          <span className="font-semibold text-[#059669]">+৳{toBanglaDigits(person.incomeTotal)}</span>
                          <span className="mx-1 text-[#47635A]">/</span>
                          <span className="font-semibold text-rose-600">-৳{toBanglaDigits(person.expenseTotal)}</span>
                        </td>
                        <td className="px-3 py-2.5 text-center tabular-nums font-semibold">
                          {toBanglaDigits(person.noticeCount)}
                        </td>
                        <td className="px-3 py-2.5 text-center tabular-nums font-semibold">
                          {toBanglaDigits(person.postCount)}
                        </td>
                        <td className="px-3 py-2.5 text-center tabular-nums font-semibold">
                          {toBanglaDigits(person.commentCount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
