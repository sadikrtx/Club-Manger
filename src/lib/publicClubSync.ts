import { doc, getDoc, getDocFromServer, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { ROLE_META } from './roles';
import { COMMITTEE_ROLES, ClubRole, MemberStatus } from '../types/club';
import { OWNER_CLUB_ID, OWNER_CLUB_SLUG } from '../types/platform';

export interface PublicCommitteeSourceMember {
  id: string;
  name: string;
  role: ClubRole;
  status?: string;
  hasPhoto?: boolean;
}

export interface SyncPublicClubSnapshotInput {
  slug: string;
  clubId: string;
  clubNameBn?: string;
  clubNameEn?: string;
  district?: string;
  logoUrl?: string;
  members: PublicCommitteeSourceMember[];
  photoMap?: Record<string, string>;
  updatedBy: string;
  createIfMissing?: boolean;
}

export interface SyncClubBrandEverywhereInput {
  clubId: string;
  slug: string;
  isOwnerClub?: boolean;
  nameBn?: string;
  nameEn?: string;
  district?: string;
  clubCode?: string;
  hasLogo?: boolean;
  logoDataUrl?: string | null;
  desktopCoverUrl?: string | null;
  mobileCoverUrl?: string | null;
  coverUrl?: string | null;
  updateClubDoc?: boolean;
  updatedBy: string;
  verifyPublicRead?: boolean;
}

export interface SyncClubBrandResult {
  verified: boolean;
  publicLogoUrl: string;
  logoVersion: number;
  error?: string;
}

const DEFAULT_FAVICON_HREF = '/pwa-192x192.png';

/**
 * Appends a cache-busting query param to http(s) URLs.
 * Leaves `data:` and `blob:` URLs untouched since their content already changes.
 */
export function withCacheBust(
  url: string | null | undefined,
  version?: number | string | null,
): string {
  const clean = typeof url === 'string' ? url.trim() : '';
  if (!clean || clean === 'null' || clean === 'undefined') return '';
  if (clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
  if (!version) return clean;
  try {
    const hasProtocol = /^https?:\/\//i.test(clean);
    const parsed = new URL(clean, hasProtocol ? undefined : 'https://clubmanager-bd.web.app');
    parsed.searchParams.set('v', String(version));
    return hasProtocol ? parsed.toString() : `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    const sep = clean.includes('?') ? '&' : '?';
    return `${clean}${sep}v=${encodeURIComponent(String(version))}`;
  }
}

/**
 * Picks the first usable non-empty logo URL from ordered candidates.
 */
export function resolveBrandLogoUrl(
  ...candidates: Array<string | null | undefined>
): string {
  for (const c of candidates) {
    if (typeof c === 'string') {
      const trimmed = c.trim();
      if (trimmed && trimmed !== 'null' && trimmed !== 'undefined') return trimmed;
    }
  }
  return '';
}

/**
 * Resolves the effective club logo for a public page doc + fallback sources,
 * respecting explicit logo removal when `publicClubPages` recorded a `logoVersion` with empty `logoUrl`.
 */
export function resolvePublicPageLogo(params: {
  pubData?: { logoUrl?: string; logoVersion?: number } | null;
  infoData?: { hasLogo?: boolean; logoDataUrl?: string } | null;
  slugData?: { hasLogo?: boolean; logoDataUrl?: string } | null;
}): string {
  const { pubData, infoData, slugData } = params;
  const pubLogo = typeof pubData?.logoUrl === 'string' ? pubData.logoUrl.trim() : '';
  if (pubLogo) return pubLogo;

  // If publicClubPages explicitly recorded logoVersion and blank logoUrl, honor removal
  // unless another source wasn't cleared — check info/slug too only if logoVersion wasn't set.
  if (pubData && typeof pubData.logoVersion === 'number' && pubData.logoVersion > 0 && pubLogo === '') {
    return '';
  }

  const infoLogo =
    infoData && infoData.hasLogo !== false ? (infoData.logoDataUrl || '').trim() : '';
  if (infoLogo) return infoLogo;

  const slugLogo =
    slugData && slugData.hasLogo !== false ? (slugData.logoDataUrl || '').trim() : '';
  if (slugLogo) return slugLogo;

  return '';
}

/**
 * Updates `document.title`, favicon, and OpenGraph tags dynamically on public club pages.
 */
export function setDynamicHeadBrand(params: {
  title: string;
  description?: string;
  logoUrl?: string | null;
}): void {
  if (typeof document === 'undefined') return;
  const cleanTitle = (params.title || '').trim();
  if (cleanTitle) document.title = cleanTitle;

  const setMeta = (selector: string, attrs: Record<string, string>, content: string) => {
    let el = document.head.querySelector(selector) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      Object.entries(attrs).forEach(([k, v]) => el?.setAttribute(k, v));
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  if (cleanTitle) {
    setMeta('meta[property="og:title"]', { property: 'og:title' }, cleanTitle);
  }
  const cleanDesc = (params.description || '').trim();
  if (cleanDesc) {
    setMeta('meta[name="description"]', { name: 'description' }, cleanDesc.slice(0, 220));
    setMeta('meta[property="og:description"]', { property: 'og:description' }, cleanDesc.slice(0, 220));
  }

  const cleanLogo = resolveBrandLogoUrl(params.logoUrl);
  if (cleanLogo) {
    setMeta('meta[property="og:image"]', { property: 'og:image' }, cleanLogo);
  }

  const iconHref = cleanLogo || DEFAULT_FAVICON_HREF;
  const updateIconLink = (rel: string) => {
    let link = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    link.href = iconHref;
    if (cleanLogo.startsWith('data:image/jpeg')) link.type = 'image/jpeg';
    else if (cleanLogo.startsWith('data:image/webp')) link.type = 'image/webp';
    else if (cleanLogo.startsWith('data:image/png')) link.type = 'image/png';
    else if (!cleanLogo) link.type = 'image/png';
  };
  updateIconLink('icon');
  updateIconLink('apple-touch-icon');
}

export function buildPublicCommitteeList(
  members: PublicCommitteeSourceMember[],
  photoMap: Record<string, string> = {},
): Array<{ name: string; roleLabel: string; photoUrl: string }> {
  return members
    .filter(
      (m) =>
        (!m.status || m.status === MemberStatus.ACTIVE) &&
        COMMITTEE_ROLES.includes(m.role),
    )
    .sort((a, b) => COMMITTEE_ROLES.indexOf(a.role) - COMMITTEE_ROLES.indexOf(b.role))
    .map((m) => ({
      name: m.name,
      roleLabel: ROLE_META[m.role]?.label || 'কমিটি',
      photoUrl: m.hasPhoto && photoMap[m.id] ? photoMap[m.id] : '',
    }));
}

/**
 * Keeps `publicClubPages/{slug}` committee list, active `memberCount`, and optional club name/logo
 * synchronized whenever member roles or approvals change (never leaks PII).
 */
export async function syncPublicClubSnapshot(
  input: SyncPublicClubSnapshotInput,
): Promise<void> {
  const cleanSlug = (input.slug || '').trim().toLowerCase();
  if (!cleanSlug || !input.clubId) return;

  const activeMembers = input.members.filter(
    (m) => !m.status || m.status === MemberStatus.ACTIVE,
  );
  const committee = buildPublicCommitteeList(activeMembers, input.photoMap);
  const memberCount = activeMembers.length;

  const publicRef = doc(db, 'publicClubPages', cleanSlug);
  const snap = await getDoc(publicRef).catch(() => null);

  if (snap?.exists()) {
    const patch: Record<string, unknown> = {
      committee,
      memberCount,
      updatedBy: input.updatedBy,
      updatedAt: serverTimestamp(),
    };
    if (typeof input.clubNameBn === 'string' && input.clubNameBn.trim()) {
      patch.clubNameBn = input.clubNameBn.trim().slice(0, 160);
    }
    if (typeof input.clubNameEn === 'string' && input.clubNameEn.trim()) {
      patch.clubNameEn = input.clubNameEn.trim().slice(0, 120);
    }
    if (typeof input.district === 'string' && input.district.trim()) {
      patch.district = input.district.trim().slice(0, 100);
    }
    if (typeof input.logoUrl === 'string') {
      patch.logoUrl = input.logoUrl;
    }
    await updateDoc(publicRef, patch).catch(() => {});
  } else if (input.createIfMissing) {
    await setDoc(
      publicRef,
      {
        slug: cleanSlug,
        clubId: input.clubId,
        clubNameBn: input.clubNameBn || '',
        clubNameEn: input.clubNameEn || '',
        district: input.district || '',
        logoUrl: input.logoUrl || '',
        enabled: true,
        committee,
        memberCount,
        updatedBy: input.updatedBy,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ).catch(() => {});
  }

  const slugPatch: Record<string, unknown> = {
    memberCount,
    updatedAt: serverTimestamp(),
  };
  if (typeof input.clubNameBn === 'string' && input.clubNameBn.trim()) {
    slugPatch.clubNameBn = input.clubNameBn.trim().slice(0, 160);
  }
  if (typeof input.clubNameEn === 'string' && input.clubNameEn.trim()) {
    slugPatch.clubNameEn = input.clubNameEn.trim().slice(0, 120);
  }
  if (typeof input.logoUrl === 'string') {
    const trimmedLogo = input.logoUrl.trim();
    if (!trimmedLogo) {
      slugPatch.hasLogo = false;
      slugPatch.logoDataUrl = '';
    } else if (trimmedLogo.length <= 220000) {
      slugPatch.hasLogo = true;
      slugPatch.logoDataUrl = trimmedLogo;
    }
  }
  await setDoc(doc(db, 'clubSlugs', cleanSlug), slugPatch, { merge: true }).catch(() => {});
}

/**
 * Single source-of-truth propagation for club logo, club name, and desktop/mobile covers.
 * Updates `publicClubPages/{slug}`, `clubSlugs/{slug}`, optionally `clubs/{clubId}` and `clubCodes/{code}`,
 * and verifies that reading `publicClubPages/{slug}` returns the expected logo before reporting success.
 */
export async function syncClubBrandEverywhere(
  input: SyncClubBrandEverywhereInput,
): Promise<SyncClubBrandResult> {
  const cleanSlug = (input.slug || (input.isOwnerClub ? OWNER_CLUB_SLUG : '')).trim().toLowerCase();
  const cleanClubId = (input.clubId || (input.isOwnerClub ? OWNER_CLUB_ID : '')).trim();
  const logoVersion = Date.now();
  const hasLogoInput = 'hasLogo' in input || 'logoDataUrl' in input;
  const normalizedLogo =
    input.hasLogo === false ? '' : typeof input.logoDataUrl === 'string' ? input.logoDataUrl.trim() : undefined;
  const finalHasLogo =
    hasLogoInput
      ? Boolean((input.hasLogo ?? Boolean(normalizedLogo)) && normalizedLogo)
      : undefined;
  const safeSlugLogo =
    typeof normalizedLogo === 'string' && normalizedLogo.length <= 220000
      ? normalizedLogo
      : normalizedLogo === ''
        ? ''
        : undefined;

  if (!cleanSlug || !cleanClubId) {
    return { verified: false, publicLogoUrl: '', logoVersion, error: 'ক্লাব স্লাগ পাওয়া যায়নি।' };
  }

  try {
    // 1. publicClubPages/{slug} (public showcase page /c/:slug)
    const publicPatch: Record<string, unknown> = {
      slug: cleanSlug,
      clubId: cleanClubId,
      enabled: true,
      updatedBy: input.updatedBy,
      updatedAt: serverTimestamp(),
    };
    if (typeof input.nameBn === 'string' && input.nameBn.trim()) {
      publicPatch.clubNameBn = input.nameBn.trim().slice(0, 160);
    }
    if (typeof input.nameEn === 'string' && input.nameEn.trim()) {
      publicPatch.clubNameEn = input.nameEn.trim().slice(0, 120);
    }
    if (typeof input.district === 'string') {
      publicPatch.district = input.district.trim().slice(0, 100);
    }
    if (typeof input.clubCode === 'string' && input.clubCode.trim()) {
      publicPatch.clubCode = input.clubCode.trim().toUpperCase().slice(0, 32);
    }
    if (hasLogoInput) {
      publicPatch.logoUrl = finalHasLogo ? normalizedLogo || '' : '';
      publicPatch.logoVersion = logoVersion;
    }
    if ('desktopCoverUrl' in input) {
      publicPatch.desktopCoverUrl = typeof input.desktopCoverUrl === 'string' ? input.desktopCoverUrl : '';
      publicPatch.coverUpdatedAt = logoVersion;
    }
    if ('mobileCoverUrl' in input) {
      publicPatch.mobileCoverUrl = typeof input.mobileCoverUrl === 'string' ? input.mobileCoverUrl : '';
      publicPatch.coverUpdatedAt = logoVersion;
    }
    if ('coverUrl' in input) {
      publicPatch.coverUrl = typeof input.coverUrl === 'string' ? input.coverUrl : '';
      publicPatch.coverUpdatedAt = logoVersion;
    }

    await setDoc(doc(db, 'publicClubPages', cleanSlug), publicPatch, { merge: true });

    // 2. clubSlugs/{slug} (join search, login/apply brand fallback, club switcher)
    const slugPatch: Record<string, unknown> = {
      slug: cleanSlug,
      clubId: cleanClubId,
      updatedAt: serverTimestamp(),
    };
    if (typeof input.nameBn === 'string' && input.nameBn.trim()) {
      slugPatch.clubNameBn = input.nameBn.trim().slice(0, 140);
    }
    if (typeof input.nameEn === 'string' && input.nameEn.trim()) {
      slugPatch.clubNameEn = input.nameEn.trim().slice(0, 120);
    }
    if (typeof input.district === 'string') {
      slugPatch.district = input.district.trim().slice(0, 100);
    }
    if (typeof finalHasLogo === 'boolean' && typeof safeSlugLogo === 'string') {
      slugPatch.hasLogo = finalHasLogo;
      slugPatch.logoDataUrl = finalHasLogo ? safeSlugLogo : '';
    }
    await setDoc(doc(db, 'clubSlugs', cleanSlug), slugPatch, { merge: true }).catch(() => {});

    // 3. clubs/{clubId} (Super Admin all-clubs list/detail, activeClub context)
    if (input.updateClubDoc !== false) {
      const clubRef = doc(db, 'clubs', cleanClubId);
      const clubSnap = await getDoc(clubRef).catch(() => null);
      if (clubSnap?.exists()) {
        const clubPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (typeof input.nameBn === 'string' && input.nameBn.trim()) {
          clubPatch.nameBn = input.nameBn.trim().slice(0, 140);
        }
        if (typeof input.nameEn === 'string' && input.nameEn.trim()) {
          clubPatch.nameEn = input.nameEn.trim().slice(0, 120);
        }
        if (typeof finalHasLogo === 'boolean' && typeof safeSlugLogo === 'string') {
          clubPatch.hasLogo = finalHasLogo;
          clubPatch.logoDataUrl = finalHasLogo ? safeSlugLogo : '';
        }
        if (Object.keys(clubPatch).length > 1) {
          await updateDoc(clubRef, clubPatch).catch(() => {});
        }
      }
    }

    // 4. clubCodes/{code} (code-based join lookup name mirror)
    const cleanCode = (input.clubCode || '').trim().toUpperCase();
    if (cleanCode && typeof input.nameBn === 'string' && input.nameBn.trim()) {
      const codeRef = doc(db, 'clubCodes', cleanCode);
      const codeSnap = await getDoc(codeRef).catch(() => null);
      if (codeSnap?.exists()) {
        await updateDoc(codeRef, {
          clubNameBn: input.nameBn.trim().slice(0, 140),
          ...(typeof input.district === 'string' ? { district: input.district.trim().slice(0, 120) } : {}),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    // 5. Verify public read path returns the new/removed logo before returning success
    if (input.verifyPublicRead === false) {
      return {
        verified: true,
        publicLogoUrl: finalHasLogo ? normalizedLogo || '' : '',
        logoVersion,
      };
    }

    const publicRef = doc(db, 'publicClubPages', cleanSlug);
    const readSnap = await getDocFromServer(publicRef).catch(() => getDoc(publicRef));
    if (!readSnap.exists()) {
      return {
        verified: false,
        publicLogoUrl: '',
        logoVersion,
        error: 'পাবলিক পেজ যাচাই করা যায়নি।',
      };
    }

    const readData = readSnap.data() as { logoUrl?: string };
    const readLogo = typeof readData.logoUrl === 'string' ? readData.logoUrl.trim() : '';

    if (hasLogoInput) {
      const expected = finalHasLogo ? normalizedLogo || '' : '';
      const matched = expected ? readLogo === expected : readLogo === '';
      if (!matched) {
        return {
          verified: false,
          publicLogoUrl: readLogo,
          logoVersion,
          error: 'পাবলিক পেজে নতুন লোগো নিশ্চিত হয়নি। আবার চেষ্টা করুন।',
        };
      }
    }

    return {
      verified: true,
      publicLogoUrl: readLogo,
      logoVersion,
    };
  } catch (err) {
    return {
      verified: false,
      publicLogoUrl: '',
      logoVersion,
      error: err instanceof Error ? err.message : 'পাবলিক পেজ সিঙ্ক করা যায়নি।',
    };
  }
}
