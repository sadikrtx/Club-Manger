import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const SENDX_BASE_URL = 'https://sendxbd.sadikulislam45974.workers.dev';
const VAULT_FILE = path.resolve(process.cwd(), '.sms-vault.json');

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseConfig {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<FirebaseConfig>;
  return {
    projectId: parsed.projectId || '',
    apiKey: parsed.apiKey || '',
    firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
  };
}

const fbConfig = loadFirebaseConfig();

// Detect TEST / dev environment safely (default SMS OFF + sandbox mode in TEST)
function isTestEnvironment(req?: Request): boolean {
  if (process.env.APP_ENV === 'test' || process.env.VITE_APP_ENV === 'test') {
    return true;
  }
  const appUrl = (process.env.APP_URL || '').toLowerCase();
  if (appUrl.includes('ais-dev-')) return true;
  if (process.env.NODE_ENV !== 'production') return true;
  const host = String(req?.headers['x-forwarded-host'] || req?.headers.host || '').toLowerCase();
  if (host.includes('ais-dev-') || host.includes('localhost') || host.includes('127.0.0.1')) {
    return true;
  }
  return false;
}

function getVaultCipherKey(): Buffer {
  const material =
    process.env.SMS_VAULT_SECRET ||
    `bgsc-sms-vault:${fbConfig.projectId}:${fbConfig.firestoreDatabaseId}`;
  return crypto.createHash('sha256').update(material).digest();
}

interface StoredVault {
  iv: string;
  tag: string;
  data: string;
  keyMask: string;
  keyIsSandbox: boolean;
  updatedAt: string;
}

function maskKey(key: string): string {
  const clean = key.trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 4)}••••••${clean.slice(-2)}`;
}

function readVaultKey(): { key: string; keyMask: string; keyIsSandbox: boolean } | null {
  try {
    if (!fs.existsSync(VAULT_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8')) as StoredVault;
    if (!raw?.iv || !raw?.tag || !raw?.data) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getVaultCipherKey(),
      Buffer.from(raw.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(raw.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(raw.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    if (!decrypted.startsWith('sxb_')) return null;
    return {
      key: decrypted,
      keyMask: raw.keyMask || maskKey(decrypted),
      keyIsSandbox: decrypted.startsWith('sxb_test_'),
    };
  } catch {
    return null;
  }
}

function writeVaultKey(apiKey: string): { keyMask: string; keyIsSandbox: boolean } {
  const clean = apiKey.trim();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const keyMask = maskKey(clean);
  const keyIsSandbox = clean.startsWith('sxb_test_');
  const payload: StoredVault = {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
    keyMask,
    keyIsSandbox,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(VAULT_FILE, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
  return { keyMask, keyIsSandbox };
}

function deleteVaultKey(): void {
  try {
    if (fs.existsSync(VAULT_FILE)) {
      fs.unlinkSync(VAULT_FILE);
    }
  } catch {
    // ignore missing file
  }
}

function getEffectiveApiKey(): {
  key: string;
  source: 'env' | 'vault' | 'none';
  keyMask: string;
  keyIsSandbox: boolean;
} {
  const envKey = (process.env.SENDX_API_KEY || '').trim();
  if (envKey) {
    return {
      key: envKey,
      source: 'env',
      keyMask: maskKey(envKey),
      keyIsSandbox: envKey.startsWith('sxb_test_'),
    };
  }
  const vault = readVaultKey();
  if (vault) {
    return {
      key: vault.key,
      source: 'vault',
      keyMask: vault.keyMask,
      keyIsSandbox: vault.keyIsSandbox,
    };
  }
  return { key: '', source: 'none', keyMask: '', keyIsSandbox: false };
}

interface VerifiedCaller {
  uid: string;
  email: string;
  name: string;
  role: string;
  status: string;
  idToken: string;
}

const COMMITTEE_ROLES = new Set([
  'president',
  'general_secretary',
  'cashier',
  'sports_secretary',
  'social_welfare_secretary',
]);

const SENDER_ROLES = new Set(['president', 'general_secretary', 'cashier']);

function fsString(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  return String((field as { stringValue?: string }).stringValue || '');
}

function fsBool(field: unknown, fallback = false): boolean {
  if (!field || typeof field !== 'object') return fallback;
  const v = (field as { booleanValue?: boolean }).booleanValue;
  return typeof v === 'boolean' ? v : fallback;
}

async function verifyCaller(req: Request): Promise<VerifiedCaller | null> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 20) return null;

  try {
    // 1. Cryptographically verify Firebase ID Token via Google Identity Toolkit
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!lookupRes.ok) return null;
    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string }>;
    };
    const user = lookupData.users?.[0];
    if (!user?.localId) return null;

    // 2. Read authoritative user profile from Firestore using caller's own verified ID Token
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId,
    )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/users/${encodeURIComponent(
      user.localId,
    )}`;
    const docRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!docRes.ok) return null;
    const docData = (await docRes.json()) as { fields?: Record<string, unknown> };
    const fields = docData.fields || {};
    const status = fsString(fields.status);
    const role = fsString(fields.role);
    const name = fsString(fields.name);

    return {
      uid: user.localId,
      email: user.email || fsString(fields.email),
      name,
      role,
      status,
      idToken,
    };
  } catch {
    return null;
  }
}

async function readSmsSettings(idToken: string): Promise<{
  exists: boolean;
  enabled: boolean;
  sandboxMode: boolean;
}> {
  try {
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId,
    )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/smsSettings/config`;
    const res = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      return { exists: false, enabled: false, sandboxMode: true };
    }
    const data = (await res.json()) as { fields?: Record<string, unknown> };
    const fields = data.fields || {};
    return {
      exists: true,
      enabled: fsBool(fields.enabled, false),
      sandboxMode: fsBool(fields.sandboxMode, true),
    };
  } catch {
    return { exists: false, enabled: false, sandboxMode: true };
  }
}

function calcSmsParts(text: string): number {
  const len = (text || '').length;
  if (len === 0) return 0;
  // eslint-disable-next-line no-control-regex
  const isUnicode = /[^\x00-\x7F]/.test(text);
  if (isUnicode) {
    return len <= 70 ? 1 : Math.ceil(len / 67);
  }
  return len <= 160 ? 1 : Math.ceil(len / 153);
}

function parseBalanceValue(payload: Record<string, unknown>): number | null {
  const candidates: unknown[] = [
    payload.balance,
    payload.sms_balance,
    payload.smsBalance,
    payload.credits,
    payload.remaining,
    (payload.data as Record<string, unknown> | undefined)?.balance,
    (payload.data as Record<string, unknown> | undefined)?.sms_balance,
    (payload.data as Record<string, unknown> | undefined)?.credits,
  ];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return null;
}

function friendlySendXError(status: number, bodyText: string): string {
  const lower = bodyText.toLowerCase();
  if (status === 401 || status === 403 || lower.includes('invalid') || lower.includes('unauthorized')) {
    return 'ভুল API Key অথবা অনুমোদন নেই। সেটিংস থেকে সঠিক SendX API Key দিন।';
  }
  if (status === 402 || lower.includes('insufficient') || lower.includes('balance')) {
    return 'SendX অ্যাকাউন্টে পর্যাপ্ত SMS ব্যালেন্স নেই।';
  }
  if (status === 429) {
    return 'একসাথে অনেক অনুরোধ গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  }
  if (status >= 500) {
    return 'SendX সার্ভারে সাময়িক সমস্যা হচ্ছে। একটু পর আবার চেষ্টা করুন।';
  }
  try {
    const parsed = JSON.parse(bodyText) as { error?: string; message?: string };
    const detail = parsed.message || parsed.error;
    if (detail && typeof detail === 'string') {
      return detail.slice(0, 180);
    }
  } catch {
    // ignore json parse error
  }
  return `সংযোগ ব্যর্থ হয়েছে (কোড ${status})।`;
}

async function fetchSendXBalance(apiKey: string): Promise<{
  ok: boolean;
  balance: number | null;
  currency?: string;
  isSandbox: boolean;
  checkedAtIso: string;
  errorMessage?: string;
  rawStatus?: number;
}> {
  const checkedAtIso = new Date().toISOString();
  const isSandbox = apiKey.startsWith('sxb_test_');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch(`${SENDX_BASE_URL}/api/v1/balance`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        balance: null,
        isSandbox,
        checkedAtIso,
        rawStatus: res.status,
        errorMessage: friendlySendXError(res.status, text),
      };
    }
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        balance: null,
        isSandbox,
        checkedAtIso,
        rawStatus: res.status,
        errorMessage: 'SendX সার্ভার থেকে অপ্রত্যাশিত উত্তর এসেছে।',
      };
    }
    const balance = parseBalanceValue(parsed);
    const currency = typeof parsed.currency === 'string' ? parsed.currency : undefined;
    if (parsed.success === false || parsed.error) {
      return {
        ok: false,
        balance: null,
        isSandbox,
        checkedAtIso,
        rawStatus: res.status,
        errorMessage: friendlySendXError(res.status, text),
      };
    }
    return {
      ok: true,
      balance,
      currency,
      isSandbox,
      checkedAtIso,
      rawStatus: res.status,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      balance: null,
      isSandbox,
      checkedAtIso,
      errorMessage: isAbort
        ? 'SendX সার্ভার সাড়া দিতে দেরি করছে। আবার চেষ্টা করুন।'
        : 'নেটওয়ার্ক সমস্যার কারণে SendX-এর সাথে সংযোগ করা যায়নি।',
    };
  }
}

function interpretSendXStatus(httpOk: boolean, parsed: Record<string, unknown>, rawText: string): {
  status: 'sent' | 'pending' | 'failed';
  reason: string;
  providerMessageId?: string;
} {
  if (!httpOk) {
    return { status: 'failed', reason: friendlySendXError(400, rawText) };
  }
  const msgId = String(
    parsed.id ||
      parsed.message_id ||
      parsed.messageId ||
      (parsed.data as Record<string, unknown> | undefined)?.id ||
      '',
  );
  if (parsed.success === false || parsed.error) {
    return {
      status: 'failed',
      reason: friendlySendXError(400, rawText),
      providerMessageId: msgId || undefined,
    };
  }
  const st = String(
    parsed.status ||
      (parsed.data as Record<string, unknown> | undefined)?.status ||
      '',
  )
    .trim()
    .toLowerCase();
  if (st.includes('fail') || st.includes('reject') || st.includes('error')) {
    return {
      status: 'failed',
      reason: String(parsed.reason || parsed.message || 'SendX বার্তাটি গ্রহণ করেনি।').slice(0, 180),
      providerMessageId: msgId || undefined,
    };
  }
  if (st.includes('queue') || st.includes('pend') || st.includes('process')) {
    return {
      status: 'pending',
      reason: 'SendX কিউতে অপেক্ষমাণ',
      providerMessageId: msgId || undefined,
    };
  }
  if (
    parsed.success === true ||
    st === 'sent' ||
    st === 'delivered' ||
    st === 'accepted' ||
    st === 'ok' ||
    st === 'sandbox' ||
    Boolean(msgId)
  ) {
    return {
      status: 'sent',
      reason: '',
      providerMessageId: msgId || undefined,
    };
  }
  // Never mark sent on hope!
  return {
    status: 'pending',
    reason: 'সার্ভার গ্রহণ করেছে, চূড়ান্ত অবস্থা অস্পষ্ট',
    providerMessageId: msgId || undefined,
  };
}

// In-memory idempotency guard (prevents double-tap duplicate sends)
interface IdemEntry {
  state: 'in_flight' | 'done';
  response?: unknown;
  at: number;
}
const idempotencyCache = new Map<string, IdemEntry>();

function pruneIdempotencyCache() {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [k, v] of idempotencyCache.entries()) {
    if (v.at < cutoff) idempotencyCache.delete(k);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Basic security headers for API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // 1. Server status (committee only)
  app.get('/api/sms/status', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== 'approved' || !COMMITTEE_ROLES.has(caller.role)) {
      res.status(403).json({ error: 'এই তথ্য দেখার অনুমতি আপনার নেই।' });
      return;
    }
    const keyInfo = getEffectiveApiKey();
    res.json({
      serverAvailable: true,
      isTestEnv: isTestEnvironment(req),
      envKeyConfigured: keyInfo.source === 'env',
      vaultKeyConfigured: keyInfo.source === 'vault',
      serverKeyPresent: keyInfo.source !== 'none',
      keyMask: keyInfo.keyMask,
      keyIsSandbox: keyInfo.keyIsSandbox,
    });
  });

  // 2. Save SendX API Key (সভাপতি ONLY — stored strictly server-side, never returned!)
  app.post('/api/sms/settings/key', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== 'approved' || caller.role !== 'president') {
      res.status(403).json({ error: 'শুধু সভাপতি SendX API Key সংরক্ষণ করতে পারবেন।' });
      return;
    }
    const rawKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
    if (!rawKey || !rawKey.startsWith('sxb_') || rawKey.length < 10 || rawKey.length > 200) {
      res.status(400).json({
        error: 'সঠিক SendX API Key দিন (sxb_ অথবা টেস্টের জন্য sxb_test_ দিয়ে শুরু হতে হবে)।',
      });
      return;
    }
    try {
      const saved = writeVaultKey(rawKey);
      res.json({
        ok: true,
        keyConfigured: true,
        keyMask: saved.keyMask,
        keyIsSandbox: saved.keyIsSandbox,
      });
    } catch {
      res.status(500).json({ error: 'সার্ভারে API Key সংরক্ষণ করা যায়নি।' });
    }
  });

  // 3. Remove saved vault key (সভাপতি ONLY)
  app.delete('/api/sms/settings/key', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== 'approved' || caller.role !== 'president') {
      res.status(403).json({ error: 'শুধু সভাপতি API Key মুছতে পারবেন।' });
      return;
    }
    deleteVaultKey();
    const keyInfo = getEffectiveApiKey();
    res.json({
      ok: true,
      serverKeyPresent: keyInfo.source !== 'none',
      keyMask: keyInfo.keyMask,
      keyIsSandbox: keyInfo.keyIsSandbox,
    });
  });

  // 4. Live Balance / Connection Test (president, general_secretary, cashier)
  app.get('/api/sms/balance', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== 'approved' || !SENDER_ROLES.has(caller.role)) {
      res.status(403).json({ error: 'ব্যালেন্স দেখার অনুমতি আপনার নেই।' });
      return;
    }
    const keyInfo = getEffectiveApiKey();
    if (!keyInfo.key) {
      res.json({
        ok: false,
        balance: null,
        checkedAtIso: new Date().toISOString(),
        errorMessage: 'SendX API Key এখনো সেটিংসে যুক্ত করা হয়নি।',
      });
      return;
    }
    const result = await fetchSendXBalance(keyInfo.key);
    res.json(result);
  });

  // 5. Send SMS batch (president, general_secretary, cashier[chanda_reminder only])
  app.post('/api/sms/send', async (req: Request, res: Response) => {
    pruneIdempotencyCache();
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== 'approved') {
      res.status(401).json({ error: 'লগইন যাচাই করা যায়নি।' });
      return;
    }
    if (!SENDER_ROLES.has(caller.role)) {
      res.status(403).json({ error: 'সরাসরি SMS পাঠানোর অনুমতি আপনার নেই।' });
      return;
    }

    const templateKey = String(req.body?.templateKey || '');
    if (caller.role === 'cashier' && templateKey !== 'chanda_reminder') {
      res.status(403).json({ error: 'ক্যাশিয়ার শুধু চাঁদা রিমাইন্ডার SMS পাঠাতে পারবেন।' });
      return;
    }

    const idempotencyKey = typeof req.body?.idempotencyKey === 'string'
      ? req.body.idempotencyKey.trim()
      : '';
    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 120) {
      res.status(400).json({ error: 'অবৈধ অনুরোধ শনাক্তকারী।' });
      return;
    }

    const existingIdem = idempotencyCache.get(idempotencyKey);
    if (existingIdem) {
      if (existingIdem.state === 'done' && existingIdem.response) {
        res.json({ ...(existingIdem.response as Record<string, unknown>), deduplicated: true });
        return;
      }
      res.status(409).json({ error: 'এই বার্তাটি ইতিমধ্যেই পাঠানো হচ্ছে। অনুগ্রহ করে অপেক্ষা করুন।' });
      return;
    }

    const settings = await readSmsSettings(caller.idToken);
    if (!settings.enabled) {
      res.status(400).json({ error: 'SMS সংযোগ বর্তমানে বন্ধ আছে। সভাপতি সেটিংস থেকে চালু করতে পারবেন।' });
      return;
    }

    const keyInfo = getEffectiveApiKey();
    if (!keyInfo.key) {
      res.status(400).json({ error: 'SendX API Key সার্ভারে সেট করা নেই।' });
      return;
    }

    const testEnv = isTestEnvironment(req);
    const wantsSandbox = Boolean(req.body?.sandboxMode) || settings.sandboxMode || keyInfo.keyIsSandbox;
    // Safety guard: in sandbox mode never send with a live key if user expects sandbox
    if (wantsSandbox && !keyInfo.keyIsSandbox) {
      res.status(400).json({
        error: 'টেস্ট/স্যান্ডবক্স মোডে লাইভ API Key ব্যবহার করা যাবে না। sxb_test_ দিয়ে শুরু হওয়া স্যান্ডবক্স Key দিন।',
      });
      return;
    }
    if (testEnv && !keyInfo.keyIsSandbox && !settings.enabled) {
      res.status(400).json({
        error: 'টেস্ট পরিবেশে শুধুমাত্র স্যান্ডবক্স Key ব্যবহার করার পরামর্শ দেওয়া হয়।',
      });
      return;
    }

    const rawRecipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
    if (rawRecipients.length === 0) {
      res.status(400).json({ error: 'কমপক্ষে একজন সঠিক মোবাইল নম্বরযুক্ত প্রাপক দিন।' });
      return;
    }
    if (rawRecipients.length > 500) {
      res.status(400).json({ error: 'একবারে সর্বোচ্চ ৫০০টি নম্বরে SMS পাঠানো যাবে।' });
      return;
    }

    const validatedRecipients: Array<{
      key: string;
      memberId?: string;
      name: string;
      phone: string;
      message: string;
      parts: number;
    }> = [];

    for (const item of rawRecipients) {
      const phone = typeof item?.phone === 'string' ? item.phone.trim() : '';
      const message = typeof item?.message === 'string' ? item.message.trim() : '';
      const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 120) : phone;
      const key = typeof item?.key === 'string' ? item.key.slice(0, 80) : phone;
      const memberId = typeof item?.memberId === 'string' ? item.memberId.slice(0, 80) : undefined;
      if (!/^01[3-9]\d{8}$/.test(phone)) {
        res.status(400).json({ error: `অবৈধ মোবাইল নম্বর: ${phone}` });
        return;
      }
      if (!message || message.length > 1000) {
        res.status(400).json({ error: 'বার্তার লেখা খালি বা অতিরিক্ত বড়।' });
        return;
      }
      if (/\{[^}]+\}/.test(message)) {
        res.status(400).json({
          error: 'বার্তায় অপূর্ণ placeholder (যেমন {বকেয়া}) রয়ে গেছে। পাঠানোর আগে ঠিক করুন।',
        });
        return;
      }
      validatedRecipients.push({
        key,
        memberId,
        name,
        phone,
        message,
        parts: calcSmsParts(message),
      });
    }

    const totalParts = validatedRecipients.reduce((s, r) => s + r.parts, 0);

    // Real server-side balance check before sending
    const bal = await fetchSendXBalance(keyInfo.key);
    if (!bal.ok) {
      res.status(400).json({
        error: bal.errorMessage || 'ব্যালেন্স যাচাই করা যায়নি। API Key পরীক্ষা করুন।',
      });
      return;
    }
    if (bal.balance !== null && bal.balance < totalParts) {
      res.status(400).json({
        error: `পর্যাপ্ত ব্যালেন্স নেই। প্রয়োজন ${totalParts}টি SMS, বর্তমান ব্যালেন্স ${bal.balance}টি SMS।`,
      });
      return;
    }

    idempotencyCache.set(idempotencyKey, { state: 'in_flight', at: Date.now() });

    const allSameMessage = validatedRecipients.every(
      (r) => r.message === validatedRecipients[0].message,
    );

    const results: Array<{
      key: string;
      memberId?: string;
      name: string;
      phone: string;
      message: string;
      parts: number;
      status: 'sent' | 'pending' | 'failed';
      reason: string;
      providerMessageId?: string;
    }> = [];

    try {
      if (allSameMessage && validatedRecipients.length > 1) {
        // Use exact SendX bulk endpoint (max 500)
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 25000);
        const bulkRes = await fetch(`${SENDX_BASE_URL}/api/v1/sms/bulk`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${keyInfo.key}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            to: validatedRecipients.map((r) => r.phone),
            message: validatedRecipients[0].message,
          }),
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        const rawText = await bulkRes.text();
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          // leave empty
        }
        const perItemList = Array.isArray(parsed.results)
          ? parsed.results
          : Array.isArray((parsed.data as Record<string, unknown> | undefined)?.results)
            ? ((parsed.data as Record<string, unknown>).results as unknown[])
            : null;

        if (perItemList && perItemList.length === validatedRecipients.length) {
          validatedRecipients.forEach((r, idx) => {
            const pItem = (perItemList[idx] || {}) as Record<string, unknown>;
            const interpreted = interpretSendXStatus(bulkRes.ok, pItem, JSON.stringify(pItem));
            results.push({ ...r, ...interpreted });
          });
        } else {
          const interpreted = interpretSendXStatus(bulkRes.ok, parsed, rawText);
          validatedRecipients.forEach((r) => {
            results.push({
              ...r,
              ...interpreted,
              reason: !bulkRes.ok ? friendlySendXError(bulkRes.status, rawText) : interpreted.reason,
            });
          });
        }
      } else {
        // Send individually (supports personalized {নাম}, {মাস}, {বকেয়া} placeholders!)
        for (const r of validatedRecipients) {
          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 15000);
            const sendRes = await fetch(`${SENDX_BASE_URL}/api/v1/sms/send`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${keyInfo.key}`,
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({ to: r.phone, message: r.message }),
              signal: ctrl.signal,
            });
            clearTimeout(timer);
            const rawText = await sendRes.text();
            let parsed: Record<string, unknown> = {};
            try {
              parsed = JSON.parse(rawText) as Record<string, unknown>;
            } catch {
              // ignore
            }
            const interpreted = interpretSendXStatus(sendRes.ok, parsed, rawText);
            results.push({
              ...r,
              ...interpreted,
              reason: !sendRes.ok ? friendlySendXError(sendRes.status, rawText) : interpreted.reason,
            });
          } catch (err) {
            results.push({
              ...r,
              status: 'failed',
              reason:
                err instanceof Error && err.name === 'AbortError'
                  ? 'সার্ভারের সময়সীমা শেষ হয়েছে।'
                  : 'নেটওয়ার্ক সমস্যায় পাঠানো যায়নি।',
            });
          }
        }
      }

      const sentCount = results.filter((r) => r.status === 'sent').length;
      const pendingCount = results.filter((r) => r.status === 'pending').length;
      const failedCount = results.filter((r) => r.status === 'failed').length;
      const batchStatus =
        failedCount === results.length
          ? 'failed'
          : sentCount === results.length
            ? 'sent'
            : pendingCount > 0 && failedCount === 0
              ? 'pending'
              : 'partial';

      const responsePayload = {
        ok: true,
        sandboxMode: keyInfo.keyIsSandbox,
        isTestEnv: testEnv,
        batchStatus,
        sentCount,
        pendingCount,
        failedCount,
        totalSmsParts: totalParts,
        recipients: results,
      };
      idempotencyCache.set(idempotencyKey, {
        state: 'done',
        response: responsePayload,
        at: Date.now(),
      });
      res.json(responsePayload);
    } catch (err) {
      idempotencyCache.delete(idempotencyKey);
      res.status(502).json({
        error:
          err instanceof Error && err.name === 'AbortError'
            ? 'SendX সার্ভার সময়মতো সাড়া দেয়নি।'
            : 'SendX সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।',
      });
    }
  });

  // Mount Vite middleware in development; serve static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

void startServer();
