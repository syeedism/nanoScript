/**
 * Admin-Only Custody Wallet Integration Port Routes (/api/custody/*).
 *
 * Manages three distinct custody roles:
 *   • mother : Watch-only treasury destination for swept deposits (keys rejected).
 *   • gas    : Gas sponsor/funder wallet for sweeping tokens (env var or AES-256-GCM vault).
 *   • seed   : HD deposit address derivation port (public xPub, path, env var or AES-256-GCM seed).
 *
 * Security guarantees:
 *   • Every route enforces `requireAdmin`.
 *   • Raw secrets and ciphertexts are NEVER returned in any HTTP response or written to audit logs.
 *   • Write-only secret inputs are encrypted with AES-256-GCM before storage.
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import {
  ALLOWED_SECRET_ENV_VARS,
  SUPPORTED_CUSTODY_NETWORKS,
  createDefaultCustodyPorts,
  encryptCustodySecret,
  evaluateCustodyPortReadiness,
  getEncryptionKeyInfo,
  isCustodyRole,
  sanitizeCustodyPort,
  validateCustodyPortUpdate,
  validateSecretInput,
  type CustodyPortConfig,
  type CustodyPortRole,
} from './custodyPorts.ts';
import { isSupabaseConfigured, listCustodyPorts, upsertCustodyPort } from './supabaseAdmin.ts';

interface AdminSessionLike {
  email: string;
  username: string;
  role: 'admin' | 'user';
}

export interface CustodyRouterDeps {
  requireAdmin: (req: Request, res: Response, next: NextFunction) => Promise<void> | void;
  pushAudit: (actorEmail: string, action: string, target: string, detail: string) => void;
}

export function createCustodyRouter(deps: CustodyRouterDeps): express.Router {
  const router = express.Router();
  const memoryStore: Record<CustodyPortRole, CustodyPortConfig> = createDefaultCustodyPorts();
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
        address: row.address || '',
        xpub: row.xpub || '',
        derivationPath: row.derivation_path || memoryStore[row.role].derivationPath,
        startIndex: Number(row.start_index || 0),
        autoSweepEnabled: Boolean(row.auto_sweep_enabled),
        minSweepUsd: Number(row.min_sweep_usd ?? 25),
        minGasBalance: Number(row.min_gas_balance ?? 0.05),
        gasTopupAmount: Number(row.gas_topup_amount ?? 0.01),
        secretEnvVar: row.secret_env_var || memoryStore[row.role].secretEnvVar,
        encryptedSecret:
          row.encrypted_secret && row.secret_iv && row.secret_tag && row.secret_fingerprint
            ? {
                ciphertext: row.encrypted_secret,
                iv: row.secret_iv,
                tag: row.secret_tag,
                fingerprint: row.secret_fingerprint,
              }
            : null,
        updatedAt: row.updated_at || new Date().toISOString(),
        updatedBy: row.updated_by ?? null,
      };
    }
  }

  async function persistPort(cfg: CustodyPortConfig): Promise<boolean> {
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
      updated_by: cfg.updatedBy,
    });
    return res.ok;
  }

  // Strictly protect every custody endpoint with server-verified admin session
  router.use(deps.requireAdmin);

  router.get('/ports', async (_req, res) => {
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
        seed: sanitizeCustodyPort(memoryStore.seed),
      },
    });
  });

  router.put('/ports/:role', async (req: Request & { session?: AdminSessionLike }, res: Response) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: 'Port role must be mother, gas, or seed.' });
      return;
    }

    const validated = validateCustodyPortUpdate(role, memoryStore[role], req.body || {});
    if (!validated.ok) {
      res.status(400).json({ ok: false, error: validated.error });
      return;
    }

    const actor = req.session?.email || 'admin';
    validated.next.updatedBy = actor;
    memoryStore[role] = validated.next;
    const savedDb = await persistPort(validated.next);

    deps.pushAudit(
      actor,
      'CUSTODY_PORT_UPDATED',
      `custody:${role}`,
      `Updated ${role} port (${validated.next.network}, enabled=${validated.next.enabled})`,
    );

    res.json({
      ok: true,
      persistedToSupabase: savedDb,
      port: sanitizeCustodyPort(validated.next),
    });
  });

  // Write-only AES-256-GCM encrypted secret vault input (gas & seed only; mother is watch-only)
  router.put('/ports/:role/secret', async (req: Request & { session?: AdminSessionLike }, res: Response) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: 'Port role must be mother, gas, or seed.' });
      return;
    }

    const checked = validateSecretInput(role, req.body?.secret);
    if (!checked.ok) {
      res.status(400).json({ ok: false, error: checked.error });
      return;
    }

    const actor = req.session?.email || 'admin';
    const encrypted = encryptCustodySecret(checked.value);
    const updated: CustodyPortConfig = {
      ...memoryStore[role],
      encryptedSecret: encrypted,
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    memoryStore[role] = updated;
    const savedDb = await persistPort(updated);

    // NEVER log the secret value — only role and non-reversible fingerprint
    deps.pushAudit(
      actor,
      'CUSTODY_SECRET_STORED',
      `custody:${role}`,
      `Stored encrypted secret (${encrypted.fingerprint}, mode=${getEncryptionKeyInfo().mode})`,
    );

    res.json({
      ok: true,
      persistedToSupabase: savedDb,
      port: sanitizeCustodyPort(updated),
    });
  });

  router.delete('/ports/:role/secret', async (req: Request & { session?: AdminSessionLike }, res: Response) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: 'Port role must be mother, gas, or seed.' });
      return;
    }
    const actor = req.session?.email || 'admin';
    const updated: CustodyPortConfig = {
      ...memoryStore[role],
      encryptedSecret: null,
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    memoryStore[role] = updated;
    const savedDb = await persistPort(updated);

    deps.pushAudit(actor, 'CUSTODY_SECRET_CLEARED', `custody:${role}`, 'Cleared encrypted vault secret.');

    res.json({
      ok: true,
      persistedToSupabase: savedDb,
      port: sanitizeCustodyPort(updated),
    });
  });

  router.post('/ports/:role/test', async (req, res) => {
    await hydrateFromDb();
    const role = req.params.role;
    if (!isCustodyRole(role)) {
      res.status(400).json({ ok: false, error: 'Port role must be mother, gas, or seed.' });
      return;
    }
    const report = evaluateCustodyPortReadiness(memoryStore[role]);
    res.json({
      ok: true,
      role,
      ...report,
      port: sanitizeCustodyPort(memoryStore[role]),
    });
  });

  // Safe non-secret JSON template for wiring ethers/viem/tronweb/solana sweep workers
  router.get('/export-schema', async (_req, res) => {
    await hydrateFromDb();
    res.json({
      ok: true,
      exportedAt: new Date().toISOString(),
      requiredServerEnv: [
        'CUSTODY_ENCRYPTION_KEY',
        'MOTHER_WALLET_ADDRESS',
        'GAS_WALLET_ADDRESS',
        'GAS_WALLET_PRIVATE_KEY',
        'SEED_WALLET_XPUB',
        'SEED_WALLET_MNEMONIC',
      ],
      ports: {
        mother: sanitizeCustodyPort(memoryStore.mother),
        gas: sanitizeCustodyPort(memoryStore.gas),
        seed: sanitizeCustodyPort(memoryStore.seed),
      },
    });
  });

  return router;
}
