// server.ts
import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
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
  const httpServer = http.createServer(app);
  app.use(
    express.json({
      limit: "512kb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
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
  const CLUB_VAULT_FILE = path.resolve(process.cwd(), ".club-vault.json");
  const OWNER_CLUB_ID = "banbaria-genius-student-club";
  function getClubVaultKey() {
    const material = process.env.CLUB_VAULT_SECRET || process.env.SMS_VAULT_SECRET || `club-manager-vault:${fbConfig.projectId}:${fbConfig.firestoreDatabaseId}`;
    return crypto.createHash("sha256").update(material).digest();
  }
  function readClubVaultMap() {
    try {
      if (!fs.existsSync(CLUB_VAULT_FILE)) return {};
      return JSON.parse(fs.readFileSync(CLUB_VAULT_FILE, "utf8"));
    } catch {
      return {};
    }
  }
  function writeClubVaultMap(map) {
    fs.writeFileSync(CLUB_VAULT_FILE, JSON.stringify(map), { encoding: "utf8", mode: 384 });
  }
  function encryptClubSecret(clubId, secretName, plaintext) {
    const key = crypto.createHash("sha256").update(`${getClubVaultKey().toString("hex")}:${clubId}:${secretName}`).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      iv: iv.toString("base64"),
      tag: tag.toString("base64"),
      data: encrypted.toString("base64"),
      mask: maskKey(plaintext),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  async function verifyClubPresident(req, clubId) {
    const caller = await verifyCaller(req);
    if (!caller) return null;
    if (clubId === OWNER_CLUB_ID) {
      return caller.status === "approved" && caller.role === "president" ? caller : null;
    }
    try {
      const mUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(
        fbConfig.firestoreDatabaseId
      )}/documents/clubMemberships/${encodeURIComponent(`${caller.uid}_${clubId}`)}`;
      const mRes = await fetch(mUrl, {
        headers: { Authorization: `Bearer ${caller.idToken}` }
      });
      if (!mRes.ok) return null;
      const mData = await mRes.json();
      const fields = mData.fields || {};
      const role = fsString(fields.role);
      const status = fsString(fields.status);
      if (status === "active" && role === "president") {
        return caller;
      }
      return null;
    } catch {
      return null;
    }
  }
  function isValidClubIdParam(id) {
    return /^[a-zA-Z0-9_-]{3,128}$/.test(id);
  }
  app.get("/api/clubs/:clubId/secrets/status", async (req, res) => {
    const clubId = String(req.params.clubId || "").trim();
    if (!isValidClubIdParam(clubId)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0995\u09CD\u09B2\u09BE\u09AC \u0986\u0987\u09A1\u09BF\u0964" });
      return;
    }
    const caller = await verifyClubPresident(req, clubId);
    if (!caller) {
      res.status(403).json({ error: "\u09B6\u09C1\u09A7\u09C1 \u09B8\u0982\u09B6\u09CD\u09B2\u09BF\u09B7\u09CD\u099F \u0995\u09CD\u09B2\u09BE\u09AC\u09C7\u09B0 \u09B8\u09AD\u09BE\u09AA\u09A4\u09BF \u098F\u0987 \u09B8\u09C7\u099F\u09BF\u0982\u09B8 \u09A6\u09C7\u0996\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    const map = readClubVaultMap();
    const entry = map[clubId] || {};
    res.json({
      sendxConfigured: Boolean(entry.sendx?.mask),
      sendxMask: entry.sendx?.mask || "",
      payverifyConfigured: Boolean(entry.payverify?.mask),
      payverifyMask: entry.payverify?.mask || ""
    });
  });
  app.post("/api/clubs/:clubId/secrets", async (req, res) => {
    const clubId = String(req.params.clubId || "").trim();
    if (!isValidClubIdParam(clubId)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0995\u09CD\u09B2\u09BE\u09AC \u0986\u0987\u09A1\u09BF\u0964" });
      return;
    }
    const caller = await verifyClubPresident(req, clubId);
    if (!caller) {
      res.status(403).json({ error: "\u09B6\u09C1\u09A7\u09C1 \u09B8\u0982\u09B6\u09CD\u09B2\u09BF\u09B7\u09CD\u099F \u0995\u09CD\u09B2\u09BE\u09AC\u09C7\u09B0 \u09B8\u09AD\u09BE\u09AA\u09A4\u09BF \u0997\u09CB\u09AA\u09A8 \u0995\u09C0 \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    const secretType = String(req.body?.type || "");
    const rawValue = typeof req.body?.value === "string" ? req.body.value.trim() : "";
    if (secretType !== "sendx" && secretType !== "payverify") {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u09B8\u09C7\u099F\u09BF\u0982\u09B8\u09C7\u09B0 \u09A7\u09B0\u09A8\u0964" });
      return;
    }
    if (!rawValue || rawValue.length < 8 || rawValue.length > 240) {
      res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 API Key \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
      return;
    }
    if (secretType === "sendx" && !rawValue.startsWith("sxb_")) {
      res.status(400).json({ error: "SendX API Key \u0985\u09AC\u09B6\u09CD\u09AF\u0987 sxb_ \u09A6\u09BF\u09AF\u09BC\u09C7 \u09B6\u09C1\u09B0\u09C1 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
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
        mask: prev[secretType]?.mask || ""
      });
    } catch {
      res.status(500).json({ error: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u0995\u09C0 \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" });
    }
  });
  const PLAN_PRICE_MAP = {
    starter: { name: "Starter", monthly: 199, yearly: 1990 },
    standard: { name: "Standard", monthly: 399, yearly: 3990 },
    vip: { name: "VIP", monthly: 699, yearly: 6990 }
  };
  const pendingBillingSessions = /* @__PURE__ */ new Map();
  const processedPayVerifyEvents = /* @__PURE__ */ new Set();
  let lastPayVerifyWebhook = null;
  app.get("/api/billing/payverify-status", (_req, res) => {
    const payverifyBase = (process.env.PAYVERIFY_API_BASE || "").trim();
    const payverifyKey = (process.env.PAYVERIFY_STORE_KEY || "").trim();
    const webhookSecret = (process.env.PAYVERIFY_WEBHOOK_SECRET || "").trim();
    res.json({
      configured: Boolean(payverifyBase && payverifyKey),
      webhookConfigured: Boolean(webhookSecret),
      lastWebhookAt: lastPayVerifyWebhook?.at || null,
      lastEventId: lastPayVerifyWebhook?.eventId || null
    });
  });
  app.post("/api/billing/checkout", async (req, res) => {
    const clubId = typeof req.body?.clubId === "string" ? req.body.clubId.trim() : "";
    const planId = typeof req.body?.planId === "string" ? req.body.planId.trim().toLowerCase() : "";
    const billingCycle = req.body?.billingCycle === "yearly" ? "yearly" : "monthly";
    const rawCouponCode = typeof req.body?.couponCode === "string" ? req.body.couponCode.trim().toUpperCase() : "";
    if (!isValidClubIdParam(clubId)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0995\u09CD\u09B2\u09BE\u09AC \u0986\u0987\u09A1\u09BF\u0964" });
      return;
    }
    if (clubId === OWNER_CLUB_ID) {
      res.status(400).json({ error: "\u09AE\u09BE\u09B2\u09BF\u0995\u09C7\u09B0 \u09A8\u09BF\u099C\u09B8\u09CD\u09AC \u0995\u09CD\u09B2\u09BE\u09AC \u0986\u099C\u09C0\u09AC\u09A8 \u09AB\u09CD\u09B0\u09BF \u2014 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AA\u09CD\u09B0\u09AF\u09BC\u09CB\u099C\u09A8 \u09A8\u09C7\u0987\u0964" });
      return;
    }
    const caller = await verifyClubPresident(req, clubId);
    if (!caller) {
      res.status(403).json({ error: "\u09B6\u09C1\u09A7\u09C1 \u0995\u09CD\u09B2\u09BE\u09AC\u09C7\u09B0 \u09B8\u09AD\u09BE\u09AA\u09A4\u09BF \u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09AA\u09B6\u09A8 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    try {
      const sUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformSettings/public`;
      const sRes = await fetch(sUrl);
      if (sRes.ok) {
        const sData = await sRes.json();
        if (!fsBool(sData.fields?.sellModeEnabled, false)) {
          res.status(400).json({ error: "\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u09AC\u09BF\u0995\u09CD\u09B0\u09BF \u09AC\u09A8\u09CD\u09A7 \u0986\u099B\u09C7 \u2014 \u0985\u09CD\u09AF\u09BE\u09AA \u098F\u0996\u09A8 \u09B8\u09AC\u09BE\u09B0 \u099C\u09A8\u09CD\u09AF \u09AB\u09CD\u09B0\u09BF \u0993 \u0989\u09A8\u09CD\u09AE\u09C1\u0995\u09CD\u09A4\u0964" });
          return;
        }
      }
    } catch {
    }
    let planInfo = PLAN_PRICE_MAP[planId];
    try {
      const pUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/plans/${encodeURIComponent(planId)}`;
      const pRes = await fetch(pUrl);
      if (pRes.ok) {
        const pData = await pRes.json();
        const fields = pData.fields || {};
        if (fsBool(fields.archived, false) || !fsBool(fields.sellEnabled, fsBool(fields.isActive, true))) {
          res.status(400).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8\u099F\u09BF \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u09AC\u09BF\u0995\u09CD\u09B0\u09BF\u09B0 \u099C\u09A8\u09CD\u09AF \u099A\u09BE\u09B2\u09C1 \u09A8\u09C7\u0987\u0964" });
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
    }
    if (!planInfo) {
      res.status(400).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8\u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC\u0964" });
      return;
    }
    const originalAmount = billingCycle === "yearly" ? planInfo.yearly : planInfo.monthly;
    let discountAmount = 0;
    let finalAmount = originalAmount;
    let appliedCouponId = "";
    let appliedCouponCode = "";
    if (rawCouponCode) {
      try {
        const cUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          fbConfig.projectId
        )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformCoupons?pageSize=200`;
        const cRes = await fetch(cUrl, {
          headers: { Authorization: `Bearer ${caller.idToken}` }
        });
        if (cRes.ok) {
          const cJson = await cRes.json();
          const matched = (cJson.documents || []).find(
            (docItem) => fsString(docItem.fields?.code).toUpperCase() === rawCouponCode && !fsBool(docItem.fields?.archived, false)
          );
          if (!matched?.fields) {
            res.status(400).json({ error: "\u0995\u09C1\u09AA\u09A8 \u0995\u09CB\u09A1\u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC\u0964" });
            return;
          }
          const cf = matched.fields;
          const active = fsBool(cf.active, false);
          const expiresAt = fsString(cf.expiresAt);
          const maxUses = Number(cf.maxUses?.integerValue ?? cf.maxUses?.doubleValue ?? 0);
          const usedCount = Number(cf.usedCount?.integerValue ?? cf.usedCount?.doubleValue ?? 0);
          const cPlanId = fsString(cf.planId);
          const minAmt = Number(cf.minAmount?.integerValue ?? cf.minAmount?.doubleValue ?? 0);
          const dType = fsString(cf.discountType) || "percent";
          const dVal = Number(cf.discountValue?.integerValue ?? cf.discountValue?.doubleValue ?? 0);
          const todayIso = new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10);
          if (!active) {
            res.status(400).json({ error: "\u098F\u0987 \u0995\u09C1\u09AA\u09A8 \u0995\u09CB\u09A1\u099F\u09BF \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u09AC\u09A8\u09CD\u09A7 \u0986\u099B\u09C7\u0964" });
            return;
          }
          if (expiresAt && expiresAt < todayIso) {
            res.status(400).json({ error: "\u098F\u0987 \u0995\u09C1\u09AA\u09A8 \u0995\u09CB\u09A1\u099F\u09BF\u09B0 \u09AE\u09C7\u09AF\u09BC\u09BE\u09A6 \u09B6\u09C7\u09B7 \u09B9\u09AF\u09BC\u09C7 \u0997\u09C7\u099B\u09C7\u0964" });
            return;
          }
          if (maxUses > 0 && usedCount >= maxUses) {
            res.status(400).json({ error: "\u098F\u0987 \u0995\u09C1\u09AA\u09A8\u09C7\u09B0 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u09B8\u09C0\u09AE\u09BE \u09AA\u09C2\u09B0\u09CD\u09A3 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964" });
            return;
          }
          if (cPlanId && cPlanId !== planId) {
            res.status(400).json({ error: "\u098F\u0987 \u0995\u09C1\u09AA\u09A8\u099F\u09BF \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09AA\u09CD\u09B0\u09AF\u09CB\u099C\u09CD\u09AF \u09A8\u09AF\u09BC\u0964" });
            return;
          }
          if (minAmt > 0 && originalAmount < minAmt) {
            res.status(400).json({ error: `\u09A8\u09CD\u09AF\u09C2\u09A8\u09A4\u09AE \u09F3${minAmt} \u09AE\u09C2\u09B2\u09CD\u09AF\u09C7\u09B0 \u09AA\u09CD\u09AF\u09BE\u0995\u09C7\u099C\u09C7 \u0995\u09C1\u09AA\u09A8\u099F\u09BF \u09AA\u09CD\u09B0\u09AF\u09CB\u099C\u09CD\u09AF\u0964` });
            return;
          }
          const rawDisc = dType === "percent" ? Math.round(originalAmount * dVal / 100) : Math.round(dVal);
          discountAmount = Math.max(0, Math.min(originalAmount, rawDisc));
          finalAmount = Math.max(0, originalAmount - discountAmount);
          appliedCouponId = fsString(cf.id);
          appliedCouponCode = rawCouponCode;
        }
      } catch {
      }
    }
    const payverifyBase = (process.env.PAYVERIFY_API_BASE || "").trim().replace(/\/+$/, "");
    const payverifyKey = (process.env.PAYVERIFY_STORE_KEY || "").trim();
    const sessionId = `pv_${crypto.randomBytes(12).toString("hex")}`;
    pendingBillingSessions.set(sessionId, {
      sessionId,
      clubId,
      planId,
      billingCycle,
      originalAmount,
      discountAmount,
      amount: finalAmount,
      couponId: appliedCouponId || void 0,
      couponCode: appliedCouponCode || void 0,
      status: "pending",
      createdAt: Date.now()
    });
    if (!payverifyBase || !payverifyKey) {
      res.status(200).json({
        ok: true,
        configured: false,
        sessionId,
        amount: finalAmount,
        originalAmount,
        discountAmount,
        couponCode: appliedCouponCode || void 0,
        currency: "BDT",
        planName: planInfo.name,
        billingCycle,
        message: "PayVerify \u0985\u09A8\u09B2\u09BE\u0987\u09A8 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u0997\u09C7\u099F\u0993\u09AF\u09BC\u09C7 \u098F\u0996\u09A8\u09CB \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09BE \u09B9\u09AF\u09BC\u09A8\u09BF\u0964 \u09A8\u09BF\u099A\u09C7\u09B0 \u09AE\u09CD\u09AF\u09BE\u09A8\u09C1\u09AF\u09BC\u09BE\u09B2 TrxID \u09AB\u09B0\u09CD\u09AE \u09A5\u09C7\u0995\u09C7 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8 \u098F\u09AC\u0982 \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09B2\u09C7 \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8 \u09B8\u0995\u09CD\u09B0\u09BF\u09AF\u09BC \u09B9\u09AC\u09C7\u0964"
      });
      return;
    }
    try {
      const origin = (process.env.APP_URL || "").replace(/\/+$/, "");
      const pvRes = await fetch(`${payverifyBase}/api/v1/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${payverifyKey}`,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          reference_id: sessionId,
          amount: finalAmount,
          currency: "BDT",
          description: `${planInfo.name} (${billingCycle === "yearly" ? "\u09AC\u09BE\u09B0\u09CD\u09B7\u09BF\u0995" : "\u09AE\u09BE\u09B8\u09BF\u0995"})`,
          metadata: {
            clubId,
            planId,
            billingCycle,
            presidentUid: caller.uid,
            originalAmount,
            discountAmount,
            couponCode: appliedCouponCode
          },
          success_url: origin ? `${origin}/club-app?billing=return&session=${sessionId}` : void 0,
          cancel_url: origin ? `${origin}/club-app?billing=cancel&session=${sessionId}` : void 0,
          webhook_url: origin ? `${origin}/api/webhooks/payverify` : void 0
        })
      });
      const pvData = await pvRes.json().catch(() => ({}));
      const checkoutUrl = pvData.checkout_url || pvData.payment_url || pvData.url || "";
      if (!pvRes.ok || !checkoutUrl) {
        pendingBillingSessions.delete(sessionId);
        res.status(502).json({
          error: pvData.message || "PayVerify \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09B8\u09C7\u09B6\u09A8 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964 \u09AA\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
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
        couponCode: appliedCouponCode || void 0,
        currency: "BDT",
        planName: planInfo.name,
        billingCycle
      });
    } catch {
      pendingBillingSessions.delete(sessionId);
      res.status(502).json({ error: "PayVerify \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09B8\u0982\u09AF\u09CB\u0997 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964" });
    }
  });
  app.post("/api/billing/cancel", async (req, res) => {
    const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
    const session = pendingBillingSessions.get(sessionId);
    if (!session) {
      res.json({ ok: true, status: "cancelled" });
      return;
    }
    const caller = await verifyClubPresident(req, session.clubId);
    if (!caller) {
      res.status(403).json({ error: "\u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987\u0964" });
      return;
    }
    if (session.status === "pending") {
      session.status = "cancelled";
      pendingBillingSessions.set(sessionId, session);
    }
    res.json({ ok: true, sessionId, status: session.status });
  });
  const pendingDuesSessions = /* @__PURE__ */ new Map();
  app.post("/api/dues/checkout", async (req, res) => {
    const caller = await verifyCaller(req);
    if (!caller || caller.status !== "approved") {
      res.status(401).json({ error: "\u0985\u09A8\u09B2\u09BE\u0987\u09A8\u09C7 \u099A\u09BE\u0981\u09A6\u09BE \u09A6\u09BF\u09A4\u09C7 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    const memberId = typeof req.body?.memberId === "string" ? req.body.memberId.trim() : "";
    const memberName = typeof req.body?.memberName === "string" ? req.body.memberName.trim().slice(0, 120) : caller.name;
    const month = typeof req.body?.month === "string" ? req.body.month.trim() : "";
    const fundId = typeof req.body?.fundId === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(req.body.fundId.trim()) ? req.body.fundId.trim() : "main";
    const amount = Number(req.body?.amount);
    if (!memberId || !/^\d{4}-\d{2}$/.test(month) || !Number.isFinite(amount) || amount <= 0 || amount > 1e6) {
      res.status(400).json({ error: "\u099A\u09BE\u0981\u09A6\u09BE\u09B0 \u09A4\u09A5\u09CD\u09AF \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC\u0964" });
      return;
    }
    const payverifyBase = (process.env.PAYVERIFY_API_BASE || "").trim().replace(/\/+$/, "");
    const payverifyKey = (process.env.PAYVERIFY_STORE_KEY || "").trim();
    const sessionId = `dues_${crypto.randomBytes(12).toString("hex")}`;
    pendingDuesSessions.set(sessionId, {
      sessionId,
      ownerUid: caller.uid,
      memberId,
      memberName,
      month,
      amount: Math.round(amount),
      fundId,
      status: "pending",
      createdAt: Date.now()
    });
    if (!payverifyBase || !payverifyKey) {
      res.status(200).json({
        ok: true,
        configured: false,
        sessionId,
        amount: Math.round(amount),
        currency: "BDT",
        month,
        message: "PayVerify \u0985\u09A8\u09B2\u09BE\u0987\u09A8 \u0997\u09C7\u099F\u0993\u09AF\u09BC\u09C7 \u098F\u0996\u09A8\u09CB \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u0995\u09A8\u09AB\u09BF\u0997\u09BE\u09B0 \u0995\u09B0\u09BE \u09B9\u09AF\u09BC\u09A8\u09BF\u0964 \u0986\u09AA\u09BE\u09A4\u09A4 \u09AC\u09BF\u0995\u09BE\u09B6/\u09A8\u0997\u09A6/\u0995\u09CD\u09AF\u09BE\u09B6-\u098F \u0995\u09CD\u09AF\u09BE\u09B6\u09BF\u09AF\u09BC\u09BE\u09B0\u09C7\u09B0 \u09AE\u09BE\u09A7\u09CD\u09AF\u09AE\u09C7 \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7 \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    try {
      const origin = (process.env.APP_URL || "").replace(/\/+$/, "");
      const pvRes = await fetch(`${payverifyBase}/api/v1/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${payverifyKey}`,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          reference_id: sessionId,
          amount: Math.round(amount),
          currency: "BDT",
          description: `\u09AE\u09BE\u09B8\u09BF\u0995 \u099A\u09BE\u0981\u09A6\u09BE (${month}) \u2014 ${memberName}`,
          metadata: { kind: "dues", memberId, month, fundId, payerUid: caller.uid },
          success_url: origin ? `${origin}/finance/dues?dues=return&session=${sessionId}` : void 0,
          cancel_url: origin ? `${origin}/finance/dues?dues=cancel&session=${sessionId}` : void 0,
          webhook_url: origin ? `${origin}/api/webhooks/payverify` : void 0
        })
      });
      const pvData = await pvRes.json().catch(() => ({}));
      const checkoutUrl = pvData.checkout_url || pvData.payment_url || pvData.url || "";
      if (!pvRes.ok || !checkoutUrl) {
        pendingDuesSessions.delete(sessionId);
        res.status(502).json({
          error: pvData.message || "PayVerify \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09B8\u09C7\u09B6\u09A8 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964"
        });
        return;
      }
      res.json({
        ok: true,
        configured: true,
        sessionId,
        checkoutUrl,
        amount: Math.round(amount),
        currency: "BDT",
        month
      });
    } catch {
      pendingDuesSessions.delete(sessionId);
      res.status(502).json({ error: "PayVerify \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09B8\u0982\u09AF\u09CB\u0997 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964" });
    }
  });
  app.post("/api/dues/cancel", async (req, res) => {
    const caller = await verifyCaller(req);
    if (!caller) {
      res.status(401).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AA\u09CD\u09B0\u09AF\u09BC\u09CB\u099C\u09A8\u0964" });
      return;
    }
    const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
    const session = pendingDuesSessions.get(sessionId);
    if (session && session.ownerUid !== caller.uid) {
      res.status(403).json({ error: "\u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987\u0964" });
      return;
    }
    if (session && session.status === "pending") {
      session.status = "cancelled";
      pendingDuesSessions.set(sessionId, session);
    }
    res.json({ ok: true, sessionId, status: session?.status || "cancelled" });
  });
  app.get("/api/dues/session/:sessionId", async (req, res) => {
    const caller = await verifyCaller(req);
    if (!caller) {
      res.status(401).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AA\u09CD\u09B0\u09AF\u09BC\u09CB\u099C\u09A8\u0964" });
      return;
    }
    const sessionId = String(req.params.sessionId || "").trim();
    const session = pendingDuesSessions.get(sessionId);
    if (!session) {
      res.status(404).json({ error: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09B8\u09C7\u09B6\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" });
      return;
    }
    if (session.ownerUid !== caller.uid && !COMMITTEE_ROLES.has(caller.role)) {
      res.status(403).json({ error: "\u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987\u0964" });
      return;
    }
    res.json({ ok: true, session });
  });
  app.post("/api/webhooks/payverify", (req, res) => {
    const secret = (process.env.PAYVERIFY_WEBHOOK_SECRET || "").trim();
    if (!secret) {
      res.status(503).json({ error: "Webhook secret not configured" });
      return;
    }
    const rawBody = req.rawBody;
    const providedSig = String(
      req.headers["x-payverify-signature"] || req.headers["x-webhook-signature"] || ""
    ).trim().replace(/^sha256=/, "");
    if (!rawBody || !providedSig) {
      res.status(401).json({ error: "Missing signature" });
      return;
    }
    const expectedSig = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const a = Buffer.from(providedSig, "hex");
    const b = Buffer.from(expectedSig, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: "Invalid signature" });
      return;
    }
    const eventType = String(req.body?.event || req.body?.type || "").trim();
    const eventId = String(req.body?.id || req.body?.event_id || req.body?.reference_id || "").trim();
    if (eventType !== "payment.confirmed") {
      res.json({ received: true, ignored: true });
      return;
    }
    if (!eventId || processedPayVerifyEvents.has(eventId)) {
      res.json({ received: true, deduplicated: true });
      return;
    }
    processedPayVerifyEvents.add(eventId);
    lastPayVerifyWebhook = { at: (/* @__PURE__ */ new Date()).toISOString(), eventId };
    const refId = String(req.body?.reference_id || req.body?.data?.reference_id || "").trim();
    const billingSession = pendingBillingSessions.get(refId);
    if (billingSession && billingSession.status === "pending") {
      billingSession.status = "confirmed";
      pendingBillingSessions.set(refId, billingSession);
    }
    const duesSession = pendingDuesSessions.get(refId);
    if (duesSession && duesSession.status === "pending") {
      duesSession.status = "confirmed";
      pendingDuesSessions.set(refId, duesSession);
    }
    res.json({
      received: true,
      activated: Boolean(billingSession || duesSession),
      kind: duesSession ? "dues" : billingSession ? "billing" : "unknown",
      eventId
    });
  });
  let seoCache = null;
  let seoSlugsCache = null;
  const imageBlobCache = /* @__PURE__ */ new Map();
  function escapeHtmlAttr(str) {
    return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function escapeXml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function getRequestOrigin(req) {
    const envUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
    if (envUrl && envUrl.startsWith("http")) return envUrl;
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000").split(",")[0].trim();
    return `${proto}://${host}`;
  }
  async function fetchPublicSeoSettings() {
    if (seoCache && Date.now() - seoCache.fetchedAt < 15e3) {
      return seoCache;
    }
    const defaults = {
      fetchedAt: Date.now(),
      appName: "Club Manager",
      seoTitle: "Club Manager \u2014 \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u0995\u09CD\u09B2\u09BE\u09AC \u0993 \u09B8\u0982\u0997\u09A0\u09A8 \u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE \u0985\u09CD\u09AF\u09BE\u09AA",
      seoDescription: "\u09AF\u09C7\u0995\u09CB\u09A8\u09CB \u0995\u09CD\u09B2\u09BE\u09AC \u09AC\u09BE \u09B8\u0982\u0997\u09A0\u09A8\u09C7\u09B0 \u09B8\u09A6\u09B8\u09CD\u09AF \u09A4\u09BE\u09B2\u09BF\u0995\u09BE, \u09AE\u09BE\u09B8\u09BF\u0995 \u099A\u09BE\u0981\u09A6\u09BE, \u09A4\u09B9\u09AC\u09BF\u09B2 \u09B9\u09BF\u09B8\u09BE\u09AC, \u09A8\u09CB\u099F\u09BF\u09B6, \u0996\u09C7\u09B2\u09BE\u09A7\u09C1\u09B2\u09BE, \u099F\u09C1\u09B0\u09CD\u09A8\u09BE\u09AE\u09C7\u09A8\u09CD\u099F \u0993 \u099A\u09CD\u09AF\u09BE\u099F \u09AA\u09B0\u09BF\u099A\u09BE\u09B2\u09A8\u09BE \u0995\u09B0\u09C1\u09A8 \u098F\u0995 \u09A8\u09BF\u09B0\u09BE\u09AA\u09A6 \u0985\u09CD\u09AF\u09BE\u09AA\u09C7\u0964",
      seoKeywords: "club manager bangladesh, \u0995\u09CD\u09B2\u09BE\u09AC \u09AE\u09CD\u09AF\u09BE\u09A8\u09C7\u099C\u09BE\u09B0, \u0995\u09CD\u09B2\u09BE\u09AC \u09B9\u09BF\u09B8\u09BE\u09AC \u0985\u09CD\u09AF\u09BE\u09AA, \u09B8\u09A6\u09B8\u09CD\u09AF \u09A4\u09BE\u09B2\u09BF\u0995\u09BE, \u099A\u09BE\u0981\u09A6\u09BE \u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE",
      canonicalUrl: "",
      ogTitle: "",
      ogDescription: "",
      hasOgImage: false,
      hasFavicon: false,
      landingEnabled: true
    };
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformSettings/public`;
      const res = await fetch(url);
      if (!res.ok) {
        seoCache = defaults;
        return defaults;
      }
      const data = await res.json();
      const f = data.fields || {};
      const appName = fsString(f.appName) || defaults.appName;
      const seoTitle = fsString(f.seoTitle) || `${appName} \u2014 \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u0995\u09CD\u09B2\u09BE\u09AC \u0993 \u09B8\u0982\u0997\u09A0\u09A8 \u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE \u0985\u09CD\u09AF\u09BE\u09AA`;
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
        landingEnabled: fsBool(f.landingEnabled, true)
      };
      return seoCache;
    } catch {
      return defaults;
    }
  }
  async function fetchPublicImageDoc(docId) {
    const cached = imageBlobCache.get(docId);
    if (cached && Date.now() - cached.fetchedAt < 3e4) {
      return { mime: cached.mime, buf: cached.buf };
    }
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/platformSettings/${docId}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const dataUrl = fsString(data.fields?.dataUrl);
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) return null;
      const entry = {
        fetchedAt: Date.now(),
        mime: match[1],
        buf: Buffer.from(match[2], "base64")
      };
      imageBlobCache.set(docId, entry);
      return { mime: entry.mime, buf: entry.buf };
    } catch {
      return null;
    }
  }
  async function fetchPublicClubSlugs() {
    if (seoSlugsCache && Date.now() - seoSlugsCache.fetchedAt < 6e4) {
      return seoSlugsCache.slugs;
    }
    const slugs = /* @__PURE__ */ new Set(["banbaria"]);
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/clubSlugs?pageSize=200`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        for (const doc of data.documents || []) {
          const active = fsBool(doc.fields?.active, true);
          const slug = fsString(doc.fields?.slug) || String(doc.name || "").split("/").pop() || "";
          if (active && /^[a-z0-9-]{2,60}$/.test(slug)) {
            slugs.add(slug);
          }
        }
      }
    } catch {
    }
    const list = [...slugs];
    seoSlugsCache = { fetchedAt: Date.now(), slugs: list };
    return list;
  }
  function replaceMetaTag(html, attr, key, value) {
    const tagRegex = new RegExp(`<meta[^>]*${attr}=["']${key}["'][^>]*>`, "i");
    const replacement = `<meta ${attr}="${key}" content="${value}" />`;
    if (tagRegex.test(html)) {
      return html.replace(tagRegex, replacement);
    }
    return html.replace("</head>", `    ${replacement}
  </head>`);
  }
  function injectSeoIntoHtml(html, seo, req) {
    const origin = getRequestOrigin(req);
    const canonicalBase = (seo.canonicalUrl || origin).replace(/\/+$/, "");
    const safePath = req.path && req.path.startsWith("/") ? req.path : "/";
    const canonical = `${canonicalBase}${safePath === "/" ? "/" : safePath}`;
    const title = escapeHtmlAttr(seo.seoTitle);
    const desc = escapeHtmlAttr(seo.seoDescription);
    const ogTitle = escapeHtmlAttr(seo.ogTitle || seo.seoTitle);
    const ogDesc = escapeHtmlAttr(seo.ogDescription || seo.seoDescription);
    const keywords = escapeHtmlAttr(seo.seoKeywords);
    const siteName = escapeHtmlAttr(seo.appName);
    const ogImageUrl = `${origin}/og-image.jpg`;
    const faviconUrl = seo.hasFavicon ? `${origin}/favicon.png` : "";
    let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`).replace(/<link[^>]*rel=["']canonical["'][^>]*>\s*/gi, "").replace(/<script[^>]*id=["']club-manager-jsonld["'][^>]*>[\s\S]*?<\/script>\s*/gi, "");
    out = replaceMetaTag(out, "name", "description", desc);
    out = replaceMetaTag(out, "name", "keywords", keywords);
    out = replaceMetaTag(out, "property", "og:title", ogTitle);
    out = replaceMetaTag(out, "property", "og:description", ogDesc);
    out = replaceMetaTag(out, "property", "og:site_name", siteName);
    out = replaceMetaTag(out, "property", "og:url", escapeHtmlAttr(canonical));
    out = replaceMetaTag(out, "name", "twitter:title", ogTitle);
    out = replaceMetaTag(out, "name", "twitter:description", ogDesc);
    const extraTags = [
      `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />`
    ];
    if (ogImageUrl) {
      extraTags.push(
        `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
        `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`
      );
    }
    if (faviconUrl) {
      extraTags.push(`<link rel="icon" type="image/png" href="${escapeHtmlAttr(faviconUrl)}" />`);
    }
    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: seo.appName,
      applicationCategory: "BusinessApplication",
      operatingSystem: "All",
      description: seo.seoDescription,
      url: canonical
    }).replace(/</g, "\\u003c");
    extraTags.push(`<script id="club-manager-jsonld" type="application/ld+json">${jsonLd}</script>`);
    out = out.replace("</head>", `    ${extraTags.join("\n    ")}
  </head>`);
    return out;
  }
  app.get("/robots.txt", async (req, res) => {
    const seo = await fetchPublicSeoSettings();
    const base = (seo.canonicalUrl || getRequestOrigin(req)).replace(/\/+$/, "");
    const body = [
      "User-agent: *",
      "Allow: /",
      "Allow: /pricing",
      "Allow: /c/",
      "Allow: /verify",
      "Allow: /apply",
      "Allow: /create-club",
      "Disallow: /admin",
      "Disallow: /admin-login",
      "Disallow: /home",
      "Disallow: /members",
      "Disallow: /finance",
      "Disallow: /chat",
      "Disallow: /settings",
      "Disallow: /profile",
      "Disallow: /approvals",
      "Disallow: /api/",
      `Sitemap: ${base}/sitemap.xml`,
      ""
    ].join("\n");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(body);
  });
  app.get("/sitemap.xml", async (req, res) => {
    const seo = await fetchPublicSeoSettings();
    const base = (seo.canonicalUrl || getRequestOrigin(req)).replace(/\/+$/, "");
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const urls = [
      { loc: `${base}/`, priority: "1.0", changefreq: "weekly" },
      { loc: `${base}/pricing`, priority: "0.9", changefreq: "weekly" },
      { loc: `${base}/create-club`, priority: "0.8", changefreq: "monthly" },
      { loc: `${base}/verify`, priority: "0.6", changefreq: "monthly" },
      { loc: `${base}/apply`, priority: "0.7", changefreq: "monthly" }
    ];
    const slugs = await fetchPublicClubSlugs();
    for (const s of slugs) {
      urls.push({
        loc: `${base}/c/${encodeURIComponent(s)}`,
        priority: "0.8",
        changefreq: "weekly"
      });
      urls.push({
        loc: `${base}/c/${encodeURIComponent(s)}/apply`,
        priority: "0.6",
        changefreq: "monthly"
      });
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(
      (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
    ).join("\n")}
</urlset>
`;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(xml);
  });
  app.get("/og-image.jpg", async (_req, res) => {
    const img = await fetchPublicImageDoc("ogImage") || await fetchPublicImageDoc("logo");
    if (!img) {
      res.status(404).end();
      return;
    }
    res.setHeader("Content-Type", img.mime);
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(img.buf);
  });
  app.get("/favicon.png", async (_req, res) => {
    const img = await fetchPublicImageDoc("favicon") || await fetchPublicImageDoc("logo");
    if (!img) {
      res.status(404).end();
      return;
    }
    res.setHeader("Content-Type", img.mime);
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(img.buf);
  });
  app.post("/api/seo/invalidate", async (req, res) => {
    const authHeader = String(req.headers.authorization || "");
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!idToken || idToken.length < 20) {
      res.status(401).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AA\u09CD\u09B0\u09AF\u09BC\u09CB\u099C\u09A8\u0964" });
      return;
    }
    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken })
        }
      );
      if (!lookupRes.ok) {
        res.status(401).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" });
        return;
      }
      const data = await lookupRes.json();
      if (!data.users?.[0]?.localId) {
        res.status(401).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" });
        return;
      }
    } catch {
      res.status(401).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" });
      return;
    }
    seoCache = null;
    seoSlugsCache = null;
    imageBlobCache.clear();
    res.json({ ok: true, invalidatedAt: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app.get("/api/platform/channel-status", (_req, res) => {
    const emailConfigured = Boolean(
      (process.env.RESEND_API_KEY || "").trim() || (process.env.SMTP_HOST || "").trim() || (process.env.MAIL_API_KEY || "").trim()
    );
    res.json({
      emailConfigured,
      inAppAvailable: true
    });
  });
  if (process.env.NODE_ENV !== "production") {
    const disableHmr = process.env.DISABLE_HMR === "true" || Boolean(process.env.K_SERVICE) || (process.env.APP_URL || "").toLowerCase().includes("ais-dev-");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {}
      },
      appType: "spa"
    });
    if (disableHmr) {
      app.get("/@vite/client", async (_req, res, next) => {
        try {
          const result = await vite.transformRequest("/@vite/client");
          if (!result?.code) {
            next();
            return;
          }
          const patched = result.code.replace(/transport\.connect\(createHMRHandler\(handleMessage\)\);?/, "").replace("ws.send(JSON.stringify(data));", "ws?.send(JSON.stringify(data));").replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            "else return;"
          ).replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            "else return;"
          );
          res.status(200).setHeader("Content-Type", "application/javascript; charset=utf-8").setHeader("Cache-Control", "no-store").end(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    app.get("*", async (req, res, next) => {
      const accept = String(req.headers.accept || "");
      const wantsHtml = accept.includes("text/html") || accept.includes("*/*") || accept === "";
      if (!wantsHtml || req.path.startsWith("/api/") || req.path.startsWith("/@") || req.path.startsWith("/src/") || req.path.startsWith("/node_modules/") || /\.[a-z0-9]{1,8}$/i.test(req.path)) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), "index.html");
        let html = fs.readFileSync(indexPath, "utf8");
        html = await vite.transformIndexHtml(req.originalUrl, html);
        const seo = await fetchPublicSeoSettings();
        html = injectSeoIntoHtml(html, seo, req);
        res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").end(html);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, "/");
          if (normalized.includes("/assets/")) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (normalized.endsWith("/index.html") || normalized.endsWith("/sw.js") || normalized.endsWith("/version.json") || normalized.endsWith("/manifest.webmanifest")) {
            res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
          }
        }
      })
    );
    app.get("*", async (req, res) => {
      try {
        const indexPath = path.join(distDir, "index.html");
        const raw = fs.readFileSync(indexPath, "utf8");
        const seo = await fetchPublicSeoSettings();
        const html = injectSeoIntoHtml(raw, seo, req);
        res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(html);
      } catch {
        res.sendFile(path.join(distDir, "index.html"));
      }
    });
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
void startServer();
