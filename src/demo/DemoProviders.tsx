import {
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import { AuthContext, type AuthContextValue } from '../context/AuthContext';
import { RoleViewContext, type RoleViewContextValue } from '../context/RoleViewContext';
import { SettingsContext, type NotificationPrefs, type SettingsContextValue } from '../context/SettingsContext';
import { PlatformContext, type PlatformContextValue } from '../context/PlatformContext';
import { PresenceContext, type PresenceContextValue } from '../context/PresenceContext';
import { MembersContext, type MemberFilter, type MembersContextValue } from '../context/MembersContext';
import { FinanceContext, type EntryFilterType, type FinanceContextValue } from '../context/FinanceContext';
import { NoticeMeetingContext, type NoticeFilter, type NoticeMeetingContextValue, type NoticesSegment } from '../context/NoticeMeetingContext';
import { EventsContext, type EventsContextValue } from '../context/EventsContext';
import { ChatContext, type ChatContextValue } from '../context/ChatContext';
import { SportsContext, type SportsContextValue } from '../context/SportsContext';
import { TournamentContext, type TournamentContextValue } from '../context/TournamentContext';
import { InventoryContext, type InventoryContextValue } from '../context/InventoryContext';
import { SocialContext, type SocialContextValue } from '../context/SocialContext';
import { CardApplicationContext, type CardApplicationContextValue } from '../context/CardApplicationContext';
import { ElectionContext, type ElectionContextValue } from '../context/ElectionContext';
import { GalleryContext, type GalleryContextValue } from '../context/GalleryContext';
import { SmsContext, type SmsContextValue } from '../context/SmsContext';
import { DEMO_CLUB_ID, useDemoMode } from '../context/DemoModeContext';
import { buildDemoRichDataset } from './demoRichData';
import { DemoRichDataContext } from './demoRichDataContext';
import {
  buildMemberChandaLedger,
  calculateFinanceTotals,
  getCurrentMonth,
  type MemberChandaLedger,
} from '../lib/finance';
import { formatLastActiveBn } from '../lib/presence';
import {
  getDashboardArchetype,
  isCommitteeRole,
  isFinanceManagerRole,
  isManagerRole,
  isPresidentOnly,
  isSocialEditorRole,
  isSportsEditorRole,
} from '../lib/rolePermissions';
import {
  AccountStatus,
  ClubRole,
  type UserProfile,
} from '../types/club';
import {
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
  type ReportPeriodPreset,
} from '../types/finance';
import {
  AttendanceStatus,
  AudienceScope,
  DecisionStatus,
  MeetingStatus,
  NoticeStatus,
} from '../types/noticeMeeting';
import {
  EventStatus,
  type EventsSegment,
} from '../types/event';
import { ChatRoomId } from '../types/chat';
import {
  DEFAULT_INVENTORY_CATEGORIES,
  getInventorySummary,
  isIssueOverdue,
  isItemLowStock,
} from '../types/inventory';
import { DEFAULT_SPORTS, MatchOutcome } from '../types/sports';
import {
  AidCaseStatus,
  BloodNeedStatus,
  buildYearlySocialSummaryCopyText,
  getDonorEligibility,
} from '../types/social';
import {
  ElectionStatus,
  PollStatus,
} from '../types/election';
import { TournamentStatus } from '../types/tournament';
import {
  AlbumLinkedType,
  AlbumVisibility,
  GalleryPhotoStatus,
  type DisplayGalleryPhoto,
} from '../types/gallery';
import {
  ApplicationStatus,
  DEFAULT_APPLICATION_INTRO,
  getUpcomingBirthdays,
} from '../types/cardApplication';
import { SmsRecipientGroup, SmsTemplateKey } from '../types/sms';
import { DEFAULT_PLANS, type ClubRecord } from '../types/platform';

const DEMO_READ_ONLY_ERR = () => new Error('ডেমোতে পরিবর্তন করা যায় না — নিজের ক্লাব খুলুন');

export function DemoProviders({ children }: { children: ReactNode }) {
  const { demoRole, setDemoRole, demoClubName, demoResetAt, platformSettings, triggerReadOnly, exitDemo } =
    useDemoMode();

  const dataset = useMemo(
    () => buildDemoRichDataset(demoClubName),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [demoClubName, demoResetAt],
  );

  // Local interactive UI state (search / filters / tabs work freely!)
  const [memberSearch, setMemberSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [memberViewMode, setMemberViewMode] = useState<'list' | 'committee'>('list');

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonth());
  const [entryFilter, setEntryFilter] = useState<EntryFilterType>('all');
  const [entrySearch, setEntrySearch] = useState('');
  const [chandaMonth, setChandaMonth] = useState<string>(() => getCurrentMonth());
  const [chandaSearch, setChandaSearch] = useState('');
  const [reportPreset, setReportPreset] = useState<ReportPeriodPreset>('this_month');
  const [reportCustomFrom, setReportCustomFrom] = useState(`${getCurrentMonth()}-01`);
  const [reportCustomTo, setReportCustomTo] = useState(`${getCurrentMonth()}-28`);

  const [noticeSegment, setNoticeSegment] = useState<NoticesSegment>('notices');
  const [noticeSearch, setNoticeSearch] = useState('');
  const [noticeFilter, setNoticeFilter] = useState<NoticeFilter>('all');
  const [showArchive, setShowArchive] = useState(false);

  const [eventSegment, setEventSegment] = useState<EventsSegment>('upcoming');
  const [eventSearch, setEventSearch] = useState('');

  const [chatDrafts, setChatDrafts] = useState<Record<ChatRoomId, string>>({
    [ChatRoomId.GENERAL]: '',
    [ChatRoomId.COMMITTEE]: '',
  });
  const [smsComposeDraft, setSmsComposeDraft] = useState({
    group: SmsRecipientGroup.ALL_MEMBERS,
    templateKey: SmsTemplateKey.BLANK,
    message: '',
    selectedMemberIds: [] as string[],
    externalInput: '',
    bloodGroup: '',
    contextLabel: '',
    linkedRetryOfBatchId: '',
  });

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>({
    notices: true,
    meetings: true,
    dues: true,
    events: true,
    blood: true,
    approvals: true,
    pushEnabled: false,
  });

  // Pick demo person matching selected role
  const currentMember = useMemo(() => {
    return (
      dataset.members.find((m) => m.role === demoRole) ||
      dataset.members[dataset.members.length - 1]
    );
  }, [dataset.members, demoRole]);

  const currentUid = `uid-${currentMember.id}`;
  const isPresident = isPresidentOnly(demoRole);
  const isManager = isManagerRole(demoRole);
  const isCommittee = isCommitteeRole(demoRole);
  const isCashier = demoRole === ClubRole.CASHIER;
  const canManageFinance = isFinanceManagerRole(demoRole);
  const canEditSports = isSportsEditorRole(demoRole);
  const canEditSocial = isSocialEditorRole(demoRole);

  const rejectReadOnly = useCallback(async () => {
    triggerReadOnly();
    throw DEMO_READ_ONLY_ERR();
  }, [triggerReadOnly]);

  const noopReadOnly = useCallback(async () => {
    triggerReadOnly();
  }, [triggerReadOnly]);

  // 1. AuthContext
  const authValue = useMemo<AuthContextValue>(() => {
    const profile: UserProfile = {
      uid: currentUid,
      name: currentMember.name,
      email: currentMember.email,
      phone: currentMember.mobile,
      bloodGroup: currentMember.bloodGroup === 'unknown' ? '' : currentMember.bloodGroup,
      address: currentMember.address,
      dateOfBirth: currentMember.dateOfBirth,
      role: demoRole,
      status: AccountStatus.APPROVED,
      hasPhoto: false,
      createdAt: currentMember.createdAt,
      updatedAt: currentMember.updatedAt,
    };
    const fakeUser = {
      uid: currentUid,
      email: currentMember.email,
      displayName: currentMember.name,
      emailVerified: true,
      providerData: [{ providerId: 'password', email: currentMember.email }],
      reload: async () => {},
      getIdToken: async () => 'demo-token',
    } as unknown as User;

    const pendingUsersCount = dataset.allUsers.filter((u) => u.status === AccountStatus.PENDING).length;

    return {
      firebaseUser: fakeUser,
      profile,
      avatarUrl: null,
      clubProfile: dataset.clubProfile,
      clubLogoUrl: dataset.clubLogoUrl,
      bootstrapState: { initialized: true, presidentCount: 1 },
      pendingCount: isPresident ? pendingUsersCount : 0,
      allUsers: dataset.allUsers,
      preApprovedList: dataset.preApprovedList,
      pendingTransfer: null,
      transferLogs: [],
      authReady: true,
      needsFirstSetup: false,
      setupDraft: { name: '', phone: '' },
      loginProviders: {
        hasPassword: true,
        hasGoogle: false,
        googleEmail: '',
        hasFacebook: false,
        facebookEmail: '',
        emailVerified: true,
        lastSignInTime: new Date().toISOString(),
      },
      pendingGoogleLink: null,
      loginGate: 'member',
      gateNotice: null,
      clearGateNotice: () => {},
      setGateNotice: () => {},
      setLoginGate: () => {},
      loginWithEmail: rejectReadOnly,
      loginWithGoogle: rejectReadOnly,
      loginWithFacebook: rejectReadOnly,
      completePendingGoogleLink: rejectReadOnly,
      completePendingGoogleLinkWithProvider: rejectReadOnly,
      clearPendingGoogleLink: () => {},
      signupWithEmail: rejectReadOnly,
      signupAdminWithEmail: rejectReadOnly,
      completeFirstSetup: rejectReadOnly,
      resetPassword: rejectReadOnly,
      changePassword: rejectReadOnly,
      setAccountPassword: rejectReadOnly,
      linkGoogleAccount: rejectReadOnly,
      relinkGoogleToCurrentEmail: rejectReadOnly,
      sendVerificationEmail: rejectReadOnly,
      reloadAuthUser: async () => {},
      requestEmailTransfer: rejectReadOnly,
      cancelEmailTransfer: rejectReadOnly,
      logout: async () => {
        exitDemo('/');
      },
      refreshUserBootstrap: async () => {},
    };
  }, [currentUid, currentMember, demoRole, dataset, isPresident, rejectReadOnly, exitDemo]);

  // 2. RoleViewContext
  const roleViewValue = useMemo<RoleViewContextValue>(
    () => ({
      actualRole: demoRole,
      effectiveRole: demoRole,
      archetype: getDashboardArchetype(demoRole),
      availableRoles: [
        ClubRole.PRESIDENT,
        ClubRole.GENERAL_SECRETARY,
        ClubRole.CASHIER,
        ClubRole.SPORTS_SECRETARY,
        ClubRole.SOCIAL_WELFARE_SECRETARY,
        ClubRole.MEMBER,
      ],
      isViewingAsAlternate: false,
      setRoleView: setDemoRole,
      resetRoleView: () => setDemoRole(ClubRole.PRESIDENT),
    }),
    [demoRole, setDemoRole],
  );

  // 3. SettingsContext
  const settingsValue = useMemo<SettingsContextValue>(
    () => ({
      language,
      theme,
      notifPrefs,
      setLanguage,
      setTheme: (next) => {
        setTheme(next);
        document.documentElement.classList.toggle('dark', next === 'dark');
      },
      toggleTheme: () => {
        setTheme((prev) => {
          const next = prev === 'dark' ? 'light' : 'dark';
          document.documentElement.classList.toggle('dark', next === 'dark');
          return next;
        });
      },
      updateNotifPrefs: (patch) => {
        setNotifPrefs((prev) => ({ ...prev, ...patch }));
        triggerReadOnly();
      },
      t: (bn, en) => (language === 'en' ? en : bn),
      requestBrowserPushPermission: async () => {
        triggerReadOnly();
        return { ok: false, message: 'ডেমোতে বিজ্ঞপ্তি সেটিংস পরিবর্তন করা যায় না।' };
      },
      pushSupport: 'default',
    }),
    [language, theme, notifPrefs, triggerReadOnly],
  );

  // 4. PlatformContext
  const platformValue = useMemo<PlatformContextValue>(() => {
    const demoClub: ClubRecord = {
      id: DEMO_CLUB_ID,
      slug: 'demo',
      nameBn: dataset.clubProfile.nameBn,
      nameEn: dataset.clubProfile.nameEn,
      district: 'ঢাকা',
      clubType: 'mixed',
      mobile: '01711000001',
      presidentUid: 'uid-demo-m1',
      presidentName: dataset.members[0].name,
      presidentEmail: dataset.members[0].email,
      presidentMobile: dataset.members[0].mobile,
      isOwnerClub: false,
      lifetimeFree: true,
      planId: 'vip',
      planName: 'VIP',
      memberLimit: 1000,
      features: DEFAULT_PLANS[2].features,
      subscriptionStatus: 'lifetime_free',
      suspended: false,
      suspendReason: '',
      privateNote: '',
      memberCount: dataset.members.length,
      hasLogo: true,
      chandaAmount: 200,
      approvalThreshold: 5000,
      clubCode: 'DEMO-01',
    };
    return {
      platformSettings,
      platformLogoUrl: null,
      platformHeroBannerUrl: null,
      platformOgImageUrl: null,
      platformFaviconUrl: null,
      plans: DEFAULT_PLANS,
      plansReady: true,
      refetchPlans: async () => {},
      memberships: [],
      pendingMemberships: [],
      membershipsLoaded: true,
      membershipsError: false,
      retryMemberships: () => {},
      activeClubId: DEMO_CLUB_ID,
      activeClub: demoClub,
      activeClubLoading: false,
      activeMembership: null,
      isOwnerClubActive: true,
      activeClubStatus: 'active',
      activeDaysRemaining: 365,
      isSuperAdmin: false,
      adminRole: 'support' as const,
      superAdminUnverifiedEmail: false,
      superAdminRecord: null,
      superAdminBootstrap: null,
      superAdminInitialized: true,
      superAdminReady: true,
      platformReady: true,
      visibleBroadcasts: [],
      dismissBroadcast: async () => {},
      switchClub: () => triggerReadOnly(),
      createClub: rejectReadOnly,
      leaveClub: noopReadOnly,
      completeSuperAdminFirstSetup: rejectReadOnly,
      ensureDefaultPlansSeeded: async () => {},
      ensureOwnerClubMigrated: async () => {},
    };
  }, [platformSettings, dataset, triggerReadOnly, rejectReadOnly, noopReadOnly]);

  // 5. PresenceContext
  const presenceValue = useMemo<PresenceContextValue>(() => {
    const nowMs = Date.now();
    const onlineCount = Object.values(dataset.memberOnlineMap).filter((v) => v.online).length;
    return {
      showOnlineStatus: true,
      setShowOnlineStatus: noopReadOnly,
      setMyMemberId: () => {},
      getMemberPresence: ({ uid, memberId }) => {
        const key = memberId || (uid ? uid.replace(/^uid-/, '') : '');
        const entry = key ? dataset.memberOnlineMap[key] : undefined;
        if (!entry) {
          return { online: false, hidden: false, lastActiveMs: null, lastActiveLabel: '' };
        }
        return {
          online: entry.online,
          hidden: false,
          lastActiveMs: entry.lastActiveMs,
          lastActiveLabel: entry.online
            ? 'এখন অনলাইন'
            : formatLastActiveBn(entry.lastActiveMs, nowMs),
        };
      },
      onlineCount,
      nowMs,
    };
  }, [dataset.memberOnlineMap, noopReadOnly]);

  // 6. MembersContext
  const membersValue = useMemo<MembersContextValue>(
    () => ({
      members: dataset.members,
      photoMap: {},
      noteMap: {},
      loading: false,
      canManage: isManager,
      searchQuery: memberSearch,
      filter: memberFilter,
      viewMode: memberViewMode,
      setSearchQuery: setMemberSearch,
      setFilter: setMemberFilter,
      setViewMode: setMemberViewMode,
      createMember: rejectReadOnly,
      updateMember: noopReadOnly,
      updateMemberSocialLinks: noopReadOnly,
      setMemberStatus: noopReadOnly,
      findDuplicateByMobile: () => undefined,
      findDuplicateByEmail: () => undefined,
      presidentMemberMissing: false,
      repairPresidentMember: noopReadOnly,
    }),
    [dataset.members, isManager, memberSearch, memberFilter, memberViewMode, rejectReadOnly, noopReadOnly],
  );

  // 7. FinanceContext
  const financeValue = useMemo<FinanceContextValue>(() => {
    const totals = calculateFinanceTotals(dataset.funds, dataset.entries, selectedMonth);
    const chandaLedgers: Record<string, MemberChandaLedger> = {};
    let totalDueAmount = 0;
    let dueMemberCount = 0;
    for (const m of dataset.members) {
      const ledger = buildMemberChandaLedger(
        m,
        dataset.entries,
        dataset.chandaWaivers,
        dataset.chandaSettings,
        chandaMonth,
      );
      chandaLedgers[m.id] = ledger;
      if (ledger.totalDue > 0) {
        totalDueAmount += ledger.totalDue;
        dueMemberCount += 1;
      }
    }
    const visibleRequests = canManageFinance
      ? dataset.expenseRequests
      : isCommittee
        ? dataset.expenseRequests.filter((r) => r.requestedBy === currentUid)
        : [];
    const pendingRequestCount = dataset.expenseRequests.filter(
      (r) => r.status === ExpenseRequestStatus.PENDING,
    ).length;
    const approvedUnpaidCount = dataset.expenseRequests.filter(
      (r) => r.status === ExpenseRequestStatus.APPROVED,
    ).length;
    const myPendingRequestCount = dataset.expenseRequests.filter(
      (r) => r.requestedBy === currentUid && r.status === ExpenseRequestStatus.PENDING,
    ).length;
    const myRejectedRequestCount = dataset.expenseRequests.filter(
      (r) => r.requestedBy === currentUid && r.status === ExpenseRequestStatus.REJECTED,
    ).length;

    return {
      funds: dataset.funds,
      entries: dataset.entries,
      audits: isCommittee ? dataset.audits : [],
      receiptMap: {},
      customCategories: [],
      incomeCategories: dataset.incomeCategories,
      expenseCategories: dataset.expenseCategories,
      chandaSettings: dataset.chandaSettings,
      chandaWaivers: dataset.chandaWaivers,
      totals,
      chandaLedgers,
      totalDueAmount,
      dueMemberCount,
      approvalThreshold: dataset.approvalSettings.threshold,
      approvalSettings: dataset.approvalSettings,
      expenseRequests: visibleRequests,
      pendingRequestCount,
      approvedUnpaidCount,
      myPendingRequestCount,
      myRejectedRequestCount,
      loading: false,
      canManageFinance,
      isPresident,
      isCashier,
      isCommittee,
      canRequestExpense: isCommittee,
      selectedMonth,
      entryFilter,
      entrySearch,
      chandaMonth,
      chandaSearch,
      reportPreset,
      reportCustomFrom,
      reportCustomTo,
      setSelectedMonth,
      setEntryFilter,
      setEntrySearch,
      setChandaMonth,
      setChandaSearch,
      setReportPreset,
      setReportCustomFrom,
      setReportCustomTo,
      addFund: noopReadOnly,
      renameFund: noopReadOnly,
      setOpeningBalance: noopReadOnly,
      addCategory: noopReadOnly,
      saveChandaSettings: noopReadOnly,
      saveApprovalThreshold: noopReadOnly,
      createEntry: rejectReadOnly,
      updateEntry: noopReadOnly,
      voidEntry: noopReadOnly,
      waiveChandaDue: noopReadOnly,
      createExpenseRequest: rejectReadOnly,
      approveExpenseRequest: noopReadOnly,
      rejectExpenseRequest: noopReadOnly,
      payExpenseRequest: rejectReadOnly,
      fetchRequestProof: async () => null,
      getFundName: (id) => dataset.funds.find((f) => f.id === id)?.name || 'মূল তহবিল',
    };
  }, [
    dataset,
    currentUid,
    selectedMonth,
    chandaMonth,
    entryFilter,
    entrySearch,
    chandaSearch,
    reportPreset,
    reportCustomFrom,
    reportCustomTo,
    canManageFinance,
    isPresident,
    isCashier,
    isCommittee,
    noopReadOnly,
    rejectReadOnly,
  ]);

  // 8. NoticeMeetingContext
  const noticeMeetingValue = useMemo<NoticeMeetingContextValue>(() => {
    const visibleNotices = dataset.notices.filter(
      (n) => isCommittee || n.audience === AudienceScope.ALL,
    );
    const activeNotices = visibleNotices.filter((n) => n.status === NoticeStatus.ACTIVE);
    const archivedNotices = visibleNotices.filter((n) => n.status === NoticeStatus.ARCHIVED);

    const readNoticeIds = new Set<string>();
    for (const [noticeId, list] of Object.entries(dataset.readsByNotice)) {
      if (list.some((r) => r.uid === currentUid)) {
        readNoticeIds.add(noticeId);
      }
    }

    const unreadNoticeCount = activeNotices.filter((n) => !readNoticeIds.has(n.id)).length;
    const visibleMeetings = dataset.meetings.filter(
      (m) => isCommittee || m.audience === AudienceScope.ALL,
    );
    const pendingDecisions = dataset.decisions.filter(
      (d) =>
        d.status === DecisionStatus.PENDING &&
        (isCommittee || d.audience === AudienceScope.ALL),
    );

    return {
      notices: visibleNotices,
      activeNotices,
      archivedNotices,
      photoMap: {},
      readsByNotice: dataset.readsByNotice,
      readNoticeIds,
      meetings: visibleMeetings,
      rsvpsByMeeting: dataset.rsvpsByMeeting,
      attendanceByMeeting: dataset.attendanceByMeeting,
      decisions: dataset.decisions,
      pendingDecisions,
      unreadNoticeCount,
      latestHomeNotice: activeNotices[0] || null,
      nextUpcomingMeeting: visibleMeetings.find((m) => m.status === MeetingStatus.ACTIVE) || null,
      loading: false,
      canManage: isManager,
      isPresident,
      isCommittee,
      segment: noticeSegment,
      searchQuery: noticeSearch,
      noticeFilter,
      showArchive,
      setSegment: setNoticeSegment,
      setSearchQuery: setNoticeSearch,
      setNoticeFilter,
      setShowArchive,
      createNotice: rejectReadOnly,
      updateNotice: noopReadOnly,
      archiveNotice: noopReadOnly,
      markNoticeRead: noopReadOnly,
      isNoticeReadByMe: (id) => readNoticeIds.has(id),
      createMeeting: rejectReadOnly,
      updateMeeting: noopReadOnly,
      saveMeetingMinutes: noopReadOnly,
      cancelMeeting: noopReadOnly,
      submitRsvp: noopReadOnly,
      getMyRsvp: (meetingId) => {
        const list = dataset.rsvpsByMeeting[meetingId] || [];
        return list.find((r) => r.uid === currentUid)?.response || null;
      },
      setAttendanceStatus: noopReadOnly,
      markAllPresent: noopReadOnly,
      getMemberAttendanceStats: (memberId) => {
        let presentCount = 0;
        let absentCount = 0;
        let totalMeetings = 0;
        for (const recMap of Object.values(dataset.attendanceByMeeting)) {
          const rec = recMap[memberId];
          if (rec) {
            totalMeetings += 1;
            if (rec.status === AttendanceStatus.PRESENT) presentCount += 1;
            else absentCount += 1;
          }
        }
        return { presentCount, absentCount, totalMeetings };
      },
      createDecision: noopReadOnly,
      markDecisionDone: noopReadOnly,
      reopenDecision: noopReadOnly,
      canCompleteDecision: () => isManager,
    };
  }, [dataset, currentUid, isCommittee, isManager, isPresident, noticeSegment, noticeSearch, noticeFilter, showArchive, rejectReadOnly, noopReadOnly]);

  // 9. EventsContext
  const eventsValue = useMemo<EventsContextValue>(() => {
    const nextUpcomingEvent =
      dataset.events.find(
        (e) => e.status === EventStatus.UPCOMING || e.status === EventStatus.ONGOING,
      ) || null;

    return {
      events: dataset.events,
      coversMap: dataset.eventCoversMap,
      volunteersByEvent: dataset.volunteersByEvent,
      attendanceByEvent: dataset.attendanceByEvent,
      photosByEvent: dataset.eventPhotosByEvent,
      loading: false,
      error: null,
      canManageEvents: isManager || demoRole === ClubRole.SOCIAL_WELFARE_SECRETARY || demoRole === ClubRole.SPORTS_SECRETARY,
      isInChargeOfEvent: (ev) => Boolean(ev && ev.inChargeMemberId === currentMember.id),
      canManageEventPeople: () => isManager,
      nextUpcomingEvent,
      getEventById: (id) => dataset.events.find((e) => e.id === id),
      getEventFinance: (ev) => {
        const tagged = dataset.entries.filter(
          (e) => e.eventId === ev.id && e.status === MoneyEntryStatus.ACTIVE,
        );
        const income = tagged
          .filter(
            (e) =>
              e.type === MoneyEntryType.INCOME || e.type === MoneyEntryType.DONATION,
          )
          .reduce((s, e) => s + e.amount, 0);
        const expense = tagged
          .filter((e) => e.type === MoneyEntryType.EXPENSE)
          .reduce((s, e) => s + e.amount, 0);
        const pendingReqs = dataset.expenseRequests.filter(
          (r) =>
            r.eventId === ev.id &&
            (r.status === ExpenseRequestStatus.PENDING ||
              r.status === ExpenseRequestStatus.APPROVED),
        );
        const pendingRequestsAmount = pendingReqs.reduce((s, r) => s + r.amount, 0);
        const usedPct = ev.budget > 0 ? Math.min(100, Math.round((expense / ev.budget) * 100)) : 0;
        return {
          eventId: ev.id,
          income,
          expense,
          net: income - expense,
          pendingRequestsAmount,
          pendingRequestsCount: pendingReqs.length,
          entriesCount: tagged.length,
          usedPct,
        };
      },
      getMyVolunteerRecord: (eventId) =>
        (dataset.volunteersByEvent[eventId] || []).find((v) => v.uid === currentUid),
      segment: eventSegment,
      setSegment: setEventSegment,
      searchQuery: eventSearch,
      setSearchQuery: setEventSearch,
      createEvent: rejectReadOnly,
      updateEvent: noopReadOnly,
      updateEventStatus: noopReadOnly,
      cancelEvent: noopReadOnly,
      signupVolunteer: noopReadOnly,
      withdrawVolunteer: noopReadOnly,
      confirmVolunteer: noopReadOnly,
      removeVolunteer: noopReadOnly,
      setEventAttendance: noopReadOnly,
      updateEventGuestCount: noopReadOnly,
      uploadEventPhoto: noopReadOnly,
      deleteEventPhoto: noopReadOnly,
    };
  }, [dataset, isManager, demoRole, currentMember.id, currentUid, eventSegment, eventSearch, rejectReadOnly, noopReadOnly]);

  // 10. ChatContext
  const chatValue = useMemo<ChatContextValue>(() => {
    const accessibleRooms = isCommittee
      ? [ChatRoomId.GENERAL, ChatRoomId.COMMITTEE]
      : [ChatRoomId.GENERAL];
    const unreadCounts: Record<ChatRoomId, number> = {
      [ChatRoomId.GENERAL]: 3,
      [ChatRoomId.COMMITTEE]: isCommittee ? 2 : 0,
    };
    return {
      isCommittee,
      isManager,
      accessibleRooms,
      roomMeta: dataset.roomMeta,
      readStates: dataset.readStates,
      recentMessagesByRoom: {
        [ChatRoomId.GENERAL]: dataset.chatMessagesByRoom[ChatRoomId.GENERAL] || [],
        [ChatRoomId.COMMITTEE]: isCommittee
          ? dataset.chatMessagesByRoom[ChatRoomId.COMMITTEE] || []
          : [],
      },
      recentOldestDocByRoom: {},
      recentLoadedByRoom: {
        [ChatRoomId.GENERAL]: true,
        [ChatRoomId.COMMITTEE]: isCommittee,
      },
      unreadCounts,
      totalUnreadBadge: unreadCounts[ChatRoomId.GENERAL] + unreadCounts[ChatRoomId.COMMITTEE],
      moderationLogs: [],
      pendingByRoom: { [ChatRoomId.GENERAL]: [], [ChatRoomId.COMMITTEE]: [] },
      drafts: chatDrafts,
      setDraft: (roomId, text) => setChatDrafts((prev) => ({ ...prev, [roomId]: text })),
      markRoomRead: async () => {},
      toggleRoomMute: async () => {
        triggerReadOnly();
        return false;
      },
      sendMessage: async () => {
        triggerReadOnly();
        return false;
      },
      sendPollMessage: rejectReadOnly,
      dismissPending: () => {},
      editMessage: noopReadOnly,
      deleteMessage: noopReadOnly,
      pinMessage: rejectReadOnly,
      unpinMessage: rejectReadOnly,
      loadChatPhoto: async (msgId) => dataset.chatPhotoMap[msgId] || null,
      getCachedPhoto: (msgId) => dataset.chatPhotoMap[msgId],
      resolveSenderPhoto: () => undefined,
      checkReplyDeleted: async () => false,
      getCachedDeletedStatus: () => false,
    };
  }, [isCommittee, isManager, dataset.roomMeta, dataset.readStates, dataset.chatMessagesByRoom, dataset.chatPhotoMap, chatDrafts, triggerReadOnly, noopReadOnly, rejectReadOnly]);

  // 11. SportsContext
  const sportsValue = useMemo<SportsContextValue>(
    () => ({
      players: dataset.players,
      activePlayers: dataset.players.filter((p) => !p.removed),
      teams: dataset.teams,
      activeTeams: dataset.teams.filter((t) => !t.archived),
      matches: dataset.matches,
      nextUpcomingMatch: dataset.matches.find((m) => m.status === 'upcoming') || null,
      loading: false,
      canEditSports,
      canAdminSports: isPresident,
      allSportNames: [...DEFAULT_SPORTS],
      getPlayerById: (id) => dataset.players.find((p) => p.id === id),
      getTeamById: (id) => dataset.teams.find((t) => t.id === id),
      getMatchById: (id) => dataset.matches.find((m) => m.id === id),
      findJerseyConflict: () => undefined,
      savePlayer: rejectReadOnly,
      removePlayerFromSport: noopReadOnly,
      restorePlayer: noopReadOnly,
      assignPlayerTeam: noopReadOnly,
      saveTeam: rejectReadOnly,
      archiveTeam: noopReadOnly,
      saveMatch: rejectReadOnly,
      updateMatchStatus: noopReadOnly,
      saveMatchSquad: noopReadOnly,
      saveMatchResult: noopReadOnly,
      loadMatchPhoto: async (matchId) =>
        matchId === 'ma-4' || matchId === 'ma-7'
          ? dataset.eventCoversMap['ev-2'] || null
          : null,
    }),
    [dataset, canEditSports, isPresident, rejectReadOnly, noopReadOnly],
  );

  // 12. TournamentContext
  const tournamentValue = useMemo<TournamentContextValue>(
    () => ({
      tournaments: dataset.tournaments,
      teamEntries: dataset.tournamentTeamEntries,
      teamSecretsMap: dataset.tournamentTeamSecretsMap,
      fixtures: dataset.tournamentFixtures,
      loading: false,
      canEditTournament: canEditSports,
      isCommittee,
      getTournamentById: (id) => dataset.tournaments.find((t) => t.id === id),
      getTeamsForTournament: (tournamentId) =>
        dataset.tournamentTeamEntries.filter((e) => e.tournamentId === tournamentId && !e.removed),
      getFixturesForTournament: (tournamentId) =>
        dataset.tournamentFixtures.filter((f) => f.tournamentId === tournamentId),
      getFixtureById: (fixtureId) =>
        dataset.tournamentFixtures.find((f) => f.id === fixtureId),
      saveTournament: rejectReadOnly,
      postTournamentNotice: noopReadOnly,
      addClubTeamToTournament: noopReadOnly,
      addOutsideTeamToTournament: noopReadOnly,
      updateOutsideTeam: noopReadOnly,
      removeTeamFromTournament: noopReadOnly,
      generateLeagueFixtures: rejectReadOnly,
      generateKnockoutFixtures: rejectReadOnly,
      saveFixture: rejectReadOnly,
      cancelFixture: noopReadOnly,
      recordWalkover: noopReadOnly,
      saveFixtureResult: noopReadOnly,
      completeTournament: noopReadOnly,
      cancelTournament: noopReadOnly,
    }),
    [dataset, canEditSports, isCommittee, rejectReadOnly, noopReadOnly],
  );

  // 13. InventoryContext
  const inventoryValue = useMemo<InventoryContextValue>(() => {
    const activeItems = dataset.inventoryItems.filter((it) => !it.archived);
    const openIssues = dataset.inventoryIssues.filter((i) => i.status === 'open');
    const overdueIssues = openIssues.filter((i) => isIssueOverdue(i));
    const pendingBuyList = dataset.buyList.filter((b) => b.status === 'pending');
    return {
      items: dataset.inventoryItems,
      activeItems,
      itemPhotoMap: {},
      issues: dataset.inventoryIssues,
      openIssues,
      overdueIssues,
      purchases: dataset.inventoryPurchases,
      repairs: dataset.inventoryRepairs,
      adjustments: dataset.inventoryAdjustments,
      buyList: dataset.buyList,
      pendingBuyList,
      summary: getInventorySummary(dataset.inventoryItems, dataset.inventoryIssues),
      lowStockItems: activeItems.filter((it) => isItemLowStock(it, dataset.inventoryIssues)),
      allCategories: [...DEFAULT_INVENTORY_CATEGORIES],
      loading: false,
      canEditInventory: canEditSports || isManager,
      canAdminInventory: isPresident,
      isPresident,
      getItemById: (id) => dataset.inventoryItems.find((i) => i.id === id),
      getOutQty: (itemId) =>
        openIssues.filter((i) => i.itemId === itemId).reduce((s, i) => s + i.qtyOpen, 0),
      getOnHandQty: (item) => {
        const out = openIssues
          .filter((i) => i.itemId === item.id)
          .reduce((s, i) => s + i.qtyOpen, 0);
        return Math.max(0, item.goodQty - out);
      },
      getMemberOpenIssues: (memberId) => openIssues.filter((i) => i.memberId === memberId),
      saveItem: rejectReadOnly,
      archiveItem: rejectReadOnly,
      setMinStockLevel: noopReadOnly,
      issueItem: rejectReadOnly,
      returnIssue: rejectReadOnly,
      recordPurchase: rejectReadOnly,
      recordRepair: rejectReadOnly,
      adjustStock: rejectReadOnly,
      addBuyListItem: noopReadOnly,
      markBuyListItemBought: rejectReadOnly,
      deleteBuyListItem: noopReadOnly,
    };
  }, [dataset, canEditSports, isManager, isPresident, rejectReadOnly, noopReadOnly]);

  // 14. SocialContext
  const socialValue = useMemo<SocialContextValue>(() => {
    const activeDonors = dataset.donors.filter((d) => !d.archived);
    const activeBloodNeeds = dataset.bloodNeeds.filter((n) => n.status === BloodNeedStatus.ACTIVE);
    const openAidCases = dataset.aidCases.filter((a) => a.status === AidCaseStatus.OPEN);

    const campaignRaisedMap: Record<string, { total: number; count: number }> = {};
    for (const d of dataset.campaignDonations) {
      if (!campaignRaisedMap[d.campaignId]) {
        campaignRaisedMap[d.campaignId] = { total: 0, count: 0 };
      }
      campaignRaisedMap[d.campaignId].total += d.amount;
      campaignRaisedMap[d.campaignId].count += 1;
    }

    const eligibleDonorCount = activeDonors.filter((d) => {
      if (!d.willingToDonate) return false;
      const list = dataset.donations.filter((dn) => dn.donorId === d.id);
      const lastDate = list[0]?.date || d.lastDonationDate;
      return getDonorEligibility(lastDate).eligible;
    }).length;

    const currentYear = String(new Date().getFullYear());
    const completedAidCases = dataset.aidCases.filter(
      (c) => c.status === AidCaseStatus.COMPLETED,
    ).length;
    const socialFundSpent = dataset.entries
      .filter(
        (e) =>
          e.status === MoneyEntryStatus.ACTIVE &&
          e.type === MoneyEntryType.EXPENSE &&
          e.fundId === 'social',
      )
      .reduce((s, e) => s + e.amount, 0);
    const totalDonationCollected = dataset.entries
      .filter(
        (e) =>
          e.status === MoneyEntryStatus.ACTIVE &&
          e.type === MoneyEntryType.DONATION &&
          (e.fundId === 'social' || Boolean(e.aidCaseId) || Boolean(e.socialActivityId)),
      )
      .reduce((s, e) => s + e.amount, 0);

    const summaryBase = {
      year: currentYear,
      totalActivities: dataset.activities.length,
      totalDonations: dataset.donations.length,
      completedAidCases,
      socialFundSpent,
      totalDonationCollected,
    };

    const mappedCampaigns = dataset.campaigns.map((c) => ({
      id: c.id,
      clubId: c.clubId,
      title: c.title,
      description: c.description,
      targetAmount: c.targetAmount,
      fundId: c.fundId,
      deadline: c.deadline,
      status: c.status,
      showOnPublicPage: c.showOnPublicPage,
      linkedAidCaseId: c.linkedAidCaseId,
      createdAt: c.createdAt,
    }));

    return {
      donors: dataset.donors,
      activeDonors,
      donorNoteMap: dataset.donorNoteMap,
      donations: dataset.donations,
      bloodNeeds: dataset.bloodNeeds,
      activeBloodNeeds,
      aidCases: dataset.aidCases,
      openAidCases,
      aidCasePrivateMap: dataset.aidCasePrivateMap,
      aidCasePhotoMap: dataset.aidCasePhotoMap,
      activities: dataset.activities,
      activityVolunteers: dataset.activityVolunteers,
      activityPhotos: dataset.activityPhotos,
      activityRecipients: dataset.activityRecipients,
      fundraisingCampaigns: mappedCampaigns,
      campaignRaisedMap,
      loading: false,
      canEditSocial,
      isCommittee,
      hasHomeShortcut: activeBloodNeeds.length > 0 || openAidCases.length > 0,
      eligibleDonorCount,
      yearlySummary: {
        ...summaryBase,
        copyText: buildYearlySocialSummaryCopyText(
          summaryBase,
          dataset.clubProfile.nameEn,
          dataset.clubProfile.nameBn,
        ),
      },
      getLinkedCampaignForAidCase: (aidCase) =>
        mappedCampaigns.find((c) => c.linkedAidCaseId === aidCase.id) || null,
      getDonorStats: (d) => {
        const list = dataset.donations.filter((dn) => dn.donorId === d.id);
        return {
          count: Math.max(d.donationCount, list.length),
          lastDonationDate: list[0]?.date || d.lastDonationDate,
        };
      },
      getMemberDonationStats: (memberId) => {
        const donor = dataset.donors.find((d) => d.memberId === memberId);
        const list = dataset.donations.filter((dn) => dn.memberId === memberId);
        return {
          count: donor ? Math.max(donor.donationCount, list.length) : list.length,
          lastDonationDate: list[0]?.date || donor?.lastDonationDate || '',
          donorId: donor?.id || '',
        };
      },
      getAidCaseMoneySummary: (caseId) => {
        const aidCase = dataset.aidCases.find((c) => c.id === caseId);
        const tagged = dataset.entries.filter(
          (e) => e.aidCaseId === caseId && e.status === MoneyEntryStatus.ACTIVE,
        );
        const donationsList = tagged.filter((e) => e.type === MoneyEntryType.DONATION);
        const otherIncomes = tagged.filter((e) => e.type === MoneyEntryType.INCOME);
        const expensesList = tagged.filter((e) => e.type === MoneyEntryType.EXPENSE);
        const collected =
          donationsList.reduce((s, e) => s + e.amount, 0) +
          otherIncomes.reduce((s, e) => s + e.amount, 0);
        const given = expensesList.reduce((s, e) => s + e.amount, 0);
        const remaining = collected - given;
        const target = aidCase?.targetAmount || 0;
        const targetReached = target > 0 && collected >= target;
        const progressPct =
          target > 0 ? Math.min(100, Math.round((collected / target) * 100)) : 0;
        const pendingRequests = dataset.expenseRequests.filter(
          (r) =>
            r.aidCaseId === caseId &&
            (r.status === ExpenseRequestStatus.PENDING ||
              r.status === ExpenseRequestStatus.APPROVED),
        );
        return {
          collected,
          given,
          remaining,
          targetReached,
          progressPct,
          donations: donationsList,
          expenses: expensesList,
          otherIncomes,
          pendingRequests,
        };
      },
      getActivityMoneySummary: (activityId) => {
        const tagged = dataset.entries.filter(
          (e) => e.socialActivityId === activityId && e.status === MoneyEntryStatus.ACTIVE,
        );
        const income = tagged
          .filter(
            (e) =>
              e.type === MoneyEntryType.INCOME || e.type === MoneyEntryType.DONATION,
          )
          .reduce((s, e) => s + e.amount, 0);
        const expense = tagged
          .filter((e) => e.type === MoneyEntryType.EXPENSE)
          .reduce((s, e) => s + e.amount, 0);
        const pendingRequests = dataset.expenseRequests.filter(
          (r) =>
            r.socialActivityId === activityId &&
            (r.status === ExpenseRequestStatus.PENDING ||
              r.status === ExpenseRequestStatus.APPROVED),
        );
        return {
          income,
          expense,
          net: income - expense,
          entries: tagged,
          pendingRequests,
        };
      },
      getActivityVolunteers: (activityId) =>
        dataset.activityVolunteers.filter((v) => v.activityId === activityId),
      getActivityPhotos: (activityId) =>
        dataset.activityPhotos.filter((p) => p.activityId === activityId),
      getActivityRecipients: (activityId) =>
        dataset.activityRecipients.filter((r) => r.activityId === activityId),
      saveDonor: rejectReadOnly,
      toggleDonorWilling: noopReadOnly,
      recordBloodDonation: noopReadOnly,
      createBloodNeed: rejectReadOnly,
      fulfillBloodNeed: noopReadOnly,
      saveAidCase: rejectReadOnly,
      closeAidCase: noopReadOnly,
      saveSocialActivity: rejectReadOnly,
      joinActivityAsVolunteer: noopReadOnly,
      leaveActivityAsVolunteer: noopReadOnly,
      addMemberVolunteer: noopReadOnly,
      removeVolunteer: noopReadOnly,
      addActivityPhoto: noopReadOnly,
      deleteActivityPhoto: noopReadOnly,
      addActivityRecipient: noopReadOnly,
      deleteActivityRecipient: noopReadOnly,
      canRecordDonationForDonor: () => canEditSocial,
      canToggleWillingForDonor: () => canEditSocial,
    };
  }, [dataset, canEditSocial, isCommittee, rejectReadOnly, noopReadOnly]);

  // 15. CardApplicationContext
  const cardAppValue = useMemo<CardApplicationContextValue>(() => {
    const upcomingBirthdays = getUpcomingBirthdays(dataset.members, 7);
    const pendingApplicationsCount = dataset.applications.filter(
      (a) => a.status === ApplicationStatus.PENDING,
    ).length;
    return {
      publicClubInfo: {
        nameEn: dataset.clubProfile.nameEn,
        nameBn: dataset.clubProfile.nameBn,
        hasLogo: true,
        logoDataUrl: dataset.clubLogoUrl,
        applicationIntro: DEFAULT_APPLICATION_INTRO,
        updatedBy: 'uid-demo-m1',
      },
      myMemberRecord: currentMember,
      cardTokenMap: Object.fromEntries(dataset.members.map((m) => [m.id, `DEMO-${m.seqNumber}`])),
      applications: dataset.applications,
      pendingApplicationsCount,
      upcomingBirthdays,
      todayBirthdaysCount: upcomingBirthdays.filter((b) => b.isToday).length,
      isManager,
      isCommittee,
      canViewApplications: isManager,
      canApproveApplications: isManager,
      ensureMemberCard: async (m) => `DEMO-${m.seqNumber}`,
      regenerateMemberCard: rejectReadOnly,
      saveApplicationIntro: noopReadOnly,
      syncPublicClubInfo: noopReadOnly,
      approveApplication: rejectReadOnly,
      rejectApplication: noopReadOnly,
    };
  }, [dataset, currentMember, isManager, isCommittee, rejectReadOnly, noopReadOnly]);

  // 16. ElectionContext
  const electionValue = useMemo<ElectionContextValue>(() => {
    const openVotingElections = dataset.elections.filter((e) => e.status === ElectionStatus.VOTING);
    const openPolls = dataset.polls.filter((p) => p.status === PollStatus.OPEN);
    return {
      elections: dataset.elections,
      candidates: dataset.candidates,
      voterMarks: dataset.electionVoterMarks,
      committeeHistory: dataset.committeeHistory,
      polls: dataset.polls,
      pollVoterMarks: dataset.pollVoterMarks,
      pollSuggestions: dataset.pollSuggestions,
      loading: false,
      isManager,
      isPresident,
      isCommittee,
      openVotingElections,
      openPolls,
      hasOpenVotingShortcut: openVotingElections.length > 0 || openPolls.length > 0,
      getElectionCandidates: (id) => dataset.candidates.filter((c) => c.electionId === id),
      getElectionTurnout: (electionId) =>
        dataset.electionVoterMarks.filter((m) => m.electionId === electionId).length,
      hasUserVotedElection: (electionId) =>
        dataset.electionVoterMarks.some(
          (m) => m.electionId === electionId && m.uid === currentUid,
        ),
      getPollTurnoutSecret: (pollId) =>
        dataset.pollVoterMarks.filter((m) => m.pollId === pollId).length,
      hasUserVotedPollSecret: (pollId) =>
        dataset.pollVoterMarks.some((m) => m.pollId === pollId && m.uid === currentUid),
      fetchElectionSnapshot: async (electionId) =>
        dataset.electionSnapshotsById[electionId] || null,
      fetchElectionBallots: async (electionId) =>
        dataset.electionBallotsById[electionId] || [],
      fetchPollBallots: async (pollId) =>
        dataset.pollBallotsById[pollId] || [],
      fetchPollPublicVotes: async (pollId) =>
        dataset.pollPublicVotesById[pollId] || [],
      fetchMyPollPublicVote: async (pollId) =>
        (dataset.pollPublicVotesById[pollId] || []).find((v) => v.uid === currentUid) || null,
      previewVoterEligibility: async () => ({
        eligibleUsers: dataset.members
          .filter((m) => m.status === 'active')
          .map((m) => ({
            uid: `uid-${m.id}`,
            email: m.email || `${m.id}@demo.local`,
            name: m.name,
            memberId: m.id,
          })),
        unaccountedActiveMembers: 0,
        totalActiveMembers: dataset.members.filter((m) => m.status === 'active').length,
      }),
      createElection: rejectReadOnly,
      setElectionStatus: noopReadOnly,
      addCandidate: noopReadOnly,
      withdrawCandidate: noopReadOnly,
      startElectionVoting: rejectReadOnly,
      submitElectionBallot: rejectReadOnly,
      closeElectionAndPublish: noopReadOnly,
      cancelElection: noopReadOnly,
      createReVoteElection: rejectReadOnly,
      executeHandover: rejectReadOnly,
      createPoll: rejectReadOnly,
      closePoll: rejectReadOnly,
      submitSecretPollVote: rejectReadOnly,
      submitPublicPollVote: rejectReadOnly,
      submitPollSuggestion: noopReadOnly,
      dismissPollSuggestion: noopReadOnly,
    };
  }, [dataset, currentUid, isManager, isPresident, isCommittee, rejectReadOnly, noopReadOnly]);

  // 17. GalleryContext
  const galleryValue = useMemo<GalleryContextValue>(() => {
    const pendingPhotos = dataset.galleryPhotos.filter(
      (p) => p.status === GalleryPhotoStatus.PENDING,
    );
    const trashPhotos = dataset.galleryPhotos.filter(
      (p) => p.status === GalleryPhotoStatus.TRASH,
    );
    const publicAlbumIds = new Set(
      dataset.albums
        .filter((a) => a.visibility === AlbumVisibility.ALL)
        .map((a) => a.id),
    );
    const recentHomePhotos: DisplayGalleryPhoto[] = dataset.galleryPhotos
      .filter(
        (p) =>
          p.status === GalleryPhotoStatus.APPROVED &&
          p.albumVisibility === AlbumVisibility.ALL &&
          publicAlbumIds.has(p.albumId),
      )
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        source: 'gallery',
        sourceLabel: 'গ্যালারি',
        albumId: p.albumId,
        thumbDataUrl: p.thumbDataUrl,
        fullDataUrl: dataset.galleryFullMap[p.id] || p.thumbDataUrl,
        caption: p.caption,
        dateLabel: '',
        uploaderName: p.uploadedByName,
        uploadedBy: p.uploadedBy,
        status: p.status,
        createdAtMs: p.createdAt?.toMillis() || 0,
      }));

    const matchesWon = dataset.matches.filter(
      (m) => m.result?.outcome === MatchOutcome.WIN,
    ).length;
    const tournamentsWon = dataset.tournaments.filter(
      (t) =>
        t.status === TournamentStatus.COMPLETED &&
        t.awards?.championName &&
        dataset.teams.some((ct) => ct.name === t.awards.championName),
    ).length;

    return {
      albums: dataset.albums,
      photos: dataset.galleryPhotos,
      historyEntries: dataset.historyEntries,
      awards: dataset.awards,
      lostFoundPosts: dataset.lostFoundPosts,
      complaints: dataset.complaints,
      loading: false,
      isManager,
      isCommittee,
      pendingPhotos,
      trashPhotos,
      recentHomePhotos,
      getAlbumPhotos: (album, linkedMatchPhotoUrl) => {
        const native: DisplayGalleryPhoto[] = dataset.galleryPhotos
          .filter(
            (p) =>
              p.albumId === album.id &&
              p.status !== GalleryPhotoStatus.TRASH &&
              (p.status === GalleryPhotoStatus.APPROVED ||
                isCommittee ||
                p.uploadedBy === currentUid),
          )
          .map((p) => ({
            id: p.id,
            source: 'gallery',
            sourceLabel: 'গ্যালারি',
            albumId: album.id,
            thumbDataUrl: p.thumbDataUrl,
            fullDataUrl: dataset.galleryFullMap[p.id] || p.thumbDataUrl,
            caption: p.caption,
            dateLabel: album.date,
            uploaderName: p.uploadedByName,
            uploadedBy: p.uploadedBy,
            status: p.status,
            createdAtMs: p.createdAt?.toMillis() || 0,
          }));

        const linked: DisplayGalleryPhoto[] = [];
        if (album.linkedType === AlbumLinkedType.EVENT && album.linkedId) {
          for (const ep of dataset.eventPhotosByEvent[album.linkedId] || []) {
            linked.push({
              id: `ev_${ep.id}`,
              source: 'event',
              sourceLabel: 'অনুষ্ঠান',
              albumId: album.id,
              thumbDataUrl: ep.dataUrl,
              fullDataUrl: ep.dataUrl,
              caption: ep.caption || album.linkedTitle,
              dateLabel: album.date,
              uploaderName: ep.uploadedByName || '',
              uploadedBy: ep.uploadedBy || '',
              status: GalleryPhotoStatus.APPROVED,
              createdAtMs: ep.createdAt?.toMillis() || 0,
            });
          }
        } else if (album.linkedType === AlbumLinkedType.SOCIAL && album.linkedId) {
          for (const sp of dataset.activityPhotos.filter((x) => x.activityId === album.linkedId)) {
            linked.push({
              id: `soc_${sp.id}`,
              source: 'social',
              sourceLabel: 'সামাজিক কাজ',
              albumId: album.id,
              thumbDataUrl: sp.dataUrl,
              fullDataUrl: sp.dataUrl,
              caption: sp.caption || album.linkedTitle,
              dateLabel: album.date,
              uploaderName: sp.uploadedByName || '',
              uploadedBy: sp.uploadedBy || '',
              status: GalleryPhotoStatus.APPROVED,
              createdAtMs: sp.createdAt?.toMillis() || 0,
            });
          }
        } else if (album.linkedType === AlbumLinkedType.MATCH && linkedMatchPhotoUrl) {
          linked.push({
            id: `mt_${album.linkedId}`,
            source: 'match',
            sourceLabel: 'ম্যাচ',
            albumId: album.id,
            thumbDataUrl: linkedMatchPhotoUrl,
            fullDataUrl: linkedMatchPhotoUrl,
            caption: album.linkedTitle,
            dateLabel: album.date,
            uploaderName: '',
            uploadedBy: '',
            status: GalleryPhotoStatus.APPROVED,
            createdAtMs: 0,
          });
        }
        return [...native, ...linked].sort((a, b) => b.createdAtMs - a.createdAtMs);
      },
      getAlbumPhotoCount: (album) => {
        const nativeCount = dataset.galleryPhotos.filter(
          (p) => p.albumId === album.id && p.status === GalleryPhotoStatus.APPROVED,
        ).length;
        const eventCount =
          album.linkedType === AlbumLinkedType.EVENT && album.linkedId
            ? (dataset.eventPhotosByEvent[album.linkedId] || []).length
            : 0;
        const socialCount =
          album.linkedType === AlbumLinkedType.SOCIAL && album.linkedId
            ? dataset.activityPhotos.filter((x) => x.activityId === album.linkedId).length
            : 0;
        return nativeCount + eventCount + socialCount;
      },
      getAlbumCoverUrl: (album) => {
        if (album.coverPhotoId) {
          const chosen = dataset.galleryPhotos.find(
            (p) => p.id === album.coverPhotoId && p.status === GalleryPhotoStatus.APPROVED,
          );
          if (chosen) return chosen.thumbDataUrl;
        }
        const firstNative = dataset.galleryPhotos.find(
          (p) => p.albumId === album.id && p.status === GalleryPhotoStatus.APPROVED,
        );
        if (firstNative) return firstNative.thumbDataUrl;
        if (album.linkedType === AlbumLinkedType.EVENT && album.linkedId) {
          return dataset.eventPhotosByEvent[album.linkedId]?.[0]?.dataUrl || '';
        }
        if (album.linkedType === AlbumLinkedType.SOCIAL && album.linkedId) {
          return dataset.activityPhotos.find((x) => x.activityId === album.linkedId)?.dataUrl || '';
        }
        return '';
      },
      getMemberAwards: (id) => dataset.awards.filter((a) => a.recipientMemberId === id),
      isTournamentAwardAdded: (tournamentId, awardKey) =>
        dataset.awards.some(
          (a) =>
            a.linkedTournamentId === tournamentId &&
            a.linkedTournamentAwardKey === awardKey,
        ),
      fetchPhotoFullUrl: async (photoId) => dataset.galleryFullMap[photoId] || '',
      fetchLinkedMatchPhoto: async (matchId) =>
        matchId === 'ma-4' || matchId === 'ma-7'
          ? dataset.eventCoversMap['ev-2'] || null
          : null,
      saveAlbum: rejectReadOnly,
      setAlbumCover: noopReadOnly,
      uploadSingleGalleryPhoto: rejectReadOnly,
      updatePhotoCaption: noopReadOnly,
      approvePhoto: noopReadOnly,
      movePhotoToTrash: noopReadOnly,
      restorePhotoFromTrash: noopReadOnly,
      permanentlyDeleteTrashPhoto: noopReadOnly,
      saveHistoryEntry: noopReadOnly,
      saveAward: noopReadOnly,
      createLostFoundPost: noopReadOnly,
      updateLostFoundStatus: noopReadOnly,
      submitComplaint: noopReadOnly,
      updateComplaintByCommittee: noopReadOnly,
      replyToComplaintAsMember: noopReadOnly,
      clubSummaryStats: {
        totalMembers: dataset.members.length,
        matchesWon,
        tournamentsWon,
        socialCount: dataset.activities.length,
        awardsCount: dataset.awards.length,
      },
    };
  }, [dataset, currentUid, isManager, isCommittee, rejectReadOnly, noopReadOnly]);

  // 18. SmsContext
  const smsValue = useMemo<SmsContextValue>(
    () => ({
      settings: dataset.smsSettings,
      serverStatus: null,
      templates: dataset.smsTemplates,
      batches: dataset.smsBatches,
      drafts: dataset.smsDrafts,
      balance: {
        ok: true,
        balance: 245,
        currency: 'BDT',
        isSandbox: true,
        checkedAtIso: new Date().toISOString(),
      },
      balanceLoading: false,
      loading: false,
      isCommittee,
      isPresident,
      isManager,
      isCashier,
      canSendDirect: isManager,
      canDraftOnly: isCommittee && !isManager,
      isTestBuild: true,
      refreshServerStatus: async () => {},
      checkBalance: rejectReadOnly,
      saveApiKey: rejectReadOnly,
      removeApiKey: noopReadOnly,
      saveSettings: noopReadOnly,
      saveTemplate: noopReadOnly,
      sendBatch: rejectReadOnly,
      submitDraft: noopReadOnly,
      updateDraftStatus: noopReadOnly,
      hasDuplicateToday: () => null,
      composeDraft: smsComposeDraft,
      setComposeDraft: (next) => {
        setSmsComposeDraft((prev) => (typeof next === 'function' ? next(prev) : next));
      },
      applyQuickSend: () => triggerReadOnly(),
      resetComposeDraft: () => {},
    }),
    [dataset.smsSettings, dataset.smsTemplates, dataset.smsBatches, dataset.smsDrafts, isCommittee, isPresident, isManager, isCashier, smsComposeDraft, rejectReadOnly, noopReadOnly, triggerReadOnly],
  );

  return (
    <DemoRichDataContext.Provider value={dataset}>
      <AuthContext.Provider value={authValue}>
        <SettingsContext.Provider value={settingsValue}>
          <PlatformContext.Provider value={platformValue}>
            <PresenceContext.Provider value={presenceValue}>
              <RoleViewContext.Provider value={roleViewValue}>
                <MembersContext.Provider value={membersValue}>
                  <FinanceContext.Provider value={financeValue}>
                    <NoticeMeetingContext.Provider value={noticeMeetingValue}>
                      <EventsContext.Provider value={eventsValue}>
                        <ChatContext.Provider value={chatValue}>
                          <SportsContext.Provider value={sportsValue}>
                            <TournamentContext.Provider value={tournamentValue}>
                              <InventoryContext.Provider value={inventoryValue}>
                                <SocialContext.Provider value={socialValue}>
                                  <CardApplicationContext.Provider value={cardAppValue}>
                                    <ElectionContext.Provider value={electionValue}>
                                      <GalleryContext.Provider value={galleryValue}>
                                        <SmsContext.Provider value={smsValue}>
                                          {children}
                                        </SmsContext.Provider>
                                      </GalleryContext.Provider>
                                    </ElectionContext.Provider>
                                  </CardApplicationContext.Provider>
                                </SocialContext.Provider>
                              </InventoryContext.Provider>
                            </TournamentContext.Provider>
                          </SportsContext.Provider>
                        </ChatContext.Provider>
                      </EventsContext.Provider>
                    </NoticeMeetingContext.Provider>
                  </FinanceContext.Provider>
                </MembersContext.Provider>
              </RoleViewContext.Provider>
            </PresenceContext.Provider>
          </PlatformContext.Provider>
        </SettingsContext.Provider>
      </AuthContext.Provider>
    </DemoRichDataContext.Provider>
  );
}
