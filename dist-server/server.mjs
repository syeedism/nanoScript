// server.ts
import "dotenv/config";
import express4 from "express";
import crypto4 from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// server/supabaseAdmin.ts
function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceRoleKey) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return { url, serviceRoleKey };
}
function isSupabaseConfigured() {
  return getSupabaseConfig() !== null;
}
async function supabaseFetch(pathWithQuery, init = {}, timeoutMs = 5e3) {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { ok: false, status: 503, data: null, error: "Supabase not configured." };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${pathWithQuery}`, {
      ...init,
      signal: controller.signal,
      headers: {
        apikey: cfg.serviceRoleKey,
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        "Content-Type": "application/json",
        ...init.headers || {}
      }
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { ok: false, status: res.status, data: null, error: errText || `HTTP ${res.status}` };
    }
    if (res.status === 204) {
      return { ok: true, status: 204, data: null };
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    return { ok: true, status: res.status, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Supabase request failed.";
    return { ok: false, status: 502, data: null, error: msg };
  } finally {
    clearTimeout(timer);
  }
}
async function checkSupabaseHealth() {
  if (!isSupabaseConfigured()) {
    return { configured: false, reachable: false };
  }
  const res = await supabaseFetch("site_settings?select=id&limit=1", { method: "GET" }, 3500);
  return {
    configured: true,
    reachable: res.ok,
    ...res.ok ? {} : { error: res.error }
  };
}
async function persistAuditLog(row) {
  if (!isSupabaseConfigured()) return false;
  const res = await supabaseFetch("admin_audit_log", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(row)
  });
  return res.ok;
}
async function listAuditLogs(limit = 80) {
  if (!isSupabaseConfigured()) return null;
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const res = await supabaseFetch(
    `admin_audit_log?select=*&order=timestamp.desc&limit=${safeLimit}`
  );
  return res.ok && Array.isArray(res.data) ? res.data : null;
}
async function saveDbSession(row) {
  if (!isSupabaseConfigured()) return false;
  const res = await supabaseFetch("admin_sessions", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row)
  });
  return res.ok;
}
async function findDbSession(tokenHash) {
  if (!isSupabaseConfigured()) return null;
  const encoded = encodeURIComponent(tokenHash);
  const res = await supabaseFetch(
    `admin_sessions?token_hash=eq.${encoded}&limit=1`
  );
  if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) return null;
  return res.data[0];
}
async function removeDbSession(tokenHash) {
  if (!isSupabaseConfigured()) return false;
  const encoded = encodeURIComponent(tokenHash);
  const res = await supabaseFetch(`admin_sessions?token_hash=eq.${encoded}`, {
    method: "DELETE",
    headers: { Prefer: "return=minimal" }
  });
  return res.ok;
}
async function saveGameRound(row) {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  const res = await supabaseFetch("game_rounds", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row)
  });
  return { ok: res.ok, error: res.error };
}
async function listGameRounds(gameId, limit = 50) {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: "Supabase not configured." };
  const safeLimit = Math.max(1, Math.min(250, Math.floor(limit)));
  const filter = gameId ? `game_id=eq.${encodeURIComponent(gameId)}&` : "";
  const res = await supabaseFetch(
    `game_rounds?select=*&${filter}order=timestamp.desc&limit=${safeLimit}`
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error
  };
}
async function clearGameRounds() {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  const res = await supabaseFetch("game_rounds?id=neq.__none__", {
    method: "DELETE",
    headers: { Prefer: "return=minimal" }
  });
  return { ok: res.ok, error: res.error };
}
async function fetchSiteSettings() {
  if (!isSupabaseConfigured()) return { ok: false, settings: null };
  const res = await supabaseFetch("site_settings?id=eq.global&limit=1");
  if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) {
    return { ok: false, settings: null };
  }
  return { ok: true, settings: res.data[0] };
}
async function upsertSiteSettings(row) {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  const res = await supabaseFetch("site_settings", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...row, id: "global", updated_at: (/* @__PURE__ */ new Date()).toISOString() })
  });
  return { ok: res.ok, error: res.error };
}
async function listProfiles(limit = 200) {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: "Supabase not configured." };
  const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
  const res = await supabaseFetch(
    `profiles?select=*&order=last_active_at.desc&limit=${safeLimit}`
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error
  };
}
async function upsertProfile(row) {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  const res = await supabaseFetch("profiles", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...row, updated_at: (/* @__PURE__ */ new Date()).toISOString() })
  });
  return { ok: res.ok, error: res.error };
}
async function callSupabaseRpc(fnName, args, timeoutMs = 6e3) {
  if (!/^[a-z0-9_]+$/.test(fnName)) {
    return { ok: false, status: 400, data: null, error: "Invalid RPC function name." };
  }
  return supabaseFetch(`rpc/${fnName}`, {
    method: "POST",
    body: JSON.stringify(args)
  }, timeoutMs);
}
async function listWalletBalances(userId) {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: "Supabase not configured." };
  const encoded = encodeURIComponent(userId);
  const res = await supabaseFetch(
    `wallet_balances?user_id=eq.${encoded}&select=user_id,currency,main_balance,vault_balance,updated_at`
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error
  };
}
async function listWithdrawalRequests(options = {}) {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: "Supabase not configured." };
  const safeLimit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 50)));
  const filter = options.userId ? `user_id=eq.${encodeURIComponent(options.userId)}&` : "";
  const res = await supabaseFetch(
    `withdrawal_requests?${filter}select=*&order=created_at.desc&limit=${safeLimit}`
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error
  };
}
async function listCustodyPorts() {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: "Supabase not configured." };
  const res = await supabaseFetch("custody_wallet_ports?select=*");
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error
  };
}
async function upsertCustodyPort(row) {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  const res = await supabaseFetch("custody_wallet_ports", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...row, updated_at: (/* @__PURE__ */ new Date()).toISOString() })
  });
  return { ok: res.ok, error: res.error };
}

// server/walletRoutes.ts
import express from "express";

// server/walletGuards.ts
import crypto from "node:crypto";
var ALLOWED_CURRENCIES = /* @__PURE__ */ new Set([
  "USDT",
  "USDC",
  "BTC",
  "ETH",
  "SOL",
  "LTC",
  "DOGE",
  "TRX",
  "BNB",
  "XRP",
  "TON",
  "NANO"
]);
var MAX_DECIMAL_PLACES = 8;
var MAX_SINGLE_OPERATION_AMOUNT = 1e6;
var DEFAULT_MIN_DEPOSIT_CONFIRMATIONS = 2;
function normalizeCurrency(raw) {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return ALLOWED_CURRENCIES.has(code) ? code : null;
}
function normalizeCryptoAmount(raw) {
  const num = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return null;
  const factor = 10 ** MAX_DECIMAL_PLACES;
  const floored = Math.floor(num * factor + 1e-9) / factor;
  return floored;
}
function validatePositiveAmount(raw, options = {}) {
  const amount = normalizeCryptoAmount(raw);
  if (amount === null) return { ok: false, error: "Amount must be a valid finite number." };
  const max = options.maxAmount ?? MAX_SINGLE_OPERATION_AMOUNT;
  if (options.allowZero) {
    if (amount < 0) return { ok: false, error: "Amount cannot be negative." };
  } else if (amount <= 0) {
    return { ok: false, error: "Amount must be greater than zero." };
  }
  if (amount > max) {
    return { ok: false, error: `Amount exceeds maximum limit of ${max}.` };
  }
  return { ok: true, amount };
}
function validateIdempotencyKey(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 128) return null;
  if (!/^[A-Za-z0-9._:-]+$/.test(trimmed)) return null;
  return trimmed;
}
function validateWithdrawalAddress(networkRaw, addressRaw) {
  if (typeof networkRaw !== "string" || typeof addressRaw !== "string") {
    return { ok: false, error: "Network and destination address are required." };
  }
  const network = networkRaw.trim().toUpperCase();
  const address = addressRaw.trim();
  if (!address || address.length < 16 || address.length > 128) {
    return { ok: false, error: "Destination address length is invalid." };
  }
  if (/\s/.test(address)) {
    return { ok: false, error: "Destination address must not contain whitespace." };
  }
  const patterns = {
    ERC20: /^0x[a-fA-F0-9]{40}$/,
    ETH: /^0x[a-fA-F0-9]{40}$/,
    BEP20: /^0x[a-fA-F0-9]{40}$/,
    BSC: /^0x[a-fA-F0-9]{40}$/,
    ARBITRUM: /^0x[a-fA-F0-9]{40}$/,
    POLYGON: /^0x[a-fA-F0-9]{40}$/,
    TRC20: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    TRX: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    BTC: /^(bc1[a-zA-HJ-NP-Z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/,
    SOL: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
    LTC: /^(ltc1[a-zA-HJ-NP-Z0-9]{25,62}|[LM3][a-km-zA-HJ-NP-Z1-9]{26,33})$/,
    DOGE: /^D[5-9A-HJ-NP-U][1-9A-HJ-NP-Za-km-z]{32}$/,
    XRP: /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/,
    TON: /^[EUk0][Qq][A-Za-z0-9_-]{46}$/,
    NANO: /^(nano|xrb)_[13][13456789abcdefghijkmnopqrstuwxyz]{59}$/
  };
  const re = patterns[network];
  if (!re) {
    return { ok: false, error: `Unsupported withdrawal network: ${network}.` };
  }
  if (!re.test(address)) {
    return { ok: false, error: `Invalid ${network} destination address format.` };
  }
  return { ok: true, network, address };
}
function computeWebhookSignature(rawBody, secret) {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}
function verifyWebhookSignature(rawBody, providedSignature, secret) {
  if (!secret || typeof providedSignature !== "string") return false;
  const normalized = providedSignature.trim().replace(/^sha256=/i, "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) return false;
  const expected = computeWebhookSignature(rawBody, secret);
  try {
    return crypto.timingSafeEqual(Buffer.from(normalized, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}
function deriveUserIdFromEmail(email) {
  const digest = crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 20);
  return `usr_${digest}`;
}

// server/walletRoutes.ts
function isWalletWebhookConfigured() {
  return (process.env.WALLET_WEBHOOK_SECRET || "").trim().length >= 16;
}
function createWalletRouter(deps) {
  const router = express.Router();
  const requireAuth = async (req, res, next) => {
    const session = await deps.getSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: "Authentication required." });
      return;
    }
    req.session = session;
    next();
  };
  const requireSupabase = (_req, res, next) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({
        ok: false,
        error: "Safe server wallet requires Supabase configuration (run supabase/wallet_safe_patch.sql)."
      });
      return;
    }
    next();
  };
  router.get("/status", (_req, res) => {
    res.json({
      ok: true,
      safeWalletEnabled: isSupabaseConfigured(),
      webhookConfigured: isWalletWebhookConfigured(),
      minDepositConfirmations: Math.max(
        1,
        Math.floor(Number(process.env.WALLET_MIN_CONFIRMATIONS || DEFAULT_MIN_DEPOSIT_CONFIRMATIONS))
      )
    });
  });
  router.get("/balances", requireAuth, requireSupabase, async (req, res) => {
    const userId = deriveUserIdFromEmail(req.session.email);
    const result = await listWalletBalances(userId);
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || "Failed to read balances." });
      return;
    }
    res.json({
      ok: true,
      userId,
      balances: result.rows.map((r) => ({
        currency: r.currency,
        main: Number(r.main_balance),
        vault: Number(r.vault_balance),
        updatedAt: r.updated_at
      }))
    });
  });
  router.post("/debit", requireAuth, requireSupabase, async (req, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers["idempotency-key"]);
    if (!currency) {
      res.status(400).json({ ok: false, error: "Unsupported currency." });
      return;
    }
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: "A valid idempotencyKey (8\u2013128 chars) is required." });
      return;
    }
    const userId = deriveUserIdFromEmail(req.session.email);
    const rpc = await callSupabaseRpc("wallet_debit", {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_game_id: typeof b.gameId === "string" ? b.gameId.slice(0, 64) : "unknown",
      p_note: typeof b.label === "string" ? b.label.slice(0, 160) : "Wager debit",
      p_idempotency_key: idempotencyKey
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || "Wallet debit RPC failed." });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });
  router.post("/credit", requireAuth, requireSupabase, async (req, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount, { allowZero: true });
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers["idempotency-key"]);
    if (!currency) {
      res.status(400).json({ ok: false, error: "Unsupported currency." });
      return;
    }
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: "A valid idempotencyKey (8\u2013128 chars) is required." });
      return;
    }
    const userId = deriveUserIdFromEmail(req.session.email);
    const rpc = await callSupabaseRpc("wallet_credit", {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_game_id: typeof b.gameId === "string" ? b.gameId.slice(0, 64) : "unknown",
      p_note: typeof b.label === "string" ? b.label.slice(0, 160) : "Round payout",
      p_idempotency_key: idempotencyKey
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || "Wallet credit RPC failed." });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });
  router.post("/settle", requireAuth, requireSupabase, async (req, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const wager = validatePositiveAmount(b.wagerAmount);
    const payout = validatePositiveAmount(b.payoutAmount, { allowZero: true });
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers["idempotency-key"]);
    if (!currency) {
      res.status(400).json({ ok: false, error: "Unsupported currency." });
      return;
    }
    if (!wager.ok) {
      res.status(400).json({ ok: false, error: `Wager: ${wager.error}` });
      return;
    }
    if (!payout.ok) {
      res.status(400).json({ ok: false, error: `Payout: ${payout.error}` });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: "A valid idempotencyKey (8\u2013128 chars) is required." });
      return;
    }
    const userId = deriveUserIdFromEmail(req.session.email);
    const rpc = await callSupabaseRpc("wallet_settle_round", {
      p_user_id: userId,
      p_currency: currency,
      p_wager: wager.amount,
      p_payout: payout.amount,
      p_game_id: typeof b.gameId === "string" ? b.gameId.slice(0, 64) : "unknown",
      p_note: typeof b.label === "string" ? b.label.slice(0, 160) : "Round settlement",
      p_idempotency_key: idempotencyKey
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || "Wallet settlement RPC failed." });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });
  router.post("/swap", requireAuth, requireSupabase, async (req, res) => {
    const b = req.body || {};
    const fromCurrency = normalizeCurrency(b.fromCurrency);
    const toCurrency = normalizeCurrency(b.toCurrency);
    const fromAmt = validatePositiveAmount(b.fromAmount);
    const toAmt = validatePositiveAmount(b.toAmount);
    const feeAmt = validatePositiveAmount(b.feeAmount ?? 0, { allowZero: true });
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers["idempotency-key"]);
    if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) {
      res.status(400).json({ ok: false, error: "Choose two different supported currencies." });
      return;
    }
    if (!fromAmt.ok || !toAmt.ok || !feeAmt.ok) {
      res.status(400).json({ ok: false, error: "Invalid swap amounts." });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: "A valid idempotencyKey (8\u2013128 chars) is required." });
      return;
    }
    const userId = deriveUserIdFromEmail(req.session.email);
    const rpc = await callSupabaseRpc("wallet_swap_atomic", {
      p_user_id: userId,
      p_from_currency: fromCurrency,
      p_from_amount: fromAmt.amount,
      p_to_currency: toCurrency,
      p_to_amount: toAmt.amount,
      p_fee_amount: feeAmt.amount,
      p_note: `Swap ${fromCurrency} -> ${toCurrency}`,
      p_idempotency_key: idempotencyKey
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || "Wallet swap RPC failed." });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });
  router.post("/vault", requireAuth, requireSupabase, async (req, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const direction = b.direction === "lock" || b.direction === "unlock" ? b.direction : null;
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers["idempotency-key"]);
    if (!currency || !direction) {
      res.status(400).json({ ok: false, error: "Valid currency and direction (lock|unlock) are required." });
      return;
    }
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: "A valid idempotencyKey (8\u2013128 chars) is required." });
      return;
    }
    const userId = deriveUserIdFromEmail(req.session.email);
    const rpc = await callSupabaseRpc("wallet_vault_transfer", {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_direction: direction,
      p_note: direction === "lock" ? "Vault Pro deposit" : "Vault Pro withdraw",
      p_idempotency_key: idempotencyKey
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || "Vault transfer RPC failed." });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });
  router.post("/withdraw", requireAuth, requireSupabase, async (req, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const feeAmt = validatePositiveAmount(b.feeAmount ?? 0, { allowZero: true });
    const addr = validateWithdrawalAddress(b.network, b.address);
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers["idempotency-key"]);
    if (!currency) {
      res.status(400).json({ ok: false, error: "Unsupported withdrawal currency." });
      return;
    }
    if (!amt.ok || !feeAmt.ok) {
      res.status(400).json({ ok: false, error: "Invalid withdrawal amount or fee." });
      return;
    }
    if (!addr.ok) {
      res.status(400).json({ ok: false, error: addr.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: "A valid idempotencyKey (8\u2013128 chars) is required." });
      return;
    }
    const userId = deriveUserIdFromEmail(req.session.email);
    const rpc = await callSupabaseRpc("wallet_request_withdrawal", {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_fee_amount: feeAmt.amount,
      p_network: addr.network,
      p_address: addr.address,
      p_idempotency_key: idempotencyKey
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || "Withdrawal request RPC failed." });
      return;
    }
    if (rpc.data.ok) {
      deps.pushAudit(
        req.session.email,
        "WITHDRAW_REQUESTED",
        String(rpc.data.withdrawalId || currency),
        `${amt.amount} ${currency} via ${addr.network}`
      );
    }
    res.status(rpc.data.ok ? 201 : 409).json(rpc.data);
  });
  router.get("/withdrawals", requireAuth, requireSupabase, async (req, res) => {
    const userId = deriveUserIdFromEmail(req.session.email);
    const result = await listWithdrawalRequests({ userId, limit: 50 });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || "Failed to load withdrawals." });
      return;
    }
    res.json({ ok: true, withdrawals: result.rows });
  });
  router.get("/admin/withdrawals", deps.requireAdmin, requireSupabase, async (_req, res) => {
    const result = await listWithdrawalRequests({ limit: 150 });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || "Failed to load withdrawal queue." });
      return;
    }
    res.json({ ok: true, withdrawals: result.rows });
  });
  router.post("/webhooks/deposit", requireSupabase, async (req, res) => {
    const webhookSecret = (process.env.WALLET_WEBHOOK_SECRET || "").trim();
    if (webhookSecret.length < 16) {
      res.status(503).json({ ok: false, error: "Deposit webhook secret is not configured." });
      return;
    }
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}));
    const sig = req.headers["x-nanovault-signature"];
    if (!verifyWebhookSignature(rawBody, sig, webhookSecret)) {
      res.status(401).json({ ok: false, error: "Invalid webhook signature." });
      return;
    }
    const b = req.body || {};
    const userId = typeof b.userId === "string" && b.userId.trim() ? b.userId.trim().slice(0, 96) : typeof b.email === "string" && b.email.includes("@") ? deriveUserIdFromEmail(b.email) : "";
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const provider = typeof b.provider === "string" ? b.provider.trim().slice(0, 48) : "";
    const externalTxId = typeof b.externalTxId === "string" ? b.externalTxId.trim().slice(0, 128) : "";
    const confirmations = Math.max(0, Math.floor(Number(b.confirmations ?? 0)));
    const minConfirmations = Math.max(
      1,
      Math.floor(Number(process.env.WALLET_MIN_CONFIRMATIONS || DEFAULT_MIN_DEPOSIT_CONFIRMATIONS))
    );
    if (!userId || !currency || !amt.ok || !provider || !externalTxId) {
      res.status(400).json({ ok: false, error: "Incomplete or invalid deposit webhook payload." });
      return;
    }
    if (confirmations < minConfirmations) {
      res.status(202).json({
        ok: true,
        credited: false,
        reason: `Waiting for confirmations (${confirmations}/${minConfirmations}).`
      });
      return;
    }
    const rpc = await callSupabaseRpc("wallet_credit_deposit_webhook", {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_provider: provider,
      p_external_tx_id: externalTxId,
      p_confirmations: confirmations
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || "Deposit credit RPC failed." });
      return;
    }
    if (rpc.data.ok && !rpc.data.duplicate) {
      deps.pushAudit("webhook:" + provider, "DEPOSIT_CREDITED", userId, `${amt.amount} ${currency} (${externalTxId})`);
    }
    res.json({ ok: true, credited: !rpc.data.duplicate, ...rpc.data });
  });
  return router;
}

// server/custodyRoutes.ts
import express2 from "express";

// server/custodyPorts.ts
import crypto2 from "node:crypto";
var SUPPORTED_CUSTODY_NETWORKS = [
  "ERC20",
  "BEP20",
  "ARBITRUM",
  "POLYGON",
  "TRC20",
  "SOL",
  "BTC",
  "LTC",
  "TON",
  "NANO"
];
var ALLOWED_SECRET_ENV_VARS = {
  mother: [],
  gas: ["GAS_WALLET_PRIVATE_KEY", "CUSTODY_GAS_KEY"],
  seed: ["SEED_WALLET_MNEMONIC", "SEED_WALLET_XPRV", "CUSTODY_SEED_PHRASE"]
};
var EPHEMERAL_ENCRYPTION_KEY = crypto2.randomBytes(32);
function getEncryptionKeyInfo() {
  const raw = (process.env.CUSTODY_ENCRYPTION_KEY || "").trim();
  if (raw.length >= 16) {
    return {
      key: crypto2.createHash("sha256").update(raw).digest(),
      mode: "env_key"
    };
  }
  return {
    key: EPHEMERAL_ENCRYPTION_KEY,
    mode: "ephemeral_memory"
  };
}
function isCustodyRole(raw) {
  return raw === "mother" || raw === "gas" || raw === "seed";
}
function encryptCustodySecret(plaintext, overrideKey) {
  const clean = plaintext.trim();
  if (!clean) throw new Error("Secret cannot be empty.");
  const key = overrideKey ?? getEncryptionKeyInfo().key;
  const iv = crypto2.randomBytes(12);
  const cipher = crypto2.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const hashSuffix = crypto2.createHash("sha256").update(clean).digest("hex").slice(-6);
  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    fingerprint: `sha256:\u2022\u2022\u2022\u2022${hashSuffix}`
  };
}
function validateDerivationPath(raw) {
  if (typeof raw !== "string") return null;
  const p = raw.trim();
  if (!p) return "m/44'/60'/0'/0/{index}";
  if (!/^m(\/\d+'?){2,5}(\/(\d+'?|\{index\}))?$/.test(p)) return null;
  return p;
}
function validateXpub(raw) {
  if (raw === void 0 || raw === null || raw === "") return { ok: true, value: "" };
  if (typeof raw !== "string") return { ok: false, error: "Extended public key must be text." };
  const xpub = raw.trim();
  if (!xpub) return { ok: true, value: "" };
  if (/\s/.test(xpub)) return { ok: false, error: "xPub must not contain spaces." };
  if (/^(xprv|yprv|zprv|tprv)/i.test(xpub)) {
    return {
      ok: false,
      error: "Do not paste a private extended key (xprv) into the public xPub field. Use the encrypted secret input instead."
    };
  }
  if (!/^(xpub|ypub|zpub|tpub|Ltub|Mtub|dgub)[1-9A-HJ-NP-Za-km-z]{60,120}$/.test(xpub)) {
    return { ok: false, error: "Invalid public extended key (xpub/ypub/zpub/tpub) format." };
  }
  return { ok: true, value: xpub };
}
function validateSecretInput(role, rawSecret) {
  if (role === "mother") {
    return {
      ok: false,
      error: "Mother Wallet is strictly watch-only (destination address). Do not attach a private key."
    };
  }
  if (typeof rawSecret !== "string") {
    return { ok: false, error: "Secret value must be text." };
  }
  const secret = rawSecret.trim().replace(/\s+/g, " ");
  if (secret.length < 16 || secret.length > 512) {
    return { ok: false, error: "Secret length must be between 16 and 512 characters." };
  }
  if (role === "seed") {
    const words = secret.split(" ");
    const isMnemonic = words.length === 12 || words.length === 15 || words.length === 18 || words.length === 21 || words.length === 24;
    const isXprv = /^(xprv|yprv|zprv|tprv)[1-9A-HJ-NP-Za-km-z]{60,120}$/.test(secret);
    const isHexSeed = /^(0x)?[a-fA-F0-9]{64,128}$/.test(secret);
    if (!isMnemonic && !isXprv && !isHexSeed) {
      return {
        ok: false,
        error: "Seed secret must be a 12/15/18/21/24-word mnemonic, an xprv key, or a 64\u2013128 hex seed."
      };
    }
  } else if (role === "gas") {
    const isHexKey = /^(0x)?[a-fA-F0-9]{64}$/.test(secret);
    const isBase58Key = /^[1-9A-HJ-NP-Za-km-z]{44,88}$/.test(secret);
    const isWif = /^[5KLc9][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(secret);
    if (!isHexKey && !isBase58Key && !isWif) {
      return {
        ok: false,
        error: "Gas wallet key must be a 64-char hex private key, WIF, or base58 signer key."
      };
    }
  }
  return { ok: true, value: secret };
}
function createDefaultCustodyPorts() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const envMotherAddr = (process.env.MOTHER_WALLET_ADDRESS || "").trim();
  const envGasAddr = (process.env.GAS_WALLET_ADDRESS || "").trim();
  const envXpub = (process.env.SEED_WALLET_XPUB || "").trim();
  return {
    mother: {
      role: "mother",
      enabled: Boolean(envMotherAddr),
      label: "Mother Treasury Wallet",
      network: "ERC20",
      address: envMotherAddr,
      xpub: "",
      derivationPath: "",
      startIndex: 0,
      autoSweepEnabled: false,
      minSweepUsd: 25,
      minGasBalance: 0,
      gasTopupAmount: 0,
      secretEnvVar: "",
      encryptedSecret: null,
      updatedAt: now,
      updatedBy: null
    },
    gas: {
      role: "gas",
      enabled: Boolean(envGasAddr),
      label: "Gas Funder Wallet",
      network: "ERC20",
      address: envGasAddr,
      xpub: "",
      derivationPath: "",
      startIndex: 0,
      autoSweepEnabled: false,
      minSweepUsd: 0,
      minGasBalance: 0.05,
      gasTopupAmount: 0.01,
      secretEnvVar: "GAS_WALLET_PRIVATE_KEY",
      encryptedSecret: null,
      updatedAt: now,
      updatedBy: null
    },
    seed: {
      role: "seed",
      enabled: Boolean(envXpub),
      label: "HD Deposit Seed Wallet",
      network: "ERC20",
      address: "",
      xpub: envXpub,
      derivationPath: "m/44'/60'/0'/0/{index}",
      startIndex: 0,
      autoSweepEnabled: false,
      minSweepUsd: 0,
      minGasBalance: 0,
      gasTopupAmount: 0,
      secretEnvVar: "SEED_WALLET_MNEMONIC",
      encryptedSecret: null,
      updatedAt: now,
      updatedBy: null
    }
  };
}
function validateCustodyPortUpdate(role, existing, body) {
  const networkRaw = typeof body.network === "string" ? body.network.trim().toUpperCase() : existing.network;
  if (!SUPPORTED_CUSTODY_NETWORKS.includes(networkRaw)) {
    return { ok: false, error: `Unsupported network: ${networkRaw}.` };
  }
  const label = typeof body.label === "string" ? body.label.trim().slice(0, 64) : existing.label;
  const enabled = typeof body.enabled === "boolean" ? body.enabled : existing.enabled;
  let address = existing.address;
  if (role === "mother" || role === "gas") {
    if (typeof body.address === "string") {
      const trimmed = body.address.trim();
      if (trimmed) {
        const checked = validateWithdrawalAddress(networkRaw, trimmed);
        if (!checked.ok) return { ok: false, error: checked.error };
        address = checked.address;
      } else {
        address = "";
      }
    }
    if (enabled && !address) {
      return { ok: false, error: `Provide a valid ${networkRaw} address before enabling the ${role} wallet port.` };
    }
  } else {
    address = "";
  }
  let xpub = existing.xpub;
  let derivationPath = existing.derivationPath;
  let startIndex = existing.startIndex;
  if (role === "seed") {
    if (body.xpub !== void 0) {
      const xp = validateXpub(body.xpub);
      if (!xp.ok) return { ok: false, error: xp.error };
      xpub = xp.value;
    }
    if (body.derivationPath !== void 0) {
      const dp = validateDerivationPath(body.derivationPath);
      if (!dp) {
        return {
          ok: false,
          error: "Invalid derivation path. Example: m/44'/60'/0'/0/{index}"
        };
      }
      derivationPath = dp;
    }
    if (body.startIndex !== void 0) {
      const idx = Math.floor(Number(body.startIndex));
      if (!Number.isFinite(idx) || idx < 0 || idx > 1e9) {
        return { ok: false, error: "Start index must be a non-negative integer." };
      }
      startIndex = idx;
    }
  }
  const autoSweepEnabled = role === "mother" && typeof body.autoSweepEnabled === "boolean" ? body.autoSweepEnabled : existing.autoSweepEnabled;
  const minSweepUsd = role === "mother" && body.minSweepUsd !== void 0 ? Number(body.minSweepUsd) : existing.minSweepUsd;
  if (!Number.isFinite(minSweepUsd) || minSweepUsd < 0 || minSweepUsd > 1e7) {
    return { ok: false, error: "Minimum sweep USD must be between 0 and 10,000,000." };
  }
  const minGasBalance = role === "gas" && body.minGasBalance !== void 0 ? Number(body.minGasBalance) : existing.minGasBalance;
  const gasTopupAmount = role === "gas" && body.gasTopupAmount !== void 0 ? Number(body.gasTopupAmount) : existing.gasTopupAmount;
  if (!Number.isFinite(minGasBalance) || minGasBalance < 0 || !Number.isFinite(gasTopupAmount) || gasTopupAmount < 0) {
    return { ok: false, error: "Gas thresholds must be non-negative numbers." };
  }
  let secretEnvVar = existing.secretEnvVar;
  if (typeof body.secretEnvVar === "string" && role !== "mother") {
    const candidate = body.secretEnvVar.trim();
    if (candidate && !ALLOWED_SECRET_ENV_VARS[role].includes(candidate)) {
      return {
        ok: false,
        error: `Allowed env var names for ${role}: ${ALLOWED_SECRET_ENV_VARS[role].join(", ")}`
      };
    }
    secretEnvVar = candidate || ALLOWED_SECRET_ENV_VARS[role][0];
  }
  return {
    ok: true,
    next: {
      ...existing,
      enabled,
      label: label || existing.label,
      network: networkRaw,
      address,
      xpub,
      derivationPath,
      startIndex,
      autoSweepEnabled,
      minSweepUsd,
      minGasBalance,
      gasTopupAmount,
      secretEnvVar: role === "mother" ? "" : secretEnvVar,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    }
  };
}
function sanitizeCustodyPort(config) {
  const envName = config.secretEnvVar;
  const envPresent = Boolean(envName && (process.env[envName] || "").trim().length > 0);
  const vaultPresent = Boolean(config.encryptedSecret);
  const secretSource = config.role === "mother" ? "none" : envPresent ? "env" : vaultPresent ? "encrypted_vault" : "none";
  return {
    role: config.role,
    enabled: config.enabled,
    label: config.label,
    network: config.network,
    address: config.address,
    xpub: config.xpub,
    derivationPath: config.derivationPath,
    startIndex: config.startIndex,
    autoSweepEnabled: config.autoSweepEnabled,
    minSweepUsd: config.minSweepUsd,
    minGasBalance: config.minGasBalance,
    gasTopupAmount: config.gasTopupAmount,
    secretEnvVar: config.secretEnvVar,
    secretAllowed: config.role !== "mother",
    secretConfigured: secretSource !== "none",
    secretSource,
    secretFingerprint: secretSource === "encrypted_vault" ? config.encryptedSecret?.fingerprint ?? null : secretSource === "env" ? "env:configured" : null,
    encryptionMode: getEncryptionKeyInfo().mode,
    updatedAt: config.updatedAt,
    updatedBy: config.updatedBy
  };
}
function evaluateCustodyPortReadiness(config) {
  const sanitized = sanitizeCustodyPort(config);
  const checks = [];
  checks.push({
    label: "Port Enabled",
    ok: config.enabled,
    detail: config.enabled ? `${config.network} port active` : "Toggle Enable Port to activate"
  });
  if (config.role === "mother") {
    const addrValid = config.address ? validateWithdrawalAddress(config.network, config.address).ok : false;
    checks.push({
      label: "Treasury Address",
      ok: addrValid,
      detail: addrValid ? `Valid ${config.network} watch-only destination` : `Enter a valid ${config.network} address`
    });
    checks.push({
      label: "Zero-Key Safety",
      ok: config.encryptedSecret === null,
      detail: "Mother wallet never holds a hot private key on the server"
    });
  } else if (config.role === "gas") {
    const addrValid = config.address ? validateWithdrawalAddress(config.network, config.address).ok : false;
    checks.push({
      label: "Gas Funder Address",
      ok: addrValid,
      detail: addrValid ? `Valid ${config.network} sponsor address` : `Enter a valid ${config.network} address`
    });
    checks.push({
      label: "Signer Secret",
      ok: sanitized.secretConfigured,
      detail: sanitized.secretConfigured ? sanitized.secretSource === "env" ? `Loaded from env var ${config.secretEnvVar}` : `Stored encrypted (${sanitized.secretFingerprint})` : `Set ${config.secretEnvVar} in server env or save via write-only vault`
    });
    checks.push({
      label: "Gas Thresholds",
      ok: config.minGasBalance >= config.gasTopupAmount && config.gasTopupAmount > 0,
      detail: `Min ${config.minGasBalance} / Top-up ${config.gasTopupAmount}`
    });
  } else {
    const hasSource = Boolean(config.xpub) || sanitized.secretConfigured;
    checks.push({
      label: "Derivation Source (xPub or Seed)",
      ok: hasSource,
      detail: config.xpub ? "Public xPub configured (recommended watch-only derivation)" : sanitized.secretConfigured ? sanitized.secretSource === "env" ? `Seed loaded from env var ${config.secretEnvVar}` : `Seed stored encrypted (${sanitized.secretFingerprint})` : "Provide a public xPub or configure encrypted seed/env var"
    });
    checks.push({
      label: "Derivation Path",
      ok: Boolean(validateDerivationPath(config.derivationPath)),
      detail: config.derivationPath || "Not configured"
    });
  }
  return {
    ready: checks.every((c) => c.ok),
    checks
  };
}

// server/custodyRoutes.ts
function createCustodyRouter(deps) {
  const router = express2.Router();
  const memoryStore = createDefaultCustodyPorts();
  let hydrated = false;
  async function hydrateFromDb() {
    if (hydrated || !isSupabaseConfigured()) return;
    hydrated = true;
    const res = await listCustodyPorts();
    if (!res.ok) return;
    for (const row of res.rows) {
      if (!isCustodyRole(row.role)) continue;
      memoryStore[row.role] = {
        role: row.role,
        enabled: Boolean(row.enabled),
        label: row.label || memoryStore[row.role].label,
        network: row.network || memoryStore[row.role].network,
        address: row.address || "",
        xpub: row.xpub || "",
        derivationPath: row.derivation_path || memoryStore[row.role].derivationPath,
        startIndex: Number(row.start_index || 0),
        autoSweepEnabled: Boolean(row.auto_sweep_enabled),
        minSweepUsd: Number(row.min_sweep_usd ?? 25),
        minGasBalance: Number(row.min_gas_balance ?? 0.05),
        gasTopupAmount: Number(row.gas_topup_amount ?? 0.01),
        secretEnvVar: row.secret_env_var || memoryStore[row.role].secretEnvVar,
        encryptedSecret: row.encrypted_secret && row.secret_iv && row.secret_tag && row.secret_fingerprint ? {
          ciphertext: row.encrypted_secret,
          iv: row.secret_iv,
          tag: row.secret_tag,
          fingerprint: row.secret_fingerprint
        } : null,
        updatedAt: row.updated_at || (/* @__PURE__ */ new Date()).toISOString(),
        updatedBy: row.updated_by ?? null
      };
    }
  }
  async function persistPort(cfg) {
    if (!isSupabaseConfigured()) return false;
    const res = await upsertCustodyPort({
      role: cfg.role,
      enabled: cfg.enabled,
      label: cfg.label,
      network: cfg.network,
      address: cfg.address,
      xpub: cfg.xpub,
      derivation_path: cfg.derivationPath,
      start_index: cfg.startIndex,
      auto_sweep_enabled: cfg.autoSweepEnabled,
      min_sweep_usd: cfg.minSweepUsd,
      min_gas_balance: cfg.minGasBalance,
      gas_topup_amount: cfg.gasTopupAmount,
      secret_env_var: cfg.secretEnvVar,
      encrypted_secret: cfg.encryptedSecret?.ciphertext ?? null,
      secret_iv: cfg.encryptedSecret?.iv ?? null,
      secret_tag: cfg.encryptedSecret?.tag ?? null,
      secret_fingerprint: cfg.encryptedSecret?.fingerprint ?? null,
      updated_by: cfg.updatedBy
    });
    return res.ok;
  }
  router.use(deps.requireAdmin);
  router.get("/ports", async (_req, res) => {
    await hydrateFromDb();
    res.json({
      ok: true,
      supportedNetworks: SUPPORTED_CUSTODY_NETWORKS,
      allowedEnvVars: ALLOWED_SECRET_ENV_VARS,
      encryptionMode: getEncryptionKeyInfo().mode,
      persistedToSupabase: isSupabaseConfigured(),
      ports: {
        mother: sanitizeCustodyPort(memoryStore.mother),
        gas: sanitizeCustodyPort(memoryStore.gas),
        seed: sanitizeCustodyPort(memoryStore.seed)
      }
    });
  });
  router.put("/ports/:role", async (req, res) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: "Port role must be mother, gas, or seed." });
      return;
    }
    const validated = validateCustodyPortUpdate(role, memoryStore[role], req.body || {});
    if (!validated.ok) {
      res.status(400).json({ ok: false, error: validated.error });
      return;
    }
    const actor = req.session?.email || "admin";
    validated.next.updatedBy = actor;
    memoryStore[role] = validated.next;
    const savedDb = await persistPort(validated.next);
    deps.pushAudit(
      actor,
      "CUSTODY_PORT_UPDATED",
      `custody:${role}`,
      `Updated ${role} port (${validated.next.network}, enabled=${validated.next.enabled})`
    );
    res.json({
      ok: true,
      persistedToSupabase: savedDb,
      port: sanitizeCustodyPort(validated.next)
    });
  });
  router.put("/ports/:role/secret", async (req, res) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: "Port role must be mother, gas, or seed." });
      return;
    }
    const checked = validateSecretInput(role, req.body?.secret);
    if (!checked.ok) {
      res.status(400).json({ ok: false, error: checked.error });
      return;
    }
    const actor = req.session?.email || "admin";
    const encrypted = encryptCustodySecret(checked.value);
    const updated = {
      ...memoryStore[role],
      encryptedSecret: encrypted,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedBy: actor
    };
    memoryStore[role] = updated;
    const savedDb = await persistPort(updated);
    deps.pushAudit(
      actor,
      "CUSTODY_SECRET_STORED",
      `custody:${role}`,
      `Stored encrypted secret (${encrypted.fingerprint}, mode=${getEncryptionKeyInfo().mode})`
    );
    res.json({
      ok: true,
      persistedToSupabase: savedDb,
      port: sanitizeCustodyPort(updated)
    });
  });
  router.delete("/ports/:role/secret", async (req, res) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: "Port role must be mother, gas, or seed." });
      return;
    }
    const actor = req.session?.email || "admin";
    const updated = {
      ...memoryStore[role],
      encryptedSecret: null,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedBy: actor
    };
    memoryStore[role] = updated;
    const savedDb = await persistPort(updated);
    deps.pushAudit(actor, "CUSTODY_SECRET_CLEARED", `custody:${role}`, "Cleared encrypted vault secret.");
    res.json({
      ok: true,
      persistedToSupabase: savedDb,
      port: sanitizeCustodyPort(updated)
    });
  });
  router.post("/ports/:role/test", async (req, res) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: "Port role must be mother, gas, or seed." });
      return;
    }
    const report = evaluateCustodyPortReadiness(memoryStore[role]);
    res.json({
      ok: true,
      role,
      ...report,
      port: sanitizeCustodyPort(memoryStore[role])
    });
  });
  router.get("/export-schema", async (_req, res) => {
    await hydrateFromDb();
    res.json({
      ok: true,
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      requiredServerEnv: [
        "CUSTODY_ENCRYPTION_KEY",
        "MOTHER_WALLET_ADDRESS",
        "GAS_WALLET_ADDRESS",
        "GAS_WALLET_PRIVATE_KEY",
        "SEED_WALLET_XPUB",
        "SEED_WALLET_MNEMONIC"
      ],
      ports: {
        mother: sanitizeCustodyPort(memoryStore.mother),
        gas: sanitizeCustodyPort(memoryStore.gas),
        seed: sanitizeCustodyPort(memoryStore.seed)
      }
    });
  });
  return router;
}

// server/autoOpsRoutes.ts
import express3 from "express";
import crypto3 from "node:crypto";

// server/autoOps.ts
function createDefaultAutoOpsRules() {
  return {
    emergencyHalt: false,
    // Fail-safe defaults: auto-withdraw starts disabled until admin sets caps & enables
    autoWdEnabled: false,
    autoWdMaxUsdPerTx: 250,
    autoWdMaxDailyUsd: 2500,
    autoWdCooldownSec: 60,
    autoWdPauseOnLowGas: true,
    autoWdWhitelistOnly: true,
    autoDepositEnabled: true,
    depositMinConfirmations: 2,
    depositMinUsd: 5,
    autoSweepEnabled: false,
    autoSweepMinUsd: 25,
    gasAutoTopupEnabled: false,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedBy: null
  };
}
function validateAutoOpsRulesUpdate(existing, body) {
  const num = (key, min, max) => {
    if (body[key] === void 0) return existing[key];
    const v = Number(body[key]);
    if (!Number.isFinite(v) || v < min || v > max) return null;
    return v;
  };
  const bool = (key) => typeof body[key] === "boolean" ? body[key] : existing[key];
  const autoWdMaxUsdPerTx = num("autoWdMaxUsdPerTx", 0, 1e6);
  const autoWdMaxDailyUsd = num("autoWdMaxDailyUsd", 0, 1e7);
  const autoWdCooldownSec = num("autoWdCooldownSec", 0, 86400);
  const depositMinConfirmations = num("depositMinConfirmations", 1, 100);
  const depositMinUsd = num("depositMinUsd", 0, 1e5);
  const autoSweepMinUsd = num("autoSweepMinUsd", 0, 1e6);
  if (autoWdMaxUsdPerTx === null || autoWdMaxDailyUsd === null || autoWdCooldownSec === null || depositMinConfirmations === null || depositMinUsd === null || autoSweepMinUsd === null) {
    return { ok: false, error: "One or more numeric policy thresholds are out of range." };
  }
  if (autoWdMaxUsdPerTx > autoWdMaxDailyUsd) {
    return { ok: false, error: "Per-transaction auto-withdraw cap cannot exceed daily cap." };
  }
  return {
    ok: true,
    next: {
      emergencyHalt: bool("emergencyHalt"),
      autoWdEnabled: bool("autoWdEnabled"),
      autoWdMaxUsdPerTx,
      autoWdMaxDailyUsd,
      autoWdCooldownSec: Math.floor(autoWdCooldownSec),
      autoWdPauseOnLowGas: bool("autoWdPauseOnLowGas"),
      autoWdWhitelistOnly: bool("autoWdWhitelistOnly"),
      autoDepositEnabled: bool("autoDepositEnabled"),
      depositMinConfirmations: Math.floor(depositMinConfirmations),
      depositMinUsd,
      autoSweepEnabled: bool("autoSweepEnabled"),
      autoSweepMinUsd,
      gasAutoTopupEnabled: bool("gasAutoTopupEnabled"),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedBy: existing.updatedBy
    }
  };
}
function evaluateAutoWithdrawDecision(item, rules, context) {
  if (rules.emergencyHalt) {
    return { decision: "blocked", reason: "Emergency Halt is active." };
  }
  if (!rules.autoWdEnabled) {
    return { decision: "manual_review", reason: "Auto-Withdraw is disabled." };
  }
  const addrCheck = validateWithdrawalAddress(item.network, item.destinationAddress);
  if (!addrCheck.ok) {
    return { decision: "blocked", reason: addrCheck.error };
  }
  if (rules.autoWdPauseOnLowGas && context.gasLow) {
    return { decision: "manual_review", reason: "Paused due to low Gas Wallet reserve." };
  }
  if (rules.autoWdWhitelistOnly && !item.whitelisted) {
    return { decision: "manual_review", reason: "Destination address is not whitelisted." };
  }
  if (item.usdValue > rules.autoWdMaxUsdPerTx) {
    return {
      decision: "manual_review",
      reason: `Exceeds per-tx auto limit ($${rules.autoWdMaxUsdPerTx.toFixed(2)}).`
    };
  }
  if (context.dailyAutoApprovedUsd + item.usdValue > rules.autoWdMaxDailyUsd) {
    return {
      decision: "manual_review",
      reason: `Would exceed daily auto limit ($${rules.autoWdMaxDailyUsd.toFixed(2)}).`
    };
  }
  return { decision: "auto_approve", reason: "Passed all automated safety policies." };
}
function isValidTxHash(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length < 16 || trimmed.length > 128) return null;
  if (!/^[A-Za-z0-9x_-]+$/.test(trimmed)) return null;
  return trimmed;
}
function evaluateDepositStatus(confirmations, usdValue, rules) {
  if (rules.emergencyHalt || !rules.autoDepositEnabled) return "held";
  if (confirmations < rules.depositMinConfirmations) return "confirming";
  if (usdValue < rules.depositMinUsd) return "held";
  return "credited";
}

// server/autoOpsRoutes.ts
function seedDemoWithdrawals() {
  const now = Date.now();
  return [
    {
      id: "wdr_demo_101",
      userEmail: "alex.trader@example.com",
      currency: "USDT",
      network: "ERC20",
      destinationAddress: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
      amount: 120,
      usdValue: 120,
      feeAmount: 2,
      status: "pending_review",
      whitelisted: true,
      txHash: null,
      note: "Demo withdrawal request (whitelisted ERC20)",
      createdAt: new Date(now - 1e3 * 60 * 14).toISOString(),
      updatedAt: new Date(now - 1e3 * 60 * 14).toISOString()
    },
    {
      id: "wdr_demo_102",
      userEmail: "nova.vip@example.com",
      currency: "USDT",
      network: "TRC20",
      destinationAddress: "TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL",
      amount: 640,
      usdValue: 640,
      feeAmount: 1,
      status: "pending_review",
      whitelisted: true,
      txHash: null,
      note: "Demo high-value withdrawal (above default $250 auto cap)",
      createdAt: new Date(now - 1e3 * 60 * 28).toISOString(),
      updatedAt: new Date(now - 1e3 * 60 * 28).toISOString()
    },
    {
      id: "wdr_demo_103",
      userEmail: "kyle.spin@example.com",
      currency: "BTC",
      network: "BTC",
      destinationAddress: "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
      amount: 2e-3,
      usdValue: 190,
      feeAmount: 1e-4,
      status: "pending_review",
      whitelisted: false,
      txHash: null,
      note: "Demo unverified destination address",
      createdAt: new Date(now - 1e3 * 60 * 42).toISOString(),
      updatedAt: new Date(now - 1e3 * 60 * 42).toISOString()
    }
  ];
}
function seedDemoDeposits() {
  const now = Date.now();
  return [
    {
      id: "dep_demo_201",
      userEmail: "nova.vip@example.com",
      currency: "USDT",
      network: "ERC20",
      amount: 250,
      usdValue: 250,
      provider: "webhook_demo",
      externalTxId: "0x9a4f7c2b1e8d3f6a0c5b9e2d7f1a4c8b3e6d9f2a1c5b8e7d4f0a3c6b9e2d5f8a",
      confirmations: 6,
      requiredConfirmations: 2,
      status: "credited",
      sweepTxHash: null,
      createdAt: new Date(now - 1e3 * 60 * 9).toISOString(),
      updatedAt: new Date(now - 1e3 * 60 * 8).toISOString()
    },
    {
      id: "dep_demo_202",
      userEmail: "alex.trader@example.com",
      currency: "USDT",
      network: "TRC20",
      amount: 75,
      usdValue: 75,
      provider: "webhook_demo",
      externalTxId: "trc_demo_tx_7e2d5b9a1c4f8e0a3b6d9c2f5a8e1b4d7c0f3a6e9b2d5c8f",
      confirmations: 1,
      requiredConfirmations: 2,
      status: "confirming",
      sweepTxHash: null,
      createdAt: new Date(now - 1e3 * 60 * 3).toISOString(),
      updatedAt: new Date(now - 1e3 * 60 * 3).toISOString()
    }
  ];
}
function createAutoOpsRouter(deps) {
  const router = express3.Router();
  let rules = createDefaultAutoOpsRules();
  const withdrawals = seedDemoWithdrawals();
  const deposits = seedDemoDeposits();
  function computeMetrics() {
    const startOfDay = /* @__PURE__ */ new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const dayMs = startOfDay.getTime();
    const pendingWd = withdrawals.filter((w) => w.status === "pending_review");
    const dailyAutoUsd = withdrawals.filter(
      (w) => (w.status === "auto_approved" || w.status === "broadcast" || w.status === "completed") && Date.parse(w.updatedAt) >= dayMs
    ).reduce((acc, w) => acc + w.usdValue, 0);
    const creditedDeposits = deposits.filter((d) => d.status === "credited");
    const readyToSweep = creditedDeposits.filter((d) => d.usdValue >= rules.autoSweepMinUsd);
    return {
      pendingWithdrawalCount: pendingWd.length,
      pendingWithdrawalUsd: Number(pendingWd.reduce((s, w) => s + w.usdValue, 0).toFixed(2)),
      dailyAutoApprovedUsd: Number(dailyAutoUsd.toFixed(2)),
      creditedDepositCount: creditedDeposits.length,
      creditedDepositUsd: Number(creditedDeposits.reduce((s, d) => s + d.usdValue, 0).toFixed(2)),
      readyToSweepCount: readyToSweep.length,
      readyToSweepUsd: Number(readyToSweep.reduce((s, d) => s + d.usdValue, 0).toFixed(2))
    };
  }
  async function buildMergedWithdrawals() {
    if (!isSupabaseConfigured()) return withdrawals;
    const dbRes = await listWithdrawalRequests({ limit: 100 });
    if (!dbRes.ok || dbRes.rows.length === 0) return withdrawals;
    return dbRes.rows.map((r) => ({
      id: r.id,
      userEmail: r.user_id,
      currency: r.currency,
      network: r.network,
      destinationAddress: r.destination_address,
      amount: Number(r.amount),
      usdValue: Number(r.amount),
      feeAmount: Number(r.fee_amount),
      status: r.status,
      whitelisted: false,
      txHash: r.tx_hash ?? null,
      note: r.rejection_reason ?? "Queued via safe wallet API",
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }
  router.use(deps.requireAdmin);
  router.get("/state", async (_req, res) => {
    const wdList = await buildMergedWithdrawals();
    res.json({
      ok: true,
      supabaseConnected: isSupabaseConfigured(),
      rules,
      metrics: computeMetrics(),
      withdrawals: wdList,
      deposits
    });
  });
  router.put("/rules", (req, res) => {
    const checked = validateAutoOpsRulesUpdate(rules, req.body || {});
    if (!checked.ok) {
      res.status(400).json({ ok: false, error: checked.error });
      return;
    }
    const actor = req.session?.email || "admin";
    rules = { ...checked.next, updatedBy: actor };
    deps.pushAudit(
      actor,
      rules.emergencyHalt ? "AUTO_OPS_EMERGENCY_HALT" : "AUTO_OPS_RULES_UPDATED",
      "custody:ops",
      `autoWd=${rules.autoWdEnabled} cap=$${rules.autoWdMaxUsdPerTx}/$${rules.autoWdMaxDailyUsd} minConf=${rules.depositMinConfirmations} autoSweep=${rules.autoSweepEnabled}`
    );
    res.json({ ok: true, rules, metrics: computeMetrics() });
  });
  router.post("/withdrawals/run-auto", (req, res) => {
    const actor = req.session?.email || "admin";
    let dailyAutoUsd = computeMetrics().dailyAutoApprovedUsd;
    const summary = { autoApproved: 0, keptManual: 0, blocked: 0, results: [] };
    for (const item of withdrawals) {
      if (item.status !== "pending_review") continue;
      const evalRes = evaluateAutoWithdrawDecision(item, rules, {
        dailyAutoApprovedUsd: dailyAutoUsd,
        gasLow: false
      });
      summary.results.push({ id: item.id, decision: evalRes.decision, reason: evalRes.reason });
      if (evalRes.decision === "auto_approve") {
        item.status = "auto_approved";
        item.note = evalRes.reason;
        item.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
        dailyAutoUsd += item.usdValue;
        summary.autoApproved += 1;
      } else if (evalRes.decision === "blocked") {
        item.note = evalRes.reason;
        summary.blocked += 1;
      } else {
        item.note = evalRes.reason;
        summary.keptManual += 1;
      }
    }
    deps.pushAudit(
      actor,
      "AUTO_WD_POLICY_RUN",
      "custody:ops",
      `approved=${summary.autoApproved} manual=${summary.keptManual} blocked=${summary.blocked}`
    );
    res.json({ ok: true, summary, metrics: computeMetrics(), withdrawals });
  });
  router.post("/withdrawals/:id/action", (req, res) => {
    const id = String(req.params.id || "");
    const action = typeof req.body?.action === "string" ? req.body.action : "";
    const item = withdrawals.find((w) => w.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: "Withdrawal item not found." });
      return;
    }
    const actor = req.session?.email || "admin";
    if (action === "approve") {
      if (rules.emergencyHalt) {
        res.status(409).json({ ok: false, error: "Cannot approve while Emergency Halt is active." });
        return;
      }
      item.status = "approved";
      item.note = "Manually approved by admin";
    } else if (action === "broadcast") {
      const txHash = isValidTxHash(req.body?.txHash);
      if (!txHash) {
        res.status(400).json({ ok: false, error: "Provide a valid transaction hash (16\u2013128 chars)." });
        return;
      }
      item.status = "broadcast";
      item.txHash = txHash;
      item.note = "Broadcast to network";
    } else if (action === "complete") {
      item.status = "completed";
      item.note = "Confirmed on-chain";
    } else if (action === "reject") {
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 160) : "Rejected by admin";
      item.status = "rejected";
      item.note = reason || "Rejected by admin";
    } else {
      res.status(400).json({ ok: false, error: "Unsupported withdrawal action." });
      return;
    }
    item.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    deps.pushAudit(actor, `WD_${action.toUpperCase()}`, item.id, `${item.amount} ${item.currency} (${item.note})`);
    res.json({ ok: true, item, metrics: computeMetrics(), withdrawals });
  });
  router.post("/deposits/simulate", (req, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency || "USDT") || "USDT";
    const network = typeof b.network === "string" ? b.network.trim().toUpperCase().slice(0, 16) : "ERC20";
    const amt = validatePositiveAmount(b.amount ?? 100);
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    const confirmations = Math.max(0, Math.min(100, Math.floor(Number(b.confirmations ?? rules.depositMinConfirmations))));
    const usdValue = Number(b.usdValue ?? amt.amount);
    const status = evaluateDepositStatus(confirmations, usdValue, rules);
    const txId = `0x${crypto3.randomBytes(24).toString("hex")}`;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const event = {
      id: `dep_${crypto3.randomBytes(5).toString("hex")}`,
      userEmail: typeof b.userEmail === "string" && b.userEmail.includes("@") ? b.userEmail.trim().slice(0, 120) : "demo.player@example.com",
      currency,
      network,
      amount: amt.amount,
      usdValue: Number.isFinite(usdValue) && usdValue >= 0 ? usdValue : amt.amount,
      provider: "console_test",
      externalTxId: txId,
      confirmations,
      requiredConfirmations: rules.depositMinConfirmations,
      status,
      sweepTxHash: null,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    deposits.unshift(event);
    if (deposits.length > 100) deposits.length = 100;
    const actor = req.session?.email || "admin";
    deps.pushAudit(actor, "DEPOSIT_EVENT_TEST", event.id, `${event.amount} ${currency} -> ${status} (${confirmations}/${rules.depositMinConfirmations} conf)`);
    res.status(201).json({ ok: true, event, metrics: computeMetrics(), deposits });
  });
  router.post("/deposits/:id/sweep", (req, res) => {
    const id = String(req.params.id || "");
    const dep = deposits.find((d) => d.id === id);
    if (!dep) {
      res.status(404).json({ ok: false, error: "Deposit event not found." });
      return;
    }
    if (rules.emergencyHalt) {
      res.status(409).json({ ok: false, error: "Sweeps are paused while Emergency Halt is active." });
      return;
    }
    if (dep.status !== "credited") {
      res.status(409).json({ ok: false, error: "Only credited deposits can be swept to Mother Wallet." });
      return;
    }
    dep.status = "swept";
    dep.sweepTxHash = isValidTxHash(req.body?.sweepTxHash) || `sweep_${crypto3.randomBytes(12).toString("hex")}`;
    dep.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    const actor = req.session?.email || "admin";
    deps.pushAudit(actor, "DEPOSIT_SWEPT", dep.id, `Swept ${dep.amount} ${dep.currency} (${dep.network}) -> Mother Wallet`);
    res.json({ ok: true, deposit: dep, metrics: computeMetrics(), deposits });
  });
  return router;
}

// server.ts
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production";
var ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || "").trim();
var ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "syeedly@gmail.com").trim().toLowerCase();
var sessions = /* @__PURE__ */ new Map();
var serverAuditLog = [];
var SESSION_TTL_MS = 1e3 * 60 * 60 * 8;
var claimedAdminCred = null;
function hashTokenSha256(token) {
  return crypto4.createHash("sha256").update(token).digest("hex");
}
function hashPasswordScrypt(password, saltHex) {
  const salt = saltHex || crypto4.randomBytes(16).toString("hex");
  const derived = crypto4.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}
function verifyPasswordTimingSafe(password, saltHex, expectedHashHex) {
  try {
    const derived = crypto4.scryptSync(password, saltHex, 64);
    const expected = Buffer.from(expectedHashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto4.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function getEnvAdminPassword() {
  return (process.env.ADMIN_PASSWORD || "").trim();
}
function isEnvAdminConfigured() {
  return getEnvAdminPassword().length > 0;
}
function needsAdminSetup() {
  return !isEnvAdminConfigured() && claimedAdminCred === null;
}
function verifyAdminPassword(password) {
  const envPw = getEnvAdminPassword();
  if (envPw.length > 0) {
    const a = crypto4.createHash("sha256").update(password).digest();
    const b = crypto4.createHash("sha256").update(envPw).digest();
    return crypto4.timingSafeEqual(a, b);
  }
  if (!claimedAdminCred) return false;
  return verifyPasswordTimingSafe(password, claimedAdminCred.salt, claimedAdminCred.hash);
}
function pushServerAudit(actorEmail, action, target, detail) {
  const entry = {
    id: `saud_${Date.now().toString(36)}_${crypto4.randomBytes(3).toString("hex")}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    actorEmail,
    action,
    target,
    detail
  };
  serverAuditLog.unshift(entry);
  if (serverAuditLog.length > 200) serverAuditLog.length = 200;
  if (isSupabaseConfigured()) {
    void persistAuditLog({
      id: entry.id,
      timestamp: entry.timestamp,
      actor_email: entry.actorEmail,
      action: entry.action,
      target: entry.target,
      detail: entry.detail
    });
  }
}
async function issueSession(email, username, role) {
  const token = crypto4.randomBytes(32).toString("hex");
  const tokenHash = hashTokenSha256(token);
  const now = Date.now();
  const record = {
    tokenHash,
    email,
    username,
    role,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS
  };
  sessions.set(tokenHash, record);
  if (isSupabaseConfigured()) {
    void saveDbSession({
      token_hash: tokenHash,
      email,
      username,
      role,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(record.expiresAt).toISOString()
    });
  }
  return { token, record };
}
function extractBearerToken(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  return token.length > 0 ? token : null;
}
async function getSessionFromReq(req) {
  const token = extractBearerToken(req);
  if (!token) return null;
  const tokenHash = hashTokenSha256(token);
  const cached = sessions.get(tokenHash);
  if (cached) {
    if (Date.now() > cached.expiresAt) {
      sessions.delete(tokenHash);
      if (isSupabaseConfigured()) void removeDbSession(tokenHash);
      return null;
    }
    return cached;
  }
  if (isSupabaseConfigured()) {
    const dbRow = await findDbSession(tokenHash);
    if (!dbRow) return null;
    const expiresAt = Date.parse(dbRow.expires_at);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      void removeDbSession(tokenHash);
      return null;
    }
    const hydrated = {
      tokenHash,
      email: dbRow.email,
      username: dbRow.username,
      role: dbRow.role,
      createdAt: Date.parse(dbRow.created_at) || Date.now(),
      expiresAt
    };
    sessions.set(tokenHash, hydrated);
    return hydrated;
  }
  return null;
}
var authAttempts = /* @__PURE__ */ new Map();
function checkAuthRateLimit(ip) {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 6e4 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}
async function requireAdmin(req, res, next) {
  const session = await getSessionFromReq(req);
  if (!session) {
    res.status(401).json({ ok: false, error: "Authentication required." });
    return;
  }
  if (session.role !== "admin") {
    res.status(403).json({ ok: false, error: "Administrator privileges required." });
    return;
  }
  req.session = session;
  next();
}
async function startServer() {
  const app = express4();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express4.json({
    limit: "512kb",
    verify: (req, _res, buf) => {
      if (buf && buf.length > 0) {
        req.rawBody = Buffer.from(buf);
      }
    }
  }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    next();
  });
  if (ALLOWED_ORIGIN) {
    const allowed = new Set(
      ALLOWED_ORIGIN.split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean)
    );
    app.use("/api", (req, res, next) => {
      const origin = (req.headers.origin || "").replace(/\/+$/, "");
      if (origin && allowed.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      }
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
      next();
    });
  }
  app.get("/api/health", async (_req, res) => {
    const supabase = await checkSupabaseHealth();
    res.json({
      ok: true,
      service: "nanovault",
      environment: isProduction ? "production" : "development",
      uptimeSeconds: Math.floor(process.uptime()),
      supabase
    });
  });
  app.get("/api/config/public", (_req, res) => {
    res.json({
      ok: true,
      supabaseEnabled: isSupabaseConfigured(),
      safeWalletEnabled: isSupabaseConfigured(),
      walletWebhookConfigured: isWalletWebhookConfigured(),
      adminEmail: ADMIN_EMAIL,
      environment: isProduction ? "production" : "development"
    });
  });
  app.get("/api/auth/status", (_req, res) => {
    res.json({
      ok: true,
      adminEmail: ADMIN_EMAIL,
      adminConfiguredByEnv: isEnvAdminConfigured(),
      adminNeedsSetup: needsAdminSetup()
    });
  });
  app.post("/api/auth/admin-setup", async (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ ok: false, error: "Too many attempts. Please wait a minute." });
      return;
    }
    if (!needsAdminSetup()) {
      res.status(409).json({ ok: false, error: "Admin account is already configured." });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (email !== ADMIN_EMAIL) {
      res.status(400).json({ ok: false, error: `Admin setup is restricted to ${ADMIN_EMAIL}.` });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ ok: false, error: "Password must be between 6 and 128 characters." });
      return;
    }
    const { salt, hash } = hashPasswordScrypt(password);
    claimedAdminCred = {
      email: ADMIN_EMAIL,
      salt,
      hash,
      claimedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const { token, record } = await issueSession(ADMIN_EMAIL, "syeedly", "admin");
    pushServerAudit(ADMIN_EMAIL, "ADMIN_CLAIMED", ADMIN_EMAIL, "First-run admin password configured.");
    res.json({
      ok: true,
      token,
      user: { email: record.email, username: record.username, role: record.role }
    });
  });
  app.post("/api/auth/login", async (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ ok: false, error: "Too many login attempts. Please wait a minute." });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const usernameInput = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    if (!email || !email.includes("@") || email.length > 120) {
      res.status(400).json({ ok: false, error: "Enter a valid email address." });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ ok: false, error: "Password must be at least 4 characters." });
      return;
    }
    if (email === ADMIN_EMAIL) {
      if (needsAdminSetup()) {
        res.status(409).json({
          ok: false,
          needsSetup: true,
          error: "Set your admin password to finish first-run setup."
        });
        return;
      }
      if (!verifyAdminPassword(password)) {
        pushServerAudit(email, "ADMIN_LOGIN_FAILED", email, "Invalid administrator password attempt.");
        res.status(401).json({ ok: false, error: "Invalid admin email or password." });
        return;
      }
      const { token: token2, record: record2 } = await issueSession(ADMIN_EMAIL, usernameInput || "Admin", "admin");
      pushServerAudit(ADMIN_EMAIL, "ADMIN_LOGIN", ADMIN_EMAIL, "Administrator signed in to console.");
      res.json({
        ok: true,
        token: token2,
        user: { email: record2.email, username: record2.username, role: record2.role }
      });
      return;
    }
    const handle = (usernameInput || email.split("@")[0] || "demo_player").slice(0, 32);
    const { token, record } = await issueSession(email, handle, "user");
    res.json({
      ok: true,
      token,
      user: { email: record.email, username: record.username, role: record.role }
    });
  });
  app.get("/api/auth/me", async (req, res) => {
    const session = await getSessionFromReq(req);
    if (!session) {
      res.status(401).json({ ok: false, error: "No active session." });
      return;
    }
    res.json({
      ok: true,
      user: { email: session.email, username: session.username, role: session.role }
    });
  });
  app.post("/api/auth/logout", (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const tokenHash = hashTokenSha256(token);
      sessions.delete(tokenHash);
      if (isSupabaseConfigured()) void removeDbSession(tokenHash);
    }
    res.json({ ok: true });
  });
  app.get("/api/admin/overview", requireAdmin, async (_req, res) => {
    const activeSessions = Array.from(sessions.values()).filter((s) => s.expiresAt > Date.now()).length;
    const dbAudit = isSupabaseConfigured() ? await listAuditLogs(80) : null;
    const mappedAudit = dbAudit ? dbAudit.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      actorEmail: r.actor_email,
      action: r.action,
      target: r.target,
      detail: r.detail
    })) : serverAuditLog.slice(0, 80);
    res.json({
      ok: true,
      adminEmail: ADMIN_EMAIL,
      authSource: isEnvAdminConfigured() ? "env_secret" : "first_run_hash",
      supabaseEnabled: isSupabaseConfigured(),
      activeSessions,
      uptimeSeconds: Math.floor(process.uptime()),
      serverAuditLog: mappedAudit
    });
  });
  app.post("/api/admin/audit", requireAdmin, (req, res) => {
    const session = req.session;
    const action = typeof req.body?.action === "string" ? req.body.action.slice(0, 64) : "ADMIN_ACTION";
    const target = typeof req.body?.target === "string" ? req.body.target.slice(0, 96) : "platform";
    const detail = typeof req.body?.detail === "string" ? req.body.detail.slice(0, 240) : "";
    pushServerAudit(session.email, action, target, detail);
    res.json({ ok: true, serverAuditLog: serverAuditLog.slice(0, 80) });
  });
  app.get("/api/db/rounds", async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: "Supabase not configured.", rounds: [] });
      return;
    }
    const gameId = typeof req.query.gameId === "string" ? req.query.gameId.slice(0, 64) : void 0;
    const limit = Number(req.query.limit || 50);
    const result = await listGameRounds(gameId, Number.isFinite(limit) ? limit : 50);
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error, rounds: [] });
      return;
    }
    res.json({
      ok: true,
      rounds: result.rows.map((r) => ({
        id: r.id,
        gameId: r.game_id,
        timestamp: r.timestamp,
        currency: r.currency,
        wagerAmount: Number(r.wager_amount),
        payoutAmount: Number(r.payout_amount),
        multiplier: Number(r.multiplier),
        won: Boolean(r.won),
        hmacHex: r.hmac_hex,
        nonce: Number(r.nonce),
        metadata: r.metadata || {}
      }))
    });
  });
  app.post("/api/db/rounds", async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: "Supabase not configured." });
      return;
    }
    const b = req.body || {};
    if (typeof b.id !== "string" || typeof b.gameId !== "string" || typeof b.hmacHex !== "string") {
      res.status(400).json({ ok: false, error: "Invalid round payload." });
      return;
    }
    const wagerAmount = Number(b.wagerAmount);
    const payoutAmount = Number(b.payoutAmount);
    const multiplier = Number(b.multiplier);
    const nonce = Number(b.nonce);
    if (!Number.isFinite(wagerAmount) || !Number.isFinite(payoutAmount) || !Number.isFinite(multiplier) || !Number.isFinite(nonce)) {
      res.status(400).json({ ok: false, error: "Invalid numeric fields in round payload." });
      return;
    }
    const result = await saveGameRound({
      id: b.id.slice(0, 96),
      game_id: b.gameId.slice(0, 64),
      timestamp: typeof b.timestamp === "string" ? b.timestamp : (/* @__PURE__ */ new Date()).toISOString(),
      currency: typeof b.currency === "string" ? b.currency.slice(0, 12) : "USDT",
      wager_amount: wagerAmount,
      payout_amount: payoutAmount,
      multiplier,
      won: Boolean(b.won),
      hmac_hex: b.hmacHex.slice(0, 128),
      nonce: Math.max(0, Math.floor(nonce)),
      metadata: b.metadata && typeof b.metadata === "object" ? b.metadata : {}
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || "Failed to persist round." });
      return;
    }
    res.json({ ok: true });
  });
  app.delete("/api/db/rounds", requireAdmin, async (_req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: "Supabase not configured." });
      return;
    }
    const result = await clearGameRounds();
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || "Failed to clear rounds." });
      return;
    }
    res.json({ ok: true });
  });
  app.get("/api/db/settings", async (_req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: "Supabase not configured." });
      return;
    }
    const result = await fetchSiteSettings();
    if (!result.ok || !result.settings) {
      res.status(404).json({ ok: false, error: "Site settings not found." });
      return;
    }
    res.json({ ok: true, settings: result.settings });
  });
  app.put("/api/db/settings", requireAdmin, async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: "Supabase not configured." });
      return;
    }
    const session = req.session;
    const b = req.body || {};
    const result = await upsertSiteSettings({
      id: "global",
      flags: b.flags && typeof b.flags === "object" ? b.flags : {},
      announcement: b.announcement && typeof b.announcement === "object" ? b.announcement : { enabled: false, text: "", tone: "info" },
      swap_fee_pct: Number(b.swapFeePct ?? b.swap_fee_pct ?? 0.2),
      vault_apr_pct: Number(b.vaultAprPct ?? b.vault_apr_pct ?? 5),
      xp_multiplier: Number(b.xpMultiplier ?? b.xp_multiplier ?? 1),
      max_bet_usd: Number(b.maxBetUsd ?? b.max_bet_usd ?? 5e3),
      disabled_game_ids: Array.isArray(b.disabledGameIds ?? b.disabled_game_ids) ? (b.disabledGameIds ?? b.disabled_game_ids).map(String).slice(0, 100) : [],
      updated_by: session.email
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || "Failed to save settings." });
      return;
    }
    pushServerAudit(session.email, "SETTINGS_SYNC", "supabase", "Persisted site settings to Supabase.");
    res.json({ ok: true });
  });
  app.get("/api/db/users", requireAdmin, async (_req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: "Supabase not configured.", users: [] });
      return;
    }
    const result = await listProfiles(300);
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error, users: [] });
      return;
    }
    res.json({ ok: true, users: result.rows });
  });
  app.put("/api/db/users/:id", requireAdmin, async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: "Supabase not configured." });
      return;
    }
    const id = String(req.params.id || "").slice(0, 96);
    const b = req.body || {};
    if (!id || typeof b.email !== "string" || typeof b.username !== "string") {
      res.status(400).json({ ok: false, error: "Invalid user profile payload." });
      return;
    }
    const result = await upsertProfile({
      id,
      email: b.email.trim().toLowerCase().slice(0, 120),
      username: b.username.trim().slice(0, 48),
      role: b.role === "admin" || b.role === "moderator" ? b.role : "user",
      status: b.status === "suspended" || b.status === "banned" ? b.status : "active",
      bio: typeof b.bio === "string" ? b.bio.slice(0, 280) : "",
      avatar_accent: typeof b.avatarAccent === "string" ? b.avatarAccent.slice(0, 80) : "from-violet-500 to-indigo-700",
      hide_stats: Boolean(b.hideStats),
      vip_level: Math.max(0, Math.min(9, Number(b.vipLevel ?? 0))),
      vip_xp: Math.max(0, Number(b.vipXp ?? 0)),
      two_factor_enabled: Boolean(b.twoFactorEnabled),
      total_wagered_usd: Math.max(0, Number(b.totalWageredUsd ?? 0)),
      total_rounds: Math.max(0, Math.floor(Number(b.totalRounds ?? 0))),
      total_wins: Math.max(0, Math.floor(Number(b.totalWins ?? 0))),
      ban_reason: typeof b.banReason === "string" ? b.banReason.slice(0, 200) : null,
      last_active_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || "Failed to save user profile." });
      return;
    }
    res.json({ ok: true });
  });
  app.use(
    "/api/wallet",
    createWalletRouter({
      getSession: getSessionFromReq,
      requireAdmin,
      pushAudit: pushServerAudit
    })
  );
  app.use(
    "/api/custody/ops",
    createAutoOpsRouter({
      requireAdmin,
      pushAudit: pushServerAudit
    })
  );
  app.use(
    "/api/custody",
    createCustodyRouter({
      requireAdmin,
      pushAudit: pushServerAudit
    })
  );
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express4.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `NanoVault server listening on http://localhost:${PORT} (mode=${isProduction ? "prod" : "dev"}, supabase=${isSupabaseConfigured() ? "enabled" : "local-fallback"})`
    );
  });
  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down cleanly...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 8e3).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
