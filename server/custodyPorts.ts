/**
 * Server-side validation, AES-256-GCM encryption, and sanitization helpers
 * for Custody Wallet Integration Ports:
 *   - mother : Watch-only treasury destination for swept funds (never stores a hot key)
 *   - gas    : Fee-sponsor wallet used to fund gas on deposit sweep transactions
 *   - seed   : HD wallet seed/xPub used to derive per-user deposit addresses
 *
 * Pure module (zero external dependencies) — unit-tested directly with `node:test`.
 */

import crypto from 'node:crypto';
import { validateWithdrawalAddress } from './walletGuards.ts';

export type CustodyPortRole = 'mother' | 'gas' | 'seed';

export interface EncryptedSecretBlob {
  ciphertext: string; // base64
  iv: string; // base64 (12 bytes)
  tag: string; // base64 (16 bytes)
  fingerprint: string; // non-reversible sha256 suffix
}

export interface CustodyPortConfig {
  role: CustodyPortRole;
  enabled: boolean;
  label: string;
  network: string;
  address: string; // used by mother & gas
  xpub: string; // used by seed (optional public extended key)
  derivationPath: string; // used by seed
  startIndex: number; // used by seed
  autoSweepEnabled: boolean; // used by mother
  minSweepUsd: number; // used by mother
  minGasBalance: number; // used by gas
  gasTopupAmount: number; // used by gas
  secretEnvVar: string; // env var reference for gas/seed (empty for mother)
  encryptedSecret: EncryptedSecretBlob | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface SanitizedCustodyPort {
  role: CustodyPortRole;
  enabled: boolean;
  label: string;
  network: string;
  address: string;
  xpub: string;
  derivationPath: string;
  startIndex: number;
  autoSweepEnabled: boolean;
  minSweepUsd: number;
  minGasBalance: number;
  gasTopupAmount: number;
  secretEnvVar: string;
  secretAllowed: boolean;
  secretConfigured: boolean;
  secretSource: 'none' | 'env' | 'encrypted_vault';
  secretFingerprint: string | null;
  encryptionMode: 'env_key' | 'ephemeral_memory';
  updatedAt: string;
  updatedBy: string | null;
}

export const SUPPORTED_CUSTODY_NETWORKS = [
  'ERC20',
  'BEP20',
  'ARBITRUM',
  'POLYGON',
  'TRC20',
  'SOL',
  'BTC',
  'LTC',
  'TON',
  'NANO',
] as const;

export const ALLOWED_SECRET_ENV_VARS: Record<CustodyPortRole, readonly string[]> = {
  mother: [],
  gas: ['GAS_WALLET_PRIVATE_KEY', 'CUSTODY_GAS_KEY'],
  seed: ['SEED_WALLET_MNEMONIC', 'SEED_WALLET_XPRV', 'CUSTODY_SEED_PHRASE'],
};

// Ephemeral fallback key (in-memory only; never persisted or logged)
const EPHEMERAL_ENCRYPTION_KEY = crypto.randomBytes(32);

export function getEncryptionKeyInfo(): { key: Buffer; mode: 'env_key' | 'ephemeral_memory' } {
  const raw = (process.env.CUSTODY_ENCRYPTION_KEY || '').trim();
  if (raw.length >= 16) {
    return {
      key: crypto.createHash('sha256').update(raw).digest(),
      mode: 'env_key',
    };
  }
  return {
    key: EPHEMERAL_ENCRYPTION_KEY,
    mode: 'ephemeral_memory',
  };
}

export function isCustodyRole(raw: unknown): raw is CustodyPortRole {
  return raw === 'mother' || raw === 'gas' || raw === 'seed';
}

export function encryptCustodySecret(
  plaintext: string,
  overrideKey?: Buffer,
): EncryptedSecretBlob {
  const clean = plaintext.trim();
  if (!clean) throw new Error('Secret cannot be empty.');
  const key = overrideKey ?? getEncryptionKeyInfo().key;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const hashSuffix = crypto.createHash('sha256').update(clean).digest('hex').slice(-6);
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    fingerprint: `sha256:••••${hashSuffix}`,
  };
}

export function decryptCustodySecret(blob: EncryptedSecretBlob, overrideKey?: Buffer): string {
  const key = overrideKey ?? getEncryptionKeyInfo().key;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(blob.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(blob.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(blob.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function validateDerivationPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const p = raw.trim();
  if (!p) return "m/44'/60'/0'/0/{index}";
  // Strict BIP32/44/49/84 pattern with optional {index} placeholder
  if (!/^m(\/\d+'?){2,5}(\/(\d+'?|\{index\}))?$/.test(p)) return null;
  return p;
}

export function validateXpub(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: '' };
  if (typeof raw !== 'string') return { ok: false, error: 'Extended public key must be text.' };
  const xpub = raw.trim();
  if (!xpub) return { ok: true, value: '' };
  if (/\s/.test(xpub)) return { ok: false, error: 'xPub must not contain spaces.' };
  if (/^(xprv|yprv|zprv|tprv)/i.test(xpub)) {
    return {
      ok: false,
      error: 'Do not paste a private extended key (xprv) into the public xPub field. Use the encrypted secret input instead.',
    };
  }
  if (!/^(xpub|ypub|zpub|tpub|Ltub|Mtub|dgub)[1-9A-HJ-NP-Za-km-z]{60,120}$/.test(xpub)) {
    return { ok: false, error: 'Invalid public extended key (xpub/ypub/zpub/tpub) format.' };
  }
  return { ok: true, value: xpub };
}

export function validateSecretInput(
  role: CustodyPortRole,
  rawSecret: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (role === 'mother') {
    return {
      ok: false,
      error: 'Mother Wallet is strictly watch-only (destination address). Do not attach a private key.',
    };
  }
  if (typeof rawSecret !== 'string') {
    return { ok: false, error: 'Secret value must be text.' };
  }
  const secret = rawSecret.trim().replace(/\s+/g, ' ');
  if (secret.length < 16 || secret.length > 512) {
    return { ok: false, error: 'Secret length must be between 16 and 512 characters.' };
  }
  if (role === 'seed') {
    const words = secret.split(' ');
    const isMnemonic = words.length === 12 || words.length === 15 || words.length === 18 || words.length === 21 || words.length === 24;
    const isXprv = /^(xprv|yprv|zprv|tprv)[1-9A-HJ-NP-Za-km-z]{60,120}$/.test(secret);
    const isHexSeed = /^(0x)?[a-fA-F0-9]{64,128}$/.test(secret);
    if (!isMnemonic && !isXprv && !isHexSeed) {
      return {
        ok: false,
        error: 'Seed secret must be a 12/15/18/21/24-word mnemonic, an xprv key, or a 64–128 hex seed.',
      };
    }
  } else if (role === 'gas') {
    const isHexKey = /^(0x)?[a-fA-F0-9]{64}$/.test(secret);
    const isBase58Key = /^[1-9A-HJ-NP-Za-km-z]{44,88}$/.test(secret);
    const isWif = /^[5KLc9][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(secret);
    if (!isHexKey && !isBase58Key && !isWif) {
      return {
        ok: false,
        error: 'Gas wallet key must be a 64-char hex private key, WIF, or base58 signer key.',
      };
    }
  }
  return { ok: true, value: secret };
}

export function createDefaultCustodyPorts(): Record<CustodyPortRole, CustodyPortConfig> {
  const now = new Date().toISOString();
  const envMotherAddr = (process.env.MOTHER_WALLET_ADDRESS || '').trim();
  const envGasAddr = (process.env.GAS_WALLET_ADDRESS || '').trim();
  const envXpub = (process.env.SEED_WALLET_XPUB || '').trim();

  return {
    mother: {
      role: 'mother',
      enabled: Boolean(envMotherAddr),
      label: 'Mother Treasury Wallet',
      network: 'ERC20',
      address: envMotherAddr,
      xpub: '',
      derivationPath: '',
      startIndex: 0,
      autoSweepEnabled: false,
      minSweepUsd: 25,
      minGasBalance: 0,
      gasTopupAmount: 0,
      secretEnvVar: '',
      encryptedSecret: null,
      updatedAt: now,
      updatedBy: null,
    },
    gas: {
      role: 'gas',
      enabled: Boolean(envGasAddr),
      label: 'Gas Funder Wallet',
      network: 'ERC20',
      address: envGasAddr,
      xpub: '',
      derivationPath: '',
      startIndex: 0,
      autoSweepEnabled: false,
      minSweepUsd: 0,
      minGasBalance: 0.05,
      gasTopupAmount: 0.01,
      secretEnvVar: 'GAS_WALLET_PRIVATE_KEY',
      encryptedSecret: null,
      updatedAt: now,
      updatedBy: null,
    },
    seed: {
      role: 'seed',
      enabled: Boolean(envXpub),
      label: 'HD Deposit Seed Wallet',
      network: 'ERC20',
      address: '',
      xpub: envXpub,
      derivationPath: "m/44'/60'/0'/0/{index}",
      startIndex: 0,
      autoSweepEnabled: false,
      minSweepUsd: 0,
      minGasBalance: 0,
      gasTopupAmount: 0,
      secretEnvVar: 'SEED_WALLET_MNEMONIC',
      encryptedSecret: null,
      updatedAt: now,
      updatedBy: null,
    },
  };
}

export function validateCustodyPortUpdate(
  role: CustodyPortRole,
  existing: CustodyPortConfig,
  body: Record<string, unknown>,
): { ok: true; next: CustodyPortConfig } | { ok: false; error: string } {
  const networkRaw = typeof body.network === 'string' ? body.network.trim().toUpperCase() : existing.network;
  if (!(SUPPORTED_CUSTODY_NETWORKS as readonly string[]).includes(networkRaw)) {
    return { ok: false, error: `Unsupported network: ${networkRaw}.` };
  }

  const label = typeof body.label === 'string' ? body.label.trim().slice(0, 64) : existing.label;
  const enabled = typeof body.enabled === 'boolean' ? body.enabled : existing.enabled;

  let address = existing.address;
  if (role === 'mother' || role === 'gas') {
    if (typeof body.address === 'string') {
      const trimmed = body.address.trim();
      if (trimmed) {
        const checked = validateWithdrawalAddress(networkRaw, trimmed);
        if (!checked.ok) return { ok: false, error: checked.error };
        address = checked.address;
      } else {
        address = '';
      }
    }
    if (enabled && !address) {
      return { ok: false, error: `Provide a valid ${networkRaw} address before enabling the ${role} wallet port.` };
    }
  } else {
    address = '';
  }

  let xpub = existing.xpub;
  let derivationPath = existing.derivationPath;
  let startIndex = existing.startIndex;
  if (role === 'seed') {
    if (body.xpub !== undefined) {
      const xp = validateXpub(body.xpub);
      if (!xp.ok) return { ok: false, error: xp.error };
      xpub = xp.value;
    }
    if (body.derivationPath !== undefined) {
      const dp = validateDerivationPath(body.derivationPath);
      if (!dp) {
        return {
          ok: false,
          error: "Invalid derivation path. Example: m/44'/60'/0'/0/{index}",
        };
      }
      derivationPath = dp;
    }
    if (body.startIndex !== undefined) {
      const idx = Math.floor(Number(body.startIndex));
      if (!Number.isFinite(idx) || idx < 0 || idx > 1_000_000_000) {
        return { ok: false, error: 'Start index must be a non-negative integer.' };
      }
      startIndex = idx;
    }
  }

  const autoSweepEnabled = role === 'mother' && typeof body.autoSweepEnabled === 'boolean'
    ? body.autoSweepEnabled
    : existing.autoSweepEnabled;

  const minSweepUsd = role === 'mother' && body.minSweepUsd !== undefined
    ? Number(body.minSweepUsd)
    : existing.minSweepUsd;
  if (!Number.isFinite(minSweepUsd) || minSweepUsd < 0 || minSweepUsd > 10_000_000) {
    return { ok: false, error: 'Minimum sweep USD must be between 0 and 10,000,000.' };
  }

  const minGasBalance = role === 'gas' && body.minGasBalance !== undefined
    ? Number(body.minGasBalance)
    : existing.minGasBalance;
  const gasTopupAmount = role === 'gas' && body.gasTopupAmount !== undefined
    ? Number(body.gasTopupAmount)
    : existing.gasTopupAmount;
  if (!Number.isFinite(minGasBalance) || minGasBalance < 0 || !Number.isFinite(gasTopupAmount) || gasTopupAmount < 0) {
    return { ok: false, error: 'Gas thresholds must be non-negative numbers.' };
  }

  let secretEnvVar = existing.secretEnvVar;
  if (typeof body.secretEnvVar === 'string' && role !== 'mother') {
    const candidate = body.secretEnvVar.trim();
    if (candidate && !(ALLOWED_SECRET_ENV_VARS[role] as readonly string[]).includes(candidate)) {
      return {
        ok: false,
        error: `Allowed env var names for ${role}: ${ALLOWED_SECRET_ENV_VARS[role].join(', ')}`,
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
      secretEnvVar: role === 'mother' ? '' : secretEnvVar,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function sanitizeCustodyPort(config: CustodyPortConfig): SanitizedCustodyPort {
  const envName = config.secretEnvVar;
  const envPresent = Boolean(envName && (process.env[envName] || '').trim().length > 0);
  const vaultPresent = Boolean(config.encryptedSecret);
  const secretSource: SanitizedCustodyPort['secretSource'] =
    config.role === 'mother'
      ? 'none'
      : envPresent
        ? 'env'
        : vaultPresent
          ? 'encrypted_vault'
          : 'none';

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
    secretAllowed: config.role !== 'mother',
    secretConfigured: secretSource !== 'none',
    secretSource,
    secretFingerprint:
      secretSource === 'encrypted_vault'
        ? config.encryptedSecret?.fingerprint ?? null
        : secretSource === 'env'
          ? 'env:configured'
          : null,
    encryptionMode: getEncryptionKeyInfo().mode,
    updatedAt: config.updatedAt,
    updatedBy: config.updatedBy,
  };
}

export function evaluateCustodyPortReadiness(config: CustodyPortConfig): {
  ready: boolean;
  checks: Array<{ label: string; ok: boolean; detail: string }>;
} {
  const sanitized = sanitizeCustodyPort(config);
  const checks: Array<{ label: string; ok: boolean; detail: string }> = [];

  checks.push({
    label: 'Port Enabled',
    ok: config.enabled,
    detail: config.enabled ? `${config.network} port active` : 'Toggle Enable Port to activate',
  });

  if (config.role === 'mother') {
    const addrValid = config.address ? validateWithdrawalAddress(config.network, config.address).ok : false;
    checks.push({
      label: 'Treasury Address',
      ok: addrValid,
      detail: addrValid ? `Valid ${config.network} watch-only destination` : `Enter a valid ${config.network} address`,
    });
    checks.push({
      label: 'Zero-Key Safety',
      ok: config.encryptedSecret === null,
      detail: 'Mother wallet never holds a hot private key on the server',
    });
  } else if (config.role === 'gas') {
    const addrValid = config.address ? validateWithdrawalAddress(config.network, config.address).ok : false;
    checks.push({
      label: 'Gas Funder Address',
      ok: addrValid,
      detail: addrValid ? `Valid ${config.network} sponsor address` : `Enter a valid ${config.network} address`,
    });
    checks.push({
      label: 'Signer Secret',
      ok: sanitized.secretConfigured,
      detail: sanitized.secretConfigured
        ? sanitized.secretSource === 'env'
          ? `Loaded from env var ${config.secretEnvVar}`
          : `Stored encrypted (${sanitized.secretFingerprint})`
        : `Set ${config.secretEnvVar} in server env or save via write-only vault`,
    });
    checks.push({
      label: 'Gas Thresholds',
      ok: config.minGasBalance >= config.gasTopupAmount && config.gasTopupAmount > 0,
      detail: `Min ${config.minGasBalance} / Top-up ${config.gasTopupAmount}`,
    });
  } else {
    const hasSource = Boolean(config.xpub) || sanitized.secretConfigured;
    checks.push({
      label: 'Derivation Source (xPub or Seed)',
      ok: hasSource,
      detail: config.xpub
        ? 'Public xPub configured (recommended watch-only derivation)'
        : sanitized.secretConfigured
          ? sanitized.secretSource === 'env'
            ? `Seed loaded from env var ${config.secretEnvVar}`
            : `Seed stored encrypted (${sanitized.secretFingerprint})`
          : 'Provide a public xPub or configure encrypted seed/env var',
    });
    checks.push({
      label: 'Derivation Path',
      ok: Boolean(validateDerivationPath(config.derivationPath)),
      detail: config.derivationPath || 'Not configured',
    });
  }

  return {
    ready: checks.every((c) => c.ok),
    checks,
  };
}
