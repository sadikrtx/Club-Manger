import type { Timestamp } from 'firebase/firestore';
import { ClubRole } from '../../types/club';
import type { ClubRecord, TenantMember } from '../../types/platform';

export type TenantTab =
  | 'home'
  | 'feed'
  | 'card'
  | 'calendar'
  | 'tasks'
  | 'chat'
  | 'notifications'
  | 'members'
  | 'finance'
  | 'fundraising'
  | 'sponsors'
  | 'attendance'
  | 'alumni'
  | 'notices'
  | 'events'
  | 'volunteers'
  | 'sports'
  | 'social'
  | 'relief'
  | 'training'
  | 'gallery'
  | 'achievements'
  | 'elections'
  | 'polls'
  | 'vault'
  | 'constitution'
  | 'certificates'
  | 'assets'
  | 'library'
  | 'insights'
  | 'approvals'
  | 'applications'
  | 'publicPage'
  | 'network'
  | 'clubProfile'
  | 'help'
  | 'settings'
  | 'access'
  // Backward-compatible quick-link aliases
  | 'meetings'
  | 'tournaments'
  | 'inventory'
  | 'committee'
  | 'tools';

export interface TenantMeeting {
  id: string;
  clubId: string;
  title: string;
  agenda: string;
  date: string;
  time: string;
  place: string;
  audience: 'all' | 'committee';
  status: 'scheduled' | 'completed' | 'cancelled';
  minutesText?: string;
  rsvps?: Record<string, 'going' | 'not_going'>;
  attendanceMemberIds?: string[];
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantEvent {
  id: string;
  clubId: string;
  title: string;
  description: string;
  date: string;
  venue: string;
  budget: number;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  volunteers?: Array<{ uid: string; name: string }>;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantSportMatch {
  id: string;
  clubId: string;
  sportType: string;
  title: string;
  teamA: string;
  teamB: string;
  scoreA: string;
  scoreB: string;
  date: string;
  venue: string;
  status: 'upcoming' | 'completed' | 'cancelled';
  resultSummary: string;
  manOfMatch?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantTournamentTeam {
  id: string;
  name: string;
  captain: string;
}

export interface TenantTournamentFixture {
  id: string;
  teamA: string;
  teamB: string;
  scoreA: string;
  scoreB: string;
  date: string;
  completed: boolean;
}

export interface TenantTournament {
  id: string;
  clubId: string;
  name: string;
  sportType: string;
  format: 'league' | 'knockout';
  startDate: string;
  status: 'upcoming' | 'ongoing' | 'completed';
  championTeam?: string;
  teams: TenantTournamentTeam[];
  fixtures: TenantTournamentFixture[];
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantInventoryIssueRecord {
  id: string;
  memberName: string;
  memberId?: string;
  qty: number;
  issueDate: string;
  dueDate?: string;
  returnedDate?: string;
  returned: boolean;
}

export interface TenantInventoryItem {
  id: string;
  clubId: string;
  name: string;
  category: string;
  qtyTotal: number;
  qtyRepair: number;
  qtyDamaged: number;
  qtyIssued: number;
  minStock: number;
  location: string;
  issuedToNote: string;
  photoDataUrl?: string;
  issueRecords?: TenantInventoryIssueRecord[];
  archived: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantSocialRecord {
  id: string;
  clubId: string;
  kind: 'activity' | 'blood_need' | 'aid_case';
  title: string;
  description: string;
  location: string;
  date: string;
  bloodGroup?: string;
  urgency?: 'normal' | 'urgent';
  contactPhone?: string;
  targetAmount?: number;
  status: 'open' | 'completed' | 'closed';
  volunteers?: Array<{ uid: string; name: string }>;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantVoteOption {
  id: string;
  label: string;
  sublabel?: string;
}

export interface TenantElectionOrPoll {
  id: string;
  clubId: string;
  kind: 'election' | 'poll';
  title: string;
  description: string;
  endDate: string;
  status: 'open' | 'closed' | 'published';
  options: TenantVoteOption[];
  votes: Record<string, string>; // uid -> optionId
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantGalleryItem {
  id: string;
  clubId: string;
  album: string;
  caption: string;
  imageDataUrl: string;
  kind: 'photo' | 'history';
  year?: string;
  status: 'approved' | 'pending' | 'archived';
  uploadedBy: string;
  uploadedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantExpenseRequest {
  id: string;
  clubId: string;
  title: string;
  amount: number;
  category: string;
  fundId: string;
  reason: string;
  date: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  rejectReason?: string;
  requestedBy: string;
  requestedByName: string;
  requestedByRole: string;
  reviewedBy?: string;
  reviewedByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantSectionSharedProps {
  club: ClubRecord;
  uid: string;
  userName: string;
  userRole: ClubRole;
  isReadOnly: boolean;
  accessCan?: {
    view: boolean;
    create: boolean;
    edit: boolean;
    approve?: boolean;
    delete: boolean;
  };
  members: TenantMember[];
  showNotice: (type: 'success' | 'error', text: string) => void;
}

const LEADERSHIP_TABS: TenantTab[] = ['sponsors', 'certificates', 'insights'];
const MANAGER_TABS: TenantTab[] = ['applications', 'publicPage'];

export function canSeeTenantTab(
  tab: TenantTab,
  role: ClubRole,
  _isCommitteeView = false,
): boolean {
  const isPresident = role === ClubRole.PRESIDENT;
  const isManager = isPresident || role === ClubRole.GENERAL_SECRETARY;
  const isCoreOrVp =
    isPresident ||
    role === ClubRole.GENERAL_SECRETARY ||
    role === ClubRole.CASHIER ||
    role === ClubRole.SPORTS_SECRETARY ||
    role === ClubRole.SOCIAL_WELFARE_SECRETARY ||
    role === ClubRole.VICE_PRESIDENT;
  const isCommitteeMember =
    isCoreOrVp ||
    role === ClubRole.JOINT_SECRETARY ||
    role === ClubRole.ASSISTANT_SECRETARY ||
    role === ClubRole.EXECUTIVE_MEMBER;

  if (tab === 'card') {
    return role === ClubRole.MEMBER || !isCommitteeMember;
  }
  if (tab === 'approvals' || tab === 'access') {
    return isPresident;
  }
  if (MANAGER_TABS.includes(tab)) {
    return isManager;
  }
  if (LEADERSHIP_TABS.includes(tab)) {
    return isCoreOrVp;
  }
  if (tab === 'members') {
    return true;
  }
  if (tab === 'tools') {
    return isCommitteeMember;
  }
  return true;
}
