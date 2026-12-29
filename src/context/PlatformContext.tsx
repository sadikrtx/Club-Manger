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
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { normalizeEmail } from '../lib/errors';
import { getCurrentMonth } from '../lib/finance';
import { getTodayIso } from '../lib/members';
import { syncPublicClubSnapshot } from '../lib/publicClubSync';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { useAuth } from './AuthContext';
import { AccountStatus, ClubRole, OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import {
  type ClubMembership,
  type ClubRecord,
  type ClubType,
  DEFAULT_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
  OWNER_CLUB_ID,
  OWNER_CLUB_SLUG,
  type PlatformAdminRole,
  type PlatformBroadcast,
  type PlatformSettings,
  type SubscriptionPlan,
  type SuperAdminBootstrapState,
  type SuperAdminEmailEntry,
  type SuperAdminRecord,
  TRIAL_DAYS,
  generateClubCode,
  getDaysRemaining,
  getEffectiveClubStatus,
  maskEmail,
  slugifyClubName,
} from '../types/platform';

const ACTIVE_CLUB_KEY = 'bgsc_active_club_id';

export interface CreateClubInput {
  nameBn: string;
  nameEn: string;
  district: string;
  clubType: ClubType;
  mobile: string;
  desiredSlug?: string;
  planId?: string;
  billingCycle?: 'monthly' | 'yearly';
  logoDataUrl?: string;
  themeColor?: string;
}

export interface PlatformContextValue {
  platformSettings: PlatformSettings;
  platformLogoUrl: string | null;
  platformHeroBannerUrl: string | null;
  platformOgImageUrl: string | null;
  platformFaviconUrl: string | null;
  plans: SubscriptionPlan[];
  plansReady: boolean;
  refetchPlans: () => Promise<void>;
  memberships: ClubMembership[];
  pendingMemberships: ClubMembership[];
  membershipsLoaded: boolean;
  membershipsError: boolean;
  retryMemberships: () => void;
  activeClubId: string;
  activeClub: ClubRecord | null;
  activeClubLoading: boolean;
  activeMembership: ClubMembership | null;
  isOwnerClubActive: boolean;
  activeClubStatus: ReturnType<typeof getEffectiveClubStatus> | null;
  activeDaysRemaining: number | null;
  isSuperAdmin: boolean;
  adminRole: PlatformAdminRole;
  superAdminUnverifiedEmail: boolean;
  superAdminRecord: SuperAdminRecord | null;
  superAdminBootstrap: SuperAdminBootstrapState | null;
  superAdminInitialized: boolean;
  superAdminReady: boolean;
  platformReady: boolean;
  visibleBroadcasts: PlatformBroadcast[];
  dismissBroadcast: (broadcastId: string) => Promise<void>;
  switchClub: (clubId: string) => void;
  createClub: (input: CreateClubInput) => Promise<ClubRecord>;
  leaveClub: (clubId: string) => Promise<void>;
  completeSuperAdminFirstSetup: (adminName?: string) => Promise<void>;
  ensureDefaultPlansSeeded: () => Promise<void>;
  ensureOwnerClubMigrated: () => Promise<void>;
}

export const PlatformContext = createContext<PlatformContextValue | null>(null);

function makeFallbackPlans(): SubscriptionPlan[] {
  return DEFAULT_PLANS.map((p) => ({ ...p }));
}

function makeFallbackOwnerClub(presidentEmail = '', presidentName = ''): ClubRecord {
  return {
    id: OWNER_CLUB_ID,
    slug: OWNER_CLUB_SLUG,
    nameBn: OFFICIAL_CLUB_NAME_BN,
    nameEn: OFFICIAL_CLUB_NAME_EN,
    district: 'বাংলাদেশ',
    clubType: 'student',
    mobile: '',
    presidentUid: '',
    presidentName,
    presidentEmail,
    presidentMobile: '',
    isOwnerClub: true,
    lifetimeFree: true,
    planId: 'vip',
    planName: 'Lifetime Free (Owner)',
    memberLimit: 99999,
    features: {
      sms: true,
      onlinePayment: true,
      tournament: true,
      galleryStorage: true,
      customSlug: true,
    },
    subscriptionStatus: 'lifetime_free',
    trialEndsAt: null,
    subscriptionEndsAt: null,
    suspended: false,
    suspendReason: '',
    privateNote: 'মালিকের নিজস্ব ক্লাব — আজীবন ফ্রি, কখনো বিল হবে না।',
    memberCount: 0,
    lastActiveAt: null,
    hasLogo: false,
    chandaAmount: 0,
    approvalThreshold: 500,
  };
}

function activeClubKeyForUid(uid?: string | null): string {
  return uid ? `${ACTIVE_CLUB_KEY}_${uid}` : ACTIVE_CLUB_KEY;
}

function readStoredActiveClubId(uid?: string | null): string {
  if (!uid) return '';
  try {
    return (
      sessionStorage.getItem(activeClubKeyForUid(uid)) ||
      localStorage.getItem(activeClubKeyForUid(uid)) ||
      ''
    );
  } catch {
    return '';
  }
}

function writeStoredActiveClubId(clubId: string, uid?: string | null): void {
  if (!uid) return;
  try {
    const key = activeClubKeyForUid(uid);
    if (clubId) {
      sessionStorage.setItem(key, clubId);
      localStorage.setItem(key, clubId);
    } else {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

interface CachedMembershipsPayload {
  active: ClubMembership[];
  pending: ClubMembership[];
}

function membershipsCacheKey(uid: string): string {
  return `cm_swr_memberships_v1_${uid}`;
}

const PLATFORM_SETTINGS_CACHE_KEY = 'cm_swr_platform_settings_v1';
const PLANS_CACHE_KEY = 'cm_swr_plans_v1';

export function PlatformProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    () => readSwrCache<PlatformSettings>(PLATFORM_SETTINGS_CACHE_KEY) || DEFAULT_PLATFORM_SETTINGS,
  );
  const [platformLogoUrl, setPlatformLogoUrl] = useState<string | null>(null);
  const [platformHeroBannerUrl, setPlatformHeroBannerUrl] = useState<string | null>(null);
  const [platformOgImageUrl, setPlatformOgImageUrl] = useState<string | null>(null);
  const [platformFaviconUrl, setPlatformFaviconUrl] = useState<string | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(
    () => readSwrCache<SubscriptionPlan[]>(PLANS_CACHE_KEY) || makeFallbackPlans(),
  );
  const [plansReady, setPlansReady] = useState<boolean>(
    () => Boolean(readSwrCache<SubscriptionPlan[]>(PLANS_CACHE_KEY)),
  );
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [pendingMemberships, setPendingMemberships] = useState<ClubMembership[]>([]);
  const [activeClubId, setActiveClubId] = useState<string>('');
  const [activeClubDoc, setActiveClubDoc] = useState<ClubRecord | null>(null);
  const [activeClubLoading, setActiveClubLoading] = useState(false);
  const [superAdminRecord, setSuperAdminRecord] = useState<SuperAdminRecord | null>(null);
  const [superAdminEmailEntry, setSuperAdminEmailEntry] = useState<SuperAdminEmailEntry | null>(null);
  const [superAdminBootstrap, setSuperAdminBootstrap] = useState<SuperAdminBootstrapState | null>(null);
  const [superAdminBootstrapReady, setSuperAdminBootstrapReady] = useState(false);
  const [superAdminUidReady, setSuperAdminUidReady] = useState(false);
  const [superAdminEmailReady, setSuperAdminEmailReady] = useState(false);
  const [broadcasts, setBroadcasts] = useState<PlatformBroadcast[]>([]);
  const [readBroadcastIds, setReadBroadcastIds] = useState<Set<string>>(new Set());
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [membershipsLoadedUid, setMembershipsLoadedUid] = useState<string | null>(null);
  const [membershipsError, setMembershipsError] = useState(false);
  const [membershipsRetryTick, setMembershipsRetryTick] = useState(0);
  const migratedRef = useRef(false);
  const recentlyCreatedClubRef = useRef<{
    clubId: string;
    club: ClubRecord;
    membership: ClubMembership;
    expiresAt: number;
  } | null>(null);

  const hasApprovedOwnerClubProfile =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);

  // Public platform settings listener (no login required)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'platformSettings', 'public'),
      (snap) => {
        if (snap.exists()) {
          const next = {
            ...DEFAULT_PLATFORM_SETTINGS,
            ...(snap.data() as Partial<PlatformSettings>),
          };
          setPlatformSettings(next);
          writeSwrCache(PLATFORM_SETTINGS_CACHE_KEY, next);
        } else {
          setPlatformSettings(DEFAULT_PLATFORM_SETTINGS);
        }
      },
      () => {
        setPlatformSettings((prev) => prev || DEFAULT_PLATFORM_SETTINGS);
      },
    );
    return unsub;
  }, []);

  // Public platform logo listener
  useEffect(() => {
    if (!platformSettings.hasLogo) {
      setPlatformLogoUrl(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'platformSettings', 'logo'),
      (snap) => {
        if (snap.exists()) {
          setPlatformLogoUrl(((snap.data() as { dataUrl?: string }).dataUrl) || null);
        } else {
          setPlatformLogoUrl(null);
        }
      },
      () => setPlatformLogoUrl(null),
    );
    return unsub;
  }, [platformSettings.hasLogo]);

  // Public platform hero banner listener
  useEffect(() => {
    if (!platformSettings.hasHeroBanner) {
      setPlatformHeroBannerUrl(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'platformSettings', 'heroBanner'),
      (snap) => {
        setPlatformHeroBannerUrl(snap.exists() ? ((snap.data() as { dataUrl?: string }).dataUrl || null) : null);
      },
      () => setPlatformHeroBannerUrl(null),
    );
    return unsub;
  }, [platformSettings.hasHeroBanner]);

  // Public platform OG image listener
  useEffect(() => {
    if (!platformSettings.hasOgImage) {
      setPlatformOgImageUrl(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'platformSettings', 'ogImage'),
      (snap) => {
        setPlatformOgImageUrl(snap.exists() ? ((snap.data() as { dataUrl?: string }).dataUrl || null) : null);
      },
      () => setPlatformOgImageUrl(null),
    );
    return unsub;
  }, [platformSettings.hasOgImage]);

  // Public platform favicon listener
  useEffect(() => {
    if (!platformSettings.hasFavicon) {
      setPlatformFaviconUrl(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'platformSettings', 'favicon'),
      (snap) => {
        setPlatformFaviconUrl(snap.exists() ? ((snap.data() as { dataUrl?: string }).dataUrl || null) : null);
      },
      () => setPlatformFaviconUrl(null),
    );
    return unsub;
  }, [platformSettings.hasFavicon]);

  // Live SEO head tag synchronization (title, description, keywords, OG, Twitter, canonical, favicon, JSON-LD)
  useEffect(() => {
    const title = platformSettings.seoTitle?.trim() || `${platformSettings.appName} — বাংলাদেশের ক্লাব ও সংগঠন ব্যবস্থাপনা অ্যাপ`;
    const desc = platformSettings.seoDescription?.trim() || platformSettings.tagline;
    const keywords = platformSettings.seoKeywords?.trim() || '';
    const canonical =
      platformSettings.canonicalUrl?.trim() ||
      (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '');

    document.title = title;

    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector<HTMLMetaElement>(selector);
      if (!content) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', 'name', 'description', desc);
    setMeta('meta[name="keywords"]', 'name', 'keywords', keywords);
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', desc);
    setMeta('meta[property="og:site_name"]', 'property', 'og:site_name', platformSettings.appName);
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonical);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', desc);

    const ogImg = platformOgImageUrl || platformLogoUrl || '';
    if (ogImg && ogImg.startsWith('http')) {
      setMeta('meta[property="og:image"]', 'property', 'og:image', ogImg);
      setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', ogImg);
    }

    if (canonical) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        document.head.appendChild(link);
      }
      link.setAttribute('href', canonical);
    }

    const iconHref = platformFaviconUrl || platformLogoUrl || '';
    if (iconHref) {
      let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!icon) {
        icon = document.createElement('link');
        icon.setAttribute('rel', 'icon');
        document.head.appendChild(icon);
      }
      icon.setAttribute('type', iconHref.startsWith('data:image/png') ? 'image/png' : 'image/jpeg');
      icon.setAttribute('href', iconHref);
    }

    let ld = document.getElementById('club-manager-jsonld') as HTMLScriptElement | null;
    if (!ld) {
      ld = document.createElement('script');
      ld.id = 'club-manager-jsonld';
      ld.type = 'application/ld+json';
      document.head.appendChild(ld);
    }
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: platformSettings.appName,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'All',
      description: desc,
      url: canonical || undefined,
    });
  }, [platformSettings, platformOgImageUrl, platformFaviconUrl, platformLogoUrl]);

  // Public plans listener (falls back to default seeded pricing if empty/unavailable)
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'plans'), limit(20)),
      (snap) => {
        if (snap.empty) {
          setPlans(makeFallbackPlans());
        } else {
          const list = snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SubscriptionPlan, 'id'>),
            }))
            .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
          setPlans(list);
          writeSwrCache(PLANS_CACHE_KEY, list);
        }
        setPlansReady(true);
      },
      () => {
        setPlans((prev) => (prev.length > 0 ? prev : makeFallbackPlans()));
        setPlansReady(true);
      },
    );
    return unsub;
  }, []);

  const refetchPlans = useCallback(async () => {
    try {
      const snap = await getDocs(query(collection(db, 'plans'), limit(20)));
      if (snap.empty) {
        setPlans(makeFallbackPlans());
      } else {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SubscriptionPlan, 'id'>),
          }))
          .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
        setPlans(list);
        writeSwrCache(PLANS_CACHE_KEY, list);
      }
    } catch {
      // keep existing plans on transient failure
    } finally {
      setPlansReady(true);
    }
  }, []);

  // Permanent Super Admin bootstrap lock check (public non-PII doc: system/superAdminBootstrap)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'system', 'superAdminBootstrap'),
      (snap) => {
        if (snap.exists()) {
          setSuperAdminBootstrap(snap.data() as SuperAdminBootstrapState);
        } else {
          setSuperAdminBootstrap(null);
        }
        setSuperAdminBootstrapReady(true);
      },
      () => {
        setSuperAdminBootstrapReady(true);
      },
    );
    return unsub;
  }, []);

  // Super Admin UID check (isolated doc in superAdmins/{uid})
  useEffect(() => {
    if (!firebaseUser) {
      setSuperAdminRecord(null);
      setSuperAdminUidReady(true);
      return;
    }
    setSuperAdminUidReady(false);
    const unsub = onSnapshot(
      doc(db, 'superAdmins', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as SuperAdminRecord;
          setSuperAdminRecord(data.active ? data : null);
        } else {
          setSuperAdminRecord(null);
        }
        setSuperAdminUidReady(true);
      },
      () => {
        setSuperAdminRecord(null);
        setSuperAdminUidReady(true);
      },
    );
    return unsub;
  }, [firebaseUser]);

  // Super Admin email allowlist check (superAdminEmails/{emailLower})
  useEffect(() => {
    const emailLower = normalizeEmail(firebaseUser?.email || '');
    if (!firebaseUser || !emailLower || !firebaseUser.emailVerified) {
      setSuperAdminEmailEntry(null);
      setSuperAdminEmailReady(true);
      return;
    }
    setSuperAdminEmailReady(false);
    const unsub = onSnapshot(
      doc(db, 'superAdminEmails', emailLower),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as SuperAdminEmailEntry;
          setSuperAdminEmailEntry(data.active ? data : null);
        } else {
          setSuperAdminEmailEntry(null);
        }
        setSuperAdminEmailReady(true);
      },
      () => {
        setSuperAdminEmailEntry(null);
        setSuperAdminEmailReady(true);
      },
    );
    return unsub;
  }, [firebaseUser]);

  const retryMemberships = useCallback(() => {
    setMembershipsError(false);
    setMembershipsLoaded(false);
    setMembershipsLoadedUid(null);
    setMembershipsRetryTick((n) => n + 1);
  }, []);

  // User's active club memberships (uid-scoped SWR cache + authoritative live listener)
  useEffect(() => {
    if (!firebaseUser) {
      setMemberships([]);
      setPendingMemberships([]);
      setMembershipsError(false);
      setMembershipsLoaded(true);
      setMembershipsLoadedUid(null);
      setActiveClubId('');
      return;
    }

    const uid = firebaseUser.uid;
    const cached = readSwrCache<CachedMembershipsPayload>(membershipsCacheKey(uid));
    setMembershipsError(false);
    let settled = false;

    if (cached && Array.isArray(cached.active) && Array.isArray(cached.pending)) {
      setMemberships(cached.active);
      setPendingMemberships(cached.pending);
      // Only treat cache as immediately usable offline when it actually has clubs;
      // otherwise wait for the live authoritative query so a stale empty cache never dumps a member onto /portal.
      const hasOfflineData =
        typeof navigator !== 'undefined' && navigator.onLine === false && cached.active.length > 0;
      setMembershipsLoaded(hasOfflineData);
      setMembershipsLoadedUid(hasOfflineData ? uid : null);
    } else {
      setMemberships([]);
      setPendingMemberships([]);
      setMembershipsLoaded(false);
      setMembershipsLoadedUid(null);
    }

    const handleFailureOrTimeout = (err?: unknown) => {
      if (settled) return;
      settled = true;
      if (err) console.warn('Club membership query failed:', err);
      // Never wipe to [] and pretend loaded on network/timeout/permission failure —
      // keep cached clubs if available offline, otherwise expose retry state.
      if (cached && Array.isArray(cached.active) && cached.active.length > 0) {
        setMemberships(cached.active);
        setPendingMemberships(cached.pending || []);
        setMembershipsError(false);
        setMembershipsLoaded(true);
        setMembershipsLoadedUid(uid);
      } else {
        setMembershipsError(true);
        setMembershipsLoaded(false);
        setMembershipsLoadedUid(uid);
      }
    };

    const queryTimeout = window.setTimeout(() => {
      handleFailureOrTimeout();
    }, 12000);

    const q = query(
      collection(db, 'clubMemberships'),
      where('uid', '==', uid),
      limit(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        settled = true;
        window.clearTimeout(queryTimeout);
        const all = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ClubMembership, 'id'>),
        }));
        const liveList = all.filter((m) => m.status === 'active');
        const pendingList = all.filter((m) => m.status === 'pending' || m.status === 'rejected');
        const recent = recentlyCreatedClubRef.current;
        const nextActive =
          recent &&
          Date.now() < recent.expiresAt &&
          !liveList.some((m) => m.clubId === recent.clubId)
            ? [recent.membership, ...liveList]
            : liveList;
        setMemberships(nextActive);
        setPendingMemberships(pendingList);
        writeSwrCache<CachedMembershipsPayload>(membershipsCacheKey(uid), {
          active: nextActive,
          pending: pendingList,
        });
        setMembershipsError(false);
        setMembershipsLoaded(true);
        setMembershipsLoadedUid(uid);
      },
      (err) => {
        window.clearTimeout(queryTimeout);
        handleFailureOrTimeout(err);
      },
    );
    return () => {
      window.clearTimeout(queryTimeout);
      unsub();
    };
  }, [firebaseUser, membershipsRetryTick]);

  // Pick default active club cleanly per-uid without wiping a freshly created club
  useEffect(() => {
    if (!firebaseUser) {
      setActiveClubId('');
      return;
    }
    const uid = firebaseUser.uid;
    const recent = recentlyCreatedClubRef.current;
    const recentActive =
      recent && Date.now() < recent.expiresAt ? recent.clubId : '';
    const stored = readStoredActiveClubId(uid);
    const validStored =
      (stored === OWNER_CLUB_ID && hasApprovedOwnerClubProfile) ||
      memberships.some((m) => m.clubId === stored) ||
      (Boolean(stored) && (stored === recentActive || stored === activeClubDoc?.id));

    if (validStored && stored) {
      if (activeClubId !== stored) setActiveClubId(stored);
      return;
    }

    if (recentActive) {
      if (activeClubId !== recentActive) setActiveClubId(recentActive);
      writeStoredActiveClubId(recentActive, uid);
      return;
    }

    if (!membershipsLoaded || membershipsLoadedUid !== uid) {
      return;
    }

    if (hasApprovedOwnerClubProfile) {
      setActiveClubId(OWNER_CLUB_ID);
      writeStoredActiveClubId(OWNER_CLUB_ID, uid);
    } else if (memberships.length > 0) {
      const next = memberships[0].clubId;
      setActiveClubId(next);
      writeStoredActiveClubId(next, uid);
    } else {
      setActiveClubId('');
    }
  }, [firebaseUser, hasApprovedOwnerClubProfile, memberships, membershipsLoaded, membershipsLoadedUid, activeClubId, activeClubDoc?.id]);

  // Listen to active club document
  useEffect(() => {
    if (!firebaseUser || !activeClubId) {
      setActiveClubDoc(null);
      setActiveClubLoading(false);
      return;
    }
    const recent = recentlyCreatedClubRef.current;
    const hasRecentMatch = Boolean(recent && recent.clubId === activeClubId && Date.now() < recent.expiresAt);
    if (hasRecentMatch && recent) {
      setActiveClubDoc((prev) => (prev?.id === activeClubId ? prev : recent.club));
      setActiveClubLoading(false);
    } else {
      setActiveClubLoading(true);
    }
    const unsub = onSnapshot(
      doc(db, 'clubs', activeClubId),
      (snap) => {
        if (snap.exists()) {
          setActiveClubDoc({
            id: snap.id,
            ...(snap.data() as Omit<ClubRecord, 'id'>),
          });
          setActiveClubLoading(false);
        } else if (activeClubId === OWNER_CLUB_ID) {
          setActiveClubDoc(makeFallbackOwnerClub());
          setActiveClubLoading(false);
        } else if (hasRecentMatch && recent) {
          setActiveClubDoc(recent.club);
          setActiveClubLoading(false);
        } else {
          setActiveClubDoc(null);
          setActiveClubLoading(false);
        }
      },
      () => {
        if (activeClubId === OWNER_CLUB_ID) {
          setActiveClubDoc(makeFallbackOwnerClub());
        } else if (hasRecentMatch && recent) {
          setActiveClubDoc(recent.club);
        } else {
          setActiveClubDoc(null);
        }
        setActiveClubLoading(false);
      },
    );
    return unsub;
  }, [firebaseUser, activeClubId]);

  // Load active platform broadcasts for the active club
  useEffect(() => {
    if (!firebaseUser || !activeClubId) {
      setBroadcasts([]);
      return;
    }
    const q = query(collection(db, 'broadcasts'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PlatformBroadcast, 'id'>),
          }))
          .filter((b) => b.active && b.status !== 'draft')
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setBroadcasts(list);
      },
      () => setBroadcasts([]),
    );
    return unsub;
  }, [firebaseUser, activeClubId]);

  // Track dismissed/read broadcasts locally + Firestore
  useEffect(() => {
    if (!activeClubId) return;
    try {
      const raw = localStorage.getItem(`bgsc_read_bc_${activeClubId}`);
      if (raw) {
        setReadBroadcastIds(new Set(JSON.parse(raw) as string[]));
      } else {
        setReadBroadcastIds(new Set());
      }
    } catch {
      setReadBroadcastIds(new Set());
    }
  }, [activeClubId]);

  const activeClub = useMemo<ClubRecord | null>(() => {
    if (!activeClubId) return null;
    if (activeClubDoc && activeClubDoc.id === activeClubId) return activeClubDoc;
    const recent = recentlyCreatedClubRef.current;
    if (recent && recent.clubId === activeClubId && Date.now() < recent.expiresAt) {
      return recent.club;
    }
    if (activeClubId === OWNER_CLUB_ID) return makeFallbackOwnerClub();
    return null;
  }, [activeClubId, activeClubDoc]);

  const activeMembership = useMemo<ClubMembership | null>(() => {
    if (!activeClubId) return null;
    const found = memberships.find((m) => m.clubId === activeClubId);
    if (found) return found;
    if (activeClubId === OWNER_CLUB_ID && hasApprovedOwnerClubProfile && profile) {
      return {
        id: `${profile.uid}_${OWNER_CLUB_ID}`,
        uid: profile.uid,
        clubId: OWNER_CLUB_ID,
        clubNameBn: activeClub?.nameBn || OFFICIAL_CLUB_NAME_BN,
        clubSlug: OWNER_CLUB_SLUG,
        role: (profile.role || ClubRole.MEMBER) as ClubRole,
        status: 'active',
        memberId: '',
        memberNumber: '',
        userName: profile.name,
        userEmail: profile.email,
      };
    }
    return null;
  }, [activeClubId, activeClub?.nameBn, memberships, hasApprovedOwnerClubProfile, profile]);

  const sellModeEnabled = Boolean(platformSettings.sellModeEnabled);

  const activeClubStatus = useMemo(() => {
    if (!activeClub) return null;
    if (!sellModeEnabled) {
      return activeClub.suspended ? 'suspended' : 'lifetime_free';
    }
    return getEffectiveClubStatus(activeClub);
  }, [activeClub, sellModeEnabled]);

  const activeDaysRemaining = useMemo(
    () => (activeClub && sellModeEnabled ? getDaysRemaining(activeClub) : null),
    [activeClub, sellModeEnabled],
  );

  const visibleBroadcasts = useMemo(() => {
    if (!activeClub || !activeClubStatus) return [];
    const nowMs = Date.now();
    const isPresident =
      activeMembership?.role === 'president' ||
      activeClub.presidentUid === firebaseUser?.uid ||
      profile?.role === 'president';
    return broadcasts.filter((b) => {
      if (readBroadcastIds.has(b.id)) return false;
      if (b.scheduledFor?.toMillis && b.scheduledFor.toMillis() > nowMs) return false;
      if ((b.presidentsOnly || b.segment === 'presidents') && !isPresident) return false;
      if (b.segment === 'all' || b.segment === 'presidents') return true;
      if (b.segment === 'specific') {
        return Array.isArray(b.targetClubIds) && b.targetClubIds.includes(activeClub.id);
      }
      if (!sellModeEnabled) return false;
      if (b.segment === 'trial') return activeClubStatus === 'trial';
      if (b.segment === 'expiring') {
        return (
          activeClubStatus === 'expired' ||
          (activeDaysRemaining !== null && activeDaysRemaining <= 7)
        );
      }
      if (b.segment === 'plan') return b.targetPlanId === activeClub.planId;
      return false;
    });
  }, [
    broadcasts,
    readBroadcastIds,
    activeClub,
    activeClubStatus,
    activeDaysRemaining,
    sellModeEnabled,
    activeMembership?.role,
    firebaseUser?.uid,
    profile?.role,
  ]);

  const dismissBroadcast = useCallback(
    async (broadcastId: string) => {
      if (!activeClubId) return;
      const next = new Set(readBroadcastIds);
      next.add(broadcastId);
      setReadBroadcastIds(next);
      try {
        localStorage.setItem(`bgsc_read_bc_${activeClubId}`, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      try {
        await setDoc(
          doc(db, 'broadcastReads', `${broadcastId}_${activeClubId}`),
          {
            broadcastId,
            clubId: activeClubId,
            clubNameBn: activeClub?.nameBn || activeClubId,
            uid: firebaseUser?.uid || '',
            role: activeMembership?.role || profile?.role || '',
            readAt: serverTimestamp(),
          },
          { merge: true },
        );
        await updateDoc(doc(db, 'broadcasts', broadcastId), {
          readCount: increment(1),
        });
      } catch {
        // Non-blocking if rules not yet deployed
      }
    },
    [activeClubId, activeClub?.nameBn, readBroadcastIds, firebaseUser?.uid, activeMembership?.role, profile?.role],
  );

  const switchClub = useCallback((clubId: string) => {
    setActiveClubId(clubId);
    writeStoredActiveClubId(clubId, firebaseUser?.uid);
  }, [firebaseUser?.uid]);

  // Additive migration ONLY for Banbaria Genius Student Club (never deletes/alters Banbaria data)
  const ensureOwnerClubMigrated = useCallback(async () => {
    if (!firebaseUser || migratedRef.current) return;
    migratedRef.current = true;
    try {
      const clubRef = doc(db, 'clubs', OWNER_CLUB_ID);
      const existing = await getDoc(clubRef);
      if (existing.exists()) return;

      const batch = writeBatch(db);
      batch.set(clubRef, {
        id: OWNER_CLUB_ID,
        slug: OWNER_CLUB_SLUG,
        nameBn: OFFICIAL_CLUB_NAME_BN,
        nameEn: OFFICIAL_CLUB_NAME_EN,
        district: 'বাংলাদেশ',
        clubType: 'student',
        mobile: profile?.phone || '',
        presidentUid: profile?.role === ClubRole.PRESIDENT ? firebaseUser.uid : '',
        presidentName: profile?.role === ClubRole.PRESIDENT ? profile.name || '' : '',
        presidentEmail: profile?.role === ClubRole.PRESIDENT ? normalizeEmail(profile.email) : '',
        presidentMobile: profile?.role === ClubRole.PRESIDENT ? profile.phone || '' : '',
        isOwnerClub: true,
        lifetimeFree: true,
        planId: 'vip',
        planName: 'Lifetime Free (Owner)',
        memberLimit: 99999,
        features: {
          sms: true,
          onlinePayment: true,
          tournament: true,
          galleryStorage: true,
          customSlug: true,
        },
        subscriptionStatus: 'lifetime_free',
        trialEndsAt: null,
        subscriptionEndsAt: null,
        suspended: false,
        suspendReason: '',
        privateNote: 'মালিকের নিজস্ব ক্লাব — আজীবন ফ্রি, কখনো বিল হবে না।',
        memberCount: 1,
        lastActiveAt: serverTimestamp(),
        hasLogo: false,
        chandaAmount: 0,
        approvalThreshold: 500,
        archived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'clubSlugs', OWNER_CLUB_SLUG), {
        slug: OWNER_CLUB_SLUG,
        clubId: OWNER_CLUB_ID,
        clubNameBn: OFFICIAL_CLUB_NAME_BN,
        clubNameEn: OFFICIAL_CLUB_NAME_EN,
        district: 'বাংলাদেশ',
        clubType: 'student',
        hasLogo: false,
        isOwnerClub: true,
        active: true,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch {
      migratedRef.current = false;
    }
  }, [firebaseUser, profile]);

  const ensureDefaultPlansSeeded = useCallback(async () => {
    try {
      const batch = writeBatch(db);
      for (const p of DEFAULT_PLANS) {
        const ref = doc(db, 'plans', p.id);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          batch.set(ref, {
            ...p,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      console.warn('Default plans seed skipped:', err);
    }
  }, []);

  const isSuperAdmin = Boolean(
    firebaseUser &&
      (superAdminRecord?.active || (firebaseUser.emailVerified && superAdminEmailEntry?.active)),
  );

  const adminRole: PlatformAdminRole = useMemo(() => {
    if (superAdminRecord?.active) {
      if (superAdminRecord.isOwner || !superAdminRecord.role) return 'super_admin';
      return superAdminRecord.role;
    }
    if (firebaseUser?.emailVerified && superAdminEmailEntry?.active) {
      if (superAdminEmailEntry.isOwner || !superAdminEmailEntry.role) return 'super_admin';
      return superAdminEmailEntry.role;
    }
    return 'support';
  }, [firebaseUser?.emailVerified, superAdminEmailEntry, superAdminRecord]);

  const createClub = useCallback(
    async (input: CreateClubInput): Promise<ClubRecord> => {
      if (!firebaseUser) {
        throw new Error('ক্লাব খুলতে আগে লগইন করুন।');
      }
      const nameBn = input.nameBn.trim();
      const nameEn = input.nameEn.trim();
      const district = input.district.trim();
      const mobile = input.mobile.trim();

      if (!nameBn || !nameEn) {
        throw new Error('ক্লাবের বাংলা ও ইংরেজি নাম লিখুন।');
      }
      if (!district) {
        throw new Error('এলাকা বা জেলার নাম লিখুন।');
      }
      if (!mobile || mobile.length < 10) {
        throw new Error('সঠিক মোবাইল নম্বর লিখুন।');
      }

      // Enforce Super Admin maxClubsPerOwner limit (Super Admins are exempt)
      if (!isSuperAdmin) {
        const limitMax = Math.max(1, Number(platformSettings.maxClubsPerOwner || 1));
        const ownedCount = memberships.filter(
          (m) => m.status === 'active' && m.role === ClubRole.PRESIDENT && m.clubId !== OWNER_CLUB_ID,
        ).length;
        if (ownedCount >= limitMax) {
          throw new Error(
            `একটি অ্যাকাউন্ট থেকে সর্বোচ্চ ${limitMax}টি ক্লাব খোলা যাবে। অতিরিক্ত ক্লাব খুলতে অ্যাডমিনের অনুমতি নিন।`,
          );
        }
      }

      // Compute unique slug
      let slug = slugifyClubName(input.desiredSlug || nameEn);
      if (slug === OWNER_CLUB_SLUG) {
        slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
      }
      const slugRef = doc(db, 'clubSlugs', slug);
      const slugSnap = await getDoc(slugRef).catch(() => null);
      if (slugSnap?.exists()) {
        slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
      }

      const clubRef = doc(collection(db, 'clubs'));
      const clubId = clubRef.id;
      const memberRef = doc(collection(db, 'clubs', clubId, 'members'));
      const trialEndDate = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
      const trialEndsAt = Timestamp.fromDate(trialEndDate);

      const chosenPlan =
        (input.planId ? plans.find((p) => p.id === input.planId) : undefined) ||
        plans.find((p) => p.id === 'standard') ||
        plans[0] ||
        DEFAULT_PLANS[1];
      const billingCycle: 'monthly' | 'yearly' =
        input.billingCycle === 'yearly' ? 'yearly' : 'monthly';
      const presidentName = (profile?.name || firebaseUser.displayName || 'সভাপতি').trim();
      const presidentEmail = normalizeEmail(firebaseUser.email || profile?.email || '');

      const clubCode = generateClubCode(slug || nameEn);
      const batch = writeBatch(db);
      const clubPayload = {
        id: clubId,
        slug,
        clubCode,
        nameBn: nameBn.slice(0, 140),
        nameEn: nameEn.slice(0, 120),
        district: district.slice(0, 120),
        clubType: input.clubType,
        mobile: mobile.slice(0, 30),
        presidentUid: firebaseUser.uid,
        presidentName: presidentName.slice(0, 100),
        presidentEmail: presidentEmail.slice(0, 128),
        presidentMobile: mobile.slice(0, 30),
        createdByUid: firebaseUser.uid,
        isOwnerClub: false,
        lifetimeFree: false,
        planId: chosenPlan.id,
        planName: chosenPlan.name,
        billingCycle,
        memberLimit: chosenPlan.memberLimit,
        features: { ...chosenPlan.features },
        subscriptionStatus: 'trial' as const,
        trialEndsAt,
        subscriptionEndsAt: null,
        suspended: false,
        suspendReason: '',
        privateNote: '',
        memberCount: 1,
        lastActiveAt: serverTimestamp(),
        hasLogo: Boolean(input.logoDataUrl),
        ...(input.logoDataUrl ? { logoDataUrl: input.logoDataUrl } : {}),
        ...(input.themeColor ? { themeColor: input.themeColor.slice(0, 16) } : {}),
        chandaAmount: 100,
        approvalThreshold: 500,
        archived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(clubRef, clubPayload);
      batch.set(doc(db, 'clubSlugs', slug), {
        slug,
        clubId,
        clubCode,
        clubNameBn: nameBn.slice(0, 140),
        clubNameEn: nameEn.slice(0, 120),
        district: district.slice(0, 120),
        clubType: input.clubType,
        memberCount: 1,
        presidentName: presidentName.slice(0, 100),
        hasLogo: Boolean(input.logoDataUrl),
        ...(input.logoDataUrl ? { logoDataUrl: input.logoDataUrl } : {}),
        ...(input.themeColor ? { themeColor: input.themeColor.slice(0, 16) } : {}),
        isOwnerClub: false,
        active: true,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'clubCodes', clubCode), {
        code: clubCode,
        slug,
        clubId,
        clubNameBn: nameBn.slice(0, 140),
        clubNameEn: nameEn.slice(0, 120),
        district: district.slice(0, 120),
        clubType: input.clubType,
        memberCount: 1,
        active: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'clubMemberships', `${firebaseUser.uid}_${clubId}`), {
        id: `${firebaseUser.uid}_${clubId}`,
        uid: firebaseUser.uid,
        clubId,
        clubNameBn: nameBn.slice(0, 140),
        clubSlug: slug,
        role: ClubRole.PRESIDENT,
        status: 'active',
        memberId: memberRef.id,
        memberNumber: 'CLB-001',
        userName: presidentName.slice(0, 100),
        userEmail: presidentEmail.slice(0, 128),
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(memberRef, {
        id: memberRef.id,
        clubId,
        memberNumber: 'CLB-001',
        seqNumber: 1,
        name: presidentName.slice(0, 100),
        mobile: mobile.slice(0, 30),
        email: presidentEmail.slice(0, 128),
        bloodGroup: profile?.bloodGroup || 'unknown',
        role: ClubRole.PRESIDENT,
        status: 'active',
        chandaStartMonth: getCurrentMonth(),
        joinedDate: getTodayIso(),
        uid: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      // Seed default general fund for the new club
      const fundRef = doc(collection(db, 'clubs', clubId, 'funds'));
      batch.set(fundRef, {
        id: fundRef.id,
        clubId,
        name: 'সাধারণ তহবিল',
        balance: 0,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      const createdRecord = {
        ...clubPayload,
        trialEndsAt,
        lastActiveAt: null,
      } as unknown as ClubRecord;

      const optimisticMembership: ClubMembership = {
        id: `${firebaseUser.uid}_${clubId}`,
        uid: firebaseUser.uid,
        clubId,
        clubNameBn: nameBn.slice(0, 140),
        clubSlug: slug,
        role: ClubRole.PRESIDENT,
        status: 'active',
        memberId: memberRef.id,
        memberNumber: 'CLB-001',
        userName: presidentName.slice(0, 100),
        userEmail: presidentEmail.slice(0, 128),
      };

      // Populate optimistic cache BEFORE navigate so dashboard loads immediately with zero blank flash
      recentlyCreatedClubRef.current = {
        clubId,
        club: createdRecord,
        membership: optimisticMembership,
        expiresAt: Date.now() + 15000,
      };
      writeStoredActiveClubId(clubId, firebaseUser?.uid);
      setActiveClubDoc(createdRecord);
      setActiveClubLoading(false);
      setMemberships((prev) => [
        optimisticMembership,
        ...prev.filter((m) => m.clubId !== clubId),
      ]);
      setActiveClubId(clubId);

      // Sync public snapshot in the background (non-blocking)
      void syncPublicClubSnapshot({
        slug,
        clubId,
        clubNameBn: nameBn.slice(0, 140),
        clubNameEn: nameEn.slice(0, 120),
        district: district.slice(0, 120),
        members: [
          {
            id: memberRef.id,
            name: presidentName.slice(0, 100),
            role: ClubRole.PRESIDENT,
            status: 'active',
          },
        ],
        updatedBy: firebaseUser.uid,
        createIfMissing: true,
      });

      return createdRecord;
    },
    [firebaseUser, profile, plans, memberships, isSuperAdmin, platformSettings.maxClubsPerOwner],
  );

  const leaveClub = useCallback(
    async (clubId: string) => {
      if (!firebaseUser) return;
      if (clubId === OWNER_CLUB_ID) {
        throw new Error('মালিকের মূল ক্লাব থেকে এখান থেকে বের হওয়া যাবে না।');
      }
      const membershipRef = doc(db, 'clubMemberships', `${firebaseUser.uid}_${clubId}`);
      await updateDoc(membershipRef, {
        status: 'left',
        updatedAt: serverTimestamp(),
      });
      if (activeClubId === clubId) {
        if (hasApprovedOwnerClubProfile) {
          switchClub(OWNER_CLUB_ID);
        } else {
          const next = memberships.find((m) => m.clubId !== clubId);
          switchClub(next?.clubId || '');
        }
      }
    },
    [firebaseUser, activeClubId, hasApprovedOwnerClubProfile, memberships, switchClub],
  );

  const completeSuperAdminFirstSetup = useCallback(async (adminName?: string) => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('প্রথমে আপনার Gmail অ্যাকাউন্ট দিয়ে সাইন আপ বা লগইন করুন।');
    }
    const emailLower = normalizeEmail(user.email || '');
    if (!emailLower || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
      throw new Error('এই অ্যাকাউন্টে একটি বৈধ ইমেইল ঠিকানা প্রয়োজন।');
    }

    const bootRef = doc(db, 'system', 'superAdminBootstrap');
    const existingBoot = await getDoc(bootRef);
    if (existingBoot.exists()) {
      setSuperAdminBootstrap(existingBoot.data() as SuperAdminBootstrapState);
      throw new Error('প্রথম সুপার অ্যাডমিন সেটআপ ইতিমধ্যেই স্থায়ীভাবে বন্ধ হয়ে গেছে।');
    }

    await user.getIdToken(true).catch(() => {});

    const cleanName = (adminName || user.displayName || emailLower.split('@')[0] || 'প্রথম সুপার অ্যাডমিন')
      .trim()
      .slice(0, 100);
    if (!user.displayName && cleanName) {
      await updateProfile(user, { displayName: cleanName }).catch(() => {});
    }

    const batch = writeBatch(db);
    const bootPayload = {
      initialized: true,
      firstAdminUid: user.uid,
      initializedAt: serverTimestamp(),
    };
    const recordPayload = {
      uid: user.uid,
      email: emailLower,
      name: cleanName,
      isOwner: true,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const emailPayload = {
      email: emailLower,
      name: cleanName,
      active: true,
      isOwner: true,
      addedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const logRef = doc(collection(db, 'superAdminAuditLogs'));

    batch.set(bootRef, bootPayload);
    batch.set(doc(db, 'superAdmins', user.uid), recordPayload);
    batch.set(doc(db, 'superAdminEmails', emailLower), emailPayload);
    batch.set(logRef, {
      id: logRef.id,
      adminUid: user.uid,
      adminName: cleanName,
      adminEmail: emailLower,
      action: 'প্রথম সুপার অ্যাডমিন সেটআপ',
      targetType: 'admin',
      targetId: user.uid,
      targetName: maskEmail(emailLower),
      reason: 'প্ল্যাটফর্মের প্রথম সুপার অ্যাডমিন সেটআপ সম্পন্ন ও স্থায়ীভাবে লক করা হয়েছে',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  }, []);

  // Auto-run additive Banbaria club record creation once for Banbaria's president
  useEffect(() => {
    if (hasApprovedOwnerClubProfile && profile?.role === ClubRole.PRESIDENT) {
      void ensureOwnerClubMigrated();
    }
  }, [hasApprovedOwnerClubProfile, profile?.role, ensureOwnerClubMigrated]);


  const isOwnerClubActive = activeClubId === OWNER_CLUB_ID;
  const superAdminInitialized = Boolean(superAdminBootstrap?.initialized);
  const superAdminReady =
    superAdminBootstrapReady && (!firebaseUser || (superAdminUidReady && superAdminEmailReady));
  const superAdminUnverifiedEmail = Boolean(
    firebaseUser && !firebaseUser.emailVerified && !superAdminRecord?.active,
  );
  // Authoritative uid-scoped readiness — never falsely resolve from a mount-time timer
  // or a stale signed-out / previous-account render frame.
  const isMembershipsForCurrentUser =
    !firebaseUser || membershipsLoadedUid === firebaseUser.uid;
  const effectiveMembershipsLoaded =
    !firebaseUser || (membershipsLoaded && isMembershipsForCurrentUser);
  const effectiveMembershipsError =
    Boolean(firebaseUser) && membershipsError && isMembershipsForCurrentUser;
  const effectiveMemberships =
    firebaseUser && isMembershipsForCurrentUser ? memberships : [];
  const effectivePendingMemberships =
    firebaseUser && isMembershipsForCurrentUser ? pendingMemberships : [];
  const platformReady =
    !firebaseUser || (effectiveMembershipsLoaded && !effectiveMembershipsError && superAdminReady);

  const value = useMemo<PlatformContextValue>(
    () => ({
      platformSettings,
      platformLogoUrl,
      platformHeroBannerUrl,
      platformOgImageUrl,
      platformFaviconUrl,
      plans,
      plansReady,
      refetchPlans,
      memberships: effectiveMemberships,
      pendingMemberships: effectivePendingMemberships,
      membershipsLoaded: effectiveMembershipsLoaded,
      membershipsError: effectiveMembershipsError,
      retryMemberships,
      activeClubId,
      activeClub,
      activeClubLoading,
      activeMembership,
      isOwnerClubActive,
      activeClubStatus,
      activeDaysRemaining,
      isSuperAdmin,
      adminRole,
      superAdminUnverifiedEmail,
      superAdminRecord,
      superAdminBootstrap,
      superAdminInitialized,
      superAdminReady,
      platformReady,
      visibleBroadcasts,
      dismissBroadcast,
      switchClub,
      createClub,
      leaveClub,
      completeSuperAdminFirstSetup,
      ensureDefaultPlansSeeded,
      ensureOwnerClubMigrated,
    }),
    [
      platformSettings,
      platformLogoUrl,
      platformHeroBannerUrl,
      platformOgImageUrl,
      platformFaviconUrl,
      plans,
      plansReady,
      refetchPlans,
      effectiveMemberships,
      effectivePendingMemberships,
      effectiveMembershipsLoaded,
      effectiveMembershipsError,
      retryMemberships,
      activeClubId,
      activeClub,
      activeClubLoading,
      activeMembership,
      isOwnerClubActive,
      activeClubStatus,
      activeDaysRemaining,
      isSuperAdmin,
      adminRole,
      superAdminUnverifiedEmail,
      superAdminRecord,
      superAdminBootstrap,
      superAdminInitialized,
      superAdminReady,
      platformReady,
      visibleBroadcasts,
      dismissBroadcast,
      switchClub,
      createClub,
      leaveClub,
      completeSuperAdminFirstSetup,
      ensureDefaultPlansSeeded,
      ensureOwnerClubMigrated,
    ],
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used inside PlatformProvider');
  }
  return ctx;
}
