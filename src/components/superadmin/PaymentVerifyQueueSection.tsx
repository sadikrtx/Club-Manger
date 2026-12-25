import { useState } from 'react';
import { CheckCircle2, CreditCard, X, XCircle } from 'lucide-react';
import { doc, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatMoneyBn, toBanglaDigits } from '../../lib/format';
import type { ClubRecord, SubscriptionPayment } from '../../types/platform';

interface Props {
  payments: SubscriptionPayment[];
  clubs: ClubRecord[];
  adminUid: string;
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

type PaymentWithProof = SubscriptionPayment & {
  screenshotDataUrl?: string;
  trxId?: string;
  senderPhone?: string;
};

export function PaymentVerifyQueueSection({ payments, clubs, adminUid, onLogAudit, onRefresh, onToast }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const pending = (payments as PaymentWithProof[]).filter((p) => p.status === 'pending');

  const approve = async (p: PaymentWithProof) => {
    setBusyId(p.id);
    try {
      const club = clubs.find((c) => c.id === p.clubId);
      const days = p.billingCycle === 'yearly' ? 365 : 30;
      const baseMs = Math.max(Date.now(), club?.subscriptionEndsAt?.toMillis?.() ?? 0);
      const nextEnd = Timestamp.fromDate(new Date(baseMs + days * 86400000));

      await updateDoc(doc(db, 'subscriptionPayments', p.id), {
        status: 'confirmed',
        activatedBy: adminUid,
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (club) {
        await updateDoc(doc(db, 'clubs', club.id), {
          subscriptionStatus: 'active',
          planId: p.planId,
          planName: p.planName,
          subscriptionEndsAt: nextEnd,
          suspended: false,
          updatedAt: serverTimestamp(),
        });
      }
      await onLogAudit(
        'ম্যানুয়াল পেমেন্ট অনুমোদন',
        p.id,
        p.clubNameBn,
        `${formatMoneyBn(p.amount)} (${p.providerRef || p.trxId || 'manual'})`,
      );
      onToast('success', `${p.clubNameBn}-এর পেমেন্ট অনুমোদিত হয়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'অনুমোদন ব্যর্থ হয়েছে।');
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (p: PaymentWithProof) => {
    setBusyId(p.id);
    try {
      await updateDoc(doc(db, 'subscriptionPayments', p.id), {
        status: 'failed',
        refundNote: 'সুপার অ্যাডমিন কর্তৃক বাতিলকৃত',
        updatedAt: serverTimestamp(),
      });
      await onLogAudit('ম্যানুয়াল পেমেন্ট বাতিল', p.id, p.clubNameBn, formatMoneyBn(p.amount));
      onToast('success', 'পেমেন্ট আবেদন বাতিল হয়েছে।');
      onRefresh();
    } catch {
      onToast('error', 'বাতিল করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="list-card rounded-[22px] p-5 space-y-3">
      <div className="flex items-center gap-2">
        <CreditCard className="h-5 w-5 text-[#059669]" />
        <h3 className="text-base font-bold text-[#10231C]">
          bKash/Nagad পেমেন্ট যাচাই কিউ ({toBanglaDigits(pending.length)})
        </h3>
      </div>

      {pending.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
          যাচাইয়ের অপেক্ষায় কোনো ম্যানুয়াল পেমেন্ট নেই।
        </p>
      ) : (
        <div className="space-y-2.5">
          {pending.map((p) => (
            <div key={p.id} className="flex flex-col gap-3 rounded-2xl border border-[#10231C]/10 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#10231C]">
                  {p.clubNameBn} · {formatMoneyBn(p.amount)}
                </p>
                <p className="text-xs text-[#47635A]">
                  প্ল্যান: {p.planName} · TrxID: <strong className="text-[#10231C]">{p.providerRef || p.trxId || 'উল্লেখ নেই'}</strong>
                  {p.senderPhone ? ` · ${p.senderPhone}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {p.screenshotDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewImg(p.screenshotDataUrl!)}
                    className="min-h-[36px] rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C]"
                  >
                    স্ক্রিনশট
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => void approve(p)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>অনুমোদন</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => void reject(p)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>বাতিল</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {previewImg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPreviewImg(null)}>
          <div className="relative rounded-2xl bg-white p-2" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setPreviewImg(null)} className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white">
              <X className="h-4 w-4" />
            </button>
            <img src={previewImg} alt="পেমেন্ট স্ক্রিনশট" className="max-h-[75vh] w-auto rounded-xl object-contain" />
          </div>
        </div>
      )}
    </section>
  );
}
