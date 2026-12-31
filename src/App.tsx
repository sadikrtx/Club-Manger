import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, ShieldOff, Wrench } from 'lucide-react';
import { AppLoading } from './components/AppLoading';
import { AuthGateSkeleton, type AuthShellVariant } from './components/AuthDesktopShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalReportPrintPortal } from './components/ReportPrintPortal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { Toast, type ToastMessage } from './components/Toast';
import { AuthProvider, isCleanLogoutActive, useAuth } from './context/AuthContext';
import { hasSessionExpiredNotice, touchAccountSession } from './lib/sessionLifecycle';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { PresenceProvider } from './context/PresenceContext';
import { SettingsProvider } from './context/SettingsContext';
import { LandingPage } from './pages/LandingPage';
import { AccountStatus, COMMITTEE_ROLES, ClubRole } from './types/club';

const AuthenticatedClubShell = lazy(() =>
  import('./AuthenticatedClubShell').then((m) => ({ default: m.AuthenticatedClubShell })),
);
const DemoWorkspaceEntry = lazy(() =>
  import('./demo/DemoWorkspaceEntry').then((m) => ({ default: m.DemoWorkspaceEntry })),
);
const FirstLoginPasswordGate = lazy(() =>
  import('./components/FirstLoginPasswordGate').then((m) => ({
    default: m.FirstLoginPasswordGate,
  })),
);

const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage').then((m) => ({ default: m.SignupPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const JoinClubPage = lazy(() =>
  import('./pages/JoinClubPage').then((m) => ({ default: m.JoinClubPage })),
);
const CreateClubPage = lazy(() =>
  import('./pages/CreateClubPage').then((m) => ({ default: m.CreateClubPage })),
);
const ClubSlugPublicPage = lazy(() =>
  import('./pages/ClubSlugPublicPage').then((m) => ({ default: m.ClubSlugPublicPage })),
);
const PublicApplicationPage = lazy(() =>
  import('./pages/PublicApplicationPage').then((m) => ({ default: m.PublicApplicationPage })),
);
const PublicVerifyIndexPage = lazy(() =>
  import('./pages/PublicVerifyIndexPage').then((m) => ({ default: m.PublicVerifyIndexPage })),
);
const PublicVerifyPage = lazy(() =>
  import('./pages/PublicVerifyPage').then((m) => ({ default: m.PublicVerifyPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const DataDeletionPage = lazy(() =>
  import('./pages/DataDeletionPage').then((m) => ({ default: m.DataDeletionPage })),
);
const PortalHomePage = lazy(() =>
  import('./pages/PortalHomePage').then((m) => ({ default: m.PortalHomePage })),
);
const PendingApprovalPage = lazy(() =>
  import('./pages/PendingApprovalPage').then((m) => ({ default: m.PendingApprovalPage })),
);
const TenantClubWorkspacePage = lazy(() =>
  import('./pages/TenantClubWorkspacePage').then((m) => ({ default: m.TenantClubWorkspacePage })),
);
const FirstSetupPage = lazy(() =>
  import('./pages/FirstSetupPage').then((m) => ({ default: m.FirstSetupPage })),
);
const NewsFeedPage = lazy(() =>
  import('./pages/NewsFeedPage').then((m) => ({ default: m.NewsFeedPage })),
);
const UserProfilePage = lazy(() =>
  import('./pages/UserProfilePage').then((m) => ({ default: m.UserProfilePage })),
);
const SuperAdminLoginPage = lazy(() =>
  import('./pages/SuperAdminLoginPage').then((m) => ({ default: m.SuperAdminLoginPage })),
);
const SuperAdminDashboardPage = lazy(() =>
  import('./pages/SuperAdminDashboardPage').then((m) => ({ default: m.SuperAdminDashboardPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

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
    const reason = hasSessionExpiredNotice() ? 'expired' : 'auth';
    return <Navigate to={`/login?next=${encoded}&reason=${reason}`} replace />;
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

function isNonBlockingPublicRoute(path: string): boolean {
  return (
    path === '/' ||
    path === '/pricing' ||
    path === '/privacy' ||
    path === '/data-deletion' ||
    path === '/verify' ||
    path.startsWith('/verify/') ||
    path === '/apply' ||
    path === '/join' ||
    path === '/create-club' ||
    path === '/create-club/register' ||
    path === '/admin-login' ||
    path.startsWith('/c/')
  );
}

function AppRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const { firebaseUser, profile, authReady, needsFirstSetup, gateNotice, clearGateNotice, logout } = useAuth();
  const {
    memberships,
    pendingMemberships,
    membershipsLoaded,
    membershipsError,
    retryMemberships,
    activeClubId,
    isOwnerClubActive,
    isSuperAdmin,
    platformReady,
    platformSettings,
  } = usePlatform();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [clearedMustChangeIds, setClearedMustChangeIds] = useState<string[]>([]);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const path = location.pathname;

  // Slide active user's 3-day session forward on route navigation (throttled to 60s)
  useEffect(() => {
    if (firebaseUser?.uid) {
      touchAccountSession(firebaseUser.uid);
    }
  }, [firebaseUser?.uid, path]);

  const isPortalBrowse =
    path === '/portal' && new URLSearchParams(location.search).get('browse') === '1';
  const allowInstantPublicRender =
    isNonBlockingPublicRenderPath(path) && !(path === '/' && Boolean(firebaseUser));

  if (!allowInstantPublicRender && (!authReady || (firebaseUser && !platformReady && !membershipsError))) {
    const gateSkeleton = getAuthGateSkeletonVariant(path);
    return gateSkeleton ? <AuthGateSkeleton variant={gateSkeleton} /> : <AppLoading />;
  }

  // Never dump an active member onto /portal when the membership query failed or timed out
  if (
    firebaseUser &&
    membershipsError &&
    !allowInstantPublicRender &&
    path !== '/admin-login' &&
    path !== '/admin' &&
    !path.startsWith('/admin/') &&
    path !== '/login' &&
    path !== '/signup' &&
    path !== '/forgot-password'
  ) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F3F7F5] p-4 dark:bg-[#06130F]">
        <div className="glass-surface w-full max-w-md space-y-4 rounded-[28px] p-6 text-center shadow-xl">
          <h1 className="text-xl font-bold text-[#10231C] dark:text-white">
            ক্লাব তথ্য লোড করা যায়নি
          </h1>
          <p className="text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
            নেটওয়ার্ক সমস্যার কারণে আপনার ক্লাব সদস্যপদ যাচাই করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।
          </p>
          <button
            type="button"
            onClick={() => retryMemberships()}
            className="tap-scale inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46]"
          >
            পুনরায় চেষ্টা করুন
          </button>
        </div>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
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
  if (path === '/admin' || path.startsWith('/admin/')) {
    return (
      <>
        <SuperAdminDashboardPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }
  if (platformSettings.maintenanceMode && !isSuperAdmin) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F3F7F5] p-4 dark:bg-[#06130F]">
        <div className="glass-surface w-full max-w-md space-y-4 rounded-[28px] p-6 text-center shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <Wrench className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#10231C] dark:text-white">
              সাময়িক রক্ষণাবেক্ষণ চলছে
            </h1>
            <p className="text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
              {platformSettings.maintenanceMessage || 'সিস্টেম উন্নত করার কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'}
            </p>
          </div>
          <div className="pt-1">
            <a
              href="/admin-login"
              className="text-xs font-semibold text-[#059669] hover:underline dark:text-emerald-400"
            >
              অ্যাডমিন লগইন
            </a>
          </div>
        </div>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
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

  // Signed-out users (or instant `/` render before Firebase auth checks out as anonymous)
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

  // Explicit legacy first-setup route only
  if (path === '/setup' && needsFirstSetup) {
    return (
      <>
        <FirstSetupPage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Disabled account screen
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

  // Mandatory first-login password change gate for invited accounts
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

  // Tenant-only users (active membership in one or more clubs, no Banbaria owner profile)
  if (!isApproved && memberships.length > 0) {
    if (path === '/portal' && !isPortalBrowse) {
      return <Navigate to="/club-app" replace />;
    }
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

  // New or pending/rejected users with zero active clubs (only after authoritative membership query resolves)
  if (!isApproved) {
    if (!membershipsLoaded) {
      return <AppLoading />;
    }
    const hasPendingOrRejected =
      pendingMemberships.length > 0 ||
      profile?.status === AccountStatus.REJECTED ||
      (profile?.status === AccountStatus.PENDING && Boolean(profile?.requestedRole));

    if (isSuperAdmin && !hasPendingOrRejected && path === '/') {
      return <Navigate to="/admin" replace />;
    }

    const defaultEntry = hasPendingOrRejected ? '/pending' : '/portal';
    if (path === '/portal' && hasPendingOrRejected && !isPortalBrowse) {
      return <Navigate to="/pending" replace />;
    }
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

  // Approved member sitting on /portal without deliberately browsing → self-correct back to own club
  if (path === '/portal') {
    if (!isPortalBrowse) {
      const targetHome = activeClubId && !isOwnerClubActive ? '/club-app' : '/home';
      return <Navigate to={targetHome} replace />;
    }
    return (
      <>
        <PortalHomePage />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (path === '/pending') {
    const targetHome = activeClubId && !isOwnerClubActive ? '/club-app' : '/home';
    return <Navigate to={targetHome} replace />;
  }

  // Switched tenant club workspace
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

  // Approved owner-club workspace: lazily mounts all workspace providers & keep-alive tabs
  return (
    <AuthenticatedClubShell
      showToast={showToast}
      toast={toast}
      onDismissToast={() => setToast(null)}
      gateNotice={gateNotice}
      clearGateNotice={clearGateNotice}
      rootElement={<ApprovedEntryRedirect />}
    />
  );
}

function isNonBlockingPublicRenderPath(path: string): boolean {
  return isNonBlockingPublicRoute(path);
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
    if (pathname.startsWith('/chat/')) return;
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
        <PWAUpdateBanner />
        <GlobalReportPrintPortal />
        <BrowserRouter basename="/demo">
          <ScrollToTop />
          <Suspense fallback={<AppLoading />}>
            <DemoWorkspaceEntry />
          </Suspense>
        </BrowserRouter>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="bg-glow-emerald" aria-hidden="true" />
      <div className="bg-glow-sky" aria-hidden="true" />
      <OfflineIndicator />
      <PWAUpdateBanner />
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
