import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  Lock,
  Pencil,
  PlusCircle,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { ClubRole } from '../types/club';
import { ROLE_META } from '../lib/roles';
import { toBanglaDigits } from '../lib/format';
import {
  ACCESS_ACTIONS,
  ACCESS_TABS,
  EDITABLE_ACCESS_ROLES,
  buildDefaultAccessCrud,
  countMemberOverrides,
  getEffectiveTabCrud,
  mergeAccessConfig,
  saveClubAccessConfig,
  useClubAccess,
  type AccessAction,
  type AccessCrudMatrix,
  type CrudPermission,
  type MemberAccessOverrides,
} from '../lib/accessControl';

export interface AccessControlMemberOption {
  uid: string;
  name: string;
  role: string;
  memberNumber?: string;
  mobile?: string;
}

interface AccessControlPanelProps {
  clubId: string;
  clubName?: string;
  currentUid: string;
  currentRole: ClubRole;
  isPresident: boolean;
  members: AccessControlMemberOption[];
  onNotice?: (type: 'success' | 'error', text: string) => void;
}

type PanelMode = 'roles' | 'members';
type OverrideValue = 'default' | 'allow' | 'deny';

const ACTION_ICONS: Record<AccessAction, typeof Eye> = {
  view: Eye,
  create: PlusCircle,
  edit: Pencil,
  delete: Trash2,
};

const GROUPS: Array<'ক্লাব পরিচালনা' | 'অর্থ ও হিসাব' | 'কার্যক্রম' | 'কমিউনিটি'> = [
  'ক্লাব পরিচালনা',
  'অর্থ ও হিসাব',
  'কার্যক্রম',
  'কমিউনিটি',
];

export function AccessControlPanel({
  clubId,
  clubName,
  currentUid,
  currentRole,
  isPresident,
  members,
  onNotice,
}: AccessControlPanelProps) {
  const { config, loading } = useClubAccess(clubId, currentRole, currentUid);
  const [mode, setMode] = useState<PanelMode>('roles');
  const [selectedRole, setSelectedRole] = useState<ClubRole>(ClubRole.MEMBER);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMemberUid, setSelectedMemberUid] = useState<string>('');
  const [draftCrud, setDraftCrud] = useState<AccessCrudMatrix>(() => buildDefaultAccessCrud());
  const [draftOverrides, setDraftOverrides] = useState<MemberAccessOverrides>({});
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localMsg, setLocalMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!config || dirty) return;
    setDraftCrud(config.crud);
    setDraftOverrides(config.memberOverrides);
    setDraftNames(config.memberNames);
  }, [config, dirty]);

  const linkedMembers = useMemo(() => {
    const map = new Map<string, AccessControlMemberOption>();
    for (const m of members) {
      if (!m.uid || m.role === ClubRole.PRESIDENT) continue;
      if (!map.has(m.uid)) map.set(m.uid, m);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'bn'));
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return linkedMembers;
    return linkedMembers.filter((m) => {
      const roleLabel = ROLE_META[m.role as ClubRole]?.label?.toLowerCase() ?? m.role.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        (m.memberNumber ?? '').toLowerCase().includes(q) ||
        (m.mobile ?? '').toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [linkedMembers, memberSearch]);

  const activeMember = useMemo(
    () => linkedMembers.find((m) => m.uid === selectedMemberUid) ?? null,
    [linkedMembers, selectedMemberUid],
  );

  const overrideSummaries = useMemo(() => {
    return Object.keys(draftOverrides)
      .map((uid) => {
        const count = countMemberOverrides(draftOverrides, uid);
        if (count === 0) return null;
        const found = linkedMembers.find((m) => m.uid === uid);
        return {
          uid,
          name: found?.name || draftNames[uid] || 'সদস্য',
          role: found?.role || ClubRole.MEMBER,
          count,
        };
      })
      .filter((x): x is { uid: string; name: string; role: string; count: number } => Boolean(x))
      .sort((a, b) => b.count - a.count);
  }, [draftOverrides, draftNames, linkedMembers]);

  const notify = (type: 'success' | 'error', text: string) => {
    setLocalMsg({ type, text });
    onNotice?.(type, text);
  };

  const toggleRoleAction = (role: ClubRole, tabKey: string, action: AccessAction) => {
    if (!isPresident || role === ClubRole.PRESIDENT) return;
    const meta = ACCESS_TABS.find((t) => t.key === tabKey);
    if (action === 'delete' && meta?.deleteProtected) return;

    setDraftCrud((prev) => {
      const roleMap = { ...(prev[role] ?? {}) };
      const existing = roleMap[tabKey];
      const cur: CrudPermission = existing
        ? { ...existing }
        : { view: true, create: false, edit: false, delete: false };
      const nextVal = !cur[action];
      const next: CrudPermission = { ...cur, [action]: nextVal };

      // Turning on create/edit/delete automatically enables view; turning off view clears write flags.
      if (nextVal && action !== 'view') {
        next.view = true;
      } else if (!nextVal && action === 'view') {
        next.create = false;
        next.edit = false;
        next.delete = false;
      }
      roleMap[tabKey] = next;
      return { ...prev, [role]: roleMap };
    });
    setDirty(true);
    setLocalMsg(null);
  };

  const applyRolePreset = (role: ClubRole, preset: 'viewOnly' | 'editor' | 'full') => {
    if (!isPresident || role === ClubRole.PRESIDENT) return;
    setDraftCrud((prev) => {
      const nextRoleMap: Record<string, CrudPermission> = {};
      for (const tab of ACCESS_TABS) {
        if (preset === 'viewOnly') {
          nextRoleMap[tab.key] = { view: true, create: false, edit: false, delete: false };
        } else if (preset === 'editor') {
          nextRoleMap[tab.key] = { view: true, create: true, edit: true, delete: false };
        } else {
          nextRoleMap[tab.key] = {
            view: true,
            create: true,
            edit: true,
            delete: !tab.deleteProtected,
          };
        }
      }
      return { ...prev, [role]: nextRoleMap };
    });
    setDirty(true);
    setLocalMsg(null);
  };

  const getOverrideState = (uid: string, tabKey: string, action: AccessAction): OverrideValue => {
    const val = draftOverrides[uid]?.[tabKey]?.[action];
    if (val === true) return 'allow';
    if (val === false) return 'deny';
    return 'default';
  };

  const cycleOverride = (
    member: AccessControlMemberOption,
    tabKey: string,
    action: AccessAction,
    nextState: OverrideValue,
  ) => {
    if (!isPresident) return;
    const meta = ACCESS_TABS.find((t) => t.key === tabKey);
    if (action === 'delete' && meta?.deleteProtected) return;

    setDraftOverrides((prev) => {
      const nextAll = { ...prev };
      const tabMap = { ...(nextAll[member.uid] ?? {}) };
      const entry = { ...(tabMap[tabKey] ?? {}) };

      if (nextState === 'default') {
        delete entry[action];
      } else {
        entry[action] = nextState === 'allow';
      }

      if (Object.keys(entry).length === 0) {
        delete tabMap[tabKey];
      } else {
        tabMap[tabKey] = entry;
      }

      if (Object.keys(tabMap).length === 0) {
        delete nextAll[member.uid];
      } else {
        nextAll[member.uid] = tabMap;
      }
      return nextAll;
    });
    setDraftNames((prev) => ({ ...prev, [member.uid]: member.name }));
    setDirty(true);
    setLocalMsg(null);
  };

  const clearMemberOverride = (uid: string) => {
    if (!isPresident) return;
    setDraftOverrides((prev) => {
      const next = { ...prev };
      delete next[uid];
      return next;
    });
    setDirty(true);
    setLocalMsg(null);
  };

  const handleResetDefaults = () => {
    if (!isPresident) return;
    setDraftCrud(buildDefaultAccessCrud());
    setDraftOverrides({});
    setDraftNames({});
    setDirty(true);
    notify('success', 'ডিফল্ট অনুমতি লোড হয়েছে। কার্যকর করতে "সংরক্ষণ করুন" চাপুন।');
  };

  const handleSave = async () => {
    if (!isPresident || saving) return;
    setSaving(true);
    setLocalMsg(null);
    try {
      await saveClubAccessConfig(clubId, currentUid, draftCrud, draftOverrides, draftNames);
      setDirty(false);
      notify('success', 'অ্যাক্সেস কন্ট্রোল সফলভাবে সংরক্ষিত ও কার্যকর হয়েছে।');
    } catch {
      notify('error', 'সংরক্ষণ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  const myEffectiveConfig = useMemo(
    () =>
      mergeAccessConfig(clubId, {
        clubId,
        crud: draftCrud,
        memberOverrides: draftOverrides,
        memberNames: draftNames,
      }),
    [clubId, draftCrud, draftOverrides, draftNames],
  );

  // Non-president clean read-only summary
  if (!isPresident) {
    return (
      <div className="space-y-4">
        <section className="glass-surface rounded-[24px] p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#10231C]">আমার অনুমতি তালিকা</h2>
              <p className="mt-0.5 text-xs text-[#47635A]">
                {clubName ? `${clubName} — ` : ''}
                আপনার বর্তমান পদবি ({ROLE_META[currentRole]?.label ?? currentRole}) এবং সভাপতির দেওয়া ব্যক্তিগত অনুমতি অনুযায়ী নিচের কাজগুলো প্রযোজ্য।
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {ACCESS_TABS.map((tab) => {
            const eff = getEffectiveTabCrud(myEffectiveConfig, currentRole, currentUid, tab.key);
            return (
              <article key={tab.key} className="list-card rounded-[20px] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#47635A]">{tab.group}</p>
                    <h3 className="text-sm font-bold text-[#10231C]">{tab.label}</h3>
                  </div>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                      eff.create || eff.edit || eff.delete
                        ? 'bg-emerald-100 text-[#065F46]'
                        : eff.view
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {eff.create || eff.edit || eff.delete
                      ? 'পরিচালনা'
                      : eff.view
                        ? 'শুধু দেখা'
                        : 'বন্ধ'}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {ACCESS_ACTIONS.map((act) => {
                    const Icon = ACTION_ICONS[act.key];
                    const allowed = eff[act.key];
                    return (
                      <div
                        key={act.key}
                        className={`flex flex-col items-center justify-center rounded-xl border px-1 py-2 text-[11px] font-semibold ${
                          allowed
                            ? 'border-emerald-200 bg-emerald-50 text-[#065F46]'
                            : 'border-slate-200/80 bg-slate-50 text-slate-400'
                        }`}
                      >
                        <Icon className="mb-0.5 h-3.5 w-3.5" />
                        <span>{act.shortLabel}</span>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header + Save Toolbar */}
      <section className="glass-surface rounded-[24px] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#059669] text-white shadow-sm">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#10231C]">অ্যাক্সেস কন্ট্রোল</h2>
              <p className="mt-0.5 text-xs text-[#47635A]">
                প্রতিটি পদবি ও সদস্যের জন্য আলাদাভাবে দেখা, তৈরি, সম্পাদনা ও মুছুন অনুমতি নির্ধারণ করুন। সাধারণ সদস্য ডিফল্টে শুধু দেখতে পারবেন; সভাপতি সবসময় পূর্ণ অধিকার রাখেন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={saving}
              className="tap-scale inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" />
              <span>ডিফল্টে ফেরান</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !dirty}
              className={`tap-scale inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white transition ${
                dirty
                  ? 'bg-[#059669] shadow-sm hover:bg-[#047857]'
                  : 'bg-[#059669]/45'
              } disabled:cursor-not-allowed`}
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'সংরক্ষণ হচ্ছে…' : dirty ? 'সংরক্ষণ করুন *' : 'সংরক্ষিত'}</span>
            </button>
          </div>
        </div>

        {localMsg && (
          <div
            className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
              localMsg.type === 'success'
                ? 'bg-emerald-50 text-[#065F46] border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {localMsg.text}
          </div>
        )}

        {/* Mode Switcher */}
        <div className="mt-4 inline-flex w-full rounded-2xl border border-[#065F46]/12 bg-white p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => setMode('roles')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition sm:flex-initial ${
              mode === 'roles'
                ? 'bg-[#059669] text-white'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>পদবি অনুযায়ী</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('members')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition sm:flex-initial ${
              mode === 'members'
                ? 'bg-[#059669] text-white'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            <UserCog className="h-4 w-4" />
            <span>সদস্য অনুযায়ী</span>
            {overrideSummaries.length > 0 && (
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  mode === 'members' ? 'bg-white/25 text-white' : 'bg-emerald-100 text-[#065F46]'
                }`}
              >
                {toBanglaDigits(overrideSummaries.length)}
              </span>
            )}
          </button>
        </div>
      </section>

      {loading && !config ? (
        <div className="glass-surface rounded-[24px] p-6 text-center text-xs text-[#47635A]">
          অনুমতি তালিকা লোড হচ্ছে…
        </div>
      ) : mode === 'roles' ? (
        <div className="space-y-4">
          {/* Role Selector */}
          <section className="glass-surface rounded-[24px] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#10231C]">পদবি বেছে নিন</p>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#065F46]">
                <Lock className="h-3.5 w-3.5" />
                সভাপতি: সব ট্যাবে পূর্ণ অনুমতি (সুরক্ষিত)
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {EDITABLE_ACCESS_ROLES.map((role) => {
                const active = selectedRole === role;
                const roleCrud = draftCrud[role] ?? {};
                const writeCount = ACCESS_TABS.filter(
                  (t) => roleCrud[t.key]?.create || roleCrud[t.key]?.edit || roleCrud[t.key]?.delete,
                ).length;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedRole(role)}
                    className={`tap-scale flex min-h-[54px] flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                        : 'border-[#065F46]/12 bg-white text-[#10231C] hover:border-[#059669]/40'
                    }`}
                  >
                    <span className="text-xs font-bold">{ROLE_META[role].label}</span>
                    <span
                      className={`text-[11px] ${
                        active ? 'text-emerald-100' : 'text-[#47635A]'
                      }`}
                    >
                      {writeCount === 0
                        ? 'শুধু দেখা'
                        : `${toBanglaDigits(writeCount)} টি ট্যাবে পরিবর্তন`}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Presets */}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#065F46]/10 pt-3">
              <span className="text-[11px] font-semibold text-[#47635A]">দ্রুত সেট:</span>
              <button
                type="button"
                onClick={() => applyRolePreset(selectedRole, 'viewOnly')}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
              >
                সব শুধু দেখা
              </button>
              <button
                type="button"
                onClick={() => applyRolePreset(selectedRole, 'editor')}
                className="min-h-[36px] rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-bold text-[#065F46] hover:bg-emerald-100"
              >
                তৈরি ও সম্পাদনা চালু
              </button>
              <button
                type="button"
                onClick={() => applyRolePreset(selectedRole, 'full')}
                className="min-h-[36px] rounded-lg border border-[#059669]/30 bg-[#059669]/10 px-3 text-[11px] font-bold text-[#065F46] hover:bg-[#059669]/20"
              >
                সব অনুমতি চালু
              </button>
            </div>
          </section>

          {/* Grouped Tab CRUD Cards */}
          <div className="space-y-4">
            {GROUPS.map((group) => {
              const items = ACCESS_TABS.filter((t) => t.group === group);
              return (
                <section key={group} className="glass-surface rounded-[24px] p-4 sm:p-5">
                  <h3 className="mb-3 text-sm font-bold text-[#065F46]">{group}</h3>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {items.map((tab) => {
                      const perm = draftCrud[selectedRole]?.[tab.key] ?? {
                        view: true,
                        create: false,
                        edit: false,
                        delete: false,
                      };
                      return (
                        <article
                          key={tab.key}
                          className="rounded-2xl border border-[#065F46]/10 bg-white p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-[#10231C]">{tab.label}</h4>
                              <p className="mt-0.5 text-[11px] text-[#47635A]">{tab.hint}</p>
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
                            {ACCESS_ACTIONS.map((act) => {
                              const Icon = ACTION_ICONS[act.key];
                              const locked = Boolean(act.key === 'delete' && tab.deleteProtected);
                              const on = !locked && Boolean(perm[act.key]);
                              return (
                                <button
                                  key={act.key}
                                  type="button"
                                  disabled={locked}
                                  onClick={() => toggleRoleAction(selectedRole, tab.key, act.key)}
                                  className={`tap-scale flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-[11px] font-bold transition ${
                                    locked
                                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-300'
                                      : on
                                        ? act.key === 'delete'
                                          ? 'border-rose-300 bg-rose-600 text-white'
                                          : 'border-[#059669] bg-[#059669] text-white'
                                        : 'border-[#065F46]/15 bg-white text-[#47635A] hover:bg-emerald-50'
                                  }`}
                                >
                                  {locked ? (
                                    <Lock className="mb-0.5 h-3.5 w-3.5" />
                                  ) : (
                                    <Icon className="mb-0.5 h-3.5 w-3.5" />
                                  )}
                                  <span>{act.shortLabel}</span>
                                </button>
                              );
                            })}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Existing custom overrides summary */}
          {overrideSummaries.length > 0 && (
            <section className="glass-surface rounded-[24px] p-4">
              <h3 className="text-xs font-bold text-[#10231C]">
                বিশেষ অনুমতিপ্রাপ্ত সদস্য ({toBanglaDigits(overrideSummaries.length)})
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {overrideSummaries.map((item) => (
                  <div
                    key={item.uid}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                      selectedMemberUid === item.uid
                        ? 'border-[#059669] bg-emerald-50 text-[#065F46]'
                        : 'border-[#065F46]/15 bg-white text-[#10231C]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedMemberUid(item.uid)}
                      className="font-bold hover:underline"
                    >
                      {item.name} ({toBanglaDigits(item.count)})
                    </button>
                    <button
                      type="button"
                      onClick={() => clearMemberOverride(item.uid)}
                      aria-label="রিসেট"
                      className="rounded-md p-0.5 text-rose-600 hover:bg-rose-50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Member Picker */}
          <section className="glass-surface rounded-[24px] p-4 sm:p-5">
            <h3 className="text-sm font-bold text-[#10231C]">সদস্য নির্বাচন করুন</h3>
            <p className="mt-0.5 text-xs text-[#47635A]">
              যে কোনো সদস্যের জন্য পদবির ডিফল্ট ছাড়িয়ে আলাদাভাবে অনুমতি দিন বা বন্ধ করুন।
            </p>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="নাম, মোবাইল, আইডি বা পদবি দিয়ে খুঁজুন…"
                className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-9 pr-3 text-sm outline-none focus:border-[#059669]"
              />
            </div>

            {filteredMembers.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-[#065F46]/20 bg-white p-4 text-center text-xs text-[#47635A]">
                {linkedMembers.length === 0
                  ? 'এখনো কোনো সাধারণ সদস্যের অ্যাকাউন্ট ক্লাবের সাথে যুক্ত হয়নি।'
                  : 'খোঁজার সাথে মিলে যায় এমন সদস্য পাওয়া যায়নি।'}
              </div>
            ) : (
              <div className="mt-3 grid max-h-[240px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMembers.map((m) => {
                  const active = selectedMemberUid === m.uid;
                  const ovCount = countMemberOverrides(draftOverrides, m.uid);
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => setSelectedMemberUid(m.uid)}
                      className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-[#059669] bg-[#059669] text-white'
                          : 'border-[#065F46]/12 bg-white text-[#10231C] hover:border-[#059669]/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{m.name}</p>
                        <p className={`truncate text-[11px] ${active ? 'text-emerald-100' : 'text-[#47635A]'}`}>
                          {ROLE_META[m.role as ClubRole]?.label ?? m.role}
                          {m.memberNumber ? ` • ${m.memberNumber}` : ''}
                        </p>
                      </div>
                      {ovCount > 0 && (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            active ? 'bg-white/25 text-white' : 'bg-emerald-100 text-[#065F46]'
                          }`}
                        >
                          {toBanglaDigits(ovCount)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Selected Member Override Grid */}
          {activeMember && (
            <section className="glass-surface rounded-[24px] p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#10231C]">{activeMember.name}</h3>
                  <p className="text-xs text-[#47635A]">
                    বর্তমান পদবি: {ROLE_META[activeMember.role as ClubRole]?.label ?? activeMember.role} — "ডিফল্ট" রাখলে পদবির নিয়ম প্রযোজ্য হবে।
                  </p>
                </div>
                {countMemberOverrides(draftOverrides, activeMember.uid) > 0 && (
                  <button
                    type="button"
                    onClick={() => clearMemberOverride(activeMember.uid)}
                    className="min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    সব বিশেষ অনুমতি মুছুন
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {ACCESS_TABS.map((tab) => {
                  const roleDefault =
                    draftCrud[activeMember.role as ClubRole]?.[tab.key] ??
                    draftCrud[ClubRole.MEMBER]?.[tab.key] ?? {
                      view: true,
                      create: false,
                      edit: false,
                      delete: false,
                    };
                  return (
                    <article
                      key={tab.key}
                      className="rounded-2xl border border-[#065F46]/10 bg-white p-3.5"
                    >
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1">
                        <div>
                          <span className="text-[10px] font-semibold text-[#47635A]">
                            {tab.group}
                          </span>
                          <h4 className="text-sm font-bold text-[#10231C]">{tab.label}</h4>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {ACCESS_ACTIONS.map((act) => {
                          const locked = Boolean(act.key === 'delete' && tab.deleteProtected);
                          const st = getOverrideState(activeMember.uid, tab.key, act.key);
                          const defOn = !locked && Boolean(roleDefault[act.key]);
                          return (
                            <div
                              key={act.key}
                              className="rounded-xl border border-[#065F46]/10 bg-[#F7FAF9] p-2"
                            >
                              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                                <span className="font-bold text-[#10231C]">{act.label}</span>
                                <span className="text-[10px] text-[#47635A]">
                                  {locked ? 'সুরক্ষিত' : defOn ? 'ডিফল্ট: চালু' : 'ডিফল্ট: বন্ধ'}
                                </span>
                              </div>
                              {locked ? (
                                <div className="flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-400">
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>বন্ধ</span>
                                </div>
                              ) : (
                                <div className="grid grid-cols-3 gap-1">
                                  <button
                                    type="button"
                                    onClick={() => cycleOverride(activeMember, tab.key, act.key, 'default')}
                                    className={`min-h-[34px] rounded-lg text-[10px] font-bold transition ${
                                      st === 'default'
                                        ? 'bg-slate-700 text-white'
                                        : 'bg-white text-slate-600 border border-slate-200'
                                    }`}
                                  >
                                    ডিফল্ট
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => cycleOverride(activeMember, tab.key, act.key, 'allow')}
                                    className={`inline-flex min-h-[34px] items-center justify-center gap-0.5 rounded-lg text-[10px] font-bold transition ${
                                      st === 'allow'
                                        ? 'bg-[#059669] text-white'
                                        : 'bg-white text-[#065F46] border border-emerald-200'
                                    }`}
                                  >
                                    <Check className="h-3 w-3" />
                                    <span>দিন</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => cycleOverride(activeMember, tab.key, act.key, 'deny')}
                                    className={`inline-flex min-h-[34px] items-center justify-center gap-0.5 rounded-lg text-[10px] font-bold transition ${
                                      st === 'deny'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-white text-rose-700 border border-rose-200'
                                    }`}
                                  >
                                    <X className="h-3 w-3" />
                                    <span>বন্ধ</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
