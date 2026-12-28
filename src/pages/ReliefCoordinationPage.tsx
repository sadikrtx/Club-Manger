import { useEffect, useState } from 'react';
import { CheckCircle2, HeartHandshake, Plus, Users } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { usePlatform } from '../context/PlatformContext';
import { useFinance } from '../context/FinanceContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { db } from '../lib/firebase';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMoneyBn, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { COMMITTEE_ROLES } from '../types/club';
import type { ReliefBeneficiary, ReliefDistribution } from '../types/features2';

interface Props {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function ReliefCoordinationPage({ onToast }: Props) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const isCommittee = COMMITTEE_ROLES.includes(effectiveRole);
  const { funds } = useFinance();

  const [drives, setDrives] = useState<ReliefDistribution[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [driveTitle, setDriveTitle] = useState('');
  const [area, setArea] = useState('');
  const [itemSummary, setItemSummary] = useState('');
  const [familyCount, setFamilyCount] = useState('50');
  const [totalBudget, setTotalBudget] = useState('');
  const [fundId, setFundId] = useState('');

  const [addTarget, setAddTarget] = useState<ReliefDistribution | null>(null);
  const [benName, setBenName] = useState('');
  const [benPhone, setBenPhone] = useState('');
  const [benSize, setBenSize] = useState('4');

  useEffect(() => {
    if (isDemo && demoRichData) {
      const list = [...demoRichData.reliefDrives];
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setDrives(list);
      return;
    }
    if (!activeClubId || !firebaseUser) return;
    return onSnapshot(
      query(collection(db, 'reliefDistributions'), where('clubId', '==', activeClubId), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ReliefDistribution);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setDrives(list);
      },
      () => setDrives([]),
    );
  }, [activeClubId, firebaseUser, isDemo, demoRichData]);

  const handleCreate = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!activeClubId || !firebaseUser || !driveTitle.trim() || !area.trim()) {
      onToast('error', 'কার্যক্রমের নাম ও এলাকা লিখুন।');
      return;
    }
    setSaving(true);
    try {
      const ref = doc(collection(db, 'reliefDistributions'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClubId,
        driveTitle: driveTitle.trim().slice(0, 160),
        area: area.trim().slice(0, 160),
        itemSummary: (itemSummary.trim() || 'ত্রাণ সামগ্রী').slice(0, 200),
        familyCount: Math.max(0, Number(familyCount) || 0),
        totalBudget: Math.max(0, Number(totalBudget) || 0),
        fundId: fundId || funds[0]?.id || '',
        beneficiaries: [],
        status: 'planning',
        distributedDate: getLocalTodayIso(),
        note: '',
        createdBy: firebaseUser.uid,
        createdByName: (profile?.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSheetOpen(false);
      setDriveTitle('');
      setArea('');
      setItemSummary('');
      setTotalBudget('');
      onToast('success', 'ত্রাণ কার্যক্রম তৈরি হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddBeneficiary = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!addTarget || !benName.trim()) return;
    const next: ReliefBeneficiary[] = [
      ...addTarget.beneficiaries,
      { name: benName.trim(), phone: benPhone.trim(), familySize: Math.max(1, Number(benSize) || 1), received: false },
    ];
    try {
      await updateDoc(doc(db, 'reliefDistributions', addTarget.id), {
        beneficiaries: next,
        updatedAt: serverTimestamp(),
      });
      setAddTarget(null);
      setBenName('');
      setBenPhone('');
      onToast('success', 'উপকারভোগী পরিবার তালিকায় যুক্ত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  const toggleReceived = async (drive: ReliefDistribution, idx: number) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!isCommittee) return;
    const next = drive.beneficiaries.map((b, i) => (i === idx ? { ...b, received: !b.received } : b));
    const allDone = next.length > 0 && next.every((b) => b.received);
    try {
      await updateDoc(doc(db, 'reliefDistributions', drive.id), {
        beneficiaries: next,
        status: allDone ? 'completed' : 'distributing',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#47635A]">
          <HeartHandshake className="h-4 w-4 text-[#059669]" />
          <span>মোট কার্যক্রম: {toBanglaDigits(drives.length)}</span>
        </div>
        {isCommittee && (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন ত্রাণ তালিকা</span>
          </button>
        )}
      </div>

      {drives.length === 0 ? (
        <EmptyState
          icon={HeartHandshake}
          title="কোনো ত্রাণ তালিকা নেই"
          ctaLabel={isCommittee ? 'নতুন ত্রাণ তালিকা' : undefined}
          onCtaClick={isCommittee ? () => setSheetOpen(true) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {drives.map((d) => {
            const receivedCount = d.beneficiaries.filter((b) => b.received).length;
            return (
              <article key={d.id} className="list-card rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-[#10231C]">{d.driveTitle}</p>
                    <p className="text-xs text-[#47635A]">
                      এলাকা: {d.area} · সামগ্রী: {d.itemSummary}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#065F46]">
                      {d.status === 'completed' ? 'সম্পন্ন' : d.status === 'distributing' ? 'বিতরণ চলছে' : 'পরিকল্পনা'}
                    </span>
                    {d.totalBudget > 0 && (
                      <p className="mt-1 text-xs font-bold text-[#10231C]">{formatMoneyBn(d.totalBudget)}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#47635A]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    লক্ষ্য: {toBanglaDigits(d.familyCount)} পরিবার · বিতরণ: {toBanglaDigits(receivedCount)}/{toBanglaDigits(d.beneficiaries.length)}
                  </span>
                  {isCommittee && (
                    <button
                      type="button"
                      onClick={() => setAddTarget(d)}
                      className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-bold text-[#065F46]"
                    >
                      + পরিবার যোগ
                    </button>
                  )}
                </div>

                {d.beneficiaries.length > 0 && (
                  <div className="divide-y divide-[#10231C]/6 rounded-xl border border-[#10231C]/8 bg-white">
                    {d.beneficiaries.map((b, idx) => (
                      <div key={`${b.name}-${idx}`} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <div>
                          <p className="font-semibold text-[#10231C]">{b.name} ({toBanglaDigits(b.familySize)} জন)</p>
                          {b.phone && <p className="text-[#5B7068]">{b.phone}</p>}
                        </div>
                        <button
                          type="button"
                          disabled={!isCommittee}
                          onClick={() => void toggleReceived(d, idx)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ${
                            b.received ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{b.received ? 'পেয়েছেন' : 'বাকি'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => !saving && setSheetOpen(false)}
        title="নতুন ত্রাণ কার্যক্রম"
        footer={
          <button type="button" disabled={saving} onClick={() => void handleCreate()} className="min-h-[46px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white">
            তৈরি করুন
          </button>
        }
      >
        <div className="space-y-3">
          <input value={driveTitle} onChange={(e) => setDriveTitle(e.target.value)} placeholder="কার্যক্রমের নাম * (যেমন: শীতবস্ত্র ২০২৬)" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="এলাকা / ইউনিয়ন *" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <input value={itemSummary} onChange={(e) => setItemSummary(e.target.value)} placeholder="বিতরণ সামগ্রী (যেমন: কম্বল, চাল-ডাল)" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" value={familyCount} onChange={(e) => setFamilyCount(e.target.value)} placeholder="লক্ষ্য পরিবার" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
            <input type="number" value={totalBudget} onChange={(e) => setTotalBudget(e.target.value)} placeholder="বাজেট (৳)" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          </div>
          <select value={fundId} onChange={(e) => setFundId(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm">
            {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(addTarget)}
        onClose={() => setAddTarget(null)}
        title="উপকারভোগী পরিবার যোগ করুন"
        footer={
          <button type="button" onClick={() => void handleAddBeneficiary()} className="min-h-[46px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white">
            যোগ করুন
          </button>
        }
      >
        <div className="space-y-3">
          <input value={benName} onChange={(e) => setBenName(e.target.value)} placeholder="পরিবার প্রধানের নাম *" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input value={benPhone} onChange={(e) => setBenPhone(e.target.value)} placeholder="মোবাইল" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
            <input type="number" value={benSize} onChange={(e) => setBenSize(e.target.value)} placeholder="সদস্য সংখ্যা" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
