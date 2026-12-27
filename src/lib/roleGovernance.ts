import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { logClubAudit } from './audit';
import { ROLE_META } from './roles';
import { ClubRole } from '../types/club';
import { AudienceScope, NoticeCategory, NoticeStatus } from '../types/noticeMeeting';

/** Key committee posts where normally only one active member holds the seat. */
export const SINGLE_SEAT_ROLES: ClubRole[] = [
  ClubRole.PRESIDENT,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
];

export interface RoleChangeHistoryEntry {
  id: string;
  clubId: string;
  targetUid: string;
  targetMemberId: string;
  targetName: string;
  targetEmail: string;
  fromRole: ClubRole;
  toRole: ClubRole;
  reason: string;
  isActing: boolean;
  actingUntil: string;
  termStart: string;
  termEnd: string;
  electionRef: string;
  noticeId: string;
  changedByUid: string;
  changedByName: string;
  createdAt?: Timestamp | null;
}

export interface PermissionToggleDef {
  key: string;
  label: string;
  hint: string;
  safeDefault: boolean;
}

export const PERMISSION_MATRIX_ROLES: Array<{
  role: ClubRole;
  fields: PermissionToggleDef[];
}> = [
  {
    role: ClubRole.GENERAL_SECRETARY,
    fields: [
      { key: 'manageMembers', label: 'সদস্য যোগ/সম্পাদনা', hint: 'নতুন সদস্য তালিকা আপডেট করতে পারবে', safeDefault: true },
      { key: 'manageNotices', label: 'নোটিশ ও সভা প্রকাশ', hint: 'সবার জন্য নোটিশ ও সভার সময়সূচি দিতে পারবে', safeDefault: true },
      { key: 'manageEvents', label: 'অনুষ্ঠান পরিচালনা', hint: 'ইভেন্ট ও উপস্থিতি পরিচালনা করতে পারবে', safeDefault: true },
      { key: 'approveSmallExpense', label: 'ছোট খরচ অনুমোদন', hint: 'নির্ধারিত সীমার নিচের খরচ যাচাই করতে পারবে', safeDefault: false },
    ],
  },
  {
    role: ClubRole.CASHIER,
    fields: [
      { key: 'recordIncomeExpense', label: 'আয়-ব্যয় এন্ট্রি', hint: 'তহবিলের হিসাব ও রসিদ লিখতে পারবে', safeDefault: true },
      { key: 'manageDues', label: 'চাঁদা সংগ্রহ ও যাচাই', hint: 'মাসিক চাঁদা ও পেমেন্ট প্রুফ অনুমোদন করতে পারবে', safeDefault: true },
      { key: 'viewReports', label: 'আর্থিক রিপোর্ট এক্সপোর্ট', hint: 'মাসিক ও বার্ষিক হিসাব রিপোর্ট নামাতে পারবে', safeDefault: true },
    ],
  },
  {
    role: ClubRole.SPORTS_SECRETARY,
    fields: [
      { key: 'manageMatches', label: 'ম্যাচ ও টুর্নামেন্ট', hint: 'দল, ফিক্সচার ও পয়েন্ট টেবিল চালাতে পারবে', safeDefault: true },
      { key: 'manageInventory', label: 'ক্রীড়া সরঞ্জাম হিসাব', hint: 'মালামাল ইস্যু ও ফেরত নথিভুক্ত করতে পারবে', safeDefault: true },
      { key: 'postSportsNotice', label: 'ক্রীড়া নোটিশ প্রকাশ', hint: 'শুধু খেলাধুলা সংক্রান্ত নোটিশ দিতে পারবে', safeDefault: true },
    ],
  },
  {
    role: ClubRole.SOCIAL_WELFARE_SECRETARY,
    fields: [
      { key: 'manageBloodDonors', label: 'রক্তদাতা তালিকা পরিচালনা', hint: 'জরুরি রক্তের ডাক ও দাতা তথ্য আপডেট করতে পারবে', safeDefault: true },
      { key: 'manageAidCases', label: 'সাহায্য ও ত্রাণ কার্যক্রম', hint: 'সামাজিক সহায়তার কেস ও রিপোর্ট তৈরি করতে পারবে', safeDefault: true },
      { key: 'postSocialNotice', label: 'সামাজিক নোটিশ প্রকাশ', hint: 'জনহিতকর ও জরুরি নোটিশ দিতে পারবে', safeDefault: true },
    ],
  },
  {
    role: ClubRole.MEMBER,
    fields: [
      { key: 'canUseChat', label: 'সাধারণ চ্যাট ব্যবহার', hint: 'ক্লাবের সাধারণ চ্যাটে অংশ নিতে পারবে', safeDefault: true },
      { key: 'canJoinVolunteers', label: 'স্বেচ্ছাসেবী হিসেবে যোগদান', hint: 'অনুষ্ঠানের স্বেচ্ছাসেবী তালিকায় নাম দিতে পারবে', safeDefault: true },
      { key: 'canSubmitComplaint', label: 'মতামত ও অভিযোগ জমা', hint: 'কমিটির কাছে পরামর্শ পাঠাতে পারবে', safeDefault: true },
    ],
  },
];

export type ClubPermissionMatrix = Record<string, Record<string, boolean>>;

export function buildDefaultPermissionMatrix(): ClubPermissionMatrix {
  const out: ClubPermissionMatrix = {};
  for (const grp of PERMISSION_MATRIX_ROLES) {
    out[grp.role] = {};
    for (const f of grp.fields) {
      out[grp.role][f.key] = f.safeDefault;
    }
  }
  return out;
}

export function mergePermissionMatrix(raw?: ClubPermissionMatrix | null): ClubPermissionMatrix {
  const defaults = buildDefaultPermissionMatrix();
  if (!raw || typeof raw !== 'object') return defaults;
  for (const grp of PERMISSION_MATRIX_ROLES) {
    const src = raw[grp.role];
    if (!src || typeof src !== 'object') continue;
    for (const f of grp.fields) {
      if (typeof src[f.key] === 'boolean') {
        defaults[grp.role][f.key] = src[f.key];
      }
    }
  }
  return defaults;
}

export interface RecordRoleChangeInput {
  clubId: string;
  targetUid: string;
  targetMemberId?: string;
  targetName: string;
  targetEmail?: string;
  fromRole: ClubRole;
  toRole: ClubRole;
  reason: string;
  isActing?: boolean;
  actingUntil?: string;
  termStart?: string;
  termEnd?: string;
  electionRef?: string;
  actorUid: string;
  actorName: string;
  actorRole: ClubRole;
  isPresidentTransfer?: boolean;
}

/**
 * Publishes an immutable role history record, an all-members notice,
 * a personal notification to the affected member, and a club audit log entry.
 */
export async function recordRoleChangeWithNotifications(
  input: RecordRoleChangeInput,
): Promise<{ historyId: string; noticeId: string }> {
  const fromLabel = ROLE_META[input.fromRole]?.label || input.fromRole;
  const toLabel = ROLE_META[input.toRole]?.label || input.toRole;
  const cleanReason = input.reason.trim().slice(0, 400);
  const actingTag = input.isActing
    ? ` (ভারপ্রাপ্ত${input.actingUntil ? ` — মেয়াদ: ${input.actingUntil}` : ''})`
    : '';
  const termLine =
    input.termStart || input.termEnd
      ? `মেয়াদ: ${input.termStart || 'আজ থেকে'} → ${input.termEnd || 'পরবর্তী ঘোষণা পর্যন্ত'}`
      : '';
  const electionLine = input.electionRef?.trim()
    ? `নির্বাচন/সিদ্ধান্ত সূত্র: ${input.electionRef.trim()}`
    : '';

  const noticeTitle = input.isPresidentTransfer
    ? `সভাপতির দায়িত্ব হস্তান্তর: ${input.targetName}`
    : `পদবি পরিবর্তন: ${input.targetName} → ${toLabel}${input.isActing ? ' (ভারপ্রাপ্ত)' : ''}`;

  const noticeBody = [
    input.isPresidentTransfer
      ? `${input.actorName} সভাপতির দায়িত্ব ${input.targetName}-এর কাছে হস্তান্তর করেছেন।`
      : `${input.targetName}-এর পদবি “${fromLabel}” থেকে পরিবর্তন করে “${toLabel}”${actingTag} করা হয়েছে।`,
    `কারণ: ${cleanReason}`,
    termLine,
    electionLine,
    `ঘোষণাকারী: ${input.actorName}`,
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 3000);

  const noticeRef = doc(collection(db, 'notices'));
  let noticeId = '';
  try {
    await setDoc(noticeRef, {
      id: noticeRef.id,
      title: noticeTitle.slice(0, 160),
      body: noticeBody,
      category: NoticeCategory.GENERAL,
      audience: AudienceScope.ALL,
      pinned: Boolean(input.isPresidentTransfer),
      hasPhoto: false,
      expiryDate: '',
      status: NoticeStatus.ACTIVE,
      linkedMeetingId: '',
      deceasedName: '',
      janazaTime: '',
      janazaPlace: '',
      authorUid: input.actorUid,
      authorName: (input.actorName || 'সভাপতি').slice(0, 100),
      authorRole: input.actorRole,
      editedBy: '',
      editedByName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    noticeId = noticeRef.id;
  } catch {
    // Non-blocking if notice write fails on tenant club rule
  }

  const historyRef = doc(collection(db, 'roleChangeHistory'));
  try {
    await setDoc(historyRef, {
      id: historyRef.id,
      clubId: input.clubId,
      targetUid: input.targetUid,
      targetMemberId: input.targetMemberId || '',
      targetName: input.targetName.slice(0, 120),
      targetEmail: (input.targetEmail || '').slice(0, 128),
      fromRole: input.fromRole,
      toRole: input.toRole,
      reason: cleanReason,
      isActing: Boolean(input.isActing),
      actingUntil: (input.actingUntil || '').slice(0, 20),
      termStart: (input.termStart || '').slice(0, 20),
      termEnd: (input.termEnd || '').slice(0, 20),
      electionRef: (input.electionRef || '').slice(0, 140),
      noticeId,
      changedByUid: input.actorUid,
      changedByName: (input.actorName || 'সভাপতি').slice(0, 100),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Handled by caller
  }

  // Personal notification to the target member
  try {
    const personalRef = doc(collection(db, 'clubNotifications'));
    await setDoc(personalRef, {
      id: personalRef.id,
      clubId: input.clubId,
      recipientUid: input.targetUid,
      audience: 'user',
      type: 'notice',
      title: `আপনার নতুন পদবি: ${toLabel}${input.isActing ? ' (ভারপ্রাপ্ত)' : ''}`.slice(0, 140),
      body: `কারণ: ${cleanReason}${termLine ? ` · ${termLine}` : ''}`.slice(0, 400),
      linkTo: noticeId ? `/notices/${noticeId}` : '/profile',
      readByUids: [],
      createdBy: input.actorUid,
      createdByName: (input.actorName || 'সভাপতি').slice(0, 100),
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking
  }

  // Club-wide notification for all members
  try {
    const allRef = doc(collection(db, 'clubNotifications'));
    await setDoc(allRef, {
      id: allRef.id,
      clubId: input.clubId,
      recipientUid: '',
      audience: 'all',
      type: 'notice',
      title: noticeTitle.slice(0, 140),
      body: `কারণ: ${cleanReason}`.slice(0, 400),
      linkTo: noticeId ? `/notices/${noticeId}` : '/committee-history',
      readByUids: [],
      createdBy: input.actorUid,
      createdByName: (input.actorName || 'সভাপতি').slice(0, 100),
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking
  }

  void logClubAudit({
    action: input.isPresidentTransfer ? 'president_transferred' : 'role_changed',
    category: 'committee',
    targetId: input.targetUid,
    targetName: input.targetName,
    summary: `${input.targetName}: ${fromLabel} → ${toLabel}${actingTag} · কারণ: ${cleanReason}`.slice(0, 390),
    actorUid: input.actorUid,
    actorName: input.actorName,
    actorRole: input.actorRole,
  });

  return { historyId: historyRef.id, noticeId };
}
