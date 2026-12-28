import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from './firebase';
import {
  formatDateBnEn,
  formatMoney,
  formatMonthLabel,
  getChandaStatusForMonth,
  getCurrentMonth,
  shiftMonth,
  type MemberChandaLedger,
} from './finance';
import { formatPercentBn, getLocalTodayIso, toBanglaDigits } from './format';
import { ROLE_META, isClubRole } from './roles';
import {
  type ClubPost,
  type MonthlyReportData,
  type ReportPeriodMode,
  type ReportSeriesItem,
  type ReportTypeKey,
  type UniversalReportPayload,
} from '../types/feed';
import type { FundRecord, MoneyEntryRecord } from '../types/finance';
import type { MemberRecord } from '../types/club';
import {
  OWNER_CLUB_ID,
  type TenantEntry,
  type TenantFund,
  type TenantMember,
  type TenantNotice,
} from '../types/platform';

export interface ResolvedPeriodRange {
  mode: ReportPeriodMode;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  yearKey: string; // YYYY
  periodKey: string;
  label: string;
}

function isoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return getLocalTodayIso();
  const dt = new Date(y, m - 1, d + delta);
  return isoDateLocal(dt);
}

function monthRange(ym: string): { from: string; to: string } {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) {
    const cur = getCurrentMonth();
    return monthRange(cur);
  }
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${ym}-01`,
    to: `${ym}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function resolveUnifiedPeriod(
  mode: ReportPeriodMode,
  customFrom?: string,
  customTo?: string,
): ResolvedPeriodRange {
  const today = getLocalTodayIso();
  const curMonth = getCurrentMonth();
  const curYear = today.slice(0, 4);

  if (mode === 'last_month') {
    const lm = shiftMonth(curMonth, -1);
    const { from, to } = monthRange(lm);
    return {
      mode,
      from,
      to,
      monthKey: lm,
      yearKey: lm.slice(0, 4),
      periodKey: lm,
      label: formatMonthLabel(lm),
    };
  }
  if (mode === 'this_week') {
    const from = addDays(today, -6);
    return {
      mode,
      from,
      to: today,
      monthKey: curMonth,
      yearKey: curYear,
      periodKey: `${from}_${today}`,
      label: `${formatDateBnEn(from)} – ${formatDateBnEn(today)}`,
    };
  }
  if (mode === 'last_week') {
    const to = addDays(today, -7);
    const from = addDays(to, -6);
    return {
      mode,
      from,
      to,
      monthKey: to.slice(0, 7),
      yearKey: to.slice(0, 4),
      periodKey: `${from}_${to}`,
      label: `${formatDateBnEn(from)} – ${formatDateBnEn(to)}`,
    };
  }
  if (mode === 'this_year') {
    return {
      mode,
      from: `${curYear}-01-01`,
      to: `${curYear}-12-31`,
      monthKey: curMonth,
      yearKey: curYear,
      periodKey: curYear,
      label: `${toBanglaDigits(curYear)} সাল`,
    };
  }
  if (mode === 'custom' && customFrom && customTo) {
    const from = customFrom <= customTo ? customFrom : customTo;
    const to = customFrom <= customTo ? customTo : customFrom;
    return {
      mode,
      from,
      to,
      monthKey: to.slice(0, 7),
      yearKey: to.slice(0, 4),
      periodKey: `${from}_${to}`,
      label: `${formatDateBnEn(from)} – ${formatDateBnEn(to)}`,
    };
  }

  const { from, to } = monthRange(curMonth);
  return {
    mode: 'this_month',
    from,
    to,
    monthKey: curMonth,
    yearKey: curYear,
    periodKey: curMonth,
    label: formatMonthLabel(curMonth),
  };
}

function inRange(dateStr: string | undefined | null, from: string, to: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  return d >= from && d <= to;
}

function tsToIso(ts: unknown): string {
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    const ms = (ts as { toMillis: () => number }).toMillis();
    if (ms) return isoDateLocal(new Date(ms));
  }
  return '';
}

export interface UnifiedEntryItem {
  id: string;
  type: 'income' | 'expense' | 'donation' | 'chanda' | 'transfer' | 'opening';
  amount: number;
  date: string;
  fundId: string;
  category: string;
  personName?: string;
  memberId?: string;
  chandaMonth?: string;
  paymentMethod?: string;
  note?: string;
  status: string;
  createdBy?: string;
  createdByName?: string;
  eventId?: string;
}

export interface UnifiedFundItem {
  id: string;
  name: string;
  balance: number;
}

export interface UnifiedMemberItem {
  id: string;
  uid?: string;
  name: string;
  memberNumber?: string;
  role: string;
  bloodGroup?: string;
  status: string;
  joinedDate?: string;
  chandaStartMonth?: string;
}

export interface UnifiedExpenseReqItem {
  id: string;
  title?: string;
  category?: string;
  amount: number;
  date: string;
  status: string;
  requestedByName?: string;
}

export interface UnifiedFundraisingCampaign {
  id: string;
  title: string;
  targetAmount: number;
  status: string;
  deadline?: string;
}

export interface UnifiedFundraisingDonation {
  id: string;
  campaignId: string;
  campaignTitle: string;
  donorName: string;
  donorType: string;
  amount: number;
  date: string;
  anonymous?: boolean;
}

export interface UnifiedEventItem {
  id: string;
  name: string;
  date: string;
  budget: number;
  status: string;
  volunteersCount: number;
}

export interface UnifiedMatchItem {
  id: string;
  title: string;
  sport: string;
  date: string;
  status: string;
  outcome?: 'won' | 'lost' | 'draw' | '';
  summary?: string;
}

export interface UnifiedTournamentItem {
  id: string;
  name: string;
  status: string;
  startDate?: string;
}

export interface UnifiedSocialItem {
  id: string;
  kind: 'activity' | 'blood_need' | 'aid_case' | 'relief';
  title: string;
  date: string;
  beneficiaryCount?: number;
  amount?: number;
  status?: string;
}

export interface UnifiedInventoryItem {
  id: string;
  name: string;
  category: string;
  totalQty: number;
  goodQty: number;
  repairQty: number;
  damagedQty: number;
  issuedQty: number;
  minStock: number;
}

export interface UnifiedInventoryIssue {
  id: string;
  itemName: string;
  memberName: string;
  qty: number;
  issuedDate: string;
  status: string;
}

export interface UnifiedAttendanceItem {
  date: string;
  sessionLabel: string;
  memberId: string;
  memberName: string;
  status: 'present' | 'absent';
}

export interface UnifiedHonorItem {
  id: string;
  title: string;
  recipient: string;
  category: string;
  dateOrMonth: string;
}

export interface ClubReportDataset {
  clubId: string;
  isOwnerClub: boolean;
  funds: UnifiedFundItem[];
  entries: UnifiedEntryItem[];
  members: UnifiedMemberItem[];
  monthlyFee: number;
  chandaLedgers?: Record<string, MemberChandaLedger>;
  expenseRequests: UnifiedExpenseReqItem[];
  campaigns: UnifiedFundraisingCampaign[];
  donations: UnifiedFundraisingDonation[];
  events: UnifiedEventItem[];
  matches: UnifiedMatchItem[];
  tournaments: UnifiedTournamentItem[];
  socialItems: UnifiedSocialItem[];
  bloodDonorsCount: number;
  inventoryItems: UnifiedInventoryItem[];
  inventoryIssues: UnifiedInventoryIssue[];
  attendance: UnifiedAttendanceItem[];
  notices: Array<{ id: string; title: string; date: string; createdBy: string; createdByName: string }>;
  posts: ClubPost[];
  honors: UnifiedHonorItem[];
}

export interface OwnerContextRaw {
  funds: FundRecord[];
  entries: MoneyEntryRecord[];
  members: MemberRecord[];
  chandaLedgers: Record<string, MemberChandaLedger>;
  monthlyFee: number;
  expenseRequests: Array<{
    id: string;
    category?: string;
    amount: number;
    date: string;
    status: string;
    requestedByName?: string;
  }>;
  events?: Array<{ id: string; name: string; date: string; budget: number; status: string }>;
  matches?: Array<{
    id: string;
    sport?: string;
    teamName?: string;
    opponent?: string;
    date: string;
    status: string;
    result?: {
      outcome?: string;
      summary?: string;
      ourWon?: boolean;
      isDraw?: boolean;
      summaryText?: string;
    } | null;
  }>;
  tournaments?: Array<{ id: string; name: string; status: string; startDate?: string }>;
  socialActivities?: Array<{
    id: string;
    name: string;
    date: string;
    beneficiaryCount?: number;
    budget?: number;
  }>;
  bloodDonors?: Array<{ id: string }>;
  aidCases?: Array<{
    id: string;
    publicTitle: string;
    status: string;
    closingAmountGiven?: number;
    closingDate?: string;
    targetAmount?: number;
  }>;
  inventoryItems?: Array<{
    id: string;
    name: string;
    category: string;
    totalQty: number;
    goodQty: number;
    repairQty: number;
    damagedQty: number;
    minStockLevel?: number | null;
    archived?: boolean;
  }>;
  inventoryIssues?: Array<{
    id: string;
    itemName: string;
    memberName: string;
    qtyOpen: number;
    qtyIssued: number;
    issuedDate: string;
    status: string;
  }>;
  meetings?: Array<{ id: string; title: string; date: string }>;
  attendanceByMeeting?: Record<
    string,
    Record<string, { memberId: string; memberName: string; status: string }>
  >;
  notices?: Array<{
    id: string;
    title: string;
    authorUid?: string;
    authorName?: string;
    createdAt?: unknown;
  }>;
  awards?: Array<{
    id: string;
    title: string;
    recipientName?: string;
    category?: string;
    date?: string;
  }>;
}

export interface TenantContextRaw {
  clubId: string;
  funds: TenantFund[];
  entries: TenantEntry[];
  members: TenantMember[];
  monthlyFee: number;
  expenseRequests?: Array<{
    id: string;
    title?: string;
    category?: string;
    amount: number;
    date: string;
    status: string;
    requestedByName?: string;
  }>;
  events?: Array<{
    id: string;
    title?: string;
    name?: string;
    date: string;
    budget?: number;
    status: string;
    volunteers?: Array<unknown>;
  }>;
  notices?: TenantNotice[];
  meetings?: Array<{
    id: string;
    title: string;
    date: string;
    attendanceMemberIds?: string[];
  }>;
}

export interface DemoReportSupplementaryData {
  campaigns: Array<{ id: string; title: string; targetAmount: number; status: string; deadline: string }>;
  donations: Array<{ id: string; campaignId: string; campaignTitle: string; donorName: string; donorType: string; amount: number; date: string; anonymous: boolean }>;
  attendance: Array<{ date: string; sessionLabel: string; memberId: string; memberName: string; status: 'present' | 'absent' }>;
  honors: Array<{ id: string; title?: string; month: string; category: string; memberName: string; reason: string }>;
  reliefDrives: Array<{ id: string; driveTitle: string; distributedDate: string; familyCount: number; totalBudget: number; status: string }>;
  posts: ClubPost[];
}

export async function loadClubReportDataset(params: {
  clubId: string;
  ownerRaw?: OwnerContextRaw;
  tenantRaw?: TenantContextRaw;
  demoData?: DemoReportSupplementaryData | null;
}): Promise<ClubReportDataset> {
  const { clubId, ownerRaw, tenantRaw, demoData } = params;
  const isOwner = clubId === OWNER_CLUB_ID;

  if (demoData && ownerRaw) {
    const fundBalMap = new Map<string, number>();
    for (const f of ownerRaw.funds) fundBalMap.set(f.id, 0);
    for (const e of ownerRaw.entries) {
      if (e.status !== 'active') continue;
      const amt = Number(e.amount) || 0;
      if (e.type === 'opening' || e.type === 'income' || e.type === 'donation' || e.type === 'chanda') {
        fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) + amt);
      } else if (e.type === 'expense') {
        fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) - amt);
      } else if (e.type === 'transfer') {
        fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) - amt);
        if (e.toFundId) fundBalMap.set(e.toFundId, (fundBalMap.get(e.toFundId) || 0) + amt);
      }
    }

    const meetingAttendanceItems: UnifiedAttendanceItem[] = [];
    if (ownerRaw.attendanceByMeeting && ownerRaw.meetings) {
      const mMap = new Map(ownerRaw.meetings.map((m) => [m.id, m]));
      for (const [mId, recMap] of Object.entries(ownerRaw.attendanceByMeeting)) {
        const mt = mMap.get(mId);
        for (const rec of Object.values(recMap)) {
          meetingAttendanceItems.push({
            date: mt?.date || '',
            sessionLabel: mt?.title || 'সভা',
            memberId: rec.memberId,
            memberName: rec.memberName,
            status: rec.status === 'present' ? 'present' : 'absent',
          });
        }
      }
    }

    const invIssues = ownerRaw.inventoryIssues || [];
    const issuedByItem = new Map<string, number>();
    for (const iss of invIssues) {
      if (iss.status === 'open') {
        issuedByItem.set(iss.itemName, (issuedByItem.get(iss.itemName) || 0) + Number(iss.qtyOpen || 0));
      }
    }

    const demoHonors: UnifiedHonorItem[] = [
      ...demoData.honors.map((h) => ({
        id: h.id,
        title: h.reason || h.category,
        recipient: h.memberName,
        category:
          h.category === 'best_player'
            ? 'মাসের সেরা খেলোয়াড়'
            : h.category === 'top_contributor'
              ? 'সেরা অবদানকারী'
              : 'মাসের সেরা সদস্য',
        dateOrMonth: h.month,
      })),
      ...(ownerRaw.awards || []).map((a) => ({
        id: a.id,
        title: a.title,
        recipient: a.recipientName || 'ক্লাব অর্জন',
        category: a.category || 'সম্মাননা',
        dateOrMonth: a.date || '',
      })),
    ];

    const socialAll: UnifiedSocialItem[] = [
      ...(ownerRaw.socialActivities || []).map((s) => ({
        id: s.id,
        kind: 'activity' as const,
        title: s.name,
        date: s.date,
        beneficiaryCount: Number(s.beneficiaryCount || 0),
        amount: Number(s.budget || 0),
        status: 'completed',
      })),
      ...(ownerRaw.aidCases || []).map((a) => ({
        id: a.id,
        kind: 'aid_case' as const,
        title: a.publicTitle,
        date: a.closingDate || '',
        beneficiaryCount: 1,
        amount: Number(a.closingAmountGiven || a.targetAmount || 0),
        status: a.status,
      })),
      ...demoData.reliefDrives.map((r) => ({
        id: r.id,
        kind: 'relief' as const,
        title: r.driveTitle,
        date: r.distributedDate,
        beneficiaryCount: r.familyCount,
        amount: r.totalBudget,
        status: r.status,
      })),
    ];

    return {
      clubId,
      isOwnerClub: true,
      funds: ownerRaw.funds.map((f) => ({ id: f.id, name: f.name, balance: fundBalMap.get(f.id) || 0 })),
      entries: ownerRaw.entries.map((e) => ({
        id: e.id,
        type: e.type,
        amount: Number(e.amount) || 0,
        date: e.date || '',
        fundId: e.fundId,
        category: e.category || 'সাধারণ',
        personName: e.personName,
        memberId: e.memberId,
        chandaMonth: e.chandaMonth,
        paymentMethod: e.paymentMethod,
        note: e.note,
        status: e.status,
        createdBy: e.createdBy,
        createdByName: e.createdByName,
        eventId: e.eventId,
      })),
      members: ownerRaw.members.map((m) => ({
        id: m.id,
        name: m.name,
        memberNumber: m.memberNumber,
        role: m.role,
        bloodGroup: m.bloodGroup,
        status: m.status,
        joinedDate: m.joinedDate,
        chandaStartMonth: m.chandaStartMonth,
      })),
      monthlyFee: ownerRaw.monthlyFee,
      chandaLedgers: ownerRaw.chandaLedgers,
      expenseRequests: ownerRaw.expenseRequests,
      campaigns: demoData.campaigns,
      donations: demoData.donations,
      events: (ownerRaw.events || []).map((ev) => ({
        id: ev.id,
        name: ev.name,
        date: ev.date,
        budget: Number(ev.budget || 0),
        status: ev.status,
        volunteersCount: 0,
      })),
      matches: (ownerRaw.matches || []).map((m) => ({
        id: m.id,
        title: [m.teamName || 'ক্লাব দল', m.opponent].filter(Boolean).join(' বনাম '),
        sport: m.sport || 'খেলা',
        date: m.date,
        status: m.status,
        outcome: m.result
          ? m.result.outcome === 'draw' || m.result.isDraw
            ? 'draw'
            : m.result.outcome === 'win' || m.result.ourWon
              ? 'won'
              : m.result.outcome === 'loss' || m.result.ourWon === false
                ? 'lost'
                : ''
          : '',
        summary: m.result?.summary || m.result?.summaryText || '',
      })),
      tournaments: ownerRaw.tournaments || [],
      socialItems: socialAll,
      bloodDonorsCount: ownerRaw.bloodDonors?.length || 0,
      inventoryItems: (ownerRaw.inventoryItems || [])
        .filter((it) => !it.archived)
        .map((it) => ({
          id: it.id,
          name: it.name,
          category: it.category,
          totalQty: Number(it.totalQty || 0),
          goodQty: Number(it.goodQty || 0),
          repairQty: Number(it.repairQty || 0),
          damagedQty: Number(it.damagedQty || 0),
          issuedQty: issuedByItem.get(it.name) || 0,
          minStock: Number(it.minStockLevel || 0),
        })),
      inventoryIssues: invIssues.map((iss) => ({
        id: iss.id,
        itemName: iss.itemName,
        memberName: iss.memberName,
        qty: Number(iss.qtyOpen || iss.qtyIssued || 0),
        issuedDate: iss.issuedDate,
        status: iss.status,
      })),
      attendance: [...meetingAttendanceItems, ...demoData.attendance],
      notices: (ownerRaw.notices || []).map((n) => ({
        id: n.id,
        title: n.title,
        date: tsToIso(n.createdAt),
        createdBy: n.authorUid || '',
        createdByName: n.authorName || 'কমিটি',
      })),
      posts: demoData.posts.filter((p) => !p.archived),
      honors: demoHonors,
    };
  }

  // Fetch collections not already guaranteed in memory
  const [
    campaignsSnap,
    donationsSnap,
    attSnap,
    honorsSnap,
    reliefSnap,
    postsSnap,
    tSportsSnap,
    tTournSnap,
    tSocialSnap,
    tInvSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'fundraisingCampaigns'), where('clubId', '==', clubId), limit(60))).catch(
      () => null,
    ),
    getDocs(query(collection(db, 'fundraisingDonations'), where('clubId', '==', clubId), limit(250))).catch(
      () => null,
    ),
    getDocs(
      isOwner
        ? query(collection(db, 'attendanceRecords'), limit(300))
        : query(collection(db, 'attendanceRecords'), where('clubId', '==', clubId), limit(300)),
    ).catch(() => null),
    getDocs(query(collection(db, 'clubMonthlyHonors'), where('clubId', '==', clubId), limit(100))).catch(
      () => null,
    ),
    getDocs(query(collection(db, 'reliefDistributions'), where('clubId', '==', clubId), limit(80))).catch(
      () => null,
    ),
    getDocs(query(collection(db, 'clubPosts'), where('clubId', '==', clubId), limit(100))).catch(
      () => null,
    ),
    isOwner
      ? Promise.resolve(null)
      : getDocs(query(collection(db, 'clubs', clubId, 'sports'), limit(120))).catch(() => null),
    isOwner
      ? Promise.resolve(null)
      : getDocs(query(collection(db, 'clubs', clubId, 'tournaments'), limit(60))).catch(() => null),
    isOwner
      ? Promise.resolve(null)
      : getDocs(query(collection(db, 'clubs', clubId, 'social'), limit(120))).catch(() => null),
    isOwner
      ? Promise.resolve(null)
      : getDocs(query(collection(db, 'clubs', clubId, 'inventory'), limit(150))).catch(() => null),
  ]);

  const campaigns: UnifiedFundraisingCampaign[] = (campaignsSnap?.docs || []).map((d) => {
    const x = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      title: String(x.title || ''),
      targetAmount: Number(x.targetAmount || 0),
      status: String(x.status || 'active'),
      deadline: String(x.deadline || ''),
    };
  });

  const donations: UnifiedFundraisingDonation[] = (donationsSnap?.docs || []).map((d) => {
    const x = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      campaignId: String(x.campaignId || ''),
      campaignTitle: String(x.campaignTitle || ''),
      donorName: String(x.donorName || 'দাতা'),
      donorType: String(x.donorType || 'outside'),
      amount: Number(x.amount || 0),
      date: String(x.date || ''),
      anonymous: Boolean(x.anonymous),
    };
  });

  const customAttendance: UnifiedAttendanceItem[] = (attSnap?.docs || [])
    .filter((d) => {
      const c = (d.data() as { clubId?: string }).clubId;
      return !c || c === clubId;
    })
    .map((d) => {
      const x = d.data() as Record<string, unknown>;
      return {
        date: String(x.date || ''),
        sessionLabel: String(x.sessionLabel || x.note || 'সাধারণ হাজিরা'),
        memberId: String(x.memberId || ''),
        memberName: String(x.memberName || 'সদস্য'),
        status: x.status === 'absent' ? 'absent' : 'present',
      };
    });

  const honors: UnifiedHonorItem[] = (honorsSnap?.docs || []).map((d) => {
    const x = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      title: String(x.category || ''),
      recipient: String(x.memberName || ''),
      category:
        x.category === 'best_player'
          ? 'মাসের সেরা খেলোয়াড়'
          : x.category === 'top_contributor'
            ? 'সেরা অবদানকারী'
            : 'মাসের সেরা সদস্য',
      dateOrMonth: String(x.month || ''),
    };
  });

  const reliefSocial: UnifiedSocialItem[] = (reliefSnap?.docs || []).map((d) => {
    const x = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      kind: 'relief',
      title: String(x.driveTitle || 'ত্রাণ বিতরণ'),
      date: String(x.distributedDate || '') || tsToIso(x.createdAt),
      beneficiaryCount: Number(x.familyCount || 0),
      amount: Number(x.totalBudget || 0),
      status: String(x.status || 'completed'),
    };
  });

  const posts: ClubPost[] = (postsSnap?.docs || [])
    .map((d) => d.data() as ClubPost)
    .filter((p) => !p.archived);

  if (isOwner && ownerRaw) {
    // Compute per-fund current balance from active ledger entries cleanly
    const fundBalMap = new Map<string, number>();
    for (const f of ownerRaw.funds) fundBalMap.set(f.id, 0);
    for (const e of ownerRaw.entries) {
      if (e.status !== 'active') continue;
      const amt = Number(e.amount) || 0;
      if (
        e.type === 'opening' ||
        e.type === 'income' ||
        e.type === 'donation' ||
        e.type === 'chanda'
      ) {
        fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) + amt);
      } else if (e.type === 'expense') {
        fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) - amt);
      } else if (e.type === 'transfer') {
        fundBalMap.set(e.fundId, (fundBalMap.get(e.fundId) || 0) - amt);
        if (e.toFundId) {
          fundBalMap.set(e.toFundId, (fundBalMap.get(e.toFundId) || 0) + amt);
        }
      }
    }

    const meetingAttendanceItems: UnifiedAttendanceItem[] = [];
    if (ownerRaw.attendanceByMeeting && ownerRaw.meetings) {
      const mMap = new Map(ownerRaw.meetings.map((m) => [m.id, m]));
      for (const [mId, recMap] of Object.entries(ownerRaw.attendanceByMeeting)) {
        const mt = mMap.get(mId);
        for (const rec of Object.values(recMap)) {
          meetingAttendanceItems.push({
            date: mt?.date || '',
            sessionLabel: mt?.title || 'সভা',
            memberId: rec.memberId,
            memberName: rec.memberName,
            status: rec.status === 'present' ? 'present' : 'absent',
          });
        }
      }
    }

    const invIssues = ownerRaw.inventoryIssues || [];
    const issuedByItem = new Map<string, number>();
    for (const iss of invIssues) {
      if (iss.status === 'open') {
        issuedByItem.set(iss.itemName, (issuedByItem.get(iss.itemName) || 0) + Number(iss.qtyOpen || 0));
      }
    }

    const allAwards: UnifiedHonorItem[] = [
      ...honors,
      ...(ownerRaw.awards || []).map((a) => ({
        id: a.id,
        title: a.title,
        recipient: a.recipientName || 'ক্লাব অর্জন',
        category: a.category || 'সম্মাননা',
        dateOrMonth: a.date || '',
      })),
    ];

    const socialAll: UnifiedSocialItem[] = [
      ...(ownerRaw.socialActivities || []).map((s) => ({
        id: s.id,
        kind: 'activity' as const,
        title: s.name,
        date: s.date,
        beneficiaryCount: Number(s.beneficiaryCount || 0),
        amount: Number(s.budget || 0),
        status: 'completed',
      })),
      ...(ownerRaw.aidCases || []).map((a) => ({
        id: a.id,
        kind: 'aid_case' as const,
        title: a.publicTitle,
        date: a.closingDate || '',
        beneficiaryCount: 1,
        amount: Number(a.closingAmountGiven || a.targetAmount || 0),
        status: a.status,
      })),
      ...reliefSocial,
    ];

    return {
      clubId,
      isOwnerClub: true,
      funds: ownerRaw.funds.map((f) => ({
        id: f.id,
        name: f.name,
        balance: fundBalMap.get(f.id) || 0,
      })),
      entries: ownerRaw.entries.map((e) => ({
        id: e.id,
        type: e.type,
        amount: Number(e.amount) || 0,
        date: e.date || '',
        fundId: e.fundId,
        category: e.category || 'সাধারণ',
        personName: e.personName,
        memberId: e.memberId,
        chandaMonth: e.chandaMonth,
        paymentMethod: e.paymentMethod,
        note: e.note,
        status: e.status,
        createdBy: e.createdBy,
        createdByName: e.createdByName,
        eventId: e.eventId,
      })),
      members: ownerRaw.members.map((m) => ({
        id: m.id,
        name: m.name,
        memberNumber: m.memberNumber,
        role: m.role,
        bloodGroup: m.bloodGroup,
        status: m.status,
        joinedDate: m.joinedDate,
        chandaStartMonth: m.chandaStartMonth,
      })),
      monthlyFee: ownerRaw.monthlyFee,
      chandaLedgers: ownerRaw.chandaLedgers,
      expenseRequests: ownerRaw.expenseRequests,
      campaigns,
      donations,
      events: (ownerRaw.events || []).map((ev) => ({
        id: ev.id,
        name: ev.name,
        date: ev.date,
        budget: Number(ev.budget || 0),
        status: ev.status,
        volunteersCount: 0,
      })),
      matches: (ownerRaw.matches || []).map((m) => ({
        id: m.id,
        title: [m.teamName || 'ক্লাব দল', m.opponent].filter(Boolean).join(' বনাম '),
        sport: m.sport || 'খেলা',
        date: m.date,
        status: m.status,
        outcome: m.result
          ? m.result.outcome === 'draw' || m.result.isDraw
            ? 'draw'
            : m.result.outcome === 'win' || m.result.ourWon
              ? 'won'
              : m.result.outcome === 'loss' || m.result.ourWon === false
                ? 'lost'
                : ''
          : '',
        summary: m.result?.summary || m.result?.summaryText || '',
      })),
      tournaments: ownerRaw.tournaments || [],
      socialItems: socialAll,
      bloodDonorsCount: ownerRaw.bloodDonors?.length || 0,
      inventoryItems: (ownerRaw.inventoryItems || [])
        .filter((it) => !it.archived)
        .map((it) => ({
          id: it.id,
          name: it.name,
          category: it.category,
          totalQty: Number(it.totalQty || 0),
          goodQty: Number(it.goodQty || 0),
          repairQty: Number(it.repairQty || 0),
          damagedQty: Number(it.damagedQty || 0),
          issuedQty: issuedByItem.get(it.name) || 0,
          minStock: Number(it.minStockLevel || 0),
        })),
      inventoryIssues: invIssues.map((iss) => ({
        id: iss.id,
        itemName: iss.itemName,
        memberName: iss.memberName,
        qty: Number(iss.qtyOpen || iss.qtyIssued || 0),
        issuedDate: iss.issuedDate,
        status: iss.status,
      })),
      attendance: [...meetingAttendanceItems, ...customAttendance],
      notices: (ownerRaw.notices || []).map((n) => ({
        id: n.id,
        title: n.title,
        date: tsToIso(n.createdAt),
        createdBy: n.authorUid || '',
        createdByName: n.authorName || 'কমিটি',
      })),
      posts,
      honors: allAwards,
    };
  }

  // Tenant dataset assembly
  const tr = tenantRaw;
  const tenantMatches: UnifiedMatchItem[] = (tSportsSnap?.docs || []).map((d) => {
    const x = d.data() as Record<string, unknown>;
    const scoreA = x.scoreA !== undefined && x.scoreA !== '' ? Number(x.scoreA) : NaN;
    const scoreB = x.scoreB !== undefined && x.scoreB !== '' ? Number(x.scoreB) : NaN;
    let outcome: 'won' | 'lost' | 'draw' | '' = '';
    if (!Number.isNaN(scoreA) && !Number.isNaN(scoreB)) {
      outcome = scoreA > scoreB ? 'won' : scoreA < scoreB ? 'lost' : 'draw';
    }
    return {
      id: d.id,
      title: String(x.title || [x.teamA, x.teamB].filter(Boolean).join(' বনাম ') || 'ম্যাচ'),
      sport: String(x.sportType || 'খেলা'),
      date: String(x.date || ''),
      status: String(x.status || 'upcoming'),
      outcome,
      summary: String(x.resultSummary || ''),
    };
  });

  const tenantTournaments: UnifiedTournamentItem[] = (tTournSnap?.docs || []).map((d) => {
    const x = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      name: String(x.name || 'টুর্নামেন্ট'),
      status: String(x.status || 'upcoming'),
      startDate: String(x.startDate || ''),
    };
  });

  const tenantSocial: UnifiedSocialItem[] = [
    ...(tSocialSnap?.docs || []).map((d) => {
      const x = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        kind: (x.kind as UnifiedSocialItem['kind']) || 'activity',
        title: String(x.title || 'সামাজিক কাজ'),
        date: String(x.date || '') || tsToIso(x.createdAt),
        beneficiaryCount: Array.isArray(x.volunteers) ? x.volunteers.length : 0,
        amount: Number(x.targetAmount || 0),
        status: String(x.status || 'completed'),
      };
    }),
    ...reliefSocial,
  ];

  const tenantInventory: UnifiedInventoryItem[] = [];
  const tenantIssues: UnifiedInventoryIssue[] = [];
  for (const d of tInvSnap?.docs || []) {
    const x = d.data() as Record<string, unknown>;
    if (x.archived) continue;
    const total = Number(x.qtyTotal || 0);
    const repair = Number(x.qtyRepair || 0);
    const damaged = Number(x.qtyDamaged || 0);
    const issued = Number(x.qtyIssued || 0);
    const good = Math.max(0, total - repair - damaged - issued);
    tenantInventory.push({
      id: d.id,
      name: String(x.name || 'জিনিসপত্র'),
      category: String(x.category || 'সাধারণ'),
      totalQty: total,
      goodQty: good,
      repairQty: repair,
      damagedQty: damaged,
      issuedQty: issued,
      minStock: Number(x.minStock || 0),
    });
    if (Array.isArray(x.issueRecords)) {
      for (const rec of x.issueRecords as Array<Record<string, unknown>>) {
        tenantIssues.push({
          id: String(rec.id || d.id),
          itemName: String(x.name || ''),
          memberName: String(rec.memberName || 'সদস্য'),
          qty: Number(rec.qty || 1),
          issuedDate: String(rec.issueDate || ''),
          status: rec.returned ? 'returned' : 'open',
        });
      }
    }
  }

  // Include meeting attendance if present on tenant meetings
  const tenantMeetingAtt: UnifiedAttendanceItem[] = [];
  const memberNameMap = new Map((tr?.members || []).map((m) => [m.id, m.name]));
  for (const mt of tr?.meetings || []) {
    if (Array.isArray(mt.attendanceMemberIds) && mt.attendanceMemberIds.length > 0) {
      for (const mid of mt.attendanceMemberIds) {
        tenantMeetingAtt.push({
          date: mt.date,
          sessionLabel: mt.title,
          memberId: mid,
          memberName: memberNameMap.get(mid) || 'সদস্য',
          status: 'present',
        });
      }
    }
  }

  return {
    clubId,
    isOwnerClub: false,
    funds: (tr?.funds || []).map((f) => ({
      id: f.id,
      name: f.name,
      balance: Number(f.balance || 0),
    })),
    entries: (tr?.entries || []).map((e) => ({
      id: e.id,
      type: e.type,
      amount: Number(e.amount || 0),
      date: e.date || '',
      fundId: e.fundId,
      category: e.category || 'সাধারণ',
      personName: e.memberName,
      memberId: e.memberId,
      paymentMethod: (e as unknown as { paymentMethod?: string }).paymentMethod || '',
      note: e.note,
      status: 'active',
      createdBy: e.createdBy,
      createdByName: e.createdByName,
    })),
    members: (tr?.members || []).map((m) => ({
      id: m.id,
      uid: m.uid,
      name: m.name,
      memberNumber: m.memberNumber,
      role: m.role,
      bloodGroup: m.bloodGroup,
      status: m.status,
      joinedDate: tsToIso(m.createdAt),
      chandaStartMonth: m.chandaStartMonth,
    })),
    monthlyFee: tr?.monthlyFee || 0,
    expenseRequests: tr?.expenseRequests || [],
    campaigns,
    donations,
    events: (tr?.events || []).map((ev) => ({
      id: ev.id,
      name: String(ev.title || ev.name || 'অনুষ্ঠান'),
      date: ev.date,
      budget: Number(ev.budget || 0),
      status: ev.status,
      volunteersCount: Array.isArray(ev.volunteers) ? ev.volunteers.length : 0,
    })),
    matches: tenantMatches,
    tournaments: tenantTournaments,
    socialItems: tenantSocial,
    bloodDonorsCount: tenantSocial.filter((s) => s.kind === 'blood_need').length,
    inventoryItems: tenantInventory,
    inventoryIssues: tenantIssues,
    attendance: [...tenantMeetingAtt, ...customAttendance],
    notices: (tr?.notices || []).map((n) => ({
      id: n.id,
      title: n.title,
      date: tsToIso(n.createdAt),
      createdBy: n.createdBy,
      createdByName: n.createdByName,
    })),
    posts,
    honors,
  };
}

function isIncomeType(t: UnifiedEntryItem['type']): boolean {
  return t === 'income' || t === 'chanda' || t === 'donation';
}

function isChandaEntry(e: UnifiedEntryItem): boolean {
  if (e.type === 'chanda') return true;
  if (e.type !== 'income') return false;
  const cat = (e.category || '').toLowerCase();
  const note = (e.note || '').toLowerCase();
  return cat.includes('চাঁদা') || cat.includes('chanda') || note.includes('চাঁদা') || Boolean(e.memberId);
}

const CHART_PALETTE = ['#059669', '#0284C7', '#D97706', '#E11D48', '#7C3AED', '#0D9488'];

export function buildUniversalReport(
  type: ReportTypeKey,
  dataset: ClubReportDataset,
  period: ResolvedPeriodRange,
): UniversalReportPayload {
  const generatedDate = formatDateBnEn(getLocalTodayIso());
  const periodEntries = dataset.entries.filter(
    (e) => e.status === 'active' && inRange(e.date, period.from, period.to),
  );

  // 1. মাসিক তহবিল রিপোর্ট
  if (type === 'monthly_fund') {
    const totalBalance = dataset.funds.reduce((s, f) => s + f.balance, 0);
    let income = 0;
    let expense = 0;
    for (const e of periodEntries) {
      if (isIncomeType(e.type)) income += e.amount;
      else if (e.type === 'expense') expense += e.amount;
    }
    const isEmpty = dataset.funds.length === 0 && periodEntries.length === 0;
    const series: ReportSeriesItem[] = dataset.funds
      .slice(0, 6)
      .map((f, i) => ({
        label: f.name,
        value: Math.max(0, f.balance),
        displayValue: formatMoney(f.balance),
        color: CHART_PALETTE[i % CHART_PALETTE.length],
      }));
    const rows = dataset.funds.map((f) => [f.name, formatMoney(f.balance)]);

    return {
      reportType: type,
      title: 'মাসিক তহবিল রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty,
      emptyMessage: 'এই সময়কালে কোনো তহবিল বা লেনদেনের তথ্য পাওয়া যায়নি।',
      chartKind: 'bar',
      chartTitle: 'তহবিলভিত্তিক স্থিতি',
      metrics: [
        { label: 'মোট ব্যালেন্স', value: formatMoney(totalBalance), tone: 'emerald' },
        { label: 'সম্মিলিত আয়', value: formatMoney(income), tone: 'blue' },
        { label: 'মোট ব্যয়', value: formatMoney(expense), tone: 'rose' },
        { label: 'তহবিল সংখ্যা', value: `${toBanglaDigits(dataset.funds.length)}টি`, tone: 'slate' },
      ],
      series,
      tableHeaders: ['তহবিলের নাম', 'বর্তমান স্থিতি'],
      tableRows: rows.slice(0, 12),
    };
  }

  // 2. সাপ্তাহিক রিপোর্ট
  if (type === 'weekly') {
    // 7 day buckets between from..to
    const dayPoints: Array<{ iso: string; label: string; income: number; expense: number }> = [];
    for (let i = 0; i < 7; i += 1) {
      const iso = addDays(period.from, i);
      if (iso > period.to) break;
      dayPoints.push({
        iso,
        label: toBanglaDigits(iso.slice(8, 10)),
        income: 0,
        expense: 0,
      });
    }
    let income = 0;
    let expense = 0;
    for (const e of periodEntries) {
      const p = dayPoints.find((d) => d.iso === e.date.slice(0, 10));
      if (isIncomeType(e.type)) {
        income += e.amount;
        if (p) p.income += e.amount;
      } else if (e.type === 'expense') {
        expense += e.amount;
        if (p) p.expense += e.amount;
      }
    }
    const newMembers = dataset.members.filter((m) => inRange(m.joinedDate, period.from, period.to)).length;
    const activities =
      dataset.events.filter((ev) => inRange(ev.date, period.from, period.to)).length +
      dataset.matches.filter((m) => inRange(m.date, period.from, period.to)).length +
      dataset.socialItems.filter((s) => inRange(s.date, period.from, period.to)).length;
    const isEmpty = periodEntries.length === 0 && newMembers === 0 && activities === 0;

    return {
      reportType: type,
      title: 'সাপ্তাহিক রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty,
      emptyMessage: 'নির্বাচিত সপ্তাহে কোনো লেনদেন বা কার্যক্রম রেকর্ড হয়নি।',
      chartKind: 'line',
      chartTitle: 'দৈনিক আয়-ব্যয় প্রবণতা',
      metrics: [
        { label: 'সাপ্তাহিক আয়', value: formatMoney(income), tone: 'emerald' },
        { label: 'সাপ্তাহিক ব্যয়', value: formatMoney(expense), tone: 'rose' },
        { label: 'কার্যক্রম', value: `${toBanglaDigits(activities)}টি`, tone: 'blue' },
        { label: 'নতুন সদস্য', value: `${toBanglaDigits(newMembers)} জন`, tone: 'amber' },
      ],
      series: dayPoints.map((d) => ({
        label: d.label,
        value: d.income,
        displayValue: formatMoney(d.income),
        color: '#059669',
        secondaryValue: d.expense,
        secondaryDisplay: formatMoney(d.expense),
      })),
      tableHeaders: ['তারিখ', 'আয়', 'ব্যয়', 'নিট'],
      tableRows: dayPoints.map((d) => [
        formatDateBnEn(d.iso),
        formatMoney(d.income),
        formatMoney(d.expense),
        formatMoney(d.income - d.expense),
      ]),
    };
  }

  // 3. চাঁদা আদায় রিপোর্ট
  if (type === 'dues') {
    const safeMonth = period.monthKey;
    const activeMembers = dataset.members.filter((m) => m.status === 'active');
    let paidCount = 0;
    let unpaidCount = 0;
    let paidAmount = 0;
    let unpaidAmount = 0;
    const rows: string[][] = [];

    if (dataset.isOwnerClub && dataset.chandaLedgers) {
      for (const m of activeMembers) {
        const ledger = dataset.chandaLedgers[m.id];
        if (!ledger) continue;
        const st = getChandaStatusForMonth(ledger, safeMonth, dataset.monthlyFee);
        if (st.status === 'exempt') continue;
        if (st.due > 0) {
          unpaidCount += 1;
          unpaidAmount += st.due;
          paidAmount += st.applied;
          rows.push([m.name, 'বকেয়া', formatMoney(st.applied), formatMoney(st.due)]);
        } else {
          paidCount += 1;
          paidAmount += st.applied;
          rows.push([m.name, 'পরিশোধিত', formatMoney(st.applied), formatMoney(0)]);
        }
      }
    } else {
      const chandaPaidByMember = new Map<string, number>();
      for (const e of dataset.entries) {
        if (e.status !== 'active') continue;
        const matchesMonth = (e.chandaMonth || e.date.slice(0, 7)) === safeMonth;
        if (!matchesMonth || !isChandaEntry(e) || !e.memberId) continue;
        chandaPaidByMember.set(e.memberId, (chandaPaidByMember.get(e.memberId) || 0) + e.amount);
      }
      const fee = Math.max(0, dataset.monthlyFee);
      for (const m of activeMembers) {
        if (m.chandaStartMonth && m.chandaStartMonth > safeMonth) continue;
        const paid = chandaPaidByMember.get(m.id) || 0;
        if (fee > 0) {
          if (paid >= fee) {
            paidCount += 1;
            paidAmount += paid;
            rows.push([m.name, 'পরিশোধিত', formatMoney(paid), formatMoney(0)]);
          } else {
            const due = Math.max(0, fee - paid);
            unpaidCount += 1;
            paidAmount += paid;
            unpaidAmount += due;
            rows.push([m.name, 'বকেয়া', formatMoney(paid), formatMoney(due)]);
          }
        } else if (paid > 0) {
          paidCount += 1;
          paidAmount += paid;
          rows.push([m.name, 'পরিশোধিত', formatMoney(paid), formatMoney(0)]);
        }
      }
    }

    const totalMem = paidCount + unpaidCount;
    const isEmpty = totalMem === 0 && paidAmount === 0 && unpaidAmount === 0;
    const pct = totalMem > 0 ? Math.round((paidCount / totalMem) * 100) : 0;

    return {
      reportType: type,
      title: 'চাঁদা আদায় রিপোর্ট',
      periodKey: safeMonth,
      periodLabel: formatMonthLabel(safeMonth),
      generatedDate,
      isEmpty,
      emptyMessage: 'এই মাসের চাঁদার কোনো নির্ধারিত হিসাব পাওয়া যায়নি।',
      chartKind: 'donut',
      chartTitle: `পরিশোধ বনাম বকেয়া (${formatPercentBn(pct)})`,
      metrics: [
        { label: 'পরিশোধিত', value: `${toBanglaDigits(paidCount)} জন`, tone: 'emerald' },
        { label: 'বকেয়া', value: `${toBanglaDigits(unpaidCount)} জন`, tone: 'rose' },
        { label: 'আদায়', value: formatMoney(paidAmount), tone: 'blue' },
        { label: 'বাকি', value: formatMoney(unpaidAmount), tone: 'amber' },
      ],
      series: [
        {
          label: 'পরিশোধিত সদস্য',
          value: paidCount,
          displayValue: `${toBanglaDigits(paidCount)} জন (${formatMoney(paidAmount)})`,
          color: '#059669',
        },
        {
          label: 'বকেয়া সদস্য',
          value: unpaidCount,
          displayValue: `${toBanglaDigits(unpaidCount)} জন (${formatMoney(unpaidAmount)})`,
          color: '#E11D48',
        },
      ],
      tableHeaders: ['সদস্যের নাম', 'অবস্থা', 'পরিশোধ', 'বকেয়া'],
      tableRows: rows.slice(0, 14),
    };
  }

  // 4. আয়-ব্যয় রিপোর্ট
  if (type === 'income_expense') {
    let income = 0;
    let expense = 0;
    const catMap = new Map<string, { income: number; expense: number }>();
    for (const e of periodEntries) {
      const cat = e.category || 'অন্যান্য';
      const cur = catMap.get(cat) || { income: 0, expense: 0 };
      if (isIncomeType(e.type)) {
        income += e.amount;
        cur.income += e.amount;
      } else if (e.type === 'expense') {
        expense += e.amount;
        cur.expense += e.amount;
      }
      catMap.set(cat, cur);
    }
    const net = income - expense;
    const topCats = [...catMap.entries()]
      .sort((a, b) => b[1].income + b[1].expense - (a[1].income + a[1].expense))
      .slice(0, 6);

    return {
      reportType: type,
      title: 'আয়-ব্যয় রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: periodEntries.length === 0,
      emptyMessage: 'এই সময়কালে কোনো আয় বা ব্যয়ের এন্ট্রি নেই।',
      chartKind: 'bar',
      chartTitle: 'আয় বনাম ব্যয় তুলনা',
      metrics: [
        { label: 'মোট আয়', value: formatMoney(income), tone: 'emerald' },
        { label: 'মোট ব্যয়', value: formatMoney(expense), tone: 'rose' },
        {
          label: net >= 0 ? 'উদ্বৃত্ত' : 'ঘাটতি',
          value: formatMoney(Math.abs(net)),
          tone: net >= 0 ? 'blue' : 'amber',
        },
        { label: 'মোট এন্ট্রি', value: `${toBanglaDigits(periodEntries.length)}টি`, tone: 'slate' },
      ],
      series: [
        { label: 'মোট আয়', value: income, displayValue: formatMoney(income), color: '#059669' },
        { label: 'মোট ব্যয়', value: expense, displayValue: formatMoney(expense), color: '#E11D48' },
        ...topCats.slice(0, 4).map(([cat, v], i) => ({
          label: cat,
          value: v.income > 0 ? v.income : v.expense,
          displayValue: `${v.income > 0 ? '+' : '-'}${formatMoney(v.income > 0 ? v.income : v.expense)}`,
          color: CHART_PALETTE[(i + 2) % CHART_PALETTE.length],
        })),
      ],
      tableHeaders: ['খাত / বিভাগ', 'আয়', 'ব্যয়'],
      tableRows: topCats.map(([cat, v]) => [cat, formatMoney(v.income), formatMoney(v.expense)]),
    };
  }

  // 5. তহবিল সংগ্রহ ও দাতা রিপোর্ট
  if (type === 'fundraising') {
    const periodDonations = dataset.donations.filter((d) => inRange(d.date, period.from, period.to));
    const entryDonations = periodEntries.filter((e) => e.type === 'donation');
    const campaignTotal = periodDonations.reduce((s, d) => s + d.amount, 0);
    const ledgerDonTotal = entryDonations.reduce((s, e) => s + e.amount, 0);
    // Avoid double counting if campaign donation also created a donation entry
    const totalCollected = campaignTotal > 0 ? campaignTotal : ledgerDonTotal;
    const targetSum = dataset.campaigns.reduce((s, c) => s + c.targetAmount, 0);

    const byDonor = new Map<string, number>();
    if (periodDonations.length > 0) {
      for (const d of periodDonations) {
        const label = d.anonymous ? 'গোপন দাতা' : d.donorName;
        byDonor.set(label, (byDonor.get(label) || 0) + d.amount);
      }
    } else {
      for (const e of entryDonations) {
        const label = e.personName || e.category || 'দাতা';
        byDonor.set(label, (byDonor.get(label) || 0) + e.amount);
      }
    }

    const sortedDonors = [...byDonor.entries()].sort((a, b) => b[1] - a[1]);
    const isEmpty = totalCollected === 0 && dataset.campaigns.length === 0;

    return {
      reportType: type,
      title: 'তহবিল সংগ্রহ ও দাতা রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty,
      emptyMessage: 'এই সময়কালে কোনো ক্যাম্পেইন বা অনুদান পাওয়া যায়নি।',
      chartKind: 'bar',
      chartTitle: 'শীর্ষ দাতা ও অনুদান',
      metrics: [
        { label: 'মোট সংগ্রহ', value: formatMoney(totalCollected), tone: 'emerald' },
        { label: 'দাতা সংখ্যা', value: `${toBanglaDigits(sortedDonors.length)} জন`, tone: 'blue' },
        { label: 'ক্যাম্পেইন', value: `${toBanglaDigits(dataset.campaigns.length)}টি`, tone: 'amber' },
        { label: 'মোট লক্ষ্য', value: formatMoney(targetSum), tone: 'slate' },
      ],
      series: sortedDonors.slice(0, 6).map(([name, amt], i) => ({
        label: name,
        value: amt,
        displayValue: formatMoney(amt),
        color: CHART_PALETTE[i % CHART_PALETTE.length],
      })),
      tableHeaders: ['দাতার নাম', 'অনুদানের পরিমাণ'],
      tableRows: sortedDonors.slice(0, 12).map(([name, amt]) => [name, formatMoney(amt)]),
    };
  }

  // 6. অনুষ্ঠান রিপোর্ট
  if (type === 'event') {
    const evs = dataset.events.filter((ev) => inRange(ev.date, period.from, period.to));
    const completed = evs.filter((e) => e.status === 'completed').length;
    const upcoming = evs.filter((e) => e.status === 'upcoming' || e.status === 'ongoing').length;
    const totalBudget = evs.reduce((s, e) => s + e.budget, 0);

    return {
      reportType: type,
      title: 'অনুষ্ঠান রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: evs.length === 0,
      emptyMessage: 'নির্বাচিত সময়কালে কোনো অনুষ্ঠানের তথ্য নেই।',
      chartKind: 'bar',
      chartTitle: 'অনুষ্ঠান ও বাজেট',
      metrics: [
        { label: 'মোট অনুষ্ঠান', value: `${toBanglaDigits(evs.length)}টি`, tone: 'emerald' },
        { label: 'সম্পন্ন', value: `${toBanglaDigits(completed)}টি`, tone: 'blue' },
        { label: 'আসন্ন / চলমান', value: `${toBanglaDigits(upcoming)}টি`, tone: 'amber' },
        { label: 'মোট বাজেট', value: formatMoney(totalBudget), tone: 'slate' },
      ],
      series: evs.slice(0, 6).map((ev, i) => ({
        label: ev.name,
        value: ev.budget > 0 ? ev.budget : 1,
        displayValue: ev.budget > 0 ? formatMoney(ev.budget) : ev.status === 'completed' ? 'সম্পন্ন' : 'পরিকল্পিত',
        color: CHART_PALETTE[i % CHART_PALETTE.length],
      })),
      tableHeaders: ['অনুষ্ঠানের নাম', 'তারিখ', 'বাজেট', 'অবস্থা'],
      tableRows: evs.slice(0, 12).map((ev) => [
        ev.name,
        formatDateBnEn(ev.date),
        formatMoney(ev.budget),
        ev.status === 'completed' ? 'সম্পন্ন' : ev.status === 'cancelled' ? 'বাতিল' : 'আসন্ন',
      ]),
    };
  }

  // 7. খেলা / টুর্নামেন্ট রিপোর্ট
  if (type === 'sports') {
    const ms = dataset.matches.filter((m) => inRange(m.date, period.from, period.to));
    const won = ms.filter((m) => m.outcome === 'won').length;
    const lost = ms.filter((m) => m.outcome === 'lost').length;
    const draw = ms.filter((m) => m.outcome === 'draw').length;
    const activeTourns = dataset.tournaments.filter((t) => t.status !== 'completed').length;

    return {
      reportType: type,
      title: 'খেলা / টুর্নামেন্ট রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: ms.length === 0 && dataset.tournaments.length === 0,
      emptyMessage: 'এই সময়কালে কোনো ম্যাচ বা টুর্নামেন্টের তথ্য নেই।',
      chartKind: 'donut',
      chartTitle: 'ম্যাচ ফলাফল বিশ্লেষণ',
      metrics: [
        { label: 'মোট ম্যাচ', value: `${toBanglaDigits(ms.length)}টি`, tone: 'emerald' },
        { label: 'জয়', value: `${toBanglaDigits(won)}টি`, tone: 'blue' },
        { label: 'পরাজয় / ড্র', value: `${toBanglaDigits(lost + draw)}টি`, tone: 'rose' },
        { label: 'টুর্নামেন্ট', value: `${toBanglaDigits(dataset.tournaments.length)}টি`, tone: 'amber' },
      ],
      series: [
        { label: 'জয়', value: won, displayValue: `${toBanglaDigits(won)}টি`, color: '#059669' },
        { label: 'ড্র', value: draw, displayValue: `${toBanglaDigits(draw)}টি`, color: '#D97706' },
        { label: 'পরাজয়', value: lost, displayValue: `${toBanglaDigits(lost)}টি`, color: '#E11D48' },
        ...(won + draw + lost === 0 && ms.length > 0
          ? [{ label: 'নির্ধারিত ম্যাচ', value: ms.length, displayValue: `${toBanglaDigits(ms.length)}টি`, color: '#0284C7' }]
          : []),
      ].filter((s) => s.value > 0 || ms.length === 0),
      tableHeaders: ['খেলা / ম্যাচ', 'তারিখ', 'ফলাফল'],
      tableRows: [
        ...ms.slice(0, 10).map((m) => [
          m.title,
          formatDateBnEn(m.date),
          m.summary || (m.outcome === 'won' ? 'জয়' : m.outcome === 'lost' ? 'পরাজয়' : m.outcome === 'draw' ? 'ড্র' : 'আসন্ন'),
        ]),
        ...(activeTourns > 0 && ms.length === 0
          ? dataset.tournaments.slice(0, 6).map((t) => [t.name, formatDateBnEn(t.startDate || ''), 'চলমান টুর্নামেন্ট'])
          : []),
      ],
    };
  }

  // 8. সামাজিক কাজ রিপোর্ট
  if (type === 'social') {
    const items = dataset.socialItems.filter((s) => !s.date || inRange(s.date, period.from, period.to));
    const totalBen = items.reduce((s, x) => s + (x.beneficiaryCount || 0), 0);
    const totalSpend = items.reduce((s, x) => s + (x.amount || 0), 0);

    return {
      reportType: type,
      title: 'সামাজিক কাজ রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: items.length === 0 && dataset.bloodDonorsCount === 0,
      emptyMessage: 'এই সময়কালে কোনো সামাজিক কার্যক্রম রেকর্ড হয়নি।',
      chartKind: 'bar',
      chartTitle: 'সামাজিক কার্যক্রম ও উপকারভোগী',
      metrics: [
        { label: 'মোট কার্যক্রম', value: `${toBanglaDigits(items.length)}টি`, tone: 'emerald' },
        { label: 'উপকারভোগী', value: `${toBanglaDigits(totalBen)} জন`, tone: 'blue' },
        { label: 'রক্তদাতা তালিকা', value: `${toBanglaDigits(dataset.bloodDonorsCount)} জন`, tone: 'rose' },
        { label: 'ব্যয়িত অর্থ', value: formatMoney(totalSpend), tone: 'amber' },
      ],
      series: items.slice(0, 6).map((s, i) => ({
        label: s.title,
        value: Math.max(1, s.beneficiaryCount || (s.amount ? Math.round(s.amount / 100) : 1)),
        displayValue: s.beneficiaryCount ? `${toBanglaDigits(s.beneficiaryCount)} জন` : s.amount ? formatMoney(s.amount) : 'সম্পন্ন',
        color: CHART_PALETTE[i % CHART_PALETTE.length],
      })),
      tableHeaders: ['কার্যক্রমের নাম', 'তারিখ', 'উপকারভোগী'],
      tableRows: items.slice(0, 12).map((s) => [
        s.title,
        s.date ? formatDateBnEn(s.date) : '—',
        s.beneficiaryCount ? `${toBanglaDigits(s.beneficiaryCount)} জন` : '—',
      ]),
    };
  }

  // 9. ইনভেন্টরি রিপোর্ট
  if (type === 'inventory') {
    const items = dataset.inventoryItems;
    const totalQty = items.reduce((s, it) => s + it.totalQty, 0);
    const issuedQty = items.reduce((s, it) => s + it.issuedQty, 0);
    const damagedOrRepair = items.reduce((s, it) => s + it.repairQty + it.damagedQty, 0);
    const availableQty = Math.max(0, totalQty - issuedQty - damagedOrRepair);
    const lowStock = items.filter((it) => it.minStock > 0 && it.goodQty <= it.minStock).length;

    return {
      reportType: type,
      title: 'ইনভেন্টরি রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: 'বর্তমান স্টক অবস্থা',
      generatedDate,
      isEmpty: items.length === 0,
      emptyMessage: 'ইনভেন্টরিতে এখনো কোনো জিনিসপত্র যুক্ত করা হয়নি।',
      chartKind: 'donut',
      chartTitle: 'মজুদ অবস্থা বিশ্লেষণ',
      metrics: [
        { label: 'মোট আইটেম', value: `${toBanglaDigits(items.length)} ধরনের`, tone: 'emerald' },
        { label: 'মোট সংখ্যা', value: `${toBanglaDigits(totalQty)}টি`, tone: 'blue' },
        { label: 'ইস্যুকৃত', value: `${toBanglaDigits(issuedQty)}টি`, tone: 'amber' },
        { label: 'মেরামত / নষ্ট', value: `${toBanglaDigits(damagedOrRepair)}টি`, tone: 'rose' },
      ],
      series: [
        { label: 'ব্যবহারযোগ্য মজুদ', value: availableQty, displayValue: `${toBanglaDigits(availableQty)}টি`, color: '#059669' },
        { label: 'সদস্যের কাছে ইস্যুকৃত', value: issuedQty, displayValue: `${toBanglaDigits(issuedQty)}টি`, color: '#0284C7' },
        { label: 'মেরামত / নষ্ট', value: damagedOrRepair, displayValue: `${toBanglaDigits(damagedOrRepair)}টি`, color: '#E11D48' },
        ...(lowStock > 0
          ? [{ label: 'কম স্টক সতর্কতা', value: lowStock, displayValue: `${toBanglaDigits(lowStock)} আইটেম`, color: '#D97706' }]
          : []),
      ],
      tableHeaders: ['জিনিসের নাম', 'মোট', 'ইস্যুকৃত', 'মজুদ', 'নষ্ট/মেরামত'],
      tableRows: items.slice(0, 12).map((it) => [
        it.name,
        toBanglaDigits(it.totalQty),
        toBanglaDigits(it.issuedQty),
        toBanglaDigits(Math.max(0, it.totalQty - it.issuedQty - it.repairQty - it.damagedQty)),
        toBanglaDigits(it.repairQty + it.damagedQty),
      ]),
    };
  }

  // 10. হাজিরা রিপোর্ট
  if (type === 'attendance') {
    const recs = dataset.attendance.filter((a) => !a.date || inRange(a.date, period.from, period.to));
    const present = recs.filter((a) => a.status === 'present').length;
    const absent = recs.filter((a) => a.status === 'absent').length;
    const total = present + absent;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;

    // Group by member
    const byMem = new Map<string, { name: string; present: number; absent: number }>();
    for (const r of recs) {
      const cur = byMem.get(r.memberId || r.memberName) || { name: r.memberName, present: 0, absent: 0 };
      if (r.status === 'present') cur.present += 1;
      else cur.absent += 1;
      byMem.set(r.memberId || r.memberName, cur);
    }
    const topAtt = [...byMem.values()].sort((a, b) => b.present - a.present);

    return {
      reportType: type,
      title: 'হাজিরা রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: recs.length === 0,
      emptyMessage: 'এই সময়কালে কোনো উপস্থিতি / হাজিরা রেকর্ড নেই।',
      chartKind: 'donut',
      chartTitle: `উপস্থিতির হার (${formatPercentBn(pct)})`,
      metrics: [
        { label: 'মোট উপস্থিতি', value: `${toBanglaDigits(present)} বার`, tone: 'emerald' },
        { label: 'অনুপস্থিত', value: `${toBanglaDigits(absent)} বার`, tone: 'rose' },
        { label: 'উপস্থিতির হার', value: formatPercentBn(pct), tone: 'blue' },
        { label: 'অংশগ্রহণকারী', value: `${toBanglaDigits(byMem.size)} জন`, tone: 'amber' },
      ],
      series: [
        { label: 'উপস্থিত', value: present, displayValue: `${toBanglaDigits(present)} বার`, color: '#059669' },
        { label: 'অনুপস্থিত', value: absent, displayValue: `${toBanglaDigits(absent)} বার`, color: '#E11D48' },
      ],
      tableHeaders: ['সদস্যের নাম', 'উপস্থিত', 'অনুপস্থিত'],
      tableRows: topAtt.slice(0, 12).map((m) => [
        m.name,
        `${toBanglaDigits(m.present)} বার`,
        `${toBanglaDigits(m.absent)} বার`,
      ]),
    };
  }

  // 11. সদস্য রিপোর্ট
  if (type === 'members') {
    const active = dataset.members.filter((m) => m.status === 'active').length;
    const inactive = dataset.members.length - active;
    const newlyJoined = dataset.members.filter((m) => inRange(m.joinedDate, period.from, period.to)).length;
    const bloodCounts = new Map<string, number>();
    for (const m of dataset.members) {
      if (m.status !== 'active' || !m.bloodGroup || m.bloodGroup === 'unknown') continue;
      bloodCounts.set(m.bloodGroup, (bloodCounts.get(m.bloodGroup) || 0) + 1);
    }
    const roleCounts = new Map<string, number>();
    for (const m of dataset.members) {
      const lbl = isClubRole(m.role) ? ROLE_META[m.role].label : 'সদস্য';
      roleCounts.set(lbl, (roleCounts.get(lbl) || 0) + 1);
    }

    return {
      reportType: type,
      title: 'সদস্য রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: dataset.members.length === 0,
      emptyMessage: 'ক্লাবে এখনো কোনো সদস্য তালিকাভুক্ত নেই।',
      chartKind: 'donut',
      chartTitle: 'সক্রিয় বনাম নিষ্ক্রিয় ও রক্তের গ্রুপ',
      metrics: [
        { label: 'মোট সদস্য', value: `${toBanglaDigits(dataset.members.length)} জন`, tone: 'emerald' },
        { label: 'সক্রিয়', value: `${toBanglaDigits(active)} জন`, tone: 'blue' },
        { label: 'নতুন যোগদান', value: `${toBanglaDigits(newlyJoined)} জন`, tone: 'amber' },
        { label: 'নিষ্ক্রিয়', value: `${toBanglaDigits(inactive)} জন`, tone: 'rose' },
      ],
      series: [
        { label: 'সক্রিয় সদস্য', value: active, displayValue: `${toBanglaDigits(active)} জন`, color: '#059669' },
        { label: 'নিষ্ক্রিয় সদস্য', value: inactive, displayValue: `${toBanglaDigits(inactive)} জন`, color: '#64748B' },
        ...[...bloodCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([bg, cnt], i) => ({
            label: `রক্ত ${bg}`,
            value: cnt,
            displayValue: `${toBanglaDigits(cnt)} জন`,
            color: CHART_PALETTE[(i + 2) % CHART_PALETTE.length],
          })),
      ],
      tableHeaders: ['পদবী / বিভাগ', 'সদস্য সংখ্যা'],
      tableRows: [...roleCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([r, cnt]) => [r, `${toBanglaDigits(cnt)} জন`]),
    };
  }

  // 12. কমিটি / পদবী মাসিক রিপোর্ট
  if (type === 'committee_performance') {
    const scoreMap = new Map<string, { name: string; role: string; entries: number; notices: number; posts: number }>();
    const touch = (uid: string, name: string, roleHint = 'member') => {
      const k = uid || name;
      if (!k) return null;
      const cur = scoreMap.get(k) || { name: name || 'দায়িত্বপ্রাপ্ত', role: roleHint, entries: 0, notices: 0, posts: 0 };
      scoreMap.set(k, cur);
      return cur;
    };
    for (const e of periodEntries) {
      const rec = touch(e.createdBy || '', e.createdByName || 'ক্যাশিয়ার', 'cashier');
      if (rec) rec.entries += 1;
    }
    for (const n of dataset.notices) {
      if (n.date && !inRange(n.date, period.from, period.to)) continue;
      const rec = touch(n.createdBy, n.createdByName, 'general_secretary');
      if (rec) rec.notices += 1;
    }
    for (const p of dataset.posts) {
      const pDate = tsToIso(p.createdAt);
      if (pDate && !inRange(pDate, period.from, period.to)) continue;
      const rec = touch(p.authorUid, p.authorName, p.authorRole);
      if (rec) rec.posts += 1;
    }

    const ranked = [...scoreMap.values()]
      .map((r) => ({ ...r, total: r.entries * 2 + r.notices * 3 + r.posts * 3 }))
      .sort((a, b) => b.total - a.total);

    return {
      reportType: type,
      title: 'কমিটি / পদবী মাসিক রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: ranked.length === 0,
      emptyMessage: 'এই সময়কালে কমিটির কোনো কার্যক্রম রেকর্ড পাওয়া যায়নি।',
      chartKind: 'bar',
      chartTitle: 'পদবীভিত্তিক সক্রিয়তা স্কোর',
      metrics: [
        { label: 'সক্রিয় দায়িত্বপ্রাপ্ত', value: `${toBanglaDigits(ranked.length)} জন`, tone: 'emerald' },
        { label: 'মোট হিসাব এন্ট্রি', value: `${toBanglaDigits(periodEntries.length)}টি`, tone: 'blue' },
        { label: 'নোটিশ / পোস্ট', value: `${toBanglaDigits(dataset.notices.length + dataset.posts.length)}টি`, tone: 'amber' },
        { label: 'শীর্ষ স্কোর', value: `${toBanglaDigits(ranked[0]?.total || 0)}`, tone: 'slate' },
      ],
      series: ranked.slice(0, 6).map((r, i) => ({
        label: r.name,
        value: r.total,
        displayValue: `${toBanglaDigits(r.total)} পয়েন্ট`,
        color: CHART_PALETTE[i % CHART_PALETTE.length],
      })),
      tableHeaders: ['নাম', 'হিসাব', 'নোটিশ', 'পোস্ট', 'স্কোর'],
      tableRows: ranked.slice(0, 12).map((r) => [
        r.name,
        toBanglaDigits(r.entries),
        toBanglaDigits(r.notices),
        toBanglaDigits(r.posts),
        toBanglaDigits(r.total),
      ]),
    };
  }

  // 13. অর্জন রিপোর্ট
  if (type === 'achievements') {
    const hList = dataset.honors.filter(
      (h) => !h.dateOrMonth || h.dateOrMonth.startsWith(period.yearKey) || inRange(h.dateOrMonth, period.from, period.to),
    );
    const wonMatches = dataset.matches.filter((m) => m.outcome === 'won');
    const champTourns = dataset.tournaments.filter((t) => t.status === 'completed');

    const totalAchiev = hList.length + wonMatches.length + champTourns.length;
    const series: ReportSeriesItem[] = [
      { label: 'সম্মাননা ও সেরা পুরস্কার', value: hList.length, displayValue: `${toBanglaDigits(hList.length)}টি`, color: '#059669' },
      { label: 'ম্যাচ জয়', value: wonMatches.length, displayValue: `${toBanglaDigits(wonMatches.length)}টি`, color: '#0284C7' },
      { label: 'সম্পন্ন টুর্নামেন্ট', value: champTourns.length, displayValue: `${toBanglaDigits(champTourns.length)}টি`, color: '#D97706' },
    ].filter((s) => s.value > 0);

    return {
      reportType: type,
      title: 'অর্জন রিপোর্ট',
      periodKey: period.periodKey,
      periodLabel: period.label,
      generatedDate,
      isEmpty: totalAchiev === 0,
      emptyMessage: 'এই সময়কালে এখনো কোনো অর্জন বা সম্মাননা তালিকাভুক্ত হয়নি।',
      chartKind: 'bar',
      chartTitle: 'অর্জন ও সম্মাননা সারসংক্ষেপ',
      metrics: [
        { label: 'মোট অর্জন', value: `${toBanglaDigits(totalAchiev)}টি`, tone: 'emerald' },
        { label: 'সেরা সম্মাননা', value: `${toBanglaDigits(hList.length)}টি`, tone: 'amber' },
        { label: 'জয়ী ম্যাচ', value: `${toBanglaDigits(wonMatches.length)}টি`, tone: 'blue' },
        { label: 'টুর্নামেন্ট', value: `${toBanglaDigits(champTourns.length)}টি`, tone: 'slate' },
      ],
      series,
      tableHeaders: ['অর্জন / পুরস্কার', 'প্রাপক / বিবরণ', 'ধরন'],
      tableRows: [
        ...hList.slice(0, 8).map((h) => [h.category, h.recipient, h.dateOrMonth || '—']),
        ...wonMatches.slice(0, 5).map((m) => [m.title, m.summary || 'জয়', m.sport]),
      ],
    };
  }

  // 14. বার্ষিক অডিট রিপোর্ট
  if (type === 'annual_audit') {
    const yearStr = period.yearKey;
    const yrEntries = dataset.entries.filter(
      (e) => e.status === 'active' && (e.date || '').startsWith(yearStr),
    );
    let income = 0;
    let expense = 0;
    let chanda = 0;
    let donation = 0;
    for (const e of yrEntries) {
      if (e.type === 'income') income += e.amount;
      else if (e.type === 'chanda') {
        income += e.amount;
        chanda += e.amount;
      } else if (e.type === 'donation') {
        income += e.amount;
        donation += e.amount;
      } else if (e.type === 'expense') expense += e.amount;
    }
    const closingTotal = dataset.funds.reduce((s, f) => s + f.balance, 0);

    return {
      reportType: type,
      title: 'বার্ষিক অডিট রিপোর্ট',
      periodKey: yearStr,
      periodLabel: `${toBanglaDigits(yearStr)} সাল`,
      generatedDate,
      isEmpty: yrEntries.length === 0 && dataset.funds.length === 0,
      emptyMessage: `${toBanglaDigits(yearStr)} সালে কোনো অডিটযোগ্য লেনদেন পাওয়া যায়নি।`,
      chartKind: 'bar',
      chartTitle: 'বার্ষিক অডিট সারসংক্ষেপ',
      metrics: [
        { label: 'বার্ষিক আয়', value: formatMoney(income), tone: 'emerald' },
        { label: 'বার্ষিক ব্যয়', value: formatMoney(expense), tone: 'rose' },
        { label: 'সমাপনী তহবিল', value: formatMoney(closingTotal), tone: 'blue' },
        { label: 'সক্রিয় সদস্য', value: `${toBanglaDigits(dataset.members.filter((m) => m.status === 'active').length)} জন`, tone: 'amber' },
      ],
      series: [
        { label: 'মোট আয়', value: income, displayValue: formatMoney(income), color: '#059669' },
        { label: 'মোট ব্যয়', value: expense, displayValue: formatMoney(expense), color: '#E11D48' },
        { label: 'চাঁদা আয়', value: chanda, displayValue: formatMoney(chanda), color: '#0284C7' },
        { label: 'অনুদান আয়', value: donation, displayValue: formatMoney(donation), color: '#D97706' },
      ],
      tableHeaders: ['তহবিল', 'সমাপনী স্থিতি'],
      tableRows: dataset.funds.map((f) => [f.name, formatMoney(f.balance)]),
    };
  }

  // 15. খরচের অনুমোদন রিপোর্ট
  const reqs = dataset.expenseRequests.filter((r) => !r.date || inRange(r.date, period.from, period.to));
  const pending = reqs.filter((r) => r.status === 'pending').length;
  const approved = reqs.filter((r) => r.status === 'approved').length;
  const paid = reqs.filter((r) => r.status === 'paid').length;
  const rejected = reqs.filter((r) => r.status === 'rejected').length;
  const totalReqAmt = reqs.reduce((s, r) => s + r.amount, 0);

  return {
    reportType: 'expense_approvals',
    title: 'খরচের অনুমোদন রিপোর্ট',
    periodKey: period.periodKey,
    periodLabel: period.label,
    generatedDate,
    isEmpty: reqs.length === 0,
    emptyMessage: 'এই সময়কালে কোনো খরচের অনুমোদন আবেদন পাওয়া যায়নি।',
    chartKind: 'donut',
    chartTitle: 'খরচের অনুমোদন অবস্থা',
    metrics: [
      { label: 'মোট আবেদন', value: `${toBanglaDigits(reqs.length)}টি`, tone: 'emerald' },
      { label: 'পরিশোধিত', value: `${toBanglaDigits(paid)}টি`, tone: 'blue' },
      { label: 'অপেক্ষমাণ', value: `${toBanglaDigits(pending)}টি`, tone: 'amber' },
      { label: 'মোট পরিমাণ', value: formatMoney(totalReqAmt), tone: 'slate' },
    ],
    series: [
      { label: 'পরিশোধিত', value: paid, displayValue: `${toBanglaDigits(paid)}টি`, color: '#059669' },
      { label: 'অনুমোদিত', value: approved, displayValue: `${toBanglaDigits(approved)}টি`, color: '#0284C7' },
      { label: 'অপেক্ষমাণ', value: pending, displayValue: `${toBanglaDigits(pending)}টি`, color: '#D97706' },
      { label: 'প্রত্যাখ্যাত', value: rejected, displayValue: `${toBanglaDigits(rejected)}টি`, color: '#E11D48' },
    ].filter((s) => s.value > 0),
    tableHeaders: ['বিভাগ / আবেদনকারী', 'তারিখ', 'টাকা', 'অবস্থা'],
    tableRows: reqs.slice(0, 12).map((r) => [
      r.title || r.category || r.requestedByName || 'খরচ',
      formatDateBnEn(r.date),
      formatMoney(r.amount),
      r.status === 'paid'
        ? 'পরিশোধিত'
        : r.status === 'approved'
          ? 'অনুমোদিত'
          : r.status === 'rejected'
            ? 'প্রত্যাখ্যাত'
            : 'অপেক্ষমাণ',
    ]),
  };
}

/** Converts legacy MonthlyReportData saved in older posts/chats to unified UniversalReportPayload. */
export function normalizeMonthlyReportToUniversal(r: MonthlyReportData): UniversalReportPayload {
  const income = Math.max(0, Number(r.income) || 0);
  const expense = Math.max(0, Number(r.expense) || 0);
  const balance = Number(r.balance) || 0;
  const paidCount = Math.max(0, Number(r.paidCount) || 0);
  const unpaidCount = Math.max(0, Number(r.unpaidCount) || 0);
  const paidAmount = Math.max(0, Number(r.paidAmount) || 0);
  const unpaidAmount = Math.max(0, Number(r.unpaidAmount) || 0);

  return {
    reportType: 'monthly_fund',
    title: 'মাসিক আর্থিক রিপোর্ট',
    periodKey: r.month,
    periodLabel: r.monthLabel,
    generatedDate: formatDateBnEn(getLocalTodayIso()),
    isEmpty: income === 0 && expense === 0 && balance === 0 && paidCount + unpaidCount === 0,
    emptyMessage: 'এই মাসে কোনো আর্থিক লেনদেন পাওয়া যায়নি।',
    chartKind: 'bar',
    chartTitle: 'আয়-ব্যয় ও চাঁদা আদায়',
    metrics: [
      { label: 'মোট ব্যালেন্স', value: formatMoney(balance), tone: 'emerald' },
      { label: 'আয়', value: formatMoney(income), tone: 'blue' },
      { label: 'ব্যয়', value: formatMoney(expense), tone: 'rose' },
      {
        label: 'চাঁদা পরিশোধ',
        value: `${toBanglaDigits(paidCount)}/${toBanglaDigits(paidCount + unpaidCount)} জন`,
        tone: 'amber',
      },
    ],
    series: [
      { label: 'মাসের আয়', value: income, displayValue: formatMoney(income), color: '#059669' },
      { label: 'মাসের ব্যয়', value: expense, displayValue: formatMoney(expense), color: '#E11D48' },
      {
        label: 'চাঁদা আদায়',
        value: paidAmount,
        displayValue: `${toBanglaDigits(paidCount)} জন (${formatMoney(paidAmount)})`,
        color: '#0284C7',
      },
      {
        label: 'চাঁদা বকেয়া',
        value: unpaidAmount,
        displayValue: `${toBanglaDigits(unpaidCount)} জন (${formatMoney(unpaidAmount)})`,
        color: '#D97706',
      },
    ],
    tableHeaders: ['বিবরণ', 'পরিমাণ / সংখ্যা'],
    tableRows: [
      ['মাসের আয়', formatMoney(income)],
      ['মাসের ব্যয়', formatMoney(expense)],
      ['মোট তহবিল ব্যালেন্স', formatMoney(balance)],
      ['চাঁদা পরিশোধ', `${toBanglaDigits(paidCount)} জন (${formatMoney(paidAmount)})`],
      ['চাঁদা বকেয়া', `${toBanglaDigits(unpaidCount)} জন (${formatMoney(unpaidAmount)})`],
    ],
  };
}
