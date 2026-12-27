import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, Globe, LogIn, MapPin, Search } from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { EmptyState } from '../components/DesignSystem';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { useSettings } from '../context/SettingsContext';
import { db } from '../lib/firebase';
import { formatCount } from '../lib/format';
import { AccountStatus } from '../types/club';
import { OWNER_CLUB_ID, OWNER_CLUB_SLUG } from '../types/platform';

interface PublicClubSummary {
  slug: string;
  clubId?: string;
  clubNameBn?: string;
  clubNameEn?: string;
  district?: string;
  tagline?: string;
  clubType?: string;
  enabled?: boolean;
  memberCount?: number;
}

export function ClubNetworkPage({
  onOpenPublicPage,
}: {
  onOpenPublicPage?: () => void;
} = {}) {
  const navigate = useNavigate();
  const { firebaseUser, profile } = useAuth();
  const { memberships, switchClub } = usePlatform();
  const { t, language } = useSettings();
  const [clubs, setClubs] = useState<PublicClubSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [districtFilter, setDistrictFilter] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const merged = new Map<string, PublicClubSummary>();

        // Always read active slugs (publicly listable per firestore.rules)
        const slugsSnap = await getDocs(
          query(collection(db, 'clubSlugs'), where('active', '==', true), limit(200)),
        ).catch(() => null);

        if (slugsSnap) {
          for (const d of slugsSnap.docs) {
            const data = d.data() as {
              clubId?: string;
              clubNameBn?: string;
              clubNameEn?: string;
              district?: string;
              clubType?: string;
              memberCount?: number;
              active?: boolean;
            };
            if (data.active === false) continue;
            merged.set(d.id, {
              slug: d.id,
              clubId: data.clubId,
              clubNameBn: data.clubNameBn,
              clubNameEn: data.clubNameEn,
              district: data.district,
              clubType: data.clubType,
              memberCount: data.memberCount,
              enabled: true,
            });
          }
        }

        // Enrich with publicClubPages when signed in (rule allows list for signed-in users with enabled==true)
        if (firebaseUser) {
          const pubSnap = await getDocs(
            query(collection(db, 'publicClubPages'), where('enabled', '==', true), limit(200)),
          ).catch(() => null);
          if (pubSnap) {
            for (const d of pubSnap.docs) {
              const data = d.data() as Omit<PublicClubSummary, 'slug'>;
              const existing = merged.get(d.id);
              merged.set(d.id, {
                slug: d.id,
                clubId: data.clubId || existing?.clubId,
                clubNameBn: data.clubNameBn || existing?.clubNameBn,
                clubNameEn: data.clubNameEn || existing?.clubNameEn,
                district: data.district || existing?.district,
                tagline: data.tagline || existing?.tagline,
                clubType: data.clubType || existing?.clubType,
                memberCount: data.memberCount ?? existing?.memberCount,
                enabled: true,
              });
            }
          }
        }

        if (active) {
          const list = Array.from(merged.values()).sort((a, b) =>
            (a.clubNameBn || a.clubNameEn || a.slug).localeCompare(
              b.clubNameBn || b.clubNameEn || b.slug,
              language === 'en' ? 'en' : 'bn',
            ),
          );
          setClubs(list);
        }
      } catch {
        if (active) setClubs([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser, language]);

  const districts = useMemo(() => {
    const s = new Set<string>();
    for (const c of clubs) {
      if (c.district?.trim()) s.add(c.district.trim());
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, language === 'en' ? 'en' : 'bn'));
  }, [clubs, language]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubs.filter((c) => {
      if (districtFilter && (c.district || '').trim() !== districtFilter) return false;
      if (q) {
        const hay = `${c.clubNameBn || ''} ${c.clubNameEn || ''} ${c.district || ''} ${c.tagline || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clubs, districtFilter, search]);

  return (
    <div className="space-y-4 pb-10">
      <section className="glass-surface rounded-[22px] p-5 space-y-3">
        <div>
          <h1 className="text-xl font-bold text-[#10231C]">
            {t('ক্লাব নেটওয়ার্ক ডিরেক্টরি', 'Club Network Directory')}
          </h1>
          <p className="text-xs text-[#47635A]">
            {loading ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span>
                  {t(
                    'জেলা অনুযায়ী পাবলিক ক্লাব পেজ খুঁজুন ও পারস্পরিক যোগাযোগ বাড়ান',
                    'Discover public club pages by district',
                  )}
                </span>
                <span
                  className="inline-block h-3.5 w-24 animate-pulse rounded-md bg-emerald-200/70 align-middle"
                  aria-label={t('লোড হচ্ছে…', 'Loading…')}
                />
              </span>
            ) : (
              t(
                `জেলা অনুযায়ী পাবলিক ক্লাব পেজ খুঁজুন ও পারস্পরিক যোগাযোগ বাড়ান (${formatCount(clubs.length, 'bn')} টি সক্রিয় ক্লাব)`,
                `Discover public club pages by district (${formatCount(clubs.length, 'en')} active clubs)`,
              )
            )}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('ক্লাবের নাম বা জেলা খুঁজুন...', 'Search club name or district...')}
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-3 text-sm"
            />
          </div>
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
          >
            <option value="">{t('সব জেলা', 'All districts')}</option>
            {districts.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-[20px] bg-white/80" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Globe}
          title={t('কোনো পাবলিক ক্লাব পাওয়া যায়নি', 'No public clubs found')}
          description={t(
            'আপনার ক্লাবের পাবলিক পেজ চালু করলে অন্য ক্লাবগুলো এই ডিরেক্টরিতে আপনাকে খুঁজে পাবে।',
            'Enable your club public page so other clubs can discover you in this directory.',
          )}
          ctaLabel={t('পাবলিক পেজ সেটিংস', 'Public Page Settings')}
          ctaTo={onOpenPublicPage ? undefined : '/public-page'}
          onCtaClick={onOpenPublicPage}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const hasApprovedOwner =
              Boolean(firebaseUser) &&
              profile?.status === AccountStatus.APPROVED &&
              Boolean(profile?.role);
            const cleanSlug = (c.slug || '').trim().toLowerCase();
            const matchedMem = memberships.find(
              (m) =>
                m.status === 'active' &&
                ((c.clubId && m.clubId === c.clubId) ||
                  (m.clubSlug || '').trim().toLowerCase() === cleanSlug),
            );
            const isMember = Boolean(
              matchedMem || (cleanSlug === OWNER_CLUB_SLUG && hasApprovedOwner),
            );
            const targetClubId =
              matchedMem?.clubId ||
              c.clubId ||
              (cleanSlug === OWNER_CLUB_SLUG ? OWNER_CLUB_ID : '');
            return (
              <article key={c.slug} className="list-card flex flex-col justify-between rounded-[20px] p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-base font-bold text-[#10231C]">
                      {language === 'en' ? c.clubNameEn || c.clubNameBn || c.slug : c.clubNameBn || c.clubNameEn || c.slug}
                    </p>
                    {isMember && (
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-[#065F46]">
                        {t('আপনার ক্লাব', 'Joined')}
                      </span>
                    )}
                  </div>
                  {c.district && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{c.district}</span>
                    </p>
                  )}
                  {c.tagline && <p className="mt-1.5 text-xs text-[#47635A] line-clamp-2">{c.tagline}</p>}
                </div>
                <div className="mt-3 flex gap-2">
                  {isMember && targetClubId && (
                    <button
                      type="button"
                      onClick={() => {
                        switchClub(targetClubId);
                        navigate(targetClubId === OWNER_CLUB_ID ? '/home' : '/club-app');
                      }}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>{t('ঢুকুন', 'Enter')}</span>
                    </button>
                  )}
                  <Link
                    to={`/c/${encodeURIComponent(c.slug)}`}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46] ${isMember ? '' : 'w-full'}`}
                  >
                    <span>{t('পাবলিক পেজ দেখুন', 'View public page')}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

