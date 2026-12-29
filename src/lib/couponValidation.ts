import { formatMoneyBn, getLocalTodayIso, getPlanNameBn, toBanglaDigits } from './format';
import type { CouponRecord, CouponUsageRecord, SubscriptionPayment } from '../types/platform';

export type CouponEffectiveStatus = 'সক্রিয়' | 'বন্ধ' | 'মেয়াদ শেষ' | 'সীমা পূর্ণ' | 'আর্কাইভড';

export function computeCouponEffectiveStatus(coupon: CouponRecord, todayIso = getLocalTodayIso()): CouponEffectiveStatus {
  if (coupon.archived) return 'আর্কাইভড';
  if (!coupon.active) return 'বন্ধ';
  if (coupon.expiresAt && coupon.expiresAt < todayIso) return 'মেয়াদ শেষ';
  if (coupon.maxUses > 0 && Number(coupon.usedCount || 0) >= coupon.maxUses) return 'সীমা পূর্ণ';
  return 'সক্রিয়';
}

export interface CouponValidationInput {
  code: string;
  coupons: CouponRecord[];
  planId: string;
  amount: number;
  clubId: string;
  userUid: string;
  priorConfirmedPayments?: SubscriptionPayment[];
  usagesForCoupon?: CouponUsageRecord[];
}

export interface CouponValidationResult {
  valid: boolean;
  coupon?: CouponRecord;
  discountAmount: number;
  finalAmount: number;
  error?: string;
}

export function validateAndComputeCoupon(input: CouponValidationInput): CouponValidationResult {
  const cleanCode = input.code.trim().toUpperCase();
  const baseAmount = Math.max(0, Math.round(Number(input.amount || 0)));

  if (!cleanCode) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'কুপন কোড লিখুন।' };
  }

  const coupon = input.coupons.find(
    (c) => (c.code || '').trim().toUpperCase() === cleanCode && !c.archived,
  );

  if (!coupon) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'এই কুপন কোডটি পাওয়া যায়নি।' };
  }

  if (!coupon.active) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'এই কুপন কোডটি বর্তমানে বন্ধ আছে।' };
  }

  const todayIso = getLocalTodayIso();
  if (coupon.expiresAt && coupon.expiresAt < todayIso) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'এই কুপন কোডটির মেয়াদ শেষ হয়ে গেছে।' };
  }

  if (coupon.maxUses > 0 && Number(coupon.usedCount || 0) >= coupon.maxUses) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'এই কুপনের মোট ব্যবহারের সীমা পূর্ণ হয়ে গেছে।' };
  }

  if (coupon.planId && coupon.planId !== input.planId) {
    return {
      valid: false,
      discountAmount: 0,
      finalAmount: baseAmount,
      error: `এই কুপনটি শুধু "${getPlanNameBn(coupon.planId)}" প্ল্যানের জন্য প্রযোজ্য।`,
    };
  }

  const minAmount = Math.max(0, Number(coupon.minAmount || 0));
  if (minAmount > 0 && baseAmount < minAmount) {
    return {
      valid: false,
      discountAmount: 0,
      finalAmount: baseAmount,
      error: `এই কুপন ব্যবহার করতে ন্যূনতম ${formatMoneyBn(minAmount)} মূল্যের প্যাকেজ প্রয়োজন।`,
    };
  }

  if (coupon.firstPurchaseOnly) {
    const hasPriorConfirmed = (input.priorConfirmedPayments || []).some(
      (p) => p.clubId === input.clubId && p.status === 'confirmed',
    );
    if (hasPriorConfirmed) {
      return {
        valid: false,
        discountAmount: 0,
        finalAmount: baseAmount,
        error: 'এই কুপনটি শুধুমাত্র ক্লাবের প্রথম সাবস্ক্রিপশন ক্রয়ের জন্য।',
      };
    }
  }

  const perUserLimit = Math.max(0, Number(coupon.perUserLimit || 0));
  if (perUserLimit > 0) {
    const clubUsageCount = (input.usagesForCoupon || []).filter(
      (u) =>
        u.couponId === coupon.id &&
        (u.clubId === input.clubId || (Boolean(input.userUid) && u.userUid === input.userUid)),
    ).length;
    if (clubUsageCount >= perUserLimit) {
      return {
        valid: false,
        discountAmount: 0,
        finalAmount: baseAmount,
        error: `প্রতি ক্লাব সর্বোচ্চ ${toBanglaDigits(perUserLimit)} বার এই কুপন ব্যবহার করতে পারবে।`,
      };
    }
  }

  const rawDiscount =
    coupon.discountType === 'percent'
      ? Math.round((baseAmount * Number(coupon.discountValue || 0)) / 100)
      : Math.round(Number(coupon.discountValue || 0));
  const discountAmount = Math.max(0, Math.min(baseAmount, rawDiscount));
  const finalAmount = Math.max(0, baseAmount - discountAmount);

  return {
    valid: true,
    coupon,
    discountAmount,
    finalAmount,
  };
}
