/**
 * Pure server-side safety guards for wallet operations.
 * Zero external dependencies — unit-tested directly with `node:test`.
 */

import crypto from 'node:crypto';

export const ALLOWED_CURRENCIES = new Set([
  'USDT',
  'USDC',
  'BTC',
  'ETH',
  'SOL',
  'LTC',
  'DOGE',
  'TRX',
  'BNB',
  'XRP',
  'TON',
  'NANO',
]);

export const MAX_DECIMAL_PLACES = 8;
export const MAX_SINGLE_OPERATION_AMOUNT = 1_000_000;
export const DEFAULT_MIN_DEPOSIT_CONFIRMATIONS = 2;

export function normalizeCurrency(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return ALLOWED_CURRENCIES.has(code) ? code : null;
}

export function normalizeCryptoAmount(raw: unknown): number | null {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return null;
  // Floor to 8 decimal places to avoid rounding-up balance leaks
  const factor = 10 ** MAX_DECIMAL_PLACES;
  const floored = Math.floor(num * factor + 1e-9) / factor;
  return floored;
}

export function validatePositiveAmount(
  raw: unknown,
  options: { allowZero?: boolean; maxAmount?: number } = {},
): { ok: true; amount: number } | { ok: false; error: string } {
  const amount = normalizeCryptoAmount(raw);
  if (amount === null) return { ok: false, error: 'Amount must be a valid finite number.' };
  const max = options.maxAmount ?? MAX_SINGLE_OPERATION_AMOUNT;
  if (options.allowZero) {
    if (amount < 0) return { ok: false, error: 'Amount cannot be negative.' };
  } else if (amount <= 0) {
    return { ok: false, error: 'Amount must be greater than zero.' };
  }
  if (amount > max) {
    return { ok: false, error: `Amount exceeds maximum limit of ${max}.` };
  }
  return { ok: true, amount };
}

export function validateIdempotencyKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 128) return null;
  if (!/^[A-Za-z0-9._:-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function validateWithdrawalAddress(
  networkRaw: unknown,
  addressRaw: unknown,
): { ok: true; network: string; address: string } | { ok: false; error: string } {
  if (typeof networkRaw !== 'string' || typeof addressRaw !== 'string') {
    return { ok: false, error: 'Network and destination address are required.' };
  }
  const network = networkRaw.trim().toUpperCase();
  const address = addressRaw.trim();
  if (!address || address.length < 16 || address.length > 128) {
    return { ok: false, error: 'Destination address length is invalid.' };
  }
  if (/\s/.test(address)) {
    return { ok: false, error: 'Destination address must not contain whitespace.' };
  }

  const patterns: Record<string, RegExp> = {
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
    NANO: /^(nano|xrb)_[13][13456789abcdefghijkmnopqrstuwxyz]{59}$/,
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

export function computeWebhookSignature(rawBody: string | Buffer, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function verifyWebhookSignature(
  rawBody: string | Buffer,
  providedSignature: unknown,
  secret: string,
): boolean {
  if (!secret || typeof providedSignature !== 'string') return false;
  const normalized = providedSignature.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) return false;
  const expected = computeWebhookSignature(rawBody, secret);
  try {
    return crypto.timingSafeEqual(Buffer.from(normalized, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

export function deriveUserIdFromEmail(email: string): string {
  const digest = crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 20);
  return `usr_${digest}`;
}
