import { Link } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Cake,
  CalendarDays,
  CalendarHeart,
  Check,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  DatabaseBackup,
  FolderOpen,
  Globe,
  GraduationCap,
  HandCoins,
  HandHelping,
  HeartHandshake,
  HelpCircle,
  History,
  Images,
  Megaphone,
  MessageSquareText,
  Package,
  QrCode,
  Settings,
  ShieldCheck,
  Trophy,
  User,
  UserPlus,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useElection } from '../context/ElectionContext';
import { useGallery } from '../context/GalleryContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import {
  canAccessRoute,
  isCommitteeRole,
  isManagerRole,
  isPresidentOnly,
} from '../lib/rolePermissions';
import { ComplaintStatus } from '../types/gallery';

interface ToolTile {
  to: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  matchPrefixes?: string[];
  badge?: number;
  badgeTone?: 'emerald' | 'amber';
}

interface ToolGroup {
  label: string;
  items: ToolTile[];
}

export function MorePage() {
  const { pendingCount } = useAuth();
  const { effectiveRole } = useRoleView();
  const { unreadNoticeCount } = useNoticeMeeting();
  const {
    myMemberRecord,
    pendingApplicationsCount,
    todayBirthdaysCount,
  } = useCardApplication();
  const { openVotingElections, openPolls } = useElection();
  const { pendingPhotos, complaints } = useGallery();
  const isCommittee = isCommitteeRole(effectiveRole);
  const isManager = isManagerRole(effectiveRole);
  const isPresident = isPresidentOnly(effectiveRole);
  const myMemberId = myMemberRecord?.id ?? null;
  const galleryBadgeCount =
    (isCommittee ? pendingPhotos.length : 0) +
    (isManager
      ? complaints.filter((c) => c.status === ComplaintStatus.NEW).length
      : 0);

  const groups: ToolGroup[] = [
    {
      label: 'পরিকল্পনা ও দৈনন্দিন',
      items: [
        {
          to: '/calendar',
          title: 'ক্যালেন্ডার',
          subtitle: 'সভা, অনুষ্ঠান, ম্যাচ, জন্মদিন ও চাঁদার তারিখ এক পাতায়',
          icon: CalendarDays,
        },
        {
          to: '/tasks',
          title: 'কাজ ও দায়িত্ব',
          subtitle: 'সদস্যদের কাজ বণ্টন, সময়সীমা ও অগ্রগতি',
          icon: CheckSquare,
        },
        {
          to: '/attendance',
          title: 'হাজিরা',
          subtitle: 'QR চেক-ইন, ম্যানুয়াল তালিকা, মাসিক রিপোর্ট ও যোগ্যতা',
          icon: ClipboardCheck,
        },
        {
          to: '/notifications',
          title: 'নোটিফিকেশন সেন্টার',
          subtitle: 'সব বিজ্ঞপ্তি, রিমাইন্ডার ও জরুরি রক্তের ডাক',
          icon: Bell,
        },
      ],
    },
    {
      label: 'কার্যক্রম ও কমিউনিটি',
      items: [
        {
          to: '/notices',
          title: 'নোটিশ ও সভা',
          subtitle: 'নোটিশ বোর্ড, সভার সময়সূচি ও কার্যবিবরণী',
          icon: Megaphone,
          matchPrefixes: ['/notices', '/meetings'],
          badge: unreadNoticeCount,
          badgeTone: 'amber',
        },
        {
          to: '/events',
          title: 'অনুষ্ঠান',
          subtitle: 'ক্লাবের অনুষ্ঠান, বাজেট ও হিসাব',
          icon: CalendarHeart,
        },
        {
          to: '/volunteers',
          title: 'স্বেচ্ছাসেবী রোস্টার',
          subtitle: 'অনুষ্ঠানের শিফট ও দায়িত্ব সাইন-আপ',
          icon: HandHelping,
        },
        {
          to: '/sports',
          title: 'খেলাধুলা ও টুর্নামেন্ট',
          subtitle: 'খেলোয়াড়, দল, ম্যাচ সময়সূচি ও ফলাফল',
          icon: Trophy,
        },
        {
          to: '/social',
          title: 'সামাজিক কাজ',
          subtitle: 'রক্তদাতা, সাহায্যের কেস ও এলাকার কার্যক্রম',
          icon: HeartHandshake,
        },
        {
          to: '/gallery',
          title: 'গ্যালারি ও ইতিহাস',
          subtitle: 'ছবি অ্যালবাম, ইতিহাস ও হারানো-পাওয়া',
          icon: Images,
          badge: galleryBadgeCount,
          badgeTone: 'amber',
        },
        {
          to: '/achievements',
          title: 'অর্জন ও লিডারবোর্ড',
          subtitle: 'মাসিক সম্মাননা, সক্রিয় সদস্য ও পুরস্কার',
          icon: Award,
        },
        {
          to: '/alumni',
          title: 'প্রাক্তন সদস্য',
          subtitle: 'অ্যালামনাই ডিরেক্টরি ও ব্যাচভিত্তিক পরিচিতি',
          icon: GraduationCap,
        },
        {
          to: '/birthdays',
          title: 'জন্মদিন',
          subtitle: 'আজ ও আগামী ৭ দিনের জন্মদিনের তালিকা',
          icon: Cake,
          badge: todayBirthdaysCount,
        },
      ],
    },
    {
      label: 'ভোট, তহবিল ও সম্পদ',
      items: [
        {
          to: '/fundraising',
          title: 'তহবিল সংগ্রহ ও দাতা',
          subtitle: 'লক্ষ্যভিত্তিক অনুদান সংগ্রহ ও স্পন্সর',
          icon: HandCoins,
        },
        {
          to: '/elections',
          title: 'নির্বাচন',
          subtitle: 'গোপন ব্যালটে কমিটি নির্বাচন ও ফলাফল',
          icon: Vote,
          badge: openVotingElections.length,
        },
        {
          to: '/polls',
          title: 'মতামত জরিপ',
          subtitle: 'গোপন ও উন্মুক্ত ভোটিং ও তাৎক্ষণিক ফলাফল',
          icon: BarChart3,
          badge: openPolls.length,
        },
        {
          to: '/vault',
          title: 'নথি ও আর্কাইভ',
          subtitle: 'গঠনতন্ত্র, নিবন্ধন, চিঠিপত্র, রসিদ ও সংস্করণ',
          icon: FolderOpen,
        },
        {
          to: '/sports/inventory',
          title: 'ইনভেন্টরি / জিনিসপত্র',
          subtitle: 'ছবি, স্টক, অবস্থা, ইস্যু ও ফেরত',
          icon: Package,
        },
        {
          to: '/assets',
          title: 'ক্লাব সম্পদ',
          subtitle: 'চেয়ার, সাউন্ড সিস্টেম ও সম্পদের ইস্যু/ফেরত',
          icon: Package,
        },
        {
          to: '/library',
          title: 'লাইব্রেরি',
          subtitle: 'বইয়ের ক্যাটালগ, ধার দেওয়া ও মেয়াদ উত্তীর্ণ তালিকা',
          icon: BookOpen,
        },
      ],
    },
    ...(isCommittee || isManager
      ? [
          {
            label: 'যোগাযোগ ও পরিচালনা',
            items: [
              ...(isPresident
                ? [
                    {
                      to: '/insights',
                      title: 'ইনসাইট ও বিশ্লেষণ',
                      subtitle: 'সদস্য বৃদ্ধি, চাঁদা আদায় % ও উপস্থিতির গ্রাফ',
                      icon: BarChart3,
                    },
                    {
                      to: '/approvals',
                      title: 'অনুমোদন',
                      subtitle: 'প্রবেশ অনুরোধ, ভূমিকা পরিবর্তন ও পূর্ব-যুক্ত ইমেইল',
                      icon: ShieldCheck,
                      badge: pendingCount,
                      badgeTone: 'amber' as const,
                    },
                  ]
                : []),
              ...(isManager
                ? [
                    {
                      to: '/applications',
                      title: 'সদস্য আবেদন',
                      subtitle: 'নতুন আবেদন যাচাই ও অনুমোদন',
                      icon: UserPlus,
                      badge: pendingApplicationsCount,
                    },
                    {
                      to: '/public-page',
                      title: 'পাবলিক ক্লাব পেজ',
                      subtitle: 'শেয়ারযোগ্য পাবলিক পেজ ও লাইভ প্রিভিউ',
                      icon: Globe,
                    },
                  ]
                : []),
              ...(isCommittee
                ? [
                    {
                      to: '/sms',
                      title: 'SMS পাঠান',
                      subtitle: 'বকেয়া, সভা ও জরুরি বার্তা',
                      icon: MessageSquareText,
                    },
                    {
                      to: '/cards/verify',
                      title: 'কার্ড যাচাই',
                      subtitle: 'QR স্ক্যান করে সদস্য যাচাই',
                      icon: QrCode,
                    },
                    {
                      to: '/audit-log',
                      title: 'অডিট লগ',
                      subtitle: 'কমিটির সব কাজের অপরিবর্তনীয় রেকর্ড',
                      icon: History,
                    },
                  ]
                : []),
              ...(isPresident
                ? [
                    {
                      to: '/backup',
                      title: 'ব্যাকআপ ও এক্সপোর্ট',
                      subtitle: 'সম্পূর্ণ ক্লাব ডেটা JSON ও CSV ডাউনলোড',
                      icon: DatabaseBackup,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    {
      label: 'ক্লাব, সহায়তা ও সেটিংস',
      items: [
        {
          to: '/help',
          title: isManager ? 'সাহায্য ও সেটআপ' : 'সাহায্য ও নির্দেশিকা',
          subtitle: isManager ? '৭-ধাপের সেটআপ চেকলিস্ট ও বাংলা নির্দেশিকা' : 'সদস্যদের ব্যবহার ও অ্যাপ নির্দেশিকা',
          icon: HelpCircle,
        },
        {
          to: '/club',
          title: 'ক্লাব প্রোফাইল',
          subtitle: 'ক্লাবের নাম, ঠিকানা, বিবরণ ও লোগো',
          icon: Building2,
        },
        {
          to: '/committee-history',
          title: 'কমিটির ইতিহাস',
          subtitle: 'পূর্ববর্তী কমিটি ও দায়িত্ব হস্তান্তর রেকর্ড',
          icon: Award,
        },
        {
          to: '/permissions',
          title: 'অনুমতি ম্যাট্রিক্স',
          subtitle: 'কোন পদবির সদস্য কী করতে পারবেন',
          icon: ShieldCheck,
        },
        {
          to: '/profile',
          title: 'আমার প্রোফাইল',
          subtitle: 'নাম, মোবাইল, রক্তের গ্রুপ, পাসওয়ার্ড ও ছবি',
          icon: User,
        },
        {
          to: '/settings',
          title: 'সেটিংস',
          subtitle: 'ভাষা, ডার্ক মোড ও বিজ্ঞপ্তি পছন্দ',
          icon: Settings,
        },
      ],
    },
  ];

  const visibleGroups = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((it) => canAccessRoute(effectiveRole, it.to, { myMemberId })),
    }))
    .filter((g) => g.items.length > 0);

  let lastToolRoute = '';
  try {
    lastToolRoute = window.sessionStorage.getItem('cm_last_tool_route') || '';
  } catch {
    lastToolRoute = '';
  }

  let activeToolTo: string | null = null;
  let bestMatchLen = 0;
  if (lastToolRoute && lastToolRoute !== '/more') {
    for (const grp of visibleGroups) {
      for (const it of grp.items) {
        const prefixes = it.matchPrefixes || [it.to];
        for (const prefix of prefixes) {
          if (
            (lastToolRoute === prefix || lastToolRoute.startsWith(`${prefix}/`)) &&
            prefix.length > bestMatchLen
          ) {
            bestMatchLen = prefix.length;
            activeToolTo = it.to;
          }
        }
      }
    }
  }

  const rememberToolRoute = (to: string) => {
    try {
      window.sessionStorage.setItem('cm_last_tool_route', to);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <p className="text-sm text-[#47635A]">
        {isPresident
          ? 'ক্লাব পরিচালনা, হিসাব, কার্যক্রম ও সহায়তার সব টুলস এক জায়গায়।'
          : 'ক্লাবের সব কার্যক্রম, সম্পদ, ক্যালেন্ডার ও আপনার প্রোফাইল এখান থেকে দেখুন।'}
      </p>

      {/* Mobile stacked list (<=1023px) */}
      <div className="space-y-5 lg:hidden">
        {visibleGroups.map((group) => (
          <section key={group.label} className="space-y-2">
            <h2 className="px-1 text-xs font-bold text-[#47635A]">{group.label}</h2>
            <div className="list-card overflow-hidden rounded-[22px] divide-y divide-[#10231C]/8">
              {group.items.map((item) => {
                const Icon = item.icon;
                const badge = item.badge ?? 0;
                const active = activeToolTo === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => rememberToolRoute(item.to)}
                    aria-current={active ? 'page' : undefined}
                    className={`tap-scale flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 transition-colors ${
                      active
                        ? 'border-l-4 border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/60'
                        : 'hover:bg-[#ECFDF5]/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          active
                            ? 'bg-[#059669] text-white shadow-sm'
                            : 'bg-[#ECFDF5] text-[#065F46]'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-bold ${
                            active ? 'text-[#065F46]' : 'text-[#10231C]'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="text-xs text-[#47635A]">{item.subtitle}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {badge > 0 && (
                        <span
                          className={`min-w-[22px] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums text-white ${
                            item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-[#059669]'
                          }`}
                        >
                          {badge > 99 ? '99+' : badge}
                        </span>
                      )}
                      {active ? (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#059669] text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" />
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Desktop Tile Grid (>=1024px) */}
      <div className="hidden space-y-6 lg:block">
        {visibleGroups.map((group) => (
          <section key={group.label} className="space-y-3">
            <h2 className="px-1 text-xs font-bold tracking-wide text-[#47635A]">
              {group.label}
            </h2>
            <div className="grid grid-cols-3 gap-4 xl:grid-cols-4">
              {group.items.map((item) => {
                const Icon = item.icon;
                const badge = item.badge ?? 0;
                const active = activeToolTo === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => rememberToolRoute(item.to)}
                    aria-current={active ? 'page' : undefined}
                    className={`list-card card-hover block rounded-[20px] p-4 transition-colors ${
                      active
                        ? '!border-[#059669]/45 !bg-[#ECFDF5]/85 ring-1 ring-[#059669]/25'
                        : 'hover:bg-[#ECFDF5]/40'
                    }`}
                  >
                    <div className="flex h-full flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                            active
                              ? 'bg-[#059669] text-white shadow-sm'
                              : 'bg-[#ECFDF5] text-[#065F46]'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {badge > 0 && (
                            <span
                              className={`min-w-[24px] rounded-full px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white ${
                                item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-[#059669]'
                              }`}
                            >
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                          {active && (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#059669] text-white">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <p
                          className={`text-sm font-bold ${
                            active ? 'text-[#065F46]' : 'text-[#10231C]'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
