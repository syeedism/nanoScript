import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Primary admin email from env (defaults to the project owner's requested email)
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'syeedly@gmail.com').trim().toLowerCase();

interface StoredCredential {
  email: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

interface SessionRecord {
  token: string;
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

// Ephemeral in-memory session store (Bearer token held in client memory only)
const sessions = new Map<string, SessionRecord>();
const serverAuditLog: AuditEntry[] = [];
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

// Non-plaintext scrypt hash store for preview first-run admin setup
let claimedAdminCred: StoredCredential | null = null;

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
    // Compare using scrypt digest + timingSafeEqual to avoid length leaks
    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(envPw).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (!claimedAdminCred) return false;
  return verifyPasswordTimingSafe(password, claimedAdminCred.salt, claimedAdminCred.hash);
}

function pushServerAudit(actorEmail: string, action: string, target: string, detail: string) {
  serverAuditLog.unshift({
    id: `saud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorEmail,
    action,
    target,
    detail,
  });
  if (serverAuditLog.length > 200) serverAuditLog.length = 200;
}

function issueSession(email: string, username: string, role: 'admin' | 'user'): SessionRecord {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const record: SessionRecord = {
    token,
    email,
    username,
    role,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, record);
  return record;
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getSessionFromReq(req: Request): SessionRecord | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const record = sessions.get(token);
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return record;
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

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const session = getSessionFromReq(req);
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
  app.use(express.json({ limit: '256kb' }));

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
  app.post('/api/auth/admin-setup', (req, res) => {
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
    const session = issueSession(ADMIN_EMAIL, 'syeedly', 'admin');
    pushServerAudit(ADMIN_EMAIL, 'ADMIN_CLAIMED', ADMIN_EMAIL, 'First-run admin password configured.');

    res.json({
      ok: true,
      token: session.token,
      user: { email: session.email, username: session.username, role: session.role },
    });
  });

  // Server-verified login (admin checked via env/scrypt hash; standard users get demo session token)
  app.post('/api/auth/login', (req, res) => {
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
      const session = issueSession(ADMIN_EMAIL, usernameInput || 'Admin', 'admin');
      pushServerAudit(ADMIN_EMAIL, 'ADMIN_LOGIN', ADMIN_EMAIL, 'Administrator signed in to console.');
      res.json({
        ok: true,
        token: session.token,
        user: { email: session.email, username: session.username, role: session.role },
      });
      return;
    }

    // Standard demo player session
    const handle = (usernameInput || email.split('@')[0] || 'demo_player').slice(0, 32);
    const session = issueSession(email, handle, 'user');
    res.json({
      ok: true,
      token: session.token,
      user: { email: session.email, username: session.username, role: session.role },
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = getSessionFromReq(req);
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
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  // Protected Admin Telemetry & Audit API
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const activeSessions = Array.from(sessions.values()).filter((s) => s.expiresAt > Date.now()).length;
    res.json({
      ok: true,
      adminEmail: ADMIN_EMAIL,
      authSource: isEnvAdminConfigured() ? 'env_secret' : 'first_run_hash',
      activeSessions,
      uptimeSeconds: Math.floor(process.uptime()),
      serverAuditLog: serverAuditLog.slice(0, 80),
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

  if (!isProduction) {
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NanoVault server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
