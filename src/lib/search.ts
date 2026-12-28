import { toBanglaDigits } from './format';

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

export function toAsciiDigitsSafe(value: string): string {
  return value.replace(/[০-৯]/g, (ch) => BANGLA_DIGIT_MAP[ch] ?? ch);
}

/**
 * Canonical member ID display so Header Search, Command Palette, Members page,
 * and every other view display the exact same ID for the same member.
 */
export function formatCanonicalMemberId(raw?: string | null): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  return toBanglaDigits(clean);
}

export function normalizeSearchText(raw?: string | null): string {
  if (!raw) return '';
  return toAsciiDigitsSafe(raw)
    .toLowerCase()
    .replace(/[\u200c\u200d]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeSearchQuery(raw?: string | null): string[] {
  const norm = normalizeSearchText(raw);
  if (!norm) return [];
  return norm.split(' ').filter(Boolean);
}

/**
 * Live word-by-word partial matcher:
 * - Every word in query must match (partial substring) somewhere in haystack.
 * - Case-insensitive, Bangla/English digit agnostic, hyphen/space resilient.
 * - Deleting letters immediately widens; adding words immediately narrows.
 */
export function matchesAllWords(
  haystack: string | Array<string | undefined | null>,
  rawQuery?: string | null,
): boolean {
  const tokens = tokenizeSearchQuery(rawQuery);
  if (tokens.length === 0) return true;

  const joined = Array.isArray(haystack) ? haystack.filter(Boolean).join(' ') : haystack;
  const normHay = normalizeSearchText(joined);
  if (!normHay) return false;
  const compactHay = normHay.replace(/[-\s_]+/g, '');

  return tokens.every((tok) => {
    if (normHay.includes(tok)) return true;
    const compactTok = tok.replace(/[-\s_]+/g, '');
    if (compactTok && compactHay.includes(compactTok)) return true;
    return false;
  });
}

/**
 * Bilingual Blood Group aliases — explicitly includes "unknown" / "জানা নেই".
 */
export const BLOOD_SEARCH_ALIASES: Record<string, string[]> = {
  'a+': ['a+', 'apos', 'a positive', 'a pos', 'এ পজিটিভ', 'এ+', 'এ পজেটিভ', 'এ পজি'],
  'a-': ['a-', 'aneg', 'a negative', 'a neg', 'এ নেগেটিভ', 'এ-', 'এ নেগ'],
  'b+': ['b+', 'bpos', 'b positive', 'b pos', 'বি পজিটিভ', 'বি+', 'বি পজেটিভ', 'বি পজি'],
  'b-': ['b-', 'bneg', 'b negative', 'b neg', 'বি নেগেটিভ', 'বি-', 'বি নেগ'],
  'ab+': ['ab+', 'abpos', 'ab positive', 'ab pos', 'এবি পজিটিভ', 'এবি+', 'এবি পজেটিভ', 'এবি পজি'],
  'ab-': ['ab-', 'abneg', 'ab negative', 'ab neg', 'এবি নেগেটিভ', 'এবি-', 'এবি নেগ'],
  'o+': ['o+', 'opos', 'o positive', 'o pos', 'ও পজিটিভ', 'ও+', 'ও পজেটিভ', 'ও পজি', '0+', 'zero positive'],
  'o-': ['o-', 'oneg', 'o negative', 'o neg', 'ও নেগেটিভ', 'ও-', 'ও নেগ', '0-', 'zero negative'],
  unknown: ['unknown', 'জানা নেই', 'অজানা', 'নেই', 'n/a', 'na', 'none', 'blank', 'উল্লেখ নেই'],
};

export function getBloodSearchTerms(bloodGroup?: string | null): string {
  const key = (bloodGroup || '').toLowerCase().trim() || 'unknown';
  const aliases = BLOOD_SEARCH_ALIASES[key];
  if (aliases) return `${key} ${aliases.join(' ')}`;
  return `${key} জানা নেই unknown`;
}

/**
 * Bilingual role aliases for every ClubRole.
 */
export const ROLE_SEARCH_ALIASES: Record<string, string[]> = {
  president: ['president', 'সভাপতি', 'সোভাপতি', 'pres', 'sovapoti', 'shovapoti', 'chairman'],
  vice_president: ['vice president', 'vice_president', 'সহ-সভাপতি', 'সহ সভাপতি', 'vp', 'soho sovapoti'],
  general_secretary: ['general secretary', 'general_secretary', 'secretary', 'সাধারণ সম্পাদক', 'সম্পাদক', 'gs', 'sadharon sompadok', 'sompadok', 'sec'],
  joint_secretary: ['joint secretary', 'joint_secretary', 'যুগ্ম সম্পাদক', 'যুগ্ম সাধারণ সম্পাদক', 'jugmo sompadok'],
  assistant_secretary: ['assistant secretary', 'assistant_secretary', 'সহ সম্পাদক', 'সহ-সম্পাদক', 'soho sompadok'],
  cashier: ['cashier', 'treasurer', 'কোষাধ্যক্ষ', 'ক্যাশিয়ার', 'হিসাব', 'koshadhokkho', 'hisab', 'finance', 'fund'],
  sports_secretary: ['sports', 'sports secretary', 'sports_secretary', 'ক্রীড়া সম্পাদক', 'ক্রীড়া', 'খেলা', 'খেলাধুলা', 'krira', 'khela'],
  social_welfare_secretary: ['social', 'welfare', 'social welfare', 'social_welfare_secretary', 'সমাজকল্যাণ সম্পাদক', 'সমাজকল্যাণ', 'কল্যাণ', 'somaj'],
  executive_member: ['executive', 'executive_member', 'কার্যনির্বাহী সদস্য', 'কার্যনির্বাহী', 'karjonirbahi'],
  member: ['member', 'সদস্য', 'সাধারণ সদস্য', 'sodosso', 'sodoshsho'],
};

export function getRoleSearchTerms(role?: string | null): string {
  const key = (role || '').toLowerCase().trim();
  const aliases = ROLE_SEARCH_ALIASES[key];
  if (aliases) return `${key} ${aliases.join(' ')}`;
  return key;
}

/**
 * All 64 Bangladesh districts mapped Bangla -> English + alternate spellings / transliterations.
 */
export const BD_DISTRICT_EN_MAP: Record<string, string[]> = {
  ঢাকা: ['dhaka', 'dacca', 'ঢাকা'],
  গাজীপুর: ['gazipur', 'gajipur', 'গাজীপুর'],
  নারায়ণগঞ্জ: ['narayanganj', 'narayangonj', 'নারায়ণগঞ্জ', 'নারায়ণগঞ্জ'],
  টাঙ্গাইল: ['tangail', 'টাঙ্গাইল'],
  নরসিংদী: ['narsingdi', 'norshingdi', 'নরসিংদী'],
  কিশোরগঞ্জ: ['kishoreganj', 'kishoregonj', 'কিশোরগঞ্জ'],
  মানিকগঞ্জ: ['manikganj', 'manikgonj', 'মানিকগঞ্জ'],
  মুন্সীগঞ্জ: ['munshiganj', 'munshigonj', 'মুন্সিগঞ্জ', 'মুন্সীগঞ্জ'],
  ফরিদপুর: ['faridpur', 'foridpur', 'ফরিদপুর'],
  মাদারীপুর: ['madaripur', 'মাদারীপুর'],
  শরীয়তপুর: ['shariatpur', 'shoriyotpur', 'শরিয়তপুর', 'শরীয়তপুর'],
  রাজবাড়ী: ['rajbari', 'রাজবাড়ি', 'রাজবাড়ী'],
  গোপালগঞ্জ: ['gopalganj', 'gopalgonj', 'গোপালগঞ্জ'],
  চট্টগ্রাম: ['chattogram', 'chittagong', 'ctg', 'চট্টগ্রাম'],
  কক্সবাজার: ["cox's bazar", 'coxs bazar', 'coxsbazar', 'cox bazar', 'কক্সবাজার'],
  কুমিল্লা: ['cumilla', 'comilla', 'কুমিল্লা'],
  ব্রাহ্মণবাড়িয়া: ['brahmanbaria', 'bbaria', 'b baria', 'brahmonbaria', 'ব্রাহ্মণবাড়িয়া', 'ব্রাহ্মণবাড়িয়া'],
  চাঁদপুর: ['chandpur', 'চাঁদপুর'],
  নোয়াখালী: ['noakhali', 'নোয়াখালী', 'নোয়াখালী'],
  ফেনী: ['feni', 'ফেনী'],
  লক্ষ্মীপুর: ['lakshmipur', 'laxmipur', 'লক্ষীপুর', 'লক্ষ্মীপুর'],
  রাঙ্গামাটি: ['rangamati', 'রাঙামাটি', 'রাঙ্গামাটি'],
  খাগড়াছড়ি: ['khagrachhari', 'khagrachari', 'খাগড়াছড়ি', 'খাগড়াছড়ি'],
  বান্দরবান: ['bandarban', 'বান্দরবান'],
  রাজশাহী: ['rajshahi', 'রাজশাহী'],
  বগুড়া: ['bogura', 'bogra', 'বগুড়া', 'বগুড়া'],
  পাবনা: ['pabna', 'পাবনা'],
  সিরাজগঞ্জ: ['sirajganj', 'sirajgonj', 'সিরাজগঞ্জ'],
  নাটোর: ['natore', 'nator', 'নাটোর'],
  নওগাঁ: ['naogaon', 'nougaon', 'নওগাঁ'],
  চাঁপাইনবাবগঞ্জ: ['chapainawabganj', 'chapai nawabganj', 'nawabganj', 'চাঁপাইনবাবগঞ্জ'],
  জয়পুরহাট: ['joypurhat', 'jaipurhat', 'জয়পুরহাট', 'জয়পুরহাট'],
  খুলনা: ['khulna', 'খুলনা'],
  যশোর: ['jashore', 'jessore', 'যশোর'],
  সাতক্ষীরা: ['satkhira', 'সাতক্ষীরা'],
  বাগেরহাট: ['bagerhat', 'বাগেরহাট'],
  কুষ্টিয়া: ['kushtia', 'kushita', 'কুষ্টিয়া', 'কুষ্টিয়া'],
  ঝিনাইদহ: ['jhenaidah', 'jhenidah', 'ঝিনাইদহ'],
  মাগুরা: ['magura', 'মাগুরা'],
  নড়াইল: ['narail', 'norail', 'নড়াইল', 'নড়াইল'],
  চুয়াডাঙ্গা: ['chuadanga', 'চুয়াডাঙ্গা', 'চুয়াডাঙ্গা'],
  মেহেরপুর: ['meherpur', 'মেহেরপুর'],
  বরিশাল: ['barishal', 'barisal', 'বরিশাল'],
  পটুয়াখালী: ['patuakhali', 'পটুয়াখালী', 'পটুয়াখালী'],
  ভোলা: ['bhola', 'ভোলা'],
  বরগুনা: ['barguna', 'borguna', 'বরগুনা'],
  ঝালকাঠি: ['jhalokati', 'jhalakathi', 'ঝালকাঠি'],
  পিরোজপুর: ['pirojpur', 'পিরোজপুর'],
  সিলেট: ['sylhet', 'sylet', 'সিলেট'],
  মৌলভীবাজার: ['moulvibazar', 'moulovibazar', 'মৌলভীবাজার'],
  হবিগঞ্জ: ['habiganj', 'hobigonj', 'হবিগঞ্জ'],
  সুনামগঞ্জ: ['sunamganj', 'sunamgonj', 'সুনামগঞ্জ'],
  রংপুর: ['rangpur', 'rongpur', 'রংপুর'],
  দিনাজপুর: ['dinajpur', 'দিনাজপুর'],
  নীলফামারী: ['nilphamari', 'নীলফামারী'],
  লালমনিরহাট: ['lalmonirhat', 'লালমনিরহাট'],
  কুড়িগ্রাম: ['kurigram', 'কুড়িগ্রাম', 'কুড়িগ্রাম'],
  গাইবান্ধা: ['gaibandha', 'গাইবান্ধা'],
  ঠাকুরগাঁও: ['thakurgaon', 'ঠাকুরগাঁও'],
  পঞ্চগড়: ['panchagarh', 'panchagor', 'পঞ্চগড়', 'পঞ্চগড়'],
  ময়মনসিংহ: ['mymensingh', 'moymonsingh', 'ময়মনসিংহ', 'ময়মনসিংহ'],
  জামালপুর: ['jamalpur', 'জামালপুর'],
  শেরপুর: ['sherpur', 'শেরপুর'],
  নেত্রকোনা: ['netrokona', 'netrakona', 'নেত্রকোনা'],
};

/**
 * Common club-name Bangla <-> English / transliteration synonyms so e.g.
 * "student" finds "ছাত্র", "youth" finds "যুব", "club" finds "ক্লাব", "sports" finds "ক্রীড়া".
 */
const CLUB_WORD_EQUIVALENTS: Array<string[]> = [
  ['club', 'ক্লাব', 'klab'],
  ['student', 'students', 'ছাত্র', 'শিক্ষার্থী', 'chatro'],
  ['genius', 'জিনিয়াস', 'জিনিয়াস', 'jiniyas'],
  ['youth', 'যুব', 'jubo'],
  ['sports', 'sport', 'ক্রীড়া', 'ক্রীড়া', 'খেলা', 'খেলাধুলা', 'krira', 'khela'],
  ['social', 'সমাজ', 'সমাজকল্যাণ', 'somaj'],
  ['welfare', 'কল্যাণ', 'kollan'],
  ['sangha', 'sangho', 'সংঘ', 'সঙ্ঘ', 'shongho'],
  ['organization', 'association', 'songothon', 'সংগঠন'],
  ['foundation', 'ফাউন্ডেশন'],
  ['trust', 'ট্রাস্ট'],
  ['forum', 'ফোরাম'],
  ['society', 'সোসাইটি', 'সমিতি', 'somiti'],
  ['banbaria', 'বানবাড়িয়া', 'বানবাড়িয়া', 'banbariya'],
  ['bangladesh', 'বাংলাদেশ', 'bd'],
  ['alumni', 'প্রাক্তন', 'ex'],
  ['cultural', 'সাংস্কৃতিক'],
];

export function buildDistrictSearchTerms(district?: string | null): string {
  const clean = (district || '').trim();
  if (!clean) return '';
  const parts = [clean];
  const direct = BD_DISTRICT_EN_MAP[clean];
  if (direct) parts.push(...direct);
  const lower = clean.toLowerCase();
  for (const [bn, aliases] of Object.entries(BD_DISTRICT_EN_MAP)) {
    if (bn === clean || aliases.some((a) => a === lower || lower.includes(a))) {
      parts.push(bn, ...aliases);
    }
  }
  return parts.join(' ');
}

export function buildClubSearchTerms(club: {
  clubNameBn?: string | null;
  clubNameEn?: string | null;
  district?: string | null;
  slug?: string | null;
  clubCode?: string | null;
}): string {
  const base = [
    club.clubNameBn || '',
    club.clubNameEn || '',
    club.slug || '',
    club.clubCode || '',
    buildDistrictSearchTerms(club.district),
  ].join(' ');
  const lower = normalizeSearchText(base);
  const extras: string[] = [];
  for (const group of CLUB_WORD_EQUIVALENTS) {
    if (group.some((w) => lower.includes(w.toLowerCase()))) {
      extras.push(...group);
    }
  }
  return `${base} ${extras.join(' ')}`;
}

/**
 * Bilingual keyword aliases for every page/tab route so searching in Bangla or English works.
 */
export const PAGE_SEARCH_KEYWORDS: Record<string, string> = {
  '/home': 'home dashboard হোম ড্যাশবোর্ড প্রধান মূল শুরু',
  '/feed': 'feed news feed post report নিউজ ফিড ফিড পোস্ট রিপোর্ট খবর',
  '/calendar': 'calendar schedule date ক্যালেন্ডার তারিখ সময়সূচি',
  '/members': 'members member directory list blood সদস্য সদস্যবৃন্দ তালিকা মেম্বার রক্ত',
  '/finance': 'finance accounts fund balance ledger হিসাব তহবিল আয় ব্যয় লেজার ফান্ড ব্যালেন্স',
  '/finance/dues': 'dues chanda monthly fee payment চাঁদা বকেয়া আদায় পেমেন্ট',
  '/finance/requests': 'expense request approval খরচ আবেদন অনুমোদন রিকোয়েস্ট',
  '/finance/reports': 'finance report statement হিসাব রিপোর্ট বিবরণী',
  '/chat/general': 'chat message general চ্যাট সাধারণ চ্যাট বার্তা মেসেজ',
  '/chat/committee': 'committee chat message কমিটি চ্যাট বার্তা মেসেজ',
  '/notices': 'notices notice meeting সিদ্ধান্ত নোটিশ সভা মিটিং',
  '/notices/decisions': 'pending decisions বাকি সিদ্ধান্ত মিটিং',
  '/events': 'events event program অনুষ্ঠান ইভেন্ট প্রোগ্রাম',
  '/sports': 'sports match tournament game খেলাধুলা খেলা ম্যাচ টুর্নামেন্ট',
  '/sports/inventory': 'inventory items stock equipment জিনিসপত্র ইনভেন্টরি সরঞ্জাম স্টক',
  '/social': 'social blood donor aid relief সামাজিক কাজ রক্তদাতা ব্লাড সাহায্য ত্রাণ',
  '/gallery': 'gallery photo album history গ্যালারি ছবি অ্যালবাম ইতিহাস অর্জন',
  '/elections': 'election vote poll নির্বাচন ভোট মতামত পোল',
  '/certificates': 'certificate id card সার্টিফিকেট আইডি কার্ড সনদ',
  '/tasks': 'tasks todo work কাজ দায়িত্ব',
  '/library': 'library books লাইব্রেরি বই',
  '/documents': 'documents vault constitution নথি ডকুমেন্ট ভল্ট গঠনতন্ত্র',
  '/alumni': 'alumni ex member প্রাক্তন সদস্য অ্যালামনাই',
  '/assets': 'assets property সম্পদ ক্লাব সম্পদ',
  '/insights': 'insights analytics stats ইনসাইট পরিসংখ্যান',
  '/approvals': 'approvals pending অনুমোদন পেন্ডিং',
  '/permissions': 'permissions access control role অ্যাক্সেস কন্ট্রোল অনুমতি রোল',
  '/applications': 'applications join member আবেদন সদস্য আবেদন',
  '/public-page': 'public page qr invite code পাবলিক ক্লাব পেজ কিউআর কোড আমন্ত্রণ',
  '/club': 'club profile info logo ক্লাব প্রোফাইল ক্লাব তথ্য লোগো',
  '/club/summary': 'club summary about our club আমাদের ক্লাব সারাংশ',
  '/help': 'help setup guide সাহায্য সেটআপ নির্দেশিকা',
  '/settings': 'settings theme language logout account সেটিংস থিম ভাষা লগআউট অ্যাকাউন্ট',
  '/notifications': 'notifications alerts বিজ্ঞপ্তি নোটিফিকেশন',
  '/profile': 'profile account password আমার প্রোফাইল পাসওয়ার্ড অ্যাকাউন্ট',
  '/join': 'join club search code qr ক্লাবে যোগ দিন ক্লাব খুঁজুন',
};

export function getPageSearchTerms(to: string, label: string, group?: string): string {
  const exact = PAGE_SEARCH_KEYWORDS[to] || '';
  const basePath = to.split('?')[0];
  const baseMatch = PAGE_SEARCH_KEYWORDS[basePath] || '';
  return `${label} ${group || ''} ${to} ${exact} ${baseMatch}`;
}

/**
 * Recent searches persistence (localStorage, max 5 items).
 */
const RECENT_SEARCHES_KEY = 'cm_recent_searches_v1';
const MAX_RECENT_SEARCHES = 5;

export function loadRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string): string[] {
  const clean = term.trim().slice(0, 60);
  if (!clean) return loadRecentSearches();
  const prev = loadRecentSearches().filter(
    (x) => x.toLowerCase() !== clean.toLowerCase(),
  );
  const next = [clean, ...prev].slice(0, MAX_RECENT_SEARCHES);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function clearRecentSearches(): void {
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    /* ignore */
  }
}
