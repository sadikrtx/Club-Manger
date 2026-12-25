import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  CreditCard,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  MessageCircle,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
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
import { BrandMark } from '../components/BrandMark';
import { ClubInviteTools } from '../components/ClubInviteTools';
import { ClubSwitcher } from '../components/ClubSwitcher';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import { getCurrentMonth } from '../lib/finance';
import { getTodayIso } from '../lib/members';
import { ROLE_META } from '../lib/roles';
import { ClubRole } from '../types/club';
import {
  CLUB_TYPE_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  type ClubMembership,
  type TenantApplication,
  type TenantChatMessage,
  type TenantEntry,
  type TenantFund,
  type TenantMember,
  type TenantNotice,
} from '../types/platform';

type TenantTab = 'home' | 'members' | 'finance' | 'notices' | 'chat' | 'settings';

export function TenantClubWorkspacePage() {
  const { firebaseUser, profile, logout } = useAuth();
  const {
    platformSettings,
    plans,
    activeClub,
    activeClubId,
    activeMembership,
    activeClubStatus,
    activeDaysRemaining,
    visibleBroadcasts,
    dismissBroadcast,
    leaveClub,
  } = usePlatform();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TenantTab>('home');
  const [noticeBanner, setNoticeBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Tenant-scoped collections (strictly under clubs/{clubId}/...)
  const [members, setMembers] = useState<TenantMember[]>([]);
  const [applications, setApplications] = useState<TenantApplication[]>([]);
  const [pendingJoins, setPendingJoins] = useState<ClubMembership[]>([]);
  const [funds, setFunds] = useState<TenantFund[]>([]);
  const [entries, setEntries] = useState<TenantEntry[]>([]);
  const [notices, setNotices] = useState<TenantNotice[]>([]);
  const [messages, setMessages] = useState<TenantChatMessage[]>([]);

  // Member form
  const [memName, setMemName] = useState('');
  const [memMobile, setMemMobile] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memBlood, setMemBlood] = useState('unknown');
  const [memBusy, setMemBusy] = useState(false);

  // Entry form
  const [entryType, setEntryType] = useState<'income' | 'expense'>('income');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryCategory, setEntryCategory] = useState('চাঁদা');
  const [entryNote, setEntryNote] = useState('');
  const [entryBusy, setEntryBusy] = useState(false);

  // Notice form
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeBusy, setNoticeBusy] = useState(false);

  // Chat form
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  // Settings & Secrets (server-side encrypted per clubId)
  const [chandaInput, setChandaInput] = useState('');
  const [thresholdInput, setThresholdInput] = useState('');
  const [sendxStatus, setSendxStatus] = useState({ configured: false, mask: '' });
  const [payverifyStatus, setPayverifyStatus] = useState({ configured: false, mask: '' });
  const [sendxKeyDraft, setSendxKeyDraft] = useState('');
  const [payverifyKeyDraft, setPayverifyKeyDraft] = useState('');
  const [secretBusy, setSecretBusy] = useState(false);

  // Billing
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [billingBusy, setBillingBusy] = useState(false);
  const [lastSessionId, setLastSessionId] = useState('');
  const [billingMessage, setBillingMessage] = useState<string | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNoticeBanner({ type, text });
    window.setTimeout(() => {
      setNoticeBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  useEffect(() => {
    if (!activeClub) return;
    setChandaInput(String(activeClub.chandaAmount ?? 100));
    setThresholdInput(String(activeClub.approvalThreshold ?? 500));
  }, [activeClub]);

  // Live tenant-scoped listeners
  useEffect(() => {
    if (!firebaseUser || !activeClubId) return;
    const clubPath = `clubs/${activeClubId}`;

    const uMem = onSnapshot(
      query(collection(db, clubPath, 'members'), limit(300)),
      (snap) => {
        setMembers(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantMember, 'id'>) }))
            .sort((a, b) => (a.seqNumber || 0) - (b.seqNumber || 0)),
        );
      },
      () => setMembers([]),
    );

    const uApps = onSnapshot(
      query(collection(db, clubPath, 'applications'), limit(100)),
      (snap) => {
        setApplications(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantApplication, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setApplications([]),
    );

    const uFunds = onSnapshot(
      query(collection(db, clubPath, 'funds'), limit(30)),
      (snap) => {
        setFunds(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TenantFund, 'id'>) })));
      },
      () => setFunds([]),
    );

    const uEntries = onSnapshot(
      query(collection(db, clubPath, 'entries'), limit(150)),
      (snap) => {
        setEntries(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantEntry, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setEntries([]),
    );

    const uNotices = onSnapshot(
      query(collection(db, clubPath, 'notices'), limit(60)),
      (snap) => {
        setNotices(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantNotice, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setNotices([]),
    );

    const uChat = onSnapshot(
      query(collection(db, clubPath, 'chatMessages'), limit(120)),
      (snap) => {
        setMessages(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TenantChatMessage, 'id'>) }))
            .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setMessages([]),
    );

    const uJoins = onSnapshot(
      query(
        collection(db, 'clubMemberships'),
        where('clubId', '==', activeClubId),
        where('status', '==', 'pending'),
        limit(50),
      ),
      (snap) => {
        setPendingJoins(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) })));
      },
      () => setPendingJoins([]),
    );

    return () => {
      uMem();
      uApps();
      uFunds();
      uEntries();
      uNotices();
      uChat();
      uJoins();
    };
  }, [firebaseUser, activeClubId]);

  const isPresident = activeMembership?.role === ClubRole.PRESIDENT;

  // Load masked secret statuses (president only)
  useEffect(() => {
    if (!firebaseUser || !activeClubId || !isPresident) return;
    let active = true;
    void (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch(`/api/clubs/${encodeURIComponent(activeClubId)}/secrets/status`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          sendxConfigured?: boolean;
          sendxMask?: string;
          payverifyConfigured?: boolean;
          payverifyMask?: string;
        };
        setSendxStatus({
          configured: Boolean(data.sendxConfigured),
          mask: data.sendxMask || '',
        });
        setPayverifyStatus({
          configured: Boolean(data.payverifyConfigured),
          mask: data.payverifyMask || '',
        });
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser, activeClubId, isPresident]);

  const totalBalance = useMemo(
    () =>
      entries.reduce(
        (sum, e) => (e.type === 'income' ? sum + Number(e.amount || 0) : sum - Number(e.amount || 0)),
        0,
      ),
    [entries],
  );

  if (!activeClub || !firebaseUser) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="glass-surface w-full max-w-md rounded-[24px] p-6 text-center">
          <Building2 className="mx-auto h-10 w-10 text-[#059669]" />
          <h1 className="mt-3 text-xl font-bold text-[#10231C]">কোনো ক্লাব নির্বাচিত নেই</h1>
          <p className="mt-1.5 text-sm text-[#47635A]">
            আপনার নতুন ক্লাব খুলুন অথবা ক্লাব সুইচার থেকে একটি ক্লাব নির্বাচন করুন।
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              to="/create-club"
              className="tap-scale flex min-h-[48px] items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
            >
              আপনার ক্লাব খুলুন
            </Link>
            <Link
              to="/login"
              className="tap-scale flex min-h-[46px] items-center justify-center rounded-2xl border border-[#065F46]/15 bg-white px-5 text-sm font-semibold text-[#065F46]"
            >
              লগইনে ফিরে যান
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isExpired = activeClubStatus === 'expired';
  const isSuspended = activeClubStatus === 'suspended';
  const isReadOnly = isExpired || isSuspended;
  const activeMembersCount = members.filter((m) => m.status === 'active').length;
  const memberLimit = activeClub.memberLimit || 50;
  const limitReached = !activeClub.lifetimeFree && activeMembersCount >= memberLimit;
  const pendingApps = applications.filter((a) => a.status === 'pending');
  const applyUrl = `${window.location.origin}/c/${activeClub.slug}`;

  const handleCopySlug = () => {
    void navigator.clipboard?.writeText(applyUrl).then(
      () => showNotice('success', 'সদস্য আবেদন লিংক কপি হয়েছে।'),
      () => showNotice('error', 'লিংক কপি করা যায়নি।'),
    );
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      showNotice('error', 'ক্লাবটি বর্তমানে রিড-অনলি অবস্থায় আছে।');
      return;
    }
    if (limitReached) {
      showNotice('error', `আপনার প্ল্যানের সর্বোচ্চ ${memberLimit} জন সদস্যের সীমা পূর্ণ হয়েছে। নতুন সদস্য যোগ করতে প্ল্যান আপগ্রেড করুন।`);
      return;
    }
    if (!memName.trim() || memMobile.replace(/[^0-9]/g, '').length < 10) {
      showNotice('error', 'সদস্যের নাম ও সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    setMemBusy(true);
    try {
      const nextSeq = members.reduce((m, x) => Math.max(m, x.seqNumber || 0), 0) + 1;
      const memberRef = doc(collection(db, 'clubs', activeClub.id, 'members'));
      const batch = writeBatch(db);
      batch.set(memberRef, {
        id: memberRef.id,
        clubId: activeClub.id,
        memberNumber: `CLB-${String(nextSeq).padStart(3, '0')}`,
        seqNumber: nextSeq,
        name: memName.trim().slice(0, 100),
        mobile: memMobile.trim().slice(0, 30),
        email: memEmail.trim().toLowerCase().slice(0, 128),
        bloodGroup: memBlood,
        role: ClubRole.MEMBER,
        status: 'active',
        chandaStartMonth: getCurrentMonth(),
        joinedDate: getTodayIso(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'clubs', activeClub.id), {
        memberCount: increment(1),
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setMemName('');
      setMemMobile('');
      setMemEmail('');
      setMemBlood('unknown');
      showNotice('success', 'নতুন সদস্য যোগ করা হয়েছে।');
    } catch {
      showNotice('error', 'সদস্য যোগ করা যায়নি।');
    } finally {
      setMemBusy(false);
    }
  };

  const handleApproveApp = async (app: TenantApplication) => {
    if (isReadOnly || limitReached) {
      showNotice(
        'error',
        limitReached
          ? `সদস্য সীমা (${memberLimit}) পূর্ণ। আপগ্রেড করে অনুমোদন করুন।`
          : 'রিড-অনলি অবস্থায় অনুমোদন করা যাবে না।',
      );
      return;
    }
    try {
      const nextSeq = members.reduce((m, x) => Math.max(m, x.seqNumber || 0), 0) + 1;
      const memberRef = doc(collection(db, 'clubs', activeClub.id, 'members'));
      const batch = writeBatch(db);
      batch.set(memberRef, {
        id: memberRef.id,
        clubId: activeClub.id,
        memberNumber: `CLB-${String(nextSeq).padStart(3, '0')}`,
        seqNumber: nextSeq,
        name: app.name,
        mobile: app.mobile,
        email: app.email,
        bloodGroup: app.bloodGroup || 'unknown',
        role: ClubRole.MEMBER,
        status: 'active',
        chandaStartMonth: getCurrentMonth(),
        joinedDate: getTodayIso(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'clubs', activeClub.id, 'applications', app.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'clubs', activeClub.id), {
        memberCount: increment(1),
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showNotice('success', `${app.name} সদস্য হিসেবে অনুমোদিত হয়েছেন।`);
    } catch {
      showNotice('error', 'আবেদন অনুমোদন করা যায়নি।');
    }
  };

  const handleJoinDecision = async (req: ClubMembership, decision: 'active' | 'rejected') => {
    if (!isPresident || isReadOnly) return;
    try {
      await updateDoc(doc(db, 'clubMemberships', req.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      showNotice(
        'success',
        decision === 'active'
          ? 'সদস্যকে ক্লাবে অনুমোদন করা হয়েছে।'
          : 'যোগদানের অনুরোধ প্রত্যাখ্যান করা হয়েছে।',
      );
    } catch {
      showNotice('error', 'অনুরোধ হালনাগাদ করা যায়নি।');
    }
  };

  const handleAddEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      showNotice('error', 'রিড-অনলি অবস্থায় নতুন হিসাব যোগ করা যাবে না।');
      return;
    }
    const amt = Number(entryAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('error', 'সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    setEntryBusy(true);
    try {
      const fund = funds[0];
      const entryRef = doc(collection(db, 'clubs', activeClub.id, 'entries'));
      const batch = writeBatch(db);
      batch.set(entryRef, {
        id: entryRef.id,
        clubId: activeClub.id,
        fundId: fund?.id || 'general',
        fundName: fund?.name || 'সাধারণ তহবিল',
        type: entryType,
        amount: amt,
        category: entryCategory.trim() || (entryType === 'income' ? 'আয়' : 'ব্যয়'),
        note: entryNote.trim().slice(0, 300),
        date: getTodayIso(),
        createdBy: firebaseUser.uid,
        createdByName: profile?.name || firebaseUser.displayName || 'সদস্য',
        createdAt: serverTimestamp(),
      });
      if (fund) {
        batch.update(doc(db, 'clubs', activeClub.id, 'funds', fund.id), {
          balance: increment(entryType === 'income' ? amt : -amt),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'clubs', activeClub.id), {
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setEntryAmount('');
      setEntryNote('');
      showNotice('success', 'হিসাব এন্ট্রি সংরক্ষণ হয়েছে।');
    } catch {
      showNotice('error', 'হিসাব এন্ট্রি সংরক্ষণ করা যায়নি।');
    } finally {
      setEntryBusy(false);
    }
  };

  const handleAddNotice = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !noticeTitle.trim() || !noticeBody.trim()) return;
    setNoticeBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', activeClub.id, 'notices'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClub.id,
        title: noticeTitle.trim().slice(0, 140),
        body: noticeBody.trim().slice(0, 1500),
        pinned: false,
        createdBy: firebaseUser.uid,
        createdByName: profile?.name || firebaseUser.displayName || 'কমিটি',
        createdAt: serverTimestamp(),
      });
      setNoticeTitle('');
      setNoticeBody('');
      showNotice('success', 'নোটিশ প্রকাশিত হয়েছে।');
    } catch {
      showNotice('error', 'নোটিশ প্রকাশ করা যায়নি।');
    } finally {
      setNoticeBusy(false);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !chatText.trim()) return;
    setChatBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', activeClub.id, 'chatMessages'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClub.id,
        text: chatText.trim().slice(0, 1000),
        senderUid: firebaseUser.uid,
        senderName: profile?.name || firebaseUser.displayName || 'সদস্য',
        senderRole: activeMembership?.role || ClubRole.MEMBER,
        createdAt: serverTimestamp(),
      });
      setChatText('');
    } catch {
      showNotice('error', 'বার্তা পাঠানো যায়নি।');
    } finally {
      setChatBusy(false);
    }
  };

  const handleSaveClubSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPresident || isReadOnly) return;
    try {
      await updateDoc(doc(db, 'clubs', activeClub.id), {
        chandaAmount: Math.max(0, Number(chandaInput) || 0),
        approvalThreshold: Math.max(0, Number(thresholdInput) || 0),
        updatedAt: serverTimestamp(),
      });
      showNotice('success', 'ক্লাব সেটিংস সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleSaveSecret = async (type: 'sendx' | 'payverify') => {
    const value = type === 'sendx' ? sendxKeyDraft.trim() : payverifyKeyDraft.trim();
    if (!value) return;
    setSecretBusy(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(`/api/clubs/${encodeURIComponent(activeClub.id)}/secrets`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ type, value }),
      });
      const data = (await res.json()) as { error?: string; mask?: string };
      if (!res.ok) {
        showNotice('error', data.error || 'কী সংরক্ষণ করা যায়নি।');
        return;
      }
      if (type === 'sendx') {
        setSendxStatus({ configured: true, mask: data.mask || '••••••' });
        setSendxKeyDraft('');
      } else {
        setPayverifyStatus({ configured: true, mask: data.mask || '••••••' });
        setPayverifyKeyDraft('');
      }
      showNotice('success', 'গোপন API Key সার্ভারে এনক্রিপ্টেড অবস্থায় সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setSecretBusy(false);
    }
  };

  const handleStartCheckout = async (planId: string) => {
    setBillingBusy(true);
    setBillingMessage(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clubId: activeClub.id,
          planId,
          billingCycle,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        configured?: boolean;
        checkoutUrl?: string;
        sessionId?: string;
        message?: string;
      };
      if (!res.ok) {
        showNotice('error', data.error || 'পেমেন্ট শুরু করা যায়নি।');
        return;
      }
      if (data.sessionId) setLastSessionId(data.sessionId);
      if (data.configured && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setBillingMessage(
        data.message ||
          'অনলাইন পেমেন্ট গেটওয়ে এখনো কনফিগার করা হয়নি। সুপার অ্যাডমিনের মাধ্যমে প্ল্যান সক্রিয় করুন।',
      );
    } catch {
      showNotice('error', 'পেমেন্ট সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleCancelCheckout = async () => {
    if (!lastSessionId) return;
    try {
      const token = await firebaseUser.getIdToken();
      await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sessionId: lastSessionId }),
      });
      setLastSessionId('');
      setBillingMessage('আগের পেমেন্ট সেশন বাতিল হয়েছে। নতুন করে শুরু করতে পারেন।');
    } catch {
      showNotice('error', 'সেশন বাতিল করা যায়নি।');
    }
  };

  const handleLeaveClub = async () => {
    if (isPresident) {
      showNotice('error', 'একমাত্র সভাপতি ক্লাব ছাড়তে পারবেন না।');
      return;
    }
    try {
      await leaveClub(activeClub.id);
      navigate('/home', { replace: true });
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'বের হওয়া যায়নি।');
    }
  };

  const navItems: Array<{ id: TenantTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'হোম', icon: Home },
    { id: 'members', label: 'সদস্য', icon: Users },
    { id: 'finance', label: 'হিসাব', icon: Wallet },
    { id: 'notices', label: 'নোটিশ', icon: Megaphone },
    { id: 'chat', label: 'চ্যাট', icon: MessageCircle },
    { id: 'settings', label: 'সেটিংস', icon: Settings },
  ];

  const statusLabel = activeClubStatus
    ? SUBSCRIPTION_STATUS_LABELS[activeClubStatus]
    : 'সক্রিয়';

  return (
    <div className="relative z-10 min-h-dvh pb-24 lg:pb-8 lg:pl-[260px]">
      {/* Desktop Sidebar */}
      <aside className="glass-surface fixed bottom-3 left-3 top-3 z-30 hidden w-[236px] flex-col rounded-[24px] p-4 lg:flex">
        <div className="flex items-center gap-2.5">
          <BrandMark monogram={(activeClub.nameBn || 'ক').trim().slice(0, 2)} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#065F46]">{activeClub.nameBn}</p>
            <p className="truncate text-[11px] text-[#47635A]">
              {activeClub.district} · {CLUB_TYPE_LABELS[activeClub.clubType]}
            </p>
          </div>
        </div>

        <div className="mt-3">
          <ClubSwitcher compact />
        </div>

        <nav className="mt-4 flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`tap-scale flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-semibold ${
                  active
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'text-[#47635A] hover:bg-white/85 hover:text-[#10231C]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[#065F46]/10 pt-3">
          <Link
            to="/profile"
            className="flex min-h-[40px] items-center justify-between rounded-xl bg-white/80 px-3 text-xs font-semibold text-[#10231C]"
          >
            <span className="truncate">{profile?.name || firebaseUser.displayName || 'প্রোফাইল'}</span>
            <span className="text-[10px] text-[#059669]">
              {ROLE_META[activeMembership?.role || ClubRole.MEMBER]?.label}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="tap-scale flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="glass-surface sticky top-0 z-30 flex flex-col gap-2 rounded-b-[18px] px-4 py-2.5 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <BrandMark monogram={(activeClub.nameBn || 'ক').trim().slice(0, 2)} size="sm" className="!h-8 !w-8" />
            <span className="truncate text-sm font-bold text-[#065F46]">
              {activeClub.nameBn}
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              isExpired || isSuspended
                ? 'bg-rose-100 text-rose-800'
                : activeClubStatus === 'trial'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-[#065F46]'
            }`}
          >
            {statusLabel}
          </span>
        </div>
        <ClubSwitcher compact />
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-6xl space-y-4 px-4 pt-4 lg:px-6 lg:pt-6">
        {noticeBanner && (
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              noticeBanner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46]'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <span>{noticeBanner.text}</span>
            <button type="button" onClick={() => setNoticeBanner(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Platform Broadcast Banners */}
        {visibleBroadcasts.map((b) => (
          <div
            key={b.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-emerald-950"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold">{b.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">{b.message}</p>
            </div>
            <button
              type="button"
              onClick={() => void dismissBroadcast(b.id)}
              aria-label="বন্ধ করুন"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}

        {/* Read-only Paywall / Suspended Notices (data preserved, NEVER deleted) */}
        {isSuspended && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-900">
            <p className="flex items-center gap-2 text-sm font-bold">
              <Lock className="h-4 w-4" />
              <span>এই ক্লাবটি সাময়িকভাবে স্থগিত করা হয়েছে</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              কারণ: {activeClub.suspendReason || 'অ্যাডমিন যাচাই চলছে।'} আপনার সব ডেটা নিরাপদে সংরক্ষিত আছে (শুধু দেখার জন্য খোলা)।
            </p>
          </div>
        )}

        {isExpired && !isSuspended && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <Lock className="h-4 w-4 text-amber-700" />
                <span>ফ্রি ট্রায়াল বা সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে</span>
              </p>
              <p className="mt-0.5 text-xs text-amber-900">
                আপনার ক্লাবের কোনো ডেটা মুছে ফেলা হয়নি। সব তথ্য এখন রিড-অনলি অবস্থায় দেখা যাচ্ছে — চালু রাখতে নবায়ন করুন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className="tap-scale inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl bg-amber-700 px-4 text-xs font-bold text-white hover:bg-amber-800"
            >
              প্ল্যান নবায়ন করুন
            </button>
          </div>
        )}

        {/* Cross-promo card for owner's products (shown ONLY on free/trial clubs when enabled) */}
        {platformSettings.crossPromoEnabled &&
          activeClubStatus === 'trial' &&
          platformSettings.crossPromoTitle && (
            <div className="glass-surface flex flex-col gap-2 rounded-2xl border border-emerald-200 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#065F46]">{platformSettings.crossPromoTitle}</p>
                <p className="text-xs text-[#47635A]">{platformSettings.crossPromoText}</p>
              </div>
              {platformSettings.crossPromoLink && (
                <a
                  href={platformSettings.crossPromoLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                >
                  <span>বিস্তারিত</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

        {/* HOME TAB */}
        {tab === 'home' && (
          <div className="space-y-4">
            <section className="glass-surface rounded-[24px] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-[#10231C] sm:text-2xl">
                      {activeClub.nameBn}
                    </h1>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        activeClubStatus === 'trial'
                          ? 'bg-amber-100 text-amber-800'
                          : activeClubStatus === 'active' || activeClubStatus === 'lifetime_free'
                            ? 'bg-emerald-100 text-[#065F46]'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {statusLabel}
                      {activeClubStatus === 'trial' && activeDaysRemaining !== null
                        ? ` · ${Math.max(0, activeDaysRemaining)} দিন বাকি`
                        : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#47635A]">
                    {activeClub.nameEn} · {activeClub.district} · প্ল্যান: {activeClub.planName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopySlug}
                  className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>আবেদন লিংক কপি করুন</span>
                </button>
              </div>
            </section>

            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <article className="list-card rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">মোট সদস্য</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#065F46]">
                  {activeMembersCount}
                  <span className="ml-1 text-xs font-medium text-[#47635A]">/ {memberLimit}</span>
                </p>
              </article>
              <article className="list-card rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">তহবিল ব্যালেন্স</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
                  ৳{totalBalance}
                </p>
              </article>
              <article className="list-card rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">অপেক্ষমাণ আবেদন</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-700">
                  {pendingApps.length}
                </p>
              </article>
              <article className="list-card rounded-[22px] p-4">
                <p className="text-xs font-semibold text-[#47635A]">নোটিশ</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
                  {notices.length}
                </p>
              </article>
            </section>
          </div>
        )}

        {/* MEMBERS TAB */}
        {tab === 'members' && (
          <div className="space-y-4">
            {limitReached && (
              <div className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-semibold text-amber-950">
                  সদস্য সীমা ({memberLimit} জন) পূর্ণ হয়েছে। নতুন সদস্য যোগ করতে প্ল্যান আপগ্রেড করুন।
                </p>
                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  className="tap-scale inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                >
                  আপগ্রেড করুন
                </button>
              </div>
            )}

            {isPresident && !isReadOnly && (
              <form onSubmit={handleAddMember} className="glass-surface rounded-[24px] p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#10231C]">নতুন সদস্য যোগ করুন</h2>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    type="text"
                    value={memName}
                    onChange={(e) => setMemName(e.target.value)}
                    placeholder="পূর্ণ নাম *"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <input
                    type="tel"
                    value={memMobile}
                    onChange={(e) => setMemMobile(e.target.value)}
                    placeholder="মোবাইল নম্বর *"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <input
                    type="email"
                    value={memEmail}
                    onChange={(e) => setMemEmail(e.target.value)}
                    placeholder="ইমেইল (ঐচ্ছিক)"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={memBusy || limitReached}
                    className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{memBusy ? 'যোগ হচ্ছে…' : 'সদস্য যোগ করুন'}</span>
                  </button>
                </div>
              </form>
            )}

            {pendingApps.length > 0 && isPresident && (
              <section className="glass-surface rounded-[24px] p-4">
                <h2 className="text-sm font-bold text-[#065F46]">
                  নতুন সদস্য আবেদন ({pendingApps.length})
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {pendingApps.map((app) => (
                    <div
                      key={app.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#10231C]">{app.name}</p>
                        <p className="text-xs text-[#47635A]">{app.mobile} · {app.bloodGroup}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleApproveApp(app)}
                        className="tap-scale inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>অনুমোদন</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {pendingJoins.length > 0 && isPresident && (
              <section className="glass-surface rounded-[24px] p-4">
                <h2 className="text-sm font-bold text-[#065F46]">
                  অ্যাকাউন্ট যোগদানের অনুরোধ ({pendingJoins.length})
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {pendingJoins.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {req.clubNameBn} — নতুন সদস্য
                        </p>
                        <p className="truncate text-xs text-[#47635A]">UID: {req.uid.slice(0, 10)}…</p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleJoinDecision(req, 'active')}
                          className="tap-scale inline-flex min-h-[36px] items-center rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                        >
                          অনুমোদন
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleJoinDecision(req, 'rejected')}
                          className="tap-scale inline-flex min-h-[36px] items-center rounded-xl bg-rose-50 px-2.5 text-xs font-bold text-rose-700"
                        >
                          বাতিল
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <ClubInviteTools
              clubId={activeClub.id}
              clubSlug={activeClub.slug}
              clubNameBn={activeClub.nameBn}
              district={activeClub.district}
              initialClubCode={activeClub.clubCode || ''}
              canManage={isPresident}
              onToast={showNotice}
            />

            <section className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {members.map((m) => (
                <article key={m.id} className="list-card rounded-[20px] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#10231C]">{m.name}</p>
                      <p className="text-xs text-[#47635A]">{m.mobile}</p>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                      {m.memberNumber}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#47635A]">
                    {ROLE_META[m.role]?.label || 'সদস্য'} · রক্ত: {m.bloodGroup === 'unknown' ? 'জানা নেই' : m.bloodGroup}
                  </p>
                </article>
              ))}
            </section>
          </div>
        )}

        {/* FINANCE TAB */}
        {tab === 'finance' && (
          <div className="space-y-4">
            <section className="glass-surface rounded-[24px] p-5">
              <p className="text-xs font-semibold text-[#47635A]">মোট ক্লাব ব্যালেন্স</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#064E3B]">
                ৳{totalBalance}
              </p>
            </section>

            {isPresident && !isReadOnly && (
              <form onSubmit={handleAddEntry} className="glass-surface rounded-[24px] p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#10231C]">নতুন আয় / ব্যয় এন্ট্রি</h2>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <select
                    value={entryType}
                    onChange={(e) => setEntryType(e.target.value as 'income' | 'expense')}
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  >
                    <option value="income">আয় (+)</option>
                    <option value="expense">ব্যয় (-)</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    placeholder="টাকার পরিমাণ *"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <input
                    type="text"
                    value={entryCategory}
                    onChange={(e) => setEntryCategory(e.target.value)}
                    placeholder="খাত (যেমন: চাঁদা)"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <input
                    type="text"
                    value={entryNote}
                    onChange={(e) => setEntryNote(e.target.value)}
                    placeholder="মন্তব্য (ঐচ্ছিক)"
                    className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={entryBusy}
                    className="tap-scale min-h-[46px] rounded-xl bg-[#059669] px-4 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {entryBusy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ'}
                  </button>
                </div>
              </form>
            )}

            <section className="space-y-2.5">
              {entries.length === 0 ? (
                <div className="glass-surface rounded-2xl p-6 text-center text-sm text-[#47635A]">
                  এখনো কোনো লেনদেন যুক্ত হয়নি।
                </div>
              ) : (
                entries.map((entry) => (
                  <article
                    key={entry.id}
                    className="list-card flex items-center justify-between gap-3 rounded-[20px] p-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#10231C]">{entry.category}</p>
                      <p className="truncate text-xs text-[#47635A]">
                        {entry.date} {entry.note ? `· ${entry.note}` : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-base font-extrabold tabular-nums ${
                        entry.type === 'income' ? 'text-[#059669]' : 'text-rose-600'
                      }`}
                    >
                      {entry.type === 'income' ? '+' : '-'}৳{entry.amount}
                    </span>
                  </article>
                ))
              )}
            </section>
          </div>
        )}

        {/* NOTICES TAB */}
        {tab === 'notices' && (
          <div className="space-y-4">
            {isPresident && !isReadOnly && (
              <form onSubmit={handleAddNotice} className="glass-surface space-y-3 rounded-[24px] p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#10231C]">নতুন নোটিশ প্রকাশ করুন</h2>
                <input
                  type="text"
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="নোটিশের শিরোনাম *"
                  className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <textarea
                  rows={3}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="বিস্তারিত লিখুন *"
                  className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={noticeBusy}
                  className="tap-scale inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-bold text-white"
                >
                  {noticeBusy ? 'প্রকাশ হচ্ছে…' : 'প্রকাশ করুন'}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {notices.map((n) => (
                <article key={n.id} className="list-card rounded-[20px] p-4">
                  <h3 className="text-base font-bold text-[#10231C]">{n.title}</h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#47635A]">
                    {n.body}
                  </p>
                  <p className="mt-2 text-[11px] text-[#47635A]/80">প্রকাশক: {n.createdByName}</p>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* CHAT TAB */}
        {tab === 'chat' && (
          <section className="glass-surface flex h-[70dvh] flex-col rounded-[24px] p-4">
            <h2 className="border-b border-[#065F46]/10 pb-2.5 text-sm font-bold text-[#065F46]">
              ক্লাব চ্যাট ({activeClub.nameBn})
            </h2>
            <div className="flex-1 space-y-2.5 overflow-y-auto py-3">
              {messages.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#47635A]">
                  এখনো কোনো বার্তা নেই। প্রথম বার্তা পাঠান!
                </p>
              ) : (
                messages.map((msg) => {
                  const mine = msg.senderUid === firebaseUser.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <span className="mb-0.5 text-[10px] font-semibold text-[#47635A]">
                        {msg.senderName}
                      </span>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                          mine
                            ? 'bg-[#059669] text-white'
                            : 'bg-white text-[#10231C] shadow-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <form onSubmit={handleSendChat} className="flex gap-2 border-t border-[#065F46]/10 pt-3">
              <input
                type="text"
                disabled={isReadOnly}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={isReadOnly ? 'রিড-অনলি অবস্থায় বার্তা বন্ধ' : 'বার্তা লিখুন…'}
                className="min-h-[46px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-sm disabled:bg-slate-100"
              />
              <button
                type="submit"
                disabled={chatBusy || isReadOnly}
                className="tap-scale flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white disabled:opacity-50"
              >
                <Send className="h-4.5 w-4.5" />
              </button>
            </form>
          </section>
        )}

        {/* SETTINGS & BILLING TAB */}
        {tab === 'settings' && (
          <div className="space-y-4">
            {/* Club Billing & Upgrade */}
            <section className="glass-surface rounded-[24px] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                    <CreditCard className="h-5 w-5 text-[#059669]" />
                    <span>প্ল্যান ও সাবস্ক্রিপশন</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-[#47635A]">
                    বর্তমান প্ল্যান: <strong>{activeClub.planName}</strong> ({statusLabel})
                  </p>
                </div>
                <div className="inline-flex rounded-xl border border-[#065F46]/15 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                      billingCycle === 'monthly' ? 'bg-[#059669] text-white' : 'text-[#47635A]'
                    }`}
                  >
                    মাসিক
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                      billingCycle === 'yearly' ? 'bg-[#059669] text-white' : 'text-[#47635A]'
                    }`}
                  >
                    বার্ষিক (২ মাস ফ্রি)
                  </button>
                </div>
              </div>

              {billingMessage && (
                <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>{billingMessage}</span>
                  </div>
                  {lastSessionId && (
                    <button
                      type="button"
                      onClick={() => void handleCancelCheckout()}
                      className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-bold text-amber-900"
                    >
                      সেশন বাতিল
                    </button>
                  )}
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                {plans
                  .filter((p) => p.isActive)
                  .map((plan) => {
                    const price = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
                    const isCurrent = activeClub.planId === plan.id;
                    return (
                      <article
                        key={plan.id}
                        className={`rounded-2xl border p-4 ${
                          isCurrent ? 'border-[#059669] bg-emerald-50/70' : 'border-[#065F46]/12 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-base font-bold text-[#10231C]">{plan.name}</h3>
                          {isCurrent && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                              <Check className="h-3 w-3" /> বর্তমান
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-2xl font-extrabold text-[#064E3B]">
                          ৳{price}
                          <span className="ml-1 text-xs font-medium text-[#47635A]">
                            /{billingCycle === 'yearly' ? 'বছর' : 'মাস'}
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[#47635A]">
                          সর্বোচ্চ {plan.memberLimit} সদস্য
                        </p>
                        {isPresident && !activeClub.lifetimeFree && (
                          <button
                            type="button"
                            disabled={billingBusy}
                            onClick={() => void handleStartCheckout(plan.id)}
                            className="tap-scale mt-3 flex min-h-[42px] w-full items-center justify-center rounded-xl bg-[#059669] text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                          >
                            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                            <span>PayVerify দিয়ে পরিশোধ</span>
                          </button>
                        )}
                      </article>
                    );
                  })}
              </div>
            </section>

            {/* President Club Settings & Masked Secrets */}
            {isPresident && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <form onSubmit={handleSaveClubSettings} className="glass-surface space-y-3 rounded-[24px] p-5">
                  <h3 className="text-sm font-bold text-[#10231C]">সাধারণ ক্লাব সেটিংস</h3>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">মাসিক চাঁদার পরিমাণ (৳)</label>
                    <input
                      type="number"
                      value={chandaInput}
                      onChange={(e) => setChandaInput(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#47635A]">খরচ অনুমোদনের সীমা (৳)</label>
                    <input
                      type="number"
                      value={thresholdInput}
                      onChange={(e) => setThresholdInput(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isReadOnly}
                    className="tap-scale min-h-[44px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    সেটিংস সংরক্ষণ করুন
                  </button>
                </form>

                <div className="glass-surface space-y-3 rounded-[24px] p-5">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#10231C]">
                    <KeyRound className="h-4 w-4 text-[#059669]" />
                    <span>গোপন গেটওয়ে কী (শুধু এই ক্লাবের জন্য, মাস্ক করা)</span>
                  </h3>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#47635A]">
                      SendX API Key {sendxStatus.configured ? `(${sendxStatus.mask})` : '(সেট করা নেই)'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={sendxKeyDraft}
                        onChange={(e) => setSendxKeyDraft(e.target.value)}
                        placeholder="sxb_..."
                        className="min-h-[44px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={secretBusy || !sendxKeyDraft.trim()}
                        onClick={() => void handleSaveSecret('sendx')}
                        className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white disabled:opacity-50"
                      >
                        সংরক্ষণ
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#47635A]">
                      PayVerify Store Key {payverifyStatus.configured ? `(${payverifyStatus.mask})` : '(সেট করা নেই)'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={payverifyKeyDraft}
                        onChange={(e) => setPayverifyKeyDraft(e.target.value)}
                        placeholder="PayVerify key"
                        className="min-h-[44px] flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={secretBusy || !payverifyKeyDraft.trim()}
                        onClick={() => void handleSaveSecret('payverify')}
                        className="rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white disabled:opacity-50"
                      >
                        সংরক্ষণ
                      </button>
                    </div>
                  </div>
                  <p className="flex items-center gap-1 text-[11px] text-[#47635A]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                    <span>এই কী শুধু সার্ভারে এনক্রিপ্টেড থাকে; অন্য ক্লাব বা সুপার অ্যাডমিন দেখতে পারে না।</span>
                  </p>
                </div>
              </div>
            )}

            {!isPresident && (
              <div className="glass-surface flex items-center justify-between gap-3 rounded-2xl p-4">
                <p className="text-xs text-[#47635A]">
                  ক্লাব ছাড়লেও আপনার অ্যাকাউন্ট থাকবে; পুনরায় যোগ দিতে অনুমোদন লাগবে।
                </p>
                <button
                  type="button"
                  onClick={() => void handleLeaveClub()}
                  className="shrink-0 rounded-xl bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  ক্লাব ছাড়ুন
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile Floating Glass Bottom Navigation */}
      <nav className="glass-surface fixed bottom-3 left-3 right-3 z-30 flex items-center justify-around rounded-full px-2 py-1.5 shadow-xl lg:hidden">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`tap-scale flex min-h-[44px] flex-1 flex-col items-center justify-center rounded-full text-[10px] font-bold ${
                active ? 'bg-[#059669] text-white' : 'text-[#47635A]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="mt-0.5">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`tap-scale flex min-h-[44px] flex-1 flex-col items-center justify-center rounded-full text-[10px] font-bold ${
            tab === 'settings' ? 'bg-[#059669] text-white' : 'text-[#47635A]'
          }`}
        >
          <Settings className="h-4.5 w-4.5" />
          <span className="mt-0.5">সেটিংস</span>
        </button>
      </nav>
    </div>
  );
}
