import { useState } from 'react';
import { CheckCircle2, CreditCard, Settings, ShieldCheck, X, XCircle } from 'lucide-react';
import { doc, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatMoneyBn, formatPhoneBn, getPlanNameBn, toBanglaDigits } from '../../lib/format';
import type { ClubRecord, PlatformPaymentMethod, SubscriptionPayment } from '../../types/platform';

interface Props {
  payments: SubscriptionPayment[];
  clubs: ClubRecord[];
  paymentMethods?: PlatformPaymentMethod[];
  onOpenSettings?: () => void;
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

export function PaymentVerifyQueueSection({
  payments,
  clubs,
  paymentMethods,
  onOpenSettings,
  adminUid,
  onLogAudit,
  onRefresh,
  onToast,
}: Props) {
  const configuredMethods = (paymentMethods || []).filter(
    (m) => m.enabled && m.number.trim().length > 0,
  );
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
        `${formatMoneyBn(p.amount)} (${p.providerRef || p.trxId || 'ম্যানুয়াল'})`,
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
    <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-3 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-[#059669] dark:text-emerald-400" />
          <h3 className="text-base font-bold text-[#10231C] dark:text-white">
            বিকাশ ও নগদ পেমেন্ট যাচাই কিউ ({toBanglaDigits(pending.length)})
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          অডিট সুরক্ষিত
        </span>
      </div>

      {/* Read-only configured receiving numbers (edit in Settings only) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#334B43] dark:text-slate-300">
          {configuredMethods.length > 0 ? (
            configuredMethods.map((m) => (
              <span key={m.id} className="tabular-nums">
                <strong className="text-[#064E3B] dark:text-emerald-300">{m.label}:</strong>{' '}
                <span className="font-mono">{m.number}</span>
              </span>
            ))
          ) : (
            <span className="text-[#47635A] dark:text-slate-400">কোনো পেমেন্ট মাধ্যম চালু নেই</span>
          )}
        </div>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex shrink-0 items-center gap-1 font-bold text-[#059669] hover:underline dark:text-emerald-300"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>সেটিংসে সম্পাদনা করুন</span>
          </button>
        )}
      </div>

      {pending.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#065F46]/20 bg-[#F8FAF9] px-4 py-6 text-center text-sm font-semibold text-[#47635A] dark:border-emerald-500/25 dark:bg-white/[0.03] dark:text-slate-300">
          যাচাইয়ের অপেক্ষায় কোনো পেমেন্ট নেই
        </div>
      ) : (
        <div className="space-y-2.5">
          {pending.map((p) => (
            <div
              key={p.id}
              className="flex flex-col gap-3 rounded-2xl border border-[#10231C]/10 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.03]"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#10231C] tabular-nums dark:text-white">
                  {p.clubNameBn} · {formatMoneyBn(p.amount)}
                </p>
                <p className="text-xs text-[#47635A] dark:text-slate-400">
                  প্ল্যান: {getPlanNameBn(p.planName || p.planId)} · লেনদেন আইডি:{' '}
                  <strong className="text-[#10231C] dark:text-slate-200">{p.providerRef || p.trxId || 'উল্লেখ নেই'}</strong>
                  {p.senderPhone ? ` · প্রেরক: ${formatPhoneBn(p.senderPhone)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {p.screenshotDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewImg(p.screenshotDataUrl!)}
                    className="min-h-[36px] rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] hover:bg-[#F4F7F6] dark:border-white/12 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    স্ক্রিনশট
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => void approve(p)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>অনুমোদন</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => void reject(p)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewImg(null)}
        >
          <div className="relative rounded-2xl border border-white/10 bg-white p-2 dark:bg-[#0B1722]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              aria-label="বন্ধ করুন"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewImg}
              alt="পেমেন্ট স্ক্রিনশট"
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
