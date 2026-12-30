import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Save,
  Send,
  Unplug,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import { formatDateTimeUnified } from '../../lib/format';
import { resolveActivePaymentMode } from '../../lib/paymentMethodRule';
import {
  PAYVERIFY_WEBHOOK_URL,
  type PayVerifyAdminConfig,
  type PlatformSettings,
} from '../../types/platform';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminConfirmModal,
  AdminToggleSwitch,
} from './AdminUI';

interface PayVerifyGatewayCardProps {
  platformSettings: PlatformSettings;
  adminUid: string;
  onWriteAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const EMPTY_CONFIG: PayVerifyAdminConfig = {
  source: 'none',
  storeId: '',
  apiBaseUrl: '',
  hasStoreApiKey: false,
  storeApiKeyMask: '',
  hasWebhookSecret: false,
  webhookSecretMask: '',
  configured: false,
  connected: false,
  autoVerifyEnabled: false,
  mode: 'live',
  webhookConfigured: false,
  webhookUrl: PAYVERIFY_WEBHOOK_URL,
  lastTestOk: false,
  lastTestedAt: null,
  lastTestMessage: '',
  lastWebhookAt: null,
  lastEventId: null,
};

export function PayVerifyGatewayCard({
  platformSettings,
  adminUid,
  onWriteAudit,
  onToast,
}: PayVerifyGatewayCardProps) {
  const { firebaseUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [serverConfig, setServerConfig] = useState<PayVerifyAdminConfig>(EMPTY_CONFIG);

  const [storeId, setStoreId] = useState('');
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [storeApiKey, setStoreApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [mode, setMode] = useState<'test' | 'live'>('live');
  const [autoVerifyEnabled, setAutoVerifyEnabled] = useState(false);

  const [showApiKey, setShowApiKey] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const syncPublicGatewayFlags = useCallback(
    async (cfg: PayVerifyAdminConfig) => {
      try {
        await setDoc(
          doc(db, 'platformSettings', 'public'),
          {
            payverifyConnected: Boolean(cfg.connected),
            payverifyAutoVerify: Boolean(cfg.autoVerifyEnabled),
            payverifyMode: cfg.mode === 'test' ? 'test' : 'live',
            payverifyLastWebhookAt: cfg.lastWebhookAt || null,
            updatedBy: adminUid,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch {
        // Non-fatal: server vault remains authoritative
      }
    },
    [adminUid],
  );

  const applyServerConfig = useCallback((cfg: PayVerifyAdminConfig) => {
    setServerConfig(cfg);
    setStoreId(cfg.storeId || '');
    setApiBaseUrl(cfg.apiBaseUrl || '');
    setMode(cfg.mode === 'test' ? 'test' : 'live');
    setAutoVerifyEnabled(Boolean(cfg.autoVerifyEnabled));
  }, []);

  const loadConfig = useCallback(async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setApiUnavailable(false);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/billing/payverify-config', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        setApiUnavailable(true);
        return;
      }
      const data = (await res.json()) as PayVerifyAdminConfig;
      applyServerConfig(data);
    } catch {
      setApiUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, applyServerConfig]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const activeRule = resolveActivePaymentMode({
    gatewayStatus: apiUnavailable ? null : serverConfig,
    platformSettings,
  });

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(PAYVERIFY_WEBHOOK_URL);
      setCopiedWebhook(true);
      onToast('success', 'Webhook URL কপি হয়েছে।');
      window.setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  const handleSave = async () => {
    if (!firebaseUser) return;
    setSaving(true);
    setStatusFeedback(null);
    try {
      const token = await firebaseUser.getIdToken();
      const shouldRunTest = Boolean(
        (apiBaseUrl.trim() && (storeApiKey.trim() || serverConfig.hasStoreApiKey)),
      );
      const res = await fetch('/api/billing/payverify-config', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          storeId: storeId.trim(),
          apiBaseUrl: apiBaseUrl.trim(),
          ...(storeApiKey.trim() ? { storeApiKey: storeApiKey.trim() } : {}),
          ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
          mode,
          autoVerifyEnabled,
          runTest: shouldRunTest,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as PayVerifyAdminConfig & {
        error?: string;
        ok?: boolean;
      };
      if (!res.ok) {
        setStatusFeedback({ ok: false, text: data.error || 'সংরক্ষণ করা যায়নি।' });
        onToast('error', data.error || 'সংরক্ষণ করা যায়নি।');
        return;
      }
      setStoreApiKey('');
      setWebhookSecret('');
      applyServerConfig(data);
      await syncPublicGatewayFlags(data);
      await onWriteAudit(
        'PayVerify গেটওয়ে সংরক্ষণ',
        'payverify',
        'PayVerify',
        `মোড: ${data.mode === 'test' ? 'Test' : 'Live'} · সংযোগ: ${data.connected ? 'সংযুক্ত' : 'সংযুক্ত নয়'} · অটো-যাচাই: ${data.autoVerifyEnabled ? 'চালু' : 'বন্ধ'}`,
      );
      if (data.connected) {
        setStatusFeedback({ ok: true, text: 'সংরক্ষিত হয়েছে এবং PayVerify সংযুক্ত আছে।' });
        onToast('success', 'PayVerify সংরক্ষিত ও সংযুক্ত হয়েছে।');
      } else if (data.lastTestMessage) {
        setStatusFeedback({ ok: false, text: `সংরক্ষিত হয়েছে — ${data.lastTestMessage}` });
        onToast('error', data.lastTestMessage);
      } else {
        setStatusFeedback({ ok: true, text: 'PayVerify সেটিংস সংরক্ষিত হয়েছে।' });
        onToast('success', 'PayVerify সেটিংস সংরক্ষিত হয়েছে।');
      }
    } catch {
      onToast('error', 'সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!firebaseUser) return;
    setTesting(true);
    setStatusFeedback(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/billing/payverify-test', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          storeId: storeId.trim(),
          apiBaseUrl: apiBaseUrl.trim(),
          ...(storeApiKey.trim() ? { storeApiKey: storeApiKey.trim() } : {}),
          mode,
          autoVerifyEnabled,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as PayVerifyAdminConfig & {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (data.source) {
        applyServerConfig(data);
        await syncPublicGatewayFlags(data);
      }
      const msg = data.message || data.error || (res.ok ? 'সংযোগ সফল হয়েছে।' : 'সংযোগ ব্যর্থ হয়েছে।');
      setStatusFeedback({ ok: Boolean(res.ok && data.ok), text: msg });
      onToast(res.ok && data.ok ? 'success' : 'error', msg);
    } catch {
      setStatusFeedback({ ok: false, text: 'সার্ভারের সাথে সংযোগ করা যায়নি।' });
      onToast('error', 'সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setTesting(false);
    }
  };

  const handleTestWebhook = async () => {
    if (!firebaseUser) return;
    setTestingWebhook(true);
    setStatusFeedback(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/billing/payverify-test-webhook', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as PayVerifyAdminConfig & {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const msg = data.error || data.message || 'টেস্ট Webhook পাঠানো যায়নি।';
        setStatusFeedback({ ok: false, text: msg });
        onToast('error', msg);
        return;
      }
      if (data.source) {
        applyServerConfig(data);
        await syncPublicGatewayFlags(data);
      }
      setStatusFeedback({ ok: true, text: data.message || 'টেস্ট Webhook সফল হয়েছে।' });
      onToast('success', data.message || 'টেস্ট Webhook সফল হয়েছে।');
    } catch {
      onToast('error', 'টেস্ট Webhook পাঠানো যায়নি।');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleDisconnect = async () => {
    if (!firebaseUser) return;
    setDisconnecting(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/billing/payverify-disconnect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as PayVerifyAdminConfig & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok) {
        onToast('error', data.error || 'সংযোগ বিচ্ছিন্ন করা যায়নি।');
        return;
      }
      setStoreApiKey('');
      setWebhookSecret('');
      applyServerConfig(data);
      await syncPublicGatewayFlags(data);
      await onWriteAudit('PayVerify সংযোগ বিচ্ছিন্ন', 'payverify', 'PayVerify', 'গেটওয়ে সংযোগ বিচ্ছিন্ন');
      setStatusFeedback({ ok: true, text: 'PayVerify সংযোগ বিচ্ছিন্ন করা হয়েছে।' });
      onToast('success', 'PayVerify সংযোগ বিচ্ছিন্ন হয়েছে।');
    } catch {
      onToast('error', 'সংযোগ বিচ্ছিন্ন করা যায়নি।');
    } finally {
      setDisconnecting(false);
      setDisconnectOpen(false);
    }
  };

  const isConnected = Boolean(serverConfig.connected);
  const webhookTimeText = serverConfig.lastWebhookAt
    ? formatDateTimeUnified(new Date(serverConfig.lastWebhookAt), 'bn')
    : platformSettings.payverifyLastWebhookAt
      ? formatDateTimeUnified(new Date(platformSettings.payverifyLastWebhookAt), 'bn')
      : null;

  return (
    <div className="space-y-4">
      <div className={`${ADMIN_CARD_CLS} space-y-5 p-4 sm:p-5`}>
        {/* Header Row */}
        <div className="flex flex-col gap-3 border-b border-[#10231C]/8 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/8">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isConnected
                  ? 'bg-emerald-100 text-[#059669] dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
              }`}
            >
              {isConnected ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[#072B22] dark:text-white">
                  PayVerify সংযোগ
                </h3>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    isConnected
                      ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                  }`}
                >
                  {loading ? 'যাচাই চলছে…' : isConnected ? 'সংযুক্ত' : 'সংযুক্ত নয়'}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-[#47635A] dark:bg-white/10 dark:text-slate-300">
                  {mode === 'test' ? 'Test' : 'Live'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#47635A] dark:text-slate-400">
                সর্বশেষ Webhook:{' '}
                <strong className="text-[#10231C] dark:text-slate-200">
                  {webhookTimeText || 'এখনো আসেনি'}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#47635A] dark:text-slate-400">সক্রিয় মাধ্যম:</span>
            <span className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${activeRule.badgeCls}`}>
              {activeRule.label}
            </span>
          </div>
        </div>

        {apiUnavailable && (
          <div className="rounded-xl border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
            পেমেন্ট গেটওয়ে সার্ভার API এখন সাড়া দিচ্ছে না। সার্ভার চালু হলে এখান থেকে সংরক্ষণ ও সংযোগ পরীক্ষা করা যাবে।
          </div>
        )}

        {statusFeedback && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              statusFeedback.ok
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
            }`}
          >
            {statusFeedback.text}
          </div>
        )}

        {/* Fields */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="pv-store-id"
              className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300"
            >
              Store ID
            </label>
            <input
              id="pv-store-id"
              type="text"
              autoComplete="off"
              maxLength={120}
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              placeholder="স্টোর আইডি লিখুন"
              className={`${ADMIN_INPUT_CLS} font-mono !text-xs`}
            />
          </div>

          <div>
            <label
              htmlFor="pv-base-url"
              className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300"
            >
              API Base URL
            </label>
            <input
              id="pv-base-url"
              type="url"
              autoComplete="off"
              maxLength={200}
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              placeholder="https://api.payverify.bd"
              className={`${ADMIN_INPUT_CLS} font-mono !text-xs`}
            />
          </div>

          <div>
            <label
              htmlFor="pv-api-key"
              className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300"
            >
              Store API Key
            </label>
            <div className="relative">
              <input
                id="pv-api-key"
                type={showApiKey ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={300}
                value={storeApiKey}
                onChange={(e) => setStoreApiKey(e.target.value)}
                placeholder={
                  serverConfig.hasStoreApiKey
                    ? `সংরক্ষিত (${serverConfig.storeApiKeyMask})`
                    : 'API Key লিখুন'
                }
                className={`${ADMIN_INPUT_CLS} !pr-10 font-mono !text-xs`}
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                aria-label={showApiKey ? 'কী লুকান' : 'কী দেখুন'}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
              >
                {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="pv-webhook-secret"
              className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300"
            >
              Webhook Secret
            </label>
            <div className="relative">
              <input
                id="pv-webhook-secret"
                type={showWebhookSecret ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={300}
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder={
                  serverConfig.hasWebhookSecret
                    ? `সংরক্ষিত (${serverConfig.webhookSecretMask})`
                    : 'Webhook Secret লিখুন'
                }
                className={`${ADMIN_INPUT_CLS} !pr-10 font-mono !text-xs`}
              />
              <button
                type="button"
                onClick={() => setShowWebhookSecret((v) => !v)}
                aria-label={showWebhookSecret ? 'সিক্রেট লুকান' : 'সিক্রেট দেখুন'}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
              >
                {showWebhookSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Webhook URL copy box */}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#47635A] dark:text-slate-300">
              Webhook URL
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                readOnly
                value={PAYVERIFY_WEBHOOK_URL}
                className={`${ADMIN_INPUT_CLS} flex-1 select-all bg-[#F6FAF8] font-mono !text-xs text-[#072B22] dark:bg-white/[0.04] dark:text-slate-200`}
              />
              <button
                type="button"
                onClick={() => void handleCopyWebhook()}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#072B22] hover:bg-[#F3F7F5] dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-100"
              >
                {copiedWebhook ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedWebhook ? 'কপি হয়েছে' : 'কপি করুন'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mode + Auto-Verification Switches */}
        <div className="grid grid-cols-1 gap-3 border-t border-[#10231C]/8 pt-4 sm:grid-cols-2 dark:border-white/8">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3.5 py-3 dark:border-white/10 dark:bg-white/[0.03]">
            <span className="text-xs font-bold text-[#072B22] dark:text-white">মোড</span>
            <div className="inline-flex rounded-lg border border-[#10231C]/12 bg-white p-0.5 dark:border-white/12 dark:bg-[#0B1722]">
              {(['test', 'live'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`min-h-[30px] rounded-md px-3 text-[11px] font-bold transition ${
                    mode === m
                      ? m === 'live'
                        ? 'bg-[#059669] text-white'
                        : 'bg-amber-500 text-slate-950'
                      : 'text-[#47635A] dark:text-slate-300'
                  }`}
                >
                  {m === 'test' ? 'Test' : 'Live'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] px-3.5 py-3 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#072B22] dark:text-white">
                স্বয়ংক্রিয় যাচাই
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  autoVerifyEnabled
                    ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                }`}
              >
                {autoVerifyEnabled ? 'চালু' : 'বন্ধ'}
              </span>
            </div>
            <AdminToggleSwitch
              checked={autoVerifyEnabled}
              ariaLabel="স্বয়ংক্রিয় যাচাই"
              onChange={setAutoVerifyEnabled}
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#10231C]/8 pt-4 dark:border-white/8">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving || apiUnavailable}
              onClick={() => void handleSave()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</span>
            </button>

            <button
              type="button"
              disabled={testing || apiUnavailable}
              onClick={() => void handleTestConnection()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-xs font-bold text-[#072B22] hover:bg-[#F3F7F5] disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
              <span>সংযোগ পরীক্ষা</span>
            </button>

            <button
              type="button"
              disabled={testingWebhook || apiUnavailable}
              onClick={() => void handleTestWebhook()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-xs font-bold text-[#072B22] hover:bg-[#F3F7F5] disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-100"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{testingWebhook ? 'পাঠানো হচ্ছে…' : 'টেস্ট Webhook পাঠান'}</span>
            </button>
          </div>

          {(serverConfig.connected || serverConfig.hasStoreApiKey || serverConfig.hasWebhookSecret || serverConfig.source === 'vault') && (
            <button
              type="button"
              disabled={disconnecting || apiUnavailable}
              onClick={() => setDisconnectOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
            >
              <Unplug className="h-3.5 w-3.5" />
              <span>সংযোগ বিচ্ছিন্ন করুন</span>
            </button>
          )}
        </div>
      </div>

      <AdminConfirmModal
        open={disconnectOpen}
        title="PayVerify সংযোগ বিচ্ছিন্ন করবেন?"
        message="বিচ্ছিন্ন করলে সংরক্ষিত Store API Key ও Webhook Secret মুছে যাবে এবং চেকআউট সাথে সাথে ম্যানুয়াল নম্বরে (থাকলে) চলে যাবে।"
        confirmText="হ্যাঁ, বিচ্ছিন্ন করুন"
        tone="danger"
        busy={disconnecting}
        onConfirm={() => void handleDisconnect()}
        onCancel={() => setDisconnectOpen(false)}
      />
    </div>
  );
}
