import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  MapPin,
  Megaphone,
  RefreshCw,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { getPlanNameBn, toBanglaDigits } from '../../lib/format';
import { BD_DIVISIONS_DISTRICTS } from '../../types/features2';
import {
  SUBSCRIPTION_STATUS_LABELS,
  getEffectiveClubStatus,
  type ClubRecord,
  type PlatformBroadcast,
} from '../../types/platform';

interface Props {
  clubs: ClubRecord[];
  broadcasts: PlatformBroadcast[];
  usersCount: number;
  paymentsCount: number;
}

const DISTRICT_ALIAS_MAP: Record<string, string> = {
  dhaka: 'ঢাকা',
  gazipur: 'গাজীপুর',
  narayanganj: 'নারায়ণগঞ্জ',
  tangail: 'টাঙ্গাইল',
  narsingdi: 'নরসিংদী',
  kishoreganj: 'কিশোরগঞ্জ',
  manikganj: 'মানিকগঞ্জ',
  munshiganj: 'মুন্সীগঞ্জ',
  faridpur: 'ফরিদপুর',
  madaripur: 'মাদারীপুর',
  shariatpur: 'শরীয়তপুর',
  rajbari: 'রাজবাড়ী',
  gopalganj: 'গোপালগঞ্জ',
  chattogram: 'চট্টগ্রাম',
  chittagong: 'চট্টগ্রাম',
  'coxs bazar': 'কক্সবাজার',
  "cox's bazar": 'কক্সবাজার',
  cumilla: 'কুমিল্লা',
  comilla: 'কুমিল্লা',
  brahmanbaria: 'ব্রাহ্মণবাড়িয়া',
  chandpur: 'চাঁদপুর',
  noakhali: 'নোয়াখালী',
  feni: 'ফেনী',
  lakshmipur: 'লক্ষ্মীপুর',
  rangamati: 'রাঙ্গামাটি',
  khagrachhari: 'খাগড়াছড়ি',
  bandarban: 'বান্দরবান',
  rajshahi: 'রাজশাহী',
  bogura: 'বগুড়া',
  bogra: 'বগুড়া',
  pabna: 'পাবনা',
  sirajganj: 'সিরাজগঞ্জ',
  natore: 'নাটোর',
  naogaon: 'নওগাঁ',
  chapainawabganj: 'চাঁপাইনবাবগঞ্জ',
  joypurhat: 'জয়পুরহাট',
  khulna: 'খুলনা',
  jashore: 'যশোর',
  jessore: 'যশোর',
  satkhira: 'সাতক্ষীরা',
  bagerhat: 'বাগেরহাট',
  kushtia: 'কুষ্টিয়া',
  jhenaidah: 'ঝিনাইদহ',
  magura: 'মাগুরা',
  narail: 'নড়াইল',
  chuadanga: 'চুয়াডাঙ্গা',
  meherpur: 'মেহেরপুর',
  barishal: 'বরিশাল',
  barisal: 'বরিশাল',
  patuakhali: 'পটুয়াখালী',
  bhola: 'ভোলা',
  barguna: 'বরগুনা',
  jhalokati: 'ঝালকাঠি',
  pirojpur: 'পিরোজপুর',
  sylhet: 'সিলেট',
  moulvibazar: 'মৌলভীবাজার',
  habiganj: 'হবিগঞ্জ',
  sunamganj: 'সুনামগঞ্জ',
  rangpur: 'রংপুর',
  dinajpur: 'দিনাজপুর',
  nilphamari: 'নীলফামারী',
  lalmonirhat: 'লালমনিরহাট',
  kurigram: 'কুড়িগ্রাম',
  gaibandha: 'গাইবান্ধা',
  thakurgaon: 'ঠাকুরগাঁও',
  panchagarh: 'পঞ্চগড়',
  mymensingh: 'ময়মনসিংহ',
  jamalpur: 'জামালপুর',
  sherpur: 'শেরপুর',
  netrokona: 'নেত্রকোনা',
};

const ALL_CANONICAL_DISTRICTS: string[] = Object.values(BD_DIVISIONS_DISTRICTS).flat();

function resolveCanonicalDistrict(raw: string | undefined): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;

  // Exact Bangla match
  if (ALL_CANONICAL_DISTRICTS.includes(clean)) return clean;

  // English alias exact match
  const lower = clean.toLowerCase();
  if (DISTRICT_ALIAS_MAP[lower]) return DISTRICT_ALIAS_MAP[lower];

  // Substring match (e.g., "মিরপুর, ঢাকা" -> "ঢাকা", "কুমিল্লা জেলা" -> "কুমিল্লা")
  for (const dist of ALL_CANONICAL_DISTRICTS) {
    if (clean.includes(dist)) return dist;
  }
  for (const [alias, canonical] of Object.entries(DISTRICT_ALIAS_MAP)) {
    if (lower.includes(alias)) return canonical;
  }

  return null;
}

export function SuperAdminInsightsSection({ clubs, broadcasts, usersCount, paymentsCount }: Props) {
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState<{
    kind: 'division' | 'district' | 'other';
    label: string;
  } | null>(null);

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

  // Normalized district counts + unmapped clubs bucket so map total ALWAYS equals KPI clubs.length
  const geoBreakdown = useMemo(() => {
    const byDistrict: Record<string, ClubRecord[]> = {};
    const unmappedClubs: ClubRecord[] = [];

    for (const c of clubs) {
      const canonical = resolveCanonicalDistrict(c.district);
      if (canonical) {
        if (!byDistrict[canonical]) byDistrict[canonical] = [];
        byDistrict[canonical].push(c);
      } else {
        unmappedClubs.push(c);
      }
    }

    const activeDistrictsCount = ALL_CANONICAL_DISTRICTS.filter(
      (d) => (byDistrict[d]?.length || 0) > 0,
    ).length;

    const divisions = Object.entries(BD_DIVISIONS_DISTRICTS).map(([division, dists]) => {
      const divClubs = dists.flatMap((d) => byDistrict[d] || []);
      return {
        division,
        dists,
        total: divClubs.length,
        clubs: divClubs,
      };
    });

    const activeDivisionsCount = divisions.filter((dv) => dv.total > 0).length;
    const totalCounted =
      divisions.reduce((sum, dv) => sum + dv.total, 0) + unmappedClubs.length;

    return {
      byDistrict,
      unmappedClubs,
      divisions,
      activeDistrictsCount,
      activeDivisionsCount,
      totalCounted,
    };
  }, [clubs]);

  const selectedRegionClubs = useMemo(() => {
    if (!selectedRegion) return [];
    if (selectedRegion.kind === 'other') return geoBreakdown.unmappedClubs;
    if (selectedRegion.kind === 'district') {
      return geoBreakdown.byDistrict[selectedRegion.label] || [];
    }
    const found = geoBreakdown.divisions.find((d) => d.division === selectedRegion.label);
    return found?.clubs || [];
  }, [selectedRegion, geoBreakdown]);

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
    return Object.values(buckets)
      .sort((a, b) => b.month.localeCompare(a.month))
      .slice(0, 6);
  }, [clubs]);

  const maxDelivered = Math.max(1, ...broadcasts.map((b) => b.deliveredCount || 0));

  return (
    <div className="space-y-4">
      {/* System Health Snapshot */}
      <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-3 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#059669] dark:text-emerald-400" />
            <h3 className="text-base font-bold text-[#10231C] dark:text-white">সিস্টেম হেলথ</h3>
          </div>
          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={checking}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] hover:bg-[#ECFDF5] dark:border-white/12 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>পুনরায় পরীক্ষা</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-emerald-200/70 bg-[#ECFDF5] p-3 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <p className="text-[11px] font-semibold text-[#065F46] dark:text-emerald-300">ডেটাবেস সাড়ার সময়</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46] dark:text-emerald-200">
              {latencyMs === null
                ? '…'
                : latencyMs < 0
                  ? 'ত্রুটি'
                  : `${toBanglaDigits(latencyMs)} মি.সে.`}
            </p>
          </div>
          <div className="rounded-xl border border-[#10231C]/6 bg-slate-50 p-3 dark:border-white/8 dark:bg-white/[0.04]">
            <p className="text-[11px] text-[#47635A] dark:text-slate-400">মোট ক্লাব</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C] dark:text-white">
              {toBanglaDigits(clubs.length)}
            </p>
          </div>
          <div className="rounded-xl border border-[#10231C]/6 bg-slate-50 p-3 dark:border-white/8 dark:bg-white/[0.04]">
            <p className="text-[11px] text-[#47635A] dark:text-slate-400">ব্যবহারকারী</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C] dark:text-white">
              {toBanglaDigits(usersCount)}
            </p>
          </div>
          <div className="rounded-xl border border-[#10231C]/6 bg-slate-50 p-3 dark:border-white/8 dark:bg-white/[0.04]">
            <p className="text-[11px] text-[#47635A] dark:text-slate-400">পেমেন্ট রেকর্ড</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C] dark:text-white">
              {toBanglaDigits(paymentsCount)}
            </p>
          </div>
        </div>
      </section>

      {/* Division & District Club Heat Tiles Map */}
      <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-4 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#059669] dark:text-emerald-400" />
              <h3 className="text-base font-bold text-[#10231C] dark:text-white">
                বিভাগ ও ৬৪ জেলা ভিত্তিক ক্লাব হিটম্যাপ
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-[#47635A] tabular-nums dark:text-slate-400">
              সক্রিয় বিভাগ: <strong className="text-[#10231C] dark:text-slate-200">{toBanglaDigits(geoBreakdown.activeDivisionsCount)} / ৮ টি</strong> ·
              সক্রিয় জেলা: <strong className="text-[#10231C] dark:text-slate-200">{toBanglaDigits(geoBreakdown.activeDistrictsCount)} / ৬৪ টি</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3 py-1.5 text-xs font-bold text-[#065F46] tabular-nums dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              মোট মিল: {toBanglaDigits(geoBreakdown.totalCounted)} / {toBanglaDigits(clubs.length)} টি ক্লাব
            </span>
          </div>
        </div>

        {/* Heat Intensity Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4F7F6] px-3.5 py-2 text-[11px] text-[#47635A] dark:bg-white/[0.04] dark:text-slate-400">
          <span>ঘনত্ব স্কেল (যেকোনো বিভাগ বা জেলায় ক্লিক করে ক্লাব দেখুন):</span>
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded border border-slate-300 bg-white dark:border-white/20 dark:bg-[#102230]" /> ০ ক্লাব
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-emerald-200 dark:bg-emerald-500/40" /> ১ ক্লাব
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-[#059669]" /> ২–৪ ক্লাব
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-[#022C22] dark:bg-emerald-300" /> ৫+ ক্লাব
            </span>
          </div>
        </div>

        {/* 8 Division Cards with ALL District Heat Tiles */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {geoBreakdown.divisions.map(({ division, dists, total }) => {
            const isDivSelected =
              selectedRegion?.kind === 'division' && selectedRegion.label === division;
            const headerBg =
              total >= 5
                ? 'bg-[#022C22] text-white dark:bg-emerald-600'
                : total >= 2
                  ? 'bg-[#065F46] text-white dark:bg-emerald-700/80'
                  : total === 1
                    ? 'bg-emerald-100 text-[#064E3B] dark:bg-emerald-500/20 dark:text-emerald-200'
                    : 'bg-[#F4F7F6] text-[#47635A] dark:bg-white/[0.05] dark:text-slate-300';

            return (
              <article
                key={division}
                className={`h-fit overflow-hidden rounded-2xl border bg-white transition-all dark:bg-[#0D1C29] ${
                  isDivSelected
                    ? 'border-[#059669] ring-2 ring-[#059669]/25 dark:border-emerald-400'
                    : 'border-[#10231C]/10 dark:border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedRegion((prev) =>
                      prev?.kind === 'division' && prev.label === division
                        ? null
                        : { kind: 'division', label: division },
                    )
                  }
                  className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors ${headerBg}`}
                >
                  <div>
                    <p className="text-sm font-bold">{division} বিভাগ</p>
                    <p className="text-[10px] opacity-80 tabular-nums">
                      {toBanglaDigits(dists.length)} জেলা
                    </p>
                  </div>
                  <span className="rounded-lg bg-white/20 px-2 py-0.5 text-sm font-extrabold tabular-nums dark:bg-black/20">
                    {toBanglaDigits(total)}
                  </span>
                </button>

                <div className="flex flex-wrap gap-1.5 p-3">
                  {dists.map((dist) => {
                    const count = geoBreakdown.byDistrict[dist]?.length || 0;
                    const isDistSelected =
                      selectedRegion?.kind === 'district' && selectedRegion.label === dist;
                    const tileStyle =
                      count >= 5
                        ? 'border-[#022C22] bg-[#022C22] text-white font-bold dark:border-emerald-400 dark:bg-emerald-500 dark:text-[#041F1B]'
                        : count >= 2
                          ? 'border-[#059669] bg-[#059669] text-white font-bold'
                          : count === 1
                            ? 'border-emerald-300 bg-emerald-100 text-[#064E3B] font-bold dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : 'border-[#10231C]/10 bg-[#F8FAF9] text-[#47635A] hover:border-[#059669]/40 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-emerald-500/40';

                    return (
                      <button
                        key={dist}
                        type="button"
                        onClick={() =>
                          setSelectedRegion((prev) =>
                            prev?.kind === 'district' && prev.label === dist
                              ? null
                              : { kind: 'district', label: dist },
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-all tabular-nums ${tileStyle} ${
                          isDistSelected ? 'ring-2 ring-amber-400' : ''
                        }`}
                      >
                        <span>{dist}</span>
                        {count > 0 && (
                          <span
                            className={`rounded px-1 text-[10px] font-extrabold ${
                              count >= 2
                                ? 'bg-white/25 text-white'
                                : 'bg-[#065F46] text-white dark:bg-emerald-500 dark:text-[#041F1B]'
                            }`}
                          >
                            {toBanglaDigits(count)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>

        {/* Explicit Unmapped / Central Bucket (ensures 100% KPI parity even for legacy 'বাংলাদেশ') */}
        {geoBreakdown.unmappedClubs.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-xs dark:border-amber-500/25 dark:bg-amber-500/10">
            <div className="min-w-0">
              <p className="font-bold text-amber-950 dark:text-amber-200">
                কেন্দ্রীয় / জেলা অনির্ধারিত ক্লাব ({toBanglaDigits(geoBreakdown.unmappedClubs.length)} টি)
              </p>
              <p className="mt-0.5 text-[11px] text-amber-900 dark:text-amber-200/80">
                এই ক্লাবগুলোর জেলায় নির্দিষ্ট জেলার বদলে “বাংলাদেশ” বা খালি মান সংরক্ষিত আছে — সব ক্লাব তালিকায় গিয়ে “বিস্তারিত” থেকে জেলা নির্ধারণ করতে পারবেন।
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setSelectedRegion((prev) =>
                  prev?.kind === 'other'
                    ? null
                    : { kind: 'other', label: 'কেন্দ্রীয় / জেলা অনির্ধারিত' },
                )
              }
              className="shrink-0 rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-100 dark:hover:bg-amber-500/30"
            >
              {selectedRegion?.kind === 'other' ? 'লুকান' : 'তালিকা দেখুন'}
            </button>
          </div>
        )}

        {/* Selected Region Drilldown List */}
        {selectedRegion && (
          <div className="rounded-2xl border border-[#059669]/25 bg-[#ECFDF5]/60 p-4 space-y-2.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#064E3B] tabular-nums dark:text-emerald-200">
                {selectedRegion.label} — {toBanglaDigits(selectedRegionClubs.length)} টি ক্লাব
              </p>
              <button
                type="button"
                onClick={() => setSelectedRegion(null)}
                className="text-xs font-semibold text-[#065F46] hover:underline dark:text-emerald-300"
              >
                বন্ধ করুন
              </button>
            </div>
            {selectedRegionClubs.length === 0 ? (
              <p className="text-xs text-[#47635A] dark:text-slate-300">এই এলাকায় এখনো কোনো নিবন্ধিত ক্লাব নেই।</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {selectedRegionClubs.map((c) => {
                  const st = getEffectiveClubStatus(c);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0D1C29]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#10231C] dark:text-white">{c.nameBn}</p>
                        <p className="truncate text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                          জেলা: {c.district || 'অনির্ধারিত'} · সদস্য: {toBanglaDigits(c.memberCount || 0)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                        {SUBSCRIPTION_STATUS_LABELS[st]} · {getPlanNameBn(c.planName || c.planId)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        {/* Cohort Retention */}
        <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-3 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#059669] dark:text-emerald-400" />
            <h3 className="text-base font-bold text-[#10231C] dark:text-white">কোহর্ট রিটেনশন</h3>
          </div>
          {cohorts.length === 0 ? (
            <p className="rounded-xl bg-[#F4F7F6] px-4 py-3 text-xs text-[#47635A] dark:bg-white/[0.04] dark:text-slate-400">
              পর্যাপ্ত ক্লাব নিবন্ধন তথ্য নেই। নতুন ক্লাব যুক্ত হলে মাসভিত্তিক সক্রিয় থাকার হার দেখা যাবে।
            </p>
          ) : (
            <div className="space-y-2.5">
              {cohorts.map((c) => {
                const pct = Math.round((c.active / Math.max(1, c.total)) * 100);
                return (
                  <div key={c.month} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold tabular-nums">
                      <span className="text-[#10231C] dark:text-slate-200">{toBanglaDigits(c.month)}</span>
                      <span className="text-[#065F46] dark:text-emerald-300">
                        {toBanglaDigits(c.active)} / {toBanglaDigits(c.total)} সক্রিয় ({toBanglaDigits(pct)}%)
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#059669] to-emerald-400" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Broadcast Delivery Stats */}
        <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-3 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#059669] dark:text-emerald-400" />
            <h3 className="text-base font-bold text-[#10231C] dark:text-white">ব্রডকাস্ট ডেলিভারি পরিসংখ্যান</h3>
          </div>
          {broadcasts.length === 0 ? (
            <p className="rounded-xl bg-[#F4F7F6] px-4 py-3 text-xs text-[#47635A] dark:bg-white/[0.04] dark:text-slate-400">
              এখনো কোনো ব্রডকাস্ট পাঠানো হয়নি। বাম মেনু থেকে “ব্রডকাস্ট” ট্যাবে গিয়ে প্রথম ঘোষণা পাঠাতে পারবেন।
            </p>
          ) : (
            <div className="max-h-60 space-y-2.5 overflow-y-auto">
              {broadcasts.slice(0, 6).map((b) => {
                const dPct = Math.round(((b.deliveredCount || 0) / maxDelivered) * 100);
                const rPct = Math.round(((b.readCount || 0) / Math.max(1, b.deliveredCount || 1)) * 100);
                return (
                  <div key={b.id} className="space-y-1 rounded-xl border border-[#10231C]/8 bg-white p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="flex justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-[#10231C] dark:text-white">{b.title}</span>
                      <span className="shrink-0 tabular-nums text-[#47635A] dark:text-slate-400">
                        পৌঁছেছে {toBanglaDigits(b.deliveredCount || 0)} · পড়েছেন {toBanglaDigits(b.readCount || 0)} ({toBanglaDigits(rPct)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#059669] to-emerald-400" style={{ width: `${Math.max(4, dPct)}%` }} />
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
