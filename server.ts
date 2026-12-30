import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkSupabaseHealth,
  clearGameRounds,
  fetchSiteSettings,
  findDbSession,
  isSupabaseConfigured,
  listAuditLogs,
  listGameRounds,
  listProfiles,
  persistAuditLog,
  removeDbSession,
  saveDbSession,
  saveGameRound,
  upsertProfile,
  upsertSiteSettings,
} from './server/supabaseAdmin.ts';
import { createWalletRouter, isWalletWebhookConfigured } from './server/walletRoutes.ts';
import { createCustodyRouter } from './server/custodyRoutes.ts';
import { createAutoOpsRouter } from './server/autoOpsRoutes.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim();

// Primary admin email from env (defaults to the project owner's requested email)
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'syeedly@gmail.com').trim().toLowerCase();

interface StoredCredential {
  email: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

interface SessionRecord {
  tokenHash: string;
  email: string;
  username: string;
  role: 'admin' | 'user';
  createdAt: number;
  expiresAt: number;
}

interface AuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  action: string;
  target: string;
  detail: string;
}

// In-memory session cache & audit ring buffer (synced to Supabase when configured)
const sessions = new Map<string, SessionRecord>();
const serverAuditLog: AuditEntry[] = [];
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

// Non-plaintext scrypt hash store for preview first-run admin setup
let claimedAdminCred: StoredCredential | null = null;

function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPasswordScrypt(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordTimingSafe(password: string, saltHex: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, saltHex, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function isEnvAdminConfigured(): boolean {
  return getEnvAdminPassword().length > 0;
}

function needsAdminSetup(): boolean {
  return !isEnvAdminConfigured() && claimedAdminCred === null;
}

function verifyAdminPassword(password: string): boolean {
  const envPw = getEnvAdminPassword();
  if (envPw.length > 0) {
    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(envPw).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (!claimedAdminCred) return false;
  return verifyPasswordTimingSafe(password, claimedAdminCred.salt, claimedAdminCred.hash);
}

function pushServerAudit(actorEmail: string, action: string, target: string, detail: string) {
  const entry: AuditEntry = {
    id: `saud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorEmail,
    action,
    target,
    detail,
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
      detail: entry.detail,
    });
  }
}

async function issueSession(
  email: string,
  username: string,
  role: 'admin' | 'user',
): Promise<{ token: string; record: SessionRecord }> {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashTokenSha256(token);
  const now = Date.now();
  const record: SessionRecord = {
    tokenHash,
    email,
    username,
    role,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(tokenHash, record);

  if (isSupabaseConfigured()) {
    void saveDbSession({
      token_hash: tokenHash,
      email,
      username,
      role,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(record.expiresAt).toISOString(),
    });
  }

  return { token, record };
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function getSessionFromReq(req: Request): Promise<SessionRecord | null> {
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

  // Fallback lookup in Supabase so admin sessions survive Render restarts/deploys
  if (isSupabaseConfigured()) {
    const dbRow = await findDbSession(tokenHash);
    if (!dbRow) return null;
    const expiresAt = Date.parse(dbRow.expires_at);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      void removeDbSession(tokenHash);
      return null;
    }
    const hydrated: SessionRecord = {
      tokenHash,
      email: dbRow.email,
      username: dbRow.username,
      role: dbRow.role,
      createdAt: Date.parse(dbRow.created_at) || Date.now(),
      expiresAt,
    };
    sessions.set(tokenHash, hydrated);
    return hydrated;
  }

  return null;
}

// Simple in-memory rate limiter for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const session = await getSessionFromReq(req);
  if (!session) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ ok: false, error: 'Administrator privileges required.' });
    return;
  }
  (req as Request & { session?: SessionRecord }).session = session;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({
    limit: '512kb',
    verify: (req, _res, buf) => {
      if (buf && buf.length > 0) {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  }));

  // Baseline production security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // Optional CORS allowlist for split frontend/backend Render deployments
  if (ALLOWED_ORIGIN) {
    const allowed = new Set(
      ALLOWED_ORIGIN.split(',')
        .map((o) => o.trim().replace(/\/+$/, ''))
        .filter(Boolean),
    );
    app.use('/api', (req, res, next) => {
      const origin = (req.headers.origin || '').replace(/\/+$/, '');
      if (origin && allowed.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  // Render health check endpoint
  app.get('/api/health', async (_req, res) => {
    const supabase = await checkSupabaseHealth();
    res.json({
      ok: true,
      service: 'nanovault',
      environment: isProduction ? 'production' : 'development',
      uptimeSeconds: Math.floor(process.uptime()),
      supabase,
    });
  });

  // Safe public runtime configuration (never leaks secret keys)
  app.get('/api/config/public', (_req, res) => {
    res.json({
      ok: true,
      supabaseEnabled: isSupabaseConfigured(),
      safeWalletEnabled: isSupabaseConfigured(),
      walletWebhookConfigured: isWalletWebhookConfigured(),
      adminEmail: ADMIN_EMAIL,
      environment: isProduction ? 'production' : 'development',
    });
  });

  // Public auth status endpoint (never leaks secrets or hashes)
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      ok: true,
      adminEmail: ADMIN_EMAIL,
      adminConfiguredByEnv: isEnvAdminConfigured(),
      adminNeedsSetup: needsAdminSetup(),
    });
  });

  // One-time preview admin password setup (locked automatically once env or claimed hash exists)
  app.post('/api/auth/admin-setup', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ ok: false, error: 'Too many attempts. Please wait a minute.' });
      return;
    }
    if (!needsAdminSetup()) {
      res.status(409).json({ ok: false, error: 'Admin account is already configured.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (email !== ADMIN_EMAIL) {
      res.status(400).json({ ok: false, error: `Admin setup is restricted to ${ADMIN_EMAIL}.` });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const { salt, hash } = hashPasswordScrypt(password);
    claimedAdminCred = {
      email: ADMIN_EMAIL,
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    const { token, record } = await issueSession(ADMIN_EMAIL, 'syeedly', 'admin');
    pushServerAudit(ADMIN_EMAIL, 'ADMIN_CLAIMED', ADMIN_EMAIL, 'First-run admin password configured.');

    res.json({
      ok: true,
      token,
      user: { email: record.email, username: record.username, role: record.role },
    });
  });

  // Server-verified login (admin checked via env/scrypt hash; standard users get demo session token)
  app.post('/api/auth/login', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ ok: false, error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const usernameInput = typeof req.body?.username === 'string' ? req.body.username.trim() : '';

    if (!email || !email.includes('@') || email.length > 120) {
      res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'Password must be at least 4 characters.' });
      return;
    }

    if (email === ADMIN_EMAIL) {
      if (needsAdminSetup()) {
        res.status(409).json({
          ok: false,
          needsSetup: true,
          error: 'Set your admin password to finish first-run setup.',
        });
        return;
      }
      if (!verifyAdminPassword(password)) {
        pushServerAudit(email, 'ADMIN_LOGIN_FAILED', email, 'Invalid administrator password attempt.');
        res.status(401).json({ ok: false, error: 'Invalid admin email or password.' });
        return;
      }
      const { token, record } = await issueSession(ADMIN_EMAIL, usernameInput || 'Admin', 'admin');
      pushServerAudit(ADMIN_EMAIL, 'ADMIN_LOGIN', ADMIN_EMAIL, 'Administrator signed in to console.');
      res.json({
        ok: true,
        token,
        user: { email: record.email, username: record.username, role: record.role },
      });
      return;
    }

    // Standard demo player session
    const handle = (usernameInput || email.split('@')[0] || 'demo_player').slice(0, 32);
    const { token, record } = await issueSession(email, handle, 'user');
    res.json({
      ok: true,
      token,
      user: { email: record.email, username: record.username, role: record.role },
    });
  });

  app.get('/api/auth/me', async (req, res) => {
    const session = await getSessionFromReq(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'No active session.' });
      return;
    }
    res.json({
      ok: true,
      user: { email: session.email, username: session.username, role: session.role },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const tokenHash = hashTokenSha256(token);
      sessions.delete(tokenHash);
      if (isSupabaseConfigured()) void removeDbSession(tokenHash);
    }
    res.json({ ok: true });
  });

  // Protected Admin Telemetry & Audit API
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const activeSessions = Array.from(sessions.values()).filter((s) => s.expiresAt > Date.now()).length;
    const dbAudit = isSupabaseConfigured() ? await listAuditLogs(80) : null;
    const mappedAudit = dbAudit
      ? dbAudit.map((r) => ({
          id: r.id,
          timestamp: r.timestamp,
          actorEmail: r.actor_email,
          action: r.action,
          target: r.target,
          detail: r.detail,
        }))
      : serverAuditLog.slice(0, 80);

    res.json({
      ok: true,
      adminEmail: ADMIN_EMAIL,
      authSource: isEnvAdminConfigured() ? 'env_secret' : 'first_run_hash',
      supabaseEnabled: isSupabaseConfigured(),
      activeSessions,
      uptimeSeconds: Math.floor(process.uptime()),
      serverAuditLog: mappedAudit,
    });
  });

  app.post('/api/admin/audit', requireAdmin, (req, res) => {
    const session = (req as Request & { session?: SessionRecord }).session!;
    const action = typeof req.body?.action === 'string' ? req.body.action.slice(0, 64) : 'ADMIN_ACTION';
    const target = typeof req.body?.target === 'string' ? req.body.target.slice(0, 96) : 'platform';
    const detail = typeof req.body?.detail === 'string' ? req.body.detail.slice(0, 240) : '';
    pushServerAudit(session.email, action, target, detail);
    res.json({ ok: true, serverAuditLog: serverAuditLog.slice(0, 80) });
  });

  // =========================================================================
  // Supabase Server-Proxy Database Routes (used by src/sdk/supabasePlugin.ts)
  // =========================================================================
  app.get('/api/db/rounds', async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: 'Supabase not configured.', rounds: [] });
      return;
    }
    const gameId = typeof req.query.gameId === 'string' ? req.query.gameId.slice(0, 64) : undefined;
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
        metadata: r.metadata || {},
      })),
    });
  });

  app.post('/api/db/rounds', async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: 'Supabase not configured.' });
      return;
    }
    const b = req.body || {};
    if (typeof b.id !== 'string' || typeof b.gameId !== 'string' || typeof b.hmacHex !== 'string') {
      res.status(400).json({ ok: false, error: 'Invalid round payload.' });
      return;
    }
    const wagerAmount = Number(b.wagerAmount);
    const payoutAmount = Number(b.payoutAmount);
    const multiplier = Number(b.multiplier);
    const nonce = Number(b.nonce);
    if (
      !Number.isFinite(wagerAmount) ||
      !Number.isFinite(payoutAmount) ||
      !Number.isFinite(multiplier) ||
      !Number.isFinite(nonce)
    ) {
      res.status(400).json({ ok: false, error: 'Invalid numeric fields in round payload.' });
      return;
    }

    const result = await saveGameRound({
      id: b.id.slice(0, 96),
      game_id: b.gameId.slice(0, 64),
      timestamp: typeof b.timestamp === 'string' ? b.timestamp : new Date().toISOString(),
      currency: typeof b.currency === 'string' ? b.currency.slice(0, 12) : 'USDT',
      wager_amount: wagerAmount,
      payout_amount: payoutAmount,
      multiplier,
      won: Boolean(b.won),
      hmac_hex: b.hmacHex.slice(0, 128),
      nonce: Math.max(0, Math.floor(nonce)),
      metadata: b.metadata && typeof b.metadata === 'object' ? b.metadata : {},
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to persist round.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/db/rounds', requireAdmin, async (_req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: 'Supabase not configured.' });
      return;
    }
    const result = await clearGameRounds();
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to clear rounds.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/db/settings', async (_req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: 'Supabase not configured.' });
      return;
    }
    const result = await fetchSiteSettings();
    if (!result.ok || !result.settings) {
      res.status(404).json({ ok: false, error: 'Site settings not found.' });
      return;
    }
    res.json({ ok: true, settings: result.settings });
  });

  app.put('/api/db/settings', requireAdmin, async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: 'Supabase not configured.' });
      return;
    }
    const session = (req as Request & { session?: SessionRecord }).session!;
    const b = req.body || {};
    const result = await upsertSiteSettings({
      id: 'global',
      flags: b.flags && typeof b.flags === 'object' ? b.flags : {},
      announcement: b.announcement && typeof b.announcement === 'object'
        ? b.announcement
        : { enabled: false, text: '', tone: 'info' },
      swap_fee_pct: Number(b.swapFeePct ?? b.swap_fee_pct ?? 0.2),
      vault_apr_pct: Number(b.vaultAprPct ?? b.vault_apr_pct ?? 5),
      xp_multiplier: Number(b.xpMultiplier ?? b.xp_multiplier ?? 1),
      max_bet_usd: Number(b.maxBetUsd ?? b.max_bet_usd ?? 5000),
      disabled_game_ids: Array.isArray(b.disabledGameIds ?? b.disabled_game_ids)
        ? (b.disabledGameIds ?? b.disabled_game_ids).map(String).slice(0, 100)
        : [],
      updated_by: session.email,
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to save settings.' });
      return;
    }
    pushServerAudit(session.email, 'SETTINGS_SYNC', 'supabase', 'Persisted site settings to Supabase.');
    res.json({ ok: true });
  });

  app.get('/api/db/users', requireAdmin, async (_req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: 'Supabase not configured.', users: [] });
      return;
    }
    const result = await listProfiles(300);
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error, users: [] });
      return;
    }
    res.json({ ok: true, users: result.rows });
  });

  app.put('/api/db/users/:id', requireAdmin, async (req, res) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({ ok: false, error: 'Supabase not configured.' });
      return;
    }
    const id = String(req.params.id || '').slice(0, 96);
    const b = req.body || {};
    if (!id || typeof b.email !== 'string' || typeof b.username !== 'string') {
      res.status(400).json({ ok: false, error: 'Invalid user profile payload.' });
      return;
    }
    const result = await upsertProfile({
      id,
      email: b.email.trim().toLowerCase().slice(0, 120),
      username: b.username.trim().slice(0, 48),
      role: b.role === 'admin' || b.role === 'moderator' ? b.role : 'user',
      status: b.status === 'suspended' || b.status === 'banned' ? b.status : 'active',
      bio: typeof b.bio === 'string' ? b.bio.slice(0, 280) : '',
      avatar_accent: typeof b.avatarAccent === 'string' ? b.avatarAccent.slice(0, 80) : 'from-violet-500 to-indigo-700',
      hide_stats: Boolean(b.hideStats),
      vip_level: Math.max(0, Math.min(9, Number(b.vipLevel ?? 0))),
      vip_xp: Math.max(0, Number(b.vipXp ?? 0)),
      two_factor_enabled: Boolean(b.twoFactorEnabled),
      total_wagered_usd: Math.max(0, Number(b.totalWageredUsd ?? 0)),
      total_rounds: Math.max(0, Math.floor(Number(b.totalRounds ?? 0))),
      total_wins: Math.max(0, Math.floor(Number(b.totalWins ?? 0))),
      ban_reason: typeof b.banReason === 'string' ? b.banReason.slice(0, 200) : null,
      last_active_at: new Date().toISOString(),
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to save user profile.' });
      return;
    }
    res.json({ ok: true });
  });

  // Safe Wallet Integration Routes (idempotent, row-locked RPCs, HMAC deposit webhook)
  app.use(
    '/api/wallet',
    createWalletRouter({
      getSession: getSessionFromReq,
      requireAdmin,
      pushAudit: pushServerAudit,
    }),
  );

  // Admin-Only Auto-Withdraw & Deposit Console (mounted before /api/custody)
  app.use(
    '/api/custody/ops',
    createAutoOpsRouter({
      requireAdmin,
      pushAudit: pushServerAudit,
    }),
  );

  // Admin-Only Custody Wallet Integration Ports (Mother / Gas / Seed)
  app.use(
    '/api/custody',
    createCustodyRouter({
      requireAdmin,
      pushAudit: pushServerAudit,
    }),
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `NanoVault server listening on http://localhost:${PORT} (mode=${isProduction ? 'prod' : 'dev'}, supabase=${isSupabaseConfigured() ? 'enabled' : 'local-fallback'})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down cleanly...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
