import { useAuth } from '../context/AuthContext';
import { ClubRole } from '../types/club';
import {
  CashierDashboard,
  GeneralSecretaryDashboard,
  MemberDashboard,
  PresidentDashboard,
  SocialWelfareSecretaryDashboard,
  SportsSecretaryDashboard,
} from './RoleDashboards';

export function HomePage() {
  const { profile, clubProfile, clubLogoUrl, pendingCount } = useAuth();
  if (!profile) return null;

  const shared = { profile, clubProfile, clubLogoUrl };

  switch (profile.role) {
    case ClubRole.PRESIDENT:
      return <PresidentDashboard {...shared} pendingCount={pendingCount} />;
    case ClubRole.GENERAL_SECRETARY:
      return <GeneralSecretaryDashboard {...shared} />;
    case ClubRole.CASHIER:
      return <CashierDashboard {...shared} />;
    case ClubRole.SPORTS_SECRETARY:
      return <SportsSecretaryDashboard {...shared} />;
    case ClubRole.SOCIAL_WELFARE_SECRETARY:
      return <SocialWelfareSecretaryDashboard {...shared} />;
    case ClubRole.MEMBER:
    default:
      return <MemberDashboard {...shared} />;
  }
}
