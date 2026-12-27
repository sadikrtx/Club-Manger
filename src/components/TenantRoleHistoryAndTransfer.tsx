import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRightLeft,
  Calendar,
  History,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { getCurrentMonth } from '../lib/finance';
import { getTodayIso } from '../lib/members';
import { syncPublicClubSnapshot } from '../lib/publicClubSync';
import type { RoleChangeHistoryEntry } from '../lib/roleGovernance';
import { ROLE_META, ROLE_ORDER } from '../lib/roles';
import { ClubRole } from '../types/club';
import type { ClubRecord, TenantMember } from '../types/platform';

interface TenantRoleHistoryAndTransferProps {
  club: ClubRecord;
  members: TenantMember[];
  isPresident: boolean;
  onNotice: (type: 'success' | 'error', text: string) => void;
}

const ASSIGNABLE_ROLES: ClubRole[] = ROLE_ORDER.filter((r) => r !== ClubRole.PRESIDENT);

export function TenantRoleHistoryAndTransfer({
  club,
  members,
  isPresident,
  onNotice,
}: TenantRoleHistoryAndTransferProps) {
  const { firebaseUser, profile } = useAuth();
  const [history, setHistory] = useState<RoleChangeHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Role change state
  const [targetMemberId, setTargetMemberId] = useState('');
  const [newRole, setNewRole] = useState<ClubRole>(ClubRole.GENERAL_SECRETARY);
  const [termMonth, setTermMonth] = useState(getCurrentMonth());
  const [termStart, setTermStart] = useState(getTodayIso());
  const [termEnd, setTermEnd] = useState('');
  const [reason, setReason] = useState('');
  const [publishNotice, setPublishNotice] = useState(true);
  const [roleBusy, setRoleBusy] = useState(false);

  // President transfer state
  const [transferMemberId, setTransferMemberId] = useState('');
  const [oldPresidentNewRole, setOldPresidentNewRole] = useState<ClubRole>(ClubRole.EXECUTIVE_MEMBER);
  const [transferReason, setTransferReason] = useState('');
  const [transferTermStart, setTransferTermStart] = useState(getTodayIso());
  const [transferTermEnd, setTransferTermEnd] = useState('');
  const [transferNotice, setTransferNotice] = useState(true);
  const [transferConfirm, setTransferConfirm] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);

  const actorName = (profile?.name || firebaseUser?.displayName || 'সভাপতি').trim();

  useEffect(() => {
    if (!club.id) return;
    setLoading(true);
    const q = query(
      collection(db, 'roleChangeHistory'),
      where('clubId', '==', club.id),
      limit(80),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RoleChangeHistoryEntry, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setHistory(list);
        setLoading(false);
      },
      () => {
        setHistory([]);
        setLoading(false);
      },
    );
  }, [club.id]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members],
  );

  const nonPresidentLinked = useMemo(
    () =>
      activeMembers.filter(
        (m) => m.role !== ClubRole.PRESIDENT && Boolean(m.uid) && m.uid !== firebaseUser?.uid,
      ),
    [activeMembers, firebaseUser?.uid],
  );

  const nonPresidentMembers = useMemo(
    () => activeMembers.filter((m) => m.role !== ClubRole.PRESIDENT),
    [activeMembers],
  );

  const handleRoleChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPresident || !firebaseUser) return;
    const member = nonPresidentMembers.find((m) => m.id === targetMemberId);
    if (!member) {
      onNotice('error', 'একজন সক্রিয় সদস্য নির্বাচন করুন।');
      return;
    }
    if (reason.trim().length < 3) {
      onNotice('error', 'পদবি পরিবর্তনের কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।');
      return;
    }
    if (member.role === newRole) {
      onNotice('error', 'সদস্যটি ইতিমধ্যেই এই পদে আছেন।');
      return;
    }
    setRoleBusy(true);
    try {
      const batch = writeBatch(db);
      const fromRole = member.role;
      const fromLabel = ROLE_META[fromRole]?.label || fromRole;
      const toLabel = ROLE_META[newRole]?.label || newRole;

      // Update member record in tenant club
      batch.update(doc(db, 'clubs', club.id, 'members', member.id), {
        role: newRole,
        updatedAt: serverTimestamp(),
      });

      // Update membership if account is linked (immediately switches their dashboard & menu!)
      if (member.uid) {
        batch.update(doc(db, 'clubMemberships', `${member.uid}_${club.id}`), {
          role: newRole,
          updatedAt: serverTimestamp(),
        });
      }

      // Optional notice inside tenant club
      let noticeId = '';
      if (publishNotice) {
        const noticeRef = doc(collection(db, 'clubs', club.id, 'notices'));
        noticeId = noticeRef.id;
        batch.set(noticeRef, {
          id: noticeRef.id,
          clubId: club.id,
          title: `পদবি পরিবর্তন: ${member.name} → ${toLabel}`.slice(0, 140),
          body: [
            `${member.name}-এর পদবি “${fromLabel}” থেকে পরিবর্তন করে “${toLabel}” করা হয়েছে।`,
            `মাস/মেয়াদ: ${termMonth}${termStart ? ` (${termStart} → ${termEnd || 'চলমান'})` : ''}`,
            `কারণ: ${reason.trim()}`,
          ].join('\n'),
          pinned: false,
          createdBy: firebaseUser.uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
        });
      }

      // Immutable roleChangeHistory entry
      const historyRef = doc(collection(db, 'roleChangeHistory'));
      batch.set(historyRef, {
        id: historyRef.id,
        clubId: club.id,
        targetUid: member.uid || '',
        targetMemberId: member.id,
        targetName: member.name.slice(0, 120),
        targetEmail: (member.email || '').slice(0, 128),
        fromRole,
        toRole: newRole,
        reason: reason.trim().slice(0, 400),
        isActing: false,
        actingUntil: '',
        termStart: termStart || termMonth,
        termEnd: termEnd || '',
        electionRef: termMonth,
        noticeId,
        changedByUid: firebaseUser.uid,
        changedByName: actorName.slice(0, 100),
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      void syncPublicClubSnapshot({
        slug: club.slug,
        clubId: club.id,
        clubNameBn: club.nameBn,
        clubNameEn: club.nameEn,
        district: club.district,
        members: members.map((m) => (m.id === member.id ? { ...m, role: newRole } : m)),
        updatedBy: firebaseUser.uid,
      });

      setTargetMemberId('');
      setReason('');
      setTermEnd('');
      onNotice('success', `${member.name}-এর পদবি ${toLabel} করা হয়েছে। ক্লাবের সব ডেটা অক্ষত রয়েছে।`);
    } catch {
      onNotice('error', 'পদবি পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setRoleBusy(false);
    }
  };

  const handleTransferPresident = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPresident || !firebaseUser) return;
    const incoming = nonPresidentLinked.find((m) => m.id === transferMemberId);
    if (!incoming || !incoming.uid) {
      onNotice('error', 'অ্যাকাউন্ট যুক্ত আছে এমন একজন সক্রিয় সদস্য নির্বাচন করুন।');
      return;
    }
    if (transferReason.trim().length < 3) {
      onNotice('error', 'দায়িত্ব হস্তান্তরের কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।');
      return;
    }
    if (!transferConfirm) {
      setTransferConfirm(true);
      return;
    }
    setTransferBusy(true);
    try {
      const outgoingMember = activeMembers.find(
        (m) => m.uid === firebaseUser.uid || m.role === ClubRole.PRESIDENT,
      );
      const batch = writeBatch(db);
      const incomingPrevRole = incoming.role;

      // Promote incoming member to president
      batch.update(doc(db, 'clubs', club.id, 'members', incoming.id), {
        role: ClubRole.PRESIDENT,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'clubMemberships', `${incoming.uid}_${club.id}`), {
        role: ClubRole.PRESIDENT,
        updatedAt: serverTimestamp(),
      });

      // Step down outgoing president to chosen role (keeps all history & club data intact!)
      if (outgoingMember) {
        batch.update(doc(db, 'clubs', club.id, 'members', outgoingMember.id), {
          role: oldPresidentNewRole,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'clubMemberships', `${firebaseUser.uid}_${club.id}`), {
        role: oldPresidentNewRole,
        updatedAt: serverTimestamp(),
      });

      // Update club metadata
      batch.update(doc(db, 'clubs', club.id), {
        presidentUid: incoming.uid,
        presidentName: incoming.name.slice(0, 100),
        presidentEmail: (incoming.email || '').slice(0, 128),
        presidentMobile: (incoming.mobile || '').slice(0, 30),
        updatedAt: serverTimestamp(),
      });

      // Optional handover notice
      let noticeId = '';
      if (transferNotice) {
        const noticeRef = doc(collection(db, 'clubs', club.id, 'notices'));
        noticeId = noticeRef.id;
        batch.set(noticeRef, {
          id: noticeRef.id,
          clubId: club.id,
          title: `সভাপতির দায়িত্ব হস্তান্তর: ${incoming.name}`.slice(0, 140),
          body: [
            `${actorName} সভাপতির দায়িত্ব ${incoming.name}-এর কাছে হস্তান্তর করেছেন।`,
            `পূর্বের সভাপতি ${actorName}-এর নতুন পদ: ${ROLE_META[oldPresidentNewRole]?.label || oldPresidentNewRole}।`,
            `মেয়াদ: ${transferTermStart || 'আজ থেকে'} → ${transferTermEnd || 'চলমান'}`,
            `কারণ: ${transferReason.trim()}`,
          ].join('\n'),
          pinned: true,
          createdBy: firebaseUser.uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
        });
      }

      // Immutable history logs for BOTH incoming and outgoing president
      const hIn = doc(collection(db, 'roleChangeHistory'));
      batch.set(hIn, {
        id: hIn.id,
        clubId: club.id,
        targetUid: incoming.uid,
        targetMemberId: incoming.id,
        targetName: incoming.name.slice(0, 120),
        targetEmail: (incoming.email || '').slice(0, 128),
        fromRole: incomingPrevRole,
        toRole: ClubRole.PRESIDENT,
        reason: transferReason.trim().slice(0, 400),
        isActing: false,
        actingUntil: '',
        termStart: transferTermStart || getTodayIso(),
        termEnd: transferTermEnd || '',
        electionRef: 'সভাপতি হস্তান্তর',
        noticeId,
        changedByUid: firebaseUser.uid,
        changedByName: actorName.slice(0, 100),
        createdAt: serverTimestamp(),
      });

      const hOut = doc(collection(db, 'roleChangeHistory'));
      batch.set(hOut, {
        id: hOut.id,
        clubId: club.id,
        targetUid: firebaseUser.uid,
        targetMemberId: outgoingMember?.id || '',
        targetName: actorName.slice(0, 120),
        targetEmail: (firebaseUser.email || '').slice(0, 128),
        fromRole: ClubRole.PRESIDENT,
        toRole: oldPresidentNewRole,
        reason: transferReason.trim().slice(0, 400),
        isActing: false,
        actingUntil: '',
        termStart: transferTermStart || getTodayIso(),
        termEnd: transferTermEnd || '',
        electionRef: 'সভাপতি হস্তান্তর',
        noticeId,
        changedByUid: firebaseUser.uid,
        changedByName: actorName.slice(0, 100),
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      void syncPublicClubSnapshot({
        slug: club.slug,
        clubId: club.id,
        clubNameBn: club.nameBn,
        clubNameEn: club.nameEn,
        district: club.district,
        members: members.map((m) => {
          if (m.id === incoming.id) return { ...m, role: ClubRole.PRESIDENT };
          if (outgoingMember && m.id === outgoingMember.id) return { ...m, role: oldPresidentNewRole };
          return m;
        }),
        updatedBy: firebaseUser.uid,
      });

      setTransferMemberId('');
      setTransferReason('');
      setTransferConfirm(false);
      onNotice('success', `সভাপতির দায়িত্ব ${incoming.name}-এর কাছে হস্তান্তর হয়েছে। আপনার ড্যাশবোর্ড এখন নতুন পদে পরিবর্তিত হয়েছে।`);
    } catch {
      onNotice('error', 'সভাপতির দায়িত্ব হস্তান্তর করা যায়নি।');
    } finally {
      setTransferBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* President-only Role Controls */}
      {isPresident && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Month-to-Month Role Change */}
          <form onSubmit={(e) => void handleRoleChange(e)} className="glass-surface space-y-3 rounded-[24px] p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
                <UserCog className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#10231C]">মাসিক পদবি পরিবর্তন</h3>
                <p className="text-xs text-[#47635A]">যেকোনো পদ মাস বা মেয়াদ অনুযায়ী বদলান — ক্লাবের ডেটা অপরিবর্তিত থাকে</p>
              </div>
            </div>

            <select
              value={targetMemberId}
              onChange={(e) => setTargetMemberId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              <option value="">সদস্য নির্বাচন করুন</option>
              {nonPresidentMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({ROLE_META[m.role]?.label || m.role})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as ClubRole)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_META[r]?.label || r}
                  </option>
                ))}
              </select>
              <input
                type="month"
                value={termMonth}
                onChange={(e) => setTermMonth(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-[11px] font-semibold text-[#47635A]">
                শুরু
                <input
                  type="date"
                  value={termStart}
                  onChange={(e) => setTermStart(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-xs"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#47635A]">
                শেষ (ঐচ্ছিক)
                <input
                  type="date"
                  value={termEnd}
                  onChange={(e) => setTermEnd(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-xs"
                />
              </label>
            </div>

            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="কারণ লিখুন (যেমন: মাসিক কমিটি পুনর্গঠন) *"
              className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />

            <label className="flex items-center gap-2 text-xs font-medium text-[#47635A]">
              <input
                type="checkbox"
                checked={publishNotice}
                onChange={(e) => setPublishNotice(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>সদস্যদের জন্য নোটিশ প্রকাশ করুন</span>
            </label>

            <button
              type="submit"
              disabled={roleBusy || nonPresidentMembers.length === 0}
              className="tap-scale min-h-[44px] w-full rounded-xl bg-[#059669] px-4 text-xs font-bold text-white disabled:opacity-55"
            >
              {roleBusy ? 'সংরক্ষণ হচ্ছে…' : 'পদবি পরিবর্তন করুন'}
            </button>
          </form>

          {/* Transfer Presidency */}
          <form onSubmit={(e) => void handleTransferPresident(e)} className="glass-surface space-y-3 rounded-[24px] border border-amber-200/80 p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                <ArrowRightLeft className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#10231C]">সভাপতির দায়িত্ব হস্তান্তর</h3>
                <p className="text-xs text-[#47635A]">ক্লাবের সব ডেটা অক্ষত রেখে নতুন সভাপতির কাছে ক্ষমতা হস্তান্তর করুন</p>
              </div>
            </div>

            {nonPresidentLinked.length === 0 ? (
              <p className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 px-3.5 py-4 text-xs text-amber-900">
                দায়িত্ব হস্তান্তরের জন্য অন্তত একজন অ্যাকাউন্ট-যুক্ত সক্রিয় সদস্য থাকতে হবে।
              </p>
            ) : (
              <>
                <select
                  value={transferMemberId}
                  onChange={(e) => {
                    setTransferMemberId(e.target.value);
                    setTransferConfirm(false);
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-amber-300/70 bg-white px-3 text-sm"
                >
                  <option value="">নতুন সভাপতি নির্বাচন করুন</option>
                  {nonPresidentLinked.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({ROLE_META[m.role]?.label || m.role})
                    </option>
                  ))}
                </select>

                <label className="block text-[11px] font-semibold text-[#47635A]">
                  হস্তান্তরের পর আপনার নতুন পদ
                  <select
                    value={oldPresidentNewRole}
                    onChange={(e) => setOldPresidentNewRole(e.target.value as ClubRole)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                  >
                    {ASSIGNABLE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r]?.label || r}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-[11px] font-semibold text-[#47635A]">
                    শুরু
                    <input
                      type="date"
                      value={transferTermStart}
                      onChange={(e) => setTransferTermStart(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-xs"
                    />
                  </label>
                  <label className="text-[11px] font-semibold text-[#47635A]">
                    শেষ (ঐচ্ছিক)
                    <input
                      type="date"
                      value={transferTermEnd}
                      onChange={(e) => setTransferTermEnd(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-xs"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  value={transferReason}
                  onChange={(e) => {
                    setTransferReason(e.target.value);
                    setTransferConfirm(false);
                  }}
                  placeholder="হস্তান্তরের কারণ লিখুন *"
                  className="min-h-[44px] w-full rounded-xl border border-amber-300/70 bg-white px-3 text-sm"
                />

                <label className="flex items-center gap-2 text-xs font-medium text-[#47635A]">
                  <input
                    type="checkbox"
                    checked={transferNotice}
                    onChange={(e) => setTransferNotice(e.target.checked)}
                    className="h-4 w-4 accent-amber-600"
                  />
                  <span>সবার জন্য হস্তান্তর নোটিশ প্রকাশ করুন</span>
                </label>

                {transferConfirm && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                    নিশ্চিত করুন: হস্তান্তরের সাথে সাথে আপনার ড্যাশবোর্ড নতুন পদে পরিবর্তিত হবে।
                  </p>
                )}

                <div className="flex gap-2">
                  {transferConfirm && (
                    <button
                      type="button"
                      disabled={transferBusy}
                      onClick={() => setTransferConfirm(false)}
                      className="min-h-[44px] rounded-xl border border-[#10231C]/15 bg-white px-4 text-xs font-semibold text-[#47635A]"
                    >
                      বাতিল
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={transferBusy}
                    className="tap-scale min-h-[44px] flex-1 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-55"
                  >
                    {transferBusy
                      ? 'হস্তান্তর হচ্ছে…'
                      : transferConfirm
                        ? 'হ্যাঁ, সভাপতি হস্তান্তর করুন'
                        : 'দায়িত্ব হস্তান্তর করুন'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* Committee & Role Change History Timeline */}
      <section className="glass-surface space-y-3 rounded-[24px] p-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#10231C]">কমিটির ইতিহাস ও পদবি লগ</h3>
            <p className="text-xs text-[#47635A]">কোন মাসে কে কোন পদে ছিলেন, মেয়াদ, কারণ ও নোটিশের বিবরণ</p>
          </div>
        </div>

        {loading ? (
          <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
        ) : history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#10231C]/15 bg-white/70 px-4 py-8 text-center text-xs text-[#47635A]">
            <ShieldCheck className="mx-auto mb-2 h-7 w-7 text-emerald-400" />
            এখনো কোনো পদবি পরিবর্তন বা হস্তান্তরের রেকর্ড নেই।
          </div>
        ) : (
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/10 bg-white/90">
            {history.map((item) => (
              <div key={item.id} className="space-y-1 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#10231C]">
                    {item.targetName}:{' '}
                    <span className="text-[#47635A]">{ROLE_META[item.fromRole]?.label || item.fromRole}</span>
                    {' → '}
                    <span className="text-[#065F46]">{ROLE_META[item.toRole]?.label || item.toRole}</span>
                  </p>
                  {item.electionRef && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                      <Calendar className="h-3 w-3" />
                      {item.electionRef}
                    </span>
                  )}
                </div>
                <p className="text-[#47635A]">কারণ: {item.reason}</p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5B7068]">
                  <span>মেয়াদ: {item.termStart || '—'} → {item.termEnd || 'চলমান'}</span>
                  <span>পরিবর্তনকারী: {item.changedByName}</span>
                  {item.noticeId && (
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                      নোটিশ প্রকাশিত
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
