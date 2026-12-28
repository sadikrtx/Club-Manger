import type { MemberSocialLinks } from '../types/club';
import { ROLE_META } from './roles';
import {
  formatCanonicalMemberId,
  getBloodSearchTerms,
  getRoleSearchTerms,
  matchesAllWords,
} from './search';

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
 * Multi-field Bangla + English live word-by-word search matcher across:
 * name, canonical member ID, phone (incl. visible WhatsApp), blood group (incl. জানা নেই / unknown),
 * role, email, and address/group.
 */
export function matchesMemberSearch(
  member: SearchableMemberFields,
  rawQuery: string,
): boolean {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return true;

  const waVisible =
    member.socialLinks?.showWhatsapp !== false
      ? toAsciiDigits(member.socialLinks?.whatsapp || '').replace(/\D/g, '')
      : '';
  const roleKey = (member.role || '').toLowerCase();
  const roleMeta = ROLE_META[roleKey as keyof typeof ROLE_META];
  const canonicalId = formatCanonicalMemberId(member.memberNumber);

  return matchesAllWords(
    [
      member.name || '',
      member.memberNumber || '',
      canonicalId,
      member.mobile || '',
      member.mobileNormalized || '',
      waVisible,
      member.email || '',
      member.address || '',
      getBloodSearchTerms(member.bloodGroup),
      roleMeta?.label || '',
      getRoleSearchTerms(member.role),
    ],
    trimmed,
  );
}
