import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Calendar,
  Copy,
  HeartHandshake,
  MapPin,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { DEFAULT_CLUB_PROFILE, useAuth } from '../context/AuthContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import { ROLE_META } from '../lib/roles';
import { deriveClubMonogram } from '../lib/clubBranding';
import { formatCount, toBanglaDigits } from '../lib/format';
import {
  ClubRole,
  COMMITTEE_ROLES,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import { buildClubSummaryCopyText } from '../types/gallery';

export function ClubSummaryPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { clubProfile, clubLogoUrl } = useAuth();
  const { members } = useMembers();
  const { clubSummaryStats } = useGallery();

  const saved = clubProfile || DEFAULT_CLUB_PROFILE;
  const nameEn = saved.nameEn || OFFICIAL_CLUB_NAME_EN;
  const nameBn = saved.nameBn || OFFICIAL_CLUB_NAME_BN;

  const committeeMembers = members
    .filter(
      (m) =>
        m.status === MemberStatus.ACTIVE &&
        COMMITTEE_ROLES.includes(m.role as ClubRole),
    )
    .sort((a, b) => {
      const order: Record<string, number> = {
        [ClubRole.PRESIDENT]: 0,
        [ClubRole.GENERAL_SECRETARY]: 1,
        [ClubRole.CASHIER]: 2,
        [ClubRole.SPORTS_SECRETARY]: 3,
        [ClubRole.SOCIAL_WELFARE_SECRETARY]: 4,
      };
      return (order[a.role] ?? 9) - (order[b.role] ?? 9);
    });

  const handleCopy = async () => {
    const text = buildClubSummaryCopyText({
      nameEn,
      nameBn,
      foundedDate: saved.foundedDate || '',
      address: saved.address || '',
      committeeLines: committeeMembers.map(
        (m) => `${ROLE_META[m.role as ClubRole]?.label || m.role}: ${m.name}`,
      ),
      totalMembers: clubSummaryStats.totalMembers,
      matchesWon: clubSummaryStats.matchesWon,
      tournamentsWon: clubSummaryStats.tournamentsWon,
      socialCount: clubSummaryStats.socialCount,
      awardsCount: clubSummaryStats.awardsCount,
    });
    try {
      await navigator.clipboard.writeText(text);
      onToast('success', 'আমাদের ক্লাবের সারাংশ কপি করা হয়েছে।');
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  const statItems = [
    {
      label: 'সক্রিয় সদস্য',
      value: formatCount(clubSummaryStats.totalMembers, 'bn'),
      suffix: 'জন',
      icon: Users,
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
      iconBg: 'bg-emerald-100 text-emerald-700',
    },
    {
      label: 'জয়ী ম্যাচ',
      value: formatCount(clubSummaryStats.matchesWon, 'bn'),
      suffix: 'টি',
      icon: Trophy,
      bg: 'bg-emerald-50 text-emerald-800 border-emerald-200/70',
      iconBg: 'bg-emerald-100 text-emerald-700',
    },
    {
      label: 'চ্যাম্পিয়ন টুর্নামেন্ট',
      value: formatCount(clubSummaryStats.tournamentsWon, 'bn'),
      suffix: 'টি',
      icon: ShieldCheck,
      bg: 'bg-amber-50 text-amber-900 border-amber-300/70',
      iconBg: 'bg-amber-100 text-amber-700',
    },
    {
      label: 'সামাজিক কাজ',
      value: formatCount(clubSummaryStats.socialCount, 'bn'),
      suffix: 'টি',
      icon: HeartHandshake,
      bg: 'bg-rose-50 text-rose-800 border-rose-200/70',
      iconBg: 'bg-rose-100 text-rose-700',
    },
    {
      label: 'পুরস্কার ও সম্মাননা',
      value: formatCount(clubSummaryStats.awardsCount, 'bn'),
      suffix: 'টি',
      icon: Award,
      bg: 'bg-yellow-50 text-amber-950 border-amber-300/80',
      iconBg: 'bg-amber-200/80 text-amber-800',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/gallery?tab=history"
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ইতিহাসে ফিরুন</span>
        </Link>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-amber-700"
        >
          <Copy className="h-4 w-4" />
          <span>সারাংশ কপি</span>
        </button>
      </div>

      {/* Hero */}
      <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-amber-600 px-5 py-7 text-center text-white shadow-lg shadow-[#065F46]/15">
        <div className="flex flex-col items-center">
          <BrandMark logoUrl={clubLogoUrl} monogram={deriveClubMonogram(nameEn, nameBn)} size="xl" />
          <h1 className="mt-4 break-words text-2xl font-bold leading-snug">
            {nameEn}
          </h1>
          <p className="mt-1 break-words text-base font-medium text-emerald-50">
            {nameBn}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-white/95">
            {saved.foundedDate && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1">
                <Calendar className="h-3.5 w-3.5" />
                <span>প্রতিষ্ঠা: {toBanglaDigits(saved.foundedDate)}</span>
              </span>
            )}
            {saved.address && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1">
                <MapPin className="h-3.5 w-3.5" />
                <span>{saved.address}</span>
              </span>
            )}
          </div>
        </div>
      </section>

      {saved.about && (
        <section className="list-card rounded-[22px] p-5">
          <h2 className="text-sm font-bold text-[#065F46]">আমাদের লক্ষ্য ও পরিচিতি</h2>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#10231C]">
            {saved.about}
          </p>
        </section>
      )}

      {/* Real Computed Stats */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-base font-bold text-[#10231C]">আমাদের অর্জন ও পরিসংখ্যান</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {statItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className={`rounded-[20px] border p-4 ${item.bg}`}
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-2xl ${item.iconBg}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <p className="mt-3 text-2xl font-extrabold tabular-nums">
                  {item.value}{' '}
                  <span className="text-xs font-bold opacity-80">{item.suffix}</span>
                </p>
                <p className="mt-0.5 text-xs font-semibold opacity-90">{item.label}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Current Committee */}
      <section className="list-card rounded-[22px] p-5 space-y-3">
        <h2 className="text-base font-bold text-[#10231C]">বর্তমান কমিটি</h2>
        {committeeMembers.length === 0 ? (
          <p className="text-sm text-[#47635A]">
            কমিটির সদস্যদের তথ্য এখনো সদস্য তালিকায় নির্ধারিত হয়নি।
          </p>
        ) : (
          <div className="space-y-2">
            {committeeMembers.map((m) => {
              const meta = ROLE_META[m.role as ClubRole];
              return (
                <Link
                  key={m.id}
                  to={`/members/${m.id}`}
                  className="tap-scale flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white/85 px-4 py-3 hover:bg-emerald-50/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#10231C]">{m.name}</p>
                    <p className="text-xs text-[#47635A] tabular-nums">{toBanglaDigits(m.memberNumber)}</p>
                  </div>
                  {meta && (
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${meta.badgeBg} ${meta.badgeText}`}
                    >
                      {meta.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pb-2">
        <Link
          to="/gallery?tab=awards"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-5 text-sm font-bold text-amber-900"
        >
          <Award className="h-4 w-4" />
          <span>পুরস্কার ও সম্মাননা</span>
        </Link>
        <Link
          to="/gallery?tab=gallery"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white px-5 text-sm font-bold text-[#10231C]"
        >
          <span>ছবি গ্যালারি</span>
        </Link>
      </div>
    </div>
  );
}
