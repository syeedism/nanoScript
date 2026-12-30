import type { CurrencyCode, FairnessRoll, SeedPair } from '../types/platform';
import {
  floatToCrashPoint,
  floatToDice,
  floatToLimbo,
  hmacSha256Hex,
} from '../utils/fairness';

export interface ActiveSeedSummary {
  seedPairId: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

export interface RoundSettlementInput {
  gameId: string;
  label: string;
  currency: CurrencyCode;
  wagerAmount: number;
  payoutAmount: number;
  multiplier: number;
  floatValue: number;
  hmacHex: string;
  nonce: number;
  houseEdge?: number;
}

export interface RoundSettlementResult {
  ok: boolean;
  error?: string;
  balanceAfter: number;
  roll?: FairnessRoll;
}

export interface GameRoundRecord {
  id: string;
  gameId: string;
  timestamp: string;
  currency: CurrencyCode;
  wagerAmount: number;
  payoutAmount: number;
  multiplier: number;
  won: boolean;
  hmacHex: string;
  nonce: number;
  metadata?: Record<string, string | number | boolean>;
}

/**
 * Pluggable Fairness Adapter — swap this out with a remote provably fair API
 * (e.g. REST/WebSocket server seed service) via `pluginRegistry.injectFairness()`.
 */
export interface FairnessProvider {
  readonly id: string;
  readonly label: string;
  getSeedInfo(): ActiveSeedSummary;
  rollFloat(salt?: string): Promise<{ float: number; hmacHex: string; nonce: number; seedPair: ActiveSeedSummary }>;
  rollFloats(count: number, salt?: string): Promise<{ floats: number[]; hmacHex: string; nonce: number; seedPair: ActiveSeedSummary }>;
  commitRound(input: RoundSettlementInput): FairnessRoll;
}

/**
 * Pluggable Wallet Adapter — swap this out with a real custodial or Web3 wallet API
 * via `pluginRegistry.injectWallet()`.
 */
export interface WalletProvider {
  readonly id: string;
  readonly label: string;
  getCurrency(): CurrencyCode;
  getBalance(currency?: CurrencyCode): number;
  debitWager(amount: number, gameId: string, label: string): { ok: boolean; error?: string; balanceAfter: number };
  creditPayout(amount: number, gameId: string, label: string, multiplier: number): { ok: boolean; error?: string; balanceAfter: number };
  settleRound(input: RoundSettlementInput): { ok: boolean; error?: string; balanceAfter: number };
}

/**
 * Pluggable Database Adapter — swap this out with Postgres/Firestore/Supabase/REST
 * via `pluginRegistry.injectDatabase()`.
 */
export interface DatabaseProvider {
  readonly id: string;
  readonly label: string;
  saveRound(record: GameRoundRecord): Promise<void>;
  listRounds(gameId?: string, limit?: number): Promise<GameRoundRecord[]>;
  clearRounds(): Promise<void>;
}

export interface PluginRegistrySnapshot {
  fairness: { id: string; label: string; isLocal: boolean };
  wallet: { id: string; label: string; isLocal: boolean };
  database: { id: string; label: string; isLocal: boolean };
}

export interface GameEngineContext {
  fairness: FairnessProvider;
  wallet: WalletProvider;
  database: DatabaseProvider;
  currency: CurrencyCode;
  balance: number;
  onOpenFairness: () => void;
  settleAndLog: (input: Omit<RoundSettlementInput, 'currency'> & { metadata?: Record<string, string | number | boolean> }) => Promise<RoundSettlementResult>;
  debitForActiveRound: (amount: number, gameId: string, label: string) => { ok: boolean; error?: string; balanceAfter: number };
  creditForActiveRound: (
    amount: number,
    wagerAmount: number,
    gameId: string,
    label: string,
    multiplier: number,
    floatValue: number,
    hmacHex: string,
    nonce: number,
    metadata?: Record<string, string | number | boolean>,
  ) => Promise<RoundSettlementResult>;
  registryInfo: PluginRegistrySnapshot;
}

const DB_ROUNDS_KEY = 'nanovault_game_rounds_v1';

/**
 * Default LocalStorage Database Adapter (zero-backend fallback).
 */
export function createLocalDatabaseProvider(): DatabaseProvider {
  const readAll = (): GameRoundRecord[] => {
    try {
      const raw = localStorage.getItem(DB_ROUNDS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const writeAll = (rows: GameRoundRecord[]) => {
    try {
      localStorage.setItem(DB_ROUNDS_KEY, JSON.stringify(rows.slice(0, 250)));
    } catch {
      // Ignore quota errors in restricted browsing modes
    }
  };

  return {
    id: 'local-storage-db',
    label: 'Local Browser Storage',
    async saveRound(record) {
      const rows = readAll();
      writeAll([record, ...rows]);
    },
    async listRounds(gameId, limit = 50) {
      const rows = readAll();
      const filtered = gameId ? rows.filter((r) => r.gameId === gameId) : rows;
      return filtered.slice(0, limit);
    },
    async clearRounds() {
      writeAll([]);
    },
  };
}

/**
 * Default Local HMAC-SHA256 Fairness Adapter.
 */
export function createLocalFairnessProvider(
  getSeedPair: () => SeedPair,
  consumeNonce: () => number,
  onRecordRoll: (roll: FairnessRoll) => void,
): FairnessProvider {
  return {
    id: 'local-hmac-sha256',
    label: 'Local HMAC-SHA256 Engine',
    getSeedInfo() {
      const pair = getSeedPair();
      return {
        seedPairId: pair.id,
        serverSeedHash: pair.serverSeedHash,
        clientSeed: pair.clientSeed,
        nonce: pair.nonce,
      };
    },
    async rollFloat(salt = '') {
      const pair = getSeedPair();
      const nonce = consumeNonce();
      const message = salt ? `${pair.clientSeed}:${nonce}:${salt}` : `${pair.clientSeed}:${nonce}`;
      const hmacHex = await hmacSha256Hex(pair.serverSeed, message);
      const float = parseInt(hmacHex.slice(0, 8), 16) / 0x100000000;
      return {
        float,
        hmacHex,
        nonce,
        seedPair: {
          seedPairId: pair.id,
          serverSeedHash: pair.serverSeedHash,
          clientSeed: pair.clientSeed,
          nonce,
        },
      };
    },
    async rollFloats(count, salt = '') {
      const pair = getSeedPair();
      const nonce = consumeNonce();
      const floats: number[] = [];
      let firstHmac = '';
      for (let i = 0; i < count; i += 1) {
        const message = salt
          ? `${pair.clientSeed}:${nonce}:${salt}:${i}`
          : `${pair.clientSeed}:${nonce}:s${i}`;
        const hex = await hmacSha256Hex(pair.serverSeed, message);
        if (i === 0) firstHmac = hex;
        floats.push(parseInt(hex.slice(0, 8), 16) / 0x100000000);
      }
      return {
        floats,
        hmacHex: firstHmac,
        nonce,
        seedPair: {
          seedPairId: pair.id,
          serverSeedHash: pair.serverSeedHash,
          clientSeed: pair.clientSeed,
          nonce,
        },
      };
    },
    commitRound(input) {
      const pair = getSeedPair();
      const edge = input.houseEdge ?? 0.01;
      const roll: FairnessRoll = {
        id: `roll-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        seedPairId: pair.id,
        serverSeedHash: pair.serverSeedHash,
        clientSeed: pair.clientSeed,
        nonce: input.nonce,
        hmacHex: input.hmacHex,
        floatValue: input.floatValue,
        diceResult: floatToDice(input.floatValue),
        crashPoint: floatToCrashPoint(input.floatValue, edge),
        limboResult: floatToLimbo(input.floatValue, edge),
        houseEdge: edge,
        portId: input.gameId,
        currency: input.currency,
        wagerAmount: input.wagerAmount,
        payoutAmount: input.payoutAmount,
        multiplier: input.multiplier,
        label: input.label,
      };
      onRecordRoll(roll);
      return roll;
    },
  };
}

/**
 * Runtime plugin registry exposed on `window.__NANOVAULT_PLUGINS__` so external
 * fairness, wallet, or database backends can be hot-injected without changing any game.
 */
class NanoVaultPluginHost {
  private fairnessOverride: FairnessProvider | null = null;
  private walletOverride: WalletProvider | null = null;
  private databaseOverride: DatabaseProvider | null = null;
  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  injectFairness(provider: FairnessProvider | null) {
    this.fairnessOverride = provider;
    this.emit();
  }

  injectWallet(provider: WalletProvider | null) {
    this.walletOverride = provider;
    this.emit();
  }

  injectDatabase(provider: DatabaseProvider | null) {
    this.databaseOverride = provider;
    this.emit();
  }

  resetAll() {
    this.fairnessOverride = null;
    this.walletOverride = null;
    this.databaseOverride = null;
    this.emit();
  }

  getFairness(fallback: FairnessProvider): FairnessProvider {
    return this.fairnessOverride ?? fallback;
  }

  getWallet(fallback: WalletProvider): WalletProvider {
    return this.walletOverride ?? fallback;
  }

  getDatabase(fallback: DatabaseProvider): DatabaseProvider {
    return this.databaseOverride ?? fallback;
  }

  getSnapshot(
    localFairness: FairnessProvider,
    localWallet: WalletProvider,
    localDatabase: DatabaseProvider,
  ): PluginRegistrySnapshot {
    const f = this.getFairness(localFairness);
    const w = this.getWallet(localWallet);
    const d = this.getDatabase(localDatabase);
    return {
      fairness: { id: f.id, label: f.label, isLocal: !this.fairnessOverride },
      wallet: { id: w.id, label: w.label, isLocal: !this.walletOverride },
      database: { id: d.id, label: d.label, isLocal: !this.databaseOverride },
    };
  }
}

export const pluginHost = new NanoVaultPluginHost();

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__NANOVAULT_PLUGINS__ = {
    injectFairness: (p: FairnessProvider | null) => pluginHost.injectFairness(p),
    injectWallet: (p: WalletProvider | null) => pluginHost.injectWallet(p),
    injectDatabase: (p: DatabaseProvider | null) => pluginHost.injectDatabase(p),
    resetAll: () => pluginHost.resetAll(),
    version: '1.0.0',
  };
}
