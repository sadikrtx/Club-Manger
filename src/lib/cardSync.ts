import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  type ClubProfile,
  type MemberRecord,
} from '../types/club';
import {
  type MemberCardSecretRecord,
  type MemberCardVerifyRecord,
} from '../types/cardApplication';

/**
 * Keeps an existing active QR verify document synced whenever a manager
 * edits a member (name, photo, role, bloodGroup, joinedDate) or toggles status.
 * Safe no-op if the member doesn't have a QR token issued yet.
 */
export async function syncExistingMemberCardVerify(
  member: MemberRecord,
  options?: {
    photoDataUrl?: string | null;
    clubProfile?: ClubProfile | null;
    clubLogoUrl?: string | null;
  },
): Promise<void> {
  try {
    const secretSnap = await getDoc(doc(db, 'memberCardSecrets', member.id));
    if (!secretSnap.exists()) return;
    const secret = secretSnap.data() as MemberCardSecretRecord;
    if (!secret?.token) return;

    const verifyRef = doc(db, 'memberCardVerify', secret.token);
    const verifySnap = await getDoc(verifyRef);
    const prevVerify = verifySnap.exists()
      ? (verifySnap.data() as MemberCardVerifyRecord)
      : null;

    let photoDataUrl = '';
    if (member.hasPhoto) {
      if (options && 'photoDataUrl' in options) {
        photoDataUrl = options.photoDataUrl || '';
      } else {
        const photoSnap = await getDoc(doc(db, 'memberPhotos', member.id));
        if (photoSnap.exists()) {
          photoDataUrl = (photoSnap.data() as { dataUrl?: string }).dataUrl || '';
        } else if (prevVerify?.photoDataUrl) {
          photoDataUrl = prevVerify.photoDataUrl;
        }
      }
    }

    const clubNameEn =
      options?.clubProfile?.nameEn ||
      prevVerify?.clubNameEn ||
      OFFICIAL_CLUB_NAME_EN;
    const clubNameBn =
      options?.clubProfile?.nameBn ||
      prevVerify?.clubNameBn ||
      OFFICIAL_CLUB_NAME_BN;

    let clubLogoDataUrl = '';
    if (options && 'clubLogoUrl' in options) {
      clubLogoDataUrl = options.clubLogoUrl || '';
    } else if (prevVerify?.hasClubLogo && prevVerify.clubLogoDataUrl) {
      clubLogoDataUrl = prevVerify.clubLogoDataUrl;
    } else {
      const clubSnap = await getDoc(doc(db, 'club', 'profile'));
      if (clubSnap.exists() && (clubSnap.data() as ClubProfile).hasLogo) {
        const logoSnap = await getDoc(doc(db, 'clubAssets', 'logo'));
        if (logoSnap.exists()) {
          clubLogoDataUrl = (logoSnap.data() as { dataUrl?: string }).dataUrl || '';
        }
      }
    }

    const hasPhoto = Boolean(member.hasPhoto && photoDataUrl);
    const hasClubLogo = Boolean(clubLogoDataUrl);

    const payload: Record<string, unknown> = {
      token: secret.token,
      memberNumber: member.memberNumber,
      clubNameEn: clubNameEn.slice(0, 120),
      clubNameBn: clubNameBn.slice(0, 160),
      hasClubLogo,
      clubLogoDataUrl: hasClubLogo ? clubLogoDataUrl : '',
      name: member.name.slice(0, 100),
      role: member.role,
      bloodGroup: member.bloodGroup,
      status: member.status,
      joinedDate: member.joinedDate,
      hasPhoto,
      photoDataUrl: hasPhoto ? photoDataUrl : '',
      valid: true,
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(verifyRef, payload);
    await batch.commit();
  } catch (err) {
    // Non-fatal: card page will also resync when opened by manager
    console.warn('Card verify sync skipped:', err);
  }
}
