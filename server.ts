import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const SENDX_BASE_URL = 'https://sendxbd.sadikulislam45974.workers.dev';
const VAULT_FILE = path.resolve(process.cwd(), '.sms-vault.json');
const ADMIN_SEC_VAULT_FILE = path.resolve(process.cwd(), '.admin-security-vault.json');
const ADMIN_SEC_EVENTS_FILE = path.resolve(process.cwd(), '.admin-security-events.json');
const SERVER_STARTED_AT = new Date().toISOString();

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
  const httpServer = http.createServer(app);
  app.use(
    express.json({
      limit: '512kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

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

  // =========================================================================
  // MULTI-CLUB SECRETS VAULT (encrypted per clubId, strictly president-only)
  // =========================================================================
  const CLUB_VAULT_FILE = path.resolve(process.cwd(), '.club-vault.json');
  const OWNER_CLUB_ID = 'banbaria-genius-student-club';

  function getClubVaultKey(): Buffer {
    const material =
      process.env.CLUB_VAULT_SECRET ||
      process.env.SMS_VAULT_SECRET ||
      `club-manager-vault:${fbConfig.projectId}:${fbConfig.firestoreDatabaseId}`;
    return crypto.createHash('sha256').update(material).digest();
  }

  interface ClubSecretEntry {
    iv: string;
    tag: string;
    data: string;
    mask: string;
    updatedAt: string;
  }
  type ClubVaultMap = Record<string, { sendx?: ClubSecretEntry; payverify?: ClubSecretEntry }>;

  function readClubVaultMap(): ClubVaultMap {
    try {
      if (!fs.existsSync(CLUB_VAULT_FILE)) return {};
      return JSON.parse(fs.readFileSync(CLUB_VAULT_FILE, 'utf8')) as ClubVaultMap;
    } catch {
      return {};
    }
  }

  function writeClubVaultMap(map: ClubVaultMap): void {
    fs.writeFileSync(CLUB_VAULT_FILE, JSON.stringify(map), { encoding: 'utf8', mode: 0o600 });
  }

  function encryptClubSecret(clubId: string, secretName: string, plaintext: string): ClubSecretEntry {
    const key = crypto
      .createHash('sha256')
      .update(`${getClubVaultKey().toString('hex')}:${clubId}:${secretName}`)
      .digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
      mask: maskKey(plaintext),
      updatedAt: new Date().toISOString(),
    };
  }

  async function verifyClubPresident(
    req: Request,
    clubId: string,
  ): Promise<VerifiedCaller | null> {
    const caller = await verifyCaller(req);
    if (!caller) return null;
    if (clubId === OWNER_CLUB_ID) {
      return caller.status === 'approved' && caller.role === 'president' ? caller : null;
    }
    try {
      const mUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId,
      )}/databases/${encodeURIComponent(
        fbConfig.firestoreDatabaseId,
      )}/documents/clubMemberships/${encodeURIComponent(`${caller.uid}_${clubId}`)}`;
      const mRes = await fetch(mUrl, {
        headers: { Authorization: `Bearer ${caller.idToken}` },
      });
      if (!mRes.ok) return null;
      const mData = (await mRes.json()) as { fields?: Record<string, unknown> };
      const fields = mData.fields || {};
      const role = fsString(fields.role);
      const status = fsString(fields.status);
      if (status === 'active' && role === 'president') {
        return caller;
      }
      return null;
    } catch {
      return null;
    }
  }

  function isValidClubIdParam(id: string): boolean {
    return /^[a-zA-Z0-9_-]{3,128}$/.test(id);
  }

  app.get('/api/clubs/:clubId/secrets/status', async (req: Request, res: Response) => {
    const clubId = String(req.params.clubId || '').trim();
    if (!isValidClubIdParam(clubId)) {
      res.status(400).json({ error: 'অবৈধ ক্লাব আইডি।' });
      return;
    }
    const caller = await verifyClubPresident(req, clubId);
    if (!caller) {
      res.status(403).json({ error: 'শুধু সংশ্লিষ্ট ক্লাবের সভাপতি এই সেটিংস দেখতে পারবেন।' });
      return;
    }
    const map = readClubVaultMap();
    const entry = map[clubId] || {};
    res.json({
      sendxConfigured: Boolean(entry.sendx?.mask),
      sendxMask: entry.sendx?.mask || '',
      payverifyConfigured: Boolean(entry.payverify?.mask),
      payverifyMask: entry.payverify?.mask || '',
    });
  });

  app.post('/api/clubs/:clubId/secrets', async (req: Request, res: Response) => {
    const clubId = String(req.params.clubId || '').trim();
    if (!isValidClubIdParam(clubId)) {
      res.status(400).json({ error: 'অবৈধ ক্লাব আইডি।' });
      return;
    }
    const caller = await verifyClubPresident(req, clubId);
    if (!caller) {
      res.status(403).json({ error: 'শুধু সংশ্লিষ্ট ক্লাবের সভাপতি গোপন কী সংরক্ষণ করতে পারবেন।' });
      return;
    }
    const secretType = String(req.body?.type || '');
    const rawValue = typeof req.body?.value === 'string' ? req.body.value.trim() : '';
    if (secretType !== 'sendx' && secretType !== 'payverify') {
      res.status(400).json({ error: 'অবৈধ সেটিংসের ধরন।' });
      return;
    }
    if (!rawValue || rawValue.length < 8 || rawValue.length > 240) {
      res.status(400).json({ error: 'সঠিক API Key লিখুন।' });
      return;
    }
    if (secretType === 'sendx' && !rawValue.startsWith('sxb_')) {
      res.status(400).json({ error: 'SendX API Key অবশ্যই sxb_ দিয়ে শুরু হতে হবে।' });
      return;
    }
    try {
      const map = readClubVaultMap();
      const prev = map[clubId] || {};
      prev[secretType] = encryptClubSecret(clubId, secretType, rawValue);
      map[clubId] = prev;
      writeClubVaultMap(map);
      res.json({
        ok: true,
        type: secretType,
        configured: true,
        mask: prev[secretType]?.mask || '',
      });
    } catch {
      res.status(500).json({ error: 'সার্ভারে কী সংরক্ষণ করা যায়নি।' });
    }
  });

  // =========================================================================
  // PAYVERIFY PLATFORM SUBSCRIPTION BILLING (authoritative server-side)
  // =========================================================================
  const PAYVERIFY_VAULT_FILE = path.resolve(process.cwd(), '.payverify-vault.json');
  const PAYVERIFY_CANONICAL_WEBHOOK_URL = 'https://clubmanager-bd.web.app/api/payverify-webhook';

  interface PayVerifyVaultData {
    storeId: string;
    apiBaseUrl: string;
    storeApiKeyEnc?: { iv: string; tag: string; data: string; mask: string };
    webhookSecretEnc?: { iv: string; tag: string; data: string; mask: string };
    mode: 'test' | 'live';
    autoVerifyEnabled: boolean;
    connected: boolean;
    lastTestOk: boolean;
    lastTestedAt: string | null;
    lastTestMessage: string;
    lastWebhookAt: string | null;
    lastEventId: string | null;
    updatedAt: string;
  }

  function getPayVerifyVaultKey(): Buffer {
    const material =
      process.env.CLUB_VAULT_SECRET ||
      process.env.SMS_VAULT_SECRET ||
      `club-manager-payverify-vault:${fbConfig.projectId}:${fbConfig.firestoreDatabaseId}`;
    return crypto.createHash('sha256').update(material).digest();
  }

  function encryptPvField(fieldName: string, plaintext: string): { iv: string; tag: string; data: string; mask: string } {
    const key = crypto
      .createHash('sha256')
      .update(`${getPayVerifyVaultKey().toString('hex')}:payverify:${fieldName}`)
      .digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
      mask: maskKey(plaintext),
    };
  }

  function decryptPvField(
    fieldName: string,
    enc?: { iv: string; tag: string; data: string; mask: string },
  ): string {
    if (!enc?.iv || !enc?.tag || !enc?.data) return '';
    try {
      const key = crypto
        .createHash('sha256')
        .update(`${getPayVerifyVaultKey().toString('hex')}:payverify:${fieldName}`)
        .digest();
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(enc.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(enc.tag, 'base64'));
      return Buffer.concat([
        decipher.update(Buffer.from(enc.data, 'base64')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      return '';
    }
  }

  function readPayVerifyVault(): PayVerifyVaultData | null {
    try {
      if (!fs.existsSync(PAYVERIFY_VAULT_FILE)) return null;
      return JSON.parse(fs.readFileSync(PAYVERIFY_VAULT_FILE, 'utf8')) as PayVerifyVaultData;
    } catch {
      return null;
    }
  }

  function writePayVerifyVault(data: PayVerifyVaultData): void {
    fs.writeFileSync(PAYVERIFY_VAULT_FILE, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 });
  }

  function deletePayVerifyVault(): void {
    try {
      if (fs.existsSync(PAYVERIFY_VAULT_FILE)) {
        fs.unlinkSync(PAYVERIFY_VAULT_FILE);
      }
    } catch {
      // ignore missing file
    }
  }

  function isBlockedHostname(hostname: string): boolean {
    const h = hostname.toLowerCase().trim();
    if (!h) return true;
    if (
      h === 'localhost' ||
      h === '::1' ||
      h === '[::1]' ||
      h === '0.0.0.0' ||
      h.endsWith('.local') ||
      h.endsWith('.internal')
    ) {
      return true;
    }
    const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return true;
      }
    }
    return false;
  }

  function validateSafeGatewayBaseUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) {
      return { ok: false, error: 'API Base URL লিখুন।' };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, error: 'শুধু https:// বা http:// URL অনুমোদিত।' };
      }
      if (isBlockedHostname(parsed.hostname)) {
        return { ok: false, error: 'লোকাল বা প্রাইভেট ঠিকানা API Base URL হিসেবে ব্যবহার করা যাবে না।' };
      }
      return { ok: true, url: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') };
    } catch {
      return { ok: false, error: 'সঠিক API Base URL লিখুন (যেমন: https://api.payverify.bd)।' };
    }
  }

  interface EffectivePayVerifyConfig {
    source: 'vault' | 'env' | 'none';
    storeId: string;
    apiBaseUrl: string;
    storeApiKey: string;
    storeApiKeyMask: string;
    webhookSecret: string;
    webhookSecretMask: string;
    mode: 'test' | 'live';
    autoVerifyEnabled: boolean;
    connected: boolean;
    configured: boolean;
    webhookConfigured: boolean;
    lastTestOk: boolean;
    lastTestedAt: string | null;
    lastTestMessage: string;
    lastWebhookAt: string | null;
    lastEventId: string | null;
  }

  const processedPayVerifyEvents = new Set<string>();
  let lastPayVerifyWebhook: { at: string; eventId: string } | null = null;

  function getEffectivePayVerifyConfig(): EffectivePayVerifyConfig {
    const vault = readPayVerifyVault();
    if (vault) {
      const storeApiKey = decryptPvField('storeApiKey', vault.storeApiKeyEnc);
      const webhookSecret = decryptPvField('webhookSecret', vault.webhookSecretEnc);
      const apiBaseUrl = (vault.apiBaseUrl || '').trim().replace(/\/+$/, '');
      const configured = Boolean(apiBaseUrl && storeApiKey);
      const connected = Boolean(configured && vault.connected);
      return {
        source: 'vault',
        storeId: vault.storeId || '',
        apiBaseUrl,
        storeApiKey,
        storeApiKeyMask: vault.storeApiKeyEnc?.mask || (storeApiKey ? maskKey(storeApiKey) : ''),
        webhookSecret,
        webhookSecretMask: vault.webhookSecretEnc?.mask || (webhookSecret ? maskKey(webhookSecret) : ''),
        mode: vault.mode === 'test' ? 'test' : 'live',
        autoVerifyEnabled: Boolean(vault.autoVerifyEnabled),
        connected,
        configured,
        webhookConfigured: Boolean(webhookSecret),
        lastTestOk: Boolean(vault.lastTestOk),
        lastTestedAt: vault.lastTestedAt || null,
        lastTestMessage: vault.lastTestMessage || '',
        lastWebhookAt: lastPayVerifyWebhook?.at || vault.lastWebhookAt || null,
        lastEventId: lastPayVerifyWebhook?.eventId || vault.lastEventId || null,
      };
    }

    const envBase = (process.env.PAYVERIFY_API_BASE || '').trim().replace(/\/+$/, '');
    const envKey = (process.env.PAYVERIFY_STORE_KEY || '').trim();
    const envSecret = (process.env.PAYVERIFY_WEBHOOK_SECRET || '').trim();
    const envStoreId = (process.env.PAYVERIFY_STORE_ID || '').trim();
    const envConfigured = Boolean(envBase && envKey);
    if (envConfigured || envSecret) {
      return {
        source: 'env',
        storeId: envStoreId,
        apiBaseUrl: envBase,
        storeApiKey: envKey,
        storeApiKeyMask: envKey ? maskKey(envKey) : '',
        webhookSecret: envSecret,
        webhookSecretMask: envSecret ? maskKey(envSecret) : '',
        mode: 'live',
        autoVerifyEnabled: envConfigured,
        connected: envConfigured,
        configured: envConfigured,
        webhookConfigured: Boolean(envSecret),
        lastTestOk: envConfigured,
        lastTestedAt: null,
        lastTestMessage: '',
        lastWebhookAt: lastPayVerifyWebhook?.at || null,
        lastEventId: lastPayVerifyWebhook?.eventId || null,
      };
    }

    return {
      source: 'none',
      storeId: '',
      apiBaseUrl: '',
      storeApiKey: '',
      storeApiKeyMask: '',
      webhookSecret: '',
      webhookSecretMask: '',
      mode: 'live',
      autoVerifyEnabled: false,
      connected: false,
      configured: false,
      webhookConfigured: false,
      lastTestOk: false,
      lastTestedAt: null,
      lastTestMessage: '',
      lastWebhookAt: lastPayVerifyWebhook?.at || null,
      lastEventId: lastPayVerifyWebhook?.eventId || null,
    };
  }

  function recordPayVerifyWebhookMeta(eventId: string): string {
    const at = new Date().toISOString();
    lastPayVerifyWebhook = { at, eventId };
    const vault = readPayVerifyVault();
    if (vault) {
      writePayVerifyVault({ ...vault, lastWebhookAt: at, lastEventId: eventId });
    }
    return at;
  }

  async function probePayVerifyGateway(params: {
    apiBaseUrl: string;
    storeApiKey: string;
    storeId: string;
  }): Promise<{ ok: boolean; status: number; message: string }> {
    const checked = validateSafeGatewayBaseUrl(params.apiBaseUrl);
    if (!checked.ok) {
      return { ok: false, status: 0, message: checked.error };
    }
    if (!params.storeApiKey.trim()) {
      return { ok: false, status: 0, message: 'Store API Key লিখুন।' };
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${params.storeApiKey.trim()}`,
      Accept: 'application/json',
    };
    if (params.storeId.trim()) {
      headers['X-Store-Id'] = params.storeId.trim();
    }
    const paths = ['/api/v1/store', '/api/v1/health'];
    let lastStatus = 0;
    for (const p of paths) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(`${checked.url}${p}`, {
          method: 'GET',
          headers,
          redirect: 'manual',
          signal: controller.signal,
        });
        lastStatus = res.status;
        if (res.ok) {
          return { ok: true, status: res.status, message: 'PayVerify সার্ভারের সাথে সংযোগ সফল হয়েছে।' };
        }
        if (res.status === 401 || res.status === 403) {
          return { ok: false, status: res.status, message: 'Store API Key বা Store ID সঠিক নয়।' };
        }
        if (res.status !== 404) {
          return { ok: false, status: res.status, message: `গেটওয়ে থেকে ত্রুটি এসেছে (HTTP ${res.status})।` };
        }
      } catch {
        return { ok: false, status: 0, message: 'PayVerify সার্ভারের সাথে সংযোগ করা যায়নি। URL ও নেটওয়ার্ক পরীক্ষা করুন।' };
      } finally {
        clearTimeout(timer);
      }
    }
    return {
      ok: false,
      status: lastStatus,
      message: lastStatus ? `গেটওয়ে এন্ডপয়েন্ট পাওয়া যায়নি (HTTP ${lastStatus})।` : 'সংযোগ ব্যর্থ হয়েছে।',
    };
  }

  function buildPublicPayVerifyStatus(cfg: EffectivePayVerifyConfig) {
    return {
      configured: cfg.configured,
      connected: cfg.connected,
      autoVerifyEnabled: cfg.autoVerifyEnabled,
      mode: cfg.mode,
      webhookConfigured: cfg.webhookConfigured,
      webhookUrl: PAYVERIFY_CANONICAL_WEBHOOK_URL,
      lastWebhookAt: cfg.lastWebhookAt,
      lastEventId: cfg.lastEventId,
      lastTestedAt: cfg.lastTestedAt,
    };
  }

  function buildAdminPayVerifyConfigResponse(cfg: EffectivePayVerifyConfig) {
    return {
      ...buildPublicPayVerifyStatus(cfg),
      source: cfg.source,
      storeId: cfg.storeId,
      apiBaseUrl: cfg.apiBaseUrl,
      hasStoreApiKey: Boolean(cfg.storeApiKey),
      storeApiKeyMask: cfg.storeApiKeyMask,
      hasWebhookSecret: Boolean(cfg.webhookSecret),
      webhookSecretMask: cfg.webhookSecretMask,
      lastTestOk: cfg.lastTestOk,
      lastTestMessage: cfg.lastTestMessage,
    };
  }

  const PLAN_PRICE_MAP: Record<string, { name: string; monthly: number; yearly: number }> = {
    starter: { name: 'Starter', monthly: 199, yearly: 1990 },
    standard: { name: 'Standard', monthly: 399, yearly: 3990 },
    vip: { name: 'VIP', monthly: 699, yearly: 6990 },
  };
  const pendingBillingSessions = new Map<
    string,
    {
      sessionId: string;
      clubId: string;
      planId: string;
      billingCycle: 'monthly' | 'yearly';
      originalAmount: number;
      discountAmount: number;
      amount: number;
      couponId?: string;
      couponCode?: string;
      status: 'pending' | 'confirmed' | 'cancelled';
      createdAt: number;
    }
  >();

  app.get('/api/billing/payverify-status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildPublicPayVerifyStatus(getEffectivePayVerifyConfig()));
  });

  app.get('/api/billing/payverify-config', async (req: Request, res: Response) => {
    const admin = await verifySuperAdminCaller(req);
    if (!admin || !['super_admin', 'admin', 'finance'].includes(admin.role)) {
      res.status(403).json({ error: 'শুধু সুপার অ্যাডমিন পেমেন্ট গেটওয়ে কনফিগারেশন দেখতে পারবেন।' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildAdminPayVerifyConfigResponse(getEffectivePayVerifyConfig()));
  });

  app.post('/api/billing/payverify-config', async (req: Request, res: Response) => {
    const admin = await verifySuperAdminCaller(req);
    if (!admin || !['super_admin', 'admin', 'finance'].includes(admin.role)) {
      res.status(403).json({ error: 'শুধু সুপার অ্যাডমিন পেমেন্ট গেটওয়ে সেটিংস পরিবর্তন করতে পারবেন।' });
      return;
    }

    const existing = readPayVerifyVault();
    const storeId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim().slice(0, 120) : (existing?.storeId || '');
    const rawBaseUrl = typeof req.body?.apiBaseUrl === 'string' ? req.body.apiBaseUrl.trim() : (existing?.apiBaseUrl || '');
    const rawApiKey = typeof req.body?.storeApiKey === 'string' ? req.body.storeApiKey.trim() : '';
    const rawWebhookSecret = typeof req.body?.webhookSecret === 'string' ? req.body.webhookSecret.trim() : '';
    const mode: 'test' | 'live' = req.body?.mode === 'test' ? 'test' : 'live';
    const autoVerifyEnabled = Boolean(req.body?.autoVerifyEnabled);
    const clearStoreApiKey = Boolean(req.body?.clearStoreApiKey);
    const clearWebhookSecret = Boolean(req.body?.clearWebhookSecret);

    let normalizedBaseUrl = '';
    if (rawBaseUrl) {
      const checked = validateSafeGatewayBaseUrl(rawBaseUrl);
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      normalizedBaseUrl = checked.url;
    }
    if (rawApiKey && (rawApiKey.length < 6 || rawApiKey.length > 300)) {
      res.status(400).json({ error: 'সঠিক Store API Key লিখুন।' });
      return;
    }
    if (rawWebhookSecret && (rawWebhookSecret.length < 6 || rawWebhookSecret.length > 300)) {
      res.status(400).json({ error: 'সঠিক Webhook Secret লিখুন।' });
      return;
    }

    const nextApiKeyEnc = clearStoreApiKey
      ? undefined
      : rawApiKey
        ? encryptPvField('storeApiKey', rawApiKey)
        : existing?.storeApiKeyEnc;
    const nextWebhookEnc = clearWebhookSecret
      ? undefined
      : rawWebhookSecret
        ? encryptPvField('webhookSecret', rawWebhookSecret)
        : existing?.webhookSecretEnc;

    const credsChanged =
      Boolean(rawApiKey) ||
      clearStoreApiKey ||
      storeId !== (existing?.storeId || '') ||
      normalizedBaseUrl !== (existing?.apiBaseUrl || '');

    const hasCreds = Boolean(normalizedBaseUrl && nextApiKeyEnc);
    let connected = hasCreds && !credsChanged ? Boolean(existing?.connected) : false;
    let lastTestOk = hasCreds && !credsChanged ? Boolean(existing?.lastTestOk) : false;
    let lastTestedAt = hasCreds && !credsChanged ? existing?.lastTestedAt || null : null;
    let lastTestMessage = hasCreds && !credsChanged ? existing?.lastTestMessage || '' : '';

    // Optionally run test automatically only when client asks (`runTest: true`) and creds exist
    if (req.body?.runTest && hasCreds) {
      const resolvedKey = rawApiKey || decryptPvField('storeApiKey', nextApiKeyEnc);
      const probe = await probePayVerifyGateway({
        apiBaseUrl: normalizedBaseUrl,
        storeApiKey: resolvedKey,
        storeId,
      });
      connected = probe.ok;
      lastTestOk = probe.ok;
      lastTestedAt = new Date().toISOString();
      lastTestMessage = probe.message;
    }

    const nextVault: PayVerifyVaultData = {
      storeId,
      apiBaseUrl: normalizedBaseUrl,
      ...(nextApiKeyEnc ? { storeApiKeyEnc: nextApiKeyEnc } : {}),
      ...(nextWebhookEnc ? { webhookSecretEnc: nextWebhookEnc } : {}),
      mode,
      autoVerifyEnabled: connected ? autoVerifyEnabled : autoVerifyEnabled && hasCreds,
      connected,
      lastTestOk,
      lastTestedAt,
      lastTestMessage,
      lastWebhookAt: existing?.lastWebhookAt || lastPayVerifyWebhook?.at || null,
      lastEventId: existing?.lastEventId || lastPayVerifyWebhook?.eventId || null,
      updatedAt: new Date().toISOString(),
    };

    try {
      writePayVerifyVault(nextVault);
      res.json({
        ok: true,
        ...buildAdminPayVerifyConfigResponse(getEffectivePayVerifyConfig()),
      });
    } catch {
      res.status(500).json({ error: 'সার্ভারে PayVerify কনফিগারেশন সংরক্ষণ করা যায়নি।' });
    }
  });

  app.post('/api/billing/payverify-test', async (req: Request, res: Response) => {
    const admin = await verifySuperAdminCaller(req);
    if (!admin || !['super_admin', 'admin', 'finance'].includes(admin.role)) {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }

    const current = getEffectivePayVerifyConfig();
    const sentBase = typeof req.body?.apiBaseUrl === 'string' ? req.body.apiBaseUrl.trim().replace(/\/+$/, '') : '';
    const sentStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim().slice(0, 120) : '';
    const sentApiKey = typeof req.body?.storeApiKey === 'string' ? req.body.storeApiKey.trim() : '';

    const rawBaseUrl = sentBase || current.apiBaseUrl;
    const rawStoreId = sentStoreId || current.storeId;
    const rawApiKey = sentApiKey || current.storeApiKey;
    const testingDraftDiff =
      Boolean(sentApiKey) ||
      (Boolean(sentBase) && sentBase !== current.apiBaseUrl) ||
      (Boolean(sentStoreId) && sentStoreId !== current.storeId);

    const probe = await probePayVerifyGateway({
      apiBaseUrl: rawBaseUrl,
      storeApiKey: rawApiKey,
      storeId: rawStoreId,
    });

    const testedAt = new Date().toISOString();
    const existing = readPayVerifyVault();
    if (probe.ok) {
      const checkedBase = validateSafeGatewayBaseUrl(rawBaseUrl);
      writePayVerifyVault({
        storeId: rawStoreId.slice(0, 120),
        apiBaseUrl: checkedBase.ok ? checkedBase.url : rawBaseUrl.replace(/\/+$/, ''),
        storeApiKeyEnc: sentApiKey ? encryptPvField('storeApiKey', sentApiKey) : existing?.storeApiKeyEnc,
        webhookSecretEnc: existing?.webhookSecretEnc,
        mode: req.body?.mode === 'test' ? 'test' : existing?.mode || 'live',
        autoVerifyEnabled:
          typeof req.body?.autoVerifyEnabled === 'boolean'
            ? req.body.autoVerifyEnabled
            : Boolean(existing?.autoVerifyEnabled),
        connected: true,
        lastTestOk: true,
        lastTestedAt: testedAt,
        lastTestMessage: probe.message,
        lastWebhookAt: existing?.lastWebhookAt || lastPayVerifyWebhook?.at || null,
        lastEventId: existing?.lastEventId || lastPayVerifyWebhook?.eventId || null,
        updatedAt: testedAt,
      });
    } else if (existing && !testingDraftDiff) {
      writePayVerifyVault({
        ...existing,
        connected: false,
        lastTestOk: false,
        lastTestedAt: testedAt,
        lastTestMessage: probe.message,
        updatedAt: testedAt,
      });
    }

    res.status(probe.ok ? 200 : 400).json({
      ok: probe.ok,
      message: probe.message,
      statusCode: probe.status,
      ...buildAdminPayVerifyConfigResponse(getEffectivePayVerifyConfig()),
    });
  });

  app.post('/api/billing/payverify-test-webhook', async (req: Request, res: Response) => {
    const admin = await verifySuperAdminCaller(req);
    if (!admin || !['super_admin', 'admin', 'finance'].includes(admin.role)) {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }

    const current = getEffectivePayVerifyConfig();
    const rawSecret = typeof req.body?.webhookSecret === 'string' && req.body.webhookSecret.trim()
      ? req.body.webhookSecret.trim()
      : current.webhookSecret;
    if (!rawSecret) {
      res.status(400).json({ error: 'প্রথমে Webhook Secret সংরক্ষণ করুন।' });
      return;
    }

    const eventId = `test_${crypto.randomBytes(6).toString('hex')}`;
    const payload = JSON.stringify({
      event: 'payment.test',
      id: eventId,
      mode: current.mode,
      timestamp: new Date().toISOString(),
    });
    const sig = crypto.createHmac('sha256', rawSecret).update(payload).digest('hex');
    const verifiedSig = crypto.createHmac('sha256', rawSecret).update(payload).digest('hex');
    const valid = crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(verifiedSig, 'hex'));
    if (!valid) {
      res.status(500).json({ error: 'Webhook সিগনেচার যাচাই ব্যর্থ হয়েছে।' });
      return;
    }
    recordPayVerifyWebhookMeta(eventId);
    res.json({
      ok: true,
      eventId,
      message: 'টেস্ট Webhook সিগনেচার যাচাই সফল হয়েছে।',
      ...buildAdminPayVerifyConfigResponse(getEffectivePayVerifyConfig()),
    });
  });

  app.post('/api/billing/payverify-disconnect', async (req: Request, res: Response) => {
    const admin = await verifySuperAdminCaller(req);
    if (!admin || !['super_admin', 'admin', 'finance'].includes(admin.role)) {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    deletePayVerifyVault();
    lastPayVerifyWebhook = null;
    res.json({
      ok: true,
      message: 'PayVerify সংযোগ বিচ্ছিন্ন করা হয়েছে।',
      ...buildAdminPayVerifyConfigResponse(getEffectivePayVerifyConfig()),
    });
  });

  app.post('/api/billing/checkout', async (req: Request, res: Response) => {
    const clubId = typeof req.body?.clubId === 'string' ? req.body.clubId.trim() : '';
    const planId = typeof req.body?.planId === 'string' ? req.body.planId.trim().toLowerCase() : '';
    const billingCycle = req.body?.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const rawCouponCode = typeof req.body?.couponCode === 'string' ? req.body.couponCode.trim().toUpperCase() : '';
    if (!isValidClubIdParam(clubId)) {
      res.status(400).json({ error: 'অবৈধ ক্লাব আইডি।' });
      return;
    }
    if (clubId === OWNER_CLUB_ID) {
      res.status(400).json({ error: 'মালিকের নিজস্ব ক্লাব আজীবন ফ্রি — পেমেন্ট প্রয়োজন নেই।' });
      return;
    }
    const caller = await verifyClubPresident(req, clubId);
    if (!caller) {
      res.status(403).json({ error: 'শুধু ক্লাবের সভাপতি সাবস্ক্রিপশন পেমেন্ট শুরু করতে পারবেন।' });
      return;
    }

    // Master Sell Switch check: block checkout while platform selling is OFF
    try {
      const sUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId,
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformSettings/public`;
      const sRes = await fetch(sUrl);
      if (sRes.ok) {
        const sData = (await sRes.json()) as { fields?: Record<string, unknown> };
        if (!fsBool(sData.fields?.sellModeEnabled, false)) {
          res.status(400).json({ error: 'বর্তমানে বিক্রি বন্ধ আছে — অ্যাপ এখন সবার জন্য ফ্রি ও উন্মুক্ত।' });
          return;
        }
      }
    } catch {
      // non-blocking fallback if settings unavailable
    }

    // Recompute authoritative price from plan catalog (never trust client amount!)
    let planInfo = PLAN_PRICE_MAP[planId];
    try {
      const pUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId,
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/plans/${encodeURIComponent(planId)}`;
      const pRes = await fetch(pUrl);
      if (pRes.ok) {
        const pData = (await pRes.json()) as { fields?: Record<string, { integerValue?: string; doubleValue?: number; stringValue?: string; booleanValue?: boolean }> };
        const fields = pData.fields || {};
        if (fsBool(fields.archived, false) || !fsBool(fields.sellEnabled, fsBool(fields.isActive, true))) {
          res.status(400).json({ error: 'নির্বাচিত প্ল্যানটি বর্তমানে বিক্রির জন্য চালু নেই।' });
          return;
        }
        const monthly = Number(fields.monthlyPrice?.integerValue ?? fields.monthlyPrice?.doubleValue ?? 0);
        const yearly = Number(fields.yearlyPrice?.integerValue ?? fields.yearlyPrice?.doubleValue ?? 0);
        const name = fields.name?.stringValue || planInfo?.name || planId;
        if (monthly > 0 && yearly > 0) {
          planInfo = { name, monthly, yearly };
        }
      }
    } catch {
      // fallback to catalog defaults
    }
    if (!planInfo) {
      res.status(400).json({ error: 'নির্বাচিত প্ল্যানটি সঠিক নয়।' });
      return;
    }

    const originalAmount = billingCycle === 'yearly' ? planInfo.yearly : planInfo.monthly;
    let discountAmount = 0;
    let finalAmount = originalAmount;
    let appliedCouponId = '';
    let appliedCouponCode = '';

    if (rawCouponCode) {
      try {
        const cUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          fbConfig.projectId,
        )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformCoupons?pageSize=200`;
        const cRes = await fetch(cUrl, {
          headers: { Authorization: `Bearer ${caller.idToken}` },
        });
        if (cRes.ok) {
          const cJson = (await cRes.json()) as {
            documents?: Array<{ fields?: Record<string, { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean }> }>;
          };
          const matched = (cJson.documents || []).find(
            (docItem) =>
              fsString(docItem.fields?.code).toUpperCase() === rawCouponCode &&
              !fsBool(docItem.fields?.archived, false),
          );
          if (!matched?.fields) {
            res.status(400).json({ error: 'কুপন কোডটি সঠিক নয়।' });
            return;
          }
          const cf = matched.fields;
          const active = fsBool(cf.active, false);
          const expiresAt = fsString(cf.expiresAt);
          const maxUses = Number(cf.maxUses?.integerValue ?? cf.maxUses?.doubleValue ?? 0);
          const usedCount = Number(cf.usedCount?.integerValue ?? cf.usedCount?.doubleValue ?? 0);
          const cPlanId = fsString(cf.planId);
          const minAmt = Number(cf.minAmount?.integerValue ?? cf.minAmount?.doubleValue ?? 0);
          const dType = fsString(cf.discountType) || 'percent';
          const dVal = Number(cf.discountValue?.integerValue ?? cf.discountValue?.doubleValue ?? 0);
          const todayIso = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);

          if (!active) {
            res.status(400).json({ error: 'এই কুপন কোডটি বর্তমানে বন্ধ আছে।' });
            return;
          }
          if (expiresAt && expiresAt < todayIso) {
            res.status(400).json({ error: 'এই কুপন কোডটির মেয়াদ শেষ হয়ে গেছে।' });
            return;
          }
          if (maxUses > 0 && usedCount >= maxUses) {
            res.status(400).json({ error: 'এই কুপনের ব্যবহার সীমা পূর্ণ হয়েছে।' });
            return;
          }
          if (cPlanId && cPlanId !== planId) {
            res.status(400).json({ error: 'এই কুপনটি নির্বাচিত প্ল্যানের জন্য প্রযোজ্য নয়।' });
            return;
          }
          if (minAmt > 0 && originalAmount < minAmt) {
            res.status(400).json({ error: `ন্যূনতম ৳${minAmt} মূল্যের প্যাকেজে কুপনটি প্রযোজ্য।` });
            return;
          }

          const rawDisc = dType === 'percent' ? Math.round((originalAmount * dVal) / 100) : Math.round(dVal);
          discountAmount = Math.max(0, Math.min(originalAmount, rawDisc));
          finalAmount = Math.max(0, originalAmount - discountAmount);
          appliedCouponId = fsString(cf.id);
          appliedCouponCode = rawCouponCode;
        }
      } catch {
        // non-blocking fallback if coupon fetch fails
      }
    }

    const pvCfg = getEffectivePayVerifyConfig();
    const sessionId = `pv_${crypto.randomBytes(12).toString('hex')}`;

    pendingBillingSessions.set(sessionId, {
      sessionId,
      clubId,
      planId,
      billingCycle,
      originalAmount,
      discountAmount,
      amount: finalAmount,
      couponId: appliedCouponId || undefined,
      couponCode: appliedCouponCode || undefined,
      status: 'pending',
      createdAt: Date.now(),
    });

    if (!pvCfg.connected || !pvCfg.autoVerifyEnabled || !pvCfg.apiBaseUrl || !pvCfg.storeApiKey) {
      res.status(200).json({
        ok: true,
        configured: false,
        sessionId,
        amount: finalAmount,
        originalAmount,
        discountAmount,
        couponCode: appliedCouponCode || undefined,
        currency: 'BDT',
        planName: planInfo.name,
        billingCycle,
        message: 'PayVerify স্বয়ংক্রিয় পেমেন্ট এখন চালু নেই। ম্যানুয়াল নম্বর ব্যবহার করে TrxID জমা দিন।',
      });
      return;
    }

    const safeBase = validateSafeGatewayBaseUrl(pvCfg.apiBaseUrl);
    if (!safeBase.ok) {
      pendingBillingSessions.delete(sessionId);
      res.status(502).json({ error: safeBase.error });
      return;
    }

    try {
      const origin = (process.env.APP_URL || '').replace(/\/+$/, '');
      const headers: Record<string, string> = {
        Authorization: `Bearer ${pvCfg.storeApiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (pvCfg.storeId) headers['X-Store-Id'] = pvCfg.storeId;

      const pvRes = await fetch(`${safeBase.url}/api/v1/checkout`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          reference_id: sessionId,
          store_id: pvCfg.storeId || undefined,
          mode: pvCfg.mode,
          amount: finalAmount,
          currency: 'BDT',
          description: `${planInfo.name} (${billingCycle === 'yearly' ? 'বার্ষিক' : 'মাসিক'})`,
          metadata: {
            clubId,
            planId,
            billingCycle,
            presidentUid: caller.uid,
            originalAmount,
            discountAmount,
            couponCode: appliedCouponCode,
          },
          success_url: origin ? `${origin}/club-app?billing=return&session=${sessionId}` : undefined,
          cancel_url: origin ? `${origin}/club-app?billing=cancel&session=${sessionId}` : undefined,
          webhook_url: PAYVERIFY_CANONICAL_WEBHOOK_URL,
        }),
      });
      const pvData = (await pvRes.json().catch(() => ({}))) as {
        checkout_url?: string;
        payment_url?: string;
        url?: string;
        message?: string;
      };
      const checkoutUrl = pvData.checkout_url || pvData.payment_url || pvData.url || '';
      if (!pvRes.ok || !checkoutUrl) {
        pendingBillingSessions.delete(sessionId);
        res.status(502).json({
          error: pvData.message || 'PayVerify পেমেন্ট সেশন তৈরি করা যায়নি। পরে আবার চেষ্টা করুন।',
        });
        return;
      }
      res.json({
        ok: true,
        configured: true,
        sessionId,
        checkoutUrl,
        amount: finalAmount,
        originalAmount,
        discountAmount,
        couponCode: appliedCouponCode || undefined,
        currency: 'BDT',
        planName: planInfo.name,
        billingCycle,
      });
    } catch {
      pendingBillingSessions.delete(sessionId);
      res.status(502).json({ error: 'PayVerify সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' });
    }
  });

  app.post('/api/billing/cancel', async (req: Request, res: Response) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const session = pendingBillingSessions.get(sessionId);
    if (!session) {
      res.json({ ok: true, status: 'cancelled' });
      return;
    }
    const caller = await verifyClubPresident(req, session.clubId);
    if (!caller) {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    if (session.status === 'pending') {
      session.status = 'cancelled';
      pendingBillingSessions.set(sessionId, session);
    }
    res.json({ ok: true, sessionId, status: session.status });
  });

  const pendingDuesSessions = new Map<
    string,
    {
      sessionId: string;
      ownerUid: string;
      memberId: string;
      memberName: string;
      month: string;
      amount: number;
      fundId: string;
      status: 'pending' | 'confirmed' | 'cancelled';
      createdAt: number;
    }
  >();

  app.post('/api/dues/checkout', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== 'approved') {
      res.status(401).json({ error: 'অনলাইনে চাঁদা দিতে অনুমোদিত অ্যাকাউন্টে লগইন করুন।' });
      return;
    }
    const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId.trim() : '';
    const memberName = typeof req.body?.memberName === 'string' ? req.body.memberName.trim().slice(0, 120) : caller.name;
    const month = typeof req.body?.month === 'string' ? req.body.month.trim() : '';
    const fundId = typeof req.body?.fundId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(req.body.fundId.trim())
      ? req.body.fundId.trim()
      : 'main';
    const amount = Number(req.body?.amount);

    if (!memberId || !/^\d{4}-\d{2}$/.test(month) || !Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      res.status(400).json({ error: 'চাঁদার তথ্য সঠিক নয়।' });
      return;
    }

    const pvCfg = getEffectivePayVerifyConfig();
    const sessionId = `dues_${crypto.randomBytes(12).toString('hex')}`;

    pendingDuesSessions.set(sessionId, {
      sessionId,
      ownerUid: caller.uid,
      memberId,
      memberName,
      month,
      amount: Math.round(amount),
      fundId,
      status: 'pending',
      createdAt: Date.now(),
    });

    if (!pvCfg.connected || !pvCfg.autoVerifyEnabled || !pvCfg.apiBaseUrl || !pvCfg.storeApiKey) {
      res.status(200).json({
        ok: true,
        configured: false,
        sessionId,
        amount: Math.round(amount),
        currency: 'BDT',
        month,
        message: 'PayVerify অনলাইন গেটওয়ে এখন চালু নেই। আপাতত বিকাশ/নগদ/ক্যাশ-এ ক্যাশিয়ারের মাধ্যমে পরিশোধ করুন।',
      });
      return;
    }

    const safeBase = validateSafeGatewayBaseUrl(pvCfg.apiBaseUrl);
    if (!safeBase.ok) {
      pendingDuesSessions.delete(sessionId);
      res.status(502).json({ error: safeBase.error });
      return;
    }

    try {
      const origin = (process.env.APP_URL || '').replace(/\/+$/, '');
      const headers: Record<string, string> = {
        Authorization: `Bearer ${pvCfg.storeApiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (pvCfg.storeId) headers['X-Store-Id'] = pvCfg.storeId;

      const pvRes = await fetch(`${safeBase.url}/api/v1/checkout`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          reference_id: sessionId,
          store_id: pvCfg.storeId || undefined,
          mode: pvCfg.mode,
          amount: Math.round(amount),
          currency: 'BDT',
          description: `মাসিক চাঁদা (${month}) — ${memberName}`,
          metadata: { kind: 'dues', memberId, month, fundId, payerUid: caller.uid },
          success_url: origin ? `${origin}/finance/dues?dues=return&session=${sessionId}` : undefined,
          cancel_url: origin ? `${origin}/finance/dues?dues=cancel&session=${sessionId}` : undefined,
          webhook_url: PAYVERIFY_CANONICAL_WEBHOOK_URL,
        }),
      });
      const pvData = (await pvRes.json().catch(() => ({}))) as {
        checkout_url?: string;
        payment_url?: string;
        url?: string;
        message?: string;
      };
      const checkoutUrl = pvData.checkout_url || pvData.payment_url || pvData.url || '';
      if (!pvRes.ok || !checkoutUrl) {
        pendingDuesSessions.delete(sessionId);
        res.status(502).json({
          error: pvData.message || 'PayVerify পেমেন্ট সেশন তৈরি করা যায়নি।',
        });
        return;
      }
      res.json({
        ok: true,
        configured: true,
        sessionId,
        checkoutUrl,
        amount: Math.round(amount),
        currency: 'BDT',
        month,
      });
    } catch {
      pendingDuesSessions.delete(sessionId);
      res.status(502).json({ error: 'PayVerify সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' });
    }
  });

  app.post('/api/dues/cancel', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'লগইন প্রয়োজন।' });
      return;
    }
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const session = pendingDuesSessions.get(sessionId);
    if (session && session.ownerUid !== caller.uid) {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    if (session && session.status === 'pending') {
      session.status = 'cancelled';
      pendingDuesSessions.set(sessionId, session);
    }
    res.json({ ok: true, sessionId, status: session?.status || 'cancelled' });
  });

  app.get('/api/dues/session/:sessionId', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'লগইন প্রয়োজন।' });
      return;
    }
    const sessionId = String(req.params.sessionId || '').trim();
    const session = pendingDuesSessions.get(sessionId);
    if (!session) {
      res.status(404).json({ error: 'পেমেন্ট সেশন পাওয়া যায়নি।' });
      return;
    }
    if (session.ownerUid !== caller.uid && !COMMITTEE_ROLES.has(caller.role)) {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    res.json({ ok: true, session });
  });

  const handlePayVerifyWebhook = (req: Request, res: Response) => {
    const secret = getEffectivePayVerifyConfig().webhookSecret;
    if (!secret) {
      res.status(503).json({ error: 'Webhook secret not configured' });
      return;
    }
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const providedSig = String(
      req.headers['x-payverify-signature'] || req.headers['x-webhook-signature'] || '',
    )
      .trim()
      .replace(/^sha256=/, '');

    if (!rawBody || !providedSig) {
      res.status(401).json({ error: 'Missing signature' });
      return;
    }
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const a = Buffer.from(providedSig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    const eventType = String(req.body?.event || req.body?.type || '').trim();
    const eventId = String(req.body?.id || req.body?.event_id || req.body?.reference_id || '').trim();
    if (eventType === 'payment.test') {
      recordPayVerifyWebhookMeta(eventId || `test_${Date.now()}`);
      res.json({ received: true, test: true });
      return;
    }
    if (eventType !== 'payment.confirmed') {
      res.json({ received: true, ignored: true });
      return;
    }
    if (!eventId || processedPayVerifyEvents.has(eventId)) {
      // Idempotent ACK — never activate or credit twice!
      res.json({ received: true, deduplicated: true });
      return;
    }
    processedPayVerifyEvents.add(eventId);
    recordPayVerifyWebhookMeta(eventId);

    const refId = String(req.body?.reference_id || req.body?.data?.reference_id || '').trim();
    const billingSession = pendingBillingSessions.get(refId);
    if (billingSession && billingSession.status === 'pending') {
      billingSession.status = 'confirmed';
      pendingBillingSessions.set(refId, billingSession);
    }
    const duesSession = pendingDuesSessions.get(refId);
    if (duesSession && duesSession.status === 'pending') {
      duesSession.status = 'confirmed';
      pendingDuesSessions.set(refId, duesSession);
    }

    res.json({
      received: true,
      activated: Boolean(billingSession || duesSession),
      kind: duesSession ? 'dues' : billingSession ? 'billing' : 'unknown',
      eventId,
    });
  };

  app.post('/api/payverify-webhook', handlePayVerifyWebhook);
  app.post('/api/webhooks/payverify', handlePayVerifyWebhook);

  // =========================================================================
  // PUBLIC SEO, SITEMAP, ROBOTS, OG IMAGE & FAVICON ENDPOINTS
  // =========================================================================
  interface PublicSeoCache {
    fetchedAt: number;
    appName: string;
    seoTitle: string;
    seoDescription: string;
    seoKeywords: string;
    canonicalUrl: string;
    ogTitle: string;
    ogDescription: string;
    hasOgImage: boolean;
    hasFavicon: boolean;
    landingEnabled: boolean;
  }
  let seoCache: PublicSeoCache | null = null;
  let seoSlugsCache: { fetchedAt: number; slugs: string[] } | null = null;
  const imageBlobCache = new Map<string, { fetchedAt: number; mime: string; buf: Buffer }>();

  function escapeHtmlAttr(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function getRequestOrigin(req: Request): string {
    const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && envUrl.startsWith('http')) return envUrl;
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
    return `${proto}://${host}`;
  }

  async function fetchPublicSeoSettings(): Promise<PublicSeoCache> {
    if (seoCache && Date.now() - seoCache.fetchedAt < 15000) {
      return seoCache;
    }
    const defaults: PublicSeoCache = {
      fetchedAt: Date.now(),
      appName: 'Club Manager',
      seoTitle: 'Club Manager — বাংলাদেশের ক্লাব ও সংগঠন ব্যবস্থাপনা অ্যাপ',
      seoDescription:
        'যেকোনো ক্লাব বা সংগঠনের সদস্য তালিকা, মাসিক চাঁদা, তহবিল হিসাব, নোটিশ, খেলাধুলা, টুর্নামেন্ট ও চ্যাট পরিচালনা করুন এক নিরাপদ অ্যাপে।',
      seoKeywords:
        'club manager bangladesh, ক্লাব ম্যানেজার, ক্লাব হিসাব অ্যাপ, সদস্য তালিকা, চাঁদা ব্যবস্থাপনা',
      canonicalUrl: '',
      ogTitle: '',
      ogDescription: '',
      hasOgImage: false,
      hasFavicon: false,
      landingEnabled: true,
    };
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId,
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformSettings/public`;
      const res = await fetch(url);
      if (!res.ok) {
        seoCache = defaults;
        return defaults;
      }
      const data = (await res.json()) as { fields?: Record<string, unknown> };
      const f = data.fields || {};
      const appName = fsString(f.appName) || defaults.appName;
      const seoTitle = fsString(f.seoTitle) || `${appName} — বাংলাদেশের ক্লাব ও সংগঠন ব্যবস্থাপনা অ্যাপ`;
      const seoDescription = fsString(f.seoDescription) || fsString(f.tagline) || defaults.seoDescription;
      seoCache = {
        fetchedAt: Date.now(),
        appName,
        seoTitle,
        seoDescription,
        seoKeywords: fsString(f.seoKeywords) || defaults.seoKeywords,
        canonicalUrl: fsString(f.canonicalUrl),
        ogTitle: fsString(f.ogTitle) || seoTitle,
        ogDescription: fsString(f.ogDescription) || seoDescription,
        hasOgImage: fsBool(f.hasOgImage, false),
        hasFavicon: fsBool(f.hasFavicon, false),
        landingEnabled: fsBool(f.landingEnabled, true),
      };
      return seoCache;
    } catch {
      return defaults;
    }
  }

  async function fetchPublicImageDoc(docId: 'ogImage' | 'favicon' | 'logo'): Promise<{ mime: string; buf: Buffer } | null> {
    const cached = imageBlobCache.get(docId);
    if (cached && Date.now() - cached.fetchedAt < 30000) {
      return { mime: cached.mime, buf: cached.buf };
    }
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId,
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformSettings/${docId}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = (await res.json()) as { fields?: Record<string, unknown> };
      const dataUrl = fsString(data.fields?.dataUrl);
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) return null;
      const entry = {
        fetchedAt: Date.now(),
        mime: match[1],
        buf: Buffer.from(match[2], 'base64'),
      };
      imageBlobCache.set(docId, entry);
      return { mime: entry.mime, buf: entry.buf };
    } catch {
      return null;
    }
  }

  async function fetchPublicClubSlugs(): Promise<string[]> {
    if (seoSlugsCache && Date.now() - seoSlugsCache.fetchedAt < 60000) {
      return seoSlugsCache.slugs;
    }
    const slugs = new Set<string>(['banbaria']);
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId,
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/clubSlugs?pageSize=200`;
      const res = await fetch(url);
      if (res.ok) {
        const data = (await res.json()) as {
          documents?: Array<{ name?: string; fields?: Record<string, unknown> }>;
        };
        for (const doc of data.documents || []) {
          const active = fsBool(doc.fields?.active, true);
          const slug = fsString(doc.fields?.slug) || String(doc.name || '').split('/').pop() || '';
          if (active && /^[a-z0-9-]{2,60}$/.test(slug)) {
            slugs.add(slug);
          }
        }
      }
    } catch {
      // keep owner club slug fallback
    }
    const list = [...slugs];
    seoSlugsCache = { fetchedAt: Date.now(), slugs: list };
    return list;
  }

  function replaceMetaTag(html: string, attr: 'name' | 'property', key: string, value: string): string {
    const tagRegex = new RegExp(`<meta[^>]*${attr}=["']${key}["'][^>]*>`, 'i');
    const replacement = `<meta ${attr}="${key}" content="${value}" />`;
    if (tagRegex.test(html)) {
      return html.replace(tagRegex, replacement);
    }
    return html.replace('</head>', `    ${replacement}\n  </head>`);
  }

  function injectSeoIntoHtml(html: string, seo: PublicSeoCache, req: Request): string {
    const origin = getRequestOrigin(req);
    const canonicalBase = (seo.canonicalUrl || origin).replace(/\/+$/, '');
    const safePath = req.path && req.path.startsWith('/') ? req.path : '/';
    const canonical = `${canonicalBase}${safePath === '/' ? '/' : safePath}`;
    const title = escapeHtmlAttr(seo.seoTitle);
    const desc = escapeHtmlAttr(seo.seoDescription);
    const ogTitle = escapeHtmlAttr(seo.ogTitle || seo.seoTitle);
    const ogDesc = escapeHtmlAttr(seo.ogDescription || seo.seoDescription);
    const keywords = escapeHtmlAttr(seo.seoKeywords);
    const siteName = escapeHtmlAttr(seo.appName);
    const ogImageUrl = `${origin}/og-image.jpg`;
    const faviconUrl = seo.hasFavicon ? `${origin}/favicon.png` : '';

    let out = html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
      .replace(/<link[^>]*rel=["']canonical["'][^>]*>\s*/gi, '')
      .replace(/<script[^>]*id=["']club-manager-jsonld["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');
    out = replaceMetaTag(out, 'name', 'description', desc);
    out = replaceMetaTag(out, 'name', 'keywords', keywords);
    out = replaceMetaTag(out, 'property', 'og:title', ogTitle);
    out = replaceMetaTag(out, 'property', 'og:description', ogDesc);
    out = replaceMetaTag(out, 'property', 'og:site_name', siteName);
    out = replaceMetaTag(out, 'property', 'og:url', escapeHtmlAttr(canonical));
    out = replaceMetaTag(out, 'name', 'twitter:title', ogTitle);
    out = replaceMetaTag(out, 'name', 'twitter:description', ogDesc);

    const extraTags: string[] = [
      `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />`,
    ];
    if (ogImageUrl) {
      extraTags.push(
        `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
        `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
      );
    }
    if (faviconUrl) {
      extraTags.push(`<link rel="icon" type="image/png" href="${escapeHtmlAttr(faviconUrl)}" />`);
    }
    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: seo.appName,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'All',
      description: seo.seoDescription,
      url: canonical,
    }).replace(/</g, '\\u003c');
    extraTags.push(`<script id="club-manager-jsonld" type="application/ld+json">${jsonLd}</script>`);

    out = out.replace('</head>', `    ${extraTags.join('\n    ')}\n  </head>`);
    return out;
  }

  app.get('/robots.txt', async (req: Request, res: Response) => {
    const seo = await fetchPublicSeoSettings();
    const base = (seo.canonicalUrl || getRequestOrigin(req)).replace(/\/+$/, '');
    const body = [
      'User-agent: *',
      'Allow: /',
      'Allow: /pricing',
      'Allow: /c/',
      'Allow: /verify',
      'Allow: /apply',
      'Allow: /create-club',
      'Disallow: /admin',
      'Disallow: /admin-login',
      'Disallow: /home',
      'Disallow: /members',
      'Disallow: /finance',
      'Disallow: /chat',
      'Disallow: /settings',
      'Disallow: /profile',
      'Disallow: /approvals',
      'Disallow: /api/',
      `Sitemap: ${base}/sitemap.xml`,
      '',
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(body);
  });

  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    const seo = await fetchPublicSeoSettings();
    const base = (seo.canonicalUrl || getRequestOrigin(req)).replace(/\/+$/, '');
    const today = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; priority: string; changefreq: string }> = [
      { loc: `${base}/`, priority: '1.0', changefreq: 'weekly' },
      { loc: `${base}/pricing`, priority: '0.9', changefreq: 'weekly' },
      { loc: `${base}/create-club`, priority: '0.8', changefreq: 'monthly' },
      { loc: `${base}/verify`, priority: '0.6', changefreq: 'monthly' },
      { loc: `${base}/apply`, priority: '0.7', changefreq: 'monthly' },
    ];
    const slugs = await fetchPublicClubSlugs();
    for (const s of slugs) {
      urls.push({
        loc: `${base}/c/${encodeURIComponent(s)}`,
        priority: '0.8',
        changefreq: 'weekly',
      });
      urls.push({
        loc: `${base}/c/${encodeURIComponent(s)}/apply`,
        priority: '0.6',
        changefreq: 'monthly',
      });
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
      )
      .join('\n')}\n</urlset>\n`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  });

  app.get('/og-image.jpg', async (_req: Request, res: Response) => {
    const img = (await fetchPublicImageDoc('ogImage')) || (await fetchPublicImageDoc('logo'));
    if (!img) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', img.mime);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(img.buf);
  });

  app.get('/favicon.png', async (_req: Request, res: Response) => {
    const img = (await fetchPublicImageDoc('favicon')) || (await fetchPublicImageDoc('logo'));
    if (!img) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', img.mime);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(img.buf);
  });

  // Invalidate SEO cache immediately when Super Admin saves settings (works for Super Admin without club user doc)
  app.post('/api/seo/invalidate', async (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken || idToken.length < 20) {
      res.status(401).json({ error: 'লগইন প্রয়োজন।' });
      return;
    }
    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        },
      );
      if (!lookupRes.ok) {
        res.status(401).json({ error: 'লগইন যাচাই করা যায়নি।' });
        return;
      }
      const data = (await lookupRes.json()) as { users?: Array<{ localId?: string }> };
      if (!data.users?.[0]?.localId) {
        res.status(401).json({ error: 'লগইন যাচাই করা যায়নি।' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'লগইন যাচাই করা যায়নি।' });
      return;
    }
    seoCache = null;
    seoSlugsCache = null;
    imageBlobCache.clear();
    res.json({ ok: true, invalidatedAt: new Date().toISOString() });
  });

  app.get('/api/platform/channel-status', (_req: Request, res: Response) => {
    const emailConfigured = Boolean(
      (process.env.RESEND_API_KEY || '').trim() ||
        (process.env.SMTP_HOST || '').trim() ||
        (process.env.MAIL_API_KEY || '').trim(),
    );
    res.json({
      emailConfigured,
      inAppAvailable: true,
    });
  });

  // ---------------------------------------------------------------------------
  // Platform Health, Error Tracking & Super Admin Security (2FA TOTP + IP Allowlist)
  // ---------------------------------------------------------------------------

  interface AdminTwoFactorEntry {
    enabled: boolean;
    enabledAt?: string;
    secretBase32?: string;
    pendingSecretBase32?: string;
    backupCodeHashes: string[];
  }

  interface AdminSecurityVaultPayload {
    admins: Record<string, AdminTwoFactorEntry>;
    allowlist: {
      enabled: boolean;
      ips: string[];
      updatedAt?: string;
      updatedByEmail?: string;
    };
  }

  interface FailedLoginRecord {
    id: string;
    emailMask: string;
    method: string;
    reason: string;
    ip: string;
    deviceLabel: string;
    createdAt: string;
  }

  interface ServerGroupedError {
    key: string;
    message: string;
    page: string;
    count: number;
    lastAtIso: string;
  }

  interface AdminSecurityEventsPayload {
    failedLogins: FailedLoginRecord[];
    serverErrors: ServerGroupedError[];
  }

  const DEFAULT_SEC_VAULT: AdminSecurityVaultPayload = {
    admins: {},
    allowlist: { enabled: false, ips: [] },
  };
  const DEFAULT_SEC_EVENTS: AdminSecurityEventsPayload = {
    failedLogins: [],
    serverErrors: [],
  };

  function readEncryptedJsonFile<T>(filePath: string, fallback: T): T {
    try {
      if (!fs.existsSync(filePath)) return fallback;
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
        iv?: string;
        tag?: string;
        data?: string;
      };
      if (!raw?.iv || !raw?.tag || !raw?.data) return fallback;
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        getVaultCipherKey(),
        Buffer.from(raw.iv, 'base64'),
      );
      decipher.setAuthTag(Buffer.from(raw.tag, 'base64'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(raw.data, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      return JSON.parse(plain) as T;
    } catch {
      return fallback;
    }
  }

  function writeEncryptedJsonFile<T>(filePath: string, value: T): void {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getVaultCipherKey(), iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(value), 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    const payload = {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(filePath, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
  }

  function loadAdminSecurityVault(): AdminSecurityVaultPayload {
    const loaded = readEncryptedJsonFile<AdminSecurityVaultPayload>(
      ADMIN_SEC_VAULT_FILE,
      DEFAULT_SEC_VAULT,
    );
    return {
      admins: loaded?.admins && typeof loaded.admins === 'object' ? loaded.admins : {},
      allowlist: {
        enabled: Boolean(loaded?.allowlist?.enabled),
        ips: Array.isArray(loaded?.allowlist?.ips) ? loaded.allowlist.ips : [],
        updatedAt: loaded?.allowlist?.updatedAt,
        updatedByEmail: loaded?.allowlist?.updatedByEmail,
      },
    };
  }

  function saveAdminSecurityVault(vault: AdminSecurityVaultPayload): void {
    writeEncryptedJsonFile(ADMIN_SEC_VAULT_FILE, vault);
  }

  function loadAdminSecurityEvents(): AdminSecurityEventsPayload {
    const loaded = readEncryptedJsonFile<AdminSecurityEventsPayload>(
      ADMIN_SEC_EVENTS_FILE,
      DEFAULT_SEC_EVENTS,
    );
    return {
      failedLogins: Array.isArray(loaded?.failedLogins) ? loaded.failedLogins : [],
      serverErrors: Array.isArray(loaded?.serverErrors) ? loaded.serverErrors : [],
    };
  }

  function saveAdminSecurityEvents(events: AdminSecurityEventsPayload): void {
    writeEncryptedJsonFile(ADMIN_SEC_EVENTS_FILE, {
      failedLogins: events.failedLogins.slice(0, 200),
      serverErrors: events.serverErrors.slice(0, 60),
    });
  }

  function normalizeIpAddress(raw: string): string {
    let ip = String(raw || '').trim();
    if (!ip) return '';
    if (ip.startsWith('::ffff:')) ip = ip.slice(7);
    if (ip === '::1') return '127.0.0.1';
    const ipv4PortMatch = ip.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
    if (ipv4PortMatch) ip = ipv4PortMatch[1];
    return ip.slice(0, 64);
  }

  function getClientIp(req: Request): string {
    const xff = req.headers['x-forwarded-for'];
    const firstXff = Array.isArray(xff)
      ? xff[0]
      : typeof xff === 'string'
        ? xff.split(',')[0]
        : '';
    const raw =
      firstXff || String(req.headers['x-real-ip'] || '') || req.socket.remoteAddress || '';
    return normalizeIpAddress(raw);
  }

  function ipv4ToInt(ip: string): number | null {
    const parts = ip.split('.');
    if (parts.length !== 4) return null;
    let out = 0;
    for (const part of parts) {
      if (!/^\d{1,3}$/.test(part)) return null;
      const n = Number(part);
      if (n < 0 || n > 255) return null;
      out = (out << 8) | n;
    }
    return out >>> 0;
  }

  function isValidIpOrCidr(entry: string): boolean {
    const trimmed = entry.trim();
    if (!trimmed || trimmed.length > 64) return false;
    if (trimmed.includes('/')) {
      const [base, maskStr] = trimmed.split('/');
      if (!base || maskStr === undefined || !/^\d{1,2}$/.test(maskStr)) return false;
      const mask = Number(maskStr);
      return ipv4ToInt(base) !== null && mask >= 0 && mask <= 32;
    }
    if (ipv4ToInt(trimmed) !== null) return true;
    // Basic IPv6 sanity check
    return /^[0-9a-fA-F:]{2,45}$/.test(trimmed) && trimmed.includes(':');
  }

  function ipMatchesRule(ip: string, rule: string): boolean {
    const cleanIp = normalizeIpAddress(ip);
    const cleanRule = rule.trim();
    if (!cleanIp || !cleanRule) return false;
    if (cleanRule.includes('/')) {
      const [base, maskStr] = cleanRule.split('/');
      const ipInt = ipv4ToInt(cleanIp);
      const baseInt = ipv4ToInt(base || '');
      const prefix = Number(maskStr);
      if (ipInt === null || baseInt === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
        return false;
      }
      if (prefix === 0) return true;
      const mask = (~0 << (32 - prefix)) >>> 0;
      return (ipInt & mask) === (baseInt & mask);
    }
    return cleanIp.toLowerCase() === cleanRule.toLowerCase();
  }

  function ipMatchesAllowlist(ip: string, allowlistIps: string[]): boolean {
    if (allowlistIps.length === 0) return false;
    return allowlistIps.some((rule) => ipMatchesRule(ip, rule));
  }

  const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  function base32Encode(buf: Buffer): string {
    let bits = 0;
    let value = 0;
    let output = '';
    for (const byte of buf) {
      value = (value << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) {
      output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }
    return output;
  }

  function base32Decode(str: string): Buffer {
    const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0;
    let value = 0;
    const out: number[] = [];
    for (const ch of clean) {
      const idx = BASE32_ALPHABET.indexOf(ch);
      if (idx === -1) continue;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        out.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }
    return Buffer.from(out);
  }

  function generateTotpSecret(): string {
    return base32Encode(crypto.randomBytes(20));
  }

  function computeTotpAt(secretBase32: string, counter: number): string {
    const key = base32Decode(secretBase32);
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(counter), 0);
    const hmac = crypto.createHmac('sha1', key).update(msg).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return String(code % 1_000_000).padStart(6, '0');
  }

  function verifyTotpCode(secretBase32: string, rawCode: string, window = 1): boolean {
    const code = rawCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code) || !secretBase32) return false;
    const currentStep = Math.floor(Date.now() / 1000 / 30);
    const targetBuf = Buffer.from(code, 'utf8');
    for (let offset = -window; offset <= window; offset++) {
      const candidate = computeTotpAt(secretBase32, currentStep + offset);
      const candBuf = Buffer.from(candidate, 'utf8');
      if (candBuf.length === targetBuf.length && crypto.timingSafeEqual(candBuf, targetBuf)) {
        return true;
      }
    }
    return false;
  }

  function generateRecoveryBackupCodes(count = 8): string[] {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      const bytes = crypto.randomBytes(8);
      let partA = '';
      let partB = '';
      for (let j = 0; j < 4; j++) {
        partA += chars[bytes[j] % chars.length];
        partB += chars[bytes[j + 4] % chars.length];
      }
      codes.push(`${partA}-${partB}`);
    }
    return codes;
  }

  function normalizeBackupCode(raw: string): string {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function hashBackupCode(raw: string): string {
    return crypto.createHash('sha256').update(normalizeBackupCode(raw)).digest('hex');
  }

  function signTwoFactorProof(uid: string, lastLoginAtMs: number): string {
    const issuedAt = Date.now();
    const body = `${uid}|${lastLoginAtMs}|${issuedAt}`;
    const sig = crypto
      .createHmac('sha256', getVaultCipherKey())
      .update(`2fa:${body}`)
      .digest('hex');
    return `${body}|${sig}`;
  }

  function verifyTwoFactorProof(proof: string, uid: string, lastLoginAtMs: number): boolean {
    if (!proof || typeof proof !== 'string') return false;
    const parts = proof.split('|');
    if (parts.length !== 4) return false;
    const [pUid, pLoginMs, pIssuedAt, pSig] = parts;
    if (pUid !== uid || Number(pLoginMs) !== Number(lastLoginAtMs)) return false;
    const issued = Number(pIssuedAt);
    if (!Number.isFinite(issued) || Date.now() - issued > 12 * 60 * 60 * 1000) return false;
    const expectedSig = crypto
      .createHmac('sha256', getVaultCipherKey())
      .update(`2fa:${pUid}|${pLoginMs}|${pIssuedAt}`)
      .digest('hex');
    const a = Buffer.from(pSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  function maskAdminEmail(email: string): string {
    const clean = String(email || '').trim().toLowerCase();
    const atIdx = clean.indexOf('@');
    if (atIdx <= 0) return clean ? '***' : 'অজানা';
    const local = clean.slice(0, atIdx);
    const domain = clean.slice(atIdx);
    if (local.length <= 2) return `${local[0] || '*'}*${domain}`;
    return `${local.slice(0, 2)}***${domain}`;
  }

  function recordServerErrorSummary(rawMessage: unknown, page: string): void {
    const message = String(
      rawMessage instanceof Error ? rawMessage.message : rawMessage || 'অজানা সার্ভার ত্রুটি',
    )
      .split(/\r?\n/)[0]
      .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer ***')
      .trim()
      .slice(0, 180);
    if (!message) return;
    const cleanPage = String(page || '/api').slice(0, 90);
    const key = `${cleanPage}::${message}`;
    const events = loadAdminSecurityEvents();
    const idx = events.serverErrors.findIndex((e) => e.key === key);
    const nowIso = new Date().toISOString();
    if (idx >= 0) {
      const existing = events.serverErrors[idx];
      events.serverErrors = [
        { ...existing, count: existing.count + 1, lastAtIso: nowIso },
        ...events.serverErrors.filter((_, i) => i !== idx),
      ];
    } else {
      events.serverErrors = [
        { key, message, page: cleanPage, count: 1, lastAtIso: nowIso },
        ...events.serverErrors,
      ];
    }
    saveAdminSecurityEvents(events);
  }

  interface VerifiedSuperAdmin {
    uid: string;
    email: string;
    emailVerified: boolean;
    name: string;
    role: 'super_admin' | 'admin' | 'support' | 'finance';
    isOwner: boolean;
    lastLoginAtMs: number;
    ip: string;
    idToken: string;
  }

  async function verifySuperAdminCaller(req: Request): Promise<VerifiedSuperAdmin | null> {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) return null;
    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length < 20) return null;

    try {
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
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
          lastLoginAt?: string;
        }>;
      };
      const user = lookupData.users?.[0];
      if (!user?.localId) return null;

      const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId,
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents`;

      const adminDocRes = await fetch(
        `${baseDocUrl}/superAdmins/${encodeURIComponent(user.localId)}`,
        { headers: { Authorization: `Bearer ${idToken}` } },
      );

      let resolvedRole: 'super_admin' | 'admin' | 'support' | 'finance' | null = null;
      let isOwner = false;
      let adminName = user.displayName || '';

      if (adminDocRes.ok) {
        const docData = (await adminDocRes.json()) as { fields?: Record<string, unknown> };
        const fields = docData.fields || {};
        const active = fsBool(fields.active, true);
        if (active) {
          isOwner = fsBool(fields.owner, false);
          const rawRole = fsString(fields.role);
          if (isOwner || rawRole === 'super_admin') resolvedRole = 'super_admin';
          else if (rawRole === 'finance' || rawRole === 'support' || rawRole === 'admin') {
            resolvedRole = rawRole;
          } else {
            resolvedRole = 'super_admin';
          }
          adminName = fsString(fields.name) || adminName;
        }
      }

      const emailLower = String(user.email || '').trim().toLowerCase();
      if (!resolvedRole && user.emailVerified && emailLower) {
        const emailDocRes = await fetch(
          `${baseDocUrl}/superAdminEmails/${encodeURIComponent(emailLower)}`,
          { headers: { Authorization: `Bearer ${idToken}` } },
        );
        if (emailDocRes.ok) {
          const docData = (await emailDocRes.json()) as { fields?: Record<string, unknown> };
          const fields = docData.fields || {};
          if (fsBool(fields.active, false)) {
            const rawRole = fsString(fields.role);
            if (rawRole === 'finance' || rawRole === 'support' || rawRole === 'admin') {
              resolvedRole = rawRole;
            } else {
              resolvedRole = 'super_admin';
            }
            adminName = fsString(fields.name) || adminName;
          }
        }
      }

      if (!resolvedRole) return null;

      return {
        uid: user.localId,
        email: emailLower,
        emailVerified: Boolean(user.emailVerified),
        name: adminName || emailLower || 'সুপার অ্যাডমিন',
        role: resolvedRole,
        isOwner: isOwner || resolvedRole === 'super_admin',
        lastLoginAtMs: Number(user.lastLoginAt || 0) || 0,
        ip: getClientIp(req),
        idToken,
      };
    } catch {
      return null;
    }
  }

  // Lightweight per-IP rate limiter for telemetry/auth event endpoints
  const ipRateMap = new Map<string, { count: number; resetAt: number }>();
  function allowRateLimit(key: string, maxPerMinute: number): boolean {
    const now = Date.now();
    const cur = ipRateMap.get(key);
    if (!cur || now > cur.resetAt) {
      ipRateMap.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (cur.count >= maxPerMinute) return false;
    cur.count += 1;
    return true;
  }

  app.get('/api/platform/health', async (req: Request, res: Response) => {
    let buildId = '';
    let builtAt = '';
    try {
      const distVersionPath = path.resolve(process.cwd(), 'dist', 'version.json');
      if (fs.existsSync(distVersionPath)) {
        const parsed = JSON.parse(fs.readFileSync(distVersionPath, 'utf8')) as {
          buildId?: string;
          builtAt?: string;
        };
        buildId = parsed.buildId || '';
        builtAt = parsed.builtAt || '';
      }
    } catch {
      // ignore missing dist version
    }

    const admin = req.headers.authorization ? await verifySuperAdminCaller(req) : null;
    if (!admin) {
      res.json({
        ok: true,
        buildId,
        builtAt,
        serverTime: new Date().toISOString(),
      });
      return;
    }

    let rulesSourceBytes = 0;
    try {
      const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
      if (fs.existsSync(rulesPath)) {
        rulesSourceBytes = fs.statSync(rulesPath).size;
      }
    } catch {
      // ignore
    }

    const emailConfigured = Boolean(
      (process.env.RESEND_API_KEY || '').trim() ||
        (process.env.SMTP_HOST || '').trim() ||
        (process.env.MAIL_API_KEY || '').trim(),
    );
    const keyInfo = getEffectiveApiKey();

    res.json({
      ok: true,
      buildId,
      builtAt,
      startedAt: SERVER_STARTED_AT,
      uptimeSec: Math.floor(process.uptime()),
      rulesSourceBytes,
      rulesLimitBytes: 256000,
      emailConfigured,
      smsConfigured: keyInfo.source !== 'none',
      serverTime: new Date().toISOString(),
    });
  });

  app.post('/api/platform/errors', (req: Request, res: Response) => {
    const ip = getClientIp(req) || 'unknown';
    if (!allowRateLimit(`err:${ip}`, 30)) {
      res.status(429).json({ ok: false });
      return;
    }
    const msg = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const page = typeof req.body?.page === 'string' ? req.body.page.trim() : '/';
    if (!msg) {
      res.status(400).json({ ok: false });
      return;
    }
    recordServerErrorSummary(msg, page);
    res.json({ ok: true });
  });

  app.post('/api/admin/auth/failed-login', (req: Request, res: Response) => {
    const ip = getClientIp(req) || 'unknown';
    if (!allowRateLimit(`fail:${ip}`, 20)) {
      res.status(429).json({ ok: false });
      return;
    }
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email : '';
    const method = typeof req.body?.method === 'string' ? req.body.method.slice(0, 32) : 'password';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 140) : 'প্রবেশ ব্যর্থ';
    const deviceLabel =
      typeof req.body?.deviceLabel === 'string' ? req.body.deviceLabel.slice(0, 80) : '';

    const events = loadAdminSecurityEvents();
    const record: FailedLoginRecord = {
      id: crypto.randomBytes(6).toString('hex'),
      emailMask: maskAdminEmail(emailRaw),
      method,
      reason,
      ip,
      deviceLabel,
      createdAt: new Date().toISOString(),
    };
    events.failedLogins = [record, ...events.failedLogins].slice(0, 200);
    saveAdminSecurityEvents(events);
    res.json({ ok: true });
  });

  app.get('/api/admin/security/overview', async (req: Request, res: Response) => {
    const caller = await verifySuperAdminCaller(req);
    if (!caller) {
      res.status(403).json({ error: 'অ্যাডমিন যাচাই করা যায়নি।' });
      return;
    }
    const vault = loadAdminSecurityVault();
    const entry = vault.admins[caller.uid] || { enabled: false, backupCodeHashes: [] };
    const ipAllowed =
      !vault.allowlist.enabled || ipMatchesAllowlist(caller.ip, vault.allowlist.ips);
    const proof = String(req.headers['x-admin-2fa-proof'] || '');
    const sessionVerified = entry.enabled
      ? verifyTwoFactorProof(proof, caller.uid, caller.lastLoginAtMs)
      : true;

    const events = loadAdminSecurityEvents();
    const isSuper = caller.role === 'super_admin';

    res.json({
      callerIp: caller.ip,
      ipAllowed,
      allowlist: {
        enabled: vault.allowlist.enabled,
        ips: isSuper ? vault.allowlist.ips : [],
        updatedAt: vault.allowlist.updatedAt || null,
      },
      twoFactor: {
        enabled: Boolean(entry.enabled),
        enabledAt: entry.enabledAt || null,
        backupRemaining: Array.isArray(entry.backupCodeHashes) ? entry.backupCodeHashes.length : 0,
        sessionVerified,
      },
      failedLogins: isSuper ? events.failedLogins : [],
      serverErrors:
        isSuper || caller.role === 'admin' ? events.serverErrors : [],
    });
  });

  app.post('/api/admin/security/2fa/setup', async (req: Request, res: Response) => {
    const caller = await verifySuperAdminCaller(req);
    if (!caller) {
      res.status(403).json({ error: 'অ্যাডমিন যাচাই করা যায়নি।' });
      return;
    }
    const vault = loadAdminSecurityVault();
    const existing = vault.admins[caller.uid] || { enabled: false, backupCodeHashes: [] };
    const pendingSecret = generateTotpSecret();
    vault.admins[caller.uid] = {
      ...existing,
      pendingSecretBase32: pendingSecret,
    };
    saveAdminSecurityVault(vault);

    const accountLabel = encodeURIComponent(caller.email || caller.uid);
    const issuer = encodeURIComponent('Club Manager Admin');
    const otpauthUrl = `otpauth://totp/${issuer}:${accountLabel}?secret=${pendingSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
    });

    res.json({
      qrDataUrl,
      manualSecret: pendingSecret,
      otpauthUrl,
    });
  });

  app.post('/api/admin/security/2fa/enable', async (req: Request, res: Response) => {
    const caller = await verifySuperAdminCaller(req);
    if (!caller) {
      res.status(403).json({ error: 'অ্যাডমিন যাচাই করা যায়নি।' });
      return;
    }
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const vault = loadAdminSecurityVault();
    const existing = vault.admins[caller.uid];
    if (!existing?.pendingSecretBase32) {
      res.status(400).json({ error: 'আগে নতুন QR কোড তৈরি করুন।' });
      return;
    }
    if (!verifyTotpCode(existing.pendingSecretBase32, code, 1)) {
      res.status(400).json({ error: '৬-অঙ্কের কোডটি মেলেনি। আবার চেষ্টা করুন।' });
      return;
    }
    const backupCodes = generateRecoveryBackupCodes(8);
    vault.admins[caller.uid] = {
      enabled: true,
      enabledAt: new Date().toISOString(),
      secretBase32: existing.pendingSecretBase32,
      backupCodeHashes: backupCodes.map(hashBackupCode),
    };
    saveAdminSecurityVault(vault);

    const proof = signTwoFactorProof(caller.uid, caller.lastLoginAtMs);
    res.json({
      ok: true,
      backupCodes,
      proof,
    });
  });

  app.post('/api/admin/security/2fa/verify', async (req: Request, res: Response) => {
    const caller = await verifySuperAdminCaller(req);
    if (!caller) {
      res.status(403).json({ error: 'অ্যাডমিন যাচাই করা যায়নি।' });
      return;
    }
    if (!allowRateLimit(`totp:${caller.uid}:${caller.ip}`, 15)) {
      res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const vault = loadAdminSecurityVault();
    const entry = vault.admins[caller.uid];
    if (!entry?.enabled || !entry.secretBase32) {
      const proof = signTwoFactorProof(caller.uid, caller.lastLoginAtMs);
      res.json({ ok: true, usedBackupCode: false, backupRemaining: 0, proof });
      return;
    }

    const isTotpValid = verifyTotpCode(entry.secretBase32, rawCode, 1);
    let usedBackupCode = false;
    if (!isTotpValid) {
      const normalized = normalizeBackupCode(rawCode);
      if (normalized.length >= 6 && Array.isArray(entry.backupCodeHashes)) {
        const candidateHash = hashBackupCode(normalized);
        const matchIdx = entry.backupCodeHashes.indexOf(candidateHash);
        if (matchIdx >= 0) {
          usedBackupCode = true;
          entry.backupCodeHashes = entry.backupCodeHashes.filter((_, idx) => idx !== matchIdx);
          vault.admins[caller.uid] = entry;
          saveAdminSecurityVault(vault);
        }
      }
    }

    if (!isTotpValid && !usedBackupCode) {
      const events = loadAdminSecurityEvents();
      events.failedLogins = [
        {
          id: crypto.randomBytes(6).toString('hex'),
          emailMask: maskAdminEmail(caller.email),
          method: 'totp',
          reason: 'ভুল ২-ধাপ কোড',
          ip: caller.ip || 'unknown',
          deviceLabel: '',
          createdAt: new Date().toISOString(),
        },
        ...events.failedLogins,
      ].slice(0, 200);
      saveAdminSecurityEvents(events);
      res.status(401).json({ error: 'কোডটি সঠিক নয়। Authenticator বা অব্যবহৃত ব্যাকআপ কোড দিন।' });
      return;
    }

    const proof = signTwoFactorProof(caller.uid, caller.lastLoginAtMs);
    res.json({
      ok: true,
      usedBackupCode,
      backupRemaining: Array.isArray(entry.backupCodeHashes) ? entry.backupCodeHashes.length : 0,
      proof,
    });
  });

  app.post('/api/admin/security/2fa/disable', async (req: Request, res: Response) => {
    const caller = await verifySuperAdminCaller(req);
    if (!caller) {
      res.status(403).json({ error: 'অ্যাডমিন যাচাই করা যায়নি।' });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const vault = loadAdminSecurityVault();
    const entry = vault.admins[caller.uid];
    if (!entry?.enabled || !entry.secretBase32) {
      res.json({ ok: true });
      return;
    }
    const totpOk = verifyTotpCode(entry.secretBase32, rawCode, 1);
    const backupHash = hashBackupCode(rawCode);
    const backupOk = Array.isArray(entry.backupCodeHashes) && entry.backupCodeHashes.includes(backupHash);
    if (!totpOk && !backupOk) {
      res.status(401).json({ error: 'বন্ধ করতে বর্তমান Authenticator বা ব্যাকআপ কোড দিন।' });
      return;
    }
    vault.admins[caller.uid] = {
      enabled: false,
      backupCodeHashes: [],
    };
    saveAdminSecurityVault(vault);
    res.json({ ok: true });
  });

  app.post('/api/admin/security/allowlist', async (req: Request, res: Response) => {
    const caller = await verifySuperAdminCaller(req);
    if (!caller || caller.role !== 'super_admin') {
      res.status(403).json({ error: 'শুধু সুপার অ্যাডমিন IP তালিকা পরিবর্তন করতে পারবেন।' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    const rawIps = Array.isArray(req.body?.ips) ? req.body.ips : [];
    const cleanedIps: string[] = [];
    for (const item of rawIps) {
      if (typeof item !== 'string') continue;
      const clean = item.trim();
      if (!clean) continue;
      if (!isValidIpOrCidr(clean)) {
        res.status(400).json({ error: `অবৈধ IP বা CIDR বিন্যাস: ${clean}` });
        return;
      }
      if (!cleanedIps.includes(clean)) cleanedIps.push(clean);
    }
    if (cleanedIps.length > 50) {
      res.status(400).json({ error: 'সর্বোচ্চ ৫০টি IP বা CIDR যোগ করা যাবে।' });
      return;
    }
    if (enabled && !ipMatchesAllowlist(caller.ip, cleanedIps)) {
      res.status(400).json({
        error: `লকআউট এড়াতে অনুমোদিত তালিকায় আপনার বর্তমান IP (${caller.ip || 'অজানা'}) অবশ্যই থাকতে হবে।`,
      });
      return;
    }

    const vault = loadAdminSecurityVault();
    vault.allowlist = {
      enabled,
      ips: cleanedIps,
      updatedAt: new Date().toISOString(),
      updatedByEmail: caller.email,
    };
    saveAdminSecurityVault(vault);
    res.json({ ok: true, allowlist: vault.allowlist });
  });

  app.post('/api/admin/security/clear-errors', async (req: Request, res: Response) => {
    const caller = await verifySuperAdminCaller(req);
    if (!caller || (caller.role !== 'super_admin' && caller.role !== 'admin')) {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    const events = loadAdminSecurityEvents();
    events.serverErrors = [];
    saveAdminSecurityEvents(events);
    res.json({ ok: true });
  });

  // Mount Vite middleware in development; serve static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.K_SERVICE) ||
      (process.env.APP_URL || '').toLowerCase().includes('ais-dev-');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client unconditionally and calls transport.connect()
    // even when server.hmr/server.ws are false, which triggers failing WebSocket
    // errors behind the AI Studio Cloud Run proxy. Serve the real client module
    // with the WebSocket connect call stripped so CSS/HMR helper exports stay intact.
    if (disableHmr) {
      app.get('/@vite/client', async (_req: Request, res: Response, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) {
            next();
            return;
          }
          const patched = result.code
            .replace(/transport\.connect\(createHMRHandler\(handleMessage\)\);?/, '')
            .replace('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));')
            .replace(
              'else throw new SendBeforeConnectError("send was called before connect");',
              'else return;',
            )
            .replace(
              'else throw new SendBeforeConnectError("invoke was called before connect");',
              'else return;',
            );
          res
            .status(200)
            .setHeader('Content-Type', 'application/javascript; charset=utf-8')
            .setHeader('Cache-Control', 'no-store')
            .end(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    // Inject live SEO meta tags into HTML document requests even in dev mode
    app.get('*', async (req: Request, res: Response, next) => {
      const accept = String(req.headers.accept || '');
      const wantsHtml =
        accept.includes('text/html') || accept.includes('*/*') || accept === '';
      if (
        !wantsHtml ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/@') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/node_modules/') ||
        /\.[a-z0-9]{1,8}$/i.test(req.path)
      ) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(indexPath, 'utf8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        const seo = await fetchPublicSeoSettings();
        html = injectSeoIntoHtml(html, seo, req);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/version.json') ||
            normalized.endsWith('/manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          }
        },
      }),
    );
    app.get('*', async (req: Request, res: Response) => {
      try {
        const indexPath = path.join(distDir, 'index.html');
        const raw = fs.readFileSync(indexPath, 'utf8');
        const seo = await fetchPublicSeoSettings();
        const html = injectSeoIntoHtml(raw, seo, req);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      } catch {
        res.sendFile(path.join(distDir, 'index.html'));
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

void startServer();
