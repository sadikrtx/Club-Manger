import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Cake,
  CalendarClock,
  CalendarHeart,
  CheckCircle2,
  CreditCard,
  HandHelping,
  HeartHandshake,
  Images,
  Megaphone,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  Vote,
  Wallet,
} from 'lucide-react';
import { ActionRow, SectionBar, SetupChecklistCard, type SetupStepItem } from '../components/DesignSystem';
import { useCardApplication } from '../context/CardApplicationContext';
import { useElection } from '../context/ElectionContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useSocial } from '../context/SocialContext';
import { useSports } from '../context/SportsContext';
import { formatMeetingDateTimeBnEn, isMeetingStarted } from '../lib/datetime';
import { normalizeEmail } from '../lib/errors';
import {
  formatDateBnEn,
  formatMoney,
  getChandaStatusForMonth,
  getCurrentMonth,
} from '../lib/finance';
import { ROLE_META } from '../lib/roles';
import { MoneyEntryType } from '../types/finance';
import { isEventStarted } from '../types/event';
import { RsvpChoice } from '../types/noticeMeeting';
import {
  type ClubProfile,
  ClubRole,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  type UserProfile,
} from '../types/club';

interface DashboardProps {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
  clubLogoUrl: string | null;
}

interface PresidentDashboardProps extends DashboardProps {
  pendingCount: number;
}

function DashboardShell({
  profile,
  role,
  clubProfile,
  pendingCount = 0,
  isFinanceManager = false,
}: DashboardProps & {
  role: ClubRole;
  pendingCount?: number;
  isFinanceManager?: boolean;
}) {
  const { members } = useMembers();
  const {
    totals,
    totalDueAmount,
    dueMemberCount,
    pendingRequestCount,
    approvedUnpaidCount,
    entries,
    chandaLedgers,
    chandaSettings,
  } = useFinance();
  const {
    latestHomeNotice,
    unreadNoticeCount,
    nextUpcomingMeeting,
    rsvpsByMeeting,
    getMyRsvp,
    submitRsvp,
  } = useNoticeMeeting();
  const { nextUpcomingEvent, getMyVolunteerRecord } = useEvents();
  const { nextUpcomingMatch } = useSports();
  const { activeBloodNeeds, openAidCases } = useSocial();
  const {
    pendingApplicationsCount,
    todayBirthdaysCount,
    myMemberRecord,
    isManager,
  } = useCardApplication();
  const { openVotingElections, openPolls } = useElection();
  const { recentHomePhotos } = useGallery();

  const [rsvpBusy, setRsvpBusy] = useState(false);

  const meta = ROLE_META[role];
  const isPresident = role === ClubRole.PRESIDENT;
  const activeMembersCount = members.filter((m) => m.status === MemberStatus.ACTIVE).length;
  const activeEntries = entries.filter((e) => e.status === 'active');
  const recentEntries = activeEntries.slice(0, 5);

  const hasFinancialData =
    totals.totalBalance !== 0 ||
    totals.monthIncome > 0 ||
    totals.monthExpense > 0 ||
    activeEntries.length > 0;

  // Show setup checklist instead of empty zero walls for new clubs
  const isNewClub = isPresident && activeMembersCount <= 2 && activeEntries.length === 0;
  const setupSteps: SetupStepItem[] = [
    {
      id: 'club_info',
      title: 'ক্লাবের পরিচিতি ও লোগো যুক্ত করুন',
      hint: clubProfile?.address ? 'ঠিকানা ও তথ্য যুক্ত হয়েছে' : 'ঠিকানা, প্রতিষ্ঠা ও লোগো সেট করুন',
      done: Boolean(clubProfile?.address && clubProfile?.about),
      to: '/club',
    },
    {
      id: 'add_members',
      title: 'প্রথম সদস্যদের যোগ করুন',
      hint: activeMembersCount > 1 ? `${activeMembersCount} জন সদস্য যুক্ত` : 'সদস্য তালিকা তৈরি শুরু করুন',
      done: activeMembersCount >= 2,
      to: '/members',
    },
    {
      id: 'set_chanda',
      title: 'মাসিক চাঁদার হার নির্ধারণ করুন',
      hint: (chandaSettings?.amount ?? 0) > 0 ? `মাসিক ${formatMoney(chandaSettings!.amount)}` : 'সদস্যদের মাসিক চাঁদা ঠিক করুন',
      done: (chandaSettings?.amount ?? 0) > 0,
      to: '/finance/chanda',
    },
    {
      id: 'first_entry',
      title: 'প্রথম আয় বা তহবিল জের লিখুন',
      hint: activeEntries.length > 0 ? 'লেনদেন যুক্ত হয়েছে' : 'হিসাব শুরু করতে প্রথম এন্ট্রি দিন',
      done: activeEntries.length > 0,
      to: '/finance/entries',
    },
    {
      id: 'first_notice',
      title: 'প্রথম নোটিশ বা সভা ঘোষণা করুন',
      hint: latestHomeNotice || nextUpcomingMeeting ? 'ঘোষণা প্রকাশিত' : 'সদস্যদের জন্য প্রথম বার্তা দিন',
      done: Boolean(latestHomeNotice || nextUpcomingMeeting),
      to: '/notices',
    },
    {
      id: 'public_page',
      title: 'পাবলিক ক্লাব পেজ ও আবেদন লিংক সাজান',
      hint: 'নতুন সদস্যরা অনলাইনে আবেদন করতে পারবেন',
      done: Boolean(clubProfile?.nameBn && clubProfile?.nameEn && clubProfile?.about),
      to: '/public-page',
    },
    {
      id: 'verify_card',
      title: 'সদস্য QR কার্ড দেখে নিন',
      hint: 'ডিজিটাল পরিচয়পত্র ও যাচাই সিস্টেম',
      done: Boolean(myMemberRecord),
      to: '/card',
    },
  ];

  // Own monthly chanda status for members
  const matchedMember =
    !isFinanceManager && profile.email
      ? members.find(
          (m) => m.email && normalizeEmail(m.email) === normalizeEmail(profile.email),
        ) || null
      : null;
  const monthlyFee = chandaSettings?.amount ?? 0;
  const ownChanda =
    matchedMember && chandaLedgers[matchedMember.id] && monthlyFee > 0
      ? getChandaStatusForMonth(chandaLedgers[matchedMember.id], getCurrentMonth(), monthlyFee)
      : null;

  const urgentBloodNeed = activeBloodNeeds[0] || null;
  const myRsvp = nextUpcomingMeeting ? getMyRsvp(nextUpcomingMeeting.id) : null;
  const meetingStarted = nextUpcomingMeeting ? isMeetingStarted(nextUpcomingMeeting) : false;
  const yesCount = nextUpcomingMeeting
    ? (rsvpsByMeeting[nextUpcomingMeeting.id] || []).filter((r) => r.response === RsvpChoice.YES).length
    : 0;

  const handleQuickRsvp = async (choice: RsvpChoice) => {
    if (!nextUpcomingMeeting || meetingStarted || rsvpBusy) return;
    setRsvpBusy(true);
    try {
      await submitRsvp(nextUpcomingMeeting, choice);
    } finally {
      setRsvpBusy(false);
    }
  };

  // Build unified "আজকের ক্লাব" actionable feed rows
  const todayActions: Array<{
    key: string;
    title: string;
    meta: string;
    to: string;
    icon: typeof Users;
    tone?: 'default' | 'warning' | 'danger';
    badge?: string;
  }> = [];

  if (isPresident && pendingCount > 0) {
    todayActions.push({
      key: 'pending_accounts',
      title: `${pendingCount}টি নতুন অ্যাকাউন্ট অনুমোদনের অপেক্ষায়`,
      meta: 'যাচাই করে ভূমিকা নির্ধারণ করুন',
      to: '/approvals',
      icon: ShieldCheck,
      tone: 'warning',
      badge: `${pendingCount}`,
    });
  }
  if (isManager && pendingApplicationsCount > 0) {
    todayActions.push({
      key: 'pending_apps',
      title: `${pendingApplicationsCount}টি নতুন সদস্য আবেদন`,
      meta: 'আবেদনপত্র পর্যালোচনা করুন',
      to: '/applications',
      icon: UserPlus,
      tone: 'warning',
      badge: `${pendingApplicationsCount}`,
    });
  }
  if (isPresident && pendingRequestCount > 0) {
    todayActions.push({
      key: 'expense_reqs',
      title: `${pendingRequestCount}টি খরচের অনুমোদন বাকি`,
      meta: 'সিদ্ধান্ত নিতে ট্যাপ করুন',
      to: '/finance/approvals',
      icon: Wallet,
      tone: 'warning',
      badge: `${pendingRequestCount}`,
    });
  }
  if (role === ClubRole.CASHIER && approvedUnpaidCount > 0) {
    todayActions.push({
      key: 'cashier_pay',
      title: `${approvedUnpaidCount}টি অনুমোদিত খরচ পরিশোধ বাকি`,
      meta: 'পরিশোধ সম্পন্ন করতে ট্যাপ করুন',
      to: '/finance/approvals',
      icon: Wallet,
      tone: 'warning',
      badge: `${approvedUnpaidCount}`,
    });
  }
  if (isFinanceManager && dueMemberCount > 0 && totalDueAmount > 0) {
    todayActions.push({
      key: 'dues_due',
      title: `${dueMemberCount} জনের চাঁদা বকেয়া`,
      meta: `মোট বাকি ${formatMoney(totalDueAmount)}`,
      to: '/finance/dues',
      icon: Wallet,
      tone: 'warning',
      badge: 'বকেয়া',
    });
  }
  if (todayBirthdaysCount > 0) {
    todayActions.push({
      key: 'birthdays',
      title: `আজ ${todayBirthdaysCount} জন সদস্যের জন্মদিন`,
      meta: 'শুভেচ্ছা জানাতে ট্যাপ করুন',
      to: '/birthdays',
      icon: Cake,
      tone: 'default',
    });
  }
  if (openVotingElections.length > 0 || openPolls.length > 0) {
    const activeEl = openVotingElections[0];
    const activePoll = openPolls[0];
    todayActions.push({
      key: 'voting',
      title: activeEl ? activeEl.name : activePoll ? activePoll.question : 'চলমান ভোট',
      meta: activeEl ? 'নির্বাচনে ভোট দিন' : 'মতামত ভোট চলছে',
      to: activeEl ? `/elections/${activeEl.id}` : activePoll ? `/polls/${activePoll.id}` : '/elections',
      icon: Vote,
      tone: 'default',
      badge: 'চলছে',
    });
  }
  if (openAidCases.length > 0) {
    todayActions.push({
      key: 'aid_cases',
      title: `${openAidCases.length}টি সামাজিক সাহায্যের কেস চলমান`,
      meta: 'বিস্তারিত দেখুন ও অংশ নিন',
      to: '/social/aid',
      icon: HandHelping,
      tone: 'default',
    });
  }
  if (latestHomeNotice) {
    todayActions.push({
      key: 'latest_notice',
      title: latestHomeNotice.title,
      meta: unreadNoticeCount > 0 ? `নতুন নোটিশ · ${unreadNoticeCount}টি অপঠিত` : 'সর্বশেষ নোটিশ',
      to: `/notices/${latestHomeNotice.id}`,
      icon: Megaphone,
      tone: unreadNoticeCount > 0 ? 'warning' : 'default',
    });
  }

  return (
    <div className="space-y-6">
      {/* Compact Welcome Line (no giant duplicate banner) */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-[#10231C] sm:text-2xl">
            আসসালামু আলাইকুম, {profile.name}
          </h2>
          <p className="mt-0.5 text-sm text-[#47635A]">
            {meta.label} · {clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {myMemberRecord && (
            <Link
              to="/card"
              className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <CreditCard className="h-4 w-4 text-[#059669]" />
              <span>আমার কার্ড</span>
            </Link>
          )}
          <Link
            to="/finance/entries"
            className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
          >
            <span>হিসাব দেখুন</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* Emergency Blood Call (Semantic Red ONLY when actually urgent) */}
      {urgentBloodNeed && (
        <Link
          to="/social"
          className="tap-scale flex items-center justify-between gap-4 rounded-[20px] border border-rose-200 bg-rose-600 px-5 py-4 text-white transition-colors hover:bg-rose-700"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/18">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold sm:text-base">
                জরুরি রক্ত দরকার: {urgentBloodNeed.bloodGroup} ({urgentBloodNeed.bags} ব্যাগ)
              </p>
              <p className="truncate text-xs text-rose-50">
                {urgentBloodNeed.hospital}
                {activeBloodNeeds.length > 1 ? ` · আরও ${activeBloodNeeds.length - 1}টি` : ''}
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0" />
        </Link>
      )}

      {/* New Club Onboarding Checklist (replaces wall of ৳0 / 0 cards) */}
      {isNewClub && <SetupChecklistCard steps={setupSteps} heading="ক্লাব সেটআপ" />}

      {/* Main 12-Col Desktop Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Primary Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Primary Financial Summary Card (ONE emerald hero anchor — only full metrics when real data exists) */}
          {(!isNewClub || hasFinancialData) && (
            <Link
              to="/finance"
              className="tap-scale block rounded-[22px] bg-[#065F46] p-5 text-white transition-colors hover:bg-[#054E3A] sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-emerald-100">মোট তহবিল ব্যালেন্স</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-100">
                  <span>বিস্তারিত</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>

              <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                {formatMoney(totals.totalBalance)}
              </p>

              {isFinanceManager ? (
                hasFinancialData && (
                  <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
                    <div>
                      <p className="text-xs text-emerald-100/90">এই মাসের আয়</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums sm:text-base">
                        {formatMoney(totals.monthIncome)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-emerald-100/90">এই মাসের ব্যয়</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums sm:text-base">
                        {formatMoney(totals.monthExpense)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-emerald-100/90">মোট বকেয়া</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums sm:text-base">
                        {formatMoney(totalDueAmount)}
                      </p>
                    </div>
                  </div>
                )
              ) : (
                ownChanda && (
                  <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3.5 text-xs">
                    <span className="text-emerald-100">এই মাসের আপনার চাঁদা</span>
                    <span className="font-bold">
                      {ownChanda.status === 'paid'
                        ? 'পরিশোধিত'
                        : ownChanda.status === 'advance'
                          ? 'অগ্রিম'
                          : ownChanda.status === 'partial'
                            ? `আংশিক বাকি (${formatMoney(ownChanda.due)})`
                            : ownChanda.status === 'exempt'
                              ? 'প্রযোজ্য নয়'
                              : `বাকি (${formatMoney(ownChanda.due)})`}
                    </span>
                  </div>
                )
              )}
            </Link>
          )}

          {/* আজকের ক্লাব — Actionable Unified Feed */}
          <section className="space-y-3">
            <SectionBar
              title="আজকের ক্লাব"
              meta={todayActions.length > 0 ? `${todayActions.length}টি জরুরি বিষয়` : 'সবকিছু হালনাগাদ'}
            />
            {todayActions.length === 0 ? (
              <div className="list-card flex items-center justify-between gap-3 rounded-[20px] px-5 py-4 text-sm text-[#47635A]">
                <span className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#059669]" />
                  <span>আজ কোনো অপেক্ষমাণ কাজ বা জরুরি নোটিশ নেই।</span>
                </span>
                <Link to="/notices" className="shrink-0 text-xs font-semibold text-[#059669] hover:underline">
                  নোটিশ বোর্ড
                </Link>
              </div>
            ) : (
              <div className="list-card divide-y divide-[#10231C]/8 overflow-hidden rounded-[20px]">
                {todayActions.map((item) => (
                  <ActionRow
                    key={item.key}
                    to={item.to}
                    icon={item.icon}
                    title={item.title}
                    meta={item.meta}
                    tone={item.tone}
                    trailing={
                      item.badge ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            item.tone === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-[#ECFDF5] text-[#065F46]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : undefined
                    }
                  />
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Schedule Row: Meeting, Event, Match (clean unified cards, zero rainbow gradients) */}
          {(nextUpcomingMeeting || nextUpcomingEvent || nextUpcomingMatch) && (
            <section className="space-y-3">
              <SectionBar title="আসন্ন সময়সূচি" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {nextUpcomingMeeting && (
                  <article className="list-card flex flex-col justify-between rounded-[20px] p-4">
                    <Link to={`/meetings/${nextUpcomingMeeting.id}`} className="block">
                      <div className="flex items-center justify-between text-xs text-[#47635A]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#065F46]">
                          <CalendarClock className="h-4 w-4" />
                          <span>পরবর্তী সভা</span>
                        </span>
                        <span className="tabular-nums">আসবেন: {yesCount}</span>
                      </div>
                      <h3 className="mt-2 line-clamp-1 text-base font-bold text-[#10231C]">
                        {nextUpcomingMeeting.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#47635A] tabular-nums">
                        {formatMeetingDateTimeBnEn(nextUpcomingMeeting.dateTime)} · {nextUpcomingMeeting.place}
                      </p>
                    </Link>
                    <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-[#10231C]/8 pt-3">
                      <button
                        type="button"
                        disabled={meetingStarted || rsvpBusy}
                        onClick={() => void handleQuickRsvp(RsvpChoice.YES)}
                        className={`min-h-[38px] rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 ${
                          myRsvp === RsvpChoice.YES
                            ? 'border-[#059669] bg-[#059669] text-white'
                            : 'border-[#10231C]/12 bg-white text-[#10231C] hover:bg-[#ECFDF5]'
                        }`}
                      >
                        আসব
                      </button>
                      <button
                        type="button"
                        disabled={meetingStarted || rsvpBusy}
                        onClick={() => void handleQuickRsvp(RsvpChoice.NO)}
                        className={`min-h-[38px] rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 ${
                          myRsvp === RsvpChoice.NO
                            ? 'border-[#10231C] bg-[#10231C] text-white'
                            : 'border-[#10231C]/12 bg-white text-[#47635A] hover:bg-[#F3F6F5]'
                        }`}
                      >
                        পারব না
                      </button>
                    </div>
                  </article>
                )}

                {nextUpcomingEvent && (
                  <Link
                    to={`/events/${nextUpcomingEvent.id}`}
                    className="list-card flex flex-col justify-between rounded-[20px] p-4 transition-colors hover:border-[#059669]/35"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#47635A]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#065F46]">
                          <CalendarHeart className="h-4 w-4" />
                          <span>পরবর্তী অনুষ্ঠান</span>
                        </span>
                        {getMyVolunteerRecord(nextUpcomingEvent.id) && (
                          <span className="font-semibold text-[#059669]">স্বেচ্ছাসেবী</span>
                        )}
                      </div>
                      <h3 className="mt-2 line-clamp-1 text-base font-bold text-[#10231C]">
                        {nextUpcomingEvent.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#47635A] tabular-nums">
                        {formatMeetingDateTimeBnEn(nextUpcomingEvent.dateTime)} · {nextUpcomingEvent.place}
                      </p>
                    </div>
                    <div className="mt-3.5 flex items-center justify-between border-t border-[#10231C]/8 pt-3 text-xs font-semibold text-[#059669]">
                      <span>{isEventStarted(nextUpcomingEvent) ? 'চলমান' : 'বিস্তারিত দেখুন'}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#47635A]" />
                    </div>
                  </Link>
                )}

                {nextUpcomingMatch && (
                  <Link
                    to={`/sports/matches/${nextUpcomingMatch.id}`}
                    className="list-card flex flex-col justify-between rounded-[20px] p-4 transition-colors hover:border-[#059669]/35 sm:col-span-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#47635A]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#065F46]">
                        <Trophy className="h-4 w-4" />
                        <span>পরবর্তী ম্যাচ · {nextUpcomingMatch.sport}</span>
                      </span>
                      <span className="tabular-nums">
                        {formatMeetingDateTimeBnEn(nextUpcomingMatch.dateTime)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <h3 className="truncate text-base font-bold text-[#10231C]">
                        {nextUpcomingMatch.teamName} বনাম {nextUpcomingMatch.opponent}
                      </h3>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#47635A]" />
                    </div>
                    <p className="mt-0.5 text-xs text-[#47635A]">{nextUpcomingMatch.venue}</p>
                  </Link>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Right Secondary Column */}
        <div className="space-y-6 lg:col-span-4">
          {/* Quick Single-Line Club Summary (only show non-zero metrics!) */}
          <section className="list-card rounded-[20px] p-5">
            <h3 className="text-sm font-bold text-[#10231C]">ক্লাব সংক্ষিপ্ত</h3>
            <div className="mt-3 divide-y divide-[#10231C]/8 text-sm">
              <Link to="/members" className="flex min-h-[44px] items-center justify-between hover:text-[#059669]">
                <span className="flex items-center gap-2 text-[#47635A]">
                  <Users className="h-4 w-4" />
                  <span>সক্রিয় সদস্য</span>
                </span>
                <span className="font-bold tabular-nums text-[#10231C]">
                  {activeMembersCount} জন
                </span>
              </Link>
              <Link to="/notices" className="flex min-h-[44px] items-center justify-between hover:text-[#059669]">
                <span className="flex items-center gap-2 text-[#47635A]">
                  <Megaphone className="h-4 w-4" />
                  <span>অপঠিত নোটিশ</span>
                </span>
                <span className="font-bold tabular-nums text-[#10231C]">
                  {unreadNoticeCount > 0 ? `${unreadNoticeCount}টি` : 'সব পঠিত'}
                </span>
              </Link>
              <Link to="/social" className="flex min-h-[44px] items-center justify-between hover:text-[#059669]">
                <span className="flex items-center gap-2 text-[#47635A]">
                  <HeartHandshake className="h-4 w-4" />
                  <span>জরুরি রক্তের ডাক</span>
                </span>
                <span className={`font-bold tabular-nums ${activeBloodNeeds.length > 0 ? 'text-rose-700' : 'text-[#47635A]'}`}>
                  {activeBloodNeeds.length > 0 ? `${activeBloodNeeds.length}টি` : 'নেই'}
                </span>
              </Link>
            </div>
          </section>

          {/* Recent Transactions (only when transactions exist) */}
          {recentEntries.length > 0 && (
            <section className="list-card rounded-[20px] p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#10231C]">সাম্প্রতিক লেনদেন</h3>
                <Link to="/finance/entries" className="text-xs font-semibold text-[#059669] hover:underline">
                  সব দেখুন
                </Link>
              </div>
              <ul className="mt-3 divide-y divide-[#10231C]/8">
                {recentEntries.map((item) => {
                  const isOut = item.type === MoneyEntryType.EXPENSE;
                  const isTransfer = item.type === MoneyEntryType.TRANSFER;
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#10231C]">
                          {item.note || item.category || (item.type === MoneyEntryType.CHANDA ? 'মাসিক চাঁদা' : 'লেনদেন')}
                        </p>
                        <p className="text-[11px] text-[#47635A] tabular-nums">
                          {formatDateBnEn(item.date)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 font-bold tabular-nums ${
                          isTransfer ? 'text-[#47635A]' : isOut ? 'text-rose-700' : 'text-[#059669]'
                        }`}
                      >
                        {isTransfer ? '' : isOut ? '-' : '+'}
                        {formatMoney(item.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Recent Gallery Strip (only when real photos exist) */}
          {recentHomePhotos.length > 0 && (
            <section className="list-card rounded-[20px] p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#10231C]">
                  <Images className="h-4 w-4 text-[#059669]" />
                  <span>সাম্প্রতিক ছবি</span>
                </h3>
                <Link to="/gallery" className="text-xs font-semibold text-[#059669] hover:underline">
                  গ্যালারি
                </Link>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {recentHomePhotos.slice(0, 6).map((p) => (
                  <Link
                    key={p.id}
                    to={`/gallery/albums/${p.albumId}`}
                    className="aspect-square overflow-hidden rounded-xl bg-[#F3F6F5]"
                  >
                    <img
                      src={p.thumbDataUrl}
                      alt={p.caption || 'ক্লাবের ছবি'}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export function PresidentDashboard(props: PresidentDashboardProps) {
  return (
    <DashboardShell
      {...props}
      role={ClubRole.PRESIDENT}
      pendingCount={props.pendingCount}
      isFinanceManager
    />
  );
}

export function GeneralSecretaryDashboard(props: DashboardProps) {
  return (
    <DashboardShell
      {...props}
      role={ClubRole.GENERAL_SECRETARY}
    />
  );
}

export function CashierDashboard(props: DashboardProps) {
  return (
    <DashboardShell
      {...props}
      role={ClubRole.CASHIER}
      isFinanceManager
    />
  );
}

export function SportsSecretaryDashboard(props: DashboardProps) {
  return (
    <DashboardShell
      {...props}
      role={ClubRole.SPORTS_SECRETARY}
    />
  );
}

export function SocialWelfareSecretaryDashboard(props: DashboardProps) {
  return (
    <DashboardShell
      {...props}
      role={ClubRole.SOCIAL_WELFARE_SECRETARY}
    />
  );
}

export function MemberDashboard(props: DashboardProps) {
  return (
    <DashboardShell
      {...props}
      role={ClubRole.MEMBER}
    />
  );
}
