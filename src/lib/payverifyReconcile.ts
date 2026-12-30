import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { pushClubNotification } from './clubScope';
import { formatMoneyBn, getPlanNameBn } from './format';
import type { ClubRecord, SubscriptionPayment, SubscriptionPlan } from '../types/platform';

interface RawWebhookDoc {
  id: string;
  eventId?: string;
  eventType?: string;
  type?: string;
  isTest?: boolean;
  test?: boolean;
  verified?: boolean;
  signatureValid?: boolean;
  processed?: boolean;
  status?: string;
  trxId?: string;
  trx_id?: string;
  transactionId?: string;
  providerRef?: string;
  amount?: number | string;
  storeId?: string;
  store_id?: string;
}

function normalizeTrx(val?: string | null): string {
  return String(val || '').trim().toUpperCase();
}

function makeInvoiceNumber(paymentId: string): string {
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `INV-${ym}-${(paymentId || '000000').slice(0, 6).toUpperCase()}`;
}

export interface ReconcileResult {
  activatedCount: number;
  unmatchedCount: number;
}

/**
 * Reconciles verified, unprocessed `payverifyWebhooks` documents against `pending`
 * `subscriptionPayments` records using strict TrxID + exact amount matching inside
 * a Firestore transaction so duplicate webhooks never double-activate a club.
 */
export async function reconcilePayVerifyWebhooks(params: {
  payments: SubscriptionPayment[];
  clubs: ClubRecord[];
  plans: SubscriptionPlan[];
  adminUid: string;
  adminName?: string;
  onLogAudit: (
    action: string,
    targetType: 'payment' | 'club',
    targetId: string,
    targetName: string,
    reason: string,
  ) => Promise<void>;
}): Promise<ReconcileResult> {
  const { payments, clubs, plans, adminUid, adminName, onLogAudit } = params;
  const pendingPayments = payments.filter((p) => p.status === 'pending');
  if (pendingPayments.length === 0) {
    return { activatedCount: 0, unmatchedCount: 0 };
  }

  let snap;
  try {
    snap = await getDocs(query(collection(db, 'payverifyWebhooks'), limit(50)));
  } catch {
    return { activatedCount: 0, unmatchedCount: 0 };
  }

  let activatedCount = 0;
  let unmatchedCount = 0;
  const usedPaymentIds = new Set<string>();

  for (const docSnap of snap.docs) {
    const wh = { id: docSnap.id, ...(docSnap.data() as Omit<RawWebhookDoc, 'id'>) };

    // Skip already processed or test pings
    if (wh.processed === true || wh.status === 'processed') continue;
    if (wh.isTest === true || wh.test === true || wh.eventType === 'test' || wh.type === 'test') {
      continue;
    }

    // Require explicit verification success
    if (wh.verified === false || wh.signatureValid === false) continue;

    const whTrx = normalizeTrx(wh.trxId || wh.trx_id || wh.transactionId || wh.providerRef);
    const whAmount = Number(wh.amount);
    if (!whTrx || !Number.isFinite(whAmount) || whAmount < 0) {
      continue;
    }

    const whStore = String(wh.storeId || wh.store_id || '').trim();

    const matched = pendingPayments.find((p) => {
      if (usedPaymentIds.has(p.id)) return false;
      const pTrx = normalizeTrx(p.trxId || p.providerRef || p.providerSessionId);
      if (!pTrx || pTrx !== whTrx) return false;
      if (Math.abs(Number(p.amount) - whAmount) >= 0.01) return false;
      // Optional store match if present on both records
      const pStore = String((p as unknown as { storeId?: string }).storeId || '').trim();
      if (whStore && pStore && whStore !== pStore) return false;
      return true;
    });

    if (!matched) {
      unmatchedCount += 1;
      continue;
    }

    const whRef = doc(db, 'payverifyWebhooks', wh.id);
    const payRef = doc(db, 'subscriptionPayments', matched.id);
    const clubRef = matched.clubId ? doc(db, 'clubs', matched.clubId) : null;
    const club = clubs.find((c) => c.id === matched.clubId);
    const matchedPlan = plans.find((pl) => pl.id === matched.planId);
    const days = matched.billingCycle === 'yearly' ? 365 : 30;
    const invoiceNumber = matched.invoiceNumber || makeInvoiceNumber(matched.id);
    const webhookEventId = String(wh.eventId || wh.id).slice(0, 120);

    try {
      const committed = await runTransaction(db, async (tx) => {
        const [freshWhSnap, freshPaySnap] = await Promise.all([tx.get(whRef), tx.get(payRef)]);
        if (!freshWhSnap.exists() || !freshPaySnap.exists()) return false;

        const freshWh = freshWhSnap.data() as RawWebhookDoc;
        const freshPay = freshPaySnap.data() as SubscriptionPayment;

        // Idempotency guard: never activate twice
        if (freshWh.processed === true || freshWh.status === 'processed') return false;
        if (freshPay.status !== 'pending') {
          tx.update(whRef, {
            processed: true,
            status: 'processed',
            matchedPaymentId: matched.id,
            note: 'already_non_pending',
            processedAt: serverTimestamp(),
          });
          return false;
        }

        // Re-verify TrxID + amount strictly on live Firestore data
        const liveTrx = normalizeTrx(freshPay.trxId || freshPay.providerRef || freshPay.providerSessionId);
        if (liveTrx !== whTrx || Math.abs(Number(freshPay.amount) - whAmount) >= 0.01) {
          return false;
        }

        let nextEnd = Timestamp.fromDate(new Date(Date.now() + days * 86400000));
        if (clubRef) {
          const freshClubSnap = await tx.get(clubRef);
          if (freshClubSnap.exists()) {
            const clubData = freshClubSnap.data() as ClubRecord;
            const baseMs = Math.max(Date.now(), clubData.subscriptionEndsAt?.toMillis?.() ?? 0);
            nextEnd = Timestamp.fromDate(new Date(baseMs + days * 86400000));
            tx.update(clubRef, {
              subscriptionStatus: 'active',
              planId: freshPay.planId,
              planName: freshPay.planName,
              ...(matchedPlan
                ? {
                    memberLimit: matchedPlan.memberLimit,
                    adminLimit: matchedPlan.adminLimit ?? 2,
                    features: { ...matchedPlan.features },
                  }
                : {}),
              subscriptionEndsAt: nextEnd,
              suspended: false,
              updatedAt: serverTimestamp(),
            });
          }
        }

        tx.update(payRef, {
          status: 'confirmed',
          provider: 'payverify',
          invoiceNumber,
          webhookEventId,
          activatedBy: 'payverify-webhook',
          confirmedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(whRef, {
          processed: true,
          status: 'processed',
          matchedPaymentId: matched.id,
          matchedClubId: matched.clubId,
          invoiceNumber,
          processedAt: serverTimestamp(),
        });

        return true;
      });

      if (!committed) continue;

      usedPaymentIds.add(matched.id);
      activatedCount += 1;

      // Best-effort side effects after idempotent transaction commits
      if (matched.couponId && matched.couponCode) {
        const usageRef = doc(collection(db, 'couponUsages'));
        await setDoc(usageRef, {
          id: usageRef.id,
          couponId: matched.couponId,
          couponCode: matched.couponCode,
          clubId: matched.clubId,
          clubNameBn: matched.clubNameBn,
          userUid: matched.presidentUid || adminUid,
          paymentId: matched.id,
          originalAmount: Number(matched.originalAmount ?? matched.amount ?? 0),
          discountAmount: Number(matched.discountAmount ?? 0),
          finalAmount: Number(matched.amount ?? 0),
          usedAt: serverTimestamp(),
        }).catch(() => {});
        await updateDoc(doc(db, 'platformCoupons', matched.couponId), {
          usedCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      if (matched.clubId) {
        await pushClubNotification({
          clubId: matched.clubId,
          audience: 'committee',
          type: 'notice',
          title: 'পেমেন্ট নিশ্চিত হয়েছে',
          body: `${getPlanNameBn(matched.planName || matched.planId)} প্ল্যান সক্রিয় হয়েছে। পরিমাণ: ${formatMoneyBn(matched.amount)} · TrxID: ${whTrx} · রসিদ: ${invoiceNumber}`,
          linkTo: club?.slug ? `/c/${club.slug}` : '/portal',
          createdBy: adminUid,
          createdByName: adminName || 'PayVerify স্বয়ংক্রিয় যাচাই',
        }).catch(() => {});
      }

      await onLogAudit(
        'PayVerify অটো অ্যাক্টিভেশন',
        'payment',
        matched.id,
        matched.clubNameBn,
        `${formatMoneyBn(matched.amount)} · TrxID: ${whTrx} · রসিদ: ${invoiceNumber} · Webhook: ${webhookEventId}`,
      ).catch(() => {});
    } catch {
      // Leave untouched so it can be retried cleanly
    }
  }

  return { activatedCount, unmatchedCount };
}
