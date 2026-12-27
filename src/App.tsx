import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, LogOut, ShieldOff, X } from 'lucide-react';
import { AccessDeniedPage } from './components/AccessDeniedPage';
import { AppLoading } from './components/AppLoading';
import { AppShell } from './components/AppShell';
import { AuthGateSkeleton, type AuthShellVariant } from './components/AuthDesktopShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirstLoginPasswordGate } from './components/FirstLoginPasswordGate';
import { Toast, type ToastMessage } from './components/Toast';
import { AuthProvider, isCleanLogoutActive, useAuth } from './context/AuthContext';
import { RoleViewProvider, useRoleView } from './context/RoleViewContext';
import { SettingsProvider } from './context/SettingsContext';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { CardApplicationProvider, useCardApplication } from './context/CardApplicationContext';
import { canAccessRoute } from './lib/rolePermissions';
import { ChatProvider } from './context/ChatContext';
import { EventsProvider } from './context/EventsContext';
import { FinanceProvider } from './context/FinanceContext';
import { MembersProvider } from './context/MembersContext';
import { NoticeMeetingProvider } from './context/NoticeMeetingContext';
import { InventoryProvider } from './context/InventoryContext';
import { SocialProvider } from './context/SocialContext';
import { SportsProvider } from './context/SportsContext';
import { TournamentProvider } from './context/TournamentContext';
import { AllEntriesPage } from './pages/AllEntriesPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { ChandaPage } from './pages/ChandaPage';
import { ChatPage } from './pages/ChatPage';
import { ChatRoomPage } from './pages/ChatRoomPage';
import { ClubProfilePage } from './pages/ClubProfilePage';
import { DuesPage } from './pages/DuesPage';
import { ElectionProvider } from './context/ElectionContext';
import { GalleryProvider } from './context/GalleryContext';
import { SmsProvider } from './context/SmsContext';
import { ClubSummaryPage } from './pages/ClubSummaryPage';
import { SmsPage } from './pages/SmsPage';
import { ElectionDetailPage } from './pages/ElectionDetailPage';
import { ElectionsPollsPage } from './pages/ElectionsPollsPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { EventsPage } from './pages/EventsPage';
import { GalleryAlbumDetailPage } from './pages/GalleryAlbumDetailPage';
import { GalleryHistoryPage } from './pages/GalleryHistoryPage';
import { PollDetailPage } from './pages/PollDetailPage';
import { ExpenseRequestsPage } from './pages/ExpenseRequestsPage';
import { FinancePage } from './pages/FinancePage';
import { FirstSetupPage } from './pages/FirstSetupPage';
import { FundDetailPage } from './pages/FundDetailPage';
import { HomePage } from './pages/HomePage';
import { InventoryBuyListPage } from './pages/InventoryBuyListPage';
import { InventoryIssuesPage } from './pages/InventoryIssuesPage';
import { InventoryItemDetailPage } from './pages/InventoryItemDetailPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { MeetingDetailPage } from './pages/MeetingDetailPage';
import { MemberProfilePage } from './pages/MemberProfilePage';
import { MembersPage } from './pages/MembersPage';
import { MorePage } from './pages/MorePage';
import { NoticeDetailPage } from './pages/NoticeDetailPage';
import { NoticesMeetingsPage } from './pages/NoticesMeetingsPage';
import { PendingApprovalPage } from './pages/PendingApprovalPage';
import { PendingDecisionsPage } from './pages/PendingDecisionsPage';
import { DataDeletionPage } from './pages/DataDeletionPage';
import { NewsFeedPage } from './pages/NewsFeedPage';
import { PortalHomePage } from './pages/PortalHomePage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { ReportsPage } from './pages/ReportsPage';
import { SignupPage } from './pages/SignupPage';
import { AidCaseDetailPage } from './pages/AidCaseDetailPage';
import { BloodDonorDetailPage } from './pages/BloodDonorDetailPage';
import { SocialActivityDetailPage } from './pages/SocialActivityDetailPage';
import { SocialHomePage } from './pages/SocialHomePage';
import { SportsMatchDetailPage } from './pages/SportsMatchDetailPage';
import { SportsPage } from './pages/SportsPage';
import { SportsPlayerProfilePage } from './pages/SportsPlayerProfilePage';
import { SportsTeamDetailPage } from './pages/SportsTeamDetailPage';
import { TournamentDetailPage } from './pages/TournamentDetailPage';
import { TournamentFixtureDetailPage } from './pages/TournamentFixtureDetailPage';
import { TournamentsPage } from './pages/TournamentsPage';
import { UserProfilePage } from './pages/UserProfilePage';
import { BirthdaysPage } from './pages/BirthdaysPage';
import { CardVerifyScannerPage } from './pages/CardVerifyScannerPage';
import { MemberApplicationsPage } from './pages/MemberApplicationsPage';
import { MemberCardPage } from './pages/MemberCardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PublicApplicationPage } from './pages/PublicApplicationPage';
import { PublicVerifyIndexPage } from './pages/PublicVerifyIndexPage';
import { PublicVerifyPage } from './pages/PublicVerifyPage';
import { CreateClubPage } from './pages/CreateClubPage';
import { ClubSlugPublicPage } from './pages/ClubSlugPublicPage';
import { JoinClubPage } from './pages/JoinClubPage';
import { TenantClubWorkspacePage } from './pages/TenantClubWorkspacePage';
import { SuperAdminLoginPage } from './pages/SuperAdminLoginPage';
import { SuperAdminDashboardPage } from './pages/SuperAdminDashboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { AttendanceCheckInPage } from './pages/AttendanceCheckInPage';
import { MemberDirectoryPrintPage } from './pages/MemberDirectoryPrintPage';
import { DocumentVaultPage } from './pages/DocumentVaultPage';
import { CommitteeHistoryPage } from './pages/CommitteeHistoryPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PermissionsMatrixPage } from './pages/PermissionsMatrixPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { BackupExportPage } from './pages/BackupExportPage';
import { PublicPageSettingsPage } from './pages/PublicPageSettingsPage';
import { CalendarPlannerPage } from './pages/CalendarPlannerPage';
import { TasksPage } from './pages/TasksPage';
import { FundraisingPage } from './pages/FundraisingPage';
import { AchievementsLeaderboardPage } from './pages/AchievementsLeaderboardPage';
import { ClubAssetsPage } from './pages/ClubAssetsPage';
import { AlumniDirectoryPage } from './pages/AlumniDirectoryPage';
import { VolunteerRosterPage } from './pages/VolunteerRosterPage';
import { InsightsAnalyticsPage } from './pages/InsightsAnalyticsPage';
import { HelpSetupPage } from './pages/HelpSetupPage';
import { LibraryPage } from './pages/LibraryPage';
import { CertificatesIdPage } from './pages/CertificatesIdPage';
import { AnnualReportPage } from './pages/AnnualReportPage';
import { SponsorCrmPage } from './pages/SponsorCrmPage';
import { TrainingCoursesPage } from './pages/TrainingCoursesPage';
import { ReliefCoordinationPage } from './pages/ReliefCoordinationPage';
import { ClubNetworkPage } from './pages/ClubNetworkPage';
import { ConstitutionPage } from './pages/ConstitutionPage';

function RoleRouteGuard({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { effectiveRole } = useRoleView();
  const { myMemberRecord } = useCardApplication();

  if (
    !canAccessRoute(effectiveRole, location.pathname, {
      myMemberId: myMemberRecord?.id ?? null,
    })
  ) {
    return <AccessDeniedPage pathname={location.pathname} />;
  }
  return <>{children}</>;
}
import { OfflineIndicator } from './components/OfflineIndicator';
import { AccountStatus, COMMITTEE_ROLES, ClubRole } from './types/club';

const KNOWN_PROTECTED_PREFIXES = [
  '/home',
  '/admin',
  '/app',
  '/dashboard',
  '/members',
  '/card',
  '/cards',
  '/applications',
  '/birthdays',
  '/finance',
  '/notices',
  '/meetings',
  '/events',
  '/sports',
  '/social',
  '/chat',
  '/club',
  '/approvals',
  '/profile',
  '/elections',
  '/polls',
  '/gallery',
  '/sms',
  '/more',
  '/settings',
  '/attendance',
  '/vault',
  '/committee-history',
  '/notifications',
  '/permissions',
  '/audit-log',
  '/backup',
  '/assets',
  '/public-page',
  '/calendar',
  '/tasks',
  '/fundraising',
  '/achievements',
  '/alumni',
  '/volunteers',
  '/insights',
  '/help',
  '/library',
  '/certificates',
  '/sponsors',
  '/training',
  '/relief',
  '/network',
  '/constitution',
  '/portal',
  '/feed',
  '/pending',
  '/club-app',
];

function isSafeInternalPath(path: string | null): path is string {
  return Boolean(
    path &&
      path.startsWith('/') &&
      !path.startsWith('//') &&
      path !== '/login' &&
      path !== '/committee-login' &&
      path !== '/admin-login' &&
      path !== '/signup' &&
      path !== '/forgot-password',
  );
}

function getRedirectTarget(search: string): string | null {
  const params = new URLSearchParams(search);
  const qNext = params.get('next');
  if (isSafeInternalPath(qNext)) return qNext;
  try {
    const stored = sessionStorage.getItem('bgsc_next_path');
    if (isSafeInternalPath(stored)) return stored;
  } catch {
    // ignore storage errors
  }
  return null;
}

function AuthGateFallback() {
  const location = useLocation();
  const path = location.pathname;

  if (isCleanLogoutActive()) {
    return <Navigate to="/login" replace />;
  }

  const isProtected = KNOWN_PROTECTED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );

  if (isProtected) {
    const encoded = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${encoded}&reason=auth`} replace />;
  }
  return <NotFoundPage />;
}

function ApprovedEntryRedirect({ committeeOnly = false }: { committeeOnly?: boolean }) {
  const location = useLocation();
  const { profile, loginGate, setGateNotice, setLoginGate } = useAuth();
  const target = getRedirectTarget(location.search);
  const role = profile?.role;
  const isCommitteeMember = Boolean(role && COMMITTEE_ROLES.includes(role as ClubRole));
  const attemptedCommittee = committeeOnly || loginGate === 'committee';

  useEffect(() => {
    try {
      sessionStorage.removeItem('bgsc_next_path');
      sessionStorage.removeItem('cm_next');
      sessionStorage.removeItem('returnTo');
      sessionStorage.removeItem('cm_clean_logout');
    } catch {
      // ignore
    }
    if (attemptedCommittee && !isCommitteeMember) {
      setGateNotice('এই প্যানেল শুধু কমিটির জন্য');
      setLoginGate('member');
    }
  }, [attemptedCommittee, isCommitteeMember, setGateNotice, setLoginGate]);

  if (attemptedCommittee && !isCommitteeMember) {
    return <Navigate to="/home" replace />;
  }
  if (target && target !== '/' && target !== '/admin' && target !== '/app' && target !== '/dashboard') {
    return <Navigate to={target} replace />;
  }
  return <Navigate to="/home" replace />;
}

function getAuthGateSkeletonVariant(path: string): AuthShellVariant | null {
  if (path === '/admin-login') return 'admin';
  if (path === '/committee-login' || /^\/c\/[^/]+\/committee-login$/.test(path)) return 'committee';
  if (path === '/signup' || /^\/c\/[^/]+\/signup$/.test(path)) return 'signup';
  if (path === '/join') return 'join';
  if (path === '/create-club' || path === '/create-club/register') return 'create';
  if (
    path === '/login' ||
    path === '/forgot-password' ||
    /^\/c\/[^/]+\/(login|forgot-password)$/.test(path)
  ) {
    return 'default';
  }
  return null;
}

function AppRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const { firebaseUser, profile, authReady, needsFirstSetup, gateNotice, clearGateNotice, logout } = useAuth();
  const { memberships, pendingMemberships, activeClubId, isOwnerClubActive, platformReady } = usePlatform();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [clearedMustChangeIds, setClearedMustChangeIds] = useState<string[]>([]);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const path = location.pathname;

  if (!authReady || (firebaseUser && !platformReady)) {
    const gateSkeleton = getAuthGateSkeletonVariant(path);
    return gateSkeleton ? <AuthGateSkeleton variant={gateSkeleton} /> : <AppLoading />;
  }

  // Public & Super Admin routes accessible in any auth state
  if (path === '/admin-login') {
    return (
      <>
        <SuperAdminLoginPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/admin') {
    return (
      <>
        <SuperAdminDashboardPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/pricing') {
    return (
      <>
        <LandingPage initialSection="pricing" />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/privacy') {
    return (
      <>
        <PrivacyPolicyPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/data-deletion') {
    return (
      <>
        <DataDeletionPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/join') {
    return (
      <>
        <JoinClubPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/create-club/register') {
    return <Navigate to={`/create-club${location.search}`} replace />;
  }
  if (path === '/create-club') {
    return (
      <>
        <CreateClubPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/login') {
    return (
      <>
        <LoginPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/committee-login') {
    return <Navigate to="/login" replace />;
  }
  if (path === '/signup') {
    return (
      <>
        <SignupPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path === '/forgot-password') {
    return (
      <>
        <ForgotPasswordPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (path.startsWith('/c/')) {
    return (
      <>
        <Routes>
          <Route path="/c/:slug" element={<ClubSlugPublicPage />} />
          <Route path="/c/:slug/apply" element={<PublicApplicationPage />} />
          <Route path="/c/:slug/login" element={<LoginPage />} />
          <Route path="/c/:slug/committee-login" element={<Navigate to="../login" relative="path" replace />} />
          <Route path="/c/:slug/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/c/:slug/signup" element={<SignupPage />} />
        </Routes>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Signed-out users: unified /login gate for all club roles (Super Admin /admin-login stays hidden separate)
  if (!firebaseUser) {
    return (
      <>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/verify" element={<PublicVerifyIndexPage />} />
          <Route path="/verify/:token" element={<PublicVerifyPage />} />
          <Route path="/apply" element={<PublicApplicationPage />} />
          <Route path="/c/:slug/apply" element={<PublicApplicationPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/c/:slug/login" element={<LoginPage />} />
          <Route path="/committee-login" element={<Navigate to="/login" replace />} />
          <Route path="/c/:slug/committee-login" element={<Navigate to="../login" relative="path" replace />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/c/:slug/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/c/:slug/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/portal" element={<Navigate to="/login" replace />} />
          <Route path="/pending" element={<Navigate to="/login" replace />} />
          <Route path="/club-app" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<AuthGateFallback />} />
        </Routes>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Explicit legacy first-setup route only (never hijacks normal signups/members)
  if (path === '/setup' && needsFirstSetup) {
    return (
      <>
        <FirstSetupPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Disabled account screen (Super Admin routes /admin and /admin-login already bypassed above)
  if (profile?.disabled) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center p-4">
        <div className="glass-surface w-full max-w-md space-y-4 rounded-[28px] p-6 text-center shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <ShieldOff className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">অ্যাকাউন্ট সাময়িকভাবে বন্ধ</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              {profile.disabledReason || 'প্রশাসনিক সিদ্ধান্তে আপনার অ্যাকাউন্টটি সাময়িকভাবে বন্ধ করা হয়েছে।'}
            </p>
          </div>
          <p className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3 text-xs leading-relaxed text-amber-900">
            সংশোধনের জন্য প্ল্যাটফর্ম অ্যাডমিনের সাথে যোগাযোগ করুন। আপনার কোনো ডেটা মুছে ফেলা হয়নি।
          </p>
          <button
            type="button"
            onClick={() => {
              navigate('/login', { replace: true });
              void logout();
            }}
            className="tap-scale inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#064E3B] px-5 text-sm font-bold text-white hover:bg-[#065F46]"
          >
            <LogOut className="h-4 w-4" />
            <span>লগআউট করুন</span>
          </button>
        </div>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  // Mandatory first-login password change gate for invited accounts created with a temp password
  const mustChangeMembership = memberships.find(
    (m) =>
      m.status === 'active' &&
      m.mustChangePassword === true &&
      !clearedMustChangeIds.includes(m.id),
  );
  if (mustChangeMembership) {
    return (
      <>
        <FirstLoginPasswordGate
          membership={mustChangeMembership}
          onComplete={() => {
            setClearedMustChangeIds((prev) => [...prev, mustChangeMembership.id]);
            showToast('success', 'নতুন পাসওয়ার্ড সফলভাবে সেট হয়েছে।');
          }}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const isApproved =
    profile?.status === AccountStatus.APPROVED && Boolean(profile.role);

  // Tenant-only users (signed up to create/join a new club, not a Banbaria member)
  if (!isApproved && memberships.length > 0) {
    return (
      <>
        <Routes>
          <Route path="/verify" element={<PublicVerifyIndexPage />} />
          <Route path="/verify/:token" element={<PublicVerifyPage />} />
          <Route path="/apply" element={<PublicApplicationPage />} />
          <Route path="/portal" element={<PortalHomePage />} />
          <Route path="/feed" element={<NewsFeedPage standalone />} />
          <Route path="/pending" element={<PendingApprovalPage />} />
          <Route path="/club-app" element={<TenantClubWorkspacePage />} />
          <Route path="/profile" element={<UserProfilePage onToast={showToast} />} />
          <Route path="/" element={<Navigate to="/club-app" replace />} />
          <Route path="*" element={<Navigate to="/club-app" replace />} />
        </Routes>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // New or pending/rejected users with zero active clubs: strictly Portal Home or Pending screen (ZERO Banbaria data)
  if (!isApproved) {
    const defaultEntry =
      pendingMemberships.length > 0 ||
      profile?.status === AccountStatus.REJECTED ||
      (profile?.status === AccountStatus.PENDING && Boolean(profile?.requestedRole))
        ? '/pending'
        : '/portal';
    return (
      <>
        <Routes>
          <Route path="/verify" element={<PublicVerifyIndexPage />} />
          <Route path="/verify/:token" element={<PublicVerifyPage />} />
          <Route path="/apply" element={<PublicApplicationPage />} />
          <Route path="/portal" element={<PortalHomePage />} />
          <Route path="/feed" element={<NewsFeedPage standalone />} />
          <Route path="/pending" element={<PendingApprovalPage />} />
          <Route path="/profile" element={<UserProfilePage onToast={showToast} />} />
          <Route path="/" element={<Navigate to={defaultEntry} replace />} />
          <Route path="*" element={<Navigate to={defaultEntry} replace />} />
        </Routes>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (path === '/portal') {
    return (
      <>
        <PortalHomePage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (path === '/pending') {
    return (
      <>
        <PendingApprovalPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // If approved user switched into a tenant club via ClubSwitcher, enforce full isolation on all club routes
  if (
    activeClubId &&
    !isOwnerClubActive &&
    path !== '/apply' &&
    path !== '/profile' &&
    !path.startsWith('/verify')
  ) {
    return (
      <>
        <TenantClubWorkspacePage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Approved users: URL-backed sections preserving exact screen on reload
  return (
    <RoleViewProvider>
      <MembersProvider>
        <FinanceProvider>
          <NoticeMeetingProvider>
            <EventsProvider>
              <ChatProvider>
                <SportsProvider>
                  <TournamentProvider>
                  <InventoryProvider>
                    <SocialProvider>
                      <CardApplicationProvider>
                        <ElectionProvider>
                          <GalleryProvider>
                            <SmsProvider>
              <AppShell>
              {gateNotice && (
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
            <Routes>
              <Route path="/" element={<ApprovedEntryRedirect />} />
              <Route path="/club-app" element={<Navigate to="/home" replace />} />
              <Route path="/app" element={<Navigate to="/home" replace />} />
              <Route path="/dashboard" element={<Navigate to="/home" replace />} />
              <Route path="/verify" element={<PublicVerifyIndexPage />} />
              <Route path="/verify/:token" element={<PublicVerifyPage />} />
              <Route path="/apply" element={<PublicApplicationPage />} />
              <Route path="/home" element={<HomePage />} />
              <Route path="/feed" element={<NewsFeedPage />} />
              <Route
                path="/members"
                element={<MembersPage onToast={showToast} />}
              />
              <Route
                path="/members/:memberId"
                element={<MemberProfilePage onToast={showToast} />}
              />
              <Route path="/card" element={<MemberCardPage ownOnly />} />
              <Route
                path="/members/:memberId/card"
                element={<MemberCardPage />}
              />
              <Route path="/cards/verify" element={<CardVerifyScannerPage />} />
              <Route path="/applications" element={<MemberApplicationsPage />} />
              <Route path="/birthdays" element={<BirthdaysPage />} />
              <Route
                path="/finance"
                element={<FinancePage onToast={showToast} />}
              />
              <Route
                path="/finance/chanda"
                element={<ChandaPage onToast={showToast} />}
              />
              <Route
                path="/finance/entries"
                element={<AllEntriesPage onToast={showToast} />}
              />
              <Route
                path="/finance/dues"
                element={<DuesPage onToast={showToast} />}
              />
              <Route
                path="/finance/reports"
                element={<ReportsPage onToast={showToast} />}
              />
              <Route
                path="/finance/approvals"
                element={<ExpenseRequestsPage onToast={showToast} />}
              />
              <Route
                path="/finance/funds/:fundId"
                element={<FundDetailPage onToast={showToast} />}
              />
              <Route
                path="/notices"
                element={<NoticesMeetingsPage onToast={showToast} />}
              />
              <Route
                path="/notices/decisions"
                element={<PendingDecisionsPage onToast={showToast} />}
              />
              <Route
                path="/notices/:noticeId"
                element={<NoticeDetailPage onToast={showToast} />}
              />
              <Route
                path="/meetings/:meetingId"
                element={<MeetingDetailPage onToast={showToast} />}
              />
              <Route
                path="/events"
                element={<EventsPage onToast={showToast} />}
              />
              <Route
                path="/events/:eventId"
                element={<EventDetailPage onToast={showToast} />}
              />
              <Route
                path="/sports"
                element={<SportsPage tab="upcoming" onToast={showToast} />}
              />
              <Route
                path="/sports/results"
                element={<SportsPage tab="results" onToast={showToast} />}
              />
              <Route
                path="/sports/players"
                element={<SportsPage tab="players" onToast={showToast} />}
              />
              <Route
                path="/sports/players/:playerId"
                element={<SportsPlayerProfilePage onToast={showToast} />}
              />
              <Route
                path="/sports/teams"
                element={<SportsPage tab="teams" onToast={showToast} />}
              />
              <Route
                path="/sports/teams/:teamId"
                element={<SportsTeamDetailPage onToast={showToast} />}
              />
              <Route
                path="/sports/matches/:matchId"
                element={<SportsMatchDetailPage onToast={showToast} />}
              />
              <Route
                path="/sports/inventory"
                element={<InventoryPage onToast={showToast} />}
              />
              <Route
                path="/sports/inventory/issues"
                element={<InventoryIssuesPage onToast={showToast} />}
              />
              <Route
                path="/sports/inventory/buy"
                element={<InventoryBuyListPage onToast={showToast} />}
              />
              <Route
                path="/sports/inventory/:itemId"
                element={<InventoryItemDetailPage onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments"
                element={<TournamentsPage onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId"
                element={<TournamentDetailPage tab="fixtures" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/table"
                element={<TournamentDetailPage tab="table" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/teams"
                element={<TournamentDetailPage tab="teams" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/awards"
                element={<TournamentDetailPage tab="awards" onToast={showToast} />}
              />
              <Route
                path="/sports/tournaments/:tournamentId/fixtures/:fixtureId"
                element={<TournamentFixtureDetailPage onToast={showToast} />}
              />
              <Route path="/social" element={<SocialHomePage tab="donors" />} />
              <Route path="/social/aid" element={<SocialHomePage tab="aid" />} />
              <Route
                path="/social/activities"
                element={<SocialHomePage tab="activities" />}
              />
              <Route
                path="/social/donors/:donorId"
                element={<BloodDonorDetailPage />}
              />
              <Route path="/social/aid/:caseId" element={<AidCaseDetailPage />} />
              <Route
                path="/social/activities/:activityId"
                element={<SocialActivityDetailPage />}
              />
              <Route path="/chat" element={<ChatPage />} />
              <Route
                path="/chat/:roomId"
                element={<ChatRoomPage onToast={showToast} />}
              />
              <Route
                path="/club"
                element={<ClubProfilePage onToast={showToast} />}
              />
              <Route
                path="/approvals"
                element={<ApprovalsPage onToast={showToast} />}
              />
              <Route
                path="/profile"
                element={<UserProfilePage onToast={showToast} />}
              />
              <Route
                path="/elections"
                element={<ElectionsPollsPage onToast={showToast} />}
              />
              <Route
                path="/elections/:electionId"
                element={<ElectionDetailPage mode="detail" onToast={showToast} />}
              />
              <Route
                path="/elections/:electionId/vote"
                element={<ElectionDetailPage mode="vote" onToast={showToast} />}
              />
              <Route
                path="/polls"
                element={<ElectionsPollsPage defaultTab="polls" onToast={showToast} />}
              />
              <Route
                path="/polls/:pollId"
                element={<PollDetailPage onToast={showToast} />}
              />
              <Route
                path="/gallery"
                element={<GalleryHistoryPage onToast={showToast} />}
              />
              <Route
                path="/gallery/albums/:albumId"
                element={<GalleryAlbumDetailPage onToast={showToast} />}
              />
              <Route
                path="/club/summary"
                element={<ClubSummaryPage onToast={showToast} />}
              />
              <Route
                path="/sms"
                element={<SmsPage tab="send" onToast={showToast} />}
              />
              <Route
                path="/sms/history"
                element={<SmsPage tab="history" onToast={showToast} />}
              />
              <Route
                path="/sms/settings"
                element={<SmsPage tab="settings" onToast={showToast} />}
              />
              <Route path="/more" element={<MorePage />} />
              <Route path="/settings" element={<SettingsPage onToast={showToast} />} />
              <Route path="/attendance" element={<AttendanceCheckInPage onToast={showToast} />} />
              <Route path="/members/directory-print" element={<MemberDirectoryPrintPage />} />
              <Route path="/vault" element={<DocumentVaultPage onToast={showToast} />} />
              <Route path="/committee-history" element={<CommitteeHistoryPage onToast={showToast} />} />
              <Route path="/notifications" element={<NotificationsPage onToast={showToast} />} />
              <Route path="/permissions" element={<PermissionsMatrixPage />} />
              <Route path="/audit-log" element={<AuditLogPage />} />
              <Route path="/backup" element={<BackupExportPage onToast={showToast} />} />
              <Route path="/assets" element={<ClubAssetsPage onToast={showToast} />} />
              <Route path="/public-page" element={<PublicPageSettingsPage onToast={showToast} />} />
              <Route path="/calendar" element={<CalendarPlannerPage onToast={showToast} />} />
              <Route path="/tasks" element={<TasksPage onToast={showToast} />} />
              <Route path="/fundraising" element={<FundraisingPage onToast={showToast} />} />
              <Route path="/achievements" element={<AchievementsLeaderboardPage onToast={showToast} />} />
              <Route path="/alumni" element={<AlumniDirectoryPage onToast={showToast} />} />
              <Route path="/volunteers" element={<VolunteerRosterPage onToast={showToast} />} />
              <Route path="/insights" element={<InsightsAnalyticsPage />} />
              <Route path="/help" element={<HelpSetupPage />} />
              <Route path="/library" element={<LibraryPage onToast={showToast} />} />
              <Route path="/certificates" element={<CertificatesIdPage />} />
              <Route path="/finance/annual-report" element={<AnnualReportPage />} />
              <Route path="/sponsors" element={<SponsorCrmPage onToast={showToast} />} />
              <Route path="/training" element={<TrainingCoursesPage onToast={showToast} />} />
              <Route path="/relief" element={<ReliefCoordinationPage onToast={showToast} />} />
              <Route path="/network" element={<ClubNetworkPage />} />
              <Route path="/constitution" element={<ConstitutionPage onToast={showToast} />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            </RoleRouteGuard>
            <Toast toast={toast} onDismiss={() => setToast(null)} />
          </AppShell>
                          </SmsProvider>
                        </GalleryProvider>
                      </ElectionProvider>
                    </CardApplicationProvider>
                  </SocialProvider>
                </InventoryProvider>
                </TournamentProvider>
              </SportsProvider>
            </ChatProvider>
          </EventsProvider>
        </NoticeMeetingProvider>
      </FinanceProvider>
      </MembersProvider>
    </RoleViewProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <div className="bg-glow-emerald" aria-hidden="true" />
      <div className="bg-glow-sky" aria-hidden="true" />
      <OfflineIndicator />
      <BrowserRouter>
        <AuthProvider>
          <SettingsProvider>
            <PlatformProvider>
              <AppRoutes />
            </PlatformProvider>
          </SettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
