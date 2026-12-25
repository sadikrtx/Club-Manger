import { useEffect, useMemo, useState } from 'react';
import { Activity, BarChart3, MapPin, Megaphone, RefreshCw } from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { BD_DIVISIONS_DISTRICTS } from '../../types/features2';
import { getEffectiveClubStatus, type ClubRecord, type PlatformBroadcast } from '../../types/platform';

interface Props {
  clubs: ClubRecord[];
  broadcasts: PlatformBroadcast[];
  usersCount: number;
  paymentsCount: number;
}

export function SuperAdminInsightsSection({ clubs, broadcasts, usersCount, paymentsCount }: Props) {
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = async () => {
    setChecking(true);
    const t0 = performance.now();
    try {
      await getDocs(query(collection(db, 'plans'), limit(1)));
      setLatencyMs(Math.round(performance.now() - t0));
    } catch {
      setLatencyMs(-1);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void checkHealth();
  }, []);

  // Real division/district club counts
  const districtCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of clubs) {
      const d = (c.district || '').trim();
      if (!d) continue;
      map[d] = (map[d] || 0) + 1;
    }
    return map;
  }, [clubs]);

  // Real signup-month cohort retention
  const cohorts = useMemo(() => {
    const buckets: Record<string, { month: string; total: number; active: number }> = {};
    for (const c of clubs) {
      const dt = c.createdAt?.toDate?.();
      if (!dt) continue;
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (!buckets[ym]) buckets[ym] = { month: ym, total: 0, active: 0 };
      buckets[ym].total += 1;
      const st = getEffectiveClubStatus(c);
      if (st === 'active' || st === 'trial' || st === 'lifetime_free') buckets[ym].active += 1;
    }
    return Object.values(buckets).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 6);
  }, [clubs]);

  const maxDelivered = Math.max(1, ...broadcasts.map((b) => b.deliveredCount || 0));

  return (
    <div className="space-y-4">
      {/* System Health */}
      <section className="list-card rounded-[22px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#059669]" />
            <h3 className="text-base font-bold text-[#10231C]">সিস্টেম হেলথ</h3>
          </div>
          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={checking}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>রিচেক</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[#ECFDF5] p-3">
            <p className="text-[11px] font-semibold text-[#065F46]">Firestore ল্যাটেন্সি</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">
              {latencyMs === null ? '...' : latencyMs < 0 ? 'ত্রুটি' : `${toBanglaDigits(latencyMs)} ms`}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-[#47635A]">মোট ক্লাব</p>
            <p className="mt-0.5 text-lg font-bold text-[#10231C]">{toBanglaDigits(clubs.length)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-[#47635A]">ব্যবহারকারী</p>
            <p className="mt-0.5 text-lg font-bold text-[#10231C]">{toBanglaDigits(usersCount)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-[#47635A]">পেমেন্ট রেকর্ড</p>
            <p className="mt-0.5 text-lg font-bold text-[#10231C]">{toBanglaDigits(paymentsCount)}</p>
          </div>
        </div>
      </section>

      {/* District Club Heatmap */}
      <section className="list-card rounded-[22px] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-[#059669]" />
          <h3 className="text-base font-bold text-[#10231C]">বিভাগ ও জেলা ভিত্তিক ক্লাব হিটম্যাপ</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(BD_DIVISIONS_DISTRICTS).map(([division, dists]) => {
            const divTotal = dists.reduce((acc, d) => acc + (districtCounts[d] || 0), 0);
            const heatBg =
              divTotal >= 5
                ? 'bg-[#065F46] text-white'
                : divTotal >= 2
                  ? 'bg-[#059669] text-white'
                  : divTotal === 1
                    ? 'bg-emerald-200 text-[#065F46]'
                    : 'bg-slate-50 text-[#47635A]';
            return (
              <div key={division} className={`rounded-2xl border border-[#10231C]/8 p-3.5 ${heatBg}`}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold">{division}</p>
                  <span className="text-base font-bold tabular-nums">{toBanglaDigits(divTotal)}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {dists.filter((d) => districtCounts[d] > 0).map((d) => (
                    <span key={d} className="rounded-md bg-white/25 px-1.5 py-0.5 text-[10px] font-semibold">
                      {d}: {toBanglaDigits(districtCounts[d])}
                    </span>
                  ))}
                  {divTotal === 0 && <span className="text-[10px] opacity-70">এখনো ক্লাব নেই</span>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Cohort Retention */}
        <section className="list-card rounded-[22px] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#059669]" />
            <h3 className="text-base font-bold text-[#10231C]">কোহর্ট রিটেনশন</h3>
          </div>
          {cohorts.length === 0 ? (
            <p className="text-sm text-[#47635A]">পর্যাপ্ত ক্লাব নিবন্ধন তথ্য নেই।</p>
          ) : (
            <div className="space-y-2.5">
              {cohorts.map((c) => {
                const pct = Math.round((c.active / Math.max(1, c.total)) * 100);
                return (
                  <div key={c.month} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-[#10231C]">{toBanglaDigits(c.month)}</span>
                      <span className="text-[#065F46]">
                        {toBanglaDigits(c.active)}/{toBanglaDigits(c.total)} সক্রিয় ({toBanglaDigits(pct)}%)
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#059669]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Broadcast Delivery Stats */}
        <section className="list-card rounded-[22px] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#059669]" />
            <h3 className="text-base font-bold text-[#10231C]">ব্রডকাস্ট ডেলিভারি পরিসংখ্যান</h3>
          </div>
          {broadcasts.length === 0 ? (
            <p className="text-sm text-[#47635A]">এখনো কোনো ব্রডকাস্ট পাঠানো হয়নি।</p>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {broadcasts.slice(0, 6).map((b) => {
                const dPct = Math.round(((b.deliveredCount || 0) / maxDelivered) * 100);
                const rPct = Math.round(((b.readCount || 0) / Math.max(1, b.deliveredCount || 1)) * 100);
                return (
                  <div key={b.id} className="space-y-1 rounded-xl border border-[#10231C]/8 bg-white p-2.5">
                    <div className="flex justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-[#10231C]">{b.title}</span>
                      <span className="shrink-0 text-[#47635A]">
                        পৌঁছেছে {toBanglaDigits(b.deliveredCount || 0)} · পড়েছেন {toBanglaDigits(b.readCount || 0)} ({toBanglaDigits(rPct)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#059669]" style={{ width: `${Math.max(4, dPct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
