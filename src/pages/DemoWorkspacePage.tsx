import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Facebook,
  HeartHandshake,
  Home,
  Lock,
  Megaphone,
  MessageCircle,
  Newspaper,
  Package,
  Phone,
  Plus,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  DEMO_READ_ONLY_MESSAGE,
  DEMO_ROLES,
  createDemoDataset,
  type DemoMember,
} from '../data/demoData';
import { formatCountBn, formatMoneyBn, toBanglaDigits } from '../lib/format';
import {
  canAccessRoute,
  isCommitteeRole,
  isFinanceManagerRole,
  isManagerRole,
  isPresidentOnly,
  isSocialEditorRole,
  isSportsEditorRole,
} from '../lib/rolePermissions';
import { ROLE_META } from '../lib/roles';
import { ClubRole } from '../types/club';

type DemoTabId =
  | 'home'
  | 'feed'
  | 'members'
  | 'finance'
  | 'notices'
  | 'events'
  | 'chat'
  | 'sports'
  | 'social'
  | 'applications'
  | 'approvals'
  | 'permissions'
  | 'card';

interface DemoNavItem {
  id: DemoTabId;
  path: string;
  label: string;
  icon: typeof Home;
  mobilePrimary?: boolean;
}

const DEMO_NAV_ITEMS: DemoNavItem[] = [
  { id: 'home', path: '/home', label: 'হোম', icon: Home, mobilePrimary: true },
  { id: 'feed', path: '/feed', label: 'ফিড', icon: Newspaper, mobilePrimary: true },
  { id: 'members', path: '/members', label: 'সদস্য', icon: Users, mobilePrimary: true },
  { id: 'finance', path: '/finance', label: 'হিসাব', icon: Wallet, mobilePrimary: true },
  { id: 'notices', path: '/notices', label: 'নোটিশ', icon: Megaphone },
  { id: 'events', path: '/events', label: 'ইভেন্ট', icon: CalendarDays },
  { id: 'chat', path: '/chat', label: 'চ্যাট', icon: MessageCircle, mobilePrimary: true },
  { id: 'sports', path: '/sports', label: 'খেলা ও স্টোর', icon: Trophy },
  { id: 'social', path: '/social', label: 'সমাজকল্যাণ', icon: HeartHandshake },
  { id: 'applications', path: '/applications', label: 'আবেদন', icon: ClipboardList },
  { id: 'approvals', path: '/approvals', label: 'অনুমোদন', icon: UserCheck },
  { id: 'permissions', path: '/permissions', label: 'অ্যাক্সেস কন্ট্রোল', icon: ShieldCheck },
  { id: 'card', path: '/card', label: 'আমার কার্ড', icon: QrCode },
];

function getInitials(name: string): string {
  const clean = name.replace(/\(ডেমো\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ডে';
  if (parts.length === 1) return parts[0].slice(0, 1);
  return parts[0].slice(0, 1) + parts[1].slice(0, 1);
}

function formatTaka(amount: number): string {
  return formatMoneyBn(amount);
}

export function DemoWorkspacePage() {
  const { platformSettings } = usePlatform();
  const demoEnabled = platformSettings.demoEnabled !== false;
  const resetKey = platformSettings.demoResetAt || '';

  const [activeRole, setActiveRole] = useState<ClubRole>(ClubRole.PRESIDENT);
  const [activeTab, setActiveTab] = useState<DemoTabId>('home');
  const [memberSearch, setMemberSearch] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [feedSearch, setFeedSearch] = useState('');
  const [chatRoom, setChatRoom] = useState<'general' | 'committee'>('general');
  const [chatDraft, setChatDraft] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [readOnlyToastOpen, setReadOnlyToastOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [noticeSubTab, setNoticeSubTab] = useState<'notices' | 'meetings'>('notices');
  const [sportsSubTab, setSportsSubTab] = useState<'matches' | 'teams' | 'inventory'>('matches');

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const data = useMemo(
    () => createDemoDataset(platformSettings.demoClubName || 'ডেমো ক্লাব'),
    [platformSettings.demoClubName, resetKey],
  );

  // Reset local interactive filters whenever Super Admin triggers a demo reset
  useEffect(() => {
    setActiveTab('home');
    setMemberSearch('');
    setOnlineOnly(false);
    setFeedSearch('');
    setChatRoom('general');
    setChatDraft('');
    setMobileMenuOpen(false);
    setNoticeSubTab('notices');
    setSportsSubTab('matches');
  }, [resetKey]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const visibleNavItems = useMemo(
    () => DEMO_NAV_ITEMS.filter((item) => canAccessRoute(activeRole, item.path)),
    [activeRole],
  );

  const mobileBottomItems = useMemo(
    () => visibleNavItems.filter((item) => item.mobilePrimary).slice(0, 5),
    [visibleNavItems],
  );

  const scrollTopInstant = () => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const triggerReadOnly = () => {
    setReadOnlyToastOpen(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setReadOnlyToastOpen(false);
    }, 4500);
  };

  const selectRole = (role: ClubRole) => {
    setActiveRole(role);
    setMobileMenuOpen(false);
    if (!isCommitteeRole(role) && chatRoom === 'committee') {
      setChatRoom('general');
    }
    const currentItem = DEMO_NAV_ITEMS.find((item) => item.id === activeTab);
    if (currentItem && !canAccessRoute(role, currentItem.path)) {
      setActiveTab('home');
    }
    scrollTopInstant();
  };

  const selectTab = (tab: DemoTabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    scrollTopInstant();
  };

  const copyDemoCode = () => {
    try {
      void navigator.clipboard?.writeText(data.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      triggerReadOnly();
    }
  };

  const isCommittee = isCommitteeRole(activeRole);
  const isPresident = isPresidentOnly(activeRole);
  const isManager = isManagerRole(activeRole);
  const isFinanceMgr = isFinanceManagerRole(activeRole);
  const isSportsEditor = isSportsEditorRole(activeRole);
  const isSocialEditor = isSocialEditorRole(activeRole);

  const currentRoleMeta = ROLE_META[activeRole];
  const currentTabItem = visibleNavItems.find((i) => i.id === activeTab) || visibleNavItems[0];

  const totalBalance = data.funds.reduce((sum, f) => sum + f.balance, 0);
  const paidCount = data.members.filter((m) => m.duesPaid).length;
  const unpaidCount = data.members.length - paidCount;
  const maxChartValue = Math.max(
    1,
    ...data.monthlySeries.flatMap((s) => [s.income, s.expense]),
  );

  const currentUserMember: DemoMember = useMemo(() => {
    return (
      data.members.find((m) => m.role === activeRole) ||
      data.members[data.members.length - 1]
    );
  }, [data.members, activeRole]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const list = data.members.filter((m) => {
      if (onlineOnly && !m.online) return false;
      if (!q) return true;
      const hay = [
        m.name,
        m.memberNo,
        m.phone,
        m.bloodGroup,
        m.area,
        ROLE_META[m.role].label,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    if (onlineOnly) {
      return [...list].sort((a, b) => Number(b.online) - Number(a.online));
    }
    return list;
  }, [data.members, memberSearch, onlineOnly]);

  const filteredPosts = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    if (!q) return data.posts;
    return data.posts.filter((p) =>
      `${p.title} ${p.body} ${p.author} ${ROLE_META[p.authorRole].label}`
        .toLowerCase()
        .includes(q),
    );
  }, [data.posts, feedSearch]);

  const visibleChatMessages = useMemo(
    () =>
      data.chatMessages.filter((msg) => {
        if (msg.room === 'committee' && !isCommittee) return false;
        return msg.room === chatRoom;
      }),
    [data.chatMessages, chatRoom, isCommittee],
  );

  if (!demoEnabled) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F6] px-4 py-10 dark:bg-[#071410]">
        <div className="w-full max-w-md rounded-2xl border border-[#10231C]/10 bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-[#0D1E18]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-[#10231C] dark:text-white">
            ডেমো বর্তমানে বন্ধ আছে
          </h1>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46]"
            >
              হোমে ফিরুন
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-white"
            >
              লগইন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollContainerRef}
      className="min-h-dvh bg-[#F4F7F6] pb-20 text-[#10231C] lg:pb-8 dark:bg-[#071410] dark:text-[#ECFDF5]"
    >
      {/* Persistent Top Demo Bar + 6-Role Switcher */}
      <header className="sticky top-0 z-40 border-b border-[#10231C]/10 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#0B1A14]/95">
        <div className="mx-auto max-w-[1440px] px-3 py-2 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center rounded-md bg-[#065F46] px-2 py-0.5 text-[11px] font-bold text-white">
                ডেমো
              </span>
              <span className="truncate text-sm font-bold text-[#10231C] sm:text-base dark:text-white">
                {data.clubName}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/create-club"
                className="hidden min-h-[34px] items-center gap-1 rounded-lg bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46] sm:inline-flex"
              >
                <span>নিজের ক্লাব খুলুন</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/15 bg-white px-2.5 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>বের হন</span>
              </Link>
            </div>
          </div>

          {/* 6-Role Switcher */}
          <div
            role="tablist"
            aria-label="ডেমো পদবি নির্বাচন"
            className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {DEMO_ROLES.map(({ role, label }) => {
              const selected = activeRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => selectRole(role)}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#10231C]/12 bg-[#F4F7F6] text-[#47635A] hover:border-[#059669]/40 hover:text-[#065F46] dark:border-white/10 dark:bg-white/5 dark:text-emerald-100/80'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px] gap-6 px-3 pt-4 sm:px-5">
        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-[106px] rounded-2xl border border-[#10231C]/8 bg-white p-3 dark:border-white/10 dark:bg-[#0D1E18]">
            <div className="mb-3 flex items-center gap-2.5 border-b border-[#10231C]/8 px-2 pb-3 dark:border-white/10">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-sm font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                ডে
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">
                  {data.clubName}
                </p>
                <p className="truncate text-xs font-medium text-[#059669] dark:text-emerald-400">
                  {currentRoleMeta.label}
                </p>
              </div>
            </div>

            <nav aria-label="ডেমো মেনু" className="space-y-0.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => selectTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#ECFDF5] font-semibold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200'
                        : 'text-[#47635A] hover:bg-[#F4F7F6] hover:text-[#10231C] dark:text-emerald-100/75 dark:hover:bg-white/5 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-3 border-t border-[#10231C]/8 pt-3 dark:border-white/10">
              <Link
                to="/create-club"
                className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <span>নিজের ক্লাব খুলুন</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-4">
          {/* Active Page Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#10231C]/8 pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-[#10231C] sm:text-xl dark:text-white">
                {activeTab === 'home' ? currentRoleMeta.dashboardTitle : currentTabItem.label}
              </h1>
              <span className="rounded-md border border-[#059669]/25 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                {currentRoleMeta.label}
              </span>
            </div>

            {activeTab === 'home' && isManager && (
              <button
                type="button"
                onClick={copyDemoCode}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/12 dark:bg-[#0D1E18] dark:text-white"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>কোড: {data.code}</span>
              </button>
            )}
            {activeTab === 'members' && isManager && (
              <button
                type="button"
                onClick={triggerReadOnly}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>সদস্য যোগ</span>
              </button>
            )}
            {activeTab === 'finance' && isFinanceMgr && (
              <button
                type="button"
                onClick={triggerReadOnly}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন এন্ট্রি</span>
              </button>
            )}
            {activeTab === 'notices' && isManager && (
              <button
                type="button"
                onClick={triggerReadOnly}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন নোটিশ</span>
              </button>
            )}
            {activeTab === 'events' && isManager && (
              <button
                type="button"
                onClick={triggerReadOnly}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন ইভেন্ট</span>
              </button>
            )}
            {activeTab === 'feed' && (
              <button
                type="button"
                onClick={triggerReadOnly}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>পোস্ট লিখুন</span>
              </button>
            )}
            {activeTab === 'sports' && isSportsEditor && (
              <button
                type="button"
                onClick={triggerReadOnly}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>যোগ করুন</span>
              </button>
            )}
            {activeTab === 'social' && isSocialEditor && (
              <button
                type="button"
                onClick={triggerReadOnly}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন কার্যক্রম</span>
              </button>
            )}
          </div>

          {/* HOME TAB (Role-Specific Real Dashboards) */}
          {activeTab === 'home' && (
            <div className="space-y-4">
              {/* Role-Specific Metric Row */}
              {activeRole === ClubRole.PRESIDENT && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">মোট সদস্য</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.totalMembers)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">মোট তহবিল</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">{formatTaka(totalBalance)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">অপেক্ষমাণ অনুমোদন</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.applications.length)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">এখন অনলাইন</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-[#059669]">{formatCountBn(data.onlineCount)} জন</p>
                  </div>
                </div>
              )}

              {activeRole === ClubRole.GENERAL_SECRETARY && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">মোট সদস্য</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.totalMembers)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">চলমান নোটিশ</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.notices.length)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">সদস্য আবেদন</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.applications.filter((a) => a.type === 'member').length)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">সভা রেকর্ড</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.meetings.length)}</p>
                  </div>
                </div>
              )}

              {activeRole === ClubRole.CASHIER && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">মোট তহবিল</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">{formatTaka(totalBalance)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">চাঁদা পরিশোধিত</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-[#059669]">{formatCountBn(paidCount)} জন</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">চাঁদা বকেয়া</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600">{formatCountBn(unpaidCount)} জন</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">অপেক্ষমাণ ভাউচার</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.entries.filter((e) => e.status === 'pending').length)}</p>
                  </div>
                </div>
              )}

              {activeRole === ClubRole.SPORTS_SECRETARY && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">মোট দল</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.teams.length)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">ম্যাচ</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.matches.length)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">সরঞ্জাম আইটেম</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.inventory.length)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">মেরামত প্রয়োজন</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.inventory.reduce((s, i) => s + i.repair, 0))}</p>
                  </div>
                </div>
              )}

              {activeRole === ClubRole.SOCIAL_WELFARE_SECRETARY && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">চলমান কার্যক্রম</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.socialCases.filter((c) => c.status === 'ongoing').length)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">রক্তদাতা</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(data.members.filter((m) => m.bloodGroup !== 'জানা নেই').length)} জন</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">স্বেচ্ছাসেবক</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{formatCountBn(10)} জন</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">কল্যাণ তহবিল</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">{formatTaka(data.funds[2].balance)}</p>
                  </div>
                </div>
              )}

              {activeRole === ClubRole.MEMBER && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">আমার আইডি</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{currentUserMember.memberNo}</p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">ডিসেম্বর চাঁদা</p>
                    <p className={`mt-1 text-xl font-bold ${currentUserMember.duesPaid ? 'text-[#059669]' : 'text-rose-600'}`}>
                      {currentUserMember.duesPaid ? 'পরিশোধিত' : `বকেয়া ${formatTaka(data.monthlyChanda)}`}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">আসন্ন ইভেন্ট</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{formatCountBn(data.events.filter((e) => e.status === 'upcoming').length)} টি</p>
                  </div>
                </div>
              )}

              {/* Quick Actions Row */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold">সর্বশেষ নোটিশ</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('notices')}
                      className="text-xs font-semibold text-[#059669] hover:underline"
                    >
                      সব দেখুন
                    </button>
                  </div>
                  <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                    {data.notices.slice(0, 3).map((n) => (
                      <div key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                        <p className="text-sm font-semibold">{n.title}</p>
                        <p className="mt-0.5 text-xs text-[#47635A] dark:text-emerald-100/65">
                          {n.date} · পঠিত {toBanglaDigits(n.readCount)}/{toBanglaDigits(n.totalCount)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold">
                      {isPresident
                        ? 'অপেক্ষমাণ অনুমোদন'
                        : activeRole === ClubRole.CASHIER
                          ? 'তহবিলের অবস্থা'
                          : activeRole === ClubRole.SPORTS_SECRETARY
                            ? 'আসন্ন ও সাম্প্রতিক ম্যাচ'
                            : activeRole === ClubRole.SOCIAL_WELFARE_SECRETARY
                              ? 'সামাজিক কার্যক্রম'
                              : 'চলমান কাজ ও ইভেন্ট'}
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        selectTab(
                          isPresident
                            ? 'approvals'
                            : activeRole === ClubRole.CASHIER
                              ? 'finance'
                              : activeRole === ClubRole.SPORTS_SECRETARY
                                ? 'sports'
                                : activeRole === ClubRole.SOCIAL_WELFARE_SECRETARY
                                  ? 'social'
                                  : 'events',
                        )
                      }
                      className="text-xs font-semibold text-[#059669] hover:underline"
                    >
                      বিস্তারিত
                    </button>
                  </div>

                  {isPresident && (
                    <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                      {data.applications.map((ap) => (
                        <div key={ap.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{ap.name}</p>
                            <p className="text-xs text-[#47635A] dark:text-emerald-100/65">
                              {ap.type === 'expense' ? `${formatTaka(ap.amount || 0)} · ${ap.area}` : `${ap.bloodGroup} · ${ap.area}`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={triggerReadOnly}
                            className="shrink-0 rounded-lg bg-[#059669] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
                          >
                            অনুমোদন
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeRole === ClubRole.CASHIER && (
                    <div className="space-y-2.5">
                      {data.funds.map((f) => (
                        <div key={f.id} className="flex items-center justify-between rounded-xl border border-[#10231C]/8 px-3 py-2.5 dark:border-white/10">
                          <span className="text-sm font-medium">{f.name}</span>
                          <span className="text-sm font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                            {formatTaka(f.balance)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeRole === ClubRole.SPORTS_SECRETARY && (
                    <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                      {data.matches.map((ma) => (
                        <div key={ma.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{ma.opponent}</p>
                            <p className="text-xs text-[#47635A] dark:text-emerald-100/65">{ma.date} · {ma.venue}</p>
                          </div>
                          <span className="shrink-0 text-xs font-bold text-[#065F46] dark:text-emerald-300">{ma.score}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeRole === ClubRole.SOCIAL_WELFARE_SECRETARY && (
                    <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                      {data.socialCases.map((sc) => (
                        <div key={sc.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{sc.title}</p>
                            <p className="text-xs text-[#47635A] dark:text-emerald-100/65">{sc.beneficiary}</p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-[#059669]">
                            {sc.status === 'ongoing' ? 'চলমান' : 'সম্পন্ন'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(activeRole === ClubRole.GENERAL_SECRETARY || activeRole === ClubRole.MEMBER) && (
                    <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                      {data.events.map((ev) => (
                        <div key={ev.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{ev.title}</p>
                            <p className="text-xs text-[#47635A] dark:text-emerald-100/65">{ev.date} · {ev.location}</p>
                          </div>
                          <button
                            type="button"
                            onClick={triggerReadOnly}
                            className="shrink-0 rounded-lg border border-[#10231C]/15 px-2.5 py-1 text-xs font-semibold hover:bg-[#ECFDF5] dark:border-white/15"
                          >
                            {ev.status === 'upcoming' ? 'যাব' : 'সম্পন্ন'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Club Quick Links Preview */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#10231C]/8 bg-white p-3.5 dark:border-white/10 dark:bg-[#0D1E18]">
                <span className="text-xs font-semibold text-[#47635A] dark:text-emerald-100/70">কুইক লিংক:</span>
                {['Messenger গ্রুপ', 'WhatsApp গ্রুপ', 'Facebook পেজ'].map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={triggerReadOnly}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-[#F4F7F6] px-2.5 py-1.5 text-xs font-semibold text-[#10231C] hover:border-[#059669]/40 dark:border-white/10 dark:bg-white/5 dark:text-white"
                  >
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* FEED TAB */}
          {activeTab === 'feed' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  type="text"
                  value={feedSearch}
                  onChange={(e) => setFeedSearch(e.target.value)}
                  placeholder="পোস্ট, রিপোর্ট বা লেখক খুঁজুন"
                  className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-3 text-sm outline-none focus:border-[#059669] dark:border-white/12 dark:bg-[#0D1E18]"
                />
              </div>

              <div className="space-y-3">
                {filteredPosts.map((post) => (
                  <article key={post.id} className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{post.author}</p>
                        <p className="text-xs text-[#47635A] dark:text-emerald-100/65">
                          {ROLE_META[post.authorRole].label} · {post.time}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                        {post.kind === 'report' ? 'রিপোর্ট' : 'পোস্ট'}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold">{post.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/80">{post.body}</p>
                    <div className="mt-3 flex items-center gap-4 border-t border-[#10231C]/8 pt-2.5 text-xs font-semibold text-[#47635A] dark:border-white/10 dark:text-emerald-100/70">
                      <button type="button" onClick={triggerReadOnly} className="hover:text-[#059669]">
                        পছন্দ ({toBanglaDigits(post.likes)})
                      </button>
                      <button type="button" onClick={triggerReadOnly} className="hover:text-[#059669]">
                        মন্তব্য ({toBanglaDigits(post.comments)})
                      </button>
                    </div>
                  </article>
                ))}
                {filteredPosts.length === 0 && (
                  <p className="rounded-2xl border border-[#10231C]/8 bg-white p-6 text-center text-sm text-[#47635A] dark:border-white/10 dark:bg-[#0D1E18]">
                    কোনো পোস্ট পাওয়া যায়নি
                  </p>
                )}
              </div>
            </div>
          )}

          {/* MEMBERS TAB */}
          {activeTab === 'members' && (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="নাম, আইডি, ফোন বা রক্তের গ্রুপ"
                    className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-3 text-sm outline-none focus:border-[#059669] dark:border-white/12 dark:bg-[#0D1E18]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnlineOnly((v) => !v)}
                    className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold ${
                      onlineOnly
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : 'border-[#10231C]/12 bg-white text-[#47635A] dark:border-white/12 dark:bg-[#0D1E18] dark:text-emerald-100/80'
                    }`}
                  >
                    অনলাইন
                  </button>
                  <span className="whitespace-nowrap text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                    এখন অনলাইন: {formatCountBn(data.onlineCount)} জন
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {filteredMembers.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white p-3.5 dark:border-white/10 dark:bg-[#0D1E18]">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-sm font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200">
                        {getInitials(m.name)}
                        <span
                          aria-label={m.online ? 'অনলাইন' : 'অফলাইন'}
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[#0D1E18] ${
                            m.online ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{m.name}</p>
                        <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
                          {ROLE_META[m.role].label} · {m.memberNo} · {m.bloodGroup}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-[#47635A] dark:text-emerald-100/65">
                          {m.phone}
                        </p>
                        <p className={`mt-0.5 text-[11px] font-medium ${m.online ? 'text-[#059669]' : 'text-[#47635A] dark:text-emerald-100/60'}`}>
                          {m.lastActive}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={triggerReadOnly}
                        aria-label="কল"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5] dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </button>
                      {m.hasWhatsapp && (
                        <button
                          type="button"
                          onClick={triggerReadOnly}
                          aria-label="WhatsApp"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#25D366]/15 text-[#15803D] hover:bg-[#25D366]/25"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {m.hasFacebook && (
                        <button
                          type="button"
                          onClick={triggerReadOnly}
                          aria-label="Facebook"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1877F2]/12 text-[#1877F2] hover:bg-[#1877F2]/20"
                        >
                          <Facebook className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {filteredMembers.length === 0 && (
                  <p className="col-span-full rounded-2xl border border-[#10231C]/8 bg-white p-6 text-center text-sm text-[#47635A] dark:border-white/10 dark:bg-[#0D1E18]">
                    কোনো সদস্য পাওয়া যায়নি
                  </p>
                )}
              </div>
            </div>
          )}

          {/* FINANCE TAB */}
          {activeTab === 'finance' && (
            <div className="space-y-4">
              {!isCommittee ? (
                <div className="rounded-2xl border border-[#10231C]/8 bg-white p-5 dark:border-white/10 dark:bg-[#0D1E18]">
                  <h2 className="text-sm font-bold">আমার চাঁদার হিসাব</h2>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#10231C]/8 p-3 dark:border-white/10">
                      <p className="text-xs text-[#47635A] dark:text-emerald-100/70">মাসিক চাঁদা</p>
                      <p className="mt-1 text-lg font-bold tabular-nums">{formatTaka(data.monthlyChanda)}</p>
                    </div>
                    <div className="rounded-xl border border-[#10231C]/8 p-3 dark:border-white/10">
                      <p className="text-xs text-[#47635A] dark:text-emerald-100/70">ডিসেম্বর</p>
                      <p className={`mt-1 text-lg font-bold ${currentUserMember.duesPaid ? 'text-[#059669]' : 'text-rose-600'}`}>
                        {currentUserMember.duesPaid ? 'পরিশোধিত' : 'বকেয়া'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#10231C]/8 p-3 dark:border-white/10">
                      <p className="text-xs text-[#47635A] dark:text-emerald-100/70">নভেম্বর</p>
                      <p className="mt-1 text-lg font-bold text-[#059669]">পরিশোধিত</p>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {data.funds.map((f) => (
                      <div key={f.id} className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                        <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">{f.name}</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                          {formatTaka(f.balance)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Monthly Income vs Expense Bars */}
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-bold">মাসিক আয় ও ব্যয়</h2>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#059669]" /> আয়
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> ব্যয়
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-6 gap-2 pt-2">
                      {data.monthlySeries.map((s) => (
                        <div key={s.month} className="flex flex-col items-center gap-1.5">
                          <div className="flex h-28 items-end gap-1">
                            <div
                              className="w-3 rounded-t bg-[#059669]"
                              style={{ height: `${Math.max(8, (s.income / maxChartValue) * 100)}%` }}
                              title={`আয় ${formatTaka(s.income)}`}
                            />
                            <div
                              className="w-3 rounded-t bg-rose-500"
                              style={{ height: `${Math.max(8, (s.expense / maxChartValue) * 100)}%` }}
                              title={`ব্যয় ${formatTaka(s.expense)}`}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-[#47635A] dark:text-emerald-100/70">
                            {s.month}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Ledger Entries */}
                  <div className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <h2 className="mb-3 text-sm font-bold">সাম্প্রতিক লেনদেন</h2>
                    <div className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                      {data.entries.map((entry) => (
                        <div key={entry.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{entry.note}</p>
                            <p className="text-xs text-[#47635A] dark:text-emerald-100/65">
                              {entry.date} · {entry.fundName} · {entry.status === 'pending' ? 'অপেক্ষমাণ' : 'অনুমোদিত'}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-sm font-bold tabular-nums ${
                              entry.type === 'income' ? 'text-[#059669]' : 'text-rose-600'
                            }`}
                          >
                            {entry.type === 'income' ? '+' : '-'}{formatTaka(entry.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* NOTICES & MEETINGS TAB */}
          {activeTab === 'notices' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNoticeSubTab('notices')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    noticeSubTab === 'notices'
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#10231C]/12 bg-white text-[#47635A] dark:border-white/12 dark:bg-[#0D1E18]'
                  }`}
                >
                  নোটিশ ({toBanglaDigits(data.notices.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setNoticeSubTab('meetings')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    noticeSubTab === 'meetings'
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#10231C]/12 bg-white text-[#47635A] dark:border-white/12 dark:bg-[#0D1E18]'
                  }`}
                >
                  সভা ও সিদ্ধান্ত ({toBanglaDigits(data.meetings.length)})
                </button>
              </div>

              {noticeSubTab === 'notices' ? (
                <div className="space-y-3">
                  {data.notices.map((n) => (
                    <div key={n.id} className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold">{n.title}</h3>
                        {n.pinned && (
                          <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                            পিন্ড
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm text-[#47635A] dark:text-emerald-100/80">{n.body}</p>
                      <p className="mt-2 text-xs text-[#47635A] dark:text-emerald-100/65">
                        {n.date} · পঠিত {toBanglaDigits(n.readCount)}/{toBanglaDigits(n.totalCount)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {data.meetings.map((mt) => (
                    <div key={mt.id} className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                      <h3 className="text-sm font-bold">{mt.title}</h3>
                      <p className="mt-1 text-xs text-[#47635A] dark:text-emerald-100/65">
                        {mt.date} · {mt.time} · {mt.venue} · উপস্থিতি {toBanglaDigits(mt.present)}/{toBanglaDigits(mt.total)}
                      </p>
                      <p className="mt-2 text-sm text-[#10231C] dark:text-emerald-100/90">
                        সিদ্ধান্ত: {mt.decision}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* EVENTS TAB */}
          {activeTab === 'events' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {data.events.map((ev) => (
                <div key={ev.id} className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold">{ev.title}</h3>
                    <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                      {ev.status === 'upcoming' ? 'আসন্ন' : 'সম্পন্ন'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#47635A] dark:text-emerald-100/70">
                    {ev.date} · {ev.time} · {ev.location}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#47635A] dark:text-emerald-100/70">
                      অংশগ্রহণকারী: {toBanglaDigits(ev.rsvpCount)} জন
                    </span>
                    <button
                      type="button"
                      onClick={triggerReadOnly}
                      className="rounded-lg border border-[#059669]/30 bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#065F46] hover:bg-[#D1FAE5]"
                    >
                      {ev.status === 'upcoming' ? 'যাব' : 'বিবরণ'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* CHAT TAB */}
          {activeTab === 'chat' && (
            <div className="flex flex-col rounded-2xl border border-[#10231C]/8 bg-white dark:border-white/10 dark:bg-[#0D1E18]">
              <div className="flex items-center gap-2 border-b border-[#10231C]/8 p-3 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setChatRoom('general')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    chatRoom === 'general'
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#10231C]/12 text-[#47635A] dark:border-white/12'
                  }`}
                >
                  সাধারণ গ্রুপ
                </button>
                {isCommittee && (
                  <button
                    type="button"
                    onClick={() => setChatRoom('committee')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      chatRoom === 'committee'
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : 'border-[#10231C]/12 text-[#47635A] dark:border-white/12'
                    }`}
                  >
                    কমিটি রুম
                  </button>
                )}
              </div>

              <div className="space-y-3 p-4">
                {visibleChatMessages.map((msg) => (
                  <div key={msg.id} className="rounded-xl border border-[#10231C]/8 bg-[#F4F7F6] p-3 dark:border-white/10 dark:bg-white/5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            msg.online ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        <span className="text-xs font-bold">{msg.sender}</span>
                        <span className="text-[11px] text-[#47635A] dark:text-emerald-100/65">
                          {ROLE_META[msg.role].label}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#47635A] dark:text-emerald-100/65">{msg.time}</span>
                    </div>
                    <p className="mt-1.5 text-sm">{msg.text}</p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setChatDraft('');
                  triggerReadOnly();
                }}
                className="flex items-center gap-2 border-t border-[#10231C]/8 p-3 dark:border-white/10"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="বার্তা লিখুন"
                  className="min-h-[40px] flex-1 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-3 text-sm outline-none focus:border-[#059669] dark:border-white/12 dark:bg-white/5"
                />
                <button
                  type="submit"
                  aria-label="পাঠান"
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {/* SPORTS & INVENTORY TAB */}
          {activeTab === 'sports' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['matches', 'ম্যাচ'],
                    ['teams', 'দল'],
                    ['inventory', 'স্টোর ও সরঞ্জাম'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSportsSubTab(id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      sportsSubTab === id
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : 'border-[#10231C]/12 bg-white text-[#47635A] dark:border-white/12 dark:bg-[#0D1E18]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {sportsSubTab === 'matches' && (
                <div className="space-y-2.5">
                  {data.matches.map((ma) => (
                    <div key={ma.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                      <div>
                        <p className="text-sm font-bold">{ma.title}</p>
                        <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
                          বিপক্ষ: {ma.opponent} · {ma.date} · {ma.venue}
                        </p>
                      </div>
                      <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-bold text-[#065F46]">
                        {ma.score}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {sportsSubTab === 'teams' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {data.teams.map((t) => (
                    <div key={t.id} className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                      <h3 className="text-sm font-bold">{t.name}</h3>
                      <p className="mt-1 text-xs text-[#47635A] dark:text-emerald-100/70">
                        অধিনায়ক: {t.captain} · খেলোয়াড়: {toBanglaDigits(t.players)} জন
                      </p>
                      <p className="mt-2 text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                        ম্যাচ: {toBanglaDigits(t.played)} · জয়: {toBanglaDigits(t.won)}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {sportsSubTab === 'inventory' && (
                <div className="space-y-2.5">
                  {data.inventory.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                      <div className="flex items-center gap-2.5">
                        <Package className="h-4 w-4 text-[#059669]" />
                        <div>
                          <p className="text-sm font-bold">{item.name}</p>
                          <p className="text-xs text-[#47635A] dark:text-emerald-100/70">{item.category}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-xs font-semibold">
                        <span>মোট: {toBanglaDigits(item.total)}</span>
                        <span className="text-[#059669]">স্টকে: {toBanglaDigits(item.available)}</span>
                        <span>ইস্যু: {toBanglaDigits(item.issued)}</span>
                        {item.repair > 0 && (
                          <span className="text-amber-700">মেরামত: {toBanglaDigits(item.repair)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SOCIAL TAB */}
          {activeTab === 'social' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {data.socialCases.map((sc) => (
                <div key={sc.id} className="rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold">{sc.title}</h3>
                    <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                      {sc.status === 'ongoing' ? 'চলমান' : 'সম্পন্ন'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#47635A] dark:text-emerald-100/70">
                    {sc.beneficiary} · স্বেচ্ছাসেবক: {toBanglaDigits(sc.volunteers)} জন
                  </p>
                  {sc.amount ? (
                    <p className="mt-2 text-sm font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                      {formatTaka(sc.amount)}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          {/* APPLICATIONS TAB (President & General Secretary only) */}
          {activeTab === 'applications' && canAccessRoute(activeRole, '/applications') && (
            <div className="space-y-2.5">
              {data.applications
                .filter((a) => a.type === 'member')
                .map((ap) => (
                  <div key={ap.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                    <div>
                      <p className="text-sm font-bold">{ap.name}</p>
                      <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
                        {ap.phone} · {ap.bloodGroup} · {ap.area}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={triggerReadOnly}
                        className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
                      >
                        অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={triggerReadOnly}
                        className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        বাতিল
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* APPROVALS TAB (President only) */}
          {activeTab === 'approvals' && isPresident && (
            <div className="space-y-2.5">
              {data.applications.map((ap) => (
                <div key={ap.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white p-4 dark:border-white/10 dark:bg-[#0D1E18]">
                  <div>
                    <p className="text-sm font-bold">{ap.name}</p>
                    <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
                      {ap.type === 'expense'
                        ? `ব্যয় অনুমোদন · ${formatTaka(ap.amount || 0)} · ${ap.note || ''}`
                        : `সদস্য আবেদন · ${ap.phone} · ${ap.bloodGroup}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={triggerReadOnly}
                      className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
                    >
                      অনুমোদন
                    </button>
                    <button
                      type="button"
                      onClick={triggerReadOnly}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      প্রত্যাখ্যান
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PERMISSIONS MATRIX (President only) */}
          {activeTab === 'permissions' && isPresident && (
            <div className="overflow-x-auto rounded-2xl border border-[#10231C]/8 bg-white dark:border-white/10 dark:bg-[#0D1E18]">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-[#10231C]/8 bg-[#F4F7F6] dark:border-white/10 dark:bg-white/5">
                  <tr>
                    <th className="px-4 py-3 font-bold">মডিউল</th>
                    <th className="px-2 py-3 text-center font-bold">সভাপতি</th>
                    <th className="px-2 py-3 text-center font-bold">সম্পাদক</th>
                    <th className="px-2 py-3 text-center font-bold">ক্যাশিয়ার</th>
                    <th className="px-2 py-3 text-center font-bold">ক্রীড়া</th>
                    <th className="px-2 py-3 text-center font-bold">কল্যাণ</th>
                    <th className="px-2 py-3 text-center font-bold">সদস্য</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#10231C]/8 dark:divide-white/10">
                  {data.permissionRows.map((row) => (
                    <tr key={row.module}>
                      <td className="px-4 py-3 font-medium">{row.module}</td>
                      {([
                        row.president,
                        row.secretary,
                        row.cashier,
                        row.sports,
                        row.social,
                        row.member,
                      ] as const).map((allowed, idx) => (
                        <td key={idx} className="px-2 py-3 text-center">
                          <button
                            type="button"
                            onClick={triggerReadOnly}
                            aria-label={allowed ? 'চালু' : 'বন্ধ'}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md border ${
                              allowed
                                ? 'border-[#059669] bg-[#ECFDF5] text-[#059669]'
                                : 'border-[#10231C]/15 text-slate-300'
                            }`}
                          >
                            {allowed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                          </button>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* OWN MEMBER CARD */}
          {activeTab === 'card' && (
            <div className="mx-auto max-w-sm rounded-2xl border border-[#10231C]/10 bg-white p-5 text-center dark:border-white/10 dark:bg-[#0D1E18]">
              <p className="text-xs font-semibold text-[#059669]">{data.clubName}</p>
              <div className="mx-auto mt-3 flex h-16 w-16 items-center justify-center rounded-full bg-[#ECFDF5] text-xl font-bold text-[#065F46]">
                {getInitials(currentUserMember.name)}
              </div>
              <h2 className="mt-3 text-lg font-bold">{currentUserMember.name}</h2>
              <p className="text-sm font-medium text-[#065F46] dark:text-emerald-300">
                {ROLE_META[activeRole].label}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[#47635A] dark:text-emerald-100/70">
                {currentUserMember.memberNo} · {currentUserMember.bloodGroup} · {currentUserMember.phone}
              </p>
              <div className="mx-auto mt-4 flex h-28 w-28 items-center justify-center rounded-xl border border-[#10231C]/15 bg-[#F4F7F6] dark:border-white/15 dark:bg-white/5">
                <QrCode className="h-16 w-16 text-[#10231C] dark:text-white" />
              </div>
              <p className="mt-2 text-xs font-semibold text-[#47635A] dark:text-emerald-100/70">
                ডেমো QR কার্ড
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#10231C]/10 bg-white/95 backdrop-blur-md lg:hidden dark:border-white/10 dark:bg-[#0B1A14]/95"
      >
        <div className="grid grid-cols-5">
          {mobileBottomItems.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => selectTab(item.id)}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold ${
                  active ? 'text-[#059669]' : 'text-[#47635A] dark:text-emerald-100/70'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold ${
              !mobileBottomItems.slice(0, 4).some((i) => i.id === activeTab)
                ? 'text-[#059669]'
                : 'text-[#47635A] dark:text-emerald-100/70'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>আরও</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/45 lg:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-full max-h-[80dvh] overflow-y-auto rounded-t-3xl bg-white p-4 dark:bg-[#0D1E18]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold">সব মেনু ({currentRoleMeta.label})</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F4F7F6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => selectTab(item.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold ${
                      active
                        ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#10231C]/10 text-[#10231C] dark:border-white/10 dark:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <Link
              to="/create-club"
              className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#059669] text-sm font-semibold text-white"
            >
              <span>নিজের ক্লাব খুলুন</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Read-Only Action Banner */}
      {readOnlyToastOpen && (
        <div
          role="alert"
          className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-lg items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950 shadow-lg sm:text-sm lg:bottom-6 dark:border-amber-500/40 dark:bg-amber-950 dark:text-amber-100"
        >
          <span>{DEMO_READ_ONLY_MESSAGE}</span>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/create-club"
              className="whitespace-nowrap rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
            >
              ক্লাব খুলুন
            </Link>
            <button
              type="button"
              onClick={() => setReadOnlyToastOpen(false)}
              aria-label="বন্ধ করুন"
              className="rounded-lg p-1 hover:bg-amber-200/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
