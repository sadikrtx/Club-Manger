import { useEffect, useMemo, useState } from 'react';
import { Briefcase, Plus, Trash2, Wallet } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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
import { ClubRole } from '../types/club';
import { MoneyEntryStatus, MoneyEntryType } from '../types/finance';
import {
  SPONSOR_STATUS_LABEL,
  SPONSOR_TIER_LABEL,
  type SponsorRecord,
  type SponsorStatus,
  type SponsorTier,
} from '../types/features2';

interface Props {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function SponsorCrmPage({ onToast }: Props) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const isPresident = effectiveRole === ClubRole.PRESIDENT;
  const { funds, canManageFinance } = useFinance();

  const [items, setItems] = useState<SponsorRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | SponsorStatus>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SponsorRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [tier, setTier] = useState<SponsorTier>('partner');
  const [committedAmount, setCommittedAmount] = useState('');
  const [status, setStatus] = useState<SponsorStatus>('lead');
  const [note, setNote] = useState('');

  const [payTarget, setPayTarget] = useState<SponsorRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payFundId, setPayFundId] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  useEffect(() => {
    if (isDemo && demoRichData) {
      const list = [...demoRichData.sponsors];
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setItems(list);
      return;
    }
    if (!activeClubId || !firebaseUser) return;
    return onSnapshot(
      query(collection(db, 'sponsorRecords'), where('clubId', '==', activeClubId), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SponsorRecord);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setItems(list);
      },
      () => setItems([]),
    );
  }, [activeClubId, firebaseUser, isDemo, demoRichData]);

  const totals = useMemo(() => {
    let committed = 0;
    let paid = 0;
    for (const s of items) {
      committed += s.committedAmount || 0;
      paid += s.paidAmount || 0;
    }
    return { committed, paid, pending: Math.max(0, committed - paid) };
  }, [items]);

  const filtered = useMemo(
    () => (statusFilter === 'all' ? items : items.filter((s) => s.status === statusFilter)),
    [items, statusFilter],
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setContactName('');
    setPhone('');
    setEmail('');
    setTier('partner');
    setCommittedAmount('');
    setStatus('lead');
    setNote('');
    setSheetOpen(true);
  };

  const openEdit = (s: SponsorRecord) => {
    setEditing(s);
    setName(s.name);
    setContactName(s.contactName);
    setPhone(s.phone);
    setEmail(s.email);
    setTier(s.tier);
    setCommittedAmount(String(s.committedAmount || ''));
    setStatus(s.status);
    setNote(s.note);
    setSheetOpen(true);
  };

  const handleSave = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!activeClubId || !firebaseUser || !name.trim()) {
      onToast('error', 'স্পন্সরের নাম লিখুন।');
      return;
    }
    setSaving(true);
    try {
      const committed = Math.max(0, Number(committedAmount) || 0);
      if (editing) {
        await updateDoc(doc(db, 'sponsorRecords', editing.id), {
          name: name.trim().slice(0, 140),
          contactName: contactName.trim().slice(0, 100),
          phone: phone.trim().slice(0, 30),
          email: email.trim().slice(0, 128),
          tier,
          committedAmount: committed,
          status,
          note: note.trim().slice(0, 600),
          updatedAt: serverTimestamp(),
        });
      } else {
        const ref = doc(collection(db, 'sponsorRecords'));
        await setDoc(ref, {
          id: ref.id,
          clubId: activeClubId,
          name: name.trim().slice(0, 140),
          contactName: contactName.trim().slice(0, 100),
          phone: phone.trim().slice(0, 30),
          email: email.trim().slice(0, 128),
          tier,
          committedAmount: committed,
          paidAmount: 0,
          status,
          linkedFundEntryId: '',
          note: note.trim().slice(0, 600),
          createdBy: firebaseUser.uid,
          createdByName: (profile?.name || 'কমিটি').slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setSheetOpen(false);
      onToast('success', editing ? 'স্পন্সর আপডেট হয়েছে।' : 'নতুন স্পন্সর যোগ হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!payTarget || !firebaseUser || !canManageFinance) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onToast('error', 'সঠিক পরিমাণ লিখুন।');
      return;
    }
    const targetFund = payFundId || funds[0]?.id || 'main';
    setPayBusy(true);
    try {
      const entryRef = doc(collection(db, 'moneyEntries'));
      const batch = writeBatch(db);
      batch.set(entryRef, {
        id: entryRef.id,
        type: MoneyEntryType.INCOME,
        status: MoneyEntryStatus.ACTIVE,
        amount: amt,
        date: getLocalTodayIso(),
        fundId: targetFund,
        toFundId: '',
        category: 'স্পন্সরশিপ',
        personName: payTarget.name.slice(0, 120),
        memberId: '',
        chandaMonth: '',
        paymentMethod: 'Bank',
        note: `স্পন্সর পেমেন্ট (${SPONSOR_TIER_LABEL[payTarget.tier]})`,
        hasReceipt: false,
        voidReason: '',
        voidedBy: '',
        donorAnonymous: false,
        createdBy: firebaseUser.uid,
        createdByName: (profile?.name || 'কমিটি').slice(0, 100),
        updatedBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const nextPaid = (payTarget.paidAmount || 0) + amt;
      batch.update(doc(db, 'sponsorRecords', payTarget.id), {
        paidAmount: nextPaid,
        linkedFundEntryId: entryRef.id,
        status: nextPaid >= payTarget.committedAmount ? 'paid' : 'confirmed',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setPayTarget(null);
      onToast('success', 'স্পন্সর পেমেন্ট তহবিলে আয় হিসেবে যুক্ত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setPayBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      <section className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
        <div className="grid grid-cols-3 divide-x divide-[#10231C]/8">
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট প্রতিশ্রুতি</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">{formatMoneyBn(totals.committed)}</p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">প্রাপ্ত অর্থ</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">{formatMoneyBn(totals.paid)}</p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] font-semibold text-[#47635A]">বাকি</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">{formatMoneyBn(totals.pending)}</p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 overflow-x-auto no-scrollbar">
          {(['all', 'lead', 'negotiating', 'confirmed', 'paid', 'closed'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-bold transition-colors ${
                statusFilter === k
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {k === 'all' ? `সব (${toBanglaDigits(items.length)})` : SPONSOR_STATUS_LABEL[k]}
            </button>
          ))}
        </div>

        {canManageFinance && (
          <button
            type="button"
            onClick={openNew}
            className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন স্পন্সর</span>
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="কোনো স্পন্সর নেই"
          ctaLabel={canManageFinance ? 'নতুন স্পন্সর' : undefined}
          onCtaClick={canManageFinance ? openNew : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((s) => (
            <article key={s.id} className="list-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-[#10231C]">{s.name}</p>
                  <p className="text-xs text-[#47635A]">
                    {SPONSOR_TIER_LABEL[s.tier]} {s.contactName ? `· ${s.contactName}` : ''} {s.phone ? `· ${s.phone}` : ''}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#065F46]">
                  {SPONSOR_STATUS_LABEL[s.status]}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#47635A]">
                  প্রতিশ্রুতি: <strong className="text-[#10231C]">{formatMoneyBn(s.committedAmount)}</strong> · জমা: <strong className="text-[#065F46]">{formatMoneyBn(s.paidAmount)}</strong>
                </span>
              </div>
              {s.note && <p className="text-xs text-[#47635A]">{s.note}</p>}
              {canManageFinance && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPayTarget(s);
                      setPayAmount(String(Math.max(0, s.committedAmount - s.paidAmount) || s.committedAmount || ''));
                      setPayFundId(funds[0]?.id || 'main');
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>তহবিলে জমা নিন</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(s)}
                    className="min-h-[38px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C]"
                  >
                    সম্পাদনা
                  </button>
                  {isPresident && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isDemo) {
                          triggerReadOnly();
                          return;
                        }
                        void deleteDoc(doc(db, 'sponsorRecords', s.id)).then(() =>
                          onToast('success', 'স্পন্সর মুছে ফেলা হয়েছে।'),
                        );
                      }}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-rose-700"
                      aria-label="মুছুন"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => !saving && setSheetOpen(false)}
        title={editing ? 'স্পন্সর সম্পাদনা' : 'নতুন স্পন্সর যোগ করুন'}
        footer={
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[46px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        }
      >
        <div className="space-y-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="প্রতিষ্ঠানের নাম *" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="যোগাযোগের ব্যক্তি" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="মোবাইল" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select value={tier} onChange={(e) => setTier(e.target.value as SponsorTier)} className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm">
              {(Object.keys(SPONSOR_TIER_LABEL) as SponsorTier[]).map((k) => (
                <option key={k} value={k}>{SPONSOR_TIER_LABEL[k]}</option>
              ))}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value as SponsorStatus)} className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm">
              {(Object.keys(SPONSOR_STATUS_LABEL) as SponsorStatus[]).map((k) => (
                <option key={k} value={k}>{SPONSOR_STATUS_LABEL[k]}</option>
              ))}
            </select>
          </div>
          <input type="number" value={committedAmount} onChange={(e) => setCommittedAmount(e.target.value)} placeholder="প্রতিশ্রুত পরিমাণ (৳)" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="নোট / শর্তাবলি" className="w-full rounded-xl border border-[#10231C]/12 bg-white px-3 py-2 text-sm" />
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(payTarget)}
        onClose={() => !payBusy && setPayTarget(null)}
        title="স্পন্সর পেমেন্ট তহবিলে যোগ"
        subtitle={payTarget?.name || ''}
        footer={
          <button
            type="button"
            disabled={payBusy}
            onClick={() => void handleRecordPayment()}
            className="min-h-[46px] w-full rounded-xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {payBusy ? 'সংরক্ষণ হচ্ছে…' : 'তহবিলে আয় হিসেবে সংরক্ষণ'}
          </button>
        }
      >
        <div className="space-y-3">
          <input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="টাকার পরিমাণ (৳)" className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          <select value={payFundId} onChange={(e) => setPayFundId(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm">
            {funds.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>
      </BottomSheet>
    </div>
  );
}
