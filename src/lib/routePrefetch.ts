import { lazy, type ComponentType } from 'react';

type Loader<T> = () => Promise<{ default: T }>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyNamed<K extends string, TMod extends Record<K, ComponentType<any>>>(
  importer: () => Promise<TMod>,
  exportName: K,
): {
  Component: React.LazyExoticComponent<TMod[K]>;
  preload: () => Promise<unknown>;
} {
  let cachedPromise: Promise<{ default: TMod[K] }> | null = null;
  const loader: Loader<TMod[K]> = () => {
    if (!cachedPromise) {
      cachedPromise = importer().then((m) => ({ default: m[exportName] }));
    }
    return cachedPromise;
  };
  return {
    Component: lazy(loader),
    preload: loader,
  };
}

// Primary workspace pages + preload handles shared between <Routes> and hover/idle prefetching
export const HomeRoute = lazyNamed(() => import('../pages/HomePage'), 'HomePage');
export const MembersRoute = lazyNamed(() => import('../pages/MembersPage'), 'MembersPage');
export const MemberProfileRoute = lazyNamed(() => import('../pages/MemberProfilePage'), 'MemberProfilePage');
export const MemberCardRoute = lazyNamed(() => import('../pages/MemberCardPage'), 'MemberCardPage');
export const CardVerifyScannerRoute = lazyNamed(() => import('../pages/CardVerifyScannerPage'), 'CardVerifyScannerPage');
export const MemberApplicationsRoute = lazyNamed(() => import('../pages/MemberApplicationsPage'), 'MemberApplicationsPage');
export const BirthdaysRoute = lazyNamed(() => import('../pages/BirthdaysPage'), 'BirthdaysPage');
export const MemberDirectoryPrintRoute = lazyNamed(() => import('../pages/MemberDirectoryPrintPage'), 'MemberDirectoryPrintPage');

export const FinanceRoute = lazyNamed(() => import('../pages/FinancePage'), 'FinancePage');
export const ChandaRoute = lazyNamed(() => import('../pages/ChandaPage'), 'ChandaPage');
export const AllEntriesRoute = lazyNamed(() => import('../pages/AllEntriesPage'), 'AllEntriesPage');
export const DuesRoute = lazyNamed(() => import('../pages/DuesPage'), 'DuesPage');
export const ReportsRoute = lazyNamed(() => import('../pages/ReportsPage'), 'ReportsPage');
export const ExpenseRequestsRoute = lazyNamed(() => import('../pages/ExpenseRequestsPage'), 'ExpenseRequestsPage');
export const FundDetailRoute = lazyNamed(() => import('../pages/FundDetailPage'), 'FundDetailPage');
export const AnnualReportRoute = lazyNamed(() => import('../pages/AnnualReportPage'), 'AnnualReportPage');

export const NewsFeedRoute = lazyNamed(() => import('../pages/NewsFeedPage'), 'NewsFeedPage');
export const NoticesMeetingsRoute = lazyNamed(() => import('../pages/NoticesMeetingsPage'), 'NoticesMeetingsPage');
export const PendingDecisionsRoute = lazyNamed(() => import('../pages/PendingDecisionsPage'), 'PendingDecisionsPage');
export const NoticeDetailRoute = lazyNamed(() => import('../pages/NoticeDetailPage'), 'NoticeDetailPage');
export const MeetingDetailRoute = lazyNamed(() => import('../pages/MeetingDetailPage'), 'MeetingDetailPage');

export const EventsRoute = lazyNamed(() => import('../pages/EventsPage'), 'EventsPage');
export const EventDetailRoute = lazyNamed(() => import('../pages/EventDetailPage'), 'EventDetailPage');

export const SportsRoute = lazyNamed(() => import('../pages/SportsPage'), 'SportsPage');
export const SportsPlayerProfileRoute = lazyNamed(() => import('../pages/SportsPlayerProfilePage'), 'SportsPlayerProfilePage');
export const SportsTeamDetailRoute = lazyNamed(() => import('../pages/SportsTeamDetailPage'), 'SportsTeamDetailPage');
export const SportsMatchDetailRoute = lazyNamed(() => import('../pages/SportsMatchDetailPage'), 'SportsMatchDetailPage');
export const InventoryRoute = lazyNamed(() => import('../pages/InventoryPage'), 'InventoryPage');
export const InventoryIssuesRoute = lazyNamed(() => import('../pages/InventoryIssuesPage'), 'InventoryIssuesPage');
export const InventoryBuyListRoute = lazyNamed(() => import('../pages/InventoryBuyListPage'), 'InventoryBuyListPage');
export const InventoryItemDetailRoute = lazyNamed(() => import('../pages/InventoryItemDetailPage'), 'InventoryItemDetailPage');
export const TournamentsRoute = lazyNamed(() => import('../pages/TournamentsPage'), 'TournamentsPage');
export const TournamentDetailRoute = lazyNamed(() => import('../pages/TournamentDetailPage'), 'TournamentDetailPage');
export const TournamentFixtureDetailRoute = lazyNamed(() => import('../pages/TournamentFixtureDetailPage'), 'TournamentFixtureDetailPage');

export const SocialHomeRoute = lazyNamed(() => import('../pages/SocialHomePage'), 'SocialHomePage');
export const BloodDonorDetailRoute = lazyNamed(() => import('../pages/BloodDonorDetailPage'), 'BloodDonorDetailPage');
export const AidCaseDetailRoute = lazyNamed(() => import('../pages/AidCaseDetailPage'), 'AidCaseDetailPage');
export const SocialActivityDetailRoute = lazyNamed(() => import('../pages/SocialActivityDetailPage'), 'SocialActivityDetailPage');

export const ChatRoute = lazyNamed(() => import('../pages/ChatPage'), 'ChatPage');
export const ChatRoomRoute = lazyNamed(() => import('../pages/ChatRoomPage'), 'ChatRoomPage');

export const ClubProfileRoute = lazyNamed(() => import('../pages/ClubProfilePage'), 'ClubProfilePage');
export const ClubSummaryRoute = lazyNamed(() => import('../pages/ClubSummaryPage'), 'ClubSummaryPage');
export const ApprovalsRoute = lazyNamed(() => import('../pages/ApprovalsPage'), 'ApprovalsPage');
export const UserProfileRoute = lazyNamed(() => import('../pages/UserProfilePage'), 'UserProfilePage');

export const ElectionsPollsRoute = lazyNamed(() => import('../pages/ElectionsPollsPage'), 'ElectionsPollsPage');
export const ElectionDetailRoute = lazyNamed(() => import('../pages/ElectionDetailPage'), 'ElectionDetailPage');
export const PollDetailRoute = lazyNamed(() => import('../pages/PollDetailPage'), 'PollDetailPage');

export const GalleryHistoryRoute = lazyNamed(() => import('../pages/GalleryHistoryPage'), 'GalleryHistoryPage');
export const GalleryAlbumDetailRoute = lazyNamed(() => import('../pages/GalleryAlbumDetailPage'), 'GalleryAlbumDetailPage');

export const SmsRoute = lazyNamed(() => import('../pages/SmsPage'), 'SmsPage');
export const MoreRoute = lazyNamed(() => import('../pages/MorePage'), 'MorePage');
export const SettingsRoute = lazyNamed(() => import('../pages/SettingsPage'), 'SettingsPage');
export const AttendanceCheckInRoute = lazyNamed(() => import('../pages/AttendanceCheckInPage'), 'AttendanceCheckInPage');
export const DocumentVaultRoute = lazyNamed(() => import('../pages/DocumentVaultPage'), 'DocumentVaultPage');
export const CommitteeHistoryRoute = lazyNamed(() => import('../pages/CommitteeHistoryPage'), 'CommitteeHistoryPage');
export const NotificationsRoute = lazyNamed(() => import('../pages/NotificationsPage'), 'NotificationsPage');
export const PermissionsMatrixRoute = lazyNamed(() => import('../pages/PermissionsMatrixPage'), 'PermissionsMatrixPage');
export const AuditLogRoute = lazyNamed(() => import('../pages/AuditLogPage'), 'AuditLogPage');
export const BackupExportRoute = lazyNamed(() => import('../pages/BackupExportPage'), 'BackupExportPage');
export const PublicPageSettingsRoute = lazyNamed(() => import('../pages/PublicPageSettingsPage'), 'PublicPageSettingsPage');
export const CalendarPlannerRoute = lazyNamed(() => import('../pages/CalendarPlannerPage'), 'CalendarPlannerPage');
export const TasksRoute = lazyNamed(() => import('../pages/TasksPage'), 'TasksPage');
export const FundraisingRoute = lazyNamed(() => import('../pages/FundraisingPage'), 'FundraisingPage');
export const AchievementsLeaderboardRoute = lazyNamed(() => import('../pages/AchievementsLeaderboardPage'), 'AchievementsLeaderboardPage');
export const ClubAssetsRoute = lazyNamed(() => import('../pages/ClubAssetsPage'), 'ClubAssetsPage');
export const AlumniDirectoryRoute = lazyNamed(() => import('../pages/AlumniDirectoryPage'), 'AlumniDirectoryPage');
export const VolunteerRosterRoute = lazyNamed(() => import('../pages/VolunteerRosterPage'), 'VolunteerRosterPage');
export const InsightsAnalyticsRoute = lazyNamed(() => import('../pages/InsightsAnalyticsPage'), 'InsightsAnalyticsPage');
export const HelpSetupRoute = lazyNamed(() => import('../pages/HelpSetupPage'), 'HelpSetupPage');
export const LibraryRoute = lazyNamed(() => import('../pages/LibraryPage'), 'LibraryPage');
export const CertificatesIdRoute = lazyNamed(() => import('../pages/CertificatesIdPage'), 'CertificatesIdPage');
export const SponsorCrmRoute = lazyNamed(() => import('../pages/SponsorCrmPage'), 'SponsorCrmPage');
export const TrainingCoursesRoute = lazyNamed(() => import('../pages/TrainingCoursesPage'), 'TrainingCoursesPage');
export const ReliefCoordinationRoute = lazyNamed(() => import('../pages/ReliefCoordinationPage'), 'ReliefCoordinationPage');
export const ConstitutionRoute = lazyNamed(() => import('../pages/ConstitutionPage'), 'ConstitutionPage');

const PREFETCH_REGISTRY: Array<{ prefix: string; preload: () => Promise<unknown> }> = [
  { prefix: '/home', preload: HomeRoute.preload },
  { prefix: '/members/directory-print', preload: MemberDirectoryPrintRoute.preload },
  { prefix: '/members', preload: MembersRoute.preload },
  { prefix: '/card', preload: MemberCardRoute.preload },
  { prefix: '/cards/verify', preload: CardVerifyScannerRoute.preload },
  { prefix: '/applications', preload: MemberApplicationsRoute.preload },
  { prefix: '/birthdays', preload: BirthdaysRoute.preload },
  { prefix: '/finance/chanda', preload: ChandaRoute.preload },
  { prefix: '/finance/entries', preload: AllEntriesRoute.preload },
  { prefix: '/finance/dues', preload: DuesRoute.preload },
  { prefix: '/finance/reports', preload: ReportsRoute.preload },
  { prefix: '/finance/approvals', preload: ExpenseRequestsRoute.preload },
  { prefix: '/finance/annual-report', preload: AnnualReportRoute.preload },
  { prefix: '/finance', preload: FinanceRoute.preload },
  { prefix: '/feed', preload: NewsFeedRoute.preload },
  { prefix: '/notices/decisions', preload: PendingDecisionsRoute.preload },
  { prefix: '/notices', preload: NoticesMeetingsRoute.preload },
  { prefix: '/meetings', preload: NoticesMeetingsRoute.preload },
  { prefix: '/events', preload: EventsRoute.preload },
  { prefix: '/sports/inventory/issues', preload: InventoryIssuesRoute.preload },
  { prefix: '/sports/inventory/buy', preload: InventoryBuyListRoute.preload },
  { prefix: '/sports/inventory', preload: InventoryRoute.preload },
  { prefix: '/sports/tournaments', preload: TournamentsRoute.preload },
  { prefix: '/sports', preload: SportsRoute.preload },
  { prefix: '/social', preload: SocialHomeRoute.preload },
  { prefix: '/chat/', preload: ChatRoomRoute.preload },
  { prefix: '/chat', preload: ChatRoute.preload },
  { prefix: '/club/summary', preload: ClubSummaryRoute.preload },
  { prefix: '/club', preload: ClubProfileRoute.preload },
  { prefix: '/approvals', preload: ApprovalsRoute.preload },
  { prefix: '/profile', preload: UserProfileRoute.preload },
  { prefix: '/elections', preload: ElectionsPollsRoute.preload },
  { prefix: '/polls', preload: ElectionsPollsRoute.preload },
  { prefix: '/gallery', preload: GalleryHistoryRoute.preload },
  { prefix: '/sms', preload: SmsRoute.preload },
  { prefix: '/more', preload: MoreRoute.preload },
  { prefix: '/settings', preload: SettingsRoute.preload },
  { prefix: '/attendance', preload: AttendanceCheckInRoute.preload },
  { prefix: '/vault', preload: DocumentVaultRoute.preload },
  { prefix: '/committee-history', preload: CommitteeHistoryRoute.preload },
  { prefix: '/notifications', preload: NotificationsRoute.preload },
  { prefix: '/permissions', preload: PermissionsMatrixRoute.preload },
  { prefix: '/audit-log', preload: AuditLogRoute.preload },
  { prefix: '/backup', preload: BackupExportRoute.preload },
  { prefix: '/public-page', preload: PublicPageSettingsRoute.preload },
  { prefix: '/calendar', preload: CalendarPlannerRoute.preload },
  { prefix: '/tasks', preload: TasksRoute.preload },
  { prefix: '/fundraising', preload: FundraisingRoute.preload },
  { prefix: '/achievements', preload: AchievementsLeaderboardRoute.preload },
  { prefix: '/assets', preload: ClubAssetsRoute.preload },
  { prefix: '/alumni', preload: AlumniDirectoryRoute.preload },
  { prefix: '/volunteers', preload: VolunteerRosterRoute.preload },
  { prefix: '/insights', preload: InsightsAnalyticsRoute.preload },
  { prefix: '/help', preload: HelpSetupRoute.preload },
  { prefix: '/library', preload: LibraryRoute.preload },
  { prefix: '/certificates', preload: CertificatesIdRoute.preload },
  { prefix: '/sponsors', preload: SponsorCrmRoute.preload },
  { prefix: '/training', preload: TrainingCoursesRoute.preload },
  { prefix: '/relief', preload: ReliefCoordinationRoute.preload },
  { prefix: '/constitution', preload: ConstitutionRoute.preload },
];

const prefetchedPaths = new Set<string>();

function shouldSkipPrefetch(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  if (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g') return true;
  return false;
}

export function prefetchRoute(rawTo: string): void {
  if (!rawTo || shouldSkipPrefetch()) return;
  const pathOnly = rawTo.split('?')[0]?.split('#')[0] || '';
  if (!pathOnly) return;

  const entry = PREFETCH_REGISTRY.find(
    (item) => pathOnly === item.prefix || pathOnly.startsWith(`${item.prefix}/`) || pathOnly.startsWith(item.prefix),
  );
  if (!entry || prefetchedPaths.has(entry.prefix)) return;
  prefetchedPaths.add(entry.prefix);
  void entry.preload().catch(() => {
    prefetchedPaths.delete(entry.prefix);
  });
}

const IDLE_PRIORITY_ROUTES = [
  '/members',
  '/finance',
  '/feed',
  '/notices',
  '/chat',
  '/more',
];

export function scheduleIdleRoutePrefetch(): () => void {
  if (typeof window === 'undefined' || shouldSkipPrefetch()) {
    return () => {};
  }
  let cancelled = false;
  const timers: number[] = [];
  let idleId: number | null = null;

  const startChain = () => {
    if (cancelled) return;
    IDLE_PRIORITY_ROUTES.forEach((route, idx) => {
      const t = window.setTimeout(() => {
        if (!cancelled) prefetchRoute(route);
      }, idx * 280);
      timers.push(t);
    });
  };

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  const initialTimer = window.setTimeout(() => {
    if (cancelled) return;
    if (typeof w.requestIdleCallback === 'function') {
      idleId = w.requestIdleCallback(startChain, { timeout: 1500 });
    } else {
      startChain();
    }
  }, 1500);
  timers.push(initialTimer);

  return () => {
    cancelled = true;
    for (const t of timers) window.clearTimeout(t);
    if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
      w.cancelIdleCallback(idleId);
    }
  };
}
