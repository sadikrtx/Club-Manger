// server.ts
import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { createServer as createViteServer } from "vite";
var PORT = Number(process.env.PORT || 3e3);
var SENDX_BASE_URL = "https://sendxbd.sadikulislam45974.workers.dev";
var VAULT_FILE = path.resolve(process.cwd(), ".sms-vault.json");
function loadFirebaseConfig() {
  const cfgPath = path.resolve(process.cwd(), "firebase-applet-config.json");
  const raw = fs.readFileSync(cfgPath, "utf8");
  const parsed = JSON.parse(raw);
  return {
    projectId: parsed.projectId || "",
    apiKey: parsed.apiKey || "",
    firestoreDatabaseId: parsed.firestoreDatabaseId || "(default)"
  };
}
var fbConfig = loadFirebaseConfig();
function isTestEnvironment(req) {
  if (process.env.APP_ENV === "test" || process.env.VITE_APP_ENV === "test") {
    return true;
  }
  const appUrl = (process.env.APP_URL || "").toLowerCase();
  if (appUrl.includes("ais-dev-")) return true;
  if (process.env.NODE_ENV !== "production") return true;
  const host = String(req?.headers["x-forwarded-host"] || req?.headers.host || "").toLowerCase();
  if (host.includes("ais-dev-") || host.includes("localhost") || host.includes("127.0.0.1")) {
    return true;
  }
  return false;
}
function getVaultCipherKey() {
  const material = process.env.SMS_VAULT_SECRET || `bgsc-sms-vault:${fbConfig.projectId}:${fbConfig.firestoreDatabaseId}`;
  return crypto.createHash("sha256").update(material).digest();
}
function maskKey(key) {
  const clean = key.trim();
  if (!clean) return "";
  if (clean.length <= 6) return "\u2022\u2022\u2022\u2022\u2022\u2022";
  return `${clean.slice(0, 4)}\u2022\u2022\u2022\u2022\u2022\u2022${clean.slice(-2)}`;
}
function readVaultKey() {
  try {
    if (!fs.existsSync(VAULT_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(VAULT_FILE, "utf8"));
    if (!raw?.iv || !raw?.tag || !raw?.data) return null;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getVaultCipherKey(),
      Buffer.from(raw.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(raw.tag, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(raw.data, "base64")),
      decipher.final()
    ]).toString("utf8");
    if (!decrypted.startsWith("sxb_")) return null;
    return {
      key: decrypted,
      keyMask: raw.keyMask || maskKey(decrypted),
      keyIsSandbox: decrypted.startsWith("sxb_test_")
    };
  } catch {
    return null;
  }
}
function writeVaultKey(apiKey) {
  const clean = apiKey.trim();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getVaultCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const keyMask = maskKey(clean);
  const keyIsSandbox = clean.startsWith("sxb_test_");
  const payload = {
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: encrypted.toString("base64"),
    keyMask,
    keyIsSandbox,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  fs.writeFileSync(VAULT_FILE, JSON.stringify(payload), { encoding: "utf8", mode: 384 });
  return { keyMask, keyIsSandbox };
}
function deleteVaultKey() {
  try {
    if (fs.existsSync(VAULT_FILE)) {
      fs.unlinkSync(VAULT_FILE);
    }
  } catch {
  }
}
function getEffectiveApiKey() {
  const envKey = (process.env.SENDX_API_KEY || "").trim();
  if (envKey) {
    return {
      key: envKey,
      source: "env",
      keyMask: maskKey(envKey),
      keyIsSandbox: envKey.startsWith("sxb_test_")
    };
  }
  const vault = readVaultKey();
  if (vault) {
    return {
      key: vault.key,
      source: "vault",
      keyMask: vault.keyMask,
      keyIsSandbox: vault.keyIsSandbox
    };
  }
  return { key: "", source: "none", keyMask: "", keyIsSandbox: false };
}
var COMMITTEE_ROLES = /* @__PURE__ */ new Set([
  "president",
  "general_secretary",
  "cashier",
  "sports_secretary",
  "social_welfare_secretary"
]);
var SENDER_ROLES = /* @__PURE__ */ new Set(["president", "general_secretary", "cashier"]);
function fsString(field) {
  if (!field || typeof field !== "object") return "";
  return String(field.stringValue || "");
}
function fsBool(field, fallback = false) {
  if (!field || typeof field !== "object") return fallback;
  const v = field.booleanValue;
  return typeof v === "boolean" ? v : fallback;
}
async function verifyCaller(req) {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 20) return null;
  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken })
      }
    );
    if (!lookupRes.ok) return null;
    const lookupData = await lookupRes.json();
    const user = lookupData.users?.[0];
    if (!user?.localId) return null;
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/users/${encodeURIComponent(
      user.localId
    )}`;
    const docRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` }
    });
    if (!docRes.ok) return null;
    const docData = await docRes.json();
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
      idToken
    };
  } catch {
    return null;
  }
}
async function readSmsSettings(idToken) {
  try {
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/smsSettings/config`;
    const res = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` }
    });
    if (!res.ok) {
      return { exists: false, enabled: false, sandboxMode: true };
    }
    const data = await res.json();
    const fields = data.fields || {};
    return {
      exists: true,
      enabled: fsBool(fields.enabled, false),
      sandboxMode: fsBool(fields.sandboxMode, true)
    };
  } catch {
    return { exists: false, enabled: false, sandboxMode: true };
  }
}
function calcSmsParts(text) {
  const len = (text || "").length;
  if (len === 0) return 0;
  const isUnicode = /[^\x00-\x7F]/.test(text);
  if (isUnicode) {
    return len <= 70 ? 1 : Math.ceil(len / 67);
  }
  return len <= 160 ? 1 : Math.ceil(len / 153);
}
function parseBalanceValue(payload) {
  const candidates = [
    payload.balance,
    payload.sms_balance,
    payload.smsBalance,
    payload.credits,
    payload.remaining,
    payload.data?.balance,
    payload.data?.sms_balance,
    payload.data?.credits
  ];
  for (const val of candidates) {
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string" && val.trim() !== "" && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return null;
}
function friendlySendXError(status, bodyText) {
  const lower = bodyText.toLowerCase();
  if (status === 401 || status === 403 || lower.includes("invalid") || lower.includes("unauthorized")) {
    return "\u09AD\u09C1\u09B2 API Key \u0985\u09A5\u09AC\u09BE \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8 \u09A8\u09C7\u0987\u0964 \u09B8\u09C7\u099F\u09BF\u0982\u09B8 \u09A5\u09C7\u0995\u09C7 \u09B8\u09A0\u09BF\u0995 SendX API Key \u09A6\u09BF\u09A8\u0964";
  }
  if (status === 402 || lower.includes("insufficient") || lower.includes("balance")) {
    return "SendX \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u09C7 \u09AA\u09B0\u09CD\u09AF\u09BE\u09AA\u09CD\u09A4 SMS \u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8 \u09A8\u09C7\u0987\u0964";
  }
  if (status === 429) {
    return "\u098F\u0995\u09B8\u09BE\u09A5\u09C7 \u0985\u09A8\u09C7\u0995 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u0997\u09C7\u099B\u09C7\u0964 \u0995\u09BF\u099B\u09C1\u0995\u09CD\u09B7\u09A3 \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964";
  }
  if (status >= 500) {
    return "SendX \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09B8\u09BE\u09AE\u09AF\u09BC\u09BF\u0995 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u099A\u09CD\u099B\u09C7\u0964 \u098F\u0995\u099F\u09C1 \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964";
  }
  try {
    const parsed = JSON.parse(bodyText);
    const detail = parsed.message || parsed.error;
    if (detail && typeof detail === "string") {
      return detail.slice(0, 180);
    }
  } catch {
  }
  return `\u09B8\u0982\u09AF\u09CB\u0997 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7 (\u0995\u09CB\u09A1 ${status})\u0964`;
}
async function fetchSendXBalance(apiKey) {
  const checkedAtIso = (/* @__PURE__ */ new Date()).toISOString();
  const isSandbox = apiKey.startsWith("sxb_test_");
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12e3);
    const res = await fetch(`${SENDX_BASE_URL}/api/v1/balance`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json"
      },
      signal: ctrl.signal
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
        errorMessage: friendlySendXError(res.status, text)
      };
    }
    let parsed = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        balance: null,
        isSandbox,
        checkedAtIso,
        rawStatus: res.status,
        errorMessage: "SendX \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09A5\u09C7\u0995\u09C7 \u0985\u09AA\u09CD\u09B0\u09A4\u09CD\u09AF\u09BE\u09B6\u09BF\u09A4 \u0989\u09A4\u09CD\u09A4\u09B0 \u098F\u09B8\u09C7\u099B\u09C7\u0964"
      };
    }
    const balance = parseBalanceValue(parsed);
    const currency = typeof parsed.currency === "string" ? parsed.currency : void 0;
    if (parsed.success === false || parsed.error) {
      return {
        ok: false,
        balance: null,
        isSandbox,
        checkedAtIso,
        rawStatus: res.status,
        errorMessage: friendlySendXError(res.status, text)
      };
    }
    return {
      ok: true,
      balance,
      currency,
      isSandbox,
      checkedAtIso,
      rawStatus: res.status
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      balance: null,
      isSandbox,
      checkedAtIso,
      errorMessage: isAbort ? "SendX \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09B8\u09BE\u09A1\u09BC\u09BE \u09A6\u09BF\u09A4\u09C7 \u09A6\u09C7\u09B0\u09BF \u0995\u09B0\u099B\u09C7\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" : "\u09A8\u09C7\u099F\u0993\u09AF\u09BC\u09BE\u09B0\u09CD\u0995 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u09B0 \u0995\u09BE\u09B0\u09A3\u09C7 SendX-\u098F\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09B8\u0982\u09AF\u09CB\u0997 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964"
    };
  }
}
function interpretSendXStatus(httpOk, parsed, rawText) {
  if (!httpOk) {
    return { status: "failed", reason: friendlySendXError(400, rawText) };
  }
  const msgId = String(
    parsed.id || parsed.message_id || parsed.messageId || parsed.data?.id || ""
  );
  if (parsed.success === false || parsed.error) {
    return {
      status: "failed",
      reason: friendlySendXError(400, rawText),
      providerMessageId: msgId || void 0
    };
  }
  const st = String(
    parsed.status || parsed.data?.status || ""
  ).trim().toLowerCase();
  if (st.includes("fail") || st.includes("reject") || st.includes("error")) {
    return {
      status: "failed",
      reason: String(parsed.reason || parsed.message || "SendX \u09AC\u09BE\u09B0\u09CD\u09A4\u09BE\u099F\u09BF \u0997\u09CD\u09B0\u09B9\u09A3 \u0995\u09B0\u09C7\u09A8\u09BF\u0964").slice(0, 180),
      providerMessageId: msgId || void 0
    };
  }
  if (st.includes("queue") || st.includes("pend") || st.includes("process")) {
    return {
      status: "pending",
      reason: "SendX \u0995\u09BF\u0989\u09A4\u09C7 \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09AE\u09BE\u09A3",
      providerMessageId: msgId || void 0
    };
  }
  if (parsed.success === true || st === "sent" || st === "delivered" || st === "accepted" || st === "ok" || st === "sandbox" || Boolean(msgId)) {
    return {
      status: "sent",
      reason: "",
      providerMessageId: msgId || void 0
    };
  }
  return {
    status: "pending",
    reason: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u0997\u09CD\u09B0\u09B9\u09A3 \u0995\u09B0\u09C7\u099B\u09C7, \u099A\u09C2\u09A1\u09BC\u09BE\u09A8\u09CD\u09A4 \u0985\u09AC\u09B8\u09CD\u09A5\u09BE \u0985\u09B8\u09CD\u09AA\u09B7\u09CD\u099F",
    providerMessageId: msgId || void 0
  };
}
var idempotencyCache = /* @__PURE__ */ new Map();
function pruneIdempotencyCache() {
  const cutoff = Date.now() - 24 * 60 * 60 * 1e3;
  for (const [k, v] of idempotencyCache.entries()) {
    if (v.at < cutoff) idempotencyCache.delete(k);
  }
}
async function startServer() {
  const app = express();
  app.use(express.json({ limit: "512kb" }));
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });
  app.get("/api/sms/status", async (req, res) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== "approved" || !COMMITTEE_ROLES.has(caller.role)) {
      res.status(403).json({ error: "\u098F\u0987 \u09A4\u09A5\u09CD\u09AF \u09A6\u09C7\u0996\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
      return;
    }
    const keyInfo = getEffectiveApiKey();
    res.json({
      serverAvailable: true,
      isTestEnv: isTestEnvironment(req),
      envKeyConfigured: keyInfo.source === "env",
      vaultKeyConfigured: keyInfo.source === "vault",
      serverKeyPresent: keyInfo.source !== "none",
      keyMask: keyInfo.keyMask,
      keyIsSandbox: keyInfo.keyIsSandbox
    });
  });
  app.post("/api/sms/settings/key", async (req, res) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== "approved" || caller.role !== "president") {
      res.status(403).json({ error: "\u09B6\u09C1\u09A7\u09C1 \u09B8\u09AD\u09BE\u09AA\u09A4\u09BF SendX API Key \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    const rawKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    if (!rawKey || !rawKey.startsWith("sxb_") || rawKey.length < 10 || rawKey.length > 200) {
      res.status(400).json({
        error: "\u09B8\u09A0\u09BF\u0995 SendX API Key \u09A6\u09BF\u09A8 (sxb_ \u0985\u09A5\u09AC\u09BE \u099F\u09C7\u09B8\u09CD\u099F\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF sxb_test_ \u09A6\u09BF\u09AF\u09BC\u09C7 \u09B6\u09C1\u09B0\u09C1 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7)\u0964"
      });
      return;
    }
    try {
      const saved = writeVaultKey(rawKey);
      res.json({
        ok: true,
        keyConfigured: true,
        keyMask: saved.keyMask,
        keyIsSandbox: saved.keyIsSandbox
      });
    } catch {
      res.status(500).json({ error: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 API Key \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" });
    }
  });
  app.delete("/api/sms/settings/key", async (req, res) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== "approved" || caller.role !== "president") {
      res.status(403).json({ error: "\u09B6\u09C1\u09A7\u09C1 \u09B8\u09AD\u09BE\u09AA\u09A4\u09BF API Key \u09AE\u09C1\u099B\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    deleteVaultKey();
    const keyInfo = getEffectiveApiKey();
    res.json({
      ok: true,
      serverKeyPresent: keyInfo.source !== "none",
      keyMask: keyInfo.keyMask,
      keyIsSandbox: keyInfo.keyIsSandbox
    });
  });
  app.get("/api/sms/balance", async (req, res) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== "approved" || !SENDER_ROLES.has(caller.role)) {
      res.status(403).json({ error: "\u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8 \u09A6\u09C7\u0996\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
      return;
    }
    const keyInfo = getEffectiveApiKey();
    if (!keyInfo.key) {
      res.json({
        ok: false,
        balance: null,
        checkedAtIso: (/* @__PURE__ */ new Date()).toISOString(),
        errorMessage: "SendX API Key \u098F\u0996\u09A8\u09CB \u09B8\u09C7\u099F\u09BF\u0982\u09B8\u09C7 \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09BE \u09B9\u09AF\u09BC\u09A8\u09BF\u0964"
      });
      return;
    }
    const result = await fetchSendXBalance(keyInfo.key);
    res.json(result);
  });
  app.post("/api/sms/send", async (req, res) => {
    pruneIdempotencyCache();
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== "approved") {
      res.status(401).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" });
      return;
    }
    if (!SENDER_ROLES.has(caller.role)) {
      res.status(403).json({ error: "\u09B8\u09B0\u09BE\u09B8\u09B0\u09BF SMS \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
      return;
    }
    const templateKey = String(req.body?.templateKey || "");
    if (caller.role === "cashier" && templateKey !== "chanda_reminder") {
      res.status(403).json({ error: "\u0995\u09CD\u09AF\u09BE\u09B6\u09BF\u09AF\u09BC\u09BE\u09B0 \u09B6\u09C1\u09A7\u09C1 \u099A\u09BE\u0981\u09A6\u09BE \u09B0\u09BF\u09AE\u09BE\u0987\u09A8\u09CD\u09A1\u09BE\u09B0 SMS \u09AA\u09BE\u09A0\u09BE\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    const idempotencyKey = typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey.trim() : "";
    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 120) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u09B6\u09A8\u09BE\u0995\u09CD\u09A4\u0995\u09BE\u09B0\u09C0\u0964" });
      return;
    }
    const existingIdem = idempotencyCache.get(idempotencyKey);
    if (existingIdem) {
      if (existingIdem.state === "done" && existingIdem.response) {
        res.json({ ...existingIdem.response, deduplicated: true });
        return;
      }
      res.status(409).json({ error: "\u098F\u0987 \u09AC\u09BE\u09B0\u09CD\u09A4\u09BE\u099F\u09BF \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7\u0987 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09B9\u099A\u09CD\u099B\u09C7\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    const settings = await readSmsSettings(caller.idToken);
    if (!settings.enabled) {
      res.status(400).json({ error: "SMS \u09B8\u0982\u09AF\u09CB\u0997 \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u09AC\u09A8\u09CD\u09A7 \u0986\u099B\u09C7\u0964 \u09B8\u09AD\u09BE\u09AA\u09A4\u09BF \u09B8\u09C7\u099F\u09BF\u0982\u09B8 \u09A5\u09C7\u0995\u09C7 \u099A\u09BE\u09B2\u09C1 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    const keyInfo = getEffectiveApiKey();
    if (!keyInfo.key) {
      res.status(400).json({ error: "SendX API Key \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964" });
      return;
    }
    const testEnv = isTestEnvironment(req);
    const wantsSandbox = Boolean(req.body?.sandboxMode) || settings.sandboxMode || keyInfo.keyIsSandbox;
    if (wantsSandbox && !keyInfo.keyIsSandbox) {
      res.status(400).json({
        error: "\u099F\u09C7\u09B8\u09CD\u099F/\u09B8\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u09AC\u0995\u09CD\u09B8 \u09AE\u09CB\u09A1\u09C7 \u09B2\u09BE\u0987\u09AD API Key \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964 sxb_test_ \u09A6\u09BF\u09AF\u09BC\u09C7 \u09B6\u09C1\u09B0\u09C1 \u09B9\u0993\u09AF\u09BC\u09BE \u09B8\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u09AC\u0995\u09CD\u09B8 Key \u09A6\u09BF\u09A8\u0964"
      });
      return;
    }
    if (testEnv && !keyInfo.keyIsSandbox && !settings.enabled) {
      res.status(400).json({
        error: "\u099F\u09C7\u09B8\u09CD\u099F \u09AA\u09B0\u09BF\u09AC\u09C7\u09B6\u09C7 \u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u09B8\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u09AC\u0995\u09CD\u09B8 Key \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09BE\u09B0 \u09AA\u09B0\u09BE\u09AE\u09B0\u09CD\u09B6 \u09A6\u09C7\u0993\u09AF\u09BC\u09BE \u09B9\u09AF\u09BC\u0964"
      });
      return;
    }
    const rawRecipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
    if (rawRecipients.length === 0) {
      res.status(400).json({ error: "\u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u098F\u0995\u099C\u09A8 \u09B8\u09A0\u09BF\u0995 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09AE\u09CD\u09AC\u09B0\u09AF\u09C1\u0995\u09CD\u09A4 \u09AA\u09CD\u09B0\u09BE\u09AA\u0995 \u09A6\u09BF\u09A8\u0964" });
      return;
    }
    if (rawRecipients.length > 500) {
      res.status(400).json({ error: "\u098F\u0995\u09AC\u09BE\u09B0\u09C7 \u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09EB\u09E6\u09E6\u099F\u09BF \u09A8\u09AE\u09CD\u09AC\u09B0\u09C7 SMS \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09AF\u09BE\u09AC\u09C7\u0964" });
      return;
    }
    const validatedRecipients = [];
    for (const item of rawRecipients) {
      const phone = typeof item?.phone === "string" ? item.phone.trim() : "";
      const message = typeof item?.message === "string" ? item.message.trim() : "";
      const name = typeof item?.name === "string" ? item.name.trim().slice(0, 120) : phone;
      const key = typeof item?.key === "string" ? item.key.slice(0, 80) : phone;
      const memberId = typeof item?.memberId === "string" ? item.memberId.slice(0, 80) : void 0;
      if (!/^01[3-9]\d{8}$/.test(phone)) {
        res.status(400).json({ error: `\u0985\u09AC\u09C8\u09A7 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09AE\u09CD\u09AC\u09B0: ${phone}` });
        return;
      }
      if (!message || message.length > 1e3) {
        res.status(400).json({ error: "\u09AC\u09BE\u09B0\u09CD\u09A4\u09BE\u09B0 \u09B2\u09C7\u0996\u09BE \u0996\u09BE\u09B2\u09BF \u09AC\u09BE \u0985\u09A4\u09BF\u09B0\u09BF\u0995\u09CD\u09A4 \u09AC\u09A1\u09BC\u0964" });
        return;
      }
      if (/\{[^}]+\}/.test(message)) {
        res.status(400).json({
          error: "\u09AC\u09BE\u09B0\u09CD\u09A4\u09BE\u09AF\u09BC \u0985\u09AA\u09C2\u09B0\u09CD\u09A3 placeholder (\u09AF\u09C7\u09AE\u09A8 {\u09AC\u0995\u09C7\u09AF\u09BC\u09BE}) \u09B0\u09AF\u09BC\u09C7 \u0997\u09C7\u099B\u09C7\u0964 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB\u09B0 \u0986\u0997\u09C7 \u09A0\u09BF\u0995 \u0995\u09B0\u09C1\u09A8\u0964"
        });
        return;
      }
      validatedRecipients.push({
        key,
        memberId,
        name,
        phone,
        message,
        parts: calcSmsParts(message)
      });
    }
    const totalParts = validatedRecipients.reduce((s, r) => s + r.parts, 0);
    const bal = await fetchSendXBalance(keyInfo.key);
    if (!bal.ok) {
      res.status(400).json({
        error: bal.errorMessage || "\u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964 API Key \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    if (bal.balance !== null && bal.balance < totalParts) {
      res.status(400).json({
        error: `\u09AA\u09B0\u09CD\u09AF\u09BE\u09AA\u09CD\u09A4 \u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8 \u09A8\u09C7\u0987\u0964 \u09AA\u09CD\u09B0\u09AF\u09BC\u09CB\u099C\u09A8 ${totalParts}\u099F\u09BF SMS, \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8 ${bal.balance}\u099F\u09BF SMS\u0964`
      });
      return;
    }
    idempotencyCache.set(idempotencyKey, { state: "in_flight", at: Date.now() });
    const allSameMessage = validatedRecipients.every(
      (r) => r.message === validatedRecipients[0].message
    );
    const results = [];
    try {
      if (allSameMessage && validatedRecipients.length > 1) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 25e3);
        const bulkRes = await fetch(`${SENDX_BASE_URL}/api/v1/sms/bulk`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${keyInfo.key}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            to: validatedRecipients.map((r) => r.phone),
            message: validatedRecipients[0].message
          }),
          signal: ctrl.signal
        });
        clearTimeout(timer);
        const rawText = await bulkRes.text();
        let parsed = {};
        try {
          parsed = JSON.parse(rawText);
        } catch {
        }
        const perItemList = Array.isArray(parsed.results) ? parsed.results : Array.isArray(parsed.data?.results) ? parsed.data.results : null;
        if (perItemList && perItemList.length === validatedRecipients.length) {
          validatedRecipients.forEach((r, idx) => {
            const pItem = perItemList[idx] || {};
            const interpreted = interpretSendXStatus(bulkRes.ok, pItem, JSON.stringify(pItem));
            results.push({ ...r, ...interpreted });
          });
        } else {
          const interpreted = interpretSendXStatus(bulkRes.ok, parsed, rawText);
          validatedRecipients.forEach((r) => {
            results.push({
              ...r,
              ...interpreted,
              reason: !bulkRes.ok ? friendlySendXError(bulkRes.status, rawText) : interpreted.reason
            });
          });
        }
      } else {
        for (const r of validatedRecipients) {
          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 15e3);
            const sendRes = await fetch(`${SENDX_BASE_URL}/api/v1/sms/send`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${keyInfo.key}`,
                "Content-Type": "application/json",
                Accept: "application/json"
              },
              body: JSON.stringify({ to: r.phone, message: r.message }),
              signal: ctrl.signal
            });
            clearTimeout(timer);
            const rawText = await sendRes.text();
            let parsed = {};
            try {
              parsed = JSON.parse(rawText);
            } catch {
            }
            const interpreted = interpretSendXStatus(sendRes.ok, parsed, rawText);
            results.push({
              ...r,
              ...interpreted,
              reason: !sendRes.ok ? friendlySendXError(sendRes.status, rawText) : interpreted.reason
            });
          } catch (err) {
            results.push({
              ...r,
              status: "failed",
              reason: err instanceof Error && err.name === "AbortError" ? "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 \u09B8\u09AE\u09AF\u09BC\u09B8\u09C0\u09AE\u09BE \u09B6\u09C7\u09B7 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964" : "\u09A8\u09C7\u099F\u0993\u09AF\u09BC\u09BE\u09B0\u09CD\u0995 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE\u09AF\u09BC \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964"
            });
          }
        }
      }
      const sentCount = results.filter((r) => r.status === "sent").length;
      const pendingCount = results.filter((r) => r.status === "pending").length;
      const failedCount = results.filter((r) => r.status === "failed").length;
      const batchStatus = failedCount === results.length ? "failed" : sentCount === results.length ? "sent" : pendingCount > 0 && failedCount === 0 ? "pending" : "partial";
      const responsePayload = {
        ok: true,
        sandboxMode: keyInfo.keyIsSandbox,
        isTestEnv: testEnv,
        batchStatus,
        sentCount,
        pendingCount,
        failedCount,
        totalSmsParts: totalParts,
        recipients: results
      };
      idempotencyCache.set(idempotencyKey, {
        state: "done",
        response: responsePayload,
        at: Date.now()
      });
      res.json(responsePayload);
    } catch (err) {
      idempotencyCache.delete(idempotencyKey);
      res.status(502).json({
        error: err instanceof Error && err.name === "AbortError" ? "SendX \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09B8\u09AE\u09AF\u09BC\u09AE\u09A4\u09CB \u09B8\u09BE\u09A1\u09BC\u09BE \u09A6\u09C7\u09AF\u09BC\u09A8\u09BF\u0964" : "SendX \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09B8\u0982\u09AF\u09CB\u0997 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964"
      });
    }
  });
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
void startServer();
