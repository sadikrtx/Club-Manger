import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { getAvailableRoleViews, getDashboardArchetype, type DashboardArchetype } from '../lib/rolePermissions';
import { isClubRole } from '../lib/roles';
import { ClubRole } from '../types/club';

interface RoleViewContextValue {
  /** Real Firestore-assigned role (never overridden by switcher). */
  actualRole: ClubRole;
  /** Currently active UI role view (actualRole, or personal Member / secondary role view). */
  effectiveRole: ClubRole;
  /** Dashboard archetype corresponding to effectiveRole. */
  archetype: DashboardArchetype;
  /** All role views the signed-in user can switch between. */
  availableRoles: ClubRole[];
  /** True when user is temporarily viewing as a different role (e.g. Member view). */
  isViewingAsAlternate: boolean;
  /** Switch the active role view (separate from multi-club ClubSwitcher). */
  setRoleView: (role: ClubRole) => void;
  /** Reset back to actual Firestore role. */
  resetRoleView: () => void;
}

const RoleViewContext = createContext<RoleViewContextValue | null>(null);

function storageKey(uid: string): string {
  return `cm_role_view_${uid}`;
}

export function RoleViewProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const actualRole: ClubRole = isClubRole(profile?.role) ? profile.role : ClubRole.MEMBER;

  const availableRoles = useMemo(() => getAvailableRoleViews(profile), [profile]);

  const [selectedRole, setSelectedRole] = useState<ClubRole | null>(null);

  // Restore saved preference when uid loads
  useEffect(() => {
    if (!uid) {
      setSelectedRole(null);
      return;
    }
    try {
      const saved = window.localStorage.getItem(storageKey(uid));
      if (saved && isClubRole(saved) && availableRoles.includes(saved)) {
        setSelectedRole(saved);
      } else {
        setSelectedRole(null);
      }
    } catch {
      setSelectedRole(null);
    }
  }, [uid, availableRoles]);

  // Immediately reset when the live Firestore role changes (e.g., committee handover or promotion)
  useEffect(() => {
    setSelectedRole((prev) => {
      if (!prev) return null;
      if (!availableRoles.includes(prev)) {
        if (uid) {
          try {
            window.localStorage.removeItem(storageKey(uid));
          } catch {
            /* ignore */
          }
        }
        return null;
      }
      return prev;
    });
  }, [actualRole, availableRoles, uid]);

  const setRoleView = useCallback(
    (role: ClubRole) => {
      if (!availableRoles.includes(role)) return;
      const next = role === actualRole ? null : role;
      setSelectedRole(next);
      if (uid) {
        try {
          if (next) {
            window.localStorage.setItem(storageKey(uid), next);
          } else {
            window.localStorage.removeItem(storageKey(uid));
          }
        } catch {
          /* ignore */
        }
      }
    },
    [actualRole, availableRoles, uid],
  );

  const resetRoleView = useCallback(() => {
    setSelectedRole(null);
    if (uid) {
      try {
        window.localStorage.removeItem(storageKey(uid));
      } catch {
        /* ignore */
      }
    }
  }, [uid]);

  const effectiveRole: ClubRole =
    selectedRole && availableRoles.includes(selectedRole) ? selectedRole : actualRole;

  const value = useMemo<RoleViewContextValue>(
    () => ({
      actualRole,
      effectiveRole,
      archetype: getDashboardArchetype(effectiveRole),
      availableRoles,
      isViewingAsAlternate: effectiveRole !== actualRole,
      setRoleView,
      resetRoleView,
    }),
    [actualRole, effectiveRole, availableRoles, setRoleView, resetRoleView],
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
