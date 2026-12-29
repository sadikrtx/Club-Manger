import { collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { ModerationTargetType } from '../types/features2';

export type ModerationCategory =
  | 'spam'
  | 'harassment'
  | 'inappropriate'
  | 'misinfo'
  | 'fraud'
  | 'other';

export type ModerationPriority = 'high' | 'medium' | 'low';

export const MODERATION_CATEGORY_BN: Record<ModerationCategory, string> = {
  spam: 'স্প্যাম',
  harassment: 'হয়রানি',
  inappropriate: 'অশালীন কনটেন্ট',
  misinfo: 'ভুয়া তথ্য',
  fraud: 'প্রতারণা / অর্থনৈতিক',
  other: 'অন্যান্য',
};

export const MODERATION_PRIORITY_BN: Record<ModerationPriority, string> = {
  high: 'জরুরি',
  medium: 'মাঝারি',
  low: 'সাধারণ',
};

export const MODERATION_TARGET_BN: Record<ModerationTargetType, string> = {
  club: 'ক্লাব',
  notice: 'নোটিশ / পোস্ট',
  chat: 'চ্যাট বার্তা',
  public_page: 'পাবলিক পেজ',
  other: 'অন্যান্য',
};

export interface ModerationHistoryEntry {
  at: string;
  by: string;
  action: string;
  note?: string;
}

export interface ParsedReportReason {
  category: ModerationCategory;
  priority: ModerationPriority;
  reasonText: string;
  evidence?: string;
  attachmentUrl?: string;
  appealed?: boolean;
  appealNote?: string;
}

export interface ParsedAdminNote {
  note: string;
  warningText?: string;
  history: ModerationHistoryEntry[];
}

const META_PREFIX = '__CM_MOD__:';
const NOTE_PREFIX = '__CM_NOTE__:';

export function packReportReason(input: ParsedReportReason): string {
  const payload = {
    c: input.category,
    p: input.priority,
    r: input.reasonText.trim().slice(0, 320),
    ...(input.evidence ? { e: input.evidence.trim().slice(0, 320) } : {}),
    ...(input.attachmentUrl ? { u: input.attachmentUrl.trim().slice(0, 180) } : {}),
    ...(input.appealed ? { ap: true } : {}),
    ...(input.appealNote ? { an: input.appealNote.trim().slice(0, 160) } : {}),
  };
  const encoded = `${META_PREFIX}${JSON.stringify(payload)}`;
  return encoded.length <= 1000 ? encoded : input.reasonText.trim().slice(0, 990);
}

export function parseReportReason(raw: string | undefined): ParsedReportReason {
  const text = (raw || '').trim();
  if (text.startsWith(META_PREFIX)) {
    try {
      const parsed = JSON.parse(text.slice(META_PREFIX.length)) as {
        c?: ModerationCategory;
        p?: ModerationPriority;
        r?: string;
        e?: string;
        u?: string;
        ap?: boolean;
        an?: string;
      };
      return {
        category: parsed.c && parsed.c in MODERATION_CATEGORY_BN ? parsed.c : 'other',
        priority: parsed.p && parsed.p in MODERATION_PRIORITY_BN ? parsed.p : 'medium',
        reasonText: parsed.r || '',
        evidence: parsed.e,
        attachmentUrl: parsed.u,
        appealed: Boolean(parsed.ap),
        appealNote: parsed.an,
      };
    } catch {
      // fall through
    }
  }
  return {
    category: 'other',
    priority: 'medium',
    reasonText: text,
  };
}

export function packAdminNote(input: ParsedAdminNote): string {
  const trimmedHistory = input.history.slice(-8).map((h) => ({
    at: h.at,
    by: h.by.slice(0, 40),
    action: h.action.slice(0, 40),
    ...(h.note ? { note: h.note.slice(0, 80) } : {}),
  }));
  const encoded = `${NOTE_PREFIX}${JSON.stringify({
    n: (input.note || '').slice(0, 220),
    ...(input.warningText ? { w: input.warningText.slice(0, 200) } : {}),
    h: trimmedHistory,
  })}`;
  return encoded.length <= 1000 ? encoded : (input.note || '').slice(0, 990);
}

export function parseAdminNote(raw: string | undefined): ParsedAdminNote {
  const text = (raw || '').trim();
  if (text.startsWith(NOTE_PREFIX)) {
    try {
      const parsed = JSON.parse(text.slice(NOTE_PREFIX.length)) as {
        n?: string;
        w?: string;
        h?: ModerationHistoryEntry[];
      };
      return {
        note: parsed.n || '',
        warningText: parsed.w,
        history: Array.isArray(parsed.h) ? parsed.h : [],
      };
    } catch {
      // fall through
    }
  }
  return {
    note: text,
    history: [],
  };
}

export interface SubmitModerationReportInput {
  clubId: string;
  clubNameBn: string;
  targetType: ModerationTargetType;
  targetTitle: string;
  category: ModerationCategory;
  priority?: ModerationPriority;
  reasonText: string;
  evidence?: string;
  attachmentUrl?: string;
  reportedByUid: string;
  reportedByName: string;
}

/**
 * Submit a strictly VMR-compliant moderationReport document.
 * Reporter identity is stored ONLY in moderationReports where club roles cannot read it.
 */
export async function submitModerationReport(input: SubmitModerationReportInput): Promise<string> {
  const ref = doc(collection(db, 'moderationReports'));
  const packedReason = packReportReason({
    category: input.category,
    priority: input.priority || (input.category === 'fraud' || input.category === 'harassment' ? 'high' : 'medium'),
    reasonText: input.reasonText,
    evidence: input.evidence,
    attachmentUrl: input.attachmentUrl,
  });
  await setDoc(ref, {
    id: ref.id,
    clubId: (input.clubId || 'unknown').slice(0, 80),
    clubNameBn: (input.clubNameBn || 'ক্লাব').slice(0, 160),
    targetType: input.targetType,
    targetTitle: (input.targetTitle || 'রিপোর্টকৃত কনটেন্ট').slice(0, 160),
    reason: packedReason,
    status: 'pending',
    adminNote: '',
    reportedBy: input.reportedByUid,
    reportedByName: (input.reportedByName || 'সদস্য').slice(0, 100),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export interface ModerationAutoFlagRules {
  enabled: boolean;
  minReportsForFlag: number;
  bannedWords: string[];
  updatedAt?: string;
}

export const DEFAULT_AUTO_FLAG_RULES: ModerationAutoFlagRules = {
  enabled: false,
  minReportsForFlag: 3,
  bannedWords: [],
};

export async function loadAutoFlagRules(): Promise<ModerationAutoFlagRules> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'moderationRules'));
    if (!snap.exists()) return { ...DEFAULT_AUTO_FLAG_RULES };
    const data = snap.data() as Partial<ModerationAutoFlagRules>;
    return {
      enabled: Boolean(data.enabled),
      minReportsForFlag: Math.max(1, Math.min(20, Number(data.minReportsForFlag) || 3)),
      bannedWords: Array.isArray(data.bannedWords)
        ? data.bannedWords.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        : [],
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    };
  } catch {
    return { ...DEFAULT_AUTO_FLAG_RULES };
  }
}

export async function saveAutoFlagRules(rules: ModerationAutoFlagRules, adminUid: string): Promise<void> {
  await setDoc(
    doc(db, 'platformSettings', 'moderationRules'),
    {
      enabled: Boolean(rules.enabled),
      minReportsForFlag: Math.max(1, Math.min(20, Number(rules.minReportsForFlag) || 3)),
      bannedWords: rules.bannedWords.map((w) => w.trim()).filter(Boolean).slice(0, 100),
      updatedBy: adminUid,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export interface ReminderTemplateSettings {
  expiringTemplate: string;
  expiredTemplate: string;
  updatedAt?: string;
}

export const DEFAULT_REMINDER_TEMPLATES: ReminderTemplateSettings = {
  expiringTemplate:
    'আসসালামু আলাইকুম, {club}-এর সাবস্ক্রিপশন আর {days} দিনের মধ্যে শেষ হচ্ছে। নিরবচ্ছিন্ন সেবার জন্য অনুগ্রহ করে নবায়ন করুন।',
  expiredTemplate:
    'আসসালামু আলাইকুম, {club}-এর সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে। পুনরায় সক্রিয় করতে আমাদের সাথে যোগাযোগ করুন বা নবায়ন করুন।',
};

export async function loadReminderTemplates(): Promise<ReminderTemplateSettings> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'reminderTemplates'));
    if (!snap.exists()) return { ...DEFAULT_REMINDER_TEMPLATES };
    const data = snap.data() as Partial<ReminderTemplateSettings>;
    return {
      expiringTemplate:
        typeof data.expiringTemplate === 'string' && data.expiringTemplate.trim()
          ? data.expiringTemplate
          : DEFAULT_REMINDER_TEMPLATES.expiringTemplate,
      expiredTemplate:
        typeof data.expiredTemplate === 'string' && data.expiredTemplate.trim()
          ? data.expiredTemplate
          : DEFAULT_REMINDER_TEMPLATES.expiredTemplate,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    };
  } catch {
    return { ...DEFAULT_REMINDER_TEMPLATES };
  }
}

export async function saveReminderTemplates(
  templates: ReminderTemplateSettings,
  adminUid: string,
): Promise<void> {
  await setDoc(
    doc(db, 'platformSettings', 'reminderTemplates'),
    {
      expiringTemplate: templates.expiringTemplate.trim() || DEFAULT_REMINDER_TEMPLATES.expiringTemplate,
      expiredTemplate: templates.expiredTemplate.trim() || DEFAULT_REMINDER_TEMPLATES.expiredTemplate,
      updatedBy: adminUid,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export function formatReminderMessage(template: string, clubName: string, daysText: string): string {
  return template.replace(/\{club\}/g, clubName).replace(/\{days\}/g, daysText);
}
