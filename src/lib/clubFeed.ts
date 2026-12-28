import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
  updateDoc,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  calculateFinanceTotals,
  formatMoney,
  formatMonthLabel,
  getChandaStatusForMonth,
  type MemberChandaLedger,
} from './finance';
import { toBanglaDigits } from './format';
import { ROLE_META, isClubRole } from './roles';
import {
  OWNER_CLUB_ID,
  type TenantEntry,
  type TenantFund,
  type TenantMember,
} from '../types/platform';
import type { FundRecord, MoneyEntryRecord } from '../types/finance';
import type { MemberRecord } from '../types/club';
import { normalizeMonthlyReportToUniversal } from './allReports';
import { renderReportCardDataUrl } from './reportChartCanvas';
import type {
  ClubPost,
  ClubPostSourceType,
  ClubPostVisibility,
  MonthlyReportData,
  UniversalReportPayload,
} from '../types/feed';

export interface CreateClubPostInput {
  id?: string;
  clubId: string;
  clubNameBn: string;
  clubSlug: string;
  clubLogoUrl?: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  visibility: ClubPostVisibility;
  sourceType: ClubPostSourceType;
  sourceId?: string;
  title?: string;
  text: string;
  photoDataUrl?: string;
  reportData?: MonthlyReportData;
  reportPayload?: UniversalReportPayload;
  reportModule?: string;
}

export async function publishClubPost(input: CreateClubPostInput): Promise<string> {
  const postRef = input.id
    ? doc(db, 'clubPosts', input.id)
    : doc(collection(db, 'clubPosts'));

  const visibility: ClubPostVisibility = input.visibility || 'club';

  const payload: Record<string, unknown> = {
    id: postRef.id,
    clubId: input.clubId,
    clubNameBn: (input.clubNameBn || '').trim().slice(0, 140),
    clubSlug: (input.clubSlug || '').trim().slice(0, 80),
    clubLogoUrl: (input.clubLogoUrl || '').trim(),
    authorUid: input.authorUid,
    authorName: (input.authorName || 'কমিটি').trim().slice(0, 120),
    authorRole: (input.authorRole || 'member').trim().slice(0, 40),
    visibility,
    sourceType: input.sourceType,
    sourceId: (input.sourceId || '').trim().slice(0, 128),
    title: (input.title || '').trim().slice(0, 160),
    text: (input.text || '').trim().slice(0, 2000),
    photoDataUrl: (input.photoDataUrl || '').trim(),
    likeCount: 0,
    commentCount: 0,
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.reportData) {
    payload.reportData = {
      month: input.reportData.month.slice(0, 20),
      monthLabel: input.reportData.monthLabel.slice(0, 60),
      income: Number(input.reportData.income) || 0,
      expense: Number(input.reportData.expense) || 0,
      balance: Number(input.reportData.balance) || 0,
      paidCount: Number(input.reportData.paidCount) || 0,
      unpaidCount: Number(input.reportData.unpaidCount) || 0,
      paidAmount: Number(input.reportData.paidAmount) || 0,
      unpaidAmount: Number(input.reportData.unpaidAmount) || 0,
      fundCount: Number(input.reportData.fundCount) || 0,
    };
  }

  if (input.reportPayload) {
    const rp = input.reportPayload;
    payload.reportPayload = {
      reportType: rp.reportType,
      title: (rp.title || '').slice(0, 160),
      periodKey: (rp.periodKey || '').slice(0, 40),
      periodLabel: (rp.periodLabel || '').slice(0, 80),
      generatedDate: (rp.generatedDate || '').slice(0, 60),
      isEmpty: Boolean(rp.isEmpty),
      emptyMessage: (rp.emptyMessage || '').slice(0, 200),
      chartKind: rp.chartKind,
      chartTitle: (rp.chartTitle || '').slice(0, 120),
      metrics: rp.metrics.slice(0, 4).map((m) => ({
        label: (m.label || '').slice(0, 60),
        value: (m.value || '').slice(0, 60),
        tone: m.tone || 'emerald',
      })),
      series: rp.series.slice(0, 10).map((s) => ({
        label: (s.label || '').slice(0, 60),
        value: Number(s.value) || 0,
        displayValue: (s.displayValue || '').slice(0, 80),
        color: (s.color || '#059669').slice(0, 20),
        ...(s.secondaryValue !== undefined ? { secondaryValue: Number(s.secondaryValue) || 0 } : {}),
        ...(s.secondaryDisplay ? { secondaryDisplay: s.secondaryDisplay.slice(0, 80) } : {}),
      })),
      ...(rp.tableHeaders ? { tableHeaders: rp.tableHeaders.slice(0, 6) } : {}),
      ...(rp.tableRows ? { tableRows: rp.tableRows.slice(0, 15).map((row) => row.slice(0, 6)) } : {}),
    };
    if (input.reportModule) {
      payload.reportModule = input.reportModule.slice(0, 40);
    }
  }

  await setDoc(postRef, payload);
  return postRef.id;
}

/**
 * Computes real monthly financial report data for a tenant club from live memory state.
 * Never invents fake or sample figures.
 */
export function buildTenantMonthlyReport(
  month: string,
  funds: TenantFund[],
  entries: TenantEntry[],
  members: TenantMember[],
  chandaAmount = 0,
): MonthlyReportData {
  const safeMonth = /^\d{4}-\d{2}$/.test(month) ? month : new Date().toISOString().slice(0, 7);
  let income = 0;
  let expense = 0;

  const chandaPaidByMember = new Map<string, number>();

  for (const e of entries) {
    if (!e.date?.startsWith(safeMonth)) continue;
    const amt = Number(e.amount) || 0;
    if (e.type === 'income') {
      income += amt;
      const cat = (e.category || '').toLowerCase();
      const note = (e.note || '').toLowerCase();
      const isChanda =
        cat.includes('চাঁদা') ||
        cat.includes('chanda') ||
        note.includes('চাঁদা') ||
        note.includes('chanda') ||
        Boolean(e.memberId);
      if (isChanda && e.memberId) {
        chandaPaidByMember.set(e.memberId, (chandaPaidByMember.get(e.memberId) || 0) + amt);
      }
    } else if (e.type === 'expense') {
      expense += amt;
    }
  }

  const balance = funds.reduce((sum, f) => sum + (Number(f.balance) || 0), 0);

  const activeMembers = members.filter(
    (m) =>
      m.status === 'active' &&
      (!m.chandaStartMonth || m.chandaStartMonth <= safeMonth),
  );

  let paidCount = 0;
  let unpaidCount = 0;
  let paidAmount = 0;
  let unpaidAmount = 0;

  const fee = Math.max(0, Number(chandaAmount) || 0);
  if (fee > 0) {
    for (const m of activeMembers) {
      const paid = chandaPaidByMember.get(m.id) || 0;
      if (paid >= fee) {
        paidCount += 1;
        paidAmount += paid;
      } else {
        unpaidCount += 1;
        paidAmount += paid;
        unpaidAmount += Math.max(0, fee - paid);
      }
    }
  } else {
    for (const [_, paid] of chandaPaidByMember) {
      if (paid > 0) {
        paidCount += 1;
        paidAmount += paid;
      }
    }
  }

  return {
    month: safeMonth,
    monthLabel: formatMonthLabel(safeMonth),
    income,
    expense,
    balance,
    paidCount,
    unpaidCount,
    paidAmount,
    unpaidAmount,
    fundCount: funds.length,
  };
}

/**
 * Computes real monthly financial report data for the owner club from live FinanceContext state.
 */
export function buildOwnerMonthlyReport(
  month: string,
  funds: FundRecord[],
  entries: MoneyEntryRecord[],
  members: MemberRecord[],
  chandaLedgers: Record<string, MemberChandaLedger>,
  monthlyFee: number,
): MonthlyReportData {
  const safeMonth = /^\d{4}-\d{2}$/.test(month) ? month : new Date().toISOString().slice(0, 7);
  const totals = calculateFinanceTotals(funds, entries, safeMonth);

  let paidCount = 0;
  let unpaidCount = 0;
  let paidAmount = 0;
  let unpaidAmount = 0;

  for (const m of members) {
    if (m.status !== 'active') continue;
    const ledger = chandaLedgers[m.id];
    if (!ledger) continue;
    const st = getChandaStatusForMonth(ledger, safeMonth, monthlyFee);
    if (st.status === 'exempt') continue;
    if (st.due > 0) {
      unpaidCount += 1;
      unpaidAmount += st.due;
      paidAmount += st.applied;
    } else {
      paidCount += 1;
      paidAmount += st.applied;
    }
  }

  return {
    month: safeMonth,
    monthLabel: formatMonthLabel(safeMonth),
    income: totals.monthIncome,
    expense: totals.monthExpense,
    balance: totals.totalBalance,
    paidCount,
    unpaidCount,
    paidAmount,
    unpaidAmount,
    fundCount: funds.length,
  };
}

export async function shareReportToClubChat(params: {
  clubId: string;
  clubNameBn?: string;
  clubLogoUrl?: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  reportData?: MonthlyReportData;
  reportPayload?: UniversalReportPayload;
  note?: string;
  roomId?: 'general' | 'committee';
}): Promise<void> {
  const payload =
    params.reportPayload ||
    (params.reportData ? normalizeMonthlyReportToUniversal(params.reportData) : null);
  if (!payload) throw new Error('রিপোর্ট ডাটা পাওয়া যায়নি।');

  const chartImageUrl = await renderReportCardDataUrl(
    payload,
    {
      clubNameBn: params.clubNameBn || 'ক্লাব ম্যানেজার',
      clubLogoUrl: params.clubLogoUrl || '',
    },
    { format: 'jpeg', maxChars: 190000 },
  );

  const shortTitle = `${payload.title} — ${payload.periodLabel}`;
  const cleanNote = params.note?.trim() ? params.note.trim().slice(0, 240) : '';
  const targetRoom = params.roomId || 'general';

  if (params.clubId === OWNER_CLUB_ID) {
    const safeRole = isClubRole(params.senderRole) ? params.senderRole : 'member';
    const msgRef = doc(collection(db, 'chatRooms', targetRoom, 'messages'));
    const photoRef = doc(db, 'chatRooms', targetRoom, 'photos', msgRef.id);
    const roomRef = doc(db, 'chatRooms', targetRoom);
    const existingRoom = await getDoc(roomRef).catch(() => null);
    const compactJson = JSON.stringify(payload).slice(0, 11800);

    const batch = writeBatch(db);
    batch.set(msgRef, {
      id: msgRef.id,
      roomId: targetRoom,
      type: 'photo',
      text: cleanNote || shortTitle,
      hasPhoto: true,
      senderUid: params.senderUid,
      senderName: (params.senderName || 'কমিটি').trim().slice(0, 100),
      senderRole: safeRole,
      replyToId: '',
      replyToSenderName: '',
      replyToText: '',
      edited: false,
      deleted: false,
      deletedBy: '',
      deletedByType: '',
      pinned: false,
      seenCount: 0,
      reportJson: compactJson,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(photoRef, {
      messageId: msgRef.id,
      roomId: targetRoom,
      dataUrl: chartImageUrl,
      senderUid: params.senderUid,
      createdAt: serverTimestamp(),
    });
    const lastText = `চার্ট রিপোর্ট: ${shortTitle}`.slice(0, 200);
    if (existingRoom?.exists()) {
      batch.update(roomRef, {
        lastMessageId: msgRef.id,
        lastMessageText: lastText,
        lastMessageSenderName: (params.senderName || 'কমিটি').trim().slice(0, 100),
        lastMessageType: 'photo',
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(roomRef, {
        id: targetRoom,
        lastMessageId: msgRef.id,
        lastMessageText: lastText,
        lastMessageSenderName: (params.senderName || 'কমিটি').trim().slice(0, 100),
        lastMessageType: 'photo',
        lastMessageAt: serverTimestamp(),
        pinnedMessageId: '',
        pinnedText: '',
        pinnedSenderName: '',
        pinnedBy: '',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return;
  }

  // Tenant club chat stores rendered chart image + full structured payload
  const targetCol = targetRoom === 'committee' ? 'committeeChatMessages' : 'chatMessages';
  const msgRef = doc(collection(db, 'clubs', params.clubId, targetCol));
  await setDoc(msgRef, {
    id: msgRef.id,
    clubId: params.clubId,
    room: targetRoom,
    text: cleanNote || shortTitle,
    senderUid: params.senderUid,
    senderName: (
      params.senderName ||
      (isClubRole(params.senderRole) ? ROLE_META[params.senderRole].label : 'সদস্য')
    )
      .trim()
      .slice(0, 120),
    senderRole: params.senderRole || 'member',
    seenCount: 0,
    chartImageUrl,
    reportPayload: payload,
    createdAt: serverTimestamp(),
  });
}

export async function togglePostLike(
  postId: string,
  uid: string,
  currentlyLiked: boolean,
): Promise<boolean> {
  const likeRef = doc(db, 'clubPostLikes', `${postId}_${uid}`);
  const postRef = doc(db, 'clubPosts', postId);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(postRef, {
      likeCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return false;
  }

  batch.set(likeRef, {
    postId,
    uid,
    createdAt: serverTimestamp(),
  });
  batch.update(postRef, {
    likeCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return true;
}

export async function addPostComment(input: {
  postId: string;
  clubId: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  text: string;
}): Promise<string> {
  const cleanText = input.text.trim().slice(0, 800);
  if (!cleanText) throw new Error('মন্তব্য লিখুন।');

  const commentRef = doc(collection(db, 'clubPostComments'));
  const postRef = doc(db, 'clubPosts', input.postId);
  const batch = writeBatch(db);

  batch.set(commentRef, {
    id: commentRef.id,
    postId: input.postId,
    clubId: input.clubId,
    authorUid: input.authorUid,
    authorName: (input.authorName || 'সদস্য').trim().slice(0, 120),
    authorRole: (input.authorRole || 'member').trim().slice(0, 40),
    text: cleanText,
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(postRef, {
    commentCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return commentRef.id;
}

/** Soft moderation only — never hard-deletes posts. */
export async function archiveClubPost(
  postId: string,
  archivedBy: string,
  reason = '',
): Promise<void> {
  await updateDoc(doc(db, 'clubPosts', postId), {
    archived: true,
    archivedBy,
    archivedReason: reason.trim().slice(0, 300),
    archivedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/** Soft moderation only — never hard-deletes comments. */
export async function archivePostComment(
  commentId: string,
  archivedBy: string,
  reason = '',
): Promise<void> {
  await updateDoc(doc(db, 'clubPostComments', commentId), {
    archived: true,
    archivedBy,
    archivedReason: reason.trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  });
}

export function buildPostShareUrl(post: Pick<ClubPost, 'id' | 'clubSlug'>): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://clubmanager-bd.web.app';
  const base = post.clubSlug ? `/c/${post.clubSlug}` : '/feed';
  return `${origin}${base}?post=${encodeURIComponent(post.id)}`;
}

export function buildWhatsAppShareUrl(post: ClubPost): string {
  const url = buildPostShareUrl(post);
  const snippet = (post.title || post.text || '').trim().slice(0, 140);
  const msg = `${post.clubNameBn}: ${snippet}\n${url}`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

function makeAutoPostId(clubId: string, sourceType: ClubPostSourceType, sourceId: string): string {
  const safe = `${clubId}_${sourceType}_${sourceId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `auto_${safe}`.slice(0, 120);
}

const FUND_MILESTONES = [10000, 25000, 50000, 100000, 250000, 500000];

/**
 * Reads REAL club records (events, sports matches, social activities, fund milestones)
 * and publishes idempotent auto-activity posts when they haven't been posted yet.
 * Never creates fake or sample data.
 */
export async function syncAutoActivityPosts(params: {
  clubId: string;
  clubNameBn: string;
  clubSlug: string;
  clubLogoUrl?: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  defaultVisibility?: ClubPostVisibility;
}): Promise<number> {
  const visibility: ClubPostVisibility = params.defaultVisibility || 'public';
  let created = 0;

  const tryPublish = async (
    sourceType: ClubPostSourceType,
    sourceId: string,
    title: string,
    text: string,
  ) => {
    const id = makeAutoPostId(params.clubId, sourceType, sourceId);
    const ref = doc(db, 'clubPosts', id);
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) return;
    await publishClubPost({
      id,
      clubId: params.clubId,
      clubNameBn: params.clubNameBn,
      clubSlug: params.clubSlug,
      clubLogoUrl: params.clubLogoUrl,
      authorUid: params.authorUid,
      authorName: params.authorName,
      authorRole: params.authorRole,
      visibility,
      sourceType,
      sourceId,
      title,
      text,
    });
    created += 1;
  };

  if (params.clubId === OWNER_CLUB_ID) {
    // 1. Real Events
    const eventsSnap = await getDocs(query(collection(db, 'events'), limit(8))).catch(() => null);
    for (const d of eventsSnap?.docs || []) {
      const ev = d.data() as { name?: string; title?: string; date?: string; venue?: string; description?: string };
      const title = (ev.name || ev.title || '').trim();
      if (!title) continue;
      const parts = [
        ev.date ? `তারিখ: ${ev.date}` : '',
        ev.venue ? `স্থান: ${ev.venue}` : '',
        ev.description ? ev.description.slice(0, 300) : '',
      ].filter(Boolean);
      await tryPublish('event', d.id, title, parts.join('\n') || `${title} — ক্লাবের আসন্ন/সম্পন্ন অনুষ্ঠান।`);
    }

    // 2. Real Sports Matches
    const matchSnap = await getDocs(query(collection(db, 'matches'), limit(8))).catch(() => null);
    for (const d of matchSnap?.docs || []) {
      const m = d.data() as {
        title?: string;
        teamA?: string;
        teamB?: string;
        scoreA?: number | string;
        scoreB?: number | string;
        resultSummary?: string;
        date?: string;
        venue?: string;
        status?: string;
      };
      if (m.status && m.status !== 'completed') continue;
      const headline = (m.title || [m.teamA, m.teamB].filter(Boolean).join(' বনাম ')).trim();
      if (!headline) continue;
      const score =
        m.scoreA !== undefined && m.scoreB !== undefined
          ? `স্কোর: ${toBanglaDigits(m.scoreA)} - ${toBanglaDigits(m.scoreB)}`
          : '';
      const text = [m.resultSummary || score, m.date ? `তারিখ: ${m.date}` : '', m.venue ? `মাঠ: ${m.venue}` : '']
        .filter(Boolean)
        .join('\n');
      await tryPublish('match', d.id, headline, text || `${headline} ম্যাচ সম্পন্ন হয়েছে।`);
    }

    // 3. Real Social Activities
    const socialSnap = await getDocs(query(collection(db, 'socialActivities'), limit(8))).catch(() => null);
    for (const d of socialSnap?.docs || []) {
      const s = d.data() as { title?: string; description?: string; location?: string; date?: string };
      const title = (s.title || '').trim();
      if (!title) continue;
      const text = [
        s.date ? `তারিখ: ${s.date}` : '',
        s.location ? `স্থান: ${s.location}` : '',
        s.description ? s.description.slice(0, 300) : '',
      ]
        .filter(Boolean)
        .join('\n');
      await tryPublish('social', d.id, title, text || `${title} — ক্লাবের সামাজিক কার্যক্রম।`);
    }

    // 4. Real Fund Milestone
    const fundsSnap = await getDocs(collection(db, 'funds')).catch(() => null);
    let totalBalance = 0;
    for (const d of fundsSnap?.docs || []) {
      totalBalance += Number((d.data() as { balance?: number }).balance || 0);
    }
    const reached = [...FUND_MILESTONES].reverse().find((m) => totalBalance >= m);
    if (reached) {
      await tryPublish(
        'milestone',
        `fund_${reached}`,
        `তহবিল মাইলফলক: ৳${toBanglaDigits(reached)}+`,
        `সদস্যদের সম্মিলিত অবদানে আমাদের ক্লাবের মোট তহবিল ৳${toBanglaDigits(reached)} অতিক্রম করেছে।`,
      );
    }
    return created;
  }

  // Tenant club real records (events, sports matches, social activities, fund milestones, pinned notices)
  const tenantEventsSnap = await getDocs(
    query(collection(db, 'clubs', params.clubId, 'events'), limit(6)),
  ).catch(() => null);
  for (const d of tenantEventsSnap?.docs || []) {
    const ev = d.data() as { title?: string; date?: string; venue?: string; description?: string; status?: string };
    if (ev.status === 'cancelled') continue;
    const title = (ev.title || '').trim();
    if (!title) continue;
    const text = [
      ev.date ? `তারিখ: ${ev.date}` : '',
      ev.venue ? `স্থান: ${ev.venue}` : '',
      ev.description ? ev.description.slice(0, 300) : '',
    ]
      .filter(Boolean)
      .join('\n');
    await tryPublish('event', d.id, title, text || `${title} — ক্লাবের অনুষ্ঠান।`);
  }

  const tenantSportsSnap = await getDocs(
    query(collection(db, 'clubs', params.clubId, 'sports'), limit(6)),
  ).catch(() => null);
  for (const d of tenantSportsSnap?.docs || []) {
    const m = d.data() as {
      title?: string;
      teamA?: string;
      teamB?: string;
      scoreA?: string;
      scoreB?: string;
      resultSummary?: string;
      date?: string;
      venue?: string;
      status?: string;
    };
    if (m.status !== 'completed') continue;
    const headline = (m.title || [m.teamA, m.teamB].filter(Boolean).join(' বনাম ')).trim();
    if (!headline) continue;
    const score =
      m.scoreA !== undefined && m.scoreB !== undefined && m.scoreA !== '' && m.scoreB !== ''
        ? `স্কোর: ${toBanglaDigits(m.scoreA)} - ${toBanglaDigits(m.scoreB)}`
        : '';
    const text = [m.resultSummary || score, m.date ? `তারিখ: ${m.date}` : '', m.venue ? `মাঠ: ${m.venue}` : '']
      .filter(Boolean)
      .join('\n');
    await tryPublish('match', d.id, headline, text || `${headline} ম্যাচ সম্পন্ন হয়েছে।`);
  }

  const tenantSocialSnap = await getDocs(
    query(collection(db, 'clubs', params.clubId, 'social'), limit(6)),
  ).catch(() => null);
  for (const d of tenantSocialSnap?.docs || []) {
    const s = d.data() as { kind?: string; title?: string; description?: string; location?: string; date?: string };
    if (s.kind && s.kind !== 'activity') continue;
    const title = (s.title || '').trim();
    if (!title) continue;
    const text = [
      s.date ? `তারিখ: ${s.date}` : '',
      s.location ? `স্থান: ${s.location}` : '',
      s.description ? s.description.slice(0, 300) : '',
    ]
      .filter(Boolean)
      .join('\n');
    await tryPublish('social', d.id, title, text || `${title} — ক্লাবের সামাজিক কার্যক্রম।`);
  }

  const tenantFundsSnap = await getDocs(collection(db, 'clubs', params.clubId, 'funds')).catch(() => null);
  let tenantBalance = 0;
  for (const d of tenantFundsSnap?.docs || []) {
    tenantBalance += Number((d.data() as { balance?: number }).balance || 0);
  }
  const tenantReached = [...FUND_MILESTONES].reverse().find((m) => tenantBalance >= m);
  if (tenantReached) {
    await tryPublish(
      'milestone',
      `fund_${tenantReached}`,
      `তহবিল মাইলফলক: ৳${toBanglaDigits(tenantReached)}+`,
      `সদস্যদের সম্মিলিত অবদানে ${params.clubNameBn}-এর তহবিল ৳${toBanglaDigits(tenantReached)} অতিক্রম করেছে।`,
    );
  }

  const noticeSnap = await getDocs(
    query(collection(db, 'clubs', params.clubId, 'notices'), where('pinned', '==', true), limit(5)),
  ).catch(() => null);
  for (const d of noticeSnap?.docs || []) {
    const n = d.data() as { title?: string; body?: string };
    const title = (n.title || '').trim();
    if (!title) continue;
    await tryPublish('event', `notice_${d.id}`, title, (n.body || '').trim().slice(0, 500) || title);
  }

  return created;
}
