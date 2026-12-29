import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  Droplet,
  Eye,
  HeartHandshake,
  Home,
  IdCard,
  Lock,
  Megaphone,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trophy,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import {
  canAccessRoute,
  getRoleScopeSubtitle,
  isCommitteeRole,
  isFinanceManagerRole,
  isManagerRole,
  isPresidentOnly,
} from '../../lib/rolePermissions';
import { ROLE_META, ROLE_ORDER } from '../../lib/roles';
import { ClubRole } from '../../types/club';
import { type ClubRecord } from '../../types/platform';

type PreviewSubTab = 'home' | 'members' | 'finance' | 'notices' | 'permissions';

interface PreviewMember {
  id: string;
  name: string;
  memberNumber?: string;
  role: string;
  status?: string;
  bloodGroup?: string;
}

interface PreviewFund {
  id: string;
  name: string;
  openingBalance?: number;
}

interface PreviewEntry {
  id: string;
  type: string;
  amount: number;
  category?: string;
  date?: string;
  status?: string;
  note?: string;
}

interface PreviewNotice {
  id: string;
  title: string;
  body?: string;
  audience?: string;
  status?: string;
}

const ROUTE_PERMISSION_CHECKS: Array<{ path: string; label: string }> = [
  { path: '/home', label: 'হোম পাতা' },
  { path: '/card', label: 'ডিজিটাল সদস্য কার্ড' },
  { path: '/members', label: 'সদস্য তালিকা' },
  { path: '/approvals', label: 'সদস্য অনুমোদন' },
  { path: '/permissions', label: 'কমিটি ও দায়িত্ব' },
  { path: '/finance', label: 'হিসাব ও চাঁদা' },
  { path: '/finance/entries', label: 'আয়-ব্যয় এন্ট্রি' },
  { path: '/finance/approvals', label: 'খরচ অনুমোদন' },
  { path: '/sports/inventory/buy', label: 'ক্রীড়া কেনাকাটা' },
  { path: '/certificates', label: 'সদস্য সনদপত্র' },
  { path: '/public-page', label: 'পাবলিক ক্লাব পাতা' },
  { path: '/backup', label: 'ডেটা ব্যাকআপ' },
  { path: '/audit-log', label: 'অডিট লগ' },
];

export function SuperAdminClubRolePreview({
  club,
  clubs,
  previewRole,
  onChangeClub,
  onChangeRole,
  onOpenClub360,
  onExit,
}: {
  club: ClubRecord;
  clubs: ClubRecord[];
  previewRole: ClubRole;
  onChangeClub: (nextClub: ClubRecord) => void;
  onChangeRole: (nextRole: ClubRole) => void;
  onOpenClub360: (targetClub: ClubRecord) => void;
  onExit: () => void;
}) {
  const [subTab, setSubTab] = useState<PreviewSubTab>('home');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [members, setMembers] = useState<PreviewMember[]>([]);
  const [funds, setFunds] = useState<PreviewFund[]>([]);
  const [entries, setEntries] = useState<PreviewEntry[]>([]);
  const [notices, setNotices] = useState<PreviewNotice[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setMembers([]);
    setFunds([]);
    setEntries([]);
    setNotices([]);

    void (async () => {
      try {
        const isOwner = Boolean(club.isOwnerClub) || club.id === 'banbaria-genius-student-club';
        const memCol = isOwner ? collection(db, 'members') : collection(db, 'clubs', club.id, 'members');
        const fundCol = isOwner ? collection(db, 'funds') : collection(db, 'clubs', club.id, 'funds');
        const entryCol = isOwner ? collection(db, 'moneyEntries') : collection(db, 'clubs', club.id, 'entries');
        const noticeCol = isOwner ? collection(db, 'notices') : collection(db, 'clubs', club.id, 'notices');

        const [memSnap, fundSnap, entrySnap, noticeSnap] = await Promise.all([
          getDocs(query(memCol, limit(120))),
          getDocs(query(fundCol, limit(30))),
          getDocs(query(entryCol, limit(100))),
          getDocs(query(noticeCol, limit(50))),
        ]);

        if (!active) return;

        setMembers(
          memSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              name: String(data.name || 'সদস্য'),
              memberNumber: data.memberNumber ? String(data.memberNumber) : undefined,
              role: String(data.role || ClubRole.MEMBER),
              status: data.status ? String(data.status) : 'active',
              bloodGroup: data.bloodGroup ? String(data.bloodGroup) : undefined,
            };
          }),
        );

        setFunds(
          fundSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              name: String(data.name || 'মূল তহবিল'),
              openingBalance: Number(data.openingBalance || 0),
            };
          }),
        );

        setEntries(
          entrySnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              type: String(data.type || 'income'),
              amount: Number(data.amount || 0),
              category: data.category ? String(data.category) : '',
              date: data.date ? String(data.date) : '',
              status: data.status ? String(data.status) : 'active',
              note: data.note ? String(data.note) : '',
            };
          }),
        );

        setNotices(
          noticeSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              title: String(data.title || 'নোটিশ'),
              body: data.body ? String(data.body) : '',
              audience: data.audience ? String(data.audience) : 'all',
              status: data.status ? String(data.status) : 'active',
            };
          }),
        );
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'ক্লাবের তথ্য লোড করা যায়নি।');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [club.id, club.isOwnerClub]);

  const roleMeta = ROLE_META[previewRole];
  const scopeNote = getRoleScopeSubtitle(previewRole);
  const isCommittee = isCommitteeRole(previewRole);
  const isPresident = isPresidentOnly(previewRole);
  const isManager = isManagerRole(previewRole);
  const isFinanceWriter = isFinanceManagerRole(previewRole);
  const canViewClubFinance =
    previewRole === ClubRole.PRESIDENT ||
    previewRole === ClubRole.CASHIER ||
    previewRole === ClubRole.GENERAL_SECRETARY ||
    previewRole === ClubRole.VICE_PRESIDENT;

  const activeMembers = useMemo(
    () => members.filter((m) => m.status !== 'inactive' && m.status !== 'left' && m.status !== 'removed'),
    [members],
  );
  const committeeMembers = useMemo(
    () => activeMembers.filter((m) => isCommitteeRole(m.role as ClubRole)),
    [activeMembers],
  );
  const donorsCount = useMemo(
    () =>
      activeMembers.filter(
        (m) => m.bloodGroup && m.bloodGroup !== 'unknown' && m.bloodGroup !== '',
      ).length,
    [activeMembers],
  );

  const financeSummary = useMemo(() => {
    const activeEntries = entries.filter((e) => e.status !== 'voided');
    const income = activeEntries
      .filter((e) => e.type === 'income')
      .reduce((s, e) => s + (Number.isFinite(e.amount) ? e.amount : 0), 0);
    const expense = activeEntries
      .filter((e) => e.type === 'expense')
      .reduce((s, e) => s + (Number.isFinite(e.amount) ? e.amount : 0), 0);
    const opening = funds.reduce(
      (s, f) => s + (Number.isFinite(f.openingBalance || 0) ? f.openingBalance || 0 : 0),
      0,
    );
    return { income, expense, net: opening + income - expense, count: activeEntries.length };
  }, [entries, funds]);

  const visibleNotices = useMemo(
    () =>
      notices.filter((n) => {
        if (n.status === 'archived') return false;
        return isCommittee ? true : n.audience !== 'committee';
      }),
    [notices, isCommittee],
  );

  const clubNavItems: Array<{ id: PreviewSubTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'হোম', icon: Home },
    { id: 'members', label: isCommittee ? 'সদস্য' : 'কমিটি', icon: Users },
    { id: 'finance', label: 'হিসাব', icon: Wallet },
    { id: 'notices', label: 'নোটিশ', icon: Megaphone },
    { id: 'permissions', label: 'অধিকার', icon: ShieldCheck },
  ];

  const isMobileFrame = viewport === 'mobile';

  return (
    <section
      aria-label="ভূমিকা প্রিভিউ"
      className="space-y-3 rounded-2xl border border-amber-400/60 bg-white p-3.5 shadow-sm dark:border-amber-400/35 dark:bg-[#0B1722] sm:p-4"
    >
      {/* Clean Single Control Bar: badge + one club selector + one role selector + viewport + exit */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-amber-300/60 pb-3 dark:border-amber-400/20">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white dark:bg-amber-500 dark:text-amber-950">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            প্রিভিউ · শুধুমাত্র দেখা
          </span>

          <select
            aria-label="ক্লাব নির্বাচন করুন"
            value={club.id}
            onChange={(e) => {
              const found = clubs.find((c) => c.id === e.target.value);
              if (found) onChangeClub(found);
            }}
            className="min-h-[36px] max-w-[220px] rounded-xl border border-[#10231C]/15 bg-[#F6FAF8] px-2.5 text-xs font-semibold text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-white/15 dark:bg-[#08131E] dark:text-white"
          >
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameBn}
              </option>
            ))}
          </select>

          <select
            aria-label="ভূমিকা নির্বাচন করুন"
            value={previewRole}
            onChange={(e) => onChangeRole(e.target.value as ClubRole)}
            className="min-h-[36px] rounded-xl border border-[#059669]/35 bg-emerald-50 px-2.5 text-xs font-bold text-[#065F46] focus:border-[#059669] focus:outline-none dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200"
          >
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center rounded-xl border border-[#10231C]/10 bg-[#F3F7F5] p-0.5 sm:flex dark:border-white/10 dark:bg-white/[0.05]">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              aria-label="ডেস্কটপ ভিউ"
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                viewport === 'desktop'
                  ? 'bg-white text-[#065F46] shadow-xs dark:bg-emerald-600 dark:text-white'
                  : 'text-[#47635A] dark:text-slate-300'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              aria-label="মোবাইল ভিউ"
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                viewport === 'mobile'
                  ? 'bg-white text-[#065F46] shadow-xs dark:bg-emerald-600 dark:text-white'
                  : 'text-[#47635A] dark:text-slate-300'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenClub360(club)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F7F5] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.1]"
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ক্লাব বিবরণ</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-700 dark:bg-amber-500 dark:text-amber-950 dark:hover:bg-amber-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>বন্ধ করুন</span>
          </button>
        </div>
      </div>

      {/* Actual Club App Frame (read-only simulation with live club data) */}
      <div className="flex justify-center">
        <div
          className={`w-full overflow-hidden rounded-2xl border border-[#10231C]/12 bg-[#F3F7F5] transition-all dark:border-white/12 dark:bg-[#06130F] ${
            isMobileFrame ? 'max-w-[390px] shadow-xl' : ''
          }`}
        >
          {/* Mirror of Club App Emerald Header */}
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#064E3B] to-[#059669] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-sm font-bold text-white">
                {(club.nameBn || 'ক').slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight">{club.nameBn}</p>
                <p className="truncate text-[11px] text-emerald-100">
                  {roleMeta.label} · শুধুমাত্র দেখা
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[10px] font-bold">
                <Lock className="h-3 w-3" aria-hidden="true" />
                সম্পাদনা বন্ধ
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
          </div>

          {/* Club App Content Body */}
          <div className="min-h-[320px] space-y-3.5 p-4">
            {loadError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{loadError}</span>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-xl bg-white dark:bg-white/[0.06]"
                  />
                ))}
              </div>
            ) : (
              <>
                {subTab === 'home' && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-[#059669]/15 bg-white p-4 dark:border-emerald-400/15 dark:bg-[#0B1F19]">
                      <p className="text-xs font-semibold text-[#059669] dark:text-emerald-300">
                        {roleMeta.label} ভিউ
                      </p>
                      <p className="mt-0.5 text-base font-bold text-[#072B22] dark:text-white">
                        {roleMeta.dashboardTitle}
                      </p>
                      {scopeNote && (
                        <p className="mt-0.5 text-xs text-[#47635A] dark:text-slate-300">
                          {scopeNote}
                        </p>
                      )}
                    </div>

                    <div
                      className={`grid gap-3 ${
                        isMobileFrame ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'
                      }`}
                    >
                      <div className="rounded-xl border border-[#10231C]/8 bg-white p-3.5 dark:border-white/8 dark:bg-[#0B1F19]">
                        <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                          {isCommittee ? 'সক্রিয় সদস্য' : 'ক্লাব অবস্থান'}
                        </p>
                        <p className="mt-1 text-xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                          {isCommittee ? toBanglaDigits(activeMembers.length) : 'সক্রিয়'}
                        </p>
                      </div>

                      {canViewClubFinance ? (
                        <div className="rounded-xl border border-[#10231C]/8 bg-white p-3.5 dark:border-white/8 dark:bg-[#0B1F19]">
                          <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                            মোট তহবিল
                          </p>
                          <p className="mt-1 text-xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                            ৳{toBanglaDigits(financeSummary.net)}
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-[#10231C]/8 bg-white p-3.5 dark:border-white/8 dark:bg-[#0B1F19]">
                          <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                            চাঁদা
                          </p>
                          <p className="mt-1 text-sm font-bold text-[#10231C] dark:text-white">
                            ব্যক্তিগত হিসাব
                          </p>
                        </div>
                      )}

                      <div className="rounded-xl border border-[#10231C]/8 bg-white p-3.5 dark:border-white/8 dark:bg-[#0B1F19]">
                        <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                          {previewRole === ClubRole.SOCIAL_WELFARE_SECRETARY ? 'রক্তদাতা' : 'নোটিশ'}
                        </p>
                        <p className="mt-1 text-xl font-bold tabular-nums text-[#10231C] dark:text-white">
                          {previewRole === ClubRole.SOCIAL_WELFARE_SECRETARY
                            ? toBanglaDigits(donorsCount)
                            : toBanglaDigits(visibleNotices.length)}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#10231C]/8 bg-white p-3.5 dark:border-white/8 dark:bg-[#0B1F19]">
                        <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                          দায়িত্ব
                        </p>
                        <p className="mt-1 text-xs font-bold text-[#10231C] dark:text-white">
                          {isPresident
                            ? 'পূর্ণ নিয়ন্ত্রণ'
                            : isManager
                              ? 'ব্যবস্থাপনা'
                              : isFinanceWriter
                                ? 'হিসাব এন্ট্রি'
                                : 'সাধারণ ব্যবহার'}
                        </p>
                      </div>
                    </div>

                    <div className={`grid gap-2.5 ${isMobileFrame ? 'grid-cols-1' : 'sm:grid-cols-3'}`}>
                      <div className="flex items-start gap-2.5 rounded-xl border border-[#10231C]/8 bg-white p-3 text-xs dark:border-white/8 dark:bg-[#0B1F19]">
                        <IdCard className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                        <span className="text-[#334B43] dark:text-slate-300">
                          ডিজিটাল কার্ড, নিজের রসিদ ও ক্লাব চ্যাট সবার জন্য চালু।
                        </span>
                      </div>
                      <div className="flex items-start gap-2.5 rounded-xl border border-[#10231C]/8 bg-white p-3 text-xs dark:border-white/8 dark:bg-[#0B1F19]">
                        {previewRole === ClubRole.SPORTS_SECRETARY ? (
                          <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                        ) : (
                          <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                        )}
                        <span className="text-[#334B43] dark:text-slate-300">
                          {isCommittee
                            ? `কমিটির ${toBanglaDigits(committeeMembers.length)} জন সদস্যের সাথে সমন্বয়।`
                            : 'শুধু সাধারণ নোটিশ, নির্বাচন ও ব্যক্তিগত তথ্য।'}
                        </span>
                      </div>
                      <div className="flex items-start gap-2.5 rounded-xl border border-[#10231C]/8 bg-white p-3 text-xs dark:border-white/8 dark:bg-[#0B1F19]">
                        <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                        <span className="text-[#334B43] dark:text-slate-300">
                          {canViewClubFinance
                            ? 'মোট তহবিল ও লেনদেন দেখার অনুমতি আছে।'
                            : 'ক্লাবের মোট ব্যালেন্স এই ভূমিকায় লুকানো।'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {subTab === 'members' && (
                  <div className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-white dark:border-white/10 dark:bg-[#0B1F19]">
                    <div className="flex items-center justify-between border-b border-[#10231C]/8 px-4 py-2.5 text-xs font-bold text-[#10231C] dark:border-white/8 dark:text-white">
                      <span>
                        {isCommittee
                          ? `সদস্য তালিকা (${toBanglaDigits(activeMembers.length)})`
                          : `কমিটি (${toBanglaDigits(committeeMembers.length)})`}
                      </span>
                      <span className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                        {isCommittee ? 'সকল সক্রিয় সদস্য' : 'শুধু কমিটি দৃশ্যমান'}
                      </span>
                    </div>
                    <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                      {(isCommittee ? activeMembers : committeeMembers).slice(0, 40).map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#10231C] dark:text-white">{m.name}</p>
                            <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                              {m.memberNumber ? `নং ${toBanglaDigits(m.memberNumber)}` : '—'}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 text-[11px]">
                            {isCommittee && m.bloodGroup && m.bloodGroup !== 'unknown' && (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                <Droplet className="h-3 w-3" aria-hidden="true" />
                                {m.bloodGroup}
                              </span>
                            )}
                            <span className="font-semibold text-[#065F46] dark:text-emerald-300">
                              {ROLE_META[(m.role as ClubRole) || ClubRole.MEMBER]?.label || m.role}
                            </span>
                          </div>
                        </div>
                      ))}
                      {(isCommittee ? activeMembers : committeeMembers).length === 0 && (
                        <p className="px-4 py-6 text-center text-xs text-[#47635A] dark:text-slate-400">
                          কোনো সদস্য তথ্য নেই।
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {subTab === 'finance' && (
                  !canViewClubFinance ? (
                    <div className="rounded-xl border border-[#10231C]/10 bg-white p-8 text-center dark:border-white/10 dark:bg-[#0B1F19]">
                      <Lock className="mx-auto h-6 w-6 text-[#059669]" aria-hidden="true" />
                      <p className="mt-2 text-sm font-bold text-[#10231C] dark:text-white">
                        ক্লাবের মোট হিসাব এই ভূমিকায় লুকানো
                      </p>
                      <p className="mt-1 text-xs text-[#47635A] dark:text-slate-400">
                        {roleMeta.label} শুধু নিজের চাঁদা ও রসিদ দেখতে পারেন।
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className={`grid gap-2.5 ${isMobileFrame ? 'grid-cols-1' : 'grid-cols-3'}`}>
                        <div className="rounded-xl border border-emerald-200 bg-white p-3.5 dark:border-emerald-500/20 dark:bg-[#0B1F19]">
                          <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">মোট জমা</p>
                          <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                            ৳{toBanglaDigits(financeSummary.income)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-rose-200 bg-white p-3.5 dark:border-rose-500/20 dark:bg-[#0B1F19]">
                          <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">মোট খরচ</p>
                          <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300">
                            ৳{toBanglaDigits(financeSummary.expense)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#10231C]/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#0B1F19]">
                          <p className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">নিট ব্যালেন্স</p>
                          <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C] dark:text-white">
                            ৳{toBanglaDigits(financeSummary.net)}
                          </p>
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-white dark:border-white/10 dark:bg-[#0B1F19]">
                        <div className="border-b border-[#10231C]/8 px-4 py-2.5 text-xs font-bold text-[#10231C] dark:border-white/8 dark:text-white">
                          সাম্প্রতিক লেনদেন ({toBanglaDigits(financeSummary.count)})
                        </div>
                        <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                          {entries.slice(0, 15).map((en) => (
                            <div key={en.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#10231C] dark:text-white">
                                  {en.note || en.category || 'লেনদেন'}
                                </p>
                                <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                                  {en.date ? toBanglaDigits(en.date) : '—'}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 font-bold tabular-nums ${
                                  en.type === 'expense'
                                    ? 'text-rose-700 dark:text-rose-300'
                                    : 'text-[#065F46] dark:text-emerald-300'
                                }`}
                              >
                                {en.type === 'expense' ? '-' : '+'}৳{toBanglaDigits(en.amount)}
                              </span>
                            </div>
                          ))}
                          {entries.length === 0 && (
                            <p className="px-4 py-6 text-center text-xs text-[#47635A] dark:text-slate-400">
                              কোনো লেনদেন নেই।
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                )}

                {subTab === 'notices' && (
                  <div className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-white dark:border-white/10 dark:bg-[#0B1F19]">
                    <div className="border-b border-[#10231C]/8 px-4 py-2.5 text-xs font-bold text-[#10231C] dark:border-white/8 dark:text-white">
                      নোটিশ ({toBanglaDigits(visibleNotices.length)})
                    </div>
                    <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                      {visibleNotices.slice(0, 20).map((n) => (
                        <div key={n.id} className="space-y-1 px-4 py-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-[#10231C] dark:text-white">{n.title}</p>
                            <span className="shrink-0 text-[11px] text-[#065F46] dark:text-emerald-300">
                              {n.audience === 'committee' ? 'শুধু কমিটি' : 'সবার জন্য'}
                            </span>
                          </div>
                          {n.body && (
                            <p className="line-clamp-2 text-[#47635A] dark:text-slate-300">{n.body}</p>
                          )}
                        </div>
                      ))}
                      {visibleNotices.length === 0 && (
                        <p className="px-4 py-6 text-center text-xs text-[#47635A] dark:text-slate-400">
                          কোনো নোটিশ নেই।
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {subTab === 'permissions' && (
                  <div className={`grid gap-2 ${isMobileFrame ? 'grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
                    {ROUTE_PERMISSION_CHECKS.map((item) => {
                      const allowed = canAccessRoute(previewRole, item.path);
                      return (
                        <div
                          key={item.path}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-[#0B1F19]"
                        >
                          <span className="truncate font-medium text-[#10231C] dark:text-slate-100">
                            {item.label}
                          </span>
                          {allowed ? (
                            <span className="inline-flex shrink-0 items-center gap-1 font-bold text-[#059669] dark:text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              খোলা
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              বন্ধ
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Mirror of Club App Bottom Navigation */}
          <nav
            aria-label="ক্লাব প্রিভিউ নেভিগেশন"
            className="grid grid-cols-5 border-t border-[#10231C]/10 bg-white px-1 py-1.5 dark:border-white/10 dark:bg-[#091913]"
          >
            {clubNavItems.map((item) => {
              const Icon = item.icon;
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[10px] font-semibold transition ${
                    active
                      ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="mt-0.5">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </section>
  );
}
