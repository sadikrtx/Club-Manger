import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertCircle, X } from 'lucide-react';
import { TabSkeleton } from './AppLoading';
import { AppShell } from './AppShell';
import { Toast, type ToastMessage } from './Toast';
import { useCardApplication } from '../context/CardApplicationContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { canAccessRoute } from '../lib/rolePermissions';
import {
  AchievementsLeaderboardRoute,
  AidCaseDetailRoute,
  AllEntriesRoute,
  AlumniDirectoryRoute,
  AnnualReportRoute,
  ApprovalsRoute,
  AttendanceCheckInRoute,
  AuditLogRoute,
  BackupExportRoute,
  BirthdaysRoute,
  BloodDonorDetailRoute,
  CalendarPlannerRoute,
  CardVerifyScannerRoute,
  CertificatesIdRoute,
  ChandaRoute,
  ChatRoomRoute,
  ChatRoute,
  ClubAssetsRoute,
  ClubProfileRoute,
  ClubSummaryRoute,
  CommitteeHistoryRoute,
  ConstitutionRoute,
  DocumentVaultRoute,
  DuesRoute,
  ElectionDetailRoute,
  ElectionsPollsRoute,
  EventDetailRoute,
  EventsRoute,
  ExpenseRequestsRoute,
  FinanceRoute,
  FundDetailRoute,
  FundraisingRoute,
  GalleryAlbumDetailRoute,
  GalleryHistoryRoute,
  HelpSetupRoute,
  HomeRoute,
  InsightsAnalyticsRoute,
  InventoryBuyListRoute,
  InventoryIssuesRoute,
  InventoryItemDetailRoute,
  InventoryRoute,
  LibraryRoute,
  MeetingDetailRoute,
  MemberApplicationsRoute,
  MemberCardRoute,
  MemberDirectoryPrintRoute,
  MemberProfileRoute,
  MembersRoute,
  MoreRoute,
  NewsFeedRoute,
  NoticeDetailRoute,
  NoticesMeetingsRoute,
  NotificationsRoute,
  PendingDecisionsRoute,
  PermissionsMatrixRoute,
  PollDetailRoute,
  PublicPageSettingsRoute,
  ReliefCoordinationRoute,
  ReportsRoute,
  SettingsRoute,
  SmsRoute,
  SocialActivityDetailRoute,
  SocialHomeRoute,
  SponsorCrmRoute,
  SportsMatchDetailRoute,
  SportsPlayerProfileRoute,
  SportsRoute,
  SportsTeamDetailRoute,
  TasksRoute,
  TournamentDetailRoute,
  TournamentFixtureDetailRoute,
  TournamentsRoute,
  TrainingCoursesRoute,
  UserProfileRoute,
  VolunteerRosterRoute,
  scheduleIdleRoutePrefetch,
} from '../lib/routePrefetch';

const AccessDeniedPage = lazy(() =>
  import('./AccessDeniedPage').then((m) => ({ default: m.AccessDeniedPage })),
);
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const PublicApplicationPage = lazy(() =>
  import('../pages/PublicApplicationPage').then((m) => ({ default: m.PublicApplicationPage })),
);
const PublicVerifyIndexPage = lazy(() =>
  import('../pages/PublicVerifyIndexPage').then((m) => ({ default: m.PublicVerifyIndexPage })),
);
const PublicVerifyPage = lazy(() =>
  import('../pages/PublicVerifyPage').then((m) => ({ default: m.PublicVerifyPage })),
);

const MAX_KEEP_ALIVE_TABS = 8;

const KEEP_ALIVE_TAB_PATHS = new Set<string>([
  '/home',
  '/feed',
  '/members',
  '/finance',
  '/finance/chanda',
  '/finance/entries',
  '/finance/dues',
  '/finance/reports',
  '/notices',
  '/events',
  '/sports',
  '/sports/results',
  '/sports/players',
  '/sports/teams',
  '/sports/inventory',
  '/sports/tournaments',
  '/social',
  '/social/aid',
  '/social/activities',
  '/chat',
  '/card',
  '/club',
  '/club/summary',
  '/more',
  '/settings',
  '/certificates',
  '/gallery',
  '/elections',
  '/polls',
  '/calendar',
  '/tasks',
  '/attendance',
  '/notifications',
]);

function renderKeepAliveElement(
  path: string,
  showToast: (type: 'success' | 'error', text: string) => void,
): ReactNode {
  switch (path) {
    case '/home':
      return <HomeRoute.Component />;
    case '/feed':
      return <NewsFeedRoute.Component />;
    case '/members':
      return <MembersRoute.Component onToast={showToast} />;
    case '/finance':
      return <FinanceRoute.Component onToast={showToast} />;
    case '/finance/chanda':
      return <ChandaRoute.Component onToast={showToast} />;
    case '/finance/entries':
      return <AllEntriesRoute.Component onToast={showToast} />;
    case '/finance/dues':
      return <DuesRoute.Component onToast={showToast} />;
    case '/finance/reports':
      return <ReportsRoute.Component onToast={showToast} />;
    case '/notices':
      return <NoticesMeetingsRoute.Component onToast={showToast} />;
    case '/events':
      return <EventsRoute.Component onToast={showToast} />;
    case '/sports':
      return <SportsRoute.Component tab="upcoming" onToast={showToast} />;
    case '/sports/results':
      return <SportsRoute.Component tab="results" onToast={showToast} />;
    case '/sports/players':
      return <SportsRoute.Component tab="players" onToast={showToast} />;
    case '/sports/teams':
      return <SportsRoute.Component tab="teams" onToast={showToast} />;
    case '/sports/inventory':
      return <InventoryRoute.Component onToast={showToast} />;
    case '/sports/tournaments':
      return <TournamentsRoute.Component onToast={showToast} />;
    case '/social':
      return <SocialHomeRoute.Component tab="donors" />;
    case '/social/aid':
      return <SocialHomeRoute.Component tab="aid" />;
    case '/social/activities':
      return <SocialHomeRoute.Component tab="activities" />;
    case '/chat':
      return <ChatRoute.Component />;
    case '/card':
      return <MemberCardRoute.Component ownOnly />;
    case '/club':
      return <ClubProfileRoute.Component onToast={showToast} />;
    case '/club/summary':
      return <ClubSummaryRoute.Component onToast={showToast} />;
    case '/more':
      return <MoreRoute.Component />;
    case '/settings':
      return <SettingsRoute.Component onToast={showToast} />;
    case '/certificates':
      return <CertificatesIdRoute.Component />;
    case '/gallery':
      return <GalleryHistoryRoute.Component onToast={showToast} />;
    case '/elections':
      return <ElectionsPollsRoute.Component onToast={showToast} />;
    case '/polls':
      return <ElectionsPollsRoute.Component defaultTab="polls" onToast={showToast} />;
    case '/calendar':
      return <CalendarPlannerRoute.Component onToast={showToast} />;
    case '/tasks':
      return <TasksRoute.Component onToast={showToast} />;
    case '/attendance':
      return <AttendanceCheckInRoute.Component onToast={showToast} />;
    case '/notifications':
      return <NotificationsRoute.Component onToast={showToast} />;
    default:
      return null;
  }
}

function RoleRouteGuard({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { effectiveRole } = useRoleView();
  const { myMemberRecord } = useCardApplication();
  const { isDemo } = useDemoMode();

  if (
    !canAccessRoute(effectiveRole, location.pathname, {
      myMemberId: myMemberRecord?.id ?? null,
    })
  ) {
    if (isDemo) {
      return <Navigate to="/home" replace />;
    }
    return (
      <Suspense fallback={<TabSkeleton />}>
        <AccessDeniedPage pathname={location.pathname} />
      </Suspense>
    );
  }
  return <>{children}</>;
}

export function ClubWorkspaceRoutes({
  showToast,
  toast,
  onDismissToast,
  gateNotice,
  clearGateNotice,
  rootElement,
}: {
  showToast: (type: 'success' | 'error', text: string) => void;
  toast: ToastMessage | null;
  onDismissToast: () => void;
  gateNotice?: string | null;
  clearGateNotice?: () => void;
  rootElement?: ReactNode;
}) {
  const location = useLocation();
  const { effectiveRole } = useRoleView();
  const { myMemberRecord } = useCardApplication();
  const myMemberId = myMemberRecord?.id ?? null;

  // Idle-prefetch common next tabs once workspace settles
  useEffect(() => {
    return scheduleIdleRoutePrefetch();
  }, []);

  const currentPath = location.pathname;
  const canUseKeepAlive =
    KEEP_ALIVE_TAB_PATHS.has(currentPath) &&
    canAccessRoute(effectiveRole, currentPath, { myMemberId });

  const [cachedTabs, setCachedTabs] = useState<string[]>(() =>
    canUseKeepAlive ? [currentPath] : [],
  );

  // Clear keep-alive cache when active role switches (e.g. demo switcher / role view preview)
  useEffect(() => {
    setCachedTabs(canUseKeepAlive ? [currentPath] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRole]);

  useEffect(() => {
    if (!canUseKeepAlive) return;
    setCachedTabs((prev) => {
      const without = prev.filter((p) => p !== currentPath);
      const next = [...without, currentPath];
      if (next.length > MAX_KEEP_ALIVE_TABS) {
        return next.slice(next.length - MAX_KEEP_ALIVE_TABS);
      }
      return prev.includes(currentPath) && prev[prev.length - 1] === currentPath
        ? prev
        : next;
    });
  }, [currentPath, canUseKeepAlive]);

  const activeKeepAlive = canUseKeepAlive && cachedTabs.includes(currentPath);

  return (
    <AppShell>
      {gateNotice && clearGateNotice && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
            <span>{gateNotice}</span>
          </div>
          <button
            type="button"
            onClick={clearGateNotice}
            aria-label="বার্তা বন্ধ করুন"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-amber-800 hover:bg-amber-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <RoleRouteGuard>
        {/* Keep visited primary tab routes mounted so switching back takes 0ms */}
        {cachedTabs
          .filter((tabPath) => canAccessRoute(effectiveRole, tabPath, { myMemberId }))
          .map((tabPath) => {
            const isVisible = tabPath === currentPath;
            return (
              <div
                key={tabPath}
                className={isVisible ? 'block' : 'hidden'}
                aria-hidden={!isVisible}
              >
                <Suspense fallback={isVisible ? <TabSkeleton /> : null}>
                  {renderKeepAliveElement(tabPath, showToast)}
                </Suspense>
              </div>
            );
          })}

        {!activeKeepAlive && (
          <Suspense fallback={<TabSkeleton />}>
            <Routes>
              <Route path="/" element={rootElement || <Navigate to="/home" replace />} />
              <Route path="/club-app" element={<Navigate to="/home" replace />} />
              <Route path="/app" element={<Navigate to="/home" replace />} />
              <Route path="/dashboard" element={<Navigate to="/home" replace />} />
              <Route path="/verify" element={<PublicVerifyIndexPage />} />
              <Route path="/verify/:token" element={<PublicVerifyPage />} />
              <Route path="/apply" element={<PublicApplicationPage />} />
              <Route path="/home" element={<HomeRoute.Component />} />
              <Route path="/feed" element={<NewsFeedRoute.Component />} />
              <Route path="/members" element={<MembersRoute.Component onToast={showToast} />} />
              <Route
                path="/members/:memberId"
                element={<MemberProfileRoute.Component onToast={showToast} />}
              />
              <Route path="/card" element={<MemberCardRoute.Component ownOnly />} />
              <Route path="/members/:memberId/card" element={<MemberCardRoute.Component />} />
              <Route path="/cards/verify" element={<CardVerifyScannerRoute.Component />} />
              <Route path="/applications" element={<MemberApplicationsRoute.Component />} />
              <Route path="/birthdays" element={<BirthdaysRoute.Component />} />
              <Route path="/finance" element={<FinanceRoute.Component onToast={showToast} />} />
              <Route path="/finance/chanda" element={<ChandaRoute.Component onToast={showToast} />} />
              <Route path="/finance/entries" element={<AllEntriesRoute.Component onToast={showToast} />} />
              <Route path="/finance/dues" element={<DuesRoute.Component onToast={showToast} />} />
              <Route path="/finance/reports" element={<ReportsRoute.Component onToast={showToast} />} />
              <Route
                path="/finance/approvals"
                element={<ExpenseRequestsRoute.Component onToast={showToast} />}
              />
              <Route path="/finance/funds/:fundId" element={<FundDetailRoute.Component onToast={showToast} />} />
              <Route path="/notices" element={<NoticesMeetingsRoute.Component onToast={showToast} />} />
              <Route
                path="/notices/decisions"
                element={<PendingDecisionsRoute.Component onToast={showToast} />}
              />
              <Route path="/notices/:noticeId" element={<NoticeDetailRoute.Component onToast={showToast} />} />
              <Route path="/meetings/:meetingId" element={<MeetingDetailRoute.Component onToast={showToast} />} />
              <Route path="/events" element={<EventsRoute.Component onToast={showToast} />} />
              <Route path="/events/:eventId" element={<EventDetailRoute.Component onToast={showToast} />} />
              <Route path="/sports" element={<SportsRoute.Component tab="upcoming" onToast={showToast} />} />
              <Route
                path="/sports/results"
                element={<SportsRoute.Component tab="results" onToast={showToast} />}
              />
              <Route
                path="/sports/players"
                element={<SportsRoute.Component tab="players" onToast={showToast} />}
              />
              <Route
                path="/sports/players/:playerId"
                element={<SportsPlayerProfileRoute.Component onToast={showToast} />}
              />
              <Route path="/sports/teams" element={<SportsRoute.Component tab="teams" onToast={showToast} />} />
              <Route
                path="/sports/teams/:teamId"
                element={<SportsTeamDetailRoute.Component onToast={showToast} />}
              />
              <Route
                path="/sports/matches/:matchId"
                element={<SportsMatchDetailRoute.Component onToast={showToast} />}
              />
              <Route path="/sports/inventory" element={<InventoryRoute.Component onToast={showToast} />} />
              <Route
                path="/sports/inventory/issues"
                element={<InventoryIssuesRoute.Component onToast={showToast} />}
              />
              <Route
                path="/sports/inventory/buy"
                element={<InventoryBuyListRoute.Component onToast={showToast} />}
              />
              <Route
                path="/sports/inventory/:itemId"
                element={<InventoryItemDetailRoute.Component onToast={showToast} />}
              />
              <Route path="/sports/tournaments" element={<TournamentsRoute.Component onToast={showToast} />} />
              <Route
                path="/sports/tournaments/:tournamentId"
                element={<TournamentDetailRoute.Component tab="fixtures" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/table"
                element={<TournamentDetailRoute.Component tab="table" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/teams"
                element={<TournamentDetailRoute.Component tab="teams" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/awards"
                element={<TournamentDetailRoute.Component tab="awards" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/fixtures/:fixtureId"
                element={<TournamentFixtureDetailRoute.Component onToast={showToast} />}
              />
              <Route path="/social" element={<SocialHomeRoute.Component tab="donors" />} />
              <Route path="/social/aid" element={<SocialHomeRoute.Component tab="aid" />} />
              <Route path="/social/activities" element={<SocialHomeRoute.Component tab="activities" />} />
              <Route path="/social/donors/:donorId" element={<BloodDonorDetailRoute.Component />} />
              <Route path="/social/aid/:caseId" element={<AidCaseDetailRoute.Component />} />
              <Route path="/social/activities/:activityId" element={<SocialActivityDetailRoute.Component />} />
              <Route path="/chat" element={<ChatRoute.Component />} />
              <Route path="/chat/:roomId" element={<ChatRoomRoute.Component onToast={showToast} />} />
              <Route path="/club" element={<ClubProfileRoute.Component onToast={showToast} />} />
              <Route path="/approvals" element={<ApprovalsRoute.Component onToast={showToast} />} />
              <Route path="/profile" element={<UserProfileRoute.Component onToast={showToast} />} />
              <Route path="/elections" element={<ElectionsPollsRoute.Component onToast={showToast} />} />
              <Route
                path="/elections/:electionId"
                element={<ElectionDetailRoute.Component mode="detail" onToast={showToast} />}
              />
              <Route
                path="/elections/:electionId/vote"
                element={<ElectionDetailRoute.Component mode="vote" onToast={showToast} />}
              />
              <Route path="/polls" element={<ElectionsPollsRoute.Component defaultTab="polls" onToast={showToast} />} />
              <Route path="/polls/:pollId" element={<PollDetailRoute.Component onToast={showToast} />} />
              <Route path="/gallery" element={<GalleryHistoryRoute.Component onToast={showToast} />} />
              <Route
                path="/gallery/albums/:albumId"
                element={<GalleryAlbumDetailRoute.Component onToast={showToast} />}
              />
              <Route path="/club/summary" element={<ClubSummaryRoute.Component onToast={showToast} />} />
              <Route path="/sms" element={<SmsRoute.Component tab="send" onToast={showToast} />} />
              <Route path="/sms/history" element={<SmsRoute.Component tab="history" onToast={showToast} />} />
              <Route path="/sms/settings" element={<SmsRoute.Component tab="settings" onToast={showToast} />} />
              <Route path="/more" element={<MoreRoute.Component />} />
              <Route path="/settings" element={<SettingsRoute.Component onToast={showToast} />} />
              <Route path="/attendance" element={<AttendanceCheckInRoute.Component onToast={showToast} />} />
              <Route path="/members/directory-print" element={<MemberDirectoryPrintRoute.Component />} />
              <Route path="/vault" element={<DocumentVaultRoute.Component onToast={showToast} />} />
              <Route path="/committee-history" element={<CommitteeHistoryRoute.Component onToast={showToast} />} />
              <Route path="/notifications" element={<NotificationsRoute.Component onToast={showToast} />} />
              <Route path="/permissions" element={<PermissionsMatrixRoute.Component />} />
              <Route path="/audit-log" element={<AuditLogRoute.Component />} />
              <Route path="/backup" element={<BackupExportRoute.Component onToast={showToast} />} />
              <Route path="/assets" element={<ClubAssetsRoute.Component onToast={showToast} />} />
              <Route path="/public-page" element={<PublicPageSettingsRoute.Component onToast={showToast} />} />
              <Route path="/calendar" element={<CalendarPlannerRoute.Component onToast={showToast} />} />
              <Route path="/tasks" element={<TasksRoute.Component onToast={showToast} />} />
              <Route path="/fundraising" element={<FundraisingRoute.Component onToast={showToast} />} />
              <Route path="/achievements" element={<AchievementsLeaderboardRoute.Component onToast={showToast} />} />
              <Route path="/alumni" element={<AlumniDirectoryRoute.Component onToast={showToast} />} />
              <Route path="/volunteers" element={<VolunteerRosterRoute.Component onToast={showToast} />} />
              <Route path="/insights" element={<InsightsAnalyticsRoute.Component />} />
              <Route path="/help" element={<HelpSetupRoute.Component />} />
              <Route path="/library" element={<LibraryRoute.Component onToast={showToast} />} />
              <Route path="/certificates" element={<CertificatesIdRoute.Component />} />
              <Route path="/finance/annual-report" element={<AnnualReportRoute.Component />} />
              <Route path="/sponsors" element={<SponsorCrmRoute.Component onToast={showToast} />} />
              <Route path="/training" element={<TrainingCoursesRoute.Component onToast={showToast} />} />
              <Route path="/relief" element={<ReliefCoordinationRoute.Component onToast={showToast} />} />
              <Route path="/constitution" element={<ConstitutionRoute.Component onToast={showToast} />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        )}
      </RoleRouteGuard>
      <Toast toast={toast} onDismiss={onDismissToast} />
    </AppShell>
  );
}
