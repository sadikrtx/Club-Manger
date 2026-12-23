import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronRight,
  Phone,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { MemberAvatar } from '../components/MemberAvatar';
import { MemberFormSheet } from '../components/MemberFormSheet';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import {
  type MemberFilter,
  useMembers,
} from '../context/MembersContext';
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
  MemberStatus,
} from '../types/club';

interface MembersPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

const FILTER_OPTIONS: Array<{ key: MemberFilter; label: string }> = [
  { key: 'all', label: 'সবাই' },
  { key: 'committee', label: 'কমিটি' },
  { key: 'member', label: 'সদস্য' },
  { key: 'inactive', label: 'নিষ্ক্রিয়' },
];

export function MembersPage({ onToast }: MembersPageProps) {
  const { profile } = useAuth();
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
    setSearchQuery,
    setFilter,
    setViewMode,
  } = useMembers();

  const [addOpen, setAddOpen] = useState(false);
  const [repairMobile, setRepairMobile] = useState(profile?.phone || '');
  const [repairMonth, setRepairMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [repairBusy, setRepairBusy] = useState(false);
  const [repairErr, setRepairErr] = useState<string | null>(null);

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

  const filteredMembers = useMemo(() => {
    let list = members;
    if (filter === 'inactive') {
      list = list.filter((m) => m.status === MemberStatus.INACTIVE);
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

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;

    const qDigits = normalizeMobile(q);
    return list.filter((m) => {
      const matchName = m.name.toLowerCase().includes(q);
      const matchNumber = m.memberNumber.toLowerCase().includes(q);
      const matchMobile =
        m.mobile.toLowerCase().includes(q) ||
        (qDigits.length > 0 && m.mobileNormalized.includes(qDigits));
      return matchName || matchNumber || matchMobile;
    });
  }, [members, filter, searchQuery]);

  const handleSaved = (message: string) => {
    onToast('success', message);
  };

  return (
    <div className="space-y-4">
      {/* Top Glass Summary Card (blue accent) */}
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
            <Users className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-snug text-blue-800">
              সদস্য তালিকা
            </h1>
            <p className="text-sm text-[#47635A]">
              ক্লাবের নিবন্ধিত সদস্য ও কমিটি তথ্য
            </p>
          </div>
        </div>

        {/* Live Real Counts Only */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-white bg-white/75 px-3 py-3 text-center">
            <p className="text-2xl font-bold tabular-nums text-[#10231C]">
              {activeMembers.length}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold leading-tight text-[#47635A]">
              মোট সক্রিয় সদস্য
            </p>
          </div>
          <div className="rounded-2xl border border-white bg-white/75 px-3 py-3 text-center">
            <p className="text-2xl font-bold tabular-nums text-[#10231C]">
              {committeeCount}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold leading-tight text-[#47635A]">
              কমিটি সদস্য
            </p>
          </div>
          <div className="rounded-2xl border border-white bg-white/75 px-3 py-3 text-center">
            <p className="text-2xl font-bold tabular-nums text-[#10231C]">
              {newThisMonthCount}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold leading-tight text-[#47635A]">
              এই মাসে নতুন
            </p>
          </div>
        </div>

        {/* Segment Switcher: List vs Committee */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-blue-900/6 p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`tap-scale min-h-[46px] rounded-xl px-3 text-sm font-bold transition-colors ${
              viewMode === 'list'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            সদস্য তালিকা
          </button>
          <button
            type="button"
            onClick={() => setViewMode('committee')}
            className={`tap-scale min-h-[46px] rounded-xl px-3 text-sm font-bold transition-colors ${
              viewMode === 'committee'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            কমিটি
          </button>
        </div>
      </section>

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
          {/* Search + Filter Chips */}
          <section className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#47635A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="যেমন: নাম, মোবাইল বা BGSC-001"
                aria-label="সদস্য খুঁজুন"
                className="min-h-[50px] w-full rounded-2xl border border-white bg-white/90 pl-12 pr-12 text-base text-[#10231C] shadow-sm placeholder:text-[#47635A]/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="সার্চ মুছুন"
                  className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A] hover:bg-black/5"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFilter(opt.key)}
                    className={`tap-scale min-h-[48px] shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-blue-700 text-white shadow-sm'
                        : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Member Cards List (semi-solid cards for low-end phone performance) */}
          <section className="space-y-3">
            {loading ? (
              <SkeletonCards count={4} />
            ) : filteredMembers.length === 0 ? (
              <div className="list-card rounded-[22px] p-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                  <Users className="h-7 w-7" />
                </div>
                <p className="mt-3 text-lg font-bold text-[#10231C]">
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
                      ? 'নিচের বাটনে ট্যাপ করে প্রথম সদস্য যুক্ত করুন।'
                      : 'সভাপতি বা সাধারণ সম্পাদক সদস্য যুক্ত করলে এখানে দেখা যাবে।'
                    : searchQuery.trim()
                      ? 'অন্য নাম, মোবাইল নম্বর বা সদস্য নম্বর দিয়ে আবার খুঁজুন।'
                      : 'সবাই দেখতে উপরের ফিল্টার পরিবর্তন করুন।'}
                </p>
                {searchQuery.trim() ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="tap-scale mt-4 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-white px-5 text-sm font-bold text-blue-700 hover:bg-blue-50"
                  >
                    <X className="h-4 w-4" />
                    <span>সার্চ মুছুন</span>
                  </button>
                ) : (
                  members.length === 0 &&
                  canManage && (
                    <button
                      type="button"
                      onClick={() => setAddOpen(true)}
                      className="tap-scale mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                    >
                      <UserPlus className="h-5 w-5" />
                      <span>সদস্য যুক্ত করুন</span>
                    </button>
                  )
                )}
              </div>
            ) : (
              filteredMembers.map((member) => {
                const roleMeta = ROLE_META[member.role] || ROLE_META[ClubRole.MEMBER];
                const birthdayToday = isBirthdayToday(member.dateOfBirth);
                const photoUrl = member.hasPhoto ? photoMap[member.id] : null;
                const bloodLabel = getBloodGroupLabel(member.bloodGroup);

                return (
                  <Link
                    key={member.id}
                    to={`/members/${member.id}`}
                    className="list-card tap-scale flex items-center gap-3.5 rounded-[22px] p-3.5 hover:bg-white"
                  >
                    <MemberAvatar
                      photoUrl={photoUrl}
                      name={member.name}
                      size="md"
                      tintClass={`${roleMeta.circleBg} ${roleMeta.circleText}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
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

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeBg} ${roleMeta.badgeText}`}
                        >
                          {roleMeta.label}
                        </span>
                        <span className="text-xs font-semibold tabular-nums text-[#47635A]">
                          {member.memberNumber}
                        </span>
                        {member.status === MemberStatus.INACTIVE && (
                          <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                            নিষ্ক্রিয়
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#47635A]">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <span>{member.mobile}</span>
                        </span>
                        <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                          {bloodLabel}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]/60" />
                  </Link>
                );
              })
            )}
          </section>
        </>
      ) : (
        /* Committee View — 5 committee roles in exact order */
        <section className="space-y-3">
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
                  <p className="rounded-2xl bg-[#10231C]/4 px-4 py-3 text-sm font-medium text-[#47635A]">
                    এখনো কেউ নেই
                  </p>
                ) : (
                  <div className="space-y-2">
                    {holders.map((holder) => (
                      <Link
                        key={holder.id}
                        to={`/members/${holder.id}`}
                        className="tap-scale flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white/80 p-3 hover:bg-white"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <MemberAvatar
                            photoUrl={holder.hasPhoto ? photoMap[holder.id] : null}
                            name={holder.name}
                            size="md"
                            tintClass={`${meta.circleBg} ${meta.circleText}`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-base font-bold text-[#10231C]">
                              {holder.name}
                            </p>
                            <p className="text-sm font-medium tabular-nums text-[#47635A]">
                              {holder.mobile}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]/60" />
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Raised + FAB for President & General Secretary only */}
      {canManage && (
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          aria-label="নতুন সদস্য যুক্ত করুন"
          className="tap-scale fixed bottom-[82px] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-white bg-[#059669] text-white shadow-xl shadow-[#059669]/35 hover:bg-[#065F46] md:bottom-8 md:right-8"
        >
          <Plus className="h-7 w-7" />
        </button>
      )}

      <MemberFormSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}
