import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  History,
  Lock,
  Search,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { ClubRole } from '../types/club';
import { ROLE_META } from '../lib/roles';
import { toBanglaDigits } from '../lib/format';
import {
  ACCESS_ACTIONS,
  ACCESS_ROLES,
  ACCESS_TABS,
  countMemberExtraGrants,
  countRoleExtraGrants,
  hasExtraGrantForMember,
  hasExtraGrantForRole,
  isBasicRolePermissionLocked,
  normalizeAccessRoleKey,
  setMemberExtraAccessGrant,
  setRoleExtraAccessGrant,
  useClubAccess,
  useClubAccessGrantLogs,
  type AccessAction,
} from '../lib/accessControl';

export interface AccessControlMemberOption {
  id?: string;
  uid?: string;
  name: string;
  role: string;
  memberNumber?: string;
  mobile?: string;
}

interface AccessControlPanelProps {
  clubId: string;
  clubName?: string;
  currentUid: string;
  currentUserName?: string;
  currentRole: ClubRole;
  isPresident: boolean;
  members: AccessControlMemberOption[];
  onNotice?: (type: 'success' | 'error', text: string) => void;
}

type PendingRevoke =
  | {
      kind: 'member';
      targetUid: string;
      targetName: string;
      moduleKey: string;
      moduleLabel: string;
      action: AccessAction;
      actionLabel: string;
    }
  | {
      kind: 'role';
      targetRole: ClubRole;
      targetName: string;
      moduleKey: string;
      moduleLabel: string;
      action: AccessAction;
      actionLabel: string;
    };

type PanelTab = 'portals' | 'members' | 'logs';

function initials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase()
    : (parts[0]?.slice(0, 2) || 'U').toUpperCase();
}

function formatLogTime(ts?: { toMillis?: () => number } | null): string {
  const ms = ts?.toMillis?.();
  if (!ms) return 'এইমাত্র';
  try {
    return new Date(ms).toLocaleString('bn-BD', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AccessControlPanel({
  clubId,
  currentUid,
  currentUserName,
  currentRole,
  isPresident,
  members,
  onNotice,
}: AccessControlPanelProps) {
  const { config, loading } = useClubAccess(clubId, currentRole, currentUid);
  const logs = useClubAccessGrantLogs(clubId, isPresident);

  const [panelTab, setPanelTab] = useState<PanelTab>('portals');
  const [selectedPortalRole, setSelectedPortalRole] = useState<ClubRole>(
    isPresident ? ClubRole.MEMBER : normalizeAccessRoleKey(currentRole),
  );
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<PendingRevoke | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    onNotice?.(type, text);
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  };

  const normalizedMembers = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<AccessControlMemberOption & { rowKey: string; roleKey: ClubRole }> = [];
    for (const m of members) {
      const rowKey = m.uid || m.id || `${m.name}_${m.memberNumber || ''}`;
      if (!rowKey || seen.has(rowKey)) continue;
      seen.add(rowKey);
      list.push({
        ...m,
        rowKey,
        roleKey: normalizeAccessRoleKey(m.role),
      });
    }
    return list.sort((a, b) => {
      if (a.roleKey === ClubRole.PRESIDENT && b.roleKey !== ClubRole.PRESIDENT) return -1;
      if (b.roleKey === ClubRole.PRESIDENT && a.roleKey !== ClubRole.PRESIDENT) return 1;
      return a.name.localeCompare(b.name, 'bn');
    });
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedMembers.filter((m) => {
      if (roleFilter !== 'all' && m.roleKey !== roleFilter) return false;
      if (!q) return true;
      const roleLabel = ROLE_META[m.roleKey]?.label?.toLowerCase() || '';
      return (
        m.name.toLowerCase().includes(q) ||
        (m.mobile || '').toLowerCase().includes(q) ||
        (m.memberNumber || '').toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [normalizedMembers, search, roleFilter]);

  const applyMemberToggle = async (
    targetUid: string,
    targetName: string,
    moduleKey: string,
    action: AccessAction,
    grant: boolean,
  ) => {
    const key = `m_${targetUid}_${moduleKey}_${action}`;
    setBusyKey(key);
    try {
      await setMemberExtraAccessGrant({
        clubId,
        actorUid: currentUid,
        actorName: currentUserName || 'সভাপতি',
        targetUid,
        targetName,
        moduleKey,
        action,
        grant,
        currentConfig: config,
      });
      showToast(
        'success',
        grant ? 'অতিরিক্ত অনুমতি দেওয়া হয়েছে' : 'অতিরিক্ত অনুমতি বাতিল করা হয়েছে',
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error && err.message ? err.message : 'সংরক্ষণ ব্যর্থ হয়েছে',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const applyRoleToggle = async (
    targetRole: ClubRole,
    moduleKey: string,
    action: AccessAction,
    grant: boolean,
  ) => {
    const key = `r_${targetRole}_${moduleKey}_${action}`;
    setBusyKey(key);
    try {
      await setRoleExtraAccessGrant({
        clubId,
        actorUid: currentUid,
        actorName: currentUserName || 'সভাপতি',
        targetRole,
        moduleKey,
        action,
        grant,
        currentConfig: config,
      });
      showToast(
        'success',
        grant ? 'পদবিতে অতিরিক্ত অনুমতি দেওয়া হয়েছে' : 'অতিরিক্ত অনুমতি বাতিল করা হয়েছে',
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error && err.message ? err.message : 'সংরক্ষণ ব্যর্থ হয়েছে',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const renderPortalRoleMatrix = (roleKey: ClubRole, allowEdit: boolean) => {
    const isPresRole = roleKey === ClubRole.PRESIDENT;
    const roleLabel = ROLE_META[roleKey]?.label || '';
    const extraCount = isPresRole ? 0 : countRoleExtraGrants(config?.roleOverrides ?? {}, roleKey);

    return (
      <section className="glass-surface overflow-hidden rounded-[24px] p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-800">
              <Lock className="h-3.5 w-3.5" />
              <span>{roleLabel}</span>
            </span>
            {isPresRole && (
              <span className="rounded-xl bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
                পূর্ণ অধিকার
              </span>
            )}
            {extraCount > 0 && (
              <span className="rounded-xl bg-[#059669] px-2.5 py-1 text-[11px] font-bold text-white">
                +{toBanglaDigits(extraCount)} অতিরিক্ত
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-200 text-slate-700">
                <Lock className="h-3 w-3" />
              </span>
              <span>মৌলিক (লক)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#065F46]">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#059669] text-white">
                <Check className="h-3 w-3" />
              </span>
              <span>অতিরিক্ত</span>
            </span>
          </div>
        </div>

        {/* Desktop Matrix Table */}
        <div className="hidden overflow-x-auto rounded-2xl border border-[#065F46]/10 bg-white md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#065F46]/10 bg-[#F7FAF9] text-[#47635A]">
                <th className="px-4 py-3 font-bold">ট্যাব / মডিউল</th>
                {ACCESS_ACTIONS.map((act) => (
                  <th key={act.key} className="px-3 py-3 text-center font-bold">
                    {act.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ACCESS_TABS.map((mod) => (
                <tr key={mod.key} className="border-b border-[#065F46]/8 last:border-b-0">
                  <td className="px-4 py-2.5 font-bold text-[#10231C]">{mod.label}</td>
                  {ACCESS_ACTIONS.map((act) => {
                    const locked = isBasicRolePermissionLocked(roleKey, mod.key, act.key);
                    const extraOn =
                      !locked && hasExtraGrantForRole(config, roleKey, mod.key, act.key);
                    const key = `r_${roleKey}_${mod.key}_${act.key}`;
                    const busy = busyKey === key;

                    if (locked) {
                      return (
                        <td key={act.key} className="px-3 py-2 text-center">
                          <span className="inline-flex h-9 w-20 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-200 text-[11px] font-bold text-slate-700">
                            <Lock className="h-3 w-3" />
                            <span>লক</span>
                          </span>
                        </td>
                      );
                    }

                    if (!allowEdit || isPresRole) {
                      return (
                        <td key={act.key} className="px-3 py-2 text-center">
                          <span
                            className={`inline-flex h-9 w-20 items-center justify-center gap-1 rounded-xl border text-[11px] font-bold ${
                              extraOn
                                ? 'border-[#059669] bg-[#059669] text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-300'
                            }`}
                          >
                            {extraOn ? <Check className="h-3.5 w-3.5" /> : '—'}
                          </span>
                        </td>
                      );
                    }

                    return (
                      <td key={act.key} className="px-3 py-2 text-center">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (extraOn) {
                              setPendingRevoke({
                                kind: 'role',
                                targetRole: roleKey,
                                targetName: roleLabel,
                                moduleKey: mod.key,
                                moduleLabel: mod.label,
                                action: act.key,
                                actionLabel: act.label,
                              });
                            } else {
                              void applyRoleToggle(roleKey, mod.key, act.key, true);
                            }
                          }}
                          className={`tap-scale inline-flex h-9 w-20 items-center justify-center gap-1 rounded-xl border text-[11px] font-bold transition ${
                            extraOn
                              ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-500 hover:border-[#059669]/40 hover:bg-emerald-50/60'
                          } disabled:opacity-65`}
                        >
                          {busy ? (
                            '...'
                          ) : extraOn ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>চালু</span>
                            </>
                          ) : (
                            <span>বন্ধ</span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:hidden">
          {ACCESS_TABS.map((mod) => (
            <article
              key={mod.key}
              className="rounded-2xl border border-[#065F46]/10 bg-white p-3"
            >
              <p className="mb-2 text-xs font-bold text-[#10231C]">{mod.label}</p>
              <div className="grid grid-cols-4 gap-1.5">
                {ACCESS_ACTIONS.map((act) => {
                  const locked = isBasicRolePermissionLocked(roleKey, mod.key, act.key);
                  const extraOn =
                    !locked && hasExtraGrantForRole(config, roleKey, mod.key, act.key);
                  const key = `r_${roleKey}_${mod.key}_${act.key}`;
                  const busy = busyKey === key;

                  if (locked) {
                    return (
                      <div
                        key={act.key}
                        className="flex min-h-[42px] flex-col items-center justify-center rounded-xl border border-slate-300 bg-slate-200 text-[10px] font-bold text-slate-700"
                      >
                        <Lock className="mb-0.5 h-3 w-3" />
                        <span>{act.shortLabel}</span>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={act.key}
                      type="button"
                      disabled={!allowEdit || isPresRole || busy}
                      onClick={() => {
                        if (!allowEdit || isPresRole) return;
                        if (extraOn) {
                          setPendingRevoke({
                            kind: 'role',
                            targetRole: roleKey,
                            targetName: roleLabel,
                            moduleKey: mod.key,
                            moduleLabel: mod.label,
                            action: act.key,
                            actionLabel: act.label,
                          });
                        } else {
                          void applyRoleToggle(roleKey, mod.key, act.key, true);
                        }
                      }}
                      className={`tap-scale flex min-h-[42px] flex-col items-center justify-center rounded-xl border text-[10px] font-bold transition ${
                        extraOn
                          ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                          : allowEdit && !isPresRole
                            ? 'border-slate-200 bg-white text-slate-500 hover:border-[#059669]/40 hover:bg-emerald-50/60'
                            : 'cursor-default border-slate-200 bg-slate-50 text-slate-300'
                      } disabled:opacity-70`}
                    >
                      {extraOn && <Check className="mb-0.5 h-3 w-3" />}
                      <span>{busy ? '...' : act.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  };

  // Non-president: strictly read-only Portal/Role breakdown + personal summary
  if (!isPresident) {
    const myRoleKey = normalizeAccessRoleKey(currentRole);
    return (
      <div className="space-y-4">
        <section className="glass-surface rounded-[24px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#10231C]">পোর্টাল ও অনুমতি</h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700">
              <Lock className="h-3.5 w-3.5" />
              <span>{ROLE_META[myRoleKey]?.label}</span>
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {ACCESS_ROLES.map((r) => {
              const active = selectedPortalRole === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedPortalRole(r)}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition ${
                    active
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#065F46]/12 bg-white text-[#47635A] hover:text-[#10231C]'
                  }`}
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  <span className="truncate">{ROLE_META[r].label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {renderPortalRoleMatrix(selectedPortalRole, false)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Tabs */}
      <section className="glass-surface rounded-[24px] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#059669] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-bold text-[#10231C]">অ্যাক্সেস কন্ট্রোল</h2>
          </div>

          <div className="inline-flex flex-wrap rounded-2xl border border-[#065F46]/12 bg-white p-1">
            <button
              type="button"
              onClick={() => setPanelTab('portals')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                panelTab === 'portals'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>পোর্টাল / পদবি ({toBanglaDigits(ACCESS_ROLES.length)})</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('members')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                panelTab === 'members'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>সদস্য ({toBanglaDigits(normalizedMembers.length)})</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('logs')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                panelTab === 'logs'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>লগ ({toBanglaDigits(logs.length)})</span>
            </button>
          </div>
        </div>

        {toast && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-bold ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46]'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {toast.text}
          </div>
        )}

        {panelTab === 'portals' && (
          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {ACCESS_ROLES.map((r) => {
              const active = selectedPortalRole === r;
              const extra =
                r === ClubRole.PRESIDENT
                  ? 0
                  : countRoleExtraGrants(config?.roleOverrides ?? {}, r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedPortalRole(r)}
                  className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                      : 'border-[#065F46]/12 bg-white text-[#10231C] hover:border-[#059669]/40'
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-1 text-xs font-bold">
                    <span className="truncate">{ROLE_META[r].label}</span>
                    <Lock className={`h-3 w-3 shrink-0 ${active ? 'text-white/80' : 'text-slate-400'}`} />
                  </span>
                  {extra > 0 && (
                    <span
                      className={`mt-0.5 text-[10px] font-bold ${
                        active ? 'text-emerald-100' : 'text-[#059669]'
                      }`}
                    >
                      +{toBanglaDigits(extra)} অতিরিক্ত
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {panelTab === 'members' && (
          <div className="mt-3.5 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, মোবাইল বা আইডি..."
                className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-9 pr-3 text-sm outline-none focus:border-[#059669]"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setRoleFilter('all')}
                className={`min-h-[36px] shrink-0 rounded-xl border px-3 text-xs font-bold transition ${
                  roleFilter === 'all'
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#065F46]/15 bg-white text-[#47635A]'
                }`}
              >
                সব পদবি
              </button>
              {ACCESS_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`min-h-[36px] shrink-0 rounded-xl border px-3 text-xs font-bold transition ${
                    roleFilter === role
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#065F46]/15 bg-white text-[#47635A]'
                  }`}
                >
                  {ROLE_META[role].label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-200 text-slate-700">
                  <Lock className="h-3 w-3" />
                </span>
                <span>মৌলিক (লক)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#065F46]">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#059669] text-white">
                  <Check className="h-3 w-3" />
                </span>
                <span>অতিরিক্ত অনুমতি</span>
              </span>
            </div>
          </div>
        )}
      </section>

      {panelTab === 'portals' ? (
        loading && !config ? (
          <div className="glass-surface rounded-[24px] p-6 text-center text-xs font-semibold text-[#47635A]">
            লোড হচ্ছে...
          </div>
        ) : (
          renderPortalRoleMatrix(selectedPortalRole, true)
        )
      ) : panelTab === 'logs' ? (
        <section className="glass-surface rounded-[24px] p-4 sm:p-5">
          {logs.length === 0 ? (
            <p className="py-6 text-center text-xs font-semibold text-[#47635A]">
              কোনো লগ নেই
            </p>
          ) : (
            <div className="space-y-2">
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-1.5 rounded-2xl border border-[#065F46]/10 bg-white p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        entry.change === 'grant'
                          ? 'bg-emerald-100 text-[#065F46]'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {entry.change === 'grant' ? 'দেওয়া হয়েছে' : 'বাতিল'}
                    </span>
                    <span className="font-bold text-[#10231C]">{entry.targetName}</span>
                    <span className="text-[#47635A]">
                      {entry.moduleLabel} · {entry.actionLabel}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-[#47635A]">
                    <span>{entry.actorName}</span>
                    <span className="mx-1.5">·</span>
                    <span>{formatLogTime(entry.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : loading && !config ? (
        <div className="glass-surface rounded-[24px] p-6 text-center text-xs font-semibold text-[#47635A]">
          লোড হচ্ছে...
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="glass-surface rounded-[24px] p-6 text-center text-xs font-semibold text-[#47635A]">
          কোনো সদস্য পাওয়া যায়নি
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMembers.map((m) => {
            const isSelf = Boolean(m.uid && m.uid === currentUid);
            const isTargetPresident = m.roleKey === ClubRole.PRESIDENT;
            const canGrant = Boolean(m.uid) && !isSelf && !isTargetPresident;
            const extraCount = m.uid ? countMemberExtraGrants(config?.memberOverrides ?? {}, m.uid) : 0;
            const expanded = expandedKey === m.rowKey;

            return (
              <article
                key={m.rowKey}
                className="overflow-hidden rounded-[22px] border border-[#065F46]/12 bg-white shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => setExpandedKey(expanded ? null : m.rowKey)}
                  className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:bg-emerald-50/40 sm:p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-xs font-extrabold text-[#065F46]">
                      {initials(m.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-[#10231C]">{m.name}</h3>
                        {extraCount > 0 && (
                          <span className="rounded-lg bg-[#059669] px-2 py-0.5 text-[10px] font-bold text-white">
                            +{toBanglaDigits(extraCount)} অতিরিক্ত
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#47635A]">
                        {[m.memberNumber, m.mobile].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-xl bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                      <Lock className="h-3 w-3" />
                      <span className="hidden sm:inline">{ROLE_META[m.roleKey]?.label}</span>
                    </span>
                    {!m.uid && (
                      <span className="hidden rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700 sm:inline">
                        লগইন নেই
                      </span>
                    )}
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 text-[#47635A]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#47635A]" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-[#065F46]/10 bg-[#F7FAF9] p-3.5 sm:p-4">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700">
                        <Lock className="h-3.5 w-3.5" />
                        <span>{ROLE_META[m.roleKey]?.label}</span>
                      </span>
                      {!m.uid && (
                        <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                          লগইন নেই
                        </span>
                      )}
                      {isTargetPresident && (
                        <span className="rounded-xl bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
                          পূর্ণ অধিকার
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {ACCESS_TABS.map((mod) => (
                        <div
                          key={mod.key}
                          className="rounded-2xl border border-[#065F46]/10 bg-white p-3"
                        >
                          <p className="mb-2 text-xs font-bold text-[#10231C]">{mod.label}</p>
                          <div className="grid grid-cols-4 gap-1.5">
                            {ACCESS_ACTIONS.map((act) => {
                              const locked = isBasicRolePermissionLocked(m.roleKey, mod.key, act.key);
                              const roleExtra =
                                !locked && hasExtraGrantForRole(config, m.roleKey, mod.key, act.key);
                              const extraOn =
                                Boolean(m.uid) &&
                                !locked &&
                                hasExtraGrantForMember(config, m.uid, mod.key, act.key);
                              const key = `m_${m.uid || m.rowKey}_${mod.key}_${act.key}`;
                              const busy = busyKey === key;

                              if (locked) {
                                return (
                                  <div
                                    key={act.key}
                                    className="flex min-h-[42px] flex-col items-center justify-center rounded-xl border border-slate-300 bg-slate-200 text-[10px] font-bold text-slate-700"
                                  >
                                    <Lock className="mb-0.5 h-3 w-3" />
                                    <span>{act.shortLabel}</span>
                                  </div>
                                );
                              }

                              if (roleExtra && !extraOn) {
                                return (
                                  <div
                                    key={act.key}
                                    className="flex min-h-[42px] flex-col items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 text-[10px] font-bold text-[#065F46]"
                                  >
                                    <Check className="mb-0.5 h-3 w-3" />
                                    <span>{act.shortLabel}</span>
                                  </div>
                                );
                              }

                              return (
                                <button
                                  key={act.key}
                                  type="button"
                                  disabled={!canGrant || busy}
                                  onClick={() => {
                                    if (!m.uid) return;
                                    if (extraOn) {
                                      setPendingRevoke({
                                        kind: 'member',
                                        targetUid: m.uid,
                                        targetName: m.name,
                                        moduleKey: mod.key,
                                        moduleLabel: mod.label,
                                        action: act.key,
                                        actionLabel: act.label,
                                      });
                                    } else {
                                      void applyMemberToggle(m.uid, m.name, mod.key, act.key, true);
                                    }
                                  }}
                                  className={`tap-scale flex min-h-[42px] flex-col items-center justify-center rounded-xl border text-[10px] font-bold transition ${
                                    extraOn
                                      ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                                      : canGrant
                                        ? 'border-slate-200 bg-white text-slate-500 hover:border-[#059669]/40 hover:bg-emerald-50/60'
                                        : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-300'
                                  } disabled:opacity-65`}
                                >
                                  {extraOn && <Check className="mb-0.5 h-3 w-3" />}
                                  <span>{busy ? '...' : act.shortLabel}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Confirm Revoke Sheet */}
      <BottomSheet
        open={Boolean(pendingRevoke)}
        onClose={() => setPendingRevoke(null)}
        title="অনুমতি বাতিল নিশ্চিত করুন"
      >
        {pendingRevoke && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-sm font-semibold text-[#10231C]">
              <p>{pendingRevoke.targetName}</p>
              <p className="mt-1 text-xs font-bold text-rose-700">
                {pendingRevoke.moduleLabel} · {pendingRevoke.actionLabel}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingRevoke(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#10231C]"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingRevoke;
                  setPendingRevoke(null);
                  if (target.kind === 'role') {
                    void applyRoleToggle(
                      target.targetRole,
                      target.moduleKey,
                      target.action,
                      false,
                    );
                  } else {
                    void applyMemberToggle(
                      target.targetUid,
                      target.targetName,
                      target.moduleKey,
                      target.action,
                      false,
                    );
                  }
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 text-xs font-bold text-white"
              >
                বাতিল করুন
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
