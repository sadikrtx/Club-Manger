import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { ClubRole } from '../types/club';
import { db } from './firebase';
import { ROLE_META } from './roles';
import { useDemoRichData } from '../demo/demoRichDataContext';

export type AccessAction = 'view' | 'create' | 'edit' | 'approve';

export interface CrudPermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
  delete?: boolean;
}

export interface AccessTabMeta {
  key: string;
  label: string;
  collections: string[];
}

export const ACCESS_ACTIONS: Array<{ key: AccessAction; label: string; shortLabel: string }> = [
  { key: 'view', label: 'দেখা', shortLabel: 'দেখা' },
  { key: 'create', label: 'তৈরি', shortLabel: 'তৈরি' },
  { key: 'edit', label: 'সম্পাদনা', shortLabel: 'সম্পাদনা' },
  { key: 'approve', label: 'অনুমোদন', shortLabel: 'অনুমোদন' },
];

export const ACCESS_ROLES: ClubRole[] = [
  ClubRole.PRESIDENT,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.MEMBER,
];

export const ACCESS_TABS: AccessTabMeta[] = [
  { key: 'members', label: 'সদস্য', collections: ['members'] },
  { key: 'memberApproval', label: 'সদস্য অনুমোদন', collections: ['clubMemberships', 'applications'] },
  { key: 'finance', label: 'হিসাব ও চাঁদা', collections: ['entries'] },
  { key: 'funds', label: 'তহবিল', collections: ['funds'] },
  { key: 'notices', label: 'নোটিশ', collections: ['notices', 'meetings'] },
  { key: 'events', label: 'অনুষ্ঠান', collections: ['events'] },
  { key: 'sports', label: 'খেলাধুলা', collections: ['sports', 'tournaments'] },
  { key: 'social', label: 'সামাজিক কাজ', collections: ['social'] },
  { key: 'inventory', label: 'ইনভেন্টরি / জিনিসপত্র', collections: ['inventory'] },
  { key: 'chat', label: 'চ্যাট', collections: ['chatMessages'] },
  { key: 'feed', label: 'নিউজ ফিড', collections: ['clubPosts'] },
  { key: 'gallery', label: 'গ্যালারি', collections: ['gallery'] },
  { key: 'documents', label: 'নথি', collections: ['clubDocuments'] },
  { key: 'elections', label: 'নির্বাচন', collections: ['elections', 'polls'] },
  { key: 'settings', label: 'সেটিংস', collections: ['clubs'] },
];

export type AccessCrudMatrix = Record<string, Record<string, CrudPermission>>;
export type RoleAccessOverrides = Record<string, Record<string, Partial<CrudPermission>>>;
export type MemberAccessOverrides = Record<string, Record<string, Partial<CrudPermission>>>;

export interface ClubAccessConfig {
  clubId: string;
  crud: AccessCrudMatrix;
  roleOverrides: RoleAccessOverrides;
  memberOverrides: MemberAccessOverrides;
  memberNames: Record<string, string>;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface AccessGrantLogEntry {
  id: string;
  clubId: string;
  actorUid: string;
  actorName: string;
  targetUid: string;
  targetName: string;
  moduleKey: string;
  moduleLabel: string;
  action: AccessAction;
  actionLabel: string;
  change: 'grant' | 'revoke';
  createdAt?: { toMillis?: () => number } | null;
}

const ALL_ON: CrudPermission = { view: true, create: true, edit: true, approve: true };
const VIEW_ONLY: CrudPermission = { view: true, create: false, edit: false, approve: false };
const VIEW_CREATE_EDIT: CrudPermission = { view: true, create: true, edit: true, approve: false };
const VIEW_CREATE: CrudPermission = { view: true, create: true, edit: false, approve: false };
const NONE: CrudPermission = { view: false, create: false, edit: false, approve: false };

function roleBaseMap(base: CrudPermission): Record<string, CrudPermission> {
  const out: Record<string, CrudPermission> = {};
  for (const tab of ACCESS_TABS) {
    out[tab.key] = { ...base };
  }
  return out;
}

/**
 * Locked basic permissions for each of the 6 core portals.
 * These can NEVER be removed — extra access only adds on top.
 */
export function buildDefaultAccessCrud(): AccessCrudMatrix {
  const president = roleBaseMap(ALL_ON);

  const general_secretary = roleBaseMap(VIEW_ONLY);
  general_secretary.members = { ...VIEW_CREATE_EDIT };
  general_secretary.memberApproval = { ...ALL_ON };
  general_secretary.notices = { ...VIEW_CREATE_EDIT };
  general_secretary.events = { ...VIEW_CREATE_EDIT };
  general_secretary.sports = { ...VIEW_CREATE_EDIT };
  general_secretary.social = { ...VIEW_CREATE_EDIT };
  general_secretary.inventory = { ...VIEW_CREATE_EDIT };
  general_secretary.chat = { ...VIEW_CREATE };
  general_secretary.feed = { ...VIEW_CREATE_EDIT };
  general_secretary.gallery = { ...VIEW_CREATE_EDIT };
  general_secretary.documents = { ...VIEW_CREATE_EDIT };
  general_secretary.elections = { ...VIEW_CREATE_EDIT };
  general_secretary.settings = { ...VIEW_ONLY };

  const cashier = roleBaseMap(VIEW_ONLY);
  cashier.memberApproval = { ...NONE };
  cashier.finance = { ...VIEW_CREATE_EDIT };
  cashier.funds = { ...VIEW_CREATE_EDIT };
  cashier.chat = { ...VIEW_CREATE };
  cashier.feed = { ...VIEW_CREATE_EDIT };
  cashier.settings = { ...NONE };

  const sports_secretary = roleBaseMap(VIEW_ONLY);
  sports_secretary.memberApproval = { ...NONE };
  sports_secretary.sports = { ...VIEW_CREATE_EDIT };
  sports_secretary.inventory = { ...VIEW_CREATE_EDIT };
  sports_secretary.notices = { ...VIEW_CREATE_EDIT };
  sports_secretary.chat = { ...VIEW_CREATE };
  sports_secretary.feed = { ...VIEW_CREATE_EDIT };
  sports_secretary.settings = { ...NONE };

  const social_welfare_secretary = roleBaseMap(VIEW_ONLY);
  social_welfare_secretary.memberApproval = { ...NONE };
  social_welfare_secretary.social = { ...VIEW_CREATE_EDIT };
  social_welfare_secretary.notices = { ...VIEW_CREATE_EDIT };
  social_welfare_secretary.chat = { ...VIEW_CREATE };
  social_welfare_secretary.feed = { ...VIEW_CREATE_EDIT };
  social_welfare_secretary.settings = { ...NONE };

  const member = roleBaseMap(VIEW_ONLY);
  member.memberApproval = { ...NONE };
  member.chat = { ...VIEW_CREATE };
  member.settings = { ...NONE };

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
  if (role === ClubRole.PRESIDENT) return ClubRole.PRESIDENT;
  if (role === ClubRole.GENERAL_SECRETARY) return ClubRole.GENERAL_SECRETARY;
  if (role === ClubRole.CASHIER) return ClubRole.CASHIER;
  if (role === ClubRole.SPORTS_SECRETARY) return ClubRole.SPORTS_SECRETARY;
  if (role === ClubRole.SOCIAL_WELFARE_SECRETARY) return ClubRole.SOCIAL_WELFARE_SECRETARY;
  return ClubRole.MEMBER;
}

export function isBasicRolePermissionLocked(
  role: string | null | undefined,
  moduleKey: string,
  action: AccessAction,
): boolean {
  if (role === ClubRole.PRESIDENT) return true;
  const defaults = buildDefaultAccessCrud();
  const roleKey = normalizeAccessRoleKey(role);
  return Boolean(defaults[roleKey]?.[moduleKey]?.[action]);
}

export function mergeAccessConfig(
  clubId: string,
  raw?: Partial<ClubAccessConfig> | null,
): ClubAccessConfig {
  const crud = buildDefaultAccessCrud();

  const sanitizeTabOverrides = (
    tabMap: unknown,
  ): Record<string, Partial<CrudPermission>> => {
    const cleanTabMap: Record<string, Partial<CrudPermission>> = {};
    if (!tabMap || typeof tabMap !== 'object') return cleanTabMap;
    const rawMap = tabMap as Record<string, Partial<CrudPermission> | undefined>;
    for (const tab of ACCESS_TABS) {
      const entry = rawMap[tab.key];
      if (!entry || typeof entry !== 'object') continue;
      const clean: Partial<CrudPermission> = {};
      if (entry.view === true) clean.view = true;
      if (entry.create === true) clean.create = true;
      if (entry.edit === true) clean.edit = true;
      if (entry.approve === true) clean.approve = true;
      if (Object.keys(clean).length > 0) {
        cleanTabMap[tab.key] = clean;
      }
    }
    return cleanTabMap;
  };

  // Extra access granted per portal/role (President stays full access; basic role stays locked).
  const roleOverrides: RoleAccessOverrides = {};
  if (raw?.roleOverrides && typeof raw.roleOverrides === 'object') {
    for (const roleKey of ACCESS_ROLES) {
      if (roleKey === ClubRole.PRESIDENT) continue;
      const cleanTabMap = sanitizeTabOverrides(raw.roleOverrides[roleKey]);
      if (Object.keys(cleanTabMap).length > 0) {
        roleOverrides[roleKey] = cleanTabMap;
      }
    }
  }

  // Only keep explicit extra grants (`true`) — basic role rights stay locked forever.
  const memberOverrides: MemberAccessOverrides = {};
  if (raw?.memberOverrides && typeof raw.memberOverrides === 'object') {
    for (const [uid, tabMap] of Object.entries(raw.memberOverrides)) {
      if (!uid) continue;
      const cleanTabMap = sanitizeTabOverrides(tabMap);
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
    roleOverrides,
    memberOverrides,
    memberNames,
    updatedBy: raw?.updatedBy,
    updatedAt: raw?.updatedAt,
  };
}

export function hasExtraGrantForRole(
  config: ClubAccessConfig | null | undefined,
  role: string | null | undefined,
  moduleKey: string,
  action: AccessAction,
): boolean {
  const roleKey = normalizeAccessRoleKey(role);
  if (roleKey === ClubRole.PRESIDENT) return false;
  return config?.roleOverrides?.[roleKey]?.[moduleKey]?.[action] === true;
}

export function hasExtraGrantForMember(
  config: ClubAccessConfig | null | undefined,
  uid: string | null | undefined,
  moduleKey: string,
  action: AccessAction,
): boolean {
  if (!uid || !config?.memberOverrides?.[uid]?.[moduleKey]) return false;
  return config.memberOverrides[uid][moduleKey][action] === true;
}

/**
 * Effective permission = Locked Basic Role OR President-granted Role Extra Access OR Person Extra Access.
 * Basic roles are never removed.
 */
export function resolveAccessPermission(
  config: ClubAccessConfig | null | undefined,
  role: string | null | undefined,
  uid: string | null | undefined,
  moduleKey: string,
  action: AccessAction,
): boolean {
  if (role === ClubRole.PRESIDENT) return true;
  if (isBasicRolePermissionLocked(role, moduleKey, action)) return true;
  return (
    hasExtraGrantForRole(config, role, moduleKey, action) ||
    hasExtraGrantForMember(config, uid, moduleKey, action)
  );
}

export function getEffectiveTabCrud(
  config: ClubAccessConfig | null | undefined,
  role: string | null | undefined,
  uid: string | null | undefined,
  moduleKey: string,
): { view: boolean; create: boolean; edit: boolean; approve: boolean; delete: boolean } {
  const view = resolveAccessPermission(config, role, uid, moduleKey, 'view');
  const create = resolveAccessPermission(config, role, uid, moduleKey, 'create');
  const edit = resolveAccessPermission(config, role, uid, moduleKey, 'edit');
  const approve = resolveAccessPermission(config, role, uid, moduleKey, 'approve');
  return {
    view,
    create,
    edit,
    approve,
    delete: role === ClubRole.PRESIDENT,
  };
}

export function countRoleExtraGrants(
  overrides: RoleAccessOverrides,
  role: ClubRole,
): number {
  const tabMap = overrides[role];
  if (!tabMap) return 0;
  let total = 0;
  for (const entry of Object.values(tabMap)) {
    if (!entry) continue;
    if (entry.view === true) total += 1;
    if (entry.create === true) total += 1;
    if (entry.edit === true) total += 1;
    if (entry.approve === true) total += 1;
  }
  return total;
}

export function countMemberExtraGrants(
  overrides: MemberAccessOverrides,
  uid: string,
): number {
  const tabMap = overrides[uid];
  if (!tabMap) return 0;
  let total = 0;
  for (const entry of Object.values(tabMap)) {
    if (!entry) continue;
    if (entry.view === true) total += 1;
    if (entry.create === true) total += 1;
    if (entry.edit === true) total += 1;
    if (entry.approve === true) total += 1;
  }
  return total;
}

export async function setRoleExtraAccessGrant(params: {
  clubId: string;
  actorUid: string;
  actorName: string;
  targetRole: ClubRole;
  moduleKey: string;
  action: AccessAction;
  grant: boolean;
  currentConfig: ClubAccessConfig | null;
}): Promise<void> {
  const roleKey = normalizeAccessRoleKey(params.targetRole);
  if (roleKey === ClubRole.PRESIDENT) {
    throw new Error('সভাপতির অনুমতি পরিবর্তন করা যাবে না।');
  }
  if (isBasicRolePermissionLocked(roleKey, params.moduleKey, params.action)) {
    throw new Error('মৌলিক পদবির অনুমতি লক করা আছে।');
  }

  const moduleMeta = ACCESS_TABS.find((t) => t.key === params.moduleKey);
  const actionMeta = ACCESS_ACTIONS.find((a) => a.key === params.action);
  if (!moduleMeta || !actionMeta) {
    throw new Error('অবৈধ মডিউল বা অনুমতি।');
  }

  const nextOverrides: RoleAccessOverrides = {
    ...(params.currentConfig?.roleOverrides ?? {}),
  };
  const nextTabMap: Record<string, Partial<CrudPermission>> = {
    ...(nextOverrides[roleKey] ?? {}),
  };
  const nextEntry: Partial<CrudPermission> = {
    ...(nextTabMap[params.moduleKey] ?? {}),
  };

  if (params.grant) {
    nextEntry[params.action] = true;
    if (params.action !== 'view' && !isBasicRolePermissionLocked(roleKey, params.moduleKey, 'view')) {
      nextEntry.view = true;
    }
  } else {
    delete nextEntry[params.action];
  }

  if (Object.keys(nextEntry).length === 0) {
    delete nextTabMap[params.moduleKey];
  } else {
    nextTabMap[params.moduleKey] = nextEntry;
  }

  if (Object.keys(nextTabMap).length === 0) {
    delete nextOverrides[roleKey];
  } else {
    nextOverrides[roleKey] = nextTabMap;
  }

  await setDoc(
    doc(db, 'clubPermissionMatrix', params.clubId),
    {
      clubId: params.clubId,
      roleOverrides: nextOverrides,
      updatedBy: params.actorUid,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  const roleLabel = ROLE_META[roleKey]?.label || roleKey;
  const logRef = doc(collection(db, 'accessGrantLogs'));
  await setDoc(logRef, {
    id: logRef.id,
    clubId: params.clubId,
    actorUid: params.actorUid,
    actorName: params.actorName.slice(0, 100),
    targetUid: `role_${roleKey}`,
    targetName: roleLabel.slice(0, 100),
    moduleKey: params.moduleKey,
    moduleLabel: moduleMeta.label,
    action: params.action,
    actionLabel: actionMeta.label,
    change: params.grant ? 'grant' : 'revoke',
    createdAt: serverTimestamp(),
  });
}

export async function setMemberExtraAccessGrant(params: {
  clubId: string;
  actorUid: string;
  actorName: string;
  targetUid: string;
  targetName: string;
  moduleKey: string;
  action: AccessAction;
  grant: boolean;
  currentConfig: ClubAccessConfig | null;
}): Promise<void> {
  if (!params.targetUid || params.targetUid === params.actorUid) {
    throw new Error('নিজেকে অতিরিক্ত অনুমতি দেওয়া যাবে না।');
  }

  const moduleMeta = ACCESS_TABS.find((t) => t.key === params.moduleKey);
  const actionMeta = ACCESS_ACTIONS.find((a) => a.key === params.action);
  if (!moduleMeta || !actionMeta) {
    throw new Error('অবৈধ মডিউল বা অনুমতি।');
  }

  const nextOverrides: MemberAccessOverrides = {
    ...(params.currentConfig?.memberOverrides ?? {}),
  };
  const nextTabMap: Record<string, Partial<CrudPermission>> = {
    ...(nextOverrides[params.targetUid] ?? {}),
  };
  const nextEntry: Partial<CrudPermission> = {
    ...(nextTabMap[params.moduleKey] ?? {}),
  };

  if (params.grant) {
    nextEntry[params.action] = true;
    // Granting Create/Edit/Approve also ensures View access for the module.
    if (params.action !== 'view') {
      nextEntry.view = true;
    }
  } else {
    delete nextEntry[params.action];
  }

  if (Object.keys(nextEntry).length === 0) {
    delete nextTabMap[params.moduleKey];
  } else {
    nextTabMap[params.moduleKey] = nextEntry;
  }

  if (Object.keys(nextTabMap).length === 0) {
    delete nextOverrides[params.targetUid];
  } else {
    nextOverrides[params.targetUid] = nextTabMap;
  }

  const nextNames: Record<string, string> = {
    ...(params.currentConfig?.memberNames ?? {}),
    [params.targetUid]: params.targetName.slice(0, 120),
  };

  await setDoc(
    doc(db, 'clubPermissionMatrix', params.clubId),
    {
      clubId: params.clubId,
      memberOverrides: nextOverrides,
      memberNames: nextNames,
      updatedBy: params.actorUid,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  // Immutable audit log recording who granted/revoked what and when.
  const logRef = doc(collection(db, 'accessGrantLogs'));
  await setDoc(logRef, {
    id: logRef.id,
    clubId: params.clubId,
    actorUid: params.actorUid,
    actorName: params.actorName.slice(0, 100),
    targetUid: params.targetUid,
    targetName: params.targetName.slice(0, 100),
    moduleKey: params.moduleKey,
    moduleLabel: moduleMeta.label,
    action: params.action,
    actionLabel: actionMeta.label,
    change: params.grant ? 'grant' : 'revoke',
    createdAt: serverTimestamp(),
  });
}

export function useClubAccess(
  clubId: string | null | undefined,
  role: string | null | undefined,
  uid: string | null | undefined,
) {
  const demoRichData = useDemoRichData();
  const [rawConfig, setRawConfig] = useState<ClubAccessConfig | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(clubId));

  useEffect(() => {
    if (!clubId) {
      setRawConfig(null);
      setLoading(false);
      return;
    }
    if (clubId === 'demo-club' && demoRichData) {
      setRawConfig(demoRichData.accessConfig);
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
  }, [clubId, demoRichData]);

  const config = useMemo(
    () => (clubId ? rawConfig ?? mergeAccessConfig(clubId, null) : null),
    [clubId, rawConfig],
  );

  const can = useMemo(
    () => (moduleKey: string, action: AccessAction) =>
      resolveAccessPermission(config, role, uid, moduleKey, action),
    [config, role, uid],
  );

  const hasExplicitGrant = useMemo(
    () => (moduleKey: string, action: AccessAction) =>
      hasExtraGrantForRole(config, role, moduleKey, action) ||
      hasExtraGrantForMember(config, uid, moduleKey, action),
    [config, role, uid],
  );

  return { config, loading, can, hasExplicitGrant };
}

export function useClubAccessGrantLogs(clubId: string | null | undefined, enabled: boolean) {
  const demoRichData = useDemoRichData();
  const [logs, setLogs] = useState<AccessGrantLogEntry[]>([]);

  useEffect(() => {
    if (!clubId || !enabled) {
      setLogs([]);
      return;
    }
    if (clubId === 'demo-club' && demoRichData) {
      setLogs(demoRichData.accessGrantLogs);
      return;
    }
    const q = query(
      collection(db, 'accessGrantLogs'),
      where('clubId', '==', clubId),
      limit(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AccessGrantLogEntry, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setLogs(list);
      },
      () => setLogs([]),
    );
    return unsub;
  }, [clubId, enabled, demoRichData]);

  return logs;
}
