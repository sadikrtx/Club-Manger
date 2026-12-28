import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';

export type AppLanguage = 'bn' | 'en';
export type AppTheme = 'light' | 'dark';

export interface NotificationPrefs {
  notices: boolean;
  meetings: boolean;
  dues: boolean;
  events: boolean;
  blood: boolean;
  approvals: boolean;
  pushEnabled: boolean;
}

export interface UserPreferences {
  language: AppLanguage;
  theme: AppTheme;
  notifPrefs: NotificationPrefs;
}

const DEFAULT_NOTIF_PREFS: NotificationPrefs = {
  notices: true,
  meetings: true,
  dues: true,
  events: true,
  blood: true,
  approvals: true,
  pushEnabled: false,
};

const DEFAULT_PREFS: UserPreferences = {
  language: 'bn',
  theme: 'light',
  notifPrefs: DEFAULT_NOTIF_PREFS,
};

export interface SettingsContextValue extends UserPreferences {
  setLanguage: (lang: AppLanguage) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  updateNotifPrefs: (patch: Partial<NotificationPrefs>) => void;
  t: (bn: string, en: string) => string;
  requestBrowserPushPermission: () => Promise<{ ok: boolean; message: string }>;
  pushSupport: 'granted' | 'denied' | 'default' | 'unsupported';
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

function storageKeyFor(uid?: string | null): string {
  return uid ? `bgsc_prefs_${uid}` : 'bgsc_prefs_guest';
}

function readLocalPrefs(uid?: string | null): UserPreferences {
  try {
    const raw =
      localStorage.getItem(storageKeyFor(uid)) ||
      localStorage.getItem('bgsc_prefs_guest');
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      language: parsed.language === 'en' ? 'en' : 'bn',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      notifPrefs: {
        ...DEFAULT_NOTIF_PREFS,
        ...(parsed.notifPrefs || {}),
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function applyDomPrefs(prefs: UserPreferences) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', prefs.theme === 'dark');
  document.documentElement.lang = prefs.language === 'en' ? 'en' : 'bn';
}

function detectPushSupport(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const uid = firebaseUser?.uid ?? null;

  const [prefs, setPrefs] = useState<UserPreferences>(() => {
    const initial = readLocalPrefs(null);
    applyDomPrefs(initial);
    return initial;
  });
  const [pushSupport, setPushSupport] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(() =>
    detectPushSupport(),
  );

  useEffect(() => {
    const local = readLocalPrefs(uid);
    const remote = (profile as { preferences?: Partial<UserPreferences> } | null)?.preferences;
    const merged: UserPreferences = {
      language: remote?.language === 'en' || remote?.language === 'bn' ? remote.language : local.language,
      theme: remote?.theme === 'dark' || remote?.theme === 'light' ? remote.theme : local.theme,
      notifPrefs: {
        ...DEFAULT_NOTIF_PREFS,
        ...local.notifPrefs,
        ...(remote?.notifPrefs || {}),
      },
    };
    setPrefs(merged);
    applyDomPrefs(merged);
    try {
      localStorage.setItem(storageKeyFor(uid), JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
  }, [uid, profile]);

  const persistPrefs = useCallback(
    (next: UserPreferences) => {
      setPrefs(next);
      applyDomPrefs(next);
      try {
        localStorage.setItem(storageKeyFor(uid), JSON.stringify(next));
        localStorage.setItem('bgsc_prefs_guest', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      if (uid) {
        void setDoc(
          doc(db, 'userPreferences', uid),
          next,
          { merge: true },
        ).catch(() => {
          // local preference remains active even if rules reject remote save
        });
      }
    },
    [uid],
  );

  const setLanguage = useCallback(
    (language: AppLanguage) => {
      persistPrefs({ ...prefs, language });
    },
    [prefs, persistPrefs],
  );

  const setTheme = useCallback(
    (theme: AppTheme) => {
      persistPrefs({ ...prefs, theme });
    },
    [prefs, persistPrefs],
  );

  const toggleTheme = useCallback(() => {
    persistPrefs({ ...prefs, theme: prefs.theme === 'dark' ? 'light' : 'dark' });
  }, [prefs, persistPrefs]);

  const updateNotifPrefs = useCallback(
    (patch: Partial<NotificationPrefs>) => {
      persistPrefs({
        ...prefs,
        notifPrefs: {
          ...prefs.notifPrefs,
          ...patch,
        },
      });
    },
    [prefs, persistPrefs],
  );

  const requestBrowserPushPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushSupport('unsupported');
      return {
        ok: false,
        message:
          prefs.language === 'en'
            ? 'This browser does not support Web Push notifications.'
            : 'এই ব্রাউজারটি ওয়েব পুশ নোটিফিকেশন সাপোর্ট করে না।',
      };
    }
    try {
      const result = await window.Notification.requestPermission();
      setPushSupport(result);
      if (result === 'granted') {
        persistPrefs({
          ...prefs,
          notifPrefs: { ...prefs.notifPrefs, pushEnabled: true },
        });
        return {
          ok: true,
          message:
            prefs.language === 'en'
              ? 'Browser notifications enabled.'
              : 'ব্রাউজার নোটিফিকেশন চালু হয়েছে।',
        };
      }
      persistPrefs({
        ...prefs,
        notifPrefs: { ...prefs.notifPrefs, pushEnabled: false },
      });
      return {
        ok: false,
        message:
          prefs.language === 'en'
            ? 'Notification permission was blocked in browser settings.'
            : 'ব্রাউজার সেটিংস থেকে নোটিফিকেশন অনুমতি বন্ধ করা হয়েছে।',
      };
    } catch {
      return {
        ok: false,
        message:
          prefs.language === 'en'
            ? 'Could not request notification permission.'
            : 'নোটিফিকেশন অনুমতি নেওয়া যায়নি।',
      };
    }
  }, [prefs, persistPrefs]);

  const t = useCallback(
    (bn: string, en: string) => (prefs.language === 'en' ? en : bn),
    [prefs.language],
  );

  const value = useMemo<SettingsContextValue>(
    () => ({
      ...prefs,
      setLanguage,
      setTheme,
      toggleTheme,
      updateNotifPrefs,
      t,
      requestBrowserPushPermission,
      pushSupport,
    }),
    [
      prefs,
      setLanguage,
      setTheme,
      toggleTheme,
      updateNotifPrefs,
      t,
      requestBrowserPushPermission,
      pushSupport,
    ],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    return {
      ...DEFAULT_PREFS,
      setLanguage: () => {},
      setTheme: () => {},
      toggleTheme: () => {},
      updateNotifPrefs: () => {},
      t: (bn: string, _en: string) => bn,
      requestBrowserPushPermission: async () => ({
        ok: false,
        message: 'সেটিংস পাওয়া যায়নি।',
      }),
      pushSupport: 'unsupported' as const,
    };
  }
  return ctx;
}
