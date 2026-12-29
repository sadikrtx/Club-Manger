import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Ban,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  HeartPulse,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  MailCheck,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Wallet,
  Sparkles,
  Tag,
  Unlock,
  Upload,
  UserPlus,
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
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { BanglaTimeInput } from '../components/BanglaTimeInput';
import { BrandMark } from '../components/BrandMark';
import { XadikFooter } from '../components/XadikFooter';
import { CHART_COLORS, DonutChart } from '../components/Charts';
import { LoginSecuritySection } from '../components/LoginSecuritySection';
import { SkeletonCards, SkeletonGrid } from '../components/SkeletonCards';
import {
  DASHBOARD_RANGE_OPTIONS,
  type DashboardDateRange,
  SuperAdminCharts,
  getRangeStartMs,
} from '../components/SuperAdminCharts';
import { SuperAdminSessionsSection } from '../components/SuperAdminSessionsSection';
import { ChurnQueueSection } from '../components/superadmin/ChurnQueueSection';
import { CouponManagerSection } from '../components/superadmin/CouponManagerSection';
import { LandingLivePreviewPane } from '../components/superadmin/LandingLivePreviewPane';
import { ModerationAndSupportSection } from '../components/superadmin/ModerationAndSupportSection';
import defaultHeroBanner from '../assets/images/landing_hero_banner_1798298561847.webp';
import { PaymentVerifyQueueSection } from '../components/superadmin/PaymentVerifyQueueSection';
import { PlanFeatureFlagsMatrix } from '../components/superadmin/PlanFeatureFlagsMatrix';
import { SuperAdminClubRolePreview } from '../components/superadmin/SuperAdminClubRolePreview';
import { SuperAdminCommandPalette } from '../components/superadmin/SuperAdminCommandPalette';
import { SuperAdminInsightsSection } from '../components/superadmin/SuperAdminInsightsSection';
import { SystemHealthSection } from '../components/superadmin/SystemHealthSection';
import { TestimonialFaqCmsSection } from '../components/superadmin/TestimonialFaqCmsSection';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminCard,
  AdminEmptyState,
  AdminKpiCard,
  AdminPortalSkeleton,
  AdminRefusalScreen,
  AdminStickySaveBar,
} from '../components/superadmin/AdminUI';
import { useAuth } from '../context/AuthContext';
import { buildWhatsAppShareUrl, copyTextSafe } from '../lib/share';
import { usePlatform } from '../context/PlatformContext';
import { useSettings } from '../context/SettingsContext';
import { formatTimeBnEn } from '../lib/datetime';
import { normalizeEmail } from '../lib/errors';
import { downloadCsv } from '../lib/export';
import { db } from '../lib/firebase';
import {
  BANGLA_MONTHS,
  formatCompactMoneyBn,
  formatMemberLimitBn,
  formatPhoneBn,
  getPlanNameBn,
  toBanglaDigits,
  toEnglishDigits,
} from '../lib/format';
import {
  compressImageToDataUrl,
  compressOgImageToDataUrl,
  generateFaviconFromLogo,
} from '../lib/image';
import { ROLE_META, isClubRole } from '../lib/roles';
import { BD_DIVISIONS_DISTRICTS } from '../types/features2';
import {
  type BroadcastSegment,
  CLUB_TYPE_LABELS,
  type ClubMembership,
  type ClubRecord,
  DEFAULT_PLATFORM_SETTINGS,
  OWNER_CLUB_ID,
  type PlatformBroadcast,
  type PlatformSettings,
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
import { ClubRole, type UserProfile } from '../types/club';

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
  | 'cms'
  | 'health'
  | 'security'
  | 'operations';

type AuditFilterType = 'all' | SuperAdminAuditLog['targetType'];

const PAYMENT_STATUS_BN: Record<string, string> = {
  confirmed: 'নিশ্চিত',
  pending: 'অপেক্ষমাণ',
  cancelled: 'বাতিল',
  failed: 'ব্যর্থ',
  refunded: 'ফেরত',
};

const PROVIDER_BN: Record<string, string> = {
  manual: 'ম্যানুয়াল',
  payverify: 'পে-ভেরিফাই',
};

const SEGMENT_BN: Record<BroadcastSegment, string> = {
  all: 'সব ক্লাব',
  trial: 'শুধু ট্রায়াল ক্লাব',
  expiring: 'মেয়াদ শেষ হচ্ছে',
  plan: 'নির্দিষ্ট প্ল্যান',
};

const AUDIT_CATEGORY_BN: Record<AuditFilterType, string> = {
  all: 'সব অ্যাকশন',
  admin: 'লগইন ও টিম',
  club: 'ক্লাব',
  user: 'ব্যবহারকারী',
  plan: 'প্ল্যান',
  payment: 'পেমেন্ট',
  broadcast: 'ব্রডকাস্ট',
  settings: 'সেটিংস',
  security: 'সেশন ও নিরাপত্তা',
};

const CLUBS_PER_PAGE = 10;
const DEVICE_KEY_STORAGE = 'bgsc_sa_device_id';

function formatBnDate(ts?: Timestamp | null): string {
  if (!ts?.toDate) return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`;
}

function formatBnDateTime(ts?: Timestamp | null): string {
  if (!ts?.toDate) return '—';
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

function extractDomainLabel(rawUrl: string): string {
  const clean = rawUrl.trim();
  if (!clean) return 'clubmanager-bd.web.app';
  try {
    return new URL(clean).hostname || 'clubmanager-bd.web.app';
  } catch {
    return 'clubmanager-bd.web.app';
  }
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
  const { firebaseUser, sendVerificationEmail, reloadAuthUser, logout } = useAuth();
  const {
    platformSettings,
    platformLogoUrl,
    platformHeroBannerUrl,
    platformOgImageUrl,
    platformFaviconUrl,
    plans,
    plansReady,
    refetchPlans,
    isSuperAdmin,
    superAdminBootstrap,
    superAdminReady,
    ensureDefaultPlansSeeded,
    ensureOwnerClubMigrated,
  } = usePlatform();
  const { theme, toggleTheme } = useSettings();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const navScrollRef = useRef<HTMLDivElement | null>(null);
  const [navFade, setNavFade] = useState<{ top: boolean; bottom: boolean }>({ top: false, bottom: false });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedClubIds, setSelectedClubIds] = useState<string[]>([]);
  const [settingsSubTab, setSettingsSubTab] = useState<'all' | 'landing' | 'seo' | 'app' | 'preview'>('all');
  const [openTicketsCount, setOpenTicketsCount] = useState(0);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [dashboardRange, setDashboardRange] = useState<DashboardDateRange>('30d');
  const [impersonatingClub, setImpersonatingClub] = useState<ClubRecord | null>(null);
  const [previewRole, setPreviewRole] = useState<ClubRole>(ClubRole.PRESIDENT);

  // Verification banner state
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyCheckBusy, setVerifyCheckBusy] = useState(false);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('cm_sa_verify_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  // Real platform collections + loading/error tracking (never fake zeros!)
  const [clubs, setClubs] = useState<ClubRecord[]>([]);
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

  // Filters, pagination & search
  const [clubSearch, setClubSearch] = useState('');
  const [clubFilter, setClubFilter] = useState<'all' | 'active' | 'trial' | 'expired' | 'suspended'>('all');
  const [clubPage, setClubPage] = useState(1);

  const [userSearch, setUserSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<AuditFilterType>('all');

  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | SubscriptionPayment['status']>('all');
  const [paymentProviderFilter, setPaymentProviderFilter] = useState<'all' | 'manual' | 'payverify'>('all');

  // User disable modal
  const [disableTarget, setDisableTarget] = useState<UserProfile | null>(null);
  const [disableReason, setDisableReason] = useState('');

  // Add Super Admin staff form
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');

  // Club 360 View modal (summary ONLY — no fund balances, no chat, no private member data!)
  const [selectedClub, setSelectedClub] = useState<ClubRecord | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [clubPrivateNote, setClubPrivateNote] = useState('');
  const [extendDays, setExtendDays] = useState('30');
  const [newClubPlanId, setNewClubPlanId] = useState('');
  const [newClubDistrict, setNewClubDistrict] = useState('');

  // Plan editor
  const [editingPlan, setEditingPlan] = useState<Partial<SubscriptionPlan> | null>(null);
  const [planModalMode, setPlanModalMode] = useState<'create' | 'edit'>('edit');

  // Manual payment activation modal
  const [manualPayOpen, setManualPayOpen] = useState(false);
  const [manualClubId, setManualClubId] = useState('');
  const [manualPlanId, setManualPlanId] = useState('standard');
  const [manualCycle, setManualCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [manualReason, setManualReason] = useState('');

  // Broadcast form + preview modal
  const [bcTitle, setBcTitle] = useState('');
  const [bcMessage, setBcMessage] = useState('');
  const [bcSegment, setBcSegment] = useState<BroadcastSegment>('all');
  const [bcPlanId, setBcPlanId] = useState('standard');
  const [bcPreviewOpen, setBcPreviewOpen] = useState(false);
  const [bcSubmitting, setBcSubmitting] = useState(false);
  const [bcSchedDate, setBcSchedDate] = useState('');
  const [bcSchedTime, setBcSchedTime] = useState('');

  // App Settings draft + per-section save + landing auto re-lock
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [landingUnlock, setLandingUnlock] = useState(false);
  const [savingSection, setSavingSection] = useState<'landing' | 'seo' | 'app' | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const ogInputRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4500);
  }, []);

  useEffect(() => {
    setSettingsDraft(platformSettings);
  }, [platformSettings]);

  // Auto re-lock Landing ON/OFF switch whenever leaving settings tab
  useEffect(() => {
    if (tab !== 'settings') {
      setLandingUnlock(false);
    }
    setNotifOpen(false);
  }, [tab]);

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

  // Compact live counts for support tickets & moderation reports (notification badges)
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser) return;
    const unsubT = onSnapshot(
      query(collection(db, 'supportTickets'), limit(100)),
      (snap) => {
        const count = snap.docs.filter((d) => {
          const st = (d.data() as { status?: string }).status;
          return st === 'open' || st === 'in_progress';
        }).length;
        setOpenTicketsCount(count);
      },
      () => setOpenTicketsCount(0),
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

  // Reset clubs page & bulk selection when filters change
  useEffect(() => {
    setClubPage(1);
    setSelectedClubIds([]);
  }, [clubSearch, clubFilter]);

  // Non-admins receive a calm refusal screen below without redirecting or leaking portal UI.

  const writeAudit = useCallback(
    async (
      action: string,
      targetType: SuperAdminAuditLog['targetType'],
      targetId: string,
      targetName: string,
      reason: string,
    ) => {
      if (!firebaseUser) return;
      const ref = doc(collection(db, 'superAdminAuditLogs'));
      await setDoc(ref, {
        id: ref.id,
        adminUid: firebaseUser.uid,
        adminName: (firebaseUser.displayName || 'Super Admin').slice(0, 100),
        adminEmail: (firebaseUser.email || '').slice(0, 128),
        action: action.slice(0, 120),
        targetType,
        targetId: targetId.slice(0, 128),
        targetName: targetName.slice(0, 160),
        reason: reason.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });
    },
    [firebaseUser],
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
        tasks.push(
          getDocs(query(collection(db, 'superAdminAuditLogs'), limit(200)))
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
    [firebaseUser, isSuperAdmin],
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

      const uAudit = onSnapshot(
        query(collection(db, 'superAdminAuditLogs'), limit(200)),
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
      );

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

      unsubs = [uClubs, uUsers, uMem, uPay, uBc, uAudit, uAdmins, uSessions];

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
  }, [isSuperAdmin, firebaseUser, fetchCollections, refetchPlans]);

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
    } else if (tab === 'security') {
      void fetchCollections(['sessions', 'auditLogs']);
    }
  }, [tab, isSuperAdmin, firebaseUser, fetchCollections, refetchPlans]);

  // Record active Super Admin session + log login event cleanly (deduped per signInTime)
  useEffect(() => {
    if (!isSuperAdmin || !firebaseUser) return;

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
              adminName: (firebaseUser.displayName || 'Super Admin').slice(0, 100),
              deviceLabel: device.label,
              userAgent: device.userAgent,
              authMethod,
              status: 'active',
              loginAt: serverTimestamp(),
              lastSeenAt: serverTimestamp(),
            });
          } else {
            await updateDoc(sessionRef, {
              deviceLabel: device.label,
              userAgent: device.userAgent,
              authMethod,
              adminName: (firebaseUser.displayName || 'Super Admin').slice(0, 100),
              adminEmail: normalizeEmail(firebaseUser.email || '') || 'admin@clubmanager.local',
              lastSeenAt: serverTimestamp(),
            });
          }
        } else {
          await setDoc(sessionRef, {
            id: `${firebaseUser.uid}_${activeDevKey}`,
            adminUid: firebaseUser.uid,
            adminEmail: normalizeEmail(firebaseUser.email || '') || 'admin@clubmanager.local',
            adminName: (firebaseUser.displayName || 'Super Admin').slice(0, 100),
            deviceLabel: device.label,
            userAgent: device.userAgent,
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
          );
        }
      } catch {
        // non-blocking
      }
    })();
  }, [isSuperAdmin, firebaseUser, deviceKey, writeAudit, logout]);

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

    for (const c of clubs) {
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
    const recentClubs = clubs.slice(0, 5);
    const recentUsers = [...users]
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      .slice(0, 5);

    return {
      totalClubs: clubs.length,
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
      recentClubs,
      recentUsers,
    };
  }, [clubs, users, payments, dashboardRange]);

  const planSubscribers = useMemo(() => {
    const map: Record<string, { total: number; active: number; trial: number }> = {};
    for (const c of clubs) {
      const pid = c.planId || 'standard';
      if (!map[pid]) map[pid] = { total: 0, active: 0, trial: 0 };
      map[pid].total += 1;
      const st = getEffectiveClubStatus(c);
      if (st === 'active' || st === 'lifetime_free') map[pid].active += 1;
      else if (st === 'trial') map[pid].trial += 1;
    }
    return map;
  }, [clubs]);

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return clubs.filter((c) => {
      const st = getEffectiveClubStatus(c);
      if (clubFilter === 'active' && st !== 'active' && st !== 'lifetime_free') return false;
      if (clubFilter === 'trial' && st !== 'trial') return false;
      if (clubFilter === 'expired' && st !== 'expired') return false;
      if (clubFilter === 'suspended' && st !== 'suspended') return false;
      if (!q) return true;
      return (
        c.nameBn.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.presidentName.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
      );
    });
  }, [clubs, clubFilter, clubSearch]);

  const totalClubPages = Math.max(1, Math.ceil(filteredClubs.length / CLUBS_PER_PAGE));
  const safeClubPage = Math.min(clubPage, totalClubPages);
  const paginatedClubs = useMemo(() => {
    const start = (safeClubPage - 1) * CLUBS_PER_PAGE;
    return filteredClubs.slice(start, start + CLUBS_PER_PAGE);
  }, [filteredClubs, safeClubPage]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditFilter !== 'all' && log.targetType !== auditFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.targetName.toLowerCase().includes(q) ||
        log.adminEmail.toLowerCase().includes(q) ||
        log.adminName.toLowerCase().includes(q) ||
        (log.reason || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditFilter]);

  const loginHistoryLogs = useMemo(
    () =>
      auditLogs.filter(
        (log) =>
          log.action === 'সুপার অ্যাডমিন লগইন' ||
          log.action === 'প্রথম সুপার অ্যাডমিন সেটআপ',
      ),
    [auditLogs],
  );

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (paymentStatusFilter !== 'all' && p.status !== paymentStatusFilter) return false;
      if (paymentProviderFilter !== 'all' && p.provider !== paymentProviderFilter) return false;
      if (!q) return true;
      return (
        p.clubNameBn.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q) ||
        (p.manualReason || '').toLowerCase().includes(q) ||
        (p.activatedBy || '').toLowerCase().includes(q)
      );
    });
  }, [payments, paymentSearch, paymentStatusFilter, paymentProviderFilter]);

  const filteredConfirmedIncome = useMemo(
    () =>
      filteredPayments
        .filter((p) => p.status === 'confirmed')
        .reduce((sum, p) => sum + Number(p.amount || 0), 0),
    [filteredPayments],
  );

  // Dynamic Broadcast Recipient List
  const matchingBroadcastClubs = useMemo(() => {
    return clubs.filter((c) => {
      const st = getEffectiveClubStatus(c);
      if (bcSegment === 'all') return true;
      if (bcSegment === 'trial') return st === 'trial';
      if (bcSegment === 'expiring') {
        const d = getDaysRemaining(c);
        return st === 'expired' || (d !== null && d <= 7);
      }
      if (bcSegment === 'plan') return c.planId === bcPlanId;
      return false;
    });
  }, [clubs, bcSegment, bcPlanId]);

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
    const earliestClub = clubs.reduce((min, c) => {
      const ms = c.createdAt?.toMillis?.() ?? 0;
      return ms > 0 && ms < min ? ms : min;
    }, now - 30 * 24 * 60 * 60 * 1000);
    const rangeStart = dashboardRange === 'all' ? earliestClub : getRangeStartMs(dashboardRange);
    const span = Math.max(6 * 24 * 60 * 60 * 1000, now - rangeStart);
    const bucketMs = span / 6;
    const startMs = now - span;

    const bucketEnds = Array.from({ length: 6 }, (_, i) => startMs + (i + 1) * bucketMs);
    const clubSeries = bucketEnds.map((endMs) =>
      clubs.filter((c) => {
        const ms = c.createdAt?.toMillis?.() ?? 0;
        return ms > 0 ? ms <= endMs : endMs >= now - 1000;
      }).length,
    );

    const activeSeries = Array(6).fill(0);
    const userSeries = Array(6).fill(0);
    const revSeries = Array(6).fill(0);

    for (const c of clubs) {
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
  }, [clubs, users, payments, dashboardRange]);

  if (!superAdminReady) {
    return <AdminPortalSkeleton />;
  }

  if (!firebaseUser || !isSuperAdmin) {
    return (
      <AdminRefusalScreen
        signedIn={Boolean(firebaseUser)}
        email={firebaseUser?.email}
        onLogout={() => {
          navigate('/admin-login', { replace: true });
          void logout();
        }}
      />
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

  // Club actions
  const handleToggleSuspend = async (club: ClubRecord) => {
    if (club.isOwnerClub || club.id === OWNER_CLUB_ID) {
      notify('error', 'মালিকের নিজস্ব ক্লাব স্থগিত করা যাবে না।');
      return;
    }
    const nextSuspended = !club.suspended;
    if (nextSuspended && !actionReason.trim()) {
      notify('error', 'ক্লাব স্থগিত করতে অবশ্যই কারণ লিখুন।');
      return;
    }
    const reason = actionReason.trim() || 'পুনরায় সক্রিয়';
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        suspended: nextSuspended,
        suspendReason: nextSuspended ? reason : '',
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        nextSuspended ? 'ক্লাব স্থগিত' : 'ক্লাব পুনরায় সক্রিয়',
        'club',
        club.id,
        club.nameBn,
        reason,
      );
      setSelectedClub((prev) =>
        prev?.id === club.id
          ? { ...prev, suspended: nextSuspended, suspendReason: nextSuspended ? reason : '' }
          : prev,
      );
      setActionReason('');
      notify('success', nextSuspended ? 'ক্লাব স্থগিত হয়েছে (ডেটা সংরক্ষিত)।' : 'ক্লাব সক্রিয় হয়েছে।');
    } catch {
      notify('error', 'ক্লাব অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleToggleLifetimeFree = async (club: ClubRecord) => {
    const next = !club.lifetimeFree;
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        lifetimeFree: next,
        subscriptionStatus: next ? 'lifetime_free' : 'trial',
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        next ? 'আজীবন ফ্রি চালু' : 'আজীবন ফ্রি বন্ধ',
        'club',
        club.id,
        club.nameBn,
        actionReason.trim() || 'মালিকের সিদ্ধান্ত',
      );
      setSelectedClub((prev) =>
        prev?.id === club.id ? { ...prev, lifetimeFree: next } : prev,
      );
      notify('success', 'আজীবন ফ্রি অবস্থা হালনাগাদ হয়েছে।');
    } catch {
      notify('error', 'আপডেট করা যায়নি।');
    }
  };

  const handleExtendExpiry = async (club: ClubRecord) => {
    const days = Math.max(1, Math.min(3650, Number(extendDays) || 30));
    const currentMs = Math.max(
      Date.now(),
      club.subscriptionEndsAt?.toMillis?.() ?? club.trialEndsAt?.toMillis?.() ?? Date.now(),
    );
    const nextDate = Timestamp.fromDate(new Date(currentMs + days * 24 * 60 * 60 * 1000));
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        subscriptionStatus: 'active',
        subscriptionEndsAt: nextDate,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        `মেয়াদ +${days} দিন বাড়ানো`,
        'club',
        club.id,
        club.nameBn,
        actionReason.trim() || 'ম্যানুয়াল মেয়াদ বৃদ্ধি',
      );
      notify('success', `মেয়াদ ${toBanglaDigits(days)} দিন বাড়ানো হয়েছে।`);
    } catch {
      notify('error', 'মেয়াদ বাড়ানো যায়নি।');
    }
  };

  const handleChangeClubPlan = async (club: ClubRecord) => {
    const target = plans.find((p) => p.id === newClubPlanId);
    if (!target) return;
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        planId: target.id,
        planName: target.name,
        memberLimit: target.memberLimit,
        features: { ...target.features },
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        `প্ল্যান পরিবর্তন (${target.name})`,
        'club',
        club.id,
        club.nameBn,
        actionReason.trim() || 'অ্যাডমিন প্ল্যান পরিবর্তন',
      );
      setSelectedClub((prev) =>
        prev?.id === club.id
          ? { ...prev, planId: target.id, planName: target.name, memberLimit: target.memberLimit }
          : prev,
      );
      notify('success', `প্ল্যান ${target.name}-এ পরিবর্তিত হয়েছে।`);
    } catch {
      notify('error', 'প্ল্যান পরিবর্তন করা যায়নি।');
    }
  };

  const handleSaveClubNote = async (club: ClubRecord) => {
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        privateNote: clubPrivateNote.trim().slice(0, 600),
        updatedAt: serverTimestamp(),
      });
      await writeAudit('ক্লাব প্রাইভেট নোট হালনাগাদ', 'club', club.id, club.nameBn, 'অভ্যন্তরীণ নোট সংরক্ষণ');
      setSelectedClub((prev) =>
        prev?.id === club.id ? { ...prev, privateNote: clubPrivateNote.trim().slice(0, 600) } : prev,
      );
      notify('success', 'প্রাইভেট নোট সংরক্ষিত হয়েছে।');
    } catch {
      notify('error', 'নোট সংরক্ষণ করা যায়নি।');
    }
  };

  const handleChangeClubDistrict = async (club: ClubRecord) => {
    const cleanDistrict = newClubDistrict.trim();
    if (!cleanDistrict) {
      notify('error', 'তালিকা থেকে সঠিক জেলা নির্বাচন করুন।');
      return;
    }
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        district: cleanDistrict,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        `ক্লাব জেলা হালনাগাদ (${cleanDistrict})`,
        'club',
        club.id,
        club.nameBn,
        actionReason.trim() || 'জেলা তথ্য হালনাগাদ',
      );
      setSelectedClub((prev) => (prev?.id === club.id ? { ...prev, district: cleanDistrict } : prev));
      notify('success', `ক্লাবের জেলা “${cleanDistrict}” নির্ধারণ করা হয়েছে।`);
    } catch {
      notify('error', 'জেলা হালনাগাদ করা যায়নি।');
    }
  };

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPlan?.name?.trim()) {
      notify('error', 'প্ল্যানের নাম লিখুন।');
      return;
    }
    const id =
      editingPlan.id?.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') ||
      editingPlan.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') ||
      `plan-${Date.now().toString(36)}`;
    const monthly = Math.max(0, Number(editingPlan.monthlyPrice) || 0);
    const yearly = Math.max(0, Number(editingPlan.yearlyPrice) || monthly * 10);
    try {
      await setDoc(
        doc(db, 'plans', id),
        {
          id,
          name: editingPlan.name.trim(),
          description: (editingPlan.description || '').trim(),
          monthlyPrice: monthly,
          yearlyPrice: yearly,
          memberLimit: Math.max(5, Number(editingPlan.memberLimit) || 50),
          features: editingPlan.features || {
            sms: false,
            onlinePayment: false,
            tournament: true,
            galleryStorage: false,
            customSlug: true,
          },
          isActive: editingPlan.isActive ?? true,
          sortOrder: Number(editingPlan.sortOrder) || 10,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await writeAudit(
        planModalMode === 'create' ? 'নতুন প্ল্যান তৈরি' : 'প্ল্যান সম্পাদনা',
        'plan',
        id,
        editingPlan.name.trim(),
        `মাসিক ৳${monthly} · বার্ষিক ৳${yearly}`,
      );
      setEditingPlan(null);
      void refetchPlans();
      notify('success', 'প্ল্যান সংরক্ষিত হয়েছে (নতুন ক্রয়ে প্রযোজ্য)।');
    } catch {
      notify('error', 'প্ল্যান সংরক্ষণ করা যায়নি।');
    }
  };

  const handleManualActivate = async (e: FormEvent) => {
    e.preventDefault();
    const club = clubs.find((c) => c.id === manualClubId);
    const plan = plans.find((p) => p.id === manualPlanId);
    if (!club || !plan || !manualReason.trim()) {
      notify('error', 'ক্লাব, প্ল্যান ও কারণ লিখুন।');
      return;
    }
    const amount = manualCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
    const days = manualCycle === 'yearly' ? 365 : 30;
    const newEnd = Timestamp.fromDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
    try {
      const payRef = doc(collection(db, 'subscriptionPayments'));
      await setDoc(payRef, {
        id: payRef.id,
        clubId: club.id,
        clubNameBn: club.nameBn,
        presidentUid: club.presidentUid || '',
        planId: plan.id,
        planName: plan.name,
        billingCycle: manualCycle,
        amount,
        currency: 'BDT',
        provider: 'manual',
        status: 'confirmed',
        manualReason: manualReason.trim(),
        activatedBy: firebaseUser?.email || 'Super Admin',
        idempotencyKey: `manual_${payRef.id}`,
        createdAt: serverTimestamp(),
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'clubs', club.id), {
        planId: plan.id,
        planName: plan.name,
        memberLimit: plan.memberLimit,
        features: { ...plan.features },
        subscriptionStatus: 'active',
        subscriptionEndsAt: newEnd,
        suspended: false,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        `ম্যানুয়াল পেমেন্ট অ্যাক্টিভেশন (৳${amount})`,
        'payment',
        payRef.id,
        club.nameBn,
        manualReason.trim(),
      );
      setManualPayOpen(false);
      setManualReason('');
      notify('success', `${club.nameBn} ক্লাবে ${plan.name} প্ল্যান সক্রিয় হয়েছে।`);
    } catch {
      notify('error', 'ম্যানুয়াল অ্যাক্টিভেশন ব্যর্থ হয়েছে।');
    }
  };

  const publishBroadcast = async () => {
    if (!bcTitle.trim() || !bcMessage.trim()) {
      notify('error', 'শিরোনাম ও বার্তা উভয়ই লিখুন।');
      return;
    }
    const deliveredCount = matchingBroadcastClubs.length;
    const combinedSched = bcSchedDate ? `${bcSchedDate}T${bcSchedTime || '09:00'}` : '';
    const schedDate = combinedSched ? new Date(combinedSched) : null;
    const isScheduledFuture = Boolean(schedDate && !Number.isNaN(schedDate.getTime()) && schedDate.getTime() > Date.now());
    setBcSubmitting(true);
    try {
      const ref = doc(collection(db, 'broadcasts'));
      await setDoc(ref, {
        id: ref.id,
        title: bcTitle.trim().slice(0, 120),
        message: bcMessage.trim().slice(0, 800),
        segment: bcSegment,
        targetPlanId: bcSegment === 'plan' ? bcPlanId : '',
        active: !isScheduledFuture,
        scheduledFor: isScheduledFuture && schedDate ? Timestamp.fromDate(schedDate) : null,
        createdBy: firebaseUser?.uid || '',
        createdByName: firebaseUser?.displayName || 'সুপার অ্যাডমিন',
        deliveredCount,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        isScheduledFuture ? 'ব্রডকাস্ট শিডিউল' : 'ব্রডকাস্ট প্রকাশ',
        'broadcast',
        ref.id,
        bcTitle.trim(),
        `${SEGMENT_BN[bcSegment]} · ${toBanglaDigits(deliveredCount)} ক্লাব${isScheduledFuture ? ' · নির্ধারিত সময়' : ''}`,
      );
      setBcTitle('');
      setBcMessage('');
      setBcSchedDate('');
      setBcSchedTime('');
      setBcPreviewOpen(false);
      notify(
        'success',
        isScheduledFuture
          ? 'ব্রডকাস্ট নির্ধারিত সময়ের জন্য শিডিউল হয়েছে।'
          : `ঘোষণা প্রকাশিত হয়েছে (${toBanglaDigits(deliveredCount)} ক্লাব প্রাপ্য)।`,
      );
    } catch {
      notify('error', 'ঘোষণা প্রকাশ করা যায়নি।');
    } finally {
      setBcSubmitting(false);
    }
  };

  const handleSendBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    await publishBroadcast();
  };

  const handleToggleBroadcastActive = async (b: PlatformBroadcast) => {
    const nextActive = !b.active;
    try {
      await updateDoc(doc(db, 'broadcasts', b.id), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        nextActive ? 'ব্রডকাস্ট পুনরায় চালু' : 'ব্রডকাস্ট বন্ধ',
        'broadcast',
        b.id,
        b.title,
        nextActive ? 'পুনরায় দৃশ্যমান' : 'প্রদর্শন বন্ধ',
      );
      notify('success', nextActive ? 'ঘোষণাটি চালু হয়েছে।' : 'ঘোষণাটি বন্ধ করা হয়েছে।');
    } catch {
      notify('error', 'ব্রডকাস্ট অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const invalidateServerSeo = async () => {
    try {
      const token = await firebaseUser?.getIdToken();
      if (!token) return;
      await fetch('/api/seo/invalidate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // non-blocking
    }
  };

  const handleToggleUserDisabled = async (e: FormEvent) => {
    e.preventDefault();
    if (!disableTarget || !firebaseUser) return;
    if (disableTarget.uid === firebaseUser.uid) {
      notify('error', 'নিজের অ্যাকাউন্ট বন্ধ করা যাবে না।');
      return;
    }
    const nextDisabled = !disableTarget.disabled;
    if (nextDisabled && !disableReason.trim()) {
      notify('error', 'অ্যাকাউন্ট বন্ধ করতে অবশ্যই কারণ লিখুন।');
      return;
    }
    const reason = disableReason.trim() || 'পুনরায় সক্রিয়';
    try {
      await updateDoc(doc(db, 'users', disableTarget.uid), {
        disabled: nextDisabled,
        disabledReason: nextDisabled ? reason : '',
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        nextDisabled ? 'ব্যবহারকারী বন্ধ' : 'ব্যবহারকারী সক্রিয়',
        'user',
        disableTarget.uid,
        disableTarget.email || disableTarget.name,
        reason,
      );
      setDisableTarget(null);
      setDisableReason('');
      notify('success', nextDisabled ? 'ব্যবহারকারী বন্ধ করা হয়েছে।' : 'ব্যবহারকারী পুনরায় সক্রিয় হয়েছে।');
    } catch {
      notify('error', 'ব্যবহারকারীর অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleAddAdminEmail = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(newAdminEmail);
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify('error', 'সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    const alreadyExists = adminEmails.find((a) => a.email === cleanEmail);
    if (alreadyExists) {
      notify(
        'error',
        alreadyExists.isOwner
          ? 'প্রথম সুপার অ্যাডমিনের ইমেইল ইতিমধ্যেই স্থায়ীভাবে যুক্ত রয়েছে।'
          : 'এই ইমেইলটি ইতিমধ্যেই সুপার অ্যাডমিন তালিকায় যুক্ত আছে।',
      );
      return;
    }
    try {
      const actorEmail = normalizeEmail(firebaseUser?.email || '');
      await setDoc(doc(db, 'superAdminEmails', cleanEmail), {
        email: cleanEmail,
        name: newAdminName.trim().slice(0, 80) || 'স্টাফ অ্যাডমিন',
        active: true,
        isOwner: false,
        addedBy: actorEmail || firebaseUser?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAudit('সুপার অ্যাডমিন স্টাফ যোগ', 'admin', cleanEmail, cleanEmail, newAdminName.trim() || 'নতুন স্টাফ');
      setNewAdminEmail('');
      setNewAdminName('');
      notify('success', `${cleanEmail} সুপার অ্যাডমিন তালিকায় যুক্ত হয়েছে।`);
    } catch {
      notify('error', 'স্টাফ যোগ করা যায়নি।');
    }
  };

  const handleToggleAdminEmail = async (entry: SuperAdminEmailEntry) => {
    const myEmail = normalizeEmail(firebaseUser?.email || '');
    if (entry.isOwner) {
      notify('error', 'প্রথম সুপার অ্যাডমিনের অনুমতি পরিবর্তন করা যাবে না।');
      return;
    }
    if (entry.email === myEmail) {
      notify('error', 'নিজের সুপার অ্যাডমিন অনুমতি নিজে পরিবর্তন করা যাবে না।');
      return;
    }
    const activeCount = adminEmails.filter((a) => a.active).length;
    if (entry.active && activeCount <= 1) {
      notify('error', 'সর্বশেষ সক্রিয় সুপার অ্যাডমিনকে স্থগিত করা যাবে না।');
      return;
    }
    const nextActive = !entry.active;
    try {
      await updateDoc(doc(db, 'superAdminEmails', entry.email), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        nextActive ? 'স্টাফ অ্যাডমিন সক্রিয়' : 'স্টাফ অ্যাডমিন স্থগিত',
        'admin',
        entry.email,
        entry.email,
        nextActive ? 'পুনরায় সক্রিয়' : 'অনুমতি বন্ধ',
      );
      notify('success', nextActive ? 'স্টাফ সক্রিয় হয়েছে।' : 'স্টাফ স্থগিত হয়েছে।');
    } catch {
      notify('error', 'স্টাফ অবস্থা পরিবর্তন করা যায়নি।');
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
      let hasFavicon = settingsDraft.hasFavicon;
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

  const handleOgUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressOgImageToDataUrl(file, 320000);
      await setDoc(doc(db, 'platformSettings', 'ogImage'), {
        dataUrl,
        updatedBy: firebaseUser?.uid || '',
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasOgImage: true, updatedBy: firebaseUser?.uid || '', updatedAt: serverTimestamp() },
        { merge: true },
      );
      await writeAudit('OG ছবি আপলোড', 'settings', 'ogImage', 'SEO OG Image', 'সোশ্যাল শেয়ার কার্ড');
      await invalidateServerSeo();
      notify('success', 'OG শেয়ার ছবি আপলোড হয়েছে।');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'OG ছবি আপলোড করা যায়নি।');
    }
  };

  const handleHeroBannerUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressOgImageToDataUrl(file, 360000);
      await setDoc(doc(db, 'platformSettings', 'heroBanner'), {
        dataUrl,
        updatedBy: firebaseUser?.uid || '',
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasHeroBanner: true, updatedBy: firebaseUser?.uid || '', updatedAt: serverTimestamp() },
        { merge: true },
      );
      await writeAudit('হিরো ব্যানার আপলোড', 'settings', 'heroBanner', 'ল্যান্ডিং হিরো ব্যানার', 'কাস্টম ব্যানার হালনাগাদ');
      notify('success', 'ল্যান্ডিং পেজের নতুন হিরো ব্যানার আপলোড হয়েছে।');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'হিরো ব্যানার আপলোড করা যায়নি।');
    }
  };

  const handleHeroBannerReset = async () => {
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasHeroBanner: false, updatedBy: firebaseUser?.uid || '', updatedAt: serverTimestamp() },
        { merge: true },
      );
      await writeAudit('হিরো ব্যানার রিসেট', 'settings', 'heroBanner', 'ডিফল্ট ব্যানার', 'ডিফল্ট ব্যানারে ফিরে যাওয়া');
      notify('success', 'ডিফল্ট হিরো ব্যানারে ফিরে যাওয়া হয়েছে।');
    } catch {
      notify('error', 'হিরো ব্যানার রিসেট করা যায়নি।');
    }
  };

  // Separate save handlers per settings section
  const handleSaveLandingSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSection('landing');
    const nextSellMode = Boolean(settingsDraft.sellModeEnabled);
    const nextPricingVisible = nextSellMode ? Boolean(settingsDraft.pricingVisible) : false;
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          landingEnabled: settingsDraft.landingEnabled,
          landingOffTitle: settingsDraft.landingOffTitle.trim() || DEFAULT_PLATFORM_SETTINGS.landingOffTitle,
          landingOffMessage:
            settingsDraft.landingOffMessage.trim() || DEFAULT_PLATFORM_SETTINGS.landingOffMessage,
          sellModeEnabled: nextSellMode,
          pricingVisible: nextPricingVisible,
          facebookLoginEnabled: Boolean(settingsDraft.facebookLoginEnabled),
          maxClubsPerOwner: Math.max(1, Math.min(50, Math.floor(Number(settingsDraft.maxClubsPerOwner || 1)))),
          landingHeroEyebrow: settingsDraft.landingHeroEyebrow.trim(),
          landingHeroCtaLabel: settingsDraft.landingHeroCtaLabel.trim(),
          landingMemberFreeNote: settingsDraft.landingMemberFreeNote.trim(),
          landingAboutTitle: settingsDraft.landingAboutTitle.trim(),
          landingAboutBody: settingsDraft.landingAboutBody.trim(),
          landingUpdateNote: settingsDraft.landingUpdateNote.trim(),
          landingStatClubs: Math.max(0, Math.floor(Number(settingsDraft.landingStatClubs || 0))),
          landingStatMembers: Math.max(0, Math.floor(Number(settingsDraft.landingStatMembers || 0))),
          landingStatTransactions: Math.max(0, Math.floor(Number(settingsDraft.landingStatTransactions || 0))),
          landingStatEvents: Math.max(0, Math.floor(Number(settingsDraft.landingStatEvents || 0))),
          demoEnabled: settingsDraft.demoEnabled !== false,
          demoClubName: (settingsDraft.demoClubName || '').trim() || 'ডেমো ক্লাব',
          updatedBy: firebaseUser?.uid || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await writeAudit(
        'ল্যান্ডিং পেজ সেটিংস হালনাগাদ',
        'settings',
        'landing',
        settingsDraft.landingEnabled ? 'ল্যান্ডিং চালু' : 'ল্যান্ডিং বন্ধ',
        `বিক্রয় মোড: ${nextSellMode ? 'চালু' : 'বন্ধ'}, প্রাইসিং: ${nextPricingVisible ? 'দৃশ্যমান' : 'লুকানো'}, ডেমো: ${settingsDraft.demoEnabled !== false ? 'চালু' : 'বন্ধ'}`,
      );
      await invalidateServerSeo();
      setLandingUnlock(false);
      notify('success', 'ল্যান্ডিং পেজ, বিক্রয় মোড ও কনটেন্ট সংরক্ষিত হয়েছে।');
    } catch {
      notify('error', 'ল্যান্ডিং সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingSection(null);
    }
  };

  const handleResetDemo = async () => {
    setSavingSection('landing');
    const nextResetAt = new Date().toISOString();
    const nextClubName = (settingsDraft.demoClubName || '').trim() || 'ডেমো ক্লাব';
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          demoResetAt: nextResetAt,
          demoClubName: nextClubName,
          demoEnabled: settingsDraft.demoEnabled !== false,
          updatedBy: firebaseUser?.uid || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setSettingsDraft((p) => ({
        ...p,
        demoResetAt: nextResetAt,
        demoClubName: nextClubName,
      }));
      await writeAudit(
        'ডেমো ডেটা রিসেট',
        'settings',
        'demo',
        nextClubName,
        'ডেমো ক্লাবের নমুনা তথ্য রিসেট করা হয়েছে',
      );
      notify('success', 'ডেমো সফলভাবে রিসেট হয়েছে।');
    } catch {
      notify('error', 'ডেমো রিসেট করা যায়নি।');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveSeoSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSection('seo');
    const cleanCanonical = settingsDraft.canonicalUrl.trim();
    const cleanSeoTitle =
      settingsDraft.seoTitle.trim() ||
      `${settingsDraft.appName.trim() || 'Club Manager'} — বাংলাদেশের ক্লাব ব্যবস্থাপনা অ্যাপ`;
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          seoTitle: cleanSeoTitle,
          seoDescription: settingsDraft.seoDescription.trim(),
          seoKeywords: settingsDraft.seoKeywords.trim(),
          canonicalUrl: cleanCanonical,
          updatedBy: firebaseUser?.uid || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await writeAudit(
        'SEO সেটিংস হালনাগাদ',
        'settings',
        'seo',
        cleanSeoTitle,
        cleanCanonical ? `Canonical: ${cleanCanonical}` : 'SEO মেটা হালনাগাদ',
      );
      await invalidateServerSeo();
      notify('success', 'SEO ও Canonical URL সেটিংস সংরক্ষিত হয়েছে।');
    } catch {
      notify('error', 'SEO সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveAppSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSection('app');
    const cleanAppName = settingsDraft.appName.trim() || 'Club Manager';
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          appName: cleanAppName,
          tagline: settingsDraft.tagline.trim(),
          heroTitle: settingsDraft.heroTitle.trim(),
          heroSubtitle: settingsDraft.heroSubtitle.trim(),
          supportMobile: settingsDraft.supportMobile.trim(),
          supportWhatsapp: settingsDraft.supportWhatsapp.trim(),
          supportFacebook: settingsDraft.supportFacebook.trim(),
          maintenanceMode: settingsDraft.maintenanceMode,
          maintenanceMessage: settingsDraft.maintenanceMessage.trim(),
          crossPromoEnabled: settingsDraft.crossPromoEnabled,
          crossPromoTitle: settingsDraft.crossPromoTitle.trim(),
          crossPromoText: settingsDraft.crossPromoText.trim(),
          crossPromoLink: settingsDraft.crossPromoLink.trim(),
          updatedBy: firebaseUser?.uid || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await writeAudit(
        'অ্যাপ ও সাপোর্ট সেটিংস হালনাগাদ',
        'settings',
        'app',
        cleanAppName,
        settingsDraft.maintenanceMode ? 'রক্ষণাবেক্ষণ মোড চালু' : 'অ্যাপ পরিচিতি হালনাগাদ',
      );
      await invalidateServerSeo();
      notify('success', 'অ্যাপ পরিচিতি ও সাপোর্ট সেটিংস সংরক্ষিত হয়েছে।');
    } catch {
      notify('error', 'অ্যাপ সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingSection(null);
    }
  };

  // CSV exports
  const handleExportClubsCsv = () => {
    if (filteredClubs.length === 0) {
      notify('error', 'এক্সপোর্ট করার মতো কোনো ক্লাব নেই।');
      return;
    }
    const headers = [
      'ক্লাব নাম (বাংলা)',
      'ইংরেজি নাম',
      'Slug',
      'জেলা',
      'ধরন',
      'সভাপতি',
      'মোবাইল',
      'সদস্য সংখ্যা',
      'সদস্য সীমা',
      'প্ল্যান',
      'অবস্থা',
      'তৈরি তারিখ',
    ];
    const rows = filteredClubs.map((c) => [
      c.nameBn,
      c.nameEn,
      c.slug,
      c.district,
      CLUB_TYPE_LABELS[c.clubType] || c.clubType,
      c.presidentName || '—',
      c.presidentMobile || c.mobile || '—',
      c.memberCount ?? 0,
      c.memberLimit ?? 0,
      c.planName || c.planId,
      SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(c)],
      formatBnDate(c.createdAt),
    ]);
    downloadCsv(`clubs-export-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    notify('success', `${toBanglaDigits(filteredClubs.length)}টি ক্লাবের তালিকা CSV ডাউনলোড হয়েছে।`);
  };

  const handleExportPaymentsCsv = () => {
    if (filteredPayments.length === 0) {
      notify('error', 'এক্সপোর্ট করার মতো কোনো পেমেন্ট নেই।');
      return;
    }
    const headers = ['ক্লাব', 'প্ল্যান', 'চক্র', 'টাকা (BDT)', 'মাধ্যম', 'অবস্থা', 'কারণ / তথ্য', 'তারিখ'];
    const rows = filteredPayments.map((p) => [
      p.clubNameBn,
      p.planName,
      p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক',
      p.amount,
      PROVIDER_BN[p.provider] || p.provider,
      PAYMENT_STATUS_BN[p.status] || p.status,
      p.manualReason || p.providerRef || '—',
      formatBnDateTime(p.createdAt),
    ]);
    downloadCsv(`payments-export-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    notify('success', `${toBanglaDigits(filteredPayments.length)}টি পেমেন্ট CSV ডাউনলোড হয়েছে।`);
  };

  const handleExportAuditCsv = () => {
    if (filteredAuditLogs.length === 0) {
      notify('error', 'এক্সপোর্ট করার মতো কোনো অডিট লগ নেই।');
      return;
    }
    const headers = ['অ্যাকশন', 'বিভাগ', 'লক্ষ্য', 'অ্যাডমিন ইমেইল', 'কারণ / বিবরণ', 'তারিখ ও সময়'];
    const rows = filteredAuditLogs.map((log) => [
      log.action,
      AUDIT_CATEGORY_BN[log.targetType] || log.targetType,
      log.targetName,
      log.adminEmail,
      log.reason || '—',
      formatBnDateTime(log.createdAt),
    ]);
    downloadCsv(`super-admin-audit-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    notify('success', `${toBanglaDigits(filteredAuditLogs.length)}টি অডিট লগ CSV ডাউনলোড হয়েছে।`);
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    group: string;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard, group: 'ওভারভিউ' },
    { id: 'insights', label: 'ইনসাইট ও ম্যাপ', icon: MapPin, group: 'ওভারভিউ' },
    { id: 'clubs', label: 'সব ক্লাব', icon: Building2, group: 'ক্লাব' },
    { id: 'churn', label: 'মেয়াদ ও চার্ন', icon: CalendarClock, group: 'ক্লাব', badge: metrics.expiringIn7.length || undefined },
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
  ];

  const groups = ['ওভারভিউ', 'ক্লাব', 'ব্যবহারকারী', 'টাকা', 'কন্টেন্ট', 'সিস্টেম'];
  const activeNavItem = navItems.find((i) => i.id === tab) || navItems[0];
  const totalNotifs =
    metrics.pendingPayments + metrics.expiringIn7.length + openTicketsCount + pendingReportsCount;

  const adminInitials = (firebaseUser?.displayName || firebaseUser?.email || 'সু')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const handleBulkExportSelectedClubs = () => {
    const rowsData = clubs.filter((c) => selectedClubIds.includes(c.id));
    if (rowsData.length === 0) return;
    const headers = ['ক্লাব নাম', 'জেলা', 'প্ল্যান', 'অবস্থা', 'সদস্য', 'সভাপতি', 'মোবাইল'];
    const rows = rowsData.map((c) => [
      c.nameBn,
      c.district || '',
      getPlanNameBn(c.planName || c.planId),
      SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(c)],
      String(c.memberCount || 0),
      c.presidentName || '',
      c.presidentMobile || c.mobile || '',
    ]);
    downloadCsv(`selected-clubs-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    notify('success', `${toBanglaDigits(rowsData.length)}টি নির্বাচিত ক্লাবের CSV ডাউনলোড হয়েছে।`);
  };

  const statusDonutSegments = [
    { key: 'active', label: 'সক্রিয়', value: metrics.activeCount, color: CHART_COLORS.income },
    { key: 'trial', label: 'ট্রায়াল', value: metrics.trialCount, color: CHART_COLORS.users },
    { key: 'lifetime', label: 'আজীবন ফ্রি', value: metrics.lifetimeCount, color: CHART_COLORS.incomeDark },
    { key: 'expired', label: 'মেয়াদ শেষ', value: metrics.expiredCount, color: CHART_COLORS.warning },
    { key: 'suspended', label: 'স্থগিত', value: metrics.suspendedCount, color: CHART_COLORS.danger },
  ];

  const isDashboardLoading = loading.clubs || loading.users || loading.payments;
  const ogPreviewUrl = platformOgImageUrl || platformLogoUrl || '';
  const ogPreviewDomain = extractDomainLabel(
    settingsDraft.canonicalUrl || platformSettings.canonicalUrl || '',
  );
  const ogPreviewTitle =
    settingsDraft.seoTitle.trim() || DEFAULT_PLATFORM_SETTINGS.seoTitle;
  const ogPreviewDesc =
    settingsDraft.seoDescription.trim() || DEFAULT_PLATFORM_SETTINGS.seoDescription;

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
      className={`relative z-10 min-h-dvh bg-[#F1F5F3] pb-24 transition-[padding] duration-200 dark:bg-[#050C14] lg:pb-10 ${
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

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="বিজ্ঞপ্তি"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#10231C] transition hover:bg-[#ECFDF5] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.1]"
            >
              <Bell className="h-4 w-4" />
              {totalNotifs > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {toBanglaDigits(totalNotifs > 99 ? 99 : totalNotifs)}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-[#10231C]/12 bg-white shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
                <div className="flex items-center justify-between border-b border-[#10231C]/8 px-4 py-2.5 dark:border-white/10">
                  <p className="text-xs font-bold text-[#10231C] dark:text-white">জরুরি কার্যক্রম</p>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-[#47635A] hover:text-[#10231C] dark:text-slate-400 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="divide-y divide-[#10231C]/6 text-xs dark:divide-white/8">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('payments');
                      setNotifOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-[#F4F7F6] dark:hover:bg-white/[0.05]"
                  >
                    <span className="text-[#10231C] dark:text-slate-200">অপেক্ষমাণ পেমেন্ট যাচাই</span>
                    <span className="font-bold text-amber-700 tabular-nums dark:text-amber-300">{toBanglaDigits(metrics.pendingPayments)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('churn');
                      setNotifOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-[#F4F7F6] dark:hover:bg-white/[0.05]"
                  >
                    <span className="text-[#10231C] dark:text-slate-200">৭ দিনে মেয়াদ শেষ হচ্ছে</span>
                    <span className="font-bold text-amber-700 tabular-nums dark:text-amber-300">{toBanglaDigits(metrics.expiringIn7.length)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('support');
                      setNotifOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-[#F4F7F6] dark:hover:bg-white/[0.05]"
                  >
                    <span className="text-[#10231C] dark:text-slate-200">খোলা সাপোর্ট টিকিট</span>
                    <span className="font-bold text-[#059669] tabular-nums dark:text-emerald-300">{toBanglaDigits(openTicketsCount)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('moderation');
                      setNotifOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-[#F4F7F6] dark:hover:bg-white/[0.05]"
                  >
                    <span className="text-[#10231C] dark:text-slate-200">মডারেশন অভিযোগ</span>
                    <span className="font-bold text-rose-700 tabular-nums dark:text-rose-300">{toBanglaDigits(pendingReportsCount)}</span>
                  </button>
                </div>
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

          <button
            type="button"
            onClick={() => setTab('security')}
            title={maskEmail(firebaseUser?.email || '')}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#064E3B] to-[#059669] text-xs font-bold text-white shadow-sm ring-1 ring-amber-400/35"
          >
            {adminInitials}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 pt-4 lg:px-6 lg:pt-5">
        {/* Email Verification Reminder Banner until verified (masked & dismissible) */}
        {firebaseUser && !firebaseUser.emailVerified && !verifyBannerDismissed && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold">ইমেইল যাচাই বাকি আছে — অ্যাকাউন্ট নিরাপত্তার জন্য যাচাই করুন</p>
                <p className="mt-0.5 text-amber-900">
                  <strong>{maskEmail(firebaseUser.email || '')}</strong> ঠিকানায় যাচাই লিংক পাঠিয়ে লিংকে ক্লিক করুন এবং “অবস্থা যাচাই” চাপুন।
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleSendBannerVerification()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                <MailCheck className="h-3.5 w-3.5" />
                {verifyBusy ? 'পাঠানো হচ্ছে…' : 'যাচাই লিংক পাঠান'}
              </button>
              <button
                type="button"
                disabled={verifyCheckBusy}
                onClick={() => void handleCheckBannerVerification()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${verifyCheckBusy ? 'animate-spin' : ''}`} />
                অবস্থা যাচাই
              </button>
              <button
                type="button"
                aria-label="পরে দেখান"
                onClick={() => {
                  setVerifyBannerDismissed(true);
                  try {
                    sessionStorage.setItem('cm_sa_verify_banner_dismissed', '1');
                  } catch {
                    // ignore
                  }
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-amber-900/70 hover:bg-amber-100 hover:text-amber-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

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

        {/* Super Admin Exclusive Read-Only Club & Role Preview */}
        {impersonatingClub && (
          <SuperAdminClubRolePreview
            club={impersonatingClub}
            clubs={clubs}
            previewRole={previewRole}
            onChangeClub={(nextClub) => setImpersonatingClub(nextClub)}
            onChangeRole={(nextRole) => setPreviewRole(nextRole)}
            onOpenClub360={(targetClub) => {
              setSelectedClub(targetClub);
              setClubPrivateNote(targetClub.privateNote || '');
              setNewClubPlanId(targetClub.planId);
              setNewClubDistrict(targetClub.district || '');
              setActionReason('');
            }}
            onExit={() => setImpersonatingClub(null)}
          />
        )}

        {/* 1. DASHBOARD HOME */}
        {tab === 'dashboard' && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#072B22] dark:text-white">
                  প্ল্যাটফর্ম ওভারভিউ
                </h2>
                <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                  সরাসরি রিয়েল ডেটা থেকে সংকলিত পরিসংখ্যান ও আজকের করণীয়।
                </p>
              </div>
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
              clubs={clubs}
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
                    মোট {toBanglaDigits(totalNotifs)} টি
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
                            setClubPrivateNote(c.privateNote || '');
                            setNewClubPlanId(c.planId);
                            setNewClubDistrict(c.district || '');
                            setActionReason('');
                          }}
                          className="flex w-full items-center justify-between gap-2.5 rounded-xl px-1.5 py-2.5 text-left text-xs transition hover:bg-[#F6FAF8] dark:hover:bg-white/[0.04]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                              {(c.nameBn || 'ক').slice(0, 1)}
                            </span>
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
                            {SUBSCRIPTION_STATUS_LABELS[st]}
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

        {/* 2. CLUBS TAB (Premium Table + Filter Chips + Bulk Select) */}
        {tab === 'clubs' && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', 'সব', clubs.length],
                    ['active', 'সক্রিয়', metrics.activeCount + metrics.lifetimeCount],
                    ['trial', 'ট্রায়াল', metrics.trialCount],
                    ['expired', 'মেয়াদ শেষ', metrics.expiredCount],
                    ['suspended', 'স্থগিত', metrics.suspendedCount],
                  ] as const
                ).map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setClubFilter(id)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      clubFilter === id
                        ? 'border-[#059669] bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                        : 'border-[#10231C]/10 bg-white text-[#47635A] hover:text-[#10231C] dark:border-white/10 dark:bg-[#0B1722] dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <span>{label}</span>
                    <span className={`tabular-nums text-[11px] ${clubFilter === id ? 'text-emerald-200' : 'text-[#47635A]/80 dark:text-slate-400'}`}>
                      {loading.clubs ? '…' : toBanglaDigits(count)}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="ক্লাব, জেলা বা সভাপতি খুঁজুন"
                    className={`${ADMIN_INPUT_CLS} !pl-9 !text-xs`}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportClubsCsv}
                  disabled={loading.clubs || filteredClubs.length === 0}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-[#0B1722] dark:text-emerald-300 dark:hover:bg-white/[0.06]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV এক্সপোর্ট</span>
                </button>
                {filteredClubs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewRole(ClubRole.PRESIDENT);
                      setImpersonatingClub(filteredClubs[0]);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold text-amber-950 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>ভূমিকা প্রিভিউ</span>
                  </button>
                )}
              </div>
            </div>

            {selectedClubIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#059669]/25 bg-emerald-50 px-4 py-2.5 text-xs dark:border-emerald-400/30 dark:bg-emerald-500/12">
                <span className="font-bold text-[#064E3B] tabular-nums dark:text-emerald-200">
                  {toBanglaDigits(selectedClubIds.length)}টি ক্লাব নির্বাচিত
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBulkExportSelectedClubs}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#059669] px-3 font-bold text-white"
                  >
                    <Download className="h-3.5 w-3.5" /> নির্বাচিত CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedClubIds([])}
                    className="min-h-[32px] rounded-lg border border-[#065F46]/20 bg-white px-2.5 font-semibold text-[#47635A] dark:border-white/15 dark:bg-white/[0.08] dark:text-slate-200"
                  >
                    বাতিল
                  </button>
                </div>
              </div>
            )}

            {loading.clubs ? (
              <SkeletonCards count={4} />
            ) : filteredClubs.length === 0 ? (
              <AdminEmptyState
                icon={Building2}
                title={
                  clubs.length === 0
                    ? 'এখনো কোনো ক্লাব নিবন্ধিত হয়নি'
                    : 'ফিল্টার বা অনুসন্ধানের সাথে কোনো ক্লাব মেলেনি'
                }
                description={
                  clubs.length === 0
                    ? 'নতুন ক্লাব নিবন্ধিত হলে এখানে দেখা যাবে।'
                    : 'অন্য কীওয়ার্ড দিয়ে খুঁজুন অথবা সব ফিল্টার রিসেট করুন।'
                }
                action={
                  clubSearch || clubFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setClubSearch('');
                        setClubFilter('all');
                      }}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                    >
                      ফিল্টার রিসেট করুন
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                {/* Desktop sticky-header table */}
                <div className={`${ADMIN_CARD_CLS} hidden overflow-hidden md:block`}>
                  <div className="max-h-[560px] overflow-auto">
                    <table className="w-full min-w-[780px] text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-[#10231C]/10 bg-[#F3F7F5] text-[11px] font-bold text-[#47635A] dark:border-white/10 dark:bg-[#08131E] dark:text-slate-300">
                        <tr>
                          <th className="w-10 px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label="সব নির্বাচন"
                              checked={paginatedClubs.length > 0 && paginatedClubs.every((c) => selectedClubIds.includes(c.id))}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedClubIds(paginatedClubs.map((c) => c.id));
                                } else {
                                  setSelectedClubIds([]);
                                }
                              }}
                              className="h-4 w-4 accent-[#059669]"
                            />
                          </th>
                          <th className="px-3 py-3">ক্লাব</th>
                          <th className="px-3 py-3">সভাপতি ও মোবাইল</th>
                          <th className="px-3 py-3">প্ল্যান</th>
                          <th className="px-3 py-3">সদস্য</th>
                          <th className="px-3 py-3">অবস্থা</th>
                          <th className="px-3 py-3 text-right">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/6">
                        {paginatedClubs.map((c, idx) => {
                          const st = getEffectiveClubStatus(c);
                          const checked = selectedClubIds.includes(c.id);
                          return (
                            <tr
                              key={c.id}
                              className={`transition-colors hover:bg-emerald-50/45 dark:hover:bg-white/[0.04] ${
                                idx % 2 === 1 ? 'bg-[#FBFDFC] dark:bg-white/[0.015]' : ''
                              }`}
                            >
                              <td className="px-3 py-3">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setSelectedClubIds((prev) =>
                                      e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                                    )
                                  }
                                  className="h-4 w-4 accent-[#059669]"
                                />
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex items-center gap-2.5">
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-xs font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                                    {(c.nameBn || 'ক').slice(0, 1)}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate font-bold text-[#10231C] dark:text-white">{c.nameBn}</p>
                                    <p className="truncate text-[11px] text-[#47635A] dark:text-slate-400">
                                      {c.district} · {CLUB_TYPE_LABELS[c.clubType]} · /c/{c.slug}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-semibold text-[#10231C] dark:text-slate-100">{c.presidentName || '—'}</p>
                                <p className="text-[11px] tabular-nums text-[#47635A] dark:text-slate-400">
                                  {formatPhoneBn(c.presidentMobile || c.mobile)}
                                </p>
                              </td>
                              <td className="px-3 py-3 font-semibold text-[#10231C] dark:text-slate-100">
                                {getPlanNameBn(c.planName || c.planId)}
                              </td>
                              <td className="px-3 py-3 tabular-nums text-[#10231C] dark:text-slate-100">
                                <strong>{toBanglaDigits(c.memberCount)}</strong>
                                <span className="text-[#47635A] dark:text-slate-400">
                                  {' / '}
                                  {c.memberLimit >= 99999 ? 'আনলিমিটেড' : toBanglaDigits(c.memberLimit)}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                    st === 'lifetime_free' || st === 'active'
                                      ? 'bg-emerald-50 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300'
                                      : st === 'trial'
                                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                                        : 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300'
                                  }`}
                                >
                                  {SUBSCRIPTION_STATUS_LABELS[st]}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewRole(ClubRole.PRESIDENT);
                                      setImpersonatingClub(c);
                                      window.scrollTo({ top: 0, behavior: 'smooth' });
                                      void writeAudit(
                                        'ভিউ-অ্যাজ প্রিভিউ চালু',
                                        'club',
                                        c.id,
                                        c.nameBn,
                                        'রিড-অনলি প্রিভিউ',
                                      );
                                      notify('success', `${c.nameBn}-এর রিড-অনলি প্রিভিউ চালু হয়েছে।`);
                                    }}
                                    className="rounded-lg border border-[#10231C]/12 bg-white px-2.5 py-1.5 font-semibold text-[#47635A] hover:bg-[#F4F7F6] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.1]"
                                  >
                                    ভিউ-অ্যাজ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedClub(c);
                                      setClubPrivateNote(c.privateNote || '');
                                      setNewClubPlanId(c.planId);
                                      setNewClubDistrict(c.district || '');
                                      setActionReason('');
                                    }}
                                    className="rounded-lg bg-gradient-to-r from-[#064E3B] to-[#059669] px-2.5 py-1.5 font-bold text-white hover:from-[#047857] hover:to-[#065F46]"
                                  >
                                    বিস্তারিত
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile cards */}
                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {paginatedClubs.map((c) => {
                    const st = getEffectiveClubStatus(c);
                    return (
                      <article key={c.id} className={`${ADMIN_CARD_CLS} p-4`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-sm font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                              {(c.nameBn || 'ক').slice(0, 1)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">{c.nameBn}</p>
                              <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                                {c.district} · /c/{c.slug}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              st === 'lifetime_free' || st === 'active'
                                ? 'bg-emerald-50 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300'
                                : st === 'trial'
                                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                                  : 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300'
                            }`}
                          >
                            {SUBSCRIPTION_STATUS_LABELS[st]}
                          </span>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                          <span>সভাপতি: <strong className="text-[#10231C] dark:text-slate-100">{c.presidentName || '—'}</strong></span>
                          <span>প্ল্যান: <strong className="text-[#10231C] dark:text-slate-100">{getPlanNameBn(c.planName || c.planId)}</strong></span>
                          <span>সদস্য: <strong className="text-[#10231C] dark:text-slate-100">{toBanglaDigits(c.memberCount)} / {c.memberLimit >= 99999 ? 'আনলিমিটেড' : toBanglaDigits(c.memberLimit)}</strong></span>
                          <span>মোবাইল: <strong className="text-[#10231C] dark:text-slate-100">{formatPhoneBn(c.presidentMobile || c.mobile)}</strong></span>
                        </div>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedClub(c);
                              setClubPrivateNote(c.privateNote || '');
                              setNewClubPlanId(c.planId);
                              setNewClubDistrict(c.district || '');
                              setActionReason('');
                            }}
                            className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-xs font-bold text-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>ক্লাব ৩৬০</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewRole(ClubRole.PRESIDENT);
                              setImpersonatingClub(c);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                              void writeAudit('ভিউ-অ্যাজ প্রিভিউ চালু', 'club', c.id, c.nameBn, 'রিড-অনলি প্রিভিউ');
                              notify('success', `${c.nameBn}-এর প্রিভিউ চালু হয়েছে।`);
                            }}
                            className="min-h-[38px] rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200"
                          >
                            ভিউ-অ্যাজ
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {totalClubPages > 1 && (
                  <div className={`${ADMIN_CARD_CLS} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs`}>
                    <span className="font-semibold text-[#47635A] tabular-nums dark:text-slate-300">
                      পৃষ্ঠা {toBanglaDigits(safeClubPage)} / {toBanglaDigits(totalClubPages)} · মোট {toBanglaDigits(filteredClubs.length)} টি ক্লাব
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeClubPage <= 1}
                        onClick={() => setClubPage((p) => Math.max(1, p - 1))}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 font-bold text-[#065F46] disabled:opacity-40 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                      >
                        <ChevronLeft className="h-4 w-4" /> আগের
                      </button>
                      <button
                        type="button"
                        disabled={safeClubPage >= totalClubPages}
                        onClick={() => setClubPage((p) => Math.min(totalClubPages, p + 1))}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 font-bold text-[#065F46] disabled:opacity-40 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                      >
                        পরের <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 3. USERS, STAFF ALLOWLIST & AUDIT TAB */}
        {tab === 'users' && (
          <div className="space-y-4">
            {/* Super Admin Allowlist Team */}
            <AdminCard className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
                    <ShieldCheck className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
                    <span>সুপার অ্যাডমিন টিম (অনুমোদিত তালিকা)</span>
                  </h2>
                  <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                    শুধু এই তালিকার যাচাইকৃত ইমেইলগুলো /admin-login দিয়ে প্রবেশ করতে পারবে। মালিকের অ্যাকাউন্ট ও শেষ সক্রিয় অ্যাডমিন সুরক্ষিত।
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddAdminEmail} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="স্টাফ ইমেইল (Gmail)"
                  className={`${ADMIN_INPUT_CLS} !text-xs`}
                />
                <input
                  type="text"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="স্টাফের নাম"
                  className={`${ADMIN_INPUT_CLS} !text-xs`}
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46]"
                >
                  <UserPlus className="h-4 w-4" /> স্টাফ যোগ করুন
                </button>
              </form>

              {loading.admins ? (
                <SkeletonCards count={2} />
              ) : (
                <div className="space-y-2">
                  {(() => {
                    const activeAdminsCount = adminEmails.filter((item) => item.active).length;
                    return adminEmails.map((a) => {
                      const isSelf = normalizeEmail(firebaseUser?.email || '') === a.email;
                      if (a.isOwner) {
                        return (
                          <div
                            key={a.email}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs dark:border-emerald-400/30 dark:bg-emerald-500/12"
                          >
                            <div>
                              <p className="font-bold text-[#064E3B] dark:text-emerald-200">{maskEmail(a.email)}</p>
                              <p className="text-[#47635A] dark:text-slate-300/80">
                                {a.name || 'প্রথম সুপার অ্যাডমিন'} · প্রথম সুপার অ্যাডমিন (স্থায়ী ও সুরক্ষিত)
                              </p>
                            </div>
                            <span className="rounded-full bg-[#065F46] px-2.5 py-0.5 text-[11px] font-bold text-white dark:bg-emerald-500 dark:text-[#052019]">
                              মালিক
                            </span>
                          </div>
                        );
                      }
                      const isLastActive = a.active && activeAdminsCount <= 1;
                      return (
                        <div
                          key={a.email}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] p-3 text-xs dark:border-white/8 dark:bg-white/[0.04]"
                        >
                          <div>
                            <p className="font-bold text-[#10231C] dark:text-white">{a.email}</p>
                            <p className="text-[#47635A] dark:text-slate-400">
                              {a.name} · যোগ করেছেন: {a.addedBy.includes('@') ? maskEmail(a.addedBy) : 'প্রথম অ্যাডমিন'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={isSelf || isLastActive}
                            onClick={() => void handleToggleAdminEmail(a)}
                            className={`min-h-[34px] rounded-xl px-3 text-[11px] font-bold disabled:opacity-50 ${
                              a.active
                                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-200'
                                : 'bg-emerald-50 text-[#065F46] hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300'
                            }`}
                          >
                            {a.active ? 'স্থগিত করুন' : 'সক্রিয় করুন'}
                          </button>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </AdminCard>

            {/* Platform Users */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-bold text-[#072B22] dark:text-white">
                প্ল্যাটফর্ম ব্যবহারকারী ({loading.users ? '…' : toBanglaDigits(filteredUsers.length)})
              </h1>
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="নাম, ইমেইল বা ফোন খুঁজুন"
                className={`${ADMIN_INPUT_CLS} !text-xs sm:w-64`}
              />
            </div>

            {loading.users ? (
              <SkeletonCards count={4} />
            ) : (
              <div className={`${ADMIN_CARD_CLS} overflow-x-auto p-2 sm:p-3`}>
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-[#10231C]/10 text-[#47635A] dark:border-white/10 dark:text-slate-300">
                    <tr>
                      <th className="p-2.5">নাম</th>
                      <th className="p-2.5">ইমেইল</th>
                      <th className="p-2.5">ক্লাব ও ভূমিকা</th>
                      <th className="p-2.5">অবস্থা</th>
                      <th className="p-2.5 text-right">পদক্ষেপ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/6">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-[#47635A] dark:text-slate-400">
                          কোনো ব্যবহারকারী পাওয়া যায়নি।
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const userMems = memberships.filter((m) => m.uid === u.uid && m.status === 'active');
                        const roleTags: string[] = [];
                        if (u.status === 'approved' && u.role) {
                          roleTags.push(`মূল ক্লাব (${isClubRole(u.role) ? ROLE_META[u.role].label : u.role})`);
                        }
                        for (const m of userMems) {
                          roleTags.push(`${m.clubNameBn} (${isClubRole(m.role) ? ROLE_META[m.role].label : m.role})`);
                        }
                        const isSelf = firebaseUser?.uid === u.uid;
                        return (
                          <tr key={u.uid} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                            <td className="p-2.5 font-semibold text-[#10231C] dark:text-white">{u.name || '—'}</td>
                            <td className="p-2.5 text-[#47635A] dark:text-slate-300">{u.email}</td>
                            <td className="p-2.5 text-[#47635A] dark:text-slate-400">
                              {roleTags.length > 0 ? roleTags.join(', ') : '—'}
                            </td>
                            <td className="p-2.5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                                  u.disabled
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                                    : 'bg-emerald-50 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300'
                                }`}
                              >
                                {u.disabled ? 'বন্ধ' : u.status === 'approved' ? 'সক্রিয়' : u.status}
                              </span>
                            </td>
                            <td className="p-2.5 text-right">
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDisableTarget(u);
                                    setDisableReason('');
                                  }}
                                  className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold ${
                                    u.disabled
                                      ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                                      : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200'
                                  }`}
                                >
                                  {u.disabled ? 'সক্রিয় করুন' : 'বন্ধ করুন'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Searchable, Filterable & Exportable Audit Log */}
            <AdminCard className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <h2 className="text-sm font-bold text-[#072B22] dark:text-white">
                  সুপার অ্যাডমিন অডিট লগ ({loading.auditLogs ? '…' : toBanglaDigits(filteredAuditLogs.length)})
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-0 flex-1 sm:w-60 sm:flex-initial">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="অ্যাকশন, অ্যাডমিন বা লক্ষ্য খুঁজুন"
                      className={`${ADMIN_INPUT_CLS} !min-h-[38px] !pl-8 !text-xs`}
                    />
                  </div>
                  <select
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value as AuditFilterType)}
                    className={`${ADMIN_INPUT_CLS} !min-h-[38px] !w-auto !text-xs font-semibold`}
                  >
                    {(Object.keys(AUDIT_CATEGORY_BN) as AuditFilterType[]).map((key) => (
                      <option key={key} value={key}>
                        {AUDIT_CATEGORY_BN[key]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleExportAuditCsv}
                    disabled={loading.auditLogs || filteredAuditLogs.length === 0}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300 dark:hover:bg-white/[0.1]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>অডিট CSV</span>
                  </button>
                </div>
              </div>

              {loading.auditLogs ? (
                <SkeletonCards count={3} />
              ) : filteredAuditLogs.length === 0 ? (
                <AdminEmptyState
                  icon={FileText}
                  title="কোনো অডিট লগ পাওয়া যায়নি"
                  action={
                    auditSearch || auditFilter !== 'all' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAuditSearch('');
                          setAuditFilter('all');
                        }}
                        className="text-xs font-bold text-[#059669] hover:underline dark:text-emerald-400"
                      >
                        ফিল্টার রিসেট করুন
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-2">
                  {filteredAuditLogs.slice(0, 60).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] p-3 text-xs dark:border-white/8 dark:bg-white/[0.03]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-[#10231C] dark:text-white">
                          {log.action} · {log.targetName}
                        </span>
                        <span className="text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                          {AUDIT_CATEGORY_BN[log.targetType] || log.targetType} · {formatBnDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#47635A] dark:text-slate-400">
                        করেছেন: {log.adminEmail || log.adminName} · বিবরণ: {log.reason || '—'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </AdminCard>
          </div>
        )}

        {/* 4. PLANS TAB */}
        {tab === 'plans' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-bold text-[#072B22] dark:text-white">সাবস্ক্রিপশন প্ল্যান</h1>
              <button
                type="button"
                onClick={() => {
                  setPlanModalMode('create');
                  setEditingPlan({
                    name: '',
                    description: '',
                    monthlyPrice: 299,
                    yearlyPrice: 2990,
                    memberLimit: 100,
                    isActive: true,
                    sortOrder: plans.length + 1,
                    features: { sms: false, onlinePayment: false, tournament: true, galleryStorage: true, customSlug: true },
                  });
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46]"
              >
                <Plus className="h-4 w-4" /> নতুন প্ল্যান
              </button>
            </div>
            <p className="text-xs text-[#47635A] dark:text-slate-300/80">
              পরিবর্তন শুধু নতুন ক্রয়ে প্রযোজ্য হবে; বিদ্যমান সাবস্ক্রিপশন নবায়ন পর্যন্ত আগের শর্তে চলবে।
            </p>
            {!plansReady || loading.clubs ? (
              <SkeletonGrid count={3} />
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                {plans.map((p) => {
                  const subStats = planSubscribers[p.id] || { total: 0, active: 0, trial: 0 };
                  return (
                    <AdminCard key={p.id} className="flex flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-bold text-[#10231C] dark:text-white">{getPlanNameBn(p.name || p.id)}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              p.isActive
                                ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                            }`}
                          >
                            {p.isActive ? 'সক্রিয়' : 'বন্ধ'}
                          </span>
                        </div>
                        <p className="mt-2 text-2xl font-extrabold text-[#064E3B] tabular-nums dark:text-emerald-300">
                          ৳{toBanglaDigits(p.monthlyPrice)}{' '}
                          <span className="text-xs font-normal text-[#47635A] dark:text-slate-400">
                            / মাস · ৳{toBanglaDigits(p.yearlyPrice)} / বছর
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[#47635A] tabular-nums dark:text-slate-300">
                          {formatMemberLimitBn(p.memberLimit)}
                        </p>
                        <div className="mt-3 rounded-xl border border-[#065F46]/10 bg-emerald-50/60 px-3 py-2 text-xs text-[#064E3B] tabular-nums dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200">
                          <p className="font-bold">গ্রাহক ক্লাব: {toBanglaDigits(subStats.total)} টি</p>
                          <p className="text-[11px] text-[#47635A] dark:text-slate-300/80">
                            সক্রিয়/ফ্রি: {toBanglaDigits(subStats.active)} · ট্রায়াল: {toBanglaDigits(subStats.trial)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPlanModalMode('edit');
                          setEditingPlan({ ...p });
                        }}
                        className="mt-4 min-h-[40px] w-full rounded-xl border border-[#10231C]/15 bg-white text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300 dark:hover:bg-white/[0.1]"
                      >
                        সম্পাদনা করুন
                      </button>
                    </AdminCard>
                  );
                })}
              </div>
            )}

            {/* Plan Feature Flags Matrix */}
            {plansReady && (
              <PlanFeatureFlagsMatrix
                plans={plans}
                onLogAudit={writeAudit}
                onRefetch={refetchPlans}
                onToast={notify}
              />
            )}
          </div>
        )}

        {/* 5. PAYMENTS TAB */}
        {tab === 'payments' && (
          <div className="space-y-4">
            <PaymentVerifyQueueSection
              payments={payments}
              clubs={clubs}
              adminUid={firebaseUser?.uid || ''}
              onLogAudit={(action, targetId, targetName, reason) =>
                writeAudit(action, 'payment', targetId, targetName, reason)
              }
              onRefresh={() => void fetchCollections(['payments', 'clubs'])}
              onToast={notify}
            />
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-base font-bold text-[#072B22] dark:text-white">সকল পেমেন্ট ইতিহাস</h2>
                <p className="text-xs text-[#47635A] tabular-nums dark:text-slate-300/80">
                  {loading.payments ? (
                    'পেমেন্ট হিসাব লোড হচ্ছে…'
                  ) : (
                    <>
                      মোট নিশ্চিত আয়: <strong className="text-[#065F46] dark:text-emerald-300">৳{toBanglaDigits(metrics.totalIncome)}</strong>
                      {(paymentSearch || paymentStatusFilter !== 'all' || paymentProviderFilter !== 'all') && (
                        <> · ফিল্টারকৃত নিশ্চিত আয়: <strong>৳{toBanglaDigits(filteredConfirmedIncome)}</strong></>
                      )}
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
                  <input
                    type="text"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="ক্লাব বা প্ল্যান খুঁজুন"
                    className={`${ADMIN_INPUT_CLS} !pl-8 !text-xs`}
                  />
                </div>
                <select
                  value={paymentStatusFilter}
                  onChange={(e) => setPaymentStatusFilter(e.target.value as typeof paymentStatusFilter)}
                  className={`${ADMIN_INPUT_CLS} !w-auto !text-xs font-semibold`}
                >
                  <option value="all">সব অবস্থা</option>
                  <option value="confirmed">নিশ্চিত</option>
                  <option value="pending">অপেক্ষমাণ</option>
                  <option value="cancelled">বাতিল</option>
                  <option value="failed">ব্যর্থ</option>
                  <option value="refunded">ফেরত</option>
                </select>
                <select
                  value={paymentProviderFilter}
                  onChange={(e) => setPaymentProviderFilter(e.target.value as typeof paymentProviderFilter)}
                  className={`${ADMIN_INPUT_CLS} !w-auto !text-xs font-semibold`}
                >
                  <option value="all">সব মাধ্যম</option>
                  <option value="manual">ম্যানুয়াল</option>
                  <option value="payverify">পে-ভেরিফাই</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportPaymentsCsv}
                  disabled={loading.payments || filteredPayments.length === 0}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-[#0B1722] dark:text-emerald-300 dark:hover:bg-white/[0.06]"
                >
                  <Download className="h-3.5 w-3.5" /> এক্সপোর্ট
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualClubId(clubs.find((c) => !c.isOwnerClub)?.id || '');
                    setManualPayOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46]"
                >
                  <CheckCircle2 className="h-4 w-4" /> ম্যানুয়াল অ্যাক্টিভেশন
                </button>
              </div>
            </div>

            {loading.payments ? (
              <SkeletonCards count={4} />
            ) : (
              <div className={`${ADMIN_CARD_CLS} overflow-x-auto p-2 sm:p-3`}>
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-[#10231C]/10 text-[#47635A] dark:border-white/10 dark:text-slate-300">
                    <tr>
                      <th className="p-2.5">ক্লাব</th>
                      <th className="p-2.5">প্ল্যান</th>
                      <th className="p-2.5">টাকা</th>
                      <th className="p-2.5">মাধ্যম</th>
                      <th className="p-2.5">অবস্থা</th>
                      <th className="p-2.5">তারিখ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/6">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-5 text-center text-[#47635A] dark:text-slate-400">
                          <div className="mx-auto max-w-md space-y-2.5 py-2">
                            <p className="text-sm font-bold text-[#10231C] dark:text-white">কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি</p>
                            <p className="text-xs text-[#47635A] dark:text-slate-400">
                              নতুন বিকাশ বা নগদ পেমেন্ট জমা হলে অথবা ম্যানুয়াল অ্যাক্টিভেশন করলে এখানে পূর্ণ লেনদেন ইতিহাস দেখাবে।
                            </p>
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                              {(paymentSearch || paymentStatusFilter !== 'all' || paymentProviderFilter !== 'all') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPaymentSearch('');
                                    setPaymentStatusFilter('all');
                                    setPaymentProviderFilter('all');
                                  }}
                                  className="inline-flex min-h-[34px] items-center rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300"
                                >
                                  ফিল্টার রিসেট করুন
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setManualClubId(clubs.find((c) => !c.isOwnerClub)?.id || '');
                                  setManualPayOpen(true);
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> ম্যানুয়াল অ্যাক্টিভেশন করুন
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                          <td className="p-2.5 font-semibold text-[#10231C] dark:text-white">{p.clubNameBn}</td>
                          <td className="p-2.5 text-[#47635A] dark:text-slate-300">
                            {p.planName} ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})
                          </td>
                          <td className="p-2.5 font-bold tabular-nums text-[#064E3B] dark:text-emerald-300">৳{toBanglaDigits(p.amount)}</td>
                          <td className="p-2.5 text-[#47635A] dark:text-slate-300">{PROVIDER_BN[p.provider] || p.provider}</td>
                          <td className="p-2.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                p.status === 'confirmed'
                                  ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : p.status === 'pending'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                    : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                              }`}
                            >
                              {PAYMENT_STATUS_BN[p.status] || p.status}
                            </span>
                          </td>
                          <td className="p-2.5 tabular-nums text-[#47635A] dark:text-slate-400">{formatBnDateTime(p.createdAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 6. BROADCAST TAB */}
        {tab === 'broadcast' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold text-[#072B22] dark:text-white">প্ল্যাটফর্ম ব্রডকাস্ট</h1>
            <form onSubmit={handleSendBroadcast} className={`${ADMIN_CARD_CLS} space-y-3 p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#47635A] dark:text-slate-300/80">
                  সকল লক্ষ্য ক্লাবের হোম স্ক্রিনে ঘোষণাটি ব্যানার হিসেবে প্রদর্শিত হবে।
                </p>
                <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#065F46] tabular-nums dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  সম্ভাব্য প্রাপক: {loading.clubs ? '…' : `${toBanglaDigits(matchingBroadcastClubs.length)} টি ক্লাব`}
                </span>
              </div>
              <input
                type="text"
                value={bcTitle}
                onChange={(e) => setBcTitle(e.target.value)}
                placeholder="ঘোষণার শিরোনাম *"
                className={`${ADMIN_INPUT_CLS} !min-h-[46px]`}
              />
              <textarea
                rows={3}
                value={bcMessage}
                onChange={(e) => setBcMessage(e.target.value)}
                placeholder="বার্তা লিখুন *"
                className={`${ADMIN_INPUT_CLS} !min-h-[96px] p-3`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bcSegment}
                  onChange={(e) => setBcSegment(e.target.value as BroadcastSegment)}
                  className={`${ADMIN_INPUT_CLS} !w-auto !text-xs font-semibold`}
                >
                  <option value="all">সব ক্লাব</option>
                  <option value="trial">শুধু ট্রায়াল ক্লাব</option>
                  <option value="expiring">মেয়াদ শেষ হতে চলেছে</option>
                  <option value="plan">নির্দিষ্ট প্ল্যান</option>
                </select>
                {bcSegment === 'plan' && (
                  <select
                    value={bcPlanId}
                    onChange={(e) => setBcPlanId(e.target.value)}
                    className={`${ADMIN_INPUT_CLS} !w-auto !text-xs font-semibold`}
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {getPlanNameBn(p.name || p.id)}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-2.5 py-1 text-xs text-[#47635A] dark:border-white/12 dark:bg-[#07121B] dark:text-slate-300">
                  <span className="shrink-0 font-semibold">শিডিউল তারিখ:</span>
                  <div className="w-36">
                    <BanglaDateInput
                      value={bcSchedDate}
                      onChange={setBcSchedDate}
                      placeholder="দিন-মাস-বছর"
                    />
                  </div>
                  <div className="w-32">
                    <BanglaTimeInput
                      value={bcSchedTime || '09:00'}
                      onChange={setBcSchedTime}
                      ariaLabel="শিডিউল সময়"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!bcTitle.trim() || !bcMessage.trim()}
                  onClick={() => setBcPreviewOpen(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300 dark:hover:bg-white/[0.1]"
                >
                  <Eye className="h-4 w-4" /> প্রিভিউ দেখুন
                </button>
                <button
                  type="submit"
                  disabled={bcSubmitting || !bcTitle.trim() || !bcMessage.trim()}
                  className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46] disabled:opacity-50"
                >
                  {bcSubmitting ? 'সংরক্ষণ হচ্ছে…' : bcSchedDate ? 'শিডিউল করুন' : 'ঘোষণা প্রকাশ করুন'}
                </button>
              </div>
            </form>

            <section className="space-y-2.5">
              <h2 className="text-sm font-bold text-[#072B22] dark:text-white">
                ব্রডকাস্ট ইতিহাস ({loading.broadcasts ? '…' : toBanglaDigits(broadcasts.length)})
              </h2>
              {loading.broadcasts ? (
                <SkeletonCards count={3} />
              ) : broadcasts.length === 0 ? (
                <AdminEmptyState
                  icon={Megaphone}
                  title="এখনো কোনো প্ল্যাটফর্ম ব্রডকাস্ট প্রকাশ করা হয়নি"
                  description="উপরের ফর্ম থেকে সব ক্লাব বা নির্দিষ্ট গ্রুপে ঘোষণা পাঠাতে পারবেন।"
                />
              ) : (
                broadcasts.map((b) => {
                  const delivered = Math.max(0, Number(b.deliveredCount || 0));
                  const reads = Math.max(0, Number(b.readCount || 0));
                  const readPct = delivered > 0 ? Math.min(100, Math.round((reads / delivered) * 100)) : 0;
                  const targetLabel =
                    b.segment === 'plan'
                      ? `প্ল্যান: ${getPlanNameBn(plans.find((p) => p.id === b.targetPlanId)?.name || b.targetPlanId)}`
                      : SEGMENT_BN[b.segment] || b.segment;
                  return (
                    <AdminCard key={b.id} className="space-y-2.5 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-sm font-bold text-[#10231C] dark:text-white">{b.title}</span>
                          <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-slate-400">
                            লক্ষ্য: {targetLabel} · {b.createdByName || 'সুপার অ্যাডমিন'} · {formatBnDateTime(b.createdAt)}
                          </p>
                          {b.scheduledFor && (
                            <p className="mt-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              নির্ধারিত প্রকাশ: {formatBnDateTime(b.scheduledFor)}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggleBroadcastActive(b)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                            b.active
                              ? 'bg-emerald-50 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                          }`}
                        >
                          {b.active ? 'চালু (বন্ধ করুন)' : 'বন্ধ (চালু করুন)'}
                        </button>
                      </div>
                      <p className="leading-relaxed text-[#47635A] dark:text-slate-300">{b.message}</p>
                      <div className="space-y-1.5 border-t border-[#10231C]/8 pt-2.5 dark:border-white/8">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#064E3B] tabular-nums dark:text-emerald-300">
                          <span>প্রাপ্য ক্লাব: {toBanglaDigits(delivered)} · পড়েছেন: {toBanglaDigits(reads)}</span>
                          <span className="text-[#47635A] dark:text-slate-400">পড়ার হার: {toBanglaDigits(readPct)}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[#F3F7F5] dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#059669] to-emerald-400 transition-all"
                            style={{ width: `${readPct}%` }}
                          />
                        </div>
                      </div>
                    </AdminCard>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* 7. LANDING, SEO & APP SETTINGS TAB */}
        {tab === 'settings' && (
          <div className="space-y-4">
            <div className={`${ADMIN_CARD_CLS} flex flex-wrap items-center gap-1.5 p-1.5`}>
              {(
                [
                  ['all', 'সব সেকশন'],
                  ['landing', 'ল্যান্ডিং নিয়ন্ত্রণ'],
                  ['seo', 'SEO ও OG'],
                  ['app', 'অ্যাপ ও সাপোর্ট'],
                  ['preview', 'লাইভ প্রিভিউ'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSettingsSubTab(id)}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                    settingsSubTab === id
                      ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                      : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {(settingsSubTab === 'all' || settingsSubTab === 'preview') && (
              <LandingLivePreviewPane
                draft={settingsDraft}
                logoUrl={platformLogoUrl}
                heroBannerUrl={platformHeroBannerUrl}
              />
            )}

            {/* Primary Super Admin & Setup Lock Card */}
            {settingsSubTab === 'all' && (() => {
              const primaryAdmin = adminEmails.find((a) => a.isOwner) || adminEmails[0] || null;
              const maskedOwner = primaryAdmin
                ? maskEmail(primaryAdmin.email)
                : firebaseUser?.email
                  ? maskEmail(firebaseUser.email)
                  : '—';
              const activeAdminCount = adminEmails.filter((a) => a.active).length;
              return (
                <AdminCard className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
                        <ShieldCheck className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
                        <span>প্রথম সুপার অ্যাডমিন ও সেটআপ অবস্থা</span>
                      </h2>
                      <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                        প্রথম সুপার অ্যাডমিন সেটআপ সম্পন্ন হয়েছে এবং স্থায়ীভাবে বন্ধ রয়েছে। নতুন স্টাফ শুধু অনুমোদিত অ্যাডমিন প্যানেলের ভেতর থেকে যোগ করা যাবে।
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                      <Lock className="h-3.5 w-3.5" />
                      সেটআপ স্থায়ীভাবে বন্ধ
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-2xl border border-[#10231C]/10 bg-[#F6FAF8] p-3 text-xs dark:border-white/8 dark:bg-white/[0.04]">
                      <p className="text-[#47635A] dark:text-slate-400">প্রথম সুপার অ্যাডমিন ইমেইল</p>
                      <p className="mt-1 font-bold text-[#064E3B] dark:text-emerald-300">{maskedOwner}</p>
                    </div>
                    <div className="rounded-2xl border border-[#10231C]/10 bg-[#F6FAF8] p-3 text-xs dark:border-white/8 dark:bg-white/[0.04]">
                      <p className="text-[#47635A] dark:text-slate-400">সেটআপ সম্পন্ন</p>
                      <p className="mt-1 font-bold text-[#10231C] dark:text-white">
                        {formatBnDate(superAdminBootstrap?.initializedAt || primaryAdmin?.createdAt)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#10231C]/10 bg-[#F6FAF8] p-3 text-xs dark:border-white/8 dark:bg-white/[0.04]">
                      <p className="text-[#47635A] dark:text-slate-400">সক্রিয় সুপার অ্যাডমিন</p>
                      <p className="mt-1 font-bold text-[#10231C] tabular-nums dark:text-white">
                        {loading.admins ? '…' : `${toBanglaDigits(activeAdminCount)} জন`}
                      </p>
                    </div>
                  </div>
                </AdminCard>
              );
            })()}

            {/* Section 1: Landing page ON/OFF card (with explicit re-lock + auto re-lock on tab leave + sticky Save) */}
            {(settingsSubTab === 'all' || settingsSubTab === 'landing') && (
            <form onSubmit={handleSaveLandingSettings} className={`${ADMIN_CARD_CLS} space-y-3 p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#072B22] dark:text-white">ল্যান্ডিং পেজ নিয়ন্ত্রণ (ON/OFF)</h2>
                  <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                    বন্ধ করলে পাবলিক হোমপেজে পরিচ্ছন্ন বাংলা “শীঘ্রই আসছে” ও লগইন পেজ দেখাবে; ক্লাবগুলোর লগইন চালু থাকবে। ট্যাব পরিবর্তন করলে সুইচটি স্বয়ংক্রিয়ভাবে পুনরায় লক হবে।
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    settingsDraft.landingEnabled
                      ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                  }`}
                >
                  {settingsDraft.landingEnabled ? 'চালু (পাবলিক)' : 'বন্ধ (শুধু লগইন)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/12 bg-[#F6FAF8] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                {!landingUnlock ? (
                  <>
                    <div className="flex items-center gap-2 text-xs text-[#47635A] dark:text-slate-300">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>নিরাপত্তার জন্য সুইচটি লক করা আছে। পরিবর্তন করতে আনলক করুন।</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLandingUnlock(true)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      <Unlock className="h-3.5 w-3.5" /> আনলক করুন
                    </button>
                  </>
                ) : (
                  <>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-[#10231C] dark:text-white">
                      <input
                        type="checkbox"
                        checked={settingsDraft.landingEnabled}
                        onChange={(e) => setSettingsDraft((p) => ({ ...p, landingEnabled: e.target.checked }))}
                        className="h-4 w-4 accent-[#059669]"
                      />
                      <span>পাবলিক ল্যান্ডিং পেজ চালু রাখুন</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setLandingUnlock(false)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#47635A] hover:bg-slate-100 dark:border-white/12 dark:bg-white/[0.08] dark:text-slate-200"
                    >
                      <Lock className="h-3.5 w-3.5" /> পুনরায় লক করুন
                    </button>
                  </>
                )}
              </div>

              {!settingsDraft.landingEnabled && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">বন্ধ অবস্থার শিরোনাম</label>
                    <input
                      type="text"
                      value={settingsDraft.landingOffTitle}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingOffTitle: e.target.value }))}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">বন্ধ অবস্থার বার্তা</label>
                    <input
                      type="text"
                      value={settingsDraft.landingOffMessage}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingOffMessage: e.target.value }))}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                </div>
              )}

              {/* Sell Mode & Pricing Visibility Controls */}
              <div className="space-y-3 border-t border-[#10231C]/10 pt-4 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#072B22] dark:text-white">বিক্রয় মোড ও প্রাইসিং নিয়ন্ত্রণ</h3>
                    <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                      এখন বন্ধ রাখলে ল্যান্ডিং পেজে কোনো কেনাকাটা বা প্রাইসিং চাপ দেখাবে না — সবাই সম্পূর্ণ ফ্রি ব্যবহার করবে। ক্লাব সদস্যদের জন্য সবসময় ফ্রি।
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      settingsDraft.sellModeEnabled && settingsDraft.pricingVisible
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                        : 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                    }`}
                  >
                    {settingsDraft.sellModeEnabled
                      ? settingsDraft.pricingVisible
                        ? 'বিক্রয় চালু · প্যাকেজ দৃশ্যমান'
                        : 'বিক্রয় চালু · প্যাকেজ লুকানো'
                      : 'সম্পূর্ণ ফ্রি ও উন্মুক্ত'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#10231C]/12 bg-[#F6FAF8] p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.04]">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsDraft.sellModeEnabled)}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          sellModeEnabled: e.target.checked,
                          pricingVisible: e.target.checked ? p.pricingVisible : false,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-[#059669]"
                    />
                    <span>
                      <span className="block font-bold text-[#10231C] dark:text-white">বিক্রয় মোড চালু করুন (Sell Mode)</span>
                      <span className="mt-0.5 block text-[11px] text-[#47635A] dark:text-slate-400">
                        চালু করলে ক্লাব মালিকদের জন্য কেনা/প্যাকেজ মোড সক্রিয় করা যাবে।
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 rounded-2xl border border-[#10231C]/12 bg-[#F6FAF8] p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.04] ${
                      settingsDraft.sellModeEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!settingsDraft.sellModeEnabled}
                      checked={Boolean(settingsDraft.sellModeEnabled && settingsDraft.pricingVisible)}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, pricingVisible: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#059669]"
                    />
                    <span>
                      <span className="block font-bold text-[#10231C] dark:text-white">ল্যান্ডিং পেজে প্যাকেজ দেখান</span>
                      <span className="mt-0.5 block text-[11px] text-[#47635A] dark:text-slate-400">
                        শুধু বিক্রয় মোড চালু থাকলেই প্যাকেজ ও মূল্য তালিকা পাবলিক পেজে দেখাবে।
                      </span>
                    </span>
                  </label>
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#10231C]/12 bg-[#F6FAF8] p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.04]">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.facebookLoginEnabled)}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, facebookLoginEnabled: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 accent-[#1877F2]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#10231C] dark:text-white">
                        Facebook লগইন চালু করুন (Firebase Auth)
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          settingsDraft.facebookLoginEnabled
                            ? 'bg-blue-100 text-[#1877F2] dark:bg-blue-500/20 dark:text-blue-200'
                            : 'bg-slate-200/80 text-[#47635A] dark:bg-white/10 dark:text-slate-300'
                        }`}
                      >
                        {settingsDraft.facebookLoginEnabled ? 'চালু' : 'বন্ধ'}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[#47635A] dark:text-slate-400">
                      ডিফল্টভাবে লুকানো থাকে (শুধু Google দেখায়)। চালু করলে লগইন ও নিবন্ধন পেজে Google-এর পাশে
                      Facebook আইকন বাটন দেখাবে। সফল লগইনের জন্য{' '}
                      <strong>Firebase Console → Authentication → Sign-in method → Facebook</strong>{' '}
                      সক্রিয় করে Meta App ID ও App Secret যুক্ত থাকতে হবে।
                    </span>
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/12 bg-[#F6FAF8] p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.04]">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[#10231C] dark:text-white">
                      প্রতি ব্যবহারকারী সর্বোচ্চ ক্লাব তৈরির সীমা
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-slate-400">
                      ডিফল্ট ১টি। অ্যাডমিন চাইলে যেকোনো সময় বাড়িয়ে একাধিক ক্লাব খোলার অনুমতি দিতে পারবেন।
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={settingsDraft.maxClubsPerOwner ?? 1}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          maxClubsPerOwner: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                        }))
                      }
                      className="min-h-[40px] w-20 rounded-xl border border-[#10231C]/15 bg-white px-3 text-center text-sm font-bold tabular-nums text-[#10231C] dark:border-white/15 dark:bg-[#0D241B] dark:text-white"
                    />
                    <span className="text-[11px] font-semibold text-[#47635A] dark:text-slate-300">টি ক্লাব</span>
                  </div>
                </div>

                {/* Public Demo Mode Controls */}
                <div className="space-y-3 rounded-2xl border border-[#059669]/25 bg-[#F6FAF8] p-3.5 text-xs dark:border-emerald-400/20 dark:bg-white/[0.04]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#10231C] dark:text-white">পাবলিক ডেমো মোড</span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          settingsDraft.demoEnabled !== false
                            ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-slate-200/80 text-[#47635A] dark:bg-white/10 dark:text-slate-300'
                        }`}
                      >
                        {settingsDraft.demoEnabled !== false ? 'চালু' : 'বন্ধ'}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#10231C] dark:text-white">
                        <input
                          type="checkbox"
                          checked={settingsDraft.demoEnabled !== false}
                          onChange={(e) =>
                            setSettingsDraft((p) => ({ ...p, demoEnabled: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#059669]"
                        />
                        <span>চালু</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      maxLength={80}
                      value={settingsDraft.demoClubName ?? 'ডেমো ক্লাব'}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({ ...p, demoClubName: e.target.value }))
                      }
                      placeholder="ডেমো ক্লাব"
                      aria-label="ডেমো ক্লাবের নাম"
                      className="min-h-[40px] flex-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm font-semibold text-[#10231C] dark:border-white/15 dark:bg-[#0D241B] dark:text-white"
                    />
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const url = `${window.location.origin}/demo`;
                          void copyTextSafe(url).then((ok) => {
                            notify(
                              ok ? 'success' : 'error',
                              ok ? 'ডেমো লিংক কপি হয়েছে।' : 'কপি করা যায়নি।',
                            );
                          });
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-slate-50 dark:border-white/15 dark:bg-[#0D241B] dark:text-white"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>ডেমো লিংক কপি করুন</span>
                      </button>
                      <a
                        href={buildWhatsAppShareUrl(
                          `${settingsDraft.demoClubName || 'ডেমো ক্লাব'} — লাইভ ডেমো দেখুন: ${window.location.origin}/demo`,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="WhatsApp-এ ডেমো লিংক শেয়ার করুন"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#16A34A]/30 bg-white px-3 text-xs font-bold text-[#16A34A] hover:bg-emerald-50 dark:border-emerald-400/25 dark:bg-[#0D241B] dark:text-emerald-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        disabled={savingSection === 'landing'}
                        onClick={() => void handleResetDemo()}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-slate-50 disabled:opacity-60 dark:border-white/15 dark:bg-[#0D241B] dark:text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>ডেমো রিসেট</span>
                      </button>
                      <a
                        href="/demo"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>দেখুন</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Hero Banner Upload & Reset */}
              <div className="space-y-3 border-t border-[#10231C]/10 pt-4 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#072B22] dark:text-white">ল্যান্ডিং হিরো ব্যানার</h3>
                    <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                      মালিক-অনুমোদিত ডিফল্ট ব্যানার চালু আছে; চাইলে যেকোনো সময় নতুন ব্যানার আপলোড করতে পারেন।
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#065F46]/25 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <Upload className="h-3.5 w-3.5" />
                      <span>নতুন ব্যানার আপলোড</span>
                      <input type="file" accept="image/*" onChange={handleHeroBannerUpload} className="hidden" />
                    </label>
                    {platformSettings.hasHeroBanner && (
                      <button
                        type="button"
                        onClick={handleHeroBannerReset}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#47635A] hover:bg-slate-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        ডিফল্টে ফিরুন
                      </button>
                    )}
                  </div>
                </div>
                <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-[#F6FAF8] dark:border-white/10 dark:bg-white/[0.04]">
                  <img
                    src={platformHeroBannerUrl || defaultHeroBanner}
                    alt="বর্তমান হিরো ব্যানার"
                    className="aspect-[16/7] w-full max-w-xl object-cover"
                  />
                </div>
              </div>

              {/* Editable Landing Copy & UI Updates */}
              <div className="space-y-3 border-t border-[#10231C]/10 pt-4 dark:border-white/10">
                <h3 className="text-sm font-bold text-[#072B22] dark:text-white">ল্যান্ডিং কনটেন্ট ও আপডেট বার্তা</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      হিরো উপ-শিরোনাম (Eyebrow)
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.landingHeroEyebrow}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingHeroEyebrow: e.target.value }))}
                      placeholder={DEFAULT_PLATFORM_SETTINGS.landingHeroEyebrow}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      প্রধান বাটনের লেখা (CTA)
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.landingHeroCtaLabel}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingHeroCtaLabel: e.target.value }))}
                      placeholder={DEFAULT_PLATFORM_SETTINGS.landingHeroCtaLabel}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      সদস্যদের ফ্রি প্রতিশ্রুতি বার্তা
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.landingMemberFreeNote}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingMemberFreeNote: e.target.value }))}
                      placeholder={DEFAULT_PLATFORM_SETTINGS.landingMemberFreeNote}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      ঐচ্ছিক ঘোষণা / আপডেট ব্যানার (খালি রাখলে দেখাবে না)
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.landingUpdateNote}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingUpdateNote: e.target.value }))}
                      placeholder="যেমন: নতুন সংস্করণ চালু — এখন প্রতিটি ক্লাবের জন্য আলাদা নিরাপদ কর্মক্ষেত্র।"
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      পরিচিতি অংশের শিরোনাম
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.landingAboutTitle}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingAboutTitle: e.target.value }))}
                      placeholder={DEFAULT_PLATFORM_SETTINGS.landingAboutTitle}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      পরিচিতি অংশের বিস্তারিত বিবরণ
                    </label>
                    <textarea
                      rows={3}
                      value={settingsDraft.landingAboutBody}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingAboutBody: e.target.value }))}
                      placeholder={DEFAULT_PLATFORM_SETTINGS.landingAboutBody}
                      className={`${ADMIN_INPUT_CLS} !text-xs leading-relaxed`}
                    />
                  </div>
                </div>
              </div>

              {/* Editable Landing Counter Strip Stats */}
              <div className="space-y-3 border-t border-[#10231C]/10 pt-4 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#072B22] dark:text-white">ল্যান্ডিং পরিসংখ্যান কাউন্টার</h3>
                    <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                      ল্যান্ডিং পেজের কাউন্টার স্ট্রিপে যে ৪টি বাস্তব সংখ্যা দেখানো হবে।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettingsDraft((p) => ({
                        ...p,
                        landingStatClubs: clubs.length,
                        landingStatMembers: clubs.reduce((sum, c) => sum + (Number(c.memberCount) || 0), 0),
                      }))
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#065F46]/25 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>লাইভ ক্লাব ও সদস্য বসান</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      ক্লাব সংখ্যা
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsDraft.landingStatClubs ?? 0}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({ ...p, landingStatClubs: Math.max(0, Number(e.target.value) || 0) }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      মোট সদস্য
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsDraft.landingStatMembers ?? 0}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({ ...p, landingStatMembers: Math.max(0, Number(e.target.value) || 0) }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      মোট লেনদেন
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsDraft.landingStatTransactions ?? 0}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          landingStatTransactions: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                      অনুষ্ঠান ও ম্যাচ
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsDraft.landingStatEvents ?? 0}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({ ...p, landingStatEvents: Math.max(0, Number(e.target.value) || 0) }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs tabular-nums`}
                    />
                  </div>
                </div>
              </div>

              {settingsSubTab === 'landing' ? (
                <AdminStickySaveBar
                  label="ল্যান্ডিং পেজ নিয়ন্ত্রণ সংরক্ষণে প্রস্তুত"
                  busy={savingSection === 'landing'}
                  buttonText="ল্যান্ডিং সেটিংস সংরক্ষণ করুন"
                />
              ) : (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSection === 'landing'}
                    className="tap-scale min-h-[44px] rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46] disabled:opacity-60"
                  >
                    {savingSection === 'landing' ? 'সংরক্ষণ হচ্ছে…' : 'ল্যান্ডিং সেটিংস সংরক্ষণ করুন'}
                  </button>
                </div>
              )}
            </form>
            )}

            {/* Section 2: SEO, Brand Assets, Canonical Saved Value & OG Preview */}
            {(settingsSubTab === 'all' || settingsSubTab === 'seo') && (
            <form onSubmit={handleSaveSeoSettings} className={`${ADMIN_CARD_CLS} space-y-4 p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
                    <Globe className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
                    <span>SEO, OG ছবি ও Favicon</span>
                  </h2>
                  <p className="text-xs text-[#47635A] dark:text-slate-300/80">
                    সংরক্ষণের পর পেজ রিলোড করলে ভিউ-সোর্স ও সার্চ ইঞ্জিনে আপডেট দেখাবে।
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                  >
                    sitemap.xml <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href="/robots.txt"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                  >
                    robots.txt <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">SEO পেজ টাইটেল</label>
                  <input
                    type="text"
                    value={settingsDraft.seoTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoTitle: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">Canonical URL</label>
                  <input
                    type="url"
                    value={settingsDraft.canonicalUrl}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, canonicalUrl: e.target.value }))}
                    placeholder="https://clubmanager-bd.web.app"
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                  <p className="mt-1 break-all text-[11px] text-[#47635A] dark:text-slate-400">
                    সংরক্ষিত মান:{' '}
                    <strong className="text-[#065F46] dark:text-emerald-300">
                      {platformSettings.canonicalUrl?.trim() || 'নির্ধারিত নয় (ডিফল্ট সাইট URL ব্যবহৃত হচ্ছে)'}
                    </strong>
                  </p>
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">Meta Description</label>
                  <textarea
                    rows={2}
                    value={settingsDraft.seoDescription}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoDescription: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !min-h-[72px] p-3 !text-xs`}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">Keywords (কমা দিয়ে আলাদা করুন)</label>
                  <input
                    type="text"
                    value={settingsDraft.seoKeywords}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoKeywords: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-[#F6FAF8] p-3 dark:border-white/8 dark:bg-white/[0.04]">
                  <div className="flex items-center gap-2.5">
                    {platformFaviconUrl || platformLogoUrl ? (
                      <img
                        src={platformFaviconUrl || platformLogoUrl || ''}
                        alt="Favicon"
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-lg border border-emerald-200 object-cover dark:border-emerald-400/30"
                      />
                    ) : (
                      <BrandMark size="sm" />
                    )}
                    <div className="text-xs">
                      <p className="font-bold text-[#10231C] dark:text-white">লোগো ও Favicon</p>
                      <p className="text-[#47635A] dark:text-slate-400">লোগো থেকে ট্যাব সাইজ Favicon তৈরি হয়</p>
                    </div>
                  </div>
                  <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300"
                  >
                    <Upload className="h-3.5 w-3.5" /> আপলোড
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-[#F6FAF8] p-3 dark:border-white/8 dark:bg-white/[0.04]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {platformOgImageUrl ? (
                      <img
                        src={platformOgImageUrl}
                        alt="OG"
                        referrerPolicy="no-referrer"
                        className="h-10 w-16 rounded-lg border border-emerald-200 object-cover dark:border-emerald-400/30"
                      />
                    ) : (
                      <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                        OG
                      </div>
                    )}
                    <div className="min-w-0 text-xs">
                      <p className="truncate font-bold text-[#10231C] dark:text-white">OG শেয়ার ছবি</p>
                      <p className="truncate text-[#47635A] dark:text-slate-400">১২০০×৬৩০ অনুপাত সুপারিশকৃত</p>
                    </div>
                  </div>
                  <input ref={ogInputRef} type="file" accept="image/*" className="hidden" onChange={handleOgUpload} />
                  <button
                    type="button"
                    onClick={() => ogInputRef.current?.click()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300"
                  >
                    <Upload className="h-3.5 w-3.5" /> আপলোড
                  </button>
                </div>
              </div>

              {/* Live OG Social Share Preview */}
              <div className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-[#F6FAF8] p-4 dark:border-white/8 dark:bg-white/[0.03]">
                <p className="text-xs font-bold text-[#064E3B] dark:text-emerald-300">
                  সোশ্যাল শেয়ার প্রিভিউ (Facebook / WhatsApp OG Card)
                </p>
                <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#0B1722]">
                  {ogPreviewUrl ? (
                    <img
                      src={ogPreviewUrl}
                      alt={ogPreviewTitle}
                      referrerPolicy="no-referrer"
                      className="aspect-[1200/630] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[1200/630] w-full flex-col items-center justify-center bg-gradient-to-br from-[#022C22] to-[#059669] px-6 text-center text-white">
                      <BrandMark size="md" />
                      <p className="mt-2 text-base font-bold">{settingsDraft.appName || 'Club Manager'}</p>
                      <p className="mt-0.5 text-xs text-emerald-100">{settingsDraft.tagline}</p>
                    </div>
                  )}
                  <div className="border-t border-slate-100 p-3 dark:border-white/10">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#47635A] dark:text-slate-400">
                      {ogPreviewDomain}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sm font-bold text-[#10231C] dark:text-white">{ogPreviewTitle}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#47635A] dark:text-slate-300/80">{ogPreviewDesc}</p>
                  </div>
                </div>
              </div>

              {settingsSubTab === 'seo' ? (
                <AdminStickySaveBar
                  label="SEO ও OG সেটিংস সংরক্ষণে প্রস্তুত"
                  busy={savingSection === 'seo'}
                  buttonText="SEO সেটিংস সংরক্ষণ করুন"
                />
              ) : (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSection === 'seo'}
                    className="tap-scale min-h-[44px] rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46] disabled:opacity-60"
                  >
                    {savingSection === 'seo' ? 'সংরক্ষণ হচ্ছে…' : 'SEO সেটিংস সংরক্ষণ করুন'}
                  </button>
                </div>
              )}
            </form>
            )}

            {/* Section 3: Core App & Support Settings */}
            {(settingsSubTab === 'all' || settingsSubTab === 'app') && (
            <form onSubmit={handleSaveAppSettings} className={`${ADMIN_CARD_CLS} space-y-4 p-5`}>
              <h2 className="text-base font-bold text-[#072B22] dark:text-white">অ্যাপ পরিচিতি ও সাপোর্ট</h2>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">অ্যাপের নাম</label>
                  <input
                    type="text"
                    value={settingsDraft.appName}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, appName: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !min-h-[46px]`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">ট্যাগলাইন</label>
                  <input
                    type="text"
                    value={settingsDraft.tagline}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, tagline: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !min-h-[46px]`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">হিরো শিরোনাম</label>
                  <input
                    type="text"
                    value={settingsDraft.heroTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !min-h-[46px]`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">হিরো বিবরণ</label>
                  <input
                    type="text"
                    value={settingsDraft.heroSubtitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !min-h-[46px]`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">সাপোর্ট মোবাইল</label>
                  <input
                    type="text"
                    value={settingsDraft.supportMobile}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, supportMobile: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !min-h-[46px]`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">WhatsApp নম্বর</label>
                  <input
                    type="text"
                    value={settingsDraft.supportWhatsapp}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, supportWhatsapp: e.target.value }))}
                    className={`${ADMIN_INPUT_CLS} !min-h-[46px]`}
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-400/25 dark:bg-amber-500/10">
                <label className="flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-200">
                  <input
                    type="checkbox"
                    checked={settingsDraft.maintenanceMode}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                    className="accent-amber-600"
                  />
                  রক্ষণাবেক্ষণ মোড (সব ব্যবহারকারীর জন্য সাময়িক বিরতি)
                </label>
                <input
                  type="text"
                  value={settingsDraft.maintenanceMessage}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                  className={`${ADMIN_INPUT_CLS} !text-xs`}
                />
              </div>

              <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-400/25 dark:bg-emerald-500/10">
                <label className="flex items-center gap-2 text-sm font-bold text-[#065F46] dark:text-emerald-200">
                  <input
                    type="checkbox"
                    checked={settingsDraft.crossPromoEnabled}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoEnabled: e.target.checked }))}
                    className="accent-[#059669]"
                  />
                  ফ্রি ও ট্রায়াল ক্লাবে ক্রস-প্রোমো ব্যানার দেখান
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={settingsDraft.crossPromoTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoTitle: e.target.value }))}
                    placeholder="শিরোনাম"
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                  <input
                    type="text"
                    value={settingsDraft.crossPromoText}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoText: e.target.value }))}
                    placeholder="সংক্ষিপ্ত লেখা"
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                  <input
                    type="url"
                    value={settingsDraft.crossPromoLink}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoLink: e.target.value }))}
                    placeholder="https://..."
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                </div>
              </div>

              {settingsSubTab === 'app' ? (
                <AdminStickySaveBar
                  label="অ্যাপ পরিচিতি ও সাপোর্ট সেটিংস সংরক্ষণে প্রস্তুত"
                  busy={savingSection === 'app'}
                  buttonText="অ্যাপ সেটিংস সংরক্ষণ করুন"
                />
              ) : (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSection === 'app'}
                    className="tap-scale min-h-[44px] rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-xs font-bold text-white hover:from-[#047857] hover:to-[#065F46] disabled:opacity-60"
                  >
                    {savingSection === 'app' ? 'সংরক্ষণ হচ্ছে…' : 'অ্যাপ সেটিংস সংরক্ষণ করুন'}
                  </button>
                </div>
              )}
            </form>
            )}
          </div>
        )}

        {/* DEDICATED NEW TABS (Prompt 39) */}
        {tab === 'insights' && (
          <SuperAdminInsightsSection
            clubs={clubs}
            broadcasts={broadcasts}
            usersCount={users.length}
            paymentsCount={payments.length}
          />
        )}

        {(tab === 'churn' || tab === 'operations') && (
          <ChurnQueueSection
            clubs={clubs}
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
          <ModerationAndSupportSection
            mode="support"
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'club', targetId, targetName, reason)
            }
            onToast={notify}
          />
        )}

        {tab === 'moderation' && (
          <ModerationAndSupportSection
            mode="moderation"
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'club', targetId, targetName, reason)
            }
            onToast={notify}
          />
        )}

        {tab === 'coupons' && (
          <CouponManagerSection
            plans={plans}
            adminUid={firebaseUser?.uid || ''}
            onLogAudit={writeAudit}
            onToast={notify}
          />
        )}

        {tab === 'cms' && (
          <TestimonialFaqCmsSection
            adminUid={firebaseUser?.uid || ''}
            onLogAudit={(action, targetId, targetName, reason) =>
              writeAudit(action, 'settings', targetId, targetName, reason)
            }
            onToast={notify}
          />
        )}

        {tab === 'health' && (
          <SystemHealthSection
            clubsCount={clubs.length}
            usersCount={users.length}
            paymentsCount={payments.length}
            broadcastsCount={broadcasts.length}
            auditLogsCount={auditLogs.length}
          />
        )}

        {/* 8. SUPER ADMIN LOGIN & SECURITY TAB */}
        {tab === 'security' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold text-[#072B22] dark:text-white">লগইন ও নিরাপত্তা (সুপার অ্যাডমিন)</h1>
            <LoginSecuritySection onToast={notify} />
            <SuperAdminSessionsSection
              sessions={sessions}
              currentSessionId={currentSessionId}
              loadingSessions={loading.sessions}
              loginLogs={loginHistoryLogs}
              loadingLogs={loading.auditLogs}
              onRevokeSession={handleRevokeSession}
              onRefreshSessions={() => void fetchCollections(['sessions', 'auditLogs'], true)}
            />
          </div>
        )}
        <XadikFooter tone="dark" className="mt-8" />
      </main>

      {/* Broadcast Preview Modal */}
      {bcPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-[#10231C]/10 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">ব্রডকাস্ট প্রিভিউ</h2>
                <p className="text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                  লক্ষ্য: {SEGMENT_BN[bcSegment]} · সম্ভাব্য প্রাপক: <strong className="text-[#10231C] dark:text-slate-200">{toBanglaDigits(matchingBroadcastClubs.length)} টি ক্লাব</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBcPreviewOpen(false)}
                className="rounded-lg p-1 text-[#47635A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-[#ECFDF5] to-white p-4 shadow-sm dark:border-emerald-500/25 dark:from-emerald-500/15 dark:to-[#0D1C29]">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <Megaphone className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-[#059669] dark:text-emerald-300">প্ল্যাটফর্ম ঘোষণা</p>
                  <p className="mt-0.5 text-sm font-bold text-[#10231C] dark:text-white">{bcTitle.trim()}</p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#47635A] dark:text-slate-300">
                    {bcMessage.trim()}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={bcSubmitting}
                onClick={() => setBcPreviewOpen(false)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#47635A] hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
              >
                সম্পাদনা করুন
              </button>
              <button
                type="button"
                disabled={bcSubmitting}
                onClick={() => void publishBroadcast()}
                className="min-h-[42px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
              >
                {bcSubmitting ? 'প্রকাশ হচ্ছে…' : 'নিশ্চিত করে প্রকাশ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Club 360 Modal (SUMMARY ONLY — NO fund balances, NO chat, NO member private data!) */}
      {selectedClub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#10231C]/10 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">{selectedClub.nameBn}</h2>
                <p className="text-xs text-[#47635A] dark:text-slate-400">
                  {selectedClub.nameEn} · {selectedClub.district}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClub(null)}
                className="rounded-lg p-1 text-[#47635A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-[#065F46] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200">
              <strong>গোপনীয়তা সুরক্ষা:</strong> সুপার অ্যাডমিন ভিউতে শুধু সারাংশ দেখানো হয় (সদস্য সংখ্যা, প্ল্যান, পেমেন্ট ইতিহাস)। ক্লাবের তহবিল ব্যালেন্স, চ্যাট বা সদস্যদের ব্যক্তিগত তথ্য এখানে কখনো দেখানো হয় না।
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs tabular-nums text-[#47635A] dark:text-slate-300">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
                সদস্য: <strong className="text-[#10231C] dark:text-white">{toBanglaDigits(selectedClub.memberCount)} / {selectedClub.memberLimit >= 99999 ? 'আনলিমিটেড' : toBanglaDigits(selectedClub.memberLimit)}</strong>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
                অবস্থা: <strong className="text-[#10231C] dark:text-white">{SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(selectedClub)]}</strong>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
                তৈরি: <strong className="text-[#10231C] dark:text-white">{formatBnDate(selectedClub.createdAt)}</strong>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
                সর্বশেষ সক্রিয়: <strong className="text-[#10231C] dark:text-white">{formatBnDate(selectedClub.lastActiveAt)}</strong>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="অ্যাকশনের কারণ (অডিট লগে সংরক্ষিত হবে)"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
              />
              <div className="flex gap-2">
                <select
                  value={newClubDistrict}
                  onChange={(e) => setNewClubDistrict(e.target.value)}
                  aria-label="ক্লাবের জেলা"
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-2 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
                >
                  <option value="">জেলা নির্বাচন করুন</option>
                  {Object.entries(BD_DIVISIONS_DISTRICTS).map(([division, districts]) => (
                    <optgroup key={division} label={`${division} বিভাগ`}>
                      {districts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleChangeClubDistrict(selectedClub)}
                  className="rounded-xl border border-[#065F46]/25 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
                >
                  জেলা সংরক্ষণ
                </button>
              </div>
              <div className="flex gap-2">
                <select
                  value={newClubPlanId}
                  onChange={(e) => setNewClubPlanId(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-2 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getPlanNameBn(p.name || p.id)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleChangeClubPlan(selectedClub)}
                  className="rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#047857]"
                >
                  প্ল্যান পরিবর্তন
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(extendDays)}
                  onChange={(e) => setExtendDays(toEnglishDigits(e.target.value).replace(/\D/g, ''))}
                  placeholder="যেমন: ৩০"
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs tabular-nums text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => void handleExtendExpiry(selectedClub)}
                  className="rounded-xl bg-teal-700 px-3 text-xs font-bold text-white hover:bg-teal-800"
                >
                  মেয়াদ বাড়ান (দিন)
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleLifetimeFree(selectedClub)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-100 px-3 text-xs font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {selectedClub.lifetimeFree ? 'আজীবন ফ্রি বন্ধ' : 'আজীবন ফ্রি চালু'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewRole(ClubRole.PRESIDENT);
                    setImpersonatingClub(selectedClub);
                    setSelectedClub(null);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-950 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
                >
                  <Eye className="h-3.5 w-3.5" />
                  ভূমিকা ও ক্লাব প্রিভিউ
                </button>
                {!selectedClub.isOwnerClub && (
                  <button
                    type="button"
                    onClick={() => void handleToggleSuspend(selectedClub)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-rose-100 px-3 text-xs font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-200"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {selectedClub.suspended ? 'পুনরায় সক্রিয়' : 'স্থগিত করুন'}
                  </button>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
                  প্রাইভেট নোট (শুধু সুপার অ্যাডমিন)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={clubPrivateNote}
                    onChange={(e) => setClubPrivateNote(e.target.value)}
                    className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveClubNote(selectedClub)}
                    className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white hover:bg-[#065F46] dark:bg-emerald-600"
                  >
                    সংরক্ষণ
                  </button>
                </div>
              </div>

              {/* Club-specific payment history */}
              <div className="border-t border-slate-100 pt-3 dark:border-white/10">
                <p className="mb-2 text-xs font-bold text-[#064E3B] dark:text-emerald-300">পেমেন্ট ইতিহাস</p>
                {(() => {
                  const clubPays = payments.filter((p) => p.clubId === selectedClub.id);
                  if (clubPays.length === 0) {
                    return (
                      <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-[#47635A] dark:bg-white/[0.04] dark:text-slate-400">
                        কোনো পেমেন্ট রেকর্ড নেই।
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-1.5">
                      {clubPays.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#334B43] dark:bg-white/[0.04] dark:text-slate-300"
                        >
                          <span>
                            <strong className="text-[#10231C] dark:text-white">{p.planName}</strong> ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'}) ·{' '}
                            {PAYMENT_STATUS_BN[p.status] || p.status}
                          </span>
                          <span className="font-bold text-[#065F46] tabular-nums dark:text-emerald-300">
                            ৳{toBanglaDigits(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User Disable/Enable Modal */}
      {disableTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <form onSubmit={handleToggleUserDisabled} className="w-full max-w-md space-y-3 rounded-3xl border border-[#10231C]/10 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
            <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">
              {disableTarget.disabled ? 'ব্যবহারকারী পুনরায় সক্রিয় করুন' : 'ব্যবহারকারী বন্ধ করুন'}
            </h2>
            <p className="text-xs text-[#47635A] dark:text-slate-300">
              <strong className="text-[#10231C] dark:text-white">{disableTarget.name}</strong> ({disableTarget.email})
            </p>
            <input
              type="text"
              value={disableReason}
              onChange={(e) => setDisableReason(e.target.value)}
              placeholder={disableTarget.disabled ? 'কারণ (ঐচ্ছিক)' : 'বন্ধের কারণ লিখুন (বাধ্যতামূলক)'}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisableTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#47635A] dark:border-white/15 dark:text-slate-200"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white ${
                  disableTarget.disabled ? 'bg-[#059669]' : 'bg-rose-600'
                }`}
              >
                {disableTarget.disabled ? 'সক্রিয় করুন' : 'বন্ধ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Plan Editor / New Plan Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <form onSubmit={handleSavePlan} className="w-full max-w-md space-y-3 rounded-3xl border border-[#10231C]/10 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
            <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">
              {planModalMode === 'create' ? 'নতুন প্ল্যান' : 'প্ল্যান সম্পাদনা'}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">প্ল্যানের নাম</label>
              <input
                type="text"
                value={editingPlan.name || ''}
                onChange={(e) => setEditingPlan((p) => ({ ...p, name: e.target.value }))}
                placeholder="যেমন: Pro"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">সংক্ষিপ্ত বিবরণ</label>
              <input
                type="text"
                value={editingPlan.description || ''}
                onChange={(e) => setEditingPlan((p) => ({ ...p, description: e.target.value }))}
                placeholder="কার জন্য উপযোগী"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#47635A] dark:text-slate-300">মাসিক (৳)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.monthlyPrice ?? 0)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      monthlyPrice: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 0),
                    }))
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-2 text-xs tabular-nums text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#47635A] dark:text-slate-300">বার্ষিক (৳)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.yearlyPrice ?? 0)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      yearlyPrice: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 0),
                    }))
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-2 text-xs tabular-nums text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#47635A] dark:text-slate-300">সদস্য সীমা</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.memberLimit ?? 50)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      memberLimit: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 0),
                    }))
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-2 text-xs tabular-nums text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs text-[#10231C] dark:bg-white/[0.04] dark:text-slate-200">
              {(
                [
                  ['sms', 'SMS সুবিধা'],
                  ['onlinePayment', 'অনলাইন পেমেন্ট'],
                  ['tournament', 'টুর্নামেন্ট'],
                  ['galleryStorage', 'গ্যালারি স্টোরেজ'],
                  ['customSlug', 'নিজস্ব ক্লাব পেজ'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPlan.features?.[key])}
                    onChange={(e) =>
                      setEditingPlan((p) => ({
                        ...p,
                        features: {
                          sms: p?.features?.sms ?? false,
                          onlinePayment: p?.features?.onlinePayment ?? false,
                          tournament: p?.features?.tournament ?? true,
                          galleryStorage: p?.features?.galleryStorage ?? false,
                          customSlug: p?.features?.customSlug ?? true,
                          [key]: e.target.checked,
                        },
                      }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#10231C] dark:text-slate-200">
              <input
                type="checkbox"
                checked={editingPlan.isActive ?? true}
                onChange={(e) => setEditingPlan((p) => ({ ...p, isActive: e.target.checked }))}
              />
              প্ল্যান সক্রিয় রাখুন
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#47635A] dark:border-white/15 dark:text-slate-200"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-[#047857]"
              >
                সংরক্ষণ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Payment Activation Modal */}
      {manualPayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <form onSubmit={handleManualActivate} className="w-full max-w-md space-y-3 rounded-3xl border border-[#10231C]/10 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
            <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">ম্যানুয়াল পেমেন্ট অ্যাক্টিভেশন</h2>
            <select
              value={manualClubId}
              onChange={(e) => setManualClubId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
            >
              <option value="">ক্লাব নির্বাচন করুন</option>
              {clubs
                .filter((c) => !c.isOwnerClub)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameBn}
                  </option>
                ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={manualPlanId}
                onChange={(e) => setManualPlanId(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={manualCycle}
                onChange={(e) => setManualCycle(e.target.value as 'monthly' | 'yearly')}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
              >
                <option value="monthly">মাসিক</option>
                <option value="yearly">বার্ষিক</option>
              </select>
            </div>
            <input
              type="text"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="কারণ / রসিদ নম্বর লিখুন (বাধ্যতামূলক)"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualPayOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#47635A] dark:border-white/15 dark:text-slate-200"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-[#047857]"
              >
                সক্রিয় করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ctrl+K Command Palette */}
      <SuperAdminCommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        navItems={navItems}
        clubs={clubs}
        users={users}
        onSelectTab={(tabId) => setTab(tabId as AdminTab)}
        onSelectClub={(club) => {
          setSelectedClub(club);
          setClubPrivateNote(club.privateNote || '');
          setNewClubPlanId(club.planId);
          setNewClubDistrict(club.district || '');
          setActionReason('');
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
