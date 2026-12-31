import { Suspense, lazy } from 'react';
import { TabSkeleton } from '../components/AppLoading';
import { ClubQuickLinksRow } from '../components/ClubQuickLinks';
import { PWAInstallBanner } from '../components/PWAInstallBanner';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { OWNER_CLUB_ID } from '../types/platform';

const CashierDashboard = lazy(() =>
  import('./dashboards/CashierDashboard').then((m) => ({ default: m.CashierDashboard })),
);
const GeneralSecretaryDashboard = lazy(() =>
  import('./dashboards/GeneralSecretaryDashboard').then((m) => ({
    default: m.GeneralSecretaryDashboard,
  })),
);
const MemberDashboard = lazy(() =>
  import('./dashboards/MemberDashboard').then((m) => ({ default: m.MemberDashboard })),
);
const PresidentDashboard = lazy(() =>
  import('./dashboards/PresidentDashboard').then((m) => ({ default: m.PresidentDashboard })),
);
const SocialWelfareSecretaryDashboard = lazy(() =>
  import('./dashboards/SocialWelfareSecretaryDashboard').then((m) => ({
    default: m.SocialWelfareSecretaryDashboard,
  })),
);
const SportsSecretaryDashboard = lazy(() =>
  import('./dashboards/SportsSecretaryDashboard').then((m) => ({
    default: m.SportsSecretaryDashboard,
  })),
);

export function HomePage() {
  const { profile, clubProfile, pendingCount } = useAuth();
  const { effectiveRole, archetype } = useRoleView();
  if (!profile) return null;

  const renderDashboard = () => {
    switch (archetype) {
      case 'president':
        return (
          <PresidentDashboard
            profile={profile}
            clubProfile={clubProfile}
            pendingCount={pendingCount}
            effectiveRole={effectiveRole}
          />
        );
      case 'secretary':
        return (
          <GeneralSecretaryDashboard
            profile={profile}
            clubProfile={clubProfile}
            effectiveRole={effectiveRole}
          />
        );
      case 'cashier':
        return <CashierDashboard profile={profile} clubProfile={clubProfile} />;
      case 'sports':
        return (
          <SportsSecretaryDashboard
            profile={profile}
            clubProfile={clubProfile}
            effectiveRole={effectiveRole}
          />
        );
      case 'social':
        return (
          <SocialWelfareSecretaryDashboard
            profile={profile}
            clubProfile={clubProfile}
          />
        );
      case 'member':
      default:
        return (
          <MemberDashboard
            profile={profile}
            clubProfile={clubProfile}
            effectiveRole={effectiveRole}
          />
        );
    }
  };

  return (
    <div className="space-y-4">
      <ClubQuickLinksRow clubId={OWNER_CLUB_ID} />
      <Suspense fallback={<TabSkeleton />}>{renderDashboard()}</Suspense>
      <PWAInstallBanner offsetBottomNav />
    </div>
  );
}
