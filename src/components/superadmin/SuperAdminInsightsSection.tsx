import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileText,
  MapPin,
} from 'lucide-react';
import { downloadCsv } from '../../lib/export';
import { BANGLA_MONTHS, formatCompactMoneyBn, getPlanNameBn, toBanglaDigits } from '../../lib/format';
import { BD_DIVISIONS_DISTRICTS } from '../../types/features2';
import type { UserProfile } from '../../types/club';
import {
  SUBSCRIPTION_STATUS_LABELS,
  getEffectiveClubStatus,
  type ClubRecord,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from '../../types/platform';
import { ADMIN_CARD_CLS } from './AdminUI';

type InsightsRange = '7d' | '30d' | '90d' | 'year' | 'custom';

interface Props {
  clubs: ClubRecord[];
  users: UserProfile[];
  payments: SubscriptionPayment[];
  plans: SubscriptionPlan[];
  onSelectDistrict: (district: string) => void;
  onOpenClub: (club: ClubRecord) => void;
  onOpenHealth?: () => void;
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

const DIVISION_MAP_POLYGONS: Array<{ name: string; points: string; lx: number; ly: number }> = [
  { name: 'রংপুর', points: '52,18 98,14 118,52 94,74 44,62', lx: 80, ly: 44 },
  { name: 'রাজশাহী', points: '40,66 94,76 106,118 68,136 30,112', lx: 68, ly: 102 },
  { name: 'ময়মনসিংহ', points: '104,58 158,64 166,104 122,110 100,82', lx: 134, ly: 88 },
  { name: 'সিলেট', points: '162,64 218,74 210,122 168,118 164,92', lx: 190, ly: 96 },
  { name: 'ঢাকা', points: '98,114 164,108 166,158 128,176 92,154', lx: 130, ly: 142 },
  { name: 'খুলনা', points: '44,136 92,140 96,214 54,226 36,184', lx: 66, ly: 180 },
  { name: 'বরিশাল', points: '96,178 142,174 146,226 104,230', lx: 120, ly: 204 },
  { name: 'চট্টগ্রাম', points: '146,158 192,130 226,204 206,254 176,248 154,196', lx: 186, ly: 196 },
];

const PLAN_BAR_COLORS = ['#059669', '#0D9488', '#0284C7', '#D97706', '#6366F1'];

function resolveCanonicalDistrict(raw: string | undefined): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  if (ALL_CANONICAL_DISTRICTS.includes(clean)) return clean;
  const lower = clean.toLowerCase();
  if (DISTRICT_ALIAS_MAP[lower]) return DISTRICT_ALIAS_MAP[lower];
  for (const dist of ALL_CANONICAL_DISTRICTS) {
    if (clean.includes(dist)) return dist;
  }
  for (const [alias, canonical] of Object.entries(DISTRICT_ALIAS_MAP)) {
    if (lower.includes(alias)) return canonical;
  }
  return null;
}

function getDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatShortDateBn(ms: number): string {
  const d = new Date(ms);
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()].slice(0, 4)}`;
}

function formatMonthBn(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return toBanglaDigits(ym);
  return `${BANGLA_MONTHS[m - 1]} ${toBanglaDigits(y)}`;
}

function pctDelta(curr: number, prev: number): { label: string; positive: boolean; neutral: boolean } {
  if (prev === 0) {
    if (curr === 0) return { label: '০%', positive: true, neutral: true };
    return { label: `+${toBanglaDigits(curr)} নতুন`, positive: true, neutral: false };
  }
  const diff = Math.round(((curr - prev) / prev) * 100);
  if (diff === 0) return { label: '০%', positive: true, neutral: true };
  return {
    label: `${diff > 0 ? '+' : ''}${toBanglaDigits(diff)}%`,
    positive: diff > 0,
    neutral: false,
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function SuperAdminInsightsSection({
  clubs,
  users,
  payments,
  plans,
  onSelectDistrict,
  onOpenClub,
  onOpenHealth,
}: Props) {
  const [range, setRange] = useState<InsightsRange>('30d');
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date(Date.now() - 30 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [hoverBucketIdx, setHoverBucketIdx] = useState<number | null>(null);
  const [activeDivision, setActiveDivision] = useState<string | null>(null);

  const visibleClubs = useMemo(() => clubs.filter((c) => !c.archived), [clubs]);

  const bounds = useMemo(() => {
    const now = Date.now();
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    let startMs = now - 30 * 86400000;
    let endMs = endOfToday.getTime();
    if (range === '7d') {
      startMs = endMs - 7 * 86400000;
    } else if (range === '30d') {
      startMs = endMs - 30 * 86400000;
    } else if (range === '90d') {
      startMs = endMs - 90 * 86400000;
    } else if (range === 'year') {
      const jan1 = new Date(new Date().getFullYear(), 0, 1);
      startMs = jan1.getTime();
    } else {
      const f = new Date(customFrom);
      const t = new Date(customTo);
      if (!Number.isNaN(f.getTime())) startMs = f.getTime();
      if (!Number.isNaN(t.getTime())) {
        t.setHours(23, 59, 59, 999);
        endMs = t.getTime();
      }
      if (endMs < startMs) [startMs, endMs] = [endMs, startMs];
    }
    const span = Math.max(86400000, endMs - startMs);
    return {
      startMs,
      endMs,
      prevStartMs: startMs - span,
      prevEndMs: startMs - 1,
      days: Math.max(1, Math.round(span / 86400000)),
    };
  }, [range, customFrom, customTo]);

  const analytics = useMemo(() => {
    const inRange = (ms: number) => ms >= bounds.startMs && ms <= bounds.endMs;
    const inPrev = (ms: number) => ms >= bounds.prevStartMs && ms <= bounds.prevEndMs;

    const newClubsCurr = visibleClubs.filter((c) => inRange(c.createdAt?.toMillis?.() ?? 0)).length;
    const newClubsPrev = visibleClubs.filter((c) => inPrev(c.createdAt?.toMillis?.() ?? 0)).length;

    const activeClubsCurr = visibleClubs.filter((c) => {
      const lastMs = c.lastActiveAt?.toMillis?.() ?? c.createdAt?.toMillis?.() ?? 0;
      return inRange(lastMs) && !c.suspended;
    }).length;
    const activeClubsPrev = visibleClubs.filter((c) => {
      const lastMs = c.lastActiveAt?.toMillis?.() ?? c.createdAt?.toMillis?.() ?? 0;
      return inPrev(lastMs) && !c.suspended;
    }).length;

    const totalMembers = visibleClubs.reduce((sum, c) => sum + Number(c.memberCount || 0), 0);
    const newMembersCurr = visibleClubs
      .filter((c) => inRange(c.createdAt?.toMillis?.() ?? 0))
      .reduce((sum, c) => sum + Number(c.memberCount || 0), 0);
    const newMembersPrev = visibleClubs
      .filter((c) => inPrev(c.createdAt?.toMillis?.() ?? 0))
      .reduce((sum, c) => sum + Number(c.memberCount || 0), 0);

    const confirmedPayments = payments.filter((p) => p.status === 'confirmed');
    const revenueCurr = confirmedPayments
      .filter((p) => inRange(p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const revenuePrev = confirmedPayments
      .filter((p) => inPrev(p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    // MRR from active paid clubs using plan monthly prices
    const planPriceMap = new Map<string, number>();
    plans.forEach((p) => planPriceMap.set(p.id, Number(p.monthlyPrice || 0)));
    const paidActiveClubs = visibleClubs.filter((c) => {
      const st = getEffectiveClubStatus(c);
      return st === 'active' && !c.lifetimeFree && (planPriceMap.get(c.planId) || 0) > 0;
    });
    const mrr = paidActiveClubs.reduce((sum, c) => sum + (planPriceMap.get(c.planId) || 0), 0);

    // Trial -> Paid conversion
    const paidClubIds = new Set(confirmedPayments.map((p) => p.clubId));
    const trialOrPaidCount = visibleClubs.filter((c) => !c.isOwnerClub && !c.lifetimeFree).length;
    const convertedCount = visibleClubs.filter(
      (c) =>
        !c.isOwnerClub &&
        !c.lifetimeFree &&
        (paidClubIds.has(c.id) || getEffectiveClubStatus(c) === 'active'),
    ).length;
    const conversionPct = trialOrPaidCount > 0 ? Math.round((convertedCount / trialOrPaidCount) * 100) : 0;

    // Churn %
    const churnEligible = visibleClubs.filter((c) => !c.isOwnerClub && !c.lifetimeFree);
    const churnedClubs = churnEligible.filter((c) => {
      const st = getEffectiveClubStatus(c);
      return st === 'expired' || st === 'suspended';
    });
    const churnPct = churnEligible.length > 0 ? Math.round((churnedClubs.length / churnEligible.length) * 100) : 0;

    // Funnel: signup -> club created -> first member added -> paid
    const funnelSignup = Math.max(users.length, visibleClubs.length);
    const funnelCreated = visibleClubs.length;
    const funnelMemberAdded = visibleClubs.filter((c) => Number(c.memberCount || 0) >= 1).length;
    const funnelPaid = visibleClubs.filter(
      (c) => paidClubIds.has(c.id) || (getEffectiveClubStatus(c) === 'active' && !c.lifetimeFree),
    ).length;

    return {
      totalClubs: visibleClubs.length,
      activeClubsCurr,
      activeClubsPrev,
      newClubsCurr,
      newClubsPrev,
      totalMembers,
      newMembersCurr,
      newMembersPrev,
      revenueCurr,
      revenuePrev,
      mrr,
      conversionPct,
      convertedCount,
      trialOrPaidCount,
      churnPct,
      churnedCount: churnedClubs.length,
      churnEligibleCount: churnEligible.length,
      funnel: [
        { key: 'signup', label: 'নিবন্ধিত অ্যাকাউন্ট', count: funnelSignup },
        { key: 'club', label: 'ক্লাব তৈরি', count: funnelCreated },
        { key: 'member', label: 'প্রথম সদস্য যুক্ত', count: funnelMemberAdded },
        { key: 'paid', label: 'পেইড প্ল্যান', count: funnelPaid },
      ],
    };
  }, [visibleClubs, users, payments, plans, bounds]);

  // Growth chart buckets (daily for <= 31 days, weekly otherwise)
  const growthSeries = useMemo(() => {
    const useWeekly = bounds.days > 35;
    const bucketCount = useWeekly ? Math.min(12, Math.max(4, Math.ceil(bounds.days / 7))) : Math.min(14, Math.max(7, bounds.days));
    const stepMs = (bounds.endMs - bounds.startMs + 1) / bucketCount;

    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const bStart = bounds.startMs + i * stepMs;
      const bEnd = i === bucketCount - 1 ? bounds.endMs : bStart + stepMs - 1;
      return {
        key: getDateKey(bStart),
        label: formatShortDateBn(bStart),
        clubs: 0,
        members: 0,
        startMs: bStart,
        endMs: bEnd,
      };
    });

    for (const c of visibleClubs) {
      const ms = c.createdAt?.toMillis?.() ?? 0;
      if (ms < bounds.startMs || ms > bounds.endMs) continue;
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((ms - bounds.startMs) / stepMs)));
      buckets[idx].clubs += 1;
      buckets[idx].members += Number(c.memberCount || 0);
    }

    const maxClubs = Math.max(1, ...buckets.map((b) => b.clubs));
    const maxMembers = Math.max(1, ...buckets.map((b) => b.members));
    return { buckets, maxClubs, maxMembers };
  }, [visibleClubs, bounds]);

  // Division & District ranked breakdown
  const geo = useMemo(() => {
    const byDistrict: Record<string, ClubRecord[]> = {};
    const byDivision: Record<string, ClubRecord[]> = {};
    const unmapped: ClubRecord[] = [];

    for (const div of Object.keys(BD_DIVISIONS_DISTRICTS)) {
      byDivision[div] = [];
    }

    for (const c of visibleClubs) {
      const canonical = resolveCanonicalDistrict(c.district);
      if (canonical) {
        if (!byDistrict[canonical]) byDistrict[canonical] = [];
        byDistrict[canonical].push(c);
        const div = Object.entries(BD_DIVISIONS_DISTRICTS).find(([, dists]) => dists.includes(canonical))?.[0];
        if (div) byDivision[div].push(c);
      } else {
        unmapped.push(c);
      }
    }

    const rankedDistricts = Object.entries(byDistrict)
      .map(([district, list]) => {
        const div = Object.entries(BD_DIVISIONS_DISTRICTS).find(([, dists]) => dists.includes(district))?.[0] || '';
        return { district, division: div, count: list.length, members: list.reduce((s, c) => s + Number(c.memberCount || 0), 0) };
      })
      .sort((a, b) => b.count - a.count || b.members - a.members);

    const visibleRanked = activeDivision
      ? rankedDistricts.filter((d) => d.division === activeDivision)
      : rankedDistricts;

    const maxDivCount = Math.max(1, ...Object.values(byDivision).map((l) => l.length));
    const maxDistCount = Math.max(1, ...rankedDistricts.map((d) => d.count));

    return {
      byDistrict,
      byDivision,
      unmapped,
      rankedDistricts,
      visibleRanked,
      maxDivCount,
      maxDistCount,
      activeDistrictsCount: rankedDistricts.length,
    };
  }, [visibleClubs, activeDivision]);

  // Plan distribution + revenue by plan
  const planBreakdown = useMemo(() => {
    const confirmedByPlan = new Map<string, number>();
    for (const p of payments) {
      if (p.status !== 'confirmed') continue;
      const ms = p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0;
      if (ms < bounds.startMs || ms > bounds.endMs) continue;
      const key = p.planId || 'other';
      confirmedByPlan.set(key, (confirmedByPlan.get(key) || 0) + Number(p.amount || 0));
    }

    const map = new Map<string, { id: string; label: string; clubs: number; revenue: number }>();
    for (const c of visibleClubs) {
      const id = c.lifetimeFree ? 'lifetime_free' : c.planId || 'starter';
      const label = c.lifetimeFree ? 'আজীবন ফ্রি' : getPlanNameBn(c.planName || c.planId);
      const curr = map.get(id) || { id, label, clubs: 0, revenue: confirmedByPlan.get(id) || 0 };
      curr.clubs += 1;
      map.set(id, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.clubs - a.clubs || b.revenue - a.revenue);
  }, [visibleClubs, payments, bounds]);

  // Compact Cohort Retention (only cohorts with data)
  const cohorts = useMemo(() => {
    const map = new Map<string, { month: string; total: number; active: number }>();
    for (const c of visibleClubs) {
      const dt = c.createdAt?.toDate?.();
      if (!dt) continue;
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const curr = map.get(ym) || { month: ym, total: 0, active: 0 };
      curr.total += 1;
      const st = getEffectiveClubStatus(c);
      if (st === 'active' || st === 'trial' || st === 'lifetime_free') curr.active += 1;
      map.set(ym, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 8);
  }, [visibleClubs]);

  // Top active clubs
  const topClubs = useMemo(() => {
    return [...visibleClubs]
      .sort((a, b) => {
        const lm = (b.lastActiveAt?.toMillis?.() ?? 0) - (a.lastActiveAt?.toMillis?.() ?? 0);
        if (lm !== 0 && Math.abs(lm) > 86400000) return lm;
        return Number(b.memberCount || 0) - Number(a.memberCount || 0);
      })
      .slice(0, 6);
  }, [visibleClubs]);

  const handleExportCsv = () => {
    const headers = ['মেট্রিক', 'মান'];
    const rows = [
      ['মোট ক্লাব', String(analytics.totalClubs)],
      ['সক্রিয় ক্লাব (রেঞ্জে)', String(analytics.activeClubsCurr)],
      ['নতুন ক্লাব (রেঞ্জে)', String(analytics.newClubsCurr)],
      ['মোট সদস্য', String(analytics.totalMembers)],
      ['আয় (রেঞ্জে)', String(analytics.revenueCurr)],
      ['মাসিক পুনরাবৃত্ত আয় (MRR)', String(analytics.mrr)],
      ['ট্রায়াল থেকে পেইড রূপান্তর (%)', String(analytics.conversionPct)],
      ['চার্ন হার (%)', String(analytics.churnPct)],
      ...geo.rankedDistricts.map((d) => [`জেলা: ${d.district}`, String(d.count)]),
    ];
    downloadCsv(`insights-report-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleExportPdf = () => {
    const rowsHtml = geo.rankedDistricts
      .map(
        (d) =>
          `<tr><td style="padding:6px;border-bottom:1px solid #e5e7eb">${escapeHtml(d.district)}</td><td style="padding:6px;border-bottom:1px solid #e5e7eb;text-align:right">${toBanglaDigits(d.count)}</td><td style="padding:6px;border-bottom:1px solid #e5e7eb;text-align:right">${toBanglaDigits(d.members)}</td></tr>`,
      )
      .join('');
    const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>ইনসাইট রিপোর্ট</title><style>body{font-family:sans-serif;padding:24px;color:#10231C}h1{font-size:20px;margin:0 0 12px}table{width:100%;border-collapse:collapse;margin-top:16px}th{background:#f3f7f5;padding:8px;text-align:left;font-size:12px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}.card{border:1px solid #d1fae5;border-radius:10px;padding:10px}.lbl{font-size:11px;color:#47635A}.val{font-size:18px;font-weight:700;margin-top:4px}</style></head><body><h1>ক্লাব ম্যানেজার — ইনসাইট ও ম্যাপ রিপোর্ট</h1><div class="grid"><div class="card"><div class="lbl">মোট ক্লাব</div><div class="val">${toBanglaDigits(analytics.totalClubs)}</div></div><div class="card"><div class="lbl">সক্রিয় ক্লাব</div><div class="val">${toBanglaDigits(analytics.activeClubsCurr)}</div></div><div class="card"><div class="lbl">মোট আয়</div><div class="val">৳${toBanglaDigits(analytics.revenueCurr)}</div></div><div class="card"><div class="lbl">মাসিক আয় (MRR)</div><div class="val">৳${toBanglaDigits(analytics.mrr)}</div></div></div><table><thead><tr><th>জেলা</th><th style="text-align:right">ক্লাব</th><th style="text-align:right">সদস্য</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="3" style="padding:8px">কোনো তথ্য নেই</td></tr>'}</tbody></table></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `insights-report-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const kpiCards = [
    {
      label: 'মোট ক্লাব',
      value: toBanglaDigits(analytics.totalClubs),
      delta: pctDelta(analytics.newClubsCurr, analytics.newClubsPrev),
    },
    {
      label: 'সক্রিয় ক্লাব',
      value: toBanglaDigits(analytics.activeClubsCurr),
      delta: pctDelta(analytics.activeClubsCurr, analytics.activeClubsPrev),
    },
    {
      label: 'নতুন ক্লাব',
      value: toBanglaDigits(analytics.newClubsCurr),
      delta: pctDelta(analytics.newClubsCurr, analytics.newClubsPrev),
    },
    {
      label: 'মোট সদস্য',
      value: toBanglaDigits(analytics.totalMembers),
      delta: pctDelta(analytics.newMembersCurr, analytics.newMembersPrev),
    },
    {
      label: 'আয় (সময়কালে)',
      value: formatCompactMoneyBn(analytics.revenueCurr),
      delta: pctDelta(analytics.revenueCurr, analytics.revenuePrev),
    },
    {
      label: 'মাসিক আয় (MRR)',
      value: formatCompactMoneyBn(analytics.mrr),
      delta: { label: 'সক্রিয় পেইড', positive: true, neutral: true },
    },
    {
      label: 'ট্রায়াল → পেইড',
      value: `${toBanglaDigits(analytics.conversionPct)}%`,
      delta: {
        label: `${toBanglaDigits(analytics.convertedCount)}/${toBanglaDigits(analytics.trialOrPaidCount)}`,
        positive: analytics.conversionPct > 0,
        neutral: analytics.trialOrPaidCount === 0,
      },
    },
    {
      label: 'চার্ন হার',
      value: `${toBanglaDigits(analytics.churnPct)}%`,
      delta: {
        label: `${toBanglaDigits(analytics.churnedCount)}টি`,
        positive: analytics.churnPct === 0,
        neutral: analytics.churnedCount === 0,
      },
    },
  ];

  const totalPlanClubs = Math.max(1, planBreakdown.reduce((s, p) => s + p.clubs, 0));

  return (
    <div className="space-y-4">
      {/* Date Range & Export Bar */}
      <div className={`${ADMIN_CARD_CLS} flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center lg:justify-between`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['7d', '৭ দিন'],
              ['30d', '৩০ দিন'],
              ['90d', '৩ মাস'],
              ['year', 'এই বছর'],
              ['custom', 'নিজের তারিখ'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                range === id
                  ? 'bg-[#064E3B] text-white dark:bg-emerald-600'
                  : 'bg-[#F3F7F5] text-[#47635A] hover:text-[#10231C] dark:bg-white/[0.05] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
          {range === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5 pl-1">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="শুরুর তারিখ"
                className="min-h-[34px] rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
              />
              <span className="text-xs text-[#47635A] dark:text-slate-400">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="শেষের তারিখ"
                className="min-h-[34px] rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          {onOpenHealth && (
            <button
              type="button"
              onClick={onOpenHealth}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#072B22] hover:bg-[#F3F7F5] dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200"
            >
              সিস্টেম হেলথ
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
          >
            <Download className="h-3.5 w-3.5" /> CSV ডাউনলোড
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#047857]"
          >
            <FileText className="h-3.5 w-3.5" /> রিপোর্ট ডাউনলোড
          </button>
        </div>
      </div>

      {/* 8 Real KPI Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpiCards.map((k) => (
          <div key={k.label} className={`${ADMIN_CARD_CLS} p-4`}>
            <p className="text-[11px] font-semibold text-[#47635A] dark:text-slate-400">{k.label}</p>
            <p className="mt-1.5 text-xl font-extrabold tracking-tight text-[#072B22] tabular-nums dark:text-white">
              {k.value}
            </p>
            <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold tabular-nums">
              {!k.delta.neutral &&
                (k.delta.positive ? (
                  <ArrowUpRight className="h-3 w-3 text-[#059669] dark:text-emerald-400" />
                ) : (
                  <ArrowDownRight className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                ))}
              <span
                className={
                  k.delta.neutral
                    ? 'text-[#47635A] dark:text-slate-400'
                    : k.delta.positive
                      ? 'text-[#059669] dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                }
              >
                {k.delta.label}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Growth Chart + Funnel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className={`${ADMIN_CARD_CLS} p-5 lg:col-span-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#072B22] dark:text-white">ক্লাব ও সদস্য বৃদ্ধি</h2>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-[#47635A] dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#059669]" /> নতুন ক্লাব
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#0284C7]" /> যুক্ত সদস্য
              </span>
            </div>
          </div>

          <div className="relative mt-4">
            <svg
              viewBox="0 0 640 210"
              className="h-48 w-full overflow-visible sm:h-52"
              role="img"
              aria-label="ক্লাব ও সদস্য বৃদ্ধির চার্ট"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = 175 - t * 145;
                return (
                  <g key={t}>
                    <line
                      x1={32}
                      y1={y}
                      x2={630}
                      y2={y}
                      stroke="currentColor"
                      className="text-[#10231C]/8 dark:text-white/8"
                      strokeDasharray={t === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={26}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[#47635A] text-[10px] tabular-nums dark:fill-slate-400"
                    >
                      {toBanglaDigits(Math.round(growthSeries.maxClubs * t))}
                    </text>
                  </g>
                );
              })}

              {growthSeries.buckets.map((b, i) => {
                const slotW = 598 / growthSeries.buckets.length;
                const xCenter = 32 + i * slotW + slotW / 2;
                const barW = Math.min(18, Math.max(5, slotW * 0.3));
                const clubH = b.clubs > 0 ? Math.max(4, (b.clubs / growthSeries.maxClubs) * 145) : 0;
                const memH = b.members > 0 ? Math.max(4, (b.members / growthSeries.maxMembers) * 145) : 0;
                const isHover = hoverBucketIdx === i;
                return (
                  <g
                    key={b.key}
                    onMouseEnter={() => setHoverBucketIdx(i)}
                    onMouseLeave={() => setHoverBucketIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={32 + i * slotW}
                      y={24}
                      width={slotW}
                      height={155}
                      fill="currentColor"
                      className={isHover ? 'text-emerald-500/8' : 'text-transparent'}
                    />
                    <rect
                      x={xCenter - barW - 1}
                      y={175 - clubH}
                      width={barW}
                      height={clubH}
                      rx={3}
                      fill="#059669"
                    />
                    <rect
                      x={xCenter + 1}
                      y={175 - memH}
                      width={barW}
                      height={memH}
                      rx={3}
                      fill="#0284C7"
                    />
                    {(growthSeries.buckets.length <= 10 || i % 2 === 0) && (
                      <text
                        x={xCenter}
                        y={194}
                        textAnchor="middle"
                        className="fill-[#47635A] text-[9.5px] dark:fill-slate-400"
                      >
                        {b.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {hoverBucketIdx !== null && growthSeries.buckets[hoverBucketIdx] && (
              <div className="pointer-events-none absolute right-2 top-1 rounded-xl border border-[#10231C]/12 bg-white px-3 py-2 text-[11px] shadow-md dark:border-white/12 dark:bg-[#0D1C29]">
                <p className="font-bold text-[#10231C] dark:text-white">
                  {growthSeries.buckets[hoverBucketIdx].label}
                </p>
                <p className="mt-0.5 tabular-nums text-[#059669] dark:text-emerald-300">
                  নতুন ক্লাব: {toBanglaDigits(growthSeries.buckets[hoverBucketIdx].clubs)}
                </p>
                <p className="tabular-nums text-sky-700 dark:text-sky-300">
                  যুক্ত সদস্য: {toBanglaDigits(growthSeries.buckets[hoverBucketIdx].members)}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Conversion Funnel */}
        <section className={`${ADMIN_CARD_CLS} space-y-3 p-5`}>
          <h2 className="text-sm font-bold text-[#072B22] dark:text-white">রূপান্তর ফানেল</h2>
          <div className="space-y-3">
            {analytics.funnel.map((step, idx) => {
              const base = Math.max(1, analytics.funnel[0].count);
              const prevCount = idx === 0 ? step.count : Math.max(1, analytics.funnel[idx - 1].count);
              const widthPct = Math.max(step.count > 0 ? 10 : 0, Math.round((step.count / base) * 100));
              const dropPct = idx === 0 ? 0 : Math.max(0, Math.round(((prevCount - step.count) / prevCount) * 100));
              return (
                <div key={step.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-[#10231C] dark:text-slate-200">{step.label}</span>
                    <span className="font-bold text-[#064E3B] dark:text-emerald-300">
                      {toBanglaDigits(step.count)}
                      {idx > 0 && dropPct > 0 && (
                        <span className="ml-1.5 text-[10.5px] font-medium text-rose-600 dark:text-rose-400">
                          -{toBanglaDigits(dropPct)}%
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#EEF3F0] dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#064E3B] to-[#10B981] transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bangladesh District Map + Ranked District Bars */}
      <section className={`${ADMIN_CARD_CLS} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
            <h2 className="text-sm font-bold text-[#072B22] dark:text-white">
              বাংলাদেশ জেলা ভিত্তিক বিস্তার ({toBanglaDigits(geo.activeDistrictsCount)} / ৬৪ জেলা)
            </h2>
          </div>
          {activeDivision && (
            <button
              type="button"
              onClick={() => setActiveDivision(null)}
              className="text-xs font-bold text-[#059669] hover:underline dark:text-emerald-400"
            >
              সব বিভাগ দেখান ({activeDivision})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Proportional SVG Division Map */}
          <div className="flex items-center justify-center rounded-2xl bg-[#F5F9F7] p-4 dark:bg-white/[0.03] lg:col-span-5">
            <svg viewBox="0 0 260 270" className="h-64 w-full max-w-[260px]" role="img" aria-label="বাংলাদেশের বিভাগভিত্তিক মানচিত্র">
              {DIVISION_MAP_POLYGONS.map((poly) => {
                const count = geo.byDivision[poly.name]?.length || 0;
                const intensity = count / geo.maxDivCount;
                const fill =
                  count === 0
                    ? '#E2ECE7'
                    : intensity > 0.66
                      ? '#065F46'
                      : intensity > 0.33
                        ? '#059669'
                        : '#6EE7B7';
                const selected = activeDivision === poly.name;
                return (
                  <g
                    key={poly.name}
                    className="cursor-pointer transition-opacity hover:opacity-90"
                    onClick={() => setActiveDivision((prev) => (prev === poly.name ? null : poly.name))}
                  >
                    <polygon
                      points={poly.points}
                      fill={fill}
                      stroke={selected ? '#F59E0B' : '#FFFFFF'}
                      strokeWidth={selected ? 2.5 : 1.5}
                      strokeLinejoin="round"
                    />
                    <text
                      x={poly.lx}
                      y={poly.ly - 2}
                      textAnchor="middle"
                      className={`text-[9.5px] font-bold ${count > 0 && intensity > 0.33 ? 'fill-white' : 'fill-[#10231C]'}`}
                    >
                      {poly.name}
                    </text>
                    <text
                      x={poly.lx}
                      y={poly.ly + 10}
                      textAnchor="middle"
                      className={`text-[9px] font-semibold tabular-nums ${count > 0 && intensity > 0.33 ? 'fill-emerald-100' : 'fill-[#47635A]'}`}
                    >
                      {toBanglaDigits(count)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Ranked District Bars (click to filter All Clubs) */}
          <div className="space-y-2.5 lg:col-span-7">
            {geo.visibleRanked.length === 0 ? (
              <div className="flex h-full min-h-[140px] items-center justify-center rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F4F7F6]/60 p-4 text-xs text-[#47635A] dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-400">
                এই বিভাগে কোনো নিবন্ধিত ক্লাব নেই।
              </div>
            ) : (
              geo.visibleRanked.map((d) => {
                const widthPct = Math.max(8, Math.round((d.count / geo.maxDistCount) * 100));
                const sharePct = Math.round((d.count / Math.max(1, visibleClubs.length)) * 100);
                return (
                  <button
                    key={d.district}
                    type="button"
                    onClick={() => onSelectDistrict(d.district)}
                    className="group block w-full rounded-xl border border-[#10231C]/8 bg-[#F9FBFA] px-3.5 py-2.5 text-left transition hover:border-[#059669]/45 hover:bg-emerald-50/50 dark:border-white/8 dark:bg-white/[0.03] dark:hover:border-emerald-400/40"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#10231C] group-hover:text-[#065F46] dark:text-white dark:group-hover:text-emerald-300">
                        {d.district}
                        <span className="ml-1.5 font-normal text-[#47635A] dark:text-slate-400">
                          {d.division}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-[#064E3B] dark:text-emerald-300">
                        {toBanglaDigits(d.count)} ক্লাব · {toBanglaDigits(sharePct)}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E5EEEA] dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#059669] to-[#10B981]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}

            {geo.unmapped.length > 0 && !activeDivision && (
              <button
                type="button"
                onClick={() => onSelectDistrict('__unmapped__')}
                className="flex w-full items-center justify-between rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2 text-xs font-semibold text-amber-950 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200"
              >
                <span>জেলা অনির্ধারিত</span>
                <span className="tabular-nums">{toBanglaDigits(geo.unmapped.length)} ক্লাব</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Plan Distribution + Cohort Retention + Top Active Clubs */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className={`${ADMIN_CARD_CLS} space-y-3 p-5`}>
          <h2 className="text-sm font-bold text-[#072B22] dark:text-white">প্ল্যান ও আয় বিভাজন</h2>
          {planBreakdown.length === 0 ? (
            <p className="text-xs text-[#47635A] dark:text-slate-400">কোনো তথ্য নেই।</p>
          ) : (
            <div className="space-y-3">
              {planBreakdown.map((p, idx) => {
                const pct = Math.round((p.clubs / totalPlanClubs) * 100);
                const color = PLAN_BAR_COLORS[idx % PLAN_BAR_COLORS.length];
                return (
                  <div key={p.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-semibold text-[#10231C] dark:text-white">{p.label}</span>
                      <span className="text-[#47635A] dark:text-slate-300">
                        <strong className="text-[#10231C] dark:text-white">{toBanglaDigits(p.clubs)}</strong> ({toBanglaDigits(pct)}%) · ৳{toBanglaDigits(p.revenue)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#EEF3F0] dark:bg-white/10">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(4, pct)}%`, backgroundColor: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className={`${ADMIN_CARD_CLS} space-y-3 p-5`}>
          <h2 className="text-sm font-bold text-[#072B22] dark:text-white">কোহর্ট রিটেনশন</h2>
          {cohorts.length === 0 ? (
            <p className="text-xs text-[#47635A] dark:text-slate-400">পর্যাপ্ত তথ্য নেই।</p>
          ) : (
            <div className="divide-y divide-[#10231C]/6 text-xs dark:divide-white/8">
              {cohorts.map((c) => {
                const pct = Math.round((c.active / Math.max(1, c.total)) * 100);
                return (
                  <div key={c.month} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 tabular-nums">
                    <span className="font-semibold text-[#10231C] dark:text-slate-200">{formatMonthBn(c.month)}</span>
                    <span className="text-[#065F46] dark:text-emerald-300">
                      {toBanglaDigits(c.active)}/{toBanglaDigits(c.total)} · <strong>{toBanglaDigits(pct)}%</strong>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className={`${ADMIN_CARD_CLS} space-y-3 p-5`}>
          <h2 className="text-sm font-bold text-[#072B22] dark:text-white">শীর্ষ সক্রিয় ক্লাব</h2>
          {topClubs.length === 0 ? (
            <p className="text-xs text-[#47635A] dark:text-slate-400">কোনো ক্লাব নেই।</p>
          ) : (
            <div className="divide-y divide-[#10231C]/6 text-xs dark:divide-white/8">
              {topClubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenClub(c)}
                  className="flex w-full items-center justify-between gap-2 py-2 text-left transition first:pt-0 last:pb-0 hover:text-[#059669] dark:hover:text-emerald-300"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#10231C] dark:text-white">{c.nameBn}</p>
                    <p className="truncate text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                      {toBanglaDigits(c.memberCount)} সদস্য · {SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(c)]}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-[#065F46] dark:text-emerald-300">
                    {getPlanNameBn(c.planName || c.planId)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
