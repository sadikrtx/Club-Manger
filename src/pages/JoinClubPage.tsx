import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowRight,
  CheckCircle2,
  Hash,
  Link2,
  LogIn,
  QrCode,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthErrorAlert,
  AuthGateCard,
  AuthGateHeader,
  AuthPrimaryButton,
  IconInputField,
} from '../components/AuthDesktopShell';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { SearchHighlightText } from '../components/SearchHighlightText';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import { resolvePublicPageLogo } from '../lib/publicClubSync';
import { buildClubSearchTerms, buildDistrictSearchTerms, matchesAllWords } from '../lib/search';
import { AccountStatus } from '../types/club';
import { ALL_BD_DISTRICTS } from '../types/features2';
import {
  CLUB_TYPE_LABELS,
  OWNER_CLUB_ID,
  OWNER_CLUB_SLUG,
  parseClubJoinInput,
  type ClubCodeRecord,
  type ClubSlugRecord,
} from '../types/platform';

type JoinTab = 'search' | 'code' | 'link' | 'qr';

const JOIN_TABS: Array<{ key: JoinTab; label: string; Icon: typeof Search }> = [
  { key: 'search', label: 'খুঁজুন', Icon: Search },
  { key: 'code', label: 'কোড', Icon: Hash },
  { key: 'link', label: 'লিংক', Icon: Link2 },
  { key: 'qr', label: 'QR', Icon: QrCode },
];

const SLIDE_POS: Record<JoinTab, string> = {
  search: 'translate-x-0',
  code: 'translate-x-full',
  link: 'translate-x-[200%]',
  qr: 'translate-x-[300%]',
};

export function JoinClubPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { firebaseUser, profile } = useAuth();
  const { platformSettings, platformLogoUrl, memberships, switchClub } = usePlatform();

  const hasApprovedOwnerClubProfile =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);

  const memberClubIds = useMemo(() => {
    const s = new Set<string>();
    for (const m of memberships) {
      if (m.status === 'active' && m.clubId) s.add(m.clubId);
    }
    if (hasApprovedOwnerClubProfile) s.add(OWNER_CLUB_ID);
    return s;
  }, [memberships, hasApprovedOwnerClubProfile]);

  const memberSlugs = useMemo(() => {
    const s = new Set<string>();
    for (const m of memberships) {
      if (m.status === 'active' && m.clubSlug) s.add(m.clubSlug.trim().toLowerCase());
    }
    if (hasApprovedOwnerClubProfile) s.add(OWNER_CLUB_SLUG);
    return s;
  }, [memberships, hasApprovedOwnerClubProfile]);

  const isOwnOrMemberClub = (clubId?: string, slug?: string) => {
    if (clubId && memberClubIds.has(clubId)) return true;
    const cleanSlug = (slug || '').trim().toLowerCase();
    if (cleanSlug && memberSlugs.has(cleanSlug)) return true;
    return false;
  };

  const enterClub = (clubId?: string, slug?: string) => {
    const cleanSlug = (slug || '').trim().toLowerCase();
    const targetId =
      clubId ||
      memberships.find((m) => m.status === 'active' && m.clubSlug?.trim().toLowerCase() === cleanSlug)?.clubId ||
      (cleanSlug === OWNER_CLUB_SLUG ? OWNER_CLUB_ID : '');
    if (targetId) {
      switchClub(targetId);
      navigate(targetId === OWNER_CLUB_ID ? '/home' : '/club-app');
    } else if (cleanSlug) {
      navigate(`/c/${cleanSlug}`);
    }
  };

  const initialCode = searchParams.get('code') || '';
  const initialSlug = searchParams.get('slug') || '';
  const initialInvite = searchParams.get('invite') || '';

  const [tab, setTab] = useState<JoinTab>(initialCode ? 'code' : initialInvite ? 'link' : 'search');
  const [clubs, setClubs] = useState<ClubSlugRecord[]>([]);
  const [loadingClubs, setLoadingClubs] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');

  const [codeInput, setCodeInput] = useState(initialCode);
  const [linkInput, setLinkInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [matchedClub, setMatchedClub] = useState<{
    clubId?: string;
    slug: string;
    clubNameBn: string;
    clubNameEn: string;
    district: string;
    clubType?: string;
    memberCount?: number;
    clubCode?: string;
    logoDataUrl?: string;
    themeColor?: string;
    inviteId?: string;
  } | null>(null);

  const [qrActive, setQrActive] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingClubs(true);
    getDocs(query(collection(db, 'clubSlugs'), where('active', '==', true), limit(100)))
      .then(async (snap) => {
        if (!active) return;
        const baseList = snap.docs.map((d) => d.data() as ClubSlugRecord);
        const hasOwnerSlug = baseList.some(
          (c) => (c.slug || '').trim().toLowerCase() === OWNER_CLUB_SLUG,
        );
        const [pubSnaps, ownerInfoSnap] = await Promise.all([
          Promise.all(
            baseList.map((c) =>
              c.slug
                ? getDoc(doc(db, 'publicClubPages', c.slug.trim().toLowerCase())).catch(() => null)
                : Promise.resolve(null),
            ),
          ),
          hasOwnerSlug
            ? getDoc(doc(db, 'publicClubInfo', 'main')).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!active) return;
        const ownerInfoData = ownerInfoSnap?.exists()
          ? (ownerInfoSnap.data() as {
              nameBn?: string;
              nameEn?: string;
              hasLogo?: boolean;
              logoDataUrl?: string;
            })
          : null;
        const enrichedList = baseList.map((c, idx) => {
          const cleanSlug = (c.slug || '').trim().toLowerCase();
          const pubSnap = pubSnaps[idx];
          const pubData = pubSnap?.exists()
            ? (pubSnap.data() as {
                clubNameBn?: string;
                clubNameEn?: string;
                district?: string;
                logoUrl?: string;
                logoVersion?: number;
                memberCount?: number;
              })
            : null;
          const isOwner = cleanSlug === OWNER_CLUB_SLUG || c.clubId === OWNER_CLUB_ID;
          const resolvedLogo = resolvePublicPageLogo({
            pubData,
            infoData: isOwner ? ownerInfoData : null,
            slugData: c,
          });
          return {
            ...c,
            clubNameBn: (
              pubData?.clubNameBn ||
              (isOwner ? ownerInfoData?.nameBn : '') ||
              c.clubNameBn ||
              ''
            ).trim(),
            clubNameEn: (
              pubData?.clubNameEn ||
              (isOwner ? ownerInfoData?.nameEn : '') ||
              c.clubNameEn ||
              ''
            ).trim(),
            district: (pubData?.district || c.district || '').trim(),
            memberCount:
              typeof pubData?.memberCount === 'number' && Number.isFinite(pubData.memberCount)
                ? pubData.memberCount
                : c.memberCount,
            hasLogo: Boolean(resolvedLogo),
            logoDataUrl: resolvedLogo || undefined,
          };
        });
        enrichedList.sort((a, b) => (a.clubNameBn || '').localeCompare(b.clubNameBn || '', 'bn'));
        setClubs(enrichedList);
      })
      .catch(() => {
        if (active) setClubs([]);
      })
      .finally(() => {
        if (active) setLoadingClubs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const resolveCodeOrSlug = async (raw: string, explicitInvite?: string) => {
    setLookupError(null);
    setMatchedClub(null);
    const parsed = parseClubJoinInput(raw);
    const inviteId = explicitInvite || parsed.inviteId || '';

    if (!parsed.slug && !parsed.code) {
      setLookupError('সঠিক ক্লাব কোড বা ইনভাইট লিংক লিখুন।');
      return;
    }

    setLookupBusy(true);
    try {
      const buildEnrichedMatch = async (params: {
        clubId: string;
        slug: string;
        fallbackNameBn: string;
        fallbackNameEn: string;
        fallbackDistrict: string;
        clubType?: string;
        fallbackMemberCount?: number;
        clubCode?: string;
        slugData?: ClubSlugRecord | null;
      }) => {
        const cleanSlug = (params.slug || '').trim().toLowerCase();
        const isOwner = cleanSlug === OWNER_CLUB_SLUG || params.clubId === OWNER_CLUB_ID;
        const [pubSnap, ownerInfoSnap] = await Promise.all([
          cleanSlug ? getDoc(doc(db, 'publicClubPages', cleanSlug)).catch(() => null) : Promise.resolve(null),
          isOwner ? getDoc(doc(db, 'publicClubInfo', 'main')).catch(() => null) : Promise.resolve(null),
        ]);
        const pubData = pubSnap?.exists()
          ? (pubSnap.data() as {
              clubNameBn?: string;
              clubNameEn?: string;
              district?: string;
              logoUrl?: string;
              logoVersion?: number;
              memberCount?: number;
            })
          : null;
        const ownerInfoData = ownerInfoSnap?.exists()
          ? (ownerInfoSnap.data() as {
              nameBn?: string;
              nameEn?: string;
              hasLogo?: boolean;
              logoDataUrl?: string;
            })
          : null;
        const resolvedLogo = resolvePublicPageLogo({
          pubData,
          infoData: isOwner ? ownerInfoData : null,
          slugData: params.slugData,
        });
        setMatchedClub({
          clubId: params.clubId,
          slug: params.slug,
          clubNameBn: (
            pubData?.clubNameBn ||
            (isOwner ? ownerInfoData?.nameBn : '') ||
            params.slugData?.clubNameBn ||
            params.fallbackNameBn
          ).trim(),
          clubNameEn: (
            pubData?.clubNameEn ||
            (isOwner ? ownerInfoData?.nameEn : '') ||
            params.slugData?.clubNameEn ||
            params.fallbackNameEn
          ).trim(),
          district: (pubData?.district || params.slugData?.district || params.fallbackDistrict || '').trim(),
          clubType: params.slugData?.clubType || params.clubType,
          memberCount:
            typeof pubData?.memberCount === 'number' && Number.isFinite(pubData.memberCount)
              ? pubData.memberCount
              : params.slugData?.memberCount ?? params.fallbackMemberCount,
          clubCode: params.clubCode || params.slugData?.clubCode,
          logoDataUrl: resolvedLogo || undefined,
          themeColor: params.slugData?.themeColor,
          inviteId: inviteId || undefined,
        });
      };

      if (parsed.code) {
        const codeSnap = await getDoc(doc(db, 'clubCodes', parsed.code)).catch(() => null);
        if (codeSnap?.exists()) {
          const data = codeSnap.data() as ClubCodeRecord;
          if (data.active) {
            const slugSnap = data.slug
              ? await getDoc(doc(db, 'clubSlugs', data.slug)).catch(() => null)
              : null;
            const slugData = slugSnap?.exists() ? (slugSnap.data() as ClubSlugRecord) : null;
            await buildEnrichedMatch({
              clubId: data.clubId,
              slug: data.slug,
              fallbackNameBn: data.clubNameBn,
              fallbackNameEn: data.clubNameEn,
              fallbackDistrict: data.district,
              clubType: data.clubType,
              fallbackMemberCount: data.memberCount,
              clubCode: data.code,
              slugData,
            });
            return;
          }
        }
      }

      if (parsed.slug) {
        const slugSnap = await getDoc(doc(db, 'clubSlugs', parsed.slug)).catch(() => null);
        if (slugSnap?.exists()) {
          const data = slugSnap.data() as ClubSlugRecord;
          if (data.active) {
            await buildEnrichedMatch({
              clubId: data.clubId,
              slug: data.slug,
              fallbackNameBn: data.clubNameBn,
              fallbackNameEn: data.clubNameEn,
              fallbackDistrict: data.district,
              clubType: data.clubType,
              fallbackMemberCount: data.memberCount,
              clubCode: data.clubCode,
              slugData: data,
            });
            return;
          }
        }
      }

      setLookupError('এই কোড বা লিংকের কোনো ক্লাব পাওয়া যায়নি।');
    } catch {
      setLookupError('ক্লাব খোঁজা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setLookupBusy(false);
    }
  };

  useEffect(() => {
    if (initialSlug) {
      void resolveCodeOrSlug(`/c/${initialSlug}`, initialInvite || undefined);
    } else if (initialCode) {
      void resolveCodeOrSlug(initialCode, initialInvite || undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab !== 'qr' || !qrActive) return;
    let cancelled = false;
    setQrError(null);
    const timer = window.setTimeout(async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;
        const scanner = new Html5Qrcode('join-qr-reader');
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 210, height: 210 } },
          (decoded) => {
            if (cancelled) return;
            const parsed = parseClubJoinInput(decoded);
            if (parsed.slug) {
              const qs = parsed.inviteId ? `?invite=${encodeURIComponent(parsed.inviteId)}` : '';
              void scanner.stop().catch(() => {});
              setQrActive(false);
              navigate(`/c/${parsed.slug}${qs}`);
            } else if (parsed.code) {
              void scanner.stop().catch(() => {});
              setQrActive(false);
              setTab('code');
              setCodeInput(parsed.code);
              void resolveCodeOrSlug(parsed.code, parsed.inviteId);
            }
          },
          () => {},
        );
      } catch {
        if (!cancelled) {
          setQrError('ক্যামেরা চালু করা যায়নি। কোড বা নাম দিয়ে খুঁজুন।');
          setQrActive(false);
        }
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s) {
        void s.stop().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, qrActive]);

  const joinableClubs = useMemo(
    () => clubs.filter((c) => !isOwnOrMemberClub(c.clubId, c.slug)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clubs, memberClubIds, memberSlugs],
  );

  const filteredClubs = useMemo(() => {
    return joinableClubs.filter((c) => {
      if (districtFilter) {
        const filterTerms = buildDistrictSearchTerms(districtFilter);
        if (
          (c.district || '').trim() !== districtFilter &&
          !matchesAllWords(buildDistrictSearchTerms(c.district), districtFilter) &&
          !matchesAllWords(filterTerms, c.district)
        ) {
          return false;
        }
      }
      if (!searchText.trim()) return true;
      return matchesAllWords(buildClubSearchTerms(c), searchText);
    });
  }, [joinableClubs, searchText, districtFilter]);

  const availableDistricts = useMemo(() => {
    const set = new Set<string>();
    for (const c of joinableClubs) {
      if (c.district?.trim()) set.add(c.district.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'bn'));
  }, [joinableClubs]);

  const handleCodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    void resolveCodeOrSlug(codeInput);
  };

  const handleLinkSubmit = (e: FormEvent) => {
    e.preventDefault();
    void resolveCodeOrSlug(linkInput);
  };

  const body = (
    <div className="space-y-4">
      {!embedded && (
        <AuthGateHeader
          role="join"
          title="ক্লাবে যোগ দিন"
          subtitle="নাম, কোড, লিংক বা QR দিয়ে খুঁজুন"
          brandName={platformSettings.appName}
          logoUrl={platformLogoUrl}
        />
      )}

      {/* ONE 4-way Segmented Control with sliding indicator */}
      <div
        className="relative grid grid-cols-4 rounded-2xl border border-[#10231C]/8 bg-[#EEF3F0] p-1 dark:border-emerald-200/12 dark:bg-[#081712]"
        role="tablist"
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/4)] rounded-xl bg-white shadow-sm transition-transform duration-200 ease-out dark:bg-[#132E24] ${SLIDE_POS[tab]}`}
        />
        {JOIN_TABS.map(({ key, label, Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(key);
                setLookupError(null);
                if (key !== 'qr') setQrActive(false);
              }}
              className={`relative z-10 flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'text-[#065F46] dark:text-emerald-200'
                  : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/65 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {matchedClub && (() => {
        const matchedIsMember = isOwnOrMemberClub(matchedClub.clubId, matchedClub.slug);
        return (
          <div className="auth-card-enter space-y-3 rounded-2xl border border-[#059669]/30 bg-emerald-50/85 p-4 dark:border-emerald-400/25 dark:bg-emerald-950/55">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="auth-check-pop mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-[#065F46] dark:text-emerald-200">
                    {matchedClub.clubNameBn}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#47635A] dark:text-emerald-100/75">
                    {matchedClub.district}
                    {matchedClub.memberCount ? ` · ${toBanglaDigits(matchedClub.memberCount)} সদস্য` : ''}
                    {matchedIsMember ? ' · আপনার ক্লাব' : ' · সদস্য আবেদন'}
                  </p>
                  {matchedClub.clubCode && (
                    <span className="mt-1.5 inline-flex items-center rounded-lg border border-[#059669]/25 bg-white/90 px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest text-[#065F46] dark:bg-emerald-950 dark:text-emerald-200">
                      কোড: {matchedClub.clubCode}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMatchedClub(null)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#47635A] transition-colors hover:bg-white/80 dark:text-emerald-200/75 dark:hover:bg-white/10"
                aria-label="বন্ধ করুন"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-2">
              {matchedIsMember ? (
                <button
                  type="button"
                  onClick={() => enterClub(matchedClub.clubId, matchedClub.slug)}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-semibold text-white shadow-md shadow-[#059669]/20 transition-all hover:-translate-y-0.5"
                >
                  <LogIn className="h-4 w-4" />
                  <span>ঢুকুন</span>
                </button>
              ) : (
                <Link
                  to={`/c/${matchedClub.slug}/apply${matchedClub.inviteId ? `?invite=${encodeURIComponent(matchedClub.inviteId)}` : ''}`}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-semibold text-white shadow-md shadow-[#059669]/20 transition-all hover:-translate-y-0.5"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>আবেদন করুন</span>
                </Link>
              )}
              <Link
                to={`/c/${matchedClub.slug}${matchedClub.inviteId ? `?invite=${encodeURIComponent(matchedClub.inviteId)}` : ''}`}
                className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-2xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#10231C] transition-colors hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/10 dark:text-emerald-50 dark:hover:bg-white/15"
              >
                <span>দেখুন</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        );
      })()}

      {tab === 'search' && (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]/80 dark:text-emerald-200/60" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="ক্লাবের নাম বা জেলা লিখুন (Dhaka / ঢাকা)…"
                className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/12 bg-white/95 pl-10 pr-10 text-sm text-[#10231C] transition-shadow placeholder:text-[#47635A]/55 focus:border-[#059669] focus:outline-none focus:ring-4 focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:bg-[#081712]/90 dark:text-emerald-50 dark:placeholder:text-emerald-100/40 dark:focus:border-emerald-400"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  aria-label="খোঁজ মুছুন"
                  className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-[#47635A] hover:bg-slate-200 dark:bg-white/10 dark:text-emerald-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              aria-label="জেলা"
              className="min-h-[46px] rounded-2xl border border-[#10231C]/12 bg-white/95 px-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-4 focus:ring-[#059669]/15 dark:border-emerald-200/18 dark:bg-[#081712]/90 dark:text-emerald-50 sm:w-36"
            >
              <option value="">সব জেলা</option>
              {(availableDistricts.length > 0 ? availableDistricts : ALL_BD_DISTRICTS).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {loadingClubs ? (
            <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/10 bg-white/95 dark:divide-emerald-200/10 dark:border-emerald-200/12 dark:bg-[#081712]/80">
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-100 dark:bg-white/10" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
                      <div className="h-3 w-20 animate-pulse rounded bg-slate-100 dark:bg-white/5" />
                    </div>
                  </div>
                  <div className="h-8 w-16 animate-pulse rounded-xl bg-slate-100 dark:bg-white/10" />
                </div>
              ))}
            </div>
          ) : filteredClubs.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-[#10231C]/12 bg-white/90 px-4 py-6 text-center text-sm font-semibold text-[#10231C] dark:border-emerald-200/18 dark:bg-[#081712]/80 dark:text-emerald-50">
              <p>
                {searchText.trim() || districtFilter
                  ? 'কোনো ফলাফল পাওয়া যায়নি'
                  : clubs.length > 0 && joinableClubs.length === 0
                    ? 'আপনি ইতিমধ্যেই তালিকাভুক্ত সব ক্লাবের সদস্য।'
                    : 'যোগ দেওয়ার মতো কোনো ক্লাব পাওয়া যায়নি।'}
              </p>
              {(searchText.trim() || districtFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setDistrictFilter('');
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-emerald-200/18 dark:bg-white/10 dark:text-emerald-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>খোঁজ মুছুন</span>
                </button>
              )}
              {clubs.length > 0 && joinableClubs.length === 0 && !searchText.trim() && !districtFilter && memberClubIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => enterClub(Array.from(memberClubIds)[0])}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>ঢুকুন</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="max-h-[300px] divide-y divide-[#10231C]/8 overflow-y-auto rounded-2xl border border-[#10231C]/10 bg-white/95 dark:divide-emerald-200/10 dark:border-emerald-200/12 dark:bg-[#081712]/85">
                {filteredClubs.map((c) => (
                  <div
                    key={c.slug}
                    className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-[#F3F8F5] dark:hover:bg-white/5"
                  >
                    <Link to={`/c/${c.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                      {c.logoDataUrl ? (
                        <img
                          src={c.logoDataUrl}
                          alt={c.clubNameBn}
                          className="h-10 w-10 shrink-0 rounded-xl border border-[#10231C]/10 object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-xs"
                          style={{ backgroundColor: c.themeColor || '#059669' }}
                        >
                          {(c.clubNameBn || 'ক').trim().charAt(0)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                          <SearchHighlightText text={c.clubNameBn} query={searchText} />
                        </p>
                        <p className="truncate text-xs text-[#47635A] dark:text-emerald-100/65">
                          {c.district || 'বাংলাদেশ'}
                          {c.clubType ? ` · ${CLUB_TYPE_LABELS[c.clubType] || 'ক্লাব'}` : ''}
                          {c.memberCount ? ` · ${toBanglaDigits(c.memberCount)} সদস্য` : ''}
                        </p>
                      </div>
                    </Link>
                    <Link
                      to={`/c/${c.slug}/apply`}
                      className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-3.5 text-xs font-semibold text-white shadow-xs transition-transform hover:-translate-y-0.5 active:scale-95"
                    >
                      আবেদন
                    </Link>
                  </div>
                ))}
              </div>
              <p className="text-center text-[11px] font-medium text-[#47635A] dark:text-emerald-100/60">
                সকল আবেদন সাধারণ সদস্য হিসেবে পাঠানো হয়।
              </p>
            </>
          )}
        </div>
      )}

      {tab === 'code' && (
        <form onSubmit={handleCodeSubmit} className="space-y-3">
          <IconInputField
            id="join-club-code"
            label="ক্লাব কোড"
            icon={Hash}
            value={codeInput}
            onChange={(val) => setCodeInput(val.toUpperCase())}
            placeholder="যেমন: KLR482"
            inputClassName="font-mono uppercase tracking-wider"
          />
          {lookupError && <AuthErrorAlert message={lookupError} />}
          <AuthPrimaryButton
            loading={lookupBusy}
            icon={Search}
            label="ক্লাব খুঁজুন"
            loadingLabel="খোঁজা হচ্ছে…"
          />
        </form>
      )}

      {tab === 'link' && (
        <form onSubmit={handleLinkSubmit} className="space-y-3">
          <IconInputField
            id="join-invite-link"
            label="ইনভাইট লিংক"
            icon={Link2}
            type="url"
            inputMode="url"
            value={linkInput}
            onChange={setLinkInput}
            placeholder="https://clubmanager-bd.web.app/c/club-name"
          />
          {lookupError && <AuthErrorAlert message={lookupError} />}
          <AuthPrimaryButton
            loading={lookupBusy}
            icon={Link2}
            label="লিংক যাচাই করুন"
            loadingLabel="যাচাই হচ্ছে…"
          />
        </form>
      )}

      {tab === 'qr' && (
        <div className="space-y-3">
          {qrActive ? (
            <div className="space-y-2.5">
              <div
                id="join-qr-reader"
                className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-slate-50 dark:border-emerald-200/12 dark:bg-black/40"
              />
              <button
                type="button"
                onClick={() => setQrActive(false)}
                className="flex min-h-[46px] w-full items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white text-xs font-semibold text-[#47635A] transition-colors hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-100"
              >
                স্ক্যান বন্ধ করুন
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-[#10231C]/10 bg-[#F4F8F6] p-5 text-center dark:border-emerald-200/12 dark:bg-[#081712]/80">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/15 text-[#065F46] dark:text-emerald-300">
                <QrCode className="h-6 w-6" />
              </div>
              <p className="text-xs text-[#47635A] dark:text-emerald-100/75">
                ক্লাবের QR কোড ক্যামেরা দিয়ে স্ক্যান করুন।
              </p>
              <AuthPrimaryButton
                type="button"
                onClick={() => setQrActive(true)}
                icon={QrCode}
                label="ক্যামেরা চালু করুন"
              />
            </div>
          )}
          {qrError && <AuthErrorAlert message={qrError} />}
        </div>
      )}

      {!embedded && (
        <div className="border-t border-[#10231C]/10 pt-4 text-center text-xs text-[#47635A] dark:border-emerald-200/12 dark:text-emerald-100/70">
          নতুন ক্লাব খুলবেন?{' '}
          <Link to="/create-club" className="font-semibold text-[#059669] hover:underline dark:text-emerald-400">
            ক্লাব তৈরি করুন
          </Link>
        </div>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <AuthDesktopShell
      variant="join"
      clubNameBn={platformSettings.appName}
      logoUrl={platformLogoUrl}
      tagline="নাম, কোড, লিংক বা QR দিয়ে সরাসরি ক্লাবে যুক্ত হন।"
    >
      <AuthGateCard variant="join">{body}</AuthGateCard>
    </AuthDesktopShell>
  );
}
