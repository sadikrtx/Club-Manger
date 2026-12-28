import type { MemberSocialLinks } from '../types/club';
import { ROLE_META } from './roles';

export interface ResolvedSocialLink {
  key: 'whatsapp' | 'facebook' | 'instagram' | 'other';
  label: string;
  href: string;
  displayValue: string;
  visible: boolean;
}

const BANGLA_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (ch) => BANGLA_DIGIT_MAP[ch] ?? ch);
}

/**
 * Strips non-digits and normalizes Bangladesh local 01XXXXXXXXX -> 8801XXXXXXXXX
 */
export function normalizeWhatsAppDigits(raw: string): string {
  const digits = toAsciiDigits(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('8801') && digits.length >= 13) return digits.slice(0, 15);
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  if (digits.length >= 7 && digits.length <= 15) return digits;
  return '';
}

/**
 * Safely normalizes external URLs. Only allows http: or https: protocols.
 * Returns null for invalid or unsafe URLs (e.g., javascript:, data:, vbscript:).
 */
export function sanitizeExternalUrl(
  raw: string,
  platform: 'facebook' | 'instagram' | 'other',
): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return null;
  }

  let candidate = trimmed;

  if (platform === 'instagram') {
    if (candidate.startsWith('@')) {
      const handle = candidate.slice(1).replace(/[^a-zA-Z0-9._-]/g, '');
      if (!handle) return null;
      return `https://instagram.com/${handle}`;
    }
    if (!/^https?:\/\//i.test(candidate) && !candidate.includes('.') && !candidate.includes('/')) {
      const handle = candidate.replace(/[^a-zA-Z0-9._-]/g, '');
      if (!handle) return null;
      return `https://instagram.com/${handle}`;
    }
  }

  if (platform === 'facebook') {
    if (candidate.startsWith('@')) {
      const handle = candidate.slice(1).replace(/[^a-zA-Z0-9._-]/g, '');
      if (!handle) return null;
      return `https://facebook.com/${handle}`;
    }
    if (!/^https?:\/\//i.test(candidate) && !candidate.includes('.') && !candidate.includes('/')) {
      const handle = candidate.replace(/[^a-zA-Z0-9._-]/g, '');
      if (!handle) return null;
      return `https://facebook.com/${handle}`;
    }
  }

  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeSocialLinksForSave(
  input: MemberSocialLinks,
): MemberSocialLinks {
  const whatsapp = toAsciiDigits((input.whatsapp || '').trim())
    .replace(/[^\d+\s-]/g, '')
    .slice(0, 30);
  const facebook = (input.facebook || '').trim().slice(0, 300);
  const instagram = (input.instagram || '').trim().slice(0, 300);
  const other = (input.other || '').trim().slice(0, 300);

  return {
    whatsapp,
    showWhatsapp: whatsapp ? input.showWhatsapp !== false : false,
    facebook,
    showFacebook: facebook ? input.showFacebook !== false : false,
    instagram,
    showInstagram: instagram ? input.showInstagram !== false : false,
    other,
    showOther: other ? input.showOther !== false : false,
  };
}

export function validateSocialLinksInput(
  input: MemberSocialLinks,
): Partial<Record<'whatsapp' | 'facebook' | 'instagram' | 'other', string>> {
  const errors: Partial<Record<'whatsapp' | 'facebook' | 'instagram' | 'other', string>> = {};
  if ((input.whatsapp || '').trim() && !normalizeWhatsAppDigits(input.whatsapp || '')) {
    errors.whatsapp = 'সঠিক WhatsApp নম্বর দিন (যেমন: 017XXXXXXXX)।';
  }
  if ((input.facebook || '').trim() && !sanitizeExternalUrl(input.facebook || '', 'facebook')) {
    errors.facebook = 'সঠিক Facebook লিংক বা ইউজারনেম দিন।';
  }
  if ((input.instagram || '').trim() && !sanitizeExternalUrl(input.instagram || '', 'instagram')) {
    errors.instagram = 'সঠিক Instagram লিংক বা @ইউজারনেম দিন।';
  }
  if ((input.other || '').trim() && !sanitizeExternalUrl(input.other || '', 'other')) {
    errors.other = 'সঠিক ওয়েব লিংক দিন (যেমন: https://example.com)।';
  }
  return errors;
}

/**
 * Resolves a member's saved socialLinks into safe clickable links.
 * When includeHidden is false (default for directory & others), only added AND visible links are returned.
 */
export function resolveMemberSocialLinks(
  links?: MemberSocialLinks | null,
  includeHidden = false,
): ResolvedSocialLink[] {
  if (!links) return [];
  const items: ResolvedSocialLink[] = [];

  const waRaw = (links.whatsapp || '').trim();
  if (waRaw) {
    const waDigits = normalizeWhatsAppDigits(waRaw);
    const visible = links.showWhatsapp !== false;
    if (waDigits && (includeHidden || visible)) {
      items.push({
        key: 'whatsapp',
        label: 'WhatsApp',
        href: `https://wa.me/${waDigits}`,
        displayValue: waRaw,
        visible,
      });
    }
  }

  const fbRaw = (links.facebook || '').trim();
  if (fbRaw) {
    const href = sanitizeExternalUrl(fbRaw, 'facebook');
    const visible = links.showFacebook !== false;
    if (href && (includeHidden || visible)) {
      items.push({
        key: 'facebook',
        label: 'Facebook',
        href,
        displayValue: fbRaw,
        visible,
      });
    }
  }

  const igRaw = (links.instagram || '').trim();
  if (igRaw) {
    const href = sanitizeExternalUrl(igRaw, 'instagram');
    const visible = links.showInstagram !== false;
    if (href && (includeHidden || visible)) {
      items.push({
        key: 'instagram',
        label: 'Instagram',
        href,
        displayValue: igRaw,
        visible,
      });
    }
  }

  const otherRaw = (links.other || '').trim();
  if (otherRaw) {
    const href = sanitizeExternalUrl(otherRaw, 'other');
    const visible = links.showOther !== false;
    if (href && (includeHidden || visible)) {
      items.push({
        key: 'other',
        label: 'অন্যান্য লিংক',
        href,
        displayValue: otherRaw,
        visible,
      });
    }
  }

  return items;
}

const BLOOD_ALIAS_MAP: Record<string, string[]> = {
  'a+': ['a+', 'apos', 'a positive', 'এ পজিটিভ', 'এ+'],
  'a-': ['a-', 'aneg', 'a negative', 'এ নেগেটিভ', 'এ-'],
  'b+': ['b+', 'bpos', 'b positive', 'বি পজিটিভ', 'বি+'],
  'b-': ['b-', 'bneg', 'b negative', 'বি নেগেটিভ', 'বি-'],
  'ab+': ['ab+', 'abpos', 'ab positive', 'এবি পজিটিভ', 'এবি+'],
  'ab-': ['ab-', 'abneg', 'ab negative', 'এবি নেগেটিভ', 'এবি-'],
  'o+': ['o+', 'opos', 'o positive', 'ও পজিটিভ', 'ও+'],
  'o-': ['o-', 'oneg', 'o negative', 'ও নেগেটিভ', 'ও-'],
};

const ROLE_ALIAS_MAP: Record<string, string[]> = {
  president: ['president', 'সভাপতি', 'সোভাপতি', 'pres'],
  vice_president: ['vice president', 'vice_president', 'সহ-সভাপতি', 'সহ সভাপতি', 'vp'],
  general_secretary: ['general secretary', 'general_secretary', 'secretary', 'সাধারণ সম্পাদক', 'সম্পাদক', 'gs'],
  joint_secretary: ['joint secretary', 'joint_secretary', 'যুগ্ম সম্পাদক', 'যুগ্ম সাধারণ সম্পাদক'],
  assistant_secretary: ['assistant secretary', 'assistant_secretary', 'সহ সম্পাদক', 'সহ-সম্পাদক'],
  cashier: ['cashier', 'treasurer', 'কোষাধ্যক্ষ', 'ক্যাশিয়ার', 'হিসাব'],
  sports_secretary: ['sports', 'sports secretary', 'sports_secretary', 'ক্রীড়া সম্পাদক', 'ক্রীড়া', 'খেলা'],
  social_welfare_secretary: ['social', 'welfare', 'social_welfare_secretary', 'সমাজকল্যাণ সম্পাদক', 'সমাজকল্যাণ', 'কল্যাণ'],
  executive_member: ['executive', 'executive_member', 'কার্যনির্বাহী সদস্য', 'কার্যনির্বাহী'],
  member: ['member', 'সদস্য', 'সাধারণ সদস্য'],
};

export interface SearchableMemberFields {
  name?: string;
  memberNumber?: string;
  mobile?: string;
  mobileNormalized?: string;
  email?: string;
  bloodGroup?: string;
  role?: string;
  address?: string;
  socialLinks?: MemberSocialLinks | null;
}

/**
 * Multi-field Bangla + English search matcher across:
 * name, member ID, phone (incl. visible WhatsApp), blood group, role, email, and address/group.
 */
export function matchesMemberSearch(
  member: SearchableMemberFields,
  rawQuery: string,
): boolean {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return true;

  const q = trimmed.toLowerCase();
  const qCompact = q.replace(/\s+/g, '');
  const qAscii = toAsciiDigits(q);
  const qDigits = qAscii.replace(/\D/g, '');

  const name = (member.name || '').toLowerCase();
  const memberNumber = toAsciiDigits(member.memberNumber || '').toLowerCase();
  const mobileRaw = toAsciiDigits(member.mobile || '').toLowerCase();
  const mobileNorm = (member.mobileNormalized || mobileRaw).replace(/\D/g, '');
  const email = (member.email || '').toLowerCase();
  const address = (member.address || '').toLowerCase();
  const waVisible =
    member.socialLinks?.showWhatsapp !== false
      ? toAsciiDigits(member.socialLinks?.whatsapp || '').replace(/\D/g, '')
      : '';

  if (name.includes(q) || email.includes(q) || address.includes(q)) {
    return true;
  }

  if (memberNumber.includes(qAscii) || memberNumber.replace(/[-\s]/g, '').includes(qAscii.replace(/[-\s]/g, ''))) {
    return true;
  }

  if (mobileRaw.includes(qAscii)) {
    return true;
  }

  if (qDigits.length >= 3 && (mobileNorm.includes(qDigits) || (waVisible && waVisible.includes(qDigits)))) {
    return true;
  }

  // Blood group match (handles "O+", "o +", "ও পজিটিভ", etc.)
  const bloodRaw = (member.bloodGroup || '').toLowerCase().trim();
  if (bloodRaw && bloodRaw !== 'unknown') {
    if (bloodRaw === qCompact || bloodRaw.includes(qCompact)) {
      return true;
    }
    const aliases = BLOOD_ALIAS_MAP[bloodRaw];
    if (aliases?.some((a) => a.includes(q) || a.replace(/\s+/g, '').includes(qCompact))) {
      return true;
    }
  }

  // Role match (handles Bangla label + English aliases)
  const roleKey = (member.role || '').toLowerCase();
  const roleMeta = ROLE_META[roleKey as keyof typeof ROLE_META];
  if (roleMeta && roleMeta.label.toLowerCase().includes(q)) {
    return true;
  }
  const roleAliases = ROLE_ALIAS_MAP[roleKey];
  if (roleAliases?.some((a) => a.includes(q))) {
    return true;
  }

  return false;
}
