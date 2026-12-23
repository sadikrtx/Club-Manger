import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLoading } from './components/AppLoading';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Toast, type ToastMessage } from './components/Toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CardApplicationProvider } from './context/CardApplicationContext';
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
import { AccountStatus, ClubRole } from './types/club';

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
];

function isSafeInternalPath(path: string | null): path is string {
  return Boolean(
    path &&
      path.startsWith('/') &&
      !path.startsWith('//') &&
      path !== '/login' &&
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
  const isProtected = KNOWN_PROTECTED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );

  if (isProtected) {
    const encoded = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${encoded}&reason=auth`} replace />;
  }
  return <NotFoundPage />;
}

function ApprovedEntryRedirect() {
  const location = useLocation();
  const target = getRedirectTarget(location.search);

  useEffect(() => {
    try {
      sessionStorage.removeItem('bgsc_next_path');
    } catch {
      // ignore
    }
  }, []);

  if (target && target !== '/' && target !== '/admin' && target !== '/app' && target !== '/dashboard') {
    return <Navigate to={target} replace />;
  }
  return <Navigate to="/home" replace />;
}

function AppRoutes() {
  const { firebaseUser, profile, authReady, needsFirstSetup } = useAuth();
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  if (!authReady) {
    return <AppLoading />;
  }

  // Signed-out users: landing, login, signup, forgot-password, public QR verify & public application
  if (!firebaseUser) {
    return (
      <>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/verify" element={<PublicVerifyIndexPage />} />
          <Route path="/verify/:token" element={<PublicVerifyPage />} />
          <Route path="/apply" element={<PublicApplicationPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="*" element={<AuthGateFallback />} />
        </Routes>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // First-ever setup (permanently closes once a president exists)
  if (needsFirstSetup) {
    return (
      <>
        <Routes>
          <Route path="/setup" element={<FirstSetupPage />} />
          <Route path="*" element={<Navigate to="/setup" replace />} />
        </Routes>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const isApproved =
    profile?.status === AccountStatus.APPROVED && Boolean(profile.role);

  // Pending or rejected users: isolated strictly to waiting screen (no club data, no bottom nav)
  if (!isApproved) {
    return (
      <>
        <Routes>
          <Route path="/verify" element={<PublicVerifyIndexPage />} />
          <Route path="/verify/:token" element={<PublicVerifyPage />} />
          <Route path="/apply" element={<PublicApplicationPage />} />
          <Route path="/pending" element={<PendingApprovalPage />} />
          <Route path="*" element={<Navigate to="/pending" replace />} />
        </Routes>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const isPresident = profile?.role === ClubRole.PRESIDENT;

  // Approved users: URL-backed sections preserving exact screen on reload
  return (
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
            <Routes>
              <Route path="/" element={<ApprovedEntryRedirect />} />
              <Route path="/login" element={<ApprovedEntryRedirect />} />
              <Route path="/signup" element={<ApprovedEntryRedirect />} />
              <Route path="/admin" element={<Navigate to="/home" replace />} />
              <Route path="/app" element={<Navigate to="/home" replace />} />
              <Route path="/dashboard" element={<Navigate to="/home" replace />} />
              <Route path="/verify" element={<PublicVerifyIndexPage />} />
              <Route path="/verify/:token" element={<PublicVerifyPage />} />
              <Route path="/apply" element={<PublicApplicationPage />} />
              <Route path="/home" element={<HomePage />} />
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
                element={
                  isPresident ? (
                    <ApprovalsPage onToast={showToast} />
                  ) : (
                    <Navigate to="/home" replace />
                  )
                }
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
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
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
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <div className="bg-glow-emerald" aria-hidden="true" />
      <div className="bg-glow-sky" aria-hidden="true" />
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
