/**
 * Safe Server-Verified Wallet Integration Adapter (Frontend).
 *
 * Designed to plug into `pluginHost.injectWallet()` once Supabase +
 * `supabase/wallet_safe_patch.sql` are enabled on your server.
 *
 * Safeguards:
 *  - Uses `getInMemoryToken()` (never stores auth tokens in localStorage).
 *  - Generates a unique `idempotencyKey` for every debit/credit/settle/swap/vault/withdraw call.
 *  - Reconciles the local display balance with the authoritative server response.
 */

import type { CurrencyCode } from '../types/platform';
import { getInMemoryToken } from './authClient';
import { pluginHost, type RoundSettlementInput, type WalletProvider } from './pluginAdapters';

export interface ServerWalletBalance {
  currency: CurrencyCode;
  main: number;
  vault: number;
  updatedAt?: string;
}

export interface SafeWalletApiResult {
  ok: boolean;
  error?: string;
  balanceAfter?: number;
  mainBalanceAfter?: number;
  vaultBalanceAfter?: number;
  fromBalanceAfter?: number;
  toBalanceAfter?: number;
  withdrawalId?: string;
  status?: string;
  ledgerId?: string;
  idempotentReplay?: boolean;
}

export function createIdempotencyKey(prefix = 'nv'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getInMemoryToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function postWalletJson(path: string, body: Record<string, unknown>): Promise<SafeWalletApiResult> {
  const res = await fetch(path, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as SafeWalletApiResult | null;
  if (!data) {
    return { ok: false, error: `Wallet server error (HTTP ${res.status})` };
  }
  return data;
}

export interface SafeWalletClient {
  provider: WalletProvider;
  syncBalances: () => Promise<ServerWalletBalance[]>;
  swapAtomic: (params: {
    fromCurrency: CurrencyCode;
    fromAmount: number;
    toCurrency: CurrencyCode;
    toAmount: number;
    feeAmount: number;
    idempotencyKey?: string;
  }) => Promise<SafeWalletApiResult>;
  vaultTransfer: (params: {
    currency: CurrencyCode;
    amount: number;
    direction: 'lock' | 'unlock';
    idempotencyKey?: string;
  }) => Promise<SafeWalletApiResult>;
  requestWithdrawal: (params: {
    currency: CurrencyCode;
    amount: number;
    feeAmount?: number;
    network: string;
    address: string;
    idempotencyKey?: string;
  }) => Promise<SafeWalletApiResult>;
}

/**
 * Creates a server-backed WalletProvider + extended SafeWalletClient.
 * Games continue calling synchronous `WalletProvider` methods while the adapter
 * maintains an optimistic snapshot and reconciles asynchronously with `/api/wallet/*`.
 */
export function createSafeWalletClient(
  getCurrency: () => CurrencyCode,
  basePath = '/api/wallet',
  onBalanceSync?: (balances: ServerWalletBalance[]) => void,
  onMismatch?: (error: string, authoritativeBalance?: number) => void,
): SafeWalletClient {
  const balanceCache = new Map<CurrencyCode, { main: number; vault: number }>();

  const updateCache = (currency: CurrencyCode, main?: number, vault?: number) => {
    const prev = balanceCache.get(currency) ?? { main: 0, vault: 0 };
    balanceCache.set(currency, {
      main: typeof main === 'number' && Number.isFinite(main) ? main : prev.main,
      vault: typeof vault === 'number' && Number.isFinite(vault) ? vault : prev.vault,
    });
  };

  const syncBalances = async (): Promise<ServerWalletBalance[]> => {
    const res = await fetch(`${basePath}/balances`, { headers: authHeaders() });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => null)) as { ok?: boolean; balances?: ServerWalletBalance[] } | null;
    const rows = Array.isArray(data?.balances) ? data!.balances! : [];
    for (const row of rows) {
      updateCache(row.currency, Number(row.main), Number(row.vault));
    }
    onBalanceSync?.(rows);
    return rows;
  };

  const provider: WalletProvider = {
    id: 'safe-server-wallet',
    label: 'Safe Server Wallet (Idempotent RPC)',
    getCurrency,
    getBalance(currency) {
      const code = currency ?? getCurrency();
      return balanceCache.get(code)?.main ?? 0;
    },
    debitWager(amount, gameId, label) {
      const currency = getCurrency();
      const current = balanceCache.get(currency)?.main ?? 0;
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: 'Invalid wager amount.', balanceAfter: current };
      }
      if (amount > current) {
        return { ok: false, error: 'Insufficient balance.', balanceAfter: current };
      }
      const next = Number((current - amount).toFixed(8));
      updateCache(currency, next);

      const idempotencyKey = createIdempotencyKey('deb');
      void postWalletJson(`${basePath}/debit`, {
        currency,
        amount,
        gameId,
        label,
        idempotencyKey,
      }).then((res) => {
        if (typeof res.balanceAfter === 'number') {
          updateCache(currency, res.balanceAfter);
        }
        if (!res.ok) {
          onMismatch?.(res.error || 'Debit rejected by server.', res.balanceAfter);
        }
      });

      return { ok: true, balanceAfter: next };
    },
    creditPayout(amount, gameId, label) {
      const currency = getCurrency();
      const current = balanceCache.get(currency)?.main ?? 0;
      if (!Number.isFinite(amount) || amount < 0) {
        return { ok: false, error: 'Invalid payout amount.', balanceAfter: current };
      }
      const next = Number((current + amount).toFixed(8));
      updateCache(currency, next);

      const idempotencyKey = createIdempotencyKey('crd');
      void postWalletJson(`${basePath}/credit`, {
        currency,
        amount,
        gameId,
        label,
        idempotencyKey,
      }).then((res) => {
        if (typeof res.balanceAfter === 'number') {
          updateCache(currency, res.balanceAfter);
        }
        if (!res.ok) {
          onMismatch?.(res.error || 'Credit rejected by server.', res.balanceAfter);
        }
      });

      return { ok: true, balanceAfter: next };
    },
    settleRound(input: RoundSettlementInput) {
      const current = balanceCache.get(input.currency)?.main ?? 0;
      if (!Number.isFinite(input.wagerAmount) || input.wagerAmount <= 0) {
        return { ok: false, error: 'Invalid wager amount.', balanceAfter: current };
      }
      if (input.wagerAmount > current) {
        return { ok: false, error: 'Insufficient balance.', balanceAfter: current };
      }
      const next = Number((current - input.wagerAmount + Math.max(0, input.payoutAmount)).toFixed(8));
      updateCache(input.currency, next);

      const idempotencyKey = createIdempotencyKey('stl');
      void postWalletJson(`${basePath}/settle`, {
        currency: input.currency,
        wagerAmount: input.wagerAmount,
        payoutAmount: Math.max(0, input.payoutAmount),
        gameId: input.gameId,
        label: input.label,
        idempotencyKey,
      }).then((res) => {
        if (typeof res.balanceAfter === 'number') {
          updateCache(input.currency, res.balanceAfter);
        }
        if (!res.ok) {
          onMismatch?.(res.error || 'Round settlement rejected by server.', res.balanceAfter);
        }
      });

      return { ok: true, balanceAfter: next };
    },
  };

  return {
    provider,
    syncBalances,
    async swapAtomic(params) {
      const res = await postWalletJson(`${basePath}/swap`, {
        ...params,
        idempotencyKey: params.idempotencyKey ?? createIdempotencyKey('swp'),
      });
      if (res.ok) {
        if (typeof res.fromBalanceAfter === 'number') updateCache(params.fromCurrency, res.fromBalanceAfter);
        if (typeof res.toBalanceAfter === 'number') updateCache(params.toCurrency, res.toBalanceAfter);
      }
      return res;
    },
    async vaultTransfer(params) {
      const res = await postWalletJson(`${basePath}/vault`, {
        ...params,
        idempotencyKey: params.idempotencyKey ?? createIdempotencyKey('vlt'),
      });
      if (res.ok) {
        updateCache(params.currency, res.mainBalanceAfter, res.vaultBalanceAfter);
      }
      return res;
    },
    async requestWithdrawal(params) {
      const res = await postWalletJson(`${basePath}/withdraw`, {
        ...params,
        feeAmount: params.feeAmount ?? 0,
        idempotencyKey: params.idempotencyKey ?? createIdempotencyKey('wdr'),
      });
      if (res.ok && typeof res.balanceAfter === 'number') {
        updateCache(params.currency, res.balanceAfter);
      }
      return res;
    },
  };
}

/**
 * Helper to hot-attach the Safe Server Wallet plugin on demand (e.g., after login).
 */
export async function attachSafeWalletPlugin(
  getCurrency: () => CurrencyCode,
  options: {
    basePath?: string;
    onBalanceSync?: (balances: ServerWalletBalance[]) => void;
    onMismatch?: (error: string, authoritativeBalance?: number) => void;
  } = {},
): Promise<SafeWalletClient | null> {
  try {
    const res = await fetch('/api/wallet/status');
    if (!res.ok) return null;
    const status = (await res.json()) as { safeWalletEnabled?: boolean };
    if (!status.safeWalletEnabled) return null;
    const client = createSafeWalletClient(
      getCurrency,
      options.basePath,
      options.onBalanceSync,
      options.onMismatch,
    );
    await client.syncBalances();
    pluginHost.injectWallet(client.provider);
    return client;
  } catch {
    return null;
  }
}
