import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { ClubRole } from '../types/club';
import { db } from './firebase';

export type AccessAction = 'view' | 'create' | 'edit' | 'delete';

export interface CrudPermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export interface AccessTabMeta {
  key: string;
  label: string;
  hint: string;
  group: 'ক্লাব পরিচালনা' | 'অর্থ ও হিসাব' | 'কার্যক্রম' | 'কমিউনিটি';
  collections: string[];
  deleteProtected?: boolean;
}

export const ACCESS_ACTIONS: Array<{ key: AccessAction; label: string; shortLabel: string }> = [
  { key: 'view', label: 'দেখা', shortLabel: 'দেখা' },
  { key: 'create', label: 'তৈরি', shortLabel: 'তৈরি' },
  { key: 'edit', label: 'সম্পাদনা', shortLabel: 'সম্পাদনা' },
  { key: 'delete', label: 'মুছুন', shortLabel: 'মুছুন' },
];

export const ACCESS_ROLES: ClubRole[] = [
  ClubRole.PRESIDENT,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.MEMBER,
];

export const EDITABLE_ACCESS_ROLES: ClubRole[] = ACCESS_ROLES.filter(
  (role) => role !== ClubRole.PRESIDENT,
);

export const ACCESS_TABS: AccessTabMeta[] = [
  {
    key: 'members',
    label: 'সদস্য তালিকা',
    hint: 'সদস্য যোগ, তথ্য পরিবর্তন ও তালিকা ব্যবস্থাপনা',
    group: 'ক্লাব পরিচালনা',
    collections: ['members'],
  },
  {
    key: 'notices',
    label: 'নোটিশ বোর্ড',
    hint: 'ক্লাব নোটিশ প্রকাশ, পিন ও সম্পাদনা',
    group: 'ক্লাব পরিচালনা',
    collections: ['notices'],
  },
  {
    key: 'meetings',
    label: 'সভা ও কার্যবিবরণী',
    hint: 'সভার সময়সূচি, এজেন্ডা ও মিনিটস',
    group: 'ক্লাব পরিচালনা',
    collections: ['meetings'],
  },
  {
    key: 'elections',
    label: 'নির্বাচন ও ভোট',
    hint: 'নির্বাচন, মতামত জরিপ ও ফলাফল প্রকাশ',
    group: 'ক্লাব পরিচালনা',
    collections: ['elections', 'polls'],
  },
  {
    key: 'finance',
    label: 'হিসাব ও তহবিল',
    hint: 'চাঁদা, আয়-ব্যয় ও তহবিল এন্ট্রি (নিরাপত্তার জন্য মুছা বন্ধ)',
    group: 'অর্থ ও হিসাব',
    collections: ['funds', 'entries'],
    deleteProtected: true,
  },
  {
    key: 'expenseRequests',
    label: 'খরচের আবেদন',
    hint: 'নতুন খরচের অনুরোধ ও অনুমোদন ট্র্যাকিং',
    group: 'অর্থ ও হিসাব',
    collections: ['expenseRequests'],
  },
  {
    key: 'events',
    label: 'অনুষ্ঠান',
    hint: 'ক্লাবের অনুষ্ঠান তৈরি, বাজেট ও স্বেচ্ছাসেবী',
    group: 'কার্যক্রম',
    collections: ['events'],
  },
  {
    key: 'sports',
    label: 'খেলাধুলা',
    hint: 'ম্যাচ সূচি, স্কোর ও ফলাফল আপডেট',
    group: 'কার্যক্রম',
    collections: ['sports'],
  },
  {
    key: 'tournaments',
    label: 'টুর্নামেন্ট',
    hint: 'দল, ফিক্সচার ও চ্যাম্পিয়ন তালিকা',
    group: 'কার্যক্রম',
    collections: ['tournaments'],
  },
  {
    key: 'inventory',
    label: 'জিনিসপত্র',
    hint: 'ক্লাব সম্পদ, সরঞ্জাম ইস্যু ও ফেরত',
    group: 'কার্যক্রম',
    collections: ['inventory'],
  },
  {
    key: 'social',
    label: 'সামাজিক কাজ',
    hint: 'রক্তের প্রয়োজন, সাহায্য কেস ও সামাজিক উদ্যোগ',
    group: 'কার্যক্রম',
    collections: ['social'],
  },
  {
    key: 'gallery',
    label: 'গ্যালারি ও ইতিহাস',
    hint: 'ক্লাবের ছবি ও ঐতিহাসিক স্মৃতি আপলোড',
    group: 'কমিউনিটি',
    collections: ['gallery'],
  },
  {
    key: 'feed',
    label: 'নিউজ ফিড',
    hint: 'ক্লাব পোস্ট ও আপডেট প্রকাশ (আর্থিক রিপোর্ট শুধু সভাপতি/কোষাধ্যক্ষ)',
    group: 'কমিউনিটি',
    collections: ['clubPosts'],
  },
  {
    key: 'chat',
    label: 'ক্লাব চ্যাট',
    hint: 'চ্যাট বার্তা পড়া ও পাঠানো নিয়ন্ত্রণ',
    group: 'কমিউনিটি',
    collections: ['chatMessages'],
  },
];

export type AccessCrudMatrix = Record<string, Record<string, CrudPermission>>;
export type MemberAccessOverrides = Record<string, Record<string, Partial<CrudPermission>>>;

export interface ClubAccessConfig {
  clubId: string;
  crud: AccessCrudMatrix;
  memberOverrides: MemberAccessOverrides;
  memberNames: Record<string, string>;
  updatedBy?: string;
  updatedAt?: unknown;
}

const ALL_ON: CrudPermission = { view: true, create: true, edit: true, delete: true };
const ALL_ON_NO_DEL: CrudPermission = { view: true, create: true, edit: true, delete: false };
const VIEW_ONLY: CrudPermission = { view: true, create: false, edit: false, delete: false };
const VIEW_CREATE_EDIT: CrudPermission = { view: true, create: true, edit: true, delete: false };

function emptyRoleMap(base: CrudPermission): Record<string, CrudPermission> {
  const out: Record<string, CrudPermission> = {};
  for (const tab of ACCESS_TABS) {
    out[tab.key] = {
      ...base,
      delete: tab.deleteProtected ? false : base.delete,
    };
  }
  return out;
}

export function buildDefaultAccessCrud(): AccessCrudMatrix {
  const president = emptyRoleMap(ALL_ON);

  const general_secretary = emptyRoleMap(VIEW_ONLY);
  for (const key of [
    'members',
    'notices',
    'meetings',
    'events',
    'elections',
    'sports',
    'tournaments',
    'inventory',
    'social',
    'gallery',
    'feed',
    'chat',
  ]) {
    general_secretary[key] = { ...VIEW_CREATE_EDIT };
  }
  general_secretary.expenseRequests = { view: true, create: true, edit: false, delete: false };
  general_secretary.finance = { ...VIEW_ONLY };

  const cashier = emptyRoleMap(VIEW_ONLY);
  cashier.finance = { ...ALL_ON_NO_DEL };
  cashier.expenseRequests = { view: true, create: true, edit: false, delete: false };
  cashier.feed = { ...VIEW_CREATE_EDIT };
  cashier.chat = { ...VIEW_CREATE_EDIT };

  const sports_secretary = emptyRoleMap(VIEW_ONLY);
  sports_secretary.sports = { ...VIEW_CREATE_EDIT };
  sports_secretary.tournaments = { ...VIEW_CREATE_EDIT };
  sports_secretary.inventory = { ...VIEW_CREATE_EDIT };
  sports_secretary.notices = { view: true, create: true, edit: true, delete: false };
  sports_secretary.expenseRequests = { view: true, create: true, edit: false, delete: false };
  sports_secretary.feed = { ...VIEW_CREATE_EDIT };
  sports_secretary.chat = { ...VIEW_CREATE_EDIT };

  const social_welfare_secretary = emptyRoleMap(VIEW_ONLY);
  social_welfare_secretary.social = { ...VIEW_CREATE_EDIT };
  social_welfare_secretary.notices = { view: true, create: true, edit: true, delete: false };
  social_welfare_secretary.expenseRequests = { view: true, create: true, edit: false, delete: false };
  social_welfare_secretary.feed = { ...VIEW_CREATE_EDIT };
  social_welfare_secretary.chat = { ...VIEW_CREATE_EDIT };

  // Member default is strictly VIEW ONLY across tabs.
  const member = emptyRoleMap(VIEW_ONLY);

  return {
    [ClubRole.PRESIDENT]: president,
    [ClubRole.GENERAL_SECRETARY]: general_secretary,
    [ClubRole.CASHIER]: cashier,
    [ClubRole.SPORTS_SECRETARY]: sports_secretary,
    [ClubRole.SOCIAL_WELFARE_SECRETARY]: social_welfare_secretary,
    [ClubRole.MEMBER]: member,
  };
}

export function normalizeAccessRoleKey(role?: string | null): ClubRole {
  if (!role) return ClubRole.MEMBER;
  if (role === ClubRole.PRESIDENT) return ClubRole.PRESIDENT;
  if (role === ClubRole.GENERAL_SECRETARY) return ClubRole.GENERAL_SECRETARY;
  if (role === ClubRole.CASHIER) return ClubRole.CASHIER;
  if (role === ClubRole.SPORTS_SECRETARY) return ClubRole.SPORTS_SECRETARY;
  if (role === ClubRole.SOCIAL_WELFARE_SECRETARY) return ClubRole.SOCIAL_WELFARE_SECRETARY;
  return ClubRole.MEMBER;
}

export function mergeAccessConfig(
  clubId: string,
  raw?: Partial<ClubAccessConfig> | null,
): ClubAccessConfig {
  const defaults = buildDefaultAccessCrud();
  const crud: AccessCrudMatrix = {};

  for (const role of ACCESS_ROLES) {
    crud[role] = {};
    for (const tab of ACCESS_TABS) {
      const def = defaults[role]?.[tab.key] ?? { ...VIEW_ONLY };
      if (role === ClubRole.PRESIDENT) {
        crud[role][tab.key] = {
          view: true,
          create: true,
          edit: true,
          delete: !tab.deleteProtected,
        };
        continue;
      }
      const saved = raw?.crud?.[role]?.[tab.key];
      crud[role][tab.key] = {
        view: typeof saved?.view === 'boolean' ? saved.view : def.view,
        create: typeof saved?.create === 'boolean' ? saved.create : def.create,
        edit: typeof saved?.edit === 'boolean' ? saved.edit : def.edit,
        delete: tab.deleteProtected
          ? false
          : typeof saved?.delete === 'boolean'
            ? saved.delete
            : def.delete,
      };
    }
  }

  const memberOverrides: MemberAccessOverrides = {};
  if (raw?.memberOverrides && typeof raw.memberOverrides === 'object') {
    for (const [uid, tabMap] of Object.entries(raw.memberOverrides)) {
      if (!uid || !tabMap || typeof tabMap !== 'object') continue;
      const cleanTabMap: Record<string, Partial<CrudPermission>> = {};
      for (const tab of ACCESS_TABS) {
        const entry = tabMap[tab.key];
        if (!entry || typeof entry !== 'object') continue;
        const clean: Partial<CrudPermission> = {};
        if (typeof entry.view === 'boolean') clean.view = entry.view;
        if (typeof entry.create === 'boolean') clean.create = entry.create;
        if (typeof entry.edit === 'boolean') clean.edit = entry.edit;
        if (!tab.deleteProtected && typeof entry.delete === 'boolean') {
          clean.delete = entry.delete;
        }
        if (Object.keys(clean).length > 0) {
          cleanTabMap[tab.key] = clean;
        }
      }
      if (Object.keys(cleanTabMap).length > 0) {
        memberOverrides[uid] = cleanTabMap;
      }
    }
  }

  const memberNames: Record<string, string> = {};
  if (raw?.memberNames && typeof raw.memberNames === 'object') {
    for (const [uid, name] of Object.entries(raw.memberNames)) {
      if (uid && typeof name === 'string' && name.trim()) {
        memberNames[uid] = name.trim().slice(0, 120);
      }
    }
  }

  return {
    clubId,
    crud,
    memberOverrides,
    memberNames,
    updatedBy: raw?.updatedBy,
    updatedAt: raw?.updatedAt,
  };
}

export function resolveAccessPermission(
  config: ClubAccessConfig | null | undefined,
  role: string | null | undefined,
  uid: string | null | undefined,
  tabKey: string,
  action: AccessAction,
): boolean {
  const tabMeta = ACCESS_TABS.find((t) => t.key === tabKey);
  if (action === 'delete' && tabMeta?.deleteProtected) return false;
  if (role === ClubRole.PRESIDENT) return true;

  // Individual member override always takes precedence over role grant.
  if (uid && config?.memberOverrides?.[uid]?.[tabKey]) {
    const override = config.memberOverrides[uid][tabKey][action];
    if (typeof override === 'boolean') return override;
  }

  const roleKey = normalizeAccessRoleKey(role);
  const roleGrant = config?.crud?.[roleKey]?.[tabKey]?.[action];
  if (typeof roleGrant === 'boolean') return roleGrant;

  const fallback = buildDefaultAccessCrud();
  return fallback[roleKey]?.[tabKey]?.[action] ?? action === 'view';
}

export function getEffectiveTabCrud(
  config: ClubAccessConfig | null | undefined,
  role: string | null | undefined,
  uid: string | null | undefined,
  tabKey: string,
): CrudPermission {
  return {
    view: resolveAccessPermission(config, role, uid, tabKey, 'view'),
    create: resolveAccessPermission(config, role, uid, tabKey, 'create'),
    edit: resolveAccessPermission(config, role, uid, tabKey, 'edit'),
    delete: resolveAccessPermission(config, role, uid, tabKey, 'delete'),
  };
}

export function countMemberOverrides(
  overrides: MemberAccessOverrides,
  uid: string,
): number {
  const tabMap = overrides[uid];
  if (!tabMap) return 0;
  let total = 0;
  for (const entry of Object.values(tabMap)) {
    total += Object.keys(entry).length;
  }
  return total;
}

export async function saveClubAccessConfig(
  clubId: string,
  updatedByUid: string,
  crud: AccessCrudMatrix,
  memberOverrides: MemberAccessOverrides,
  memberNames: Record<string, string>,
): Promise<void> {
  const normalized = mergeAccessConfig(clubId, {
    clubId,
    crud,
    memberOverrides,
    memberNames,
  });

  await setDoc(
    doc(db, 'clubPermissionMatrix', clubId),
    {
      clubId,
      crud: normalized.crud,
      memberOverrides: normalized.memberOverrides,
      memberNames: normalized.memberNames,
      updatedBy: updatedByUid,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export function useClubAccess(
  clubId: string | null | undefined,
  role: string | null | undefined,
  uid: string | null | undefined,
) {
  const [rawConfig, setRawConfig] = useState<ClubAccessConfig | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(clubId));

  useEffect(() => {
    if (!clubId) {
      setRawConfig(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'clubPermissionMatrix', clubId),
      (snap) => {
        if (snap.exists()) {
          setRawConfig(mergeAccessConfig(clubId, snap.data() as Partial<ClubAccessConfig>));
        } else {
          setRawConfig(mergeAccessConfig(clubId, null));
        }
        setLoading(false);
      },
      () => {
        setRawConfig(mergeAccessConfig(clubId, null));
        setLoading(false);
      },
    );
    return unsub;
  }, [clubId]);

  const config = useMemo(
    () => (clubId ? rawConfig ?? mergeAccessConfig(clubId, null) : null),
    [clubId, rawConfig],
  );

  const can = useMemo(
    () => (tabKey: string, action: AccessAction) =>
      resolveAccessPermission(config, role, uid, tabKey, action),
    [config, role, uid],
  );

  const hasExplicitGrant = useMemo(
    () => (tabKey: string, action: AccessAction) => {
      if (role === ClubRole.PRESIDENT) return true;
      if (uid && typeof config?.memberOverrides?.[uid]?.[tabKey]?.[action] === 'boolean') {
        return config.memberOverrides[uid][tabKey][action] === true;
      }
      const roleKey = normalizeAccessRoleKey(role);
      return config?.crud?.[roleKey]?.[tabKey]?.[action] === true;
    },
    [config, role, uid],
  );

  return { config, loading, can, hasExplicitGrant };
}
