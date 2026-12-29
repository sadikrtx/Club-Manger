import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  HeartPulse,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Wallet,
  Tag,
  Users,
  X,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BrandMark } from '../components/BrandMark';
import { XadikFooter } from '../components/XadikFooter';
import { CHART_COLORS, DonutChart } from '../components/Charts';
import { SkeletonCards, SkeletonGrid } from '../components/SkeletonCards';
import {
  DASHBOARD_RANGE_OPTIONS,
  type DashboardDateRange,
  SuperAdminCharts,
  getRangeStartMs,
} from '../components/SuperAdminCharts';
import { AdminAllClubsSection } from '../components/superadmin/AdminAllClubsSection';
import {
  AdminAuditSecuritySection,
  type AuditWriteMeta,
} from '../components/superadmin/AdminAuditSecuritySection';
import { AdminBroadcastSection } from '../components/superadmin/AdminBroadcastSection';
import { AdminLandingSeoSection } from '../components/superadmin/AdminLandingSeoSection';
import { AdminSupportInboxSection } from '../components/superadmin/AdminSupportInboxSection';
import { AdminUsersTeamSection } from '../components/superadmin/AdminUsersTeamSection';
import { ChurnQueueSection, hasBeenRemindedRecently } from '../components/superadmin/ChurnQueueSection';
import { CouponManagerSection } from '../components/superadmin/CouponManagerSection';
import { ModerationAndSupportSection } from '../components/superadmin/ModerationAndSupportSection';
import { AdminPaymentsSection } from '../components/superadmin/AdminPaymentsSection';
import { AdminPlansFeaturesSection } from '../components/superadmin/AdminPlansFeaturesSection';
import { SuperAdminClubRolePreview } from '../components/superadmin/SuperAdminClubRolePreview';
import { SuperAdminCommandPalette } from '../components/superadmin/SuperAdminCommandPalette';
import { SuperAdminInsightsSection } from '../components/superadmin/SuperAdminInsightsSection';
import {
  SystemHealthSection,
  type SystemHealthAlertItem,
} from '../components/superadmin/SystemHealthSection';
import { TestimonialFaqCmsSection } from '../components/superadmin/TestimonialFaqCmsSection';
import { AdminSettingsTab, type SettingsSectionId } from '../components/superadmin/AdminSettingsTab';
import {
  ADMIN_CARD_CLS,
  AdminCard,
  AdminConfirmModal,
  AdminEmptyState,
  AdminKpiCard,
  AdminPortalSkeleton,
  AdminRefusalScreen,
  AdminTabErrorBoundary,
} from '../components/superadmin/AdminUI';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { useSettings } from '../context/SettingsContext';
import {
  fetchAdminSecurityOverview,
  fetchPlatformHealthSnapshot,
  verifyAdminTwoFactor,
  type AdminSecurityOverview,
  type PlatformHealthSnapshot,
} from '../lib/adminSecurityClient';
import { formatTimeBnEn } from '../lib/datetime';
import { normalizeEmail } from '../lib/errors';
import { getGroupedClientErrors, subscribeClientErrors } from '../lib/errorTracker';
import { db } from '../lib/firebase';
import {
  BANGLA_MONTHS,
  formatCompactMoneyBn,
  getPlanNameBn,
  toBanglaDigits,
} from '../lib/format';
import {
  compressImageToDataUrl,
  generateFaviconFromLogo,
} from '../lib/image';
import { ROLE_META, isClubRole } from '../lib/roles';
import { computeActiveMemberCount, resolvePublicPageLogo } from '../lib/publicClubSync';
import {
  type ClubMembership,
  type ClubRecord,
  type ClubSlugRecord,
  OWNER_CLUB_ID,
  OWNER_CLUB_SLUG,
  PLATFORM_ADMIN_ROLE_META,
  type PlatformBroadcast,
  SUBSCRIPTION_STATUS_LABELS,
  type SubscriptionPayment,
  type SubscriptionPlan,
  type SuperAdminAuditLog,
  type SuperAdminEmailEntry,
  type SuperAdminSession,
  getDaysRemaining,
  getEffectiveClubStatus,
  maskEmail,
} from '../types/platform';
import type { SupportTicket } from '../types/features2';
import { AccountStatus, ClubRole, type UserProfile } from '../types/club';
import {
  buildAdminLoginUrl,
  rememberSuperAdminAccount,
  saveSuperAdminNextPath,
} from '../lib/tabSession';

type AdminTab =
  | 'dashboard'
  | 'insights'
  | 'clubs'
  | 'churn'
  | 'moderation'
  | 'users'
  | 'support'
  | 'plans'
  | 'payments'
  | 'coupons'
  | 'broadcast'
  | 'settings'
  | 'platform-settings'
  | 'cms'
  | 'health'
  | 'security'
  | 'operations';

const DEVICE_KEY_STORAGE = 'bgsc_sa_device_id';

function formatBnDateTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

function getOrCreateDeviceKey(forceRotate = false): string {
  try {
    const existing = forceRotate ? '' : localStorage.getItem(DEVICE_KEY_STORAGE) || '';
    if (existing && /^[a-zA-Z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(DEVICE_KEY_STORAGE, fresh);
    return fresh;
  } catch {
    return 'webbrowser01';
  }
}

function describeBrowserDevice(): { label: string; userAgent: string } {
  if (typeof navigator === 'undefined') {
    return { label: 'ওয়েব ব্রাউজার', userAgent: '' };
  }
  const ua = navigator.userAgent || '';
  let browser = 'ব্রাউজার';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  let os = 'ডেস্কটপ';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return {
    label: `${browser} · ${os}`,
    userAgent: ua.slice(0, 220),
  };
}

interface LoadingFlags {
  clubs: boolean;
  users: boolean;
  memberships: boolean;
  payments: boolean;
  broadcasts: boolean;
  auditLogs: boolean;
  admins: boolean;
  sessions: boolean;
}

export function SuperAdminDashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { firebaseUser, profile, authReady, sendVerificationEmail, reloadAuthUser, logout } = useAuth();
  const {
    platformSettings,
    platformLogoUrl,
    platformHeroBannerUrl,
    platformOgImageUrl,
    platformFaviconUrl,
    plans,
    plansReady,
    refetchPlans,
    memberships: userMemberships,
    isSuperAdmin,
    adminRole,
    superAdminBootstrap,
    superAdminReady,
    ensureDefaultPlansSeeded,
    ensureOwnerClubMigrated,
  } = usePlatform();
  const { theme, toggleTheme } = useSettings();

  const intendedAdminPath = `${location.pathname}${location.search}${location.hash}`;

  // Remember intended /admin deep link when signed out or signed into a non-admin account
  useEffect(() => {
    if (!authReady || !superAdminReady) return;
    if (!firebaseUser || !isSuperAdmin) {
      saveSuperAdminNextPath(intendedAdminPath);
    } else {
      rememberSuperAdminAccount({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        name: (profile?.name || firebaseUser.displayName || firebaseUser.email || 'সুপার অ্যাডমিন').trim(),
      });
    }
  }, [authReady, superAdminReady, firebaseUser, isSuperAdmin, intendedAdminPath, profile?.name]);

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [settingsFocus, setSettingsFocus] = useState<{ section: SettingsSectionId; nonce: number } | null>(null);
  const openSettingsSection = (section: SettingsSectionId) => {
    setSettingsFocus({ section, nonce: Date.now() });
    setTab('platform-settings');
  };
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const navScrollRef = useRef<HTMLDivElement | null>(null);
  const [navFade, setNavFade] = useState<{ top: boolean; bottom: boolean }>({ top: false, bottom: false });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const avatarMenuRef = useRef<HTMLDivElement | null>(null);
  const [notifReadKeys, setNotifReadKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('cm_sa_notif_read');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [selectedClubIds, setSelectedClubIds] = useState<string[]>([]);
  const [bulkSuspendOpen, setBulkSuspendOpen] = useState(false);
  const [bulkSuspendBusy, setBulkSuspendBusy] = useState(false);
  const [openTicketsList, setOpenTicketsList] = useState<Array<{ id: string; subject: string; createdByName: string; unreadByAdmin?: boolean }>>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [viewAsUser, setViewAsUser] = useState<UserProfile | null>(null);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [dashboardRange, setDashboardRange] = useState<DashboardDateRange>('30d');
  const [impersonatingClub, setImpersonatingClub] = useState<ClubRecord | null>(null);
  const [previewRole, setPreviewRole] = useState<ClubRole>(ClubRole.PRESIDENT);
  const openTicketsCount = openTicketsList.length;

  // Verification states (for Security tab only — never shown as multi-tab banner)
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyCheckBusy, setVerifyCheckBusy] = useState(false);

  // Server Security Gate (2FA TOTP + IP Allowlist) & Live Health Alerts
  const [securityOverview, setSecurityOverview] = useState<AdminSecurityOverview | null>(null);
  const securityOverviewRef = useRef<AdminSecurityOverview | null>(null);
  const [securityLoading, setSecurityLoading] = useState(true);
  const [healthMeta, setHealthMeta] = useState<PlatformHealthSnapshot | null>(null);
  const [clientErrorCount, setClientErrorCount] = useState(() => getGroupedClientErrors().length);
  const [gateCode, setGateCode] = useState('');
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  // Real platform collections + loading/error tracking (never fake zeros!)
  const [clubs, setClubs] = useState<ClubRecord[]>([]);
  const [publicClubPagesMap, setPublicClubPagesMap] = useState<
    Record<
      string,
      {
        clubId?: string;
        slug?: string;
        clubNameBn?: string;
        clubNameEn?: string;
        district?: string;
        logoUrl?: string;
        logoVersion?: number;
        memberCount?: number;
      }
    >
  >({});
  const [clubSlugsMap, setClubSlugsMap] = useState<Record<string, ClubSlugRecord>>({});
  const [ownerProfileSnap, setOwnerProfileSnap] = useState<{
    nameBn?: string;
    nameEn?: string;
    hasLogo?: boolean;
  } | null>(null);
  const [ownerLogoUrlState, setOwnerLogoUrlState] = useState('');
  const [ownerInfoSnap, setOwnerInfoSnap] = useState<{
    nameBn?: string;
    nameEn?: string;
    hasLogo?: boolean;
    logoDataUrl?: string;
  } | null>(null);
  const [clubActiveMemberCounts, setClubActiveMemberCounts] = useState<Record<string, number>>({});
  const healedClubsSigRef = useRef('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [broadcasts, setBroadcasts] = useState<PlatformBroadcast[]>([]);
  const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLog[]>([]);
  const [adminEmails, setAdminEmails] = useState<SuperAdminEmailEntry[]>([]);
  const [sessions, setSessions] = useState<SuperAdminSession[]>([]);

  const [loading, setLoading] = useState<LoadingFlags>({
    clubs: true,
    users: true,
    memberships: true,
    payments: true,
    broadcasts: true,
    auditLogs: true,
    admins: true,
    sessions: true,
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Session tracking
  const [deviceKey, setDeviceKey] = useState<string>(() => getOrCreateDeviceKey());
  const sessionRecordedRef = useRef<string>('');
  const currentSessionId = firebaseUser ? `${firebaseUser.uid}_${deviceKey}` : '';

  // Club detail & cross-tab district filter state
  const [selectedClub, setSelectedClub] = useState<ClubRecord | null>(null);
  const [clubDistrictFilter, setClubDistrictFilter] = useState('');

  const refreshSecurityAndHealth = useCallback(async () => {
    if (!firebaseUser || !isSuperAdmin) {
      setSecurityOverview(null);
      securityOverviewRef.current = null;
      setSecurityLoading(false);
      return;
    }
    const [ov, hSnap] = await Promise.all([
      fetchAdminSecurityOverview(),
      fetchPlatformHealthSnapshot(),
    ]);
    setSecurityOverview(ov);
    securityOverviewRef.current = ov;
    setHealthMeta(hSnap);
    setSecurityLoading(false);
  }, [firebaseUser, isSuperAdmin]);

  useEffect(() => {
    if (!superAdminReady) return;
    if (!firebaseUser || !isSuperAdmin) {
      setSecurityOverview(null);
      securityOverviewRef.current = null;
      setSecurityLoading(false);
      return;
    }
    setSecurityLoading(true);
    void refreshSecurityAndHealth();
  }, [superAdminReady, firebaseUser, isSuperAdmin, refreshSecurityAndHealth]);

  useEffect(() => {
    return subscribeClientErrors(() => {
      setClientErrorCount(getGroupedClientErrors().length);
    });
  }, []);

  const securityGatePassed =
    !securityLoading &&
    (!securityOverview ||
      (securityOverview.ipAllowed !== false &&
        (!securityOverview.twoFactor?.enabled || Boolean(securityOverview.twoFactor?.sessionVerified))));

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4500);
  }, []);

  useEffect(() => {
    setNotifOpen(false);
    setAvatarMenuOpen(false);
  }, [tab]);

  // Close header popovers on outside click / Escape
  useEffect(() => {
    if (!notifOpen && !avatarMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setAvatarMenuOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (avatarMenuOpen && avatarMenuRef.current && !avatarMenuRef.current.contains(target)) {
        setAvatarMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [notifOpen, avatarMenuOpen]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Compact live counts & ticket items for support tickets & moderation reports (notification badges)
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser) return;
    const unsubT = onSnapshot(
      query(collection(db, 'supportTickets'), limit(100)),
      (snap) => {
        const openItems = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .filter((t) => t.status === 'open' || t.status === 'in_progress')
          .sort((a, b) => {
            const ua = a.unreadByAdmin ? 1 : 0;
            const ub = b.unreadByAdmin ? 1 : 0;
            if (ua !== ub) return ub - ua;
            return (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0);
          })
          .map((t) => ({
            id: t.id,
            subject: t.subject || 'সাপোর্ট টিকিট',
            createdByName: t.createdByName || 'ব্যবহারকারী',
            unreadByAdmin: t.unreadByAdmin,
          }));
        setOpenTicketsList(openItems);
      },
      () => setOpenTicketsList([]),
    );
    const unsubR = onSnapshot(
      query(collection(db, 'moderationReports'), limit(100)),
      (snap) => {
        const count = snap.docs.filter((d) => (d.data() as { status?: string }).status === 'pending').length;
        setPendingReportsCount(count);
      },
      () => setPendingReportsCount(0),
    );
    return () => {
      unsubT();
      unsubR();
    };
  }, [isSuperAdmin, firebaseUser]);

  // Update admin lastActiveAt heartbeat once per mount
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser?.email) return;
    const emailLower = normalizeEmail(firebaseUser.email);
    if (!emailLower) return;
    void updateDoc(doc(db, 'superAdminEmails', emailLower), {
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }, [isSuperAdmin, firebaseUser?.email]);

  // Non-admins receive a calm refusal screen below without redirecting or leaking portal UI.

  const writeAudit = useCallback(
    async (
      action: string,
      targetType: SuperAdminAuditLog['targetType'],
      targetId: string,
      targetName: string,
      reason: string,
      meta?: AuditWriteMeta,
    ) => {
      if (!firebaseUser) return;
      const ref = doc(collection(db, 'superAdminAuditLogs'));
      const ipAddress = (securityOverviewRef.current?.callerIp || '').slice(0, 64);
      const deviceLabel = describeBrowserDevice().label.slice(0, 100);
      await setDoc(ref, {
        id: ref.id,
        adminUid: firebaseUser.uid,
        adminName: (profile?.name || firebaseUser.displayName || 'সুপার অ্যাডমিন').slice(0, 100),
        adminEmail: (firebaseUser.email || '').slice(0, 128),
        action: action.slice(0, 120),
        targetType,
        targetId: targetId.slice(0, 128),
        targetName: targetName.slice(0, 160),
        reason: reason.trim().slice(0, 300),
        ...(meta?.beforeValue ? { beforeValue: meta.beforeValue.slice(0, 180) } : {}),
        ...(meta?.afterValue ? { afterValue: meta.afterValue.slice(0, 180) } : {}),
        ...(ipAddress ? { ipAddress } : {}),
        ...(deviceLabel ? { deviceLabel } : {}),
        ...(meta?.isSecurityEvent ? { isSecurityEvent: true } : {}),
        createdAt: serverTimestamp(),
      });
    },
    [firebaseUser, profile?.name],
  );

  // Explicit Firestore fetch helper for first-load recovery + tab-open refetch
  const fetchCollections = useCallback(
    async (keys: Array<keyof LoadingFlags>, forceTokenRefresh = false) => {
      if (!firebaseUser || !isSuperAdmin) return;
      if (forceTokenRefresh) {
        await firebaseUser.getIdToken(true).catch(() => {});
      }

      const tasks: Array<Promise<void>> = [];

      if (keys.includes('clubs')) {
        tasks.push(
          getDocs(query(collection(db, 'clubs'), limit(300)))
            .then((snap) => {
              setClubs(
                snap.docs
                  .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubRecord, 'id'>) }))
                  .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
              );
              setLoading((prev) => ({ ...prev, clubs: false }));
            })
            .catch(() => {
              setLoadError('ক্লাব তালিকা লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
              setLoading((prev) => ({ ...prev, clubs: false }));
            }),
        );
      }

      if (keys.includes('users')) {
        tasks.push(
          getDocs(query(collection(db, 'users'), limit(400)))
            .then((snap) => {
              setUsers(snap.docs.map((d) => d.data() as UserProfile));
              setLoading((prev) => ({ ...prev, users: false }));
            })
            .catch(() => {
              setLoadError('ব্যবহারকারী তালিকা লোড করতে সমস্যা হয়েছে।');
              setLoading((prev) => ({ ...prev, users: false }));
            }),
        );
      }

      if (keys.includes('memberships')) {
        tasks.push(
          getDocs(query(collection(db, 'clubMemberships'), limit(500)))
            .then((snap) => {
              setMemberships(
                snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) })),
              );
              setLoading((prev) => ({ ...prev, memberships: false }));
            })
            .catch(() => {
              setLoading((prev) => ({ ...prev, memberships: false }));
            }),
        );
      }

      if (keys.includes('payments')) {
        tasks.push(
          getDocs(query(collection(db, 'subscriptionPayments'), limit(300)))
            .then((snap) => {
              setPayments(
                snap.docs
                  .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPayment, 'id'>) }))
                  .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
              );
              setLoading((prev) => ({ ...prev, payments: false }));
            })
            .catch(() => {
              setLoadError('পেমেন্ট তালিকা লোড করতে সমস্যা হয়েছে।');
              setLoading((prev) => ({ ...prev, payments: false }));
            }),
        );
      }

      if (keys.includes('broadcasts')) {
        tasks.push(
          getDocs(query(collection(db, 'broadcasts'), limit(100)))
            .then((snap) => {
              setBroadcasts(
                snap.docs
                  .map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformBroadcast, 'id'>) }))
                  .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
              );
              setLoading((prev) => ({ ...prev, broadcasts: false }));
            })
            .catch(() => {
              setLoading((prev) => ({ ...prev, broadcasts: false }));
            }),
        );
      }

      if (keys.includes('auditLogs')) {
        if (adminRole !== 'super_admin') {
          setAuditLogs([]);
          setLoading((prev) => ({ ...prev, auditLogs: false }));
        } else {
          tasks.push(
            getDocs(
              query(
                collection(db, 'superAdminAuditLogs'),
                orderBy('createdAt', 'desc'),
                limit(400),
              ),
            )
              .then((snap) => {
                setAuditLogs(
                  snap.docs
                    .map((d) => ({ id: d.id, ...(d.data() as Omit<SuperAdminAuditLog, 'id'>) }))
                    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
                );
                setLoading((prev) => ({ ...prev, auditLogs: false }));
              })
              .catch(() => {
                setLoading((prev) => ({ ...prev, auditLogs: false }));
              }),
          );
        }
      }

      if (keys.includes('admins')) {
        tasks.push(
          getDocs(query(collection(db, 'superAdminEmails'), limit(50)))
            .then((snap) => {
              setAdminEmails(
                snap.docs
                  .map((d) => ({ ...(d.data() as SuperAdminEmailEntry), email: d.id }))
                  .sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0)),
              );
              setLoading((prev) => ({ ...prev, admins: false }));
            })
            .catch(() => {
              setLoading((prev) => ({ ...prev, admins: false }));
            }),
        );
      }

      if (keys.includes('sessions')) {
        tasks.push(
          getDocs(
            query(
              collection(db, 'superAdminSessions'),
              where('adminUid', '==', firebaseUser.uid),
              limit(30),
            ),
          )
            .then((snap) => {
              setSessions(
                snap.docs
                  .map((d) => ({ id: d.id, ...(d.data() as Omit<SuperAdminSession, 'id'>) }))
                  .sort((a, b) => (b.lastSeenAt?.toMillis?.() ?? 0) - (a.lastSeenAt?.toMillis?.() ?? 0)),
              );
              setLoading((prev) => ({ ...prev, sessions: false }));
            })
            .catch(() => {
              setLoading((prev) => ({ ...prev, sessions: false }));
            }),
        );
      }

      await Promise.all(tasks);
    },
    [firebaseUser, isSuperAdmin, adminRole],
  );

  // Seed Banbaria club record & default plans safely (idempotent)
  useEffect(() => {
    if (!isSuperAdmin) return;
    void ensureDefaultPlansSeeded();
    void ensureOwnerClubMigrated();
  }, [isSuperAdmin, ensureDefaultPlansSeeded, ensureOwnerClubMigrated]);

  // Live Super Admin listeners + reliable token-hydrated initial fetch (fixes first-load zeros!)
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser) return;
    let cancelled = false;

    setLoadError(null);
    setLoading({
      clubs: true,
      users: true,
      memberships: true,
      payments: true,
      broadcasts: true,
      auditLogs: true,
      admins: true,
      sessions: true,
    });

    let unsubs: Array<() => void> = [];

    void (async () => {
      // Force-refresh token before attaching listeners so newly logged-in admins never get stale empty/denied snapshots
      await firebaseUser.getIdToken(true).catch(() => {});
      if (cancelled) return;

      const uClubs = onSnapshot(
        query(collection(db, 'clubs'), limit(300)),
        (snap) => {
          setClubs(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubRecord, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
          );
          setLoading((prev) => ({ ...prev, clubs: false }));
          setLoadError(null);
        },
        () => {
          void fetchCollections(['clubs'], true);
        },
      );

      const uUsers = onSnapshot(
        query(collection(db, 'users'), limit(400)),
        (snap) => {
          setUsers(snap.docs.map((d) => d.data() as UserProfile));
          setLoading((prev) => ({ ...prev, users: false }));
        },
        () => {
          void fetchCollections(['users'], true);
        },
      );

      const uMem = onSnapshot(
        query(collection(db, 'clubMemberships'), limit(500)),
        (snap) => {
          setMemberships(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) })),
          );
          setLoading((prev) => ({ ...prev, memberships: false }));
        },
        () => {
          void fetchCollections(['memberships'], true);
        },
      );

      const uPay = onSnapshot(
        query(collection(db, 'subscriptionPayments'), limit(300)),
        (snap) => {
          setPayments(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPayment, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
          );
          setLoading((prev) => ({ ...prev, payments: false }));
        },
        () => {
          void fetchCollections(['payments'], true);
        },
      );

      const uBc = onSnapshot(
        query(collection(db, 'broadcasts'), limit(100)),
        (snap) => {
          setBroadcasts(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformBroadcast, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
          );
          setLoading((prev) => ({ ...prev, broadcasts: false }));
        },
        () => {
          void fetchCollections(['broadcasts'], true);
        },
      );

      const uAudit =
        adminRole === 'super_admin'
          ? onSnapshot(
              query(
                collection(db, 'superAdminAuditLogs'),
                orderBy('createdAt', 'desc'),
                limit(400),
              ),
              (snap) => {
                setAuditLogs(
                  snap.docs
                    .map((d) => ({ id: d.id, ...(d.data() as Omit<SuperAdminAuditLog, 'id'>) }))
                    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
                );
                setLoading((prev) => ({ ...prev, auditLogs: false }));
              },
              () => {
                void fetchCollections(['auditLogs'], true);
              },
            )
          : () => {};

      const uAdmins = onSnapshot(
        query(collection(db, 'superAdminEmails'), limit(50)),
        (snap) => {
          setAdminEmails(
            snap.docs
              .map((d) => ({ ...(d.data() as SuperAdminEmailEntry), email: d.id }))
              .sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0)),
          );
          setLoading((prev) => ({ ...prev, admins: false }));
        },
        () => {
          void fetchCollections(['admins'], true);
        },
      );

      const uSessions = onSnapshot(
        query(
          collection(db, 'superAdminSessions'),
          where('adminUid', '==', firebaseUser.uid),
          limit(30),
        ),
        (snap) => {
          setSessions(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<SuperAdminSession, 'id'>) }))
              .sort((a, b) => (b.lastSeenAt?.toMillis?.() ?? 0) - (a.lastSeenAt?.toMillis?.() ?? 0)),
          );
          setLoading((prev) => ({ ...prev, sessions: false }));
        },
        () => {
          void fetchCollections(['sessions'], true);
        },
      );

      const uPubPages = onSnapshot(
        query(collection(db, 'publicClubPages'), limit(300)),
        (snap) => {
          const map: Record<
            string,
            {
              clubId?: string;
              slug?: string;
              clubNameBn?: string;
              clubNameEn?: string;
              district?: string;
              logoUrl?: string;
              logoVersion?: number;
              memberCount?: number;
            }
          > = {};
          for (const d of snap.docs) {
            const data = d.data() as {
              clubId?: string;
              slug?: string;
              clubNameBn?: string;
              clubNameEn?: string;
              district?: string;
              logoUrl?: string;
              logoVersion?: number;
              memberCount?: number;
            };
            const cleanSlug = (data.slug || d.id || '').trim().toLowerCase();
            if (data.clubId) map[data.clubId] = data;
            if (cleanSlug) map[`slug:${cleanSlug}`] = data;
          }
          setPublicClubPagesMap(map);
        },
        () => {},
      );

      const uClubSlugs = onSnapshot(
        query(collection(db, 'clubSlugs'), limit(300)),
        (snap) => {
          const map: Record<string, ClubSlugRecord> = {};
          for (const d of snap.docs) {
            const data = d.data() as ClubSlugRecord;
            const cleanSlug = (data.slug || d.id || '').trim().toLowerCase();
            if (data.clubId) map[data.clubId] = data;
            if (cleanSlug) map[`slug:${cleanSlug}`] = data;
          }
          setClubSlugsMap(map);
        },
        () => {},
      );

      const uOwnerProfile = onSnapshot(
        doc(db, 'club', 'profile'),
        (snap) => {
          setOwnerProfileSnap(
            snap.exists()
              ? (snap.data() as { nameBn?: string; nameEn?: string; hasLogo?: boolean })
              : null,
          );
        },
        () => {},
      );

      const uOwnerLogo = onSnapshot(
        doc(db, 'clubAssets', 'logo'),
        (snap) => {
          setOwnerLogoUrlState(
            snap.exists() ? String((snap.data() as { dataUrl?: string }).dataUrl || '') : '',
          );
        },
        () => {},
      );

      const uOwnerInfo = onSnapshot(
        doc(db, 'publicClubInfo', 'main'),
        (snap) => {
          setOwnerInfoSnap(
            snap.exists()
              ? (snap.data() as {
                  nameBn?: string;
                  nameEn?: string;
                  hasLogo?: boolean;
                  logoDataUrl?: string;
                })
              : null,
          );
        },
        () => {},
      );

      const uOwnerMembers = onSnapshot(
        query(collection(db, 'members'), limit(500)),
        (snap) => {
          const count = computeActiveMemberCount(
            snap.docs.map((d) => d.data() as { id?: string; status?: string; email?: string }),
          );
          setClubActiveMemberCounts((prev) =>
            prev[OWNER_CLUB_ID] === count ? prev : { ...prev, [OWNER_CLUB_ID]: count },
          );
        },
        () => {},
      );

      unsubs = [
        uClubs,
        uUsers,
        uMem,
        uPay,
        uBc,
        uAudit,
        uAdmins,
        uSessions,
        uPubPages,
        uClubSlugs,
        uOwnerProfile,
        uOwnerLogo,
        uOwnerInfo,
        uOwnerMembers,
      ];

      // Immediate parallel hydration so first paint never lingers on skeletons or empty zeros
      void fetchCollections(
        ['clubs', 'users', 'memberships', 'payments', 'broadcasts', 'auditLogs', 'admins', 'sessions'],
        false,
      );
      void refetchPlans();
    })();

    return () => {
      cancelled = true;
      for (const u of unsubs) u();
    };
  }, [isSuperAdmin, firebaseUser, adminRole, securityGatePassed, fetchCollections, refetchPlans]);

  const tenantClubIdsKey = useMemo(
    () =>
      clubs
        .filter((c) => c.id !== OWNER_CLUB_ID && !c.isOwnerClub && !c.archived)
        .map((c) => c.id)
        .sort()
        .join(','),
    [clubs],
  );

  // Fetch exact active member counts per tenant club from clubs/{clubId}/members
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser || !tenantClubIdsKey) return;
    let active = true;
    const ids = tenantClubIdsKey.split(',').filter(Boolean);
    void Promise.all(
      ids.map(async (id) => {
        try {
          const snap = await getDocs(query(collection(db, 'clubs', id, 'members'), limit(500)));
          const count = computeActiveMemberCount(
            snap.docs.map((d) => d.data() as { id?: string; status?: string; email?: string }),
          );
          return [id, count] as const;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (!active) return;
      setClubActiveMemberCounts((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const r of results) {
          if (r && next[r[0]] !== r[1]) {
            next[r[0]] = r[1];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });
    return () => {
      active = false;
    };
  }, [isSuperAdmin, firebaseUser, tenantClubIdsKey]);

  const enrichedClubs = useMemo<ClubRecord[]>(() => {
    return clubs.map((c) => {
      const isOwner = c.id === OWNER_CLUB_ID || Boolean(c.isOwnerClub);
      const cleanSlug = (c.slug || (isOwner ? OWNER_CLUB_SLUG : '')).trim().toLowerCase();
      const pub =
        publicClubPagesMap[c.id] ||
        (cleanSlug ? publicClubPagesMap[`slug:${cleanSlug}`] : undefined);
      const slugRec =
        clubSlugsMap[c.id] ||
        (cleanSlug ? clubSlugsMap[`slug:${cleanSlug}`] : undefined);

      const resolvedNameBn = (
        isOwner
          ? ownerProfileSnap?.nameBn ||
            pub?.clubNameBn ||
            ownerInfoSnap?.nameBn ||
            slugRec?.clubNameBn ||
            c.nameBn ||
            ''
          : pub?.clubNameBn || slugRec?.clubNameBn || c.nameBn || ''
      ).trim();

      const resolvedNameEn = (
        isOwner
          ? ownerProfileSnap?.nameEn ||
            pub?.clubNameEn ||
            ownerInfoSnap?.nameEn ||
            slugRec?.clubNameEn ||
            c.nameEn ||
            ''
          : pub?.clubNameEn || slugRec?.clubNameEn || c.nameEn || ''
      ).trim();

      const resolvedDistrict = (pub?.district || slugRec?.district || c.district || '').trim();

      let resolvedLogo = '';
      if (isOwner) {
        if (ownerProfileSnap?.hasLogo !== false && ownerLogoUrlState) {
          resolvedLogo = ownerLogoUrlState;
        } else {
          resolvedLogo = resolvePublicPageLogo({
            pubData: pub,
            infoData: ownerInfoSnap,
            slugData: slugRec,
          });
        }
        if (!resolvedLogo && c.hasLogo !== false && c.logoDataUrl) {
          resolvedLogo = c.logoDataUrl;
        }
      } else {
        resolvedLogo = resolvePublicPageLogo({
          pubData: pub,
          slugData: slugRec,
        });
        if (!resolvedLogo && c.hasLogo !== false && c.logoDataUrl) {
          resolvedLogo = c.logoDataUrl;
        }
      }

      const liveCount = clubActiveMemberCounts[c.id];
      const resolvedMemberCount =
        typeof liveCount === 'number'
          ? liveCount
          : typeof pub?.memberCount === 'number' && Number.isFinite(pub.memberCount)
            ? pub.memberCount
            : typeof slugRec?.memberCount === 'number' && Number.isFinite(slugRec.memberCount)
              ? slugRec.memberCount
              : Number(c.memberCount || 0);

      return {
        ...c,
        nameBn: resolvedNameBn || c.nameBn,
        nameEn: resolvedNameEn || c.nameEn,
        district: resolvedDistrict || c.district,
        hasLogo: Boolean(resolvedLogo),
        logoDataUrl: resolvedLogo,
        memberCount: resolvedMemberCount,
      };
    });
  }, [
    clubs,
    publicClubPagesMap,
    clubSlugsMap,
    ownerProfileSnap,
    ownerLogoUrlState,
    ownerInfoSnap,
    clubActiveMemberCounts,
  ]);

  // Guarded auto-heal: keep clubs/{id}, clubSlugs/{slug}, and publicClubPages/{slug} aligned in Firestore
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser || enrichedClubs.length === 0) return;
    const rawById = new Map(clubs.map((c) => [c.id, c]));
    const diffs = enrichedClubs.filter((ec) => {
      const raw = rawById.get(ec.id);
      if (!raw) return false;
      const logoFits = !ec.logoDataUrl || ec.logoDataUrl.length <= 260000;
      return (
        ec.nameBn !== raw.nameBn ||
        ec.nameEn !== raw.nameEn ||
        ec.memberCount !== Number(raw.memberCount || 0) ||
        (logoFits &&
          (Boolean(ec.hasLogo) !== Boolean(raw.hasLogo && raw.logoDataUrl) ||
            (ec.logoDataUrl || '') !== (raw.logoDataUrl || '')))
      );
    });
    if (diffs.length === 0) return;
    const sig = diffs
      .map((d) => `${d.id}:${d.nameBn}:${d.nameEn}:${d.memberCount}:${d.logoDataUrl?.length || 0}`)
      .join('|');
    if (healedClubsSigRef.current === sig) return;
    healedClubsSigRef.current = sig;

    void Promise.all(
      diffs.map(async (ec) => {
        const clubPatch: Record<string, unknown> = {
          nameBn: ec.nameBn,
          nameEn: ec.nameEn,
          memberCount: ec.memberCount,
          updatedAt: serverTimestamp(),
        };
        if (!ec.logoDataUrl || ec.logoDataUrl.length <= 260000) {
          clubPatch.hasLogo = Boolean(ec.logoDataUrl);
          clubPatch.logoDataUrl = ec.logoDataUrl || '';
        }
        await updateDoc(doc(db, 'clubs', ec.id), clubPatch).catch(() => {});

        const cleanSlug = (ec.slug || '').trim().toLowerCase();
        if (cleanSlug) {
          const slugPatch: Record<string, unknown> = {
            clubNameBn: ec.nameBn,
            clubNameEn: ec.nameEn,
            memberCount: ec.memberCount,
            updatedAt: serverTimestamp(),
          };
          if (!ec.logoDataUrl || ec.logoDataUrl.length <= 260000) {
            slugPatch.hasLogo = Boolean(ec.logoDataUrl);
            slugPatch.logoDataUrl = ec.logoDataUrl || '';
          }
          await setDoc(doc(db, 'clubSlugs', cleanSlug), slugPatch, { merge: true }).catch(() => {});

          const pubRec =
            publicClubPagesMap[ec.id] || publicClubPagesMap[`slug:${cleanSlug}`];
          if (pubRec) {
            const pubNeedsHeal =
              (pubRec.clubNameBn || '').trim() !== ec.nameBn ||
              (pubRec.clubNameEn || '').trim() !== ec.nameEn ||
              Number(pubRec.memberCount ?? -1) !== ec.memberCount ||
              ((ec.logoDataUrl || '') !== (pubRec.logoUrl || '') && Boolean(ec.logoDataUrl));
            if (pubNeedsHeal) {
              await updateDoc(doc(db, 'publicClubPages', cleanSlug), {
                clubNameBn: ec.nameBn,
                clubNameEn: ec.nameEn,
                memberCount: ec.memberCount,
                ...(ec.logoDataUrl ? { logoUrl: ec.logoDataUrl } : {}),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
        }
      }),
    );
  }, [isSuperAdmin, firebaseUser, clubs, enrichedClubs, publicClubPagesMap]);

  // Refetch active tab's data whenever switching tabs so data is always fresh
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser) return;
    if (tab === 'dashboard') {
      void fetchCollections(['clubs', 'users', 'payments']);
      void refetchPlans();
    } else if (tab === 'clubs') {
      void fetchCollections(['clubs']);
    } else if (tab === 'users') {
      void fetchCollections(['users', 'memberships', 'admins', 'auditLogs']);
    } else if (tab === 'plans') {
      void refetchPlans();
      void fetchCollections(['clubs']);
    } else if (tab === 'payments') {
      void fetchCollections(['payments', 'clubs']);
    } else if (tab === 'broadcast') {
      void fetchCollections(['broadcasts', 'clubs']);
    } else if (tab === 'operations') {
      void fetchCollections(['clubs', 'payments', 'users', 'broadcasts']);
    } else if (tab === 'health') {
      void fetchCollections(['clubs', 'users', 'payments', 'broadcasts', 'auditLogs']);
      void refreshSecurityAndHealth();
    } else if (tab === 'security') {
      void fetchCollections(['sessions', 'auditLogs']);
      void refreshSecurityAndHealth();
    }
  }, [tab, isSuperAdmin, firebaseUser, fetchCollections, refetchPlans, refreshSecurityAndHealth]);

  // Record active Super Admin session + log login event cleanly (deduped per signInTime)
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser || !securityGatePassed) return;

    const signInTime = firebaseUser.metadata?.lastSignInTime || 'session';
    const dedupKey = `${firebaseUser.uid}:${signInTime}`;
    if (sessionRecordedRef.current === dedupKey) return;
    sessionRecordedRef.current = dedupKey;

    const authMethod: 'google' | 'password' = firebaseUser.providerData.some(
      (p) => p.providerId === 'google.com',
    )
      ? 'google'
      : 'password';
    const device = describeBrowserDevice();
    const callerIp = (securityOverviewRef.current?.callerIp || '').slice(0, 64);
    const resolvedName = (profile?.name || firebaseUser.displayName || 'সুপার অ্যাডমিন').slice(0, 100);

    void (async () => {
      try {
        let activeDevKey = deviceKey;
        let sessionRef = doc(db, 'superAdminSessions', `${firebaseUser.uid}_${activeDevKey}`);
        const existingSnap = await getDoc(sessionRef).catch(() => null);

        if (existingSnap?.exists()) {
          const existingData = existingSnap.data() as SuperAdminSession;
          const revokedMs = existingData.revokedAt?.toMillis?.() ?? 0;
          const signInMs = firebaseUser.metadata?.lastSignInTime
            ? new Date(firebaseUser.metadata.lastSignInTime).getTime()
            : 0;

          if (existingData.status === 'revoked') {
            if (revokedMs > signInMs && signInMs > 0) {
              const rotated = getOrCreateDeviceKey(true);
              setDeviceKey(rotated);
              await logout();
              return;
            }
            // User logged back in after an older revocation: issue a fresh device session key
            activeDevKey = getOrCreateDeviceKey(true);
            setDeviceKey(activeDevKey);
            sessionRef = doc(db, 'superAdminSessions', `${firebaseUser.uid}_${activeDevKey}`);
            await setDoc(sessionRef, {
              id: `${firebaseUser.uid}_${activeDevKey}`,
              adminUid: firebaseUser.uid,
              adminEmail: normalizeEmail(firebaseUser.email || '') || 'admin@clubmanager.local',
              adminName: resolvedName,
              deviceLabel: device.label,
              userAgent: device.userAgent,
              ...(callerIp ? { ipAddress: callerIp } : {}),
              authMethod,
              status: 'active',
              loginAt: serverTimestamp(),
              lastSeenAt: serverTimestamp(),
            });
          } else {
            await updateDoc(sessionRef, {
              deviceLabel: device.label,
              userAgent: device.userAgent,
              ...(callerIp ? { ipAddress: callerIp } : {}),
              authMethod,
              adminName: resolvedName,
              adminEmail: normalizeEmail(firebaseUser.email || '') || 'admin@clubmanager.local',
              lastSeenAt: serverTimestamp(),
            });
          }
        } else {
          await setDoc(sessionRef, {
            id: `${firebaseUser.uid}_${activeDevKey}`,
            adminUid: firebaseUser.uid,
            adminEmail: normalizeEmail(firebaseUser.email || '') || 'admin@clubmanager.local',
            adminName: resolvedName,
            deviceLabel: device.label,
            userAgent: device.userAgent,
            ...(callerIp ? { ipAddress: callerIp } : {}),
            authMethod,
            status: 'active',
            loginAt: serverTimestamp(),
            lastSeenAt: serverTimestamp(),
          });
        }

        // Log login event once per actual Firebase signInTime
        const loginStorageKey = `bgsc_sa_login_logged_${firebaseUser.uid}`;
        let alreadyLogged = false;
        try {
          alreadyLogged = sessionStorage.getItem(loginStorageKey) === signInTime;
        } catch {
          alreadyLogged = false;
        }
        if (!alreadyLogged) {
          try {
            sessionStorage.setItem(loginStorageKey, signInTime);
          } catch {
            // ignore
          }
          await writeAudit(
            'সুপার অ্যাডমিন লগইন',
            'admin',
            firebaseUser.uid,
            maskEmail(firebaseUser.email || ''),
            `${authMethod === 'google' ? 'Google' : 'ইমেইল+পাসওয়ার্ড'} · ${device.label}`,
            { isSecurityEvent: true },
          );
        }
      } catch {
        // non-blocking
      }
    })();
  }, [isSuperAdmin, firebaseUser, profile?.name, deviceKey, securityGatePassed, writeAudit, logout]);

  // Real-time enforcement: if another device revokes this session, log out immediately
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser || !currentSessionId) return;
    const unsub = onSnapshot(doc(db, 'superAdminSessions', currentSessionId), (snap) => {
      if (snap.exists() && (snap.data() as SuperAdminSession).status === 'revoked') {
        const rotated = getOrCreateDeviceKey(true);
        setDeviceKey(rotated);
        void logout();
      }
    });
    return unsub;
  }, [isSuperAdmin, firebaseUser, currentSessionId, logout]);

  // Real aggregated dashboard metrics (zero fake numbers!)
  const metrics = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const rangeStart = getRangeStartMs(dashboardRange);

    let activeCount = 0;
    let trialCount = 0;
    let expiredCount = 0;
    let suspendedCount = 0;
    let lifetimeCount = 0;
    let newThisMonth = 0;
    let newInRange = 0;
    let totalMembers = 0;
    const expiringIn7: ClubRecord[] = [];
    const nonArchivedClubs = enrichedClubs.filter((c) => !c.archived);

    for (const c of nonArchivedClubs) {
      const st = getEffectiveClubStatus(c);
      if (st === 'active') activeCount++;
      else if (st === 'trial') trialCount++;
      else if (st === 'expired') expiredCount++;
      else if (st === 'suspended') suspendedCount++;
      else if (st === 'lifetime_free') lifetimeCount++;

      totalMembers += Number(c.memberCount || 0);
      const createdMs = c.createdAt?.toMillis?.() ?? 0;
      if (createdMs >= monthStart) newThisMonth++;
      if (rangeStart === 0 || createdMs >= rangeStart) newInRange++;

      const days = getDaysRemaining(c);
      if (days !== null && days >= 0 && days <= 7 && st !== 'suspended') {
        expiringIn7.push(c);
      }
    }
    const unremindedExpiringIn7 = expiringIn7.filter((c) => !hasBeenRemindedRecently(c, 7));

    const confirmedPayments = payments.filter((p) => p.status === 'confirmed');
    const totalIncome = confirmedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const rangeIncome = confirmedPayments
      .filter((p) => {
        const ms = p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0;
        return rangeStart === 0 || ms >= rangeStart;
      })
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingPayments = payments.filter((p) => p.status === 'pending').length;
    const newUsersThisMonth = users.filter((u) => (u.createdAt?.toMillis?.() ?? 0) >= monthStart).length;
    const newUsersInRange = users.filter((u) => {
      const ms = u.createdAt?.toMillis?.() ?? 0;
      return rangeStart === 0 || ms >= rangeStart;
    }).length;
    const recentClubs = nonArchivedClubs.slice(0, 5);
    const recentUsers = [...users]
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      .slice(0, 5);

    return {
      totalClubs: nonArchivedClubs.length,
      totalUsers: users.length,
      newUsersThisMonth,
      newUsersInRange,
      activeCount,
      trialCount,
      expiredCount,
      suspendedCount,
      lifetimeCount,
      newThisMonth,
      newInRange,
      totalMembers,
      totalIncome,
      rangeIncome,
      pendingPayments,
      expiringIn7,
      unremindedExpiringIn7,
      recentClubs,
      recentUsers,
    };
  }, [enrichedClubs, users, payments, dashboardRange]);

  const loginHistoryLogs = useMemo(
    () =>
      auditLogs.filter(
        (log) =>
          log.action === 'সুপার অ্যাডমিন লগইন' ||
          log.action === 'প্রথম সুপার অ্যাডমিন সেটআপ',
      ),
    [auditLogs],
  );

  const activeNavGroup = (() => {
    const map: Record<string, string> = {
      dashboard: 'ওভারভিউ',
      insights: 'ওভারভিউ',
      clubs: 'ক্লাব',
      churn: 'ক্লাব',
      moderation: 'ক্লাব',
      users: 'ব্যবহারকারী',
      support: 'ব্যবহারকারী',
      plans: 'টাকা',
      payments: 'টাকা',
      coupons: 'টাকা',
      broadcast: 'কন্টেন্ট',
      settings: 'কন্টেন্ট',
      cms: 'কন্টেন্ট',
      health: 'সিস্টেম',
      security: 'সিস্টেম',
      'platform-settings': 'সিস্টেম',
    };
    return map[tab] || 'ওভারভিউ';
  })();

  const updateNavFade = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const hasTop = el.scrollTop > 6;
    const hasBottom = el.scrollTop + el.clientHeight < el.scrollHeight - 6;
    setNavFade((prev) =>
      prev.top === hasTop && prev.bottom === hasBottom ? prev : { top: hasTop, bottom: hasBottom },
    );
  }, []);

  useEffect(() => {
    if (!superAdminReady || !firebaseUser || !isSuperAdmin) return;
    setCollapsedGroups((prev) =>
      prev[activeNavGroup] ? { ...prev, [activeNavGroup]: false } : prev,
    );
  }, [activeNavGroup, superAdminReady, firebaseUser, isSuperAdmin]);

  useEffect(() => {
    if (!superAdminReady || !firebaseUser || !isSuperAdmin) return;
    const raf = window.requestAnimationFrame(updateNavFade);
    window.addEventListener('resize', updateNavFade);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateNavFade);
    };
  }, [updateNavFade, sidebarCollapsed, mobileMenuOpen, collapsedGroups, tab, superAdminReady, firebaseUser, isSuperAdmin]);

  // Real 6-bucket sparklines tailored per metric (distinct curves/bars from live records)
  const sparkData = useMemo(() => {
    const now = Date.now();
    const earliestClub = enrichedClubs.reduce((min, c) => {
      const ms = c.createdAt?.toMillis?.() ?? 0;
      return ms > 0 && ms < min ? ms : min;
    }, now - 30 * 24 * 60 * 60 * 1000);
    const rangeStart = dashboardRange === 'all' ? earliestClub : getRangeStartMs(dashboardRange);
    const span = Math.max(6 * 24 * 60 * 60 * 1000, now - rangeStart);
    const bucketMs = span / 6;
    const startMs = now - span;

    const bucketEnds = Array.from({ length: 6 }, (_, i) => startMs + (i + 1) * bucketMs);
    const clubSeries = bucketEnds.map((endMs) =>
      enrichedClubs.filter((c) => {
        const ms = c.createdAt?.toMillis?.() ?? 0;
        return ms > 0 ? ms <= endMs : endMs >= now - 1000;
      }).length,
    );

    const activeSeries = Array(6).fill(0);
    const userSeries = Array(6).fill(0);
    const revSeries = Array(6).fill(0);

    for (const c of enrichedClubs) {
      const st = getEffectiveClubStatus(c);
      if (st !== 'active' && st !== 'lifetime_free') continue;
      const ms = c.lastActiveAt?.toMillis?.() ?? c.createdAt?.toMillis?.() ?? 0;
      if (ms <= 0) continue;
      const idx = Math.min(5, Math.max(0, Math.floor((ms - startMs) / bucketMs)));
      activeSeries[idx] += 1;
    }
    for (const u of users) {
      const ms = u.createdAt?.toMillis?.() ?? 0;
      if (ms <= 0) continue;
      const idx = Math.min(5, Math.max(0, Math.floor((ms - startMs) / bucketMs)));
      userSeries[idx] += 1;
    }
    for (const p of payments) {
      if (p.status !== 'confirmed') continue;
      const ms = p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0;
      if (ms <= 0) continue;
      const idx = Math.min(5, Math.max(0, Math.floor((ms - startMs) / bucketMs)));
      revSeries[idx] += Number(p.amount || 0);
    }
    return { clubSeries, activeSeries, userSeries, revSeries };
  }, [enrichedClubs, users, payments, dashboardRange]);

  const allowedTabsForRole = (
    PLATFORM_ADMIN_ROLE_META[adminRole] || PLATFORM_ADMIN_ROLE_META.super_admin
  ).allowedTabs;
  const isTabAllowed = (id: AdminTab) =>
    allowedTabsForRole.includes('*') || allowedTabsForRole.includes(id);

  useEffect(() => {
    if (!isSuperAdmin || !superAdminReady) return;
    const allowed = (
      PLATFORM_ADMIN_ROLE_META[adminRole] || PLATFORM_ADMIN_ROLE_META.super_admin
    ).allowedTabs;
    if (!allowed.includes('*') && !allowed.includes(tab)) {
      const fallback = (allowed[0] as AdminTab) || 'dashboard';
      setTab(fallback);
    }
  }, [adminRole, isSuperAdmin, superAdminReady, tab]);

  if (!authReady || !superAdminReady) {
    return <AdminPortalSkeleton />;
  }

  if (!firebaseUser) {
    return <Navigate to={buildAdminLoginUrl(intendedAdminPath)} replace />;
  }

  if (!isSuperAdmin) {
    const isApprovedOwnerClub =
      profile?.status === AccountStatus.APPROVED && Boolean(profile?.role);
    const activeMembership = userMemberships.find((m) => m.status === 'active');
    const roleText =
      profile?.role && isClubRole(profile.role)
        ? ROLE_META[profile.role]?.label || 'সদস্য'
        : activeMembership?.role && isClubRole(activeMembership.role)
          ? ROLE_META[activeMembership.role]?.label || 'সদস্য'
          : '';
    const displayName =
      (profile?.name || firebaseUser.displayName || '').trim();
    const backTo = isApprovedOwnerClub
      ? '/home'
      : userMemberships.length > 0
        ? '/club-app'
        : '/portal';
    return (
      <AdminRefusalScreen
        signedIn
        name={displayName}
        email={firebaseUser.email}
        roleLabel={roleText}
        backTo={backTo}
        loginTo={buildAdminLoginUrl(intendedAdminPath)}
        onLogout={() => {
          navigate(buildAdminLoginUrl(intendedAdminPath), { replace: true });
          void logout();
        }}
      />
    );
  }

  if (securityLoading) {
    return <AdminPortalSkeleton />;
  }

  if (securityOverview?.ipAllowed === false) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F8F6] p-4 dark:bg-[#06111D]">
        <AdminCard className="w-full max-w-md space-y-4 p-6 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600 dark:text-rose-400" />
          <h1 className="text-lg font-bold text-[#072B22] dark:text-white">IP অনুমোদিত নয়</h1>
          <p className="text-xs leading-relaxed text-[#47635A] dark:text-slate-300">
            নিরাপত্তা নীতিমালা অনুযায়ী আপনার বর্তমান IP ঠিকানা (<span className="font-mono font-bold">{securityOverview.callerIp || 'অজানা'}</span>) থেকে অ্যাডমিন প্যানেলে প্রবেশ সীমাবদ্ধ।
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-4 text-xs font-bold text-white hover:bg-rose-800"
          >
            <LogOut className="h-4 w-4" />
            <span>লগআউট করুন</span>
          </button>
        </AdminCard>
      </div>
    );
  }

  if (securityOverview?.twoFactor?.enabled && !securityOverview.twoFactor?.sessionVerified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F8F6] p-4 dark:bg-[#06111D]">
        <AdminCard className="w-full max-w-md space-y-4 p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#072B22] dark:text-white">২-ধাপ যাচাই</h1>
              <p className="text-xs text-[#47635A] dark:text-slate-400">
                Authenticator অ্যাপের ৬-অঙ্কের কোড বা ব্যাকআপ কোড দিন
              </p>
            </div>
          </div>

          {gateError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {gateError}
            </p>
          )}

          <input
            type="text"
            autoComplete="one-time-code"
            value={gateCode}
            onChange={(e) => {
              setGateCode(e.target.value);
              if (gateError) setGateError(null);
            }}
            placeholder="১২৩৪৫৬ বা ABCD-1234"
            className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 text-center font-mono text-base font-bold tracking-widest text-[#072B22] outline-none focus:border-[#059669] dark:border-white/15 dark:bg-[#0D1E19] dark:text-white"
          />

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={gateBusy}
              onClick={() => {
                if (!gateCode.trim()) {
                  setGateError('কোড লিখুন।');
                  return;
                }
                setGateBusy(true);
                setGateError(null);
                void verifyAdminTwoFactor(gateCode.trim())
                  .then(() => refreshSecurityAndHealth())
                  .catch((err) => {
                    setGateError(err instanceof Error ? err.message : 'কোড সঠিক নয়।');
                  })
                  .finally(() => setGateBusy(false));
              }}
              className="min-h-[42px] w-full rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60 dark:bg-emerald-600"
            >
              {gateBusy ? 'যাচাই হচ্ছে…' : 'যাচাই ও প্রবেশ'}
            </button>
            <button
              type="button"
              disabled={gateBusy}
              onClick={() => void logout()}
              className="min-h-[40px] w-full rounded-xl border border-[#10231C]/15 text-xs font-semibold text-[#47635A] hover:bg-slate-50 dark:border-white/15 dark:text-slate-300"
            >
              অন্য অ্যাকাউন্ট ব্যবহার করুন
            </button>
          </div>
        </AdminCard>
      </div>
    );
  }

  const handleManualRefreshAll = async () => {
    setRefreshing(true);
    setLoadError(null);
    await Promise.all([
      fetchCollections(
        ['clubs', 'users', 'memberships', 'payments', 'broadcasts', 'auditLogs', 'admins', 'sessions'],
        true,
      ),
      refetchPlans(),
      refreshSecurityAndHealth(),
    ]);
    setRefreshing(false);
    notify('success', 'সব তথ্য পুনরায় হালনাগাদ করা হয়েছে।');
  };

  // Verification actions for top reminder banner
  const handleSendBannerVerification = async () => {
    setVerifyBusy(true);
    try {
      await sendVerificationEmail();
      notify('success', 'যাচাই লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স বা স্প্যাম দেখুন।');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'যাচাই লিংক পাঠানো যায়নি।');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckBannerVerification = async () => {
    setVerifyCheckBusy(true);
    try {
      await reloadAuthUser();
      notify('success', 'ইমেইল যাচাই অবস্থা হালনাগাদ করা হয়েছে।');
    } catch {
      notify('error', 'অবস্থা যাচাই করা যায়নি।');
    } finally {
      setVerifyCheckBusy(false);
    }
  };

  const invalidateServerSeo = async (): Promise<{ invalidatedAt?: string } | void> => {
    try {
      const token = await firebaseUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/seo/invalidate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        return (await res.json()) as { invalidatedAt?: string };
      }
    } catch {
      // non-blocking
    }
  };

  const handleRevokeSession = async (session: SuperAdminSession) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'superAdminSessions', session.id), {
        status: 'revoked',
        revokedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
      await writeAudit(
        'অ্যাডমিন সেশন বন্ধ',
        'security',
        session.id,
        session.deviceLabel,
        'দূরবর্তী সেশন বাতিল',
      );
      notify('success', `${session.deviceLabel} সেশনটি বন্ধ করা হয়েছে।`);
    } catch {
      notify('error', 'সেশন বন্ধ করা যায়নি।');
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 220000, 280);
      await setDoc(doc(db, 'platformSettings', 'logo'), {
        dataUrl,
        updatedBy: firebaseUser?.uid || '',
        updatedAt: serverTimestamp(),
      });
      let hasFavicon = platformSettings.hasFavicon;
      try {
        const favUrl = await generateFaviconFromLogo(dataUrl);
        await setDoc(doc(db, 'platformSettings', 'favicon'), {
          dataUrl: favUrl,
          updatedBy: firebaseUser?.uid || '',
          updatedAt: serverTimestamp(),
        });
        hasFavicon = true;
      } catch {
        // non-blocking
      }
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasLogo: true, hasFavicon, updatedBy: firebaseUser?.uid || '', updatedAt: serverTimestamp() },
        { merge: true },
      );
      await writeAudit('লোগো ও Favicon আপলোড', 'settings', 'logo', 'প্ল্যাটফর্ম লোগো', 'লোগো থেকে favicon তৈরি');
      await invalidateServerSeo();
      notify('success', 'অ্যাপ লোগো ও ট্যাব Favicon সফলভাবে তৈরি হয়েছে।');
    } catch {
      notify('error', 'লোগো আপলোড করা যায়নি।');
    }
  };

  const allNavItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    group: string;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard, group: 'ওভারভিউ' },
    { id: 'insights', label: 'ইনসাইট ও ম্যাপ', icon: MapPin, group: 'ওভারভিউ' },
    { id: 'clubs', label: 'সব ক্লাব', icon: Building2, group: 'ক্লাব' },
    { id: 'churn', label: 'মেয়াদ ও চার্ন', icon: CalendarClock, group: 'ক্লাব', badge: metrics.unremindedExpiringIn7.length || undefined },
    { id: 'moderation', label: 'মডারেশন', icon: ShieldAlert, group: 'ক্লাব', badge: pendingReportsCount || undefined },
    { id: 'users', label: 'ব্যবহারকারী ও টিম', icon: Users, group: 'ব্যবহারকারী' },
    { id: 'support', label: 'সাপোর্ট ইনবক্স', icon: Inbox, group: 'ব্যবহারকারী', badge: openTicketsCount || undefined },
    { id: 'plans', label: 'প্ল্যান ও ফিচার', icon: Package, group: 'টাকা' },
    { id: 'payments', label: 'পেমেন্ট ও যাচাই', icon: CreditCard, group: 'টাকা', badge: metrics.pendingPayments || undefined },
    { id: 'coupons', label: 'কুপন ও অফার', icon: Tag, group: 'টাকা' },
    { id: 'broadcast', label: 'ব্রডকাস্ট', icon: Megaphone, group: 'কন্টেন্ট' },
    { id: 'settings', label: 'ল্যান্ডিং ও SEO', icon: Settings, group: 'কন্টেন্ট' },
    { id: 'cms', label: 'রিভিউ ও FAQ', icon: FileText, group: 'কন্টেন্ট' },
    { id: 'health', label: 'সিস্টেম হেলথ', icon: HeartPulse, group: 'সিস্টেম' },
    { id: 'security', label: 'অডিট ও নিরাপত্তা', icon: Lock, group: 'সিস্টেম' },
    { id: 'platform-settings', label: 'সেটিংস', icon: Sliders, group: 'সিস্টেম' },
  ];

  const navItems = allNavItems.filter((item) => isTabAllowed(item.id));
  const groups = ['ওভারভিউ', 'ক্লাব', 'ব্যবহারকারী', 'টাকা', 'কন্টেন্ট', 'সিস্টেম'].filter((g) =>
    navItems.some((i) => i.group === g),
  );
  const activeNavItem = navItems.find((i) => i.id === tab) || navItems[0] || allNavItems[0];

  // Unified live Health + Security Alerts (synced automatically to top bell & SystemHealthSection)
  const healthAlerts: SystemHealthAlertItem[] = [];
  const failed24hCutoff = Date.now() - 24 * 60 * 60 * 1000;
  const recentFailedLoginsCount = (Array.isArray(securityOverview?.failedLogins) ? securityOverview.failedLogins : []).filter(
    (f) => (f?.createdAt ? new Date(f.createdAt).getTime() : 0) >= failed24hCutoff,
  ).length;
  if (recentFailedLoginsCount >= 3) {
    healthAlerts.push({
      id: `sec-failed-${recentFailedLoginsCount}`,
      severity: 'danger',
      title: `২৪ ঘণ্টায় ${toBanglaDigits(recentFailedLoginsCount)}টি ব্যর্থ লগইন চেষ্টা`,
      detail: 'অডিট ও নিরাপত্তা ট্যাবে বিস্তারিত পর্যালোচনা করুন।',
      actionTab: 'security',
    });
  }
  const combinedErrorsCount = Math.max(
    clientErrorCount,
    securityOverview?.serverErrors?.length || 0,
  );
  if (combinedErrorsCount > 0) {
    healthAlerts.push({
      id: `health-err-${combinedErrorsCount}`,
      severity: 'warning',
      title: `সিস্টেমে ${toBanglaDigits(combinedErrorsCount)} ধরনের ত্রুটি শনাক্ত হয়েছে`,
      detail: 'সিস্টেম হেলথ ট্যাবে গ্রুপকৃত ত্রুটি তালিকা দেখুন।',
      actionTab: 'health',
    });
  }
  if (
    healthMeta?.rulesSourceBytes &&
    healthMeta?.rulesLimitBytes &&
    healthMeta.rulesSourceBytes / healthMeta.rulesLimitBytes >= 0.85
  ) {
    healthAlerts.push({
      id: `health-rules-${healthMeta.rulesSourceBytes}`,
      severity: 'danger',
      title: 'Firestore রুলস বাজেট ৮৫% ছাড়িয়েছে',
      detail: 'রুলস ফাইলটি ছোট রাখার পরামর্শ দেওয়া হচ্ছে।',
      actionTab: 'health',
    });
  }
  const backupSchedule = platformSettings.backupSchedule || 'off';
  const lastBackupMs = platformSettings.lastBackupAt
    ? new Date(platformSettings.lastBackupAt).getTime()
    : 0;
  const backupAgeMs = lastBackupMs ? Date.now() - lastBackupMs : Number.POSITIVE_INFINITY;
  const backupOverdue =
    (backupSchedule === 'daily' && backupAgeMs > 36 * 60 * 60 * 1000) ||
    (backupSchedule === 'weekly' && backupAgeMs > 8 * 24 * 60 * 60 * 1000) ||
    (!lastBackupMs && clubs.length > 0);
  if (backupOverdue) {
    healthAlerts.push({
      id: `health-backup-${lastBackupMs ? 'old' : 'missing'}-${backupSchedule}`,
      severity: 'warning',
      title: lastBackupMs ? 'নির্ধারিত ব্যাকআপের সময় পেরিয়েছে' : 'এখনো কোনো ডেটাবেস ব্যাকআপ নেওয়া হয়নি',
      detail: 'সিস্টেম হেলথ ট্যাব থেকে পূর্ণ ব্যাকআপ ডাউনলোড করুন।',
      actionTab: 'health',
    });
  }

  const actionableNotifs: Array<{
    key: string;
    label: string;
    count?: number;
    tab: AdminTab;
    ticketId?: string;
    tone: string;
    time: string;
  }> = [
    ...healthAlerts
      .filter((al) => isTabAllowed(al.actionTab || 'health'))
      .map((al) => ({
        key: al.id,
        label: al.title,
        tab: (al.actionTab || 'health') as AdminTab,
        tone:
          al.severity === 'danger'
            ? 'text-rose-700 dark:text-rose-300'
            : 'text-amber-700 dark:text-amber-300',
        time: 'সিস্টেম সতর্কতা',
      })),
    ...openTicketsList.slice(0, 5).map((t) => ({
      key: `tkt-item-${t.id}`,
      label: t.subject,
      tab: 'support' as AdminTab,
      ticketId: t.id,
      tone: t.unreadByAdmin
        ? 'text-rose-700 dark:text-rose-300'
        : 'text-[#059669] dark:text-emerald-300',
      time: `টিকিট · ${t.createdByName}`,
    })),
    metrics.pendingPayments > 0 && isTabAllowed('payments')
      ? {
          key: `pay-${metrics.pendingPayments}`,
          label: 'অপেক্ষমাণ পেমেন্ট যাচাই',
          count: metrics.pendingPayments,
          tab: 'payments' as AdminTab,
          tone: 'text-amber-700 dark:text-amber-300',
          time: 'এখন করণীয়',
        }
      : null,
    metrics.expiringIn7.length > 0 && isTabAllowed('churn')
      ? {
          key: `exp-${metrics.expiringIn7.length}`,
          label: '৭ দিনে মেয়াদ শেষ হচ্ছে',
          count: metrics.expiringIn7.length,
          tab: 'churn' as AdminTab,
          tone: 'text-amber-700 dark:text-amber-300',
          time: '৭ দিনের মধ্যে',
        }
      : null,
    pendingReportsCount > 0 && isTabAllowed('moderation')
      ? {
          key: `rep-${pendingReportsCount}`,
          label: 'মডারেশন অভিযোগ',
          count: pendingReportsCount,
          tab: 'moderation' as AdminTab,
          tone: 'text-rose-700 dark:text-rose-300',
          time: 'এখন করণীয়',
        }
      : null,
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  const unreadNotifsCount = actionableNotifs.filter((n) => !notifReadKeys.includes(n.key)).length;

  const markAllNotifsRead = () => {
    const next = Array.from(new Set([...notifReadKeys, ...actionableNotifs.map((n) => n.key)]));
    setNotifReadKeys(next);
    try {
      localStorage.setItem('cm_sa_notif_read', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const markSingleNotifRead = (key: string) => {
    if (notifReadKeys.includes(key)) return;
    const next = [...notifReadKeys, key];
    setNotifReadKeys(next);
    try {
      localStorage.setItem('cm_sa_notif_read', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const adminInitials = (firebaseUser?.displayName || firebaseUser?.email || 'সু')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const handleBulkSuspendSelectedClubs = async () => {
    const targets = enrichedClubs.filter((c) => selectedClubIds.includes(c.id) && !c.isOwnerClub && !c.suspended);
    if (targets.length === 0) {
      setBulkSuspendOpen(false);
      notify('error', 'স্থগিত করার মতো কোনো ক্লাব নির্বাচিত নেই।');
      return;
    }
    setBulkSuspendBusy(true);
    try {
      await Promise.all(
        targets.map((c) =>
          updateDoc(doc(db, 'clubs', c.id), {
            suspended: true,
            suspendReason: 'একাধিক ক্লাব স্থগিত (সুপার অ্যাডমিন)',
            updatedAt: serverTimestamp(),
          }),
        ),
      );
      await writeAudit(
        'একাধিক ক্লাব স্থগিত',
        'club',
        targets.map((c) => c.id).join(',').slice(0, 120),
        `${toBanglaDigits(targets.length)}টি ক্লাব`,
        targets.map((c) => c.nameBn).join(', ').slice(0, 220),
      );
      await fetchCollections(['clubs']);
      setSelectedClubIds([]);
      setBulkSuspendOpen(false);
      notify('success', `${toBanglaDigits(targets.length)}টি ক্লাব স্থগিত করা হয়েছে।`);
    } catch {
      notify('error', 'নির্বাচিত ক্লাব স্থগিত করা যায়নি।');
    } finally {
      setBulkSuspendBusy(false);
    }
  };

  const statusDonutSegments = [
    { key: 'active', label: 'সক্রিয়', value: metrics.activeCount, color: CHART_COLORS.income },
    { key: 'trial', label: 'ট্রায়াল', value: metrics.trialCount, color: CHART_COLORS.users },
    { key: 'lifetime', label: 'আজীবন ফ্রি', value: metrics.lifetimeCount, color: CHART_COLORS.incomeDark },
    { key: 'expired', label: 'মেয়াদ শেষ', value: metrics.expiredCount, color: CHART_COLORS.warning },
    { key: 'suspended', label: 'স্থগিত', value: metrics.suspendedCount, color: CHART_COLORS.danger },
  ];

  const isDashboardLoading = loading.clubs || loading.users || loading.payments;

  const renderSidebarContent = (collapsed: boolean, onAfterSelect?: () => void) => (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={`flex shrink-0 items-center border-b border-white/10 pb-3 ${
          collapsed ? 'justify-center' : 'justify-between gap-2'
        }`}
      >
        <div className={`flex min-w-0 items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <div className="shrink-0 rounded-xl bg-white p-1 shadow-sm ring-1 ring-amber-400/30">
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-6 !w-6" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold tracking-tight text-white">
                {platformSettings.appName}
              </p>
              <p className="flex items-center gap-1 text-[10px] font-semibold text-amber-300/90">
                <ShieldCheck className="h-3 w-3 shrink-0" /> সুপার অ্যাডমিন
              </p>
            </div>
          )}
        </div>
        {!onAfterSelect && !collapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            aria-label="সাইডবার সংকুচিত করুন"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-300/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="relative mt-2.5 flex min-h-0 flex-1 flex-col overflow-hidden">
        {navFade.top && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5 bg-gradient-to-b from-[#06111D] to-transparent"
          />
        )}
        <nav
          ref={onAfterSelect ? undefined : navScrollRef}
          onScroll={onAfterSelect ? undefined : updateNavFade}
          className="no-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5 pb-4"
        >
          {groups.map((grp) => {
            const isGroupCollapsed = Boolean(collapsedGroups[grp]) && !collapsed;
            const groupItems = navItems.filter((i) => i.group === grp);
            return (
              <div key={grp}>
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedGroups((prev) => ({ ...prev, [grp]: !prev[grp] }))
                    }
                    className="mb-1 flex w-full items-center justify-between rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300/70 transition-colors hover:bg-white/5 hover:text-emerald-200"
                  >
                    <span>{grp}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-150 ${
                        isGroupCollapsed ? '-rotate-90' : ''
                      }`}
                    />
                  </button>
                )}
                {!isGroupCollapsed && (
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      const Icon = item.icon;
                      const active = tab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={collapsed ? item.label : undefined}
                          onClick={() => {
                            setTab(item.id);
                            onAfterSelect?.();
                          }}
                          className={`tap-scale flex min-h-[34px] w-full items-center rounded-xl py-1.5 text-[12.5px] font-semibold transition-all duration-150 ${
                            collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-2.5'
                          } ${
                            active
                              ? 'bg-gradient-to-r from-[#059669] to-[#047857] text-white shadow-md shadow-emerald-950/50 ring-1 ring-emerald-300/25'
                              : 'text-slate-200/85 hover:bg-white/[0.08] hover:text-white'
                          }`}
                        >
                          <span className={`flex min-w-0 items-center ${collapsed ? '' : 'gap-2.5'}`}>
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active ? 'text-white' : 'text-emerald-300/80'
                              }`}
                            />
                            {!collapsed && <span className="truncate">{item.label}</span>}
                          </span>
                          {!collapsed && item.badge ? (
                            <span
                              className={`inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                active
                                  ? 'bg-white text-[#064E3B]'
                                  : 'bg-amber-400/90 text-[#071522]'
                              }`}
                            >
                              {toBanglaDigits(item.badge)}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        {!onAfterSelect && navFade.bottom && (
          <div className="relative z-10 mt-1 shrink-0 border-t border-white/10 pt-1.5">
            <button
              type="button"
              onClick={() => navScrollRef.current?.scrollBy({ top: 140, behavior: 'smooth' })}
              className="flex w-full items-center justify-center gap-1 rounded-xl border border-white/12 bg-white/[0.08] py-1.5 text-[10.5px] font-semibold text-emerald-100 transition-colors hover:bg-white/[0.15]"
            >
              <ChevronDown className="h-3 w-3" /> নিচে আরও মেনু
            </button>
          </div>
        )}
      </div>

      <div className="relative z-10 mt-2 shrink-0 space-y-1.5 border-t border-white/10 pt-2.5">
        {!onAfterSelect && collapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="সাইডবার প্রসারিত করুন"
            className="flex min-h-[34px] w-full items-center justify-center rounded-xl bg-white/10 text-emerald-200 hover:bg-white/20"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
        <Link
          to="/"
          title={collapsed ? 'পাবলিক ল্যান্ডিং দেখুন' : undefined}
          className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2 text-xs font-semibold text-slate-100 transition hover:bg-white/[0.12]"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          {!collapsed && <span>ল্যান্ডিং দেখুন</span>}
        </Link>
        <button
          type="button"
          title={collapsed ? 'লগআউট' : undefined}
          onClick={() => {
            navigate('/admin-login', { replace: true });
            void logout();
          }}
          className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/20 bg-rose-500/15 px-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          {!collapsed && <span>লগআউট</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`relative z-10 flex min-h-dvh flex-col bg-[#F1F5F3] pb-20 transition-[padding] duration-200 dark:bg-[#050C14] lg:pb-0 ${
        sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[256px]'
      }`}
    >
      {/* Desktop Dark Navy/Emerald Executive Collapsible Sidebar */}
      <aside
        className={`fixed bottom-0 left-0 top-0 z-30 hidden flex-col border-r border-white/8 bg-gradient-to-b from-[#06111D] via-[#071923] to-[#041F1B] p-3.5 text-white shadow-xl transition-[width] duration-200 lg:flex ${
          sidebarCollapsed ? 'w-[84px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="মেনু বন্ধ করুন"
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[268px] max-w-[85vw] flex-col bg-gradient-to-b from-[#06111D] via-[#071923] to-[#041F1B] p-4 text-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="মেনু বন্ধ করুন"
              className="absolute right-3 top-3.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent(false, () => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Sticky Opaque Top Bar (Desktop & Mobile unified executive bar) */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#10231C]/8 bg-white/95 px-4 backdrop-blur-md dark:border-white/8 dark:bg-[#08131E]/95 lg:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="মেনু খুলুন"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#10231C]/10 bg-[#F3F7F5] text-[#064E3B] dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300 lg:hidden"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>
          <div className="min-w-0">
            <p className="hidden text-[11px] font-medium text-[#47635A] dark:text-slate-400 sm:block">
              সুপার অ্যাডমিন / {activeNavItem.group}
            </p>
            <h1 className="truncate text-sm font-bold text-[#072B22] dark:text-white sm:text-base">
              {activeNavItem.label}
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Ctrl+K Search Trigger */}
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="flex h-9 items-center gap-2 rounded-xl border border-[#10231C]/12 bg-[#F3F7F5] px-2.5 text-xs font-medium text-[#47635A] transition hover:border-[#059669]/40 hover:bg-white dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-300 dark:hover:border-emerald-400/40 dark:hover:bg-white/[0.08] sm:min-w-[210px] sm:px-3"
          >
            <Search className="h-4 w-4 shrink-0 text-[#059669] dark:text-emerald-400" />
            <span className="hidden flex-1 text-left sm:inline">দ্রুত খুঁজুন…</span>
            <kbd className="hidden rounded border border-[#10231C]/12 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#47635A] dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-300 sm:inline">
              Ctrl+K
            </kbd>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'লাইট মোড' : 'ডার্ক মোড'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#064E3B] transition hover:bg-[#ECFDF5] dark:border-white/12 dark:bg-white/[0.05] dark:text-amber-300 dark:hover:bg-white/[0.1]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Notifications Dropdown (actionable only, with mark-read) */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setAvatarMenuOpen(false);
              }}
              aria-label="বিজ্ঞপ্তি"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#10231C] transition hover:bg-[#ECFDF5] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.1]"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {toBanglaDigits(unreadNotifsCount > 99 ? 99 : unreadNotifsCount)}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#10231C]/12 bg-white shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
                <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 px-4 py-2.5 dark:border-white/10">
                  <p className="text-xs font-bold text-[#10231C] dark:text-white">জরুরি কার্যক্রম</p>
                  <div className="flex items-center gap-2">
                    {unreadNotifsCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotifsRead}
                        className="text-[11px] font-semibold text-[#059669] hover:underline dark:text-emerald-400"
                      >
                        সব পঠিত
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="বন্ধ করুন"
                      className="text-[#47635A] hover:text-[#10231C] dark:text-slate-400 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {actionableNotifs.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-[#47635A] dark:text-slate-400">
                    এখন কোনো জরুরি কাজ বাকি নেই।
                  </p>
                ) : (
                  <div className="divide-y divide-[#10231C]/6 text-xs dark:divide-white/8">
                    {actionableNotifs.map((n) => {
                      const isRead = notifReadKeys.includes(n.key);
                      return (
                        <button
                          key={n.key}
                          type="button"
                          onClick={() => {
                            markSingleNotifRead(n.key);
                            if (n.ticketId) setSelectedTicketId(n.ticketId);
                            setTab(n.tab);
                            setNotifOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[#F4F7F6] dark:hover:bg-white/[0.05] ${
                            isRead ? 'opacity-65' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#10231C] dark:text-slate-200">
                              {!isRead && (
                                <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-rose-500 align-middle" />
                              )}
                              {n.label}
                            </p>
                            <p className="mt-0.5 truncate text-[10.5px] text-[#47635A] dark:text-slate-400">{n.time}</p>
                          </div>
                          {typeof n.count === 'number' && (
                            <span className={`shrink-0 font-bold tabular-nums ${n.tone}`}>
                              {toBanglaDigits(n.count)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {clubs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (impersonatingClub) {
                  setImpersonatingClub(null);
                  return;
                }
                const target = clubs[0];
                setPreviewRole(ClubRole.PRESIDENT);
                setImpersonatingClub(target);
              }}
              className={`hidden h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition sm:inline-flex ${
                impersonatingClub
                  ? 'border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-200'
                  : 'border-[#10231C]/12 bg-white text-[#064E3B] hover:bg-[#ECFDF5] dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300 dark:hover:bg-white/[0.1]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{impersonatingClub ? 'প্রিভিউ বন্ধ' : 'ভূমিকা প্রিভিউ'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleManualRefreshAll()}
            disabled={refreshing}
            aria-label="তথ্য রিফ্রেশ"
            className="hidden h-9 w-9 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#064E3B] transition hover:bg-[#ECFDF5] dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300 dark:hover:bg-white/[0.1] sm:flex"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          {/* SA Avatar Menu */}
          <div ref={avatarMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setAvatarMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-label="অ্যাকাউন্ট মেনু"
              aria-expanded={avatarMenuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#064E3B] to-[#059669] text-xs font-bold text-white shadow-sm ring-1 ring-amber-400/35"
            >
              {adminInitials}
            </button>
            {avatarMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#10231C]/12 bg-white shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
                <div className="border-b border-[#10231C]/8 px-4 py-3 dark:border-white/10">
                  <p className="truncate text-xs font-bold text-[#10231C] dark:text-white">
                    {profile?.name || firebaseUser?.displayName || 'সুপার অ্যাডমিন'}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#47635A] dark:text-slate-400">
                    {maskEmail(firebaseUser?.email || '')}
                  </p>
                </div>
                <div className="p-1.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('security');
                      setAvatarMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[#10231C] hover:bg-[#F3F7F5] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                    <span>প্রোফাইল ও নিরাপত্তা</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openSettingsSection('switches');
                      setAvatarMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[#10231C] hover:bg-[#F3F7F5] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <Sliders className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                    <span>সেটিংস</span>
                  </button>
                  {clubs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (impersonatingClub) setImpersonatingClub(null);
                        else {
                          setPreviewRole(ClubRole.PRESIDENT);
                          setImpersonatingClub(clubs[0]);
                        }
                        setAvatarMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[#10231C] hover:bg-[#F3F7F5] dark:text-slate-200 dark:hover:bg-white/[0.06] sm:hidden"
                    >
                      <Eye className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                      <span>{impersonatingClub ? 'প্রিভিউ বন্ধ' : 'ভূমিকা প্রিভিউ'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void handleManualRefreshAll();
                      setAvatarMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[#10231C] hover:bg-[#F3F7F5] dark:text-slate-200 dark:hover:bg-white/[0.06] sm:hidden"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-[#059669] ${refreshing ? 'animate-spin' : ''}`} />
                    <span>তথ্য রিফ্রেশ</span>
                  </button>
                  <Link
                    to="/"
                    onClick={() => setAvatarMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[#10231C] hover:bg-[#F3F7F5] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#47635A] dark:text-slate-400" />
                    <span>ল্যান্ডিং দেখুন</span>
                  </Link>
                  <div className="my-1 border-t border-[#10231C]/8 dark:border-white/10" />
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      navigate('/admin-login', { replace: true });
                      void logout();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>লগআউট</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1360px] flex-1 space-y-4 px-4 pt-4 pb-6 lg:px-6 lg:pt-5">

        {/* Load Error Banner with Retry */}
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleManualRefreshAll()}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
            >
              পুনরায় চেষ্টা করুন
            </button>
          </div>
        )}

        {toast && (
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Read-Only View-As User Banner */}
        {viewAsUser && (
          <div className="sticky top-[68px] z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/80 bg-amber-100/95 px-4 py-2.5 text-xs font-bold text-amber-950 shadow-sm backdrop-blur-sm dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-100">
            <span className="inline-flex min-w-0 items-center gap-2">
              <Eye className="h-4 w-4 shrink-0" />
              <span className="truncate">
                আপনি {viewAsUser.name || maskEmail(viewAsUser.email)} হিসেবে দেখছেন
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                const target = viewAsUser;
                setViewAsUser(null);
                void writeAudit(
                  'ব্যবহারকারী প্রিভিউ বন্ধ',
                  'user',
                  target.uid,
                  target.name || maskEmail(target.email),
                  'রিড-অনলি প্রিভিউ থেকে বেরিয়েছেন',
                );
                notify('success', 'স্বাভাবিক অ্যাডমিন ভিউতে ফিরে এসেছেন।');
              }}
              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl bg-amber-900 px-3 text-[11px] font-bold text-white hover:bg-amber-950 dark:bg-amber-300 dark:text-amber-950"
            >
              <X className="h-3.5 w-3.5" />
              <span>বেরিয়ে আসুন</span>
            </button>
          </div>
        )}

        {/* Super Admin Exclusive Read-Only Club & Role Preview */}
        {impersonatingClub && (
          <SuperAdminClubRolePreview
            club={enrichedClubs.find((c) => c.id === impersonatingClub.id) || impersonatingClub}
            clubs={enrichedClubs}
            previewRole={previewRole}
            onChangeClub={(nextClub) => setImpersonatingClub(nextClub)}
            onChangeRole={(nextRole) => setPreviewRole(nextRole)}
            onOpenClub360={(targetClub) => {
              setSelectedClub(targetClub);
              setTab('clubs');
            }}
            onExit={() => setImpersonatingClub(null)}
          />
        )}

        <AdminTabErrorBoundary
          key={tab}
          tabLabel={activeNavItem.label}
          onRetry={() => void handleManualRefreshAll()}
        >
        {/* 1. DASHBOARD HOME */}
        {tab === 'dashboard' && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-xl font-bold tracking-tight text-[#072B22] dark:text-white">
                প্ল্যাটফর্ম ওভারভিউ
              </h2>
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#10231C]/10 bg-white/95 p-1 shadow-xs dark:border-white/10 dark:bg-[#0B1722]/90">
                {DASHBOARD_RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDashboardRange(opt.id)}
                    className={`min-h-[32px] whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      dashboardRange === opt.id
                        ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                        : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {isDashboardLoading ? (
              <SkeletonGrid count={4} />
            ) : (
              <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                <AdminKpiCard
                  label="মোট ক্লাব"
                  value={toBanglaDigits(metrics.totalClubs)}
                  delta={`+${toBanglaDigits(metrics.newInRange)}`}
                  deltaUp
                  icon={Building2}
                  tone="emerald"
                  sparkline={sparkData.clubSeries}
                  sparkVariant="smooth"
                  sparkColor={CHART_COLORS.income}
                  sub={`এই মাসে নতুন: ${toBanglaDigits(metrics.newThisMonth)} টি`}
                  onClick={() => setTab('clubs')}
                />
                <AdminKpiCard
                  label="সক্রিয় ক্লাব"
                  value={toBanglaDigits(metrics.activeCount + metrics.lifetimeCount)}
                  delta={`ট্রায়াল ${toBanglaDigits(metrics.trialCount)}`}
                  deltaUp={metrics.suspendedCount === 0}
                  icon={Activity}
                  tone="amber"
                  sparkline={sparkData.activeSeries}
                  sparkVariant="bars"
                  sparkColor={CHART_COLORS.incomeDark}
                  sparkEmptyLabel="সক্রিয় প্রবাহ ০"
                  sub={`মেয়াদ শেষ: ${toBanglaDigits(metrics.expiredCount)} · স্থগিত: ${toBanglaDigits(metrics.suspendedCount)}`}
                  onClick={() => setTab('clubs')}
                />
                <AdminKpiCard
                  label="মোট ব্যবহারকারী"
                  value={toBanglaDigits(metrics.totalUsers)}
                  delta={`+${toBanglaDigits(metrics.newUsersInRange)}`}
                  deltaUp
                  icon={Users}
                  tone="sky"
                  sparkline={sparkData.userSeries}
                  sparkVariant="line"
                  sparkColor={CHART_COLORS.users}
                  sub={`মোট সদস্য এন্ট্রি: ${toBanglaDigits(metrics.totalMembers)} জন`}
                  onClick={() => setTab('users')}
                />
                <AdminKpiCard
                  label="সাবস্ক্রিপশন আয়"
                  value={formatCompactMoneyBn(metrics.totalIncome)}
                  delta={formatCompactMoneyBn(metrics.rangeIncome)}
                  deltaUp={metrics.rangeIncome >= 0}
                  icon={Wallet}
                  tone="violet"
                  sparkline={sparkData.revSeries}
                  sparkVariant="bars"
                  sparkColor={CHART_COLORS.incomeLight}
                  sparkEmptyLabel="এই সময়ে আয় ৳০"
                  sub={`অপেক্ষমাণ পেমেন্ট: ${toBanglaDigits(metrics.pendingPayments)} টি`}
                  onClick={() => setTab('payments')}
                />
              </section>
            )}

            {/* Growth & Revenue Trend Charts */}
            <SuperAdminCharts
              clubs={enrichedClubs}
              users={users}
              payments={payments}
              dateRange={dashboardRange}
              loading={isDashboardLoading}
            />

            {/* Status Donut + আজকের কাজ Action Queue */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <AdminCard className="space-y-4 p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Activity className="h-4 w-4" />
                  </span>
                  <span>ক্লাব স্ট্যাটাস বিতরণ</span>
                </h2>
                {loading.clubs ? (
                  <div className="mt-4 flex animate-pulse items-center gap-5">
                    <div className="h-40 w-40 shrink-0 rounded-full border-[18px] border-emerald-100/80 dark:border-emerald-500/15" />
                    <div className="flex-1 space-y-2.5">
                      {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-4 w-full rounded bg-slate-200/80 dark:bg-white/10" />
                      ))}
                    </div>
                  </div>
                ) : (
                  <DonutChart
                    segments={statusDonutSegments}
                    centerLabel="মোট ক্লাব"
                    valueFormat="count"
                    emptyMessage="এখনো কোনো ক্লাব নিবন্ধিত হয়নি"
                  />
                )}
              </AdminCard>

              {/* আজকের কাজ Action Queue */}
              <AdminCard className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                      <Clock className="h-4 w-4" />
                    </span>
                    <span>আজকের কাজ</span>
                  </h2>
                  <span className="rounded-full bg-[#F3F7F5] px-2.5 py-0.5 text-[11px] font-bold text-[#47635A] tabular-nums dark:bg-white/[0.06] dark:text-slate-300">
                    মোট {toBanglaDigits(actionableNotifs.reduce((s, n) => s + (n.count ?? 1), 0))} টি
                  </span>
                </div>
                <div className="divide-y divide-[#10231C]/8 dark:divide-white/8">
                  {[
                    {
                      label: 'অপেক্ষমাণ পেমেন্ট যাচাই',
                      hint: 'বিকাশ ও নগদ স্ক্রিনশট অনুমোদন করুন',
                      count: metrics.pendingPayments,
                      tone: 'text-amber-700 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300',
                      go: () => setTab('payments'),
                    },
                    {
                      label: 'আগামী ৭ দিনে মেয়াদ শেষ',
                      hint: 'রিমাইন্ডার পাঠান বা মেয়াদ বাড়ান',
                      count: metrics.expiringIn7.length,
                      tone: 'text-amber-700 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300',
                      go: () => setTab('churn'),
                    },
                    {
                      label: 'খোলা সাপোর্ট টিকিট',
                      hint: 'ক্লাব অ্যাডমিনদের প্রশ্নের উত্তর দিন',
                      count: openTicketsCount,
                      tone: 'text-[#065F46] bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300',
                      go: () => setTab('support'),
                    },
                    {
                      label: 'মডারেশন অভিযোগ কিউ',
                      hint: 'রিপোর্ট হওয়া কনটেন্ট পর্যালোচনা করুন',
                      count: pendingReportsCount,
                      tone: 'text-rose-700 bg-rose-50 dark:bg-rose-500/15 dark:text-rose-300',
                      go: () => setTab('moderation'),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.go}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-[#F6FAF8] first:pt-2 last:pb-2 dark:hover:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#10231C] dark:text-white">{item.label}</p>
                        <p className="text-xs text-[#47635A] dark:text-slate-400">{item.hint}</p>
                      </div>
                      <span
                        className={`inline-flex min-w-[36px] shrink-0 items-center justify-center rounded-lg px-2 py-1 text-xs font-bold tabular-nums ${
                          item.count > 0
                            ? item.tone
                            : 'bg-[#F3F7F5] text-[#47635A] dark:bg-white/[0.06] dark:text-slate-400'
                        }`}
                      >
                        {toBanglaDigits(item.count)}
                      </span>
                    </button>
                  ))}
                </div>
              </AdminCard>
            </div>

            {/* Recent Clubs + Recent Activity Timeline */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <AdminCard className="p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#072B22] dark:text-white">সাম্প্রতিক ক্লাব</h2>
                  <button
                    type="button"
                    onClick={() => setTab('clubs')}
                    className="text-xs font-bold text-[#059669] hover:underline dark:text-emerald-400"
                  >
                    সব দেখুন
                  </button>
                </div>
                <div className="mt-3 divide-y divide-[#10231C]/8 dark:divide-white/8">
                  {loading.clubs ? (
                    <SkeletonCards count={3} />
                  ) : metrics.recentClubs.length === 0 ? (
                    <div className="pt-2">
                      <AdminEmptyState
                        icon={Building2}
                        title="এখনো কোনো ক্লাব নিবন্ধিত হয়নি"
                        description="নতুন ক্লাব তৈরি হলে এখানে তালিকা দেখাবে।"
                      />
                    </div>
                  ) : (
                    metrics.recentClubs.map((c) => {
                      const st = getEffectiveClubStatus(c);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedClub(c);
                            setTab('clubs');
                          }}
                          className="flex w-full items-center justify-between gap-2.5 rounded-xl px-1.5 py-2.5 text-left text-xs transition hover:bg-[#F6FAF8] dark:hover:bg-white/[0.04]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {c.logoDataUrl ? (
                              <img
                                src={c.logoDataUrl}
                                alt={c.nameBn}
                                className="h-8 w-8 shrink-0 rounded-lg border border-[#10231C]/10 object-cover"
                              />
                            ) : (
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                                {(c.nameBn || 'ক').slice(0, 1)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-bold text-[#10231C] dark:text-white">{c.nameBn}</p>
                              <p className="truncate text-[#47635A] dark:text-slate-400">
                                {c.district} · {getPlanNameBn(c.planName || c.planId)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              st === 'active' || st === 'lifetime_free'
                                ? 'bg-emerald-50 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300'
                                : st === 'trial'
                                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                                  : 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300'
                            }`}
                          >
                            {SUBSCRIPTION_STATUS_LABELS[st] || st}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </AdminCard>

              {/* Recent Activity Timeline */}
              <AdminCard className="p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#072B22] dark:text-white">সাম্প্রতিক কার্যক্রম</h2>
                  <button
                    type="button"
                    onClick={() => setTab('security')}
                    className="text-xs font-bold text-[#059669] hover:underline dark:text-emerald-400"
                  >
                    অডিট লগ
                  </button>
                </div>
                <div className="mt-3 space-y-3">
                  {loading.auditLogs ? (
                    <SkeletonCards count={3} />
                  ) : auditLogs.length === 0 ? (
                    <AdminEmptyState
                      icon={FileText}
                      title="এখনো কোনো কার্যক্রম লগ হয়নি"
                      description="অ্যাডমিন প্যানেলের প্রতিটি পদক্ষেপ এখানে সংরক্ষিত হবে।"
                    />
                  ) : (
                    auditLogs.slice(0, 5).map((log) => (
                      <div key={log.id} className="flex items-start gap-2.5 text-xs">
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#059669] dark:bg-emerald-400" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-[#10231C] dark:text-white">
                            {log.action}
                            {log.targetName ? ` · ${log.targetName}` : ''}
                          </p>
                          <p className="truncate text-[11px] text-[#47635A] dark:text-slate-400">
                            {log.adminName} · {formatBnDateTime(log.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </AdminCard>
            </div>
          </div>
        )}

        {/* 2. CLUBS TAB (Rebuilt All Clubs + Full Detail View + Recycle Bin) */}
        {tab === 'clubs' && (
          <AdminAllClubsSection
            clubs={enrichedClubs}
            memberships={memberships}
            payments={payments}
            plans={plans}
            adminUid={firebaseUser?.uid || ''}
            adminName={profile?.name || firebaseUser?.displayName || 'সুপার অ্যাডমিন'}
            initialDistrictFilter={clubDistrictFilter}
            onClearInitialDistrict={() => setClubDistrictFilter('')}
            selectedClub={
              selectedClub
                ? enrichedClubs.find((c) => c.id === selectedClub.id) || selectedClub
                : null
            }
            onSelectClub={setSelectedClub}
            onImpersonate={(club) => {
              setPreviewRole(ClubRole.PRESIDENT);
              setImpersonatingClub(club);
              window.scrollTo({ top: 0, behavior: 'smooth' });
              void writeAudit(
                'ভিউ-অ্যাজ প্রিভিউ চালু',
                'club',
                club.id,
                club.nameBn,
                'রিড-অনলি প্রিভিউ',
              );
              notify('success', `${club.nameBn}-এর রিড-অনলি প্রিভিউ চালু হয়েছে।`);
            }}
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'club', targetId, targetName, reason)
            }
            onRefresh={() => void fetchCollections(['clubs', 'memberships', 'payments'])}
            onToast={notify}
          />
        )}

        {/* 3. USERS & PLATFORM TEAM TAB */}
        {tab === 'users' && (
          <AdminUsersTeamSection
            currentUid={firebaseUser?.uid || ''}
            currentEmail={firebaseUser?.email || ''}
            callerRole={adminRole}
            adminEmails={adminEmails}
            users={users}
            clubs={enrichedClubs}
            memberships={memberships}
            payments={payments}
            auditLogs={auditLogs}
            loadingAdmins={loading.admins}
            loadingUsers={loading.users}
            readOnlyViewAs={Boolean(viewAsUser)}
            onWriteAudit={writeAudit}
            onSendSelfVerification={async () => {
              await sendVerificationEmail();
            }}
            onViewAsUser={(targetUser) => {
              setViewAsUser(targetUser);
              void writeAudit(
                'ব্যবহারকারী হিসেবে দেখা',
                'user',
                targetUser.uid,
                targetUser.name || maskEmail(targetUser.email),
                'রিড-অনলি প্রিভিউ শুরু',
              );
              notify('success', `আপনি এখন ${targetUser.name || maskEmail(targetUser.email)} হিসেবে রিড-অনলি দেখছেন।`);
            }}
            onToast={notify}
          />
        )}

        {/* 4. PLANS TAB */}
        {tab === 'plans' && (
          <AdminPlansFeaturesSection
            plans={plans}
            plansReady={plansReady}
            clubs={enrichedClubs}
            clubsLoading={loading.clubs}
            payments={payments}
            sellModeEnabled={Boolean(platformSettings.sellModeEnabled)}
            actorUid={firebaseUser?.uid || ''}
            actorName={profile?.name || firebaseUser?.displayName || firebaseUser?.email || 'সুপার অ্যাডমিন'}
            onOpenSettings={() => openSettingsSection('switches')}
            onRefetchPlans={refetchPlans}
            onLogAudit={(action, targetType, targetId, targetName, reason) =>
              writeAudit(action, targetType, targetId, targetName, reason)
            }
            onToast={notify}
          />
        )}

        {/* 5. PAYMENTS TAB */}
        {tab === 'payments' && (
          <AdminPaymentsSection
            payments={payments}
            paymentsLoading={loading.payments}
            clubs={enrichedClubs}
            plans={plans}
            paymentMethods={platformSettings.paymentMethods}
            sellModeEnabled={Boolean(platformSettings.sellModeEnabled)}
            adminUid={firebaseUser?.uid || ''}
            adminEmail={firebaseUser?.email || ''}
            onOpenSettings={() => openSettingsSection('payments')}
            onLogAudit={(action, targetType, targetId, targetName, reason) =>
              writeAudit(action, targetType, targetId, targetName, reason)
            }
            onRefresh={() => void fetchCollections(['payments', 'clubs'])}
            onToast={notify}
          />
        )}

        {/* 6. BROADCAST TAB */}
        {tab === 'broadcast' && (
          <AdminBroadcastSection
            appName={platformSettings.appName}
            logoUrl={platformLogoUrl}
            clubs={enrichedClubs}
            plans={plans}
            broadcasts={broadcasts}
            loadingBroadcasts={loading.broadcasts}
            loadingClubs={loading.clubs}
            sellModeEnabled={Boolean(platformSettings.sellModeEnabled)}
            adminUid={firebaseUser?.uid || ''}
            adminName={profile?.name || firebaseUser?.displayName || 'সুপার অ্যাডমিন'}
            onRefreshBroadcasts={() => fetchCollections(['broadcasts'], true)}
            onLogAudit={writeAudit}
            onToast={notify}
          />
        )}

        {/* 7. LANDING & SEO TAB */}
        {tab === 'settings' && (
          <AdminLandingSeoSection
            platformSettings={platformSettings}
            platformLogoUrl={platformLogoUrl}
            platformHeroBannerUrl={platformHeroBannerUrl}
            platformOgImageUrl={platformOgImageUrl}
            adminUid={firebaseUser?.uid || ''}
            adminName={profile?.name || firebaseUser?.displayName || 'সুপার অ্যাডমিন'}
            onOpenPlatformSettings={() => setTab('platform-settings')}
            onWriteAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'settings', targetId, targetName, reason)
            }
            onInvalidateSeo={invalidateServerSeo}
            onToast={notify}
          />
        )}

        {/* DEDICATED PLATFORM SETTINGS TAB */}
        {tab === 'platform-settings' && (
          <AdminSettingsTab
            platformSettings={platformSettings}
            platformLogoUrl={platformLogoUrl}
            platformFaviconUrl={platformFaviconUrl}
            clubs={enrichedClubs}
            usersCount={users.length}
            adminUid={firebaseUser?.uid || ''}
            focusSection={settingsFocus}
            onUploadLogo={handleLogoUpload}
            onWriteAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'settings', targetId, targetName, reason)
            }
            onInvalidateSeo={async () => {
              await invalidateServerSeo();
            }}
            onToast={notify}
          />
        )}

        {/* Rebuilt Admin Tabs (Prompt 108) */}
        {tab === 'insights' && (
          <SuperAdminInsightsSection
            clubs={enrichedClubs}
            users={users}
            payments={payments}
            plans={plans}
            onSelectDistrict={(district) => {
              setClubDistrictFilter(district);
              setSelectedClub(null);
              setTab('clubs');
            }}
            onOpenClub={(club) => {
              setSelectedClub(club);
              setTab('clubs');
            }}
            onOpenHealth={isTabAllowed('health') ? () => setTab('health') : undefined}
          />
        )}

        {(tab === 'churn' || tab === 'operations') && (
          <ChurnQueueSection
            clubs={enrichedClubs}
            payments={payments}
            plans={plans}
            adminUid={firebaseUser?.uid || ''}
            adminName={profile?.name || firebaseUser?.displayName || 'সুপার অ্যাডমিন'}
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'club', targetId, targetName, reason)
            }
            onRefresh={() => void fetchCollections(['clubs'])}
            onToast={notify}
            onImpersonate={(club) => {
              setPreviewRole(ClubRole.PRESIDENT);
              setImpersonatingClub(club);
              window.scrollTo({ top: 0, behavior: 'smooth' });
              void writeAudit(
                'ভিউ-অ্যাজ প্রিভিউ চালু',
                'club',
                club.id,
                club.nameBn,
                'রিড-অনলি প্রিভিউ',
              );
              notify('success', `${club.nameBn}-এর রিড-অনলি প্রিভিউ চালু হয়েছে (অডিট লগে সংরক্ষিত)।`);
            }}
          />
        )}

        {tab === 'support' && (
          <AdminSupportInboxSection
            currentUid={firebaseUser?.uid || ''}
            currentEmail={firebaseUser?.email || ''}
            currentName={profile?.name || firebaseUser?.displayName || 'অ্যাডমিন'}
            adminEmails={adminEmails}
            supportContacts={{
              email: platformSettings.supportEmail,
              whatsapp: platformSettings.supportWhatsapp,
              mobile: platformSettings.supportMobile,
            }}
            initialTicketId={selectedTicketId}
            readOnlyViewAs={Boolean(viewAsUser)}
            onClearInitialTicket={() => setSelectedTicketId(null)}
            onOpenSettings={isTabAllowed('platform-settings') ? () => openSettingsSection('support') : undefined}
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'club', targetId, targetName, reason)
            }
            onToast={notify}
          />
        )}

        {tab === 'moderation' && (
          <ModerationAndSupportSection
            mode="moderation"
            clubs={enrichedClubs}
            adminUid={firebaseUser?.uid || ''}
            adminName={profile?.name || firebaseUser?.displayName || 'সুপার অ্যাডমিন'}
            onRefreshClubs={() => void fetchCollections(['clubs'])}
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'club', targetId, targetName, reason)
            }
            onToast={notify}
          />
        )}

        {tab === 'coupons' && (
          <CouponManagerSection
            plans={plans}
            payments={payments}
            clubs={enrichedClubs}
            sellModeEnabled={Boolean(platformSettings.sellModeEnabled)}
            adminUid={firebaseUser?.uid || ''}
            onOpenSettings={() => openSettingsSection('switches')}
            onLogAudit={writeAudit}
            onToast={notify}
          />
        )}

        {tab === 'cms' && (
          <TestimonialFaqCmsSection
            adminUid={firebaseUser?.uid || ''}
            clubs={enrichedClubs}
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'settings', targetId, targetName, reason)
            }
            onToast={notify}
          />
        )}

        {tab === 'health' && (
          <SystemHealthSection
            adminRole={adminRole}
            adminUid={firebaseUser?.uid || ''}
            adminEmail={firebaseUser?.email || ''}
            platformSettings={platformSettings}
            clubsCount={clubs.length}
            usersCount={users.length}
            paymentsCount={payments.length}
            broadcastsCount={broadcasts.length}
            auditLogsCount={auditLogs.length}
            securityOverview={securityOverview}
            healthAlerts={healthAlerts}
            onRefreshSecurityOverview={refreshSecurityAndHealth}
            onOpenSettings={() => openSettingsSection('switches')}
            onOpenSecurity={() => setTab('security')}
            onWriteAudit={writeAudit}
            onRefreshData={handleManualRefreshAll}
            onToast={notify}
          />
        )}

        {/* 8. SUPER ADMIN AUDIT LOG & SECURITY TAB */}
        {tab === 'security' && (
          <AdminAuditSecuritySection
            adminRole={adminRole}
            firebaseUser={firebaseUser}
            auditLogs={auditLogs}
            loadingAuditLogs={loading.auditLogs}
            adminEmails={adminEmails}
            sessions={sessions}
            currentSessionId={currentSessionId}
            loadingSessions={loading.sessions}
            loginHistoryLogs={loginHistoryLogs}
            securityOverview={securityOverview}
            onRefreshSecurityOverview={refreshSecurityAndHealth}
            onRevokeSession={handleRevokeSession}
            onRefreshSessions={() => void fetchCollections(['sessions', 'auditLogs'], true)}
            onSendVerifyEmail={handleSendBannerVerification}
            onCheckVerifyEmail={handleCheckBannerVerification}
            verifyBusy={verifyBusy}
            verifyCheckBusy={verifyCheckBusy}
            onWriteAudit={writeAudit}
            onToast={notify}
          />
        )}
        </AdminTabErrorBoundary>
      </main>

      <XadikFooter tone="dark" className="mt-auto px-4 pb-6 pt-4 lg:px-6" />

      {/* Legacy Club 360, Plan Editor, Broadcast Preview, and Manual Activation modals are now encapsulated in their section modules */}

      {/* Bulk Suspend Confirmation Modal */}
      <AdminConfirmModal
        open={bulkSuspendOpen}
        title="নির্বাচিত ক্লাব স্থগিত করবেন?"
        message={`${toBanglaDigits(
          enrichedClubs.filter((c) => selectedClubIds.includes(c.id) && !c.isOwnerClub && !c.suspended).length,
        )}টি ক্লাব সাময়িকভাবে স্থগিত হবে। নিশ্চিত করতে নিচে “স্থগিত” লিখুন।`}
        confirmText="স্থগিত করুন"
        tone="danger"
        busy={bulkSuspendBusy}
        requireTypedText="স্থগিত"
        onConfirm={() => void handleBulkSuspendSelectedClubs()}
        onCancel={() => setBulkSuspendOpen(false)}
      />

      {/* Ctrl+K Command Palette */}
      <SuperAdminCommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        navItems={navItems}
        clubs={enrichedClubs}
        users={users}
        onSelectTab={(tabId) => setTab(tabId as AdminTab)}
        onSelectClub={(club) => {
          setSelectedClub(club);
          setTab('clubs');
        }}
      />

      {/* Compact 5-item Mobile Bottom Nav */}
      <nav
        aria-label="সুপার অ্যাডমিন নেভিগেশন"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-white/10 bg-[#06111D]/96 px-1 py-1.5 text-white backdrop-blur-md lg:hidden"
      >
        {(
          [
            { id: 'dashboard' as AdminTab, label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
            { id: 'clubs' as AdminTab, label: 'ক্লাব', icon: Building2 },
            { id: 'payments' as AdminTab, label: 'টাকা', icon: CreditCard },
            { id: 'broadcast' as AdminTab, label: 'কন্টেন্ট', icon: Megaphone },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[46px] flex-col items-center justify-center rounded-xl text-[10px] font-semibold transition-colors ${
                active
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/25'
                  : 'text-slate-300/80'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="mt-0.5">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex min-h-[46px] flex-col items-center justify-center rounded-xl text-[10px] font-semibold text-slate-300/80"
        >
          <Menu className="h-4.5 w-4.5" />
          <span className="mt-0.5">মেনু</span>
        </button>
      </nav>
    </div>
  );
}
