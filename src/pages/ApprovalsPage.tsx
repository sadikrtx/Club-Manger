import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  Clock,
  History,
  Lock,
  MailPlus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { BottomSheet } from '../components/BottomSheet';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { db, handleFirestoreError } from '../lib/firebase';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage, isValidEmail, normalizeEmail } from '../lib/errors';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { syncPublicClubSnapshot } from '../lib/publicClubSync';
import {
  PERMISSION_MATRIX_ROLES,
  SINGLE_SEAT_ROLES,
  buildDefaultPermissionMatrix,
  mergePermissionMatrix,
  recordRoleChangeWithNotifications,
  type ClubPermissionMatrix,
  type RoleChangeHistoryEntry,
} from '../lib/roleGovernance';
import { ROLE_META, ROLE_ORDER, isClubRole } from '../lib/roles';
import { OWNER_CLUB_SLUG } from '../types/platform';
import {
  AccountStatus,
  ClubRole,
  FIELD_LIMITS,
  OperationType,
  type UserProfile,
} from '../types/club';

interface ApprovalsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

type TabKey = 'pending' | 'approved' | 'history' | 'matrix' | 'invites' | 'rejected';

const ROLE_GUIDE: Array<{ role: ClubRole; perms: string }> = [
  { role: ClubRole.PRESIDENT, perms: 'সব নিয়ন্ত্রণ, অনুমোদন, ভূমিকা পরিবর্তন, বড় খরচ অনুমোদন (৳500+) ও সভাপতি হস্তান্তর।' },
  { role: ClubRole.GENERAL_SECRETARY, perms: 'সদস্য, নোটিশ, সভা, অনুষ্ঠান, সামাজিক কাজ, টুর্নামেন্ট ও ছোট খরচ ব্যবস্থাপনা।' },
  { role: ClubRole.CASHIER, perms: 'চাঁদা ও আয়-ব্যয় হিসাব এন্ট্রি, রসিদ, বকেয়া তালিকা ও আর্থিক রিপোর্ট।' },
  { role: ClubRole.SPORTS_SECRETARY, perms: 'খেলা, টুর্নামেন্ট, দল, ফিক্সচার, পয়েন্ট টেবিল ও ক্রীড়া সরঞ্জাম পরিচালনা।' },
  { role: ClubRole.SOCIAL_WELFARE_SECRETARY, perms: 'রক্তদাতা তালিকা, সাহায্য কেস, সামাজিক কার্যক্রম ও সংশ্লিষ্ট হিসাব।' },
  { role: ClubRole.MEMBER, perms: 'ক্লাবের তথ্য, নিজের চাঁদা, চ্যাট, নোটিশ, ভোট ও QR কার্ড দেখা।' },
];

export function ApprovalsPage({ onToast }: ApprovalsPageProps) {
  const { firebaseUser, profile, allUsers, preApprovedList, bootstrapState } = useAuth();
  const { effectiveRole } = useRoleView();
  const { members, photoMap } = useMembers();
  const { activeClub } = usePlatform();
  const [activeTab, setActiveTab] = useState<TabKey>('pending');
  const [roleSelections, setRoleSelections] = useState<Record<string, ClubRole>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<UserProfile | null>(null);
  const [transferReason, setTransferReason] = useState('');
  const [transferTermStart, setTransferTermStart] = useState(getLocalTodayIso());
  const [transferBusy, setTransferBusy] = useState(false);

  // Rich Role Change Sheet state
  const [roleModalTarget, setRoleModalTarget] = useState<UserProfile | null>(null);
  const [roleModalNext, setRoleModalNext] = useState<ClubRole>(ClubRole.MEMBER);
  const [roleModalReason, setRoleModalReason] = useState('');
  const [roleModalTermStart, setRoleModalTermStart] = useState(getLocalTodayIso());
  const [roleModalTermEnd, setRoleModalTermEnd] = useState('');
  const [roleModalActing, setRoleModalActing] = useState(false);
  const [roleModalActingUntil, setRoleModalActingUntil] = useState('');
  const [roleModalElectionRef, setRoleModalElectionRef] = useState('');
  const [roleModalError, setRoleModalError] = useState<string | null>(null);

  // Role history & club permission matrix state
  const currentClubId = resolveEffectiveClubId(activeClub?.id);
  const [roleHistory, setRoleHistory] = useState<RoleChangeHistoryEntry[]>([]);
  const [matrix, setMatrix] = useState<ClubPermissionMatrix>(() => buildDefaultPermissionMatrix());
  const [matrixSaving, setMatrixSaving] = useState(false);

  useEffect(() => {
    if (!currentClubId || effectiveRole !== ClubRole.PRESIDENT) return;
    const unsub = onSnapshot(
      query(collection(db, 'roleChangeHistory'), where('clubId', '==', currentClubId), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoleChangeHistoryEntry, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setRoleHistory(list);
      },
      () => setRoleHistory([]),
    );
    void getDoc(doc(db, 'clubPermissionMatrix', currentClubId))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as { matrix?: ClubPermissionMatrix };
          setMatrix(mergePermissionMatrix(data.matrix));
        }
      })
      .catch(() => {});
    return unsub;
  }, [currentClubId, effectiveRole]);

  // Pre-add invite bottom sheet state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<ClubRole>(ClubRole.MEMBER);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSaving, setInviteSaving] = useState(false);
  const [deletingInviteId, setDeletingInviteId] = useState<string | null>(null);

  const pendingUsers = useMemo(
    () => allUsers.filter((u) => u.status === AccountStatus.PENDING),
    [allUsers],
  );
  const approvedUsers = useMemo(
    () => allUsers.filter((u) => u.status === AccountStatus.APPROVED),
    [allUsers],
  );
  const rejectedUsers = useMemo(
    () => allUsers.filter((u) => u.status === AccountStatus.REJECTED),
    [allUsers],
  );

  const approvedPresidentCount = useMemo(() => {
    const fromUsers = approvedUsers.filter((u) => u.role === ClubRole.PRESIDENT).length;
    return Math.max(fromUsers, bootstrapState?.presidentCount ?? 1);
  }, [approvedUsers, bootstrapState?.presidentCount]);

  const currentRoleModalOccupant = useMemo(() => {
    if (!roleModalTarget || !SINGLE_SEAT_ROLES.includes(roleModalNext)) return null;
    if (roleModalNext === ClubRole.PRESIDENT) return null;
    return (
      approvedUsers.find(
        (u) => u.uid !== roleModalTarget.uid && u.role === roleModalNext,
      ) || null
    );
  }, [approvedUsers, roleModalNext, roleModalTarget]);

  if (!firebaseUser || !profile || effectiveRole !== ClubRole.PRESIDENT) {
    return null;
  }

  const getRequestedRoleFallback = (_user: UserProfile): ClubRole => ClubRole.MEMBER;

  const getSelectedRole = (uid: string, fallback: ClubRole = ClubRole.MEMBER): ClubRole =>
    roleSelections[uid] || fallback;

  const setSelectedRole = (uid: string, role: ClubRole) => {
    setRoleSelections((prev) => ({ ...prev, [uid]: role }));
  };

  const handleApprove = async (target: UserProfile) => {
    const chosenRole = ClubRole.MEMBER;
    setBusyUid(target.uid);
    try {
      const targetEmail = normalizeEmail(target.email || '');
      const matchedMember = targetEmail
        ? members.find((m) => m.email && normalizeEmail(m.email) === targetEmail)
        : undefined;
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', target.uid), {
        status: AccountStatus.APPROVED,
        role: chosenRole,
        updatedAt: serverTimestamp(),
      });
      if (matchedMember && matchedMember.role !== chosenRole) {
        batch.update(doc(db, 'members', matchedMember.id), {
          role: chosenRole,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      const updatedMembers = matchedMember
        ? members.map((m) => (m.id === matchedMember.id ? { ...m, role: chosenRole } : m))
        : members;
      void syncPublicClubSnapshot({
        slug: activeClub?.slug || OWNER_CLUB_SLUG,
        clubId: resolveEffectiveClubId(activeClub?.id),
        members: updatedMembers,
        photoMap,
        updatedBy: firebaseUser.uid,
        createIfMissing: true,
      });

      onToast('success', `${target.name}-কে ${ROLE_META[chosenRole].label} হিসেবে অনুমোদন করা হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        // Logged structured context
      }
    } finally {
      setBusyUid(null);
    }
  };

  const handleReject = async (target: UserProfile) => {
    if (target.uid === firebaseUser.uid) {
      onToast('error', 'নিজের অ্যাকাউন্ট প্রত্যাখ্যান করা যাবে না।');
      return;
    }
    const wasPresident =
      target.status === AccountStatus.APPROVED && target.role === ClubRole.PRESIDENT;
    if (wasPresident && approvedPresidentCount <= 1) {
      onToast('error', 'সর্বশেষ সভাপতিকে সরানো যাবে না।');
      return;
    }

    setBusyUid(target.uid);
    try {
      if (wasPresident) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', target.uid), {
          status: AccountStatus.REJECTED,
          role: '',
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'system', 'bootstrap'), {
          presidentCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await updateDoc(doc(db, 'users', target.uid), {
          status: AccountStatus.REJECTED,
          role: '',
          updatedAt: serverTimestamp(),
        });
      }
      onToast('success', `${target.name}-এর অনুরোধ প্রত্যাখ্যান করা হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        // Logged structured context
      }
    } finally {
      setBusyUid(null);
    }
  };

  const openRoleChangeSheet = (target: UserProfile) => {
    const currentRole = isClubRole(target.role) ? target.role : ClubRole.MEMBER;
    const nextRole = getSelectedRole(target.uid, currentRole);
    if (nextRole === currentRole) {
      onToast('error', 'নতুন একটি ভূমিকা নির্বাচন করুন।');
      return;
    }
    if (target.uid === firebaseUser.uid) {
      onToast('error', 'আপনি নিজের পদবি পরিবর্তন করতে পারবেন না।');
      return;
    }
    if (currentRole === ClubRole.PRESIDENT && nextRole !== ClubRole.PRESIDENT && approvedPresidentCount <= 1) {
      onToast('error', 'সর্বশেষ সভাপতিকে পদচ্যুত করা যাবে না।');
      return;
    }
    if (currentRole !== ClubRole.PRESIDENT && nextRole === ClubRole.PRESIDENT) {
      setTransferReason('');
      setTransferTermStart(getLocalTodayIso());
      setTransferTarget(target);
      return;
    }
    setRoleModalTarget(target);
    setRoleModalNext(nextRole);
    setRoleModalReason('');
    setRoleModalTermStart(getLocalTodayIso());
    setRoleModalTermEnd('');
    setRoleModalActing(false);
    setRoleModalActingUntil('');
    setRoleModalElectionRef('');
    setRoleModalError(null);
  };

  const handleConfirmRoleChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!roleModalTarget) return;
    const target = roleModalTarget;
    const currentRole = isClubRole(target.role) ? target.role : ClubRole.MEMBER;
    const nextRole = roleModalNext;
    const cleanReason = roleModalReason.trim();
    if (cleanReason.length < 3) {
      setRoleModalError('পদবি পরিবর্তনের কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।');
      return;
    }
    if (roleModalActing && !roleModalActingUntil) {
      setRoleModalError('ভারপ্রাপ্ত পদবির মেয়াদ শেষের তারিখ নির্বাচন করুন।');
      return;
    }
    setRoleModalError(null);
    setBusyUid(target.uid);
    try {
      const targetEmail = normalizeEmail(target.email || '');
      const matchedMember = targetEmail
        ? members.find((m) => m.email && normalizeEmail(m.email) === targetEmail)
        : undefined;
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', target.uid), {
        role: nextRole,
        status: AccountStatus.APPROVED,
        updatedAt: serverTimestamp(),
      });
      if (matchedMember && matchedMember.role !== nextRole) {
        batch.update(doc(db, 'members', matchedMember.id), {
          role: nextRole,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      const updatedMembers = matchedMember
        ? members.map((m) => (m.id === matchedMember.id ? { ...m, role: nextRole } : m))
        : members;
      void syncPublicClubSnapshot({
        slug: activeClub?.slug || OWNER_CLUB_SLUG,
        clubId: currentClubId,
        members: updatedMembers,
        photoMap,
        updatedBy: firebaseUser.uid,
        createIfMissing: true,
      });

      await recordRoleChangeWithNotifications({
        clubId: currentClubId,
        targetUid: target.uid,
        targetMemberId: matchedMember?.id,
        targetName: target.name,
        targetEmail: target.email,
        fromRole: currentRole,
        toRole: nextRole,
        reason: cleanReason,
        isActing: roleModalActing,
        actingUntil: roleModalActing ? roleModalActingUntil : '',
        termStart: roleModalTermStart,
        termEnd: roleModalTermEnd,
        electionRef: roleModalElectionRef,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'সভাপতি',
        actorRole: ClubRole.PRESIDENT,
      });

      setRoleModalTarget(null);
      onToast(
        'success',
        `${target.name}-এর পদবি ${ROLE_META[nextRole].label} করা হয়েছে ও সবাইকে নোটিশ পাঠানো হয়েছে।`,
      );
    } catch (err) {
      setRoleModalError(getSaveErrorMessage(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmTransfer = async () => {
    if (!transferTarget || !firebaseUser) return;
    if (transferReason.trim().length < 3) {
      onToast('error', 'সভাপতির দায়িত্ব হস্তান্তরের কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।');
      return;
    }
    setTransferBusy(true);
    try {
      const batch = writeBatch(db);
      // Demote current president (self) to member
      batch.update(doc(db, 'users', firebaseUser.uid), {
        role: ClubRole.MEMBER,
        updatedAt: serverTimestamp(),
      });
      // Promote selected target to president
      batch.update(doc(db, 'users', transferTarget.uid), {
        role: ClubRole.PRESIDENT,
        status: AccountStatus.APPROVED,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'system', 'bootstrap'), {
        presidentCount: 1,
        updatedAt: serverTimestamp(),
      });

      // Keep member directory records in sync by email if present
      const myEmail = normalizeEmail(profile.email || firebaseUser.email || '');
      const targetEmail = normalizeEmail(transferTarget.email || '');
      const oldMember = myEmail
        ? members.find((m) => normalizeEmail(m.email) === myEmail)
        : members.find((m) => m.role === ClubRole.PRESIDENT);
      const newMember = targetEmail
        ? members.find((m) => normalizeEmail(m.email) === targetEmail)
        : undefined;

      if (oldMember) {
        batch.update(doc(db, 'members', oldMember.id), {
          role: ClubRole.MEMBER,
          updatedAt: serverTimestamp(),
          updatedBy: firebaseUser.uid,
        });
      }
      if (newMember) {
        batch.update(doc(db, 'members', newMember.id), {
          role: ClubRole.PRESIDENT,
          updatedAt: serverTimestamp(),
          updatedBy: firebaseUser.uid,
        });
      }

      await batch.commit();
      const updatedMembers = members.map((m) => {
        if (oldMember && m.id === oldMember.id) return { ...m, role: ClubRole.MEMBER };
        if (newMember && m.id === newMember.id) return { ...m, role: ClubRole.PRESIDENT };
        return m;
      });
      void syncPublicClubSnapshot({
        slug: activeClub?.slug || OWNER_CLUB_SLUG,
        clubId: resolveEffectiveClubId(activeClub?.id),
        members: updatedMembers,
        photoMap,
        updatedBy: firebaseUser.uid,
      });
      await recordRoleChangeWithNotifications({
        clubId: currentClubId,
        targetUid: transferTarget.uid,
        targetMemberId: newMember?.id,
        targetName: transferTarget.name,
        targetEmail: transferTarget.email,
        fromRole: isClubRole(transferTarget.role) ? transferTarget.role : ClubRole.MEMBER,
        toRole: ClubRole.PRESIDENT,
        reason: transferReason.trim(),
        termStart: transferTermStart,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'সভাপতি',
        actorRole: ClubRole.PRESIDENT,
        isPresidentTransfer: true,
      });
      setTransferTarget(null);
      setTransferReason('');
      onToast('success', `সভাপতির দায়িত্ব ${transferTarget.name}-এর কাছে হস্তান্তর হয়েছে ও নোটিশ পাঠানো হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setTransferBusy(false);
    }
  };

  const handleToggleMatrix = (roleKey: string, fieldKey: string) => {
    setMatrix((prev) => ({
      ...prev,
      [roleKey]: {
        ...(prev[roleKey] || {}),
        [fieldKey]: !(prev[roleKey]?.[fieldKey] ?? false),
      },
    }));
  };

  const handleSaveMatrix = async () => {
    setMatrixSaving(true);
    try {
      await setDoc(
        doc(db, 'clubPermissionMatrix', currentClubId),
        {
          clubId: currentClubId,
          matrix,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      onToast('success', 'ক্লাবের অনুমতি ম্যাট্রিক্স সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setMatrixSaving(false);
    }
  };

  const handleResetMatrix = () => {
    setMatrix(buildDefaultPermissionMatrix());
  };

  const openInviteSheet = () => {
    setInviteEmail('');
    setInviteName('');
    setInviteRole(ClubRole.MEMBER);
    setInviteError(null);
    setInviteOpen(true);
  };

  const handleSaveInvite = async (e: FormEvent) => {
    e.preventDefault();
    setInviteError(null);

    const cleanEmail = normalizeEmail(inviteEmail);
    const cleanName = inviteName.trim();

    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setInviteError('সঠিক একটি ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (cleanName.length > FIELD_LIMITS.NAME_MAX) {
      setInviteError('নাম ১০০ অক্ষরের মধ্যে হতে হবে।');
      return;
    }

    const existingUser = allUsers.find((u) => normalizeEmail(u.email) === cleanEmail);
    if (existingUser) {
      setInviteError('এই ইমেইলে আগেই একটি অ্যাকাউন্ট আছে। অনুমোদিত বা অপেক্ষমাণ তালিকা থেকে ভূমিকা ঠিক করুন।');
      return;
    }

    setInviteSaving(true);
    try {
      await setDoc(doc(db, 'preApproved', cleanEmail), {
        email: cleanEmail,
        displayName: cleanName,
        role: inviteRole,
        addedBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInviteOpen(false);
      setActiveTab('invites');
      onToast('success', `${cleanEmail} আগে থেকে যুক্ত করা হয়েছে।`);
    } catch (err) {
      setInviteError(getSaveErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.CREATE, `preApproved/${cleanEmail}`);
      } catch {
        // Logged structured context
      }
    } finally {
      setInviteSaving(false);
    }
  };

  const handleDeleteInvite = async (id: string) => {
    setDeletingInviteId(id);
    try {
      await deleteDoc(doc(db, 'preApproved', id));
      onToast('success', 'পূর্ব-যুক্ত আমন্ত্রণটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.DELETE, `preApproved/${id}`);
      } catch {
        // Logged structured context
      }
    } finally {
      setDeletingInviteId(null);
    }
  };

  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: 'pending', label: 'অপেক্ষমাণ', count: pendingUsers.length },
    { key: 'approved', label: 'ভূমিকা', count: approvedUsers.length },
    { key: 'history', label: 'ইতিহাস', count: roleHistory.length },
    { key: 'matrix', label: 'অনুমতি' },
    { key: 'invites', label: 'পূর্ব-যুক্ত', count: preApprovedList.length },
    { key: 'rejected', label: 'প্রত্যাখ্যাত', count: rejectedUsers.length },
  ];

  return (
    <div className="space-y-4">
      {/* Header card */}
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold leading-snug text-[#10231C]">অনুমোদন</h1>
              <p className="text-sm text-[#47635A]">
                সদস্য অ্যাকাউন্ট অনুমোদন, পদবি পরিবর্তন ও পূর্ব-অনুমোদিত ইমেইল পরিচালনা করুন।
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openInviteSheet}
            className="tap-scale inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46] sm:w-auto"
          >
            <MailPlus className="h-5 w-5 shrink-0" />
            <span>ইমেইল যুক্ত করুন</span>
          </button>
        </div>

        {/* Segmented tab bar */}
        <div className="mt-4 flex gap-1.5 overflow-x-auto no-scrollbar rounded-2xl bg-[#065F46]/8 p-1 sm:grid sm:grid-cols-6">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`tap-scale flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab === tab.key
                  ? 'bg-white text-[#065F46] shadow-sm'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              <span className="whitespace-nowrap">{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className="tabular-nums text-[11px] opacity-75">({toBanglaDigits(tab.count)})</span>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* Pending Requests */}
      {activeTab === 'pending' && (
        <section className="space-y-3">
          {pendingUsers.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Check className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-bold text-[#10231C]">
                কোনো অপেক্ষমাণ অনুরোধ নেই
              </p>
              <p className="mt-1 text-sm text-[#47635A]">
                নতুন কেউ অ্যাকাউন্ট খুললে এখানে অনুমোদনের জন্য দেখাবে।
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {pendingUsers.map((user) => {
              const requestedDefault = getRequestedRoleFallback(user);
              const selected = getSelectedRole(user.uid, requestedDefault);
              const busy = busyUid === user.uid;
              return (
                <article key={user.uid} className="list-card card-hover flex h-full flex-col justify-between rounded-[22px] p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="break-words text-base font-bold text-[#10231C]">
                          {user.name}
                        </h2>
                        <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                          আবেদিত পদ: {ROLE_META[requestedDefault].label}
                        </span>
                      </div>
                      <p className="break-all text-sm text-[#47635A]">{user.email}</p>
                      {user.phone && (
                        <p className="mt-0.5 text-sm text-[#47635A]">{user.phone}</p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
                    অনুমোদনে <strong>সাধারণ সদস্য</strong> হিসেবে যুক্ত হবেন। পরে <strong>‘ভূমিকা’</strong> ট্যাব থেকে পদবি ও মেয়াদ দিন।
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleReject(user)}
                      disabled={busy}
                      className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                    >
                      <X className="h-4 w-4 shrink-0" />
                      <span>প্রত্যাখ্যান</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleApprove(user)}
                      disabled={busy}
                      className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-3 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
                    >
                      <Check className="h-4 w-4 shrink-0" />
                      <span>{busy ? 'হচ্ছে…' : 'অনুমোদন করুন'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
            </div>
          )}
        </section>
      )}

      {/* Approved Users — Role Management */}
      {activeTab === 'approved' && (
        <section className="space-y-3">
          {approvedUsers.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <p className="text-base font-bold text-[#10231C]">
                কোনো অনুমোদিত অ্যাকাউন্ট পাওয়া যায়নি
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {approvedUsers.map((user) => {
              const currentRole = isClubRole(user.role) ? user.role : ClubRole.MEMBER;
              const meta = ROLE_META[currentRole];
              const RoleIcon = meta.icon;
              const selected = getSelectedRole(user.uid, currentRole);
              const isSelf = user.uid === firebaseUser.uid;
              const isOnlyPresident =
                currentRole === ClubRole.PRESIDENT && approvedPresidentCount <= 1;
              const locked = isSelf || isOnlyPresident;
              const busy = busyUid === user.uid;

              return (
                <article key={user.uid} className="list-card card-hover flex h-full flex-col justify-between rounded-[22px] p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${meta.circleBg} ${meta.circleText}`}
                    >
                      <RoleIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="break-words text-base font-bold text-[#10231C]">
                          {user.name}
                        </h2>
                        {isSelf && (
                          <span className="text-xs font-medium text-[#065F46]">(আপনি)</span>
                        )}
                      </div>
                      <p className="break-all text-sm text-[#47635A]">{user.email}</p>
                      <p className="mt-1 text-xs font-semibold text-[#47635A]">
                        বর্তমান ভূমিকা: <span className={meta.badgeText}>{meta.label}</span>
                      </p>
                    </div>
                  </div>

                  {locked ? (
                    <div className="flex items-center gap-2 rounded-2xl bg-[#10231C]/5 px-3.5 py-2.5 text-xs font-medium text-[#47635A]">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        {isSelf
                          ? 'আপনি নিজের পদবি পরিবর্তন করতে পারবেন না।'
                          : 'সর্বশেষ সভাপতিকে সরানো বা পদবি পরিবর্তন করা যাবে না।'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <label
                          htmlFor={`change-role-${user.uid}`}
                          className="mb-1 block text-xs font-semibold text-[#47635A]"
                        >
                          নতুন ভূমিকা
                        </label>
                        <select
                          id={`change-role-${user.uid}`}
                          value={selected}
                          onChange={(e) => setSelectedRole(user.uid, e.target.value as ClubRole)}
                          disabled={busy}
                          className="min-h-[48px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
                        >
                          {ROLE_ORDER.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_META[r].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => openRoleChangeSheet(user)}
                        disabled={busy || selected === currentRole}
                        className="tap-scale flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                      >
                        <UserCheck className="h-4 w-4" />
                        <span>{busy ? 'আপডেট হচ্ছে…' : 'পরিবর্তন করুন'}</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            </div>
          )}
          {/* Per-role permissions guide */}
          <div className="glass-surface rounded-[22px] p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#10231C]">ভূমিকা ও অনুমতি নির্দেশিকা</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {ROLE_GUIDE.map((item) => {
                const rMeta = ROLE_META[item.role];
                const Icon = rMeta.icon;
                return (
                  <div
                    key={item.role}
                    className="flex items-start gap-2.5 rounded-2xl border border-[#065F46]/10 bg-white/80 p-3"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${rMeta.circleBg} ${rMeta.circleText}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#10231C]">{rMeta.label}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#47635A]">{item.perms}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Role Change History Tab */}
      {activeTab === 'history' && (
        <section className="space-y-3">
          {roleHistory.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <History className="mx-auto h-10 w-10 text-emerald-400" />
              <p className="mt-3 text-base font-bold text-[#10231C]">এখনো কোনো পদবি পরিবর্তনের রেকর্ড নেই</p>
              <p className="mt-1 text-sm text-[#47635A]">
                ভূমিকা পরিবর্তন বা সভাপতি হস্তান্তর হলে কারণ, তারিখ ও নোটিশসহ এখানে সংরক্ষিত হবে।
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {roleHistory.map((item) => (
                <article key={item.id} className="list-card rounded-[20px] p-4 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-[#10231C]">
                      {item.targetName}:{' '}
                      <span className="text-[#47635A]">{ROLE_META[item.fromRole]?.label || item.fromRole}</span> →{' '}
                      <span className="text-[#065F46]">{ROLE_META[item.toRole]?.label || item.toRole}</span>
                      {item.isActing && (
                        <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          ভারপ্রাপ্ত{item.actingUntil ? ` (শেষ: ${item.actingUntil})` : ''}
                        </span>
                      )}
                    </p>
                    {item.noticeId && (
                      <Link
                        to={`/notices/${item.noticeId}`}
                        className="text-xs font-bold text-[#059669] hover:underline"
                      >
                        নোটিশ দেখুন
                      </Link>
                    )}
                  </div>
                  <p className="text-xs text-[#47635A]"><strong>কারণ:</strong> {item.reason}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#5B7068]">
                    {(item.termStart || item.termEnd) && (
                      <span>মেয়াদ: {item.termStart || '—'} → {item.termEnd || 'চলমান'}</span>
                    )}
                    {item.electionRef && <span>সূত্র: {item.electionRef}</span>}
                    <span>ঘোষণাকারী: {item.changedByName}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* President-Editable Permission Matrix Tab */}
      {activeTab === 'matrix' && (
        <section className="space-y-3">
          <div className="glass-surface rounded-[22px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
                <SlidersHorizontal className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#10231C]">অনুমতি ম্যাট্রিক্স (নিরাপদ ডিফল্টসহ)</h2>
                <p className="text-xs text-[#47635A]">
                  সদস্যদের কখনোই অর্থ-তৈরি বা সভাপতির ক্ষমতা দেওয়া যাবে না। নিচের ঐচ্ছিক সুবিধাগুলো পরিবর্তন করুন।
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleResetMatrix}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-semibold text-[#47635A]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>নিরাপদ ডিফল্ট</span>
              </button>
              <button
                type="button"
                disabled={matrixSaving}
                onClick={() => void handleSaveMatrix()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{matrixSaving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {PERMISSION_MATRIX_ROLES.map((grp) => {
              const rMeta = ROLE_META[grp.role];
              const Icon = rMeta.icon;
              return (
                <article key={grp.role} className="list-card rounded-[20px] p-4 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full ${rMeta.circleBg} ${rMeta.circleText}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-bold text-[#10231C]">{rMeta.label}</h3>
                  </div>
                  <div className="divide-y divide-[#10231C]/8">
                    {grp.fields.map((f) => {
                      const checked = Boolean(matrix[grp.role]?.[f.key]);
                      return (
                        <label
                          key={f.key}
                          className="flex cursor-pointer items-center justify-between gap-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#10231C]">{f.label}</p>
                            <p className="text-[11px] text-[#47635A]">{f.hint}</p>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleMatrix(grp.role, f.key)}
                            className="h-5 w-5 shrink-0 accent-[#059669]"
                          />
                        </label>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Pre-approved Invites */}
      {activeTab === 'invites' && (
        <section className="space-y-3">
          {preApprovedList.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
                <MailPlus className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-bold text-[#10231C]">
                কোনো পূর্ব-যুক্ত ইমেইল নেই
              </p>
              <p className="mt-1 text-sm text-[#47635A]">
                আগে থেকে ইমেইল ও ভূমিকা যুক্ত করলে প্রথমবার যাচাইকৃত লগইনেই (যেমন Google) স্বয়ংক্রিয়ভাবে সেই ভূমিকা পেয়ে যাবে।
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {preApprovedList.map((invite) => {
              const meta = ROLE_META[invite.role] || ROLE_META[ClubRole.MEMBER];
              const RoleIcon = meta.icon;
              return (
                <article
                  key={invite.id}
                  className="list-card card-hover flex items-center justify-between gap-3 rounded-[22px] p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${meta.circleBg} ${meta.circleText}`}
                    >
                      <RoleIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      {invite.displayName && (
                        <p className="truncate text-base font-bold text-[#10231C]">
                          {invite.displayName}
                        </p>
                      )}
                      <p className="break-all text-sm font-medium text-[#10231C]">
                        {invite.email}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#47635A]">
                        নির্ধারিত ভূমিকা: {meta.label}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteInvite(invite.id)}
                    disabled={deletingInviteId === invite.id}
                    aria-label="মুছে ফেলুন"
                    className="tap-scale flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </article>
              );
            })}
            </div>
          )}
        </section>
      )}

      {/* Rejected Requests */}
      {activeTab === 'rejected' && (
        <section className="space-y-3">
          {rejectedUsers.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <p className="text-base font-bold text-[#10231C]">
                কোনো প্রত্যাখ্যাত অনুরোধ নেই
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {rejectedUsers.map((user) => {
              const selected = getSelectedRole(user.uid, getRequestedRoleFallback(user));
              const busy = busyUid === user.uid;
              return (
                <article key={user.uid} className="list-card card-hover rounded-[22px] p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                      <UserX className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-base font-bold text-[#10231C]">
                        {user.name}
                      </h2>
                      <p className="break-all text-sm text-[#47635A]">{user.email}</p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label
                        htmlFor={`reapprove-${user.uid}`}
                        className="mb-1 block text-xs font-semibold text-[#47635A]"
                      >
                        পুনরায় অনুমোদনের ভূমিকা
                      </label>
                      <select
                        id={`reapprove-${user.uid}`}
                        value={selected}
                        onChange={(e) => setSelectedRole(user.uid, e.target.value as ClubRole)}
                        disabled={busy}
                        className="min-h-[48px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
                      >
                        {ROLE_ORDER.filter((r) => r !== ClubRole.PRESIDENT).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_META[r].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleApprove(user)}
                      disabled={busy}
                      className="tap-scale flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      <span>অনুমোদন দিন</span>
                    </button>
                  </div>
                </article>
              );
            })}
            </div>
          )}
        </section>
      )}

      {/* Pre-Add Invite Bottom Sheet */}
      <BottomSheet
        open={inviteOpen}
        size="lg"
        onClose={() => {
          if (!inviteSaving) setInviteOpen(false);
        }}
        title="ইমেইল দিয়ে আগে থেকে যুক্ত করুন"
        subtitle="এই ইমেইল দিয়ে যাচাইকৃত লগইনে (যেমন Google) স্বয়ংক্রিয়ভাবে নির্ধারিত ভূমিকা পাবে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              disabled={inviteSaving}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="invite-form"
              disabled={inviteSaving}
              className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {inviteSaving ? 'যুক্ত হচ্ছে…' : 'যুক্ত করুন'}
            </button>
          </div>
        }
      >
        <form id="invite-form" onSubmit={handleSaveInvite} className="space-y-4" noValidate>
          {inviteError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {inviteError}
            </div>
          )}

          <div>
            <label htmlFor="invite-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল
            </label>
            <input
              id="invite-email"
              type="email"
              inputMode="email"
              maxLength={FIELD_LIMITS.EMAIL_MAX}
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="যেমন: karim@gmail.com"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          <div>
            <label htmlFor="invite-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              নাম (ঐচ্ছিক)
            </label>
            <input
              id="invite-name"
              type="text"
              maxLength={FIELD_LIMITS.NAME_MAX}
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="যেমন: মো. করিম ইসলাম"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          <div>
            <label htmlFor="invite-role" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ভূমিকা
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as ClubRole)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            >
              {ROLE_ORDER.filter((r) => r !== ClubRole.PRESIDENT).map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </select>
          </div>
        </form>
      </BottomSheet>

      {/* Role Assignment Confirmation Sheet (Reason + Single-Seat Check + Term Dates + Acting Post) */}
      <BottomSheet
        open={Boolean(roleModalTarget)}
        onClose={() => {
          if (!busyUid) setRoleModalTarget(null);
        }}
        title="পদবি নির্ধারণ ও পরিবর্তন"
        subtitle={
          roleModalTarget
            ? `${roleModalTarget.name} → ${ROLE_META[roleModalNext].label}`
            : ''
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={Boolean(busyUid)}
              onClick={() => setRoleModalTarget(null)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="role-change-form"
              disabled={Boolean(busyUid)}
              className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {busyUid ? 'সংরক্ষণ হচ্ছে…' : 'নিশ্চিত করুন ও নোটিশ দিন'}
            </button>
          </div>
        }
      >
        {roleModalTarget && (
          <form id="role-change-form" onSubmit={handleConfirmRoleChange} className="space-y-3.5">
            {roleModalError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                {roleModalError}
              </div>
            )}

            {currentRoleModalOccupant && (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-bold">এক পদে একজন সতর্কতা</p>
                  <p className="mt-0.5">
                    <strong>{ROLE_META[roleModalNext].label}</strong> পদে বর্তমানে{' '}
                    <strong>{currentRoleModalOccupant.name}</strong> ({currentRoleModalOccupant.email}) আছেন। নিশ্চিত করার আগে প্রয়োজনে পূর্বের দায়িত্বপ্রাপ্তকে পরিবর্তন করুন।
                  </p>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="role-change-reason" className="mb-1 block text-xs font-bold text-[#10231C]">
                পরিবর্তনের কারণ *
              </label>
              <textarea
                id="role-change-reason"
                required
                rows={3}
                value={roleModalReason}
                onChange={(e) => setRoleModalReason(e.target.value)}
                placeholder="যেমন: বার্ষিক সাধারণ সভার সিদ্ধান্ত অনুযায়ী দায়িত্ব প্রদান / অব্যাহতি"
                className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
                maxLength={400}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#47635A]">মেয়াদ শুরু</label>
                <BanglaDateInput
                  value={roleModalTermStart}
                  onChange={setRoleModalTermStart}
                  className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#47635A]">মেয়াদ শেষ (ঐচ্ছিক)</label>
                <BanglaDateInput
                  value={roleModalTermEnd}
                  onChange={setRoleModalTermEnd}
                  className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 space-y-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#10231C]">
                <input
                  type="checkbox"
                  checked={roleModalActing}
                  onChange={(e) => setRoleModalActing(e.target.checked)}
                  className="h-4 w-4 accent-[#059669]"
                />
                <span>ভারপ্রাপ্ত / অস্থায়ী পদবি</span>
              </label>
              {roleModalActing && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#47635A]">
                    ভারপ্রাপ্ত মেয়াদ শেষের তারিখ *
                  </label>
                  <BanglaDateInput
                    value={roleModalActingUntil}
                    onChange={setRoleModalActingUntil}
                    className="min-h-[42px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="role-election-ref" className="mb-1 block text-xs font-bold text-[#47635A]">
                নির্বাচন / সভার রেফারেন্স (ঐচ্ছিক)
              </label>
              <input
                id="role-election-ref"
                type="text"
                value={roleModalElectionRef}
                onChange={(e) => setRoleModalElectionRef(e.target.value)}
                placeholder="যেমন: ২০২৬ কমিটি নির্বাচন ফলাফল"
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
                maxLength={140}
              />
            </div>

            <p className="rounded-xl border border-emerald-200 bg-emerald-50/75 px-3 py-2 text-[11px] font-medium text-[#065F46]">
              সংরক্ষণের সাথে সাথে সংশ্লিষ্ট সদস্য ব্যক্তিগত নোটিফিকেশন পাবেন এবং ক্লাবের সব সদস্যের জন্য নোটিশ ও অডিট ইতিহাস প্রকাশিত হবে।
            </p>
          </form>
        )}
      </BottomSheet>

      {/* Presidency Transfer Confirmation Sheet */}
      <BottomSheet
        open={Boolean(transferTarget)}
        onClose={() => {
          if (!transferBusy) setTransferTarget(null);
        }}
        title="সভাপতির দায়িত্ব হস্তান্তর"
        subtitle="ক্লাবে সবসময় একজনই সভাপতি থাকবেন।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={transferBusy}
              onClick={() => setTransferTarget(null)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={transferBusy}
              onClick={() => void handleConfirmTransfer()}
              className="tap-scale min-h-[48px] rounded-2xl bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {transferBusy ? 'হস্তান্তর হচ্ছে…' : 'হস্তান্তর ও নোটিশ নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        {transferTarget && (
          <div className="space-y-3 text-sm leading-relaxed text-[#10231C]">
            <p>
              আপনি কি নিশ্চিতভাবে সভাপতির দায়িত্ব{' '}
              <strong>{transferTarget.name}</strong> ({transferTarget.email})-এর কাছে হস্তান্তর করতে চান?
            </p>
            <div>
              <label htmlFor="transfer-reason" className="mb-1 block text-xs font-bold text-[#10231C]">
                হস্তান্তরের কারণ *
              </label>
              <textarea
                id="transfer-reason"
                required
                rows={3}
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                placeholder="যেমন: মেয়াদ সমাপ্তি ও নতুন নির্বাচিত সভাপতির কাছে দায়িত্ব হস্তান্তর"
                className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
                maxLength={400}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A]">নতুন মেয়াদ শুরু</label>
              <BanglaDateInput
                value={transferTermStart}
                onChange={setTransferTermStart}
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              />
            </div>
            <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
              হস্তান্তর সম্পন্ন হলে আপনার ভূমিকা <strong>সদস্য</strong> হয়ে যাবে এবং ক্লাবের সব সদস্যের কাছে আনুষ্ঠানিক নোটিশ ও নোটিফিকেশন চলে যাবে।
            </p>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
