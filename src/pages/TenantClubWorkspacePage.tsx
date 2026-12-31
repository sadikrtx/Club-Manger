import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  Check,
  CheckSquare,
  ClipboardCheck,
  Copy,
  CreditCard,
  Download,
  Droplet,
  Eye,
  FileCheck2,
  FolderOpen,
  Globe,
  GraduationCap,
  HandCoins,
  HandHelping,
  HeartHandshake,
  HelpCircle,
  Home,
  Images,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Megaphone,
  MessageCircle,
  Newspaper,
  Package,
  Pencil,
  Plus,
  Search,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Tag,
  Trophy,
  Upload,
  UserCheck,
  Users,
  Vote,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { TabSkeleton } from '../components/AppLoading';
import { BottomSheet } from '../components/BottomSheet';
import { BrandMark } from '../components/BrandMark';
import { ClubInviteTools } from '../components/ClubInviteTools';
import { PWAInstallBanner } from '../components/PWAInstallBanner';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SearchHighlightText } from '../components/SearchHighlightText';
import {
  formatCanonicalMemberId,
  getBloodSearchTerms,
  getRoleSearchTerms,
  matchesAllWords,
} from '../lib/search';
import {
  ClubChatExternalButtons,
  ClubQuickLinksCard,
  ClubQuickLinksRow,
} from '../components/ClubQuickLinks';
import { ChatSeenBySheet } from '../components/ChatSeenBySheet';
import { ClubSwitcher } from '../components/ClubSwitcher';
import { MemberSocialIcons, MemberSocialLinksList } from '../components/MemberSocialIcons';
import { MemberSocialLinksFields } from '../components/MemberSocialLinksEditor';
import { PresenceDot } from '../components/PresenceDot';
import { ReportChartCard, ReportFullViewerModal } from '../components/ReportChartCard';
import { XadikFooter } from '../components/XadikFooter';
import { TenantDashboardHomeExtras } from '../components/tenant/TenantDashboardHomeExtras';
import { usePresence } from '../context/PresenceContext';
import { resolveActivePaymentMode } from '../lib/paymentMethodRule';
import { PAYVERIFY_WORKER_BASE_URL, type PayVerifyGatewayStatus } from '../types/platform';

// Lazy-loaded heavy workspace tabs (split off initial mobile dashboard bundle)
const ClubFeedView = lazy(() =>
  import('../components/ClubFeedView').then((m) => ({ default: m.ClubFeedView })),
);
const MonthlyRolePerformanceReport = lazy(() =>
  import('../components/MonthlyRolePerformanceReport').then((m) => ({
    default: m.MonthlyRolePerformanceReport,
  })),
);
const TenantRoleHistoryAndTransfer = lazy(() =>
  import('../components/TenantRoleHistoryAndTransfer').then((m) => ({
    default: m.TenantRoleHistoryAndTransfer,
  })),
);
const TenantClubProfileAndToolsSection = lazy(() =>
  import('../components/tenant/TenantClubProfileAndToolsSection').then((m) => ({
    default: m.TenantClubProfileAndToolsSection,
  })),
);
const TenantCommunityGrowthSection = lazy(() =>
  import('../components/tenant/TenantCommunityGrowthSection').then((m) => ({
    default: m.TenantCommunityGrowthSection,
  })),
);
const TenantDocsAssetsSection = lazy(() =>
  import('../components/tenant/TenantDocsAssetsSection').then((m) => ({
    default: m.TenantDocsAssetsSection,
  })),
);
const TenantElectionGalleryCardSection = lazy(() =>
  import('../components/tenant/TenantElectionGalleryCardSection').then((m) => ({
    default: m.TenantElectionGalleryCardSection,
  })),
);
const TenantFinanceHubSection = lazy(() =>
  import('../components/tenant/TenantFinanceHubSection').then((m) => ({
    default: m.TenantFinanceHubSection,
  })),
);
const TenantInventorySocialSection = lazy(() =>
  import('../components/tenant/TenantInventorySocialSection').then((m) => ({
    default: m.TenantInventorySocialSection,
  })),
);
const TenantMeetingsEventsSection = lazy(() =>
  import('../components/tenant/TenantMeetingsEventsSection').then((m) => ({
    default: m.TenantMeetingsEventsSection,
  })),
);
const TenantPlanOpsSection = lazy(() =>
  import('../components/tenant/TenantPlanOpsSection').then((m) => ({
    default: m.TenantPlanOpsSection,
  })),
);
const TenantSportsTournamentSection = lazy(() =>
  import('../components/tenant/TenantSportsTournamentSection').then((m) => ({
    default: m.TenantSportsTournamentSection,
  })),
);
const AccessControlPanel = lazy(() =>
  import('../components/AccessControlPanel').then((m) => ({ default: m.AccessControlPanel })),
);
import {
  getEffectiveTabCrud,
  useClubAccess,
} from '../lib/accessControl';
import {
  canSeeTenantTab,
  type TenantElectionOrPoll,
  type TenantEvent,
  type TenantExpenseRequest,
  type TenantGalleryItem,
  type TenantInventoryItem,
  type TenantMeeting,
  type TenantSocialRecord,
  type TenantSportMatch,
  type TenantTab,
  type TenantTournament,
} from '../components/tenant/tenantTypes';
import { markCleanLogout, useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import {
  computeMessengerSeenAvatars,
  fetchChatSeenDetails,
  fetchRecentSeenByBackfill,
  subscribeRoomReaders,
  useChatSeenObserver,
  type ChatSeenDetailsResult,
} from '../lib/chatSeen';
import type { ChatReaderCursorRecord } from '../types/chat';
import { buildTenantMonthlyReport } from '../lib/clubFeed';
import { loadClubReportDataset, normalizeMonthlyReportToUniversal } from '../lib/allReports';
import { deriveClubMonogram, deriveMemberPrefix } from '../lib/clubBranding';
import { validateAndComputeCoupon } from '../lib/couponValidation';
import { getSaveErrorMessage, normalizeEmail } from '../lib/errors';
import { getCurrentMonth } from '../lib/finance';
import { formatDateTimeUnified, formatMoneyBn, getPlanNameBn, toBanglaDigits } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { getTodayIso } from '../lib/members';
import { computeActiveMemberCount, syncPublicClubSnapshot } from '../lib/publicClubSync';
import { isCommitteeRole } from '../lib/rolePermissions';
import { ROLE_META, ROLE_ORDER, isClubRole } from '../lib/roles';
import {
  matchesMemberSearch,
  normalizeSocialLinksForSave,
  resolveMemberSocialLinks,
  validateSocialLinksInput,
} from '../lib/socialLinks';
import { ClubRole, MEMBER_BLOOD_GROUPS, type MemberSocialLinks } from '../types/club';
import type { UniversalReportPayload } from '../types/feed';
import {
  CLUB_TYPE_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  type ClubMembership,
  type CouponRecord,
  type CouponUsageRecord,
  type SubscriptionPayment,
  type TenantApplication,
  type TenantChatMessage,
  type TenantEntry,
  type TenantFund,
  type TenantMember,
  type TenantNotice,
} from '../types/platform';

interface NavGroup {
  label: string;
  items: Array<{
    id: TenantTab;
    label: string;
    icon: LucideIcon;
    badge?: number;
  }>;
}

export function TenantClubWorkspacePage() {
  const { firebaseUser, profile, logout } = useAuth();
  const {
    platformSettings,
    plans,
    plansReady,
    activeClub,
    activeClubId,
    activeClubLoading,
    platformReady,
    activeMembership,
    activeClubStatus,
    activeDaysRemaining,
    visibleBroadcasts,
    dismissBroadcast,
    leaveClub,
  } = usePlatform();
  const {
    showOnlineStatus,
    setShowOnlineStatus,
    setMyMemberId,
    getMemberPresence,
  } = usePresence();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const sellModeEnabled = Boolean(platformSettings.sellModeEnabled);

  const [tab, setTab] = useState<TenantTab>('home');
  const [visitedTabs, setVisitedTabs] = useState<Record<string, boolean>>({});
  const [noticeSubTab, setNoticeSubTab] = useState<'notices' | 'meetings'>('notices');
  const [sportsSubTab, setSportsSubTab] = useState<'matches' | 'tournaments'>('matches');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [noticeBanner, setNoticeBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Tenant-scoped collections (strictly under clubs/{clubId}/...)
  const [members, setMembers] = useState<TenantMember[]>([]);
  const [applications, setApplications] = useState<TenantApplication[]>([]);
  const [pendingJoins, setPendingJoins] = useState<ClubMembership[]>([]);
  const [funds, setFunds] = useState<TenantFund[]>([]);
  const [entries, setEntries] = useState<TenantEntry[]>([]);
  const [notices, setNotices] = useState<TenantNotice[]>([]);
  const [meetings, setMeetings] = useState<TenantMeeting[]>([]);
  const [events, setEvents] = useState<TenantEvent[]>([]);
  const [sportsMatches, setSportsMatches] = useState<TenantSportMatch[]>([]);
  const [tournaments, setTournaments] = useState<TenantTournament[]>([]);
  const [inventory, setInventory] = useState<TenantInventoryItem[]>([]);
  const [socialItems, setSocialItems] = useState<TenantSocialRecord[]>([]);
  const [electionsOnly, setElectionsOnly] = useState<TenantElectionOrPoll[]>([]);
  const [pollsOnly, setPollsOnly] = useState<TenantElectionOrPoll[]>([]);
  const [gallery, setGallery] = useState<TenantGalleryItem[]>([]);
  const [expenseRequests, setExpenseRequests] = useState<TenantExpenseRequest[]>([]);
  const [messages, setMessages] = useState<TenantChatMessage[]>([]);
  const [committeeMessages, setCommitteeMessages] = useState<TenantChatMessage[]>([]);
  const [chatRoom, setChatRoom] = useState<'general' | 'committee'>('general');
  const [viewingChatReport, setViewingChatReport] = useState<UniversalReportPayload | null>(null);
  const [tenantChatScrollEl, setTenantChatScrollEl] = useState<HTMLDivElement | null>(null);
  const [tenantReadersByRoom, setTenantReadersByRoom] = useState<
    Partial<Record<'general' | 'committee', ChatReaderCursorRecord[]>>
  >({});
  const [tenantBackfillByRoom, setTenantBackfillByRoom] = useState<
    Partial<Record<'general' | 'committee', ChatReaderCursorRecord[]>>
  >({});
  const tenantBackfilledRoomsRef = useRef<Set<string>>(new Set());
  const tenantScrolledKeyRef = useRef<string>('');
  const tenantPrevNewestMsgIdRef = useRef<string>('');
  const [tenantSeenMsg, setTenantSeenMsg] = useState<TenantChatMessage | null>(null);
  const [tenantSeenDetails, setTenantSeenDetails] = useState<ChatSeenDetailsResult | null>(null);
  const [tenantSeenLoading, setTenantSeenLoading] = useState(false);
  const [tenantSeenError, setTenantSeenError] = useState(false);
  const tenantSeenReqRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [myQrDataUrl, setMyQrDataUrl] = useState('');
  const [clubSearchQuery, setClubSearchQuery] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'all' | 'committee' | 'member' | 'online'>('all');
  const [memberBloodFilter, setMemberBloodFilter] = useState<string>('all');
  const [selectedTenantMember, setSelectedTenantMember] = useState<TenantMember | null>(null);
  const [socialEditing, setSocialEditing] = useState(false);
  const [socialDraft, setSocialDraft] = useState<MemberSocialLinks>({});
  const [socialErrors, setSocialErrors] = useState<
    Partial<Record<'whatsapp' | 'facebook' | 'instagram' | 'other', string>>
  >({});
  const [socialSaving, setSocialSaving] = useState(false);
  const [appRoleSelections, setAppRoleSelections] = useState<Record<string, ClubRole>>({});
  const [joinRoleSelections, setJoinRoleSelections] = useState<Record<string, ClubRole>>({});

  // Member form
  const [memName, setMemName] = useState('');
  const [memMobile, setMemMobile] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memBlood, setMemBlood] = useState('unknown');
  const [memBusy, setMemBusy] = useState(false);

  // Notice form
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticePinned, setNoticePinned] = useState(false);
  const [noticeBusy, setNoticeBusy] = useState(false);

  // Chat form
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  // Settings & Secrets (server-side encrypted per clubId)
  const [chandaInput, setChandaInput] = useState('');
  const [thresholdInput, setThresholdInput] = useState('');
  const [sendxStatus, setSendxStatus] = useState({ configured: false, mask: '' });
  const [payverifyStatus, setPayverifyStatus] = useState({ configured: false, mask: '' });
  const [sendxKeyDraft, setSendxKeyDraft] = useState('');
  const [payverifyKeyDraft, setPayverifyKeyDraft] = useState('');
  const [secretBusy, setSecretBusy] = useState(false);

  // Billing (only shown if sellModeEnabled)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [billingBusy, setBillingBusy] = useState(false);
  const checkoutInFlightRef = useRef(false);
  const [lastSessionId, setLastSessionId] = useState('');
  const [billingMessage, setBillingMessage] = useState<string | null>(null);
  const [billingCoupons, setBillingCoupons] = useState<CouponRecord[]>([]);
  const [clubCouponUsages, setClubCouponUsages] = useState<CouponUsageRecord[]>([]);
  const [clubPayments, setClubPayments] = useState<SubscriptionPayment[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponRecord | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [manualPlanId, setManualPlanId] = useState('standard');
  const [manualMethod, setManualMethod] = useState('bkash');
  const [manualTrxId, setManualTrxId] = useState('');
  const [manualSenderPhone, setManualSenderPhone] = useState('');
  const [manualScreenshot, setManualScreenshot] = useState('');
  const [manualSubmitBusy, setManualSubmitBusy] = useState(false);
  const [platformPvStatus, setPlatformPvStatus] = useState<PayVerifyGatewayStatus | null>(null);

  useEffect(() => {
    if (!sellModeEnabled) {
      setPlatformPvStatus(null);
      return;
    }
    let active = true;
    void fetch(`${PAYVERIFY_WORKER_BASE_URL}/status`, { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<PayVerifyGatewayStatus>) : null))
      .then((data) => {
        if (active && data) setPlatformPvStatus(data);
      })
      .catch(() => {
        // Fallback to non-secret platformSettings flags
      });
    return () => {
      active = false;
    };
  }, [sellModeEnabled, platformSettings.payverifyConnected, platformSettings.payverifyAutoVerify]);

  const activePaymentRule = useMemo(
    () =>
      resolveActivePaymentMode({
        gatewayStatus: platformPvStatus,
        platformSettings,
      }),
    [platformPvStatus, platformSettings],
  );

  useEffect(() => {
    if (activePaymentRule.manualMethods.length === 0) return;
    const stillValid = activePaymentRule.manualMethods.some((m) => m.id === manualMethod);
    if (!stillValid) {
      setManualMethod(activePaymentRule.manualMethods[0].id);
    }
  }, [activePaymentRule.manualMethods, manualMethod]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const planParam = searchParams.get('plan');
    const billingParam = searchParams.get('billing');
    const paymentParam = searchParams.get('payment');
    if (tabParam === 'settings') {
      setTab('settings');
    }
    if (billingParam === 'yearly' || billingParam === 'monthly') {
      setBillingCycle(billingParam);
    }
    if (planParam && plans.some((p) => p.id === planParam && p.isActive && !p.archived && p.sellEnabled !== false)) {
      setManualPlanId(planParam);
    }
    if (paymentParam === 'cancel') {
      setBillingMessage('পেমেন্ট বাতিল করা হয়েছে। চাইলে আবার চেষ্টা করতে পারেন।');
    } else if (paymentParam === 'return') {
      setBillingMessage('পেমেন্ট যাচাই চলছে — নিশ্চিত হলে প্ল্যান স্বয়ংক্রিয়ভাবে সক্রিয় হবে।');
    }
  }, [searchParams, plans]);

  useEffect(() => {
    const activeSellPlans = plans.filter((p) => p.isActive && !p.archived && p.sellEnabled !== false);
    if (activeSellPlans.length === 0) return;
    if (!activeSellPlans.some((p) => p.id === manualPlanId)) {
      setManualPlanId(activeSellPlans[0].id);
    }
  }, [plans, manualPlanId]);

  useEffect(() => {
    if (!sellModeEnabled && lastSessionId) {
      setLastSessionId('');
      setBillingMessage('বিক্রি মোড বন্ধ হয়েছে — চলমান পেমেন্ট সেশন বাতিল হয়েছে।');
    }
  }, [sellModeEnabled, lastSessionId]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNoticeBanner({ type, text });
    window.setTimeout(() => {
      setNoticeBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  useEffect(() => {
    if (!activeClub) return;
    setChandaInput(String(activeClub.chandaAmount ?? 100));
    setThresholdInput(String(activeClub.approvalThreshold ?? 500));
  }, [activeClub]);

  // Track visited tabs so heavy collection listeners only mount when first opened
  useEffect(() => {
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, [tab]);

  // Live core tenant-scoped listeners — reset immediately when activeClubId changes to prevent cross-club flash
  useEffect(() => {
    setMembers([]);
    setApplications([]);
    setPendingJoins([]);
    setFunds([]);
    setEntries([]);
    setNotices([]);
    setMeetings([]);
    setEvents([]);
    setSportsMatches([]);
    setTournaments([]);
    setInventory([]);
    setSocialItems([]);
    setElectionsOnly([]);
    setPollsOnly([]);
    setGallery([]);
    setExpenseRequests([]);
    setMessages([]);
    setCommitteeMessages([]);
    setTenantReadersByRoom({});
    setTenantBackfillByRoom({});
    tenantBackfilledRoomsRef.current.clear();
    tenantScrolledKeyRef.current = '';
    tenantPrevNewestMsgIdRef.current = '';
    setVisitedTabs({ [tab]: true });
    setChatRoom('general');
    setClubSearchQuery('');
    setMemberSearch('');
    setAppRoleSelections({});
    setJoinRoleSelections({});
    if (!firebaseUser || !activeClubId) return;
    const clubPath = `clubs/${activeClubId}`;
    const byCreatedDesc = <T extends { createdAt?: { toMillis?: () => number } }>(a: T, b: T) =>
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);

    const uMem = onSnapshot(
      query(collection(db, clubPath, 'members'), limit(300)),
      (snap) => {
        setMembers(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantMember, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort((a, b) => (a.seqNumber || 0) - (b.seqNumber || 0)),
        );
      },
      () => setMembers([]),
    );

    const uFunds = onSnapshot(
      query(collection(db, clubPath, 'funds'), limit(30)),
      (snap) => {
        setFunds(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantFund, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId),
        );
      },
      () => setFunds([]),
    );

    const uEntries = onSnapshot(
      query(collection(db, clubPath, 'entries'), limit(200)),
      (snap) => {
        setEntries(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantEntry, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setEntries([]),
    );

    const uNotices = onSnapshot(
      query(collection(db, clubPath, 'notices'), limit(80)),
      (snap) => {
        setNotices(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantNotice, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setNotices([]),
    );

    const uMeetings = onSnapshot(
      query(collection(db, clubPath, 'meetings'), limit(60)),
      (snap) => {
        setMeetings(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantMeeting, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setMeetings([]),
    );

    const uEvents = onSnapshot(
      query(collection(db, clubPath, 'events'), limit(60)),
      (snap) => {
        setEvents(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantEvent, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setEvents([]),
    );

    const uExpReq = onSnapshot(
      query(collection(db, clubPath, 'expenseRequests'), limit(60)),
      (snap) => {
        setExpenseRequests(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantExpenseRequest, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setExpenseRequests([]),
    );

    return () => {
      uMem();
      uFunds();
      uEntries();
      uNotices();
      uMeetings();
      uEvents();
      uExpReq();
    };
  }, [firebaseUser, activeClubId]);

  const needSports =
    tab === 'sports' ||
    tab === 'tournaments' ||
    tab === 'calendar' ||
    tab === 'insights' ||
    tab === 'committee' ||
    Boolean(visitedTabs.sports) ||
    Boolean(visitedTabs.tournaments) ||
    Boolean(visitedTabs.calendar) ||
    Boolean(visitedTabs.insights) ||
    Boolean(visitedTabs.committee);
  const needInventory = tab === 'inventory' || Boolean(visitedTabs.inventory);
  const needSocial =
    tab === 'social' ||
    tab === 'relief' ||
    tab === 'training' ||
    Boolean(visitedTabs.social) ||
    Boolean(visitedTabs.relief) ||
    Boolean(visitedTabs.training);
  const needElections =
    tab === 'elections' ||
    tab === 'polls' ||
    Boolean(visitedTabs.elections) ||
    Boolean(visitedTabs.polls);
  const needGallery = tab === 'gallery' || Boolean(visitedTabs.gallery);
  const needChat = tab === 'chat' || Boolean(visitedTabs.chat);

  // Lazy on-demand listeners: only subscribe once the user actually opens the tab
  useEffect(() => {
    if (!firebaseUser || !activeClubId || !needSports) return;
    const clubPath = `clubs/${activeClubId}`;
    const byCreatedDesc = <T extends { createdAt?: { toMillis?: () => number } }>(a: T, b: T) =>
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    const uSports = onSnapshot(
      query(collection(db, clubPath, 'sports'), limit(60)),
      (snap) => {
        setSportsMatches(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantSportMatch, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setSportsMatches([]),
    );
    const uTournaments = onSnapshot(
      query(collection(db, clubPath, 'tournaments'), limit(30)),
      (snap) => {
        setTournaments(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantTournament, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setTournaments([]),
    );
    return () => {
      uSports();
      uTournaments();
    };
  }, [firebaseUser, activeClubId, needSports]);

  useEffect(() => {
    if (!firebaseUser || !activeClubId || !needInventory) return;
    const clubPath = `clubs/${activeClubId}`;
    const byCreatedDesc = <T extends { createdAt?: { toMillis?: () => number } }>(a: T, b: T) =>
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    return onSnapshot(
      query(collection(db, clubPath, 'inventory'), limit(100)),
      (snap) => {
        setInventory(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantInventoryItem, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setInventory([]),
    );
  }, [firebaseUser, activeClubId, needInventory]);

  useEffect(() => {
    if (!firebaseUser || !activeClubId || !needSocial) return;
    const clubPath = `clubs/${activeClubId}`;
    const byCreatedDesc = <T extends { createdAt?: { toMillis?: () => number } }>(a: T, b: T) =>
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    return onSnapshot(
      query(collection(db, clubPath, 'social'), limit(60)),
      (snap) => {
        setSocialItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantSocialRecord, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setSocialItems([]),
    );
  }, [firebaseUser, activeClubId, needSocial]);

  useEffect(() => {
    if (!firebaseUser || !activeClubId || !needElections) return;
    const clubPath = `clubs/${activeClubId}`;
    const uElections = onSnapshot(
      query(collection(db, clubPath, 'elections'), limit(30)),
      (snap) => {
        setElectionsOnly(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantElectionOrPoll, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId),
        );
      },
      () => setElectionsOnly([]),
    );
    const uPolls = onSnapshot(
      query(collection(db, clubPath, 'polls'), limit(40)),
      (snap) => {
        setPollsOnly(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantElectionOrPoll, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId),
        );
      },
      () => setPollsOnly([]),
    );
    return () => {
      uElections();
      uPolls();
    };
  }, [firebaseUser, activeClubId, needElections]);

  useEffect(() => {
    if (!firebaseUser || !activeClubId || !needGallery) return;
    const clubPath = `clubs/${activeClubId}`;
    const byCreatedDesc = <T extends { createdAt?: { toMillis?: () => number } }>(a: T, b: T) =>
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    return onSnapshot(
      query(collection(db, clubPath, 'gallery'), limit(80)),
      (snap) => {
        setGallery(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantGalleryItem, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort(byCreatedDesc),
        );
      },
      () => setGallery([]),
    );
  }, [firebaseUser, activeClubId, needGallery]);

  useEffect(() => {
    if (!firebaseUser || !activeClubId || !needChat) return;
    const clubPath = `clubs/${activeClubId}`;
    return onSnapshot(
      query(
        collection(db, clubPath, 'chatMessages'),
        orderBy('createdAt', 'desc'),
        limit(120),
      ),
      (snap) => {
        setMessages(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantChatMessage, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort((a, b) => {
              const am = a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
              const bm = b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
              if (am !== bm) return am - bm;
              return a.id.localeCompare(b.id);
            }),
        );
      },
      () => setMessages([]),
    );
  }, [firebaseUser, activeClubId, needChat]);

  const elections = useMemo(
    () =>
      [...electionsOnly, ...pollsOnly].sort(
        (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
      ),
    [electionsOnly, pollsOnly],
  );

  const actualRole: ClubRole = isClubRole(activeMembership?.role)
    ? activeMembership.role
    : ClubRole.MEMBER;
  const effectiveRole: ClubRole = actualRole;
  const isPresident = effectiveRole === ClubRole.PRESIDENT;
  const isActualCommittee = isCommitteeRole(actualRole);
  const isCommitteeView = isActualCommittee;
  const clubAccess = useClubAccess(activeClubId, effectiveRole, firebaseUser?.uid);
  const canManageMembers =
    isPresident ||
    effectiveRole === ClubRole.GENERAL_SECRETARY ||
    clubAccess.hasExplicitGrant('members', 'create') ||
    clubAccess.hasExplicitGrant('members', 'edit');
  const canViewApplications =
    isPresident ||
    effectiveRole === ClubRole.GENERAL_SECRETARY ||
    clubAccess.hasExplicitGrant('memberApproval', 'view') ||
    clubAccess.hasExplicitGrant('memberApproval', 'approve');
  const canCommitMemberApproval =
    isPresident ||
    effectiveRole === ClubRole.GENERAL_SECRETARY ||
    clubAccess.hasExplicitGrant('memberApproval', 'approve');
  const canViewClubFinance =
    isPresident ||
    effectiveRole === ClubRole.CASHIER ||
    effectiveRole === ClubRole.GENERAL_SECRETARY ||
    effectiveRole === ClubRole.VICE_PRESIDENT ||
    clubAccess.hasExplicitGrant('finance', 'view') ||
    clubAccess.hasExplicitGrant('finance', 'create') ||
    clubAccess.hasExplicitGrant('finance', 'edit') ||
    clubAccess.hasExplicitGrant('funds', 'create');
  const canPostNotices =
    isPresident ||
    effectiveRole === ClubRole.GENERAL_SECRETARY ||
    effectiveRole === ClubRole.SPORTS_SECRETARY ||
    effectiveRole === ClubRole.SOCIAL_WELFARE_SECRETARY ||
    clubAccess.hasExplicitGrant('notices', 'create');
  const canSendChat = true;

  // Live applications & pending join requests listener — instantly activates/revokes when President toggles extra access.
  useEffect(() => {
    if (!firebaseUser || !activeClubId || !canViewApplications) {
      setApplications([]);
      setPendingJoins([]);
      return;
    }
    const clubPath = `clubs/${activeClubId}`;
    const uApps = onSnapshot(
      query(collection(db, clubPath, 'applications'), limit(100)),
      (snap) => {
        setApplications(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantApplication, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setApplications([]),
    );
    const uJoins = onSnapshot(
      query(
        collection(db, 'clubMemberships'),
        where('clubId', '==', activeClubId),
        where('status', '==', 'pending'),
        limit(50),
      ),
      (snap) => {
        setPendingJoins(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) }))
            .filter((x) => x.clubId === activeClubId),
        );
      },
      () => setPendingJoins([]),
    );
    return () => {
      uApps();
      uJoins();
    };
  }, [firebaseUser, activeClubId, canViewApplications]);

  // Strictly committee-only chat listener for tenant club (lazy on chat tab visit)
  useEffect(() => {
    if (!firebaseUser || !activeClubId || !isActualCommittee || !isCommitteeView) {
      setCommitteeMessages([]);
      setChatRoom('general');
      return;
    }
    if (!needChat) return;
    const q = query(
      collection(db, 'clubs', activeClubId, 'committeeChatMessages'),
      orderBy('createdAt', 'desc'),
      limit(120),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setCommitteeMessages(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantChatMessage, 'id'>) }))
            .filter((x) => !x.clubId || x.clubId === activeClubId)
            .sort((a, b) => {
              const am = a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
              const bm = b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
              if (am !== bm) return am - bm;
              return a.id.localeCompare(b.id);
            }),
        );
      },
      () => setCommitteeMessages([]),
    );
    return () => unsub();
  }, [firebaseUser, activeClubId, isActualCommittee, isCommitteeView, needChat]);

  const activeTenantChatRoom: 'general' | 'committee' =
    chatRoom === 'committee' && isCommitteeView ? 'committee' : 'general';
  const activeChatMessages =
    activeTenantChatRoom === 'committee' ? committeeMessages : messages;

  const currentTenantMember = useMemo(() => {
    const uid = firebaseUser?.uid || '';
    const email = (profile?.email || firebaseUser?.email || '').trim().toLowerCase();
    return (
      members.find((m) => uid && m.uid === uid) ||
      members.find((m) => email && (m.email || '').trim().toLowerCase() === email) ||
      null
    );
  }, [members, firebaseUser?.uid, firebaseUser?.email, profile?.email]);

  const orderedTenantMessageIds = useMemo(
    () => activeChatMessages.map((m) => m.id),
    [activeChatMessages],
  );

  const { registerSeenTarget: registerTenantSeenTarget } = useChatSeenObserver({
    enabled: Boolean(firebaseUser?.uid && activeClubId && tab === 'chat'),
    target: activeClubId
      ? { kind: 'tenant', clubId: activeClubId, room: activeTenantChatRoom }
      : null,
    viewer: firebaseUser?.uid
      ? {
          uid: firebaseUser.uid,
          memberId: currentTenantMember?.id,
          name: profile?.name || firebaseUser.displayName || currentTenantMember?.name || 'সদস্য',
          role: actualRole,
        }
      : null,
    scrollRoot: tenantChatScrollEl,
    orderedMessageIds: orderedTenantMessageIds,
  });

  useEffect(() => {
    if (!firebaseUser?.uid || !activeClubId || tab !== 'chat') return;
    return subscribeRoomReaders(
      { kind: 'tenant', clubId: activeClubId, room: activeTenantChatRoom },
      (readers) => {
        setTenantReadersByRoom((prev) => ({ ...prev, [activeTenantChatRoom]: readers }));
      },
    );
  }, [firebaseUser?.uid, activeClubId, tab, activeTenantChatRoom]);

  useEffect(() => {
    if (!firebaseUser?.uid || !activeClubId || tab !== 'chat' || activeChatMessages.length === 0) {
      return;
    }
    const roomKey = `${activeClubId}:${activeTenantChatRoom}`;
    if (tenantBackfilledRoomsRef.current.has(roomKey)) return;
    tenantBackfilledRoomsRef.current.add(roomKey);
    let active = true;
    void fetchRecentSeenByBackfill({
      target: { kind: 'tenant', clubId: activeClubId, room: activeTenantChatRoom },
      messages: activeChatMessages.map((m) => ({
        id: m.id,
        senderUid: m.senderUid,
        seenCount: m.seenCount,
      })),
    }).then((backfilled) => {
      if (active && backfilled.length > 0) {
        setTenantBackfillByRoom((prev) => ({ ...prev, [activeTenantChatRoom]: backfilled }));
      }
    });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid, activeClubId, tab, activeTenantChatRoom, activeChatMessages]);

  const tenantSeenRoster = useMemo(
    () =>
      members.map((m) => ({
        id: m.id,
        uid: m.uid,
        email: m.email,
        name: m.name,
        role: m.role,
        status: m.status,
      })),
    [members],
  );

  const tenantSeenAvatarsByMsgId = useMemo(
    () =>
      computeMessengerSeenAvatars({
        messages: activeChatMessages.map((m) => ({
          id: m.id,
          senderUid: m.senderUid,
        })),
        readers: tenantReadersByRoom[activeTenantChatRoom] || [],
        backfillReaders: tenantBackfillByRoom[activeTenantChatRoom] || [],
        viewerUid: firebaseUser?.uid || '',
        members: tenantSeenRoster,
      }),
    [
      activeChatMessages,
      tenantReadersByRoom,
      activeTenantChatRoom,
      tenantBackfillByRoom,
      firebaseUser?.uid,
      tenantSeenRoster,
    ],
  );

  const loadTenantSeenDetails = useCallback(
    async (msg: TenantChatMessage) => {
      if (!activeClubId) return;
      const reqId = ++tenantSeenReqRef.current;
      setTenantSeenMsg(msg);
      setTenantSeenLoading(true);
      setTenantSeenError(false);
      try {
        const res = await fetchChatSeenDetails({
          target: { kind: 'tenant', clubId: activeClubId, room: activeTenantChatRoom },
          messageId: msg.id,
          senderUid: msg.senderUid,
          senderName: msg.senderName,
          senderMemberId:
            msg.senderUid === firebaseUser?.uid ? currentTenantMember?.id : undefined,
          senderEmail:
            msg.senderUid === firebaseUser?.uid
              ? (profile?.email || firebaseUser?.email || '')
              : undefined,
          isCommitteeRoom: activeTenantChatRoom === 'committee',
          members: members.map((m) => ({
            id: m.id,
            uid: m.uid,
            email: m.email,
            name: m.name,
            role: m.role,
            status: m.status,
          })),
        });
        if (tenantSeenReqRef.current === reqId) {
          setTenantSeenDetails(res);
        }
      } catch (err) {
        console.warn('tenant fetchChatSeenDetails error:', err);
        if (tenantSeenReqRef.current === reqId) {
          setTenantSeenError(true);
        }
      } finally {
        if (tenantSeenReqRef.current === reqId) {
          setTenantSeenLoading(false);
        }
      }
    },
    [
      activeClubId,
      activeTenantChatRoom,
      firebaseUser?.uid,
      firebaseUser?.email,
      profile?.email,
      currentTenantMember?.id,
      members,
    ],
  );

  useEffect(() => {
    setTenantSeenMsg(null);
    setTenantSeenDetails(null);
    setTenantSeenError(false);
  }, [activeClubId, activeTenantChatRoom]);

  useLayoutEffect(() => {
    if (tab !== 'chat') return;
    const roomKey = `${activeClubId || ''}:${activeTenantChatRoom}`;
    const newestId =
      activeChatMessages.length > 0 ? activeChatMessages[activeChatMessages.length - 1].id : '';
    if (tenantScrolledKeyRef.current !== roomKey) {
      if (activeChatMessages.length > 0 && tenantChatScrollEl) {
        tenantChatScrollEl.scrollTop = tenantChatScrollEl.scrollHeight;
        tenantScrolledKeyRef.current = roomKey;
        tenantPrevNewestMsgIdRef.current = newestId;
      }
      return;
    }
    if (newestId && tenantPrevNewestMsgIdRef.current && newestId !== tenantPrevNewestMsgIdRef.current) {
      tenantPrevNewestMsgIdRef.current = newestId;
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (newestId && !tenantPrevNewestMsgIdRef.current) {
      tenantPrevNewestMsgIdRef.current = newestId;
    }
  }, [tab, activeClubId, activeTenantChatRoom, activeChatMessages, tenantChatScrollEl]);

  useEffect(() => {
    if (!activeClub?.slug) {
      setMyQrDataUrl('');
      return;
    }
    let alive = true;
    const url = `${window.location.origin}/c/${activeClub.slug}`;
    QRCode.toDataURL(url, {
      width: 320,
      margin: 1,
      color: { dark: '#065F46', light: '#FFFFFF' },
    })
      .then((res) => {
        if (alive) setMyQrDataUrl(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activeClub?.slug]);

  // Load masked secret statuses (president only)
  useEffect(() => {
    if (!firebaseUser || !activeClubId || !isPresident) return;
    let active = true;
    void (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch(`/api/clubs/${encodeURIComponent(activeClubId)}/secrets/status`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          sendxConfigured?: boolean;
          sendxMask?: string;
          payverifyConfigured?: boolean;
          payverifyMask?: string;
        };
        setSendxStatus({
          configured: Boolean(data.sendxConfigured),
          mask: data.sendxMask || '',
        });
        setPayverifyStatus({
          configured: Boolean(data.payverifyConfigured),
          mask: data.payverifyMask || '',
        });
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser, activeClubId, isPresident]);

  // Lazy billing coupons & payments listener (president only, when sellModeEnabled & settings visited)
  useEffect(() => {
    if (!firebaseUser || !activeClubId || !sellModeEnabled || !isPresident) {
      setBillingCoupons([]);
      setClubCouponUsages([]);
      setClubPayments([]);
      return;
    }
    if (tab !== 'settings' && !visitedTabs.settings) return;

    const uCoupons = onSnapshot(
      query(collection(db, 'platformCoupons'), limit(100)),
      (snap) => setBillingCoupons(snap.docs.map((d) => d.data() as CouponRecord)),
      () => setBillingCoupons([]),
    );
    const uUsages = onSnapshot(
      query(collection(db, 'couponUsages'), where('clubId', '==', activeClubId), limit(50)),
      (snap) => setClubCouponUsages(snap.docs.map((d) => d.data() as CouponUsageRecord)),
      () => setClubCouponUsages([]),
    );
    const uPays = onSnapshot(
      query(collection(db, 'subscriptionPayments'), where('clubId', '==', activeClubId), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SubscriptionPayment)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setClubPayments(list);
      },
      () => setClubPayments([]),
    );

    return () => {
      uCoupons();
      uUsages();
      uPays();
    };
  }, [firebaseUser, activeClubId, sellModeEnabled, isPresident, tab, visitedTabs.settings]);

  const myTenantMember = useMemo(() => {
    const uid = firebaseUser?.uid || '';
    const emailLower = (firebaseUser?.email || profile?.email || '').trim().toLowerCase();
    return (
      members.find(
        (m) =>
          (uid && m.uid === uid) ||
          (emailLower && (m.email || '').trim().toLowerCase() === emailLower),
      ) || null
    );
  }, [members, firebaseUser?.uid, firebaseUser?.email, profile?.email]);

  useEffect(() => {
    setMyMemberId(myTenantMember?.id || '');
  }, [myTenantMember?.id, setMyMemberId]);

  const onlineMembersCount = useMemo(
    () =>
      members.filter((m) => getMemberPresence({ uid: m.uid, memberId: m.id }).online).length,
    [members, getMemberPresence],
  );

  const onlineCommitteeCount = useMemo(
    () =>
      members.filter(
        (m) =>
          isCommitteeRole(m.role) && getMemberPresence({ uid: m.uid, memberId: m.id }).online,
      ).length,
    [members, getMemberPresence],
  );

  const totalIncome = useMemo(
    () =>
      entries
        .filter((e) => e.type === 'income')
        .reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [entries],
  );

  const totalExpense = useMemo(
    () =>
      entries
        .filter((e) => e.type === 'expense')
        .reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [entries],
  );

  const totalBalance = totalIncome - totalExpense;

  const filteredMembers = useMemo(() => {
    let list = members;
    if (memberRoleFilter === 'committee') {
      list = list.filter((m) => isCommitteeRole(m.role));
    } else if (memberRoleFilter === 'member') {
      list = list.filter((m) => m.role === ClubRole.MEMBER);
    } else if (memberRoleFilter === 'online') {
      list = list.filter((m) => getMemberPresence({ uid: m.uid, memberId: m.id }).online);
    }
    if (memberBloodFilter !== 'all') {
      list = list.filter((m) => (m.bloodGroup || 'unknown') === memberBloodFilter);
    }
    if (memberSearch.trim()) {
      list = list.filter((m) => matchesMemberSearch(m, memberSearch));
    }
    return [...list].sort((a, b) => {
      if (memberRoleFilter === 'online') {
        const aOn = getMemberPresence({ uid: a.uid, memberId: a.id }).online ? 1 : 0;
        const bOn = getMemberPresence({ uid: b.uid, memberId: b.id }).online ? 1 : 0;
        if (aOn !== bOn) return bOn - aOn;
      }
      if (a.role === ClubRole.PRESIDENT && b.role !== ClubRole.PRESIDENT) return -1;
      if (b.role === ClubRole.PRESIDENT && a.role !== ClubRole.PRESIDENT) return 1;
      return (a.seqNumber || 9999) - (b.seqNumber || 9999);
    });
  }, [members, memberSearch, memberRoleFilter, memberBloodFilter, getMemberPresence]);

  if (!firebaseUser || !platformReady || (activeClubId && !activeClub) || (activeClubLoading && !activeClub)) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="glass-surface w-full max-w-sm rounded-[24px] p-7 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-3 border-[#059669]/20 border-t-[#059669]" />
          <p className="mt-4 text-sm font-bold text-[#10231C]">আপনার ক্লাব লোড হচ্ছে…</p>
          <p className="mt-1 text-xs text-[#47635A]">অনুগ্রহ করে একটু অপেক্ষা করুন</p>
        </div>
      </div>
    );
  }

  if (!activeClub) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="glass-surface w-full max-w-md rounded-[24px] p-6 text-center">
          <Building2 className="mx-auto h-10 w-10 text-[#059669]" />
          <h1 className="mt-3 text-xl font-bold text-[#10231C]">কোনো ক্লাব নির্বাচিত নেই</h1>
          <p className="mt-1.5 text-sm text-[#47635A]">
            আপনার নতুন ক্লাব খুলুন অথবা ক্লাব সুইচার থেকে একটি ক্লাব নির্বাচন করুন।
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              to="/create-club"
              className="tap-scale flex min-h-[48px] items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
            >
              আপনার ক্লাব খুলুন
            </Link>
            <Link
              to="/portal"
              className="tap-scale flex min-h-[46px] items-center justify-center rounded-2xl border border-[#065F46]/15 bg-white px-5 text-sm font-semibold text-[#065F46]"
            >
              পোর্টালে ফিরুন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isSuspended = activeClubStatus === 'suspended';
  const isExpired = sellModeEnabled && activeClubStatus === 'expired';
  const isReadOnly = isExpired || isSuspended;
  const activeMembersCount = members.filter((m) => m.status === 'active').length;
  const memberLimit = activeClub.memberLimit || 50;
  const limitReached = sellModeEnabled && !activeClub.lifetimeFree && activeMembersCount >= memberLimit;
  const adminLimit = activeClub.adminLimit || (activeClub.planId === 'vip' ? 15 : activeClub.planId === 'standard' ? 5 : 2);
  const committeeMembersCount = members.filter((m) => m.status === 'active' && isCommitteeRole(m.role)).length;
  const adminLimitReached = sellModeEnabled && !activeClub.lifetimeFree && committeeMembersCount >= adminLimit;
  const pendingExpenseCount = expenseRequests.filter((r) => r.status === 'pending').length;
  const pendingApps = applications.filter((a) => a.status === 'pending');
  const pendingApprovalsTotal = pendingApps.length + pendingJoins.length;
  const applyUrl = `${window.location.origin}/c/${activeClub.slug}`;
  const currentUserName = profile?.name || firebaseUser.displayName || 'সদস্য';

  const selectTab = (next: TenantTab) => {
    if (next === 'meetings') {
      setTab('notices');
      setNoticeSubTab('meetings');
    } else if (next === 'tournaments') {
      setTab('sports');
      setSportsSubTab('tournaments');
    } else if (next === 'committee') {
      setTab(isPresident ? 'approvals' : 'clubProfile');
    } else if (next === 'tools') {
      setTab('tasks');
    } else {
      setTab(next);
      if (next === 'notices') setNoticeSubTab('notices');
      if (next === 'sports') setSportsSubTab('matches');
    }
    setMobileMenuOpen(false);
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(0, 0);
    }
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
  };

  const handleCopySlug = () => {
    void navigator.clipboard?.writeText(applyUrl).then(
      () => showNotice('success', 'সদস্য আবেদন লিংক কপি হয়েছে।'),
      () => showNotice('error', 'লিংক কপি করা যায়নি।'),
    );
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      showNotice('error', 'ক্লাবটি বর্তমানে রিড-অনলি অবস্থায় আছে।');
      return;
    }
    if (limitReached) {
      showNotice('error', `সদস্য সীমা (${toBanglaDigits(memberLimit)} জন) পূর্ণ হয়েছে।`);
      return;
    }
    const cleanPhoneDigits = memMobile.replace(/[^0-9]/g, '');
    if (!memName.trim() || cleanPhoneDigits.length < 10) {
      showNotice('error', 'সদস্যের নাম ও সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    const cleanEmailLower = normalizeEmail(memEmail);
    if (cleanEmailLower && members.some((m) => normalizeEmail(m.email || '') === cleanEmailLower)) {
      showNotice('error', 'এই ইমেইল দিয়ে ইতিমধ্যেই একজন সদস্য নিবন্ধিত আছেন।');
      return;
    }
    if (members.some((m) => (m.mobile || '').replace(/[^0-9]/g, '').endsWith(cleanPhoneDigits.slice(-10)))) {
      showNotice('error', 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যেই একজন সদস্য নিবন্ধিত আছেন।');
      return;
    }
    setMemBusy(true);
    try {
      const nextSeq = members.reduce((m, x) => Math.max(m, x.seqNumber || 0), 0) + 1;
      const memberRef = doc(collection(db, 'clubs', activeClub.id, 'members'));
      const batch = writeBatch(db);
      const memberNumber = `${deriveMemberPrefix(activeClub.nameEn, activeClub.slug)}-${String(nextSeq).padStart(3, '0')}`;
      const newMemberRecord = {
        id: memberRef.id,
        clubId: activeClub.id,
        memberNumber,
        seqNumber: nextSeq,
        name: memName.trim().slice(0, 100),
        mobile: memMobile.trim().slice(0, 30),
        email: cleanEmailLower.slice(0, 128),
        bloodGroup: memBlood,
        role: ClubRole.MEMBER,
        status: 'active',
        chandaStartMonth: getCurrentMonth(),
        joinedDate: getTodayIso(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const nextMembers = [
        ...members.map((m) => ({
          id: m.id,
          name: m.name,
          role: m.role,
          status: m.status,
          email: m.email,
        })),
        {
          id: memberRef.id,
          name: newMemberRecord.name,
          role: ClubRole.MEMBER,
          status: 'active',
          email: newMemberRecord.email,
        },
      ];
      const nextActiveCount = computeActiveMemberCount(nextMembers);
      batch.set(memberRef, newMemberRecord);
      batch.update(doc(db, 'clubs', activeClub.id), {
        memberCount: nextActiveCount,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      void syncPublicClubSnapshot({
        slug: activeClub.slug,
        clubId: activeClub.id,
        clubNameBn: activeClub.nameBn,
        clubNameEn: activeClub.nameEn,
        district: activeClub.district,
        clubCode: activeClub.clubCode,
        logoUrl: activeClub.hasLogo && activeClub.logoDataUrl ? activeClub.logoDataUrl : '',
        members: nextMembers,
        updatedBy: firebaseUser.uid,
      });
      setMemName('');
      setMemMobile('');
      setMemEmail('');
      setMemBlood('unknown');
      showNotice('success', 'নতুন সদস্য যোগ করা হয়েছে।');
    } catch {
      showNotice('error', 'সদস্য যোগ করা যায়নি।');
    } finally {
      setMemBusy(false);
    }
  };

  const handleToggleMemberStatus = async (m: TenantMember) => {
    if (!canManageMembers || isReadOnly || m.role === ClubRole.PRESIDENT) return;
    const nextStatus = m.status === 'active' ? 'inactive' : 'active';
    try {
      await updateDoc(doc(db, 'clubs', activeClub.id, 'members', m.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      const nextMembers = members.map((item) => ({
        id: item.id,
        name: item.name,
        role: item.role,
        status: item.id === m.id ? nextStatus : item.status,
        email: item.email,
      }));
      const nextActiveCount = computeActiveMemberCount(nextMembers);
      await updateDoc(doc(db, 'clubs', activeClub.id), {
        memberCount: nextActiveCount,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      void syncPublicClubSnapshot({
        slug: activeClub.slug,
        clubId: activeClub.id,
        clubNameBn: activeClub.nameBn,
        clubNameEn: activeClub.nameEn,
        district: activeClub.district,
        clubCode: activeClub.clubCode,
        logoUrl: activeClub.hasLogo && activeClub.logoDataUrl ? activeClub.logoDataUrl : '',
        members: nextMembers,
        updatedBy: firebaseUser.uid,
      });
      showNotice('success', `${m.name}-এর অবস্থা ${nextStatus === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'} করা হয়েছে।`);
    } catch {
      showNotice('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const canEditTenantSocial = (m: TenantMember | null): boolean => {
    if (!m || !firebaseUser) return false;
    const isOwn =
      (Boolean(m.uid) && m.uid === firebaseUser.uid) ||
      (Boolean(myTenantMember) && myTenantMember?.id === m.id);
    if (isOwn) return true;
    if (isPresident && !isReadOnly) return true;
    if (canManageMembers && m.role !== ClubRole.PRESIDENT && !isReadOnly) return true;
    return false;
  };

  const openTenantMemberModal = (m: TenantMember, startEdit = false) => {
    setSelectedTenantMember(m);
    setSocialDraft({
      whatsapp: m.socialLinks?.whatsapp || '',
      showWhatsapp: m.socialLinks?.showWhatsapp !== false,
      facebook: m.socialLinks?.facebook || '',
      showFacebook: m.socialLinks?.showFacebook !== false,
      instagram: m.socialLinks?.instagram || '',
      showInstagram: m.socialLinks?.showInstagram !== false,
      other: m.socialLinks?.other || '',
      showOther: m.socialLinks?.showOther !== false,
    });
    setSocialErrors({});
    setSocialEditing(startEdit && canEditTenantSocial(m));
  };

  const handleSaveTenantSocialLinks = async () => {
    if (!selectedTenantMember || !canEditTenantSocial(selectedTenantMember)) return;
    const errs = validateSocialLinksInput(socialDraft);
    setSocialErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSocialSaving(true);
    try {
      const normalized = normalizeSocialLinksForSave(socialDraft);
      await updateDoc(doc(db, 'clubs', activeClub.id, 'members', selectedTenantMember.id), {
        socialLinks: normalized,
        updatedAt: serverTimestamp(),
      });
      setSelectedTenantMember((prev) =>
        prev ? { ...prev, socialLinks: normalized } : prev,
      );
      setSocialEditing(false);
      showNotice('success', 'সোশ্যাল ও যোগাযোগ লিংক সংরক্ষিত হয়েছে।');
    } catch (err) {
      showNotice('error', getSaveErrorMessage(err));
    } finally {
      setSocialSaving(false);
    }
  };

  const getAppDefaultRole = (app: TenantApplication): ClubRole =>
    isClubRole(app.requestedRole) && app.requestedRole !== ClubRole.PRESIDENT
      ? app.requestedRole
      : ClubRole.MEMBER;

  const getJoinDefaultRole = (req: ClubMembership): ClubRole => {
    const candidate = req.appliedRole || req.role;
    return isClubRole(candidate) && candidate !== ClubRole.PRESIDENT
      ? candidate
      : ClubRole.MEMBER;
  };

  const handleApproveApp = async (app: TenantApplication) => {
    if (!canCommitMemberApproval || isReadOnly || limitReached) {
      showNotice('error', 'এই অবস্থায় অনুমোদন করা যাবে না।');
      return;
    }
    const chosenRole = appRoleSelections[app.id] || getAppDefaultRole(app);
    const appEmailLower = normalizeEmail(app.email || '');
    const appPhoneDigits = (app.mobile || '').replace(/[^0-9]/g, '');
    const existingMember = members.find(
      (m) =>
        (appEmailLower && normalizeEmail(m.email || '') === appEmailLower) ||
        (appPhoneDigits.length >= 10 &&
          (m.mobile || '').replace(/[^0-9]/g, '').endsWith(appPhoneDigits.slice(-10))),
    );
    if (
      isCommitteeRole(chosenRole) &&
      adminLimitReached &&
      (!existingMember || !isCommitteeRole(existingMember.role))
    ) {
      showNotice(
        'error',
        `কমিটি/অ্যাডমিন সীমা (${toBanglaDigits(adminLimit)} জন) পূর্ণ হয়েছে। নতুন অ্যাডমিন যুক্ত করতে প্ল্যান আপগ্রেড করুন।`,
      );
      return;
    }
    try {
      const batch = writeBatch(db);
      let nextMembers = members.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        status: m.status,
        email: m.email,
      }));

      if (existingMember) {
        const finalRole = existingMember.role || chosenRole;
        batch.update(doc(db, 'clubs', activeClub.id, 'members', existingMember.id), {
          status: 'active',
          role: finalRole,
          mobile: existingMember.mobile || app.mobile,
          email: normalizeEmail(existingMember.email || '') || appEmailLower,
          bloodGroup:
            existingMember.bloodGroup && existingMember.bloodGroup !== 'unknown'
              ? existingMember.bloodGroup
              : app.bloodGroup || 'unknown',
          updatedAt: serverTimestamp(),
        });
        nextMembers = nextMembers.map((m) =>
          m.id === existingMember.id ? { ...m, role: finalRole, status: 'active' } : m,
        );
      } else {
        const nextSeq = members.reduce((m, x) => Math.max(m, x.seqNumber || 0), 0) + 1;
        const memberRef = doc(collection(db, 'clubs', activeClub.id, 'members'));
        batch.set(memberRef, {
          id: memberRef.id,
          clubId: activeClub.id,
          memberNumber: `${deriveMemberPrefix(activeClub.nameEn, activeClub.slug)}-${String(nextSeq).padStart(3, '0')}`,
          seqNumber: nextSeq,
          name: app.name,
          mobile: app.mobile,
          email: appEmailLower,
          bloodGroup: app.bloodGroup || 'unknown',
          role: chosenRole,
          status: 'active',
          chandaStartMonth: getCurrentMonth(),
          joinedDate: getTodayIso(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        nextMembers = [
          ...nextMembers,
          { id: memberRef.id, name: app.name, role: chosenRole, status: 'active', email: appEmailLower },
        ];
      }

      const nextActiveCount = computeActiveMemberCount(nextMembers);
      batch.update(doc(db, 'clubs', activeClub.id, 'applications', app.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'clubs', activeClub.id), {
        memberCount: nextActiveCount,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      void syncPublicClubSnapshot({
        slug: activeClub.slug,
        clubId: activeClub.id,
        clubNameBn: activeClub.nameBn,
        clubNameEn: activeClub.nameEn,
        district: activeClub.district,
        clubCode: activeClub.clubCode,
        logoUrl: activeClub.hasLogo && activeClub.logoDataUrl ? activeClub.logoDataUrl : '',
        members: nextMembers,
        updatedBy: firebaseUser.uid,
      });
      showNotice('success', `${app.name} (${ROLE_META[chosenRole].label}) হিসেবে অনুমোদিত হয়েছেন।`);
    } catch {
      showNotice('error', 'আবেদন অনুমোদন করা যায়নি।');
    }
  };

  const handleJoinDecision = async (req: ClubMembership, decision: 'active' | 'rejected') => {
    if (!canCommitMemberApproval || isReadOnly) return;
    if (decision === 'active' && limitReached) {
      showNotice('error', 'সদস্য সীমা পূর্ণ হয়েছে।');
      return;
    }
    const chosenRole = joinRoleSelections[req.id] || getJoinDefaultRole(req);
    const reqEmailLower = normalizeEmail(req.userEmail || '');
    const existingMember = members.find(
      (m) =>
        (req.uid && m.uid === req.uid) ||
        (reqEmailLower && normalizeEmail(m.email || '') === reqEmailLower),
    );
    if (
      decision === 'active' &&
      isCommitteeRole(chosenRole) &&
      adminLimitReached &&
      (!existingMember || !isCommitteeRole(existingMember.role))
    ) {
      showNotice(
        'error',
        `কমিটি/অ্যাডমিন সীমা (${toBanglaDigits(adminLimit)} জন) পূর্ণ হয়েছে। নতুন অ্যাডমিন যুক্ত করতে প্ল্যান আপগ্রেড করুন।`,
      );
      return;
    }
    try {
      if (decision === 'rejected') {
        await updateDoc(doc(db, 'clubMemberships', req.id), {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        });
        showNotice('success', 'যোগদানের অনুরোধ প্রত্যাখ্যান করা হয়েছে।');
        return;
      }
      const batch = writeBatch(db);
      let finalMemberId = existingMember?.id || '';
      let finalMemberNumber = existingMember?.memberNumber || '';
      let updatedList = members.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        status: m.status,
        email: m.email,
      }));

      if (!existingMember) {
        const nextSeq = members.reduce((m, x) => Math.max(m, x.seqNumber || 0), 0) + 1;
        const memberRef = doc(collection(db, 'clubs', activeClub.id, 'members'));
        finalMemberId = memberRef.id;
        finalMemberNumber = `${deriveMemberPrefix(activeClub.nameEn, activeClub.slug)}-${String(nextSeq).padStart(3, '0')}`;
        const cleanName = (req.userName || req.userEmail || 'নতুন সদস্য').slice(0, 100);
        batch.set(memberRef, {
          id: memberRef.id,
          clubId: activeClub.id,
          memberNumber: finalMemberNumber,
          seqNumber: nextSeq,
          name: cleanName,
          mobile: '',
          email: reqEmailLower.slice(0, 128),
          bloodGroup: 'unknown',
          role: chosenRole,
          status: 'active',
          chandaStartMonth: getCurrentMonth(),
          joinedDate: getTodayIso(),
          uid: req.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        updatedList = [
          ...updatedList,
          { id: memberRef.id, name: cleanName, role: chosenRole, status: 'active', email: reqEmailLower },
        ];
      } else {
        batch.update(doc(db, 'clubs', activeClub.id, 'members', existingMember.id), {
          role: chosenRole,
          status: 'active',
          uid: req.uid,
          updatedAt: serverTimestamp(),
        });
        updatedList = updatedList.map((m) =>
          m.id === existingMember.id ? { ...m, role: chosenRole, status: 'active' } : m,
        );
      }

      const nextActiveCount = computeActiveMemberCount(updatedList);
      batch.update(doc(db, 'clubs', activeClub.id), {
        memberCount: nextActiveCount,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'clubMemberships', req.id), {
        status: 'active',
        role: chosenRole,
        memberId: finalMemberId,
        memberNumber: finalMemberNumber,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      void syncPublicClubSnapshot({
        slug: activeClub.slug,
        clubId: activeClub.id,
        clubNameBn: activeClub.nameBn,
        clubNameEn: activeClub.nameEn,
        district: activeClub.district,
        clubCode: activeClub.clubCode,
        logoUrl: activeClub.hasLogo && activeClub.logoDataUrl ? activeClub.logoDataUrl : '',
        members: updatedList,
        updatedBy: firebaseUser.uid,
      });
      showNotice(
        'success',
        `${req.userName || 'সদস্য'}-কে ${ROLE_META[chosenRole].label} পদে ক্লাবে অনুমোদন করা হয়েছে।`,
      );
    } catch {
      showNotice('error', 'অনুরোধ হালনাগাদ করা যায়নি।');
    }
  };

  const handleAddNotice = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !noticeTitle.trim() || !noticeBody.trim()) return;
    setNoticeBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', activeClub.id, 'notices'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClub.id,
        title: noticeTitle.trim().slice(0, 140),
        body: noticeBody.trim().slice(0, 1500),
        pinned: noticePinned,
        createdBy: firebaseUser.uid,
        createdByName: currentUserName,
        createdAt: serverTimestamp(),
      });
      setNoticeTitle('');
      setNoticeBody('');
      setNoticePinned(false);
      showNotice('success', 'নোটিশ প্রকাশিত হয়েছে।');
    } catch {
      showNotice('error', 'নোটিশ প্রকাশ করা যায়নি।');
    } finally {
      setNoticeBusy(false);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !chatText.trim()) return;
    if (chatRoom === 'committee' && (!isActualCommittee || !isCommitteeView)) return;
    const targetCol =
      chatRoom === 'committee' && isCommitteeView ? 'committeeChatMessages' : 'chatMessages';
    const textToSend = chatText.trim().slice(0, 1000);
    setChatBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', activeClub.id, targetCol));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClub.id,
        text: textToSend,
        senderUid: firebaseUser.uid,
        senderName: currentUserName,
        senderRole: actualRole,
        seenCount: 0,
        createdAt: serverTimestamp(),
      });
      setChatText('');
    } catch {
      showNotice('error', 'বার্তা পাঠানো যায়নি।');
    } finally {
      setChatBusy(false);
    }
  };

  const handleSaveClubSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPresident || isReadOnly) return;
    try {
      await updateDoc(doc(db, 'clubs', activeClub.id), {
        chandaAmount: Math.max(0, Number(chandaInput) || 0),
        approvalThreshold: Math.max(0, Number(thresholdInput) || 0),
        updatedAt: serverTimestamp(),
      });
      showNotice('success', 'ক্লাব সেটিংস সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleSaveSecret = async (type: 'sendx' | 'payverify') => {
    const value = type === 'sendx' ? sendxKeyDraft.trim() : payverifyKeyDraft.trim();
    if (!value) return;
    setSecretBusy(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(`/api/clubs/${encodeURIComponent(activeClub.id)}/secrets`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ type, value }),
      });
      const data = (await res.json()) as { error?: string; mask?: string };
      if (!res.ok) {
        showNotice('error', data.error || 'কী সংরক্ষণ করা যায়নি।');
        return;
      }
      if (type === 'sendx') {
        setSendxStatus({ configured: true, mask: data.mask || '••••••' });
        setSendxKeyDraft('');
      } else {
        setPayverifyStatus({ configured: true, mask: data.mask || '••••••' });
        setPayverifyKeyDraft('');
      }
      showNotice('success', 'গোপন API Key সার্ভারে এনক্রিপ্টেড অবস্থায় সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setSecretBusy(false);
    }
  };

  const computePlanBillingPrice = (planId: string) => {
    const plan = plans.find((p) => p.id === planId);
    const baseAmount = plan ? (billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice) : 0;
    if (!appliedCoupon || !plan) {
      return { baseAmount, discountAmount: 0, finalAmount: baseAmount, couponValid: false };
    }
    const res = validateAndComputeCoupon({
      code: appliedCoupon.code,
      coupons: billingCoupons,
      planId: plan.id,
      amount: baseAmount,
      clubId: activeClub.id,
      userUid: firebaseUser.uid,
      priorConfirmedPayments: clubPayments,
      usagesForCoupon: clubCouponUsages,
    });
    return {
      baseAmount,
      discountAmount: res.valid ? res.discountAmount : 0,
      finalAmount: res.valid ? res.finalAmount : baseAmount,
      couponValid: res.valid,
    };
  };

  const handleApplyCoupon = () => {
    setCouponError(null);
    const codeClean = couponInput.trim().toUpperCase();
    if (!codeClean) {
      setAppliedCoupon(null);
      setCouponError('কুপন কোড লিখুন।');
      return;
    }
    const selectedPlan = plans.find((p) => p.id === manualPlanId) || plans.find((p) => p.isActive && !p.archived);
    const sampleAmount = selectedPlan
      ? billingCycle === 'yearly'
        ? selectedPlan.yearlyPrice
        : selectedPlan.monthlyPrice
      : 0;
    const result = validateAndComputeCoupon({
      code: codeClean,
      coupons: billingCoupons,
      planId: selectedPlan?.id || '',
      amount: sampleAmount,
      clubId: activeClub.id,
      userUid: firebaseUser.uid,
      priorConfirmedPayments: clubPayments,
      usagesForCoupon: clubCouponUsages,
    });
    if (!result.valid || !result.coupon) {
      setAppliedCoupon(null);
      setCouponError(result.error || 'কুপন কোডটি সঠিক নয়।');
      return;
    }
    setAppliedCoupon(result.coupon);
    setCouponInput(result.coupon.code);
    showNotice('success', `কুপন "${result.coupon.code}" প্রয়োগ হয়েছে।`);
  };

  const handleStartCheckout = async (planId: string) => {
    if (!sellModeEnabled || activeClub.lifetimeFree) return;
    if (checkoutInFlightRef.current || billingBusy) return;
    if (activePaymentRule.mode !== 'payverify') {
      setManualPlanId(planId);
      setBillingMessage(
        activePaymentRule.mode === 'manual'
          ? 'বর্তমানে ম্যানুয়াল পেমেন্ট চালু আছে। নিচের নম্বরগুলোতে পেমেন্ট করে TrxID জমা দিন।'
          : 'বর্তমানে কোনো পেমেন্ট মাধ্যম চালু নেই।',
      );
      return;
    }
    const plan = plans.find((p) => p.id === planId && p.isActive && !p.archived && p.sellEnabled !== false);
    if (!plan) {
      showNotice('error', 'সঠিক প্যাকেজ পাওয়া যায়নি।');
      return;
    }
    checkoutInFlightRef.current = true;
    setBillingBusy(true);
    setBillingMessage(null);
    let redirecting = false;
    try {
      const token = await firebaseUser.getIdToken();
      const pricing = computePlanBillingPrice(planId);
      const returnUrl = `${window.location.origin}/club-app?tab=settings&payment=return`;
      const cancelUrl = `${window.location.origin}/club-app?tab=settings&payment=cancel`;
      const endpoint = `${PAYVERIFY_WORKER_BASE_URL}/create-session`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clubId: activeClub.id,
          clubNameBn: activeClub.nameBn,
          planId,
          planName: plan.name || planId,
          billingCycle,
          amount: pricing.finalAmount,
          originalAmount: pricing.baseAmount,
          discountAmount: pricing.discountAmount,
          currency: 'BDT',
          couponCode: pricing.couponValid ? appliedCoupon?.code : undefined,
          returnUrl,
          cancelUrl,
        }),
      });
      const rawText = (await res.text()).replace(/^\uFEFF/, '').trim();
      let payload: Record<string, unknown> = {};
      let parsedJson = false;
      try {
        if (rawText) {
          let parsed: unknown = JSON.parse(rawText);
          if (typeof parsed === 'string') {
            try {
              parsed = JSON.parse(parsed);
            } catch {
              // keep string as-is
            }
          }
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            payload = parsed as Record<string, unknown>;
            parsedJson = true;
          }
        }
      } catch {
        payload = {};
      }

      const toSafeHttpUrl = (value: unknown): string => {
        if (typeof value !== 'string') return '';
        const trimmed = value.trim();
        if (!trimmed) return '';
        try {
          const parsedUrl = new URL(trimmed);
          if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
            return parsedUrl.toString();
          }
        } catch {
          // ignore non-URL string
        }
        return '';
      };

      const isRecord = (v: unknown): v is Record<string, unknown> =>
        Boolean(v && typeof v === 'object' && !Array.isArray(v));

      const URL_KEYS = [
        'paymentUrl',
        'checkoutUrl',
        'redirectUrl',
        'url',
        'payment_url',
        'checkout_url',
        'redirect_url',
        'payUrl',
        'pay_url',
        'link',
      ] as const;

      const extractUrlFromObject = (obj: unknown): string => {
        if (!isRecord(obj)) return '';
        for (const key of URL_KEYS) {
          const hit = toSafeHttpUrl(obj[key]);
          if (hit) return hit;
        }
        return '';
      };

      const findUrlRecursive = (obj: unknown, depth = 0): string => {
        if (depth > 3 || !isRecord(obj)) return '';
        for (const [k, v] of Object.entries(obj)) {
          if (/^(return|cancel|webhook|callback|icon|logo|avatar|image)_?url$/i.test(k)) continue;
          if (/^(payment|checkout|redirect|pay)_?url$/i.test(k) || k === 'url') {
            const hit = toSafeHttpUrl(v);
            if (hit) return hit;
          }
        }
        for (const v of Object.values(obj)) {
          if (isRecord(v)) {
            const nested = findUrlRecursive(v, depth + 1);
            if (nested) return nested;
          }
        }
        return '';
      };

      const dataObj = isRecord(payload.data) ? payload.data : null;
      const sessionObj = isRecord(payload.session) ? payload.session : null;
      const resultObj = isRecord(payload.result) ? payload.result : null;

      const targetUrl =
        extractUrlFromObject(payload) ||
        extractUrlFromObject(dataObj) ||
        extractUrlFromObject(sessionObj) ||
        extractUrlFromObject(resultObj) ||
        extractUrlFromObject(dataObj?.session) ||
        extractUrlFromObject(sessionObj?.data) ||
        findUrlRecursive(payload);

      const nextSessionId = String(
        payload.sessionId ||
          payload.id ||
          dataObj?.sessionId ||
          dataObj?.id ||
          sessionObj?.sessionId ||
          sessionObj?.id ||
          resultObj?.sessionId ||
          resultObj?.id ||
          '',
      ).trim();
      if (nextSessionId) setLastSessionId(nextSessionId);

      // Safe non-secret diagnostic log to inspect exact Worker response in DevTools
      console.info('[PayVerify checkout]', {
        endpoint,
        status: res.status,
        ok: res.ok,
        parsedJson,
        hasPaymentUrl: Boolean(targetUrl),
        sessionId: nextSessionId || undefined,
        keys: Object.keys(payload),
        response: parsedJson ? payload : rawText.slice(0, 300),
      });

      // Rule: HTTP 2xx + any valid payment URL field = success -> same-tab redirect.
      if (res.ok && targetUrl) {
        redirecting = true;
        window.location.assign(targetUrl);
        return;
      }

      const pickErrorText = (...sources: Array<unknown>): string => {
        for (const src of sources) {
          if (typeof src === 'string' && src.trim()) return src.trim();
        }
        return '';
      };

      const serverErrorText = pickErrorText(
        payload.error,
        payload.message,
        dataObj?.error,
        dataObj?.message,
        sessionObj?.error,
        sessionObj?.message,
        resultObj?.error,
        resultObj?.message,
        !parsedJson && rawText ? rawText.slice(0, 200) : '',
      );

      const errMsg = !res.ok
        ? `HTTP ${res.status}: ${serverErrorText || 'PayVerify পেমেন্ট সেশন তৈরি করা যায়নি।'}`
        : serverErrorText || 'PayVerify সার্ভার থেকে পেমেন্ট লিংক পাওয়া যায়নি। আবার চেষ্টা করুন।';
      setBillingMessage(errMsg);
      showNotice('error', errMsg);
    } catch {
      const connErr = 'PayVerify সার্ভারের সাথে সংযোগ করা যায়নি। অনুগ্রহ করে পরে চেষ্টা করুন।';
      setBillingMessage(connErr);
      showNotice('error', connErr);
    } finally {
      if (!redirecting) {
        checkoutInFlightRef.current = false;
        setBillingBusy(false);
      }
    }
  };

  const handleSubmitManualPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!sellModeEnabled || !isPresident || activeClub.lifetimeFree) return;
    const plan = plans.find((p) => p.id === manualPlanId && p.isActive && !p.archived && p.sellEnabled !== false);
    if (!plan) {
      showNotice('error', 'সঠিক প্ল্যান নির্বাচন করুন।');
      return;
    }
    const rawTrx = manualTrxId.trim();
    const cleanTrx = rawTrx.toUpperCase();
    if (cleanTrx.length < 4) {
      showNotice('error', 'সঠিক TrxID বা লেনদেন রেফারেন্স লিখুন।');
      return;
    }

    const hasLocalDuplicate = clubPayments.some((p) => {
      if (p.status === 'failed' || p.status === 'cancelled') return false;
      const existing = String(p.trxId || p.providerRef || '').trim().toUpperCase();
      return Boolean(existing && existing === cleanTrx);
    });
    if (hasLocalDuplicate) {
      showNotice('error', 'এই TrxID ইতিমধ্যে ব্যবহৃত হয়েছে। নতুন লেনদেন নম্বর দিন।');
      return;
    }

    const pricing = computePlanBillingPrice(plan.id);
    setManualSubmitBusy(true);
    try {
      const trxCandidates = rawTrx === cleanTrx ? [cleanTrx] : [cleanTrx, rawTrx];
      const dupSnap = await getDocs(
        query(
          collection(db, 'subscriptionPayments'),
          where('clubId', '==', activeClub.id),
          where('trxId', 'in', trxCandidates),
          limit(5),
        ),
      ).catch(() => null);
      if (dupSnap && dupSnap.docs.some((d) => {
        const st = String(d.data()?.status || '');
        return st !== 'failed' && st !== 'cancelled';
      })) {
        showNotice('error', 'এই TrxID ইতিমধ্যে ব্যবহৃত হয়েছে। নতুন লেনদেন নম্বর দিন।');
        setManualSubmitBusy(false);
        return;
      }

      const payRef = doc(collection(db, 'subscriptionPayments'));
      await setDoc(payRef, {
        id: payRef.id,
        clubId: activeClub.id,
        clubNameBn: activeClub.nameBn,
        presidentUid: firebaseUser.uid,
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        amount: pricing.finalAmount,
        originalAmount: pricing.baseAmount,
        discountAmount: pricing.discountAmount,
        ...(pricing.couponValid && appliedCoupon
          ? { couponId: appliedCoupon.id, couponCode: appliedCoupon.code }
          : {}),
        currency: 'BDT',
        provider: 'manual',
        methodLabel: manualMethod,
        trxId: cleanTrx.slice(0, 80),
        providerRef: cleanTrx.slice(0, 80),
        senderPhone: manualSenderPhone.trim().slice(0, 30),
        ...(manualScreenshot ? { screenshotDataUrl: manualScreenshot } : {}),
        status: 'pending',
        idempotencyKey: `req_${payRef.id}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setManualTrxId('');
      setManualSenderPhone('');
      setManualScreenshot('');
      showNotice('success', 'পেমেন্ট আবেদন জমা হয়েছে — যাচাই চলছে। অ্যাডমিন অনুমোদন করলে প্ল্যান সক্রিয় হবে।');
    } catch {
      showNotice('error', 'পেমেন্ট আবেদন জমা করা যায়নি।');
    } finally {
      setManualSubmitBusy(false);
    }
  };

  const handleCancelCheckout = async () => {
    if (!lastSessionId) return;
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(`${PAYVERIFY_WORKER_BASE_URL}/cancel-session`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sessionId: lastSessionId }),
      });
      if (!res.ok && res.status !== 404) {
        showNotice('error', 'সেশন বাতিল করা যায়নি।');
        return;
      }
      setLastSessionId('');
      setBillingMessage('আগের পেমেন্ট সেশন বাতিল হয়েছে।');
    } catch {
      showNotice('error', 'সেশন বাতিল করা যায়নি।');
    }
  };

  const handleLeaveClub = async () => {
    if (isPresident) {
      showNotice('error', 'একমাত্র সভাপতি ক্লাব ছাড়তে পারবেন না।');
      return;
    }
    try {
      await leaveClub(activeClub.id);
      navigate('/portal', { replace: true });
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'বের হওয়া যায়নি।');
    }
  };

  const handleExportClubJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      club: {
        id: activeClub.id,
        nameBn: activeClub.nameBn,
        nameEn: activeClub.nameEn,
        district: activeClub.district,
        slug: activeClub.slug,
      },
      members,
      funds,
      entries,
      notices,
      meetings,
      events,
      sportsMatches,
      tournaments,
      inventory,
      socialItems,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClub.slug}-backup-${getTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('success', 'ক্লাবের সম্পূর্ণ ডেটা ব্যাকআপ ডাউনলোড হয়েছে।');
  };

  const handleExportMembersCsv = () => {
    const header = 'MemberNumber,Name,Role,Mobile,BloodGroup,Status\n';
    const rows = members
      .map((m) =>
        [
          m.memberNumber,
          `"${(m.name || '').replace(/"/g, '""')}"`,
          ROLE_META[m.role]?.label || m.role,
          m.mobile || '',
          m.bloodGroup || '',
          m.status,
        ].join(','),
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClub.slug}-members-${getTodayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('success', 'সদস্য তালিকা CSV ডাউনলোড হয়েছে।');
  };

  const rawNavGroups: NavGroup[] = [
    {
      label: 'প্রধান',
      items: [
        { id: 'home', label: 'হোম', icon: Home },
        { id: 'feed', label: 'নিউজ ফিড', icon: Newspaper },
        { id: 'card', label: 'আমার কার্ড', icon: CreditCard },
        { id: 'calendar', label: 'ক্যালেন্ডার', icon: CalendarDays },
        { id: 'tasks', label: 'কাজ ও দায়িত্ব', icon: CheckSquare },
        { id: 'chat', label: 'চ্যাট', icon: MessageCircle },
        {
          id: 'notifications',
          label: 'নোটিফিকেশন',
          icon: Bell,
          badge: isPresident && pendingApprovalsTotal + pendingExpenseCount > 0
            ? pendingApprovalsTotal + pendingExpenseCount
            : undefined,
        },
      ],
    },
    {
      label: 'সদস্য ও হিসাব',
      items: [
        { id: 'members', label: 'সদস্য', icon: Users },
        {
          id: 'finance',
          label: effectiveRole === ClubRole.MEMBER ? 'আমার চাঁদা ও হিসাব' : 'হিসাব ও চাঁদা',
          icon: Wallet,
        },
        { id: 'fundraising', label: 'তহবিল সংগ্রহ ও দাতা', icon: HandCoins },
        { id: 'sponsors', label: 'স্পন্সর CRM', icon: Briefcase },
        { id: 'attendance', label: 'হাজিরা', icon: ClipboardCheck },
        { id: 'alumni', label: 'প্রাক্তন সদস্য', icon: GraduationCap },
      ],
    },
    {
      label: 'কার্যক্রম ও কমিউনিটি',
      items: [
        { id: 'notices', label: 'নোটিশ ও সভা', icon: Megaphone, badge: notices.length || undefined },
        { id: 'events', label: 'অনুষ্ঠান', icon: CalendarHeart },
        { id: 'volunteers', label: 'স্বেচ্ছাসেবী', icon: HandHelping },
        { id: 'sports', label: 'খেলাধুলা', icon: Trophy },
        { id: 'social', label: 'সামাজিক কাজ', icon: HeartHandshake },
        { id: 'relief', label: 'ত্রাণ সমন্বয়', icon: HandHelping },
        { id: 'training', label: 'প্রশিক্ষণ ও কোর্স', icon: BookOpen },
        { id: 'gallery', label: 'গ্যালারি ও ইতিহাস', icon: Images },
        { id: 'achievements', label: 'অর্জন ও লিডারবোর্ড', icon: Award },
      ],
    },
    {
      label: 'ভোট, নথি ও সম্পদ',
      items: [
        { id: 'elections', label: 'নির্বাচন', icon: Vote },
        { id: 'polls', label: 'মতামত জরিপ', icon: BarChart3 },
        { id: 'vault', label: 'নথি ও আর্কাইভ', icon: FolderOpen },
        { id: 'constitution', label: 'গঠনতন্ত্র', icon: FileCheck2 },
        { id: 'certificates', label: 'সার্টিফিকেট ও ID', icon: CreditCard },
        { id: 'inventory', label: 'ইনভেন্টরি / জিনিসপত্র', icon: Package },
        { id: 'assets', label: 'ক্লাব সম্পদ', icon: Package },
        { id: 'library', label: 'লাইব্রেরি', icon: BookOpen },
      ],
    },
    {
      label: 'পরিচালনা ও সহায়তা',
      items: [
        { id: 'insights', label: 'ইনসাইট', icon: BarChart3 },
        {
          id: 'approvals',
          label: 'অনুমোদন',
          icon: ShieldCheck,
          badge: pendingApprovalsTotal + pendingExpenseCount || undefined,
        },
        {
          id: 'access',
          label: 'অ্যাক্সেস কন্ট্রোল',
          icon: KeyRound,
        },
        {
          id: 'applications',
          label: 'সদস্য আবেদন',
          icon: UserCheck,
          badge: pendingApprovalsTotal || undefined,
        },
        { id: 'publicPage', label: 'পাবলিক ক্লাব পেজ', icon: Globe },
        { id: 'clubProfile', label: canManageMembers ? 'ক্লাব প্রোফাইল' : 'আমাদের ক্লাব', icon: Building2 },
        { id: 'help', label: canManageMembers ? 'সাহায্য ও সেটআপ' : 'সাহায্য ও নির্দেশিকা', icon: HelpCircle },
        { id: 'settings', label: 'সেটিংস', icon: Settings },
      ],
    },
  ];

  // Basic roles stay locked always; extra access grants only ADD tabs (e.g. memberApproval).
  const canSeeTabWithExtra = (id: TenantTab): boolean => {
    if (id === 'applications') return canViewApplications;
    if (id === 'access') return isPresident;
    return canSeeTenantTab(id, effectiveRole, isCommitteeView);
  };

  const navGroups: NavGroup[] = rawNavGroups
    .map((grp) => ({
      ...grp,
      items: grp.items.filter((item) => canSeeTabWithExtra(item.id)),
    }))
    .filter((grp) => grp.items.length > 0);

  const visibleTab = canSeeTabWithExtra(tab) ? tab : 'home';

  const statusLabel = activeClubStatus
    ? SUBSCRIPTION_STATUS_LABELS[activeClubStatus]
    : 'সক্রিয়';
  const clubAccent = activeClub.themeColor || '#059669';

  return (
    <div className="relative z-10 min-h-dvh pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:pb-8 lg:pl-[268px]">
      {/* Desktop Categorized Sidebar (Full 36-Tab Banbaria Parity) */}
      <aside className="glass-surface fixed bottom-3 left-3 top-3 z-30 hidden w-[246px] flex-col rounded-[24px] p-3.5 lg:flex">
        <div className="flex items-center gap-2.5">
          <BrandMark
            logoUrl={activeClub.logoDataUrl || undefined}
            monogram={deriveClubMonogram(activeClub.nameEn, activeClub.nameBn)}
            size="sm"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#065F46]">{activeClub.nameBn}</p>
            <p className="truncate text-[11px] text-[#47635A]">
              {activeClub.district} · {CLUB_TYPE_LABELS[activeClub.clubType] || 'ক্লাব'}
            </p>
          </div>
        </div>

        <div className="mt-2.5 empty:hidden">
          <ClubSwitcher compact />
        </div>

        <nav className="mt-2.5 flex-1 space-y-2.5 overflow-y-auto pr-1 no-scrollbar">
          {navGroups.map((grp, idx) => (
            <div key={grp.label} className={`space-y-0.5 ${idx > 0 ? 'border-t border-[#065F46]/10 pt-2' : ''}`}>
              <p className="px-2.5 pb-1 text-[10px] font-bold tracking-wide text-[#47635A]/80">
                {grp.label}
              </p>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = visibleTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`tap-scale flex min-h-[34px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1 text-left text-xs font-semibold ${
                      active
                        ? 'text-white shadow-sm'
                        : 'text-[#47635A] hover:bg-white/85 hover:text-[#10231C]'
                    }`}
                    style={active ? { backgroundColor: clubAccent } : undefined}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate whitespace-nowrap">{item.label}</span>
                    </span>
                    {Boolean(item.badge && item.badge > 0) && (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          active ? 'bg-white/25 text-white' : 'bg-amber-500 text-white'
                        }`}
                      >
                        {toBanglaDigits(item.badge!)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="mt-2 space-y-2 border-t border-[#065F46]/10 pt-2.5">
          <Link
            to="/profile"
            className="flex min-h-[38px] items-center justify-between gap-2 rounded-xl bg-white/80 px-3 text-xs font-semibold text-[#10231C]"
          >
            <span className="truncate">{currentUserName}</span>
            <span className="shrink-0 text-[10px] font-bold text-[#059669]">
              {ROLE_META[effectiveRole]?.label}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => {
              markCleanLogout();
              navigate('/login', { replace: true });
              void logout();
            }}
            className="tap-scale flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="glass-surface sticky top-0 z-30 flex flex-col gap-2 rounded-b-[18px] px-4 py-2.5 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <BrandMark
              logoUrl={activeClub.logoDataUrl || undefined}
              monogram={deriveClubMonogram(activeClub.nameEn, activeClub.nameBn)}
              size="sm"
              className="!h-8 !w-8"
            />
            <span className="truncate text-sm font-bold text-[#065F46]">
              {activeClub.nameBn}
            </span>
          </div>
          {(sellModeEnabled || isSuspended) && (
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isExpired || isSuspended
                  ? 'bg-rose-100 text-rose-800'
                  : activeClubStatus === 'trial'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-[#065F46]'
              }`}
            >
              {statusLabel}
            </span>
          )}
        </div>
        <div className="empty:hidden">
          <ClubSwitcher compact />
        </div>
      </header>

      {/* Mobile Full-Menu Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#F4F8F6] dark:bg-[#06130E] lg:hidden">
          <div className="flex items-center justify-between border-b border-[#065F46]/10 bg-white px-4 py-3">
            <div className="flex items-center gap-2">
              <BrandMark
                logoUrl={activeClub.logoDataUrl || undefined}
                monogram={deriveClubMonogram(activeClub.nameEn, activeClub.nameBn)}
                size="sm"
              />
              <div>
                <p className="text-sm font-bold text-[#10231C]">{activeClub.nameBn}</p>
                <p className="text-[11px] text-[#059669]">{ROLE_META[effectiveRole]?.label}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#10231C]"
              aria-label="মেনু বন্ধ করুন"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 pb-10">
            {navGroups.map((grp) => (
              <div key={grp.label} className="space-y-2">
                <p className="text-xs font-bold text-[#47635A]">{grp.label}</p>
                <div className="grid grid-cols-2 gap-2">
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = visibleTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectTab(item.id)}
                        className={`flex min-h-[44px] items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-bold ${
                          active
                            ? 'border-transparent text-white shadow-sm'
                            : 'border-[#065F46]/12 bg-white text-[#10231C]'
                        }`}
                        style={active ? { backgroundColor: clubAccent } : undefined}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {Boolean(item.badge && item.badge > 0) && (
                          <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] tabular-nums text-white">
                            {toBanglaDigits(item.badge!)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex gap-2 border-t border-[#065F46]/10 pt-4">
              <Link
                to="/profile"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[#065F46]/15 bg-white text-xs font-bold text-[#065F46]"
              >
                আমার প্রোফাইল
              </Link>
              <button
                type="button"
                onClick={() => {
                  markCleanLogout();
                  navigate('/login', { replace: true });
                  void logout();
                }}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-50 text-xs font-bold text-rose-700"
              >
                <LogOut className="h-4 w-4" />
                <span>লগআউট</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="mx-auto max-w-6xl space-y-4 px-4 pt-4 lg:px-6 lg:pt-6">
        <Suspense fallback={<TabSkeleton />}>
        {noticeBanner && (
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              noticeBanner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46]'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <span>{noticeBanner.text}</span>
            <button type="button" onClick={() => setNoticeBanner(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Platform Broadcast Banners */}
        {visibleBroadcasts.map((b) => (
          <div
            key={b.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-emerald-950"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold">{b.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">{b.message}</p>
            </div>
            <button
              type="button"
              onClick={() => void dismissBroadcast(b.id)}
              aria-label="বন্ধ করুন"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}

        {/* Read-only Suspended Notice (always shown if suspended) */}
        {isSuspended && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-900">
            <p className="flex items-center gap-2 text-sm font-bold">
              <Lock className="h-4 w-4" />
              <span>এই ক্লাবটি সাময়িকভাবে স্থগিত করা হয়েছে</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              কারণ: {activeClub.suspendReason || 'অ্যাডমিন যাচাই চলছে।'} আপনার সব ডেটা নিরাপদে সংরক্ষিত আছে (শুধু দেখার জন্য খোলা)।
            </p>
          </div>
        )}

        {/* Expired Paywall Banner (ONLY when sellModeEnabled is ON) */}
        {sellModeEnabled && isExpired && !isSuspended && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <Lock className="h-4 w-4 text-amber-700" />
                <span>ফ্রি ট্রায়াল বা সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে</span>
              </p>
              <p className="mt-0.5 text-xs text-amber-900">
                আপনার ক্লাবের কোনো ডেটা মুছে ফেলা হয়নি। সব তথ্য এখন রিড-অনলি অবস্থায় দেখা যাচ্ছে — চালু রাখতে নবায়ন করুন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => selectTab('settings')}
              className="tap-scale inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl bg-amber-700 px-4 text-xs font-bold text-white hover:bg-amber-800"
            >
              প্ল্যান নবায়ন করুন
            </button>
          </div>
        )}

        {/* Cross-promo card (ONLY when sellModeEnabled AND activeClubStatus === 'trial') */}
        {sellModeEnabled &&
          platformSettings.crossPromoEnabled &&
          activeClubStatus === 'trial' &&
          platformSettings.crossPromoTitle && (
            <div className="glass-surface flex flex-col gap-2 rounded-2xl border border-emerald-200 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#065F46]">{platformSettings.crossPromoTitle}</p>
                <p className="text-xs text-[#47635A]">{platformSettings.crossPromoText}</p>
              </div>
              {platformSettings.crossPromoLink && (
                <a
                  href={platformSettings.crossPromoLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                >
                  <span>বিস্তারিত</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

        {/* HOME TAB */}
        {visibleTab === 'home' && (
          <div className="space-y-4">
            <section className="glass-surface rounded-[24px] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-[#10231C] sm:text-2xl">
                      {activeClub.nameBn}
                    </h1>
                    {(sellModeEnabled || isSuspended) && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          activeClubStatus === 'trial'
                            ? 'bg-amber-100 text-amber-800'
                            : activeClubStatus === 'active' || activeClubStatus === 'lifetime_free'
                              ? 'bg-emerald-100 text-[#065F46]'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {statusLabel}
                        {sellModeEnabled && activeClubStatus === 'trial' && activeDaysRemaining !== null
                          ? ` · ${toBanglaDigits(Math.max(0, activeDaysRemaining))} দিন বাকি`
                          : ''}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#47635A]">
                    {activeClub.nameEn} · {activeClub.district} · {CLUB_TYPE_LABELS[activeClub.clubType] || 'ক্লাব'}
                    {sellModeEnabled ? ` · প্ল্যান: ${activeClub.planName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopySlug}
                  className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>আবেদন লিংক কপি করুন</span>
                </button>
              </div>

              <ClubQuickLinksRow clubId={activeClub.id} className="mt-3" />

              {/* Club-scoped instant search */}
              <div className="relative mt-4">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  type="search"
                  value={clubSearchQuery}
                  onChange={(e) => setClubSearchQuery(e.target.value)}
                  placeholder={`${activeClub.nameBn}-এ সদস্য, নোটিশ বা লেনদেন খুঁজুন…`}
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white/95 pl-10 pr-9 text-sm text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
                />
                {clubSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setClubSearchQuery('')}
                    aria-label="খোঁজা মুছুন"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#47635A] hover:bg-emerald-50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {clubSearchQuery.trim() && (() => {
                const q = clubSearchQuery.trim();
                const hitMembers = isCommitteeView
                  ? members.filter((m) =>
                      matchesAllWords(
                        [
                          m.name,
                          m.mobile || '',
                          m.memberNumber || '',
                          formatCanonicalMemberId(m.memberNumber),
                          m.email || '',
                          getBloodSearchTerms(m.bloodGroup),
                          (ROLE_META[m.role] || ROLE_META[ClubRole.MEMBER]).label,
                          getRoleSearchTerms(m.role),
                        ],
                        q,
                      ),
                    )
                  : [];
                const hitNotices = notices.filter((n) =>
                  matchesAllWords([n.title || '', n.body || ''], q),
                );
                const hitEntries = canViewClubFinance
                  ? entries.filter((en) =>
                      matchesAllWords([en.category || '', en.note || ''], q),
                    )
                  : [];
                const totalHits = hitMembers.length + hitNotices.length + hitEntries.length;
                return (
                  <div className="mt-2.5 rounded-2xl border border-emerald-200 bg-white/95 p-3.5 text-xs space-y-2.5 shadow-sm">
                    {totalHits === 0 ? (
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-[#10231C]">কোনো ফলাফল পাওয়া যায়নি</p>
                        <button
                          type="button"
                          onClick={() => setClubSearchQuery('')}
                          className="rounded-lg border border-[#10231C]/12 px-2.5 py-1 text-[11px] font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
                        >
                          খোঁজ মুছুন
                        </button>
                      </div>
                    ) : (
                      <>
                        {hitMembers.length > 0 && (
                          <div className="space-y-1">
                            <p className="font-bold text-[#065F46]">সদস্য ({toBanglaDigits(hitMembers.length)})</p>
                            {hitMembers.slice(0, 4).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => selectTab('members')}
                                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-emerald-50"
                              >
                                <span className="font-semibold text-[#10231C]">
                                  <SearchHighlightText text={m.name} query={q} />
                                </span>
                                <span className="text-[11px] tabular-nums text-[#47635A]">
                                  {formatCanonicalMemberId(m.memberNumber)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        {hitNotices.length > 0 && (
                          <div className="space-y-1 border-t border-[#10231C]/8 pt-2">
                            <p className="font-bold text-[#065F46]">নোটিশ ({toBanglaDigits(hitNotices.length)})</p>
                            {hitNotices.slice(0, 3).map((n) => (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() => selectTab('notices')}
                                className="block w-full truncate rounded-lg px-2 py-1.5 text-left font-medium text-[#10231C] hover:bg-emerald-50"
                              >
                                <SearchHighlightText text={n.title} query={q} />
                              </button>
                            ))}
                          </div>
                        )}
                        {hitEntries.length > 0 && (
                          <div className="space-y-1 border-t border-[#10231C]/8 pt-2">
                            <p className="font-bold text-[#065F46]">লেনদেন ({toBanglaDigits(hitEntries.length)})</p>
                            {hitEntries.slice(0, 3).map((en) => (
                              <button
                                key={en.id}
                                type="button"
                                onClick={() => selectTab('finance')}
                                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-emerald-50"
                              >
                                <span className="truncate font-medium text-[#10231C]">{en.note || en.category}</span>
                                <span className="shrink-0 font-bold text-[#065F46]">৳{toBanglaDigits(en.amount)}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* Active Role Welcome Header */}
            <section className="rounded-2xl border border-[#065F46]/12 bg-white/90 px-4 py-3.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#065F46]">
                    {ROLE_META[effectiveRole].dashboardTitle}
                  </h2>
                  <p className="text-xs text-[#47635A]">
                    {ROLE_META[effectiveRole].dashboardSubtitle}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${ROLE_META[effectiveRole].badgeBg} ${ROLE_META[effectiveRole].badgeText}`}
                >
                  {ROLE_META[effectiveRole].label}
                </span>
              </div>
            </section>

            {/* Role-Specific KPI & Quick Actions */}
            {effectiveRole === ClubRole.PRESIDENT && (
              <>
                <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">মোট সদস্য</p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                      {toBanglaDigits(activeMembersCount)}
                      {sellModeEnabled && (
                        <span className="ml-1 text-xs font-medium text-[#47635A]">/ {toBanglaDigits(memberLimit)}</span>
                      )}
                    </p>
                  </article>
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">তহবিল ব্যালেন্স</p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
                      ৳{toBanglaDigits(totalBalance)}
                    </p>
                  </article>
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">অপেক্ষমাণ আবেদন</p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-700">
                      {toBanglaDigits(pendingApprovalsTotal)}
                    </p>
                  </article>
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">নোটিশ ও সভা</p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
                      {toBanglaDigits(notices.length + meetings.length)}
                    </p>
                  </article>
                </section>
                <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => selectTab('applications')}
                    className="tap-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-3 text-xs font-bold text-white"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>আবেদন ও অনুমোদন</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab('finance')}
                    className="tap-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    <Wallet className="h-4 w-4" />
                    <span>অর্থ ও চাঁদা</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab('notices')}
                    className="tap-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    <Megaphone className="h-4 w-4" />
                    <span>নোটিশ প্রকাশ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab('meetings')}
                    className="tap-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    <CalendarClock className="h-4 w-4" />
                    <span>সভা ডাকুন</span>
                  </button>
                </section>
              </>
            )}

            {effectiveRole === ClubRole.GENERAL_SECRETARY && (
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">মোট সদস্য</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                    {toBanglaDigits(activeMembersCount)}
                    {sellModeEnabled && (
                      <span className="ml-1 text-xs font-medium text-[#47635A]">/ {toBanglaDigits(memberLimit)}</span>
                    )}
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">যাচাই বাকি আবেদন</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-700">
                    {toBanglaDigits(pendingApprovalsTotal)}
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">নোটিশ ও সভা</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
                    {toBanglaDigits(notices.length + meetings.length)}
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">চ্যাট বার্তা</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
                    {toBanglaDigits(messages.length)}
                  </p>
                </article>
              </section>
            )}

            {effectiveRole === ClubRole.CASHIER && (
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">মোট তহবিল ব্যালেন্স</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                    ৳{toBanglaDigits(totalBalance)}
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">মোট আয়</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
                    +৳{toBanglaDigits(totalIncome)}
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">মোট ব্যয়</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-700">
                    -৳{toBanglaDigits(totalExpense)}
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">নির্ধারিত চাঁদা</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
                    ৳{toBanglaDigits(activeClub.chandaAmount || 0)}
                  </p>
                </article>
              </section>
            )}

            {effectiveRole === ClubRole.SPORTS_SECRETARY && (
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">মোট ম্যাচ</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                    {toBanglaDigits(sportsMatches.length)}
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">টুর্নামেন্ট</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
                    {toBanglaDigits(tournaments.length)}
                  </p>
                </article>
                <article className="list-card col-span-2 rounded-[22px] p-4 lg:col-span-1">
                  <p className="text-xs font-semibold text-[#47635A]">সরঞ্জাম ও স্টক</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#059669]">
                    {toBanglaDigits(inventory.filter((x) => !x.archived).length)}
                  </p>
                </article>
              </section>
            )}

            {effectiveRole === ClubRole.SOCIAL_WELFARE_SECRETARY && (
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">নিবন্ধিত রক্তদাতা</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-700">
                    {toBanglaDigits(members.filter((m) => m.bloodGroup && m.bloodGroup !== 'unknown').length)} জন
                  </p>
                </article>
                <article className="list-card rounded-[22px] p-4">
                  <p className="text-xs font-semibold text-[#47635A]">সামাজিক কার্যক্রম</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                    {toBanglaDigits(socialItems.length)}
                  </p>
                </article>
                <article className="list-card col-span-2 rounded-[22px] p-4 lg:col-span-1">
                  <p className="text-xs font-semibold text-[#47635A]">মোট সক্রিয় সদস্য</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
                    {toBanglaDigits(activeMembersCount)} জন
                  </p>
                </article>
              </section>
            )}

            {effectiveRole !== ClubRole.PRESIDENT &&
              effectiveRole !== ClubRole.GENERAL_SECRETARY &&
              effectiveRole !== ClubRole.CASHIER &&
              effectiveRole !== ClubRole.SPORTS_SECRETARY &&
              effectiveRole !== ClubRole.SOCIAL_WELFARE_SECRETARY && (
                <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">আমার সদস্য নম্বর</p>
                    <p className="mt-1 text-xl font-extrabold tabular-nums text-[#065F46]">
                      {formatCanonicalMemberId(myTenantMember?.memberNumber || activeMembership?.memberNumber) || 'সক্রিয়'}
                    </p>
                  </article>
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">মাসিক চাঁদার হার</p>
                    <p className="mt-1 text-xl font-extrabold tabular-nums text-teal-800">
                      ৳{toBanglaDigits(activeClub.chandaAmount || 0)}
                    </p>
                  </article>
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">রক্তের গ্রুপ</p>
                    <p className="mt-1 flex items-center gap-1 text-xl font-extrabold text-rose-700">
                      <Droplet className="h-4 w-4" />
                      <span>
                        {myTenantMember?.bloodGroup && myTenantMember.bloodGroup !== 'unknown'
                          ? myTenantMember.bloodGroup
                          : profile?.bloodGroup || '—'}
                      </span>
                    </p>
                  </article>
                  <article className="list-card rounded-[22px] p-4">
                    <p className="text-xs font-semibold text-[#47635A]">ক্লাব নোটিশ</p>
                    <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-700">
                      {toBanglaDigits(notices.length)} টি
                    </p>
                  </article>
                </section>
              )}

            {/* Shared Banbaria-Parity President Dashboard Extras & All Modules Grid */}
            <TenantDashboardHomeExtras
              club={activeClub}
              userRole={effectiveRole}
              members={members}
              entries={entries}
              notices={notices}
              meetings={meetings}
              events={events}
              pendingApprovalsCount={pendingApprovalsTotal}
              onSelectTab={selectTab}
            />
          </div>
        )}

        {/* APPLICATIONS & APPROVALS TAB */}
        {visibleTab === 'applications' && canViewApplications && (
          <div className="space-y-4">
            {canManageMembers && (
            <ClubInviteTools
              clubId={activeClub.id}
              clubSlug={activeClub.slug}
              clubNameBn={activeClub.nameBn}
              clubNameEn={activeClub.nameEn}
              clubType={activeClub.clubType}
              memberCount={activeClub.memberCount}
              district={activeClub.district}
              initialClubCode={activeClub.clubCode || ''}
              canManage={canManageMembers}
              canManageCode={isPresident}
              onToast={showNotice}
            />
            )}

            <section className="glass-surface rounded-[24px] p-5 space-y-3">
              <h2 className="text-base font-bold text-[#065F46]">
                অ্যাকাউন্ট যোগদানের অনুরোধ ({toBanglaDigits(pendingJoins.length)})
              </h2>
              {pendingJoins.length === 0 ? (
                <p className="text-xs text-[#47635A]">কোনো অপেক্ষমাণ যোগদান অনুরোধ নেই।</p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {pendingJoins.map((req) => {
                    const defaultRole = getJoinDefaultRole(req);
                    const selectedRole = joinRoleSelections[req.id] || defaultRole;
                    return (
                      <div
                        key={req.id}
                        className="flex flex-col justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#10231C]">
                            {req.userName || req.userEmail || 'নতুন আবেদনকারী'}
                          </p>
                          <p className="truncate text-[11px] font-semibold text-[#065F46]">
                            আবেদিত পদ: {ROLE_META[defaultRole].label}
                          </p>
                        </div>
                        {canCommitMemberApproval && !isReadOnly && (
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <select
                            aria-label="অনুমোদিত পদ"
                            value={selectedRole}
                            onChange={(e) =>
                              setJoinRoleSelections((prev) => ({
                                ...prev,
                                [req.id]: e.target.value as ClubRole,
                              }))
                            }
                            className="min-h-[36px] rounded-xl border border-emerald-300 bg-white px-2 text-xs font-semibold text-[#10231C]"
                          >
                            {ROLE_ORDER.filter((r) => r !== ClubRole.PRESIDENT).map((r) => (
                              <option key={r} value={r}>
                                {ROLE_META[r].label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleJoinDecision(req, 'active')}
                            className="tap-scale inline-flex min-h-[36px] items-center rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                          >
                            অনুমোদন
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleJoinDecision(req, 'rejected')}
                            className="tap-scale inline-flex min-h-[36px] items-center rounded-xl bg-rose-50 px-2.5 text-xs font-bold text-rose-700"
                          >
                            বাতিল
                          </button>
                        </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="glass-surface rounded-[24px] p-5 space-y-3">
              <h2 className="text-base font-bold text-[#065F46]">
                পাবলিক লিংকে সদস্য আবেদন ({toBanglaDigits(pendingApps.length)})
              </h2>
              {pendingApps.length === 0 ? (
                <p className="text-xs text-[#47635A]">কোনো নতুন পাবলিক আবেদন নেই।</p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {pendingApps.map((app) => {
                    const defaultRole = getAppDefaultRole(app);
                    const selectedRole = appRoleSelections[app.id] || defaultRole;
                    return (
                      <div
                        key={app.id}
                        className="flex flex-col justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#10231C]">{app.name}</p>
                          <p className="text-xs text-[#47635A]">
                            {app.mobile} · {app.bloodGroup}
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold text-[#065F46]">
                            আবেদিত পদ: {ROLE_META[defaultRole].label}
                          </p>
                        </div>
                        {canCommitMemberApproval && !isReadOnly && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <select
                            aria-label="অনুমোদিত পদ"
                            value={selectedRole}
                            onChange={(e) =>
                              setAppRoleSelections((prev) => ({
                                ...prev,
                                [app.id]: e.target.value as ClubRole,
                              }))
                            }
                            className="min-h-[38px] rounded-xl border border-amber-300 bg-white px-2 text-xs font-semibold text-[#10231C]"
                          >
                            {ROLE_ORDER.filter((r) => r !== ClubRole.PRESIDENT).map((r) => (
                              <option key={r} value={r}>
                                {ROLE_META[r].label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleApproveApp(app)}
                            className="tap-scale inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>অনুমোদন</span>
                          </button>
                        </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* MEMBERS TAB */}
        {visibleTab === 'members' && canSeeTenantTab('members', effectiveRole, isCommitteeView) && (
          <div className="space-y-4">
            <ClubQuickLinksRow clubId={activeClub.id} compact />
            {limitReached && canManageMembers && (
              <div className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-semibold text-amber-950">
                  সদস্য সীমা ({toBanglaDigits(memberLimit)} জন) পূর্ণ হয়েছে। নতুন সদস্য যোগ করতে প্ল্যান আপগ্রেড করুন।
                </p>
                {isPresident && (
                  <button
                    type="button"
                    onClick={() => selectTab('settings')}
                    className="tap-scale inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                  >
                    আপগ্রেড করুন
                  </button>
                )}
              </div>
            )}

            {canManageMembers && !isReadOnly && (
              <form onSubmit={handleAddMember} className="glass-surface rounded-[24px] p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#10231C]">নতুন সদস্য যোগ করুন</h2>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <input
                    type="text"
                    value={memName}
                    onChange={(e) => setMemName(e.target.value)}
                    placeholder="পূর্ণ নাম *"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <input
                    type="tel"
                    value={memMobile}
                    onChange={(e) => setMemMobile(e.target.value)}
                    placeholder="মোবাইল নম্বর *"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <input
                    type="email"
                    value={memEmail}
                    onChange={(e) => setMemEmail(e.target.value)}
                    placeholder="ইমেইল (ঐচ্ছিক)"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <select
                    value={memBlood}
                    onChange={(e) => setMemBlood(e.target.value)}
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  >
                    <option value="unknown">রক্তের গ্রুপ</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={memBusy || limitReached}
                    className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{memBusy ? 'যোগ হচ্ছে…' : 'সদস্য যোগ'}</span>
                  </button>
                </div>
              </form>
            )}

            <ClubInviteTools
              clubId={activeClub.id}
              clubSlug={activeClub.slug}
              clubNameBn={activeClub.nameBn}
              clubNameEn={activeClub.nameEn}
              clubType={activeClub.clubType}
              memberCount={activeClub.memberCount}
              district={activeClub.district}
              initialClubCode={activeClub.clubCode || ''}
              canManage={canManageMembers}
              canManageCode={isPresident}
              onToast={showNotice}
            />

            <section className="glass-surface space-y-3.5 rounded-[24px] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#10231C]">
                    সকল সদস্য ({toBanglaDigits(members.length)})
                  </h2>
                  <p className="text-xs text-[#47635A]">
                    সভাপতিসহ নিজ ক্লাবের সকল সদস্য ও যোগাযোগ লিংক
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#065F46]">
                    <PresenceDot online={onlineMembersCount > 0} size="xs" />
                    <span className="tabular-nums">
                      এখন অনলাইন: {toBanglaDigits(onlineMembersCount)} জন
                    </span>
                  </span>
                  {myTenantMember && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => openTenantMemberModal(myTenantMember, true)}
                      className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>আমার সোশ্যাল লিংক</span>
                    </button>
                  )}
                  {canManageMembers && (
                    <button
                      type="button"
                      onClick={handleExportMembersCsv}
                      className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>CSV ডাউনলোড</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Beautiful Top Search Bar */}
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#065F46]/15 bg-white px-3.5 py-1 shadow-xs focus-within:border-[#059669] focus-within:ring-2 focus-within:ring-[#059669]/15">
                <Search className="h-4.5 w-4.5 shrink-0 text-[#059669]" />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="নাম, মোবাইল, WhatsApp, রক্তের গ্রুপ, পদবি বা সদস্য আইডি…"
                  aria-label="সদস্য খুঁজুন"
                  className="min-h-[42px] w-full bg-transparent text-sm font-medium text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none"
                />
                {memberSearch && (
                  <button
                    type="button"
                    onClick={() => setMemberSearch('')}
                    aria-label="সার্চ মুছুন"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#47635A] hover:bg-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Compact Role & Blood Filters */}
              <div className="flex flex-wrap items-center gap-2">
                {([
                  { id: 'all', label: 'সবাই' },
                  { id: 'online', label: 'অনলাইন' },
                  { id: 'committee', label: 'কমিটি' },
                  { id: 'member', label: 'সাধারণ সদস্য' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMemberRoleFilter(opt.id)}
                    className={`tap-scale min-h-[38px] rounded-full border px-3.5 text-xs font-bold transition-colors ${
                      memberRoleFilter === opt.id
                        ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#065F46]/12 bg-white text-[#47635A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <select
                  aria-label="রক্তের গ্রুপ ফিল্টার"
                  value={memberBloodFilter}
                  onChange={(e) => setMemberBloodFilter(e.target.value)}
                  className="h-[38px] rounded-full border border-[#065F46]/12 bg-white px-3 text-xs font-bold text-[#10231C] focus:border-[#059669] focus:outline-none"
                >
                  <option value="all">সব রক্তের গ্রুপ</option>
                  {MEMBER_BLOOD_GROUPS.filter((bg) => bg.value !== 'unknown').map((bg) => (
                    <option key={bg.value} value={bg.value}>
                      {bg.label}
                    </option>
                  ))}
                </select>
              </div>

              {filteredMembers.length === 0 ? (
                <div className="rounded-2xl bg-[#F8FAF9] p-6 text-center text-sm text-[#47635A]">
                  খোঁজার সাথে মিলে এমন কোনো সদস্য পাওয়া যায়নি।
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {filteredMembers.map((m) => {
                    const rm = ROLE_META[m.role] || ROLE_META[ClubRole.MEMBER];
                    const presence = getMemberPresence({ uid: m.uid, memberId: m.id });
                    const canToggle =
                      canManageMembers && m.role !== ClubRole.PRESIDENT && !isReadOnly;
                    return (
                      <article
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openTenantMemberModal(m, false)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openTenantMemberModal(m, false);
                          }
                        }}
                        className="list-card tap-scale cursor-pointer rounded-[20px] p-4 text-left transition-colors hover:bg-white"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <PresenceDot online={presence.online} size="sm" />
                              <p className="truncate text-sm font-bold text-[#10231C]">{m.name}</p>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${rm.badgeBg} ${rm.badgeText}`}
                              >
                                {rm.label}
                              </span>
                              <span className="text-[11px] font-bold tabular-nums text-[#065F46]">
                                {formatCanonicalMemberId(m.memberNumber)}
                              </span>
                            </div>
                            {!presence.online && presence.lastActiveLabel && (
                              <p className="mt-1 truncate text-[11px] text-[#47635A]">
                                শেষ সক্রিয়: {presence.lastActiveLabel}
                              </p>
                            )}
                          </div>
                          {m.bloodGroup && m.bloodGroup !== 'unknown' && (
                            <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                              {m.bloodGroup}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                            {m.mobile && (
                              <span className="text-sm font-semibold tabular-nums text-[#10231C]">
                                {m.mobile}
                              </span>
                            )}
                            <MemberSocialIcons
                              mobile={m.mobile}
                              socialLinks={m.socialLinks}
                              memberName={m.name}
                              size="sm"
                            />
                          </div>

                          {canToggle && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleMemberStatus(m);
                              }}
                              className={`min-h-[30px] rounded-lg px-2.5 py-0.5 text-[11px] font-bold ${
                                m.status === 'active'
                                  ? 'bg-emerald-50 text-[#065F46]'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {m.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* FINANCE HUB TAB */}
        {visibleTab === 'finance' && (
          <TenantFinanceHubSection
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'finance')}
            members={members}
            funds={funds}
            entries={entries}
            expenseRequests={expenseRequests}
            myMember={myTenantMember}
            showNotice={showNotice}
          />
        )}

        {/* FEED TAB */}
        {visibleTab === 'feed' && (
          <ClubFeedView
            clubId={activeClub.id}
            clubNameBn={activeClub.nameBn}
            clubSlug={activeClub.slug}
            clubLogoUrl={activeClub.logoDataUrl || ''}
            userRole={effectiveRole}
            canCreatePost={clubAccess.can('feed', 'create')}
            canManagePosts={clubAccess.can('feed', 'edit') || clubAccess.can('feed', 'approve')}
            accessCan={(mod, act) => clubAccess.can(mod, act)}
            hasExplicitGrant={(mod, act) => clubAccess.hasExplicitGrant(mod, act)}
            buildMonthlyReport={(month) =>
              buildTenantMonthlyReport(
                month,
                funds,
                entries,
                members,
                activeClub.chandaAmount || 0,
              )
            }
            loadReportDataset={() =>
              loadClubReportDataset({
                clubId: activeClub.id,
                tenantRaw: {
                  clubId: activeClub.id,
                  funds,
                  entries,
                  members,
                  monthlyFee: activeClub.chandaAmount || 0,
                  expenseRequests,
                  events,
                  notices,
                  meetings,
                },
              })
            }
            onReportChatShared={(msg) => showNotice('success', msg)}
          />
        )}

        {/* CALENDAR, TASKS, NOTIFICATIONS, ATTENDANCE, INSIGHTS */}
        {(visibleTab === 'calendar' ||
          visibleTab === 'tasks' ||
          visibleTab === 'notifications' ||
          visibleTab === 'attendance' ||
          visibleTab === 'insights') &&
          canSeeTenantTab(visibleTab, effectiveRole, isCommitteeView) && (
            <TenantPlanOpsSection
              mode={visibleTab}
              club={activeClub}
              uid={firebaseUser.uid}
              userName={currentUserName}
              userRole={effectiveRole}
              isReadOnly={isReadOnly}
              members={members}
              entries={entries}
              notices={notices}
              meetings={meetings}
              events={events}
              matches={sportsMatches}
              myMember={myTenantMember}
              pendingApprovalsCount={pendingApprovalsTotal + pendingExpenseCount}
              onSelectTab={selectTab}
              showNotice={showNotice}
            />
          )}

        {/* FUNDRAISING, SPONSORS, ALUMNI, VOLUNTEERS, RELIEF, TRAINING, ACHIEVEMENTS */}
        {(visibleTab === 'fundraising' ||
          visibleTab === 'sponsors' ||
          visibleTab === 'alumni' ||
          visibleTab === 'volunteers' ||
          visibleTab === 'relief' ||
          visibleTab === 'training' ||
          visibleTab === 'achievements') &&
          canSeeTenantTab(visibleTab, effectiveRole, isCommitteeView) && (
            <TenantCommunityGrowthSection
              mode={visibleTab}
              club={activeClub}
              uid={firebaseUser.uid}
              userName={currentUserName}
              userRole={effectiveRole}
              isReadOnly={isReadOnly}
              members={members}
              funds={funds}
              entries={entries}
              matches={sportsMatches}
              showNotice={showNotice}
            />
          )}

        {/* VAULT, CONSTITUTION, CERTIFICATES, ASSETS, LIBRARY */}
        {(visibleTab === 'vault' ||
          visibleTab === 'constitution' ||
          visibleTab === 'certificates' ||
          visibleTab === 'assets' ||
          visibleTab === 'library') &&
          canSeeTenantTab(visibleTab, effectiveRole, isCommitteeView) && (
            <TenantDocsAssetsSection
              mode={visibleTab}
              club={activeClub}
              uid={firebaseUser.uid}
              userName={currentUserName}
              userRole={effectiveRole}
              isReadOnly={isReadOnly}
              members={members}
              inventory={inventory}
              socialItems={socialItems}
              showNotice={showNotice}
            />
          )}

        {/* EVENTS TAB */}
        {visibleTab === 'events' && (
          <TenantMeetingsEventsSection
            mode="events"
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'events')}
            members={members}
            meetings={meetings}
            events={events}
            showNotice={showNotice}
          />
        )}

        {/* SPORTS & TOURNAMENTS TAB */}
        {visibleTab === 'sports' && (
          <div className="space-y-4">
            <div className="inline-flex w-full rounded-2xl border border-[#065F46]/12 bg-white p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => setSportsSubTab('matches')}
                className={`min-h-[44px] flex-1 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition sm:flex-initial ${
                  sportsSubTab === 'matches' ? 'bg-[#059669] text-white' : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                ম্যাচ ও অনুশীলন ({toBanglaDigits(sportsMatches.length)})
              </button>
              <button
                type="button"
                onClick={() => setSportsSubTab('tournaments')}
                className={`min-h-[44px] flex-1 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition sm:flex-initial ${
                  sportsSubTab === 'tournaments' ? 'bg-[#059669] text-white' : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                টুর্নামেন্ট ({toBanglaDigits(tournaments.length)})
              </button>
            </div>
            <TenantSportsTournamentSection
              mode={sportsSubTab === 'tournaments' ? 'tournaments' : 'sports'}
              club={activeClub}
              uid={firebaseUser.uid}
              userName={currentUserName}
              userRole={effectiveRole}
              isReadOnly={isReadOnly}
              accessCan={getEffectiveTabCrud(
                clubAccess.config,
                effectiveRole,
                firebaseUser.uid,
                'sports',
              )}
              members={members}
              matches={sportsMatches}
              tournaments={tournaments}
              showNotice={showNotice}
            />
          </div>
        )}

        {/* INVENTORY TAB */}
        {visibleTab === 'inventory' && (
          <TenantInventorySocialSection
            mode="inventory"
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'inventory')}
            members={members}
            inventory={inventory}
            socialItems={socialItems}
            showNotice={showNotice}
          />
        )}

        {/* SOCIAL WORK TAB */}
        {visibleTab === 'social' && (
          <TenantInventorySocialSection
            mode="social"
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'social')}
            members={members}
            inventory={inventory}
            socialItems={socialItems}
            showNotice={showNotice}
          />
        )}

        {/* ELECTIONS TAB */}
        {visibleTab === 'elections' && (
          <TenantElectionGalleryCardSection
            mode="elections"
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'elections')}
            members={members}
            elections={elections}
            gallery={gallery}
            myMember={myTenantMember}
            profile={profile}
            showNotice={showNotice}
          />
        )}

        {/* POLLS TAB */}
        {visibleTab === 'polls' && (
          <TenantElectionGalleryCardSection
            mode="polls"
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'elections')}
            members={members}
            elections={elections}
            gallery={gallery}
            myMember={myTenantMember}
            profile={profile}
            showNotice={showNotice}
          />
        )}

        {/* GALLERY & HISTORY TAB */}
        {visibleTab === 'gallery' && (
          <TenantElectionGalleryCardSection
            mode="gallery"
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'gallery')}
            members={members}
            elections={elections}
            gallery={gallery}
            myMember={myTenantMember}
            profile={profile}
            showNotice={showNotice}
          />
        )}

        {/* DIGITAL CARD & QR VERIFY TAB (Member primary card view) */}
        {visibleTab === 'card' && (
          <TenantElectionGalleryCardSection
            mode="card"
            club={activeClub}
            uid={firebaseUser.uid}
            userName={currentUserName}
            userRole={effectiveRole}
            isReadOnly={isReadOnly}
            members={members}
            elections={elections}
            gallery={gallery}
            myMember={myTenantMember}
            profile={profile}
            showNotice={showNotice}
          />
        )}

        {/* PRESIDENT APPROVALS, ROLE TRANSFER, COMMITTEE HISTORY & PERFORMANCE */}
        {visibleTab === 'approvals' && isPresident && (
          <div className="space-y-5">
            <section className="glass-surface space-y-4 rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#10231C]">অনুমোদন কেন্দ্র</h2>
                  <p className="text-xs text-[#47635A]">
                    নতুন সদস্য আবেদন, যোগদানের অনুরোধ এবং খরচের অনুমোদন একসাথে দেখুন
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => selectTab('applications')}
                    className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>আবেদন তালিকা ({toBanglaDigits(pendingApprovalsTotal)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab('finance')}
                    className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-4 text-xs font-bold text-[#065F46]"
                  >
                    <Wallet className="h-4 w-4" />
                    <span>খরচ অনুমোদন ({toBanglaDigits(pendingExpenseCount)})</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#065F46]/10 bg-white p-3.5">
                  <p className="text-xs text-[#47635A]">অ্যাকাউন্ট যোগদান অনুরোধ</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                    {toBanglaDigits(pendingJoins.length)} টি
                  </p>
                </div>
                <div className="rounded-2xl border border-[#065F46]/10 bg-white p-3.5">
                  <p className="text-xs text-[#47635A]">পাবলিক সদস্য আবেদন</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-700">
                    {toBanglaDigits(pendingApps.length)} টি
                  </p>
                </div>
                <div className="rounded-2xl border border-[#065F46]/10 bg-white p-3.5">
                  <p className="text-xs text-[#47635A]">অপেক্ষমাণ খরচ অনুমোদন</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-700">
                    {toBanglaDigits(pendingExpenseCount)} টি
                  </p>
                </div>
              </div>
            </section>

            <TenantRoleHistoryAndTransfer
              club={activeClub}
              members={members}
              isPresident={isPresident}
              onNotice={showNotice}
            />
            <MonthlyRolePerformanceReport
              clubId={activeClub.id}
              clubNameBn={activeClub.nameBn}
            />
          </div>
        )}

        {/* ACCESS CONTROL TAB (President-only editing) */}
        {visibleTab === 'access' && isPresident && (
          <AccessControlPanel
            clubId={activeClub.id}
            clubName={activeClub.nameBn}
            currentUid={firebaseUser.uid}
            currentUserName={currentUserName}
            currentRole={effectiveRole}
            isPresident={isPresident}
            members={members.map((m) => ({
              id: m.id,
              uid: m.uid,
              name: m.name,
              role: m.role,
              memberNumber: m.memberNumber,
              mobile: m.mobile,
            }))}
            onNotice={showNotice}
          />
        )}

        {/* CLUB PROFILE / OUR CLUB, PUBLIC PAGE, HELP */}
        {(visibleTab === 'clubProfile' ||
          visibleTab === 'publicPage' ||
          visibleTab === 'help') &&
          canSeeTenantTab(visibleTab, effectiveRole, isCommitteeView) && (
            <div className="space-y-4">
              {visibleTab === 'clubProfile' && (
                <ClubQuickLinksCard
                  clubId={activeClub.id}
                  slug={activeClub.slug}
                  updatedBy={firebaseUser.uid}
                  canEdit={!isReadOnly && (isPresident || clubAccess.can('settings', 'edit'))}
                  onNotice={showNotice}
                />
              )}
              <TenantClubProfileAndToolsSection
                mode={visibleTab}
                club={activeClub}
                uid={firebaseUser.uid}
                userName={currentUserName}
                userRole={effectiveRole}
                isReadOnly={isReadOnly}
                members={members}
                qrDataUrl={myQrDataUrl}
                onSelectTab={selectTab}
                showNotice={showNotice}
              />
            </div>
          )}

        {/* NOTICES & MEETINGS TAB */}
        {visibleTab === 'notices' && (
          <div className="space-y-4">
            <div className="inline-flex w-full rounded-2xl border border-[#065F46]/12 bg-white p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => setNoticeSubTab('notices')}
                className={`min-h-[44px] flex-1 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition sm:flex-initial ${
                  noticeSubTab === 'notices' ? 'bg-[#059669] text-white' : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                নোটিশ বোর্ড ({toBanglaDigits(notices.length)})
              </button>
              <button
                type="button"
                onClick={() => setNoticeSubTab('meetings')}
                className={`min-h-[44px] flex-1 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition sm:flex-initial ${
                  noticeSubTab === 'meetings' ? 'bg-[#059669] text-white' : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                সভা ও কার্যবিবরণী ({toBanglaDigits(meetings.length)})
              </button>
            </div>

            {noticeSubTab === 'meetings' ? (
              <TenantMeetingsEventsSection
                mode="meetings"
                club={activeClub}
                uid={firebaseUser.uid}
                userName={currentUserName}
                userRole={effectiveRole}
                isReadOnly={isReadOnly}
                accessCan={getEffectiveTabCrud(clubAccess.config, effectiveRole, firebaseUser.uid, 'notices')}
                members={members}
                meetings={meetings}
                events={events}
                showNotice={showNotice}
              />
            ) : (
              <div className="space-y-4">
                {canPostNotices && !isReadOnly && (
                  <form onSubmit={handleAddNotice} className="glass-surface space-y-3 rounded-[24px] p-4 sm:p-5">
                    <h2 className="text-base font-bold text-[#10231C]">নতুন নোটিশ প্রকাশ করুন</h2>
                    <input
                      type="text"
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                      placeholder="নোটিশের শিরোনাম *"
                      className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                    <textarea
                      rows={3}
                      value={noticeBody}
                      onChange={(e) => setNoticeBody(e.target.value)}
                      placeholder="বিস্তারিত লিখুন *"
                      className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[#47635A]">
                        <input
                          type="checkbox"
                          checked={noticePinned}
                          onChange={(e) => setNoticePinned(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#059669]"
                        />
                        <span>পিন করা গুরুত্বপূর্ণ নোটিশ</span>
                      </label>
                      <button
                        type="submit"
                        disabled={noticeBusy}
                        className="tap-scale inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-bold text-white"
                      >
                        {noticeBusy ? 'প্রকাশ হচ্ছে…' : 'প্রকাশ করুন'}
                      </button>
                    </div>
                  </form>
                )}

                {notices.length === 0 ? (
                  <div className="glass-surface rounded-[24px] p-6 text-center text-xs text-[#47635A]">
                    এখনো কোনো নোটিশ প্রকাশ করা হয়নি।
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {notices.map((n) => (
                      <article key={n.id} className="list-card rounded-[20px] p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-bold text-[#10231C]">{n.title}</h3>
                          {n.pinned && (
                            <span className="shrink-0 text-xs font-bold text-amber-800">
                              পিন করা
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#47635A]">
                          {n.body}
                        </p>
                        <p className="mt-2 text-[11px] text-[#47635A]/80">প্রকাশক: {n.createdByName}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* CHAT TAB */}
        {visibleTab === 'chat' && (
          <section className="glass-surface flex h-[calc(100dvh-13rem)] min-h-[380px] flex-col rounded-[24px] p-4 md:h-[calc(100dvh-10.5rem)] lg:h-[74dvh]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#065F46]/10 pb-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#065F46]">
                  {chatRoom === 'committee' && isCommitteeView
                    ? `কমিটি চ্যাট (${activeClub.nameBn})`
                    : `ক্লাব চ্যাট (${activeClub.nameBn})`}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#065F46]">
                  <PresenceDot
                    online={
                      chatRoom === 'committee' && isCommitteeView
                        ? onlineCommitteeCount > 0
                        : onlineMembersCount > 0
                    }
                    size="xs"
                  />
                  <span>
                    {toBanglaDigits(
                      chatRoom === 'committee' && isCommitteeView
                        ? onlineCommitteeCount
                        : onlineMembersCount,
                    )}{' '}
                    জন অনলাইন
                  </span>
                </span>
              </div>
              {isCommitteeView && (
                <div className="inline-flex rounded-xl bg-[#F3F6F5] p-1">
                  <button
                    type="button"
                    onClick={() => setChatRoom('general')}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      chatRoom === 'general'
                        ? 'bg-[#059669] text-white'
                        : 'text-[#47635A] hover:text-[#10231C]'
                    }`}
                  >
                    সাধারণ চ্যাট
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatRoom('committee')}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition ${
                      chatRoom === 'committee'
                        ? 'bg-[#059669] text-white'
                        : 'text-[#47635A] hover:text-[#10231C]'
                    }`}
                  >
                    <Lock className="h-3 w-3" />
                    <span>কমিটি চ্যাট</span>
                  </button>
                </div>
              )}
            </div>
            <ClubChatExternalButtons clubId={activeClub.id} className="mt-2" />
            <div
              ref={setTenantChatScrollEl}
              className="flex-1 space-y-2.5 overflow-y-auto py-3"
            >
              {activeChatMessages.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#47635A]">
                  এখনো কোনো বার্তা নেই
                </p>
              ) : (
                activeChatMessages.map((msg, msgIdx) => {
                  const mine = msg.senderUid === firebaseUser.uid;
                  const msgRoleMeta = isClubRole(msg.senderRole)
                    ? ROLE_META[msg.senderRole]
                    : ROLE_META[ClubRole.MEMBER];
                  const msgSeenAvatars = tenantSeenAvatarsByMsgId[msg.id] || [];
                  const isLatestTenantMsg = msgIdx === activeChatMessages.length - 1;
                  return (
                    <div
                      key={msg.id}
                      ref={registerTenantSeenTarget(msg.id, !mine && msg.senderUid !== 'system')}
                      className={`group flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`mb-0.5 flex flex-wrap items-center gap-1.5 ${
                          mine ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {!mine && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10231C]">
                            <PresenceDot
                              online={getMemberPresence({ uid: msg.senderUid }).online}
                              size="xs"
                            />
                            <span>{msg.senderName}</span>
                          </span>
                        )}
                        <span
                          className={`whitespace-nowrap rounded-full px-1.5 py-[1px] text-[10px] font-semibold leading-tight ${msgRoleMeta.badgeBg} ${msgRoleMeta.badgeText}`}
                        >
                          {msgRoleMeta.label}
                        </span>
                      </div>
                      <div className={`flex max-w-[85%] items-end gap-1 ${mine ? 'flex-row' : 'flex-row-reverse'}`}>
                        {msg.senderUid !== 'system' && (
                          <button
                            type="button"
                            onClick={() => {
                              void loadTenantSeenDetails(msg);
                            }}
                            aria-label="কারা দেখেছে"
                            title="কারা দেখেছে"
                            className="mb-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#47635A]/55 transition-opacity hover:bg-white/80 hover:text-[#065F46] md:opacity-0 md:group-hover:opacity-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <div className="inline-flex max-w-full flex-col">
                          {(() => {
                            const chatPayload: UniversalReportPayload | null =
                              msg.reportPayload ??
                              (msg.reportData ? normalizeMonthlyReportToUniversal(msg.reportData) : null);

                            if (msg.chartImageUrl || chatPayload) {
                              const hasAutoTitle =
                                Boolean(msg.text) &&
                                (msg.text.startsWith('মাসিক আর্থিক রিপোর্ট —') ||
                                  Boolean(chatPayload && msg.text.startsWith(chatPayload.title)));
                              return (
                                <div className="w-full max-w-[340px] space-y-1.5">
                                  {msg.chartImageUrl ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (chatPayload) setViewingChatReport(chatPayload);
                                      }}
                                      className="block w-full overflow-hidden rounded-2xl border border-[#065F46]/15 bg-white text-left shadow-sm transition hover:opacity-95"
                                    >
                                      <img
                                        src={msg.chartImageUrl}
                                        alt={chatPayload?.title || 'রিপোর্ট চার্ট'}
                                        className="w-full object-cover"
                                      />
                                      {chatPayload && (
                                        <div className="flex items-center justify-between gap-2 border-t border-[#065F46]/10 bg-[#ECFDF5]/60 px-3 py-2 text-[11px] font-bold text-[#065F46]">
                                          <span className="truncate">{chatPayload.title}</span>
                                          <span className="shrink-0">রিপোর্ট খুলুন</span>
                                        </div>
                                      )}
                                    </button>
                                  ) : chatPayload ? (
                                    <ReportChartCard
                                      payload={chatPayload}
                                      brand={{
                                        clubNameBn: activeClub.nameBn,
                                        clubNameEn: activeClub.nameEn,
                                        clubLogoUrl: activeClub.logoDataUrl || '',
                                      }}
                                      compact
                                      darkBubble={mine}
                                      onOpenDetail={(p) => setViewingChatReport(p)}
                                    />
                                  ) : null}
                                  {msg.text && !hasAutoTitle && (
                                    <div
                                      className={`rounded-2xl px-3.5 py-2 text-xs ${
                                        mine
                                          ? 'bg-[#059669] text-white'
                                          : 'bg-white text-[#10231C] shadow-sm'
                                      }`}
                                    >
                                      {msg.text}
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            return (
                              <div
                                className={`rounded-2xl px-3.5 py-2 text-sm ${
                                  mine
                                    ? 'bg-[#059669] text-white'
                                    : 'bg-white text-[#10231C] shadow-sm'
                                }`}
                              >
                                {msg.text}
                              </div>
                            );
                          })()}

                          {msg.senderUid !== 'system' && msgSeenAvatars.length > 0 && (() => {
                            const maxVisible = msgSeenAvatars.length > 4 ? 3 : 4;
                            const shown = msgSeenAvatars.slice(0, maxVisible);
                            const overflow = msgSeenAvatars.length - shown.length;
                            const label =
                              msgSeenAvatars.length === 1
                                ? `${msgSeenAvatars[0].name} দেখেছেন`
                                : `${msgSeenAvatars[0].name} সহ ${toBanglaDigits(msgSeenAvatars.length)} জন দেখেছেন`;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  void loadTenantSeenDetails(msg);
                                }}
                                aria-label={label}
                                title={label}
                                className="mt-0.5 flex items-center self-end rounded-full py-0.5 pl-1 pr-0.5 transition-transform active:scale-95 hover:bg-white/65"
                              >
                                <span className="flex items-center -space-x-1.5">
                                  {shown.map((reader) => {
                                    const readerMeta = isClubRole(reader.role)
                                      ? ROLE_META[reader.role]
                                      : ROLE_META.member;
                                    const readerInitial = (reader.name || '?').trim().slice(0, 1);
                                    return reader.photo ? (
                                      <img
                                        key={reader.key}
                                        src={reader.photo}
                                        alt={reader.name}
                                        className="h-[18px] w-[18px] shrink-0 rounded-full object-cover ring-[1.5px] ring-[#F4F7F6] dark:ring-[#071410]"
                                      />
                                    ) : (
                                      <span
                                        key={reader.key}
                                        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none ring-[1.5px] ring-[#F4F7F6] dark:ring-[#071410] ${readerMeta.circleBg} ${readerMeta.circleText}`}
                                      >
                                        {readerInitial}
                                      </span>
                                    );
                                  })}
                                  {overflow > 0 && (
                                    <span className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[#10231C]/80 px-1 text-[9px] font-bold leading-none text-white tabular-nums ring-[1.5px] ring-[#F4F7F6] dark:bg-emerald-200 dark:text-[#071410] dark:ring-[#071410]">
                                      +{toBanglaDigits(overflow)}
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })()}

                          {mine &&
                            isLatestTenantMsg &&
                            msg.senderUid !== 'system' &&
                            msgSeenAvatars.length === 0 &&
                            (msg.seenCount ?? 0) === 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  void loadTenantSeenDetails(msg);
                                }}
                                className="mt-0.5 inline-flex min-h-[22px] items-center gap-1 self-end rounded-lg px-1.5 py-0.5 text-[10.5px] font-medium text-[#47635A]/80 transition-colors hover:bg-white/75 hover:text-[#065F46]"
                              >
                                <Eye className="h-3 w-3 shrink-0" />
                                <span>এখনো কেউ দেখেনি</span>
                              </button>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={handleSendChat} className="flex gap-2 border-t border-[#065F46]/10 pt-3">
              <input
                type="text"
                disabled={isReadOnly || !canSendChat}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={
                  isReadOnly
                    ? 'রিড-অনলি অবস্থায় বার্তা বন্ধ'
                    : !canSendChat
                      ? 'সভাপতি এই চ্যাটে বার্তা পাঠানো বন্ধ রেখেছেন'
                      : chatRoom === 'committee' && isCommitteeView
                        ? 'কমিটি কক্ষে বার্তা লিখুন…'
                        : 'বার্তা লিখুন…'
                }
                className="min-h-[46px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-sm disabled:bg-slate-100"
              />
              <button
                type="submit"
                disabled={chatBusy || isReadOnly || !canSendChat}
                className="tap-scale flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white disabled:opacity-50"
              >
                <Send className="h-4.5 w-4.5" />
              </button>
            </form>
            <ReportFullViewerModal
              open={Boolean(viewingChatReport)}
              onClose={() => setViewingChatReport(null)}
              payload={viewingChatReport}
              brand={{
                clubNameBn: activeClub.nameBn,
                clubNameEn: activeClub.nameEn,
                clubLogoUrl: activeClub.logoDataUrl || '',
              }}
            />
            <ChatSeenBySheet
              open={Boolean(tenantSeenMsg)}
              onClose={() => {
                setTenantSeenMsg(null);
                setTenantSeenDetails(null);
                setTenantSeenError(false);
              }}
              loading={tenantSeenLoading}
              error={tenantSeenError}
              onRetry={
                tenantSeenMsg
                  ? () => {
                      void loadTenantSeenDetails(tenantSeenMsg);
                    }
                  : undefined
              }
              details={tenantSeenDetails}
            />
          </section>
        )}

        {/* SETTINGS & BACKUP TAB (Subscription & PayVerify hidden when sellModeEnabled is OFF) */}
        {visibleTab === 'settings' && (
          <div className="space-y-4">
            {/* Club Billing & Upgrade — President Only AND ONLY when sellModeEnabled */}
            {isPresident && sellModeEnabled && (
              <section className="glass-surface space-y-5 rounded-[24px] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                      <CreditCard className="h-5 w-5 text-[#059669]" />
                      <span>প্ল্যান ও সাবস্ক্রিপশন</span>
                    </h2>
                    <p className="mt-0.5 text-xs text-[#47635A]">
                      বর্তমান প্ল্যান: <strong>{getPlanNameBn(activeClub.planName || activeClub.planId)}</strong> ({statusLabel})
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl border border-[#065F46]/15 bg-white p-1">
                    <button
                      type="button"
                      onClick={() => setBillingCycle('monthly')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        billingCycle === 'monthly' ? 'bg-[#059669] text-white' : 'text-[#47635A]'
                      }`}
                    >
                      মাসিক
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle('yearly')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        billingCycle === 'yearly' ? 'bg-[#059669] text-white' : 'text-[#47635A]'
                      }`}
                    >
                      বার্ষিক (২ মাস ফ্রি)
                    </button>
                  </div>
                </div>

                {/* Coupon Box */}
                {!activeClub.lifetimeFree && (
                  <div className="rounded-2xl border border-[#065F46]/12 bg-white/90 p-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative flex-1">
                        <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A]" />
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          placeholder="কুপন কোড থাকলে লিখুন (যেমন: EID20)"
                          className="min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-[#F8FAF9] pl-8 pr-3 font-mono text-xs uppercase text-[#10231C]"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          className="min-h-[40px] rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#059669]"
                        >
                          প্রয়োগ করুন
                        </button>
                        {appliedCoupon && (
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedCoupon(null);
                              setCouponInput('');
                              setCouponError(null);
                            }}
                            className="min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700"
                          >
                            বাতিল
                          </button>
                        )}
                      </div>
                    </div>
                    {couponError && <p className="mt-1.5 text-xs font-semibold text-rose-600">{couponError}</p>}
                    {appliedCoupon && (
                      <p className="mt-1.5 text-xs font-semibold text-[#065F46]">
                        সক্রিয় কুপন: <span className="font-mono font-bold">{appliedCoupon.code}</span> (
                        {appliedCoupon.discountType === 'percent'
                          ? `${toBanglaDigits(appliedCoupon.discountValue)}% ছাড়`
                          : `${formatMoneyBn(appliedCoupon.discountValue)} ছাড়`}
                        )
                      </p>
                    )}
                  </div>
                )}

                {billingMessage && (
                  <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>{billingMessage}</span>
                    </div>
                    {lastSessionId && (
                      <button
                        type="button"
                        onClick={() => void handleCancelCheckout()}
                        className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-bold text-amber-900"
                      >
                        সেশন বাতিল
                      </button>
                    )}
                  </div>
                )}

                {(() => {
                  const activeSellPlans = plans.filter(
                    (p) => p.isActive && !p.archived && p.sellEnabled !== false,
                  );
                  if (!plansReady) {
                    return (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        {[0, 1, 2].map((idx) => (
                          <div
                            key={idx}
                            className="h-44 animate-pulse rounded-2xl border border-[#065F46]/10 bg-white/70"
                          />
                        ))}
                      </div>
                    );
                  }
                  if (activeSellPlans.length === 0) {
                    return (
                      <div className="rounded-2xl border border-[#065F46]/12 bg-white p-6 text-center text-sm font-medium text-[#47635A]">
                        এখনো কোনো প্যাকেজ চালু করা হয়নি।
                      </div>
                    );
                  }
                  return (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      {activeSellPlans.map((plan) => {
                        const pricing = computePlanBillingPrice(plan.id);
                        const isCurrent = activeClub.planId === plan.id;
                        const isPop = Boolean(plan.popular ?? plan.id === 'standard');
                        return (
                          <article
                            key={plan.id}
                            className={`rounded-2xl border p-4 ${
                              isCurrent
                                ? 'border-[#059669] bg-emerald-50/70'
                                : isPop
                                  ? 'border-amber-300 bg-white shadow-xs'
                                  : 'border-[#065F46]/12 bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-base font-bold text-[#10231C]">{getPlanNameBn(plan.name)}</h3>
                              <div className="flex items-center gap-1">
                                {isPop && (
                                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                    জনপ্রিয়
                                  </span>
                                )}
                                {isCurrent && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                                    <Check className="h-3 w-3" /> বর্তমান
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="mt-2 tabular-nums">
                              {pricing.discountAmount > 0 && (
                                <p className="text-xs text-[#47635A] line-through">
                                  {formatMoneyBn(pricing.baseAmount)}
                                </p>
                              )}
                              <p className="text-2xl font-extrabold text-[#064E3B]">
                                {formatMoneyBn(pricing.finalAmount)}
                                <span className="ml-1 text-xs font-medium text-[#47635A]">
                                  /{billingCycle === 'yearly' ? 'বছর' : 'মাস'}
                                </span>
                              </p>
                            </div>
                            <p className="mt-1 text-xs text-[#47635A] tabular-nums">
                              সর্বোচ্চ {toBanglaDigits(plan.memberLimit)} সদস্য · {toBanglaDigits(plan.adminLimit ?? 2)} অ্যাডমিন
                            </p>
                            {!activeClub.lifetimeFree && activePaymentRule.mode === 'payverify' && (
                              <button
                                type="button"
                                disabled={billingBusy}
                                onClick={() => void handleStartCheckout(plan.id)}
                                className="tap-scale mt-3 flex min-h-[42px] w-full items-center justify-center rounded-xl bg-[#059669] text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                              >
                                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                                <span>{billingBusy ? 'সেশন তৈরি হচ্ছে…' : 'PayVerify দিয়ে পরিশোধ'}</span>
                              </button>
                            )}
                            {!activeClub.lifetimeFree && activePaymentRule.mode === 'manual' && (
                              <button
                                type="button"
                                onClick={() => setManualPlanId(plan.id)}
                                className={`tap-scale mt-3 flex min-h-[42px] w-full items-center justify-center rounded-xl text-xs font-bold transition ${
                                  manualPlanId === plan.id
                                    ? 'bg-[#064E3B] text-white'
                                    : 'border border-[#065F46]/20 bg-emerald-50/70 text-[#065F46] hover:bg-emerald-100/70'
                                }`}
                              >
                                <span>{manualPlanId === plan.id ? 'নির্বাচিত প্ল্যান' : 'এই প্ল্যান নির্বাচন করুন'}</span>
                              </button>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* State 3: Neither gateway nor manual numbers configured */}
                {!activeClub.lifetimeFree && activePaymentRule.mode === 'none' && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-950">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <p className="font-semibold">
                      বর্তমানে কোনো পেমেন্ট মাধ্যম চালু নেই। অনুগ্রহ করে পরে চেষ্টা করুন বা অ্যাডমিনের সাথে যোগাযোগ করুন।
                    </p>
                  </div>
                )}

                {/* State 2: Manual payment numbers ONLY (when PayVerify not connected or auto-verify OFF) */}
                {!activeClub.lifetimeFree && activePaymentRule.mode === 'manual' && (
                  <form
                    onSubmit={handleSubmitManualPayment}
                    className="space-y-3 rounded-2xl border border-[#065F46]/15 bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#10231C]">ম্যানুয়াল পেমেন্ট ও TrxID জমা</h3>
                      <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                        অ্যাডমিন যাচাই করার পর সক্রিয় হবে
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {activePaymentRule.manualMethods.map((m) => (
                        <div key={m.id} className="rounded-xl border border-[#065F46]/12 bg-[#F8FAF9] px-3 py-2 text-xs">
                          <p className="font-bold text-[#064E3B]">
                            {m.label} ({m.accountType})
                          </p>
                          <p className="font-mono font-semibold text-[#10231C]">{m.number}</p>
                          {(m.accountName || m.branchName) && (
                            <p className="text-[11px] text-[#47635A]">
                              {[m.accountName, m.branchName].filter(Boolean).join(' • ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                      <select
                        value={manualPlanId}
                        onChange={(e) => setManualPlanId(e.target.value)}
                        className="min-h-[40px] rounded-xl border border-[#065F46]/15 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#10231C]"
                      >
                        {plans
                          .filter((p) => p.isActive && !p.archived && p.sellEnabled !== false)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {getPlanNameBn(p.name)} ({formatMoneyBn(computePlanBillingPrice(p.id).finalAmount)})
                            </option>
                          ))}
                      </select>

                      <select
                        value={manualMethod}
                        onChange={(e) => setManualMethod(e.target.value)}
                        className="min-h-[40px] rounded-xl border border-[#065F46]/15 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#10231C]"
                      >
                        {activePaymentRule.manualMethods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        required
                        value={manualTrxId}
                        onChange={(e) => setManualTrxId(e.target.value)}
                        placeholder="TrxID / রেফারেন্স নম্বর *"
                        className="min-h-[40px] rounded-xl border border-[#065F46]/15 bg-[#F8FAF9] px-3 font-mono text-xs text-[#10231C]"
                      />

                      <input
                        type="text"
                        value={manualSenderPhone}
                        onChange={(e) => setManualSenderPhone(e.target.value)}
                        placeholder="প্রেরকের নম্বর (ঐচ্ছিক)"
                        className="min-h-[40px] rounded-xl border border-[#065F46]/15 bg-[#F8FAF9] px-3 text-xs text-[#10231C]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-[#F8FAF9] px-3 py-2 text-xs font-semibold text-[#064E3B]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{manualScreenshot ? 'স্ক্রিনশট যুক্ত হয়েছে' : 'স্ক্রিনশট যোগ (ঐচ্ছিক)'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            void compressImageToDataUrl(file, 180000, 900)
                              .then((url) => setManualScreenshot(url))
                              .catch(() => showNotice('error', 'ছবি সংকুচিত করা যায়নি।'));
                          }}
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={manualSubmitBusy}
                        className="min-h-[40px] rounded-xl bg-[#064E3B] px-5 text-xs font-bold text-white hover:bg-[#059669] disabled:opacity-50"
                      >
                        {manualSubmitBusy ? 'জমা হচ্ছে…' : 'যাচাইয়ের জন্য জমা দিন'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Club Recent Subscription Payments */}
                {clubPayments.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[#47635A]">সাম্প্রতিক পেমেন্ট ও আবেদনের অবস্থা</h3>
                    <div className="divide-y divide-[#065F46]/10 rounded-2xl border border-[#065F46]/12 bg-white">
                      {clubPayments.slice(0, 6).map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                          <div>
                            <p className="font-bold text-[#10231C]">
                              {getPlanNameBn(p.planName || p.planId)} ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})
                            </p>
                            <p className="text-[11px] text-[#47635A]">
                              {p.trxId ? `TrxID: ${p.trxId} · ` : ''}
                              {p.createdAt?.toDate ? formatDateTimeUnified(p.createdAt.toDate(), 'bn') : 'এইমাত্র'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="font-bold text-[#064E3B]">{formatMoneyBn(p.amount)}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                p.status === 'confirmed'
                                  ? 'bg-emerald-100 text-[#065F46]'
                                  : p.status === 'pending'
                                    ? 'bg-amber-100 text-amber-900'
                                    : p.status === 'refunded'
                                      ? 'bg-violet-100 text-violet-900'
                                      : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {p.status === 'confirmed'
                                ? 'সফল'
                                : p.status === 'pending'
                                  ? 'যাচাই চলছে'
                                  : p.status === 'refunded'
                                    ? 'ফেরত'
                                    : 'ব্যর্থ'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* President Club Settings, SMS Gateway & Data Backup */}
            {isPresident && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <form onSubmit={handleSaveClubSettings} className="glass-surface space-y-3 rounded-[24px] p-5">
                  <h3 className="text-sm font-bold text-[#10231C]">সাধারণ ক্লাব সেটিংস</h3>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">মাসিক চাঁদার পরিমাণ (৳)</label>
                    <input
                      type="number"
                      value={chandaInput}
                      onChange={(e) => setChandaInput(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">খরচ অনুমোদনের সীমা (৳)</label>
                    <input
                      type="number"
                      value={thresholdInput}
                      onChange={(e) => setThresholdInput(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isReadOnly}
                    className="tap-scale min-h-[44px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    সেটিংস সংরক্ষণ করুন
                  </button>
                </form>

                <div className="glass-surface space-y-3 rounded-[24px] p-5">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#10231C]">
                    <KeyRound className="h-4 w-4 text-[#059669]" />
                    <span>গোপন গেটওয়ে কী (শুধু এই ক্লাবের জন্য, মাস্ক করা)</span>
                  </h3>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#47635A]">
                      SendX SMS API Key {sendxStatus.configured ? `(${sendxStatus.mask})` : '(সেট করা নেই)'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={sendxKeyDraft}
                        onChange={(e) => setSendxKeyDraft(e.target.value)}
                        placeholder="sxb_..."
                        className="min-h-[44px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={secretBusy || !sendxKeyDraft.trim()}
                        onClick={() => void handleSaveSecret('sendx')}
                        className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white disabled:opacity-50"
                      >
                        সংরক্ষণ
                      </button>
                    </div>
                  </div>
                  {sellModeEnabled && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#47635A]">
                        PayVerify Store Key {payverifyStatus.configured ? `(${payverifyStatus.mask})` : '(সেট করা নেই)'}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={payverifyKeyDraft}
                          onChange={(e) => setPayverifyKeyDraft(e.target.value)}
                          placeholder="PayVerify key"
                          className="min-h-[44px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                        />
                        <button
                          type="button"
                          disabled={secretBusy || !payverifyKeyDraft.trim()}
                          onClick={() => void handleSaveSecret('payverify')}
                          className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white disabled:opacity-50"
                        >
                          সংরক্ষণ
                        </button>
                      </div>
                    </div>
                  )}
                  <p className="flex items-center gap-1 text-[11px] text-[#47635A]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                    <span>এই কী শুধু সার্ভারে এনক্রিপ্টেড থাকে; অন্য ক্লাব বা সুপার অ্যাডমিন দেখতে পারে না।</span>
                  </p>
                </div>

                {/* Data Backup & Export */}
                <div className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-5 lg:col-span-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#10231C]">ক্লাব ডেটা ব্যাকআপ ও এক্সপোর্ট</h3>
                    <p className="text-xs text-[#47635A]">
                      {activeClub.nameBn}-এর সদস্য, হিসাব, নোটিশ, সভা ও কার্যক্রমের সম্পূর্ণ ব্যাকআপ নিন
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportMembersCsv}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-4 text-xs font-bold text-[#065F46]"
                    >
                      <Download className="h-4 w-4" />
                      <span>সদস্য CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportClubJson}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                    >
                      <Download className="h-4 w-4" />
                      <span>সম্পূর্ণ JSON ব্যাকআপ</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {!isPresident && (
              <div className="space-y-3">
                <section className="glass-surface rounded-[24px] p-5">
                  <h2 className="text-base font-bold text-[#10231C]">{activeClub.nameBn}</h2>
                  <p className="mt-1 text-xs text-[#47635A]">
                    ক্লাবে আপনার নির্ধারিত পদ: <strong className="text-[#065F46]">{ROLE_META[effectiveRole].label}</strong> · মাসিক চাঁদার হার: <strong>৳{toBanglaDigits(activeClub.chandaAmount || 0)}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => selectTab('clubProfile')}
                    className="tap-scale mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-3.5 text-xs font-bold text-[#065F46]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>কমিটির ইতিহাস ও মাসিক রিপোর্ট</span>
                  </button>
                </section>
                <div className="glass-surface flex items-center justify-between gap-3 rounded-2xl p-4">
                  <p className="text-xs text-[#47635A]">
                    ক্লাব ছাড়লেও আপনার অ্যাকাউন্ট থাকবে; পুনরায় যোগ দিতে অনুমোদন লাগবে।
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleLeaveClub()}
                    className="shrink-0 rounded-xl bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    ক্লাব ছাড়ুন
                  </button>
                </div>
              </div>
            )}

            {/* Club Quick Links Editor/Viewer */}
            <ClubQuickLinksCard
              clubId={activeClub.id}
              slug={activeClub.slug}
              updatedBy={firebaseUser.uid}
              canEdit={!isReadOnly && (isPresident || clubAccess.can('settings', 'edit'))}
              onNotice={showNotice}
            />

            {/* App Install — always available when not installed/standalone */}
            <div className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Club Manager"
                  className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#10231C]">Club Manager install করুন</p>
                  <p className="text-xs text-[#47635A]">
                    ফোন বা কম্পিউটারের হোম স্ক্রিন থেকে দ্রুত খুলুন
                  </p>
                </div>
              </div>
              <PWAInstallButton compact alwaysShow />
            </div>

            {/* Online Status Privacy Toggle */}
            <div className="glass-surface flex items-center justify-between gap-3 rounded-2xl p-4">
              <span className="text-sm font-bold text-[#10231C]">অনলাইন অবস্থা দেখান</span>
              <button
                type="button"
                role="switch"
                aria-checked={showOnlineStatus}
                aria-label="অনলাইন অবস্থা দেখান"
                onClick={() => void setShowOnlineStatus(!showOnlineStatus)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  showOnlineStatus ? 'bg-[#059669]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    showOnlineStatus ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Mobile Account Profile & Clean Logout Action */}
            <div className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 lg:hidden">
              <Link
                to="/profile"
                className="min-w-0 flex-1 text-left"
              >
                <p className="truncate text-sm font-bold text-[#10231C]">
                  {currentUserName}
                </p>
                <p className="text-xs text-[#059669]">আমার প্রোফাইল ও নিরাপত্তা →</p>
              </Link>
              <button
                type="button"
                onClick={() => {
                  markCleanLogout();
                  navigate('/login', { replace: true });
                  void logout();
                }}
                className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-rose-50 px-4 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <LogOut className="h-4 w-4" />
                <span>লগআউট</span>
              </button>
            </div>
          </div>
        )}
        </Suspense>
        <XadikFooter className="mt-10" />
      </main>

      {/* Mobile Floating Glass Bottom Navigation (5 primary + Full Menu Drawer) */}
      <nav className="glass-surface fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-3 right-3 z-30 flex items-center justify-around gap-0.5 rounded-full px-1.5 py-1.5 shadow-xl lg:hidden">
        {(
          [
            { id: 'home' as TenantTab, label: 'হোম', icon: Home },
            { id: 'feed' as TenantTab, label: 'ফিড', icon: Newspaper },
            { id: 'notices' as TenantTab, label: 'নোটিশ', icon: Megaphone },
            { id: 'chat' as TenantTab, label: 'চ্যাট', icon: MessageCircle },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = visibleTab === item.id && !mobileMenuOpen;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`tap-scale flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center rounded-full px-0.5 text-[10px] font-bold ${
                active ? 'text-white' : 'text-[#47635A]'
              }`}
              style={active ? { backgroundColor: clubAccent } : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="mt-0.5 max-w-full truncate leading-tight">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`tap-scale relative flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center rounded-full px-0.5 text-[10px] font-bold ${
            mobileMenuOpen || !['home', 'feed', 'notices', 'chat'].includes(visibleTab)
              ? 'text-white'
              : 'text-[#47635A]'
          }`}
          style={
            mobileMenuOpen || !['home', 'feed', 'notices', 'chat'].includes(visibleTab)
              ? { backgroundColor: clubAccent }
              : undefined
          }
        >
          <LayoutGrid className="h-4 w-4 shrink-0" />
          <span className="mt-0.5 max-w-full truncate leading-tight">সব মেনু</span>
          {pendingApprovalsTotal + pendingExpenseCount > 0 && (
            <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-amber-400" />
          )}
        </button>
      </nav>

      {/* Tenant Member Profile & Social Links Modal */}
      <BottomSheet
        open={Boolean(selectedTenantMember)}
        onClose={() => {
          if (!socialSaving) {
            setSelectedTenantMember(null);
            setSocialEditing(false);
          }
        }}
        title={selectedTenantMember?.name || 'সদস্যের তথ্য'}
        subtitle={
          selectedTenantMember
            ? `${(ROLE_META[selectedTenantMember.role] || ROLE_META[ClubRole.MEMBER]).label} · ${formatCanonicalMemberId(selectedTenantMember.memberNumber)}`
            : undefined
        }
        footer={
          selectedTenantMember && socialEditing ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={socialSaving}
                onClick={() => setSocialEditing(false)}
                className="tap-scale min-h-[46px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={socialSaving}
                onClick={() => void handleSaveTenantSocialLinks()}
                className="tap-scale min-h-[46px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
              >
                {socialSaving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          ) : undefined
        }
      >
        {selectedTenantMember && (() => {
          const canEdit = canEditTenantSocial(selectedTenantMember);
          const links = resolveMemberSocialLinks(selectedTenantMember.socialLinks, canEdit);
          const memberPresence = getMemberPresence({
            uid: selectedTenantMember.uid,
            memberId: selectedTenantMember.id,
          });
          return (
            <div className="space-y-4">
              {!socialEditing ? (
                <>
                  <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#065F46]/10 bg-white px-4 text-sm">
                    <div className="flex items-center justify-between gap-2 py-3">
                      <span className="text-[#47635A]">সক্রিয়তা</span>
                      <div className="text-right">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            memberPresence.online
                              ? 'bg-emerald-50 text-[#065F46]'
                              : 'bg-slate-100 text-[#47635A]'
                          }`}
                        >
                          <PresenceDot online={memberPresence.online} size="xs" />
                          <span>{memberPresence.online ? 'অনলাইন' : 'অফলাইন'}</span>
                        </span>
                        {!memberPresence.online && memberPresence.lastActiveLabel && (
                          <p className="mt-0.5 text-[11px] text-[#47635A]">
                            শেষ সক্রিয়: {memberPresence.lastActiveLabel}
                          </p>
                        )}
                      </div>
                    </div>
                    {selectedTenantMember.mobile && (
                      <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                        <span className="text-[#47635A]">মোবাইল</span>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <span className="font-bold tabular-nums text-[#10231C]">
                            {selectedTenantMember.mobile}
                          </span>
                          <MemberSocialIcons
                            mobile={selectedTenantMember.mobile}
                            socialLinks={selectedTenantMember.socialLinks}
                            memberName={selectedTenantMember.name}
                            size="sm"
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 py-3">
                      <span className="text-[#47635A]">রক্তের গ্রুপ</span>
                      <span className="font-bold text-rose-700">
                        {!selectedTenantMember.bloodGroup || selectedTenantMember.bloodGroup === 'unknown'
                          ? 'জানা নেই'
                          : selectedTenantMember.bloodGroup}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-3">
                      <span className="text-[#47635A]">অবস্থা</span>
                      <span className="font-bold text-[#10231C]">
                        {selectedTenantMember.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#10231C]">সোশ্যাল ও যোগাযোগ লিংক</h3>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setSocialEditing(true)}
                          className="tap-scale inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{links.length > 0 ? 'সম্পাদনা / লুকান' : 'লিংক যোগ করুন'}</span>
                        </button>
                      )}
                    </div>
                    {links.length > 0 ? (
                      <MemberSocialLinksList
                        socialLinks={selectedTenantMember.socialLinks}
                        includeHidden={canEdit}
                      />
                    ) : (
                      <p className="rounded-2xl bg-[#F8FAF9] px-4 py-3 text-xs text-[#47635A]">
                        এখনো কোনো সোশ্যাল বা WhatsApp লিংক যুক্ত করা হয়নি।
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <MemberSocialLinksFields
                  value={socialDraft}
                  onChange={(next) => {
                    setSocialDraft(next);
                    setSocialErrors({});
                  }}
                  errors={socialErrors}
                  disabled={socialSaving}
                />
              )}
            </div>
          );
        })()}
      </BottomSheet>
      {tab === 'home' && <PWAInstallBanner offsetBottomNav />}
    </div>
  );
}
