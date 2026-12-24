import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { OWNER_CLUB_ID } from '../types/platform';

export function resolveEffectiveClubId(activeClubId?: string | null): string {
  const clean = (activeClubId || '').trim();
  return clean || OWNER_CLUB_ID;
}

export type ClubNotificationType =
  | 'approval'
  | 'task'
  | 'mention'
  | 'volunteer'
  | 'reminder'
  | 'notice';

export async function pushClubNotification(params: {
  clubId: string;
  recipientUid?: string;
  audience: 'all' | 'committee' | 'user';
  type: ClubNotificationType;
  title: string;
  body: string;
  linkTo: string;
  createdBy: string;
  createdByName: string;
}): Promise<void> {
  const ref = doc(collection(db, 'clubNotifications'));
  await setDoc(ref, {
    id: ref.id,
    clubId: resolveEffectiveClubId(params.clubId),
    recipientUid: (params.recipientUid || '').slice(0, 128),
    audience: params.audience,
    type: params.type,
    title: params.title.trim().slice(0, 160),
    body: params.body.trim().slice(0, 500),
    linkTo: params.linkTo.trim().slice(0, 160),
    readByUids: [],
    createdBy: params.createdBy,
    createdByName: (params.createdByName || 'কমিটি').slice(0, 100),
    createdAt: serverTimestamp(),
  });
}
