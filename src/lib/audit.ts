import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

export interface ClubAuditInput {
  action: string;
  category:
    | 'member'
    | 'finance'
    | 'document'
    | 'attendance'
    | 'committee'
    | 'inventory'
    | 'public_page'
    | 'backup'
    | 'notification'
    | 'settings';
  targetId?: string;
  targetName?: string;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  clubId?: string;
}

export async function logClubAudit(input: ClubAuditInput): Promise<void> {
  try {
    await addDoc(collection(db, 'clubAuditLogs'), {
      action: input.action.slice(0, 80),
      category: input.category,
      targetId: (input.targetId || '').slice(0, 120),
      targetName: (input.targetName || '').slice(0, 160),
      summary: input.summary.slice(0, 400),
      actorUid: input.actorUid,
      actorName: (input.actorName || '').slice(0, 120),
      actorRole: (input.actorRole || '').slice(0, 60),
      clubId: (input.clubId || 'banbaria-genius-student-club').slice(0, 80),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}
