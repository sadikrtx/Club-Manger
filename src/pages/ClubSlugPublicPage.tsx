import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Award,
  Check,
  Copy,
  Download,
  LogIn,
  MapPin,
  MessageCircle,
  QrCode,
  Share2,
  UserPlus,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { PublicClubFacebookLinks } from '../components/ClubQuickLinks';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import { deriveClubMonogram } from '../lib/clubBranding';
import { BANGLA_MONTHS, toBanglaDigits } from '../lib/format';
import { ROLE_META } from '../lib/roles';
import { buildWhatsAppShareUrl, copyTextSafe } from '../lib/share';
import {
  resolvePublicPageLogo,
  setDynamicHeadBrand,
  withCacheBust,
} from '../lib/publicClubSync';
import {
  AccountStatus,
  COMMITTEE_ROLES,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import {
  CLUB_TYPE_LABELS,
  OWNER_CLUB_ID,
  OWNER_CLUB_SLUG,
  type ClubSlugRecord,
} from '../types/platform';

interface PublicClubSnapshot {
  clubNameBn: string;
  clubNameEn?: string;
  district?: string;
  foundedDate?: string;
  about?: string;
  logoUrl?: string;
  logoVersion?: number;
  coverUrl?: string;
  desktopCoverUrl?: string;
  mobileCoverUrl?: string;
  coverUpdatedAt?: number;
  memberCount?: number;
  clubCode?: string;
  committee?: Array<{ name: string; roleLabel: string; photoUrl?: string }>;
  upcomingEvents?: Array<{ name: string; date: string; place?: string }>;
  notices?: Array<{ title: string; date: string; summary?: string }>;
  gallery?: Array<{ title: string; imageUrl: string }>;
  achievements?: Array<{ title: string; recipientName: string; awardedDate: string }>;
  sponsors?: Array<{ name: string; logoDataUrl?: string }>;
  publicSocialLinks?: { facebookPage?: string; facebookGroup?: string };
}

function parseEventDateBlock(raw: string): { day: string; month: string } | null {
  if (!raw) return null;
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const monthIdx = Math.max(0, Math.min(11, Number(iso[2]) - 1));
    return {
      day: toBanglaDigits(Number(iso[3])),
      month: (BANGLA_MONTHS[monthIdx] || '').slice(0, 6),
    };
  }
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return {
      day: toBanglaDigits(d.getDate()),
      month: (BANGLA_MONTHS[d.getMonth()] || '').slice(0, 6),
    };
  }
  return null;
}

/**
 * Full-width public showcase page (/c/:slug) for ALL clubs.
 * Keeps apply/login/code/QR flows working end-to-end.
 */
export function ClubSlugPublicPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { firebaseUser, profile } = useAuth();
  const { memberships, switchClub } = usePlatform();
  const inviteId = searchParams.get('invite') || '';
  const cleanSlug = slug.trim().toLowerCase();

  const [clubSlugInfo, setClubSlugInfo] = useState<ClubSlugRecord | null>(null);
  const [snapshot, setSnapshot] = useState<PublicClubSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [logoBroken, setLogoBroken] = useState(false);

  const pageUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/c/${cleanSlug}` : `/c/${cleanSlug}`;
  const applyPath = `/c/${cleanSlug}/apply${inviteId ? `?invite=${encodeURIComponent(inviteId)}` : ''}`;
  const loginPath = `/c/${cleanSlug}/login`;

  useEffect(() => {
    setLogoBroken(false);
  }, [snapshot?.logoUrl]);

  useEffect(() => {
    if (!cleanSlug) return;
    let active = true;
    setLoading(true);
    setNotFound(false);

    if (cleanSlug === OWNER_CLUB_SLUG) {
      Promise.all([
        getDoc(doc(db, 'clubSlugs', OWNER_CLUB_SLUG)).catch(() => null),
        getDoc(doc(db, 'publicClubPages', OWNER_CLUB_SLUG)).catch(() => null),
        getDoc(doc(db, 'publicClubInfo', 'main')).catch(() => null),
      ])
        .then(([slugSnap, pubSnap, infoSnap]) => {
          if (!active) return;
          const slugData = slugSnap?.exists() ? (slugSnap.data() as ClubSlugRecord) : null;
          const pubData = pubSnap?.exists() ? (pubSnap.data() as PublicClubSnapshot) : null;
          const infoData = infoSnap?.exists()
            ? (infoSnap.data() as {
                nameBn?: string;
                nameEn?: string;
                applicationIntro?: string;
                hasLogo?: boolean;
                logoDataUrl?: string;
              })
            : null;
          const resolvedLogo = resolvePublicPageLogo({ pubData, infoData, slugData });
          setClubSlugInfo(
            slugData || {
              slug: OWNER_CLUB_SLUG,
              clubId: OWNER_CLUB_ID,
              clubNameBn: pubData?.clubNameBn || infoData?.nameBn || OFFICIAL_CLUB_NAME_BN,
              clubNameEn: pubData?.clubNameEn || infoData?.nameEn || OFFICIAL_CLUB_NAME_EN,
              district: pubData?.district || '',
              clubType: 'student',
              hasLogo: Boolean(resolvedLogo),
              logoDataUrl: resolvedLogo,
              isOwnerClub: true,
              active: true,
            },
          );
          setSnapshot({
            ...(pubData || {}),
            clubNameBn: pubData?.clubNameBn || infoData?.nameBn || slugData?.clubNameBn || OFFICIAL_CLUB_NAME_BN,
            clubNameEn: pubData?.clubNameEn || infoData?.nameEn || slugData?.clubNameEn || OFFICIAL_CLUB_NAME_EN,
            about: pubData?.about ?? infoData?.applicationIntro ?? '',
            logoUrl: resolvedLogo || undefined,
          });
        })
        .catch(() => {
          if (active) setNotFound(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    Promise.all([
      getDoc(doc(db, 'clubSlugs', cleanSlug)),
      getDoc(doc(db, 'publicClubPages', cleanSlug)).catch(() => null),
    ])
      .then(([slugSnap, pubSnap]) => {
        if (!active) return;
        const pubData = pubSnap && pubSnap.exists() ? (pubSnap.data() as PublicClubSnapshot) : null;
        if (!slugSnap.exists()) {
          if (pubData) setSnapshot(pubData);
          setNotFound(true);
        } else {
          const data = slugSnap.data() as ClubSlugRecord;
          if (!data.active) {
            setNotFound(true);
          } else {
            const resolvedLogo = resolvePublicPageLogo({ pubData, slugData: data });
            setClubSlugInfo(data);
            setSnapshot({
              ...(pubData || {}),
              clubNameBn: pubData?.clubNameBn || data.clubNameBn,
              clubNameEn: pubData?.clubNameEn || data.clubNameEn,
              district: pubData?.district || data.district,
              logoUrl: resolvedLogo || undefined,
            });
          }
        }
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cleanSlug]);

  useEffect(() => {
    if (!snapshot && !clubSlugInfo) return;
    const brandTitle = snapshot?.clubNameBn || clubSlugInfo?.clubNameBn || '';
    const brandDesc = snapshot?.about || snapshot?.clubNameEn || clubSlugInfo?.clubNameEn || '';
    const rawLogo = snapshot?.logoUrl || '';
    const bustLogo = withCacheBust(rawLogo, snapshot?.logoVersion);
    setDynamicHeadBrand({
      title: brandTitle,
      description: brandDesc,
      logoUrl: bustLogo || null,
    });
  }, [
    snapshot?.clubNameBn,
    snapshot?.clubNameEn,
    snapshot?.about,
    snapshot?.logoUrl,
    snapshot?.logoVersion,
    clubSlugInfo?.clubNameBn,
    clubSlugInfo?.clubNameEn,
  ]);

  useEffect(() => {
    if (!shareOpen || qrDataUrl) return;
    let active = true;
    setQrError(false);
    void QRCode.toDataURL(pageUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrError(true);
      });
    return () => {
      active = false;
    };
  }, [shareOpen, qrDataUrl, pageUrl]);

  const orderedCommittee = useMemo(() => {
    const roleOrder = COMMITTEE_ROLES.map((r) => (ROLE_META[r]?.label || '').trim());
    return [...(snapshot?.committee || [])]
      .map((m, origIdx) => {
        const rank = roleOrder.indexOf((m.roleLabel || '').trim());
        return { m, origIdx, rank: rank === -1 ? 999 : rank };
      })
      .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.origIdx - b.origIdx))
      .map((x) => x.m);
  }, [snapshot?.committee]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F6F8F7] px-4 py-10">
        <div className="mx-auto max-w-4xl">
          <SkeletonCards count={3} />
        </div>
      </div>
    );
  }

  if (notFound || !clubSlugInfo) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F6F8F7] px-4">
        <div className="w-full max-w-md rounded-2xl border border-[#10231C]/10 bg-white p-6 text-center">
          <h1 className="text-xl font-bold text-[#10231C]">ক্লাবটি পাওয়া যায়নি</h1>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              to="/join"
              className="tap-scale inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#064E3B] px-5 text-sm font-semibold text-white hover:bg-[#053D2E]"
            >
              ক্লাব খুঁজুন
            </Link>
            <Link
              to="/"
              className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F6F8F7]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>হোম</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(pageUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleCopyCode = async () => {
    if (!clubCode) return;
    const ok = await copyTextSafe(clubCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const titleBn = snapshot?.clubNameBn || clubSlugInfo.clubNameBn;
  const titleEn = snapshot?.clubNameEn || clubSlugInfo.clubNameEn;
  const district = snapshot?.district || clubSlugInfo.district;
  const foundedDate = snapshot?.foundedDate || '';
  const memberCount = snapshot?.memberCount ?? clubSlugInfo.memberCount ?? 0;
  const clubCode = snapshot?.clubCode || clubSlugInfo.clubCode || '';
  const clubTypeLabel = CLUB_TYPE_LABELS[clubSlugInfo.clubType] || 'ক্লাব';
  const monogram = deriveClubMonogram(titleEn, titleBn);
  const logoSrc = withCacheBust(snapshot?.logoUrl, snapshot?.logoVersion);
  const showLogoImg = Boolean(logoSrc && !logoBroken);
  const desktopCoverSrc = withCacheBust(
    snapshot?.desktopCoverUrl || snapshot?.coverUrl || snapshot?.mobileCoverUrl,
    snapshot?.coverUpdatedAt,
  );
  const mobileCoverSrc = withCacheBust(
    snapshot?.mobileCoverUrl || snapshot?.coverUrl || snapshot?.desktopCoverUrl,
    snapshot?.coverUpdatedAt,
  );
  const hasAnyCover = Boolean(desktopCoverSrc || mobileCoverSrc);

  const hasApprovedOwnerClubProfile =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const resolvedClubId = clubSlugInfo.clubId || (cleanSlug === OWNER_CLUB_SLUG ? OWNER_CLUB_ID : '');
  const isMemberOfThisClub = Boolean(
    firebaseUser &&
      ((cleanSlug === OWNER_CLUB_SLUG && hasApprovedOwnerClubProfile) ||
        memberships.some(
          (m) =>
            m.status === 'active' &&
            ((resolvedClubId && m.clubId === resolvedClubId) ||
              (m.clubSlug || '').trim().toLowerCase() === cleanSlug),
        )),
  );
  const handleEnterClub = () => {
    const targetId =
      resolvedClubId ||
      memberships.find(
        (m) => m.status === 'active' && (m.clubSlug || '').trim().toLowerCase() === cleanSlug,
      )?.clubId ||
      (cleanSlug === OWNER_CLUB_SLUG ? OWNER_CLUB_ID : '');
    if (targetId) {
      switchClub(targetId);
      navigate(targetId === OWNER_CLUB_ID ? '/home' : '/club-app');
    }
  };

  const presidentLabel = (ROLE_META.president?.label || 'সভাপতি').trim();
  const featuredPresident =
    orderedCommittee.length > 0 && orderedCommittee[0].roleLabel.trim() === presidentLabel
      ? orderedCommittee[0]
      : null;
  const restCommittee = featuredPresident ? orderedCommittee.slice(1) : orderedCommittee;
  const notices = snapshot?.notices || [];
  const upcomingEvents = snapshot?.upcomingEvents || [];
  const gallery = snapshot?.gallery || [];
  const achievements = snapshot?.achievements || [];
  const sponsors = snapshot?.sponsors || [];

  const metaParts: string[] = [];
  if (district) metaParts.push(district);
  if (clubTypeLabel) metaParts.push(clubTypeLabel);
  if (foundedDate) metaParts.push(`প্রতিষ্ঠা ${toBanglaDigits(foundedDate)}`);
  if (memberCount > 0) metaParts.push(`${toBanglaDigits(memberCount)} জন সদস্য`);

  return (
    <div className="flex min-h-dvh flex-col bg-[#F6F8F7] text-[#10231C]">
      {/* Quiet Sticky Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#10231C]/8 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/join"
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#47635A] transition-colors hover:text-[#064E3B]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>অন্য ক্লাব</span>
          </Link>

          {isMemberOfThisClub ? (
            <button
              type="button"
              onClick={handleEnterClub}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-[#064E3B] hover:bg-[#F3F6F5]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>ঢুকুন</span>
            </button>
          ) : (
            <Link
              to={loginPath}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#064E3B] hover:bg-[#F3F6F5]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>সদস্য লগইন</span>
            </Link>
          )}
        </div>
      </header>

      {/* Invite Banner (only when opened via invite link) */}
      {inviteId && (
        <div className="border-b border-[#D4A843]/35 bg-[#FBF7EC] px-4 py-2.5 text-center text-xs font-semibold text-[#5C4410]">
          {isMemberOfThisClub ? (
            <>আপনি ইতিমধ্যেই এই ক্লাবের সদস্য।</>
          ) : (
            <>আপনাকে যোগ দেওয়ার জন্য আমন্ত্রণ জানানো হয়েছে।</>
          )}
        </div>
      )}

      {/* Full-Width Club Hero */}
      <section
        className="relative w-full overflow-hidden border-b-2 border-[#D4A843]/70 bg-[#064E3B] text-white"
      >
        {hasAnyCover ? (
          <>
            {desktopCoverSrc && (
              <img
                src={desktopCoverSrc}
                alt={titleBn}
                className="absolute inset-0 hidden h-full w-full object-cover sm:block"
              />
            )}
            {mobileCoverSrc && (
              <img
                src={mobileCoverSrc}
                alt={titleBn}
                className="absolute inset-0 block h-full w-full object-cover sm:hidden"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#042A20]/90 via-[#064E3B]/68 to-[#064E3B]/35"
            />
          </>
        ) : showLogoImg && logoSrc ? (
          <img
            src={logoSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 select-none rounded-full object-cover opacity-[0.08] grayscale sm:h-72 sm:w-72"
          />
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 select-none text-[160px] font-black leading-none tracking-tighter text-white/[0.045] sm:text-[220px]"
          >
            {monogram}
          </div>
        )}

        <div className="relative mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-end sm:gap-6">
            {/* Real Club Logo (or crisp monogram frame) */}
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-[#D4A843]/70 bg-white shadow-md sm:h-24 sm:w-24">
              {showLogoImg && logoSrc ? (
                <img
                  src={logoSrc}
                  alt={titleBn}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoBroken(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#053D2E] text-xl font-black tracking-tight text-[#E8C97A] sm:text-2xl">
                  {monogram}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
                {titleBn}
              </h1>
              {titleEn && titleEn.trim().toLowerCase() !== titleBn.trim().toLowerCase() && (
                <p className="mt-1 text-xs font-medium text-white/75 sm:text-sm">
                  {titleEn}
                </p>
              )}

              {metaParts.length > 0 && (
                <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#F5E7BE] sm:text-sm">
                  {metaParts.map((part, idx) => (
                    <span key={part} className="inline-flex items-center gap-2">
                      {idx > 0 && <span aria-hidden="true" className="text-[#D4A843]">·</span>}
                      <span>{part}</span>
                    </span>
                  ))}
                </p>
              )}

              {snapshot?.about && (
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/90">
                  {snapshot.about}
                </p>
              )}

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                {isMemberOfThisClub ? (
                  <button
                    type="button"
                    onClick={handleEnterClub}
                    className="tap-scale inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4A843] px-5 text-sm font-bold text-[#042A20] hover:bg-[#E0B95A] sm:w-auto"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>ঢুকুন</span>
                  </button>
                ) : (
                  <Link
                    to={applyPath}
                    className="tap-scale inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4A843] px-5 text-sm font-bold text-[#042A20] hover:bg-[#E0B95A] sm:w-auto"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>সদস্য হতে আবেদন করুন</span>
                  </Link>
                )}

                <div className="flex items-center gap-2 sm:flex-nowrap">
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    aria-label="শেয়ার ও QR কোড"
                    title="শেয়ার ও QR কোড"
                    className="tap-scale inline-flex h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20 sm:flex-none"
                  >
                    <QrCode className="h-4 w-4 shrink-0" />
                    <span>কোড ও QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    aria-label="লিংক কপি"
                    title="লিংক কপি"
                    className="tap-scale inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white hover:bg-white/20"
                  >
                    {copiedLink ? <Check className="h-4 w-4 text-[#E8C97A]" /> : <Share2 className="h-4 w-4" />}
                  </button>

                  <a
                    href={buildWhatsAppShareUrl(`${titleBn}: ${pageUrl}`)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="WhatsApp শেয়ার"
                    title="WhatsApp শেয়ার"
                    className="tap-scale inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white hover:bg-white/20"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-7 sm:px-6 sm:py-10">
        {/* Committee Section — Featured President + Clean Photo Grid */}
        {orderedCommittee.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#10231C]/10 pb-2.5">
              <h2 className="text-lg font-bold text-[#10231C]">কার্যনির্বাহী কমিটি</h2>
              <span className="text-xs font-semibold tabular-nums text-[#47635A]">
                {toBanglaDigits(orderedCommittee.length)} জন
              </span>
            </div>

            {featuredPresident && (
              <div className="flex items-center gap-4 rounded-2xl border border-[#D4A843]/45 bg-white p-4 sm:p-5">
                {featuredPresident.photoUrl ? (
                  <img
                    src={featuredPresident.photoUrl}
                    alt={featuredPresident.name}
                    className="h-20 w-20 shrink-0 rounded-2xl border border-[#D4A843]/40 object-cover sm:h-24 sm:w-24"
                  />
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#064E3B] text-2xl font-bold text-[#E8C97A] sm:h-24 sm:w-24">
                    {(featuredPresident.name[0] || '?').toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#9A7119]">
                    {featuredPresident.roleLabel}
                  </p>
                  <p className="mt-0.5 truncate text-lg font-bold text-[#10231C] sm:text-xl">
                    {featuredPresident.name}
                  </p>
                </div>
              </div>
            )}

            {restCommittee.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
                {restCommittee.map((m, idx) => (
                  <div
                    key={`${m.name}_${m.roleLabel}_${idx}`}
                    className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-white"
                  >
                    <div className="aspect-[4/3] w-full bg-[#EDF2F0]">
                      {m.photoUrl ? (
                        <img
                          src={m.photoUrl}
                          alt={m.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-[#064E3B]/70">
                          {(m.name[0] || '?').toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="truncate text-sm font-bold text-[#10231C]">{m.name}</p>
                      <p className="mt-0.5 truncate text-xs font-medium text-[#065F46]">
                        {m.roleLabel}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Notices & Upcoming Events — Editorial 2-column grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
          <section className="rounded-2xl border border-[#10231C]/10 bg-white p-5">
            <div className="flex items-baseline justify-between border-b border-[#10231C]/8 pb-2.5">
              <h2 className="text-base font-bold text-[#10231C]">সাম্প্রতিক নোটিশ</h2>
              {notices.length > 0 && (
                <span className="text-xs font-semibold tabular-nums text-[#47635A]">
                  {toBanglaDigits(notices.length)}
                </span>
              )}
            </div>
            {notices.length > 0 ? (
              <div className="divide-y divide-[#10231C]/8">
                {notices.map((n, idx) => (
                  <article key={`${n.title}_${idx}`} className="py-3 first:pt-3 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#10231C]">{n.title}</h3>
                      {n.date && (
                        <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#47635A]">
                          {n.date}
                        </span>
                      )}
                    </div>
                    {n.summary && (
                      <p className="mt-1 text-xs leading-relaxed text-[#47635A]">{n.summary}</p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="pt-3 text-xs text-[#47635A]">কোনো নোটিশ নেই</p>
            )}
          </section>

          <section className="rounded-2xl border border-[#10231C]/10 bg-white p-5">
            <div className="flex items-baseline justify-between border-b border-[#10231C]/8 pb-2.5">
              <h2 className="text-base font-bold text-[#10231C]">আসন্ন অনুষ্ঠান</h2>
              {upcomingEvents.length > 0 && (
                <span className="text-xs font-semibold tabular-nums text-[#47635A]">
                  {toBanglaDigits(upcomingEvents.length)}
                </span>
              )}
            </div>
            {upcomingEvents.length > 0 ? (
              <div className="divide-y divide-[#10231C]/8">
                {upcomingEvents.map((ev, idx) => {
                  const block = parseEventDateBlock(ev.date);
                  return (
                    <article
                      key={`${ev.name}_${idx}`}
                      className="flex items-center gap-3.5 py-3 first:pt-3 last:pb-0"
                    >
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[#D4A843]/40 bg-[#064E3B] text-white">
                        {block ? (
                          <>
                            <span className="text-sm font-bold leading-none tabular-nums">
                              {block.day}
                            </span>
                            <span className="mt-0.5 text-[9px] font-medium text-[#F5E7BE]">
                              {block.month}
                            </span>
                          </>
                        ) : (
                          <span className="text-[10px] font-bold">তারিখ</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-[#10231C]">{ev.name}</h3>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#47635A]">
                          {!block && ev.date && <span>{ev.date}</span>}
                          {ev.place && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="h-3 w-3 shrink-0 text-[#065F46]" />
                              {ev.place}
                            </span>
                          )}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="pt-3 text-xs text-[#47635A]">কোনো আসন্ন অনুষ্ঠান নেই</p>
            )}
          </section>
        </div>

        {/* Gallery Strip */}
        {gallery.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-baseline justify-between border-b border-[#10231C]/10 pb-2.5">
              <h2 className="text-lg font-bold text-[#10231C]">গ্যালারি</h2>
              <span className="text-xs font-semibold tabular-nums text-[#47635A]">
                {toBanglaDigits(gallery.length)} ছবি
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {gallery.slice(0, 8).map((g, idx) => (
                <figure
                  key={`${g.title}_${idx}`}
                  className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-white"
                >
                  <img
                    src={g.imageUrl}
                    alt={g.title}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  {g.title && (
                    <figcaption className="truncate px-2.5 py-2 text-[11px] font-medium text-[#10231C]">
                      {g.title}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* Achievements */}
        {achievements.length > 0 && (
          <section className="rounded-2xl border border-[#10231C]/10 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-[#10231C]/8 pb-2.5">
              <Award className="h-4 w-4 text-[#B88A24]" />
              <h2 className="text-base font-bold text-[#10231C]">অর্জন ও সম্মাননা</h2>
            </div>
            <div className="grid grid-cols-1 gap-x-6 divide-y divide-[#10231C]/8 sm:grid-cols-2 sm:divide-y-0">
              {achievements.map((aw, idx) => (
                <div
                  key={`${aw.title}_${idx}`}
                  className="py-2.5 sm:border-b sm:border-[#10231C]/8 sm:last:border-b-0"
                >
                  <p className="text-sm font-bold text-[#10231C]">{aw.title}</p>
                  <p className="mt-0.5 text-xs text-[#47635A]">
                    {aw.recipientName}
                    {aw.awardedDate ? ` · ${aw.awardedDate}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Sponsors */}
        {sponsors.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#47635A]">সহযোগী স্পন্সর</h2>
            <div className="flex flex-wrap items-center gap-4">
              {sponsors.map((sp, idx) => (
                <div
                  key={`${sp.name}_${idx}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3.5 py-2 text-xs font-semibold text-[#10231C]"
                >
                  {sp.logoDataUrl && (
                    <img src={sp.logoDataUrl} alt={sp.name} className="h-5 w-5 rounded object-cover" />
                  )}
                  <span>{sp.name}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Full-Width Footer */}
      <footer className="mt-auto w-full border-t border-[#10231C]/10 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#10231C]">{titleBn}</p>
            {district && <p className="text-xs text-[#47635A]">{district}</p>}
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <PublicClubFacebookLinks links={snapshot?.publicSocialLinks} />
            <p className="text-[11px] font-medium text-[#47635A]">Developed by XADIK</p>
          </div>
        </div>
      </footer>

      {/* Share, Join Code & QR Dialog */}
      <BottomSheet open={shareOpen} onClose={() => setShareOpen(false)} title="ক্লাব কোড ও QR">
        <div className="space-y-4 text-center">
          {clubCode && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4A843]/50 bg-[#FBF7EC] px-4 py-3 text-left">
              <div>
                <p className="text-[11px] font-semibold text-[#7A5B14]">ক্লাব কোড</p>
                <p className="font-mono text-2xl font-extrabold tracking-widest text-[#064E3B]">
                  {clubCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#064E3B] px-3 text-xs font-semibold text-white hover:bg-[#053D2E]"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? 'কপি হয়েছে' : 'কপি'}</span>
              </button>
            </div>
          )}

          <div className="mx-auto flex w-full max-w-[260px] flex-col items-center rounded-2xl border border-[#10231C]/10 bg-white p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="ক্লাব QR কোড"
                className="aspect-square w-full max-w-[200px] rounded-xl object-contain"
              />
            ) : qrError ? (
              <div className="flex aspect-square w-full max-w-[200px] flex-col items-center justify-center gap-2 rounded-xl bg-rose-50 p-4 text-xs text-rose-700">
                <span>QR তৈরি করা যায়নি</span>
                <button
                  type="button"
                  onClick={() => {
                    setQrError(false);
                    setQrDataUrl('');
                  }}
                  className="rounded-lg bg-white px-3 py-1.5 font-semibold text-rose-800"
                >
                  আবার চেষ্টা করুন
                </button>
              </div>
            ) : (
              <div className="flex aspect-square w-full max-w-[200px] items-center justify-center rounded-xl bg-[#F3F6F5] text-xs text-[#47635A]">
                তৈরি হচ্ছে…
              </div>
            )}
            <p className="mt-2.5 w-full truncate text-[11px] text-[#47635A]">{pageUrl}</p>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`${cleanSlug}-qr.png`}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#064E3B] px-4 text-xs font-semibold text-white hover:bg-[#053D2E]"
              >
                <Download className="h-4 w-4" />
                <span>QR ডাউনলোড</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <Copy className="h-4 w-4 text-[#064E3B]" />
              <span>{copiedLink ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
            </button>
            <a
              href={buildWhatsAppShareUrl(`${titleBn}: ${pageUrl}`)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <MessageCircle className="h-4 w-4 text-[#065F46]" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
