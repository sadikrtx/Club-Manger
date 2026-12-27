import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { ROLE_META } from './roles';
import { COMMITTEE_ROLES, ClubRole, MemberStatus } from '../types/club';

export interface PublicCommitteeSourceMember {
  id: string;
  name: string;
  role: ClubRole;
  status?: string;
  hasPhoto?: boolean;
}

export interface SyncPublicClubSnapshotInput {
  slug: string;
  clubId: string;
  clubNameBn?: string;
  clubNameEn?: string;
  district?: string;
  members: PublicCommitteeSourceMember[];
  photoMap?: Record<string, string>;
  updatedBy: string;
  createIfMissing?: boolean;
}

export function buildPublicCommitteeList(
  members: PublicCommitteeSourceMember[],
  photoMap: Record<string, string> = {},
): Array<{ name: string; roleLabel: string; photoUrl: string }> {
  return members
    .filter(
      (m) =>
        (!m.status || m.status === MemberStatus.ACTIVE) &&
        COMMITTEE_ROLES.includes(m.role),
    )
    .sort((a, b) => COMMITTEE_ROLES.indexOf(a.role) - COMMITTEE_ROLES.indexOf(b.role))
    .map((m) => ({
      name: m.name,
      roleLabel: ROLE_META[m.role]?.label || 'কমিটি',
      photoUrl: m.hasPhoto && photoMap[m.id] ? photoMap[m.id] : '',
    }));
}

/**
 * Keeps `publicClubPages/{slug}` committee list & active `memberCount` synchronized
 * whenever member roles or approvals change (never leaks PII).
 */
export async function syncPublicClubSnapshot(
  input: SyncPublicClubSnapshotInput,
): Promise<void> {
  const cleanSlug = (input.slug || '').trim().toLowerCase();
  if (!cleanSlug || !input.clubId) return;

  const activeMembers = input.members.filter(
    (m) => !m.status || m.status === MemberStatus.ACTIVE,
  );
  const committee = buildPublicCommitteeList(activeMembers, input.photoMap);
  const memberCount = activeMembers.length;

  const publicRef = doc(db, 'publicClubPages', cleanSlug);
  const snap = await getDoc(publicRef).catch(() => null);

  if (snap?.exists()) {
    await updateDoc(publicRef, {
      committee,
      memberCount,
      updatedBy: input.updatedBy,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } else if (input.createIfMissing) {
    await setDoc(
      publicRef,
      {
        slug: cleanSlug,
        clubId: input.clubId,
        clubNameBn: input.clubNameBn || '',
        clubNameEn: input.clubNameEn || '',
        district: input.district || '',
        enabled: true,
        committee,
        memberCount,
        updatedBy: input.updatedBy,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ).catch(() => {});
  }

  await setDoc(
    doc(db, 'clubSlugs', cleanSlug),
    {
      memberCount,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  ).catch(() => {});
}
