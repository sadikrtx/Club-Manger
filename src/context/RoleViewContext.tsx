import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { getDashboardArchetype, type DashboardArchetype } from '../lib/rolePermissions';
import { isClubRole } from '../lib/roles';
import { ClubRole } from '../types/club';

export interface RoleViewContextValue {
  /** Real Firestore-assigned role (never overridden). */
  actualRole: ClubRole;
  /** Effective role — strictly equals actualRole for all club users. */
  effectiveRole: ClubRole;
  /** Dashboard archetype corresponding to effectiveRole. */
  archetype: DashboardArchetype;
  /** Single-item list containing strictly actualRole (no club-user role preview). */
  availableRoles: ClubRole[];
  /** Always false for club users (role preview is restricted strictly to Super Admin). */
  isViewingAsAlternate: boolean;
  /** Disabled no-op kept only for type compatibility. */
  setRoleView: (role: ClubRole) => void;
  /** Disabled no-op kept only for type compatibility. */
  resetRoleView: () => void;
}

export const RoleViewContext = createContext<RoleViewContextValue | null>(null);

function legacyStorageKey(uid: string): string {
  return `cm_role_view_${uid}`;
}

export function RoleViewProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const actualRole: ClubRole = isClubRole(profile?.role) ? profile.role : ClubRole.MEMBER;

  // Purge any legacy client-side role-view preference so club users never shift roles
  useEffect(() => {
    if (!uid) return;
    try {
      window.localStorage.removeItem(legacyStorageKey(uid));
    } catch {
      /* ignore */
    }
  }, [uid]);

  const setRoleView = useCallback((_role: ClubRole) => {
    // Intentionally disabled: club users cannot preview or switch roles.
  }, []);

  const resetRoleView = useCallback(() => {
    // Intentionally no-op: effectiveRole is strictly locked to actualRole.
  }, []);

  const value = useMemo<RoleViewContextValue>(
    () => ({
      actualRole,
      effectiveRole: actualRole,
      archetype: getDashboardArchetype(actualRole),
      availableRoles: [actualRole],
      isViewingAsAlternate: false,
      setRoleView,
      resetRoleView,
    }),
    [actualRole, setRoleView, resetRoleView],
  );

  return <RoleViewContext.Provider value={value}>{children}</RoleViewContext.Provider>;
}

export function useRoleView(): RoleViewContextValue {
  const ctx = useContext(RoleViewContext);
  if (!ctx) {
    throw new Error('useRoleView must be used inside RoleViewProvider');
  }
  return ctx;
}
