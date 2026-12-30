import type {
  PayVerifyGatewayStatus,
  PlatformPaymentMethod,
  PlatformSettings,
} from '../types/platform';

export type ActivePaymentMode = 'payverify' | 'manual' | 'none';

export interface ResolvedPaymentMethodState {
  mode: ActivePaymentMode;
  label: string;
  badgeCls: string;
  payverifyConnected: boolean;
  payverifyAutoVerify: boolean;
  payverifyActive: boolean;
  manualMethods: PlatformPaymentMethod[];
}

/**
 * Returns only enabled manual payment methods that have a non-empty number.
 */
export function getEnabledManualMethods(
  methods?: PlatformPaymentMethod[],
): PlatformPaymentMethod[] {
  if (!Array.isArray(methods)) return [];
  return methods.filter((m) => Boolean(m && m.enabled && String(m.number || '').trim().length > 0));
}

/**
 * Single source of truth for both Super Admin display and Buyer Checkout.
 *
 * Owner Rule (Prompt 116):
 * 1. PayVerify connected AND auto-verification ON -> PayVerify flow ONLY.
 * 2. Otherwise, if at least one manual payment method is enabled with a number -> Manual numbers ONLY.
 * 3. Neither configured -> no payment option shown.
 */
export function resolveActivePaymentMode(input: {
  gatewayStatus?: PayVerifyGatewayStatus | null;
  platformSettings?: Pick<
    PlatformSettings,
    'paymentMethods' | 'payverifyConnected' | 'payverifyAutoVerify'
  > | null;
}): ResolvedPaymentMethodState {
  const { gatewayStatus, platformSettings } = input;
  const manualMethods = getEnabledManualMethods(platformSettings?.paymentMethods);

  // If live server status responded, trust it strictly; otherwise fall back to non-secret Firestore flags.
  const hasServerStatus = Boolean(gatewayStatus);
  const payverifyConnected = hasServerStatus
    ? Boolean(gatewayStatus?.connected ?? gatewayStatus?.configured)
    : Boolean(platformSettings?.payverifyConnected);
  const payverifyAutoVerify = hasServerStatus
    ? Boolean(gatewayStatus?.autoVerifyEnabled)
    : Boolean(platformSettings?.payverifyAutoVerify);

  const payverifyActive = payverifyConnected && payverifyAutoVerify;

  if (payverifyActive) {
    return {
      mode: 'payverify',
      label: 'PayVerify (স্বয়ংক্রিয়)',
      badgeCls: 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300',
      payverifyConnected,
      payverifyAutoVerify,
      payverifyActive: true,
      manualMethods,
    };
  }

  if (manualMethods.length > 0) {
    return {
      mode: 'manual',
      label: 'Manual নম্বর',
      badgeCls: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-300',
      payverifyConnected,
      payverifyAutoVerify,
      payverifyActive: false,
      manualMethods,
    };
  }

  return {
    mode: 'none',
    label: 'কোনো মাধ্যম নেই',
    badgeCls: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300',
    payverifyConnected,
    payverifyAutoVerify,
    payverifyActive: false,
    manualMethods: [],
  };
}
