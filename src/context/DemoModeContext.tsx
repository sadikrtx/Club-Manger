import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Toast, type ToastMessage } from '../components/Toast';
import { DEMO_READ_ONLY_MESSAGE } from '../data/demoData';
import { db } from '../lib/firebase';
import { ClubRole } from '../types/club';
import { DEFAULT_PLATFORM_SETTINGS, type PlatformSettings } from '../types/platform';

const DEMO_ROLE_STORAGE_KEY = 'cm_demo_active_role';

export const DEMO_CLUB_ID = 'demo-club';

export interface DemoModeContextValue {
  isDemo: boolean;
  demoRole: ClubRole;
  setDemoRole: (role: ClubRole) => void;
  demoClubName: string;
  demoEnabled: boolean;
  demoResetAt: string;
  platformSettings: PlatformSettings;
  triggerReadOnly: () => void;
  exitDemo: (target?: string) => void;
}

const DEFAULT_DEMO_CONTEXT: DemoModeContextValue = {
  isDemo: false,
  demoRole: ClubRole.PRESIDENT,
  setDemoRole: () => {},
  demoClubName: 'ডেমো ক্লাব',
  demoEnabled: true,
  demoResetAt: '',
  platformSettings: DEFAULT_PLATFORM_SETTINGS,
  triggerReadOnly: () => {},
  exitDemo: () => {},
};

const DemoModeContext = createContext<DemoModeContextValue>(DEFAULT_DEMO_CONTEXT);

function readStoredDemoRole(): ClubRole {
  try {
    const raw = window.sessionStorage.getItem(DEMO_ROLE_STORAGE_KEY);
    if (raw && Object.values(ClubRole).includes(raw as ClubRole)) {
      return raw as ClubRole;
    }
  } catch {
    /* ignore */
  }
  return ClubRole.PRESIDENT;
}

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [demoRole, setDemoRoleState] = useState<ClubRole>(() => readStoredDemoRole());
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    DEFAULT_PLATFORM_SETTINGS,
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Read-only listener for public platform settings (demo toggle, demo club name, reset timestamp)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'platformSettings', 'public'),
      (snap) => {
        if (snap.exists()) {
          setPlatformSettings({
            ...DEFAULT_PLATFORM_SETTINGS,
            ...(snap.data() as Partial<PlatformSettings>),
          });
        }
      },
      () => {
        /* fallback to defaults safely */
      },
    );
    return unsub;
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const setDemoRole = useCallback((role: ClubRole) => {
    setDemoRoleState(role);
    try {
      window.sessionStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
    } catch {
      /* ignore */
    }
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      const mainEl = document.querySelector('main');
      if (mainEl) mainEl.scrollTop = 0;
    } catch {
      /* ignore */
    }
  }, []);

  const triggerReadOnly = useCallback(() => {
    setToast({ id: Date.now(), type: 'error', text: DEMO_READ_ONLY_MESSAGE });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const exitDemo = useCallback((target = '/') => {
    const safeTarget = target.startsWith('/') ? target : '/';
    window.location.assign(safeTarget);
  }, []);

  const demoClubName = (platformSettings.demoClubName || '').trim() || 'ডেমো ক্লাব';
  const demoEnabled = platformSettings.demoEnabled !== false;
  const demoResetAt = platformSettings.demoResetAt || '';

  const value = useMemo<DemoModeContextValue>(
    () => ({
      isDemo: true,
      demoRole,
      setDemoRole,
      demoClubName,
      demoEnabled,
      demoResetAt,
      platformSettings,
      triggerReadOnly,
      exitDemo,
    }),
    [demoRole, setDemoRole, demoClubName, demoEnabled, demoResetAt, platformSettings, triggerReadOnly, exitDemo],
  );

  return (
    <DemoModeContext.Provider value={value}>
      {children}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </DemoModeContext.Provider>
  );
}

export function useDemoMode(): DemoModeContextValue {
  return useContext(DemoModeContext);
}
