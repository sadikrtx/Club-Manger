/**
 * Dynamic club branding helpers so NO club ever inherits another club's
 * name, monogram, member-number prefix, or export filename.
 */

export function deriveClubMonogram(
  nameEn?: string | null,
  nameBn?: string | null,
  fallback = 'CM',
): string {
  const en = (nameEn || '').trim();
  if (en) {
    const words = en
      .replace(/[^A-Za-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (words.length >= 2) {
      return words
        .slice(0, 4)
        .map((w) => w[0].toUpperCase())
        .join('');
    }
    if (words.length === 1 && words[0].length >= 2) {
      return words[0].slice(0, 3).toUpperCase();
    }
  }
  const bn = (nameBn || '').trim();
  if (bn) {
    return bn.slice(0, 2);
  }
  return fallback;
}

export function deriveMemberPrefix(
  nameEn?: string | null,
  slug?: string | null,
  fallback = 'MEM',
): string {
  const en = (nameEn || '').trim();
  if (en) {
    const words = en
      .replace(/[^A-Za-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (words.length >= 2) {
      return words
        .slice(0, 4)
        .map((w) => w[0].toUpperCase())
        .join('');
    }
    if (words.length === 1 && words[0].length >= 2) {
      return words[0].slice(0, 4).toUpperCase();
    }
  }
  const sl = (slug || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (sl.length >= 2) {
    return sl.slice(0, 4);
  }
  return fallback;
}

export function deriveDownloadSlug(
  clubSlug?: string | null,
  clubNameEn?: string | null,
): string {
  const base = (clubSlug || clubNameEn || 'club')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.slice(0, 40) || 'club';
}

export function generateTemporaryPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*';
  const all = upper + lower + digits + symbols;

  const bytes = new Uint8Array(Math.max(length, 10));
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // Guarantee at least one char from each class
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < bytes.length; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }
  // Fisher-Yates shuffle with remaining randomness
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = bytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}
