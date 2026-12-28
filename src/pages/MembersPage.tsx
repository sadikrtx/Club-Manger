import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Droplet,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  MessageSquareText,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { MemberAvatar } from '../components/MemberAvatar';
import { MemberFormSheet } from '../components/MemberFormSheet';
import { MemberImportSheet } from '../components/MemberImportSheet';
import { MemberSocialIcons } from '../components/MemberSocialIcons';
import { SkeletonCards } from '../components/SkeletonCards';
import { downloadCsv } from '../lib/export';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { usePlatform } from '../context/PlatformContext';
import { usePresence } from '../context/PresenceContext';
import { PresenceDot } from '../components/PresenceDot';
import { matchesMemberSearch } from '../lib/socialLinks';
import {
  type MemberFilter,
  useMembers,
} from '../context/MembersContext';
import { OWNER_CLUB_SLUG } from '../types/platform';
import {
  formatDateBnEn,
  formatMoney,
  getChandaStatusForMonth,
  getCurrentMonth,
} from '../lib/finance';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';
import {
  getBloodGroupLabel,
  isBirthdayToday,
  isJoinedThisMonth,
  normalizeMobile,
} from '../lib/members';
import { ROLE_META } from '../lib/roles';
import {
  COMMITTEE_ROLES,
  ClubRole,
  MEMBER_BLOOD_GROUPS,
  type MemberRecord,
  MemberStatus,
} from '../types/club';

interface MembersPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

const FILTER_OPTIONS: Array<{ key: MemberFilter; label: string }> = [
  { key: 'all', label: 'সবাই' },
  { key: 'online', label: 'অনলাইন' },
  { key: 'committee', label: 'কমিটি' },
  { key: 'member', label: 'সাধারণ সদস্য' },
  { key: 'inactive', label: 'নিষ্ক্রিয়' },
];

export function MembersPage({ onToast }: MembersPageProps) {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const {
    members,
    photoMap,
    loading,
    canManage,
    searchQuery,
    filter,
    viewMode,
    presidentMemberMissing,
    repairPresidentMember,
    updateMember,
    setSearchQuery,
    setFilter,
    setViewMode,
  } = useMembers();
  const { activeClub, isOwnerClubActive } = usePlatform();
  const { getMemberPresence } = usePresence();

  const { chandaLedgers, chandaSettings } = useFinance();
  const [searchParams, setSearchParams] = useSearchParams();
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('add') === '1' && canManage) {
      setEditingMember(null);
      setAddOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, canManage]);
  const [importOpen, setImportOpen] = useState(false);
  const [defaultRole, setDefaultRole] = useState<ClubRole | undefined>(undefined);
  const [assignRoleTarget, setAssignRoleTarget] = useState<ClubRole | null>(null);
  const [assignSearch, setAssignSearch] = useState('');
  const [assignBusyId, setAssignBusyId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'number' | 'name' | 'newest'>('number');
  const [bloodFilter, setBloodFilter] = useState<string>('all');
  const [density, setDensity] = useState<'grid' | 'compact'>('grid');
  const [recentInvite, setRecentInvite] = useState<{ name: string; mobile: string; memberNumber: string } | null>(null);
  const [drawerMember, setDrawerMember] = useState<MemberRecord | null>(null);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [repairMobile, setRepairMobile] = useState(profile?.phone || '');
  const [repairMonth, setRepairMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [repairBusy, setRepairBusy] = useState(false);
  const [repairErr, setRepairErr] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const currentMonth = getCurrentMonth();
  const monthlyFee = chandaSettings?.amount ?? 0;

  const getChandaBadge = (memberId: string) => {
    const ledger = chandaLedgers[memberId];
    if (!ledger || monthlyFee <= 0) return null;
    const info = getChandaStatusForMonth(ledger, currentMonth, monthlyFee);
    switch (info.status) {
      case 'paid':
        return { label: 'পরিশোধিত', cls: 'bg-[#ECFDF5] text-[#065F46]', dot: 'bg-[#059669]' };
      case 'advance':
        return { label: 'অগ্রিম', cls: 'bg-[#ECFDF5] text-[#065F46]', dot: 'bg-[#065F46]' };
      case 'partial':
        return { label: `বাকি ${formatMoney(info.due)}`, cls: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' };
      case 'exempt':
        return { label: 'প্রযোজ্য নয়', cls: 'bg-[#F3F6F5] text-[#47635A]', dot: 'bg-slate-400' };
      default:
        return { label: `বকেয়া ${formatMoney(info.due)}`, cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' };
    }
  };

  const handlePresidentRepair = async () => {
    setRepairErr(null);
    if (!normalizeMobile(repairMobile)) {
      setRepairErr('সঠিক মোবাইল নম্বর লিখুন (যেমন: 01712345678)।');
      return;
    }
    setRepairBusy(true);
    try {
      await repairPresidentMember(repairMobile.trim(), repairMonth || undefined);
      onToast('success', 'সভাপতির সদস্য রেকর্ড সফলভাবে যুক্ত হয়েছে।');
    } catch (err) {
      setRepairErr(err instanceof Error ? err.message : 'যুক্ত করা যায়নি।');
    } finally {
      setRepairBusy(false);
    }
  };

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );
  const committeeCount = useMemo(
    () => activeMembers.filter((m) => COMMITTEE_ROLES.includes(m.role)).length,
    [activeMembers],
  );
  const newThisMonthCount = useMemo(
    () => activeMembers.filter((m) => isJoinedThisMonth(m.joinedDate)).length,
    [activeMembers],
  );

  const onlineMembersCount = useMemo(
    () => activeMembers.filter((m) => getMemberPresence({ memberId: m.id }).online).length,
    [activeMembers, getMemberPresence],
  );

  const filteredMembers = useMemo(() => {
    let list = members;
    if (filter === 'inactive') {
      list = list.filter((m) => m.status === MemberStatus.INACTIVE);
    } else if (filter === 'online') {
      list = list.filter(
        (m) => m.status === MemberStatus.ACTIVE && getMemberPresence({ memberId: m.id }).online,
      );
    } else if (filter === 'committee') {
      list = list.filter(
        (m) => m.status === MemberStatus.ACTIVE && COMMITTEE_ROLES.includes(m.role),
      );
    } else if (filter === 'member') {
      list = list.filter(
        (m) => m.status === MemberStatus.ACTIVE && m.role === ClubRole.MEMBER,
      );
    } else {
      list = list.filter((m) => m.status === MemberStatus.ACTIVE);
    }

    if (bloodFilter !== 'all') {
      list = list.filter((m) => (m.bloodGroup || 'unknown') === bloodFilter);
    }

    if (searchQuery.trim()) {
      list = list.filter((m) => matchesMemberSearch(m, searchQuery));
    }

    const sorted = [...list];
    if (filter === 'online') {
      sorted.sort((a, b) => {
        const aOn = getMemberPresence({ memberId: a.id }).online ? 1 : 0;
        const bOn = getMemberPresence({ memberId: b.id }).online ? 1 : 0;
        if (bOn !== aOn) return bOn - aOn;
        return (a.memberNumber || '').localeCompare(b.memberNumber || '', 'en', { numeric: true });
      });
    } else if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'bn'));
    } else if (sortBy === 'newest') {
      sorted.sort((a, b) => (b.joinedDate || '').localeCompare(a.joinedDate || ''));
    } else {
      sorted.sort((a, b) => (a.memberNumber || '').localeCompare(b.memberNumber || '', 'en', { numeric: true }));
    }
    return sorted;
  }, [members, filter, bloodFilter, searchQuery, sortBy, getMemberPresence]);

  const handleSaved = (
    message: string,
    _savedId?: string,
    createdMember?: { name: string; mobile: string; memberNumber: string },
  ) => {
    onToast('success', message);
    if (createdMember) {
      setRecentInvite(createdMember);
    }
  };

  const clubSlug = activeClub?.slug || (isOwnerClubActive ? OWNER_CLUB_SLUG : '');
  const inviteUrl =
    clubSlug
      ? typeof window !== 'undefined'
        ? `${window.location.origin}/c/${clubSlug}/login`
        : `/c/${clubSlug}/login`
      : typeof window !== 'undefined'
        ? `${window.location.origin}/join`
        : '/join';

  const assignCandidates = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    const qDigits = normalizeMobile(q);
    return activeMembers.filter((m) => {
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        m.mobile.toLowerCase().includes(q) ||
        (qDigits.length > 0 && m.mobileNormalized.includes(qDigits))
      );
    });
  }, [activeMembers, assignSearch]);

  const handleAssignExistingMember = async (member: MemberRecord) => {
    if (!assignRoleTarget || assignBusyId) return;
    setAssignBusyId(member.id);
    try {
      await updateMember(member, {
        name: member.name,
        mobile: member.mobile,
        email: member.email || '',
        bloodGroup: member.bloodGroup || 'unknown',
        address: member.address || '',
        dateOfBirth: member.dateOfBirth || '',
        joinedDate: member.joinedDate || '',
        role: assignRoleTarget,
        note: '',
        photoDataUrl: null,
        photoChanged: false,
        photoRemoved: false,
      });
      onToast(
        'success',
        `${member.name}-কে "${ROLE_META[assignRoleTarget].label}" পদে নির্ধারণ করা হয়েছে।`,
      );
      setAssignRoleTarget(null);
      setAssignSearch('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'পদবি নির্ধারণ করা যায়নি।');
    } finally {
      setAssignBusyId(null);
    }
  };

  const handleCopyInvite = async () => {
    if (!recentInvite) return;
    const text = `আপনাকে আমাদের ক্লাবে যুক্ত করা হয়েছে (${recentInvite.memberNumber})। লগইন করতে ভিজিট করুন: ${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      onToast('success', 'আমন্ত্রণ বার্তা কপি হয়েছে।');
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  const myOwnMember = useMemo(() => {
    const emailLower = (profile?.email || '').trim().toLowerCase();
    if (!emailLower) return null;
    return members.find((m) => (m.email || '').trim().toLowerCase() === emailLower) || null;
  }, [members, profile?.email]);

  const showChandaBadge = effectiveRole !== ClubRole.MEMBER;

  return (
    <div className="space-y-4">
      {/* Clean Summary & Actions Header (one primary CTA + ⋯ menu) */}
      <section className="list-card rounded-[20px] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segment Switcher: List vs Committee */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F3F6F5] p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`tap-scale min-h-[38px] rounded-lg px-4 text-sm font-semibold transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-[#10231C] shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              তালিকা ({toBanglaDigits(activeMembers.length)})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('committee')}
              className={`tap-scale min-h-[38px] rounded-lg px-4 text-sm font-semibold transition-colors ${
                viewMode === 'committee'
                  ? 'bg-white text-[#10231C] shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              কমিটি ({toBanglaDigits(committeeCount)})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 text-xs font-bold text-[#065F46] tabular-nums">
              <PresenceDot online size="xs" />
              <span>এখন অনলাইন: {toBanglaDigits(onlineMembersCount)} জন</span>
            </span>
            {myOwnMember && (
              <Link
                to={`/members/${myOwnMember.id}`}
                className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">আমার প্রোফাইল ও লিংক</span>
                <span className="sm:hidden">আমার লিংক</span>
              </Link>
            )}
            {canManage && (
              <>
                {newThisMonthCount > 0 && (
                <span className="hidden text-xs font-medium text-[#47635A] sm:inline">
                  এই মাসে নতুন: <strong className="tabular-nums text-[#10231C]">{toBanglaDigits(newThisMonthCount)}</strong>
                </span>
              )}
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label="সদস্য তালিকা অপশন"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="tap-scale flex h-10 w-10 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#47635A] hover:bg-[#F3F6F5] hover:text-[#10231C]"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-12 z-40 w-52 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white p-1.5 shadow-xl"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setImportOpen(true);
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-[#10231C] hover:bg-[#F3F6F5]"
                    >
                      <Upload className="h-4 w-4 text-[#059669]" />
                      <span>CSV ইম্পোর্ট</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        downloadCsv(
                          `club-members-${getLocalTodayIso()}.csv`,
                          ['memberNumber', 'name', 'role', 'mobile', 'email', 'bloodGroup', 'address', 'status', 'joinedDate'],
                          members.map((m) => [
                            m.memberNumber,
                            m.name,
                            (ROLE_META[m.role] || ROLE_META[ClubRole.MEMBER]).label,
                            m.mobile,
                            m.email || '',
                            getBloodGroupLabel(m.bloodGroup),
                            m.address || '',
                            m.status,
                            m.joinedDate || '',
                          ]),
                        );
                        onToast('success', 'সদস্য তালিকা CSV ডাউনলোড হয়েছে।');
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-[#10231C] hover:bg-[#F3F6F5]"
                    >
                      <Download className="h-4 w-4 text-[#059669]" />
                      <span>CSV এক্সপোর্ট</span>
                    </button>
                    <Link
                      to="/members/directory-print"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-[#10231C] hover:bg-[#F3F6F5]"
                    >
                      <Printer className="h-4 w-4 text-[#059669]" />
                      <span>প্রিন্ট / PDF</span>
                    </Link>
                  </div>
                )}
              </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Post-add invite / login explanation banner */}
      {recentInvite && (
        <section className="glass-surface rounded-[22px] border border-emerald-200 bg-emerald-50/90 p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#065F46]">
                {recentInvite.name} ({recentInvite.memberNumber}) যুক্ত হয়েছেন
              </h2>
              <p className="mt-0.5 text-xs text-[#47635A]">
                নতুন সদস্য নিজে লগইন করতে <strong>{inviteUrl}</strong> লিংকে গিয়ে সাইন-ইন করবেন। নিচের বাটন থেকে আমন্ত্রণ লিংক বা SMS শেয়ার করুন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRecentInvite(null)}
              aria-label="বন্ধ করুন"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[#47635A] hover:bg-white/70"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#059669]/30 bg-white px-4 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5]"
            >
              <Copy className="h-4 w-4" />
              <span>আমন্ত্রণ লিংক কপি</span>
            </button>
            {recentInvite.mobile && (
              <a
                href={`sms:${recentInvite.mobile}?body=${encodeURIComponent(
                  `আপনাকে আমাদের ক্লাবে যুক্ত করা হয়েছে (${recentInvite.memberNumber})। লগইন করতে ভিজিট করুন: ${inviteUrl}`,
                )}`}
                className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-[#065F46]/20 bg-white px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
              >
                <MessageSquareText className="h-4 w-4" />
                <span>SMS-এ পাঠান</span>
              </a>
            )}
          </div>
        </section>
      )}

      {/* One-time repair prompt if president account has no member record yet */}
      {presidentMemberMissing && (
        <section className="rounded-[22px] border border-amber-300 bg-amber-50 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                সভাপতির সদস্য রেকর্ড যুক্ত করুন
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                মোট সদস্য, কমিটি ও চাঁদার হিসাবে আপনার নাম দেখানোর জন্য মোবাইল নম্বর ও চাঁদা শুরুর মাস দিয়ে একবার নিশ্চিত করুন।
              </p>
            </div>
          </div>
          {repairErr && (
            <p className="rounded-xl bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-800">
              {repairErr}
            </p>
          )}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="tel"
              inputMode="tel"
              value={repairMobile}
              onChange={(e) => setRepairMobile(e.target.value)}
              placeholder="01XXXXXXXXX"
              aria-label="সভাপতির মোবাইল নম্বর"
              className="min-h-[48px] w-full rounded-2xl border border-amber-300 bg-white px-4 text-base text-[#10231C]"
            />
            <input
              type="month"
              value={repairMonth}
              onChange={(e) => setRepairMonth(e.target.value)}
              aria-label="চাঁদা শুরুর মাস"
              className="min-h-[48px] w-full rounded-2xl border border-amber-300 bg-white px-4 text-base text-[#10231C]"
            />
          </div>
          <button
            type="button"
            disabled={repairBusy}
            onClick={() => void handlePresidentRepair()}
            className="tap-scale min-h-[48px] w-full rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {repairBusy ? 'যুক্ত হচ্ছে…' : 'আমার সদস্য রেকর্ড যুক্ত করুন'}
          </button>
        </section>
      )}

      {viewMode === 'list' ? (
        <>
          {/* Beautiful Top Search Bar + Blood/Role/Sort Filters */}
          {members.length > 0 && (
          <section className="space-y-2.5">
            <div className="list-card flex items-center gap-2.5 rounded-[20px] border border-[#065F46]/15 bg-white/95 px-3.5 py-1.5 shadow-sm focus-within:border-[#059669] focus-within:ring-2 focus-within:ring-[#059669]/15">
              <Search className="h-5 w-5 shrink-0 text-[#059669]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, মোবাইল, WhatsApp, রক্তের গ্রুপ, পদবি বা সদস্য আইডি…"
                aria-label="সদস্য খুঁজুন"
                className="min-h-[42px] w-full bg-transparent text-sm font-medium text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none sm:text-[15px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="সার্চ মুছুন"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#47635A] hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex w-full items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {FILTER_OPTIONS.filter((opt) => opt.key !== 'inactive' || canManage).map((opt) => {
                  const active = filter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFilter(opt.key)}
                      className={`tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors sm:text-sm ${
                        active
                          ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                          : 'border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
                      }`}
                    >
                      {opt.key === 'online' && <PresenceDot online size="xs" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
                <select
                  aria-label="রক্তের গ্রুপ ফিল্টার"
                  value={bloodFilter}
                  onChange={(e) => setBloodFilter(e.target.value)}
                  className="h-[40px] shrink-0 rounded-full border border-white bg-white/90 px-3 text-xs font-semibold text-[#10231C] shadow-xs focus:border-[#059669] focus:outline-none sm:text-sm"
                >
                  <option value="all">সব রক্তের গ্রুপ</option>
                  {MEMBER_BLOOD_GROUPS.filter((bg) => bg.value !== 'unknown').map((bg) => (
                    <option key={bg.value} value={bg.value}>
                      {bg.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="hidden lg:flex items-center gap-2 shrink-0">
                <div className="flex rounded-xl border border-white bg-white/90 p-0.5 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setDensity('grid')}
                    aria-label="কার্ড ভিউ"
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${density === 'grid' ? 'bg-[#ECFDF5] text-[#065F46]' : 'text-[#47635A]'}`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensity('compact')}
                    aria-label="তালিকা ভিউ"
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${density === 'compact' ? 'bg-[#ECFDF5] text-[#065F46]' : 'text-[#47635A]'}`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
                <ArrowUpDown className="h-4 w-4 text-[#47635A]" />
                <select
                  aria-label="সদস্য সাজান"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'number' | 'name' | 'newest')}
                  className="h-[40px] rounded-xl border border-white bg-white/90 px-3 text-sm font-semibold text-[#10231C] shadow-sm focus:border-[#059669] focus:outline-none"
                >
                  <option value="number">নম্বর অনুযায়ী</option>
                  <option value="name">নাম অনুযায়ী</option>
                  <option value="newest">নতুন অনুযায়ী</option>
                </select>
              </div>
            </div>
          </section>
          )}

          {/* Member Cards */}
          <section className={filteredMembers.length > 0 && !loading ? (density === 'compact' ? 'space-y-2' : 'grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4') : 'w-full'}>
            {loading ? (
              <SkeletonCards count={6} />
            ) : filteredMembers.length === 0 ? (
              <div className="list-card rounded-[22px] p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
                  <Users className="h-6 w-6" />
                </div>
                <p className="mt-3 text-base font-bold text-[#10231C]">
                  {members.length === 0
                    ? 'এখনো কোনো সদস্য যুক্ত করা হয়নি'
                    : searchQuery.trim()
                      ? 'খোঁজার সাথে মিলে এমন কিছু পাওয়া যায়নি'
                      : filter === 'inactive'
                        ? 'কোনো নিষ্ক্রিয় সদস্য নেই'
                        : 'এই ফিল্টারে কোনো সদস্য নেই'}
                </p>
                <p className="mt-1 text-sm text-[#47635A]">
                  {members.length === 0
                    ? canManage
                      ? 'নতুন সদস্য যুক্ত করে শুরু করুন।'
                      : 'সভাপতি বা সাধারণ সম্পাদক সদস্য যুক্ত করলে এখানে দেখা যাবে।'
                    : searchQuery.trim()
                      ? 'অন্য নাম, মোবাইল নম্বর বা সদস্য নম্বর দিয়ে আবার খুঁজুন।'
                      : 'সবাই দেখতে উপরের ফিল্টার পরিবর্তন করুন।'}
                </p>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="tap-scale mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
                  >
                    <X className="h-4 w-4" />
                    <span>সার্চ মুছুন</span>
                  </button>
                )}
              </div>
            ) : (
              filteredMembers.map((member) => {
                const roleMeta = ROLE_META[member.role] || ROLE_META[ClubRole.MEMBER];
                const birthdayToday = isBirthdayToday(member.dateOfBirth);
                const photoUrl = member.hasPhoto ? photoMap[member.id] : null;
                const bloodLabel = getBloodGroupLabel(member.bloodGroup);
                const chandaBadge = showChandaBadge ? getChandaBadge(member.id) : null;
                const presence = getMemberPresence({ memberId: member.id });

                return (
                  <article
                    key={member.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => {
                      if (window.innerWidth >= 1024) {
                        setDrawerMember(member);
                      } else {
                        navigate(`/members/${member.id}`);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (window.innerWidth >= 1024) {
                          setDrawerMember(member);
                        } else {
                          navigate(`/members/${member.id}`);
                        }
                      }
                    }}
                    className="list-card card-hover tap-scale flex cursor-pointer items-start gap-3.5 rounded-[22px] p-3.5 hover:bg-white lg:p-4"
                  >
                    <MemberAvatar
                      photoUrl={photoUrl}
                      name={member.name}
                      size="md"
                      tintClass={`${roleMeta.circleBg} ${roleMeta.circleText}`}
                      presenceStatus={presence.online ? 'online' : 'offline'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h2 className="truncate text-base font-bold text-[#10231C]">
                            {member.name}
                          </h2>
                          {birthdayToday && (
                            <span
                              title="আজ জন্মদিন"
                              aria-label="আজ জন্মদিন"
                              className="shrink-0 text-base leading-none"
                            >
                              🎂
                            </span>
                          )}
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]/60" />
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeBg} ${roleMeta.badgeText}`}
                        >
                          {roleMeta.label}
                        </span>
                        <span className="text-xs font-semibold tabular-nums text-[#47635A]">
                          {member.memberNumber}
                        </span>
                        {!presence.online && presence.lastActiveLabel && (
                          <span className="text-[11px] font-medium text-[#47635A]">
                            শেষ সক্রিয়: {presence.lastActiveLabel}
                          </span>
                        )}
                        {member.status === MemberStatus.INACTIVE && (
                          <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                            নিষ্ক্রিয়
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        {member.mobile && (
                          <span className="text-sm font-semibold tabular-nums text-[#10231C]">
                            {member.mobile}
                          </span>
                        )}
                        <MemberSocialIcons
                          mobile={member.mobile}
                          socialLinks={member.socialLinks}
                          memberName={member.name}
                          size="sm"
                        />
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-medium">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 font-semibold ${
                            !member.bloodGroup || member.bloodGroup === 'unknown'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {bloodLabel}
                        </span>
                        {chandaBadge && (
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums ${chandaBadge.cls}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${chandaBadge.dot}`} aria-hidden="true" />
                            {chandaBadge.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </>
      ) : (
        /* Committee View — 5 committee roles in exact order */
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">
          {COMMITTEE_ROLES.map((roleKey) => {
            const meta = ROLE_META[roleKey];
            const RoleIcon = meta.icon;
            const holders = activeMembers.filter((m) => m.role === roleKey);
            const hasConflict = holders.length > 1;

            return (
              <article key={roleKey} className="list-card rounded-[22px] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${meta.circleBg} ${meta.circleText}`}
                  >
                    <RoleIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#10231C]">
                      {meta.label}
                    </h2>
                    {hasConflict && (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>একই পদে একাধিক সক্রিয় সদস্য আছেন, অনুগ্রহ করে ঠিক করুন।</span>
                      </p>
                    )}
                  </div>
                </div>

                {holders.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#10231C]/4 px-4 py-3">
                    <p className="text-sm font-medium text-[#47635A]">এখনো কেউ নেই</p>
                    {canManage && roleKey !== ClubRole.PRESIDENT && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssignSearch('');
                          setAssignRoleTarget(roleKey);
                        }}
                        className="tap-scale inline-flex min-h-[40px] shrink-0 items-center rounded-xl border border-[#059669]/35 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5]"
                      >
                        দায়িত্ব দিন
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {holders.map((holder) => {
                      const holderPresence = getMemberPresence({ memberId: holder.id });
                      return (
                      <article
                        key={holder.id}
                        role="link"
                        tabIndex={0}
                        onClick={() => navigate(`/members/${holder.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            navigate(`/members/${holder.id}`);
                          }
                        }}
                        className="tap-scale flex cursor-pointer items-start justify-between gap-2.5 rounded-2xl border border-[#10231C]/8 bg-white/80 p-3 hover:bg-white"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <MemberAvatar
                            photoUrl={holder.hasPhoto ? photoMap[holder.id] : null}
                            name={holder.name}
                            size="md"
                            tintClass={`${meta.circleBg} ${meta.circleText}`}
                            presenceStatus={holderPresence.online ? 'online' : 'offline'}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-base font-bold text-[#10231C]">
                              {holder.name}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {holder.mobile && (
                                <p className="text-sm font-semibold tabular-nums text-[#10231C]">
                                  {holder.mobile}
                                </p>
                              )}
                              <MemberSocialIcons
                                mobile={holder.mobile}
                                socialLinks={holder.socialLinks}
                                memberName={holder.name}
                                size="sm"
                              />
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-[#47635A]/60" />
                      </article>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Raised + FAB for Mobile/Tablet only */}
      {canManage && (
        <button
          type="button"
          onClick={() => {
            setEditingMember(null);
            setAddOpen(true);
          }}
          aria-label="নতুন সদস্য যুক্ত করুন"
          className="tap-scale fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-white bg-[#059669] text-white shadow-xl shadow-[#059669]/35 hover:bg-[#065F46] md:bottom-8 md:right-8 lg:hidden"
        >
          <Plus className="h-7 w-7" />
        </button>
      )}

      {/* Desktop Right-Side Member Preview Drawer */}
      <BottomSheet
        open={Boolean(drawerMember)}
        onClose={() => setDrawerMember(null)}
        size="drawer"
        title={drawerMember?.name || 'সদস্যের তথ্য'}
        subtitle={drawerMember ? `সদস্য নম্বর: ${drawerMember.memberNumber}` : undefined}
        footer={
          drawerMember ? (
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to={`/members/${drawerMember.id}/card`}
                onClick={() => setDrawerMember(null)}
                className="tap-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#065F46]/15 bg-white px-3 text-sm font-bold text-[#065F46] hover:bg-emerald-50"
              >
                <CreditCard className="h-4 w-4" />
                <span>QR কার্ড</span>
              </Link>
              <Link
                to={`/members/${drawerMember.id}`}
                onClick={() => setDrawerMember(null)}
                className="tap-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-3 text-sm font-bold text-white hover:bg-[#065F46]"
              >
                <span>সম্পূর্ণ প্রোফাইল</span>
              </Link>
            </div>
          ) : undefined
        }
      >
        {drawerMember && (() => {
          const rm = ROLE_META[drawerMember.role] || ROLE_META[ClubRole.MEMBER];
          const cb = showChandaBadge ? getChandaBadge(drawerMember.id) : null;
          const dp = getMemberPresence({ memberId: drawerMember.id });
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-4 rounded-2xl border border-white bg-white/85 p-4">
                <MemberAvatar
                  photoUrl={drawerMember.hasPhoto ? photoMap[drawerMember.id] : null}
                  name={drawerMember.name}
                  size="lg"
                  tintClass={`${rm.circleBg} ${rm.circleText}`}
                  presenceStatus={dp.online ? 'online' : 'offline'}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold text-[#10231C]">{drawerMember.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${rm.badgeBg} ${rm.badgeText}`}>
                      {rm.label}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${dp.online ? 'bg-emerald-50 text-[#065F46]' : 'bg-slate-100 text-[#47635A]'}`}>
                      <PresenceDot online={dp.online} size="xs" />
                      <span>{dp.online ? 'অনলাইন' : 'অফলাইন'}</span>
                    </span>
                    {cb && (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${cb.cls}`}>
                        {cb.label}
                      </span>
                    )}
                  </div>
                  {!dp.online && dp.lastActiveLabel && (
                    <p className="mt-1 text-xs font-medium text-[#47635A]">
                      শেষ সক্রিয়: {dp.lastActiveLabel}
                    </p>
                  )}
                </div>
              </div>

              <dl className="divide-y divide-[#10231C]/8 rounded-2xl border border-white bg-white/85 px-4 text-sm">
                <div className="flex items-center justify-between gap-2 py-3">
                  <dt className="flex shrink-0 items-center gap-2 text-[#47635A]"><Phone className="h-4 w-4" /> মোবাইল</dt>
                  <dd className="flex flex-wrap items-center justify-end gap-2 font-semibold tabular-nums text-[#10231C]">
                    <span>{drawerMember.mobile}</span>
                    <MemberSocialIcons
                      mobile={drawerMember.mobile}
                      socialLinks={drawerMember.socialLinks}
                      memberName={drawerMember.name}
                      size="sm"
                    />
                  </dd>
                </div>
                {drawerMember.email && (
                  <div className="flex items-center justify-between py-3">
                    <dt className="flex items-center gap-2 text-[#47635A]"><Mail className="h-4 w-4" /> ইমেইল</dt>
                    <dd className="truncate pl-4 font-semibold text-[#10231C]">{drawerMember.email}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between py-3">
                  <dt className="flex items-center gap-2 text-[#47635A]"><Droplet className="h-4 w-4" /> রক্তের গ্রুপ</dt>
                  <dd
                    className={`font-bold ${
                      !drawerMember.bloodGroup || drawerMember.bloodGroup === 'unknown'
                        ? 'text-slate-600'
                        : 'text-rose-700'
                    }`}
                  >
                    {getBloodGroupLabel(drawerMember.bloodGroup)}
                  </dd>
                </div>
                {drawerMember.address && (
                  <div className="flex items-start justify-between gap-4 py-3">
                    <dt className="flex shrink-0 items-center gap-2 text-[#47635A]"><MapPin className="h-4 w-4" /> ঠিকানা</dt>
                    <dd className="text-right font-medium text-[#10231C]">{drawerMember.address}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#47635A]">যোগদান</dt>
                  <dd className="font-semibold tabular-nums text-[#10231C]">{formatDateBnEn(drawerMember.joinedDate)}</dd>
                </div>
              </dl>

              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    const m = drawerMember;
                    setDrawerMember(null);
                    setEditingMember(m);
                    setAddOpen(true);
                  }}
                  className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 text-sm font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <Pencil className="h-4 w-4" />
                  <span>তথ্য সম্পাদনা করুন</span>
                </button>
              )}
            </div>
          );
        })()}
      </BottomSheet>

      <MemberFormSheet
        open={addOpen}
        editingMember={editingMember}
        defaultRole={defaultRole}
        initialPhotoUrl={editingMember?.hasPhoto ? photoMap[editingMember.id] : null}
        onClose={() => {
          setAddOpen(false);
          setEditingMember(null);
          setDefaultRole(undefined);
        }}
        onSaved={handleSaved}
      />

      <MemberImportSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onToast={onToast}
      />

      {/* Existing-Member Assign Committee Role Sheet */}
      <BottomSheet
        open={Boolean(assignRoleTarget)}
        onClose={() => {
          if (!assignBusyId) {
            setAssignRoleTarget(null);
            setAssignSearch('');
          }
        }}
        title={
          assignRoleTarget
            ? `পদবি নির্ধারণ: ${ROLE_META[assignRoleTarget].label}`
            : 'পদবি নির্ধারণ'
        }
        subtitle="বিদ্যমান সক্রিয় সদস্য তালিকা থেকে নির্বাচন করুন অথবা নতুন সদস্য যুক্ত করুন"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
              placeholder="নাম, মোবাইল বা সদস্য নম্বর খুঁজুন..."
              className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white pl-10 pr-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none"
            />
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
            {assignCandidates.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 p-5 text-center text-sm text-[#47635A]">
                কোনো সদস্য পাওয়া যায়নি।
              </div>
            ) : (
              assignCandidates.map((candidate) => {
                const curMeta = ROLE_META[candidate.role] || ROLE_META[ClubRole.MEMBER];
                const isSameRole = candidate.role === assignRoleTarget;
                const isBusy = assignBusyId === candidate.id;
                return (
                  <div
                    key={candidate.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MemberAvatar
                        photoUrl={candidate.hasPhoto ? photoMap[candidate.id] : null}
                        name={candidate.name}
                        size="sm"
                        tintClass={`${curMeta.circleBg} ${curMeta.circleText}`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {candidate.name}
                        </p>
                        <p className="truncate text-xs text-[#47635A]">
                          {curMeta.label} · {candidate.memberNumber}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isSameRole || Boolean(assignBusyId)}
                      onClick={() => void handleAssignExistingMember(candidate)}
                      className="tap-scale min-h-[44px] shrink-0 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                    >
                      {isBusy ? 'হচ্ছে…' : isSameRole ? 'নির্ধারিত' : 'নির্বাচন করুন'}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const target = assignRoleTarget || undefined;
              setAssignRoleTarget(null);
              setEditingMember(null);
              setDefaultRole(target);
              setAddOpen(true);
            }}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#059669]/25 bg-emerald-50 px-4 text-sm font-bold text-[#065F46] hover:bg-emerald-100"
          >
            <UserPlus className="h-4 w-4" />
            <span>বরং নতুন সদস্য যুক্ত করুন</span>
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
