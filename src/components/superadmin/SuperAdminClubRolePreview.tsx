import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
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
  ShieldAlert,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { getPlanNameBn, toBanglaDigits } from '../../lib/format';
import {
  canAccessRoute,
  getDashboardArchetype,
  getRoleScopeSubtitle,
  isCommitteeRole,
  isFinanceManagerRole,
  isManagerRole,
  isPresidentOnly,
} from '../../lib/rolePermissions';
import { ROLE_META, ROLE_ORDER } from '../../lib/roles';
import { ClubRole } from '../../types/club';
import {
  SUBSCRIPTION_STATUS_LABELS,
  getEffectiveClubStatus,
  type ClubRecord,
} from '../../types/platform';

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
  category?: string;
  status?: string;
}

const CORE_ROLE_CHIPS: ClubRole[] = [
  ClubRole.PRESIDENT,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.MEMBER,
];

const ROUTE_PERMISSION_CHECKS: Array<{ path: string; label: string }> = [
  { path: '/home', label: 'হোম ড্যাশবোর্ড (/home)' },
  { path: '/card', label: 'আমার ডিজিটাল কার্ড (/card)' },
  { path: '/members', label: 'পূর্ণাঙ্গ সদস্য তালিকা (/members)' },
  { path: '/approvals', label: 'ব্যবহারকারী অনুমোদন (/approvals)' },
  { path: '/permissions', label: 'কমিটি ও দায়িত্ব (/permissions)' },
  { path: '/finance', label: 'হিসাব ও চাঁদা (/finance)' },
  { path: '/finance/entries', label: 'হিসাব এন্ট্রি তৈরি (/finance/entries)' },
  { path: '/finance/approvals', label: 'খরচ অনুমোদন (/finance/approvals)' },
  { path: '/sports/inventory/buy', label: 'ক্রীড়া কেনাকাটা (/sports/inventory/buy)' },
  { path: '/certificates', label: 'সদস্য সনদপত্র (/certificates)' },
  { path: '/public-page', label: 'পাবলিক ক্লাব পাতা (/public-page)' },
  { path: '/backup', label: 'ডেটা ব্যাকআপ (/backup)' },
  { path: '/audit-log', label: 'অডিট লগ (/audit-log)' },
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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [members, setMembers] = useState<PreviewMember[]>([]);
  const [funds, setFunds] = useState<PreviewFund[]>([]);
  const [entries, setEntries] = useState<PreviewEntry[]>([]);
  const [notices, setNotices] = useState<PreviewNotice[]>([]);

  // Strictly read-only Firestore fetch scoped to the selected club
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
              category: data.category ? String(data.category) : 'general',
              status: data.status ? String(data.status) : 'active',
            };
          }),
        );
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'ক্লাবের তথ্য লোড করতে সমস্যা হয়েছে।';
        setLoadError(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [club.id, club.isOwnerClub]);

  const roleMeta = ROLE_META[previewRole];
  const archetype = getDashboardArchetype(previewRole);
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
    const opening = funds.reduce((s, f) => s + (Number.isFinite(f.openingBalance || 0) ? (f.openingBalance || 0) : 0), 0);
    return { income, expense, net: opening + income - expense, count: activeEntries.length };
  }, [entries, funds]);

  const visibleNotices = useMemo(() => {
    return notices.filter((n) => {
      if (n.status === 'archived') return false;
      if (isCommittee) return true;
      return n.audience !== 'committee';
    });
  }, [notices, isCommittee]);

  const clubStatus = getEffectiveClubStatus(club);

  return (
    <section
      aria-label="সুপার অ্যাডমিন ক্লাব ও ভূমিকা প্রিভিউ"
      className="space-y-4 rounded-[26px] border-2 border-amber-400/70 bg-white p-4 shadow-lg dark:border-amber-400/40 dark:bg-[#0B1722] sm:p-5"
    >
      {/* 1. Prominent Sticky Read-Only Preview Banner */}
      <div className="sticky top-16 z-20 flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/98 p-3.5 text-amber-950 shadow-sm backdrop-blur-md dark:border-amber-400/35 dark:bg-amber-950/90 dark:text-amber-100">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white shadow-xs">
              <Eye className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white dark:bg-amber-500 dark:text-amber-950">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  সুপার অ্যাডমিন প্রিভিউ (Read-Only)
                </span>
                <span className="truncate text-sm font-bold text-amber-950 dark:text-white">
                  {club.nameBn}
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-[#065F46] ring-1 ring-amber-300/80 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-500/30">
                  ভূমিকা: {roleMeta.label}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] font-medium text-amber-900/85 dark:text-amber-200/85">
                প্ল্যান: {getPlanNameBn(club.planName || club.planId)} · অবস্থা:{' '}
                {SUBSCRIPTION_STATUS_LABELS[clubStatus]} · লিংক: /c/{club.slug} · শুধুমাত্র দেখার জন্য (তথ্য পরিবর্তন নিষ্ক্রিয়)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenClub360(club)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-white/10 dark:text-amber-100 dark:hover:bg-white/15"
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ক্লাব ৩৬০</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-amber-800 dark:bg-amber-500 dark:text-amber-950 dark:hover:bg-amber-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>প্রিভিউ বন্ধ করুন (সুপার অ্যাডমিনে ফিরুন)</span>
            </button>
          </div>
        </div>

        {/* Club & Role Selectors (Super Admin only) */}
        <div className="grid grid-cols-1 gap-2.5 border-t border-amber-300/70 pt-3 dark:border-amber-400/20 lg:grid-cols-12 lg:items-center">
          <div className="flex items-center gap-2 lg:col-span-4">
            <label
              htmlFor="sa-preview-club-select"
              className="shrink-0 text-[11px] font-bold text-amber-950 dark:text-amber-100"
            >
              ক্লাব:
            </label>
            <select
              id="sa-preview-club-select"
              value={club.id}
              onChange={(e) => {
                const found = clubs.find((c) => c.id === e.target.value);
                if (found) onChangeClub(found);
              }}
              className="min-h-[36px] w-full min-w-0 rounded-xl border border-amber-300 bg-white px-2.5 text-xs font-bold text-[#10231C] focus:border-[#059669] focus:outline-none dark:border-amber-400/30 dark:bg-[#08131E] dark:text-white"
            >
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameBn} ({c.district || c.slug})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 lg:col-span-8">
            <span className="mr-1 text-[11px] font-bold text-amber-950 dark:text-amber-100">
              ভূমিকা প্রিভিউ:
            </span>
            {CORE_ROLE_CHIPS.map((r) => {
              const active = r === previewRole;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeRole(r)}
                  className={`min-h-[32px] rounded-xl px-2.5 text-[11px] font-bold transition ${
                    active
                      ? 'bg-[#059669] text-white shadow-xs'
                      : 'border border-amber-300/80 bg-white text-[#10231C] hover:bg-emerald-50 dark:border-amber-400/25 dark:bg-[#08131E] dark:text-slate-200'
                  }`}
                >
                  {ROLE_META[r].label}
                </button>
              );
            })}
            <select
              aria-label="সব ভূমিকা থেকে নির্বাচন করুন"
              value={previewRole}
              onChange={(e) => onChangeRole(e.target.value as ClubRole)}
              className="min-h-[32px] rounded-xl border border-amber-300 bg-white px-2 text-[11px] font-bold text-[#065F46] focus:border-[#059669] focus:outline-none dark:border-amber-400/30 dark:bg-[#08131E] dark:text-emerald-300"
            >
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. Preview Sub-Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'home', label: 'হোম ও ড্যাশবোর্ড', icon: Home },
            { id: 'members', label: 'সদস্য ও কমিটি', icon: Users },
            { id: 'finance', label: 'হিসাব ও চাঁদা', icon: Wallet },
            { id: 'notices', label: 'নোটিশ ও কার্যক্রম', icon: Megaphone },
            { id: 'permissions', label: 'অনুমতি ও মডিউল', icon: ShieldCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
                active
                  ? 'border-[#059669] bg-[#059669] text-white shadow-xs'
                  : 'border-[#10231C]/12 bg-[#F6F8F7] text-[#47635A] hover:text-[#10231C] dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-2xl border border-[#10231C]/8 bg-[#F4F7F6] dark:border-white/10 dark:bg-white/[0.04]"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {/* TAB 1: HOME & ROLE DASHBOARD */}
          {subTab === 'home' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#059669]/20 bg-[#ECFDF5]/60 p-4 dark:border-emerald-400/20 dark:bg-emerald-950/35">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-[#059669] dark:text-emerald-300">
                      {club.nameBn} · ড্যাশবোর্ড আর্কিটাইপ: {archetype}
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-[#064E3B] dark:text-white">
                      {roleMeta.dashboardTitle}
                    </h2>
                    <p className="text-xs text-[#47635A] dark:text-slate-300">
                      {scopeNote || roleMeta.dashboardSubtitle}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#065F46] dark:border-emerald-400/25 dark:bg-[#08131E] dark:text-emerald-200">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    তৈরি/সম্পাদনা বোতাম নিষ্ক্রিয় (Read-Only)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#10231C]/10 bg-[#F8FAF9] p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-xs font-medium text-[#47635A] dark:text-slate-400">
                    {isCommittee ? 'মোট সক্রিয় সদস্য' : 'ক্লাবের সক্রিয় অবস্থা'}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                    {isCommittee ? toBanglaDigits(activeMembers.length) : 'সক্রিয় সদস্য'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] dark:text-slate-400">
                    {isCommittee ? `কমিটি: ${toBanglaDigits(committeeMembers.length)} জন` : 'শুধুমাত্র ব্যক্তিগত কার্ড ও নোটিশ'}
                  </p>
                </div>

                {canViewClubFinance ? (
                  <div className="rounded-2xl border border-[#10231C]/10 bg-[#F8FAF9] p-4 dark:border-white/10 dark:bg-white/[0.03]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-slate-400">নিট ক্লাব তহবিল</p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                      ৳{toBanglaDigits(financeSummary.net)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#47635A] dark:text-slate-400">
                      {isFinanceWriter ? 'আয়-ব্যয় এন্ট্রির অনুমতি আছে' : 'হিসাব শুধু দেখার অনুমতি'}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[#10231C]/10 bg-[#F8FAF9] p-4 dark:border-white/10 dark:bg-white/[0.03]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-slate-400">ক্লাব তহবিল</p>
                    <p className="mt-1.5 text-sm font-bold text-[#10231C] dark:text-white">
                      ব্যক্তিগত চাঁদা মোড
                    </p>
                    <p className="mt-1 text-[11px] text-[#47635A] dark:text-slate-400">
                      মোট ক্লাব ব্যালেন্স এই ভূমিকায় লুকানো থাকে
                    </p>
                  </div>
                )}

                <div className="rounded-2xl border border-[#10231C]/10 bg-[#F8FAF9] p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-xs font-medium text-[#47635A] dark:text-slate-400">
                    {previewRole === ClubRole.SOCIAL_WELFARE_SECRETARY ? 'নিবন্ধিত রক্তদাতা' : 'দৃশ্যমান নোটিশ'}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#10231C] dark:text-white">
                    {previewRole === ClubRole.SOCIAL_WELFARE_SECRETARY
                      ? toBanglaDigits(donorsCount)
                      : toBanglaDigits(visibleNotices.length)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] dark:text-slate-400">
                    {isCommittee ? 'সাধারণ + কমিটির নোটিশ' : 'শুধু সবার জন্য নোটিশ'}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#10231C]/10 bg-[#F8FAF9] p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-xs font-medium text-[#47635A] dark:text-slate-400">ক্লাব সেটিংস ও ব্যাকআপ</p>
                  <p className="mt-1.5 text-sm font-bold text-[#10231C] dark:text-white">
                    {isPresident ? 'প্ল্যান ও ব্যাকআপ দৃশ্যমান' : 'ব্যক্তিগত ভাষা ও থিম'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] dark:text-slate-400">
                    {isPresident ? 'সভাপতির জন্য সংরক্ষিত' : 'প্ল্যান/বিলিং ও ব্যাকআপ লুকানো'}
                  </p>
                </div>
              </div>

              {/* Role Capability Summary Strip */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-2xl border border-[#10231C]/10 p-4 dark:border-white/10">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#065F46] dark:text-emerald-300">
                    <IdCard className="h-4 w-4" aria-hidden="true" />
                    <span>ব্যক্তিগত মডিউল</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#47635A] dark:text-slate-300">
                    ডিজিটাল সদস্য কার্ড, নিজস্ব চাঁদার রসিদ, প্রোফাইল ও ক্লাব চ্যাট — সবার জন্য খোলা।
                  </p>
                </div>
                <div className="rounded-2xl border border-[#10231C]/10 p-4 dark:border-white/10">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#065F46] dark:text-emerald-300">
                    {previewRole === ClubRole.SPORTS_SECRETARY ? (
                      <Trophy className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>দায়িত্বের পরিসর</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#47635A] dark:text-slate-300">
                    {isPresident
                      ? 'সব অনুমোদন, ভূমিকা বণ্টন, ব্যাকআপ, প্ল্যান ও পূর্ণ তদারকি।'
                      : isManager
                        ? 'সদস্য আবেদন অনুমোদন, নোটিশ/সভা প্রকাশ ও পাবলিক পেজ পরিচালনা।'
                        : previewRole === ClubRole.CASHIER
                          ? 'মাসিক চাঁদা আদায়, রসিদ, ফান্ড এন্ট্রি ও বকেয়া অনুস্মারক।'
                          : previewRole === ClubRole.SPORTS_SECRETARY
                            ? 'খেলাধুলা দল, ম্যাচ, টুর্নামেন্ট ও ক্রীড়া সরঞ্জাম পরিচালনা।'
                            : previewRole === ClubRole.SOCIAL_WELFARE_SECRETARY
                              ? 'রক্তদান নেটওয়ার্ক, মানবিক সহায়তা ও ত্রাণ কার্যক্রম।'
                              : 'সাধারণ সদস্য — শুধুমাত্র নিজের তথ্য, সাধারণ নোটিশ ও নির্বাচনে ভোট।'}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#10231C]/10 p-4 dark:border-white/10">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#065F46] dark:text-emerald-300">
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    <span>আর্থিক গোপনীয়তা</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#47635A] dark:text-slate-300">
                    {canViewClubFinance
                      ? 'ক্লাব তহবিলের মোট ব্যালেন্স ও লেনদেন দেখতে পারবেন।'
                      : 'অন্য সদস্যের চাঁদা ও ক্লাব মোট ব্যালেন্স সম্পূর্ণ গোপন থাকবে।'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MEMBERS & COMMITTEE */}
          {subTab === 'members' && (
            <div className="space-y-3">
              {!isCommittee && (
                <div className="rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/40 dark:text-amber-100">
                  সদস্য ভূমিকার বাস্তব সীমাবদ্ধতা: পূর্ণাঙ্গ সদস্য তালিকা (/members) ও সদস্য যোগ/সম্পাদনা বোতাম সম্পূর্ণ বন্ধ থাকে। এখানে শুধু পাবলিক কমিটির তালিকা প্রদর্শিত হচ্ছে।
                </div>
              )}

              <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 dark:border-white/10">
                <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-[#F8FAF9] px-4 py-2.5 text-xs font-bold text-[#10231C] dark:border-white/10 dark:bg-white/[0.04] dark:text-white">
                  <span>
                    {isCommittee
                      ? `সদস্য ডিরেক্টরি (${toBanglaDigits(activeMembers.length)} জন)`
                      : `ক্লাব কমিটি (${toBanglaDigits(committeeMembers.length)} জন)`}
                  </span>
                  <span className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                    শুধুমাত্র দেখার জন্য
                  </span>
                </div>
                <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                  {(isCommittee ? activeMembers : committeeMembers).slice(0, 40).map((m) => {
                    const roleLabel = ROLE_META[(m.role as ClubRole) || ClubRole.MEMBER]?.label || m.role;
                    return (
                      <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C] dark:text-white">{m.name}</p>
                          <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                            {m.memberNumber ? `নং ${toBanglaDigits(m.memberNumber)}` : 'নম্বর নির্ধারিত নয়'}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {isCommittee && m.bloodGroup && m.bloodGroup !== 'unknown' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                              <Droplet className="h-3 w-3" aria-hidden="true" />
                              {m.bloodGroup}
                            </span>
                          )}
                          <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                            {roleLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {(isCommittee ? activeMembers : committeeMembers).length === 0 && (
                    <p className="px-4 py-6 text-center text-xs text-[#47635A] dark:text-slate-400">
                      এই তালিকায় কোনো রেকর্ড পাওয়া যায়নি।
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FINANCE & DUES */}
          {subTab === 'finance' && (
            <div className="space-y-3">
              {!canViewClubFinance ? (
                <div className="rounded-2xl border border-[#10231C]/12 bg-[#F8FAF9] p-6 text-center dark:border-white/10 dark:bg-white/[0.03]">
                  <Lock className="mx-auto h-7 w-7 text-[#059669]" aria-hidden="true" />
                  <h3 className="mt-2 text-sm font-bold text-[#10231C] dark:text-white">
                    ক্লাবের মোট তহবিল ও হিসাব লেজার এই ভূমিকায় লুকানো
                  </h3>
                  <p className="mt-1 text-xs text-[#47635A] dark:text-slate-400">
                    {roleMeta.label} শুধু নিজের ব্যক্তিগত চাঁদা ও পেমেন্ট রসিদ দেখতে পারেন; ক্লাবের মোট আয়, ব্যয়, ব্যালেন্স বা এন্ট্রি তৈরির বাটন প্রদর্শিত হয় না।
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                      <p className="text-xs font-medium text-[#065F46] dark:text-emerald-300">মোট জমা</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-[#065F46] dark:text-white">
                        ৳{toBanglaDigits(financeSummary.income)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-500/20 dark:bg-rose-500/10">
                      <p className="text-xs font-medium text-rose-700 dark:text-rose-300">মোট খরচ</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-rose-700 dark:text-white">
                        ৳{toBanglaDigits(financeSummary.expense)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#10231C]/12 bg-white p-4 dark:border-white/10 dark:bg-white/[0.04]">
                      <p className="text-xs font-medium text-[#47635A] dark:text-slate-400">বর্তমান নিট ব্যালেন্স</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-[#10231C] dark:text-white">
                        ৳{toBanglaDigits(financeSummary.net)}
                      </p>
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 dark:border-white/10">
                    <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-[#F8FAF9] px-4 py-2.5 text-xs font-bold text-[#10231C] dark:border-white/10 dark:bg-white/[0.04] dark:text-white">
                      <span>সাম্প্রতিক লেনদেন ({toBanglaDigits(financeSummary.count)} টি)</span>
                      <span className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                        {isFinanceWriter ? 'আসল ভূমিকায় এন্ট্রি অনুমোদিত' : 'শুধু দেখার অনুমতি'} (প্রিভিউতে Read-Only)
                      </span>
                    </div>
                    <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                      {entries.slice(0, 15).map((en) => (
                        <div key={en.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#10231C] dark:text-white">
                              {en.note || en.category || 'লেনদেন'}
                            </p>
                            <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                              {en.category || '—'} · {en.date ? toBanglaDigits(en.date) : '—'}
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
                          কোনো আর্থিক এন্ট্রি পাওয়া যায়নি।
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 4: NOTICES */}
          {subTab === 'notices' && (
            <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 dark:border-white/10">
              <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-[#F8FAF9] px-4 py-2.5 text-xs font-bold text-[#10231C] dark:border-white/10 dark:bg-white/[0.04] dark:text-white">
                <span>প্রদর্শিত নোটিশ ({toBanglaDigits(visibleNotices.length)} টি)</span>
                <span className="text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                  {isCommittee ? 'সবার + অভ্যন্তরীণ কমিটি নোটিশ' : 'শুধু সবার জন্য নোটিশ'}
                </span>
              </div>
              <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                {visibleNotices.slice(0, 20).map((n) => (
                  <div key={n.id} className="space-y-1 px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[#10231C] dark:text-white">{n.title}</p>
                      <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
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
                    এই ভূমিকার জন্য দৃশ্যমান কোনো সক্রিয় নোটিশ নেই।
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: PERMISSIONS & MODULES MATRIX */}
          {subTab === 'permissions' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {ROUTE_PERMISSION_CHECKS.map((item) => {
                const allowed = canAccessRoute(previewRole, item.path);
                return (
                  <div
                    key={item.path}
                    className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-xs ${
                      allowed
                        ? 'border-emerald-200 bg-emerald-50/50 text-[#065F46] dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200'
                        : 'border-slate-200 bg-slate-50/70 text-[#47635A] dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-400'
                    }`}
                  >
                    <span className="truncate font-semibold">{item.label}</span>
                    {allowed ? (
                      <span className="inline-flex shrink-0 items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        অনুমোদিত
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
        </div>
      )}
    </section>
  );
}
