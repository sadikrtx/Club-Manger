import { useEffect, useMemo, useState } from 'react';
import { History, Search, ShieldAlert, X } from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { formatTimestampBnEn } from '../lib/finance';
import { ROLE_META } from '../lib/roles';
import { matchesAllWords } from '../lib/search';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';

interface AuditRow {
  id: string;
  source: 'club' | 'finance';
  category: string;
  summary: string;
  actorName: string;
  actorRole: string;
  createdAt?: Timestamp | null;
}

const CAT_LABELS: Record<string, string> = {
  all: 'সব',
  member: 'সদস্য',
  finance: 'হিসাব',
  document: 'নথি',
  attendance: 'হাজিরা',
  committee: 'কমিটি',
  inventory: 'সম্পদ',
  public_page: 'পাবলিক পেজ',
  backup: 'ব্যাকআপ',
  notification: 'বিজ্ঞপ্তি',
  settings: 'সেটিংস',
};

export function AuditLogPage() {
  const { isDemo } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { audits: financeAudits } = useFinance();
  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);

  const [clubLogs, setClubLogs] = useState<AuditRow[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  useEffect(() => {
    if (!isCommittee) return;
    if (isDemo && demoRichData) {
      setClubLogs(
        demoRichData.clubAuditLogs.map((l) => ({
          id: `c_${l.id}`,
          source: 'club',
          category: l.category || 'settings',
          summary: l.summary || '',
          actorName: l.actorName || 'অজানা',
          actorRole: l.actorRole || '',
          createdAt: l.createdAt || null,
        })),
      );
      return;
    }
    const qLogs = query(
      collection(db, 'clubAuditLogs'),
      orderBy('createdAt', 'desc'),
      limit(150),
    );
    const unsub = onSnapshot(
      qLogs,
      (snap) => {
        const list: AuditRow[] = [];
        snap.forEach((d) => {
          const data = d.data() as {
            category?: string;
            summary?: string;
            actorName?: string;
            actorRole?: string;
            createdAt?: Timestamp | null;
          };
          list.push({
            id: `c_${d.id}`,
            source: 'club',
            category: data.category || 'settings',
            summary: data.summary || '',
            actorName: data.actorName || 'অজানা',
            actorRole: data.actorRole || '',
            createdAt: data.createdAt || null,
          });
        });
        setClubLogs(list);
      },
      () => {},
    );
    return () => unsub();
  }, [isCommittee, isDemo, demoRichData]);

  const combinedLogs = useMemo(() => {
    const finRows: AuditRow[] = financeAudits.map((a) => ({
      id: `f_${a.id}`,
      source: 'finance',
      category: 'finance',
      summary: a.summary,
      actorName: a.actorName,
      actorRole: '',
      createdAt: a.createdAt || null,
    }));

    return [...clubLogs, ...finRows].sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
    );
  }, [clubLogs, financeAudits]);

  const filtered = useMemo(() => {
    return combinedLogs.filter((row) => {
      if (catFilter !== 'all' && row.category !== catFilter) return false;
      if (search.trim()) {
        return matchesAllWords([row.summary, row.actorName], search);
      }
      return true;
    });
  }, [combinedLogs, search, catFilter]);

  if (!isCommittee) {
    return (
      <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-6 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-900">শুধু কমিটির জন্য</h2>
        <p className="mt-1 text-sm text-rose-800/80">
          অডিট লগ শুধু কমিটির দায়িত্বপ্রাপ্ত সদস্যরা দেখতে পারবেন।
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
            <History className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">অডিট লগ</h1>
            <p className="text-xs text-[#47635A]">
              কমিটির গুরুত্বপূর্ণ কার্যক্রম, হিসাব পরিবর্তন, নথি ও ব্যাকআপের অপরিবর্তনীয় ইতিহাস।
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="বিবরণ বা নাম খুঁজুন…"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-10 text-sm"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="খোঁজ মুছুন"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#47635A] hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="min-h-[48px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm font-semibold"
          >
            {Object.entries(CAT_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="list-card rounded-[24px] divide-y divide-[#10231C]/8 px-5">
        {filtered.length === 0 ? (
          <div className="space-y-2.5 py-10 text-center">
            <p className="text-sm font-semibold text-[#10231C]">
              {search.trim() ? 'কোনো ফলাফল পাওয়া যায়নি' : 'কোনো অডিট রেকর্ড পাওয়া যায়নি।'}
            </p>
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
              >
                <X className="h-3.5 w-3.5" />
                <span>খোঁজ মুছুন</span>
              </button>
            )}
          </div>
        ) : (
          filtered.map((row) => {
            const roleLabel =
              row.actorRole && ROLE_META[row.actorRole as ClubRole]
                ? ROLE_META[row.actorRole as ClubRole].label
                : '';
            return (
              <div key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3.5">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#065F46]">
                      {CAT_LABELS[row.category] || row.category}
                    </span>
                    <p className="text-sm font-bold text-[#10231C]">{row.summary}</p>
                  </div>
                  <p className="text-xs text-[#47635A]">
                    সম্পাদনকারী: <strong>{row.actorName}</strong>
                    {roleLabel ? ` (${roleLabel})` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#47635A]">
                  {row.createdAt ? formatTimestampBnEn(row.createdAt) : 'এইমাত্র'}
                </span>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
