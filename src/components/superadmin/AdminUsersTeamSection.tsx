import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpDown,
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  MailCheck,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import { normalizeEmail } from '../../lib/errors';
import { formatTimeBnEn } from '../../lib/datetime';
import { BANGLA_MONTHS, toBanglaDigits } from '../../lib/format';
import { ROLE_META, ROLE_ORDER, isClubRole } from '../../lib/roles';
import type { UserProfile } from '../../types/club';
import {
  PLATFORM_ADMIN_ROLE_META,
  PLATFORM_ADMIN_ROLE_ORDER,
  maskEmail,
  maskPhone,
  type ClubMembership,
  type ClubRecord,
  type PlatformAdminRole,
  type SubscriptionPayment,
  type SuperAdminAuditLog,
  type SuperAdminEmailEntry,
} from '../../types/platform';
import { ADMIN_CARD_CLS, ADMIN_INPUT_CLS, AdminConfirmModal, AdminEmptyState } from './AdminUI';

interface AdminUsersTeamSectionProps {
  currentUid: string;
  currentEmail: string;
  callerRole: PlatformAdminRole;
  adminEmails: SuperAdminEmailEntry[];
  users: UserProfile[];
  clubs: ClubRecord[];
  memberships: ClubMembership[];
  payments: SubscriptionPayment[];
  auditLogs: SuperAdminAuditLog[];
  loadingAdmins: boolean;
  loadingUsers: boolean;
  readOnlyViewAs?: boolean;
  onWriteAudit: (
    action: string,
    targetType: SuperAdminAuditLog['targetType'],
    targetId: string,
    targetName: string,
    reason: string,
  ) => Promise<void>;
  onSendSelfVerification?: () => Promise<void>;
  onViewAsUser: (user: UserProfile) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

type StatusFilter = 'all' | 'active' | 'pending' | 'rejected' | 'suspended';
type VerifiedFilter = 'all' | 'verified' | 'unverified';
type SortKey = 'name' | 'email' | 'status' | 'joined';

const PAGE_SIZE = 15;

function getEffectiveAdminRole(entry: SuperAdminEmailEntry): PlatformAdminRole {
  if (entry.isOwner) return 'super_admin';
  if (entry.role && entry.role in PLATFORM_ADMIN_ROLE_META) return entry.role;
  return 'super_admin';
}

function getEffectiveUserStatus(u: UserProfile): 'active' | 'pending' | 'rejected' | 'suspended' {
  if (u.disabled) return 'suspended';
  if (u.status === 'rejected') return 'rejected';
  if (u.status === 'pending') return 'pending';
  return 'active';
}

const USER_STATUS_META: Record<
  'active' | 'pending' | 'rejected' | 'suspended',
  { label: string; badgeCls: string }
> = {
  active: {
    label: 'সক্রিয়',
    badgeCls:
      'bg-emerald-50 text-[#065F46] border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30',
  },
  pending: {
    label: 'অপেক্ষমাণ',
    badgeCls:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30',
  },
  rejected: {
    label: 'প্রত্যাখ্যাত',
    badgeCls:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30',
  },
  suspended: {
    label: 'স্থগিত',
    badgeCls:
      'bg-slate-200 text-slate-700 border-slate-300 dark:bg-white/10 dark:text-slate-300 dark:border-white/15',
  },
};

function formatBnDate(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`;
}

function formatBnDateTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

function isUserEmailVerified(u: UserProfile): boolean {
  const extra = u as UserProfile & { emailVerified?: boolean };
  if (typeof extra.emailVerified === 'boolean') return extra.emailVerified;
  return Boolean(u.email && u.status === 'approved');
}

export function AdminUsersTeamSection({
  currentUid,
  currentEmail,
  callerRole,
  adminEmails,
  users,
  clubs,
  memberships,
  payments,
  auditLogs,
  loadingAdmins,
  loadingUsers,
  readOnlyViewAs = false,
  onWriteAudit,
  onSendSelfVerification,
  onViewAsUser,
  onToast,
}: AdminUsersTeamSectionProps) {
  const canManageTeam = callerRole === 'super_admin' && !readOnlyViewAs;
  const myEmailLower = normalizeEmail(currentEmail);

  // Team form state
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<PlatformAdminRole>('support');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<SuperAdminEmailEntry | null>(null);
  const [teamBusyEmail, setTeamBusyEmail] = useState<string | null>(null);

  // Users filter/search/sort/pagination state
  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<VerifiedFilter>('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'name',
    dir: 'asc',
  });
  const [page, setPage] = useState(1);

  // Revealed contact map (masked by default; toggling reveal writes an audit entry)
  const [revealedUids, setRevealedUids] = useState<Record<string, boolean>>({});

  // Detail drawer state
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [userApps, setUserApps] = useState<
    Array<{ id: string; status: string; clubName: string; dateLabel: string }>
  >([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Suspend / unsuspend confirmation modal
  const [suspendTarget, setSuspendTarget] = useState<UserProfile | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  // Load applications history when opening a user detail drawer
  useEffect(() => {
    if (!selectedUser?.email) {
      setUserApps([]);
      return;
    }
    let active = true;
    setLoadingApps(true);
    const emailLower = normalizeEmail(selectedUser.email);
    void getDocs(
      query(collection(db, 'memberApplications'), where('email', '==', emailLower), limit(20)),
    )
      .then((snap) => {
        if (!active) return;
        const rows = snap.docs.map((d) => {
          const data = d.data() as {
            status?: string;
            createdAt?: Timestamp;
            createdMemberNumber?: string;
          };
          return {
            id: d.id,
            status: data.status || 'pending',
            clubName: data.createdMemberNumber ? `মূল ক্লাব (${data.createdMemberNumber})` : 'মূল ক্লাব',
            dateLabel: formatBnDate(data.createdAt),
          };
        });
        setUserApps(rows);
      })
      .catch(() => {
        if (active) setUserApps([]);
      })
      .finally(() => {
        if (active) setLoadingApps(false);
      });
    return () => {
      active = false;
    };
  }, [selectedUser]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1);
  }, [search, clubFilter, roleFilter, statusFilter, verifiedFilter, sort]);

  const statusCounts = useMemo(() => {
    const counts = { all: users.length, active: 0, pending: 0, rejected: 0, suspended: 0 };
    for (const u of users) {
      counts[getEffectiveUserStatus(u)] += 1;
    }
    return counts;
  }, [users]);

  const userMembershipsMap = useMemo(() => {
    const map = new Map<string, ClubMembership[]>();
    for (const m of memberships) {
      if (m.status !== 'active') continue;
      const list = map.get(m.uid) || [];
      list.push(m);
      map.set(m.uid, list);
    }
    return map;
  }, [memberships]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      const effStatus = getEffectiveUserStatus(u);
      if (statusFilter !== 'all' && effStatus !== statusFilter) return false;
      if (verifiedFilter !== 'all') {
        const verified = isUserEmailVerified(u);
        if (verifiedFilter === 'verified' && !verified) return false;
        if (verifiedFilter === 'unverified' && verified) return false;
      }
      const userMems = userMembershipsMap.get(u.uid) || [];
      if (clubFilter !== 'all') {
        const inOwner = clubFilter === 'banbaria-genius-student-club' && u.status === 'approved' && Boolean(u.role);
        const inMem = userMems.some((m) => m.clubId === clubFilter);
        if (!inOwner && !inMem) return false;
      }
      if (roleFilter !== 'all') {
        const ownerRoleMatch = u.role === roleFilter;
        const memRoleMatch = userMems.some((m) => m.role === roleFilter);
        if (!ownerRoleMatch && !memRoleMatch) return false;
      }
      if (!q) return true;
      const clubNames = userMems.map((m) => `${m.clubNameBn} ${m.clubSlug}`).join(' ').toLowerCase();
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        clubNames.includes(q)
      );
    });

    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sort.key === 'email') return (a.email || '').localeCompare(b.email || '') * dir;
      if (sort.key === 'status') {
        return (
          USER_STATUS_META[getEffectiveUserStatus(a)].label.localeCompare(
            USER_STATUS_META[getEffectiveUserStatus(b)].label,
            'bn',
          ) * dir
        );
      }
      if (sort.key === 'joined') {
        return ((a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0)) * dir;
      }
      return (a.name || '').localeCompare(b.name || '', 'bn') * dir;
    });
  }, [users, search, clubFilter, roleFilter, statusFilter, verifiedFilter, sort, userMembershipsMap]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageUsers = useMemo(
    () => filteredUsers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredUsers, safePage],
  );

  const toggleSort = (key: SortKey) => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    );
  };

  const handleToggleReveal = (u: UserProfile) => {
    const next = !revealedUids[u.uid];
    setRevealedUids((prev) => ({ ...prev, [u.uid]: next }));
    if (next) {
      void onWriteAudit(
        'যোগাযোগের তথ্য প্রদর্শন',
        'user',
        u.uid,
        u.name || maskEmail(u.email),
        'ইমেইল ও ফোন আনমাস্ক করা হয়েছে',
      ).catch(() => {});
    }
  };

  // Team mutations (strictly super_admin only)
  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageTeam) {
      onToast('error', 'শুধু সুপার অ্যাডমিন টিম সদস্য যোগ করতে পারেন।');
      return;
    }
    const cleanEmail = normalizeEmail(newEmail);
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      onToast('error', 'সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (adminEmails.some((a) => a.email === cleanEmail)) {
      onToast('error', 'এই ইমেইলটি ইতিমধ্যেই টিমে যুক্ত রয়েছে।');
      return;
    }
    setAddingAdmin(true);
    try {
      await setDoc(doc(db, 'superAdminEmails', cleanEmail), {
        email: cleanEmail,
        name: newName.trim().slice(0, 80) || PLATFORM_ADMIN_ROLE_META[newRole].label,
        role: newRole,
        active: true,
        isOwner: false,
        addedBy: myEmailLower || currentUid,
        lastActiveAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onWriteAudit(
        'টিম সদস্য যোগ',
        'admin',
        cleanEmail,
        newName.trim() || cleanEmail,
        `ভূমিকা: ${PLATFORM_ADMIN_ROLE_META[newRole].label}`,
      );
      setNewEmail('');
      setNewName('');
      setNewRole('support');
      onToast('success', `${maskEmail(cleanEmail)} (${PLATFORM_ADMIN_ROLE_META[newRole].label}) যুক্ত হয়েছে।`);
    } catch {
      onToast('error', 'টিম সদস্য যোগ করা যায়নি।');
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleRoleChange = async (entry: SuperAdminEmailEntry, nextRole: PlatformAdminRole) => {
    if (!canManageTeam || entry.isOwner || entry.email === myEmailLower) return;
    const prevRole = getEffectiveAdminRole(entry);
    if (prevRole === nextRole) return;
    setTeamBusyEmail(entry.email);
    try {
      await updateDoc(doc(db, 'superAdminEmails', entry.email), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      await onWriteAudit(
        'টিম ভূমিকা পরিবর্তন',
        'admin',
        entry.email,
        entry.name || entry.email,
        `আগে: ${PLATFORM_ADMIN_ROLE_META[prevRole].label} → পরে: ${PLATFORM_ADMIN_ROLE_META[nextRole].label}`,
      );
      onToast('success', `ভূমিকা "${PLATFORM_ADMIN_ROLE_META[nextRole].label}" করা হয়েছে।`);
    } catch {
      onToast('error', 'ভূমিকা পরিবর্তন করা যায়নি।');
    } finally {
      setTeamBusyEmail(null);
    }
  };

  const handleToggleAdminActive = async (entry: SuperAdminEmailEntry) => {
    if (!canManageTeam || entry.isOwner || entry.email === myEmailLower) return;
    const activeCount = adminEmails.filter((a) => a.active).length;
    if (entry.active && activeCount <= 1) {
      onToast('error', 'সর্বশেষ সক্রিয় অ্যাডমিনকে স্থগিত করা যাবে না।');
      return;
    }
    const nextActive = !entry.active;
    setTeamBusyEmail(entry.email);
    try {
      await updateDoc(doc(db, 'superAdminEmails', entry.email), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      await onWriteAudit(
        nextActive ? 'টিম সদস্য সক্রিয়' : 'টিম সদস্য স্থগিত',
        'admin',
        entry.email,
        entry.name || entry.email,
        nextActive ? 'অ্যাক্সেস চালু' : 'অ্যাক্সেস বন্ধ',
      );
      onToast('success', nextActive ? 'সদস্য সক্রিয় করা হয়েছে।' : 'সদস্য স্থগিত করা হয়েছে।');
    } catch {
      onToast('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    } finally {
      setTeamBusyEmail(null);
    }
  };

  const handleRemoveAdminConfirm = async () => {
    if (!canManageTeam || !removeTarget) return;
    setTeamBusyEmail(removeTarget.email);
    try {
      await deleteDoc(doc(db, 'superAdminEmails', removeTarget.email));
      await onWriteAudit(
        'টিম সদস্য অপসারণ',
        'admin',
        removeTarget.email,
        removeTarget.name || removeTarget.email,
        `ভূমিকা: ${PLATFORM_ADMIN_ROLE_META[getEffectiveAdminRole(removeTarget)].label}`,
      );
      onToast('success', `${removeTarget.name || maskEmail(removeTarget.email)} টিম থেকে সরানো হয়েছে।`);
      setRemoveTarget(null);
    } catch {
      onToast('error', 'টিম সদস্য সরানো যায়নি।');
    } finally {
      setTeamBusyEmail(null);
    }
  };

  // User detail actions
  const handlePasswordReset = async (u: UserProfile) => {
    if (readOnlyViewAs) {
      onToast('error', 'ভিউ-অ্যাজ মোডে এই কাজ করা যাবে না।');
      return;
    }
    if (!u.email) {
      onToast('error', 'এই ব্যবহারকারীর কোনো ইমেইল নেই।');
      return;
    }
    setActionBusy(true);
    try {
      await sendPasswordResetEmail(auth, u.email);
      await onWriteAudit(
        'পাসওয়ার্ড রিসেট ইমেইল',
        'user',
        u.uid,
        u.name || maskEmail(u.email),
        'রিসেট লিংক পাঠানো হয়েছে',
      );
      onToast('success', `${maskEmail(u.email)}-এ পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে।`);
    } catch {
      onToast('error', 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।');
    } finally {
      setActionBusy(false);
    }
  };

  const handleResendVerification = async (u: UserProfile) => {
    if (readOnlyViewAs) {
      onToast('error', 'ভিউ-অ্যাজ মোডে এই কাজ করা যাবে না।');
      return;
    }
    setActionBusy(true);
    try {
      if (u.uid === currentUid && onSendSelfVerification) {
        await onSendSelfVerification();
        onToast('success', 'যাচাইকরণ ইমেইল পাঠানো হয়েছে।');
      } else {
        await onWriteAudit(
          'ইমেইল যাচাইকরণ অনুরোধ',
          'user',
          u.uid,
          u.name || maskEmail(u.email),
          'ম্যানুয়াল যাচাইকরণ নির্দেশনা',
        );
        onToast(
          'success',
          'ব্যবহারকারীকে লগইন করে প্রোফাইল থেকে ইমেইল যাচাই করতে বলুন (অনুরোধ নথিভুক্ত হয়েছে)।',
        );
      }
    } catch {
      onToast('error', 'ইমেইল যাচাইকরণ পাঠানো যায়নি।');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSuspendConfirm = async () => {
    if (!suspendTarget || readOnlyViewAs) return;
    const nextDisabled = !suspendTarget.disabled;
    const reason = suspendReason.trim() || (nextDisabled ? 'অ্যাডমিন কর্তৃক স্থগিত' : 'পুনরায় সক্রিয়');
    setActionBusy(true);
    try {
      await updateDoc(doc(db, 'users', suspendTarget.uid), {
        disabled: nextDisabled,
        disabledReason: nextDisabled ? reason.slice(0, 300) : '',
        updatedAt: serverTimestamp(),
      });
      await onWriteAudit(
        nextDisabled ? 'ব্যবহারকারী স্থগিত' : 'ব্যবহারকারী সক্রিয়',
        'user',
        suspendTarget.uid,
        suspendTarget.name || maskEmail(suspendTarget.email),
        reason,
      );
      if (selectedUser?.uid === suspendTarget.uid) {
        setSelectedUser({ ...suspendTarget, disabled: nextDisabled, disabledReason: nextDisabled ? reason : '' });
      }
      onToast('success', nextDisabled ? 'ব্যবহারকারী স্থগিত হয়েছে।' : 'ব্যবহারকারী পুনরায় সক্রিয় হয়েছে।');
      setSuspendTarget(null);
      setSuspendReason('');
    } catch {
      onToast('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    } finally {
      setActionBusy(false);
    }
  };

  const selectedUserLogs = useMemo(() => {
    if (!selectedUser) return [];
    const emailLower = normalizeEmail(selectedUser.email || '');
    return auditLogs
      .filter(
        (l) =>
          l.targetId === selectedUser.uid ||
          (emailLower && normalizeEmail(l.adminEmail || '') === emailLower),
      )
      .slice(0, 12);
  }, [selectedUser, auditLogs]);

  const selectedUserPayments = useMemo(() => {
    if (!selectedUser) return [];
    return payments.filter((p) => p.presidentUid === selectedUser.uid);
  }, [selectedUser, payments]);

  return (
    <div className="space-y-5">
      {/* Platform Admin Team */}
      <section className={`${ADMIN_CARD_CLS} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
            <ShieldCheck className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
            <span>প্ল্যাটফর্ম টিম ({toBanglaDigits(adminEmails.length)})</span>
          </h2>
          {!canManageTeam && (
            <span className="rounded-md border border-[#10231C]/12 bg-[#F4F7F6] px-2 py-0.5 text-[11px] font-semibold text-[#47635A] dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              শুধু সুপার অ্যাডমিন পরিবর্তন করতে পারবেন
            </span>
          )}
        </div>

        {canManageTeam && (
          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="ইমেইল ঠিকানা"
              className={`${ADMIN_INPUT_CLS} !text-xs`}
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="নাম"
              className={`${ADMIN_INPUT_CLS} !text-xs`}
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as PlatformAdminRole)}
              className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
              aria-label="ভূমিকা নির্বাচন"
            >
              {PLATFORM_ADMIN_ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {PLATFORM_ADMIN_ROLE_META[r].label} — {PLATFORM_ADMIN_ROLE_META[r].scope}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={addingAdmin}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              <span>{addingAdmin ? 'যোগ হচ্ছে…' : 'সদস্য যোগ করুন'}</span>
            </button>
          </form>
        )}

        {loadingAdmins ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-[#10231C]/5 dark:bg-white/5" />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-[#10231C]/8 dark:divide-white/8">
            {adminEmails.map((entry) => {
              const role = getEffectiveAdminRole(entry);
              const meta = PLATFORM_ADMIN_ROLE_META[role];
              const isSelf = entry.email === myEmailLower;
              const locked = entry.isOwner || isSelf || !canManageTeam;
              const busy = teamBusyEmail === entry.email;

              return (
                <div
                  key={entry.email}
                  className="flex flex-col gap-2.5 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">
                        {entry.name || meta.label}
                      </p>
                      <span className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${meta.badgeCls}`}>
                        {meta.label}
                      </span>
                      {entry.isOwner && (
                        <span className="rounded-md bg-[#065F46] px-2 py-0.5 text-[10.5px] font-bold text-white dark:bg-emerald-500 dark:text-[#052019]">
                          মালিক
                        </span>
                      )}
                      {!entry.active && (
                        <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
                          স্থগিত
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[#47635A] dark:text-slate-400">
                      {maskEmail(entry.email)} · সর্বশেষ সক্রিয়: {formatBnDateTime(entry.lastActiveAt || entry.updatedAt)}
                    </p>
                  </div>

                  {!locked && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={role}
                        disabled={busy}
                        onChange={(e) => void handleRoleChange(entry, e.target.value as PlatformAdminRole)}
                        aria-label="ভূমিকা পরিবর্তন"
                        className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-semibold text-[#10231C] dark:border-white/12 dark:bg-[#07121B] dark:text-slate-200"
                      >
                        {PLATFORM_ADMIN_ROLE_ORDER.map((r) => (
                          <option key={r} value={r}>
                            {PLATFORM_ADMIN_ROLE_META[r].label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleAdminActive(entry)}
                        className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold disabled:opacity-50 ${
                          entry.active
                            ? 'bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-200'
                            : 'bg-emerald-50 text-[#065F46] hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-200'
                        }`}
                      >
                        {entry.active ? 'স্থগিত' : 'সক্রিয়'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setRemoveTarget(entry)}
                        aria-label={`${entry.name || entry.email} অপসারণ`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>সরান</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Users Section */}
      <section className="space-y-3">
        {/* Real clickable count filter chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'সব', statusCounts.all],
              ['active', 'সক্রিয়', statusCounts.active],
              ['pending', 'অপেক্ষমাণ', statusCounts.pending],
              ['rejected', 'প্রত্যাখ্যাত', statusCounts.rejected],
              ['suspended', 'স্থগিত', statusCounts.suspended],
            ] as Array<[StatusFilter, string, number]>
          )
            .filter(([key, , count]) => key === 'all' || count > 0 || statusFilter === key)
            .map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                  statusFilter === key
                    ? 'border-[#064E3B] bg-[#064E3B] text-white dark:border-emerald-500 dark:bg-emerald-600'
                    : 'border-[#10231C]/12 bg-white text-[#47635A] hover:border-[#059669]/30 dark:border-white/10 dark:bg-[#0B1722] dark:text-slate-300'
                }`}
              >
                <span>{label}</span>
                <span className="tabular-nums opacity-80">({toBanglaDigits(count)})</span>
              </button>
            ))}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম, ইমেইল, ফোন বা ক্লাব খুঁজুন"
              className={`${ADMIN_INPUT_CLS} !pl-9 !text-xs`}
            />
          </div>
          <select
            value={clubFilter}
            onChange={(e) => setClubFilter(e.target.value)}
            className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
            aria-label="ক্লাব ফিল্টার"
          >
            <option value="all">সব ক্লাব</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameBn}
              </option>
            ))}
          </select>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
            aria-label="ভূমিকা ফিল্টার"
          >
            <option value="all">সব ভূমিকা</option>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].label}
              </option>
            ))}
          </select>
          <select
            value={verifiedFilter}
            onChange={(e) => setVerifiedFilter(e.target.value as VerifiedFilter)}
            className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
            aria-label="ইমেইল যাচাই ফিল্টার"
          >
            <option value="all">ইমেইল যাচাই: সব</option>
            <option value="verified">যাচাইকৃত</option>
            <option value="unverified">অযাচাইকৃত</option>
          </select>
        </div>

        {loadingUsers ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-[#10231C]/5 dark:bg-white/5" />
            ))}
          </div>
        ) : pageUsers.length === 0 ? (
          <AdminEmptyState
            icon={Users}
            title="কোনো ব্যবহারকারী পাওয়া যায়নি"
            action={
              search || clubFilter !== 'all' || roleFilter !== 'all' || statusFilter !== 'all' || verifiedFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setClubFilter('all');
                    setRoleFilter('all');
                    setStatusFilter('all');
                    setVerifiedFilter('all');
                  }}
                  className="text-xs font-bold text-[#059669] hover:underline"
                >
                  ফিল্টার মুছুন
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className={`${ADMIN_CARD_CLS} hidden overflow-x-auto md:block`}>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#10231C]/10 text-[#47635A] dark:border-white/10 dark:text-slate-300">
                  <tr>
                    <th className="p-3">
                      <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-[#065F46]">
                        নাম <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="p-3">
                      <button type="button" onClick={() => toggleSort('email')} className="inline-flex items-center gap-1 hover:text-[#065F46]">
                        যোগাযোগ <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="p-3">ক্লাব ও ভূমিকা</th>
                    <th className="p-3">
                      <button type="button" onClick={() => toggleSort('status')} className="inline-flex items-center gap-1 hover:text-[#065F46]">
                        অবস্থা <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="p-3">
                      <button type="button" onClick={() => toggleSort('joined')} className="inline-flex items-center gap-1 hover:text-[#065F46]">
                        যোগদান <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="p-3 text-right">বিস্তারিত</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/6">
                  {pageUsers.map((u) => {
                    const effStatus = getEffectiveUserStatus(u);
                    const sMeta = USER_STATUS_META[effStatus];
                    const revealed = Boolean(revealedUids[u.uid]);
                    const userMems = userMembershipsMap.get(u.uid) || [];
                    const clubTags: string[] = [];
                    if (u.status === 'approved' && u.role) {
                      clubTags.push(`মূল ক্লাব · ${isClubRole(u.role) ? ROLE_META[u.role].label : u.role}`);
                    }
                    for (const m of userMems) {
                      clubTags.push(`${m.clubNameBn} · ${isClubRole(m.role) ? ROLE_META[m.role].label : m.role}`);
                    }

                    return (
                      <tr key={u.uid} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                        <td className="p-3">
                          <p className="font-bold text-[#10231C] dark:text-white">{u.name || '—'}</p>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <div className="min-w-0 text-[#47635A] dark:text-slate-300">
                              <p className="truncate">{revealed ? u.email || '—' : maskEmail(u.email || '')}</p>
                              {u.phone && (
                                <p className="truncate text-[11px] tabular-nums">
                                  {revealed ? u.phone : maskPhone(u.phone)}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleReveal(u)}
                              aria-label={revealed ? 'যোগাযোগ লুকান' : 'যোগাযোগ দেখান'}
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#47635A] hover:bg-[#10231C]/6 dark:text-slate-400 dark:hover:bg-white/10"
                            >
                              {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </td>
                        <td className="p-3 text-[#47635A] dark:text-slate-300">
                          {clubTags.length > 0 ? clubTags.join(', ') : '—'}
                        </td>
                        <td className="p-3">
                          <span className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${sMeta.badgeCls}`}>
                            {sMeta.label}
                          </span>
                        </td>
                        <td className="p-3 tabular-nums text-[#47635A] dark:text-slate-400">
                          {formatBnDate(u.createdAt)}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedUser(u)}
                            className="min-h-[32px] rounded-lg border border-[#10231C]/12 bg-white px-3 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
                          >
                            খুলুন
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="grid grid-cols-1 gap-2.5 md:hidden">
              {pageUsers.map((u) => {
                const effStatus = getEffectiveUserStatus(u);
                const sMeta = USER_STATUS_META[effStatus];
                const revealed = Boolean(revealedUids[u.uid]);
                const userMems = userMembershipsMap.get(u.uid) || [];
                const clubTags: string[] = [];
                if (u.status === 'approved' && u.role) {
                  clubTags.push(`মূল ক্লাব (${isClubRole(u.role) ? ROLE_META[u.role].label : u.role})`);
                }
                for (const m of userMems) {
                  clubTags.push(`${m.clubNameBn} (${isClubRole(m.role) ? ROLE_META[m.role].label : m.role})`);
                }
                return (
                  <article key={u.uid} className={`${ADMIN_CARD_CLS} space-y-2.5 p-3.5 text-xs`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">{u.name || '—'}</p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#47635A] dark:text-slate-400">
                          <span className="truncate">{revealed ? u.email || '—' : maskEmail(u.email || '')}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleReveal(u)}
                            aria-label={revealed ? 'যোগাযোগ লুকান' : 'যোগাযোগ দেখান'}
                            className="shrink-0 p-1"
                          >
                            {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                        {u.phone && (
                          <p className="text-[11px] tabular-nums text-[#47635A] dark:text-slate-400">
                            {revealed ? u.phone : maskPhone(u.phone)}
                          </p>
                        )}
                      </div>
                      <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${sMeta.badgeCls}`}>
                        {sMeta.label}
                      </span>
                    </div>
                    {clubTags.length > 0 && (
                      <p className="text-[11px] text-[#47635A] dark:text-slate-300">{clubTags.join(', ')}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedUser(u)}
                      className="min-h-[36px] w-full rounded-xl border border-[#10231C]/12 bg-[#F6FAF8] text-xs font-bold text-[#065F46] dark:border-white/10 dark:bg-white/5 dark:text-emerald-300"
                    >
                      বিস্তারিত দেখুন
                    </button>
                  </article>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <p className="tabular-nums text-[#47635A] dark:text-slate-400">
                  পৃষ্ঠা {toBanglaDigits(safePage)} / {toBanglaDigits(totalPages)} · মোট {toBanglaDigits(filteredUsers.length)}
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-3 font-semibold text-[#10231C] disabled:opacity-40 dark:border-white/12 dark:bg-[#0B1722] dark:text-slate-200"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    আগের
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-3 font-semibold text-[#10231C] disabled:opacity-40 dark:border-white/12 dark:bg-[#0B1722] dark:text-slate-200"
                  >
                    পরের
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* User Detail Drawer */}
      {selectedUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-[#10231C]/10 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#0B1722]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#10231C]/8 pb-3 dark:border-white/10">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-base font-bold text-[#072B22] dark:text-white">
                    {selectedUser.name || '—'}
                  </h3>
                  <span className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${USER_STATUS_META[getEffectiveUserStatus(selectedUser)].badgeCls}`}>
                    {USER_STATUS_META[getEffectiveUserStatus(selectedUser)].label}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-[#47635A] dark:text-slate-300">
                  <span className="truncate">
                    {revealedUids[selectedUser.uid]
                      ? selectedUser.email || '—'
                      : maskEmail(selectedUser.email || '')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleReveal(selectedUser)}
                    className="inline-flex items-center gap-1 font-semibold text-[#059669]"
                  >
                    {revealedUids[selectedUser.uid] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{revealedUids[selectedUser.uid] ? 'লুকান' : 'দেখান'}</span>
                  </button>
                </div>
                {selectedUser.phone && (
                  <p className="text-xs tabular-nums text-[#47635A] dark:text-slate-400">
                    ফোন: {revealedUids[selectedUser.uid] ? selectedUser.phone : maskPhone(selectedUser.phone)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 py-4 text-xs">
              {/* Dates & Verification */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#F6FAF8] p-3 dark:bg-white/[0.04]">
                  <p className="text-[11px] text-[#47635A] dark:text-slate-400">যোগদান</p>
                  <p className="mt-0.5 font-bold tabular-nums text-[#10231C] dark:text-white">
                    {formatBnDate(selectedUser.createdAt)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6FAF8] p-3 dark:bg-white/[0.04]">
                  <p className="text-[11px] text-[#47635A] dark:text-slate-400">সর্বশেষ আপডেট / লগইন</p>
                  <p className="mt-0.5 font-bold tabular-nums text-[#10231C] dark:text-white">
                    {formatBnDateTime(selectedUser.updatedAt)}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={actionBusy || readOnlyViewAs}
                  onClick={() => void handlePasswordReset(selectedUser)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 font-bold text-[#10231C] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#059669]" />
                  <span>পাসওয়ার্ড রিসেট</span>
                </button>
                <button
                  type="button"
                  disabled={actionBusy || readOnlyViewAs}
                  onClick={() => void handleResendVerification(selectedUser)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 font-bold text-[#10231C] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100"
                >
                  <MailCheck className="h-3.5 w-3.5 text-[#059669]" />
                  <span>ইমেইল যাচাইকরণ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onViewAsUser(selectedUser);
                    setSelectedUser(null);
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-amber-50 px-3 font-bold text-amber-900 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-200"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>হিসেবে দেখুন (রিড-অনলি)</span>
                </button>
                {selectedUser.uid !== currentUid && (
                  <button
                    type="button"
                    disabled={actionBusy || readOnlyViewAs}
                    onClick={() => {
                      setSuspendTarget(selectedUser);
                      setSuspendReason('');
                    }}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 font-bold disabled:opacity-50 ${
                      selectedUser.disabled
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-rose-600 text-white hover:bg-rose-700'
                    }`}
                  >
                    {selectedUser.disabled ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>পুনরায় সক্রিয়</span>
                      </>
                    ) : (
                      <>
                        <UserX className="h-3.5 w-3.5" />
                        <span>স্থগিত করুন</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Clubs & Roles */}
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 font-bold text-[#072B22] dark:text-white">
                  <Building2 className="h-3.5 w-3.5 text-[#059669]" />
                  <span>ক্লাব ও ভূমিকা</span>
                </h4>
                <div className="space-y-1.5">
                  {selectedUser.status === 'approved' && selectedUser.role && (
                    <div className="flex items-center justify-between rounded-xl border border-[#10231C]/8 px-3 py-2 dark:border-white/10">
                      <span className="font-semibold text-[#10231C] dark:text-white">মূল ক্লাব</span>
                      <span className="text-[#47635A] dark:text-slate-300">
                        {isClubRole(selectedUser.role) ? ROLE_META[selectedUser.role].label : selectedUser.role}
                      </span>
                    </div>
                  )}
                  {(userMembershipsMap.get(selectedUser.uid) || []).map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/8 px-3 py-2 dark:border-white/10"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#10231C] dark:text-white">{m.clubNameBn}</p>
                        {m.memberNumber && (
                          <p className="text-[11px] tabular-nums text-[#47635A] dark:text-slate-400">{m.memberNumber}</p>
                        )}
                      </div>
                      <span className="shrink-0 text-[#47635A] dark:text-slate-300">
                        {isClubRole(m.role) ? ROLE_META[m.role].label : m.role}
                      </span>
                    </div>
                  ))}
                  {!(selectedUser.status === 'approved' && selectedUser.role) &&
                    (userMembershipsMap.get(selectedUser.uid) || []).length === 0 && (
                      <p className="text-[#47635A] dark:text-slate-400">কোনো সক্রিয় ক্লাব নেই।</p>
                    )}
                </div>
              </div>

              {/* Applications History */}
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 font-bold text-[#072B22] dark:text-white">
                  <FileText className="h-3.5 w-3.5 text-[#059669]" />
                  <span>আবেদনের ইতিহাস</span>
                </h4>
                {loadingApps ? (
                  <p className="text-[#47635A] dark:text-slate-400">লোড হচ্ছে…</p>
                ) : userApps.length === 0 ? (
                  <p className="text-[#47635A] dark:text-slate-400">কোনো আবেদন পাওয়া যায়নি।</p>
                ) : (
                  <div className="space-y-1.5">
                    {userApps.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-xl border border-[#10231C]/8 px-3 py-2 dark:border-white/10"
                      >
                        <span className="text-[#10231C] dark:text-white">{a.clubName}</span>
                        <span className="text-[11px] text-[#47635A] dark:text-slate-400">
                          {a.status === 'approved' ? 'অনুমোদিত' : a.status === 'rejected' ? 'বাতিল' : 'অপেক্ষমাণ'} · {a.dateLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payments */}
              {selectedUserPayments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="flex items-center gap-1.5 font-bold text-[#072B22] dark:text-white">
                    <CreditCard className="h-3.5 w-3.5 text-[#059669]" />
                    <span>পেমেন্ট ইতিহাস</span>
                  </h4>
                  <div className="space-y-1.5">
                    {selectedUserPayments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-[#10231C]/8 px-3 py-2 dark:border-white/10"
                      >
                        <span className="text-[#10231C] dark:text-white">{p.clubNameBn} · {p.planName}</span>
                        <span className="tabular-nums font-bold text-[#065F46] dark:text-emerald-300">
                          ৳{toBanglaDigits(p.amount)} ({p.status})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Activity / Login History */}
              <div className="space-y-2">
                <h4 className="font-bold text-[#072B22] dark:text-white">লগইন ও কার্যক্রম ইতিহাস</h4>
                {selectedUserLogs.length === 0 ? (
                  <p className="text-[#47635A] dark:text-slate-400">কোনো সাম্প্রতিক রেকর্ড নেই।</p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedUserLogs.map((l) => (
                      <div
                        key={l.id}
                        className="rounded-xl bg-[#F6FAF8] px-3 py-2 dark:bg-white/[0.03]"
                      >
                        <p className="font-semibold text-[#10231C] dark:text-white">{l.action}</p>
                        <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                          {formatBnDateTime(l.createdAt)} · {l.reason || '—'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Remove Admin Modal */}
      <AdminConfirmModal
        open={Boolean(removeTarget)}
        title="টিম সদস্য অপসারণ"
        message={`আপনি কি নিশ্চিতভাবে ${removeTarget?.name || maskEmail(removeTarget?.email || '')} (${removeTarget ? maskEmail(removeTarget.email) : ''})-কে প্ল্যাটফর্ম টিম থেকে সরাতে চান?`}
        confirmText="অপসারণ করুন"
        tone="danger"
        busy={Boolean(removeTarget && teamBusyEmail === removeTarget.email)}
        onConfirm={() => void handleRemoveAdminConfirm()}
        onCancel={() => setRemoveTarget(null)}
      />

      {/* Confirm Suspend/Unsuspend User Modal */}
      {suspendTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => !actionBusy && setSuspendTarget(null)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#10231C]/12 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#072B22] dark:text-white">
              {suspendTarget.disabled
                ? `${suspendTarget.name || 'ব্যবহারকারী'} পুনরায় সক্রিয় করুন`
                : `${suspendTarget.name || 'ব্যবহারকারী'} স্থগিত করুন`}
            </h3>
            <p className="text-xs text-[#47635A] dark:text-slate-300">
              {maskEmail(suspendTarget.email || '')}
            </p>
            <textarea
              rows={2}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="কারণ লিখুন (অডিট লগে সংরক্ষিত হবে)"
              className={`${ADMIN_INPUT_CLS} py-2.5`}
              maxLength={300}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setSuspendTarget(null)}
                className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:bg-white/5 dark:text-slate-200"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleSuspendConfirm()}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-bold text-white disabled:opacity-60 ${
                  suspendTarget.disabled ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionBusy ? 'হচ্ছে…' : suspendTarget.disabled ? 'সক্রিয় করুন' : 'স্থগিত নিশ্চিত'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
