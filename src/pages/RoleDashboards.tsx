import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CalendarHeart,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  HandHelping,
  HeartHandshake,
  Images,
  MapPin,
  Megaphone,
  Pin,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  Vote,
  Wallet,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useCardApplication } from '../context/CardApplicationContext';
import { useElection } from '../context/ElectionContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useSocial } from '../context/SocialContext';
import { useSports } from '../context/SportsContext';
import { isEventStarted, VolunteerStatus } from '../types/event';
import { formatMeetingDateTimeBnEn, isMeetingStarted } from '../lib/datetime';
import { normalizeEmail } from '../lib/errors';
import {
  formatDateBnEn,
  formatMoney,
  getChandaStatusForMonth,
  getCurrentMonth,
} from '../lib/finance';
import { MoneyEntryType } from '../types/finance';
import { ROLE_META } from '../lib/roles';
import {
  COMMITTEE_ROLES,
  type ClubProfile,
  ClubRole,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  type UserProfile,
} from '../types/club';
import {
  NOTICE_CATEGORY_META,
  NoticeCategory,
  RsvpChoice,
} from '../types/noticeMeeting';

interface DashboardProps {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
  clubLogoUrl: string | null;
}

interface PresidentDashboardProps extends DashboardProps {
  pendingCount: number;
}

function SharedHeaderCard({
  profile,
  role,
  clubProfile,
  clubLogoUrl,
}: DashboardProps & { role: ClubRole }) {
  const meta = ROLE_META[role];
  const RoleIcon = meta.icon;
  const nameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const nameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;

  const todayLabel = formatDateBnEn(new Date().toISOString().slice(0, 10));

  return (
    <section className="glass-surface overflow-hidden rounded-[24px]">
      <div className="bg-gradient-to-br from-[#065F46] to-[#059669] p-5 text-white sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-100">{todayLabel}</p>
            <p className="mt-1 text-sm font-medium text-emerald-50">স্বাগতম,</p>
            <h1 className="mt-0.5 break-words text-2xl font-bold leading-snug sm:text-3xl">
              {profile.name}
            </h1>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/18 px-3.5 py-1.5 text-sm font-semibold text-white">
              <RoleIcon className="h-4 w-4 shrink-0" />
              <span>{meta.label}</span>
            </div>
          </div>
          <BrandMark logoUrl={clubLogoUrl} size="md" className="shrink-0" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="text-base font-bold text-[#10231C] break-words">{nameBn}</p>
          <p className="mt-0.5 text-xs text-[#47635A] break-words">{nameEn}</p>
        </div>
        <Link
          to="/club"
          className="tap-scale flex min-h-[48px] shrink-0 items-center gap-1 rounded-2xl bg-[#059669]/10 px-3.5 text-sm font-semibold text-[#065F46] hover:bg-[#059669]/15"
        >
          <span>ক্লাব</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

function MoneyDashboardCard({
  profile,
  isFinanceManager,
}: {
  profile: UserProfile;
  isFinanceManager: boolean;
}) {
  const { totals, totalDueAmount, chandaLedgers, chandaSettings } = useFinance();
  const { members } = useMembers();

  // Only show own chanda status when login email matches a real member record
  const matchedMember = !isFinanceManager && profile.email
    ? members.find(
        (m) =>
          m.email &&
          normalizeEmail(m.email) === normalizeEmail(profile.email),
      ) || null
    : null;

  const currentMonth = getCurrentMonth();
  const monthlyFee = chandaSettings?.amount ?? 0;
  const ownChanda =
    matchedMember && chandaLedgers[matchedMember.id] && monthlyFee > 0
      ? getChandaStatusForMonth(
          chandaLedgers[matchedMember.id],
          currentMonth,
          monthlyFee,
        )
      : null;

  const ownStatusInfo = ownChanda
    ? (() => {
        switch (ownChanda.status) {
          case 'paid':
            return { label: 'পরিশোধিত', cls: 'bg-emerald-100 text-emerald-800' };
          case 'advance':
            return { label: 'অগ্রিম', cls: 'bg-sky-100 text-sky-800' };
          case 'partial':
            return {
              label: `আংশিক (বাকি ${formatMoney(ownChanda.due)})`,
              cls: 'bg-amber-100 text-amber-800',
            };
          case 'exempt':
            return { label: 'প্রযোজ্য নয়', cls: 'bg-slate-100 text-slate-700' };
          case 'due':
          default:
            return {
              label: `বাকি (${formatMoney(ownChanda.due)})`,
              cls: 'bg-rose-100 text-rose-800',
            };
        }
      })()
    : null;

  return (
    <Link
      to="/finance"
      className="tap-scale block rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-white shadow-lg shadow-[#065F46]/18"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/18">
            <Wallet className="h-5 w-5 text-white" />
          </div>
          <span className="text-sm font-semibold text-emerald-50">
            মোট ব্যালেন্স
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/18 px-3 py-1 text-xs font-semibold text-white">
          <span>হিসাব</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>

      <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
        {formatMoney(totals.totalBalance)}
      </p>

      {isFinanceManager ? (
        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2.5">
          <div className="rounded-2xl bg-white/15 px-2 py-2 sm:px-3 sm:py-2.5">
            <p className="text-[11px] font-medium leading-tight text-emerald-100">এই মাসের আয়</p>
            <p className="mt-1 text-[13px] font-bold leading-tight tabular-nums text-white sm:text-sm">
              {formatMoney(totals.monthIncome)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 px-2 py-2 sm:px-3 sm:py-2.5">
            <p className="text-[11px] font-medium leading-tight text-emerald-100">এই মাসের ব্যয়</p>
            <p className="mt-1 text-[13px] font-bold leading-tight tabular-nums text-white sm:text-sm">
              {formatMoney(totals.monthExpense)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 px-2 py-2 sm:px-3 sm:py-2.5">
            <p className="text-[11px] font-medium leading-tight text-emerald-100">মোট বকেয়া</p>
            <p className="mt-1 text-[13px] font-bold leading-tight tabular-nums text-white sm:text-sm">
              {formatMoney(totalDueAmount)}
            </p>
          </div>
        </div>
      ) : (
        ownStatusInfo && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/15 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-emerald-50">
              এই মাসের চাঁদার অবস্থা
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${ownStatusInfo.cls}`}
            >
              {ownStatusInfo.label}
            </span>
          </div>
        )
      )}
    </Link>
  );
}

function ExpenseApprovalDashboardCard({
  mode,
}: {
  mode: 'president' | 'cashier' | 'requester';
}) {
  const {
    pendingRequestCount,
    approvedUnpaidCount,
    myPendingRequestCount,
    myRejectedRequestCount,
  } = useFinance();

  const count =
    mode === 'president'
      ? pendingRequestCount
      : mode === 'cashier'
        ? approvedUnpaidCount
        : myPendingRequestCount + myRejectedRequestCount;

  const title =
    mode === 'president'
      ? 'খরচের অনুমোদন অপেক্ষমাণ'
      : mode === 'cashier'
        ? 'অনুমোদিত, পরিশোধ বাকি'
        : 'আমার খরচের আবেদন';

  const subtitle =
    mode === 'president'
      ? pendingRequestCount > 0
        ? 'অনুমোদন বা বাতিল করতে এখানে ট্যাপ করুন।'
        : 'কোনো অপেক্ষমাণ খরচের আবেদন নেই।'
      : mode === 'cashier'
        ? approvedUnpaidCount > 0
          ? 'অনুমোদিত খরচ পরিশোধ করতে এখানে ট্যাপ করুন।'
          : `পরিশোধ বাকি নেই · অপেক্ষমাণ: ${pendingRequestCount}`
        : myRejectedRequestCount > 0
          ? `অপেক্ষমাণ: ${myPendingRequestCount} · বাতিল: ${myRejectedRequestCount}`
          : myPendingRequestCount > 0
            ? `${myPendingRequestCount}টি আবেদন সভাপতির অনুমোদনের অপেক্ষায়।`
            : 'নতুন খরচের আবেদন পাঠাতে এখানে ট্যাপ করুন।';

  return (
    <Link
      to="/finance/approvals"
      className="glass-surface tap-scale flex min-h-[72px] items-center justify-between gap-4 rounded-[22px] p-4 hover:bg-white/85"
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
            count > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#10231C]">{title}</h2>
          <p className="text-xs text-[#47635A]">{subtitle}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span
          className={`text-2xl font-bold tabular-nums ${
            count > 0 ? 'text-amber-700' : 'text-[#065F46]'
          }`}
        >
          {count}
        </span>
        <ArrowRight className="h-5 w-5 text-[#47635A]" />
      </div>
    </Link>
  );
}

function LatestNoticeAndMeetingCards() {
  const {
    latestHomeNotice,
    unreadNoticeCount,
    readNoticeIds,
    nextUpcomingMeeting,
    rsvpsByMeeting,
    getMyRsvp,
    submitRsvp,
  } = useNoticeMeeting();
  const [rsvpBusy, setRsvpBusy] = useState(false);

  const isUnread = latestHomeNotice ? !readNoticeIds.has(latestHomeNotice.id) : false;
  const noticeCatMeta = latestHomeNotice
    ? NOTICE_CATEGORY_META[latestHomeNotice.category] ||
      NOTICE_CATEGORY_META[NoticeCategory.GENERAL]
    : null;

  const meetingStarted = nextUpcomingMeeting
    ? isMeetingStarted(nextUpcomingMeeting)
    : false;
  const myRsvp = nextUpcomingMeeting ? getMyRsvp(nextUpcomingMeeting.id) : null;
  const meetingRsvps = nextUpcomingMeeting
    ? rsvpsByMeeting[nextUpcomingMeeting.id] || []
    : [];
  const yesCount = meetingRsvps.filter((r) => r.response === RsvpChoice.YES).length;

  const handleQuickRsvp = async (choice: RsvpChoice) => {
    if (!nextUpcomingMeeting || meetingStarted || rsvpBusy) return;
    setRsvpBusy(true);
    try {
      await submitRsvp(nextUpcomingMeeting, choice);
    } finally {
      setRsvpBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:gap-4">
      {/* Latest Notice Card */}
      <Link
        to={latestHomeNotice ? `/notices/${latestHomeNotice.id}` : '/notices'}
        className={`glass-surface tap-scale flex flex-col justify-between rounded-[22px] p-4 hover:bg-white/85 ${
          latestHomeNotice?.pinned && latestHomeNotice.category !== NoticeCategory.JANAZA
            ? 'ring-2 ring-amber-400/60'
            : ''
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Megaphone className="h-4 w-4" />
              </div>
              <span className="text-xs font-bold text-[#47635A]">সর্বশেষ নোটিশ</span>
            </div>

            {unreadNoticeCount > 0 && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
                {unreadNoticeCount} নতুন
              </span>
            )}
          </div>

          {latestHomeNotice && noticeCatMeta ? (
            <>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${noticeCatMeta.badgeBg} ${noticeCatMeta.badgeText}`}
                >
                  {noticeCatMeta.label}
                </span>
                {latestHomeNotice.pinned && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    <Pin className="h-3 w-3" />
                    <span>গুরুত্বপূর্ণ</span>
                  </span>
                )}
                {isUnread && (
                  <span className="h-2 w-2 rounded-full bg-amber-500" aria-label="অপঠিত" />
                )}
              </div>
              <h3 className="mt-2 line-clamp-2 break-words text-base font-bold leading-snug text-[#10231C]">
                {latestHomeNotice.title}
              </h3>
            </>
          ) : (
            <p className="mt-3 text-sm text-[#47635A]">
              এই মুহূর্তে কোনো সক্রিয় নোটিশ নেই।
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between text-xs font-bold text-amber-800">
          <span>{latestHomeNotice ? 'নোটিশ পড়ুন' : 'নোটিশ বোর্ড দেখুন'}</span>
          <ArrowRight className="h-4 w-4" />
        </div>
      </Link>

      {/* Next Upcoming Meeting Card */}
      <div className="glass-surface overflow-hidden rounded-[22px] flex flex-col justify-between">
        {nextUpcomingMeeting ? (
          <>
            <Link
              to={`/meetings/${nextUpcomingMeeting.id}`}
              className="block flex-1 hover:opacity-95"
            >
              <div className="bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-violet-100">পরবর্তী সভা</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/18 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
                    আসব: {yesCount}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-bold tabular-nums text-white">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {formatMeetingDateTimeBnEn(nextUpcomingMeeting.dateTime)}
                  </span>
                </p>
              </div>
              <div className="px-4 pt-3 pb-2">
                <h3 className="line-clamp-1 break-words text-base font-bold text-[#10231C]">
                  {nextUpcomingMeeting.title}
                </h3>
                <p className="mt-1 flex items-center gap-1 text-xs text-[#47635A]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-violet-600" />
                  <span className="truncate">{nextUpcomingMeeting.place}</span>
                </p>
              </div>
            </Link>

            <div className="grid grid-cols-2 gap-2 px-4 pb-3.5 pt-1">
              <button
                type="button"
                disabled={meetingStarted || rsvpBusy}
                onClick={() => void handleQuickRsvp(RsvpChoice.YES)}
                className={`tap-scale flex min-h-[42px] items-center justify-center gap-1 rounded-xl border text-xs font-bold transition-colors disabled:opacity-60 ${
                  myRsvp === RsvpChoice.YES
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>আসব</span>
              </button>
              <button
                type="button"
                disabled={meetingStarted || rsvpBusy}
                onClick={() => void handleQuickRsvp(RsvpChoice.NO)}
                className={`tap-scale flex min-h-[42px] items-center justify-center gap-1 rounded-xl border text-xs font-bold transition-colors disabled:opacity-60 ${
                  myRsvp === RsvpChoice.NO
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>আসতে পারব না</span>
              </button>
            </div>
          </>
        ) : (
          <Link
            to="/notices"
            className="flex h-full flex-col justify-between p-4 hover:bg-white/85"
          >
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <span className="text-xs font-bold text-[#47635A]">পরবর্তী সভা</span>
              </div>
              <p className="mt-3 text-sm text-[#47635A]">
                এই মুহূর্তে কোনো আসন্ন সভা নির্ধারিত নেই।
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs font-bold text-violet-700">
              <span>সভার তালিকা দেখুন</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </Link>
        )}
      </div>
    </div>
  );
}

function UpcomingEventDashboardCard() {
  const {
    nextUpcomingEvent,
    getMyVolunteerRecord,
    signupVolunteer,
    withdrawVolunteer,
  } = useEvents();
  const [busy, setBusy] = useState(false);

  if (!nextUpcomingEvent) return null;

  const myVol = getMyVolunteerRecord(nextUpcomingEvent.id);
  const started = isEventStarted(nextUpcomingEvent);

  const handleVolunteerClick = async () => {
    if (busy || started) return;
    setBusy(true);
    try {
      if (myVol) {
        await withdrawVolunteer(nextUpcomingEvent.id);
      } else {
        await signupVolunteer(nextUpcomingEvent);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass-surface overflow-hidden rounded-[22px]">
      <Link
        to={`/events/${nextUpcomingEvent.id}`}
        className="block hover:opacity-95"
      >
        <div className="bg-gradient-to-r from-rose-600 to-amber-500 px-4 py-2.5 text-white">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-50">
              <CalendarHeart className="h-3.5 w-3.5" />
              <span>পরবর্তী অনুষ্ঠান</span>
            </span>
            <span className="text-[11px] font-bold text-white/95">বিস্তারিত →</span>
          </div>
          <p className="mt-1 text-xs font-bold tabular-nums text-white">
            {formatMeetingDateTimeBnEn(nextUpcomingEvent.dateTime)}
          </p>
        </div>
        <div className="px-4 pt-3 pb-2">
          <h3 className="line-clamp-1 break-words text-base font-bold text-[#10231C]">
            {nextUpcomingEvent.name}
          </h3>
          <p className="mt-1 flex items-center gap-1 text-xs text-[#47635A]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-500" />
            <span className="truncate">{nextUpcomingEvent.place}</span>
          </p>
        </div>
      </Link>

      {!started && (
        <div className="px-4 pb-3.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleVolunteerClick()}
            className={`tap-scale flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-bold disabled:opacity-60 ${
              myVol
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            <HandHelping className="h-4 w-4 shrink-0" />
            <span>
              {myVol
                ? myVol.status === VolunteerStatus.CONFIRMED
                  ? 'স্বেচ্ছাসেবী নিশ্চিত (প্রত্যাহার)'
                  : 'স্বেচ্ছাসেবী আবেদন পাঠানো হয়েছে (বাতিল)'
                : 'স্বেচ্ছাসেবী হতে চাই'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

function SportsDashboardCard() {
  const { nextUpcomingMatch } = useSports();

  if (nextUpcomingMatch) {
    return (
      <div className="overflow-hidden rounded-[22px] bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 text-white shadow-lg shadow-orange-600/20">
        <Link
          to={`/sports/matches/${nextUpcomingMatch.id}`}
          className="tap-scale block p-4 hover:opacity-95"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
              <Trophy className="h-3.5 w-3.5" />
              <span>পরবর্তী ম্যাচ</span>
            </span>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
              {nextUpcomingMatch.sport}
            </span>
          </div>
          <h3 className="mt-2.5 break-words text-lg font-bold leading-snug text-white">
            {nextUpcomingMatch.teamName} বনাম {nextUpcomingMatch.opponent}
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-orange-50">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
              <span>{formatMeetingDateTimeBnEn(nextUpcomingMatch.dateTime)}</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{nextUpcomingMatch.venue}</span>
            </span>
          </div>
        </Link>
        <div className="flex items-center justify-between border-t border-white/20 px-4 py-2.5 text-xs font-bold text-white">
          <Link to="/sports" className="tap-scale inline-flex min-h-[32px] items-center gap-1 text-orange-50 hover:text-white">
            <span>সব ম্যাচ ও খেলা দেখুন</span>
          </Link>
          <Link
            to={`/sports/matches/${nextUpcomingMatch.id}`}
            className="tap-scale inline-flex min-h-[32px] items-center gap-1 hover:underline"
          >
            <span>বিস্তারিত</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Link
      to="/sports"
      className="glass-surface tap-scale flex min-h-[72px] items-center justify-between gap-4 rounded-[22px] p-4 hover:bg-white/85"
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600">
          <Trophy className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#10231C]">খেলা</h2>
          <p className="text-xs text-[#47635A]">
            খেলোয়াড়, দল, ম্যাচ সময়সূচি ও ফলাফল দেখুন।
          </p>
        </div>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-orange-600" />
    </Link>
  );
}

function SocialShortcutCard() {
  const { activeBloodNeeds, openAidCases, hasHomeShortcut } = useSocial();
  if (!hasHomeShortcut) return null;

  const urgentNeed = activeBloodNeeds[0] || null;
  const targetUrl = urgentNeed ? '/social' : '/social/aid';

  return (
    <Link
      to={targetUrl}
      className="tap-scale block overflow-hidden rounded-[22px] bg-gradient-to-br from-rose-600 via-rose-500 to-pink-600 p-4 text-white shadow-lg shadow-rose-600/20"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
          <HeartHandshake className="h-3.5 w-3.5" />
          <span>সামাজিক কাজ</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-50">
          <span>দেখুন</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>

      {urgentNeed ? (
        <div className="mt-2.5">
          <p className="text-base font-bold leading-snug">
            জরুরি রক্ত দরকার: {urgentNeed.bloodGroup} ({urgentNeed.bags} ব্যাগ)
          </p>
          <p className="mt-0.5 truncate text-xs text-rose-100">
            {urgentNeed.hospital}
            {activeBloodNeeds.length > 1 ? ` · আরও ${activeBloodNeeds.length - 1}টি` : ''}
          </p>
        </div>
      ) : (
        <div className="mt-2.5">
          <p className="text-base font-bold leading-snug">
            চলমান সাহায্যের কেস: {openAidCases.length}টি
          </p>
          <p className="mt-0.5 truncate text-xs text-rose-100">
            বিস্তারিত দেখতে ও সাহায্য করতে ট্যাপ করুন
          </p>
        </div>
      )}

      {urgentNeed && openAidCases.length > 0 && (
        <p className="mt-2 border-t border-white/20 pt-2 text-[11px] font-semibold text-rose-50">
          পাশাপাশি {openAidCases.length}টি সাহায্যের কেস চলমান আছে
        </p>
      )}
    </Link>
  );
}

function MyCardShortcutCard() {
  const { myMemberRecord } = useCardApplication();
  if (!myMemberRecord) return null;

  return (
    <Link
      to="/card"
      className="tap-scale flex min-h-[72px] items-center justify-between gap-4 rounded-[22px] bg-gradient-to-r from-[#0f2964] via-[#0b4f7a] to-[#057a55] p-4 text-white shadow-lg shadow-[#0f2964]/18"
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
          <CreditCard className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-white">আমার কার্ড</h2>
          <p className="text-xs text-emerald-100 tabular-nums">
            {myMemberRecord.memberNumber} · QR সদস্য কার্ড দেখুন ও ডাউনলোড করুন
          </p>
        </div>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-white" />
    </Link>
  );
}

function PendingApplicationsShortcutCard() {
  const { isManager, pendingApplicationsCount } = useCardApplication();
  if (!isManager || pendingApplicationsCount === 0) return null;

  return (
    <Link
      to="/applications"
      className="glass-surface tap-scale flex min-h-[72px] items-center justify-between gap-4 rounded-[22px] ring-1 ring-emerald-500/25 p-4 hover:bg-white/90"
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
          <UserPlus className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#10231C]">নতুন সদস্য আবেদন</h2>
          <p className="text-xs text-[#47635A]">
            যাচাই ও অনুমোদনের জন্য অপেক্ষমাণ আছে
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-2xl font-bold tabular-nums text-[#065F46]">
          {pendingApplicationsCount}
        </span>
        <ChevronRight className="h-5 w-5 text-[#47635A]" />
      </div>
    </Link>
  );
}

function OpenVotingShortcutCard() {
  const { openVotingElections, openPolls, hasOpenVotingShortcut } = useElection();
  if (!hasOpenVotingShortcut) return null;

  const activeElection = openVotingElections[0] || null;
  const activePoll = openPolls[0] || null;
  const targetUrl = activeElection
    ? `/elections/${activeElection.id}`
    : activePoll
      ? `/polls/${activePoll.id}`
      : '/elections';

  return (
    <Link
      to={targetUrl}
      className="tap-scale block overflow-hidden rounded-[22px] bg-gradient-to-br from-violet-700 via-violet-600 to-indigo-600 p-4 text-white shadow-lg shadow-violet-700/20"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
          <Vote className="h-3.5 w-3.5" />
          <span>ভোট চলছে</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-100">
          <span>ভোট দিন</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="mt-2 break-words text-base font-bold leading-snug">
        {activeElection
          ? activeElection.name
          : activePoll
            ? activePoll.question
            : 'নির্বাচন ও মতামত ভোট'}
      </p>
      <p className="mt-0.5 text-xs text-violet-100">
        {activeElection
          ? `গোপন ব্যালটে আপনার ভোট দিন${openPolls.length > 0 ? ` · আরও ${openPolls.length}টি মতামত ভোট চলছে` : ''}`
          : `চলমান মতামত ভোট: ${openPolls.length}টি`}
      </p>
    </Link>
  );
}

function RecentGalleryStrip() {
  const { recentHomePhotos } = useGallery();
  if (recentHomePhotos.length === 0) return null;

  return (
    <section className="list-card rounded-[22px] p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Images className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-bold text-[#10231C]">সাম্প্রতিক ছবি</h2>
        </div>
        <Link
          to="/gallery"
          className="inline-flex items-center gap-1 text-xs font-bold text-amber-700"
        >
          <span>সব দেখুন</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {recentHomePhotos.slice(0, 6).map((p) => (
          <Link
            key={p.id}
            to={`/gallery/albums/${p.albumId}`}
            className="tap-scale aspect-square overflow-hidden rounded-xl bg-amber-50 border border-white/80"
          >
            <img
              src={p.thumbDataUrl}
              alt={p.caption || 'ক্লাবের ছবি'}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}

function RecentTransactionsCard() {
  const { entries } = useFinance();
  const recent = entries
    .filter((e) => e.status === 'active')
    .slice(0, 4);

  return (
    <section className="glass-surface flex flex-col justify-between rounded-[22px] p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="text-xs font-bold text-[#47635A]">সাম্প্রতিক লেনদেন</span>
          </div>
          <Link
            to="/finance/entries"
            className="text-xs font-bold text-[#065F46] hover:underline"
          >
            সব দেখুন
          </Link>
        </div>

        {recent.length === 0 ? (
          <p className="mt-4 text-sm text-[#47635A]">এখনো কোনো লেনদেন যুক্ত হয়নি।</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#10231C]/8">
            {recent.map((item) => {
              const isOut = item.type === MoneyEntryType.EXPENSE;
              const isTransfer = item.type === MoneyEntryType.TRANSFER;
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#10231C]">
                      {item.note || item.category || (item.type === MoneyEntryType.CHANDA ? 'মাসিক চাঁদা' : 'লেনদেন')}
                    </p>
                    <p className="text-[11px] text-[#47635A] tabular-nums">
                      {formatDateBnEn(item.date)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-bold tabular-nums ${
                      isTransfer
                        ? 'text-slate-600'
                        : isOut
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {isTransfer ? '' : isOut ? '-' : '+'}
                    {formatMoney(item.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Link
        to="/finance/entries"
        className="mt-3 flex items-center justify-between text-xs font-bold text-[#065F46]"
      >
        <span>সব লেনদেন দেখুন</span>
        <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}

function DutySection({ role }: { role: ClubRole }) {
  const meta = ROLE_META[role];
  const RoleIcon = meta.icon;

  return (
    <section className="mt-5">
      <div className="mb-3 flex items-center gap-3 px-1">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${meta.circleBg} ${meta.circleText}`}
        >
          <RoleIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-xl font-bold leading-snug text-[#10231C]">
            {meta.dashboardTitle}
          </h2>
          <p className="text-sm text-[#47635A]">{meta.dashboardSubtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {meta.duties.map((duty) => {
          const DutyIcon = duty.icon;
          return (
            <article key={duty.title} className="list-card card-hover rounded-[22px] p-4">
              <div className="flex items-start gap-3.5 lg:flex-col lg:gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${meta.circleBg} ${meta.circleText}`}
                >
                  <DutyIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold leading-snug text-[#10231C]">
                    {duty.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#47635A]">
                    {duty.description}
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function NeedsAttentionCard({ pendingMemberApprovals }: { pendingMemberApprovals: number }) {
  const { pendingRequestCount, totalDueAmount, dueMemberCount } = useFinance();
  const { nextUpcomingMeeting } = useNoticeMeeting();
  const { nextUpcomingEvent } = useEvents();

  const items: Array<{ key: string; title: string; subtitle: string; badge: string; to: string; iconTone: string }> = [];
  if (pendingMemberApprovals > 0) {
    items.push({
      key: 'member_approvals',
      title: 'সদস্য অনুমোদন অপেক্ষমাণ',
      subtitle: 'নতুন একাউন্ট যাচাই ও ভূমিকা নির্ধারণ করুন',
      badge: `${pendingMemberApprovals}`,
      to: '/approvals',
      iconTone: 'bg-amber-100 text-amber-700',
    });
  }
  if (pendingRequestCount > 0) {
    items.push({
      key: 'expense_approvals',
      title: 'খরচের আবেদন অপেক্ষমাণ',
      subtitle: 'অনুমোদন বা বাতিল করতে ট্যাপ করুন',
      badge: `${pendingRequestCount}`,
      to: '/finance/approvals',
      iconTone: 'bg-amber-100 text-amber-700',
    });
  }
  if (dueMemberCount > 0 && totalDueAmount > 0) {
    items.push({
      key: 'dues',
      title: `${dueMemberCount} জনের চাঁদা বকেয়া`,
      subtitle: `মোট বাকি ${formatMoney(totalDueAmount)}`,
      badge: 'দেখুন',
      to: '/finance/dues',
      iconTone: 'bg-rose-100 text-rose-700',
    });
  }
  if (nextUpcomingMeeting) {
    items.push({
      key: 'meeting',
      title: nextUpcomingMeeting.title,
      subtitle: formatMeetingDateTimeBnEn(nextUpcomingMeeting.dateTime),
      badge: 'সভা',
      to: `/meetings/${nextUpcomingMeeting.id}`,
      iconTone: 'bg-violet-100 text-violet-700',
    });
  }
  if (nextUpcomingEvent) {
    items.push({
      key: 'event',
      title: nextUpcomingEvent.name,
      subtitle: formatMeetingDateTimeBnEn(nextUpcomingEvent.dateTime),
      badge: 'অনুষ্ঠান',
      to: `/events/${nextUpcomingEvent.id}`,
      iconTone: 'bg-emerald-100 text-[#065F46]',
    });
  }

  return (
    <section className="glass-surface rounded-[22px] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Bell className="h-4 w-4" />
          </div>
          <h2 className="text-base font-bold text-[#10231C]">মনোযোগ দরকার</h2>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#065F46]">
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl bg-emerald-50/70 px-4 py-3 text-sm font-medium text-[#065F46]">
          সবকিছু হালনাগাদ আছে — কোনো জরুরি কাজ বাকি নেই।
        </p>
      ) : (
        <ul className="divide-y divide-[#10231C]/8">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                to={item.to}
                className="tap-scale flex min-h-[52px] items-center justify-between gap-3 py-2.5 hover:bg-white/60 rounded-xl px-1.5 transition-colors"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#10231C]">{item.title}</p>
                  <p className="truncate text-xs tabular-nums text-[#47635A]">{item.subtitle}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${item.iconTone}`}>
                    {item.badge}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#47635A]" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentActivityFeed() {
  const { entries } = useFinance();
  const { latestHomeNotice } = useNoticeMeeting();
  const { members } = useMembers();

  const activities: Array<{ id: string; title: string; subtitle: string; amount?: string; amountTone?: string; to: string }> = [];

  for (const e of entries.filter((x) => x.status === 'active').slice(0, 3)) {
    const isOut = e.type === MoneyEntryType.EXPENSE;
    const isTransfer = e.type === MoneyEntryType.TRANSFER;
    activities.push({
      id: `tx_${e.id}`,
      title: e.note || e.category || (e.type === MoneyEntryType.CHANDA ? 'মাসিক চাঁদা' : 'লেনদেন'),
      subtitle: formatDateBnEn(e.date),
      amount: `${isTransfer ? '' : isOut ? '-' : '+'}${formatMoney(e.amount)}`,
      amountTone: isTransfer ? 'text-slate-600' : isOut ? 'text-rose-700' : 'text-emerald-700',
      to: '/finance/entries',
    });
  }
  if (latestHomeNotice) {
    activities.push({
      id: `notice_${latestHomeNotice.id}`,
      title: latestHomeNotice.title,
      subtitle: 'নতুন নোটিশ',
      to: `/notices/${latestHomeNotice.id}`,
    });
  }
  const latestMember = members
    .filter((m) => m.status === MemberStatus.ACTIVE)
    .sort((a, b) => (b.joinedDate || '').localeCompare(a.joinedDate || ''))[0];
  if (latestMember) {
    activities.push({
      id: `mem_${latestMember.id}`,
      title: `সর্বশেষ সদস্য: ${latestMember.name}`,
      subtitle: `যোগদান: ${formatDateBnEn(latestMember.joinedDate)}`,
      to: `/members/${latestMember.id}`,
    });
  }

  return (
    <section className="glass-surface rounded-[22px] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
            <Clock className="h-4 w-4" />
          </div>
          <h2 className="text-base font-bold text-[#10231C]">সাম্প্রতিক কার্যক্রম</h2>
        </div>
        <Link to="/finance/entries" className="text-xs font-bold text-[#065F46] hover:underline">
          সব লেনদেন
        </Link>
      </div>

      {activities.length === 0 ? (
        <p className="text-sm text-[#47635A]">এখনো কোনো সাম্প্রতিক কার্যক্রম নেই।</p>
      ) : (
        <ul className="divide-y divide-[#10231C]/8">
          {activities.slice(0, 5).map((act) => (
            <li key={act.id}>
              <Link
                to={act.to}
                className="tap-scale flex min-h-[48px] items-center justify-between gap-3 py-2 px-1.5 rounded-xl hover:bg-white/60 transition-colors"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#10231C]">{act.title}</p>
                  <p className="truncate text-[11px] tabular-nums text-[#47635A]">{act.subtitle}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {act.amount && (
                    <span className={`text-sm font-bold tabular-nums ${act.amountTone || 'text-[#10231C]'}`}>
                      {act.amount}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 text-[#47635A]" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function PresidentDashboard({
  profile,
  clubProfile,
  clubLogoUrl,
  pendingCount,
}: PresidentDashboardProps) {
  const { members } = useMembers();
  const { totals, totalDueAmount, expenseRequests, entries } = useFinance();
  const { pendingApplicationsCount } = useCardApplication();
  const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);
  const committeeCount = activeMembers.filter((m) =>
    COMMITTEE_ROLES.includes(m.role),
  ).length;
  const pendingExpenseCount = expenseRequests.filter((r) => r.status === 'pending').length;
  const totalApprovals = pendingCount + pendingExpenseCount;
  const currentMonth = getCurrentMonth();
  const thisMonthChanda = entries
    .filter(
      (e) =>
        e.status === 'active' &&
        e.type === MoneyEntryType.CHANDA &&
        (e.chandaMonth === currentMonth || e.date.startsWith(currentMonth)),
    )
    .reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className="space-y-5">
      {/* Mobile Header + Compact Non-Duplicated Summary Cards */}
      <div className="space-y-4 lg:hidden">
        <SharedHeaderCard
          profile={profile}
          role={ClubRole.PRESIDENT}
          clubProfile={clubProfile}
          clubLogoUrl={clubLogoUrl}
        />

        <section className="grid grid-cols-2 gap-3" aria-label="সারাংশ">
          <Link
            to="/members"
            className="list-card tap-scale flex flex-col justify-between rounded-[22px] p-4 hover:bg-white"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                <Users className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <p className="mt-2.5 text-2xl font-bold tabular-nums text-[#10231C]">
              {activeMembers.length}
            </p>
            <p className="text-xs font-semibold text-[#47635A]">মোট সদস্য ({committeeCount} কমিটি)</p>
          </Link>

          <Link
            to="/finance"
            className="list-card tap-scale flex flex-col justify-between rounded-[22px] p-4 hover:bg-white"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
                <Wallet className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <p className="mt-2.5 break-all text-xl font-bold tabular-nums text-[#065F46]">
              {formatMoney(totals.totalBalance)}
            </p>
            <p className="text-xs font-semibold text-[#47635A]">মোট ব্যালেন্স</p>
          </Link>

          <Link
            to="/finance/chanda"
            className="list-card tap-scale flex flex-col justify-between rounded-[22px] p-4 hover:bg-white"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <p className="mt-2.5 break-all text-xl font-bold tabular-nums text-[#065F46]">
              {formatMoney(thisMonthChanda)}
            </p>
            <p className="text-xs font-semibold text-[#47635A]">এই মাসের চাঁদা</p>
          </Link>

          <Link
            to="/finance/dues"
            className="list-card tap-scale flex flex-col justify-between rounded-[22px] p-4 hover:bg-white"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Clock className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <p className="mt-2.5 break-all text-xl font-bold tabular-nums text-amber-700">
              {formatMoney(totalDueAmount)}
            </p>
            <p className="text-xs font-semibold text-[#47635A]">মোট বকেয়া</p>
          </Link>
        </section>
      </div>

      {/* Desktop 2:1 Hero Row (unique non-duplicated stats + chevrons) */}
      <section className="hidden lg:grid lg:grid-cols-3 lg:gap-5" aria-label="ড্যাশবোর্ড সারাংশ">
        <div className="col-span-2 flex flex-col justify-between rounded-[26px] bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#0D9488] p-7 text-white shadow-xl shadow-[#065F46]/18">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-emerald-100">
                স্বাগতম, {profile.name}
              </p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-emerald-200">
                ক্লাবের মোট তহবিল ব্যালেন্স
              </p>
              <p className="mt-1 text-5xl font-bold tracking-tight tabular-nums text-white">
                {formatMoney(totals.totalBalance)}
              </p>
            </div>
            <BrandMark logoUrl={clubLogoUrl} size="md" className="shrink-0 bg-white/95" />
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <Link to="/finance/entries" className="rounded-2xl bg-white/14 px-4 py-3 hover:bg-white/22 transition-colors">
              <p className="text-xs font-medium text-emerald-100">এই মাসের আয়</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-white">
                {formatMoney(totals.monthIncome)}
              </p>
            </Link>
            <Link to="/finance/entries" className="rounded-2xl bg-white/14 px-4 py-3 hover:bg-white/22 transition-colors">
              <p className="text-xs font-medium text-emerald-100">এই মাসের ব্যয়</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-white">
                {formatMoney(totals.monthExpense)}
              </p>
            </Link>
            <Link to="/finance/dues" className="rounded-2xl bg-white/14 px-4 py-3 hover:bg-white/22 transition-colors">
              <p className="text-xs font-medium text-emerald-100">মোট বকেয়া</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-white">
                {formatMoney(totalDueAmount)}
              </p>
            </Link>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4">
            <span className="text-sm font-medium text-emerald-100">
              {clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN} · কমিটি সদস্য {committeeCount} জন
            </span>
            <Link
              to="/finance"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/18 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/25"
            >
              <span>বিস্তারিত হিসাব</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <Link
            to="/members"
            className="list-card card-hover flex flex-col justify-between rounded-[22px] p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <Users className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <div className="mt-3">
              <p className="text-3xl font-bold tabular-nums text-[#10231C]">
                {activeMembers.length}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[#47635A]">মোট সদস্য</p>
            </div>
          </Link>

          <Link
            to="/finance/chanda"
            className="list-card card-hover flex flex-col justify-between rounded-[22px] p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
                <Wallet className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <div className="mt-3">
              <p className="break-all text-xl font-bold tabular-nums text-[#065F46]">
                {formatMoney(thisMonthChanda)}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[#47635A]">এই মাসের চাঁদা</p>
            </div>
          </Link>

          <Link
            to="/applications"
            className="list-card card-hover flex flex-col justify-between rounded-[22px] p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
                <UserPlus className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <div className="mt-3">
              <p className="text-3xl font-bold tabular-nums text-[#10231C]">
                {pendingApplicationsCount}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[#47635A]">সদস্য আবেদন</p>
            </div>
          </Link>

          <Link
            to="/approvals"
            className="list-card card-hover flex flex-col justify-between rounded-[22px] p-4"
          >
            <div className="flex items-center justify-between">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  totalApprovals > 0
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-[#065F46]'
                }`}
              >
                <ShieldCheck className="h-5 w-5" />
              </div>
              <ChevronRight className="h-4 w-4 text-[#47635A]" />
            </div>
            <div className="mt-3">
              <p
                className={`text-3xl font-bold tabular-nums ${
                  totalApprovals > 0 ? 'text-amber-700' : 'text-[#065F46]'
                }`}
              >
                {totalApprovals}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[#47635A]">মোট অনুমোদন</p>
            </div>
          </Link>
        </div>
      </section>

      {/* Compact Consolidated Approval Bar */}
      <section className="glass-surface flex flex-wrap items-center justify-between gap-2.5 rounded-[22px] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className={`h-5 w-5 shrink-0 ${totalApprovals > 0 ? 'text-amber-600' : 'text-[#065F46]'}`} />
          <span className="text-sm font-bold text-[#10231C]">অনুমোদন তালিকা</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/approvals"
            className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#065F46]/15 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-emerald-50"
          >
            <span>সদস্য প্রবেশ</span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 tabular-nums text-amber-800">
              {pendingCount}
            </span>
          </Link>
          <Link
            to="/finance/approvals"
            className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#065F46]/15 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-emerald-50"
          >
            <span>খরচ অনুমোদন</span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 tabular-nums text-amber-800">
              {pendingExpenseCount}
            </span>
          </Link>
        </div>
      </section>

      {/* Needs Attention + Recent Activity Feed */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <NeedsAttentionCard pendingMemberApprovals={pendingCount} />
        <RecentActivityFeed />
      </div>

      {/* Shortcuts Grid (auto-fills cleanly with no orphans) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 empty:hidden">
        <MyCardShortcutCard />
        <SportsDashboardCard />
        <OpenVotingShortcutCard />
        <PendingApplicationsShortcutCard />
        <UpcomingEventDashboardCard />
        <SocialShortcutCard />
      </div>

      <LatestNoticeAndMeetingCards />
      <RecentGalleryStrip />
      <DutySection role={ClubRole.PRESIDENT} />
    </div>
  );
}

export function GeneralSecretaryDashboard(props: DashboardProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SharedHeaderCard {...props} role={ClubRole.GENERAL_SECRETARY} />
        <MoneyDashboardCard profile={props.profile} isFinanceManager={false} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 empty:hidden">
        <MyCardShortcutCard />
        <OpenVotingShortcutCard />
        <PendingApplicationsShortcutCard />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LatestNoticeAndMeetingCards />
        </div>
        <RecentTransactionsCard />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 empty:hidden">
        <UpcomingEventDashboardCard />
        <SportsDashboardCard />
        <SocialShortcutCard />
      </div>
      <ExpenseApprovalDashboardCard mode="requester" />
      <RecentGalleryStrip />
      <DutySection role={ClubRole.GENERAL_SECRETARY} />
    </div>
  );
}

export function CashierDashboard(props: DashboardProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SharedHeaderCard {...props} role={ClubRole.CASHIER} />
        <MoneyDashboardCard profile={props.profile} isFinanceManager />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 empty:hidden">
        <MyCardShortcutCard />
        <OpenVotingShortcutCard />
        <ExpenseApprovalDashboardCard mode="cashier" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LatestNoticeAndMeetingCards />
        </div>
        <RecentTransactionsCard />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 empty:hidden">
        <UpcomingEventDashboardCard />
        <SportsDashboardCard />
        <SocialShortcutCard />
      </div>
      <RecentGalleryStrip />
      <DutySection role={ClubRole.CASHIER} />
    </div>
  );
}

export function SportsSecretaryDashboard(props: DashboardProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SharedHeaderCard {...props} role={ClubRole.SPORTS_SECRETARY} />
        <MoneyDashboardCard profile={props.profile} isFinanceManager={false} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 empty:hidden">
        <MyCardShortcutCard />
        <OpenVotingShortcutCard />
        <ExpenseApprovalDashboardCard mode="requester" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SportsDashboardCard />
        <UpcomingEventDashboardCard />
        <SocialShortcutCard />
      </div>
      <LatestNoticeAndMeetingCards />
      <RecentGalleryStrip />
      <DutySection role={ClubRole.SPORTS_SECRETARY} />
    </div>
  );
}

export function SocialWelfareSecretaryDashboard(props: DashboardProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SharedHeaderCard {...props} role={ClubRole.SOCIAL_WELFARE_SECRETARY} />
        <MoneyDashboardCard profile={props.profile} isFinanceManager={false} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 empty:hidden">
        <MyCardShortcutCard />
        <OpenVotingShortcutCard />
        <ExpenseApprovalDashboardCard mode="requester" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SocialShortcutCard />
        <UpcomingEventDashboardCard />
        <SportsDashboardCard />
      </div>
      <LatestNoticeAndMeetingCards />
      <RecentGalleryStrip />
      <DutySection role={ClubRole.SOCIAL_WELFARE_SECRETARY} />
    </div>
  );
}

export function MemberDashboard(props: DashboardProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SharedHeaderCard {...props} role={ClubRole.MEMBER} />
        <MoneyDashboardCard profile={props.profile} isFinanceManager={false} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 empty:hidden">
        <MyCardShortcutCard />
        <OpenVotingShortcutCard />
      </div>
      <LatestNoticeAndMeetingCards />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 empty:hidden">
        <UpcomingEventDashboardCard />
        <SportsDashboardCard />
        <SocialShortcutCard />
      </div>
      <RecentGalleryStrip />
      <DutySection role={ClubRole.MEMBER} />
    </div>
  );
}
