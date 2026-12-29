import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { normalizeEmail } from './errors';
import { normalizeMobile } from './members';
import { syncExistingMemberCardVerify } from './cardSync';
import { ClubRole, type MemberRecord, MemberStatus } from '../types/club';

export interface DuplicateMemberGroup {
  email: string;
  survivor: MemberRecord;
  duplicates: MemberRecord[];
}

const HAS_BANGLA_RE = /[\u0980-\u09FF]/;

function completenessScore(m: MemberRecord): number {
  let score = 0;
  if (m.status === MemberStatus.ACTIVE) score += 20;
  if (HAS_BANGLA_RE.test(m.name || '')) score += 15;
  if ((m.mobileNormalized || '').length >= 10) score += 5;
  if (m.bloodGroup && m.bloodGroup !== 'unknown') score += 3;
  if ((m.address || '').trim()) score += 2;
  if ((m.dateOfBirth || '').trim()) score += 2;
  if (m.hasPhoto) score += 4;
  return score;
}

/**
 * Finds duplicate member records that share the same normalized email
 * and deterministically chooses the canonical surviving record.
 */
export function findDuplicateMemberEmailGroups(
  members: MemberRecord[],
  approvedAppMemberIds: Set<string> = new Set(),
): DuplicateMemberGroup[] {
  const byEmail = new Map<string, MemberRecord[]>();
  for (const m of members) {
    const email = normalizeEmail(m.email || '');
    if (!email) continue;
    const list = byEmail.get(email) || [];
    list.push(m);
    byEmail.set(email, list);
  }

  const groups: DuplicateMemberGroup[] = [];
  for (const [email, list] of byEmail.entries()) {
    if (list.length <= 1) continue;
    const ranked = [...list].sort((a, b) => {
      // 1. Never delete President
      const aPres = a.role === ClubRole.PRESIDENT ? 1 : 0;
      const bPres = b.role === ClubRole.PRESIDENT ? 1 : 0;
      if (aPres !== bPres) return bPres - aPres;

      // 2. Application-created official record (e.g. আজাদী হাসনাত আনন্দ BGSC-008)
      const aApp = approvedAppMemberIds.has(a.id) ? 1 : 0;
      const bApp = approvedAppMemberIds.has(b.id) ? 1 : 0;
      if (aApp !== bApp) return bApp - aApp;

      // 3. Bangla script name over ASCII legacy entry + completeness + active
      const aScore = completenessScore(a);
      const bScore = completenessScore(b);
      if (aScore !== bScore) return bScore - aScore;

      // 4. Higher seqNumber (newer application record) before older if equal
      return (b.seqNumber || 0) - (a.seqNumber || 0);
    });

    const [survivor, ...duplicates] = ranked;
    if (survivor && duplicates.length > 0) {
      groups.push({ email, survivor, duplicates });
    }
  }
  return groups;
}

function mergeSocialLinks(
  primary: MemberRecord['socialLinks'],
  fallback: MemberRecord['socialLinks'],
): MemberRecord['socialLinks'] | undefined {
  if (!primary && !fallback) return undefined;
  const p = primary || {};
  const f = fallback || {};
  const merged: NonNullable<MemberRecord['socialLinks']> = {
    whatsapp: (p.whatsapp || f.whatsapp || '').trim(),
    showWhatsapp: p.showWhatsapp ?? f.showWhatsapp ?? true,
    facebook: (p.facebook || f.facebook || '').trim(),
    showFacebook: p.showFacebook ?? f.showFacebook ?? true,
    instagram: (p.instagram || f.instagram || '').trim(),
    showInstagram: p.showInstagram ?? f.showInstagram ?? true,
    other: (p.other || f.other || '').trim(),
    showOther: p.showOther ?? f.showOther ?? true,
  };
  return merged;
}

function earlierDate(a: string | undefined, b: string | undefined): string {
  const ca = (a || '').trim();
  const cb = (b || '').trim();
  if (!ca) return cb;
  if (!cb) return ca;
  return ca <= cb ? ca : cb;
}

async function repointFieldQuery(
  colName: string,
  fieldName: string,
  dupId: string,
  survivorId: string,
  extraPatch: Record<string, unknown> = {},
): Promise<void> {
  try {
    const snap = await getDocs(
      query(collection(db, colName), where(fieldName, '==', dupId), limit(200)),
    );
    await Promise.all(
      snap.docs.map((d) =>
        updateDoc(d.ref, {
          [fieldName]: survivorId,
          ...extraPatch,
        }).catch(() => {}),
      ),
    );
  } catch {
    // Non-blocking fallback for collections not held or lacking write scope
  }
}

/**
 * Idempotently merges a duplicate member record into the canonical survivor:
 * - Backfills non-empty profile fields (mobile, bloodGroup, address, dob, joinedDate, chandaStartMonth, socialLinks, photo, notes)
 * - Keeps survivor name, memberNumber, and role
 * - Repoints referencing records (moneyEntries, attendance, bloodDonors, clubMemberships, tasks, loans, awards, proofs)
 * - Invalidates duplicate QR card & deletes duplicate member doc
 * - Writes audit entry
 */
export async function mergeDuplicateMemberIntoSurvivor(params: {
  survivor: MemberRecord;
  duplicate: MemberRecord;
  actorUid: string;
  actorName: string;
  actorRole: string;
  clubId: string;
  photoMap?: Record<string, string>;
  noteMap?: Record<string, string>;
}): Promise<MemberRecord> {
  const { survivor, duplicate, actorUid, actorName, actorRole, clubId, photoMap = {}, noteMap = {} } = params;
  if (!survivor?.id || !duplicate?.id || survivor.id === duplicate.id) {
    return survivor;
  }

  // 1. Copy duplicate photo if survivor has none
  let nextHasPhoto = Boolean(survivor.hasPhoto);
  let nextPhotoDataUrl = survivor.hasPhoto ? photoMap[survivor.id] || '' : '';
  if (!nextHasPhoto) {
    const dupPhotoUrl =
      photoMap[duplicate.id] ||
      (await getDoc(doc(db, 'memberPhotos', duplicate.id))
        .then((s) => (s.exists() ? ((s.data() as { dataUrl?: string }).dataUrl || '') : ''))
        .catch(() => ''));
    if (dupPhotoUrl) {
      await setDoc(doc(db, 'memberPhotos', survivor.id), {
        memberId: survivor.id,
        dataUrl: dupPhotoUrl,
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      nextHasPhoto = true;
      nextPhotoDataUrl = dupPhotoUrl;
    }
  }
  await deleteDoc(doc(db, 'memberPhotos', duplicate.id)).catch(() => {});

  // 2. Merge committee notes if duplicate had a note
  const survNote = (noteMap[survivor.id] || '').trim();
  const dupNote = (
    noteMap[duplicate.id] ||
    (await getDoc(doc(db, 'memberNotes', duplicate.id))
      .then((s) => (s.exists() ? ((s.data() as { note?: string }).note || '') : ''))
      .catch(() => ''))
  ).trim();
  if (dupNote) {
    const mergedNote = survNote
      ? survNote.includes(dupNote)
        ? survNote
        : `${survNote}\n[${duplicate.memberNumber}]: ${dupNote}`.slice(0, 1000)
      : dupNote.slice(0, 1000);
    await setDoc(doc(db, 'memberNotes', survivor.id), {
      memberId: survivor.id,
      note: mergedNote,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await deleteDoc(doc(db, 'memberNotes', duplicate.id)).catch(() => {});
  }

  // 3. Prepare merged non-empty fields on survivor
  const cleanSurvMobNorm = normalizeMobile(survivor.mobile || survivor.mobileNormalized || '');
  const cleanDupMobNorm = normalizeMobile(duplicate.mobile || duplicate.mobileNormalized || '');
  const mergedMobile =
    cleanSurvMobNorm.length >= 10
      ? survivor.mobile
      : duplicate.mobile || survivor.mobile || '';
  const mergedMobileNorm =
    cleanSurvMobNorm.length >= 10
      ? cleanSurvMobNorm
      : cleanDupMobNorm || cleanSurvMobNorm;

  const mergedBlood =
    survivor.bloodGroup && survivor.bloodGroup !== 'unknown'
      ? survivor.bloodGroup
      : duplicate.bloodGroup || 'unknown';
  const mergedAddress = (survivor.address || '').trim() || (duplicate.address || '').trim();
  const mergedDob = (survivor.dateOfBirth || '').trim() || (duplicate.dateOfBirth || '').trim();
  const mergedJoinedDate = earlierDate(survivor.joinedDate, duplicate.joinedDate) || survivor.joinedDate;
  const mergedChandaStart =
    earlierDate(survivor.chandaStartMonth, duplicate.chandaStartMonth) ||
    survivor.chandaStartMonth ||
    duplicate.chandaStartMonth ||
    '';
  const mergedSocial = mergeSocialLinks(survivor.socialLinks, duplicate.socialLinks);
  const mergedEmail = normalizeEmail(survivor.email || duplicate.email || '');

  const survivorPatch: Record<string, unknown> = {
    name: survivor.name,
    mobile: mergedMobile.slice(0, 30),
    mobileNormalized: mergedMobileNorm.slice(0, 30),
    email: mergedEmail.slice(0, 128),
    bloodGroup: mergedBlood,
    address: mergedAddress.slice(0, 300),
    dateOfBirth: mergedDob,
    joinedDate: mergedJoinedDate,
    ...(mergedChandaStart ? { chandaStartMonth: mergedChandaStart } : {}),
    role: survivor.role,
    hasPhoto: nextHasPhoto,
    ...(mergedSocial ? { socialLinks: mergedSocial } : {}),
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  };

  await updateDoc(doc(db, 'members', survivor.id), survivorPatch);

  // 4. Repoint related collections referencing duplicate.id -> survivor.id
  await Promise.all([
    repointFieldQuery('moneyEntries', 'memberId', duplicate.id, survivor.id, {
      personName: survivor.name,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('bloodDonors', 'memberId', duplicate.id, survivor.id, {
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('meetingDecisions', 'responsibleMemberId', duplicate.id, survivor.id, {
      responsibleName: survivor.name,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('events', 'inChargeMemberId', duplicate.id, survivor.id, {
      inChargeName: survivor.name,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('clubAwards', 'recipientMemberId', duplicate.id, survivor.id, {
      recipientName: survivor.name,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('clubTasks', 'assigneeMemberId', duplicate.id, survivor.id, {
      assigneeName: survivor.name,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('clubAssetIssues', 'memberId', duplicate.id, survivor.id, {
      memberName: survivor.name,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('libraryLoans', 'memberId', duplicate.id, survivor.id, {
      memberName: survivor.name,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('duesPaymentProofs', 'memberId', duplicate.id, survivor.id, {
      memberName: survivor.name,
      updatedAt: serverTimestamp(),
    }),
    repointFieldQuery('clubMemberships', 'memberId', duplicate.id, survivor.id, {
      memberNumber: survivor.memberNumber,
      updatedAt: serverTimestamp(),
    }),
  ]);

  // Repoint meetingAttendance & eventAttendance safely using target doc key `${parentId}_${survivor.id}`
  try {
    const mAttSnap = await getDocs(
      query(collection(db, 'meetingAttendance'), where('memberId', '==', duplicate.id), limit(100)),
    );
    await Promise.all(
      mAttSnap.docs.map(async (d) => {
        const data = d.data() as { meetingId?: string; status?: string };
        if (!data.meetingId) return;
        const targetRef = doc(db, 'meetingAttendance', `${data.meetingId}_${survivor.id}`);
        const existing = await getDoc(targetRef).catch(() => null);
        if (!existing?.exists()) {
          await setDoc(targetRef, {
            id: `${data.meetingId}_${survivor.id}`,
            meetingId: data.meetingId,
            memberId: survivor.id,
            memberName: survivor.name.slice(0, 100),
            memberNumber: survivor.memberNumber.slice(0, 20),
            status: data.status === 'absent' ? 'absent' : 'present',
            markedBy: actorUid,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }),
    );
  } catch {
    // non-blocking
  }

  // 5. Invalidate duplicate's QR verification token if present
  try {
    const dupSecretSnap = await getDoc(doc(db, 'memberCardSecrets', duplicate.id));
    if (dupSecretSnap.exists()) {
      const dupToken = String((dupSecretSnap.data() as { token?: string }).token || '');
      if (dupToken) {
        await updateDoc(doc(db, 'memberCardVerify', dupToken), {
          valid: false,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  } catch {
    // non-blocking
  }

  // 6. Delete duplicate member document after all merges & repoints
  await deleteDoc(doc(db, 'members', duplicate.id));

  // 7. Write audit trail
  try {
    const auditRef = doc(collection(db, 'clubAuditLogs'));
    await setDoc(auditRef, {
      action: 'member_duplicate_merged',
      category: 'member',
      targetId: survivor.id,
      targetName: `${survivor.name} (${survivor.memberNumber})`.slice(0, 160),
      summary: `ডুপ্লিকেট সদস্য ${duplicate.name} (${duplicate.memberNumber}) → ${survivor.name} (${survivor.memberNumber})-এ একীভূত করা হয়েছে`.slice(0, 400),
      actorUid,
      actorName: (actorName || 'কমিটি').slice(0, 100),
      actorRole,
      clubId,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking
  }

  const mergedRecord: MemberRecord = {
    ...survivor,
    mobile: mergedMobile,
    mobileNormalized: mergedMobileNorm,
    email: mergedEmail,
    bloodGroup: mergedBlood,
    address: mergedAddress,
    dateOfBirth: mergedDob,
    joinedDate: mergedJoinedDate,
    chandaStartMonth: mergedChandaStart || survivor.chandaStartMonth,
    hasPhoto: nextHasPhoto,
    ...(mergedSocial ? { socialLinks: mergedSocial } : {}),
  };

  void syncExistingMemberCardVerify(mergedRecord, {
    photoDataUrl: nextPhotoDataUrl || null,
  });

  return mergedRecord;
}
