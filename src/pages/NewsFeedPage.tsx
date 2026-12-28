import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Newspaper } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { ClubFeedView } from '../components/ClubFeedView';
import { XadikFooter } from '../components/XadikFooter';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { buildOwnerMonthlyReport } from '../lib/clubFeed';
import { AccountStatus } from '../types/club';
import { OWNER_CLUB_ID, OWNER_CLUB_SLUG } from '../types/platform';

function OwnerFeedReportBridge({
  clubId,
  clubNameBn,
  clubSlug,
  clubLogoUrl,
  userRole,
  isSuperAdmin,
}: {
  clubId: string;
  clubNameBn: string;
  clubSlug: string;
  clubLogoUrl: string;
  userRole: string;
  isSuperAdmin: boolean;
}) {
  const { funds, entries, chandaLedgers, chandaSettings } = useFinance();
  const { members } = useMembers();

  const buildMonthlyReport = useCallback(
    (month: string) =>
      buildOwnerMonthlyReport(
        month,
        funds,
        entries,
        members,
        chandaLedgers,
        chandaSettings?.amount ?? 0,
      ),
    [funds, entries, members, chandaLedgers, chandaSettings?.amount],
  );

  return (
    <ClubFeedView
      clubId={clubId}
      clubNameBn={clubNameBn}
      clubSlug={clubSlug}
      clubLogoUrl={clubLogoUrl}
      userRole={userRole}
      isSuperAdmin={isSuperAdmin}
      buildMonthlyReport={buildMonthlyReport}
    />
  );
}

export function NewsFeedPage({ standalone = false }: { standalone?: boolean }) {
  const { profile, clubProfile, clubLogoUrl } = useAuth();
  const {
    activeClub,
    activeClubId,
    activeMembership,
    isOwnerClubActive,
    isSuperAdmin,
    platformSettings,
    platformLogoUrl,
  } = usePlatform();

  const isApprovedOwnerMember =
    profile?.status === AccountStatus.APPROVED && Boolean(profile?.role);

  const feedClubId = isOwnerClubActive && isApprovedOwnerMember
    ? OWNER_CLUB_ID
    : activeClubId && activeClub
      ? activeClub.id
      : isApprovedOwnerMember
        ? OWNER_CLUB_ID
        : '';

  const feedClubName = feedClubId === OWNER_CLUB_ID
    ? clubProfile?.nameBn || ''
    : activeClub?.nameBn || '';

  const feedClubSlug = feedClubId === OWNER_CLUB_ID
    ? OWNER_CLUB_SLUG
    : activeClub?.slug || '';

  const feedClubLogo = feedClubId === OWNER_CLUB_ID
    ? clubLogoUrl || ''
    : activeClub?.logoDataUrl || '';

  const feedRole = feedClubId === OWNER_CLUB_ID
    ? profile?.role || ''
    : activeMembership?.role || '';

  const content = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200">
            <Newspaper className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#10231C] dark:text-white">
              নিউজ ফিড
            </h1>
            <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
              ক্লাবের সর্বশেষ কার্যক্রম, মাসিক রিপোর্ট ও আপডেট
            </p>
          </div>
        </div>
      </div>

      {!standalone && feedClubId === OWNER_CLUB_ID ? (
        <OwnerFeedReportBridge
          clubId={feedClubId}
          clubNameBn={feedClubName}
          clubSlug={feedClubSlug}
          clubLogoUrl={feedClubLogo}
          userRole={feedRole}
          isSuperAdmin={isSuperAdmin}
        />
      ) : (
        <ClubFeedView
          clubId={feedClubId}
          clubNameBn={feedClubName}
          clubSlug={feedClubSlug}
          clubLogoUrl={feedClubLogo}
          userRole={feedRole}
          isSuperAdmin={isSuperAdmin}
        />
      )}
    </div>
  );

  if (!standalone) {
    return content;
  }

  return (
    <div className="min-h-dvh bg-[#F4F8F6] text-[#10231C] dark:bg-[#06130E] dark:text-emerald-50">
      <header className="sticky top-0 z-30 border-b border-[#10231C]/10 bg-white/90 backdrop-blur-md dark:border-emerald-200/12 dark:bg-[#091A14]/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/portal" className="inline-flex items-center gap-2 text-xs font-bold text-[#065F46] dark:text-emerald-300">
            <ArrowLeft className="h-4 w-4" />
            <span>পোর্টাল</span>
          </Link>
          <div className="flex items-center gap-2">
            <BrandMark logoUrl={platformLogoUrl} monogram="CM" size="sm" className="!h-8 !w-8" />
            <span className="text-xs font-bold text-[#10231C] dark:text-white">
              {platformSettings.appName}
            </span>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        {content}
        <XadikFooter className="mt-10" />
      </main>
    </div>
  );
}
