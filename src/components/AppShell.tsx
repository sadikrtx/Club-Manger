import { type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Home,
  MessageCircle,
  MoreHorizontal,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { useAuth } from '../context/AuthContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useChat } from '../context/ChatContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { ROLE_META, isClubRole } from '../lib/roles';
import {
  ClubRole,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  matchPrefixes?: string[];
}

const ROUTE_TITLES: Record<string, string> = {
  '/home': 'হোম',
  '/members': 'সদস্য',
  '/finance': 'হিসাব',
  '/finance/chanda': 'চাঁদা',
  '/finance/entries': 'সব লেনদেন',
  '/finance/dues': 'বকেয়া',
  '/finance/reports': 'রিপোর্ট',
  '/finance/approvals': 'খরচের অনুমোদন',
  '/notices': 'নোটিশ ও সভা',
  '/notices/decisions': 'বাকি সিদ্ধান্ত',
  '/events': 'অনুষ্ঠান',
  '/sports': 'খেলা',
  '/sports/results': 'ম্যাচের ফলাফল',
  '/sports/players': 'খেলোয়াড়',
  '/sports/teams': 'দল',
  '/sports/inventory': 'খেলার জিনিসপত্র',
  '/sports/inventory/issues': 'বাইরে আছে',
  '/sports/inventory/buy': 'কিনতে হবে',
  '/sports/tournaments': 'টুর্নামেন্ট',
  '/social': 'সামাজিক কাজ',
  '/social/aid': 'সাহায্যের কেস',
  '/social/activities': 'সামাজিক কার্যক্রম',
  '/card': 'আমার কার্ড',
  '/cards/verify': 'কার্ড যাচাই',
  '/applications': 'সদস্য আবেদন',
  '/birthdays': 'আজকের জন্মদিন',
  '/chat': 'চ্যাট',
  '/club': 'ক্লাব প্রোফাইল',
  '/club/summary': 'আমাদের ক্লাব',
  '/gallery': 'গ্যালারি ও ইতিহাস',
  '/approvals': 'অনুমোদন',
  '/elections': 'নির্বাচন ও ভোট',
  '/polls': 'মতামত ভোট',
  '/profile': 'প্রোফাইল',
  '/sms': 'SMS পাঠান',
  '/sms/history': 'SMS ইতিহাস',
  '/sms/settings': 'SMS সেটিংস',
  '/more': 'আরও',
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

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, clubProfile, clubLogoUrl, pendingCount } = useAuth();
  const { unreadNoticeCount } = useNoticeMeeting();
  const { isCommittee, totalUnreadBadge } = useChat();
  const { pendingApplicationsCount, isManager } = useCardApplication();
  const location = useLocation();

  const role = isClubRole(profile?.role) ? profile.role : ClubRole.MEMBER;
  const roleMeta = ROLE_META[role];
  const isPresident = role === ClubRole.PRESIDENT;
  const moreBadgeCount =
    (isPresident ? pendingCount : 0) +
    (isManager ? pendingApplicationsCount : 0) +
    unreadNoticeCount;
  const isChatRoom = location.pathname.startsWith('/chat/');

  const navItems: NavItem[] = [
    { to: '/home', label: 'হোম', icon: Home },
    { to: '/members', label: 'সদস্য', icon: Users, matchPrefixes: ['/members'] },
    { to: '/finance', label: 'হিসাব', icon: Wallet, matchPrefixes: ['/finance'] },
    { to: '/chat', label: 'চ্যাট', icon: MessageCircle, matchPrefixes: ['/chat'] },
    {
      to: '/more',
      label: 'আরও',
      icon: MoreHorizontal,
      matchPrefixes: ['/more', '/club', '/gallery', '/profile', '/approvals', '/notices', '/meetings', '/events', '/sports', '/social', '/card', '/cards', '/applications', '/birthdays', '/elections', '/polls', '/sms'],
    },
  ];

  const pageTitle = location.pathname.endsWith('/card') && location.pathname.startsWith('/members/')
    ? 'সদস্য কার্ড'
    : location.pathname.startsWith('/members/')
      ? 'সদস্য প্রোফাইল'
    : location.pathname.startsWith('/finance/funds/')
      ? 'তহবিলের হিসাব'
      : location.pathname === '/notices/decisions'
        ? 'বাকি সিদ্ধান্ত'
        : location.pathname.startsWith('/notices/')
          ? 'নোটিশ'
          : location.pathname.startsWith('/meetings/')
            ? 'সভার বিস্তারিত'
            : location.pathname.startsWith('/events/')
              ? 'অনুষ্ঠানের বিস্তারিত'
              : location.pathname.startsWith('/sports/inventory/')
                ? location.pathname === '/sports/inventory/issues'
                  ? 'বাইরে আছে'
                  : location.pathname === '/sports/inventory/buy'
                    ? 'কিনতে হবে'
                    : 'জিনিসের বিস্তারিত'
                : location.pathname.startsWith('/sports/players/')
                  ? 'খেলোয়াড় প্রোফাইল'
                  : location.pathname.startsWith('/sports/teams/')
                    ? 'দলের বিস্তারিত'
                    : location.pathname.startsWith('/sports/tournaments/')
                      ? location.pathname.includes('/fixtures/')
                        ? 'ম্যাচের ফলাফল'
                        : location.pathname.endsWith('/table')
                          ? 'পয়েন্ট টেবিল'
                          : location.pathname.endsWith('/teams')
                            ? 'দল ও হিসাব'
                            : location.pathname.endsWith('/awards')
                              ? 'পুরস্কার ও ফাইনাল'
                              : 'টুর্নামেন্ট'
                      : location.pathname.startsWith('/sports/matches/')
                        ? 'ম্যাচের বিস্তারিত'
                      : location.pathname.startsWith('/social/donors/')
                        ? 'রক্তদাতা প্রোফাইল'
                        : location.pathname.startsWith('/social/aid/')
                          ? 'সাহায্যের বিস্তারিত'
                          : location.pathname.startsWith('/social/activities/')
                            ? 'কার্যক্রমের বিস্তারিত'
                            : location.pathname === '/chat/general'
                              ? 'সবার চ্যাট'
                              : location.pathname === '/chat/committee'
                                ? isCommittee
                                  ? 'কমিটি চ্যাট'
                                  : 'সবার চ্যাট'
                                : location.pathname.endsWith('/vote') && location.pathname.startsWith('/elections/')
                                  ? 'ভোট দিন'
                                  : location.pathname.startsWith('/elections/')
                                    ? 'নির্বাচন'
                                    : location.pathname.startsWith('/polls/')
                                      ? 'মতামত ভোট'
                                      : location.pathname.startsWith('/gallery/albums/')
                                        ? 'অ্যালবাম'
                                        : ROUTE_TITLES[location.pathname] || 'হোম';
  const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;

  return (
    <div className="relative z-10 min-h-dvh">
      {/* Desktop Left Glass Sidebar */}
      <aside className="fixed inset-y-4 left-4 z-30 hidden w-64 flex-col rounded-[24px] p-5 md:flex glass-surface print:hidden">
        <div className="flex items-center gap-3 pb-5 border-b border-[#10231C]/8">
          <BrandMark logoUrl={clubLogoUrl} size="sm" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm font-bold leading-snug text-[#065F46]">{clubNameBn}</p>
            <p className="truncate text-[11px] text-[#47635A]">{clubNameEn}</p>
          </div>
        </div>

        <nav className="mt-5 flex-1 space-y-1.5" aria-label="প্রধান মেনু">
          {navItems.map((item) => {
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
                className={`tap-scale flex min-h-[48px] items-center justify-between gap-3 rounded-2xl px-4 text-sm font-semibold transition-colors ${
                  active
                    ? isChatNav
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-600/20'
                      : 'bg-[#059669] text-white shadow-md shadow-[#059669]/20'
                    : 'text-[#47635A] hover:bg-white/80 hover:text-[#10231C]'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {showBadge && (
                  <span
                    className={`min-w-[24px] rounded-full px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${
                      active
                        ? isChatNav
                          ? 'bg-white text-sky-700'
                          : 'bg-white text-[#065F46]'
                        : isChatNav
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/65 p-3 border border-white">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${roleMeta.circleBg} ${roleMeta.circleText}`}
          >
            <roleMeta.icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#10231C]">
              {profile?.name}
            </p>
            <p className="truncate text-xs text-[#47635A]">{roleMeta.label}</p>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Glass Header */}
      <header className="glass-surface sticky top-0 z-30 flex h-12 items-center justify-between gap-3 rounded-b-[18px] px-4 md:hidden print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <BrandMark logoUrl={clubLogoUrl} size="sm" className="!h-8 !w-8" />
          <span className="truncate text-[15px] font-bold text-[#065F46]">
            {pageTitle}
          </span>
        </div>
        <span
          className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeBg} ${roleMeta.badgeText}`}
        >
          {roleMeta.label}
        </span>
      </header>

      {/* Main Content Area */}
      <main
        className={
          isChatRoom
            ? 'mx-auto w-full max-w-4xl px-0 pb-0 pt-0 md:ml-[280px] md:max-w-[calc(100%-296px)] md:px-6 md:py-5 lg:pr-8'
            : 'mx-auto w-full max-w-4xl px-4 pb-24 pt-4 md:ml-[280px] md:max-w-[calc(100%-296px)] md:px-6 md:pb-10 md:pt-6 lg:pr-8'
        }
      >
        <div className="mx-auto w-full max-w-4xl">{children}</div>
      </main>

      {/* Mobile Floating Glass Bottom Navigation Pill */}
      <nav
        aria-label="নিচের নেভিগেশন"
        className="glass-nav fixed inset-x-3 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-full px-1.5 py-1 md:hidden print:hidden"
      >
        <div className="grid grid-cols-5 items-center gap-0.5">
          {navItems.map((item) => {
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
                className={`tap-scale relative flex min-h-[48px] min-w-0 flex-col items-center justify-center rounded-full px-0.5 py-1 text-center transition-colors ${
                  active
                    ? isChatNav
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-[#059669] text-white shadow-sm'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="h-[19px] w-[19px]" />
                  {showBadge && (
                    <span
                      className={`absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none text-white tabular-nums ${
                        isChatNav ? 'bg-sky-600 ring-1 ring-white' : 'bg-amber-500'
                      }`}
                    >
                      {badgeCount > 9 ? '9+' : badgeCount}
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
    </div>
  );
}
