import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Award,
  Bell,
  CalendarHeart,
  Copy,
  Download,
  Hash,
  Images,
  LogIn,
  MapPin,
  MessageCircle,
  QrCode,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { BottomSheet } from '../components/BottomSheet';
import { PublicClubFacebookLinks } from '../components/ClubQuickLinks';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import { deriveClubMonogram } from '../lib/clubBranding';
import { toBanglaDigits } from '../lib/format';
import { ROLE_META } from '../lib/roles';
import { buildWhatsAppShareUrl, copyTextSafe } from '../lib/share';
import { AccountStatus, COMMITTEE_ROLES, OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import { CLUB_TYPE_LABELS, OWNER_CLUB_ID, OWNER_CLUB_SLUG, type ClubSlugRecord } from '../types/platform';

interface PublicClubSnapshot {
  clubNameBn: string;
  clubNameEn?: string;
  district?: string;
  about?: string;
  logoUrl?: string;
  coverUrl?: string;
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

/**
 * Pure per-club public showcase page (/c/:slug) for ALL clubs (including owner club).
 * Shows club info, logo, district, member count, committee intro, events, gallery, QR.
 * Primary CTA links to /c/:slug/apply (no duplicated inline application form).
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

  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState(false);
  const [copied, setCopied] = useState(false);

  const pageUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/c/${cleanSlug}` : `/c/${cleanSlug}`;
  const applyPath = `/c/${cleanSlug}/apply${inviteId ? `?invite=${encodeURIComponent(inviteId)}` : ''}`;
  const loginPath = `/c/${cleanSlug}/login`;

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
          setClubSlugInfo(
            slugData || {
              slug: OWNER_CLUB_SLUG,
              clubId: OWNER_CLUB_ID,
              clubNameBn: infoData?.nameBn || OFFICIAL_CLUB_NAME_BN,
              clubNameEn: infoData?.nameEn || OFFICIAL_CLUB_NAME_EN,
              district: '',
              clubType: 'student',
              hasLogo: Boolean(infoData?.hasLogo),
              isOwnerClub: true,
              active: true,
            },
          );
          setSnapshot(
            pubData || {
              clubNameBn: infoData?.nameBn || OFFICIAL_CLUB_NAME_BN,
              clubNameEn: infoData?.nameEn || OFFICIAL_CLUB_NAME_EN,
              about: infoData?.applicationIntro || '',
              logoUrl: infoData?.hasLogo ? infoData.logoDataUrl : undefined,
            },
          );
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
        if (pubSnap && pubSnap.exists()) {
          setSnapshot(pubSnap.data() as PublicClubSnapshot);
        }
        if (!slugSnap.exists()) {
          setNotFound(true);
        } else {
          const data = slugSnap.data() as ClubSlugRecord;
          if (!data.active) setNotFound(true);
          else setClubSlugInfo(data);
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
    if (!qrOpen || qrDataUrl) return;
    let active = true;
    setQrError(false);
    void QRCode.toDataURL(pageUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#065F46', light: '#FFFFFF' },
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
  }, [qrOpen, qrDataUrl, pageUrl]);

  if (loading) {
    return (
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-lg items-center px-4 py-8">
        <div className="w-full">
          <SkeletonCards count={2} />
        </div>
      </div>
    );
  }

  if (notFound || !clubSlugInfo) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="glass-surface w-full max-w-md rounded-[24px] p-6 text-center">
          <h1 className="text-xl font-bold text-[#10231C]">ক্লাবটি পাওয়া যায়নি</h1>
          <p className="mt-2 text-sm text-[#47635A]">
            লিংকটি সঠিক নয় অথবা ক্লাবটি বর্তমানে বন্ধ আছে।
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              to="/join"
              className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
            >
              ক্লাব খুঁজুন
            </Link>
            <Link
              to="/"
              className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>হোম</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleCopy = async () => {
    const ok = await copyTextSafe(pageUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const titleBn = snapshot?.clubNameBn || clubSlugInfo.clubNameBn;
  const titleEn = snapshot?.clubNameEn || clubSlugInfo.clubNameEn;
  const district = snapshot?.district || clubSlugInfo.district;
  const memberCount = snapshot?.memberCount ?? clubSlugInfo.memberCount ?? 0;
  const clubCode = snapshot?.clubCode || clubSlugInfo.clubCode || '';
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
      memberships.find((m) => m.status === 'active' && (m.clubSlug || '').trim().toLowerCase() === cleanSlug)?.clubId ||
      (cleanSlug === OWNER_CLUB_SLUG ? OWNER_CLUB_ID : '');
    if (targetId) {
      switchClub(targetId);
      navigate(targetId === OWNER_CLUB_ID ? '/home' : '/club-app');
    }
  };

  return (
    <AuthDesktopShell
      wideForm
      clubNameBn={titleBn}
      clubNameEn={titleEn}
      logoUrl={snapshot?.logoUrl || null}
      tagline={`${district} · ${CLUB_TYPE_LABELS[clubSlugInfo.clubType] || 'ক্লাব'}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <Link
            to="/join"
            className="inline-flex items-center gap-1 font-semibold text-[#47635A] hover:text-[#059669]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>অন্য ক্লাব খুঁজুন</span>
          </Link>
          {isMemberOfThisClub ? (
            <button
              type="button"
              onClick={handleEnterClub}
              className="inline-flex items-center gap-1 font-bold text-[#059669] hover:underline"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>ঢুকুন</span>
            </button>
          ) : (
            <Link to={loginPath} className="inline-flex items-center gap-1 font-bold text-[#059669] hover:underline">
              <LogIn className="h-3.5 w-3.5" />
              <span>সদস্য লগইন</span>
            </Link>
          )}
        </div>

        {inviteId && (
          <div className="rounded-2xl border border-[#059669]/25 bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-[#065F46]">
            {isMemberOfThisClub ? (
              <>
                আপনি ইতিমধ্যেই <strong>{titleBn}</strong>-এর সদস্য। নিচের &ldquo;ঢুকুন&rdquo; বোতামে ট্যাপ করে ক্লাবে প্রবেশ করুন।
              </>
            ) : (
              <>
                আপনাকে <strong>{titleBn}</strong>-এ যোগ দেওয়ার জন্য আমন্ত্রণ জানানো হয়েছে। নিচের &ldquo;সদস্য আবেদন&rdquo; বোতামে ট্যাপ করুন।
              </>
            )}
          </div>
        )}

        {/* Club Hero Showcase Card */}
        <section className="glass-surface overflow-hidden rounded-[24px] text-center">
          {snapshot?.coverUrl && (
            <img src={snapshot.coverUrl} alt={titleBn} className="h-44 w-full object-cover" />
          )}
          <div className="space-y-4 p-5 sm:p-8">
            <div className="flex flex-col items-center">
              <BrandMark
                logoUrl={snapshot?.logoUrl}
                monogram={deriveClubMonogram(titleEn, titleBn)}
                size="lg"
              />
              <h1 className="mt-3 text-2xl font-bold text-[#065F46] sm:text-3xl">{titleBn}</h1>
              <p className="mt-0.5 text-xs font-medium text-[#47635A]">{titleEn}</p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-[#47635A]">
                {district && (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-[#F3F6F5] px-3 py-1">
                    <MapPin className="h-3.5 w-3.5 text-[#059669]" />
                    {district}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-xl bg-[#F3F6F5] px-3 py-1">
                  {CLUB_TYPE_LABELS[clubSlugInfo.clubType] || 'ক্লাব'}
                </span>
                {memberCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-[#ECFDF5] px-3 py-1 text-[#065F46] tabular-nums">
                    <Users className="h-3.5 w-3.5" />
                    {toBanglaDigits(memberCount)} জন সদস্য
                  </span>
                )}
                {clubCode && (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-[#F3F6F5] px-3 py-1 font-mono text-[#065F46]">
                    <Hash className="h-3.5 w-3.5" />
                    {clubCode}
                  </span>
                )}
              </div>

              {snapshot?.about && (
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#10231C]">
                  {snapshot.about}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
              {isMemberOfThisClub ? (
                <button
                  type="button"
                  onClick={handleEnterClub}
                  className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-7 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>ঢুকুন</span>
                </button>
              ) : (
                <>
                  <Link
                    to={applyPath}
                    className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>সদস্য আবেদন করুন</span>
                  </Link>
                  <Link
                    to={loginPath}
                    className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
                  >
                    <LogIn className="h-4 w-4 text-[#059669]" />
                    <span>ইতিমধ্যেই সদস্য? লগইন</span>
                  </Link>
                </>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2 border-t border-[#10231C]/8 pt-4">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#065F46] hover:bg-emerald-50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copied ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
              </button>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#065F46] hover:bg-emerald-50"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>QR কোড</span>
              </button>
              <a
                href={buildWhatsAppShareUrl(`${titleBn}-এর পাবলিক পেজ ও সদস্য আবেদন: ${pageUrl}`)}
                target="_blank"
                rel="noreferrer"
                className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#065F46] hover:bg-emerald-50"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>

            <PublicClubFacebookLinks links={snapshot?.publicSocialLinks} />
          </div>
        </section>

        {/* Public Committee (Name, Role, Photo ONLY) */}
        {(() => {
          const roleOrder = COMMITTEE_ROLES.map((r) => (ROLE_META[r]?.label || '').trim());
          const orderedCommittee = [...(snapshot?.committee || [])]
            .map((m, origIdx) => {
              const rank = roleOrder.indexOf((m.roleLabel || '').trim());
              return { m, origIdx, rank: rank === -1 ? 999 : rank };
            })
            .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.origIdx - b.origIdx))
            .map((x) => x.m);
          if (orderedCommittee.length === 0) return null;
          return (
            <section className="glass-surface space-y-3 rounded-[24px] p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-[#059669]" />
                  <h2 className="text-base font-bold text-[#10231C]">
                    কমিটি পরিচিতি ({toBanglaDigits(orderedCommittee.length)})
                  </h2>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {orderedCommittee.map((m, idx) => (
                  <div
                    key={`${m.name}_${m.roleLabel}_${idx}`}
                    className="flex items-center gap-3 rounded-2xl border border-[#10231C]/8 bg-white/80 p-3"
                  >
                    {m.photoUrl ? (
                      <img src={m.photoUrl} alt={m.name} className="h-11 w-11 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-[#065F46]">
                        {(m.name[0] || '?').toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#10231C]">{m.name}</p>
                      <p className="text-xs font-semibold text-[#065F46]">{m.roleLabel}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* Public Notices */}
        <section className="glass-surface space-y-3 rounded-[24px] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">পাবলিক নোটিশ</h2>
            </div>
            {snapshot?.notices && snapshot.notices.length > 0 && (
              <span className="text-xs font-bold text-[#065F46]">
                {toBanglaDigits(snapshot.notices.length)} টি
              </span>
            )}
          </div>
          {snapshot?.notices && snapshot.notices.length > 0 ? (
            <div className="space-y-2">
              {snapshot.notices.map((n, idx) => (
                <div key={`${n.title}_${idx}`} className="rounded-2xl border border-[#10231C]/8 bg-white/85 p-3.5">
                  <p className="text-sm font-bold text-[#10231C]">{n.title}</p>
                  {n.date && <p className="mt-0.5 text-[11px] font-semibold text-[#059669]">{n.date}</p>}
                  {n.summary && <p className="mt-1 text-xs leading-relaxed text-[#47635A]">{n.summary}</p>}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#10231C]/15 bg-white/60 px-4 py-6 text-center">
              <Bell className="mx-auto h-6 w-6 text-[#059669]/60" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">এখনো কোনো পাবলিক নোটিশ নেই</p>
              <p className="mt-0.5 text-xs text-[#47635A]">
                ক্লাব কর্তৃপক্ষ নতুন পাবলিক নোটিশ প্রকাশ করলে এখানে দেখা যাবে।
              </p>
            </div>
          )}
        </section>

        {/* Upcoming Events */}
        <section className="glass-surface space-y-3 rounded-[24px] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarHeart className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">আসন্ন অনুষ্ঠান</h2>
            </div>
            {snapshot?.upcomingEvents && snapshot.upcomingEvents.length > 0 && (
              <span className="text-xs font-bold text-[#065F46]">
                {toBanglaDigits(snapshot.upcomingEvents.length)} টি
              </span>
            )}
          </div>
          {snapshot?.upcomingEvents && snapshot.upcomingEvents.length > 0 ? (
            <div className="space-y-2">
              {snapshot.upcomingEvents.map((ev, idx) => (
                <div key={`${ev.name}_${idx}`} className="rounded-2xl border border-[#10231C]/8 bg-white/80 p-3.5">
                  <p className="text-sm font-bold text-[#10231C]">{ev.name}</p>
                  <p className="text-xs text-[#47635A]">
                    {ev.date}
                    {ev.place ? ` · ${ev.place}` : ''}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#10231C]/15 bg-white/60 px-4 py-6 text-center">
              <CalendarHeart className="mx-auto h-6 w-6 text-[#059669]/60" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">এখনো কোনো আসন্ন অনুষ্ঠান নেই</p>
              <p className="mt-0.5 text-xs text-[#47635A]">
                ক্লাবের নতুন ইভেন্ট বা আয়োজনের তারিখ নির্ধারিত হলে এখানে প্রদর্শিত হবে।
              </p>
            </div>
          )}
        </section>

        {/* Gallery Highlights */}
        {snapshot?.gallery && snapshot.gallery.length > 0 && (
          <section className="glass-surface space-y-3 rounded-[24px] p-5">
            <div className="flex items-center gap-2">
              <Images className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">গ্যালারি ঝলক</h2>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {snapshot.gallery.slice(0, 6).map((g, idx) => (
                <div key={`${g.title}_${idx}`} className="overflow-hidden rounded-2xl border border-[#10231C]/8 bg-white">
                  <img src={g.imageUrl} alt={g.title} className="h-28 w-full object-cover" />
                  {g.title && (
                    <p className="truncate px-2.5 py-1.5 text-[11px] font-semibold text-[#10231C]">
                      {g.title}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Achievements & Sponsors */}
        {snapshot?.achievements && snapshot.achievements.length > 0 && (
          <section className="glass-surface space-y-3 rounded-[24px] p-5">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">অর্জন ও সম্মাননা</h2>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {snapshot.achievements.map((aw, idx) => (
                <div key={`${aw.title}_${idx}`} className="rounded-2xl border border-[#10231C]/8 bg-white/80 p-3">
                  <p className="text-sm font-bold text-[#10231C]">{aw.title}</p>
                  <p className="text-xs text-[#47635A]">
                    {aw.recipientName}
                    {aw.awardedDate ? ` · ${aw.awardedDate}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {snapshot?.sponsors && snapshot.sponsors.length > 0 && (
          <section className="glass-surface space-y-3 rounded-[24px] p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">সহযোগী স্পন্সর</h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {snapshot.sponsors.map((sp, idx) => (
                <div
                  key={`${sp.name}_${idx}`}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#10231C]/10 bg-white px-3.5 py-2 text-xs font-bold text-[#10231C]"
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
      </div>

      <BottomSheet open={qrOpen} onClose={() => setQrOpen(false)} title="পাবলিক পেজ QR" subtitle={titleBn}>
        <div className="space-y-4 text-center">
          <div className="mx-auto flex w-full max-w-[290px] flex-col items-center rounded-3xl border border-[#059669]/20 bg-white p-4 shadow-sm sm:p-5">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="ক্লাব QR কোড"
                className="aspect-square w-full max-w-[220px] rounded-xl object-contain"
              />
            ) : qrError ? (
              <div className="flex aspect-square w-full max-w-[220px] flex-col items-center justify-center gap-2 rounded-xl bg-rose-50 p-4 text-xs text-rose-700">
                <span>QR তৈরি করা যায়নি।</span>
                <button
                  type="button"
                  onClick={() => {
                    setQrError(false);
                    setQrDataUrl('');
                  }}
                  className="rounded-lg bg-white px-3 py-1.5 font-bold text-rose-800 shadow-xs"
                >
                  আবার চেষ্টা করুন
                </button>
              </div>
            ) : (
              <div className="flex aspect-square w-full max-w-[220px] items-center justify-center rounded-xl bg-emerald-50 text-xs text-[#47635A]">
                QR তৈরি হচ্ছে…
              </div>
            )}
            <p className="mt-2.5 w-full truncate text-xs text-[#47635A]">{pageUrl}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`${cleanSlug}-qr.png`}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
              >
                <Download className="h-4 w-4" />
                <span>QR ডাউনলোড</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#059669]/25 bg-emerald-50 px-5 text-sm font-bold text-[#065F46]"
            >
              <Copy className="h-4 w-4" />
              <span>{copied ? 'লিংক কপি হয়েছে' : 'লিংক কপি'}</span>
            </button>
          </div>
        </div>
      </BottomSheet>
    </AuthDesktopShell>
  );
}
