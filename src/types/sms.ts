import type { Timestamp } from 'firebase/firestore';

export enum SmsRecipientGroup {
  ALL_MEMBERS = 'all_members',
  COMMITTEE = 'committee',
  DUE_MEMBERS = 'due_members',
  SELECTED_MEMBERS = 'selected_members',
  EXTERNAL_NUMBERS = 'external_numbers',
  MATCH_PLAYERS = 'match_players',
  BLOOD_DONORS = 'blood_donors',
}

export enum SmsTemplateKey {
  CHANDA_REMINDER = 'chanda_reminder',
  MEETING_NOTICE = 'meeting_notice',
  MATCH_NEWS = 'match_news',
  URGENT = 'urgent',
  BLANK = 'blank',
}

export enum SmsBatchStatus {
  SENT = 'sent',
  PARTIAL = 'partial',
  PENDING = 'pending',
  FAILED = 'failed',
}

export enum SmsRecipientStatus {
  SENT = 'sent',
  PENDING = 'pending',
  FAILED = 'failed',
}

export enum SmsDraftStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  DISMISSED = 'dismissed',
}

export const SMS_RECIPIENT_GROUP_LABEL: Record<SmsRecipientGroup, string> = {
  [SmsRecipientGroup.ALL_MEMBERS]: 'সব সদস্য',
  [SmsRecipientGroup.COMMITTEE]: 'শুধু কমিটি',
  [SmsRecipientGroup.DUE_MEMBERS]: 'বকেয়া আছে যাদের',
  [SmsRecipientGroup.SELECTED_MEMBERS]: 'নির্দিষ্ট সদস্য',
  [SmsRecipientGroup.EXTERNAL_NUMBERS]: 'বাইরের নম্বর',
  [SmsRecipientGroup.MATCH_PLAYERS]: 'ম্যাচের খেলোয়াড়',
  [SmsRecipientGroup.BLOOD_DONORS]: 'রক্তদাতা (গ্রুপ অনুযায়ী)',
};

export const SMS_STATUS_META: Record<
  SmsBatchStatus | SmsRecipientStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  sent: {
    label: 'পাঠানো হয়েছে',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
  },
  partial: {
    label: 'আংশিক সফল',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  pending: {
    label: 'অপেক্ষমাণ',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  failed: {
    label: 'ব্যর্থ',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
  },
};

export interface SmsTemplateRecord {
  id: string;
  key: SmsTemplateKey;
  label: string;
  body: string;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: Timestamp;
}

export const DEFAULT_SMS_TEMPLATES: Array<{
  key: SmsTemplateKey;
  label: string;
  body: string;
}> = [
  {
    key: SmsTemplateKey.CHANDA_REMINDER,
    label: 'চাঁদা রিমাইন্ডার',
    body: 'প্রিয় {নাম}, বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাবের {মাস} মাসের চাঁদা/বকেয়া {বকেয়া} টাকা পরিশোধ করার অনুরোধ করা হলো। ধন্যবাদ।',
  },
  {
    key: SmsTemplateKey.MEETING_NOTICE,
    label: 'সভার নোটিশ',
    body: 'প্রিয় সদস্য, আগামী সভায় আপনার উপস্থিতি একান্তভাবে কাম্য। সময় ও স্থান ক্লাব অ্যাপে দেখুন। — বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব',
  },
  {
    key: SmsTemplateKey.MATCH_NEWS,
    label: 'ম্যাচের খবর',
    body: 'খেলার আপডেট: নির্ধারিত সময়ে মাঠে উপস্থিত থাকার অনুরোধ করা হলো। — বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব',
  },
  {
    key: SmsTemplateKey.URGENT,
    label: 'জরুরি বার্তা',
    body: 'জরুরি বিজ্ঞপ্তি: অনুগ্রহ করে দ্রুত ক্লাব অ্যাপের নোটিশ বোর্ড দেখুন। — বানবাড়িয়া জিনিয়াস স্টুডেন্ট ক্লাব',
  },
  {
    key: SmsTemplateKey.BLANK,
    label: 'খালি বার্তা',
    body: '',
  },
];

export interface SmsSettingsRecord {
  id: 'config';
  enabled: boolean;
  sandboxMode: boolean;
  allowDraftRoles: boolean;
  keyConfigured: boolean;
  keyMask: string; // e.g. sxb_••••••ab (never the full key!)
  keyIsSandbox: boolean;
  expenseNote: string;
  linkedExpenseEntryId: string;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: Timestamp;
}

export interface SmsRecipientEntry {
  key: string;
  memberId?: string;
  name: string;
  phone: string;
  message: string;
  parts: number;
  status: SmsRecipientStatus;
  reason: string;
  providerMessageId?: string;
}

export interface SmsBatchRecord {
  id: string;
  idempotencyKey: string;
  group: SmsRecipientGroup;
  groupLabel: string;
  templateKey: SmsTemplateKey;
  templateLabel: string;
  messageTemplate: string;
  sandboxMode: boolean;
  isTestEnv: boolean;
  totalRecipients: number;
  sentCount: number;
  pendingCount: number;
  failedCount: number;
  totalSmsParts: number;
  status: SmsBatchStatus;
  dateKey: string; // YYYY-MM-DD (for duplicate guard)
  duplicateKey: string; // `${dateKey}|${group}|${templateKey}`
  linkedRetryOfBatchId: string;
  recipients: SmsRecipientEntry[];
  sentBy: string;
  sentByName: string;
  sentByRole: string;
  createdAt?: Timestamp;
}

export interface SmsDraftRecord {
  id: string;
  group: SmsRecipientGroup;
  groupLabel: string;
  templateKey: SmsTemplateKey;
  message: string;
  note: string;
  status: SmsDraftStatus;
  createdBy: string;
  createdByName: string;
  createdByRole: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SmsBalanceResult {
  ok: boolean;
  balance: number | null;
  currency?: string;
  isSandbox?: boolean;
  checkedAtIso: string;
  errorMessage?: string;
  rawStatus?: number;
}

export interface SmsServerStatus {
  serverAvailable: boolean;
  isTestEnv: boolean;
  envKeyConfigured: boolean;
  vaultKeyConfigured: boolean;
  serverKeyPresent: boolean;
  keyMask: string;
  keyIsSandbox: boolean;
}

export interface SmsQuickSendPayload {
  group: SmsRecipientGroup;
  templateKey: SmsTemplateKey;
  message?: string;
  selectedMemberIds?: string[];
  externalNumbers?: string[];
  contextLabel?: string;
  bloodGroup?: string;
}

/** Normalize Bangladesh mobile number to 01XXXXXXXXX or return '' if invalid. */
export function normalizeBdMobile(raw: string): string {
  const digits = (raw || '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/[^\d]/g, '');
  let clean = digits;
  if (clean.startsWith('8801') && clean.length === 13) {
    clean = clean.slice(2);
  }
  if (/^01[3-9]\d{8}$/.test(clean)) {
    return clean;
  }
  return '';
}

/** Check if text contains any non-GSM-7 (Bangla/Unicode) character. */
export function hasUnicodeChars(text: string): boolean {
  // eslint-disable-next-line no-control-regex
  return /[^\x00-\x7F]/.test(text || '');
}

/**
 * Count characters and SMS parts.
 * Bangla / Unicode rule: 70 chars = 1 part (multipart: 67 chars per part).
 * Plain ASCII/GSM-7: 160 chars = 1 part (multipart: 153 chars per part).
 */
export function calculateSmsParts(text: string): {
  chars: number;
  parts: number;
  isUnicode: boolean;
  perPartLimit: number;
} {
  const chars = (text || '').length;
  const isUnicode = hasUnicodeChars(text);
  if (chars === 0) {
    return { chars: 0, parts: 0, isUnicode, perPartLimit: isUnicode ? 70 : 160 };
  }
  if (isUnicode) {
    const parts = chars <= 70 ? 1 : Math.ceil(chars / 67);
    return { chars, parts, isUnicode: true, perPartLimit: chars <= 70 ? 70 : 67 };
  }
  const parts = chars <= 160 ? 1 : Math.ceil(chars / 153);
  return { chars, parts, isUnicode: false, perPartLimit: chars <= 160 ? 160 : 153 };
}

export function fillSmsPlaceholders(
  template: string,
  values: { name?: string; month?: string; due?: string },
): string {
  return (template || '')
    .replace(/\{নাম\}/g, values.name ?? '')
    .replace(/\{মাস\}/g, values.month ?? '')
    .replace(/\{বকেয়া\}/g, values.due ?? '');
}

export function findUnresolvedPlaceholders(text: string): string[] {
  const matches = (text || '').match(/\{[^}]+\}/g) || [];
  return Array.from(new Set(matches));
}

export function maskApiKey(key: string): string {
  const clean = (key || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 4)}••••••${clean.slice(-2)}`;
}

export function buildSmsHistoryCsv(batches: SmsBatchRecord[]): string {
  const esc = (v: string | number | boolean) => {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = [
    'তারিখ',
    'প্রেরক',
    'দল',
    'টেমপ্লেট',
    'মোড',
    'প্রাপকের নাম',
    'মোবাইল',
    'SMS সংখ্যা',
    'অবস্থা',
    'কারণ',
    'বার্তা',
  ];
  const rows: string[] = [header.map(esc).join(',')];
  for (const b of batches) {
    const mode = b.sandboxMode ? 'টেস্ট (Sandbox)' : 'লাইভ';
    for (const r of b.recipients || []) {
      rows.push(
        [
          b.dateKey,
          b.sentByName,
          b.groupLabel,
          b.templateLabel,
          mode,
          r.name,
          r.phone,
          r.parts,
          SMS_STATUS_META[r.status]?.label || r.status,
          r.reason || '',
          r.message,
        ]
          .map(esc)
          .join(','),
      );
    }
  }
  // Prepend UTF-8 BOM so Bangla renders cleanly in Excel
  return `\uFEFF${rows.join('\n')}`;
}
