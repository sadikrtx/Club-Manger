import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpDown,
  Ban,
  Bookmark,
  BookmarkPlus,
  Building2,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  MapPin,
  MessageSquare,
  MoreVertical,
  Phone,
  QrCode,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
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
import { db } from '../../lib/firebase';
import { downloadCsv } from '../../lib/export';
import {
  BANGLA_MONTHS,
  formatCompactMoneyBn,
  formatPhoneBn,
  getPlanNameBn,
  toBanglaDigits,
} from '../../lib/format';
import {
  MODERATION_CATEGORY_BN,
  parseReportReason,
} from '../../lib/moderation';
import { ROLE_META } from '../../lib/roles';
import { BD_DIVISIONS_DISTRICTS, type ModerationReport } from '../../types/features2';
import {
  CLUB_TYPE_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  getDaysRemaining,
  getEffectiveClubStatus,
  type ClubMembership,
  type ClubRecord,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from '../../types/platform';
import { ADMIN_CARD_CLS, ADMIN_INPUT_CLS, AdminConfirmModal, AdminEmptyState } from './AdminUI';

type SortKey =
  | 'name'
  | 'district'
  | 'plan'
  | 'members'
  | 'created'
  | 'lastActive'
  | 'expiry'
  | 'paid'
  | 'status';

type StatusFilter = 'all' | 'active' | 'trial' | 'expired' | 'suspended';
type ExpiringWindow = 'all' | '7' | '30' | '60';

interface FilterPreset {
  id: string;
  name: string;
  search: string;
  status: StatusFilter;
  planId: string;
  district: string;
  expiringWindow: ExpiringWindow;
}

const PRESET_STORAGE_KEY = 'cm_sa_club_presets_v1';
const PAGE_SIZE = 20;
const RECYCLE_RETENTION_DAYS = 30;

const ALL_DISTRICTS: string[] = Array.from(
  new Set(Object.values(BD_DIVISIONS_DISTRICTS).flat()),
).sort((a, b) => a.localeCompare(b, 'bn'));

function formatBnDate(ts?: Timestamp | null): string {
  if (!ts?.toDate) return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`;
}

function formatIsoBn(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${toBanglaDigits(d.getDate())} ${BANGLA_MONTHS[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`;
}

function maskPhone(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '—';
  if (digits.length < 7) return toBanglaDigits(digits);
  return `${toBanglaDigits(digits.slice(0, 3))}••••${toBanglaDigits(digits.slice(-4))}`;
}

function statusBadgeCls(st: ReturnType<typeof getEffectiveClubStatus>): string {
  if (st === 'active' || st === 'lifetime_free') {
    return 'bg-emerald-50 text-[#065F46] border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30';
  }
  if (st === 'trial') {
    return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-500/30';
  }
  if (st === 'suspended') {
    return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30';
}

function getExpiryMs(club: ClubRecord): number {
  if (club.lifetimeFree || club.isOwnerClub) return Number.MAX_SAFE_INTEGER;
  if (club.subscriptionStatus === 'active') return club.subscriptionEndsAt?.toMillis?.() ?? 0;
  return club.trialEndsAt?.toMillis?.() ?? 0;
}

function getExpiryDate(club: ClubRecord): Timestamp | null {
  if (club.lifetimeFree || club.isOwnerClub) return null;
  if (club.subscriptionStatus === 'active') return club.subscriptionEndsAt ?? null;
  return club.trialEndsAt ?? null;
}

function getRecycleDaysLeft(club: ClubRecord): number {
  const deletedMs = club.deletedAt?.toMillis?.() ?? 0;
  if (!deletedMs) return RECYCLE_RETENTION_DAYS;
  const elapsedDays = (Date.now() - deletedMs) / 86400000;
  return Math.max(0, Math.ceil(RECYCLE_RETENTION_DAYS - elapsedDays));
}

function loadPresets(): FilterPreset[] {
  try {
    const raw = localStorage.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function savePresets(presets: FilterPreset[]): void {
  try {
    localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets.slice(0, 12)));
  } catch {
    // ignore storage errors
  }
}

interface Props {
  clubs: ClubRecord[];
  memberships: ClubMembership[];
  payments: SubscriptionPayment[];
  plans: SubscriptionPlan[];
  adminUid: string;
  adminName: string;
  initialDistrictFilter?: string;
  onClearInitialDistrict?: () => void;
  selectedClub: ClubRecord | null;
  onSelectClub: (club: ClubRecord | null) => void;
  onImpersonate: (club: ClubRecord) => void;
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function AdminAllClubsSection({
  clubs,
  memberships,
  payments,
  plans,
  adminUid,
  adminName,
  initialDistrictFilter = '',
  onClearInitialDistrict,
  selectedClub,
  onSelectClub,
  onImpersonate,
  onLogAudit,
  onRefresh,
  onToast,
}: Props) {
  const [viewMode, setViewMode] = useState<'active' | 'recycle'>('active');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [planFilter, setPlanFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [expiringWindow, setExpiringWindow] = useState<ExpiringWindow>('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'created',
    dir: 'desc',
  });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [presets, setPresets] = useState<FilterPreset[]>(() => loadPresets());
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [presetName, setPresetName] = useState('');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Quick row modals
  const [extendTarget, setExtendTarget] = useState<ClubRecord | null>(null);
  const [extendDaysInput, setExtendDaysInput] = useState('30');
  const [planTarget, setPlanTarget] = useState<ClubRecord | null>(null);
  const [planSelectId, setPlanSelectId] = useState('');
  const [messageTargets, setMessageTargets] = useState<ClubRecord[] | null>(null);
  const [messageTitle, setMessageTitle] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<ClubRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  // Bulk modals
  const [bulkExtendOpen, setBulkExtendOpen] = useState(false);
  const [bulkExtendDays, setBulkExtendDays] = useState('30');
  const [bulkSuspendOpen, setBulkSuspendOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Detail state
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [detailNote, setDetailNote] = useState('');
  const [detailDistrict, setDetailDistrict] = useState('');
  const [detailPlanId, setDetailPlanId] = useState('');
  const [detailExtendDays, setDetailExtendDays] = useState('30');
  const [detailActionReason, setDetailActionReason] = useState('');
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [reports, setReports] = useState<ModerationReport[]>([]);

  // Apply district filter when navigated from Insights map
  useEffect(() => {
    if (initialDistrictFilter) {
      setDistrictFilter(initialDistrictFilter);
      setViewMode('active');
      onClearInitialDistrict?.();
    }
  }, [initialDistrictFilter, onClearInitialDistrict]);

  // Close row action dropdown on outside click / Escape
  useEffect(() => {
    if (!openMenuId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    const onPointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [openMenuId]);

  // Sync detail panel fields + generate QR when a club is opened
  useEffect(() => {
    if (!selectedClub) {
      setQrDataUrl('');
      return;
    }
    setDetailNote(selectedClub.privateNote || '');
    setDetailDistrict(selectedClub.district || '');
    setDetailPlanId(selectedClub.planId || 'standard');
    setDetailExtendDays('30');
    setDetailActionReason('');
    setDeleteConfirmName('');
    setDeleteReason('');
    setDeleteOpen(false);

    const url = `${window.location.origin}/c/${selectedClub.slug}`;
    void QRCode.toDataURL(url, { width: 220, margin: 1, color: { dark: '#064E3B', light: '#FFFFFF' } })
      .then((d) => setQrDataUrl(d))
      .catch(() => setQrDataUrl(''));
  }, [selectedClub]);

  // Live moderation reports for detail view (Super Admin only)
  useEffect(() => {
    if (!selectedClub) return;
    const unsub = onSnapshot(
      query(collection(db, 'moderationReports'), limit(150)),
      (snap) => {
        setReports(
          snap.docs
            .map((d) => d.data() as ModerationReport)
            .filter((r) => r.clubId === selectedClub.id)
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
        );
      },
      () => setReports([]),
    );
    return unsub;
  }, [selectedClub]);

  // Keep selectedClub fresh after updates
  const liveSelectedClub = useMemo(() => {
    if (!selectedClub) return null;
    return clubs.find((c) => c.id === selectedClub.id) || selectedClub;
  }, [clubs, selectedClub]);

  // Total confirmed payments per club
  const paidByClub = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of payments) {
      if (p.status !== 'confirmed') continue;
      map[p.clubId] = (map[p.clubId] || 0) + Number(p.amount || 0);
    }
    return map;
  }, [payments]);

  const activeClubsCount = useMemo(() => clubs.filter((c) => !c.archived).length, [clubs]);
  const recycleClubsCount = useMemo(() => clubs.filter((c) => Boolean(c.archived)).length, [clubs]);

  const availableDistricts = useMemo(() => {
    const set = new Set<string>(ALL_DISTRICTS);
    for (const c of clubs) {
      if (c.district?.trim()) set.add(c.district.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [clubs]);

  const filteredClubs = useMemo(() => {
    const tokens = search
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const list = clubs.filter((c) => {
      const isArchived = Boolean(c.archived);
      if (viewMode === 'recycle') {
        if (!isArchived) return false;
      } else if (isArchived) {
        return false;
      }

      const st = getEffectiveClubStatus(c);
      if (viewMode === 'active') {
        if (statusFilter === 'active' && st !== 'active' && st !== 'lifetime_free') return false;
        if (statusFilter === 'trial' && st !== 'trial') return false;
        if (statusFilter === 'expired' && st !== 'expired') return false;
        if (statusFilter === 'suspended' && st !== 'suspended') return false;
        if (planFilter && c.planId !== planFilter) return false;
        if (districtFilter && (c.district || '').trim() !== districtFilter) return false;
        if (expiringWindow !== 'all') {
          const maxDays = Number(expiringWindow);
          const days = getDaysRemaining(c);
          if (days === null || days < 0 || days > maxDays || st === 'suspended') return false;
        }
      }

      if (tokens.length > 0) {
        const hay = [
          c.nameBn,
          c.nameEn,
          c.clubCode,
          c.slug,
          c.district,
          c.presidentName,
          c.presidentMobile,
          c.mobile,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sort.key) {
        case 'district':
          return (a.district || '').localeCompare(b.district || '', 'bn') * dir;
        case 'plan':
          return (
            (getPlanNameBn(a.planName || a.planId) || '').localeCompare(
              getPlanNameBn(b.planName || b.planId) || '',
              'bn',
            ) * dir
          );
        case 'members':
          return (Number(a.memberCount || 0) - Number(b.memberCount || 0)) * dir;
        case 'created':
          return ((a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0)) * dir;
        case 'lastActive':
          return ((a.lastActiveAt?.toMillis?.() ?? 0) - (b.lastActiveAt?.toMillis?.() ?? 0)) * dir;
        case 'expiry':
          return (getExpiryMs(a) - getExpiryMs(b)) * dir;
        case 'paid':
          return ((paidByClub[a.id] || 0) - (paidByClub[b.id] || 0)) * dir;
        case 'status':
          return (
            SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(a)].localeCompare(
              SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(b)],
              'bn',
            ) * dir
          );
        default:
          return (a.nameBn || '').localeCompare(b.nameBn || '', 'bn') * dir;
      }
    });
  }, [
    clubs,
    viewMode,
    search,
    statusFilter,
    planFilter,
    districtFilter,
    expiringWindow,
    sort,
    paidByClub,
  ]);

  const paginated = useMemo(
    () => filteredClubs.slice(0, visibleCount),
    [filteredClubs, visibleCount],
  );

  // Reset pagination & selection when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setSelectedIds([]);
  }, [viewMode, search, statusFilter, planFilter, districtFilter, expiringWindow]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];
    if (statusFilter !== 'all') {
      chips.push({
        key: 'status',
        label: `অবস্থা: ${SUBSCRIPTION_STATUS_LABELS[statusFilter]}`,
        clear: () => setStatusFilter('all'),
      });
    }
    if (planFilter) {
      const pName = plans.find((p) => p.id === planFilter)?.name || planFilter;
      chips.push({
        key: 'plan',
        label: `প্ল্যান: ${getPlanNameBn(pName)}`,
        clear: () => setPlanFilter(''),
      });
    }
    if (districtFilter) {
      chips.push({
        key: 'district',
        label: `জেলা: ${districtFilter}`,
        clear: () => setDistrictFilter(''),
      });
    }
    if (expiringWindow !== 'all') {
      chips.push({
        key: 'exp',
        label: `মেয়াদ: ${toBanglaDigits(expiringWindow)} দিনের মধ্যে`,
        clear: () => setExpiringWindow('all'),
      });
    }
    return chips;
  }, [statusFilter, planFilter, districtFilter, expiringWindow, plans]);

  const toggleSort = (key: SortKey) => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    );
  };

  const handleSavePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const next: FilterPreset = {
      id: `${Date.now()}`,
      name: name.slice(0, 40),
      search,
      status: statusFilter,
      planId: planFilter,
      district: districtFilter,
      expiringWindow,
    };
    const updated = [next, ...presets].slice(0, 10);
    setPresets(updated);
    savePresets(updated);
    setPresetName('');
    setPresetModalOpen(false);
    onToast('success', 'ফিল্টার সংরক্ষণ হয়েছে।');
  };

  const applyPreset = (preset: FilterPreset) => {
    setViewMode('active');
    setSearch(preset.search);
    setStatusFilter(preset.status);
    setPlanFilter(preset.planId);
    setDistrictFilter(preset.district);
    setExpiringWindow(preset.expiringWindow);
  };

  const deletePreset = (id: string) => {
    const updated = presets.filter((p) => p.id !== id);
    setPresets(updated);
    savePresets(updated);
  };

  const exportCsv = (rows: ClubRecord[], filePrefix: string) => {
    const headers = [
      'ক্লাব',
      'কোড',
      'জেলা',
      'সভাপতি',
      'ফোন (মাস্ক)',
      'প্ল্যান',
      'সদস্য',
      'তৈরি',
      'সর্বশেষ সক্রিয়',
      'মেয়াদ',
      'মোট পরিশোধ',
      'অবস্থা',
    ];
    const data = rows.map((c) => [
      c.nameBn,
      c.clubCode || c.slug,
      c.district || '—',
      c.presidentName || '—',
      maskPhone(c.presidentMobile || c.mobile),
      getPlanNameBn(c.planName || c.planId),
      String(c.memberCount || 0),
      formatBnDate(c.createdAt),
      formatBnDate(c.lastActiveAt),
      c.lifetimeFree || c.isOwnerClub ? 'আজীবন' : formatBnDate(getExpiryDate(c)),
      String(paidByClub[c.id] || 0),
      SUBSCRIPTION_STATUS_LABELS[getEffectiveClubStatus(c)],
    ]);
    downloadCsv(`${filePrefix}-${new Date().toISOString().slice(0, 10)}.csv`, headers, data);
    onToast('success', `${toBanglaDigits(rows.length)}টি ক্লাবের CSV ডাউনলোড হয়েছে।`);
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
        onToast('success', 'কপি হয়েছে।');
      })
      .catch(() => onToast('error', 'কপি করা যায়নি।'));
  };

  // Club mutations with full before/after audit trails
  const extendClubDays = async (club: ClubRecord, extraDays: number, reasonText: string) => {
    const prevExpiry = getExpiryDate(club);
    const prevLabel = prevExpiry ? formatBnDate(prevExpiry) : 'আগের মেয়াদ নেই';
    const baseMs = Math.max(
      Date.now(),
      club.subscriptionEndsAt?.toMillis?.() ?? 0,
      club.trialEndsAt?.toMillis?.() ?? 0,
    );
    const nextDate = new Date(baseMs + extraDays * 86400000);
    await updateDoc(doc(db, 'clubs', club.id), {
      subscriptionStatus: 'active',
      subscriptionEndsAt: Timestamp.fromDate(nextDate),
      updatedAt: serverTimestamp(),
    });
    const nextLabel = `${toBanglaDigits(nextDate.getDate())} ${BANGLA_MONTHS[nextDate.getMonth()]} ${toBanglaDigits(nextDate.getFullYear())}`;
    await onLogAudit(
      `মেয়াদ +${toBanglaDigits(extraDays)} দিন বাড়ানো`,
      club.id,
      club.nameBn,
      `আগে: ${prevLabel} → পরে: ${nextLabel}${reasonText ? ` · ${reasonText}` : ''}`,
    );
  };

  const changeClubPlan = async (club: ClubRecord, targetPlanId: string, reasonText: string) => {
    const plan = plans.find((p) => p.id === targetPlanId);
    if (!plan) return;
    const prevPlan = getPlanNameBn(club.planName || club.planId);
    await updateDoc(doc(db, 'clubs', club.id), {
      planId: plan.id,
      planName: plan.name,
      memberLimit: plan.memberLimit,
      features: plan.features,
      updatedAt: serverTimestamp(),
    });
    await onLogAudit(
      'ক্লাব প্ল্যান পরিবর্তন',
      club.id,
      club.nameBn,
      `আগে: ${prevPlan} → পরে: ${getPlanNameBn(plan.name)}${reasonText ? ` · ${reasonText}` : ''}`,
    );
  };

  const toggleSuspendClub = async (club: ClubRecord, reasonText: string) => {
    const nextSuspended = !club.suspended;
    await updateDoc(doc(db, 'clubs', club.id), {
      suspended: nextSuspended,
      suspendReason: nextSuspended ? reasonText.trim().slice(0, 240) : '',
      subscriptionStatus: nextSuspended ? 'suspended' : 'active',
      ...(nextSuspended
        ? { suspendedAt: serverTimestamp(), suspendedBy: adminName }
        : { suspendedAt: null, suspendedBy: '' }),
      updatedAt: serverTimestamp(),
    });
    await onLogAudit(
      nextSuspended ? 'ক্লাব স্থগিত' : 'ক্লাব পুনরায় সক্রিয়',
      club.id,
      club.nameBn,
      `আগে: ${club.suspended ? 'স্থগিত' : 'সক্রিয়'} → পরে: ${nextSuspended ? 'স্থগিত' : 'সক্রিয়'}${reasonText ? ` · ${reasonText}` : ''}`,
    );
  };

  const handleSendMessage = async () => {
    if (!messageTargets || messageTargets.length === 0) return;
    const title = messageTitle.trim();
    const message = messageBody.trim();
    if (!title || !message) {
      onToast('error', 'শিরোনাম ও বার্তা লিখুন।');
      return;
    }
    setBulkBusy(true);
    try {
      const ref = doc(collection(db, 'broadcasts'));
      const names = messageTargets.map((c) => c.nameBn).slice(0, 5).join(', ');
      await setDoc(ref, {
        id: ref.id,
        title: title.slice(0, 120),
        message: message.slice(0, 1000),
        segment: 'all',
        targetPlanId: '',
        active: true,
        scheduledFor: null,
        createdBy: adminUid,
        createdByName: adminName,
        deliveredCount: messageTargets.length,
        readCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'ক্লাব মালিককে বার্তা',
        ref.id,
        messageTargets.length === 1 ? messageTargets[0].nameBn : `${toBanglaDigits(messageTargets.length)}টি ক্লাব`,
        `শিরোনাম: ${title} · প্রাপক: ${names}`,
      );
      onToast('success', 'বার্তা পাঠানো হয়েছে।');
      setMessageTargets(null);
      setMessageTitle('');
      setMessageBody('');
      setSelectedIds([]);
    } catch {
      onToast('error', 'বার্তা পাঠানো যায়নি।');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkExtend = async () => {
    const days = Math.max(1, Math.min(3650, Number(bulkExtendDays) || 0));
    const targets = clubs.filter((c) => selectedIds.includes(c.id) && !c.archived);
    if (targets.length === 0) return;
    setBulkBusy(true);
    try {
      for (const c of targets) {
        await extendClubDays(c, days, 'বাল্ক মেয়াদ বৃদ্ধি');
      }
      onToast('success', `${toBanglaDigits(targets.length)}টি ক্লাবের মেয়াদ +${toBanglaDigits(days)} দিন বেড়েছে।`);
      setBulkExtendOpen(false);
      setSelectedIds([]);
      onRefresh();
    } catch {
      onToast('error', 'বাল্ক মেয়াদ বাড়ানো যায়নি।');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkSuspend = async () => {
    const targets = clubs.filter((c) => selectedIds.includes(c.id) && !c.isOwnerClub && !c.suspended && !c.archived);
    if (targets.length === 0) return;
    setBulkBusy(true);
    try {
      for (const c of targets) {
        await toggleSuspendClub(c, 'বাল্ক স্থগিত');
      }
      onToast('success', `${toBanglaDigits(targets.length)}টি ক্লাব স্থগিত হয়েছে।`);
      setBulkSuspendOpen(false);
      setSelectedIds([]);
      onRefresh();
    } catch {
      onToast('error', 'বাল্ক স্থগিত করা যায়নি।');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSoftDelete = async (club: ClubRecord) => {
    if (deleteConfirmName.trim() !== club.nameBn.trim()) {
      onToast('error', 'ক্লাবের সঠিক নাম লিখুন।');
      return;
    }
    setDetailBusy(true);
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        archived: true,
        suspended: true,
        suspendReason: deleteReason.trim() || 'রিসাইকেল বিনে স্থানান্তরিত',
        deletedAt: serverTimestamp(),
        deletedBy: adminName,
        deleteReason: deleteReason.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'ক্লাব রিসাইকেল বিনে পাঠানো',
        club.id,
        club.nameBn,
        `আগে: সক্রিয় → পরে: রিসাইকেল বিন (${deleteReason.trim() || 'কারণ উল্লেখ নেই'})`,
      );
      onToast('success', `${club.nameBn} রিসাইকেল বিনে সরানো হয়েছে (৩০ দিনের মধ্যে পুনরুদ্ধারযোগ্য)।`);
      setDeleteOpen(false);
      onSelectClub(null);
      onRefresh();
    } catch {
      onToast('error', 'ক্লাব সরানো যায়নি।');
    } finally {
      setDetailBusy(false);
    }
  };

  const handleRestoreClub = async (club: ClubRecord) => {
    setDetailBusy(true);
    try {
      await updateDoc(doc(db, 'clubs', club.id), {
        archived: false,
        suspended: false,
        suspendReason: '',
        deletedAt: null,
        deletedBy: '',
        deleteReason: '',
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'ক্লাব পুনরুদ্ধার',
        club.id,
        club.nameBn,
        'আগে: রিসাইকেল বিন → পরে: পুনরুদ্ধার',
      );
      onToast('success', `${club.nameBn} পুনরুদ্ধার হয়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'পুনরুদ্ধার করা যায়নি।');
    } finally {
      setDetailBusy(false);
    }
  };

  /* ────────────────────────────────────────────────────────────────────────
   * FULL-PAGE CLUB DETAIL VIEW
   * ──────────────────────────────────────────────────────────────────────── */
  if (liveSelectedClub) {
    const c = liveSelectedClub;
    const st = getEffectiveClubStatus(c);
    const days = getDaysRemaining(c);
    const publicUrl = `${window.location.origin}/c/${c.slug}`;
    const clubMemberships = memberships.filter((m) => m.clubId === c.id && m.status === 'active');
    const roleCounts: Record<string, number> = {};
    for (const m of clubMemberships) {
      roleCounts[m.role] = (roleCounts[m.role] || 0) + 1;
    }
    const clubPayments = payments
      .filter((p) => p.clubId === c.id)
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    const totalPaid = clubPayments
      .filter((p) => p.status === 'confirmed')
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingPaid = clubPayments
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const warnings = Array.isArray(c.warnings) ? c.warnings : [];
    const reminders = Array.isArray(c.reminderHistory) ? c.reminderHistory : [];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectClub(null)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>সব ক্লাবে ফিরুন</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {c.archived && (
              <button
                type="button"
                disabled={detailBusy}
                onClick={() => void handleRestoreClub(c)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
              >
                <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                <span>পুনরুদ্ধার করুন</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMessageTargets([c]);
                setMessageTitle('');
                setMessageBody('');
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-slate-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
            >
              <MessageSquare className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              <span>মালিককে বার্তা</span>
            </button>
            <button
              type="button"
              onClick={() => onImpersonate(c)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#064E3B] px-3.5 text-xs font-bold text-white hover:bg-[#059669]"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>ভূমিকা প্রিভিউ</span>
            </button>
          </div>
        </div>

        {/* Hero Identity Card */}
        <div className={`${ADMIN_CARD_CLS} p-5`}>
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3.5 min-w-0">
              {c.logoDataUrl ? (
                <img
                  src={c.logoDataUrl}
                  alt={c.nameBn}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-[#10231C]/10 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-xl font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                  {(c.nameBn || 'ক').slice(0, 1)}
                </div>
              )}
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-[#072B22] dark:text-white">{c.nameBn}</h2>
                  <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeCls(st)}`}>
                    {c.archived ? 'রিসাইকেল বিন' : SUBSCRIPTION_STATUS_LABELS[st]}
                  </span>
                  <span className="rounded-md bg-[#F4F7F6] px-2 py-0.5 text-[11px] font-semibold text-[#334B43] dark:bg-white/10 dark:text-slate-200">
                    {getPlanNameBn(c.planName || c.planId)}
                  </span>
                </div>
                <p className="text-xs text-[#47635A] dark:text-slate-400">
                  {c.nameEn} · {CLUB_TYPE_LABELS[c.clubType]} · {c.district || 'জেলা উল্লেখ নেই'}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => copyText('code', c.clubCode || c.slug)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#10231C]/12 bg-[#F6FAF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#064E3B] dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
                  >
                    {copiedKey === 'code' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>কোড: {c.clubCode || '—'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText('link', publicUrl)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#10231C]/12 bg-[#F6FAF8] px-2.5 py-1 text-[11px] font-semibold text-[#334B43] dark:border-white/12 dark:bg-white/5 dark:text-slate-200"
                  >
                    {copiedKey === 'link' ? <Check className="h-3 w-3 text-[#059669]" /> : <ExternalLink className="h-3 w-3" />}
                    <span className="max-w-[180px] truncate">/c/{c.slug}</span>
                  </button>
                </div>
              </div>
            </div>

            {qrDataUrl && (
              <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[#10231C]/10 bg-white p-2.5 dark:border-white/10">
                <img src={qrDataUrl} alt="QR" className="h-20 w-20 rounded-lg" />
                <div className="text-[11px] text-[#47635A] space-y-1">
                  <p className="flex items-center gap-1 font-bold text-[#064E3B]">
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    পাবলিক QR
                  </p>
                  <a
                    href={qrDataUrl}
                    download={`${c.slug}-qr.png`}
                    className="inline-flex items-center gap-1 font-bold text-[#059669] hover:underline"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    ডাউনলোড
                  </a>
                </div>
              </div>
            )}
          </div>

          {c.archived && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
              <span>
                রিসাইকেল বিনে আছে · বাকি {toBanglaDigits(getRecycleDaysLeft(c))} দিন · কারণ: {c.deleteReason || 'উল্লেখ নেই'}
              </span>
              <span className="font-semibold">সরিয়েছেন: {c.deletedBy || '—'}</span>
            </div>
          )}

          {/* Core Specs Grid */}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#10231C]/8 pt-4 sm:grid-cols-4 dark:border-white/10">
            <div>
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">মালিক / সভাপতি</p>
              <p className="mt-0.5 text-sm font-bold text-[#10231C] dark:text-white">{c.presidentName || '—'}</p>
              <p className="flex items-center gap-1 text-xs text-[#065F46] tabular-nums dark:text-emerald-300">
                <Phone className="h-3 w-3" aria-hidden="true" />
                {formatPhoneBn(c.presidentMobile || c.mobile) || '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">সদস্য / সীমা</p>
              <p className="mt-0.5 text-sm font-bold text-[#10231C] tabular-nums dark:text-white">
                {toBanglaDigits(c.memberCount || 0)} / {c.memberLimit >= 99999 ? 'সীমাহীন' : toBanglaDigits(c.memberLimit)}
              </p>
              <p className="text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                তৈরি: {formatBnDate(c.createdAt)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">মেয়াদ</p>
              <p className="mt-0.5 text-sm font-bold text-[#10231C] tabular-nums dark:text-white">
                {c.lifetimeFree || c.isOwnerClub ? 'আজীবন ফ্রি' : formatBnDate(getExpiryDate(c))}
              </p>
              <p
                className={`text-xs font-semibold tabular-nums ${
                  days !== null && days < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : days !== null && days <= 7
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-[#47635A] dark:text-slate-400'
                }`}
              >
                {days === null
                  ? 'মেয়াদহীন'
                  : days < 0
                    ? `${toBanglaDigits(Math.abs(days))} দিন আগে শেষ`
                    : `বাকি ${toBanglaDigits(days)} দিন`}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">মোট পরিশোধিত</p>
              <p className="mt-0.5 text-sm font-bold text-[#065F46] tabular-nums dark:text-emerald-300">
                {formatCompactMoneyBn(totalPaid)}
              </p>
              <p className="text-xs text-[#47635A] tabular-nums dark:text-slate-400">
                সর্বশেষ সক্রিয়: {formatBnDate(c.lastActiveAt)}
              </p>
            </div>
          </div>
        </div>

        {/* Two-column body */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Controls */}
          <div className={`${ADMIN_CARD_CLS} p-5 space-y-4`}>
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
              <Layers className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              ক্লাব ব্যবস্থাপনা
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">জেলা</label>
                <div className="flex gap-1.5">
                  <select
                    value={detailDistrict}
                    onChange={(e) => setDetailDistrict(e.target.value)}
                    className={ADMIN_INPUT_CLS}
                  >
                    <option value="">নির্বাচন করুন</option>
                    {availableDistricts.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={detailBusy || !detailDistrict || detailDistrict === c.district}
                    onClick={async () => {
                      setDetailBusy(true);
                      try {
                        await updateDoc(doc(db, 'clubs', c.id), { district: detailDistrict, updatedAt: serverTimestamp() });
                        await onLogAudit('জেলা পরিবর্তন', c.id, c.nameBn, `আগে: ${c.district || '—'} → পরে: ${detailDistrict}`);
                        onToast('success', 'জেলা আপডেট হয়েছে।');
                        onRefresh();
                      } catch {
                        onToast('error', 'জেলা আপডেট হয়নি।');
                      } finally {
                        setDetailBusy(false);
                      }
                    }}
                    className="min-h-[42px] shrink-0 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                  >
                    সেভ
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">প্ল্যান</label>
                <div className="flex gap-1.5">
                  <select
                    value={detailPlanId}
                    onChange={(e) => setDetailPlanId(e.target.value)}
                    className={ADMIN_INPUT_CLS}
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>{getPlanNameBn(p.name)}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={detailBusy || detailPlanId === c.planId}
                    onClick={async () => {
                      setDetailBusy(true);
                      try {
                        await changeClubPlan(c, detailPlanId, detailActionReason);
                        onToast('success', 'প্ল্যান পরিবর্তন হয়েছে।');
                        onRefresh();
                      } catch {
                        onToast('error', 'প্ল্যান পরিবর্তন হয়নি।');
                      } finally {
                        setDetailBusy(false);
                      }
                    }}
                    className="min-h-[42px] shrink-0 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                  >
                    বদলান
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">মেয়াদ বাড়ান (দিন)</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={detailExtendDays}
                  onChange={(e) => setDetailExtendDays(e.target.value)}
                  className={ADMIN_INPUT_CLS}
                />
                <button
                  type="button"
                  disabled={detailBusy}
                  onClick={async () => {
                    const d = Math.max(1, Math.min(3650, Number(detailExtendDays) || 0));
                    setDetailBusy(true);
                    try {
                      await extendClubDays(c, d, detailActionReason);
                      onToast('success', `মেয়াদ +${toBanglaDigits(d)} দিন বেড়েছে।`);
                      onRefresh();
                    } catch {
                      onToast('error', 'মেয়াদ বাড়ানো যায়নি।');
                    } finally {
                      setDetailBusy(false);
                    }
                  }}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-[#064E3B] px-3.5 text-xs font-bold text-white hover:bg-[#059669] disabled:opacity-50"
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  বাড়ান
                </button>
              </div>
            </div>

            <input
              value={detailActionReason}
              onChange={(e) => setDetailActionReason(e.target.value)}
              placeholder="পরিবর্তনের কারণ (ঐচ্ছিক)"
              className={ADMIN_INPUT_CLS}
            />

            <div className="flex flex-wrap gap-2">
              {!c.isOwnerClub && (
                <button
                  type="button"
                  disabled={detailBusy}
                  onClick={async () => {
                    setDetailBusy(true);
                    try {
                      const nextVal = !c.lifetimeFree;
                      await updateDoc(doc(db, 'clubs', c.id), {
                        lifetimeFree: nextVal,
                        subscriptionStatus: nextVal ? 'lifetime_free' : 'active',
                        updatedAt: serverTimestamp(),
                      });
                      await onLogAudit(
                        nextVal ? 'আজীবন ফ্রি চালু' : 'আজীবন ফ্রি বন্ধ',
                        c.id,
                        c.nameBn,
                        `আগে: ${c.lifetimeFree ? 'চালু' : 'বন্ধ'} → পরে: ${nextVal ? 'চালু' : 'বন্ধ'}`,
                      );
                      onToast('success', nextVal ? 'আজীবন ফ্রি চালু হয়েছে।' : 'আজীবন ফ্রি বন্ধ হয়েছে।');
                      onRefresh();
                    } catch {
                      onToast('error', 'আপডেট করা যায়নি।');
                    } finally {
                      setDetailBusy(false);
                    }
                  }}
                  className="min-h-[38px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                >
                  {c.lifetimeFree ? 'আজীবন ফ্রি বন্ধ' : 'আজীবন ফ্রি চালু'}
                </button>
              )}
              {!c.isOwnerClub && !c.archived && (
                <button
                  type="button"
                  disabled={detailBusy}
                  onClick={() => {
                    setSuspendTarget(c);
                    setSuspendReason(detailActionReason);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
                    c.suspended
                      ? 'bg-[#059669] text-white hover:bg-[#065F46]'
                      : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
                  }`}
                >
                  {c.suspended ? <Unlock className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                  {c.suspended ? 'সক্রিয় করুন' : 'স্থগিত করুন'}
                </button>
              )}
            </div>

            {/* Private Note */}
            <div className="space-y-1.5 border-t border-[#10231C]/8 pt-3 dark:border-white/10">
              <label className="text-xs font-semibold text-[#334B43] dark:text-slate-300">গোপন অ্যাডমিন নোট</label>
              <textarea
                rows={3}
                value={detailNote}
                onChange={(e) => setDetailNote(e.target.value)}
                placeholder="শুধু সুপার অ্যাডমিন দেখতে পারবেন…"
                className={`${ADMIN_INPUT_CLS} py-2.5`}
              />
              <button
                type="button"
                disabled={detailBusy}
                onClick={async () => {
                  setDetailBusy(true);
                  try {
                    await updateDoc(doc(db, 'clubs', c.id), {
                      privateNote: detailNote.trim().slice(0, 600),
                      updatedAt: serverTimestamp(),
                    });
                    await onLogAudit('অ্যাডমিন নোট আপডেট', c.id, c.nameBn, 'গোপন নোট সংরক্ষিত');
                    onToast('success', 'নোট সংরক্ষিত হয়েছে।');
                    onRefresh();
                  } catch {
                    onToast('error', 'নোট সংরক্ষণ হয়নি।');
                  } finally {
                    setDetailBusy(false);
                  }
                }}
                className="min-h-[36px] rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
              >
                নোট সেভ করুন
              </button>
            </div>
          </div>

          {/* Roles + Payments */}
          <div className="space-y-4">
            <div className={`${ADMIN_CARD_CLS} p-5 space-y-3`}>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
                <Users className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                ভূমিকা অনুযায়ী সদস্য ({toBanglaDigits(clubMemberships.length)})
              </h3>
              {clubMemberships.length === 0 ? (
                <p className="text-xs text-[#47635A] dark:text-slate-400">সক্রিয় মেম্বারশিপ রেকর্ড পাওয়া যায়নি।</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {Object.entries(roleCounts).map(([role, count]) => (
                    <div key={role} className="rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                        {ROLE_META[role as keyof typeof ROLE_META]?.label || role}
                      </p>
                      <p className="text-base font-bold text-[#072B22] tabular-nums dark:text-white">
                        {toBanglaDigits(count)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${ADMIN_CARD_CLS} p-5 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#072B22] dark:text-white">
                  <CreditCard className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                  পেমেন্ট ইতিহাস
                </h3>
                {pendingPaid > 0 && (
                  <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                    অপেক্ষমাণ: {formatCompactMoneyBn(pendingPaid)}
                  </span>
                )}
              </div>
              {clubPayments.length === 0 ? (
                <p className="text-xs text-[#47635A] dark:text-slate-400">কোনো পেমেন্ট রেকর্ড নেই।</p>
              ) : (
                <div className="max-h-56 divide-y divide-[#10231C]/8 overflow-y-auto dark:divide-white/10">
                  {clubPayments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[#10231C] dark:text-white">
                          {getPlanNameBn(p.planName)} · {p.billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'}
                        </p>
                        <p className="text-[#47635A] tabular-nums dark:text-slate-400">
                          {formatBnDate(p.createdAt)} · {p.provider === 'manual' ? 'ম্যানুয়াল' : 'পে-ভেরিফাই'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-[#065F46] tabular-nums dark:text-emerald-300">
                          {formatCompactMoneyBn(p.amount)}
                        </p>
                        <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                          {p.status === 'confirmed' ? 'নিশ্চিত' : p.status === 'pending' ? 'অপেক্ষমাণ' : p.status === 'refunded' ? 'ফেরত' : 'বাতিল'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Warnings, Reminders & Moderation Reports */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className={`${ADMIN_CARD_CLS} p-4 space-y-2.5`}>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#072B22] dark:text-white">
              <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              সতর্কবার্তা ({toBanglaDigits(warnings.length)})
            </h3>
            {warnings.length === 0 ? (
              <p className="text-xs text-[#47635A] dark:text-slate-400">কোনো সতর্কবার্তা নেই।</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {warnings.map((w) => (
                  <div key={w.id} className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-2.5 text-xs dark:border-amber-500/25 dark:bg-amber-500/10">
                    <p className="font-medium text-[#10231C] dark:text-amber-100">{w.message}</p>
                    <p className="mt-1 text-[10px] text-[#47635A] dark:text-amber-200/70">
                      {formatIsoBn(w.sentAt)} · {w.by}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`${ADMIN_CARD_CLS} p-4 space-y-2.5`}>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#072B22] dark:text-white">
              <FileText className="h-4 w-4 text-sky-600" aria-hidden="true" />
              রিমাইন্ডার ইতিহাস ({toBanglaDigits(reminders.length)})
            </h3>
            {reminders.length === 0 ? (
              <p className="text-xs text-[#47635A] dark:text-slate-400">কোনো রিমাইন্ডার পাঠানো হয়নি।</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {reminders.slice(-10).reverse().map((r, idx) => (
                  <div key={`${r.sentAt}-${idx}`} className="rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] p-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
                    <p className="font-semibold text-[#10231C] dark:text-white">
                      {r.channel === 'whatsapp' ? 'WhatsApp' : r.channel === 'in_app' ? 'অ্যাপ নোটিশ' : r.channel}
                    </p>
                    <p className="text-[10px] text-[#47635A] dark:text-slate-400">
                      {formatIsoBn(r.sentAt)} · {r.by}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`${ADMIN_CARD_CLS} p-4 space-y-2.5`}>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#072B22] dark:text-white">
              <ShieldAlert className="h-4 w-4 text-rose-600" aria-hidden="true" />
              রিপোর্ট ({toBanglaDigits(reports.length)})
            </h3>
            {reports.length === 0 ? (
              <p className="text-xs text-[#47635A] dark:text-slate-400">কোনো অভিযোগ নেই।</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {reports.map((r) => {
                  const parsed = parseReportReason(r.reason);
                  return (
                    <div key={r.id} className="rounded-xl border border-rose-200/60 bg-rose-50/50 p-2.5 text-xs dark:border-rose-500/20 dark:bg-rose-500/10">
                      <p className="font-bold text-[#10231C] dark:text-white">{r.targetTitle}</p>
                      <p className="text-[11px] text-[#47635A] dark:text-slate-300">
                        {MODERATION_CATEGORY_BN[parsed.category]} · {r.status === 'pending' ? 'অপেক্ষমাণ' : r.status === 'actioned' ? 'ব্যবস্থা নেওয়া' : r.status === 'reviewed' ? 'পর্যালোচিত' : 'বাতিল'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Separated Danger Zone — Soft delete ONLY */}
        {!c.isOwnerClub && !c.archived && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 space-y-3 dark:border-rose-500/30 dark:bg-rose-500/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-sm font-bold">ঝুঁকিপূর্ণ অঞ্চল</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen((v) => !v)}
                className="min-h-[38px] rounded-xl border border-rose-300 bg-white px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {deleteOpen ? 'বাতিল' : 'রিসাইকেল বিনে সরান'}
              </button>
            </div>
            {deleteOpen && (
              <div className="space-y-2.5 border-t border-rose-200/80 pt-3 dark:border-rose-500/20">
                <p className="text-xs font-semibold text-rose-900 dark:text-rose-100">
                  নিশ্চিত করতে ঠিক ক্লাবের নাম লিখুন: <strong>{c.nameBn}</strong>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    value={deleteConfirmName}
                    onChange={(e) => setDeleteConfirmName(e.target.value)}
                    placeholder={c.nameBn}
                    className={ADMIN_INPUT_CLS}
                  />
                  <input
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                    placeholder="কারণ (ঐচ্ছিক)"
                    className={ADMIN_INPUT_CLS}
                  />
                </div>
                <button
                  type="button"
                  disabled={detailBusy || deleteConfirmName.trim() !== c.nameBn.trim()}
                  onClick={() => void handleSoftDelete(c)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ৩০ দিনের জন্য রিসাইকেল বিনে পাঠান
                </button>
              </div>
            )}
          </div>
        )}

        {/* Shared Message & Suspend Modals inside detail view */}
        {messageTargets && (
          <MessageModal
            targets={messageTargets}
            title={messageTitle}
            body={messageBody}
            busy={bulkBusy}
            onTitle={setMessageTitle}
            onBody={setMessageBody}
            onClose={() => setMessageTargets(null)}
            onSend={handleSendMessage}
          />
        )}
        {suspendTarget && (
          <SuspendModal
            club={suspendTarget}
            reason={suspendReason}
            busy={detailBusy}
            onReason={setSuspendReason}
            onClose={() => setSuspendTarget(null)}
            onConfirm={async () => {
              setDetailBusy(true);
              try {
                await toggleSuspendClub(suspendTarget, suspendReason);
                onToast('success', suspendTarget.suspended ? 'ক্লাব সক্রিয় হয়েছে।' : 'ক্লাব স্থগিত হয়েছে।');
                setSuspendTarget(null);
                onRefresh();
              } catch {
                onToast('error', 'আপডেট করা যায়নি।');
              } finally {
                setDetailBusy(false);
              }
            }}
          />
        )}
      </div>
    );
  }

  /* ────────────────────────────────────────────────────────────────────────
   * ALL CLUBS LIST VIEW
   * ──────────────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-4">
      {/* Mode switch + Saved presets + Export */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#10231C]/10 bg-white p-1 dark:border-white/10 dark:bg-[#0B1722]">
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
              viewMode === 'active'
                ? 'bg-[#064E3B] text-white'
                : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300'
            }`}
          >
            সক্রিয় তালিকা ({toBanglaDigits(activeClubsCount)})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('recycle')}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
              viewMode === 'recycle'
                ? 'bg-rose-600 text-white'
                : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300'
            }`}
          >
            রিসাইকেল বিন ({toBanglaDigits(recycleClubsCount)})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'active' && (
            <button
              type="button"
              onClick={() => setPresetModalOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              <span>ফিল্টার সংরক্ষণ</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => exportCsv(filteredClubs, viewMode === 'recycle' ? 'recycle-clubs' : 'clubs')}
            disabled={filteredClubs.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/5 dark:text-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span>CSV ({toBanglaDigits(filteredClubs.length)})</span>
          </button>
        </div>
      </div>

      {/* Saved filter presets */}
      {viewMode === 'active' && presets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] font-bold text-[#065F46] dark:border-emerald-500/25 dark:bg-emerald-500/12 dark:text-emerald-200"
            >
              <Bookmark className="h-3 w-3" aria-hidden="true" />
              <button type="button" onClick={() => applyPreset(p)} className="hover:underline">
                {p.name}
              </button>
              <button
                type="button"
                aria-label="মুছুন"
                onClick={() => deletePreset(p.id)}
                className="ml-0.5 rounded p-0.5 hover:bg-emerald-200/70 dark:hover:bg-white/10"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search + Filters */}
      <div className={`${ADMIN_CARD_CLS} p-3.5 space-y-3`}>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম, মালিক, ফোন, কোড বা স্লাগ…"
              className={`${ADMIN_INPUT_CLS} pl-9`}
            />
          </div>

          {viewMode === 'active' && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className={ADMIN_INPUT_CLS}
              >
                <option value="all">সব অবস্থা</option>
                <option value="active">সক্রিয়</option>
                <option value="trial">ফ্রি ট্রায়াল</option>
                <option value="expired">মেয়াদ শেষ</option>
                <option value="suspended">স্থগিত</option>
              </select>

              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
                className={ADMIN_INPUT_CLS}
              >
                <option value="">সব প্ল্যান</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{getPlanNameBn(p.name)}</option>
                ))}
              </select>

              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className={ADMIN_INPUT_CLS}
              >
                <option value="">সব জেলা</option>
                {availableDistricts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {viewMode === 'active' && (
              <select
                value={expiringWindow}
                onChange={(e) => setExpiringWindow(e.target.value as ExpiringWindow)}
                className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-[#F6FAF8] px-2.5 text-xs font-semibold text-[#10231C] dark:border-white/12 dark:bg-white/5 dark:text-slate-200"
              >
                <option value="all">সব মেয়াদ</option>
                <option value="7">৭ দিনের মধ্যে শেষ</option>
                <option value="30">৩০ দিনের মধ্যে শেষ</option>
                <option value="60">৬০ দিনের মধ্যে শেষ</option>
              </select>
            )}
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-[#ECFDF5] px-2.5 text-[11px] font-bold text-[#065F46] hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-200"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
          </div>
          <p className="text-xs font-semibold text-[#47635A] tabular-nums dark:text-slate-400">
            ফলাফল: {toBanglaDigits(filteredClubs.length)}টি
          </p>
        </div>
      </div>

      {/* Bulk action bar */}
      {selectedIds.length > 0 && viewMode === 'active' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/70 bg-[#ECFDF5] px-4 py-2.5 dark:border-emerald-500/35 dark:bg-emerald-500/15">
          <span className="text-xs font-bold text-[#065F46] tabular-nums dark:text-emerald-200">
            নির্বাচিত: {toBanglaDigits(selectedIds.length)}টি ক্লাব
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => exportCsv(clubs.filter((c) => selectedIds.includes(c.id)), 'selected-clubs')}
              className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] dark:border-white/15 dark:bg-[#0B1722] dark:text-white"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setMessageTargets(clubs.filter((c) => selectedIds.includes(c.id)));
                setMessageTitle('');
                setMessageBody('');
              }}
              className="min-h-[34px] rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] dark:border-white/15 dark:bg-[#0B1722] dark:text-white"
            >
              বার্তা পাঠান
            </button>
            <button
              type="button"
              onClick={() => setBulkExtendOpen(true)}
              className="min-h-[34px] rounded-lg bg-[#059669] px-2.5 text-xs font-bold text-white hover:bg-[#065F46]"
            >
              মেয়াদ বাড়ান
            </button>
            <button
              type="button"
              onClick={() => setBulkSuspendOpen(true)}
              className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              স্থগিত করুন
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {filteredClubs.length === 0 ? (
        <AdminEmptyState
          icon={Building2}
          title={viewMode === 'recycle' ? 'রিসাইকেল বিন খালি' : 'কোনো ক্লাব পাওয়া যায়নি'}
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-2.5 md:hidden">
            {paginated.map((c) => {
              const st = getEffectiveClubStatus(c);
              const days = getDaysRemaining(c);
              const checked = selectedIds.includes(c.id);
              return (
                <div key={c.id} className={`${ADMIN_CARD_CLS} p-3.5 space-y-2.5`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {viewMode === 'active' && (
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                            )
                          }
                          className="mt-1 h-4 w-4 accent-[#059669]"
                        />
                      )}
                      {c.logoDataUrl ? (
                        <img src={c.logoDataUrl} alt={c.nameBn} className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-sm font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                          {(c.nameBn || 'ক').slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectClub(c)}
                          className="truncate text-left text-sm font-bold text-[#072B22] hover:text-[#059669] dark:text-white"
                        >
                          {c.nameBn}
                        </button>
                        <p className="text-[11px] text-[#47635A] dark:text-slate-400">
                          {c.clubCode || c.slug} · {c.district || '—'}
                        </p>
                      </div>
                    </div>
                    <span className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusBadgeCls(st)}`}>
                      {c.archived ? `বাকি ${toBanglaDigits(getRecycleDaysLeft(c))} দিন` : SUBSCRIPTION_STATUS_LABELS[st]}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <div className="text-[#47635A] dark:text-slate-400">
                      মালিক: <strong className="text-[#10231C] dark:text-white">{c.presidentName || '—'}</strong>
                    </div>
                    <div className="text-[#47635A] tabular-nums dark:text-slate-400">
                      সদস্য: <strong className="text-[#10231C] dark:text-white">{toBanglaDigits(c.memberCount || 0)}</strong>
                    </div>
                    <div className="text-[#47635A] tabular-nums dark:text-slate-400">
                      ফোন: {maskPhone(c.presidentMobile || c.mobile)}
                    </div>
                    <div className="text-[#47635A] tabular-nums dark:text-slate-400">
                      প্ল্যান: <strong className="text-[#10231C] dark:text-white">{getPlanNameBn(c.planName || c.planId)}</strong>
                    </div>
                    <div className="text-[#47635A] tabular-nums dark:text-slate-400">
                      মেয়াদ:{' '}
                      <strong
                        className={
                          days !== null && days < 0
                            ? 'text-rose-600'
                            : days !== null && days <= 7
                              ? 'text-amber-600'
                              : 'text-[#10231C] dark:text-white'
                        }
                      >
                        {c.lifetimeFree || c.isOwnerClub ? 'আজীবন' : formatBnDate(getExpiryDate(c))}
                      </strong>
                    </div>
                    <div className="text-[#47635A] tabular-nums dark:text-slate-400">
                      পরিশোধ: <strong className="text-[#065F46] dark:text-emerald-300">{formatCompactMoneyBn(paidByClub[c.id] || 0)}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-[#10231C]/8 pt-2.5 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => onSelectClub(c)}
                      className="min-h-[34px] flex-1 rounded-lg bg-[#064E3B] px-3 text-xs font-bold text-white"
                    >
                      বিস্তারিত
                    </button>
                    {c.archived ? (
                      <button
                        type="button"
                        onClick={() => void handleRestoreClub(c)}
                        className="min-h-[34px] rounded-lg bg-[#059669] px-3 text-xs font-bold text-white"
                      >
                        পুনরুদ্ধার
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setExtendTarget(c);
                          setExtendDaysInput('30');
                        }}
                        className="min-h-[34px] rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#065F46]"
                      >
                        মেয়াদ বাড়ান
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className={`${ADMIN_CARD_CLS} hidden md:block overflow-x-auto`}>
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#10231C]/8 bg-[#F6FAF8] text-[11px] font-bold text-[#334B43] dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                  {viewMode === 'active' && (
                    <th className="w-10 px-3 py-3">
                      <input
                        type="checkbox"
                        checked={paginated.length > 0 && paginated.every((c) => selectedIds.includes(c.id))}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? paginated.map((c) => c.id) : [])
                        }
                        className="h-4 w-4 accent-[#059669]"
                      />
                    </th>
                  )}
                  {(
                    [
                      ['name', 'ক্লাব'],
                      ['district', 'জেলা'],
                      [null, 'মালিক'],
                      ['plan', 'প্ল্যান'],
                      ['members', 'সদস্য'],
                      ['created', 'তৈরি'],
                      ['lastActive', 'সর্বশেষ সক্রিয়'],
                      ['expiry', 'মেয়াদ'],
                      ['paid', 'মোট পরিশোধ'],
                      ['status', 'অবস্থা'],
                    ] as Array<[SortKey | null, string]>
                  ).map(([key, label]) => (
                    <th key={label} className="whitespace-nowrap px-3 py-3">
                      {key ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(key)}
                          className="inline-flex items-center gap-1 hover:text-[#059669]"
                        >
                          <span>{label}</span>
                          <ArrowUpDown className={`h-3 w-3 ${sort.key === key ? 'text-[#059669]' : 'opacity-40'}`} />
                        </button>
                      ) : (
                        label
                      )}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right">কাজ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#10231C]/6 dark:divide-white/8">
                {paginated.map((c) => {
                  const st = getEffectiveClubStatus(c);
                  const days = getDaysRemaining(c);
                  const checked = selectedIds.includes(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.025]">
                      {viewMode === 'active' && (
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                              )
                            }
                            className="h-4 w-4 accent-[#059669]"
                          />
                        </td>
                      )}
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectClub(c)}
                          className="flex items-center gap-2.5 text-left group"
                        >
                          {c.logoDataUrl ? (
                            <img src={c.logoDataUrl} alt={c.nameBn} className="h-9 w-9 shrink-0 rounded-xl object-cover" />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-xs font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                              {(c.nameBn || 'ক').slice(0, 1)}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-[#072B22] group-hover:text-[#059669] dark:text-white">
                              {c.nameBn}
                            </span>
                            <span className="block font-mono text-[10px] text-[#47635A] dark:text-slate-400">
                              {c.clubCode || c.slug}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-[#334B43] dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <MapPin className="h-3 w-3 opacity-60" />
                          {c.district || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#10231C] dark:text-white">{c.presidentName || '—'}</p>
                        <p className="text-[10px] text-[#47635A] tabular-nums dark:text-slate-400">
                          {maskPhone(c.presidentMobile || c.mobile)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="rounded-md bg-[#F4F7F6] px-2 py-0.5 text-[11px] font-semibold text-[#334B43] dark:bg-white/10 dark:text-slate-200">
                          {getPlanNameBn(c.planName || c.planId)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-bold tabular-nums text-[#10231C] dark:text-white">
                        {toBanglaDigits(c.memberCount || 0)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#47635A] dark:text-slate-400">
                        {formatBnDate(c.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#47635A] dark:text-slate-400">
                        {formatBnDate(c.lastActiveAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                        {c.lifetimeFree || c.isOwnerClub ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">আজীবন</span>
                        ) : (
                          <div>
                            <p className="font-semibold text-[#10231C] dark:text-white">{formatBnDate(getExpiryDate(c))}</p>
                            <p
                              className={`text-[10px] font-bold ${
                                days !== null && days < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : days !== null && days <= 7
                                    ? 'text-amber-600 dark:text-amber-300'
                                    : 'text-[#47635A] dark:text-slate-400'
                              }`}
                            >
                              {days !== null && days < 0
                                ? `${toBanglaDigits(Math.abs(days))} দিন পার`
                                : days !== null
                                  ? `${toBanglaDigits(days)} দিন বাকি`
                                  : '—'}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                        {formatCompactMoneyBn(paidByClub[c.id] || 0)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusBadgeCls(st)}`}>
                          {c.archived ? `বিন · ${toBanglaDigits(getRecycleDaysLeft(c))} দিন` : SUBSCRIPTION_STATUS_LABELS[st]}
                        </span>
                      </td>
                      <td className="relative px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId((prev) => (prev === c.id ? null : c.id));
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#10231C]/10 bg-white text-[#334B43] hover:bg-emerald-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                          aria-label="অ্যাকশন মেনু"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {openMenuId === c.id && (
                          <div
                            ref={menuRef}
                            className="absolute right-3 top-11 z-30 w-44 rounded-xl border border-[#10231C]/12 bg-white p-1.5 text-left shadow-xl dark:border-white/12 dark:bg-[#0B1722]"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onSelectClub(c);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#10231C] hover:bg-emerald-50 dark:text-slate-100 dark:hover:bg-white/10"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#059669]" />
                              বিস্তারিত
                            </button>
                            {c.archived ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void handleRestoreClub(c);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#065F46] hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-white/10"
                              >
                                <ArchiveRestore className="h-3.5 w-3.5" />
                                পুনরুদ্ধার করুন
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setExtendTarget(c);
                                    setExtendDaysInput('30');
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#10231C] hover:bg-emerald-50 dark:text-slate-100 dark:hover:bg-white/10"
                                >
                                  <CalendarPlus className="h-3.5 w-3.5 text-[#059669]" />
                                  মেয়াদ বাড়ান
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setPlanTarget(c);
                                    setPlanSelectId(c.planId || 'standard');
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#10231C] hover:bg-emerald-50 dark:text-slate-100 dark:hover:bg-white/10"
                                >
                                  <Layers className="h-3.5 w-3.5 text-[#059669]" />
                                  প্ল্যান বদলান
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setMessageTargets([c]);
                                    setMessageTitle('');
                                    setMessageBody('');
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#10231C] hover:bg-emerald-50 dark:text-slate-100 dark:hover:bg-white/10"
                                >
                                  <MessageSquare className="h-3.5 w-3.5 text-[#059669]" />
                                  মালিককে বার্তা
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onImpersonate(c);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#10231C] hover:bg-emerald-50 dark:text-slate-100 dark:hover:bg-white/10"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                                  ভূমিকা প্রিভিউ
                                </button>
                                {!c.isOwnerClub && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setSuspendTarget(c);
                                      setSuspendReason('');
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
                                  >
                                    {c.suspended ? <Unlock className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                                    {c.suspended ? 'সক্রিয় করুন' : 'স্থগিত করুন'}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {visibleCount < filteredClubs.length && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-white px-5 text-xs font-bold text-[#064E3B] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/5 dark:text-emerald-300"
              >
                আরও দেখুন ({toBanglaDigits(filteredClubs.length - visibleCount)}টি বাকি)
              </button>
            </div>
          )}
        </>
      )}

      {/* Save Filter Preset Modal */}
      {presetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setPresetModalOpen(false)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-sm p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">ফিল্টার প্রিসেট সংরক্ষণ</h3>
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="নাম লিখুন (যেমন: ঢাকার ট্রায়াল ক্লাব)"
              className={ADMIN_INPUT_CLS}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPresetModalOpen(false)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button type="button" onClick={handleSavePreset} className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white">
                সংরক্ষণ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Extend Modal */}
      {extendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setExtendTarget(null)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-sm p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">মেয়াদ বাড়ান — {extendTarget.nameBn}</h3>
            <input
              type="number"
              min={1}
              max={3650}
              value={extendDaysInput}
              onChange={(e) => setExtendDaysInput(e.target.value)}
              className={ADMIN_INPUT_CLS}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExtendTarget(null)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                onClick={async () => {
                  const days = Math.max(1, Math.min(3650, Number(extendDaysInput) || 0));
                  try {
                    await extendClubDays(extendTarget, days, 'তালিকা থেকে বৃদ্ধি');
                    onToast('success', `মেয়াদ +${toBanglaDigits(days)} দিন বেড়েছে।`);
                    setExtendTarget(null);
                    onRefresh();
                  } catch {
                    onToast('error', 'মেয়াদ বাড়ানো যায়নি।');
                  }
                }}
                className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
              >
                বাড়ান
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Plan Modal */}
      {planTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setPlanTarget(null)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-sm p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">প্ল্যান বদলান — {planTarget.nameBn}</h3>
            <select value={planSelectId} onChange={(e) => setPlanSelectId(e.target.value)} className={ADMIN_INPUT_CLS}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{getPlanNameBn(p.name)}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPlanTarget(null)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await changeClubPlan(planTarget, planSelectId, 'তালিকা থেকে পরিবর্তন');
                    onToast('success', 'প্ল্যান পরিবর্তন হয়েছে।');
                    setPlanTarget(null);
                    onRefresh();
                  } catch {
                    onToast('error', 'প্ল্যান পরিবর্তন হয়নি।');
                  }
                }}
                className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
              >
                সংরক্ষণ
              </button>
            </div>
          </div>
        </div>
      )}

      {messageTargets && (
        <MessageModal
          targets={messageTargets}
          title={messageTitle}
          body={messageBody}
          busy={bulkBusy}
          onTitle={setMessageTitle}
          onBody={setMessageBody}
          onClose={() => setMessageTargets(null)}
          onSend={handleSendMessage}
        />
      )}

      {suspendTarget && (
        <SuspendModal
          club={suspendTarget}
          reason={suspendReason}
          busy={detailBusy}
          onReason={setSuspendReason}
          onClose={() => setSuspendTarget(null)}
          onConfirm={async () => {
            setDetailBusy(true);
            try {
              await toggleSuspendClub(suspendTarget, suspendReason);
              onToast('success', suspendTarget.suspended ? 'ক্লাব সক্রিয় হয়েছে।' : 'ক্লাব স্থগিত হয়েছে।');
              setSuspendTarget(null);
              onRefresh();
            } catch {
              onToast('error', 'আপডেট করা যায়নি।');
            } finally {
              setDetailBusy(false);
            }
          }}
        />
      )}

      {/* Bulk Extend Confirm */}
      {bulkExtendOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setBulkExtendOpen(false)}>
          <div className={`${ADMIN_CARD_CLS} w-full max-w-sm p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
              {toBanglaDigits(selectedIds.length)}টি ক্লাবের মেয়াদ বাড়ান
            </h3>
            <input
              type="number"
              min={1}
              max={3650}
              value={bulkExtendDays}
              onChange={(e) => setBulkExtendDays(e.target.value)}
              className={ADMIN_INPUT_CLS}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBulkExtendOpen(false)} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
                বাতিল
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkExtend()}
                className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                {bulkBusy ? 'হচ্ছে…' : 'বাড়ান'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminConfirmModal
        open={bulkSuspendOpen}
        title="নির্বাচিত ক্লাব স্থগিত"
        message={`${toBanglaDigits(clubs.filter((c) => selectedIds.includes(c.id) && !c.isOwnerClub && !c.suspended && !c.archived).length)}টি ক্লাব স্থগিত করা হবে।`}
        confirmText="স্থগিত করুন"
        tone="danger"
        busy={bulkBusy}
        onCancel={() => setBulkSuspendOpen(false)}
        onConfirm={() => void handleBulkSuspend()}
      />
    </div>
  );
}

function MessageModal({
  targets,
  title,
  body,
  busy,
  onTitle,
  onBody,
  onClose,
  onSend,
}: {
  targets: ClubRecord[];
  title: string;
  body: string;
  busy: boolean;
  onTitle: (v: string) => void;
  onBody: (v: string) => void;
  onClose: () => void;
  onSend: () => Promise<void>;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className={`${ADMIN_CARD_CLS} w-full max-w-md p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
          বার্তা পাঠান ({targets.length === 1 ? targets[0].nameBn : `${toBanglaDigits(targets.length)}টি ক্লাব`})
        </h3>
        <input value={title} onChange={(e) => onTitle(e.target.value)} placeholder="শিরোনাম" className={ADMIN_INPUT_CLS} />
        <textarea rows={4} value={body} onChange={(e) => onBody(e.target.value)} placeholder="বার্তার বিবরণ…" className={`${ADMIN_INPUT_CLS} py-2.5`} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
            বাতিল
          </button>
          <button type="button" disabled={busy} onClick={() => void onSend()} className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white disabled:opacity-60">
            {busy ? 'পাঠানো হচ্ছে…' : 'পাঠান'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SuspendModal({
  club,
  reason,
  busy,
  onReason,
  onClose,
  onConfirm,
}: {
  club: ClubRecord;
  reason: string;
  busy: boolean;
  onReason: (v: string) => void;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className={`${ADMIN_CARD_CLS} w-full max-w-sm p-5 space-y-3`} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
          {club.suspended ? `পুনরায় সক্রিয় — ${club.nameBn}` : `স্থগিত করুন — ${club.nameBn}`}
        </h3>
        <input
          value={reason}
          onChange={(e) => onReason(e.target.value)}
          placeholder="কারণ (ঐচ্ছিক)"
          className={ADMIN_INPUT_CLS}
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#47635A]">
            বাতিল
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`min-h-[38px] rounded-xl px-4 text-xs font-bold text-white disabled:opacity-60 ${
              club.suspended ? 'bg-[#059669]' : 'bg-rose-600'
            }`}
          >
            {club.suspended ? 'সক্রিয় করুন' : 'স্থগিত করুন'}
          </button>
        </div>
      </div>
    </div>
  );
}
