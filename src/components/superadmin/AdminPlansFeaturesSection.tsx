import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Edit3,
  History,
  Lock,
  Plus,
  Settings,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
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
import {
  formatDateTimeUnified,
  formatMemberLimitBn,
  formatMoneyBn,
  getPlanNameBn,
  toBanglaDigits,
  toEnglishDigits,
} from '../../lib/format';
import {
  getEffectiveClubStatus,
  type ClubRecord,
  type PlanChangeLog,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from '../../types/platform';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminCard,
  AdminConfirmModal,
  AdminEmptyState,
  AdminToggleSwitch,
} from './AdminUI';
import { PLAN_FEATURE_META, PlanFeatureFlagsMatrix } from './PlanFeatureFlagsMatrix';

interface Props {
  plans: SubscriptionPlan[];
  plansReady: boolean;
  clubs: ClubRecord[];
  clubsLoading: boolean;
  payments: SubscriptionPayment[];
  sellModeEnabled: boolean;
  actorUid: string;
  actorName: string;
  onOpenSettings: () => void;
  onRefetchPlans: () => Promise<void>;
  onLogAudit: (
    action: string,
    targetType: 'plan',
    targetId: string,
    targetName: string,
    reason: string,
  ) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

function defaultAdminLimit(planId: string): number {
  if (planId === 'vip') return 15;
  if (planId === 'standard') return 5;
  return 2;
}

function computeYearlyDiscountPct(monthly: number, yearly: number): number {
  const fullYear = monthly * 12;
  if (fullYear <= 0 || yearly >= fullYear) return 0;
  return Math.round(((fullYear - yearly) / fullYear) * 100);
}

const CHANGE_TYPE_BN: Record<PlanChangeLog['changeType'], string> = {
  create: 'নতুন তৈরি',
  edit: 'সম্পাদনা',
  price: 'মূল্য পরিবর্তন',
  feature: 'ফিচার পরিবর্তন',
  archive: 'আর্কাইভ',
  restore: 'পুনরুদ্ধার',
};

export function AdminPlansFeaturesSection({
  plans,
  plansReady,
  clubs,
  clubsLoading,
  payments,
  sellModeEnabled,
  actorUid,
  actorName,
  onOpenSettings,
  onRefetchPlans,
  onLogAudit,
  onToast,
}: Props) {
  const [planFilter, setPlanFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [editingPlan, setEditingPlan] = useState<Partial<SubscriptionPlan> | null>(null);
  const [originalPlan, setOriginalPlan] = useState<SubscriptionPlan | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('edit');
  const [priceAck, setPriceAck] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);

  const [archiveConfirmPlan, setArchiveConfirmPlan] = useState<SubscriptionPlan | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);

  const [changeLogs, setChangeLogs] = useState<PlanChangeLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logSearch, setLogSearch] = useState('');

  useEffect(() => {
    return onSnapshot(
      query(collection(db, 'planChangeLogs'), limit(120)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PlanChangeLog)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setChangeLogs(list);
        setLogsLoading(false);
      },
      () => {
        setChangeLogs([]);
        setLogsLoading(false);
      },
    );
  }, []);

  const planStats = useMemo(() => {
    const map: Record<string, { total: number; active: number; trial: number; mrr: number; monthRevenue: number }> = {};
    const now = new Date();
    const startOfMonthMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    for (const p of plans) {
      map[p.id] = { total: 0, active: 0, trial: 0, mrr: 0, monthRevenue: 0 };
    }

    for (const c of clubs) {
      if (c.archived || c.isOwnerClub) continue;
      const bucket = map[c.planId] || (map[c.planId] = { total: 0, active: 0, trial: 0, mrr: 0, monthRevenue: 0 });
      bucket.total += 1;
      const eff = getEffectiveClubStatus(c);
      if (eff === 'active' || eff === 'lifetime_free') bucket.active += 1;
      if (eff === 'trial') bucket.trial += 1;
      if (sellModeEnabled && eff === 'active' && !c.lifetimeFree) {
        const matchedPlan = plans.find((p) => p.id === c.planId);
        if (matchedPlan) bucket.mrr += Number(matchedPlan.monthlyPrice || 0);
      }
    }

    for (const pay of payments) {
      if (pay.status !== 'confirmed') continue;
      const ms = pay.confirmedAt?.toMillis?.() ?? pay.createdAt?.toMillis?.() ?? 0;
      if (ms >= startOfMonthMs) {
        const bucket = map[pay.planId] || (map[pay.planId] = { total: 0, active: 0, trial: 0, mrr: 0, monthRevenue: 0 });
        bucket.monthRevenue += Number(pay.amount || 0);
      }
    }

    return map;
  }, [plans, clubs, payments, sellModeEnabled]);

  const visiblePlans = useMemo(() => {
    return plans.filter((p) => {
      const isArch = Boolean(p.archived);
      if (planFilter === 'active') return !isArch;
      if (planFilter === 'archived') return isArch;
      return true;
    });
  }, [plans, planFilter]);

  const writeChangeLog = async (entry: Omit<PlanChangeLog, 'id' | 'changedByUid' | 'changedByName' | 'createdAt'>) => {
    const ref = doc(collection(db, 'planChangeLogs'));
    await setDoc(ref, {
      id: ref.id,
      ...entry,
      changedByUid: actorUid,
      changedByName: actorName.slice(0, 100),
      createdAt: serverTimestamp(),
    });
  };

  const openCreateModal = () => {
    setModalMode('create');
    setOriginalPlan(null);
    setPriceAck(false);
    setEditingPlan({
      name: '',
      description: '',
      monthlyPrice: 299,
      yearlyPrice: 2990,
      memberLimit: 100,
      adminLimit: 5,
      trialDays: 7,
      popular: false,
      sellEnabled: true,
      archived: false,
      isActive: true,
      sortOrder: plans.length + 1,
      features: { sms: false, onlinePayment: false, tournament: true, galleryStorage: true, customSlug: true },
    });
  };

  const openEditModal = (plan: SubscriptionPlan) => {
    setModalMode('edit');
    setOriginalPlan(plan);
    setPriceAck(false);
    setEditingPlan({
      ...plan,
      adminLimit: plan.adminLimit ?? defaultAdminLimit(plan.id),
      trialDays: plan.trialDays ?? 7,
      popular: plan.popular ?? plan.id === 'standard',
      sellEnabled: plan.sellEnabled ?? plan.isActive,
      archived: Boolean(plan.archived),
    });
  };

  const priceChangedWithSubscribers = useMemo(() => {
    if (modalMode !== 'edit' || !originalPlan || !editingPlan) return false;
    const subs = planStats[originalPlan.id]?.total ?? 0;
    if (subs === 0) return false;
    const nextM = Math.max(0, Number(editingPlan.monthlyPrice) || 0);
    const nextY = Math.max(0, Number(editingPlan.yearlyPrice) || 0);
    return nextM !== originalPlan.monthlyPrice || nextY !== originalPlan.yearlyPrice;
  }, [modalMode, originalPlan, editingPlan, planStats]);

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPlan?.name?.trim()) {
      onToast('error', 'প্ল্যানের নাম লিখুন।');
      return;
    }
    if (priceChangedWithSubscribers && !priceAck) {
      onToast('error', 'মূল্য পরিবর্তনের আগে বিদ্যমান গ্রাহকদের শর্ত নিশ্চিত করুন।');
      return;
    }

    const id =
      editingPlan.id?.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') ||
      editingPlan.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') ||
      `plan-${Date.now().toString(36)}`;

    const monthly = Math.max(0, Math.round(Number(editingPlan.monthlyPrice) || 0));
    const yearly = Math.max(0, Math.round(Number(editingPlan.yearlyPrice) || monthly * 10));
    const memberLimit = Math.max(5, Math.round(Number(editingPlan.memberLimit) || 50));
    const adminLimit = Math.max(1, Math.round(Number(editingPlan.adminLimit) || 2));
    const trialDays = Math.max(0, Math.min(365, Math.round(Number(editingPlan.trialDays) ?? 7)));
    const sellEnabled = editingPlan.sellEnabled ?? editingPlan.isActive ?? true;
    const popular = Boolean(editingPlan.popular);
    const cleanName = editingPlan.name.trim().slice(0, 100);
    const planLabel = getPlanNameBn(cleanName);

    setSavingPlan(true);
    try {
      await setDoc(
        doc(db, 'plans', id),
        {
          id,
          name: cleanName,
          description: (editingPlan.description || '').trim(),
          monthlyPrice: monthly,
          yearlyPrice: yearly,
          memberLimit,
          adminLimit,
          trialDays,
          popular,
          sellEnabled,
          archived: Boolean(editingPlan.archived),
          features: editingPlan.features || {
            sms: false,
            onlinePayment: false,
            tournament: true,
            galleryStorage: false,
            customSlug: true,
          },
          isActive: Boolean(editingPlan.isActive ?? sellEnabled),
          sortOrder: Number(editingPlan.sortOrder) || 10,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      if (modalMode === 'create') {
        await writeChangeLog({
          planId: id,
          planName: planLabel,
          changeType: 'create',
          fieldLabel: 'নতুন প্যাকেজ',
          oldValue: '—',
          newValue: `${formatMoneyBn(monthly)}/মাস · ${formatMoneyBn(yearly)}/বছর`,
        });
      } else if (originalPlan) {
        const diffs: Array<{ type: PlanChangeLog['changeType']; field: string; oldVal: string; newVal: string }> = [];
        if (originalPlan.monthlyPrice !== monthly) {
          diffs.push({
            type: 'price',
            field: 'মাসিক মূল্য',
            oldVal: formatMoneyBn(originalPlan.monthlyPrice),
            newVal: formatMoneyBn(monthly),
          });
        }
        if (originalPlan.yearlyPrice !== yearly) {
          diffs.push({
            type: 'price',
            field: 'বার্ষিক মূল্য',
            oldVal: formatMoneyBn(originalPlan.yearlyPrice),
            newVal: formatMoneyBn(yearly),
          });
        }
        if (originalPlan.memberLimit !== memberLimit) {
          diffs.push({
            type: 'edit',
            field: 'সদস্য সীমা',
            oldVal: toBanglaDigits(originalPlan.memberLimit),
            newVal: toBanglaDigits(memberLimit),
          });
        }
        const prevAdmin = originalPlan.adminLimit ?? defaultAdminLimit(originalPlan.id);
        if (prevAdmin !== adminLimit) {
          diffs.push({
            type: 'edit',
            field: 'অ্যাডমিন সীমা',
            oldVal: toBanglaDigits(prevAdmin),
            newVal: toBanglaDigits(adminLimit),
          });
        }
        const prevTrial = originalPlan.trialDays ?? 7;
        if (prevTrial !== trialDays) {
          diffs.push({
            type: 'edit',
            field: 'ট্রায়াল দিন',
            oldVal: `${toBanglaDigits(prevTrial)} দিন`,
            newVal: `${toBanglaDigits(trialDays)} দিন`,
          });
        }
        if (diffs.length === 0) {
          diffs.push({
            type: 'edit',
            field: 'বিবরণ ও সেটিংস',
            oldValue: getPlanNameBn(originalPlan.name),
            newValue: planLabel,
          } as never);
        }
        for (const d of diffs.slice(0, 4)) {
          await writeChangeLog({
            planId: id,
            planName: planLabel,
            changeType: d.type,
            fieldLabel: d.field,
            oldValue: 'oldVal' in d ? d.oldVal : getPlanNameBn(originalPlan.name),
            newValue: 'newVal' in d ? d.newVal : planLabel,
          });
        }
      }

      await onLogAudit(
        modalMode === 'create' ? 'নতুন প্ল্যান তৈরি' : 'প্ল্যান সম্পাদনা',
        'plan',
        id,
        planLabel,
        `মাসিক ${formatMoneyBn(monthly)} · বার্ষিক ${formatMoneyBn(yearly)} · সদস্য ${toBanglaDigits(memberLimit)}`,
      );
      setEditingPlan(null);
      setOriginalPlan(null);
      await onRefetchPlans();
      onToast('success', 'প্ল্যান সংরক্ষিত হয়েছে (নতুন ক্রয়ে প্রযোজ্য)।');
    } catch {
      onToast('error', 'প্ল্যান সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTogglePlanSell = async (plan: SubscriptionPlan) => {
    const nextSell = !(plan.sellEnabled ?? plan.isActive);
    const planLabel = getPlanNameBn(plan.name || plan.id);
    setToggleBusyId(plan.id);
    try {
      await updateDoc(doc(db, 'plans', plan.id), {
        sellEnabled: nextSell,
        isActive: nextSell,
        updatedAt: serverTimestamp(),
      });
      await writeChangeLog({
        planId: plan.id,
        planName: planLabel,
        changeType: 'edit',
        fieldLabel: 'প্ল্যান বিক্রি অবস্থা',
        oldValue: nextSell ? 'বন্ধ' : 'চালু',
        newValue: nextSell ? 'চালু' : 'বন্ধ',
      });
      await onLogAudit(
        `প্ল্যান বিক্রি ${nextSell ? 'চালু' : 'বন্ধ'}`,
        'plan',
        plan.id,
        planLabel,
        nextSell ? 'ক্রেতাদের জন্য সক্রিয়' : 'নতুন ক্রয় বন্ধ',
      );
      await onRefetchPlans();
      onToast('success', `${planLabel} বিক্রি ${nextSell ? 'চালু' : 'বন্ধ'} করা হয়েছে।`);
    } catch {
      onToast('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    } finally {
      setToggleBusyId(null);
    }
  };

  const handleTogglePopular = async (plan: SubscriptionPlan) => {
    const nextPop = !(plan.popular ?? plan.id === 'standard');
    const planLabel = getPlanNameBn(plan.name || plan.id);
    setToggleBusyId(plan.id);
    try {
      await updateDoc(doc(db, 'plans', plan.id), {
        popular: nextPop,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        nextPop ? 'জনপ্রিয় ব্যাজ চালু' : 'জনপ্রিয় ব্যাজ বন্ধ',
        'plan',
        plan.id,
        planLabel,
        nextPop ? 'প্যাকেজটি হাইলাইট করা হয়েছে' : 'হাইলাইট সরানো হয়েছে',
      );
      await onRefetchPlans();
    } catch {
      onToast('error', 'আপডেট করা যায়নি।');
    } finally {
      setToggleBusyId(null);
    }
  };

  const handleConfirmArchiveToggle = async () => {
    if (!archiveConfirmPlan) return;
    const isCurrentlyArchived = Boolean(archiveConfirmPlan.archived);
    const nextArchived = !isCurrentlyArchived;
    const planLabel = getPlanNameBn(archiveConfirmPlan.name || archiveConfirmPlan.id);
    setArchiveBusy(true);
    try {
      await updateDoc(doc(db, 'plans', archiveConfirmPlan.id), {
        archived: nextArchived,
        sellEnabled: nextArchived ? false : true,
        isActive: !nextArchived,
        archivedAt: nextArchived ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
      });
      await writeChangeLog({
        planId: archiveConfirmPlan.id,
        planName: planLabel,
        changeType: nextArchived ? 'archive' : 'restore',
        fieldLabel: 'আর্কাইভ অবস্থা',
        oldValue: isCurrentlyArchived ? 'আর্কাইভড' : 'সক্রিয়',
        newValue: nextArchived ? 'আর্কাইভড' : 'সক্রিয়',
      });
      await onLogAudit(
        nextArchived ? 'প্ল্যান আর্কাইভ' : 'প্ল্যান পুনরুদ্ধার',
        'plan',
        archiveConfirmPlan.id,
        planLabel,
        nextArchived ? 'নতুন ক্রেতাদের থেকে লুকানো হয়েছে; বিদ্যমান গ্রাহক মেয়াদ পর্যন্ত পাবে' : 'পুনরায় সক্রিয় করা হয়েছে',
      );
      await onRefetchPlans();
      onToast('success', nextArchived ? `${planLabel} আর্কাইভ করা হয়েছে।` : `${planLabel} পুনরুদ্ধার হয়েছে।`);
      setArchiveConfirmPlan(null);
    } catch {
      onToast('error', 'অপারেশন সম্পন্ন করা যায়নি।');
    } finally {
      setArchiveBusy(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return changeLogs;
    return changeLogs.filter(
      (l) =>
        (l.planName || '').toLowerCase().includes(q) ||
        (l.fieldLabel || '').toLowerCase().includes(q) ||
        (l.changedByName || '').toLowerCase().includes(q),
    );
  }, [changeLogs, logSearch]);

  const archivedCount = plans.filter((p) => p.archived).length;

  return (
    <div className="space-y-5">
      {/* Master Sell State Strip */}
      {!sellModeEnabled && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/90 px-4 py-3.5 text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100">
          <div className="flex items-start gap-2.5 text-xs">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <div>
              <p className="font-bold">বিক্রি বন্ধ — অ্যাপ এখন সবার জন্য ফ্রি ও উন্মুক্ত</p>
              <p className="mt-0.5 text-[11px] opacity-85">
                এখান থেকে প্ল্যান ও ফিচার প্রস্তুত রাখতে পারবেন; কোনো ক্লাব থেকে চার্জ কাটা হবে না এবং সীমা ব্লক হবে না।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/50 bg-white px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100/60 dark:border-amber-400/30 dark:bg-white/10 dark:text-amber-200 dark:hover:bg-white/15"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>সেটিংস থেকে বিক্রি চালু</span>
          </button>
        </div>
      )}

      {/* Toolbar: Filter Tabs + New Plan Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#10231C]/10 bg-white/90 p-1 dark:border-white/10 dark:bg-[#0B1722]">
          {(
            [
              ['active', `সক্রিয় (${toBanglaDigits(plans.length - archivedCount)})`],
              ['archived', `আর্কাইভড (${toBanglaDigits(archivedCount)})`],
              ['all', `সব (${toBanglaDigits(plans.length)})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPlanFilter(id)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                planFilter === id
                  ? 'bg-[#064E3B] text-white dark:bg-emerald-600'
                  : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-1.5 text-[11px] font-semibold text-[#065F46] dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            সদস্যরা কখনো ফি দেবেন না — শুধু ক্লাব মালিক
          </span>
          <button
            type="button"
            onClick={openCreateModal}
            className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-bold text-white shadow-sm hover:from-[#047857] hover:to-[#065F46]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>নতুন প্ল্যান</span>
          </button>
        </div>
      </div>

      {/* Plans Grid */}
      {!plansReady || clubsLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className={`${ADMIN_CARD_CLS} h-64 animate-pulse p-5`} />
          ))}
        </div>
      ) : visiblePlans.length === 0 ? (
        <AdminEmptyState
          icon={Archive}
          title={planFilter === 'archived' ? 'কোনো আর্কাইভড প্ল্যান নেই' : 'কোনো প্ল্যান পাওয়া যায়নি'}
          description="নতুন প্ল্যান তৈরি করতে উপরের বাটনে ক্লিক করুন।"
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visiblePlans.map((p) => {
            const stats = planStats[p.id] || { total: 0, active: 0, trial: 0, mrr: 0, monthRevenue: 0 };
            const isPopular = Boolean(p.popular ?? p.id === 'standard');
            const isSellOn = Boolean(p.sellEnabled ?? p.isActive) && !p.archived;
            const discountPct = computeYearlyDiscountPct(p.monthlyPrice, p.yearlyPrice);
            const adminLimit = Number(p.adminLimit ?? defaultAdminLimit(p.id));
            const trialDays = Number(p.trialDays ?? 7);
            const planLabel = getPlanNameBn(p.name || p.id);

            return (
              <AdminCard
                key={p.id}
                className={`flex flex-col justify-between p-5 ${
                  p.archived
                    ? 'border-dashed opacity-80'
                    : isPopular
                      ? 'ring-1 ring-[#059669]/35 dark:ring-emerald-400/30'
                      : ''
                }`}
              >
                <div className="space-y-3.5">
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-lg font-bold text-[#072B22] dark:text-white">
                          {planLabel}
                        </h3>
                        {isPopular && !p.archived && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                            জনপ্রিয়
                          </span>
                        )}
                        {p.archived && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                            আর্কাইভড
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#47635A] dark:text-slate-400">
                        {p.description || 'ক্লাব পরিচালনার প্যাকেজ'}
                      </p>
                    </div>

                    {!p.archived && (
                      <button
                        type="button"
                        disabled={toggleBusyId === p.id}
                        onClick={() => void handleTogglePopular(p)}
                        title={isPopular ? 'জনপ্রিয় ব্যাজ সরান' : 'জনপ্রিয় হিসেবে চিহ্নিত করুন'}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
                          isPopular
                            ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'border-[#10231C]/10 bg-white text-slate-400 hover:text-amber-500 dark:border-white/10 dark:bg-white/5'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${isPopular ? 'fill-current' : ''}`} />
                      </button>
                    )}
                  </div>

                  {/* Price Block */}
                  <div className="rounded-xl border border-[#10231C]/8 bg-[#F6FAF8] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-2xl font-extrabold tracking-tight text-[#064E3B] tabular-nums dark:text-emerald-300">
                        {formatMoneyBn(p.monthlyPrice)}
                        <span className="ml-1 text-xs font-medium text-[#47635A] dark:text-slate-400">/ মাস</span>
                      </p>
                      {discountPct > 0 && (
                        <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#065F46] tabular-nums dark:bg-emerald-500/20 dark:text-emerald-300">
                          বার্ষিক সঞ্চয় {toBanglaDigits(discountPct)}%
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#334B43] tabular-nums dark:text-slate-300">
                      বার্ষিক: {formatMoneyBn(p.yearlyPrice)} / বছর
                    </p>
                  </div>

                  {/* Limits & Trial */}
                  <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="rounded-xl border border-[#10231C]/8 bg-white px-2 py-2 dark:border-white/10 dark:bg-white/[0.02]">
                      <p className="text-[#47635A] dark:text-slate-400">সদস্য সীমা</p>
                      <p className="mt-0.5 font-bold text-[#072B22] tabular-nums dark:text-white">
                        {p.memberLimit >= 99999 ? 'সীমাহীন' : toBanglaDigits(p.memberLimit)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#10231C]/8 bg-white px-2 py-2 dark:border-white/10 dark:bg-white/[0.02]">
                      <p className="text-[#47635A] dark:text-slate-400">অ্যাডমিন</p>
                      <p className="mt-0.5 font-bold text-[#072B22] tabular-nums dark:text-white">
                        {toBanglaDigits(adminLimit)} জন
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#10231C]/8 bg-white px-2 py-2 dark:border-white/10 dark:bg-white/[0.02]">
                      <p className="text-[#47635A] dark:text-slate-400">ট্রায়াল</p>
                      <p className="mt-0.5 font-bold text-[#072B22] tabular-nums dark:text-white">
                        {toBanglaDigits(trialDays)} দিন
                      </p>
                    </div>
                  </div>

                  {/* Real Subscribers & Revenue */}
                  <div className="rounded-xl border border-[#065F46]/12 bg-emerald-50/55 px-3 py-2.5 text-xs tabular-nums dark:border-emerald-400/20 dark:bg-emerald-500/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#064E3B] dark:text-emerald-200">
                        গ্রাহক ক্লাব: {toBanglaDigits(stats.total)} টি
                      </span>
                      <span className="text-[11px] font-semibold text-[#47635A] dark:text-slate-300">
                        সক্রিয় {toBanglaDigits(stats.active)} · ট্রায়াল {toBanglaDigits(stats.trial)}
                      </span>
                    </div>
                    {sellModeEnabled && (stats.mrr > 0 || stats.monthRevenue > 0) && (
                      <p className="mt-1 text-[11px] font-semibold text-[#065F46] dark:text-emerald-300">
                        চলতি মাসে আয়: {formatMoneyBn(stats.monthRevenue)} · MRR: {formatMoneyBn(stats.mrr)}
                      </p>
                    )}
                  </div>

                  {/* Per-Plan Sell Switch */}
                  {!p.archived && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]">
                      <div className="min-w-0">
                        <p className="font-bold text-[#10231C] dark:text-white">
                          {isSellOn
                            ? sellModeEnabled
                              ? 'বিক্রি চালু'
                              : 'প্রস্তুত (মূল বিক্রি বন্ধ)'
                            : 'এই প্ল্যান বিক্রি বন্ধ'}
                        </p>
                      </div>
                      <AdminToggleSwitch
                        checked={isSellOn}
                        disabled={toggleBusyId === p.id}
                        onChange={() => void handleTogglePlanSell(p)}
                        ariaLabel={`${planLabel} বিক্রি সুইচ`}
                      />
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#10231C]/8 pt-3.5 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => openEditModal(p)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300 dark:hover:bg-white/[0.1]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>সম্পাদনা</span>
                  </button>

                  {p.archived ? (
                    <button
                      type="button"
                      onClick={() => setArchiveConfirmPlan(p)}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>পুনরুদ্ধার</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setArchiveConfirmPlan(p)}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>আর্কাইভ</span>
                    </button>
                  )}
                </div>
              </AdminCard>
            );
          })}
        </div>
      )}

      {/* Editable Feature Matrix */}
      {plansReady && (
        <PlanFeatureFlagsMatrix
          plans={plans}
          actorUid={actorUid}
          actorName={actorName}
          onLogAudit={onLogAudit}
          onRefetch={onRefetchPlans}
          onToast={onToast}
        />
      )}

      {/* Real Change Log Feed */}
      <section className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white/95 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] dark:border-white/10 dark:bg-[#0B1722]/92">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#10231C]/8 px-5 py-3.5 dark:border-white/10">
          <div className="flex items-center gap-2">
            <History className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
              প্ল্যান ও ফিচার পরিবর্তনের ইতিহাস ({toBanglaDigits(filteredLogs.length)})
            </h3>
          </div>
          <input
            type="text"
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
            placeholder="প্ল্যান বা ফিল্ড খুঁজুন"
            className="min-h-[36px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-xs text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none sm:w-52 dark:border-white/12 dark:bg-[#07121B] dark:text-white"
          />
        </div>

        {logsLoading ? (
          <div className="p-5 text-center text-xs text-[#47635A] dark:text-slate-400">ইতিহাস লোড হচ্ছে…</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#47635A] dark:text-slate-400">
            এখনো কোনো প্ল্যান বা ফিচার পরিবর্তনের লগ নেই।
          </div>
        ) : (
          <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
            {filteredLogs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-1.5 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#072B22] dark:text-white">{log.planName}</span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                      {CHANGE_TYPE_BN[log.changeType] || log.changeType}
                    </span>
                    <span className="font-semibold text-[#334B43] dark:text-slate-300">{log.fieldLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                    আগে: <span className="font-medium">{log.oldValue}</span> → নতুন:{' '}
                    <strong className="text-[#065F46] dark:text-emerald-300">{log.newValue}</strong>
                  </p>
                </div>
                <div className="shrink-0 text-[11px] text-[#47635A] tabular-nums sm:text-right dark:text-slate-400">
                  <p className="font-semibold text-[#10231C] dark:text-slate-200">{log.changedByName}</p>
                  <p>
                    {log.createdAt?.toDate ? formatDateTimeUnified(log.createdAt.toDate(), 'bn') : 'এইমাত্র'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit Plan Modal */}
      {editingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => !savingPlan && setEditingPlan(null)}
        >
          <form
            onSubmit={handleSavePlan}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-3xl border border-[#10231C]/12 bg-white p-5 shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#064E3B] dark:text-white">
                {modalMode === 'create' ? 'নতুন প্ল্যান তৈরি' : 'প্ল্যান সম্পাদনা'}
              </h2>
              <button
                type="button"
                disabled={savingPlan}
                onClick={() => setEditingPlan(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">প্ল্যানের নাম *</label>
                <input
                  type="text"
                  required
                  value={editingPlan.name || ''}
                  onChange={(e) => setEditingPlan((p) => ({ ...p, name: e.target.value }))}
                  placeholder="যেমন: প্রিমিয়াম"
                  className={ADMIN_INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">ফ্রি ট্রায়াল (দিন)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.trialDays ?? 7)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      trialDays: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 0),
                    }))
                  }
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">সংক্ষিপ্ত বিবরণ</label>
              <input
                type="text"
                value={editingPlan.description || ''}
                onChange={(e) => setEditingPlan((p) => ({ ...p, description: e.target.value }))}
                placeholder="কোন ধরনের ক্লাবের জন্য উপযোগী"
                className={ADMIN_INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">মাসিক মূল্য (৳)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.monthlyPrice ?? 0)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      monthlyPrice: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 0),
                    }))
                  }
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-1">
                  <label className="text-xs font-semibold text-[#47635A] dark:text-slate-300">বার্ষিক মূল্য (৳)</label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingPlan((p) => ({
                        ...p,
                        yearlyPrice: Math.max(0, Number(p?.monthlyPrice || 0) * 10),
                      }))
                    }
                    className="text-[10px] font-bold text-[#059669] hover:underline dark:text-emerald-300"
                  >
                    ২ মাস ফ্রি
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.yearlyPrice ?? 0)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      yearlyPrice: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 0),
                    }))
                  }
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            {computeYearlyDiscountPct(Number(editingPlan.monthlyPrice || 0), Number(editingPlan.yearlyPrice || 0)) > 0 && (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#065F46] tabular-nums dark:bg-emerald-500/15 dark:text-emerald-300">
                বার্ষিক প্যাকেজে ছাড়:{' '}
                {toBanglaDigits(
                  computeYearlyDiscountPct(Number(editingPlan.monthlyPrice || 0), Number(editingPlan.yearlyPrice || 0)),
                )}
                %
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">সর্বোচ্চ সদস্য সীমা</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.memberLimit ?? 50)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      memberLimit: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 0),
                    }))
                  }
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">সর্বোচ্চ অ্যাডমিন/কমিটি</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={toBanglaDigits(editingPlan.adminLimit ?? 2)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({
                      ...p,
                      adminLimit: Number(toEnglishDigits(e.target.value).replace(/\D/g, '') || 1),
                    }))
                  }
                  className={`${ADMIN_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-xs text-[#10231C] sm:grid-cols-2 dark:bg-white/[0.04] dark:text-slate-200">
              {PLAN_FEATURE_META.map(({ key, label }) => (
                <label key={key} className="flex cursor-pointer items-center gap-2">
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
                    className="h-4 w-4 accent-[#059669]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#10231C] dark:text-slate-200">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.sellEnabled ?? editingPlan.isActive ?? true)}
                  onChange={(e) =>
                    setEditingPlan((p) => ({ ...p, sellEnabled: e.target.checked, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#059669]"
                />
                <span>বিক্রির জন্য চালু রাখুন</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.popular)}
                  onChange={(e) => setEditingPlan((p) => ({ ...p, popular: e.target.checked }))}
                  className="h-4 w-4 accent-[#059669]"
                />
                <span>জনপ্রিয় হিসেবে চিহ্নিত করুন</span>
              </label>
            </div>

            {priceChangedWithSubscribers && originalPlan && (
              <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-100">
                <p className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                  <span>
                    এই প্ল্যানে বর্তমানে {toBanglaDigits(planStats[originalPlan.id]?.total ?? 0)}টি ক্লাব যুক্ত আছে
                  </span>
                </p>
                <p className="text-[11px] leading-relaxed">
                  মূল্য পরিবর্তন শুধু নতুন সাবস্ক্রিপশনে প্রযোজ্য হবে। বিদ্যমান গ্রাহক ক্লাবগুলো নবায়নের আগ পর্যন্ত আগের মূল্যই পাবে।
                </p>
                <label className="flex cursor-pointer items-center gap-2 font-bold">
                  <input
                    type="checkbox"
                    checked={priceAck}
                    onChange={(e) => setPriceAck(e.target.checked)}
                    className="h-4 w-4 accent-amber-600"
                  />
                  <span>আমি নিশ্চিত করছি — পুরোনো গ্রাহকদের শর্ত অপরিবর্তিত থাকবে</span>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingPlan}
                onClick={() => setEditingPlan(null)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#47635A] dark:border-white/15 dark:text-slate-200"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingPlan || (priceChangedWithSubscribers && !priceAck)}
                className="min-h-[40px] rounded-xl bg-[#059669] px-5 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                {savingPlan ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Archive / Restore Confirmation Modal (typed plan name confirmation) */}
      <AdminConfirmModal
        open={Boolean(archiveConfirmPlan)}
        title={
          archiveConfirmPlan?.archived
            ? 'প্ল্যান পুনরুদ্ধার করবেন?'
            : 'প্ল্যান আর্কাইভ করবেন?'
        }
        message={
          archiveConfirmPlan?.archived
            ? `"${getPlanNameBn(archiveConfirmPlan.name)}" প্ল্যানটি পুনরায় নতুন ক্লাবগুলোর জন্য দৃশ্যমান হবে।`
            : `"${getPlanNameBn(archiveConfirmPlan?.name)}" প্ল্যানটি নতুন ক্রেতাদের থেকে লুকানো হবে। বর্তমান ${toBanglaDigits(
                planStats[archiveConfirmPlan?.id || '']?.total ?? 0,
              )}টি গ্রাহক ক্লাব মেয়াদ শেষ না হওয়া পর্যন্ত প্ল্যানটি ব্যবহার করতে পারবে (স্থায়ীভাবে মুছে ফেলা হবে না)।`
        }
        confirmText={archiveConfirmPlan?.archived ? 'পুনরুদ্ধার করুন' : 'আর্কাইভ করুন'}
        tone={archiveConfirmPlan?.archived ? 'emerald' : 'danger'}
        requireTypedText={archiveConfirmPlan ? getPlanNameBn(archiveConfirmPlan.name) : undefined}
        typedLabel={
          archiveConfirmPlan
            ? `নিশ্চিত করতে "${getPlanNameBn(archiveConfirmPlan.name)}" লিখুন`
            : undefined
        }
        busy={archiveBusy}
        onConfirm={() => void handleConfirmArchiveToggle()}
        onCancel={() => setArchiveConfirmPlan(null)}
      />
    </div>
  );
}
