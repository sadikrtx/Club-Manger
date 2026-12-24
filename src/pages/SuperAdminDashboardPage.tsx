import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { BrandMark } from '../components/BrandMark';
import { LoginSecuritySection } from '../components/LoginSecuritySection';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { normalizeEmail } from '../lib/errors';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import {
  compressImageToDataUrl,
  compressOgImageToDataUrl,
  generateFaviconFromLogo,
} from '../lib/image';
import { ROLE_META, isClubRole } from '../lib/roles';
import {
  type BroadcastSegment,
  CLUB_TYPE_LABELS,
  type ClubMembership,
  type ClubRecord,
  DEFAULT_PLATFORM_SETTINGS,
  OWNER_CLUB_ID,
  type PlatformBroadcast,
  type PlatformSettings,
  SUBSCRIPTION_STATUS_LABELS,
  type SubscriptionPayment,
  type SubscriptionPlan,
  type SuperAdminAuditLog,
  type SuperAdminEmailEntry,
  getDaysRemaining,
  getEffectiveClubStatus,
  maskEmail,
} from '../types/platform';
import type { UserProfile } from '../types/club';

type AdminTab =
  | 'dashboard'
  | 'clubs'
  | 'users'
  | 'plans'
  | 'payments'
  | 'broadcast'
  | 'settings'
  | 'security';

const PAYMENT_STATUS_BN: Record<string, string> = {
  confirmed: 'নিশ্চিত',
  pending: 'অপেক্ষমাণ',
  cancelled: 'বাতিল',
  failed: 'ব্যর্থ',
  refunded: 'ফেরত',
};

const PROVIDER_BN: Record<string, string> = {
  manual: 'ম্যানুয়াল',
  payverify: 'PayVerify',
};

function formatBnDate(ts?: Timestamp | null): string {
  if (!ts?.toDate) return '—';
  const d = ts.toDate();
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export function SuperAdminDashboardPage() {
  const { firebaseUser, logout } = useAuth();
  const {
    platformSettings,
    platformLogoUrl,
    platformOgImageUrl,
    platformFaviconUrl,
    plans,
    isSuperAdmin,
    superAdminBootstrap,
    superAdminReady,
    ensureDefaultPlansSeeded,
    ensureOwnerClubMigrated,
  } = usePlatform();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Real platform collections
  const [clubs, setClubs] = useState<ClubRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [broadcasts, setBroadcasts] = useState<PlatformBroadcast[]>([]);
  const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLog[]>([]);
  const [adminEmails, setAdminEmails] = useState<SuperAdminEmailEntry[]>([]);

  // Filters & search
  const [clubSearch, setClubSearch] = useState('');
  const [clubFilter, setClubFilter] = useState<'all' | 'active' | 'trial' | 'expired' | 'suspended'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [paymentSearch, setPaymentSearch] = useState('');

  // User disable modal
  const [disableTarget, setDisableTarget] = useState<UserProfile | null>(null);
  const [disableReason, setDisableReason] = useState('');

  // Add Super Admin staff form
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');

  // Club 360 View modal (summary ONLY — no fund balances, no chat, no private member data!)
  const [selectedClub, setSelectedClub] = useState<ClubRecord | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [clubPrivateNote, setClubPrivateNote] = useState('');
  const [extendDays, setExtendDays] = useState('30');
  const [newClubPlanId, setNewClubPlanId] = useState('');

  // Plan editor
  const [editingPlan, setEditingPlan] = useState<Partial<SubscriptionPlan> | null>(null);

  // Manual payment activation modal
  const [manualPayOpen, setManualPayOpen] = useState(false);
  const [manualClubId, setManualClubId] = useState('');
  const [manualPlanId, setManualPlanId] = useState('standard');
  const [manualCycle, setManualCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [manualReason, setManualReason] = useState('');

  // Broadcast form
  const [bcTitle, setBcTitle] = useState('');
  const [bcMessage, setBcMessage] = useState('');
  const [bcSegment, setBcSegment] = useState<BroadcastSegment>('all');
  const [bcPlanId, setBcPlanId] = useState('standard');

  // App Settings draft
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [landingUnlock, setLandingUnlock] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const ogInputRef = useRef<HTMLInputElement>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4500);
  };

  useEffect(() => {
    setSettingsDraft(platformSettings);
  }, [platformSettings]);

  // Guard: refuse non-Super-Admins immediately
  useEffect(() => {
    if (superAdminReady && (!firebaseUser || !isSuperAdmin)) {
      navigate('/admin-login', { replace: true });
    }
  }, [superAdminReady, firebaseUser, isSuperAdmin, navigate]);

  // Seed Banbaria club record & default plans safely (idempotent)
  useEffect(() => {
    if (!isSuperAdmin) return;
    void ensureDefaultPlansSeeded();
    void ensureOwnerClubMigrated();
  }, [isSuperAdmin, ensureDefaultPlansSeeded, ensureOwnerClubMigrated]);

  // Live Super Admin listeners (real data only!)
  useEffect(() => {
    if (!isSuperAdmin) return;

    const uClubs = onSnapshot(
      query(collection(db, 'clubs'), limit(300)),
      (snap) => {
        setClubs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubRecord, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setClubs([]),
    );

    const uUsers = onSnapshot(
      query(collection(db, 'users'), limit(400)),
      (snap) => {
        setUsers(snap.docs.map((d) => d.data() as UserProfile));
      },
      () => setUsers([]),
    );

    const uMem = onSnapshot(
      query(collection(db, 'clubMemberships'), limit(500)),
      (snap) => {
        setMemberships(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) })),
        );
      },
      () => setMemberships([]),
    );

    const uPay = onSnapshot(
      query(collection(db, 'subscriptionPayments'), limit(300)),
      (snap) => {
        setPayments(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPayment, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setPayments([]),
    );

    const uBc = onSnapshot(
      query(collection(db, 'broadcasts'), limit(100)),
      (snap) => {
        setBroadcasts(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformBroadcast, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setBroadcasts([]),
    );

    const uAudit = onSnapshot(
      query(collection(db, 'superAdminAuditLogs'), limit(150)),
      (snap) => {
        setAuditLogs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SuperAdminAuditLog, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setAuditLogs([]),
    );

    const uAdmins = onSnapshot(
      query(collection(db, 'superAdminEmails'), limit(50)),
      (snap) => {
        setAdminEmails(
          snap.docs
            .map((d) => ({ ...(d.data() as SuperAdminEmailEntry), email: d.id }))
            .sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0)),
        );
      },
      () => setAdminEmails([]),
    );

    return () => {
      uClubs();
      uUsers();
      uMem();
      uPay();
      uBc();
      uAudit();
      uAdmins();
    };
  }, [isSuperAdmin]);

  const writeAudit = async (
    action: string,
    targetType: SuperAdminAuditLog['targetType'],
    targetId: string,
    targetName: string,
    reason: string,
  ) => {
    if (!firebaseUser) return;
    const ref = doc(collection(db, 'superAdminAuditLogs'));
    await setDoc(ref, {
      id: ref.id,
      adminUid: firebaseUser.uid,
      adminName: firebaseUser.displayName || 'Super Admin',
      adminEmail: firebaseUser.email || '',
      action,
      targetType,
      targetId,
      targetName,
      reason: reason.trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });
  };

  // Real aggregated dashboard metrics (zero fake numbers!)
  const metrics = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    let activeCount = 0;
    let trialCount = 0;
    let expiredCount = 0;
    let suspendedCount = 0;
    let lifetimeCount = 0;
    let newThisMonth = 0;
    let totalMembers = 0;
    const expiringIn7: ClubRecord[] = [];

    for (const c of clubs) {
      const st = getEffectiveClubStatus(c);
      if (st === 'active') activeCount++;
      else if (st === 'trial') trialCount++;
      else if (st === 'expired') expiredCount++;
      else if (st === 'suspended') suspendedCount++;
      else if (st === 'lifetime_free') lifetimeCount++;

      totalMembers += Number(c.memberCount || 0);
      if ((c.createdAt?.toMillis?.() ?? 0) >= monthStart) newThisMonth++;

      const days = getDaysRemaining(c);
      if (days !== null && days >= 0 && days <= 7 && st !== 'suspended') {
        expiringIn7.push(c);
      }
    }

    const confirmedPayments = payments.filter((p) => p.status === 'confirmed');
    const totalIncome = confirmedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const monthIncome = confirmedPayments
      .filter((p) => (p.confirmedAt?.toMillis?.() ?? p.createdAt?.toMillis?.() ?? 0) >= monthStart)
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingPayments = payments.filter((p) => p.status === 'pending').length;
    const newUsersThisMonth = users.filter((u) => (u.createdAt?.toMillis?.() ?? 0) >= monthStart).length;
    const recentClubs = clubs.slice(0, 5);
    const recentUsers = [...users]
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      .slice(0, 5);

    return {
      totalClubs: clubs.length,
      totalUsers: users.length,
      newUsersThisMonth,
      activeCount,
      trialCount,
      expiredCount,
      suspendedCount,
      lifetimeCount,
      newThisMonth,
      totalMembers,
      totalIncome,
      monthIncome,
      pendingPayments,
      expiringIn7,
      recentClubs,
      recentUsers,
    };
  }, [clubs, users, payments]);

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return clubs.filter((c) => {
      const st = getEffectiveClubStatus(c);
      if (clubFilter === 'active' && st !== 'active' && st !== 'lifetime_free') return false;
      if (clubFilter === 'trial' && st !== 'trial') return false;
      if (clubFilter === 'expired' && st !== 'expired') return false;
      if (clubFilter === 'suspended' && st !== 'suspended') return false;
      if (!q) return true;
      return (
        c.nameBn.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.presidentName.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
      );
    });
  }, [clubs, clubFilter, clubSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        p.clubNameBn.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q) ||
        (p.manualReason || '').toLowerCase().includes(q),
    );
  }, [payments, paymentSearch]);

  if (!superAdminReady || !isSuperAdmin) {
    return null;
  }

  // Club actions
  const handleToggleSuspend = async (club: ClubRecord) => {
    if (club.isOwnerClub || club.id === OWNER_CLUB_ID) {
      notify('error', 'মালিকের নিজস্ব ক্লাব স্থগিত করা যাবে না।');
      return;
    }
    const nextSuspended = !club.suspended;
    if (nextSuspended && !actionReason.trim()) {
      notify('error', 'ক্লাব স্থগিত করতে অবশ্যই কারণ লিখুন।');
      return;
    }
    const reason = actionReason.trim() || 'পুনরায় সক্রিয়';
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        suspended: nextSuspended,
        suspendReason: nextSuspended ? reason : '',
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        nextSuspended ? 'ক্লাব স্থগিত' : 'ক্লাব পুনরায় সক্রিয়',
        'club',
        club.id,
        club.nameBn,
        reason,
      );
      setSelectedClub((prev) =>
        prev?.id === club.id
          ? { ...prev, suspended: nextSuspended, suspendReason: nextSuspended ? reason : '' }
          : prev,
      );
      setActionReason('');
      notify('success', nextSuspended ? 'ক্লাব স্থগিত হয়েছে (ডেটা সংরক্ষিত)।' : 'ক্লাব সক্রিয় হয়েছে।');
    } catch {
      notify('error', 'ক্লাব অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleToggleLifetimeFree = async (club: ClubRecord) => {
    const next = !club.lifetimeFree;
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        lifetimeFree: next,
        subscriptionStatus: next ? 'lifetime_free' : 'trial',
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        next ? 'আজীবন ফ্রি চালু' : 'আজীবন ফ্রি বন্ধ',
        'club',
        club.id,
        club.nameBn,
        actionReason.trim() || 'মালিকের সিদ্ধান্ত',
      );
      setSelectedClub((prev) =>
        prev?.id === club.id ? { ...prev, lifetimeFree: next } : prev,
      );
      notify('success', 'আজীবন ফ্রি অবস্থা হালনাগাদ হয়েছে।');
    } catch {
      notify('error', 'আপডেট করা যায়নি।');
    }
  };

  const handleExtendExpiry = async (club: ClubRecord) => {
    const days = Math.max(1, Math.min(3650, Number(extendDays) || 30));
    const currentMs = Math.max(
      Date.now(),
      club.subscriptionEndsAt?.toMillis?.() ?? club.trialEndsAt?.toMillis?.() ?? Date.now(),
    );
    const nextDate = Timestamp.fromDate(new Date(currentMs + days * 24 * 60 * 60 * 1000));
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        subscriptionStatus: 'active',
        subscriptionEndsAt: nextDate,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        `মেয়াদ +${days} দিন বাড়ানো`,
        'club',
        club.id,
        club.nameBn,
        actionReason.trim() || 'ম্যানুয়াল মেয়াদ বৃদ্ধি',
      );
      notify('success', `মেয়াদ ${days} দিন বাড়ানো হয়েছে।`);
    } catch {
      notify('error', 'মেয়াদ বাড়ানো যায়নি।');
    }
  };

  const handleChangeClubPlan = async (club: ClubRecord) => {
    const target = plans.find((p) => p.id === newClubPlanId);
    if (!target) return;
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        planId: target.id,
        planName: target.name,
        memberLimit: target.memberLimit,
        features: { ...target.features },
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        `প্ল্যান পরিবর্তন (${target.name})`,
        'club',
        club.id,
        club.nameBn,
        actionReason.trim() || 'অ্যাডমিন প্ল্যান পরিবর্তন',
      );
      notify('success', `প্ল্যান ${target.name}-এ পরিবর্তিত হয়েছে।`);
    } catch {
      notify('error', 'প্ল্যান পরিবর্তন করা যায়নি।');
    }
  };

  const handleSaveClubNote = async (club: ClubRecord) => {
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        privateNote: clubPrivateNote.trim().slice(0, 600),
        updatedAt: serverTimestamp(),
      });
      notify('success', 'প্রাইভেট নোট সংরক্ষিত হয়েছে।');
    } catch {
      notify('error', 'নোট সংরক্ষণ করা যায়নি।');
    }
  };

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPlan?.name?.trim()) return;
    const id =
      editingPlan.id?.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') ||
      editingPlan.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const monthly = Math.max(0, Number(editingPlan.monthlyPrice) || 0);
    const yearly = Math.max(0, Number(editingPlan.yearlyPrice) || monthly * 10);
    try {
      await setDoc(
        doc(db, 'plans', id),
        {
          id,
          name: editingPlan.name.trim(),
          description: (editingPlan.description || '').trim(),
          monthlyPrice: monthly,
          yearlyPrice: yearly,
          memberLimit: Math.max(5, Number(editingPlan.memberLimit) || 50),
          features: editingPlan.features || {
            sms: false,
            onlinePayment: false,
            tournament: true,
            galleryStorage: false,
            customSlug: true,
          },
          isActive: editingPlan.isActive ?? true,
          sortOrder: Number(editingPlan.sortOrder) || 10,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await writeAudit('প্ল্যান সংরক্ষণ', 'plan', id, editingPlan.name.trim(), 'প্ল্যান হালনাগাদ');
      setEditingPlan(null);
      notify('success', 'প্ল্যান সংরক্ষিত হয়েছে (নতুন ক্রয়ে প্রযোজ্য)।');
    } catch {
      notify('error', 'প্ল্যান সংরক্ষণ করা যায়নি।');
    }
  };

  const handleManualActivate = async (e: FormEvent) => {
    e.preventDefault();
    const club = clubs.find((c) => c.id === manualClubId);
    const plan = plans.find((p) => p.id === manualPlanId);
    if (!club || !plan || !manualReason.trim()) {
      notify('error', 'ক্লাব, প্ল্যান ও কারণ লিখুন।');
      return;
    }
    const amount = manualCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
    const days = manualCycle === 'yearly' ? 365 : 30;
    const newEnd = Timestamp.fromDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
    try {
      const payRef = doc(collection(db, 'subscriptionPayments'));
      await setDoc(payRef, {
        id: payRef.id,
        clubId: club.id,
        clubNameBn: club.nameBn,
        presidentUid: club.presidentUid || '',
        planId: plan.id,
        planName: plan.name,
        billingCycle: manualCycle,
        amount,
        currency: 'BDT',
        provider: 'manual',
        status: 'confirmed',
        manualReason: manualReason.trim(),
        activatedBy: firebaseUser?.email || 'Super Admin',
        idempotencyKey: `manual_${payRef.id}`,
        createdAt: serverTimestamp(),
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'clubs', club.id), {
        planId: plan.id,
        planName: plan.name,
        memberLimit: plan.memberLimit,
        features: { ...plan.features },
        subscriptionStatus: 'active',
        subscriptionEndsAt: newEnd,
        suspended: false,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        `ম্যানুয়াল পেমেন্ট অ্যাক্টিভেশন (৳${amount})`,
        'payment',
        payRef.id,
        club.nameBn,
        manualReason.trim(),
      );
      setManualPayOpen(false);
      setManualReason('');
      notify('success', `${club.nameBn} ক্লাবে ${plan.name} প্ল্যান সক্রিয় হয়েছে।`);
    } catch {
      notify('error', 'ম্যানুয়াল অ্যাক্টিভেশন ব্যর্থ হয়েছে।');
    }
  };

  const handleSendBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcMessage.trim()) return;
    const deliveredCount = clubs.filter((c) => {
      const st = getEffectiveClubStatus(c);
      if (bcSegment === 'all') return true;
      if (bcSegment === 'trial') return st === 'trial';
      if (bcSegment === 'expiring') {
        const d = getDaysRemaining(c);
        return st === 'expired' || (d !== null && d <= 7);
      }
      if (bcSegment === 'plan') return c.planId === bcPlanId;
      return false;
    }).length;

    try {
      const ref = doc(collection(db, 'broadcasts'));
      await setDoc(ref, {
        id: ref.id,
        title: bcTitle.trim().slice(0, 120),
        message: bcMessage.trim().slice(0, 800),
        segment: bcSegment,
        targetPlanId: bcSegment === 'plan' ? bcPlanId : '',
        active: true,
        createdBy: firebaseUser?.uid || '',
        createdByName: firebaseUser?.displayName || 'Super Admin',
        deliveredCount,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAudit('ব্রডকাস্ট প্রকাশ', 'broadcast', ref.id, bcTitle.trim(), `${deliveredCount} ক্লাব`);
      setBcTitle('');
      setBcMessage('');
      notify('success', `ঘোষণা প্রকাশিত হয়েছে (${deliveredCount} ক্লাব লক্ষ্য)।`);
    } catch {
      notify('error', 'ঘোষণা প্রকাশ করা যায়নি।');
    }
  };

  const invalidateServerSeo = async () => {
    try {
      const token = await firebaseUser?.getIdToken();
      if (!token) return;
      await fetch('/api/seo/invalidate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // non-blocking
    }
  };

  const handleToggleUserDisabled = async (e: FormEvent) => {
    e.preventDefault();
    if (!disableTarget || !firebaseUser) return;
    if (disableTarget.uid === firebaseUser.uid) {
      notify('error', 'নিজের অ্যাকাউন্ট বন্ধ করা যাবে না।');
      return;
    }
    const nextDisabled = !disableTarget.disabled;
    if (nextDisabled && !disableReason.trim()) {
      notify('error', 'অ্যাকাউন্ট বন্ধ করতে অবশ্যই কারণ লিখুন।');
      return;
    }
    const reason = disableReason.trim() || 'পুনরায় সক্রিয়';
    try {
      await updateDoc(doc(db, 'users', disableTarget.uid), {
        disabled: nextDisabled,
        disabledReason: nextDisabled ? reason : '',
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        nextDisabled ? 'ব্যবহারকারী বন্ধ' : 'ব্যবহারকারী সক্রিয়',
        'user',
        disableTarget.uid,
        disableTarget.email || disableTarget.name,
        reason,
      );
      setDisableTarget(null);
      setDisableReason('');
      notify('success', nextDisabled ? 'ব্যবহারকারী বন্ধ করা হয়েছে।' : 'ব্যবহারকারী পুনরায় সক্রিয় হয়েছে।');
    } catch {
      notify('error', 'ব্যবহারকারীর অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleAddAdminEmail = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(newAdminEmail);
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify('error', 'সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    const alreadyExists = adminEmails.find((a) => a.email === cleanEmail);
    if (alreadyExists) {
      notify(
        'error',
        alreadyExists.isOwner
          ? 'প্রথম সুপার অ্যাডমিনের ইমেইল ইতিমধ্যেই স্থায়ীভাবে যুক্ত রয়েছে।'
          : 'এই ইমেইলটি ইতিমধ্যেই সুপার অ্যাডমিন তালিকায় যুক্ত আছে।',
      );
      return;
    }
    try {
      const actorEmail = normalizeEmail(firebaseUser?.email || '');
      await setDoc(doc(db, 'superAdminEmails', cleanEmail), {
        email: cleanEmail,
        name: newAdminName.trim().slice(0, 80) || 'স্টাফ অ্যাডমিন',
        active: true,
        isOwner: false,
        addedBy: actorEmail || firebaseUser?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAudit('সুপার অ্যাডমিন স্টাফ যোগ', 'admin', cleanEmail, cleanEmail, newAdminName.trim() || 'নতুন স্টাফ');
      setNewAdminEmail('');
      setNewAdminName('');
      notify('success', `${cleanEmail} সুপার অ্যাডমিন তালিকায় যুক্ত হয়েছে।`);
    } catch {
      notify('error', 'স্টাফ যোগ করা যায়নি।');
    }
  };

  const handleToggleAdminEmail = async (entry: SuperAdminEmailEntry) => {
    const myEmail = normalizeEmail(firebaseUser?.email || '');
    if (entry.isOwner) {
      notify('error', 'প্রথম সুপার অ্যাডমিনের অনুমতি পরিবর্তন করা যাবে না।');
      return;
    }
    if (entry.email === myEmail) {
      notify('error', 'নিজের সুপার অ্যাডমিন অনুমতি নিজে পরিবর্তন করা যাবে না।');
      return;
    }
    const activeCount = adminEmails.filter((a) => a.active).length;
    if (entry.active && activeCount <= 1) {
      notify('error', 'সর্বশেষ সক্রিয় সুপার অ্যাডমিনকে স্থগিত করা যাবে না।');
      return;
    }
    const nextActive = !entry.active;
    try {
      await updateDoc(doc(db, 'superAdminEmails', entry.email), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        nextActive ? 'স্টাফ অ্যাডমিন সক্রিয়' : 'স্টাফ অ্যাডমিন স্থগিত',
        'admin',
        entry.email,
        entry.email,
        nextActive ? 'পুনরায় সক্রিয়' : 'অনুমতি বন্ধ',
      );
      notify('success', nextActive ? 'স্টাফ সক্রিয় হয়েছে।' : 'স্টাফ স্থগিত হয়েছে।');
    } catch {
      notify('error', 'স্টাফ অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 220000, 280);
      await setDoc(doc(db, 'platformSettings', 'logo'), {
        dataUrl,
        updatedBy: firebaseUser?.uid || '',
        updatedAt: serverTimestamp(),
      });
      let hasFavicon = settingsDraft.hasFavicon;
      try {
        const favUrl = await generateFaviconFromLogo(dataUrl);
        await setDoc(doc(db, 'platformSettings', 'favicon'), {
          dataUrl: favUrl,
          updatedBy: firebaseUser?.uid || '',
          updatedAt: serverTimestamp(),
        });
        hasFavicon = true;
      } catch {
        // non-blocking
      }
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasLogo: true, hasFavicon, updatedBy: firebaseUser?.uid || '', updatedAt: serverTimestamp() },
        { merge: true },
      );
      await writeAudit('লোগো ও Favicon আপলোড', 'settings', 'logo', 'প্ল্যাটফর্ম লোগো', 'লোগো থেকে favicon তৈরি');
      await invalidateServerSeo();
      notify('success', 'অ্যাপ লোগো ও ট্যাব Favicon সফলভাবে তৈরি হয়েছে।');
    } catch {
      notify('error', 'লোগো আপলোড করা যায়নি।');
    }
  };

  const handleOgUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressOgImageToDataUrl(file, 320000);
      await setDoc(doc(db, 'platformSettings', 'ogImage'), {
        dataUrl,
        updatedBy: firebaseUser?.uid || '',
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasOgImage: true, updatedBy: firebaseUser?.uid || '', updatedAt: serverTimestamp() },
        { merge: true },
      );
      await writeAudit('OG ছবি আপলোড', 'settings', 'ogImage', 'SEO OG Image', 'সোশ্যাল শেয়ার কার্ড');
      await invalidateServerSeo();
      notify('success', 'OG শেয়ার ছবি আপলোড হয়েছে।');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'OG ছবি আপলোড করা যায়নি।');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          ...settingsDraft,
          appName: settingsDraft.appName.trim() || 'Club Manager',
          seoTitle: settingsDraft.seoTitle.trim() || `${settingsDraft.appName.trim() || 'Club Manager'} — বাংলাদেশের ক্লাব ব্যবস্থাপনা অ্যাপ`,
          seoDescription: settingsDraft.seoDescription.trim(),
          seoKeywords: settingsDraft.seoKeywords.trim(),
          canonicalUrl: settingsDraft.canonicalUrl.trim(),
          updatedBy: firebaseUser?.uid || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await writeAudit('অ্যাপ ও SEO সেটিংস হালনাগাদ', 'settings', 'public', settingsDraft.appName, 'প্ল্যাটফর্ম/SEO/ল্যান্ডিং সেটিংস');
      await invalidateServerSeo();
      setLandingUnlock(false);
      notify('success', 'অ্যাপ, ল্যান্ডিং ও SEO সেটিংস সংরক্ষিত হয়েছে।');
    } catch {
      notify('error', 'সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; group: string }> = [
    { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard, group: 'ওভারভিউ' },
    { id: 'clubs', label: 'ক্লাব তালিকা', icon: Building2, group: 'পরিচালনা' },
    { id: 'users', label: 'ব্যবহারকারী ও টিম', icon: Users, group: 'পরিচালনা' },
    { id: 'plans', label: 'প্ল্যান', icon: Package, group: 'আয় ও বিলিং' },
    { id: 'payments', label: 'পেমেন্ট', icon: CreditCard, group: 'আয় ও বিলিং' },
    { id: 'broadcast', label: 'ব্রডকাস্ট', icon: Megaphone, group: 'প্ল্যাটফর্ম' },
    { id: 'settings', label: 'ল্যান্ডিং ও SEO', icon: Settings, group: 'প্ল্যাটফর্ম' },
    { id: 'security', label: 'লগইন ও নিরাপত্তা', icon: Lock, group: 'প্ল্যাটফর্ম' },
  ];

  const groups = ['ওভারভিউ', 'পরিচালনা', 'আয় ও বিলিং', 'প্ল্যাটফর্ম'];
  const chartBars = [
    { label: 'সক্রিয়', count: metrics.activeCount, color: 'bg-[#059669]' },
    { label: 'Trial', count: metrics.trialCount, color: 'bg-amber-500' },
    { label: 'আজীবন ফ্রি', count: metrics.lifetimeCount, color: 'bg-teal-600' },
    { label: 'মেয়াদ শেষ', count: metrics.expiredCount, color: 'bg-rose-500' },
    { label: 'স্থগিত', count: metrics.suspendedCount, color: 'bg-slate-500' },
  ];
  const maxBar = Math.max(1, ...chartBars.map((b) => b.count));

  return (
    <div className="relative z-10 min-h-dvh pb-24 lg:pb-10 lg:pl-[264px]">
      {/* Desktop Grouped Sidebar */}
      <aside className="fixed bottom-3 left-3 top-3 z-30 hidden w-[240px] flex-col rounded-[24px] border border-emerald-950/15 bg-gradient-to-b from-[#022C22] via-[#064E3B] to-[#065F46] p-4 text-white shadow-2xl lg:flex">
        <div className="flex items-center gap-2.5 border-b border-white/15 pb-3.5">
          <div className="rounded-xl bg-white p-1">
            <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-8 !w-8" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{platformSettings.appName}</p>
            <p className="flex items-center gap-1 text-[11px] text-emerald-200">
              <ShieldCheck className="h-3 w-3" /> সুপার অ্যাডমিন
            </p>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-4 overflow-y-auto">
          {groups.map((grp) => (
            <div key={grp}>
              <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200/70">
                {grp}
              </p>
              <div className="space-y-0.5">
                {navItems
                  .filter((i) => i.group === grp)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={`tap-scale flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[#064E3B] shadow-sm'
                            : 'text-emerald-50/85 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-3 space-y-2 border-t border-white/15 pt-3">
          <Link
            to="/"
            className="flex min-h-[38px] items-center justify-center rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
          >
            পাবলিক ল্যান্ডিং দেখুন
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500/20 text-xs font-bold text-rose-100 hover:bg-rose-500/30"
          >
            <LogOut className="h-4 w-4" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 rounded-b-[18px] bg-[#022C22] px-4 py-3 text-white shadow-md lg:hidden">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-300" />
          <span className="text-sm font-bold">সুপার অ্যাডমিন · {platformSettings.appName}</span>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="rounded-xl bg-white/10 p-2 text-rose-200"
          aria-label="লগআউট"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-4 lg:px-6 lg:pt-6">
        {toast && (
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46]'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 1. DASHBOARD HOME */}
        {tab === 'dashboard' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-bold text-[#064E3B]">প্ল্যাটফর্ম ড্যাশবোর্ড</h1>
                <p className="text-xs text-[#47635A]">সকল হিসাব সরাসরি রিয়েল ডেটা থেকে গণনা করা (কোনো ডেমো সংখ্যা নেই)।</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#065F46]">
                <Activity className="h-3.5 w-3.5" /> সিস্টেম সচল
              </span>
            </div>

            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <article className="glass-surface rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">মোট ক্লাব</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#064E3B]">{toBanglaDigits(metrics.totalClubs)}</p>
                <p className="mt-1 text-[11px] text-[#47635A]">এই মাসে নতুন: {toBanglaDigits(metrics.newThisMonth)}</p>
              </article>
              <article className="glass-surface rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">সক্রিয় / Trial / মেয়াদ শেষ</p>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-[#10231C]">
                  <span className="text-[#059669]">{toBanglaDigits(metrics.activeCount + metrics.lifetimeCount)}</span>
                  {' / '}
                  <span className="text-amber-600">{toBanglaDigits(metrics.trialCount)}</span>
                  {' / '}
                  <span className="text-rose-600">{toBanglaDigits(metrics.expiredCount)}</span>
                </p>
                <p className="mt-1 text-[11px] text-[#47635A]">স্থগিত: {toBanglaDigits(metrics.suspendedCount)}</p>
              </article>
              <article className="glass-surface rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">মোট ব্যবহারকারী</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums text-teal-800">{toBanglaDigits(metrics.totalUsers)}</p>
                <p className="mt-1 text-[11px] text-[#47635A]">এই মাসে নতুন: {toBanglaDigits(metrics.newUsersThisMonth)} · সদস্য: {toBanglaDigits(metrics.totalMembers)}</p>
              </article>
              <article className="glass-surface rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">Subscription আয়</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">৳{toBanglaDigits(metrics.totalIncome)}</p>
                <p className="mt-1 text-[11px] text-[#47635A]">
                  এই মাসে: ৳{toBanglaDigits(metrics.monthIncome)} · অপেক্ষমাণ: {toBanglaDigits(metrics.pendingPayments)}
                </p>
              </article>
            </section>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Real data status bar chart */}
              <section className="glass-surface rounded-[24px] p-5">
                <h2 className="text-base font-bold text-[#10231C]">ক্লাব স্ট্যাটাস বিতরণ (বাস্তব ডেটা)</h2>
                <div className="mt-4 space-y-3">
                  {chartBars.map((b) => (
                    <div key={b.label} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-[#47635A]">
                        <span>{b.label}</span>
                        <span className="tabular-nums text-[#10231C]">{toBanglaDigits(b.count)}</span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${b.color}`}
                          style={{ width: `${Math.round((b.count / maxBar) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Expiring in 7 days */}
              <section className="glass-surface rounded-[24px] p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                  <Clock className="h-4.5 w-4.5 text-amber-600" />
                  <span>আগামী ৭ দিনে মেয়াদ শেষ ({toBanglaDigits(metrics.expiringIn7.length)})</span>
                </h2>
                <div className="mt-3 space-y-2">
                  {metrics.expiringIn7.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#47635A]">
                      আগামী ৭ দিনে কোনো ক্লাবের মেয়াদ শেষ হচ্ছে না।
                    </p>
                  ) : (
                    metrics.expiringIn7.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{c.nameBn}</p>
                          <p className="text-[#47635A]">{c.presidentName} · {c.presidentMobile}</p>
                        </div>
                        <span className="shrink-0 font-bold text-amber-800">
                          {toBanglaDigits(getDaysRemaining(c) ?? 0)} দিন
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Recent Clubs */}
              <section className="glass-surface rounded-[24px] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#10231C]">সাম্প্রতিক ক্লাব</h2>
                  <button type="button" onClick={() => setTab('clubs')} className="text-xs font-bold text-[#059669] hover:underline">
                    সব দেখুন
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {metrics.recentClubs.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#47635A]">এখনো কোনো ক্লাব নিবন্ধিত হয়নি।</p>
                  ) : (
                    metrics.recentClubs.map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/80 p-3 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{c.nameBn}</p>
                          <p className="truncate text-[#47635A]">{c.district} · {c.planName}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                          {SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(c)]}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Recent Users */}
              <section className="glass-surface rounded-[24px] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#10231C]">সাম্প্রতিক ব্যবহারকারী</h2>
                  <button type="button" onClick={() => setTab('users')} className="text-xs font-bold text-[#059669] hover:underline">
                    সব দেখুন
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {metrics.recentUsers.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#47635A]">এখনো কোনো ব্যবহারকারী নেই।</p>
                  ) : (
                    metrics.recentUsers.map((u) => (
                      <div key={u.uid} className="flex items-center justify-between gap-2 rounded-xl bg-white/80 p-3 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#10231C]">{u.name || 'নাম নেই'}</p>
                          <p className="truncate text-[#47635A]">{u.email}</p>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#47635A]">{formatBnDate(u.createdAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* 2. CLUBS TAB */}
        {tab === 'clubs' && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h1 className="text-xl font-bold text-[#064E3B]">ক্লাব ব্যবস্থাপনা ({filteredClubs.length})</h1>
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="ক্লাব, এলাকা বা সভাপতি খুঁজুন"
                    className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-9 pr-3 text-xs"
                  />
                </div>
                <select
                  value={clubFilter}
                  onChange={(e) => setClubFilter(e.target.value as typeof clubFilter)}
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                >
                  <option value="all">সব</option>
                  <option value="active">সক্রিয়</option>
                  <option value="trial">Trial</option>
                  <option value="expired">মেয়াদ শেষ</option>
                  <option value="suspended">স্থগিত</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredClubs.map((c) => {
                const st = getEffectiveClubStatus(c);
                return (
                  <article key={c.id} className="glass-surface rounded-[22px] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-[#10231C]">{c.nameBn}</p>
                        <p className="text-xs text-[#47635A]">
                          {c.district} · {CLUB_TYPE_LABELS[c.clubType]} · /c/{c.slug}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          st === 'lifetime_free' || st === 'active'
                            ? 'bg-emerald-100 text-[#065F46]'
                            : st === 'trial'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {SUBSCRIPTION_STATUS_LABELS[st]}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#47635A]">
                      <span>সভাপতি: <strong className="text-[#10231C]">{c.presidentName || '—'}</strong></span>
                      <span>মোবাইল: <strong className="text-[#10231C]">{c.presidentMobile || c.mobile || '—'}</strong></span>
                      <span>সদস্য: <strong className="text-[#10231C]">{c.memberCount} / {c.memberLimit}</strong></span>
                      <span>প্ল্যান: <strong className="text-[#10231C]">{c.planName}</strong></span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClub(c);
                        setClubPrivateNote(c.privateNote || '');
                        setNewClubPlanId(c.planId);
                        setActionReason('');
                      }}
                      className="tap-scale mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                    >
                      <Eye className="h-4 w-4" />
                      <span>ক্লাব ৩৬০ ও অ্যাকশন</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. USERS, STAFF ALLOWLIST & AUDIT TAB */}
        {tab === 'users' && (
          <div className="space-y-4">
            {/* Super Admin Allowlist Team */}
            <section className="glass-surface rounded-[24px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#064E3B]">
                    <ShieldCheck className="h-4.5 w-4.5 text-[#059669]" />
                    <span>সুপার অ্যাডমিন টিম (Allowlist)</span>
                  </h2>
                  <p className="text-xs text-[#47635A]">
                    শুধু এই তালিকার যাচাইকৃত ইমেইলগুলো /admin-login দিয়ে প্রবেশ করতে পারবে। মালিকের অ্যাকাউন্ট ও শেষ সক্রিয় অ্যাডমিন সুরক্ষিত।
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddAdminEmail} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="স্টাফ ইমেইল (Gmail)"
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                />
                <input
                  type="text"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="স্টাফের নাম"
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46]"
                >
                  <UserPlus className="h-4 w-4" /> স্টাফ যোগ করুন
                </button>
              </form>

              <div className="space-y-2">
                {(() => {
                  const activeAdminsCount = adminEmails.filter((item) => item.active).length;
                  return adminEmails.map((a) => {
                    const isSelf = normalizeEmail(firebaseUser?.email || '') === a.email;
                    if (a.isOwner) {
                      return (
                        <div
                          key={a.email}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#064E3B]">{maskEmail(a.email)}</p>
                            <p className="text-[#47635A]">
                              {a.name || 'প্রথম সুপার অ্যাডমিন'} · প্রথম সুপার অ্যাডমিন (স্থায়ী ও সুরক্ষিত)
                            </p>
                          </div>
                          <span className="rounded-full bg-[#065F46] px-2.5 py-0.5 text-[11px] font-bold text-white">
                            মালিক
                          </span>
                        </div>
                      );
                    }
                    const isLastActive = a.active && activeAdminsCount <= 1;
                    return (
                      <div key={a.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/85 p-3 text-xs">
                        <div>
                          <p className="font-bold text-[#10231C]">{a.email}</p>
                          <p className="text-[#47635A]">
                            {a.name} · যোগ করেছেন: {a.addedBy.includes('@') ? maskEmail(a.addedBy) : 'প্রথম অ্যাডমিন'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isSelf || isLastActive}
                          onClick={() => void handleToggleAdminEmail(a)}
                          className={`min-h-[34px] rounded-xl px-3 text-[11px] font-bold disabled:opacity-50 ${
                            a.active
                              ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'bg-emerald-50 text-[#065F46] hover:bg-emerald-100'
                          }`}
                        >
                          {a.active ? 'স্থগিত করুন' : 'সক্রিয় করুন'}
                        </button>
                      </div>
                    );
                  });
                })()}
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-bold text-[#064E3B]">প্ল্যাটফর্ম ব্যবহারকারী ({toBanglaDigits(filteredUsers.length)})</h1>
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="নাম, ইমেইল বা ফোন খুঁজুন"
                className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs sm:w-64"
              />
            </div>

            <div className="glass-surface overflow-x-auto rounded-[22px] p-3">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-[#065F46]/10 text-[#47635A]">
                  <tr>
                    <th className="p-2.5">নাম</th>
                    <th className="p-2.5">ইমেইল</th>
                    <th className="p-2.5">ক্লাব ও ভূমিকা</th>
                    <th className="p-2.5">অবস্থা</th>
                    <th className="p-2.5 text-right">পদক্ষেপ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const userMems = memberships.filter((m) => m.uid === u.uid && m.status === 'active');
                    const roleTags: string[] = [];
                    if (u.status === 'approved' && u.role) {
                      roleTags.push(`মূল ক্লাব (${isClubRole(u.role) ? ROLE_META[u.role].label : u.role})`);
                    }
                    for (const m of userMems) {
                      roleTags.push(`${m.clubNameBn} (${isClubRole(m.role) ? ROLE_META[m.role].label : m.role})`);
                    }
                    const isSelf = firebaseUser?.uid === u.uid;
                    return (
                      <tr key={u.uid}>
                        <td className="p-2.5 font-semibold text-[#10231C]">{u.name || '—'}</td>
                        <td className="p-2.5 text-[#47635A]">{u.email}</td>
                        <td className="p-2.5 text-[#47635A]">
                          {roleTags.length > 0 ? roleTags.join(', ') : '—'}
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              u.disabled
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-50 text-[#065F46]'
                            }`}
                          >
                            {u.disabled ? 'বন্ধ' : u.status === 'approved' ? 'সক্রিয়' : u.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-right">
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => {
                                setDisableTarget(u);
                                setDisableReason('');
                              }}
                              className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold ${
                                u.disabled
                                  ? 'bg-emerald-100 text-[#065F46]'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {u.disabled ? 'সক্রিয় করুন' : 'বন্ধ করুন'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <section className="glass-surface rounded-[22px] p-4">
              <h2 className="text-sm font-bold text-[#064E3B]">সুপার অ্যাডমিন অডিট লগ ({toBanglaDigits(auditLogs.length)})</h2>
              <div className="mt-3 space-y-2">
                {auditLogs.slice(0, 40).map((log) => (
                  <div key={log.id} className="rounded-xl border border-slate-100 bg-white/80 p-3 text-xs">
                    <div className="flex flex-wrap justify-between gap-1">
                      <span className="font-bold text-[#10231C]">{log.action} · {log.targetName}</span>
                      <span className="text-[#47635A]">{formatBnDate(log.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 text-[#47635A]">
                      করেছেন: {log.adminEmail} · কারণ: {log.reason || '—'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* 4. PLANS TAB */}
        {tab === 'plans' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold text-[#064E3B]">সাবস্ক্রিপশন প্ল্যান</h1>
              <button
                type="button"
                onClick={() =>
                  setEditingPlan({
                    name: '',
                    description: '',
                    monthlyPrice: 299,
                    yearlyPrice: 2990,
                    memberLimit: 100,
                    isActive: true,
                    sortOrder: plans.length + 1,
                    features: { sms: false, onlinePayment: false, tournament: true, galleryStorage: true, customSlug: true },
                  })
                }
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" /> নতুন প্ল্যান
              </button>
            </div>
            <p className="text-xs text-[#47635A]">
              পরিবর্তন শুধু নতুন ক্রয়ে প্রযোজ্য হবে; বিদ্যমান সাবস্ক্রিপশন নবায়ন পর্যন্ত আগের শর্তে চলবে।
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {plans.map((p) => (
                <article key={p.id} className="glass-surface rounded-[22px] p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-[#10231C]">{p.name}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${p.isActive ? 'bg-emerald-100 text-[#065F46]' : 'bg-slate-200 text-slate-600'}`}>
                      {p.isActive ? 'সক্রিয়' : 'বন্ধ'}
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-[#064E3B]">
                    ৳{p.monthlyPrice} <span className="text-xs font-normal text-[#47635A]">/ মাস · ৳{p.yearlyPrice} / বছর</span>
                  </p>
                  <p className="mt-1 text-xs text-[#47635A]">সদস্য সীমা: {p.memberLimit}</p>
                  <button
                    type="button"
                    onClick={() => setEditingPlan({ ...p })}
                    className="mt-4 min-h-[40px] w-full rounded-xl border border-[#065F46]/20 bg-white text-xs font-bold text-[#065F46]"
                  >
                    সম্পাদনা করুন
                  </button>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* 5. PAYMENTS TAB */}
        {tab === 'payments' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-xl font-bold text-[#064E3B]">সাবস্ক্রিপশন পেমেন্ট</h1>
                <p className="text-xs text-[#47635A]">
                  মোট নিশ্চিত আয়: <strong>৳{toBanglaDigits(metrics.totalIncome)}</strong> (ড্যাশবোর্ডের সাথে মিলে গেছে)
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  placeholder="ক্লাব বা প্ল্যান খুঁজুন"
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    setManualClubId(clubs.find((c) => !c.isOwnerClub)?.id || '');
                    setManualPayOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                >
                  <CheckCircle2 className="h-4 w-4" /> ম্যানুয়াল অ্যাক্টিভেশন
                </button>
              </div>
            </div>

            <div className="glass-surface overflow-x-auto rounded-[22px] p-3">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-[#065F46]/10 text-[#47635A]">
                  <tr>
                    <th className="p-2.5">ক্লাব</th>
                    <th className="p-2.5">প্ল্যান</th>
                    <th className="p-2.5">টাকা</th>
                    <th className="p-2.5">মাধ্যম</th>
                    <th className="p-2.5">অবস্থা</th>
                    <th className="p-2.5">তারিখ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-[#47635A]">কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।</td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="p-2.5 font-semibold text-[#10231C]">{p.clubNameBn}</td>
                        <td className="p-2.5">{p.planName} ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})</td>
                        <td className="p-2.5 font-bold tabular-nums">৳{toBanglaDigits(p.amount)}</td>
                        <td className="p-2.5">{PROVIDER_BN[p.provider] || p.provider}</td>
                        <td className="p-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.status === 'confirmed' ? 'bg-emerald-100 text-[#065F46]' : p.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                            {PAYMENT_STATUS_BN[p.status] || p.status}
                          </span>
                        </td>
                        <td className="p-2.5">{formatBnDate(p.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 6. BROADCAST TAB */}
        {tab === 'broadcast' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold text-[#064E3B]">প্ল্যাটফর্ম ব্রডকাস্ট</h1>
            <form onSubmit={handleSendBroadcast} className="glass-surface space-y-3 rounded-[24px] p-5">
              <input
                type="text"
                value={bcTitle}
                onChange={(e) => setBcTitle(e.target.value)}
                placeholder="ঘোষণার শিরোনাম *"
                className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <textarea
                rows={3}
                value={bcMessage}
                onChange={(e) => setBcMessage(e.target.value)}
                placeholder="বার্তা লিখুন *"
                className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <select
                  value={bcSegment}
                  onChange={(e) => setBcSegment(e.target.value as BroadcastSegment)}
                  className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                >
                  <option value="all">সব ক্লাব</option>
                  <option value="trial">শুধু Trial ক্লাব</option>
                  <option value="expiring">মেয়াদ শেষ হতে চলেছে</option>
                  <option value="plan">নির্দিষ্ট প্ল্যান</option>
                </select>
                {bcSegment === 'plan' && (
                  <select
                    value={bcPlanId}
                    onChange={(e) => setBcPlanId(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-semibold"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                )}
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white"
                >
                  ঘোষণা প্রকাশ করুন
                </button>
              </div>
            </form>
            <div className="space-y-2.5">
              {broadcasts.map((b) => (
                <article key={b.id} className="glass-surface rounded-2xl p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#10231C]">{b.title}</span>
                    <button
                      type="button"
                      onClick={() => void updateDoc(doc(db, 'broadcasts', b.id), { active: !b.active })}
                      className={`rounded-full px-2.5 py-0.5 font-bold ${b.active ? 'bg-emerald-100 text-[#065F46]' : 'bg-slate-200 text-slate-700'}`}
                    >
                      {b.active ? 'চালু' : 'বন্ধ'}
                    </button>
                  </div>
                  <p className="mt-1 text-[#47635A]">{b.message}</p>
                  <p className="mt-2 text-[11px] text-[#47635A]">
                    প্রাপ্য ক্লাব: {b.deliveredCount} · পড়েছেন: {b.readCount}
                  </p>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* 7. LANDING, SEO & APP SETTINGS TAB */}
        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="space-y-4">
            {/* Primary Super Admin & Setup Lock Card */}
            {(() => {
              const primaryAdmin = adminEmails.find((a) => a.isOwner) || adminEmails[0] || null;
              const maskedOwner = primaryAdmin
                ? maskEmail(primaryAdmin.email)
                : firebaseUser?.email
                  ? maskEmail(firebaseUser.email)
                  : '—';
              const activeAdminCount = adminEmails.filter((a) => a.active).length;
              return (
                <section className="glass-surface space-y-3 rounded-[24px] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-bold text-[#064E3B]">
                        <ShieldCheck className="h-4.5 w-4.5 text-[#059669]" />
                        <span>প্রথম সুপার অ্যাডমিন ও সেটআপ অবস্থা</span>
                      </h2>
                      <p className="text-xs text-[#47635A]">
                        প্রথম সুপার অ্যাডমিন সেটআপ সম্পন্ন হয়েছে এবং স্থায়ীভাবে বন্ধ রয়েছে। নতুন স্টাফ শুধু অনুমোদিত অ্যাডমিন প্যানেলের ভেতর থেকে যোগ করা যাবে।
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#065F46]">
                      <Lock className="h-3.5 w-3.5" />
                      সেটআপ স্থায়ীভাবে বন্ধ
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-2xl border border-[#065F46]/12 bg-white/85 p-3 text-xs">
                      <p className="text-[#47635A]">প্রথম সুপার অ্যাডমিন ইমেইল</p>
                      <p className="mt-1 font-bold text-[#064E3B]">{maskedOwner}</p>
                    </div>
                    <div className="rounded-2xl border border-[#065F46]/12 bg-white/85 p-3 text-xs">
                      <p className="text-[#47635A]">সেটআপ সম্পন্ন</p>
                      <p className="mt-1 font-bold text-[#10231C]">
                        {formatBnDate(superAdminBootstrap?.initializedAt || primaryAdmin?.createdAt)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#065F46]/12 bg-white/85 p-3 text-xs">
                      <p className="text-[#47635A]">সক্রিয় সুপার অ্যাডমিন</p>
                      <p className="mt-1 font-bold text-[#10231C]">{toBanglaDigits(activeAdminCount)} জন</p>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* Landing page ON/OFF card (locked pattern) */}
            <section className="glass-surface space-y-3 rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#064E3B]">ল্যান্ডিং পেজ নিয়ন্ত্রণ (ON/OFF)</h2>
                  <p className="text-xs text-[#47635A]">
                    বন্ধ করলে পাবলিক হোমপেজে পরিচ্ছন্ন বাংলা “শীঘ্রই আসছে” ও লগইন পেজ দেখাবে; ক্লাবগুলোর লগইন চালু থাকবে।
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${settingsDraft.landingEnabled ? 'bg-emerald-100 text-[#065F46]' : 'bg-amber-100 text-amber-900'}`}>
                  {settingsDraft.landingEnabled ? 'চালু (পাবলিক)' : 'বন্ধ (শুধু লগইন)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#065F46]/15 bg-white/80 p-3.5">
                {!landingUnlock ? (
                  <>
                    <Lock className="h-4 w-4 text-[#47635A]" />
                    <span className="flex-1 text-xs text-[#47635A]">
                      নিরাপত্তার জন্য সুইচটি লক করা আছে। পরিবর্তন করতে আনলক করুন।
                    </span>
                    <button
                      type="button"
                      onClick={() => setLandingUnlock(true)}
                      className="min-h-[38px] rounded-xl border border-[#065F46]/20 bg-emerald-50 px-3 text-xs font-bold text-[#065F46]"
                    >
                      আনলক করুন
                    </button>
                  </>
                ) : (
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-[#10231C]">
                    <input
                      type="checkbox"
                      checked={settingsDraft.landingEnabled}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingEnabled: e.target.checked }))}
                    />
                    <span>পাবলিক ল্যান্ডিং পেজ চালু রাখুন</span>
                  </label>
                )}
              </div>

              {!settingsDraft.landingEnabled && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">বন্ধ অবস্থার শিরোনাম</label>
                    <input
                      type="text"
                      value={settingsDraft.landingOffTitle}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingOffTitle: e.target.value }))}
                      className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">বন্ধ অবস্থার বার্তা</label>
                    <input
                      type="text"
                      value={settingsDraft.landingOffMessage}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, landingOffMessage: e.target.value }))}
                      className="min-h-[42px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* SEO & Brand Assets */}
            <section className="glass-surface space-y-4 rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#064E3B]">
                    <Globe className="h-4.5 w-4.5 text-[#059669]" />
                    <span>SEO, OG ছবি ও Favicon</span>
                  </h2>
                  <p className="text-xs text-[#47635A]">সংরক্ষণের পর পেজ রিলোড করলে ভিউ-সোর্স ও সার্চ ইঞ্জিনে আপডেট দেখাবে।</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]">
                    sitemap.xml <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a href="/robots.txt" target="_blank" rel="noreferrer" className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]">
                    robots.txt <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">SEO পেজ টাইটেল</label>
                  <input
                    type="text"
                    value={settingsDraft.seoTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoTitle: e.target.value }))}
                    className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">Canonical URL</label>
                  <input
                    type="url"
                    value={settingsDraft.canonicalUrl}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, canonicalUrl: e.target.value }))}
                    placeholder="https://clubmanager-bd.web.app"
                    className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">Meta Description</label>
                  <textarea
                    rows={2}
                    value={settingsDraft.seoDescription}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoDescription: e.target.value }))}
                    className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-xs"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">Keywords (কমা দিয়ে আলাদা করুন)</label>
                  <input
                    type="text"
                    value={settingsDraft.seoKeywords}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, seoKeywords: e.target.value }))}
                    className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#065F46]/12 bg-white/80 p-3">
                  <div className="flex items-center gap-2.5">
                    {platformFaviconUrl || platformLogoUrl ? (
                      <img src={platformFaviconUrl || platformLogoUrl || ''} alt="Favicon" className="h-10 w-10 rounded-lg border border-emerald-200 object-cover" />
                    ) : (
                      <BrandMark size="sm" />
                    )}
                    <div className="text-xs">
                      <p className="font-bold text-[#10231C]">লোগো ও Favicon</p>
                      <p className="text-[#47635A]">লোগো থেকে ট্যাব সাইজ Favicon তৈরি হয়</p>
                    </div>
                  </div>
                  <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    <Upload className="h-3.5 w-3.5" /> আপলোড
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#065F46]/12 bg-white/80 p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {platformOgImageUrl ? (
                      <img src={platformOgImageUrl} alt="OG" className="h-10 w-16 rounded-lg border border-emerald-200 object-cover" />
                    ) : (
                      <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[10px] font-bold text-[#065F46]">OG</div>
                    )}
                    <div className="min-w-0 text-xs">
                      <p className="truncate font-bold text-[#10231C]">OG শেয়ার ছবি</p>
                      <p className="truncate text-[#47635A]">১২০০×৬৩০ অনুপাত সুপারিশকৃত</p>
                    </div>
                  </div>
                  <input ref={ogInputRef} type="file" accept="image/*" className="hidden" onChange={handleOgUpload} />
                  <button
                    type="button"
                    onClick={() => ogInputRef.current?.click()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#065F46]/20 bg-white px-3 text-xs font-bold text-[#065F46]"
                  >
                    <Upload className="h-3.5 w-3.5" /> আপলোড
                  </button>
                </div>
              </div>
            </section>

            {/* Core App Settings */}
            <section className="glass-surface space-y-4 rounded-[24px] p-5">
              <h2 className="text-base font-bold text-[#064E3B]">অ্যাপ পরিচিতি ও সাপোর্ট</h2>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">অ্যাপের নাম</label>
                  <input
                    type="text"
                    value={settingsDraft.appName}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, appName: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">ট্যাগলাইন</label>
                  <input
                    type="text"
                    value={settingsDraft.tagline}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, tagline: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">হিরো শিরোনাম</label>
                  <input
                    type="text"
                    value={settingsDraft.heroTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">হিরো বিবরণ</label>
                  <input
                    type="text"
                    value={settingsDraft.heroSubtitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">সাপোর্ট মোবাইল</label>
                  <input
                    type="text"
                    value={settingsDraft.supportMobile}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, supportMobile: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#47635A]">WhatsApp নম্বর</label>
                  <input
                    type="text"
                    value={settingsDraft.supportWhatsapp}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, supportWhatsapp: e.target.value }))}
                    className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <label className="flex items-center gap-2 text-sm font-bold text-amber-950">
                  <input
                    type="checkbox"
                    checked={settingsDraft.maintenanceMode}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                  />
                  রক্ষণাবেক্ষণ মোড (Maintenance Mode)
                </label>
                <input
                  type="text"
                  value={settingsDraft.maintenanceMessage}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                  className="min-h-[44px] w-full rounded-xl border border-amber-200 bg-white px-3 text-xs"
                />
              </div>

              <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <label className="flex items-center gap-2 text-sm font-bold text-[#065F46]">
                  <input
                    type="checkbox"
                    checked={settingsDraft.crossPromoEnabled}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoEnabled: e.target.checked }))}
                  />
                  ফ্রি/Trial ক্লাবে ক্রস-প্রোমো ব্যানার দেখান
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={settingsDraft.crossPromoTitle}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoTitle: e.target.value }))}
                    placeholder="শিরোনাম"
                    className="min-h-[42px] rounded-xl border border-emerald-200 bg-white px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={settingsDraft.crossPromoText}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoText: e.target.value }))}
                    placeholder="সংক্ষিপ্ত লেখা"
                    className="min-h-[42px] rounded-xl border border-emerald-200 bg-white px-3 text-xs"
                  />
                  <input
                    type="url"
                    value={settingsDraft.crossPromoLink}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, crossPromoLink: e.target.value }))}
                    placeholder="https://..."
                    className="min-h-[42px] rounded-xl border border-emerald-200 bg-white px-3 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="tap-scale min-h-[48px] rounded-xl bg-[#059669] px-6 text-sm font-bold text-white"
              >
                সব সেটিংস সংরক্ষণ করুন
              </button>
            </section>
          </form>
        )}

        {/* 8. SUPER ADMIN LOGIN & SECURITY TAB */}
        {tab === 'security' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold text-[#064E3B]">লগইন ও নিরাপত্তা (সুপার অ্যাডমিন)</h1>
            <LoginSecuritySection onToast={notify} />
          </div>
        )}
      </main>

      {/* Club 360 Modal (SUMMARY ONLY — NO fund balances, NO chat, NO member private data!) */}
      {selectedClub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#064E3B]">{selectedClub.nameBn}</h2>
                <p className="text-xs text-[#47635A]">{selectedClub.nameEn} · {selectedClub.district}</p>
              </div>
              <button type="button" onClick={() => setSelectedClub(null)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-[#065F46]">
              <strong>গোপনীয়তা সুরক্ষা:</strong> সুপার অ্যাডমিন ভিউতে শুধু সারাংশ দেখানো হয় (সদস্য সংখ্যা, প্ল্যান, পেমেন্ট ইতিহাস)। ক্লাবের তহবিল ব্যালেন্স, চ্যাট বা সদস্যদের ব্যক্তিগত তথ্য এখানে কখনো দেখানো হয় না।
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">সদস্য: <strong>{selectedClub.memberCount} / {selectedClub.memberLimit}</strong></div>
              <div className="rounded-xl bg-slate-50 p-3">অবস্থা: <strong>{SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(selectedClub)]}</strong></div>
              <div className="rounded-xl bg-slate-50 p-3">তৈরি: <strong>{formatBnDate(selectedClub.createdAt)}</strong></div>
              <div className="rounded-xl bg-slate-50 p-3">সর্বশেষ সক্রিয়: <strong>{formatBnDate(selectedClub.lastActiveAt)}</strong></div>
            </div>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="অ্যাকশনের কারণ (অডিট লগে সংরক্ষিত হবে)"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-xs"
              />
              <div className="flex gap-2">
                <select
                  value={newClubPlanId}
                  onChange={(e) => setNewClubPlanId(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-200 px-2 text-xs"
                >
                  {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button type="button" onClick={() => void handleChangeClubPlan(selectedClub)} className="rounded-xl bg-[#059669] px-3 text-xs font-bold text-white">
                  প্ল্যান পরিবর্তন
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={extendDays}
                  onChange={(e) => setExtendDays(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-200 px-3 text-xs"
                />
                <button type="button" onClick={() => void handleExtendExpiry(selectedClub)} className="rounded-xl bg-teal-700 px-3 text-xs font-bold text-white">
                  মেয়াদ বাড়ান (দিন)
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleLifetimeFree(selectedClub)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-100 px-3 text-xs font-bold text-[#065F46]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {selectedClub.lifetimeFree ? 'আজীবন ফ্রি বন্ধ' : 'আজীবন ফ্রি চালু'}
                </button>
                {!selectedClub.isOwnerClub && (
                  <button
                    type="button"
                    onClick={() => void handleToggleSuspend(selectedClub)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-rose-100 px-3 text-xs font-bold text-rose-800"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {selectedClub.suspended ? 'পুনরায় সক্রিয়' : 'স্থগিত করুন'}
                  </button>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">প্রাইভেট নোট (শুধু সুপার অ্যাডমিন)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={clubPrivateNote}
                    onChange={(e) => setClubPrivateNote(e.target.value)}
                    className="min-h-[40px] flex-1 rounded-xl border border-slate-200 px-3 text-xs"
                  />
                  <button type="button" onClick={() => void handleSaveClubNote(selectedClub)} className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white">
                    সংরক্ষণ
                  </button>
                </div>
              </div>

              {/* Club-specific payment history */}
              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-bold text-[#064E3B]">পেমেন্ট ইতিহাস</p>
                {(() => {
                  const clubPays = payments.filter((p) => p.clubId === selectedClub.id);
                  if (clubPays.length === 0) {
                    return <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-[#47635A]">কোনো পেমেন্ট রেকর্ড নেই।</p>;
                  }
                  return (
                    <div className="space-y-1.5">
                      {clubPays.map((p) => (
                        <div key={p.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                          <span>
                            <strong>{p.planName}</strong> ({p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'}) · {PAYMENT_STATUS_BN[p.status] || p.status}
                          </span>
                          <span className="font-bold text-[#065F46]">৳{toBanglaDigits(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User Disable/Enable Modal */}
      {disableTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <form onSubmit={handleToggleUserDisabled} className="w-full max-w-md space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-[#064E3B]">
              {disableTarget.disabled ? 'ব্যবহারকারী পুনরায় সক্রিয় করুন' : 'ব্যবহারকারী বন্ধ করুন'}
            </h2>
            <p className="text-xs text-[#47635A]">
              <strong>{disableTarget.name}</strong> ({disableTarget.email})
            </p>
            <input
              type="text"
              value={disableReason}
              onChange={(e) => setDisableReason(e.target.value)}
              placeholder={disableTarget.disabled ? 'কারণ (ঐচ্ছিক)' : 'বন্ধের কারণ লিখুন (বাধ্যতামূলক)'}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDisableTarget(null)} className="rounded-xl border px-4 py-2 text-xs font-semibold">বাতিল</button>
              <button
                type="submit"
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white ${disableTarget.disabled ? 'bg-[#059669]' : 'bg-rose-600'}`}
              >
                {disableTarget.disabled ? 'সক্রিয় করুন' : 'বন্ধ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Plan Editor Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <form onSubmit={handleSavePlan} className="w-full max-w-md space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-[#064E3B]">প্ল্যান সম্পাদনা</h2>
            <input
              type="text"
              value={editingPlan.name || ''}
              onChange={(e) => setEditingPlan((p) => ({ ...p, name: e.target.value }))}
              placeholder="প্ল্যানের নাম"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
            />
            <input
              type="text"
              value={editingPlan.description || ''}
              onChange={(e) => setEditingPlan((p) => ({ ...p, description: e.target.value }))}
              placeholder="সংক্ষিপ্ত বিবরণ"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={editingPlan.monthlyPrice ?? 0}
                onChange={(e) => setEditingPlan((p) => ({ ...p, monthlyPrice: Number(e.target.value) }))}
                placeholder="মাসিক ৳"
                className="min-h-[42px] rounded-xl border border-slate-200 px-2 text-xs"
              />
              <input
                type="number"
                value={editingPlan.yearlyPrice ?? 0}
                onChange={(e) => setEditingPlan((p) => ({ ...p, yearlyPrice: Number(e.target.value) }))}
                placeholder="বার্ষিক ৳"
                className="min-h-[42px] rounded-xl border border-slate-200 px-2 text-xs"
              />
              <input
                type="number"
                value={editingPlan.memberLimit ?? 50}
                onChange={(e) => setEditingPlan((p) => ({ ...p, memberLimit: Number(e.target.value) }))}
                placeholder="সদস্য সীমা"
                className="min-h-[42px] rounded-xl border border-slate-200 px-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
              {(
                [
                  ['sms', 'SMS সুবিধা'],
                  ['onlinePayment', 'অনলাইন পেমেন্ট'],
                  ['tournament', 'টুর্নামেন্ট'],
                  ['galleryStorage', 'গ্যালারি স্টোরেজ'],
                  ['customSlug', 'নিজস্ব ক্লাব পেজ'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPlan.features?.[key])}
                    onChange={(e) =>
                      setEditingPlan((p) => ({
                        ...p,
                        features: {
                          sms: p?.features?.sms ?? false,
                          onlinePayment: p?.features?.onlinePayment ?? false,
                          tournament: p?.features?.tournament ?? true,
                          galleryStorage: p?.features?.galleryStorage ?? false,
                          customSlug: p?.features?.customSlug ?? true,
                          [key]: e.target.checked,
                        },
                      }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={editingPlan.isActive ?? true}
                onChange={(e) => setEditingPlan((p) => ({ ...p, isActive: e.target.checked }))}
              />
              প্ল্যান সক্রিয় রাখুন
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPlan(null)} className="rounded-xl border px-4 py-2 text-xs font-semibold">বাতিল</button>
              <button type="submit" className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white">সংরক্ষণ</button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Payment Activation Modal */}
      {manualPayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <form onSubmit={handleManualActivate} className="w-full max-w-md space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-[#064E3B]">ম্যানুয়াল পেমেন্ট অ্যাক্টিভেশন</h2>
            <select
              value={manualClubId}
              onChange={(e) => setManualClubId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-xs"
            >
              <option value="">ক্লাব নির্বাচন করুন</option>
              {clubs.filter((c) => !c.isOwnerClub).map((c) => (
                <option key={c.id} value={c.id}>{c.nameBn}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={manualPlanId}
                onChange={(e) => setManualPlanId(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-2 text-xs"
              >
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select
                value={manualCycle}
                onChange={(e) => setManualCycle(e.target.value as 'monthly' | 'yearly')}
                className="min-h-[42px] rounded-xl border border-slate-200 px-2 text-xs"
              >
                <option value="monthly">মাসিক</option>
                <option value="yearly">বার্ষিক</option>
              </select>
            </div>
            <input
              type="text"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="কারণ / রসিদ নম্বর লিখুন (বাধ্যতামূলক)"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setManualPayOpen(false)} className="rounded-xl border px-4 py-2 text-xs font-semibold">বাতিল</button>
              <button type="submit" className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white">সক্রিয় করুন</button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="সুপার অ্যাডমিন নেভিগেশন"
        className="no-scrollbar fixed bottom-3 left-3 right-3 z-30 flex items-center gap-1 overflow-x-auto rounded-full border border-emerald-950/15 bg-[#022C22]/95 px-2 py-1.5 text-white shadow-2xl backdrop-blur-md lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[42px] min-w-[54px] shrink-0 flex-col items-center justify-center rounded-full px-2 text-[9.5px] font-bold transition ${
                active ? 'bg-emerald-500 text-white' : 'text-emerald-100/75'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="mt-0.5 whitespace-nowrap">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
