import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileEdit,
  Filter,
  Mail,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { BanglaDateInput } from '../BanglaDateInput';
import { BanglaTimeInput } from '../BanglaTimeInput';
import { BrandMark } from '../BrandMark';
import { SkeletonCards } from '../SkeletonCards';
import { db } from '../../lib/firebase';
import { BANGLA_MONTHS, getPlanNameBn, toBanglaDigits } from '../../lib/format';
import { formatTimeBnEn } from '../../lib/datetime';
import {
  type BroadcastChannel,
  type BroadcastReadRecord,
  type BroadcastSegment,
  type ClubRecord,
  type PlatformBroadcast,
  type SubscriptionPlan,
  getDaysRemaining,
  getEffectiveClubStatus,
} from '../../types/platform';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminCard,
  AdminConfirmModal,
  AdminEmptyState,
  AdminToggleSwitch,
} from './AdminUI';

interface BroadcastTemplate {
  key: string;
  label: string;
  title: string;
  message: string;
  defaultSegment: BroadcastSegment;
}

const DEFAULT_TEMPLATES: BroadcastTemplate[] = [
  {
    key: 'welcome',
    label: 'স্বাগতম বার্তা',
    title: 'ক্লাব ম্যানেজারে স্বাগতম',
    message:
      'আপনার ক্লাবের ডিজিটাল পোর্টাল সফলভাবে চালু হয়েছে। সদস্য তালিকা, চাঁদা ও নোটিশ বোর্ড সেটআপ করে এখনই পরিচালনা শুরু করুন।',
    defaultSegment: 'all',
  },
  {
    key: 'maintenance',
    label: 'রক্ষণাবেক্ষণ বিজ্ঞপ্তি',
    title: 'সাময়িক সিস্টেম রক্ষণাবেক্ষণ বিজ্ঞপ্তি',
    message:
      'আরও দ্রুত ও নিরাপদ সেবার জন্য আমাদের সার্ভার আপডেট করা হবে। নির্ধারিত সময়ে কয়েক মিনিটের জন্য সেবা সাময়িকভাবে ধীর হতে পারে।',
    defaultSegment: 'all',
  },
  {
    key: 'new_feature',
    label: 'নতুন ফিচার আপডেট',
    title: 'নতুন সুবিধা যুক্ত হয়েছে',
    message:
      'আপনার ক্লাব ড্যাশবোর্ডে নতুন রিপোর্ট, সদস্য যাচাই এবং দ্রুত নোটিশ সুবিধা যুক্ত করা হয়েছে। এখনই দেখে নিন।',
    defaultSegment: 'all',
  },
  {
    key: 'payment_reminder',
    label: 'সদস্য ও হিসাব রিমাইন্ডার',
    title: 'মাসিক হিসাব ও সদস্য তথ্য হালনাগাদ',
    message:
      'এই মাসের চাঁদা আদায়, তহবিল হিসাব এবং নতুন সদস্য আবেদনগুলো যাচাই করে হালনাগাদ রাখার অনুরোধ করা হলো।',
    defaultSegment: 'presidents',
  },
];

const TEMPLATE_STORAGE_KEY = 'cm_sa_broadcast_templates_v1';

const SEGMENT_LABEL: Record<BroadcastSegment, string> = {
  all: 'সব ক্লাব',
  presidents: 'শুধু ক্লাব সভাপতিরা',
  specific: 'নির্দিষ্ট ক্লাবসমূহ',
  plan: 'নির্দিষ্ট প্ল্যান',
  trial: 'ট্রায়াল ক্লাব',
  expiring: 'মেয়াদ শেষ হচ্ছে',
};

function formatBnDateTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(
    d.getFullYear(),
  )}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

interface Props {
  appName: string;
  logoUrl: string | null;
  clubs: ClubRecord[];
  plans: SubscriptionPlan[];
  broadcasts: PlatformBroadcast[];
  loadingBroadcasts: boolean;
  loadingClubs: boolean;
  sellModeEnabled: boolean;
  adminUid: string;
  adminName: string;
  onRefreshBroadcasts: () => Promise<void>;
  onLogAudit: (
    action: string,
    targetType: 'broadcast',
    targetId: string,
    targetName: string,
    reason: string,
  ) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function AdminBroadcastSection({
  appName,
  logoUrl,
  clubs,
  plans,
  broadcasts,
  loadingBroadcasts,
  loadingClubs,
  sellModeEnabled,
  adminUid,
  adminName,
  onRefreshBroadcasts,
  onLogAudit,
  onToast,
}: Props) {
  const [templates, setTemplates] = useState<BroadcastTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BroadcastTemplate[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_TEMPLATES;
  });
  const [activeTemplateKey, setActiveTemplateKey] = useState<string>('');

  // Composer state
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [segment, setSegment] = useState<BroadcastSegment>('all');
  const [planId, setPlanId] = useState<string>(plans[0]?.id || 'standard');
  const [selectedClubIds, setSelectedClubIds] = useState<string[]>([]);
  const [clubSearch, setClubSearch] = useState('');
  const [channels, setChannels] = useState<BroadcastChannel[]>(['in_app']);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('09:00');
  const [submitting, setSubmitting] = useState(false);

  // Confirm modals
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [resendTarget, setResendTarget] = useState<{
    broadcast: PlatformBroadcast;
    unreadClubs: ClubRecord[];
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlatformBroadcast | null>(null);

  // History + read receipts
  const [historyFilter, setHistoryFilter] = useState<'all' | 'sent' | 'scheduled' | 'draft'>('all');
  const [readRecords, setReadRecords] = useState<BroadcastReadRecord[]>([]);
  const [readsLoading, setReadsLoading] = useState(false);
  const [expandedBroadcastId, setExpandedBroadcastId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch('/api/platform/channel-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { emailConfigured?: boolean } | null) => {
        if (active && typeof data?.emailConfigured === 'boolean') {
          setEmailConfigured(data.emailConfigured);
        }
      })
      .catch(() => {
        // default false
      });
    return () => {
      active = false;
    };
  }, []);

  const loadReadRecords = useCallback(async () => {
    setReadsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'broadcastReads'), limit(400)));
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BroadcastReadRecord, 'id'>),
      }));
      setReadRecords(list);
    } catch {
      setReadRecords([]);
    } finally {
      setReadsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReadRecords();
  }, [loadReadRecords, broadcasts.length]);

  const activeClubs = useMemo(
    () => clubs.filter((c) => !c.archived && !c.suspended),
    [clubs],
  );

  const filteredClubPicker = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    if (!q) return activeClubs;
    return activeClubs.filter(
      (c) =>
        (c.nameBn || '').toLowerCase().includes(q) ||
        (c.nameEn || '').toLowerCase().includes(q) ||
        (c.district || '').toLowerCase().includes(q) ||
        (c.clubCode || '').toLowerCase().includes(q),
    );
  }, [activeClubs, clubSearch]);

  const matchingClubs = useMemo(() => {
    if (segment === 'all' || segment === 'presidents') return activeClubs;
    if (segment === 'specific') {
      const idSet = new Set(selectedClubIds);
      return activeClubs.filter((c) => idSet.has(c.id));
    }
    if (!sellModeEnabled) return [];
    return activeClubs.filter((c) => {
      const st = getEffectiveClubStatus(c);
      if (segment === 'trial') return st === 'trial';
      if (segment === 'expiring') {
        const d = getDaysRemaining(c);
        return st === 'expired' || (d !== null && d <= 7);
      }
      if (segment === 'plan') return c.planId === planId;
      return false;
    });
  }, [activeClubs, segment, selectedClubIds, sellModeEnabled, planId]);

  const persistTemplates = (next: BroadcastTemplate[]) => {
    setTemplates(next);
    try {
      localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleApplyTemplate = (tpl: BroadcastTemplate) => {
    setActiveTemplateKey(tpl.key);
    setTitle(tpl.title);
    setMessage(tpl.message);
    if (tpl.defaultSegment === 'presidents' || tpl.defaultSegment === 'all') {
      setSegment(tpl.defaultSegment);
    }
  };

  const handleSaveCurrentToTemplate = () => {
    if (!activeTemplateKey || !title.trim() || !message.trim()) return;
    const next = templates.map((t) =>
      t.key === activeTemplateKey
        ? {
            ...t,
            title: title.trim().slice(0, 120),
            message: message.trim().slice(0, 800),
            defaultSegment: segment,
          }
        : t,
    );
    persistTemplates(next);
    onToast('success', 'টেমপ্লেটের লেখা সংরক্ষিত হয়েছে।');
  };

  const handleResetTemplates = () => {
    persistTemplates(DEFAULT_TEMPLATES);
    if (activeTemplateKey) {
      const found = DEFAULT_TEMPLATES.find((t) => t.key === activeTemplateKey);
      if (found) {
        setTitle(found.title);
        setMessage(found.message);
      }
    }
    onToast('success', 'ডিফল্ট টেমপ্লেট পুনরুদ্ধার করা হয়েছে।');
  };

  const toggleSpecificClub = (clubId: string) => {
    setSelectedClubIds((prev) =>
      prev.includes(clubId) ? prev.filter((id) => id !== clubId) : [...prev, clubId],
    );
  };

  const toggleChannel = (ch: BroadcastChannel) => {
    if (ch === 'email' && !emailConfigured) {
      onToast('error', 'ইমেইল সার্ভার কনফিগার করা নেই; বর্তমানে শুধু ইন-অ্যাপ পাঠানো যাবে।');
      return;
    }
    setChannels((prev) => {
      if (prev.includes(ch)) {
        return prev.length === 1 ? prev : prev.filter((c) => c !== ch);
      }
      return [...prev, ch];
    });
  };

  const resolveScheduleDate = (): Date | null => {
    if (!scheduleEnabled || !schedDate) return null;
    const combined = `${schedDate}T${schedTime || '09:00'}`;
    const d = new Date(combined);
    if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) return null;
    return d;
  };

  const resetComposer = () => {
    setEditingDraftId(null);
    setActiveTemplateKey('');
    setTitle('');
    setMessage('');
    setSegment('all');
    setSelectedClubIds([]);
    setScheduleEnabled(false);
    setSchedDate('');
    setSchedTime('09:00');
  };

  const saveBroadcast = async (mode: 'publish' | 'draft') => {
    const cleanTitle = title.trim().slice(0, 120);
    const cleanMsg = message.trim().slice(0, 800);
    if (!cleanTitle || !cleanMsg) {
      onToast('error', 'শিরোনাম ও বার্তা উভয়ই লিখুন।');
      return;
    }
    if (mode === 'publish' && matchingClubs.length === 0) {
      onToast('error', 'কমপক্ষে ১টি প্রাপক ক্লাব নির্বাচন করুন।');
      return;
    }
    const futureDate = mode === 'publish' ? resolveScheduleDate() : null;
    if (mode === 'publish' && scheduleEnabled && !futureDate) {
      onToast('error', 'শিডিউল করার জন্য ভবিষ্যতের তারিখ ও সময় দিন।');
      return;
    }

    const status = mode === 'draft' ? 'draft' : futureDate ? 'scheduled' : 'sent';
    const ref = editingDraftId
      ? doc(db, 'broadcasts', editingDraftId)
      : doc(collection(db, 'broadcasts'));

    setSubmitting(true);
    try {
      const payload = {
        id: ref.id,
        title: cleanTitle,
        message: cleanMsg,
        segment,
        targetPlanId: segment === 'plan' ? planId : '',
        targetClubIds: segment === 'specific' ? matchingClubs.map((c) => c.id) : [],
        targetClubNames: segment === 'specific' ? matchingClubs.map((c) => c.nameBn) : [],
        presidentsOnly: segment === 'presidents',
        channels,
        status,
        templateKey: activeTemplateKey || '',
        active: mode === 'publish',
        scheduledFor: futureDate ? Timestamp.fromDate(futureDate) : null,
        createdBy: adminUid,
        createdByName: adminName || 'সুপার অ্যাডমিন',
        deliveredCount: matchingClubs.length,
        readCount: 0,
        ...(editingDraftId ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload, { merge: true });

      const auditAction =
        status === 'draft'
          ? 'ব্রডকাস্ট ড্রাফট সংরক্ষণ'
          : status === 'scheduled'
            ? 'ব্রডকাস্ট শিডিউল'
            : 'ব্রডকাস্ট প্রকাশ';
      await onLogAudit(
        auditAction,
        'broadcast',
        ref.id,
        cleanTitle,
        `${SEGMENT_LABEL[segment]} · ${toBanglaDigits(matchingClubs.length)} টি ক্লাব`,
      );

      setSendConfirmOpen(false);
      resetComposer();
      await onRefreshBroadcasts();
      onToast(
        'success',
        status === 'draft'
          ? 'ব্রডকাস্ট ড্রাফট হিসেবে সংরক্ষিত হয়েছে।'
          : status === 'scheduled'
            ? 'ব্রডকাস্ট নির্ধারিত সময়ের জন্য শিডিউল হয়েছে।'
            : `ঘোষণা পাঠানো হয়েছে (${toBanglaDigits(matchingClubs.length)} টি ক্লাব)।`,
      );
    } catch {
      onToast('error', 'ব্রডকাস্ট সংরক্ষণ করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBroadcastActive = async (b: PlatformBroadcast) => {
    const nextActive = !b.active;
    try {
      await updateDoc(doc(db, 'broadcasts', b.id), {
        active: nextActive,
        status: nextActive ? (b.scheduledFor?.toMillis?.() && b.scheduledFor.toMillis() > Date.now() ? 'scheduled' : 'sent') : b.status || 'sent',
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        nextActive ? 'ব্রডকাস্ট চালু' : 'ব্রডকাস্ট বন্ধ',
        'broadcast',
        b.id,
        b.title,
        nextActive ? 'ক্লাবে প্রদর্শন চালু' : 'ক্লাবে প্রদর্শন বন্ধ',
      );
      await onRefreshBroadcasts();
      onToast('success', nextActive ? 'ঘোষণাটি চালু করা হয়েছে।' : 'ঘোষণাটি বন্ধ করা হয়েছে।');
    } catch {
      onToast('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleDuplicateToComposer = (b: PlatformBroadcast, asEditDraft = false) => {
    setEditingDraftId(asEditDraft && b.status === 'draft' ? b.id : null);
    setTitle(b.title);
    setMessage(b.message);
    setSegment(b.segment || 'all');
    setPlanId(b.targetPlanId || plans[0]?.id || 'standard');
    setSelectedClubIds(Array.isArray(b.targetClubIds) ? b.targetClubIds : []);
    setActiveTemplateKey(b.templateKey || '');
    setScheduleEnabled(false);
    setSchedDate('');
    onToast(
      'success',
      asEditDraft ? 'ড্রাফট সম্পাদনার জন্য লোড হয়েছে।' : 'নতুন ড্রাফট হিসেবে কম্পোজারে কপি হয়েছে।',
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getTargetClubsForBroadcast = useCallback(
    (b: PlatformBroadcast): ClubRecord[] => {
      if (b.segment === 'specific' && Array.isArray(b.targetClubIds)) {
        const set = new Set(b.targetClubIds);
        return activeClubs.filter((c) => set.has(c.id));
      }
      if (b.segment === 'plan') {
        return activeClubs.filter((c) => c.planId === b.targetPlanId);
      }
      if (b.segment === 'trial') {
        return activeClubs.filter((c) => getEffectiveClubStatus(c) === 'trial');
      }
      if (b.segment === 'expiring') {
        return activeClubs.filter((c) => {
          const st = getEffectiveClubStatus(c);
          const d = getDaysRemaining(c);
          return st === 'expired' || (d !== null && d <= 7);
        });
      }
      return activeClubs;
    },
    [activeClubs],
  );

  const handleConfirmResendUnread = async () => {
    if (!resendTarget) return;
    const { broadcast, unreadClubs } = resendTarget;
    if (unreadClubs.length === 0) {
      setResendTarget(null);
      return;
    }
    setSubmitting(true);
    try {
      const followRef = doc(collection(db, 'broadcasts'));
      await setDoc(followRef, {
        id: followRef.id,
        title: `পুনঃবিজ্ঞপ্তি: ${broadcast.title}`.slice(0, 120),
        message: broadcast.message.slice(0, 800),
        segment: 'specific',
        targetPlanId: '',
        targetClubIds: unreadClubs.map((c) => c.id),
        targetClubNames: unreadClubs.map((c) => c.nameBn),
        presidentsOnly: Boolean(broadcast.presidentsOnly || broadcast.segment === 'presidents'),
        channels: broadcast.channels || ['in_app'],
        status: 'sent',
        active: true,
        scheduledFor: null,
        createdBy: adminUid,
        createdByName: adminName || 'সুপার অ্যাডমিন',
        deliveredCount: unreadClubs.length,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'broadcasts', broadcast.id), {
        resentCount: Number(broadcast.resentCount || 0) + 1,
        lastResentAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'অপঠিত ক্লাবে পুনরায় ব্রডকাস্ট',
        'broadcast',
        followRef.id,
        broadcast.title,
        `${toBanglaDigits(unreadClubs.length)}টি অপঠিত ক্লাবে পুনঃপ্রেরণ`,
      );
      setResendTarget(null);
      await onRefreshBroadcasts();
      onToast(
        'success',
        `${toBanglaDigits(unreadClubs.length)}টি অপঠিত ক্লাবে পুনরায় পাঠানো হয়েছে।`,
      );
    } catch {
      onToast('error', 'পুনরায় পাঠানো যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await deleteDoc(doc(db, 'broadcasts', deleteTarget.id));
      await onLogAudit(
        'ব্রডকাস্ট ড্রাফট মুছুন',
        'broadcast',
        deleteTarget.id,
        deleteTarget.title,
        'ড্রাফট অপসারণ',
      );
      setDeleteTarget(null);
      await onRefreshBroadcasts();
      onToast('success', 'ব্রডকাস্ট ড্রাফট মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'ড্রাফট মুছে ফেলা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const readsByBroadcast = useMemo(() => {
    const map = new Map<string, BroadcastReadRecord[]>();
    for (const r of readRecords) {
      const list = map.get(r.broadcastId) || [];
      list.push(r);
      map.set(r.broadcastId, list);
    }
    return map;
  }, [readRecords]);

  const getDerivedStatus = (b: PlatformBroadcast): 'sent' | 'scheduled' | 'draft' => {
    if (b.status === 'draft') return 'draft';
    if (b.scheduledFor?.toMillis && b.scheduledFor.toMillis() > Date.now()) return 'scheduled';
    return 'sent';
  };

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return broadcasts;
    return broadcasts.filter((b) => getDerivedStatus(b) === historyFilter);
  }, [broadcasts, historyFilter]);

  const confirmAudienceSummary = useMemo(() => {
    if (segment === 'specific') {
      const names = matchingClubs.slice(0, 3).map((c) => c.nameBn).join(', ');
      return matchingClubs.length > 3
        ? `${names} ও আরও ${toBanglaDigits(matchingClubs.length - 3)}টি ক্লাব`
        : names || 'নির্বাচিত ক্লাব';
    }
    if (segment === 'plan') {
      const pName = getPlanNameBn(plans.find((p) => p.id === planId)?.name || planId);
      return `প্ল্যান: ${pName}`;
    }
    return SEGMENT_LABEL[segment];
  }, [segment, matchingClubs, plans, planId]);

  return (
    <div className="space-y-5">
      {/* Compose + Live Phone Preview */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Composer */}
        <AdminCard className="space-y-4 p-4 sm:p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-300">
                <Megaphone className="h-4 w-4" />
              </span>
              <span className="text-sm font-bold text-[#10231C] dark:text-white">
                {editingDraftId ? 'ড্রাফট সম্পাদনা' : 'নতুন ব্রডকাস্ট তৈরি'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold tabular-nums text-[#065F46] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Users className="h-3.5 w-3.5" />
                {loadingClubs
                  ? '…'
                  : segment === 'presidents'
                    ? `প্রাপক: ${toBanglaDigits(matchingClubs.length)} জন সভাপতি`
                    : `প্রাপক: ${toBanglaDigits(matchingClubs.length)} টি ক্লাব`}
              </span>
              {editingDraftId && (
                <button
                  type="button"
                  onClick={resetComposer}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-[#47635A] hover:bg-slate-50 dark:border-white/12 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                >
                  <X className="h-3.5 w-3.5" /> বাতিল
                </button>
              )}
            </div>
          </div>

          {/* Quick Editable Templates */}
          <div className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#065F46] dark:text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" /> দ্রুত টেমপ্লেট
              </span>
              <div className="flex items-center gap-2">
                {activeTemplateKey && title.trim() && message.trim() && (
                  <button
                    type="button"
                    onClick={handleSaveCurrentToTemplate}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] hover:underline dark:text-emerald-300"
                  >
                    <Save className="h-3 w-3" /> টেমপ্লেট আপডেট
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetTemplates}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#47635A] hover:text-[#10231C] dark:text-slate-400 dark:hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" /> ডিফল্ট
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className={`min-h-[34px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    activeTemplateKey === tpl.key
                      ? 'border-[#059669] bg-[#059669] text-white'
                      : 'border-[#10231C]/12 bg-white text-[#10231C] hover:border-[#059669]/40 dark:border-white/12 dark:bg-[#0D1C29] dark:text-slate-200'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Audience & Channels */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                প্রাপক নির্বাচন
              </label>
              <select
                value={segment}
                onChange={(e) => setSegment(e.target.value as BroadcastSegment)}
                className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
              >
                <option value="all">সব ক্লাব</option>
                <option value="presidents">শুধু ক্লাব সভাপতিরা</option>
                <option value="specific">নির্দিষ্ট ক্লাবসমূহ</option>
                {sellModeEnabled && <option value="plan">নির্দিষ্ট প্ল্যান</option>}
                {sellModeEnabled && <option value="trial">শুধু ট্রায়াল ক্লাব</option>}
                {sellModeEnabled && <option value="expiring">মেয়াদ শেষ হচ্ছে</option>}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                পাঠানোর মাধ্যম
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => toggleChannel('in_app')}
                  className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                    channels.includes('in_app')
                      ? 'border-[#059669] bg-emerald-50 text-[#065F46] dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : 'border-[#10231C]/12 bg-white text-[#47635A] dark:border-white/12 dark:bg-[#0D1C29] dark:text-slate-300'
                  }`}
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>ইন-অ্যাপ</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleChannel('email')}
                  title={emailConfigured ? 'ইমেইল চ্যানেল' : 'ইমেইল কনফিগার করা নেই'}
                  className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                    channels.includes('email') && emailConfigured
                      ? 'border-[#059669] bg-emerald-50 text-[#065F46] dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : 'border-[#10231C]/12 bg-slate-50 text-[#47635A] opacity-80 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-400'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>{emailConfigured ? 'ইমেইল' : 'ইমেইল (সেটআপ নেই)'}</span>
                </button>
              </div>
            </div>
          </div>

          {segment === 'plan' && sellModeEnabled && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                প্ল্যান নির্বাচন
              </label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {getPlanNameBn(p.name || p.id)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {segment === 'specific' && (
            <div className="space-y-2 rounded-2xl border border-[#10231C]/12 bg-[#F7FAF8] p-3 dark:border-white/12 dark:bg-white/[0.03]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#10231C] dark:text-white">
                  নির্বাচিত ক্লাব: {toBanglaDigits(selectedClubIds.length)} টি
                </span>
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#47635A]" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="ক্লাব খুঁজুন..."
                    className={`${ADMIN_INPUT_CLS} !min-h-[34px] !pl-8 !text-xs`}
                  />
                </div>
              </div>
              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {filteredClubPicker.length === 0 ? (
                  <p className="py-3 text-center text-xs text-[#47635A] dark:text-slate-400">
                    কোনো ক্লাব পাওয়া যায়নি
                  </p>
                ) : (
                  filteredClubPicker.map((c) => {
                    const checked = selectedClubIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleSpecificClub(c.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                          checked
                            ? 'border-[#059669]/40 bg-emerald-50/80 font-bold text-[#065F46] dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200'
                            : 'border-[#10231C]/8 bg-white text-[#10231C] hover:bg-slate-50 dark:border-white/8 dark:bg-[#0D1C29] dark:text-slate-200'
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          {c.nameBn}
                          {c.district ? ` · ${c.district}` : ''}
                        </span>
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? 'border-[#059669] bg-[#059669] text-white'
                              : 'border-slate-300 dark:border-white/25'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Title & Body */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-bold text-[#47635A] dark:text-slate-300">
              <label htmlFor="bc-title-input">শিরোনাম *</label>
              <span className="tabular-nums text-[11px]">
                {toBanglaDigits(title.length)}/{toBanglaDigits(120)}
              </span>
            </div>
            <input
              id="bc-title-input"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ঘোষণার সংক্ষিপ্ত শিরোনাম"
              className={`${ADMIN_INPUT_CLS} !min-h-[44px]`}
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-bold text-[#47635A] dark:text-slate-300">
              <label htmlFor="bc-msg-input">বার্তা *</label>
              <span className="tabular-nums text-[11px]">
                {toBanglaDigits(message.length)}/{toBanglaDigits(800)}
              </span>
            </div>
            <textarea
              id="bc-msg-input"
              rows={4}
              maxLength={800}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="ক্লাবগুলোর জন্য মূল বার্তা লিখুন"
              className={`${ADMIN_INPUT_CLS} !min-h-[108px] p-3`}
            />
          </div>

          {/* Schedule Toggle */}
          <div className="space-y-2.5 rounded-2xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10231C] dark:text-white">
                <CalendarClock className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
                <span>পরবর্তীতে পাঠাতে শিডিউল করুন</span>
              </span>
              <AdminToggleSwitch
                checked={scheduleEnabled}
                onChange={setScheduleEnabled}
                ariaLabel="ব্রডকাস্ট শিডিউল"
              />
            </div>
            {scheduleEnabled && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <BanglaDateInput
                  value={schedDate}
                  onChange={setSchedDate}
                  placeholder="দিন-মাস-বছর"
                />
                <BanglaTimeInput
                  value={schedTime}
                  onChange={setSchedTime}
                  ariaLabel="শিডিউল সময়"
                />
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting || !title.trim() || !message.trim()}
              onClick={() => void saveBroadcast('draft')}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-4 text-xs font-bold text-[#10231C] hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.1]"
            >
              <FileEdit className="h-3.5 w-3.5" />
              <span>ড্রাফট হিসেবে রাখুন</span>
            </button>
            <button
              type="button"
              disabled={
                submitting ||
                !title.trim() ||
                !message.trim() ||
                matchingClubs.length === 0
              }
              onClick={() => setSendConfirmOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-xs font-bold text-white shadow-sm hover:from-[#047857] hover:to-[#065F46] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{scheduleEnabled ? 'শিডিউল নিশ্চিত করুন' : 'ব্রডকাস্ট পাঠান'}</span>
            </button>
          </div>
        </AdminCard>

        {/* Right: Phone-Frame Live Preview */}
        <AdminCard className="flex flex-col justify-between space-y-3 p-4 sm:p-5 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#10231C] dark:text-white">
              <Smartphone className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
              <span>মোবাইল প্রিভিউ</span>
            </span>
            <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
              {SEGMENT_LABEL[segment]}
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center rounded-2xl bg-[#E9F1ED] p-4 dark:bg-[#060E16]">
            <div className="w-full max-w-[300px] overflow-hidden rounded-[28px] border-[5px] border-[#10231C] bg-[#F7FAF8] shadow-xl dark:border-slate-700">
              {/* Notch bar */}
              <div className="flex items-center justify-between bg-[#064E3B] px-4 py-2 text-[10px] font-bold text-white">
                <span>৯:৪১</span>
                <div className="h-2 w-14 rounded-full bg-black/40" />
                <span>১০০%</span>
              </div>

              {/* App Topbar Mock */}
              <div className="flex items-center justify-between border-b border-[#10231C]/8 bg-white px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <BrandMark logoUrl={logoUrl} size="sm" className="!h-6 !w-6 shrink-0" />
                  <span className="truncate text-xs font-bold text-[#10231C]">
                    {matchingClubs[0]?.nameBn || appName || 'ক্লাব পোর্টাল'}
                  </span>
                </div>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                  হোম
                </span>
              </div>

              {/* Broadcast Card Inside Club Workspace */}
              <div className="space-y-3 p-3.5">
                <div className="flex items-start justify-between gap-2.5 rounded-2xl border border-emerald-300 bg-emerald-50/95 p-3 text-emerald-950 shadow-xs">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold text-[#059669]">
                      {segment === 'presidents' ? 'সভাপতি বিশেষ বিজ্ঞপ্তি' : 'প্ল্যাটফর্ম ঘোষণা'}
                    </p>
                    <p className="mt-0.5 break-words text-xs font-bold text-[#10231C]">
                      {title.trim() || 'ঘোষণার শিরোনাম এখানে দেখাবে'}
                    </p>
                    <p className="mt-1 whitespace-pre-line break-words text-[11px] leading-relaxed text-emerald-900">
                      {message.trim() ||
                        'আপনার লেখা বার্তা ক্লাবের হোম স্ক্রিনের শুরুতে এভাবে প্রদর্শিত হবে।'}
                    </p>
                  </div>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/80 text-emerald-700">
                    <X className="h-3.5 w-3.5" />
                  </span>
                </div>

                {/* Skeleton Club Dashboard Context */}
                <div className="grid grid-cols-2 gap-2 opacity-60">
                  <div className="rounded-xl border border-[#10231C]/8 bg-white p-2.5">
                    <div className="h-2 w-10 rounded bg-slate-200" />
                    <div className="mt-2 h-3.5 w-14 rounded bg-emerald-200" />
                  </div>
                  <div className="rounded-xl border border-[#10231C]/8 bg-white p-2.5">
                    <div className="h-2 w-10 rounded bg-slate-200" />
                    <div className="mt-2 h-3.5 w-12 rounded bg-slate-200" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#47635A] tabular-nums dark:text-slate-400">
            <span>
              মাধ্যম: {channels.includes('email') && emailConfigured ? 'ইন-অ্যাপ + ইমেইল' : 'ইন-অ্যাপ বিজ্ঞপ্তি'}
            </span>
            <span>{scheduleEnabled && schedDate ? `${schedDate} · ${schedTime}` : 'তাৎক্ষণিক'}</span>
          </div>
        </AdminCard>
      </div>

      {/* History List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[#072B22] dark:text-white">
              ব্রডকাস্ট ইতিহাস ({loadingBroadcasts ? '…' : toBanglaDigits(filteredHistory.length)})
            </h2>
            <button
              type="button"
              onClick={() => {
                void onRefreshBroadcasts();
                void loadReadRecords();
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#47635A] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-300"
              aria-label="হালনাগাদ করুন"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${readsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#10231C]/10 bg-white p-1 dark:border-white/10 dark:bg-[#0B1722]">
            <Filter className="mx-1.5 h-3.5 w-3.5 text-[#47635A] dark:text-slate-400" />
            {(
              [
                ['all', 'সব'],
                ['sent', 'প্রকাশিত'],
                ['scheduled', 'শিডিউল'],
                ['draft', 'ড্রাফট'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setHistoryFilter(id)}
                className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  historyFilter === id
                    ? 'bg-[#059669] text-white'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loadingBroadcasts ? (
          <SkeletonCards count={3} />
        ) : filteredHistory.length === 0 ? (
          <AdminEmptyState
            icon={Megaphone}
            title="কোনো ব্রডকাস্ট পাওয়া যায়নি"
          />
        ) : (
          <div className="space-y-3">
            {filteredHistory.map((b) => {
              const status = getDerivedStatus(b);
              const readsList = readsByBroadcast.get(b.id) || [];
              const targetClubs = getTargetClubsForBroadcast(b);
              const delivered = Math.max(Number(b.deliveredCount || 0), targetClubs.length);
              const readsCount = Math.max(Number(b.readCount || 0), readsList.length);
              const readPct =
                delivered > 0 ? Math.min(100, Math.round((readsCount / delivered) * 100)) : 0;
              const readClubIdSet = new Set(readsList.map((r) => r.clubId));
              const unreadClubs = targetClubs.filter((c) => !readClubIdSet.has(c.id));
              const expanded = expandedBroadcastId === b.id;

              const targetLabel =
                b.segment === 'plan'
                  ? `প্ল্যান: ${getPlanNameBn(
                      plans.find((p) => p.id === b.targetPlanId)?.name || b.targetPlanId,
                    )}`
                  : b.segment === 'specific'
                    ? `${toBanglaDigits(b.targetClubIds?.length || 0)}টি নির্দিষ্ট ক্লাব`
                    : SEGMENT_LABEL[b.segment] || b.segment;

              return (
                <AdminCard key={b.id} className="space-y-3 p-4 text-xs">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#10231C] dark:text-white">
                          {b.title}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            status === 'draft'
                              ? 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                              : status === 'scheduled'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                : b.active
                                  ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-400'
                          }`}
                        >
                          {status === 'draft'
                            ? 'ড্রাফট'
                            : status === 'scheduled'
                              ? 'শিডিউল করা'
                              : b.active
                                ? 'চালু'
                                : 'বন্ধ'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                        লক্ষ্য: {targetLabel} · {b.createdByName || 'সুপার অ্যাডমিন'} ·{' '}
                        {formatBnDateTime(b.createdAt)}
                      </p>
                      {b.scheduledFor && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          <Clock className="h-3 w-3" />
                          <span>নির্ধারিত সময়: {formatBnDateTime(b.scheduledFor)}</span>
                        </p>
                      )}
                    </div>

                    {status !== 'draft' && (
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[11px] font-semibold text-[#47635A] dark:text-slate-400">
                          {b.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </span>
                        <AdminToggleSwitch
                          checked={Boolean(b.active)}
                          onChange={() => void handleToggleBroadcastActive(b)}
                          ariaLabel={`${b.title} সক্রিয়/নিষ্ক্রিয়`}
                        />
                      </div>
                    )}
                  </div>

                  <p className="whitespace-pre-line leading-relaxed text-[#47635A] dark:text-slate-300">
                    {b.message}
                  </p>

                  {status !== 'draft' && (
                    <div className="space-y-1.5 border-t border-[#10231C]/8 pt-2.5 dark:border-white/8">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#064E3B] tabular-nums dark:text-emerald-300">
                        <span>
                          প্রাপ্য: {toBanglaDigits(delivered)} · পড়েছে: {toBanglaDigits(readsCount)}
                        </span>
                        <span className="text-[#47635A] dark:text-slate-400">
                          পড়ার হার: {toBanglaDigits(readPct)}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#F3F7F5] dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#059669] to-emerald-400 transition-all"
                          style={{ width: `${readPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-2.5 dark:border-white/8">
                    <div className="flex flex-wrap items-center gap-2">
                      {status !== 'draft' && (
                        <button
                          type="button"
                          onClick={() => setExpandedBroadcastId(expanded ? null : b.id)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F7FAF8] px-3 text-[11px] font-bold text-[#10231C] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                          <span>
                            {expanded
                              ? 'বিবরণ লুকান'
                              : `পঠিত/অপঠিত ক্লাব (${toBanglaDigits(readsList.length)}/${toBanglaDigits(
                                  targetClubs.length,
                                )})`}
                          </span>
                        </button>
                      )}

                      {status === 'sent' && b.active && unreadClubs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setResendTarget({ broadcast: b, unreadClubs })}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-[11px] font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
                        >
                          <Send className="h-3 w-3" />
                          <span>
                            পড়েনি এমন ক্লাবে পুনরায় পাঠান ({toBanglaDigits(unreadClubs.length)})
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => handleDuplicateToComposer(b, true)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#059669] px-3 text-[11px] font-bold text-white hover:bg-[#065F46]"
                        >
                          <FileEdit className="h-3.5 w-3.5" /> সম্পাদনা ও পাঠান
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDuplicateToComposer(b, false)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                      >
                        <Copy className="h-3.5 w-3.5" /> ড্রাফট হিসেবে কপি
                      </button>
                      {status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(b)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-Club Breakdown Drawer */}
                  {expanded && (
                    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 sm:grid-cols-2 dark:border-white/10 dark:bg-white/[0.03]">
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
                          পড়েছে ({toBanglaDigits(readsList.length)})
                        </p>
                        {readsList.length === 0 ? (
                          <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                            এখনো কোনো ক্লাব পড়ে নিশ্চিত করেনি
                          </p>
                        ) : (
                          <div className="max-h-36 space-y-1 overflow-y-auto">
                            {readsList.map((r) => {
                              const club = clubs.find((c) => c.id === r.clubId);
                              return (
                                <div
                                  key={r.id}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] dark:bg-[#0B1722]"
                                >
                                  <span className="truncate font-semibold text-[#10231C] dark:text-white">
                                    {r.clubNameBn || club?.nameBn || r.clubId}
                                  </span>
                                  <span className="shrink-0 text-[10px] text-[#47635A] tabular-nums dark:text-slate-400">
                                    {formatBnDateTime(r.readAt)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div>
                        <p className="mb-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          এখনো পড়েনি ({toBanglaDigits(unreadClubs.length)})
                        </p>
                        {unreadClubs.length === 0 ? (
                          <p className="text-[11px] text-[#059669] dark:text-emerald-400">
                            সব প্রাপক ক্লাব পড়েছে
                          </p>
                        ) : (
                          <div className="max-h-36 space-y-1 overflow-y-auto">
                            {unreadClubs.map((c) => (
                              <div
                                key={c.id}
                                className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#47635A] dark:bg-[#0B1722] dark:text-slate-300"
                              >
                                {c.nameBn}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </AdminCard>
              );
            })}
          </div>
        )}
      </section>

      {/* Pre-Send Confirmation Modal */}
      <AdminConfirmModal
        open={sendConfirmOpen}
        title={scheduleEnabled ? 'ব্রডকাস্ট শিডিউল করবেন?' : 'ব্রডকাস্ট পাঠাবেন?'}
        message={`লক্ষ্য: ${confirmAudienceSummary} · মোট প্রাপক: ${toBanglaDigits(
          matchingClubs.length,
        )} টি ${segment === 'presidents' ? 'ক্লাবের সভাপতি' : 'ক্লাব'}।${
          scheduleEnabled && schedDate ? ` প্রকাশের সময়: ${schedDate} ${schedTime}।` : ''
        }`}
        confirmText={scheduleEnabled ? 'শিডিউল করুন' : 'নিশ্চিত করে পাঠান'}
        tone="emerald"
        busy={submitting}
        onConfirm={() => void saveBroadcast('publish')}
        onCancel={() => setSendConfirmOpen(false)}
      />

      {/* Resend Unread Confirmation Modal */}
      <AdminConfirmModal
        open={Boolean(resendTarget)}
        title="অপঠিত ক্লাবে পুনরায় পাঠাবেন?"
        message={
          resendTarget
            ? `“${resendTarget.broadcast.title}” ঘোষণাটি এখনো পড়েনি এমন ${toBanglaDigits(
                resendTarget.unreadClubs.length,
              )}টি ক্লাবে পুনরায় পাঠানো হবে।`
            : ''
        }
        confirmText="পুনরায় পাঠান"
        tone="warning"
        busy={submitting}
        onConfirm={() => void handleConfirmResendUnread()}
        onCancel={() => setResendTarget(null)}
      />

      {/* Delete Draft Confirmation Modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title="ড্রাফট মুছে ফেলবেন?"
        message={deleteTarget ? `“${deleteTarget.title}” ড্রাফটটি স্থায়ীভাবে মুছে ফেলা হবে।` : ''}
        confirmText="মুছে ফেলুন"
        tone="danger"
        busy={submitting}
        onConfirm={() => void handleConfirmDeleteDraft()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
