import { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

export type QuickLinkIconKey =
  | 'messenger'
  | 'whatsapp'
  | 'facebookPage'
  | 'facebookGroup'
  | 'youtube'
  | 'instagram'
  | 'tiktok'
  | 'telegram'
  | 'website';

export interface ClubCustomQuickLink {
  id: string;
  name: string;
  url: string;
  show: boolean;
}

export interface ClubQuickLinksData {
  clubId: string;
  messenger: string;
  showMessenger: boolean;
  whatsapp: string;
  showWhatsapp: boolean;
  facebookPage: string;
  showFacebookPage: boolean;
  facebookGroup: string;
  showFacebookGroup: boolean;
  youtube: string;
  showYoutube: boolean;
  customLinks: ClubCustomQuickLink[];
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ResolvedClubQuickLink {
  key: string;
  label: string;
  url: string;
  icon: QuickLinkIconKey;
}

export interface PublicSocialLinks {
  facebookPage?: string;
  facebookGroup?: string;
}

export const QUICK_LINK_MAX_URL = 300;
export const QUICK_LINK_MAX_NAME = 60;
export const QUICK_LINK_MAX_CUSTOM = 10;

export function emptyClubQuickLinks(clubId: string): ClubQuickLinksData {
  return {
    clubId,
    messenger: '',
    showMessenger: true,
    whatsapp: '',
    showWhatsapp: true,
    facebookPage: '',
    showFacebookPage: true,
    facebookGroup: '',
    showFacebookGroup: true,
    youtube: '',
    showYoutube: true,
    customLinks: [],
  };
}

/**
 * Accepts only http/https URLs. If a user omits the scheme on a domain-like string
 * (e.g. "facebook.com/myclub"), safely prepends "https://". Rejects javascript:, data:, etc.
 */
export function sanitizeQuickLinkUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme
    ? trimmed
    : /^[^\s/]+\.[^\s/]+/.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!candidate || candidate.length > QUICK_LINK_MAX_URL) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.toString().slice(0, QUICK_LINK_MAX_URL);
  } catch {
    return '';
  }
}

export function isValidQuickLinkUrl(raw?: string | null): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return true;
  return Boolean(sanitizeQuickLinkUrl(trimmed));
}

export function detectQuickLinkIcon(
  url: string,
  fallback: QuickLinkIconKey = 'website',
): QuickLinkIconKey {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('instagram.com')) return 'instagram';
    if (host.includes('tiktok.com')) return 'tiktok';
    if (host === 't.me' || host.endsWith('.t.me') || host.includes('telegram.')) return 'telegram';
    if (host.includes('youtube.com') || host === 'youtu.be') return 'youtube';
    if (host === 'm.me' || host.includes('messenger.com')) return 'messenger';
    if (host.includes('whatsapp.com') || host === 'wa.me') return 'whatsapp';
    if (host.includes('facebook.com') || host === 'fb.com' || host === 'fb.me') {
      return fallback === 'facebookGroup' ? 'facebookGroup' : 'facebookPage';
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function normalizeClubQuickLinks(
  clubId: string,
  raw?: Partial<ClubQuickLinksData> | null,
): ClubQuickLinksData {
  const base = emptyClubQuickLinks(clubId);
  if (!raw || typeof raw !== 'object') return base;
  const customRaw = Array.isArray(raw.customLinks) ? raw.customLinks : [];
  const customLinks: ClubCustomQuickLink[] = customRaw
    .slice(0, QUICK_LINK_MAX_CUSTOM)
    .map((item, idx) => ({
      id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 40) : `custom_${idx}`,
      name: typeof item?.name === 'string' ? item.name.trim().slice(0, QUICK_LINK_MAX_NAME) : '',
      url: typeof item?.url === 'string' ? item.url.trim().slice(0, QUICK_LINK_MAX_URL) : '',
      show: item?.show !== false,
    }));

  return {
    clubId,
    messenger: typeof raw.messenger === 'string' ? raw.messenger.trim().slice(0, QUICK_LINK_MAX_URL) : '',
    showMessenger: raw.showMessenger !== false,
    whatsapp: typeof raw.whatsapp === 'string' ? raw.whatsapp.trim().slice(0, QUICK_LINK_MAX_URL) : '',
    showWhatsapp: raw.showWhatsapp !== false,
    facebookPage: typeof raw.facebookPage === 'string' ? raw.facebookPage.trim().slice(0, QUICK_LINK_MAX_URL) : '',
    showFacebookPage: raw.showFacebookPage !== false,
    facebookGroup: typeof raw.facebookGroup === 'string' ? raw.facebookGroup.trim().slice(0, QUICK_LINK_MAX_URL) : '',
    showFacebookGroup: raw.showFacebookGroup !== false,
    youtube: typeof raw.youtube === 'string' ? raw.youtube.trim().slice(0, QUICK_LINK_MAX_URL) : '',
    showYoutube: raw.showYoutube !== false,
    customLinks,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    updatedAt: raw.updatedAt,
  };
}

export function validateAndPrepareClubQuickLinks(
  clubId: string,
  draft: ClubQuickLinksData,
): { ok: true; data: ClubQuickLinksData } | { ok: false; error: string } {
  const fields: Array<{ key: keyof Pick<ClubQuickLinksData, 'messenger' | 'whatsapp' | 'facebookPage' | 'facebookGroup' | 'youtube'>; label: string }> = [
    { key: 'messenger', label: 'Messenger গ্রুপ চ্যাট লিংক' },
    { key: 'whatsapp', label: 'WhatsApp গ্রুপ লিংক' },
    { key: 'facebookPage', label: 'Facebook পেজ লিংক' },
    { key: 'facebookGroup', label: 'Facebook গ্রুপ লিংক' },
    { key: 'youtube', label: 'YouTube / অন্য লিংক' },
  ];

  const out = emptyClubQuickLinks(clubId);
  out.showMessenger = Boolean(draft.showMessenger);
  out.showWhatsapp = Boolean(draft.showWhatsapp);
  out.showFacebookPage = Boolean(draft.showFacebookPage);
  out.showFacebookGroup = Boolean(draft.showFacebookGroup);
  out.showYoutube = Boolean(draft.showYoutube);

  for (const field of fields) {
    const raw = (draft[field.key] || '').trim();
    if (!raw) {
      out[field.key] = '';
      continue;
    }
    const clean = sanitizeQuickLinkUrl(raw);
    if (!clean) {
      return { ok: false, error: `${field.label} সঠিক নয়` };
    }
    out[field.key] = clean;
  }

  const cleanCustom: ClubCustomQuickLink[] = [];
  for (const item of draft.customLinks.slice(0, QUICK_LINK_MAX_CUSTOM)) {
    const name = (item.name || '').trim().slice(0, QUICK_LINK_MAX_NAME);
    const rawUrl = (item.url || '').trim();
    if (!name && !rawUrl) continue;
    if (!rawUrl) {
      return { ok: false, error: `${name || 'অতিরিক্ত লিংক'}-এর URL দিন` };
    }
    const cleanUrl = sanitizeQuickLinkUrl(rawUrl);
    if (!cleanUrl) {
      return { ok: false, error: `${name || 'অতিরিক্ত লিংক'}-এর লিংক সঠিক নয়` };
    }
    const safeId = (item.id || `c_${cleanCustom.length}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `c_${cleanCustom.length}`;
    cleanCustom.push({
      id: safeId,
      name: name || 'লিংক',
      url: cleanUrl,
      show: item.show !== false,
    });
  }
  out.customLinks = cleanCustom;

  return { ok: true, data: out };
}

/**
 * Resolves only added, shown, and valid links.
 * Never returns placeholder/empty links.
 */
export function resolveVisibleClubQuickLinks(
  data: ClubQuickLinksData | null | undefined,
  opts?: { only?: Array<'messenger' | 'whatsapp'> },
): ResolvedClubQuickLink[] {
  if (!data) return [];
  const onlySet = opts?.only ? new Set(opts.only) : null;
  const out: ResolvedClubQuickLink[] = [];

  if (data.showMessenger && (!onlySet || onlySet.has('messenger'))) {
    const url = sanitizeQuickLinkUrl(data.messenger);
    if (url) out.push({ key: 'messenger', label: 'Messenger', url, icon: 'messenger' });
  }
  if (data.showWhatsapp && (!onlySet || onlySet.has('whatsapp'))) {
    const url = sanitizeQuickLinkUrl(data.whatsapp);
    if (url) out.push({ key: 'whatsapp', label: 'WhatsApp', url, icon: 'whatsapp' });
  }
  if (!onlySet) {
    if (data.showFacebookPage) {
      const url = sanitizeQuickLinkUrl(data.facebookPage);
      if (url) out.push({ key: 'facebookPage', label: 'Facebook পেজ', url, icon: 'facebookPage' });
    }
    if (data.showFacebookGroup) {
      const url = sanitizeQuickLinkUrl(data.facebookGroup);
      if (url) out.push({ key: 'facebookGroup', label: 'Facebook গ্রুপ', url, icon: 'facebookGroup' });
    }
    if (data.showYoutube) {
      const url = sanitizeQuickLinkUrl(data.youtube);
      if (url) {
        out.push({
          key: 'youtube',
          label: 'YouTube',
          url,
          icon: detectQuickLinkIcon(url, 'youtube'),
        });
      }
    }
    for (const item of data.customLinks || []) {
      if (!item?.show) continue;
      const url = sanitizeQuickLinkUrl(item.url);
      if (!url) continue;
      out.push({
        key: `custom_${item.id}`,
        label: (item.name || 'লিংক').trim().slice(0, QUICK_LINK_MAX_NAME),
        url,
        icon: detectQuickLinkIcon(url, 'website'),
      });
    }
  }

  return out;
}

/**
 * STRICTLY Facebook Page/Group ONLY — never Messenger, WhatsApp, YouTube, or custom links.
 */
export function extractPublicFacebookLinks(
  data: ClubQuickLinksData | null | undefined,
): PublicSocialLinks {
  const out: PublicSocialLinks = {};
  if (!data) return out;
  if (data.showFacebookPage) {
    const url = sanitizeQuickLinkUrl(data.facebookPage);
    if (url) out.facebookPage = url;
  }
  if (data.showFacebookGroup) {
    const url = sanitizeQuickLinkUrl(data.facebookGroup);
    if (url) out.facebookGroup = url;
  }
  return out;
}

export function getSafePublicFacebookLinks(raw: unknown): PublicSocialLinks {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as { facebookPage?: unknown; facebookGroup?: unknown };
  const out: PublicSocialLinks = {};
  if (typeof obj.facebookPage === 'string') {
    const url = sanitizeQuickLinkUrl(obj.facebookPage);
    if (url) out.facebookPage = url;
  }
  if (typeof obj.facebookGroup === 'string') {
    const url = sanitizeQuickLinkUrl(obj.facebookGroup);
    if (url) out.facebookGroup = url;
  }
  return out;
}

export function useClubQuickLinks(clubId: string | null | undefined) {
  const [links, setLinks] = useState<ClubQuickLinksData | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(clubId));

  useEffect(() => {
    const cleanClubId = (clubId || '').trim();
    if (!cleanClubId) {
      setLinks(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'clubQuickLinks', cleanClubId),
      (snap) => {
        if (snap.exists()) {
          setLinks(normalizeClubQuickLinks(cleanClubId, snap.data() as Partial<ClubQuickLinksData>));
        } else {
          setLinks(emptyClubQuickLinks(cleanClubId));
        }
        setLoading(false);
      },
      () => {
        setLinks(emptyClubQuickLinks(cleanClubId));
        setLoading(false);
      },
    );
    return unsub;
  }, [clubId]);

  return { links, loading };
}

export async function saveClubQuickLinks(params: {
  clubId: string;
  slug?: string | null;
  draft: ClubQuickLinksData;
  updatedBy: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const cleanClubId = params.clubId.trim();
  if (!cleanClubId) return { ok: false, error: 'ক্লাব পাওয়া যায়নি' };
  const validated = validateAndPrepareClubQuickLinks(cleanClubId, params.draft);
  if (!validated.ok) return validated;

  const clean = validated.data;
  await setDoc(doc(db, 'clubQuickLinks', cleanClubId), {
    clubId: cleanClubId,
    messenger: clean.messenger,
    showMessenger: clean.showMessenger,
    whatsapp: clean.whatsapp,
    showWhatsapp: clean.showWhatsapp,
    facebookPage: clean.facebookPage,
    showFacebookPage: clean.showFacebookPage,
    facebookGroup: clean.facebookGroup,
    showFacebookGroup: clean.showFacebookGroup,
    youtube: clean.youtube,
    showYoutube: clean.showYoutube,
    customLinks: clean.customLinks,
    updatedBy: params.updatedBy,
    updatedAt: serverTimestamp(),
  });

  // Sync ONLY Facebook Page/Group links to the public club page snapshot if it exists.
  const cleanSlug = (params.slug || '').trim().toLowerCase();
  if (cleanSlug) {
    try {
      const pubRef = doc(db, 'publicClubPages', cleanSlug);
      const pubSnap = await getDoc(pubRef);
      if (pubSnap.exists()) {
        await updateDoc(pubRef, {
          publicSocialLinks: extractPublicFacebookLinks(clean),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Public page may not be published yet or editor may only have clubQuickLinks write rights.
    }
  }

  return { ok: true };
}
