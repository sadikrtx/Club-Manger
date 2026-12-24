import { Link } from 'react-router-dom';
import {
  Award,
  Bell,
  Building2,
  Cake,
  CalendarHeart,
  ChevronRight,
  ClipboardCheck,
  DatabaseBackup,
  FolderOpen,
  Globe,
  HeartHandshake,
  History,
  Images,
  LogOut,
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
import { useCardApplication } from '../context/CardApplicationContext';
import { useElection } from '../context/ElectionContext';
import { useGallery } from '../context/GalleryContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { ClubRole } from '../types/club';
import { ComplaintStatus } from '../types/gallery';

interface ToolTile {
  to?: string;
  onClick?: () => void;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  iconBg: string;
  iconText: string;
  hoverBg: string;
  badge?: number;
  badgeBg?: string;
  danger?: boolean;
}

interface ToolGroup {
  label: string;
  items: ToolTile[];
}

export function MorePage() {
  const { profile, pendingCount, logout } = useAuth();
  const { unreadNoticeCount } = useNoticeMeeting();
  const {
    isCommittee,
    isManager,
    pendingApplicationsCount,
    todayBirthdaysCount,
  } = useCardApplication();
  const { openVotingElections, openPolls } = useElection();
  const { pendingPhotos, complaints } = useGallery();
  const openVotingCount = openVotingElections.length + openPolls.length;
  const galleryBadgeCount =
    (isCommittee ? pendingPhotos.length : 0) +
    (isManager
      ? complaints.filter((c) => c.status === ComplaintStatus.NEW).length
      : 0);
  const isPresident = profile?.role === ClubRole.PRESIDENT;

  const groups: ToolGroup[] = [
    ...(isCommittee || isManager
      ? [
          {
            label: 'যোগাযোগ',
            items: [
              ...(isCommittee
                ? [
                    {
                      to: '/sms',
                      title: 'SMS পাঠান',
                      subtitle: 'সদস্য, বকেয়া, সভা, খেলা ও রক্তদাতাদের বার্তা',
                      icon: MessageSquareText,
                      iconBg: 'bg-sky-100',
                      iconText: 'text-sky-700',
                      hoverBg: 'hover:bg-sky-50/70',
                    },
                    {
                      to: '/cards/verify',
                      title: 'কার্ড যাচাই',
                      subtitle: 'QR স্ক্যান বা সদস্য নম্বর দিয়ে যাচাই',
                      icon: QrCode,
                      iconBg: 'bg-blue-100',
                      iconText: 'text-blue-700',
                      hoverBg: 'hover:bg-blue-50/70',
                    },
                  ]
                : []),
              ...(isManager
                ? [
                    {
                      to: '/applications',
                      title: 'সদস্য আবেদন',
                      subtitle: 'নতুন আবেদন যাচাই, অনুমোদন ও আবেদন লিংক',
                      icon: UserPlus,
                      iconBg: 'bg-blue-100',
                      iconText: 'text-blue-700',
                      hoverBg: 'hover:bg-blue-50/70',
                      badge: pendingApplicationsCount,
                      badgeBg: 'bg-blue-700',
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    {
      label: 'কার্যক্রম',
      items: [
        {
          to: '/elections',
          title: 'নির্বাচন ও ভোট',
          subtitle: 'কমিটি নির্বাচন (গোপন ব্যালট), মতামত ভোট ও ইতিহাস',
          icon: Vote,
          iconBg: 'bg-violet-100',
          iconText: 'text-violet-700',
          hoverBg: 'hover:bg-violet-50/70',
          badge: openVotingCount,
          badgeBg: 'bg-violet-600',
        },
        {
          to: '/gallery',
          title: 'গ্যালারি ও ইতিহাস',
          subtitle: 'ছবি অ্যালবাম, ইতিহাস, পুরস্কার, হারানো-পাওয়া ও অভিযোগ',
          icon: Images,
          iconBg: 'bg-amber-100',
          iconText: 'text-amber-700',
          hoverBg: 'hover:bg-amber-50/70',
          badge: galleryBadgeCount,
          badgeBg: 'bg-amber-600',
        },
        {
          to: '/social',
          title: 'সামাজিক কাজ',
          subtitle: 'রক্তদাতা, সাহায্যের কেস ও এলাকার কার্যক্রম',
          icon: HeartHandshake,
          iconBg: 'bg-rose-100',
          iconText: 'text-rose-600',
          hoverBg: 'hover:bg-rose-50/70',
        },
        {
          to: '/sports',
          title: 'খেলা',
          subtitle: 'খেলোয়াড়, দল, ম্যাচ সময়সূচি ও ফলাফল',
          icon: Trophy,
          iconBg: 'bg-orange-100',
          iconText: 'text-orange-600',
          hoverBg: 'hover:bg-orange-50/70',
        },
        {
          to: '/events',
          title: 'অনুষ্ঠান',
          subtitle: 'ক্লাবের অনুষ্ঠান, বাজেট, হিসাব ও স্বেচ্ছাসেবী',
          icon: CalendarHeart,
          iconBg: 'bg-rose-100',
          iconText: 'text-rose-600',
          hoverBg: 'hover:bg-rose-50/70',
        },
        {
          to: '/notices',
          title: 'নোটিশ ও সভা',
          subtitle: 'ক্লাবের নোটিশ বোর্ড, সভার সময়সূচি ও সিদ্ধান্ত',
          icon: Megaphone,
          iconBg: 'bg-amber-100',
          iconText: 'text-amber-700',
          hoverBg: 'hover:bg-amber-50/70',
          badge: unreadNoticeCount,
          badgeBg: 'bg-amber-500',
        },
        {
          to: '/birthdays',
          title: 'আজকের জন্মদিন',
          subtitle: 'আজ ও আগামী ৭ দিনের জন্মদিনের তালিকা',
          icon: Cake,
          iconBg: 'bg-amber-100',
          iconText: 'text-amber-700',
          hoverBg: 'hover:bg-amber-50/70',
          badge: todayBirthdaysCount,
          badgeBg: 'bg-amber-500',
        },
        {
          to: '/attendance',
          title: 'হাজিরা ও QR চেক-ইন',
          subtitle: 'সভা, অনুষ্ঠান ও অনুশীলনে QR হাজিরা এবং উপস্থিতির হার',
          icon: ClipboardCheck,
          iconBg: 'bg-emerald-100',
          iconText: 'text-[#065F46]',
          hoverBg: 'hover:bg-emerald-50/70',
        },
        {
          to: '/notifications',
          title: 'বিজ্ঞপ্তি ও রক্তের ডাক',
          subtitle: 'নোটিফিকেশন সেন্টার ও জরুরি রক্তদাতা ব্রডকাস্ট',
          icon: Bell,
          iconBg: 'bg-emerald-100',
          iconText: 'text-[#065F46]',
          hoverBg: 'hover:bg-emerald-50/70',
        },
        {
          to: '/vault',
          title: 'ডকুমেন্ট ভল্ট',
          subtitle: 'গঠনতন্ত্র, নিবন্ধন, কার্যবিবরণী ও অডিট PDF',
          icon: FolderOpen,
          iconBg: 'bg-emerald-100',
          iconText: 'text-[#065F46]',
          hoverBg: 'hover:bg-emerald-50/70',
        },
        {
          to: '/committee-history',
          title: 'কমিটির ইতিহাস',
          subtitle: 'পূর্ববর্তী কমিটি, হস্তান্তর রেকর্ড ও প্রতিষ্ঠাবার্ষিকী',
          icon: Award,
          iconBg: 'bg-emerald-100',
          iconText: 'text-[#065F46]',
          hoverBg: 'hover:bg-emerald-50/70',
        },
        {
          to: '/assets',
          title: 'সম্পদ ও জিনিসপত্র',
          subtitle: 'চেয়ার, সাউন্ড সিস্টেম, আসবাব ও খেলার সামগ্রী',
          icon: Package,
          iconBg: 'bg-emerald-100',
          iconText: 'text-[#065F46]',
          hoverBg: 'hover:bg-emerald-50/70',
        },
      ],
    },
    {
      label: 'পরিচালনা',
      items: [
        ...(isPresident
          ? [
              {
                to: '/approvals',
                title: 'অনুমোদন',
                subtitle: 'প্রবেশ অনুরোধ, ভূমিকা পরিবর্তন ও পূর্ব-যুক্ত ইমেইল',
                icon: ShieldCheck,
                iconBg: pendingCount > 0 ? 'bg-amber-100' : 'bg-emerald-100',
                iconText: pendingCount > 0 ? 'text-amber-700' : 'text-emerald-700',
                hoverBg: 'hover:bg-[#059669]/5',
                badge: pendingCount,
                badgeBg: 'bg-amber-500',
              },
            ]
          : []),
        ...(isManager
          ? [
              {
                to: '/public-page',
                title: 'পাবলিক ক্লাব পেজ',
                subtitle: 'শেয়ারযোগ্য পাবলিক পেজ (/c/:slug) প্রকাশ ও QR',
                icon: Globe,
                iconBg: 'bg-emerald-100',
                iconText: 'text-[#065F46]',
                hoverBg: 'hover:bg-emerald-50/70',
              },
            ]
          : []),
        ...(isCommittee
          ? [
              {
                to: '/audit-log',
                title: 'অডিট লগ',
                subtitle: 'কমিটির সব গুরুত্বপূর্ণ কাজের অপরিবর্তনীয় ইতিহাস',
                icon: History,
                iconBg: 'bg-emerald-100',
                iconText: 'text-[#065F46]',
                hoverBg: 'hover:bg-emerald-50/70',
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
                iconBg: 'bg-emerald-100',
                iconText: 'text-[#065F46]',
                hoverBg: 'hover:bg-emerald-50/70',
              },
            ]
          : []),
        {
          to: '/permissions',
          title: 'অনুমতি ম্যাট্রিক্স',
          subtitle: 'কোন পদবির সদস্য কী করতে পারবেন',
          icon: ShieldCheck,
          iconBg: 'bg-emerald-100',
          iconText: 'text-[#065F46]',
          hoverBg: 'hover:bg-emerald-50/70',
        },
        {
          to: '/club',
          title: 'ক্লাব প্রোফাইল',
          subtitle: 'ক্লাবের নাম, ঠিকানা, বিবরণ ও লোগো',
          icon: Building2,
          iconBg: 'bg-emerald-100',
          iconText: 'text-emerald-700',
          hoverBg: 'hover:bg-[#059669]/5',
        },
        {
          to: '/profile',
          title: 'আমার প্রোফাইল',
          subtitle: 'নাম, মোবাইল, রক্তের গ্রুপ, পাসওয়ার্ড ও ছবি',
          icon: User,
          iconBg: 'bg-sky-100',
          iconText: 'text-sky-700',
          hoverBg: 'hover:bg-[#059669]/5',
        },
        {
          to: '/settings',
          title: 'সেটিংস (ভাষা ও ডার্ক মোড)',
          subtitle: 'বাংলা/English, ডার্ক মোড ও বিজ্ঞপ্তি পছন্দ',
          icon: Settings,
          iconBg: 'bg-emerald-100',
          iconText: 'text-[#065F46]',
          hoverBg: 'hover:bg-emerald-50/70',
        },
        {
          onClick: () => void logout(),
          title: 'লগআউট',
          subtitle: 'এই অ্যাকাউন্ট থেকে বের হয়ে যান',
          icon: LogOut,
          iconBg: 'bg-rose-100',
          iconText: 'text-rose-700',
          hoverBg: 'hover:bg-rose-50/70',
          danger: true,
        },
      ],
    },
  ];

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="glass-surface rounded-[24px] p-5 lg:p-6">
        <h1 className="text-2xl font-bold text-[#10231C]">
          <span className="lg:hidden">আরও</span>
          <span className="hidden lg:inline">সব টুলস</span>
        </h1>
        <p className="mt-1 text-sm text-[#47635A]">
          {isPresident
            ? 'যোগাযোগ, কার্যক্রম ও ক্লাব পরিচালনার সব সুবিধা এখানে।'
            : 'কার্যক্রম, ক্লাব ও আপনার ব্যক্তিগত তথ্য এখান থেকে দেখুন।'}
        </p>
      </div>

      {/* Mobile stacked list (unchanged ≤1023px) */}
      <div className="space-y-5 lg:hidden">
        {groups.map((group) => (
          <section key={group.label} className="space-y-2">
            <h2 className="px-2 text-xs font-bold text-[#47635A]">{group.label}</h2>
            <div className="list-card overflow-hidden rounded-[22px] divide-y divide-[#10231C]/8">
              {group.items.map((item) => {
                const Icon = item.icon;
                const badge = item.badge ?? 0;
                const content = (
                  <>
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${item.iconBg} ${item.iconText}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-base font-bold ${
                            item.danger ? 'text-rose-700' : 'text-[#10231C]'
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
                          className={`min-w-[24px] rounded-full px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white ${item.badgeBg || 'bg-amber-500'}`}
                        >
                          {badge > 99 ? '99+' : badge}
                        </span>
                      )}
                      <ChevronRight
                        className={`h-5 w-5 shrink-0 ${
                          item.danger ? 'text-rose-400' : 'text-[#47635A]'
                        }`}
                      />
                    </div>
                  </>
                );
                return item.to ? (
                  <Link
                    key={item.title}
                    to={item.to}
                    className={`tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 ${item.hoverBg}`}
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    key={item.title}
                    type="button"
                    onClick={item.onClick}
                    className={`tap-scale flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3 text-left ${item.hoverBg}`}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Desktop Dashboard Tile Grid (≥1024px) */}
      <div className="hidden space-y-6 lg:block">
        {groups.map((group) => (
          <section key={group.label} className="space-y-3">
            <h2 className="px-1 text-xs font-bold tracking-wide text-[#47635A]">
              {group.label}
            </h2>
            <div className="grid grid-cols-3 gap-4 xl:grid-cols-4">
              {group.items.map((item) => {
                const Icon = item.icon;
                const badge = item.badge ?? 0;
                const inner = (
                  <div className="flex h-full flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-2xl ${item.iconBg} ${item.iconText}`}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      {badge > 0 && (
                        <span
                          className={`min-w-[26px] rounded-full px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white ${item.badgeBg || 'bg-amber-500'}`}
                        >
                          {badge > 99 ? '99+' : badge}
                        </span>
                      )}
                    </div>
                    <div>
                      <p
                        className={`text-base font-bold ${
                          item.danger ? 'text-rose-700' : 'text-[#10231C]'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                );
                return item.to ? (
                  <Link
                    key={item.title}
                    to={item.to}
                    className={`list-card card-hover block rounded-[22px] p-5 ${item.hoverBg}`}
                  >
                    {inner}
                  </Link>
                ) : (
                  <button
                    key={item.title}
                    type="button"
                    onClick={item.onClick}
                    className={`list-card card-hover block w-full rounded-[22px] p-5 text-left ${item.hoverBg}`}
                  >
                    {inner}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
