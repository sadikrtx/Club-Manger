import { ClubRole, COMMITTEE_ROLES } from '../types/club';
import type { UserProfile } from '../types/club';

export type DashboardArchetype =
  | 'president'
  | 'secretary'
  | 'cashier'
  | 'sports'
  | 'social'
  | 'member';

/**
 * Maps every ClubRole (all 10 roles) to its nearest dedicated dashboard archetype.
 * Assistant/custom roles inherit their nearest dashboard with only their permitted actions.
 */
export function getDashboardArchetype(role: ClubRole): DashboardArchetype {
  switch (role) {
    case ClubRole.PRESIDENT:
    case ClubRole.VICE_PRESIDENT:
      return 'president';
    case ClubRole.GENERAL_SECRETARY:
    case ClubRole.JOINT_SECRETARY:
    case ClubRole.ASSISTANT_SECRETARY:
      return 'secretary';
    case ClubRole.CASHIER:
      return 'cashier';
    case ClubRole.SPORTS_SECRETARY:
      return 'sports';
    case ClubRole.SOCIAL_WELFARE_SECRETARY:
      return 'social';
    case ClubRole.EXECUTIVE_MEMBER:
    case ClubRole.MEMBER:
    default:
      return 'member';
  }
}

export function isCommitteeRole(role: ClubRole): boolean {
  return COMMITTEE_ROLES.includes(role);
}

export function isPresidentOnly(role: ClubRole): boolean {
  return role === ClubRole.PRESIDENT;
}

export function isManagerRole(role: ClubRole): boolean {
  return role === ClubRole.PRESIDENT || role === ClubRole.GENERAL_SECRETARY;
}

export function isFinanceManagerRole(role: ClubRole): boolean {
  return role === ClubRole.PRESIDENT || role === ClubRole.CASHIER;
}

export function isCoreCommitteeRole(role: ClubRole): boolean {
  return [
    ClubRole.PRESIDENT,
    ClubRole.GENERAL_SECRETARY,
    ClubRole.CASHIER,
    ClubRole.SPORTS_SECRETARY,
    ClubRole.SOCIAL_WELFARE_SECRETARY,
  ].includes(role);
}

export function isExpenseRequesterRole(role: ClubRole): boolean {
  return [
    ClubRole.PRESIDENT,
    ClubRole.CASHIER,
    ClubRole.GENERAL_SECRETARY,
    ClubRole.SPORTS_SECRETARY,
    ClubRole.SOCIAL_WELFARE_SECRETARY,
  ].includes(role);
}

export function isSportsEditorRole(role: ClubRole): boolean {
  return [
    ClubRole.PRESIDENT,
    ClubRole.GENERAL_SECRETARY,
    ClubRole.SPORTS_SECRETARY,
  ].includes(role);
}

export function isSportsAdminRole(role: ClubRole): boolean {
  return role === ClubRole.PRESIDENT || role === ClubRole.SPORTS_SECRETARY;
}

export function isSocialEditorRole(role: ClubRole): boolean {
  return [
    ClubRole.PRESIDENT,
    ClubRole.GENERAL_SECRETARY,
    ClubRole.SOCIAL_WELFARE_SECRETARY,
  ].includes(role);
}

export function getRoleScopeSubtitle(role: ClubRole): string {
  switch (role) {
    case ClubRole.VICE_PRESIDENT:
      return 'সহ-সভাপতি ভিউ — তদারকি ও সহায়ক কার্যক্রম';
    case ClubRole.JOINT_SECRETARY:
      return 'যুগ্ম সম্পাদক ভিউ — সভা, নোটিশ ও দাপ্তরিক সহায়তা';
    case ClubRole.ASSISTANT_SECRETARY:
      return 'সহ-সম্পাদক ভিউ — নোটিশ ও দাপ্তরিক সহায়তা';
    case ClubRole.EXECUTIVE_MEMBER:
      return 'কার্যনির্বাহী সদস্য — ব্যক্তিগত ড্যাশবোর্ড ও কমিটির তথ্য';
    default:
      return '';
  }
}

/**
 * Returns the list of role views available to a signed-in user.
 * - Committee/secondary role holders can switch to personal Member view without clutter.
 * - Separate from the multi-club ClubSwitcher.
 */
export function getAvailableRoleViews(
  profile: UserProfile | null | undefined,
  extraRoles?: ClubRole[],
): ClubRole[] {
  if (!profile || !profile.role) return [ClubRole.MEMBER];
  const primary = profile.role as ClubRole;
  const set = new Set<ClubRole>([primary]);
  if (Array.isArray(extraRoles)) {
    for (const r of extraRoles) {
      if (r) set.add(r);
    }
  }
  const maybeSecondary = (profile as UserProfile & { secondaryRoles?: unknown }).secondaryRoles;
  if (Array.isArray(maybeSecondary)) {
    for (const r of maybeSecondary) {
      if (typeof r === 'string' && r in ROLE_VALUE_SET_MAP) {
        set.add(r as ClubRole);
      }
    }
  }
  // President can faithfully preview every core committee role & personal Member view
  if (primary === ClubRole.PRESIDENT) {
    set.add(ClubRole.GENERAL_SECRETARY);
    set.add(ClubRole.CASHIER);
    set.add(ClubRole.SPORTS_SECRETARY);
    set.add(ClubRole.SOCIAL_WELFARE_SECRETARY);
    set.add(ClubRole.MEMBER);
  } else if (primary !== ClubRole.MEMBER) {
    // Every other committee member also gets a clean personal Member view toggle
    set.add(ClubRole.MEMBER);
  }
  return Array.from(set);
}

const ROLE_VALUE_SET_MAP: Record<ClubRole, true> = {
  [ClubRole.PRESIDENT]: true,
  [ClubRole.VICE_PRESIDENT]: true,
  [ClubRole.GENERAL_SECRETARY]: true,
  [ClubRole.JOINT_SECRETARY]: true,
  [ClubRole.ASSISTANT_SECRETARY]: true,
  [ClubRole.CASHIER]: true,
  [ClubRole.SPORTS_SECRETARY]: true,
  [ClubRole.SOCIAL_WELFARE_SECRETARY]: true,
  [ClubRole.EXECUTIVE_MEMBER]: true,
  [ClubRole.MEMBER]: true,
};

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Centralized route permission check — aligned with firestore.rules macros
 * (`PR`, `MG`, `FM`, `CM`, `XR`, `SE`, `SA`, `SO`, `OK`).
 */
export function canAccessRoute(
  role: ClubRole,
  pathname: string,
  options?: { myMemberId?: string | null },
): boolean {
  const path = pathname.split('?')[0] || '/';

  // President-only governance routes
  if (
    matchesPrefix(path, '/approvals') ||
    matchesPrefix(path, '/permissions') ||
    matchesPrefix(path, '/backup')
  ) {
    return isPresidentOnly(role);
  }

  // President + General Secretary (MG)
  if (
    matchesPrefix(path, '/applications') ||
    matchesPrefix(path, '/public-page') ||
    matchesPrefix(path, '/sms') ||
    path === '/club'
  ) {
    return isManagerRole(role);
  }

  // Core committee audit log (CM)
  if (matchesPrefix(path, '/audit-log')) {
    return isCoreCommitteeRole(role);
  }

  // Insights & analytics (leadership + finance)
  if (matchesPrefix(path, '/insights')) {
    return (
      isCoreCommitteeRole(role) ||
      role === ClubRole.VICE_PRESIDENT
    );
  }

  // Finance write/management routes (FM)
  if (
    matchesPrefix(path, '/finance/entries') ||
    matchesPrefix(path, '/finance/chanda') ||
    matchesPrefix(path, '/finance/dues')
  ) {
    return isFinanceManagerRole(role);
  }

  // Finance reports / annual audit report
  if (
    matchesPrefix(path, '/finance/reports') ||
    matchesPrefix(path, '/finance/annual-report')
  ) {
    return (
      isFinanceManagerRole(role) ||
      role === ClubRole.GENERAL_SECRETARY ||
      role === ClubRole.VICE_PRESIDENT
    );
  }

  // Expense approval / request queue (FM | XR)
  if (matchesPrefix(path, '/finance/approvals')) {
    return isExpenseRequesterRole(role);
  }

  // Plain finance overview — committee sees club funds; member sees own dues summary only inside FinancePage
  if (path === '/finance') {
    return true;
  }

  // Individual fund detail ledger — committee only
  if (matchesPrefix(path, '/finance/funds/')) {
    return isCoreCommitteeRole(role) || role === ClubRole.VICE_PRESIDENT;
  }

  // Sports gear purchase list (SA)
  if (matchesPrefix(path, '/sports/inventory/buy')) {
    return isSportsAdminRole(role);
  }

  // Sponsor CRM — committee management
  if (matchesPrefix(path, '/sponsors')) {
    return isCoreCommitteeRole(role) || role === ClubRole.VICE_PRESIDENT;
  }

  // Member directory print — committee only
  if (matchesPrefix(path, '/members/directory-print')) {
    return isCoreCommitteeRole(role) || role === ClubRole.VICE_PRESIDENT;
  }

  // Full member list — committee & executive members (plain member sees only own card/profile)
  if (path === '/members') {
    return isCommitteeRole(role);
  }

  // Individual member profile / card: committee can view, member only their own
  if (matchesPrefix(path, '/members/')) {
    if (isCommitteeRole(role)) return true;
    if (options?.myMemberId && path.startsWith(`/members/${options.myMemberId}`)) {
      return true;
    }
    return false;
  }

  // Club card verifier scanner — committee only
  if (matchesPrefix(path, '/cards/verify')) {
    return isCommitteeRole(role);
  }

  // Attendance QR check-in sheet (committee marks; members view own on /home)
  if (matchesPrefix(path, '/attendance')) {
    return true;
  }

  // Certificates & Bulk QR ID sheets — leadership / core committee only
  if (matchesPrefix(path, '/certificates')) {
    return isCoreCommitteeRole(role) || role === ClubRole.VICE_PRESIDENT;
  }

  // All remaining routes (/home, /card, /calendar, /tasks, /chat, /notifications, /notices,
  // /meetings, /events, /sports, /social, /gallery, /elections, /polls, /vault, /constitution,
  // /assets, /library, /network, /club/summary, /profile, /settings, /help, /more,
  // /fundraising, /achievements, /alumni, /volunteers, /relief, /training, /birthdays)
  return true;
}

export function getRouteAccessReason(pathname: string): string {
  const path = pathname.split('?')[0] || '/';
  if (matchesPrefix(path, '/approvals') || matchesPrefix(path, '/permissions') || matchesPrefix(path, '/backup')) {
    return 'এই পাতাটি শুধুমাত্র ক্লাব সভাপতির জন্য সংরক্ষিত।';
  }
  if (matchesPrefix(path, '/applications') || matchesPrefix(path, '/public-page') || matchesPrefix(path, '/sms') || path === '/club') {
    return 'এই পাতাটি শুধুমাত্র সভাপতি ও সাধারণ সম্পাদকের জন্য সংরক্ষিত।';
  }
  if (matchesPrefix(path, '/finance/entries') || matchesPrefix(path, '/finance/chanda') || matchesPrefix(path, '/finance/dues')) {
    return 'হিসাব এন্ট্রি ও বকেয়া পরিচালনা শুধুমাত্র সভাপতি ও কোষাধ্যক্ষের জন্য সংরক্ষিত।';
  }
  if (matchesPrefix(path, '/finance/approvals')) {
    return 'খরচের আবেদন ও অনুমোদন শুধুমাত্র কমিটির দায়িত্বশীল সদস্যদের জন্য সংরক্ষিত।';
  }
  if (matchesPrefix(path, '/sports/inventory/buy')) {
    return 'কেনাকাটার তালিকা শুধুমাত্র সভাপতি ও ক্রীড়া সম্পাদকের জন্য সংরক্ষিত।';
  }
  if (matchesPrefix(path, '/audit-log')) {
    return 'অডিট লগ শুধুমাত্র মূল কমিটির সদস্যদের জন্য সংরক্ষিত।';
  }
  if (matchesPrefix(path, '/members')) {
    return 'অন্য সদস্যদের ব্যক্তিগত তথ্য দেখার অনুমতি আপনার পদে নেই। নিজের কার্ড দেখতে "আমার কার্ড" পাতায় যান।';
  }
  if (matchesPrefix(path, '/certificates')) {
    return 'সদস্য সনদপত্র ও প্রিন্টযোগ্য ID কার্ড শিট শুধুমাত্র মূল কমিটির দায়িত্বশীল সদস্যদের জন্য সংরক্ষিত।';
  }
  return 'আপনার বর্তমান পদে এই পাতায় প্রবেশের অনুমতি নেই।';
}
