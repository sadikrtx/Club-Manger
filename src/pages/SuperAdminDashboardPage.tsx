import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  MailCheck,
  Megaphone,
  Package,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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
import { BrandMark } from '../components/BrandMark';
import { LoginSecuritySection } from '../components/LoginSecuritySection';
import { SkeletonCards, SkeletonGrid } from '../components/SkeletonCards';
import {
  DASHBOARD_RANGE_OPTIONS,
  type DashboardDateRange,
  SuperAdminCharts,
  getRangeStartMs,
} from '../components/SuperAdminCharts';
import { SuperAdminSessionsSection } from '../components/SuperAdminSessionsSection';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { normalizeEmail } from '../lib/errors';
import { downloadCsv } from '../lib/export';
import { db } from '../lib/firebase';
import { BANGLA_MONTHS, toBanglaDigits } from '../lib/format';
import {
  compressImageToDataUrl,
  compressOgImageToDataUrl,
  generateFaviconFromLogo,
} from '../lib/image';
import { ROLE_META, isClubRole } from '../lib/roles';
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
import type { UserProfile } from '../types/club';

type AdminTab =
  | 'dashboard'
  | 'clubs'
  | 'users'
  | 'plans'
  | 'payments'
  | 'broadcast'
  | 'settings'
  | 'security';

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
  payverify: 'PayVerify',
};

const SEGMENT_BN: Record<BroadcastSegment, string> = {
  all: 'সব ক্লাব',
  trial: 'শুধু Trial ক্লাব',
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
  const hours = d.getHours();
  const mins = toBanglaDigits(String(d.getMinutes()).padStart(2, '0'));
  const period = hours >= 12 ? 'PM' : 'AM';
  const h12 = toBanglaDigits(hours % 12 || 12);
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}, ${h12}:${mins} ${period}`;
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
  const { firebaseUser, sendVerificationEmail, reloadAuthUser, logout } = useAuth();
  const {
    platformSettings,
    platformLogoUrl,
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
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [dashboardRange, setDashboardRange] = useState<DashboardDateRange>('30d');

  // Verification banner state
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyCheckBusy, setVerifyCheckBusy] = useState(false);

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
  }, [tab]);

  // Reset clubs page when filters change
  useEffect(() => {
    setClubPage(1);
  }, [clubSearch, clubFilter]);

  // Guard: refuse non-Super-Admins immediately
  useEffect(() => {
    if (superAdminReady && (!firebaseUser || !isSuperAdmin)) {
      navigate('/admin-login', { replace: true });
    }
  }, [superAdminReady, firebaseUser, isSuperAdmin, navigate]);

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

  if (!superAdminReady || !isSuperAdmin) {
    return null;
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
    setBcSubmitting(true);
    try {
      const ref = doc(collection(db, 'broadcasts'));
      await setDoc(ref, {
        id: ref.id,
        title: bcTitle.trim().slice(0, 120),
        message: bcMessage.trim().slice(0, 800),
        segment: bcSegment,
        targetPlanId: bcSegment === 'plan' ? bcPlanId : '',
        active: true,
        createdBy: firebaseUser?.uid || '',
        createdByName: firebaseUser?.displayName || 'Super Admin',
        deliveredCount,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        'ব্রডকাস্ট প্রকাশ',
        'broadcast',
        ref.id,
        bcTitle.trim(),
        `${SEGMENT_BN[bcSegment]} · ${deliveredCount} ক্লাব`,
      );
      setBcTitle('');
      setBcMessage('');
      setBcPreviewOpen(false);
      notify('success', `ঘোষণা প্রকাশিত হয়েছে (${toBanglaDigits(deliveredCount)} ক্লাব প্রাপ্য)।`);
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

  // Separate save handlers per settings section
  const handleSaveLandingSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSection('landing');
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          landingEnabled: settingsDraft.landingEnabled,
          landingOffTitle: settingsDraft.landingOffTitle.trim() || DEFAULT_PLATFORM_SETTINGS.landingOffTitle,
          landingOffMessage:
            settingsDraft.landingOffMessage.trim() || DEFAULT_PLATFORM_SETTINGS.landingOffMessage,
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
        settingsDraft.landingEnabled ? 'পাবলিক পেজ সক্রিয়' : 'শুধু লগইন মোড চালু',
      );
      await invalidateServerSeo();
      setLandingUnlock(false);
      notify('success', 'ল্যান্ডিং পেজ নিয়ন্ত্রণ সংরক্ষিত ও পুনরায় লক করা হয়েছে।');
    } catch {
      notify('error', 'ল্যান্ডিং সেটিংস সংরক্ষণ করা যায়নি।');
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

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; group: string }> = [
    { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard, group: 'ওভারভিউ' },
    { id: 'clubs', label: 'ক্লাব তালিকা', icon: Building2, group: 'পরিচালনা' },
    { id: 'users', label: 'ব্যবহারকারী ও টিম', icon: Users, group: 'পরিচালনা' },
    { id: 'plans', label: 'প্ল্যান', icon: Package, group: 'আয় ও বিলিং' },
    { id: 'payments', label: 'পেমেন্ট', icon: CreditCard, group: 'আয় ও বিলিং' },
    { id: 'broadcast', label: 'ব্রডকাস্ট', icon: Megaphone, group: 'প্ল্যাটফর্ম' },
    { id: 'settings', label: 'ল্যান্ডিং ও SEO', icon: Settings, group: 'প্ল্যাটফর্ম' },
    { id: 'security', label: 'লগইন ও নিরাপত্তা', icon: Lock, group: 'প্ল্যাটফর্ম' },
  ];

  const groups = ['ওভারভিউ', 'পরিচালনা', 'আয় ও বিলিং', 'প্ল্যাটফর্ম'];
  const chartBars = [
    { label: 'সক্রিয়', count: metrics.activeCount, color: 'bg-[#059669]' },
    { label: 'Trial', count: metrics.trialCount, color: 'bg-amber-500' },
    { label: 'আজীবন ফ্রি', count: metrics.lifetimeCount, color: 'bg-teal-600' },
    { label: 'মেয়াদ শেষ', count: metrics.expiredCount, color: 'bg-rose-500' },
    { label: 'স্থগিত', count: metrics.suspendedCount, color: 'bg-slate-500' },
  ];
  const maxBar = Math.max(1, ...chartBars.map((b) => b.count));

  const isDashboardLoading = loading.clubs || loading.users || loading.payments;
  const ogPreviewUrl = platformOgImageUrl || platformLogoUrl || '';
  const ogPreviewDomain = extractDomainLabel(
    settingsDraft.canonicalUrl || platformSettings.canonicalUrl || '',
  );
  const ogPreviewTitle =
    settingsDraft.seoTitle.trim() || DEFAULT_PLATFORM_SETTINGS.seoTitle;
  const ogPreviewDesc =
    settingsDraft.seoDescription.trim() || DEFAULT_PLATFORM_SETTINGS.seoDescription;

  return (
    <div className="relative z-10 min-h-dvh pb-24 lg:pb-10 lg:pl-[264px]">
      {/* Desktop Grouped Sidebar */}
      <aside className="fixed bottom-3 left-3 top-3 z-30 hidden w-[240px] flex-col rounded-[24px] border border-emerald-950/15 bg-gradient-to-b from-[#022C22] via-[#064E3B] to-[#065F46] p-4 text-white shadow-2xl lg:flex">
        <div className="flex items-center gap-2.5 border-b border-white/15 pb-3.5">
          <div className="rounded-xl bg-white p-1">
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-8 !w-8" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{platformSettings.appName}</p>
            <p className="flex items-center gap-1 text-[11px] text-emerald-200">
              <ShieldCheck className="h-3 w-3" /> সুপার অ্যাডমিন
            </p>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
          {groups.map((grp) => (
            <div key={grp}>
              <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200/70">
                {grp}
              </p>
              <div className="space-y-0.5">
                {navItems
                  .filter((i) => i.group === grp)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={`tap-scale flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[#064E3B] shadow-sm'
                            : 'text-emerald-50/85 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-3 space-y-2 border-t border-white/15 pt-3">
          <Link
            to="/"
            className="flex min-h-[38px] items-center justify-center rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
          >
            পাবলিক ল্যান্ডিং দেখুন
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500/20 text-xs font-bold text-rose-100 hover:bg-rose-500/30"
          >
            <LogOut className="h-4 w-4" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 rounded-b-[18px] bg-[#022C22] px-4 py-3 text-white shadow-md lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-300" />
          <span className="truncate text-sm font-bold">সুপার অ্যাডমিন · {platformSettings.appName}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleManualRefreshAll()}
            disabled={refreshing}
            className="rounded-xl bg-white/10 p-2 text-emerald-100"
            aria-label="তথ্য রিফ্রেশ"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-xl bg-white/10 p-2 text-rose-200"
            aria-label="লগআউট"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-4 lg:px-6 lg:pt-6">
        {/* Email Verification Reminder Banner until verified */}
        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold">ইমেইল যাচাই বাকি আছে — অ্যাকাউন্ট নিরাপত্তার জন্য যাচাই করুন</p>
                <p className="mt-0.5 text-amber-900">
                  <strong>{firebaseUser.email}</strong> ঠিকানায় যাচাই লিংক পাঠিয়ে লিংকে ক্লিক করুন এবং “অবস্থা যাচাই” চাপুন।
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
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
            </div>
          </div>
        )}

        {/* Load Error Banner with Retry */}
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleManualRefreshAll()}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              পুনরায় চেষ্টা করুন
            </button>
          </div>
        )}

        {toast && (
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46]'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 1. DASHBOARD HOME */}
        {tab === 'dashboard' && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold text-[#064E3B]">প্ল্যাটফর্ম ড্যাশবোর্ড</h1>
                <p className="text-xs text-[#47635A]">
                  সরাসরি রিয়েল ডেটা থেকে গণনা করা (কোনো ডেমো সংখ্যা নেই)।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#065F46]/12 bg-white/85 p-1">
                  {DASHBOARD_RANGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDashboardRange(opt.id)}
                      className={`min-h-[32px] whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                        dashboardRange === opt.id
                          ? 'bg-[#064E3B] text-white'
                          : 'text-[#47635A] hover:text-[#10231C]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void handleManualRefreshAll()}
                  disabled={refreshing}
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold text-[#065F46] hover:bg-emerald-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>রিফ্রেশ</span>
                </button>
              </div>
            </div>

            {isDashboardLoading ? (
              <SkeletonGrid count={4} />
            ) : (
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <article className="glass-surface rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">মোট ক্লাব</p>
                  <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#064E3B]">
                    {toBanglaDigits(metrics.totalClubs)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] tabular-nums">
                    নির্বাচিত সময়ে: +{toBanglaDigits(metrics.newInRange)} · এই মাসে: +{toBanglaDigits(metrics.newThisMonth)}
                  </p>
                </article>
                <article className="glass-surface rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">সক্রিয় / Trial / মেয়াদ শেষ</p>
                  <p className="mt-1 text-xl font-extrabold tabular-nums text-[#10231C]">
                    <span className="text-[#059669]">{toBanglaDigits(metrics.activeCount + metrics.lifetimeCount)}</span>
                    {' / '}
                    <span className="text-amber-600">{toBanglaDigits(metrics.trialCount)}</span>
                    {' / '}
                    <span className="text-rose-600">{toBanglaDigits(metrics.expiredCount)}</span>
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] tabular-nums">
                    স্থগিত: {toBanglaDigits(metrics.suspendedCount)}
                  </p>
                </article>
                <article className="glass-surface rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">মোট ব্যবহারকারী</p>
                  <p className="mt-1 text-3xl font-extrabold tabular-nums text-teal-800">
                    {toBanglaDigits(metrics.totalUsers)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] tabular-nums">
                    নির্বাচিত সময়ে: +{toBanglaDigits(metrics.newUsersInRange)} · সদস্য: {toBanglaDigits(metrics.totalMembers)}
                  </p>
                </article>
                <article className="glass-surface rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">Subscription আয়</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                    ৳{toBanglaDigits(metrics.totalIncome)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] tabular-nums">
                    নির্বাচিত সময়ে: ৳{toBanglaDigits(metrics.rangeIncome)} · অপেক্ষমাণ: {toBanglaDigits(metrics.pendingPayments)}
                  </p>
                </article>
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

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Real data status bar chart */}
              <section className="glass-surface rounded-[24px] p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                  <Activity className="h-4.5 w-4.5 text-[#059669]" />
                  <span>ক্লাব স্ট্যাটাস বিতরণ (বাস্তব ডেটা)</span>
                </h2>
                {loading.clubs ? (
                  <div className="mt-4 space-y-3 animate-pulse">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="space-y-1.5">
                        <div className="h-3 w-24 rounded bg-slate-200" />
                        <div className="h-3 w-full rounded-full bg-emerald-100/70" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {chartBars.map((b) => (
                      <div key={b.label} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-[#47635A]">
                          <span>{b.label}</span>
                          <span className="tabular-nums text-[#10231C]">{toBanglaDigits(b.count)}</span>
                        </div>
                        <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${b.color}`}
                            style={{ width: `${Math.round((b.count / maxBar) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Expiring in 7 days */}
              <section className="glass-surface rounded-[24px] p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                  <Clock className="h-4.5 w-4.5 text-amber-600" />
                  <span>
                    আগামী ৭ দিনে মেয়াদ শেষ ({loading.clubs ? '…' : toBanglaDigits(metrics.expiringIn7.length)})
                  </span>
                </h2>
                <div className="mt-3 space-y-2">
                  {loading.clubs ? (
                    <SkeletonCards count={2} />
                  ) : metrics.expiringIn7.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#47635A]">
                      আগামী ৭ দিনে কোনো ক্লাবের মেয়াদ শেষ হচ্ছে না।
                    </p>
                  ) : (
                    metrics.expiringIn7.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{c.nameBn}</p>
                          <p className="text-[#47635A]">
                            {c.presidentName} · {c.presidentMobile}
                          </p>
                        </div>
                        <span className="shrink-0 font-bold text-amber-800 tabular-nums">
                          {toBanglaDigits(getDaysRemaining(c) ?? 0)} দিন
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Recent Clubs */}
              <section className="glass-surface rounded-[24px] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#10231C]">সাম্প্রতিক ক্লাব</h2>
                  <button
                    type="button"
                    onClick={() => setTab('clubs')}
                    className="text-xs font-bold text-[#059669] hover:underline"
                  >
                    সব দেখুন
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {loading.clubs ? (
                    <SkeletonCards count={3} />
                  ) : metrics.recentClubs.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#47635A]">এখনো কোনো ক্লাব নিবন্ধিত হয়নি।</p>
                  ) : (
                    metrics.recentClubs.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#065F46]/8 bg-white/85 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{c.nameBn}</p>
                          <p className="truncate text-[#47635A]">
                            {c.district} · {c.planName}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold text-[#065F46]">
                          {SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(c)]}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Recent Users */}
              <section className="glass-surface rounded-[24px] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#10231C]">সাম্প্রতিক ব্যবহারকারী</h2>
                  <button
                    type="button"
                    onClick={() => setTab('users')}
                    className="text-xs font-bold text-[#059669] hover:underline"
                  >
                    সব দেখুন
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {loading.users ? (
                    <SkeletonCards count={3} />
                  ) : metrics.recentUsers.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#47635A]">এখনো কোনো ব্যবহারকারী নেই।</p>
                  ) : (
                    metrics.recentUsers.map((u) => (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#065F46]/8 bg-white/85 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{u.name || 'নাম নেই'}</p>
                          <p className="truncate text-[#47635A]">{u.email}</p>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#47635A] tabular-nums">
                          {formatBnDate(u.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* 2. CLUBS TAB */}
        {tab === 'clubs' && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <h1 className="text-xl font-bold text-[#064E3B]">
                ক্লাব ব্যবস্থাপনা ({loading.clubs ? '…' : toBanglaDigits(filteredClubs.length)})
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="ক্লাব, এলাকা বা সভাপতি খুঁজুন"
                    className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-9 pr-3 text-xs"
                  />
                </div>
                <select
                  value={clubFilter}
                  onChange={(e) => setClubFilter(e.target.value as typeof clubFilter)}
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                >
                  <option value="all">সব</option>
                  <option value="active">সক্রিয়</option>
                  <option value="trial">Trial</option>
                  <option value="expired">মেয়াদ শেষ</option>
                  <option value="suspended">স্থগিত</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportClubsCsv}
                  disabled={loading.clubs || filteredClubs.length === 0}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV এক্সপোর্ট</span>
                </button>
              </div>
            </div>

            {loading.clubs ? (
              <SkeletonCards count={4} />
            ) : filteredClubs.length === 0 ? (
              <div className="glass-surface rounded-[22px] p-8 text-center">
                <p className="text-sm font-bold text-[#10231C]">
                  {clubs.length === 0
                    ? 'এখনো কোনো ক্লাব নিবন্ধিত হয়নি'
                    : 'ফিল্টার বা অনুসন্ধানের সাথে কোনো ক্লাব মেলেনি'}
                </p>
                <p className="mt-1 text-xs text-[#47635A]">
                  {clubs.length === 0
                    ? 'নতুন ক্লাব নিবন্ধিত হলে এখানে দেখা যাবে।'
                    : 'অন্য কীওয়ার্ড দিয়ে খুঁজুন অথবা সব ফিল্টার রিসেট করুন।'}
                </p>
                {(clubSearch || clubFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setClubSearch('');
                      setClubFilter('all');
                    }}
                    className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                  >
                    ফিল্টার রিসেট করুন
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {paginatedClubs.map((c) => {
                    const st = getEffectiveClubStatus(c);
                    return (
                      <article key={c.id} className="glass-surface rounded-[22px] p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-base font-bold text-[#10231C]">{c.nameBn}</p>
                            <p className="text-xs text-[#47635A]">
                              {c.district} · {CLUB_TYPE_LABELS[c.clubType]} · /c/{c.slug}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              st === 'lifetime_free' || st === 'active'
                                ? 'bg-emerald-100 text-[#065F46]'
                                : st === 'trial'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {SUBSCRIPTION_STATUS_LABELS[st]}
                          </span>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#47635A] tabular-nums">
                          <span>
                            সভাপতি: <strong className="text-[#10231C]">{c.presidentName || '—'}</strong>
                          </span>
                          <span>
                            মোবাইল: <strong className="text-[#10231C]">{c.presidentMobile || c.mobile || '—'}</strong>
                          </span>
                          <span>
                            সদস্য: <strong className="text-[#10231C]">{toBanglaDigits(c.memberCount)} / {toBanglaDigits(c.memberLimit)}</strong>
                          </span>
                          <span>
                            প্ল্যান: <strong className="text-[#10231C]">{c.planName}</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClub(c);
                            setClubPrivateNote(c.privateNote || '');
                            setNewClubPlanId(c.planId);
                            setActionReason('');
                          }}
                          className="tap-scale mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                        >
                          <Eye className="h-4 w-4" />
                          <span>ক্লাব ৩৬০ ও অ্যাকশন</span>
                        </button>
                      </article>
                    );
                  })}
                </div>

                {totalClubPages > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#065F46]/12 bg-white/85 px-4 py-3 text-xs">
                    <span className="font-semibold text-[#47635A] tabular-nums">
                      পৃষ্ঠা {toBanglaDigits(safeClubPage)} / {toBanglaDigits(totalClubPages)} · মোট {toBanglaDigits(filteredClubs.length)} টি ক্লাব
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeClubPage <= 1}
                        onClick={() => setClubPage((p) => Math.max(1, p - 1))}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#065F46]/15 bg-white px-3 font-bold text-[#065F46] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" /> আগের
                      </button>
                      <button
                        type="button"
                        disabled={safeClubPage >= totalClubPages}
                        onClick={() => setClubPage((p) => Math.min(totalClubPages, p + 1))}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#065F46]/15 bg-white px-3 font-bold text-[#065F46] disabled:opacity-40"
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
            <section className="glass-surface rounded-[24px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#064E3B]">
                    <ShieldCheck className="h-4.5 w-4.5 text-[#059669]" />
                    <span>সুপার অ্যাডমিন টিম (Allowlist)</span>
                  </h2>
                  <p className="text-xs text-[#47635A]">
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
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                />
                <input
                  type="text"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="স্টাফের নাম"
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46]"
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
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs"
                          >
                            <div>
                              <p className="font-bold text-[#064E3B]">{maskEmail(a.email)}</p>
                              <p className="text-[#47635A]">
                                {a.name || 'প্রথম সুপার অ্যাডমিন'} · প্রথম সুপার অ্যাডমিন (স্থায়ী ও সুরক্ষিত)
                              </p>
                            </div>
                            <span className="rounded-full bg-[#065F46] px-2.5 py-0.5 text-[11px] font-bold text-white">
                              মালিক
                            </span>
                          </div>
                        );
                      }
                      const isLastActive = a.active && activeAdminsCount <= 1;
                      return (
                        <div key={a.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/85 p-3 text-xs">
                          <div>
                            <p className="font-bold text-[#10231C]">{a.email}</p>
                            <p className="text-[#47635A]">
                              {a.name} · যোগ করেছেন: {a.addedBy.includes('@') ? maskEmail(a.addedBy) : 'প্রথম অ্যাডমিন'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={isSelf || isLastActive}
                            onClick={() => void handleToggleAdminEmail(a)}
                            className={`min-h-[34px] rounded-xl px-3 text-[11px] font-bold disabled:opacity-50 ${
                              a.active
                                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'bg-emerald-50 text-[#065F46] hover:bg-emerald-100'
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
            </section>

            {/* Platform Users */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-bold text-[#064E3B]">
                প্ল্যাটফর্ম ব্যবহারকারী ({loading.users ? '…' : toBanglaDigits(filteredUsers.length)})
              </h1>
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="নাম, ইমেইল বা ফোন খুঁজুন"
                className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs sm:w-64"
              />
            </div>

            {loading.users ? (
              <SkeletonCards count={4} />
            ) : (
              <div className="glass-surface overflow-x-auto rounded-[22px] p-3">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-[#065F46]/10 text-[#47635A]">
                    <tr>
                      <th className="p-2.5">নাম</th>
                      <th className="p-2.5">ইমেইল</th>
                      <th className="p-2.5">ক্লাব ও ভূমিকা</th>
                      <th className="p-2.5">অবস্থা</th>
                      <th className="p-2.5 text-right">পদক্ষেপ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-[#47635A]">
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
                          <tr key={u.uid}>
                            <td className="p-2.5 font-semibold text-[#10231C]">{u.name || '—'}</td>
                            <td className="p-2.5 text-[#47635A]">{u.email}</td>
                            <td className="p-2.5 text-[#47635A]">
                              {roleTags.length > 0 ? roleTags.join(', ') : '—'}
                            </td>
                            <td className="p-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 font-semibold ${
                                  u.disabled
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-emerald-50 text-[#065F46]'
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
                                      ? 'bg-emerald-100 text-[#065F46]'
                                      : 'bg-rose-50 text-rose-700'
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
            <section className="glass-surface rounded-[22px] p-4 space-y-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <h2 className="text-sm font-bold text-[#064E3B]">
                  সুপার অ্যাডমিন অডিট লগ ({loading.auditLogs ? '…' : toBanglaDigits(filteredAuditLogs.length)})
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-0 flex-1 sm:w-60 sm:flex-initial">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A]" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="অ্যাকশন, অ্যাডমিন বা লক্ষ্য খুঁজুন"
                      className="min-h-[38px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-8 pr-3 text-xs"
                    />
                  </div>
                  <select
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value as AuditFilterType)}
                    className="min-h-[38px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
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
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>অডিট CSV</span>
                  </button>
                </div>
              </div>

              {loading.auditLogs ? (
                <SkeletonCards count={3} />
              ) : filteredAuditLogs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#065F46]/20 p-6 text-center text-xs text-[#47635A]">
                  <p>কোনো অডিট লগ পাওয়া যায়নি।</p>
                  {(auditSearch || auditFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuditSearch('');
                        setAuditFilter('all');
                      }}
                      className="mt-2 font-bold text-[#059669] hover:underline"
                    >
                      ফিল্টার রিসেট করুন
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredAuditLogs.slice(0, 60).map((log) => (
                    <div key={log.id} className="rounded-xl border border-slate-100 bg-white/85 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-[#10231C]">
                          {log.action} · {log.targetName}
                        </span>
                        <span className="text-[11px] text-[#47635A] tabular-nums">
                          {AUDIT_CATEGORY_BN[log.targetType] || log.targetType} · {formatBnDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#47635A]">
                        করেছেন: {log.adminEmail || log.adminName} · বিবরণ: {log.reason || '—'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 4. PLANS TAB */}
        {tab === 'plans' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-bold text-[#064E3B]">সাবস্ক্রিপশন প্ল্যান</h1>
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
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-4 w-4" /> নতুন প্ল্যান
              </button>
            </div>
            <p className="text-xs text-[#47635A]">
              পরিবর্তন শুধু নতুন ক্রয়ে প্রযোজ্য হবে; বিদ্যমান সাবস্ক্রিপশন নবায়ন পর্যন্ত আগের শর্তে চলবে।
            </p>
            {!plansReady || loading.clubs ? (
              <SkeletonGrid count={3} />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {plans.map((p) => {
                  const subStats = planSubscribers[p.id] || { total: 0, active: 0, trial: 0 };
                  return (
                    <article key={p.id} className="glass-surface flex flex-col justify-between rounded-[22px] p-5">
                      <div>
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-bold text-[#10231C]">{p.name}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              p.isActive ? 'bg-emerald-100 text-[#065F46]' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {p.isActive ? 'সক্রিয়' : 'বন্ধ'}
                          </span>
                        </div>
                        <p className="mt-2 text-2xl font-extrabold text-[#064E3B] tabular-nums">
                          ৳{toBanglaDigits(p.monthlyPrice)}{' '}
                          <span className="text-xs font-normal text-[#47635A]">
                            / মাস · ৳{toBanglaDigits(p.yearlyPrice)} / বছর
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[#47635A] tabular-nums">
                          সদস্য সীমা: {toBanglaDigits(p.memberLimit)} জন
                        </p>
                        <div className="mt-3 rounded-xl border border-[#065F46]/10 bg-emerald-50/60 px-3 py-2 text-xs text-[#064E3B] tabular-nums">
                          <p className="font-bold">গ্রাহক ক্লাব: {toBanglaDigits(subStats.total)} টি</p>
                          <p className="text-[11px] text-[#47635A]">
                            সক্রিয়/ফ্রি: {toBanglaDigits(subStats.active)} · Trial: {toBanglaDigits(subStats.trial)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPlanModalMode('edit');
                          setEditingPlan({ ...p });
                        }}
                        className="mt-4 min-h-[40px] w-full rounded-xl border border-[#065F46]/20 bg-white text-xs font-bold text-[#065F46] hover:bg-emerald-50"
                      >
                        সম্পাদনা করুন
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. PAYMENTS TAB */}
        {tab === 'payments' && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h1 className="text-xl font-bold text-[#064E3B]">সাবস্ক্রিপশন পেমেন্ট</h1>
                <p className="text-xs text-[#47635A] tabular-nums">
                  {loading.payments ? (
                    'পেমেন্ট হিসাব লোড হচ্ছে…'
                  ) : (
                    <>
                      মোট নিশ্চিত আয়: <strong>৳{toBanglaDigits(metrics.totalIncome)}</strong>
                      {(paymentSearch || paymentStatusFilter !== 'all' || paymentProviderFilter !== 'all') && (
                        <> · ফিল্টারকৃত নিশ্চিত আয়: <strong>৳{toBanglaDigits(filteredConfirmedIncome)}</strong></>
                      )}
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A]" />
                  <input
                    type="text"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="ক্লাব বা প্ল্যান খুঁজুন"
                    className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-8 pr-3 text-xs"
                  />
                </div>
                <select
                  value={paymentStatusFilter}
                  onChange={(e) => setPaymentStatusFilter(e.target.value as typeof paymentStatusFilter)}
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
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
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                >
                  <option value="all">সব মাধ্যম</option>
                  <option value="manual">ম্যানুয়াল</option>
                  <option value="payverify">PayVerify</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportPaymentsCsv}
                  disabled={loading.payments || filteredPayments.length === 0}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualClubId(clubs.find((c) => !c.isOwnerClub)?.id || '');
                    setManualPayOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46]"
                >
                  <CheckCircle2 className="h-4 w-4" /> ম্যানুয়াল অ্যাক্টিভেশন
                </button>
              </div>
            </div>

            {loading.payments ? (
              <SkeletonCards count={4} />
            ) : (
              <div className="glass-surface overflow-x-auto rounded-[22px] p-3">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-[#065F46]/10 text-[#47635A]">
                    <tr>
                      <th className="p-2.5">ক্লাব</th>
                      <th className="p-2.5">প্ল্যান</th>
                      <th className="p-2.5">টাকা</th>
                      <th className="p-2.5">মাধ্যম</th>
                      <th className="p-2.5">অবস্থা</th>
                      <th className="p-2.5">তারিখ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[#47635A]">
                          <p>কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।</p>
                          {(paymentSearch || paymentStatusFilter !== 'all' || paymentProviderFilter !== 'all') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentSearch('');
                                setPaymentStatusFilter('all');
                                setPaymentProviderFilter('all');
                              }}
                              className="mt-2 font-bold text-[#059669] hover:underline"
                            >
                              ফিল্টার রিসেট করুন
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="p-2.5 font-semibold text-[#10231C]">{p.clubNameBn}</td>
                          <td className="p-2.5">
                            {p.planName} ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})
                          </td>
                          <td className="p-2.5 font-bold tabular-nums">৳{toBanglaDigits(p.amount)}</td>
                          <td className="p-2.5">{PROVIDER_BN[p.provider] || p.provider}</td>
                          <td className="p-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                p.status === 'confirmed'
                                  ? 'bg-emerald-100 text-[#065F46]'
                                  : p.status === 'pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {PAYMENT_STATUS_BN[p.status] || p.status}
                            </span>
                          </td>
                          <td className="p-2.5 tabular-nums">{formatBnDateTime(p.createdAt)}</td>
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
            <h1 className="text-xl font-bold text-[#064E3B]">প্ল্যাটফর্ম ব্রডকাস্ট</h1>
            <form onSubmit={handleSendBroadcast} className="glass-surface space-y-3 rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#47635A]">
                  সকল লক্ষ্য ক্লাবের হোম স্ক্রিনে ঘোষণাটি ব্যানার হিসেবে প্রদর্শিত হবে।
                </p>
                <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#065F46] tabular-nums">
                  সম্ভাব্য প্রাপক: {loading.clubs ? '…' : `${toBanglaDigits(matchingBroadcastClubs.length)} টি ক্লাব`}
                </span>
              </div>
              <input
                type="text"
                value={bcTitle}
                onChange={(e) => setBcTitle(e.target.value)}
                placeholder="ঘোষণার শিরোনাম *"
                className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <textarea
                rows={3}
                value={bcMessage}
                onChange={(e) => setBcMessage(e.target.value)}
                placeholder="বার্তা লিখুন *"
                className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bcSegment}
                  onChange={(e) => setBcSegment(e.target.value as BroadcastSegment)}
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                >
                  <option value="all">সব ক্লাব</option>
                  <option value="trial">শুধু Trial ক্লাব</option>
                  <option value="expiring">মেয়াদ শেষ হতে চলেছে</option>
                  <option value="plan">নির্দিষ্ট প্ল্যান</option>
                </select>
                {bcSegment === 'plan' && (
                  <select
                    value={bcPlanId}
                    onChange={(e) => setBcPlanId(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!bcTitle.trim() || !bcMessage.trim()}
                  onClick={() => setBcPreviewOpen(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-white px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50"
                >
                  <Eye className="h-4 w-4" /> প্রিভিউ দেখুন
                </button>
                <button
                  type="submit"
                  disabled={bcSubmitting || !bcTitle.trim() || !bcMessage.trim()}
                  className="min-h-[42px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                >
                  {bcSubmitting ? 'প্রকাশ হচ্ছে…' : 'ঘোষণা প্রকাশ করুন'}
                </button>
              </div>
            </form>

            <section className="space-y-2.5">
              <h2 className="text-sm font-bold text-[#064E3B]">
                ব্রডকাস্ট ইতিহাস ({loading.broadcasts ? '…' : toBanglaDigits(broadcasts.length)})
              </h2>
              {loading.broadcasts ? (
                <SkeletonCards count={3} />
              ) : broadcasts.length === 0 ? (
                <div className="glass-surface rounded-2xl p-6 text-center text-xs text-[#47635A]">
                  এখনো কোনো প্ল্যাটফর্ম ব্রডকাস্ট প্রকাশ করা হয়নি।
                </div>
              ) : (
                broadcasts.map((b) => {
                  const delivered = Math.max(0, Number(b.deliveredCount || 0));
                  const reads = Math.max(0, Number(b.readCount || 0));
                  const readPct = delivered > 0 ? Math.min(100, Math.round((reads / delivered) * 100)) : 0;
                  const targetLabel =
                    b.segment === 'plan'
                      ? `প্ল্যান: ${plans.find((p) => p.id === b.targetPlanId)?.name || b.targetPlanId}`
                      : SEGMENT_BN[b.segment] || b.segment;
                  return (
                    <article key={b.id} className="glass-surface rounded-2xl p-4 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-sm font-bold text-[#10231C]">{b.title}</span>
                          <p className="mt-0.5 text-[11px] text-[#47635A]">
                            লক্ষ্য: {targetLabel} · {b.createdByName || 'সুপার অ্যাডমিন'} · {formatBnDateTime(b.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggleBroadcastActive(b)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                            b.active ? 'bg-emerald-100 text-[#065F46]' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {b.active ? 'চালু (বন্ধ করুন)' : 'বন্ধ (চালু করুন)'}
                        </button>
                      </div>
                      <p className="text-[#47635A] leading-relaxed">{b.message}</p>
                      <div className="flex flex-wrap items-center gap-4 border-t border-[#065F46]/10 pt-2 text-[11px] font-semibold text-[#064E3B] tabular-nums">
                        <span>প্রাপ্য ক্লাব: {toBanglaDigits(delivered)}</span>
                        <span>পড়েছেন: {toBanglaDigits(reads)}</span>
                        <span className="text-[#47635A]">পড়ার হার: {toBanglaDigits(readPct)}%</span>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* 7. LANDING, SEO & APP SETTINGS TAB */}
        {tab === 'settings' && (
          <div className="space-y-4">
            {/* Primary Super Admin & Setup Lock Card */}
            {(() => {
              const primaryAdmin = adminEmails.find((a) => a.isOwner) || adminEmails[0] || null;
              const maskedOwner = primaryAdmin
                ? maskEmail(primaryAdmin.email)
                : firebaseUser?.email
                  ? maskEmail(firebaseUser.email)
                  : '—';
              const activeAdminCount = adminEmails.filter((a) => a.active).length;
              return (
                <section className="glass-surface space-y-3 rounded-[24px] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-bold text-[#064E3B]">
                        <ShieldCheck className="h-4.5 w-4.5 text-[#059669]" />
                        <span>প্রথম সুপার অ্যাডমিন ও সেটআপ অবস্থা</span>
                      </h2>
                      <p className="text-xs text-[#47635A]">
                        প্রথম সুপার অ্যাডমিন সেটআপ সম্পন্ন হয়েছে এবং স্থায়ীভাবে বন্ধ রয়েছে। নতুন স্টাফ শুধু অনুমোদিত অ্যাডমিন প্যানেলের ভেতর থেকে যোগ করা যাবে।
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#065F46]">
                      <Lock className="h-3.5 w-3.5" />
                      সেটআপ স্থায়ীভাবে বন্ধ
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-2xl border border-[#065F46]/12 bg-white/85 p-3 text-xs">
                      <p className="text-[#47635A]">প্রথম সুপার অ্যাডমিন ইমেইল</p>
                      <p className="mt-1 font-bold text-[#064E3B]">{maskedOwner}</p>
                    </div>
                    <div className="rounded-2xl border border-[#065F46]/12 bg-white/85 p-3 text-xs">
                      <p className="text-[#47635A]">সেটআপ সম্পন্ন</p>
                      <p className="mt-1 font-bold text-[#10231C]">
                        {formatBnDate(superAdminBootstrap?.initializedAt || primaryAdmin?.createdAt)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#065F46]/12 bg-white/85 p-3 text-xs">
                      <p className="text-[#47635A]">সক্রিয় সুপার অ্যাডমিন</p>
                      <p className="mt-1 font-bold text-[#10231C] tabular-nums">
                        {loading.admins ? '…' : `${toBanglaDigits(activeAdminCount)} জন`}
                      </p>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* Section 1: Landing page ON/OFF card (with explicit re-lock + auto re-lock on tab leave + own Save) */}
            <form onSubmit={handleSaveLandingSettings} className="glass-surface space-y-3 rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#064E3B]">ল্যান্ডিং পেজ নিয়ন্ত্রণ (ON/OFF)</h2>
                  <p className="text-xs text-[#47635A]">
                    বন্ধ করলে পাবলিক হোমপেজে পরিচ্ছন্ন বাংলা “শীঘ্রই আসছে” ও লগইন পেজ দেখাবে; ক্লাবগুলোর লগইন চালু থাকবে। ট্যাব পরিবর্তন করলে সুইচটি স্বয়ংক্রিয়ভাবে পুনরায় লক হবে।
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    settingsDraft.landingEnabled ? 'bg-emerald-100 text-[#065F46]' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {settingsDraft.landingEnabled ? 'চালু (পাবলিক)' : 'বন্ধ (শুধু লগইন)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#065F46]/15 bg-white/80 p-3.5">
                {!landingUnlock ? (
                  <>
                    <div className="flex items-center gap-2 text-xs text-[#47635A]">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>নিরাপত্তার জন্য সুইচটি লক করা আছে। পরিবর্তন করতে আনলক করুন।</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLandingUnlock(true)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-emerald-50 px-3 text-xs font-bold text-[#065F46]"
                    >
                      <Unlock className="h-3.5 w-3.5" /> আনলক করুন
                    </button>
                  </>
                ) : (
                  <>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-[#10231C]">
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
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#47635A] hover:bg-slate-100"
                    >
                      <Lock className="h-3.5 w-3.5" /> পুনরায় লক করুন
                    </button>
                  </>
                )}
              </div>

              {!settingsDraft.landingEnabled && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">বন্ধ অবস্থার শিরোনাম</label>
                    <input
                      type="text"
                      value={settingsDraft.landingOffTitle}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingOffTitle: e.target.value }))}
                      className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">বন্ধ অবস্থার বার্তা</label>
                    <input
                      type="text"
                      value={settingsDraft.landingOffMessage}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingOffMessage: e.target.value }))}
                      className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSection === 'landing'}
                  className="tap-scale min-h-[44px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
                >
                  {savingSection === 'landing' ? 'সংরক্ষণ হচ্ছে…' : 'ল্যান্ডিং সেটিংস সংরক্ষণ করুন'}
                </button>
              </div>
            </form>

            {/* Section 2: SEO, Brand Assets, Canonical Saved Value & OG Preview */}
            <form onSubmit={handleSaveSeoSettings} className="glass-surface space-y-4 rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#064E3B]">
                    <Globe className="h-4.5 w-4.5 text-[#059669]" />
                    <span>SEO, OG ছবি ও Favicon</span>
                  </h2>
                  <p className="text-xs text-[#47635A]">
                    সংরক্ষণের পর পেজ রিলোড করলে ভিউ-সোর্স ও সার্চ ইঞ্জিনে আপডেট দেখাবে।
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    sitemap.xml <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href="/robots.txt"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    robots.txt <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">SEO পেজ টাইটেল</label>
                  <input
                    type="text"
                    value={settingsDraft.seoTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoTitle: e.target.value }))}
                    className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">Canonical URL</label>
                  <input
                    type="url"
                    value={settingsDraft.canonicalUrl}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, canonicalUrl: e.target.value }))}
                    placeholder="https://clubmanager-bd.web.app"
                    className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                  />
                  <p className="mt-1 text-[11px] text-[#47635A] break-all">
                    সংরক্ষিত মান:{' '}
                    <strong className="text-[#065F46]">
                      {platformSettings.canonicalUrl?.trim() || 'নির্ধারিত নয় (ডিফল্ট সাইট URL ব্যবহৃত হচ্ছে)'}
                    </strong>
                  </p>
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">Meta Description</label>
                  <textarea
                    rows={2}
                    value={settingsDraft.seoDescription}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoDescription: e.target.value }))}
                    className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-xs"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">Keywords (কমা দিয়ে আলাদা করুন)</label>
                  <input
                    type="text"
                    value={settingsDraft.seoKeywords}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoKeywords: e.target.value }))}
                    className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#065F46]/12 bg-white/80 p-3">
                  <div className="flex items-center gap-2.5">
                    {platformFaviconUrl || platformLogoUrl ? (
                      <img
                        src={platformFaviconUrl || platformLogoUrl || ''}
                        alt="Favicon"
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-lg border border-emerald-200 object-cover"
                      />
                    ) : (
                      <BrandMark size="sm" />
                    )}
                    <div className="text-xs">
                      <p className="font-bold text-[#10231C]">লোগো ও Favicon</p>
                      <p className="text-[#47635A]">লোগো থেকে ট্যাব সাইজ Favicon তৈরি হয়</p>
                    </div>
                  </div>
                  <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    <Upload className="h-3.5 w-3.5" /> আপলোড
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#065F46]/12 bg-white/80 p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {platformOgImageUrl ? (
                      <img
                        src={platformOgImageUrl}
                        alt="OG"
                        referrerPolicy="no-referrer"
                        className="h-10 w-16 rounded-lg border border-emerald-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[10px] font-bold text-[#065F46]">
                        OG
                      </div>
                    )}
                    <div className="min-w-0 text-xs">
                      <p className="truncate font-bold text-[#10231C]">OG শেয়ার ছবি</p>
                      <p className="truncate text-[#47635A]">১২০০×৬৩০ অনুপাত সুপারিশকৃত</p>
                    </div>
                  </div>
                  <input ref={ogInputRef} type="file" accept="image/*" className="hidden" onChange={handleOgUpload} />
                  <button
                    type="button"
                    onClick={() => ogInputRef.current?.click()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    <Upload className="h-3.5 w-3.5" /> আপলোড
                  </button>
                </div>
              </div>

              {/* Live OG Social Share Preview */}
              <div className="space-y-2 rounded-2xl border border-[#065F46]/12 bg-slate-50/80 p-4">
                <p className="text-xs font-bold text-[#064E3B]">
                  সোশ্যাল শেয়ার প্রিভিউ (Facebook / WhatsApp OG Card)
                </p>
                <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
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
                  <div className="border-t border-slate-100 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#47635A]">
                      {ogPreviewDomain}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sm font-bold text-[#10231C]">{ogPreviewTitle}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#47635A]">{ogPreviewDesc}</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSection === 'seo'}
                  className="tap-scale min-h-[44px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
                >
                  {savingSection === 'seo' ? 'সংরক্ষণ হচ্ছে…' : 'SEO সেটিংস সংরক্ষণ করুন'}
                </button>
              </div>
            </form>

            {/* Section 3: Core App & Support Settings */}
            <form onSubmit={handleSaveAppSettings} className="glass-surface space-y-4 rounded-[24px] p-5">
              <h2 className="text-base font-bold text-[#064E3B]">অ্যাপ পরিচিতি ও সাপোর্ট</h2>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">অ্যাপের নাম</label>
                  <input
                    type="text"
                    value={settingsDraft.appName}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, appName: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">ট্যাগলাইন</label>
                  <input
                    type="text"
                    value={settingsDraft.tagline}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, tagline: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">হিরো শিরোনাম</label>
                  <input
                    type="text"
                    value={settingsDraft.heroTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">হিরো বিবরণ</label>
                  <input
                    type="text"
                    value={settingsDraft.heroSubtitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">সাপোর্ট মোবাইল</label>
                  <input
                    type="text"
                    value={settingsDraft.supportMobile}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, supportMobile: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">WhatsApp নম্বর</label>
                  <input
                    type="text"
                    value={settingsDraft.supportWhatsapp}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, supportWhatsapp: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <label className="flex items-center gap-2 text-sm font-bold text-amber-950">
                  <input
                    type="checkbox"
                    checked={settingsDraft.maintenanceMode}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                  />
                  রক্ষণাবেক্ষণ মোড (Maintenance Mode)
                </label>
                <input
                  type="text"
                  value={settingsDraft.maintenanceMessage}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                  className="min-h-[44px] w-full rounded-xl border border-amber-200 bg-white px-3 text-xs"
                />
              </div>

              <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <label className="flex items-center gap-2 text-sm font-bold text-[#065F46]">
                  <input
                    type="checkbox"
                    checked={settingsDraft.crossPromoEnabled}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoEnabled: e.target.checked }))}
                  />
                  ফ্রি/Trial ক্লাবে ক্রস-প্রোমো ব্যানার দেখান
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={settingsDraft.crossPromoTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoTitle: e.target.value }))}
                    placeholder="শিরোনাম"
                    className="min-h-[42px] rounded-xl border border-emerald-200 bg-white px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={settingsDraft.crossPromoText}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoText: e.target.value }))}
                    placeholder="সংক্ষিপ্ত লেখা"
                    className="min-h-[42px] rounded-xl border border-emerald-200 bg-white px-3 text-xs"
                  />
                  <input
                    type="url"
                    value={settingsDraft.crossPromoLink}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoLink: e.target.value }))}
                    placeholder="https://..."
                    className="min-h-[42px] rounded-xl border border-emerald-200 bg-white px-3 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSection === 'app'}
                  className="tap-scale min-h-[44px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
                >
                  {savingSection === 'app' ? 'সংরক্ষণ হচ্ছে…' : 'অ্যাপ সেটিংস সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* 8. SUPER ADMIN LOGIN & SECURITY TAB */}
        {tab === 'security' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold text-[#064E3B]">লগইন ও নিরাপত্তা (সুপার অ্যাডমিন)</h1>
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
      </main>

      {/* Broadcast Preview Modal */}
      {bcPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-4 rounded-[24px] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#064E3B]">ব্রডকাস্ট প্রিভিউ</h2>
                <p className="text-xs text-[#47635A] tabular-nums">
                  লক্ষ্য: {SEGMENT_BN[bcSegment]} · সম্ভাব্য প্রাপক: <strong>{toBanglaDigits(matchingBroadcastClubs.length)} টি ক্লাব</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBcPreviewOpen(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-[#ECFDF5] to-white p-4 shadow-sm">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <Megaphone className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-[#059669]">প্ল্যাটফর্ম ঘোষণা</p>
                  <p className="mt-0.5 text-sm font-bold text-[#10231C]">{bcTitle.trim()}</p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#47635A]">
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
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#47635A]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#064E3B]">{selectedClub.nameBn}</h2>
                <p className="text-xs text-[#47635A]">
                  {selectedClub.nameEn} · {selectedClub.district}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClub(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-[#065F46]">
              <strong>গোপনীয়তা সুরক্ষা:</strong> সুপার অ্যাডমিন ভিউতে শুধু সারাংশ দেখানো হয় (সদস্য সংখ্যা, প্ল্যান, পেমেন্ট ইতিহাস)। ক্লাবের তহবিল ব্যালেন্স, চ্যাট বা সদস্যদের ব্যক্তিগত তথ্য এখানে কখনো দেখানো হয় না।
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="rounded-xl bg-slate-50 p-3">
                সদস্য: <strong>{toBanglaDigits(selectedClub.memberCount)} / {toBanglaDigits(selectedClub.memberLimit)}</strong>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                অবস্থা: <strong>{SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(selectedClub)]}</strong>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                তৈরি: <strong>{formatBnDate(selectedClub.createdAt)}</strong>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                সর্বশেষ সক্রিয়: <strong>{formatBnDate(selectedClub.lastActiveAt)}</strong>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="অ্যাকশনের কারণ (অডিট লগে সংরক্ষিত হবে)"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-xs"
              />
              <div className="flex gap-2">
                <select
                  value={newClubPlanId}
                  onChange={(e) => setNewClubPlanId(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-200 px-2 text-xs"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleChangeClubPlan(selectedClub)}
                  className="rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                >
                  প্ল্যান পরিবর্তন
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={extendDays}
                  onChange={(e) => setExtendDays(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-200 px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleExtendExpiry(selectedClub)}
                  className="rounded-xl bg-teal-700 px-3 text-xs font-bold text-white"
                >
                  মেয়াদ বাড়ান (দিন)
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleLifetimeFree(selectedClub)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-100 px-3 text-xs font-bold text-[#065F46]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {selectedClub.lifetimeFree ? 'আজীবন ফ্রি বন্ধ' : 'আজীবন ফ্রি চালু'}
                </button>
                {!selectedClub.isOwnerClub && (
                  <button
                    type="button"
                    onClick={() => void handleToggleSuspend(selectedClub)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-rose-100 px-3 text-xs font-bold text-rose-800"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {selectedClub.suspended ? 'পুনরায় সক্রিয়' : 'স্থগিত করুন'}
                  </button>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">
                  প্রাইভেট নোট (শুধু সুপার অ্যাডমিন)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={clubPrivateNote}
                    onChange={(e) => setClubPrivateNote(e.target.value)}
                    className="min-h-[40px] flex-1 rounded-xl border border-slate-200 px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveClubNote(selectedClub)}
                    className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white"
                  >
                    সংরক্ষণ
                  </button>
                </div>
              </div>

              {/* Club-specific payment history */}
              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-bold text-[#064E3B]">পেমেন্ট ইতিহাস</p>
                {(() => {
                  const clubPays = payments.filter((p) => p.clubId === selectedClub.id);
                  if (clubPays.length === 0) {
                    return (
                      <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-[#47635A]">
                        কোনো পেমেন্ট রেকর্ড নেই।
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-1.5">
                      {clubPays.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span>
                            <strong>{p.planName}</strong> ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'}) ·{' '}
                            {PAYMENT_STATUS_BN[p.status] || p.status}
                          </span>
                          <span className="font-bold text-[#065F46] tabular-nums">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <form onSubmit={handleToggleUserDisabled} className="w-full max-w-md space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-[#064E3B]">
              {disableTarget.disabled ? 'ব্যবহারকারী পুনরায় সক্রিয় করুন' : 'ব্যবহারকারী বন্ধ করুন'}
            </h2>
            <p className="text-xs text-[#47635A]">
              <strong>{disableTarget.name}</strong> ({disableTarget.email})
            </p>
            <input
              type="text"
              value={disableReason}
              onChange={(e) => setDisableReason(e.target.value)}
              placeholder={disableTarget.disabled ? 'কারণ (ঐচ্ছিক)' : 'বন্ধের কারণ লিখুন (বাধ্যতামূলক)'}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisableTarget(null)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <form onSubmit={handleSavePlan} className="w-full max-w-md space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-[#064E3B]">
              {planModalMode === 'create' ? 'নতুন প্ল্যান' : 'প্ল্যান সম্পাদনা'}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A]">প্ল্যানের নাম</label>
              <input
                type="text"
                value={editingPlan.name || ''}
                onChange={(e) => setEditingPlan((p) => ({ ...p, name: e.target.value }))}
                placeholder="যেমন: Pro"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A]">সংক্ষিপ্ত বিবরণ</label>
              <input
                type="text"
                value={editingPlan.description || ''}
                onChange={(e) => setEditingPlan((p) => ({ ...p, description: e.target.value }))}
                placeholder="কার জন্য উপযোগী"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#47635A]">মাসিক (৳)</label>
                <input
                  type="number"
                  value={editingPlan.monthlyPrice ?? 0}
                  onChange={(e) => setEditingPlan((p) => ({ ...p, monthlyPrice: Number(e.target.value) }))}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 px-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#47635A]">বার্ষিক (৳)</label>
                <input
                  type="number"
                  value={editingPlan.yearlyPrice ?? 0}
                  onChange={(e) => setEditingPlan((p) => ({ ...p, yearlyPrice: Number(e.target.value) }))}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 px-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#47635A]">সদস্য সীমা</label>
                <input
                  type="number"
                  value={editingPlan.memberLimit ?? 50}
                  onChange={(e) => setEditingPlan((p) => ({ ...p, memberLimit: Number(e.target.value) }))}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 px-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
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
            <label className="flex items-center gap-2 text-xs font-semibold">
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
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
              >
                সংরক্ষণ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Payment Activation Modal */}
      {manualPayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <form onSubmit={handleManualActivate} className="w-full max-w-md space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-[#064E3B]">ম্যানুয়াল পেমেন্ট অ্যাক্টিভেশন</h2>
            <select
              value={manualClubId}
              onChange={(e) => setManualClubId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-xs"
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
                className="min-h-[42px] rounded-xl border border-slate-200 px-2 text-xs"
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
                className="min-h-[42px] rounded-xl border border-slate-200 px-2 text-xs"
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
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualPayOpen(false)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
              >
                সক্রিয় করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="সুপার অ্যাডমিন নেভিগেশন"
        className="no-scrollbar fixed bottom-3 left-3 right-3 z-30 flex items-center gap-1 overflow-x-auto rounded-full border border-emerald-950/15 bg-[#022C22]/95 px-2 py-1.5 text-white shadow-2xl backdrop-blur-md lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[42px] min-w-[54px] shrink-0 flex-col items-center justify-center rounded-full px-2 text-[9.5px] font-bold transition ${
                active ? 'bg-emerald-500 text-white' : 'text-emerald-100/75'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="mt-0.5 whitespace-nowrap">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
