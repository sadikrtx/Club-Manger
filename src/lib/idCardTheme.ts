import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

export type IdCardThemeKey = 'green' | 'navy' | 'maroon' | 'black-gold';

export interface IdCardThemeTokens {
  key: IdCardThemeKey;
  label: string;
  swatch: string;
  headerBg: string;
  headerBgEnd: string;
  headerText: string;
  headerSub: string;
  goldLine: string;
  surfaceBg: string;
  surfaceAlt: string;
  textPrimary: string;
  textMuted: string;
  border: string;
  accentBg: string;
  accentText: string;
  roleBg: string;
  roleText: string;
  presidentRoleBg: string;
  presidentRoleText: string;
  watermarkColor: string;
  footerBg: string;
  footerText: string;
  photoBg: string;
  photoText: string;
  photoRing: string;
}

export const ID_CARD_THEMES: Record<IdCardThemeKey, IdCardThemeTokens> = {
  green: {
    key: 'green',
    label: 'সবুজ',
    swatch: '#064E3B',
    headerBg: '#064E3B',
    headerBgEnd: '#047857',
    headerText: '#FFFFFF',
    headerSub: '#D1FAE5',
    goldLine: '#D4A843',
    surfaceBg: '#FFFFFF',
    surfaceAlt: '#F3F7F5',
    textPrimary: '#0F1F19',
    textMuted: '#4A6359',
    border: '#D5E2DC',
    accentBg: '#ECFDF5',
    accentText: '#065F46',
    roleBg: '#E6F4EE',
    roleText: '#065F46',
    presidentRoleBg: '#D4A843',
    presidentRoleText: '#2A1D00',
    watermarkColor: 'rgba(6, 78, 59, 0.055)',
    footerBg: '#064E3B',
    footerText: '#ECFDF5',
    photoBg: '#E6F4EE',
    photoText: '#064E3B',
    photoRing: '#D4A843',
  },
  navy: {
    key: 'navy',
    label: 'নেভি',
    swatch: '#0F294A',
    headerBg: '#0F294A',
    headerBgEnd: '#1E40AF',
    headerText: '#FFFFFF',
    headerSub: '#DBEAFE',
    goldLine: '#D4A843',
    surfaceBg: '#FFFFFF',
    surfaceAlt: '#F3F6FA',
    textPrimary: '#0F1E33',
    textMuted: '#4A5F78',
    border: '#D6DFEA',
    accentBg: '#EFF6FF',
    accentText: '#1E3A8A',
    roleBg: '#E8F0FA',
    roleText: '#1E3A8A',
    presidentRoleBg: '#D4A843',
    presidentRoleText: '#2A1D00',
    watermarkColor: 'rgba(15, 41, 74, 0.055)',
    footerBg: '#0F294A',
    footerText: '#EFF6FF',
    photoBg: '#E8F0FA',
    photoText: '#0F294A',
    photoRing: '#D4A843',
  },
  maroon: {
    key: 'maroon',
    label: 'মেরুন',
    swatch: '#5C1628',
    headerBg: '#5C1628',
    headerBgEnd: '#881337',
    headerText: '#FFFFFF',
    headerSub: '#FFE4E6',
    goldLine: '#D4A843',
    surfaceBg: '#FFFFFF',
    surfaceAlt: '#FAF4F5',
    textPrimary: '#2A1017',
    textMuted: '#6A4B53',
    border: '#E8D6DA',
    accentBg: '#FFF1F2',
    accentText: '#881337',
    roleBg: '#F7E7EB',
    roleText: '#7F1D32',
    presidentRoleBg: '#D4A843',
    presidentRoleText: '#2A1D00',
    watermarkColor: 'rgba(92, 22, 40, 0.055)',
    footerBg: '#5C1628',
    footerText: '#FFF1F2',
    photoBg: '#F7E7EB',
    photoText: '#5C1628',
    photoRing: '#D4A843',
  },
  'black-gold': {
    key: 'black-gold',
    label: 'কালো-সোনালি',
    swatch: '#18181B',
    headerBg: '#121215',
    headerBgEnd: '#27272A',
    headerText: '#F8FAFC',
    headerSub: '#F3E3B4',
    goldLine: '#D4A843',
    surfaceBg: '#FFFEFA',
    surfaceAlt: '#F7F4EA',
    textPrimary: '#18181B',
    textMuted: '#52525B',
    border: '#E4DCC5',
    accentBg: '#FBF5E4',
    accentText: '#7A590C',
    roleBg: '#F3EFE1',
    roleText: '#3F3F46',
    presidentRoleBg: '#D4A843',
    presidentRoleText: '#18181B',
    watermarkColor: 'rgba(24, 24, 27, 0.055)',
    footerBg: '#121215',
    footerText: '#F3E3B4',
    photoBg: '#F3EFE1',
    photoText: '#18181B',
    photoRing: '#D4A843',
  },
};

export const ID_CARD_THEME_LIST: IdCardThemeTokens[] = [
  ID_CARD_THEMES.green,
  ID_CARD_THEMES.navy,
  ID_CARD_THEMES.maroon,
  ID_CARD_THEMES['black-gold'],
];

const LOCAL_THEME_KEY = 'cm_id_card_theme_v1';

export function normalizeIdCardTheme(raw: unknown): IdCardThemeKey {
  if (raw === 'navy' || raw === 'maroon' || raw === 'black-gold' || raw === 'green') {
    return raw;
  }
  return 'green';
}

export function readCachedIdCardTheme(slug?: string): IdCardThemeKey {
  try {
    const key = slug ? `${LOCAL_THEME_KEY}_${slug}` : LOCAL_THEME_KEY;
    return normalizeIdCardTheme(window.localStorage.getItem(key));
  } catch {
    return 'green';
  }
}

export function writeCachedIdCardTheme(slug: string, theme: IdCardThemeKey): void {
  try {
    window.localStorage.setItem(`${LOCAL_THEME_KEY}_${slug}`, theme);
  } catch {
    /* ignore */
  }
}

export function useClubIdCardTheme(slug?: string, isDemo = false): IdCardThemeKey {
  const [theme, setTheme] = useState<IdCardThemeKey>(() =>
    isDemo ? 'green' : readCachedIdCardTheme(slug),
  );

  useEffect(() => {
    if (isDemo || !slug) return;
    const unsub = onSnapshot(
      doc(db, 'publicClubPages', slug),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { idCardTheme?: unknown };
          if (data.idCardTheme) {
            const next = normalizeIdCardTheme(data.idCardTheme);
            setTheme(next);
            writeCachedIdCardTheme(slug, next);
          }
        }
      },
      () => {
        /* fallback safely to cached/green */
      },
    );
    return unsub;
  }, [slug, isDemo]);

  return theme;
}

export async function saveClubIdCardTheme(
  slug: string,
  clubId: string,
  theme: IdCardThemeKey,
): Promise<void> {
  writeCachedIdCardTheme(slug, theme);
  await setDoc(
    doc(db, 'publicClubPages', slug),
    {
      clubId,
      idCardTheme: theme,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
