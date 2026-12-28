import { ClubQuickLinksRow } from '../components/ClubQuickLinks';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { OWNER_CLUB_ID } from '../types/platform';
import { CashierDashboard } from './dashboards/CashierDashboard';
import { GeneralSecretaryDashboard } from './dashboards/GeneralSecretaryDashboard';
import { MemberDashboard } from './dashboards/MemberDashboard';
import { PresidentDashboard } from './dashboards/PresidentDashboard';
import { SocialWelfareSecretaryDashboard } from './dashboards/SocialWelfareSecretaryDashboard';
import { SportsSecretaryDashboard } from './dashboards/SportsSecretaryDashboard';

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
      {renderDashboard()}
    </div>
  );
}
