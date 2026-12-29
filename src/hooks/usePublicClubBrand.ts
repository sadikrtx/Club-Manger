import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import { OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import {
  DEFAULT_PLATFORM_SETTINGS,
  OWNER_CLUB_ID,
  OWNER_CLUB_SLUG,
  type ClubSlugRecord,
} from '../types/platform';
import {
  resolvePublicPageLogo,
  setDynamicHeadBrand,
  withCacheBust,
} from '../lib/publicClubSync';

export interface ResolvedPublicBrand {
  slug: string | null;
  clubId: string | null;
  isSpecificClub: boolean;
  isOwnerClub: boolean;
  nameBn: string;
  nameEn: string;
  tagline: string;
  logoUrl: string | null;
  loading: boolean;
  notFound: boolean;
}

/**
 * Resolves branding for public auth/apply screens.
 * - When a `:slug` param is present (e.g. `/c/:slug/committee-login`), resolves that club dynamically.
 * - When no slug is present (generic `/login`, `/committee-login`, `/signup`, `/forgot-password`),
 *   uses the platform product name (`platformSettings.appName`) instead of hardcoding any single club.
 */
export function usePublicClubBrand(rawSlug?: string): ResolvedPublicBrand {
  const { platformSettings } = usePlatform();
  const cleanSlug = (rawSlug || '').trim().toLowerCase();
  const platformName = platformSettings.appName || DEFAULT_PLATFORM_SETTINGS.appName;
  const platformTagline =
    platformSettings.tagline || DEFAULT_PLATFORM_SETTINGS.tagline;

  const [state, setState] = useState<{
    slug: string | null;
    clubId: string | null;
    nameBn: string;
    nameEn: string;
    tagline: string;
    logoUrl: string | null;
    loading: boolean;
    notFound: boolean;
  }>({
    slug: cleanSlug || null,
    clubId: cleanSlug === OWNER_CLUB_SLUG ? OWNER_CLUB_ID : null,
    nameBn: cleanSlug === OWNER_CLUB_SLUG ? OFFICIAL_CLUB_NAME_BN : platformName,
    nameEn: cleanSlug === OWNER_CLUB_SLUG ? OFFICIAL_CLUB_NAME_EN : platformName,
    tagline: platformTagline,
    logoUrl: null,
    loading: Boolean(cleanSlug),
    notFound: false,
  });

  useEffect(() => {
    if (!cleanSlug) {
      setState({
        slug: null,
        clubId: null,
        nameBn: platformName,
        nameEn: platformName,
        tagline: platformTagline,
        logoUrl: null,
        loading: false,
        notFound: false,
      });
      return;
    }

    let active = true;
    setState((prev) => ({ ...prev, slug: cleanSlug, loading: true, notFound: false }));

    if (cleanSlug === OWNER_CLUB_SLUG) {
      Promise.all([
        getDoc(doc(db, 'publicClubInfo', 'main')).catch(() => null),
        getDoc(doc(db, 'publicClubPages', OWNER_CLUB_SLUG)).catch(() => null),
        getDoc(doc(db, 'clubSlugs', OWNER_CLUB_SLUG)).catch(() => null),
      ])
        .then(([infoSnap, pubSnap, slugSnap]) => {
          if (!active) return;
          const infoData = infoSnap?.exists()
            ? (infoSnap.data() as {
                nameBn?: string;
                nameEn?: string;
                applicationIntro?: string;
                hasLogo?: boolean;
                logoDataUrl?: string;
              })
            : null;
          const pubData = pubSnap?.exists()
            ? (pubSnap.data() as {
                clubNameBn?: string;
                clubNameEn?: string;
                about?: string;
                logoUrl?: string;
                logoVersion?: number;
              })
            : null;
          const slugData = slugSnap?.exists()
            ? (slugSnap.data() as ClubSlugRecord)
            : null;
          const resolvedLogo = withCacheBust(
            resolvePublicPageLogo({ pubData, infoData, slugData }),
            pubData?.logoVersion,
          );
          setState({
            slug: OWNER_CLUB_SLUG,
            clubId: OWNER_CLUB_ID,
            nameBn: pubData?.clubNameBn || infoData?.nameBn || slugData?.clubNameBn || OFFICIAL_CLUB_NAME_BN,
            nameEn: pubData?.clubNameEn || infoData?.nameEn || slugData?.clubNameEn || OFFICIAL_CLUB_NAME_EN,
            tagline: pubData?.about || infoData?.applicationIntro || platformTagline,
            logoUrl: resolvedLogo || null,
            loading: false,
            notFound: false,
          });
        })
        .catch(() => {
          if (!active) return;
          setState({
            slug: OWNER_CLUB_SLUG,
            clubId: OWNER_CLUB_ID,
            nameBn: OFFICIAL_CLUB_NAME_BN,
            nameEn: OFFICIAL_CLUB_NAME_EN,
            tagline: platformTagline,
            logoUrl: null,
            loading: false,
            notFound: false,
          });
        });
      return () => {
        active = false;
      };
    }

    Promise.all([
      getDoc(doc(db, 'clubSlugs', cleanSlug)),
      getDoc(doc(db, 'publicClubPages', cleanSlug)).catch(() => null),
    ])
      .then(([slugSnap, pubSnap]) => {
        if (!active) return;
        const pubData =
          pubSnap && pubSnap.exists()
            ? (pubSnap.data() as {
                clubNameBn?: string;
                clubNameEn?: string;
                about?: string;
                logoUrl?: string;
                logoVersion?: number;
              })
            : null;

        if (!slugSnap.exists()) {
          setState({
            slug: cleanSlug,
            clubId: null,
            nameBn: platformName,
            nameEn: platformName,
            tagline: platformTagline,
            logoUrl: null,
            loading: false,
            notFound: true,
          });
          return;
        }

        const data = slugSnap.data() as ClubSlugRecord;
        if (!data.active) {
          setState({
            slug: cleanSlug,
            clubId: null,
            nameBn: platformName,
            nameEn: platformName,
            tagline: platformTagline,
            logoUrl: null,
            loading: false,
            notFound: true,
          });
          return;
        }

        const resolvedLogo = withCacheBust(
          resolvePublicPageLogo({ pubData, slugData: data }),
          pubData?.logoVersion,
        );

        setState({
          slug: cleanSlug,
          clubId: data.clubId,
          nameBn: pubData?.clubNameBn || data.clubNameBn || platformName,
          nameEn: pubData?.clubNameEn || data.clubNameEn || platformName,
          tagline: pubData?.about || `${data.district || ''} · ${platformTagline}`.replace(/^\s*·\s*/, ''),
          logoUrl: resolvedLogo || null,
          loading: false,
          notFound: false,
        });
      })
      .catch(() => {
        if (!active) return;
        setState({
          slug: cleanSlug,
          clubId: null,
          nameBn: platformName,
          nameEn: platformName,
          tagline: platformTagline,
          logoUrl: null,
          loading: false,
          notFound: true,
        });
      });

    return () => {
      active = false;
    };
  }, [cleanSlug, platformName, platformTagline]);

  useEffect(() => {
    setDynamicHeadBrand({
      title: state.nameBn || platformName,
      description: state.tagline || platformTagline,
      logoUrl: cleanSlug ? state.logoUrl : null,
    });
  }, [state.nameBn, state.tagline, state.logoUrl, cleanSlug, platformName, platformTagline]);

  return {
    slug: cleanSlug || null,
    clubId: state.clubId,
    isSpecificClub: Boolean(cleanSlug),
    isOwnerClub: cleanSlug === OWNER_CLUB_SLUG,
    nameBn: state.nameBn,
    nameEn: state.nameEn,
    tagline: state.tagline,
    logoUrl: state.logoUrl,
    loading: state.loading,
    notFound: state.notFound,
  };
}
