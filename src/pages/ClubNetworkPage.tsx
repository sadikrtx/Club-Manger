import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Globe, MapPin, Search } from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';

interface PublicClubSummary {
  slug: string;
  clubNameBn?: string;
  clubNameEn?: string;
  district?: string;
  tagline?: string;
  clubType?: string;
  enabled?: boolean;
}

export function ClubNetworkPage() {
  const [clubs, setClubs] = useState<PublicClubSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [districtFilter, setDistrictFilter] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'publicClubPages'), where('enabled', '==', true), limit(200)),
        );
        setClubs(
          snap.docs.map((d) => ({
            slug: d.id,
            ...(d.data() as Omit<PublicClubSummary, 'slug'>),
          })),
        );
      } catch {
        setClubs([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const districts = useMemo(() => {
    const s = new Set<string>();
    for (const c of clubs) {
      if (c.district?.trim()) s.add(c.district.trim());
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [clubs]);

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
          <h1 className="text-xl font-bold text-[#10231C]">ক্লাব নেটওয়ার্ক ডিরেক্টরি</h1>
          <p className="text-xs text-[#47635A]">
            জেলা অনুযায়ী পাবলিক ক্লাব পেজ খুঁজুন ও পারস্পরিক যোগাযোগ বাড়ান ({toBanglaDigits(clubs.length)} টি সক্রিয় ক্লাব)
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ক্লাবের নাম বা জেলা খুঁজুন..."
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-3 text-sm"
            />
          </div>
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
          >
            <option value="">সব জেলা</option>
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
          title="কোনো পাবলিক ক্লাব পাওয়া যায়নি"
          description="আপনার ক্লাবের পাবলিক পেজ চালু করলে অন্য ক্লাবগুলো এই ডিরেক্টরিতে আপনাকে খুঁজে পাবে।"
          ctaLabel="পাবলিক পেজ সেটিংস"
          ctaTo="/public-page"
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <article key={c.slug} className="list-card flex flex-col justify-between rounded-[20px] p-4">
              <div>
                <p className="text-base font-bold text-[#10231C]">{c.clubNameBn || c.clubNameEn || c.slug}</p>
                {c.district && (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{c.district}</span>
                  </p>
                )}
                {c.tagline && <p className="mt-1.5 text-xs text-[#47635A] line-clamp-2">{c.tagline}</p>}
              </div>
              <Link
                to={`/c/${encodeURIComponent(c.slug)}`}
                className="mt-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] text-xs font-bold text-[#065F46]"
              >
                <span>পাবলিক পেজ দেখুন</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
