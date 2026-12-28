import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, LogOut, ShieldOff, X } from 'lucide-react';
import { AccessDeniedPage } from './components/AccessDeniedPage';
import { AppLoading, TabSkeleton } from './components/AppLoading';
import { AppShell } from './components/AppShell';
import { AuthGateSkeleton, type AuthShellVariant } from './components/AuthDesktopShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirstLoginPasswordGate } from './components/FirstLoginPasswordGate';
import { GlobalReportPrintPortal } from './components/ReportPrintPortal';
import { Toast, type ToastMessage } from './components/Toast';
import { AuthProvider, isCleanLogoutActive, useAuth } from './context/AuthContext';
import { RoleViewProvider, useRoleView } from './context/RoleViewContext';
import { SettingsProvider } from './context/SettingsContext';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { PresenceProvider } from './context/PresenceContext';
import { CardApplicationProvider, useCardApplication } from './context/CardApplicationContext';
import { DemoModeProvider, useDemoMode } from './context/DemoModeContext';
import { DemoProviders } from './demo/DemoProviders';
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
import { ElectionProvider } from './context/ElectionContext';
import { GalleryProvider } from './context/GalleryContext';
import { SmsProvider } from './context/SmsContext';

// Eager core routes for instant first paint
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MorePage } from './pages/MorePage';
import { NotFoundPage } from './pages/NotFoundPage';

// Lazy-loaded routes (dramatically reduces initial mobile JS bundle)
const AllEntriesPage = lazy(() => import('./pages/AllEntriesPage').then((m) => ({ default: m.AllEntriesPage })));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage').then((m) => ({ default: m.ApprovalsPage })));
const ChandaPage = lazy(() => import('./pages/ChandaPage').then((m) => ({ default: m.ChandaPage })));
const ChatPage = lazy(() => import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const ChatRoomPage = lazy(() => import('./pages/ChatRoomPage').then((m) => ({ default: m.ChatRoomPage })));
const ClubProfilePage = lazy(() => import('./pages/ClubProfilePage').then((m) => ({ default: m.ClubProfilePage })));
const DuesPage = lazy(() => import('./pages/DuesPage').then((m) => ({ default: m.DuesPage })));
const ClubSummaryPage = lazy(() => import('./pages/ClubSummaryPage').then((m) => ({ default: m.ClubSummaryPage })));
const SmsPage = lazy(() => import('./pages/SmsPage').then((m) => ({ default: m.SmsPage })));
const ElectionDetailPage = lazy(() => import('./pages/ElectionDetailPage').then((m) => ({ default: m.ElectionDetailPage })));
const ElectionsPollsPage = lazy(() => import('./pages/ElectionsPollsPage').then((m) => ({ default: m.ElectionsPollsPage })));
const EventDetailPage = lazy(() => import('./pages/EventDetailPage').then((m) => ({ default: m.EventDetailPage })));
const EventsPage = lazy(() => import('./pages/EventsPage').then((m) => ({ default: m.EventsPage })));
const GalleryAlbumDetailPage = lazy(() => import('./pages/GalleryAlbumDetailPage').then((m) => ({ default: m.GalleryAlbumDetailPage })));
const GalleryHistoryPage = lazy(() => import('./pages/GalleryHistoryPage').then((m) => ({ default: m.GalleryHistoryPage })));
const PollDetailPage = lazy(() => import('./pages/PollDetailPage').then((m) => ({ default: m.PollDetailPage })));
const ExpenseRequestsPage = lazy(() => import('./pages/ExpenseRequestsPage').then((m) => ({ default: m.ExpenseRequestsPage })));
const FinancePage = lazy(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const FirstSetupPage = lazy(() => import('./pages/FirstSetupPage').then((m) => ({ default: m.FirstSetupPage })));
const FundDetailPage = lazy(() => import('./pages/FundDetailPage').then((m) => ({ default: m.FundDetailPage })));
const InventoryBuyListPage = lazy(() => import('./pages/InventoryBuyListPage').then((m) => ({ default: m.InventoryBuyListPage })));
const InventoryIssuesPage = lazy(() => import('./pages/InventoryIssuesPage').then((m) => ({ default: m.InventoryIssuesPage })));
const InventoryItemDetailPage = lazy(() => import('./pages/InventoryItemDetailPage').then((m) => ({ default: m.InventoryItemDetailPage })));
const InventoryPage = lazy(() => import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const MeetingDetailPage = lazy(() => import('./pages/MeetingDetailPage').then((m) => ({ default: m.MeetingDetailPage })));
const MemberProfilePage = lazy(() => import('./pages/MemberProfilePage').then((m) => ({ default: m.MemberProfilePage })));
const MembersPage = lazy(() => import('./pages/MembersPage').then((m) => ({ default: m.MembersPage })));
const NoticeDetailPage = lazy(() => import('./pages/NoticeDetailPage').then((m) => ({ default: m.NoticeDetailPage })));
const NoticesMeetingsPage = lazy(() => import('./pages/NoticesMeetingsPage').then((m) => ({ default: m.NoticesMeetingsPage })));
const PendingApprovalPage = lazy(() => import('./pages/PendingApprovalPage').then((m) => ({ default: m.PendingApprovalPage })));
const PendingDecisionsPage = lazy(() => import('./pages/PendingDecisionsPage').then((m) => ({ default: m.PendingDecisionsPage })));
const DataDeletionPage = lazy(() => import('./pages/DataDeletionPage').then((m) => ({ default: m.DataDeletionPage })));
const NewsFeedPage = lazy(() => import('./pages/NewsFeedPage').then((m) => ({ default: m.NewsFeedPage })));
const PortalHomePage = lazy(() => import('./pages/PortalHomePage').then((m) => ({ default: m.PortalHomePage })));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SignupPage = lazy(() => import('./pages/SignupPage').then((m) => ({ default: m.SignupPage })));
const AidCaseDetailPage = lazy(() => import('./pages/AidCaseDetailPage').then((m) => ({ default: m.AidCaseDetailPage })));
const BloodDonorDetailPage = lazy(() => import('./pages/BloodDonorDetailPage').then((m) => ({ default: m.BloodDonorDetailPage })));
const SocialActivityDetailPage = lazy(() => import('./pages/SocialActivityDetailPage').then((m) => ({ default: m.SocialActivityDetailPage })));
const SocialHomePage = lazy(() => import('./pages/SocialHomePage').then((m) => ({ default: m.SocialHomePage })));
const SportsMatchDetailPage = lazy(() => import('./pages/SportsMatchDetailPage').then((m) => ({ default: m.SportsMatchDetailPage })));
const SportsPage = lazy(() => import('./pages/SportsPage').then((m) => ({ default: m.SportsPage })));
const SportsPlayerProfilePage = lazy(() => import('./pages/SportsPlayerProfilePage').then((m) => ({ default: m.SportsPlayerProfilePage })));
const SportsTeamDetailPage = lazy(() => import('./pages/SportsTeamDetailPage').then((m) => ({ default: m.SportsTeamDetailPage })));
const TournamentDetailPage = lazy(() => import('./pages/TournamentDetailPage').then((m) => ({ default: m.TournamentDetailPage })));
const TournamentFixtureDetailPage = lazy(() => import('./pages/TournamentFixtureDetailPage').then((m) => ({ default: m.TournamentFixtureDetailPage })));
const TournamentsPage = lazy(() => import('./pages/TournamentsPage').then((m) => ({ default: m.TournamentsPage })));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage').then((m) => ({ default: m.UserProfilePage })));
const BirthdaysPage = lazy(() => import('./pages/BirthdaysPage').then((m) => ({ default: m.BirthdaysPage })));
const CardVerifyScannerPage = lazy(() => import('./pages/CardVerifyScannerPage').then((m) => ({ default: m.CardVerifyScannerPage })));
const MemberApplicationsPage = lazy(() => import('./pages/MemberApplicationsPage').then((m) => ({ default: m.MemberApplicationsPage })));
const MemberCardPage = lazy(() => import('./pages/MemberCardPage').then((m) => ({ default: m.MemberCardPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const PublicApplicationPage = lazy(() => import('./pages/PublicApplicationPage').then((m) => ({ default: m.PublicApplicationPage })));
const PublicVerifyIndexPage = lazy(() => import('./pages/PublicVerifyIndexPage').then((m) => ({ default: m.PublicVerifyIndexPage })));
const PublicVerifyPage = lazy(() => import('./pages/PublicVerifyPage').then((m) => ({ default: m.PublicVerifyPage })));
const CreateClubPage = lazy(() => import('./pages/CreateClubPage').then((m) => ({ default: m.CreateClubPage })));
const ClubSlugPublicPage = lazy(() => import('./pages/ClubSlugPublicPage').then((m) => ({ default: m.ClubSlugPublicPage })));
const JoinClubPage = lazy(() => import('./pages/JoinClubPage').then((m) => ({ default: m.JoinClubPage })));
const TenantClubWorkspacePage = lazy(() => import('./pages/TenantClubWorkspacePage').then((m) => ({ default: m.TenantClubWorkspacePage })));
const SuperAdminLoginPage = lazy(() => import('./pages/SuperAdminLoginPage').then((m) => ({ default: m.SuperAdminLoginPage })));
const SuperAdminDashboardPage = lazy(() => import('./pages/SuperAdminDashboardPage').then((m) => ({ default: m.SuperAdminDashboardPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AttendanceCheckInPage = lazy(() => import('./pages/AttendanceCheckInPage').then((m) => ({ default: m.AttendanceCheckInPage })));
const MemberDirectoryPrintPage = lazy(() => import('./pages/MemberDirectoryPrintPage').then((m) => ({ default: m.MemberDirectoryPrintPage })));
const DocumentVaultPage = lazy(() => import('./pages/DocumentVaultPage').then((m) => ({ default: m.DocumentVaultPage })));
const CommitteeHistoryPage = lazy(() => import('./pages/CommitteeHistoryPage').then((m) => ({ default: m.CommitteeHistoryPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const PermissionsMatrixPage = lazy(() => import('./pages/PermissionsMatrixPage').then((m) => ({ default: m.PermissionsMatrixPage })));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage').then((m) => ({ default: m.AuditLogPage })));
const BackupExportPage = lazy(() => import('./pages/BackupExportPage').then((m) => ({ default: m.BackupExportPage })));
const PublicPageSettingsPage = lazy(() => import('./pages/PublicPageSettingsPage').then((m) => ({ default: m.PublicPageSettingsPage })));
const CalendarPlannerPage = lazy(() => import('./pages/CalendarPlannerPage').then((m) => ({ default: m.CalendarPlannerPage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const FundraisingPage = lazy(() => import('./pages/FundraisingPage').then((m) => ({ default: m.FundraisingPage })));
const AchievementsLeaderboardPage = lazy(() => import('./pages/AchievementsLeaderboardPage').then((m) => ({ default: m.AchievementsLeaderboardPage })));
const ClubAssetsPage = lazy(() => import('./pages/ClubAssetsPage').then((m) => ({ default: m.ClubAssetsPage })));
const AlumniDirectoryPage = lazy(() => import('./pages/AlumniDirectoryPage').then((m) => ({ default: m.AlumniDirectoryPage })));
const VolunteerRosterPage = lazy(() => import('./pages/VolunteerRosterPage').then((m) => ({ default: m.VolunteerRosterPage })));
const InsightsAnalyticsPage = lazy(() => import('./pages/InsightsAnalyticsPage').then((m) => ({ default: m.InsightsAnalyticsPage })));
const HelpSetupPage = lazy(() => import('./pages/HelpSetupPage').then((m) => ({ default: m.HelpSetupPage })));
const LibraryPage = lazy(() => import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage })));
const CertificatesIdPage = lazy(() => import('./pages/CertificatesIdPage').then((m) => ({ default: m.CertificatesIdPage })));
const AnnualReportPage = lazy(() => import('./pages/AnnualReportPage').then((m) => ({ default: m.AnnualReportPage })));
const SponsorCrmPage = lazy(() => import('./pages/SponsorCrmPage').then((m) => ({ default: m.SponsorCrmPage })));
const TrainingCoursesPage = lazy(() => import('./pages/TrainingCoursesPage').then((m) => ({ default: m.TrainingCoursesPage })));
const ReliefCoordinationPage = lazy(() => import('./pages/ReliefCoordinationPage').then((m) => ({ default: m.ReliefCoordinationPage })));
const ConstitutionPage = lazy(() => import('./pages/ConstitutionPage').then((m) => ({ default: m.ConstitutionPage })));

function RoleRouteGuard({ children }: { children: React.ReactNode }) {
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
    return <AccessDeniedPage pathname={location.pathname} />;
  }
  return <>{children}</>;
}

function DemoEntryRedirect() {
  const location = useLocation();
  useEffect(() => {
    const target =
      location.pathname === '/demo' || location.pathname === '/demo/'
        ? '/demo/home'
        : `${location.pathname}${location.search}${location.hash}`;
    window.location.replace(target);
  }, [location.pathname, location.search, location.hash]);
  return <AppLoading />;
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
  if (path === '/demo' || path.startsWith('/demo/')) {
    return <DemoEntryRedirect />;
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
                              <ClubWorkspaceRoutes
                                showToast={showToast}
                                toast={toast}
                                onDismissToast={() => setToast(null)}
                                gateNotice={gateNotice}
                                clearGateNotice={clearGateNotice}
                                rootElement={<ApprovedEntryRedirect />}
                              />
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

function ClubWorkspaceRoutes({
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
  rootElement?: React.ReactNode;
}) {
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
        <Suspense fallback={<TabSkeleton />}>
          <Routes>
            <Route path="/" element={rootElement || <Navigate to="/home" replace />} />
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
              <Route path="/constitution" element={<ConstitutionPage onToast={showToast} />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </RoleRouteGuard>
        <Toast toast={toast} onDismiss={onDismissToast} />
      </AppShell>
  );
}

function DemoWorkspaceShell() {
  const { demoEnabled, triggerReadOnly, exitDemo } = useDemoMode();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showDemoToast = useCallback(
    (_type: 'success' | 'error', _text: string) => {
      triggerReadOnly();
    },
    [triggerReadOnly],
  );

  if (!demoEnabled) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F6] p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#10231C]/10 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-[#10231C]">ডেমো মোড বর্তমানে বন্ধ আছে</h1>
          <button
            type="button"
            onClick={() => exitDemo('/')}
            className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#064E3B] px-5 text-sm font-bold text-white hover:bg-[#065F46]"
          >
            হোম পেজে ফিরুন
          </button>
        </div>
      </div>
    );
  }

  return (
    <DemoProviders>
      <ClubWorkspaceRoutes
        showToast={showDemoToast}
        toast={toast}
        onDismissToast={() => setToast(null)}
      />
    </DemoProviders>
  );
}

function resetScrollToTopInstant() {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  const mainEl = document.querySelector('main');
  if (mainEl) {
    mainEl.scrollTop = 0;
  }
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    try {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
    } catch {
      /* ignore */
    }
  }, []);

  useLayoutEffect(() => {
    if (hash) return;
    resetScrollToTopInstant();
    const rafId = window.requestAnimationFrame(() => {
      resetScrollToTopInstant();
    });
    const timerId = window.setTimeout(() => {
      resetScrollToTopInstant();
    }, 60);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [pathname, hash]);

  return null;
}

export default function App() {
  const isDemoPath =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/demo' || window.location.pathname.startsWith('/demo/'));

  if (isDemoPath) {
    return (
      <ErrorBoundary>
        <div className="bg-glow-emerald" aria-hidden="true" />
        <div className="bg-glow-sky" aria-hidden="true" />
        <OfflineIndicator />
        <GlobalReportPrintPortal />
        <BrowserRouter basename="/demo">
          <ScrollToTop />
          <DemoModeProvider>
            <Suspense fallback={<AppLoading />}>
              <DemoWorkspaceShell />
            </Suspense>
          </DemoModeProvider>
        </BrowserRouter>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="bg-glow-emerald" aria-hidden="true" />
      <div className="bg-glow-sky" aria-hidden="true" />
      <OfflineIndicator />
      <GlobalReportPrintPortal />
      <BrowserRouter>
        <ScrollToTop />
        <AuthProvider>
          <SettingsProvider>
            <PlatformProvider>
              <PresenceProvider>
                <Suspense fallback={<AppLoading />}>
                  <AppRoutes />
                </Suspense>
              </PresenceProvider>
            </PlatformProvider>
          </SettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
