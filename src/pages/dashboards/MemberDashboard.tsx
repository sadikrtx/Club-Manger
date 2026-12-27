import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronRight,
  CreditCard,
  HandHelping,
  Megaphone,
  QrCode,
  Wallet,
  X,
} from 'lucide-react';
import { SetupChecklistCard, type SetupStepItem } from '../../components/DesignSystem';
import {
  DashboardCard,
  DashboardKpiTile,
  DashboardProfileHeader,
  QuickActionStrip,
  RoleNotificationsCard,
  TodayWorkCard,
  formatPctOrDash,
  type TodayActionItem,
} from '../../components/RoleDashboardWidgets';
import { useCardApplication } from '../../context/CardApplicationContext';
import { useEvents } from '../../context/EventsContext';
import { useFinance } from '../../context/FinanceContext';
import { useNoticeMeeting } from '../../context/NoticeMeetingContext';
import { usePlatform } from '../../context/PlatformContext';
import { useRoleDashboardData } from '../../hooks/useRoleDashboardData';
import { formatDateBnEn } from '../../lib/finance';
import { formatCompactMoneyBn, getLocalTodayIso, toBanglaDigits } from '../../lib/format';
import { ClubRole, type ClubProfile, type UserProfile } from '../../types/club';
import { RsvpChoice } from '../../types/noticeMeeting';

/**
 * STRICTLY personal Member dashboard.
 * NO committee controls, NO club-wide member private lists, NO expense approvals.
 * Executive Members get a subtle read-only link to pending committee decisions.
 */
export function MemberDashboard({
  profile,
  clubProfile,
  effectiveRole,
}: {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
  effectiveRole: ClubRole;
}) {
  const isExecutiveMember = effectiveRole === ClubRole.EXECUTIVE_MEMBER;
  const { activeClubId } = usePlatform();
  const { myMemberRecord } = useCardApplication();
  const { chandaLedgers, chandaSettings } = useFinance();
  const {
    activeNotices,
    unreadNoticeCount,
    nextUpcomingMeeting,
    pendingDecisions,
    getMyRsvp,
    submitRsvp,
  } = useNoticeMeeting();
  const { nextUpcomingEvent } = useEvents();

  const live = useRoleDashboardData({
    activeClubId,
    uid: profile.uid,
    isCommittee: false,
    myMemberRecord,
  });

  const [rsvpBusy, setRsvpBusy] = useState(false);

  // Strictly MY OWN dues ledger only — never touches other members' ledgers
  const myLedger = myMemberRecord ? chandaLedgers[myMemberRecord.id] : undefined;
  const myDueAmount = myLedger?.totalDue ?? 0;
  const myPaidThisYear = myLedger?.paidThisYear ?? 0;
  const myDuesPaidPct = useMemo(() => {
    if (!myLedger) return null;
    const total = myPaidThisYear + myDueAmount;
    if (total <= 0) return null;
    return Math.round((myPaidThisYear / total) * 100);
  }, [myLedger, myPaidThisYear, myDueAmount]);

  const myTaskPct = useMemo(() => {
    const total = live.myOpenTasks.length + live.myDoneTasks.length;
    if (total === 0) return null;
    return Math.round((live.myDoneTasks.length / total) * 100);
  }, [live.myOpenTasks.length, live.myDoneTasks.length]);

  const myRsvp = nextUpcomingMeeting ? getMyRsvp(nextUpcomingMeeting.id) : null;
  const handleRsvp = async (choice: RsvpChoice) => {
    if (!nextUpcomingMeeting || rsvpBusy) return;
    setRsvpBusy(true);
    try {
      await submitRsvp(nextUpcomingMeeting, choice);
    } catch {
      /* handled silently or via toast on meeting detail */
    } finally {
      setRsvpBusy(false);
    }
  };

  const todayIso = getLocalTodayIso();
  const workItems = useMemo<TodayActionItem[]>(() => {
    const list: TodayActionItem[] = [];
    if (myDueAmount > 0) {
      list.push({
        id: 'my-dues',
        title: `মাসিক চাঁদা বকেয়া: ${formatCompactMoneyBn(myDueAmount)}`,
        subtitle: clubProfile?.bkashNumber
          ? `bKash নম্বর: ${toBanglaDigits(clubProfile.bkashNumber)}`
          : 'পরিশোধের বিস্তারিত দেখুন',
        to: '/finance',
        icon: Wallet,
        tone: 'amber',
      });
    }
    if (nextUpcomingMeeting && !myRsvp) {
      list.push({
        id: 'meeting-rsvp',
        title: `সভায় উপস্থিতি নিশ্চিত করুন: ${nextUpcomingMeeting.title}`,
        subtitle: formatDateBnEn(nextUpcomingMeeting.date),
        to: `/meetings/${nextUpcomingMeeting.id}`,
        icon: CalendarClock,
        tone: 'emerald',
      });
    }
    for (const t of live.myOpenTasks.slice(0, 3)) {
      list.push({
        id: `task-${t.id}`,
        title: t.title,
        subtitle: t.dueDate ? `শেষ তারিখ: ${formatDateBnEn(t.dueDate)}` : 'আমার কাজ',
        to: '/tasks',
        icon: CheckSquare,
        tone: t.dueDate && t.dueDate < todayIso ? 'rose' : 'emerald',
      });
    }
    if (unreadNoticeCount > 0) {
      list.push({
        id: 'unread-notices',
        title: 'অপঠিত ক্লাব নোটিশ',
        subtitle: 'নতুন ঘোষণা পড়ে নিন',
        to: '/notices',
        icon: Megaphone,
        tone: 'emerald',
        count: unreadNoticeCount,
      });
    }
    return list;
  }, [myDueAmount, clubProfile?.bkashNumber, nextUpcomingMeeting, myRsvp, live.myOpenTasks, todayIso, unreadNoticeCount]);

  return (
    <div className="space-y-5">
      <DashboardProfileHeader
        profile={profile}
        clubProfile={clubProfile}
        myMemberRecord={myMemberRecord}
        ringPercent={live.myAttendancePercent ?? myDuesPaidPct}
        ringLabel="আমার উপস্থিতি"
        ringCaption={
          live.myAttendanceTotal > 0
            ? `${toBanglaDigits(live.myAttendancePresent)}/${toBanglaDigits(live.myAttendanceTotal)}টি সেশন`
            : 'এখনো হাজিরা শুরু হয়নি'
        }
        bars={[
          {
            key: 'attendance',
            label: 'উপস্থিতি',
            valueLabel: formatPctOrDash(live.myAttendancePercent),
            percent: live.myAttendancePercent,
          },
          {
            key: 'dues',
            label: 'চাঁদা পরিশোধ',
            valueLabel: formatPctOrDash(myDuesPaidPct),
            percent: myDuesPaidPct,
            color: '#0D9488',
          },
          {
            key: 'tasks',
            label: 'কাজ সম্পন্ন',
            valueLabel: formatPctOrDash(myTaskPct),
            percent: myTaskPct,
            color: '#065F46',
          },
        ]}
      />

      <QuickActionStrip
        actions={[
          { label: 'আমার ডিজিটাল কার্ড', to: '/card', icon: QrCode, primary: true },
          { label: 'আমার চাঁদা ও পেমেন্ট', to: '/finance', icon: Wallet },
          { label: 'স্বেচ্ছাসেবী সুযোগ', to: '/volunteers', icon: HandHelping },
          { label: 'আমার অর্জন', to: '/achievements', icon: Award },
        ]}
      />

      {(() => {
        const memberSteps: SetupStepItem[] = [
          {
            id: 'profile-complete',
            title: 'প্রোফাইল ও ফোন নম্বর সম্পূর্ণ করুন',
            hint: 'আপনার নাম, রক্তের গ্রুপ ও যোগাযোগের তথ্য আপডেট রাখুন',
            done: Boolean(profile?.name && (myMemberRecord?.mobile || profile?.phone)),
            to: '/profile',
          },
          {
            id: 'digital-card',
            title: 'ডিজিটাল সদস্য কার্ড দেখে নিন',
            hint: 'QR যাচাইযোগ্য সদস্য কার্ড সংরক্ষণ করুন',
            done: Boolean(myMemberRecord?.memberNumber),
            to: '/card',
          },
          {
            id: 'notices-read',
            title: 'ক্লাবের সাম্প্রতিক নোটিশ পড়ুন',
            hint: 'গুরুত্বপূর্ণ ঘোষণা ও সভার তথ্য জেনে নিন',
            done: unreadNoticeCount === 0,
            to: '/notices',
          },
          {
            id: 'dues-check',
            title: 'মাসিক চাঁদার অবস্থা যাচাই করুন',
            hint: 'আপনার পরিশোধিত ও বকেয়া চাঁদা দেখুন',
            done: Boolean(myMemberRecord && myDueAmount === 0),
            to: '/finance',
          },
        ];
        if (!memberSteps.some((s) => !s.done)) return null;
        return (
          <SetupChecklistCard
            steps={memberSteps}
            heading="সদস্য প্রস্তুতি চেকলিস্ট"
            subtitleExpanded="সহজ কয়েকটি ধাপ সম্পন্ন করে ক্লাবের সব সুবিধা ব্যবহার করুন"
            subtitleCollapsed="আপনার বাকি ধাপগুলো দেখতে ট্যাপ করুন"
          />
        );
      })()}

      {/* Personal KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardKpiTile
          label="আমার বকেয়া চাঁদা"
          value={myMemberRecord ? formatCompactMoneyBn(myDueAmount) : '—'}
          sublabel={
            myDueAmount > 0
              ? `${toBanglaDigits(myLedger?.dueMonths.length ?? 0)} মাস বাকি`
              : myMemberRecord
                ? 'কোনো বকেয়া নেই'
                : 'সদস্য কার্ড যুক্ত নয়'
          }
          to="/finance"
          tone={myDueAmount > 0 ? 'amber' : 'emerald'}
          icon={Wallet}
        />
        <DashboardKpiTile
          label="আমার উপস্থিতি"
          value={live.myAttendancePercent === null ? '—' : formatPctOrDash(live.myAttendancePercent)}
          sublabel={
            live.myAttendanceTotal > 0
              ? `${toBanglaDigits(live.myAttendancePresent)}টি উপস্থিত`
              : 'রেকর্ড নেই'
          }
          to="/attendance"
          icon={CalendarClock}
        />
        <DashboardKpiTile
          label="আমার কাজ"
          value={toBanglaDigits(live.myOpenTasks.length)}
          sublabel={`সম্পন্ন ${toBanglaDigits(live.myDoneTasks.length)}টি`}
          to="/tasks"
          icon={CheckSquare}
        />
        <DashboardKpiTile
          label="স্বেচ্ছাসেবী ও সম্মাননা"
          value={toBanglaDigits(live.myVolunteerSignupCount + live.myHonors.length)}
          sublabel={`${toBanglaDigits(live.myVolunteerSignupCount)}টি ডিউটি · ${toBanglaDigits(live.myHonors.length)}টি সম্মাননা`}
          to="/achievements"
          icon={Award}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {/* My QR Digital Card preview */}
          <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#0B3D2E] p-5 text-white shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-medium text-emerald-200">
                  {clubProfile?.nameBn || 'ক্লাব ডিজিটাল আইডি'}
                </p>
                <p className="mt-1 truncate text-lg font-bold">{profile.name}</p>
                <p className="mt-0.5 text-xs text-emerald-100/80 tabular-nums">
                  {myMemberRecord?.memberNumber
                    ? `সদস্য নং: ${toBanglaDigits(myMemberRecord.memberNumber)}`
                    : 'কার্ড সক্রিয় হলে এখানে সদস্য নম্বর দেখাবে'}
                  {myMemberRecord?.bloodGroup && myMemberRecord.bloodGroup !== 'unknown'
                    ? ` · রক্তের গ্রুপ: ${myMemberRecord.bloodGroup}`
                    : ''}
                </p>
                {chandaSettings && chandaSettings.amount > 0 && myDueAmount > 0 && (
                  <p className="mt-2 text-xs text-emerald-100/90 tabular-nums">
                    মাসিক চাঁদা: {formatCompactMoneyBn(chandaSettings.amount)}
                    {clubProfile?.bkashNumber ? ` · bKash: ${toBanglaDigits(clubProfile.bkashNumber)}` : ''}
                  </p>
                )}
              </div>
              <Link
                to="/card"
                className="tap-scale inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-xs font-bold text-[#065F46] shadow-sm hover:bg-emerald-50"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                QR কার্ড খুলুন
              </Link>
            </div>
          </section>

          {/* Next Meeting RSVP card */}
          {nextUpcomingMeeting && (
            <DashboardCard
              title="পরবর্তী সভা ও RSVP"
              actionLabel="বিস্তারিত"
              actionTo={`/meetings/${nextUpcomingMeeting.id}`}
            >
              <p className="text-sm font-bold text-[#10231C] dark:text-white">
                {nextUpcomingMeeting.title}
              </p>
              <p className="mt-1 text-xs text-[#47635A] dark:text-emerald-100/70">
                {formatDateBnEn(nextUpcomingMeeting.date)}
                {nextUpcomingMeeting.place ? ` · ${nextUpcomingMeeting.place}` : ''}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={rsvpBusy}
                  onClick={() => void handleRsvp(RsvpChoice.YES)}
                  className={`tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                    myRsvp === RsvpChoice.YES
                      ? 'bg-[#059669] text-white'
                      : 'border border-[#10231C]/12 bg-white text-[#10231C] hover:bg-[#ECFDF5]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  যাবো
                </button>
                <button
                  type="button"
                  disabled={rsvpBusy}
                  onClick={() => void handleRsvp(RsvpChoice.NO)}
                  className={`tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                    myRsvp === RsvpChoice.NO
                      ? 'bg-rose-600 text-white'
                      : 'border border-[#10231C]/12 bg-white text-[#10231C] hover:bg-rose-50'
                  }`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  যেতে পারছি না
                </button>
              </div>
            </DashboardCard>
          )}

          {/* Club Feed: latest notices & next event */}
          <DashboardCard title="ক্লাব ফিড ও সাম্প্রতিক নোটিশ" actionLabel="সব নোটিশ" actionTo="/notices">
            {nextUpcomingEvent && (
              <Link
                to={`/events/${nextUpcomingEvent.id}`}
                className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-[#ECFDF5] px-3.5 py-3 text-xs hover:bg-emerald-100/80 dark:bg-emerald-950/50"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#065F46] dark:text-emerald-200">
                    আসন্ন অনুষ্ঠান: {nextUpcomingEvent.name}
                  </p>
                  <p className="mt-0.5 text-[#47635A] dark:text-emerald-100/75">
                    {formatDateBnEn(nextUpcomingEvent.date)} · {nextUpcomingEvent.place || 'বিস্তারিত দেখুন'}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#065F46]" aria-hidden="true" />
              </Link>
            )}

            {activeNotices.length === 0 ? (
              <p className="text-xs text-[#47635A]">এখন কোনো সক্রিয় নোটিশ নেই।</p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {activeNotices.slice(0, 4).map((n) => (
                  <Link
                    key={n.id}
                    to={`/notices/${n.id}`}
                    className="flex min-h-[48px] items-center justify-between gap-3 py-2 hover:opacity-85"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#10231C] dark:text-white">
                        {n.title}
                      </p>
                      <p className="text-[11px] text-[#47635A]">
                        {n.authorName || 'কমিটি'}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </DashboardCard>

          {/* Read-only committee summary for Executive Member only */}
          {isExecutiveMember && (
            <DashboardCard title="কমিটি তথ্য (শুধুমাত্র দেখার জন্য)" actionLabel="বাকি সিদ্ধান্ত" actionTo="/notices/decisions">
              <p className="text-xs text-[#47635A] dark:text-emerald-100/75">
                কার্যনির্বাহী সদস্য হিসেবে আপনি কমিটির চলমান সিদ্ধান্ত ({toBanglaDigits(pendingDecisions.length)}টি) এবং ক্লাবের ক্যালেন্ডার দেখতে পারবেন।
              </p>
            </DashboardCard>
          )}
        </div>

        <div className="space-y-5 lg:col-span-5">
          <TodayWorkCard
            title="আজ আমার কাজ"
            items={workItems}
            emptyText="আপনার জন্য আজ কোনো বাকি কাজ বা বকেয়া নেই।"
            viewAllTo="/tasks"
          />

          <DashboardCard title="আমার অর্জন ও পারফরম্যান্স" actionLabel="লিডারবোর্ড" actionTo="/achievements">
            {live.myHonors.length === 0 ? (
              <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
                সক্রিয় উপস্থিতি, নিয়মিত চাঁদা ও স্বেচ্ছাসেবী অংশগ্রহণে মাসের সেরা সম্মাননা অর্জন করুন।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
                {live.myHonors.slice(0, 4).map((h) => (
                  <div key={h.id} className="flex items-center gap-3 py-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                        {h.category === 'best_member'
                          ? 'মাসের সেরা সদস্য'
                          : h.category === 'best_player'
                            ? 'মাসের সেরা খেলোয়াড়'
                            : 'মাসের সেরা অবদানকারী'}
                      </p>
                      <p className="truncate text-[11px] text-[#47635A]">{h.reason || h.month}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DashboardCard>

          <RoleNotificationsCard
            notifications={live.notifications}
            uid={profile.uid}
            extraNoticeTitle="অপঠিত নোটিশ"
            extraNoticeTo="/notices"
            extraNoticeCount={unreadNoticeCount}
          />
        </div>
      </div>
    </div>
  );
}
