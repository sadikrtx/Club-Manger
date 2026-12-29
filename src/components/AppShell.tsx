import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  CalendarHeart,
  CheckSquare,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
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
  LogOut,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Newspaper,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Trophy,
  Users,
  Vote,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { BrandMark } from './BrandMark';
import { ClubSwitcher } from './ClubSwitcher';
import { PWAInstallButton } from './PWAInstallButton';
import { CommandPalette } from './CommandPalette';
import {
  GlobalSearchResults,
  type GlobalSearchHit,
  type PopularPageChip,
} from './GlobalSearchResults';
import { XadikFooter } from './XadikFooter';
import { markCleanLogout, useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { usePlatform } from '../context/PlatformContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useChat } from '../context/ChatContext';
import { useElection } from '../context/ElectionContext';
import { useEvents } from '../context/EventsContext';
import { useGallery } from '../context/GalleryContext';
import { useInventory } from '../context/InventoryContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useSettings } from '../context/SettingsContext';
import { useSports } from '../context/SportsContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { DemoTopBar } from '../demo/DemoTopBar';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { deriveClubMonogram } from '../lib/clubBranding';
import {
  buildClubSearchTerms,
  clearRecentSearches,
  formatCanonicalMemberId,
  getBloodSearchTerms,
  getPageSearchTerms,
  getRoleSearchTerms,
  loadRecentSearches,
  matchesAllWords,
  saveRecentSearch,
} from '../lib/search';
import { getBloodGroupLabel } from '../lib/members';
import { db } from '../lib/firebase';
import { formatDateBnEn } from '../lib/finance';
import { formatCount, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import {
  canAccessRoute,
  isCommitteeRole as checkCommitteeRole,
  isManagerRole as checkManagerRole,
  isPresidentOnly,
} from '../lib/rolePermissions';
import { ROLE_META } from '../lib/roles';
import {
  ClubRole,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import { ComplaintStatus } from '../types/gallery';
import { prefetchRoute } from '../lib/routePrefetch';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  matchPrefixes?: string[];
  badge?: number;
  badgeTone?: 'amber' | 'sky' | 'violet' | 'blue';
}

interface SidebarGroup {
  id: string;
  label: string;
  items: NavItem[];
}

const ROUTE_TITLES: Record<string, [string, string]> = {
  '/home': ['হোম', 'Home'],
  '/members': ['সদস্য', 'Members'],
  '/finance': ['হিসাব', 'Finance'],
  '/finance/chanda': ['চাঁদা', 'Monthly Dues'],
  '/finance/entries': ['সব লেনদেন', 'All Entries'],
  '/finance/dues': ['বকেয়া', 'Dues'],
  '/finance/reports': ['রিপোর্ট', 'Reports'],
  '/finance/approvals': ['খরচের অনুমোদন', 'Expense Approvals'],
  '/notices': ['নোটিশ ও সভা', 'Notices & Meetings'],
  '/notices/decisions': ['বাকি সিদ্ধান্ত', 'Pending Decisions'],
  '/events': ['অনুষ্ঠান', 'Events'],
  '/sports': ['খেলাধুলা', 'Sports'],
  '/sports/results': ['ম্যাচের ফলাফল', 'Match Results'],
  '/sports/players': ['খেলোয়াড়', 'Players'],
  '/sports/teams': ['দল', 'Teams'],
  '/sports/inventory': ['ইনভেন্টরি / জিনিসপত্র', 'Inventory'],
  '/sports/inventory/issues': ['বাইরে আছে', 'Issued Gear'],
  '/sports/inventory/buy': ['কিনতে হবে', 'Buy List'],
  '/sports/tournaments': ['টুর্নামেন্ট', 'Tournaments'],
  '/social': ['সামাজিক কাজ', 'Social Work'],
  '/social/aid': ['সামাজিক কাজ', 'Social Work'],
  '/social/activities': ['সামাজিক কাজ', 'Social Work'],
  '/card': ['আমার কার্ড', 'My Card'],
  '/cards/verify': ['কার্ড যাচাই', 'Verify Card'],
  '/applications': ['সদস্য আবেদন', 'Applications'],
  '/birthdays': ['জন্মদিন', 'Birthdays'],
  '/chat': ['চ্যাট', 'Chat'],
  '/club': ['ক্লাব প্রোফাইল', 'Club Profile'],
  '/club/summary': ['আমাদের ক্লাব', 'Our Club'],
  '/gallery': ['গ্যালারি ও ইতিহাস', 'Gallery & History'],
  '/approvals': ['অনুমোদন', 'Approvals'],
  '/elections': ['নির্বাচন ও ভোট', 'Elections & Polls'],
  '/polls': ['মতামত জরিপ', 'Polls'],
  '/profile': ['প্রোফাইল', 'Profile'],
  '/sms': ['SMS পাঠান', 'Send SMS'],
  '/sms/history': ['SMS ইতিহাস', 'SMS History'],
  '/sms/settings': ['SMS সেটিংস', 'SMS Settings'],
  '/more': ['সব টুলস', 'All Tools'],
  '/settings': ['সেটিংস', 'Settings'],
  '/attendance': ['হাজিরা ও QR চেক-ইন', 'Attendance'],
  '/members/directory-print': ['সদস্য ডিরেক্টরি প্রিন্ট', 'Member Directory'],
  '/vault': ['নথি ও আর্কাইভ', 'Document Vault'],
  '/committee-history': ['কমিটির ইতিহাস', 'Committee History'],
  '/notifications': ['নোটিফিকেশন সেন্টার', 'Notifications'],
  '/permissions': ['অ্যাক্সেস কন্ট্রোল', 'Access Control'],
  '/audit-log': ['অডিট লগ', 'Audit Log'],
  '/backup': ['ব্যাকআপ ও এক্সপোর্ট', 'Backup & Export'],
  '/assets': ['ক্লাব সম্পদ', 'Club Assets'],
  '/public-page': ['পাবলিক ক্লাব পেজ', 'Public Page'],
  '/calendar': ['ক্যালেন্ডার', 'Calendar'],
  '/tasks': ['কাজ ও দায়িত্ব', 'Tasks'],
  '/fundraising': ['তহবিল সংগ্রহ ও দাতা', 'Fundraising'],
  '/achievements': ['অর্জন ও লিডারবোর্ড', 'Achievements'],
  '/alumni': ['প্রাক্তন সদস্য', 'Alumni'],
  '/volunteers': ['স্বেচ্ছাসেবী রোস্টার', 'Volunteers'],
  '/insights': ['ইনসাইট ও বিশ্লেষণ', 'Insights'],
  '/help': ['সাহায্য ও সেটআপ', 'Help & Setup'],
  '/library': ['ক্লাব লাইব্রেরি', 'Library'],
  '/certificates': ['সার্টিফিকেট ও ID কার্ড', 'Certificates & ID'],
  '/finance/annual-report': ['বার্ষিক ও অডিট রিপোর্ট', 'Annual Report'],
  '/sponsors': ['স্পন্সর CRM', 'Sponsors'],
  '/training': ['প্রশিক্ষণ ও কোর্স', 'Training & Courses'],
  '/relief': ['ত্রাণ সমন্বয়', 'Relief Drives'],
  '/feed': ['নিউজ ফিড', 'News Feed'],
  '/constitution': ['ক্লাবের গঠনতন্ত্র', 'Constitution'],
};

function isNavActive(pathname: string, item: NavItem): boolean {
  if (pathname === item.to) return true;
  if (item.matchPrefixes) {
    return item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  }
  return pathname.startsWith(`${item.to}/`);
}

function getBadgeToneClasses(tone: NavItem['badgeTone'], active: boolean): string {
  if (active) {
    return 'bg-white text-[#065F46]';
  }
  if (tone === 'amber') {
    return 'bg-amber-100 text-amber-800';
  }
  return 'bg-[#ECFDF5] text-[#065F46]';
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, avatarUrl, clubProfile, clubLogoUrl, pendingCount, logout, firebaseUser } = useAuth();
  const { effectiveRole } = useRoleView();
  const { visibleBroadcasts, dismissBroadcast, memberships, activeClubId } = usePlatform();
  const { members, photoMap: memberPhotoMap } = useMembers();
  const { notices, unreadNoticeCount, readNoticeIds, markNoticeRead } = useNoticeMeeting();
  const { events } = useEvents();
  const { items: inventoryItems, itemPhotoMap: inventoryPhotoMap } = useInventory();
  const { totalUnreadBadge } = useChat();
  const {
    myMemberRecord,
    pendingApplicationsCount,
  } = useCardApplication();
  const { openVotingElections, openPolls } = useElection();
  const { pendingPhotos, complaints } = useGallery();
  const { matches, teams, players } = useSports();
  const { t, language, notifPrefs } = useSettings();
  const { isDemo, exitDemo } = useDemoMode();
  const demoRichData = useDemoRichData();
  const location = useLocation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchActiveIndex, setSearchActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [mobileFabOpen, setMobileFabOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [feedSearchPosts, setFeedSearchPosts] = useState<
    Array<{
      id: string;
      title?: string;
      text?: string;
      authorName?: string;
      authorRole?: string;
      reportPayload?: { title?: string; periodLabel?: string };
      createdAt?: { toMillis?: () => number } | null;
    }>
  >([]);

  const [pinnedRoutes, setPinnedRoutes] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('cm_sidebar_pins');
      const parsed = raw ? JSON.parse(raw) : ['/home', '/calendar', '/members', '/finance'];
      return Array.isArray(parsed) ? parsed.slice(0, 6) : ['/home', '/calendar', '/members', '/finance'];
    } catch {
      return ['/home', '/calendar', '/members', '/finance'];
    }
  });

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {
      activities: true,
      governance: true,
      admin_help: true,
    };
    try {
      const raw = window.localStorage.getItem('cm_sidebar_collapsed_v2');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, boolean>)
        : defaults;
    } catch {
      return defaults;
    }
  });

  const togglePin = (to: string) => {
    setPinnedRoutes((prev) => {
      const next = prev.includes(to) ? prev.filter((p) => p !== to) : [...prev, to].slice(0, 6);
      try {
        window.localStorage.setItem('cm_sidebar_pins', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        window.localStorage.setItem('cm_sidebar_collapsed_v2', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const setAllGroupsCollapsed = (collapse: boolean) => {
    const next: Record<string, boolean> = {};
    for (const grp of ['activities', 'governance', 'admin_help', 'main', 'finance']) {
      next[grp] = collapse;
    }
    setCollapsedGroups(next);
    try {
      window.localStorage.setItem('cm_sidebar_collapsed_v2', JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const sidebarNavRef = useRef<HTMLElement>(null);
  const [sidebarHasMore, setSidebarHasMore] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const quickAddRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
        setSearchQuery('');
      }
      if (quickAddRef.current && !quickAddRef.current.contains(target)) {
        setQuickAddOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setSearchQuery('');
    setQuickAddOpen(false);
    setMobileFabOpen(false);
    setNotifOpen(false);
    if (location.pathname !== '/more') {
      try {
        window.sessionStorage.setItem('cm_last_tool_route', location.pathname);
      } catch {
        /* ignore */
      }
    }
  }, [location.pathname]);

  const role = effectiveRole;
  const roleMeta = ROLE_META[role] || ROLE_META[ClubRole.MEMBER];
  const isPresident = isPresidentOnly(role);
  const isManager = checkManagerRole(role);
  const isCommittee = checkCommitteeRole(role);
  const myMemberId = myMemberRecord?.id ?? null;
  const uid = firebaseUser?.uid || '';
  const effectiveClubId = resolveEffectiveClubId(activeClubId);

  const [unreadAllIds, setUnreadAllIds] = useState<string[]>([]);
  const [unreadCommitteeIds, setUnreadCommitteeIds] = useState<string[]>([]);
  const [unreadPersonalIds, setUnreadPersonalIds] = useState<string[]>([]);

  useEffect(() => {
    if (isDemo && demoRichData) {
      setUnreadAllIds(
        demoRichData.shellNotifications
          .filter((n) => n.audience === 'all')
          .map((n) => n.id),
      );
      setUnreadCommitteeIds(
        isCommittee
          ? demoRichData.shellNotifications
              .filter((n) => n.audience === 'committee')
              .map((n) => n.id)
          : [],
      );
      setUnreadPersonalIds([]);
      return;
    }
    if (!uid) {
      setUnreadAllIds([]);
      setUnreadCommitteeIds([]);
      setUnreadPersonalIds([]);
      return;
    }
    const extractUnread = (
      docs: Array<{ id: string; readByUids?: string[]; type?: string; linkTo?: string }>,
    ) =>
      docs
        .filter((d) => {
          const link = d.linkTo || '';
          if (!isPresident && (link === '/approvals' || link.startsWith('/approvals/'))) {
            return false;
          }
          if (
            !isManager &&
            (d.type === 'approval' ||
              link === '/applications' ||
              link.startsWith('/applications/'))
          ) {
            return false;
          }
          return !Array.isArray(d.readByUids) || !d.readByUids.includes(uid);
        })
        .map((d) => d.id);

    const unsubAll = onSnapshot(
      query(
        collection(db, 'clubNotifications'),
        where('clubId', '==', effectiveClubId),
        where('audience', '==', 'all'),
      ),
      (snap) => {
        setUnreadAllIds(
          extractUnread(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as { readByUids?: string[]; type?: string; linkTo?: string }),
            })),
          ),
        );
      },
      () => setUnreadAllIds([]),
    );
    const unsubCommittee = isCommittee
      ? onSnapshot(
          query(
            collection(db, 'clubNotifications'),
            where('clubId', '==', effectiveClubId),
            where('audience', '==', 'committee'),
          ),
          (snap) => {
            setUnreadCommitteeIds(
              extractUnread(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as { readByUids?: string[]; type?: string; linkTo?: string }),
                })),
              ),
            );
          },
          () => setUnreadCommitteeIds([]),
        )
      : () => {
          setUnreadCommitteeIds([]);
        };
    const unsubUser = onSnapshot(
      query(
        collection(db, 'clubNotifications'),
        where('clubId', '==', effectiveClubId),
        where('audience', '==', 'user'),
        where('recipientUid', '==', uid),
      ),
      (snap) => {
        setUnreadPersonalIds(
          extractUnread(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as { readByUids?: string[]; type?: string; linkTo?: string }),
            })),
          ),
        );
      },
      () => setUnreadPersonalIds([]),
    );
    return () => {
      unsubAll();
      unsubCommittee();
      unsubUser();
    };
  }, [isDemo, demoRichData, uid, effectiveClubId, isCommittee, isPresident, isManager]);

  // Lazy-subscribe to own-club feed posts only when a search surface is open
  useEffect(() => {
    if (isDemo && demoRichData) {
      setFeedSearchPosts(
        demoRichData.feedPosts.map((p) => ({
          id: p.id,
          title: p.title,
          text: p.text,
          authorName: p.authorName,
          authorRole: p.authorRole,
          createdAt: p.createdAt,
        })),
      );
      return;
    }
    if (!uid || !effectiveClubId || (!searchOpen && !mobileSearchOpen && !paletteOpen)) {
      return;
    }
    const q = query(
      collection(db, 'clubPosts'),
      where('clubId', '==', effectiveClubId),
      limit(50),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data() as {
              id?: string;
              title?: string;
              text?: string;
              authorName?: string;
              authorRole?: string;
              archived?: boolean;
              reportPayload?: { title?: string; periodLabel?: string };
              createdAt?: { toMillis?: () => number } | null;
            };
            return { id: data.id || d.id, ...data };
          })
          .filter((p) => !p.archived)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setFeedSearchPosts(list);
      },
      () => {},
    );
    return unsub;
  }, [isDemo, demoRichData, uid, effectiveClubId, searchOpen, mobileSearchOpen, paletteOpen]);

  const unreadClubNotifCount = useMemo(() => {
    const uniq = new Set([...unreadAllIds, ...unreadCommitteeIds, ...unreadPersonalIds]);
    return uniq.size;
  }, [unreadAllIds, unreadCommitteeIds, unreadPersonalIds]);

  const galleryBadgeCount =
    (isCommittee ? pendingPhotos.length : 0) +
    (isManager
      ? complaints.filter((c) => c.status === ComplaintStatus.NEW).length
      : 0);

  // Bell badge includes unread notifications + role-gated pending approvals (aligned with NotificationsPage & notifPrefs)
  const pendingApprovalCount =
    (notifPrefs.approvals && isPresident ? pendingCount : 0) +
    (notifPrefs.approvals && isManager ? pendingApplicationsCount : 0);
  const effectiveUnreadNoticeCount = notifPrefs.notices ? unreadNoticeCount : 0;
  const totalUnreadNotifCount = effectiveUnreadNoticeCount + unreadClubNotifCount;
  const totalNotificationCount = totalUnreadNotifCount + pendingApprovalCount;
  const moreBadgeCount = totalNotificationCount;

  const isChatRoute =
    location.pathname === '/chat' || location.pathname.startsWith('/chat/');

  const mobileNavLeft: NavItem[] = [
    { to: '/home', label: t('হোম', 'Home'), icon: Home },
    { to: '/calendar', label: t('ক্যালেন্ডার', 'Calendar'), icon: CalendarDays, matchPrefixes: ['/calendar'] },
  ];
  const mobileNavRight: NavItem[] = [
    { to: '/chat', label: t('চ্যাট', 'Chat'), icon: MessageCircle, matchPrefixes: ['/chat'] },
    {
      to: '/more',
      label: t('আরও', 'More'),
      icon: MoreHorizontal,
      matchPrefixes: [
        '/more',
        '/feed',
        '/members',
        '/finance',
        '/club',
        '/gallery',
        '/profile',
        '/approvals',
        '/notices',
        '/meetings',
        '/events',
        '/sports',
        '/social',
        '/card',
        '/cards',
        '/applications',
        '/birthdays',
        '/elections',
        '/polls',
        '/sms',
        '/settings',
        '/attendance',
        '/vault',
        '/committee-history',
        '/notifications',
        '/permissions',
        '/audit-log',
        '/backup',
        '/assets',
        '/public-page',
        '/tasks',
        '/fundraising',
        '/achievements',
        '/alumni',
        '/volunteers',
        '/insights',
        '/help',
        '/library',
        '/certificates',
        '/sponsors',
        '/training',
        '/relief',
        '/constitution',
      ],
    },
  ];

  const userAvatarUrl = avatarUrl || '';
  const userInitials = useMemo(() => {
    const raw = (profile?.name || 'স').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`;
    return raw.slice(0, 2);
  }, [profile?.name]);

  const rawSidebarGroups: SidebarGroup[] = [
    {
      id: 'main',
      label: t('প্রধান', 'Main'),
      items: [
        { to: '/home', label: t('হোম', 'Home'), icon: Home },
        { to: '/feed', label: t('নিউজ ফিড', 'News Feed'), icon: Newspaper, matchPrefixes: ['/feed'] },
        ...(role === ClubRole.MEMBER
          ? [{ to: '/card', label: t('আমার কার্ড', 'My Card'), icon: CreditCard, matchPrefixes: ['/card'] }]
          : []),
        { to: '/calendar', label: t('ক্যালেন্ডার', 'Calendar'), icon: CalendarDays, matchPrefixes: ['/calendar'] },
        { to: '/tasks', label: t('কাজ ও দায়িত্ব', 'Tasks'), icon: CheckSquare, matchPrefixes: ['/tasks'] },
        {
          to: '/chat',
          label: t('চ্যাট', 'Chat'),
          icon: MessageCircle,
          matchPrefixes: ['/chat'],
          badge: totalUnreadBadge,
          badgeTone: 'sky',
        },
        {
          to: '/notifications',
          label: t('নোটিফিকেশন', 'Notifications'),
          icon: Bell,
          matchPrefixes: ['/notifications'],
          badge: totalNotificationCount,
          badgeTone: 'amber',
        },
      ],
    },
    {
      id: 'members_finance',
      label: t('সদস্য ও হিসাব', 'Members & Finance'),
      items: [
        { to: '/members', label: t('সদস্য', 'Members'), icon: Users, matchPrefixes: ['/members'] },
        { to: '/finance', label: role === ClubRole.MEMBER ? t('আমার চাঁদা ও হিসাব', 'My Dues') : t('হিসাব ও চাঁদা', 'Finance'), icon: Wallet, matchPrefixes: ['/finance'] },
        { to: '/fundraising', label: t('তহবিল সংগ্রহ ও দাতা', 'Fundraising'), icon: HandCoins, matchPrefixes: ['/fundraising'] },
        { to: '/sponsors', label: t('স্পন্সর CRM', 'Sponsors'), icon: Briefcase, matchPrefixes: ['/sponsors'] },
        { to: '/attendance', label: t('হাজিরা', 'Attendance'), icon: ClipboardCheck, matchPrefixes: ['/attendance'] },
        { to: '/alumni', label: t('প্রাক্তন সদস্য', 'Alumni'), icon: GraduationCap, matchPrefixes: ['/alumni'] },
      ],
    },
    {
      id: 'activities',
      label: t('কার্যক্রম ও কমিউনিটি', 'Activities'),
      items: [
        {
          to: '/notices',
          label: t('নোটিশ ও সভা', 'Notices & Meetings'),
          icon: Megaphone,
          matchPrefixes: ['/notices', '/meetings'],
          badge: unreadNoticeCount,
          badgeTone: 'amber',
        },
        { to: '/events', label: t('অনুষ্ঠান', 'Events'), icon: CalendarHeart, matchPrefixes: ['/events'] },
        { to: '/volunteers', label: t('স্বেচ্ছাসেবী', 'Volunteers'), icon: HandHelping, matchPrefixes: ['/volunteers'] },
        {
          to: '/sports',
          label: t('খেলাধুলা', 'Sports'),
          icon: Trophy,
          matchPrefixes: [
            '/sports/results',
            '/sports/players',
            '/sports/teams',
            '/sports/matches',
            '/sports/tournaments',
          ],
        },
        { to: '/social', label: t('সামাজিক কাজ', 'Social Work'), icon: HeartHandshake, matchPrefixes: ['/social'] },
        { to: '/relief', label: t('ত্রাণ সমন্বয়', 'Relief'), icon: HandHelping, matchPrefixes: ['/relief'] },
        { to: '/training', label: t('প্রশিক্ষণ ও কোর্স', 'Training'), icon: BookOpen, matchPrefixes: ['/training'] },
        {
          to: '/gallery',
          label: t('গ্যালারি ও ইতিহাস', 'Gallery & History'),
          icon: Images,
          matchPrefixes: ['/gallery'],
          badge: galleryBadgeCount,
          badgeTone: 'amber',
        },
        { to: '/achievements', label: t('অর্জন ও লিডারবোর্ড', 'Achievements'), icon: Award, matchPrefixes: ['/achievements'] },
      ],
    },
    {
      id: 'governance',
      label: t('ভোট, নথি ও সম্পদ', 'Governance & Assets'),
      items: [
        {
          to: '/elections',
          label: t('নির্বাচন', 'Elections'),
          icon: Vote,
          matchPrefixes: ['/elections'],
          badge: openVotingElections.length,
          badgeTone: 'violet',
        },
        {
          to: '/polls',
          label: t('মতামত জরিপ', 'Polls'),
          icon: BarChart3,
          matchPrefixes: ['/polls'],
          badge: openPolls.length,
          badgeTone: 'violet',
        },
        { to: '/vault', label: t('নথি ও আর্কাইভ', 'Documents'), icon: FolderOpen, matchPrefixes: ['/vault'] },
        { to: '/constitution', label: t('গঠনতন্ত্র', 'Constitution'), icon: FileCheck2, matchPrefixes: ['/constitution'] },
        { to: '/certificates', label: t('সার্টিফিকেট ও ID', 'Certificates & ID'), icon: CreditCard, matchPrefixes: ['/certificates'] },
        { to: '/assets', label: t('ক্লাব সম্পদ', 'Assets'), icon: Package, matchPrefixes: ['/assets'] },
        {
          to: '/sports/inventory',
          label: t('ইনভেন্টরি / জিনিসপত্র', 'Inventory'),
          icon: Package,
          matchPrefixes: ['/sports/inventory'],
        },
        { to: '/library', label: t('লাইব্রেরি', 'Library'), icon: BookOpen, matchPrefixes: ['/library'] },
      ],
    },
    {
      id: 'admin_help',
      label: t('পরিচালনা ও সহায়তা', 'Admin & Help'),
      items: [
        {
          to: '/insights',
          label: t('ইনসাইট', 'Insights'),
          icon: BarChart3,
          matchPrefixes: ['/insights'],
        },
        {
          to: '/approvals',
          label: t('অনুমোদন', 'Approvals'),
          icon: ShieldCheck,
          matchPrefixes: ['/approvals'],
          badge: pendingCount,
          badgeTone: 'amber' as const,
        },
        {
          to: '/permissions',
          label: t('অ্যাক্সেস কন্ট্রোল', 'Access Control'),
          icon: ShieldCheck,
          matchPrefixes: ['/permissions'],
        },
        {
          to: '/applications',
          label: t('সদস্য আবেদন', 'Applications'),
          icon: Users,
          matchPrefixes: ['/applications'],
          badge: pendingApplicationsCount,
          badgeTone: 'amber' as const,
        },
        {
          to: '/public-page',
          label: t('পাবলিক ক্লাব পেজ', 'Public Page'),
          icon: Globe,
          matchPrefixes: ['/public-page'],
        },
        {
          to: isManager ? '/club' : '/club/summary',
          label: isManager ? t('ক্লাব প্রোফাইল', 'Club Profile') : t('আমাদের ক্লাব', 'Our Club'),
          icon: Building2,
          matchPrefixes: ['/club'],
        },
        { to: '/help', label: isManager ? t('সাহায্য ও সেটআপ', 'Help & Setup') : t('সাহায্য ও নির্দেশিকা', 'Help & Guide'), icon: HelpCircle, matchPrefixes: ['/help'] },
        { to: '/settings', label: t('সেটিংস', 'Settings'), icon: Settings, matchPrefixes: ['/settings'] },
      ],
    },
  ];

  // Strictly show only permitted navigation items for the active role view
  const sidebarGroups: SidebarGroup[] = useMemo(
    () =>
      rawSidebarGroups
        .map((grp) => ({
          ...grp,
          items: grp.items.filter((it) => canAccessRoute(role, it.to, { myMemberId })),
        }))
        .filter((grp) => grp.items.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      role,
      myMemberId,
      isManager,
      totalUnreadBadge,
      totalNotificationCount,
      unreadNoticeCount,
      galleryBadgeCount,
      openVotingElections.length,
      openPolls.length,
      pendingCount,
      pendingApplicationsCount,
      language,
    ],
  );

  const pageTitle =
    location.pathname.endsWith('/card') && location.pathname.startsWith('/members/')
      ? t('সদস্য কার্ড', 'Member Card')
      : location.pathname.startsWith('/members/')
        ? t('সদস্য প্রোফাইল', 'Member Profile')
        : location.pathname.startsWith('/finance/funds/')
          ? t('তহবিলের হিসাব', 'Fund Ledger')
          : location.pathname === '/notices/decisions'
            ? t('বাকি সিদ্ধান্ত', 'Pending Decisions')
            : location.pathname.startsWith('/notices/')
              ? t('নোটিশ', 'Notice')
              : location.pathname.startsWith('/meetings/')
                ? t('সভার বিস্তারিত', 'Meeting Details')
                : location.pathname.startsWith('/events/')
                  ? t('অনুষ্ঠানের বিস্তারিত', 'Event Details')
                  : location.pathname.startsWith('/sports/inventory/')
                    ? location.pathname === '/sports/inventory/issues'
                      ? t('বাইরে আছে', 'Issued Items')
                      : location.pathname === '/sports/inventory/buy'
                        ? t('কিনতে হবে', 'To Purchase')
                        : t('জিনিসের বিস্তারিত', 'Item Details')
                    : location.pathname.startsWith('/sports/players/')
                      ? t('খেলোয়াড় প্রোফাইল', 'Player Profile')
                      : location.pathname.startsWith('/sports/teams/')
                        ? t('দলের বিস্তারিত', 'Team Details')
                        : location.pathname.startsWith('/sports/tournaments/')
                          ? location.pathname.includes('/fixtures/')
                            ? t('ম্যাচের ফলাফল', 'Match Result')
                            : location.pathname.endsWith('/table')
                              ? t('পয়েন্ট টেবিল', 'Points Table')
                              : location.pathname.endsWith('/teams')
                                ? t('দল ও হিসাব', 'Teams & Fees')
                                : location.pathname.endsWith('/awards')
                                  ? t('পুরস্কার ও ফাইনাল', 'Awards & Final')
                                  : t('টুর্নামেন্ট', 'Tournament')
                          : location.pathname.startsWith('/sports/matches/')
                            ? t('ম্যাচের বিস্তারিত', 'Match Details')
                            : location.pathname.startsWith('/social/donors/')
                              ? t('রক্তদাতা প্রোফাইল', 'Donor Profile')
                              : location.pathname.startsWith('/social/aid/')
                                ? t('সাহায্যের বিস্তারিত', 'Aid Case Details')
                                : location.pathname.startsWith('/social/activities/')
                                  ? t('কার্যক্রমের বিস্তারিত', 'Activity Details')
                                  : location.pathname === '/chat/general'
                                    ? t('সাধারণ চ্যাট', 'General Chat')
                                    : location.pathname === '/chat/committee'
                                      ? isCommittee
                                        ? t('কমিটি চ্যাট', 'Committee Chat')
                                        : t('সাধারণ চ্যাট', 'General Chat')
                                      : location.pathname.endsWith('/vote') &&
                                          location.pathname.startsWith('/elections/')
                                        ? t('ভোট দিন', 'Cast Vote')
                                        : location.pathname.startsWith('/elections/')
                                          ? t('নির্বাচন', 'Election')
                                          : location.pathname.startsWith('/polls/')
                                            ? t('মতামত ভোট', 'Poll')
                                            : location.pathname.startsWith('/gallery/albums/')
                                              ? t('অ্যালবাম', 'Album')
                                              : (() => {
                                                  const pair = ROUTE_TITLES[location.pathname];
                                                  if (!pair) return t('হোম', 'Home');
                                                  return language === 'en' ? pair[1] : pair[0];
                                                })();

  const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const todayLabel = formatDateBnEn(getLocalTodayIso());

  const flatNavItems = useMemo(() => {
    const list: Array<NavItem & { group: string }> = [];
    for (const grp of sidebarGroups) {
      for (const it of grp.items) list.push({ ...it, group: grp.label });
    }
    return list;
  }, [sidebarGroups]);

  const pinnedItems = useMemo(
    () => pinnedRoutes.map((path) => flatNavItems.find((i) => i.to === path)).filter(Boolean) as Array<NavItem & { group: string }>,
    [pinnedRoutes, flatNavItems],
  );

  const pinnedSet = useMemo(() => new Set(pinnedItems.map((i) => i.to)), [pinnedItems]);

  // Auto-expand the group containing the active route (when not already in Pinned)
  useEffect(() => {
    const activeGroup = sidebarGroups.find((grp) =>
      grp.items.some((it) => !pinnedSet.has(it.to) && isNavActive(location.pathname, it)),
    );
    if (activeGroup && collapsedGroups[activeGroup.id]) {
      setCollapsedGroups((prev) => ({ ...prev, [activeGroup.id]: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Measure whether the sidebar nav has more items below the scroll fold
  useEffect(() => {
    const navEl = sidebarNavRef.current;
    if (!navEl) return;
    const syncFade = () => {
      setSidebarHasMore(navEl.scrollHeight - navEl.scrollTop - navEl.clientHeight > 10);
    };
    syncFade();
    navEl.addEventListener('scroll', syncFade, { passive: true });
    window.addEventListener('resize', syncFade);
    return () => {
      navEl.removeEventListener('scroll', syncFade);
      window.removeEventListener('resize', syncFade);
    };
  }, [collapsedGroups, pinnedItems, sidebarGroups]);

  const popularPages = useMemo<PopularPageChip[]>(() => {
    const preferred = ['/home', '/feed', '/members', '/finance', '/chat/general', '/notices', '/sports/inventory'];
    const found: PopularPageChip[] = [];
    for (const path of preferred) {
      const item = flatNavItems.find((i) => i.to === path);
      if (item) found.push({ to: item.to, label: item.label, icon: item.icon });
    }
    return found.length > 0 ? found : flatNavItems.slice(0, 6).map((i) => ({ to: i.to, label: i.label, icon: i.icon }));
  }, [flatNavItems]);

  const buildGlobalSearchHits = useMemo(() => {
    return (rawQuery: string): GlobalSearchHit[] => {
      const q = rawQuery.trim();
      if (!q) return [];
      const hits: GlobalSearchHit[] = [];

      // 1. Members (own club — role, canonical ID, name, mobile, blood incl. জানা নেই, email, address)
      let memberCount = 0;
      for (const m of members) {
        const mRoleLabel = ROLE_META[m.role]?.label || 'সদস্য';
        const canonicalId = formatCanonicalMemberId(m.memberNumber);
        const waPhone = m.socialLinks?.showWhatsapp !== false ? m.socialLinks?.whatsapp || '' : '';
        if (
          matchesAllWords(
            [
              m.name,
              m.memberNumber,
              canonicalId,
              m.mobile,
              m.mobileNormalized,
              waPhone,
              m.email,
              m.address,
              mRoleLabel,
              getRoleSearchTerms(m.role),
              getBloodGroupLabel(m.bloodGroup),
              getBloodSearchTerms(m.bloodGroup),
            ],
            q,
          )
        ) {
          hits.push({
            id: `member-${m.id}`,
            group: 'member',
            title: m.name,
            subtitle: `${mRoleLabel}${canonicalId ? ` · ${canonicalId}` : ''}`,
            to: `/members/${m.id}`,
            icon: Users,
            photoUrl: m.hasPhoto ? memberPhotoMap[m.id] || null : null,
          });
          memberCount += 1;
          if (memberCount >= 6) break;
        }
      }

      // 2. Pages & tabs (Bangla + English + keyword aliases)
      let pageCount = 0;
      for (const item of flatNavItems) {
        if (matchesAllWords(getPageSearchTerms(item.to, item.label, item.group), q)) {
          hits.push({
            id: `page-${item.to}`,
            group: 'page',
            title: item.label,
            subtitle: item.group,
            to: item.to,
            icon: item.icon,
          });
          pageCount += 1;
          if (pageCount >= 6) break;
        }
      }

      // 3. Feed posts & reports (own club only)
      let postCount = 0;
      for (const post of feedSearchPosts) {
        const pTitle = post.title || post.reportPayload?.title || (post.text || '').slice(0, 60) || 'পোস্ট';
        const pRole = post.authorRole ? ROLE_META[post.authorRole as ClubRole]?.label || '' : '';
        if (
          matchesAllWords(
            [
              post.title,
              post.text,
              post.authorName,
              pRole,
              getRoleSearchTerms(post.authorRole),
              post.reportPayload?.title,
              post.reportPayload?.periodLabel,
            ],
            q,
          )
        ) {
          const postMs = post.createdAt?.toMillis?.();
          const postDate = postMs ? new Date(postMs).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' }) : '';
          hits.push({
            id: `post-${post.id}`,
            group: 'post',
            title: pTitle,
            subtitle: [post.authorName, postDate].filter(Boolean).join(' · ') || 'নিউজ ফিড',
            to: '/feed',
            icon: Newspaper,
          });
          postCount += 1;
          if (postCount >= 4) break;
        }
      }

      // 4. Notices
      let noticeCount = 0;
      for (const n of notices) {
        if (matchesAllWords([n.title, n.body, n.category], q)) {
          const nMs = n.createdAt?.toMillis?.();
          const nDate = nMs ? new Date(nMs).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' }) : n.expiryDate || '';
          hits.push({
            id: `notice-${n.id}`,
            group: 'notice',
            title: n.title,
            subtitle: nDate || 'নোটিশ',
            to: `/notices/${n.id}`,
            icon: Megaphone,
          });
          noticeCount += 1;
          if (noticeCount >= 4) break;
        }
      }

      // 5. Events
      let eventCount = 0;
      for (const ev of events) {
        if (matchesAllWords([ev.name, ev.place, ev.details, ev.date], q)) {
          hits.push({
            id: `event-${ev.id}`,
            group: 'event',
            title: ev.name,
            subtitle: [ev.place, ev.date ? formatDateBnEn(ev.date) : ''].filter(Boolean).join(' · ') || 'অনুষ্ঠান',
            to: `/events/${ev.id}`,
            icon: CalendarHeart,
          });
          eventCount += 1;
          if (eventCount >= 4) break;
        }
      }

      // 6. Sports
      let sportCount = 0;
      for (const m of matches) {
        if (matchesAllWords([m.teamName, m.opponent, m.sport, m.venue], q)) {
          hits.push({
            id: `match-${m.id}`,
            group: 'sport',
            title: `${m.teamName} বনাম ${m.opponent}`,
            subtitle: `${m.sport} · ${m.venue || 'ম্যাচ'}`,
            to: `/sports/matches/${m.id}`,
            icon: Trophy,
          });
          sportCount += 1;
          if (sportCount >= 3) break;
        }
      }
      if (sportCount < 4) {
        for (const tm of teams) {
          if (matchesAllWords([tm.name, tm.sport], q)) {
            hits.push({
              id: `team-${tm.id}`,
              group: 'sport',
              title: tm.name,
              subtitle: `${tm.sport} দল`,
              to: `/sports/teams/${tm.id}`,
              icon: Trophy,
            });
            sportCount += 1;
            if (sportCount >= 4) break;
          }
        }
      }
      if (sportCount < 4) {
        for (const p of players) {
          if (matchesAllWords([p.memberName, p.sport], q)) {
            hits.push({
              id: `player-${p.id}`,
              group: 'sport',
              title: p.memberName,
              subtitle: `${p.sport} খেলোয়াড়`,
              to: `/sports/players/${p.id}`,
              icon: Trophy,
            });
            sportCount += 1;
            if (sportCount >= 4) break;
          }
        }
      }

      // 7. Inventory items
      let invCount = 0;
      for (const it of inventoryItems) {
        if (it.archived) continue;
        if (matchesAllWords([it.name, it.category, it.location, it.note], q)) {
          hits.push({
            id: `inv-${it.id}`,
            group: 'inventory',
            title: it.name,
            subtitle: [it.category, it.location, `${toBanglaDigits(it.totalQty)}টি`].filter(Boolean).join(' · '),
            to: `/sports/inventory/${it.id}`,
            icon: Package,
            photoUrl: it.hasPhoto ? inventoryPhotoMap[it.id] || null : null,
          });
          invCount += 1;
          if (invCount >= 4) break;
        }
      }

      // 8. Own club itself
      const clubTerms = buildClubSearchTerms({
        clubNameBn,
        clubNameEn,
        district: clubProfile?.address || '',
        slug: '',
        clubCode: '',
      });
      if (matchesAllWords([clubTerms, clubProfile?.about || ''], q)) {
        hits.push({
          id: 'own-club',
          group: 'club',
          title: clubNameBn,
          subtitle: clubProfile?.address || clubNameEn,
          to: isManager ? '/club' : '/club/summary',
          icon: Building2,
          photoUrl: clubLogoUrl || null,
        });
      }

      return hits;
    };
  }, [
    members,
    memberPhotoMap,
    flatNavItems,
    feedSearchPosts,
    notices,
    events,
    matches,
    teams,
    players,
    inventoryItems,
    inventoryPhotoMap,
    clubNameBn,
    clubNameEn,
    clubProfile,
    clubLogoUrl,
    isManager,
  ]);

  const inlineSearchHits = useMemo(() => buildGlobalSearchHits(searchQuery), [buildGlobalSearchHits, searchQuery]);

  useEffect(() => {
    setSearchActiveIndex(0);
  }, [searchQuery]);

  const handleSelectGlobalHit = (hit: GlobalSearchHit) => {
    if (searchQuery.trim()) {
      setRecentSearches(saveRecentSearch(searchQuery));
    }
    navigate(hit.to);
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <div
      className={
        isChatRoute
          ? 'relative z-10 flex h-[100dvh] flex-col overflow-hidden'
          : 'relative z-10 min-h-dvh'
      }
    >
      {/* Desktop & Tablet Left Sidebar (264px on lg) */}
      <aside className="header-opaque fixed inset-y-0 left-0 z-30 hidden w-60 flex-col rounded-none border-y-0 border-l-0 p-3 md:flex lg:w-[264px] lg:p-3.5 print:hidden">
        <Link
          to="/home"
          className="flex shrink-0 items-center gap-2.5 border-b border-[#10231C]/8 pb-2.5"
        >
          <BrandMark logoUrl={clubLogoUrl} monogram={deriveClubMonogram(clubNameEn, clubNameBn)} size="sm" className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-1 text-[13.5px] font-bold leading-snug text-[#065F46]">
              {clubNameBn}
            </p>
            <p className="line-clamp-1 text-[10.5px] font-medium leading-tight text-[#47635A]">
              {clubNameEn}
            </p>
          </div>
        </Link>

        <div className="mt-2 shrink-0 empty:hidden">
          {memberships.length > 0 && <ClubSwitcher compact />}
        </div>

        {/* Bounded nav scroll area — non-duplicated pinned favourites + compact collapsible groups + dynamic bottom fade */}
        <div className="relative mt-2 flex min-h-0 flex-1 flex-col overflow-hidden">
          <nav
            ref={sidebarNavRef}
            className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pb-4 pr-1"
            aria-label={t('প্রধান মেনু', 'Main menu')}
          >
            {/* Compact Expand / Collapse all bar */}
            <div className="flex items-center justify-between px-2 pb-0.5 text-[10px] font-semibold text-[#47635A]">
              <span className="truncate">{t('নেভিগেশন গ্রুপ', 'Menu groups')}</span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllGroupsCollapsed(false)}
                  className="rounded px-1 py-0.5 hover:bg-[#ECFDF5] hover:text-[#065F46]"
                >
                  {t('খুলুন', 'Expand')}
                </button>
                <span aria-hidden="true" className="opacity-35">·</span>
                <button
                  type="button"
                  onClick={() => setAllGroupsCollapsed(true)}
                  className="rounded px-1 py-0.5 hover:bg-[#ECFDF5] hover:text-[#065F46]"
                >
                  {t('গোটান', 'Collapse')}
                </button>
              </div>
            </div>

            {pinnedItems.length > 0 && (
              <div className="pb-1">
                <p className="mb-1 flex items-center gap-1.5 px-2.5 text-[10.5px] font-bold tracking-wide text-[#47635A]">
                  <Star className="h-3 w-3 fill-[#059669] text-[#059669]" aria-hidden="true" />
                  <span>{t('প্রিয় মেনু', 'Favorites')}</span>
                </p>
                <div className="space-y-0.5">
                  {pinnedItems.map((item) => {
                    const Icon = item.icon;
                    const active = isNavActive(location.pathname, item);
                    const badgeCount = item.badge ?? 0;
                    return (
                      <div key={`pin-${item.to}`} className="group flex items-center gap-0.5">
                        <NavLink
                          to={item.to}
                          aria-current={active ? 'page' : undefined}
                          onMouseEnter={() => prefetchRoute(item.to)}
                          onFocus={() => prefetchRoute(item.to)}
                          onTouchStart={() => prefetchRoute(item.to)}
                          className={`tap-scale flex min-h-[33px] flex-1 min-w-0 items-center justify-between gap-2 rounded-xl px-2.5 text-[13px] font-semibold transition-colors ${
                            active
                              ? 'bg-[#059669] text-white'
                              : 'text-[#47635A] hover:bg-[#F3F6F5] hover:text-[#10231C]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {badgeCount > 0 && (
                            <span
                              className={`min-w-[18px] rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums leading-none ${getBadgeToneClasses(
                                item.badgeTone,
                                active,
                              )}`}
                            >
                              {badgeCount > 99 ? t('৯৯+', '99+') : formatCount(badgeCount, language)}
                            </span>
                          )}
                        </NavLink>
                        <button
                          type="button"
                          onClick={() => togglePin(item.to)}
                          title={t('প্রিয় থেকে সরান', 'Remove from favorites')}
                          aria-label={`${item.label} ${t('প্রিয় থেকে সরান', 'remove from favorites')}`}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#059669] opacity-65 transition-opacity hover:bg-[#ECFDF5] group-hover:opacity-100 focus:opacity-100"
                        >
                          <Star className="h-3 w-3 fill-[#059669]" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {sidebarGroups.map((group) => {
              const groupItems = group.items.filter((it) => !pinnedSet.has(it.to));
              if (groupItems.length === 0) return null;
              const isCollapsed = Boolean(collapsedGroups[group.id]);
              const groupBadgeSum = groupItems.reduce((s, it) => s + (it.badge ?? 0), 0);
              return (
                <div key={group.id} className="border-t border-[#10231C]/6 pt-1.5 first:border-t-0 first:pt-0">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={!isCollapsed}
                    className="mb-0.5 flex w-full items-center justify-between rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#47635A] hover:bg-[#F3F6F5]"
                  >
                    <span className="truncate">{group.label}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {isCollapsed && (
                        <span className="text-[10px] font-semibold tabular-nums text-[#47635A]/65">
                          {formatCount(groupItems.length, language)}
                        </span>
                      )}
                      {isCollapsed && groupBadgeSum > 0 && (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-800 tabular-nums">
                          {formatCount(groupBadgeSum, language)}
                        </span>
                      )}
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          isCollapsed ? '-rotate-90' : ''
                        }`}
                      />
                    </span>
                  </button>
                  {!isCollapsed && (
                    <div className="space-y-0.5">
                      {groupItems.map((item) => {
                        const Icon = item.icon;
                        const active = isNavActive(location.pathname, item);
                        const badgeCount = item.badge ?? 0;
                        return (
                          <div key={item.to} className="group flex items-center gap-0.5">
                            <NavLink
                              to={item.to}
                              aria-current={active ? 'page' : undefined}
                              onMouseEnter={() => prefetchRoute(item.to)}
                              onFocus={() => prefetchRoute(item.to)}
                              onTouchStart={() => prefetchRoute(item.to)}
                              className={`tap-scale flex min-h-[33px] flex-1 min-w-0 items-center justify-between gap-2 rounded-xl px-2.5 text-[13px] font-semibold transition-colors ${
                                active
                                  ? 'bg-[#059669] text-white'
                                  : 'text-[#47635A] hover:bg-[#F3F6F5] hover:text-[#10231C]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <Icon className="h-4 w-4 shrink-0" />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {badgeCount > 0 && (
                                <span
                                  className={`min-w-[18px] rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums leading-none ${getBadgeToneClasses(
                                    item.badgeTone,
                                    active,
                                  )}`}
                                >
                                  {badgeCount > 99 ? t('৯৯+', '99+') : formatCount(badgeCount, language)}
                                </span>
                              )}
                            </NavLink>
                            <button
                              type="button"
                              onClick={() => togglePin(item.to)}
                              title={t('প্রিয়তে রাখুন', 'Add to favorites')}
                              aria-label={`${item.label} ${t('প্রিয়তে রাখুন', 'add to favorites')}`}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#47635A]/45 opacity-60 transition-opacity hover:bg-[#ECFDF5] hover:text-[#059669] md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
                            >
                              <Star className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {sidebarHasMore && (
            <div className="relative z-10 mt-1 shrink-0 border-t border-[#10231C]/6 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  sidebarNavRef.current?.scrollBy({ top: 180, behavior: 'smooth' });
                }}
                className="flex w-full items-center justify-center gap-1 rounded-xl border border-[#059669]/20 bg-[#ECFDF5] py-1.5 text-[10.5px] font-bold text-[#065F46] transition-colors hover:bg-emerald-100 dark:border-emerald-300/20 dark:bg-emerald-950/70 dark:text-emerald-200"
              >
                <span>{t('নিচে আরও মেনু', 'More menu below')}</span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-auto shrink-0 space-y-1.5 border-t border-[#10231C]/8 pt-2">
          <Link to="/profile" className="flex min-w-0 items-center gap-2 rounded-xl p-1 transition-colors hover:bg-[#F3F6F5]">
            {userAvatarUrl ? (
              <img
                src={userAvatarUrl}
                alt={profile?.name || 'সদস্য'}
                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#059669]/20"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#065F46] ring-1 ring-[#059669]/20">
                {userInitials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold leading-tight text-[#10231C]">
                {profile?.name || 'সদস্য'}
              </p>
              <p className="truncate text-[10.5px] text-[#47635A]">{roleMeta.label}</p>
            </div>
          </Link>
          {!isDemo && <PWAInstallButton compact className="w-full" />}
          <button
            type="button"
            onClick={() => {
              if (isDemo) {
                exitDemo('/');
                return;
              }
              markCleanLogout();
              navigate('/login', { replace: true });
              void logout();
            }}
            aria-label={isDemo ? 'বের হন' : 'লগআউট'}
            className="tap-scale flex min-h-[36px] w-full items-center justify-center gap-2 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#47635A] transition-colors hover:bg-[#F3F6F5] hover:text-[#10231C]"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>{isDemo ? t('বের হন', 'Exit demo') : t('লগআউট', 'Log out')}</span>
          </button>
        </div>
      </aside>

      {/* Slim Demo Bar (mobile & tablet above header; desktop inside right column above desktop header) */}
      {isDemo && (
        <div
          className={`${isChatRoute ? 'shrink-0' : 'sticky top-0'} z-40 md:pl-60 lg:pl-[264px] print:hidden`}
        >
          <DemoTopBar />
        </div>
      )}

      {/* Mobile & Tablet Compact Opaque Header (<1024px) */}
      <header
        className={`header-opaque rounded-none border-x-0 border-t-0 lg:hidden print:hidden md:pl-60 ${
          isChatRoute
            ? 'z-30 shrink-0'
            : `sticky z-30 ${isDemo ? 'top-10' : 'top-0'}`
        }`}
      >
        <div className="flex h-13 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark logoUrl={clubLogoUrl} monogram={deriveClubMonogram(clubNameEn, clubNameBn)} size="sm" className="!h-8 !w-8 md:hidden" />
            <span className="truncate text-[15px] font-bold text-[#10231C]">
              {pageTitle}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((v) => !v);
                if (mobileSearchOpen) setSearchQuery('');
              }}
              aria-label="খুঁজুন"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                mobileSearchOpen
                  ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#10231C]/10 bg-white text-[#47635A]'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <Link
              to="/notifications"
              aria-label="বিজ্ঞপ্তি"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#10231C]/10 bg-white text-[#47635A]"
            >
              <Bell className="h-4 w-4" />
              {totalNotificationCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                  {totalNotificationCount > 99 ? '৯৯+' : toBanglaDigits(totalNotificationCount)}
                </span>
              )}
            </Link>
            <span className="hidden shrink-0 whitespace-nowrap pl-1 text-xs font-medium text-[#47635A] sm:inline">
              {roleMeta.label}
            </span>
          </div>
        </div>
        {mobileSearchOpen && (
          <div className="fixed inset-0 z-[85] flex flex-col bg-white dark:bg-[#0D221B]">
            <div className="flex shrink-0 items-center gap-2.5 border-b border-[#10231C]/10 px-4 py-3">
              <Search className="h-4.5 w-4.5 shrink-0 text-[#059669]" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setMobileSearchOpen(false);
                    setSearchQuery('');
                  } else if (e.key === 'Enter' && inlineSearchHits[0]) {
                    e.preventDefault();
                    handleSelectGlobalHit(inlineSearchHits[0]);
                  }
                }}
                placeholder="সদস্য, পেজ, পোস্ট, নোটিশ, জিনিসপত্র…"
                className="h-10 min-w-0 flex-1 bg-transparent text-base font-medium text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="খোঁজ মুছুন"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#47635A] hover:bg-[#F3F6F5]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false);
                  setSearchQuery('');
                }}
                className="shrink-0 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-3 py-1.5 text-xs font-bold text-[#10231C]"
              >
                বন্ধ
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain pb-8">
              <GlobalSearchResults
                query={searchQuery}
                hits={inlineSearchHits}
                activeIndex={searchActiveIndex}
                onSelectHit={handleSelectGlobalHit}
                onClearQuery={() => setSearchQuery('')}
                recentSearches={recentSearches}
                onPickRecent={(term) => setSearchQuery(term)}
                onClearRecent={() => {
                  clearRecentSearches();
                  setRecentSearches([]);
                }}
                popularPages={popularPages}
                onPickPopular={(page) => {
                  navigate(page.to);
                  setMobileSearchOpen(false);
                  setSearchQuery('');
                }}
                mobile
              />
            </div>
          </div>
        )}
      </header>

      {/* Right Column (Desktop Top Bar + Main Content) */}
      <div
        className={
          isChatRoute
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden md:pl-60 lg:pl-[264px]'
            : 'md:pl-60 lg:pl-[264px]'
        }
      >
        {/* Sticky Fully-Opaque Desktop Top Bar (≥1024px) */}
        <header
          className={`header-opaque hidden rounded-none border-x-0 border-t-0 px-6 lg:block xl:px-8 print:hidden ${
            isChatRoute
              ? 'z-20 shrink-0'
              : `sticky z-20 ${isDemo ? 'top-10' : 'top-0'}`
          }`}
        >
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4">
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="truncate text-lg font-bold leading-tight text-[#10231C]">
                {pageTitle}
              </h1>
              <span className="hidden text-xs font-medium text-[#47635A] tabular-nums xl:inline">
                {todayLabel}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {/* Global Search / Ctrl+K Command Palette trigger */}
              <div ref={searchRef} className="relative w-72 xl:w-96">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => {
                    setRecentSearches(loadRecentSearches());
                    setSearchOpen(true);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setSearchOpen(false);
                      setSearchQuery('');
                    } else if (e.key === 'ArrowDown' && inlineSearchHits.length > 0) {
                      e.preventDefault();
                      setSearchActiveIndex((prev) => (prev + 1) % inlineSearchHits.length);
                    } else if (e.key === 'ArrowUp' && inlineSearchHits.length > 0) {
                      e.preventDefault();
                      setSearchActiveIndex((prev) => (prev - 1 + inlineSearchHits.length) % inlineSearchHits.length);
                    } else if (e.key === 'Enter' && inlineSearchHits[searchActiveIndex]) {
                      e.preventDefault();
                      handleSelectGlobalHit(inlineSearchHits[searchActiveIndex]);
                    }
                  }}
                  placeholder="খুঁজুন (Ctrl+K)..."
                  className="h-10 w-full rounded-xl border border-[#10231C]/10 bg-white/85 pl-9 pr-14 text-sm text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#059669] focus:bg-white focus:outline-none"
                />
                {!searchQuery && (
                  <button
                    type="button"
                    onClick={() => setPaletteOpen(true)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-[#10231C]/12 bg-[#F4F7F6] px-1.5 py-0.5 text-[10px] font-bold text-[#47635A] hover:border-[#059669]/40 hover:text-[#065F46]"
                    title="Ctrl+K"
                  >
                    Ctrl K
                  </button>
                )}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="খোঁজ মুছুন"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#47635A] hover:text-[#10231C]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {searchOpen && (
                  <div className="absolute right-0 top-12 z-40 max-h-[70vh] w-[400px] overflow-y-auto overscroll-contain rounded-2xl border border-[#10231C]/12 bg-white shadow-2xl">
                    <GlobalSearchResults
                      query={searchQuery}
                      hits={inlineSearchHits}
                      activeIndex={searchActiveIndex}
                      onHoverIndex={setSearchActiveIndex}
                      onSelectHit={handleSelectGlobalHit}
                      onClearQuery={() => setSearchQuery('')}
                      recentSearches={recentSearches}
                      onPickRecent={(term) => setSearchQuery(term)}
                      onClearRecent={() => {
                        clearRecentSearches();
                        setRecentSearches([]);
                      }}
                      popularPages={popularPages}
                      onPickPopular={(page) => {
                        navigate(page.to);
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Quick-Add Dropdown (filtered strictly by role permissions) */}
              {(() => {
                const allowedQuickActions = [
                  { label: t('নতুন সদস্য', 'Add Member'), to: '/members?add=1', icon: Users },
                  { label: t('নতুন লেনদেন', 'New Entry'), to: '/finance/entries', icon: Wallet },
                  { label: t('নতুন কাজ', 'New Task'), to: '/tasks', icon: CheckSquare },
                  { label: t('নতুন নোটিশ', 'New Notice'), to: '/notices?add=1', icon: Megaphone },
                  { label: t('নতুন অনুষ্ঠান', 'New Event'), to: '/events?add=1', icon: CalendarHeart },
                  { label: t('নতুন ম্যাচ', 'New Match'), to: '/sports?add=1', icon: Trophy },
                  { label: t('আমার কার্ড', 'My Card'), to: '/card', icon: CreditCard },
                ].filter((a) =>
                  a.to === '/card'
                    ? role === ClubRole.MEMBER
                    : isCommittee && canAccessRoute(role, a.to, { myMemberId }),
                );
                if (allowedQuickActions.length === 0) return null;
                return (
                  <div ref={quickAddRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setQuickAddOpen((v) => !v)}
                      className="tap-scale flex h-10 items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#047857]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{t('নতুন', 'New')}</span>
                    </button>
                    {quickAddOpen && (
                      <div className="absolute right-0 top-12 z-40 w-52 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white/98 p-1.5 shadow-xl">
                        {allowedQuickActions.map((action) => (
                          <Link
                            key={action.to}
                            to={action.to}
                            onMouseEnter={() => prefetchRoute(action.to)}
                            onClick={() => setQuickAddOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#10231C] hover:bg-[#ECFDF5]"
                          >
                            <action.icon className="h-4 w-4 text-[#059669]" />
                            <span>{action.label}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Notifications Dropdown */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="বিজ্ঞপ্তি"
                  className="tap-scale relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#10231C]/10 bg-white/80 text-[#47635A] hover:bg-white hover:text-[#10231C]"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {totalNotificationCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                      {totalNotificationCount > 99 ? '৯৯+' : toBanglaDigits(totalNotificationCount)}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 top-12 z-40 w-80 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white/98 p-2 shadow-xl">
                    <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 px-3 pb-2 pt-1">
                      <p className="text-xs font-bold text-[#47635A]">বিজ্ঞপ্তি</p>
                      {unreadNoticeCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const unread = notices.filter((n) => !readNoticeIds.has(n.id));
                            void Promise.all(unread.map((n) => markNoticeRead(n)));
                          }}
                          className="min-h-[32px] rounded-lg px-2 text-[11px] font-bold text-[#059669] hover:bg-emerald-50"
                        >
                          সব পঠিত করুন
                        </button>
                      )}
                    </div>
                    {totalNotificationCount === 0 &&
                    !(isPresident && pendingCount > 0) &&
                    !(isManager && pendingApplicationsCount > 0) ? (
                      <p className="px-3 py-5 text-center text-sm text-[#47635A]">
                        নতুন কোনো অপঠিত বিজ্ঞপ্তি নেই
                      </p>
                    ) : (
                      <div className="mt-1 space-y-1">
                        {unreadClubNotifCount > 0 && (
                          <Link
                            to="/notifications"
                            className="flex min-h-[48px] items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-[#ECFDF5]"
                          >
                            <span className="font-semibold text-[#10231C]">
                              অপঠিত বিজ্ঞপ্তি
                            </span>
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold tabular-nums text-amber-800">
                              {toBanglaDigits(unreadClubNotifCount)}
                            </span>
                          </Link>
                        )}
                        {unreadNoticeCount > 0 && (
                          <Link
                            to="/notices"
                            className="flex min-h-[48px] items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-[#ECFDF5]"
                          >
                            <span className="font-semibold text-[#10231C]">
                              অপঠিত নোটিশ
                            </span>
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold tabular-nums text-emerald-800">
                              {toBanglaDigits(unreadNoticeCount)}
                            </span>
                          </Link>
                        )}
                        {isPresident && pendingCount > 0 && (
                          <Link
                            to="/approvals"
                            className="flex min-h-[48px] items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-emerald-50"
                          >
                            <span className="font-semibold text-[#10231C]">
                              অপেক্ষমাণ প্রবেশ অনুরোধ
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-700">
                              {toBanglaDigits(pendingCount)}
                            </span>
                          </Link>
                        )}
                        {isManager && pendingApplicationsCount > 0 && (
                          <Link
                            to="/applications"
                            className="flex min-h-[48px] items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-emerald-50"
                          >
                            <span className="font-semibold text-[#10231C]">
                              নতুন সদস্য আবেদন
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-700">
                              {toBanglaDigits(pendingApplicationsCount)}
                            </span>
                          </Link>
                        )}
                      </div>
                    )}
                    <div className="mt-1 space-y-0.5 border-t border-[#10231C]/8 pt-1">
                      <Link
                        to="/notifications"
                        className="flex min-h-[44px] items-center justify-between rounded-xl px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
                      >
                        <span>সব বিজ্ঞপ্তি ও রক্তের ডাক</span>
                        <Bell className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        to="/settings"
                        className="flex min-h-[44px] items-center justify-between rounded-xl px-3 text-xs font-semibold text-[#47635A] hover:bg-emerald-50 hover:text-[#065F46]"
                      >
                        <span>বিজ্ঞপ্তি ও ডার্ক মোড সেটিংস</span>
                        <Settings className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Link Avatar (photo or initials, never crown icon) */}
              <Link
                to="/profile"
                title={profile?.name || 'প্রোফাইল'}
                className="tap-scale flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#059669]/20 bg-[#ECFDF5] text-xs font-bold text-[#065F46] shadow-sm"
              >
                {userAvatarUrl ? (
                  <img
                    src={userAvatarUrl}
                    alt={profile?.name || 'প্রোফাইল'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  userInitials
                )}
              </Link>
            </div>
          </div>
        </header>

        {/* Main Content Area — Full 1280px desktop canvas, chat fills exact remaining viewport */}
        <main
          className={
            isChatRoute
              ? 'mx-auto flex min-h-0 w-full flex-1 flex-col overflow-hidden px-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-0 md:px-5 md:py-4 lg:px-6 lg:pb-4 lg:pt-3 xl:px-8'
              : 'mx-auto w-full px-4 pb-28 pt-4 md:px-5 md:pb-10 md:pt-5 lg:px-6 lg:pb-10 lg:pt-5 xl:px-8'
          }
        >
          <div
            className={
              isChatRoute
                ? 'mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col lg:max-w-[1440px]'
                : 'mx-auto w-full max-w-4xl lg:max-w-[1440px]'
            }
          >
            {visibleBroadcasts.length > 0 && (
              <div className="mb-4 shrink-0 space-y-2">
                {visibleBroadcasts.slice(0, 2).map((bc) => (
                  <div
                    key={bc.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-[#059669]/20 bg-[#ECFDF5] px-4 py-3 text-sm text-[#10231C]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#065F46]">{bc.title}</p>
                      <p className="mt-0.5 text-xs text-[#47635A]">{bc.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void dismissBroadcast(bc.id)}
                      aria-label="বার্তা বন্ধ করুন"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#065F46] hover:bg-emerald-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {children}
            {!isChatRoute && <XadikFooter className="mt-8 pb-2" />}
          </div>
        </main>
      </div>

      {/* Mobile Floating Glass Bottom Navigation: হোম / ক্যালেন্ডার / ＋ / চ্যাট / আরও */}
      <nav
        aria-label="নিচের নেভিগেশন"
        className="glass-nav fixed inset-x-3 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-full px-1.5 py-1 md:hidden print:hidden"
      >
        <div className="grid grid-cols-5 items-center gap-0.5">
          {mobileNavLeft.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(location.pathname, item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                onMouseEnter={() => prefetchRoute(item.to)}
                onFocus={() => prefetchRoute(item.to)}
                onTouchStart={() => prefetchRoute(item.to)}
                className={`tap-scale relative flex min-h-[48px] min-w-0 flex-col items-center justify-center rounded-full px-0.5 py-1 text-center transition-colors ${
                  active
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
                <span className="mt-0.5 whitespace-nowrap text-[10.5px] font-semibold leading-tight">
                  {item.label}
                </span>
              </NavLink>
            );
          })}

          {/* Center Emerald Quick-Add FAB */}
          <button
            type="button"
            onClick={() => setMobileFabOpen(true)}
            aria-label="নতুন যোগ করুন"
            className="tap-scale mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#059669] text-white shadow-lg shadow-emerald-900/25 ring-2 ring-white hover:bg-[#065F46]"
          >
            <Plus className="h-6 w-6" />
          </button>

          {mobileNavRight.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(location.pathname, item);
            const isChatNav = item.to === '/chat';
            const badgeCount = isChatNav
              ? totalUnreadBadge
              : item.to === '/more'
                ? moreBadgeCount
                : 0;
            const showBadge = badgeCount > 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                onMouseEnter={() => prefetchRoute(item.to)}
                onFocus={() => prefetchRoute(item.to)}
                onTouchStart={() => prefetchRoute(item.to)}
                className={`tap-scale relative flex min-h-[48px] min-w-0 flex-col items-center justify-center rounded-full px-0.5 py-1 text-center transition-colors ${
                  active
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="h-[19px] w-[19px]" />
                  {showBadge && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold leading-none text-white tabular-nums">
                      {badgeCount > 9 ? '৯+' : toBanglaDigits(badgeCount)}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 whitespace-nowrap text-[10.5px] font-semibold leading-tight">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Mobile Quick-Add Bottom Sheet */}
      {mobileFabOpen && (
        <div
          className="backdrop-enter fixed inset-0 z-[80] flex items-end justify-center bg-[#071410]/45 backdrop-blur-[2px] md:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileFabOpen(false);
          }}
        >
          <div className="sheet-enter w-full max-w-md rounded-t-[26px] bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-[#0D221B]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#10231C]">নতুন তৈরি করুন</h2>
              <button
                type="button"
                onClick={() => setMobileFabOpen(false)}
                aria-label="বন্ধ করুন"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F7F6] text-[#47635A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(isCommittee
                ? [
                    { label: 'নতুন সদস্য', to: '/members?add=1', icon: Users },
                    { label: 'নতুন লেনদেন', to: '/finance/entries', icon: Wallet },
                    { label: 'নতুন কাজ', to: '/tasks', icon: CheckSquare },
                    { label: 'নতুন নোটিশ', to: '/notices?add=1', icon: Megaphone },
                    { label: 'নতুন অনুষ্ঠান', to: '/events?add=1', icon: CalendarHeart },
                    { label: 'নতুন ম্যাচ', to: '/sports?add=1', icon: Trophy },
                  ].filter((a) => canAccessRoute(role, a.to, { myMemberId }))
                : [
                    { label: 'আমার কার্ড', to: '/card', icon: CreditCard },
                    { label: 'আমার চাঁদা', to: '/finance', icon: Wallet },
                    { label: 'আমার কাজ', to: '/tasks', icon: CheckSquare },
                    { label: 'স্বেচ্ছাসেবী', to: '/volunteers', icon: HandHelping },
                    { label: 'নোটিশ', to: '/notices', icon: Megaphone },
                    { label: 'রক্তদান', to: '/social', icon: HeartHandshake },
                  ]
              ).map((action) => (
                <Link
                  key={action.to}
                  to={action.to}
                  onMouseEnter={() => prefetchRoute(action.to)}
                  onTouchStart={() => prefetchRoute(action.to)}
                  onClick={() => setMobileFabOpen(false)}
                  className="tap-scale flex min-h-[52px] items-center gap-2.5 rounded-2xl border border-[#10231C]/8 bg-[#F4F7F6] px-3.5 text-sm font-semibold text-[#10231C] hover:border-[#059669]/30 hover:bg-[#ECFDF5]"
                >
                  <action.icon className="h-4 w-4 shrink-0 text-[#059669]" />
                  <span className="truncate">{action.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        buildHits={buildGlobalSearchHits}
        popularPages={popularPages}
      />
    </div>
  );
}
