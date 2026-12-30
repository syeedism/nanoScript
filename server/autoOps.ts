/**
 * Pure policy engine & validation helpers for Auto-Withdraw and Deposit Console.
 * Zero external dependencies — unit-tested directly with `node:test`.
 */

import { validateWithdrawalAddress } from './walletGuards.ts';

export type ConsoleWithdrawalStatus =
  | 'pending_review'
  | 'auto_approved'
  | 'approved'
  | 'broadcast'
  | 'completed'
  | 'rejected';

export type ConsoleDepositStatus = 'confirming' | 'credited' | 'swept' | 'held';

export interface AutoOpsRules {
  emergencyHalt: boolean;
  autoWdEnabled: boolean;
  autoWdMaxUsdPerTx: number;
  autoWdMaxDailyUsd: number;
  autoWdCooldownSec: number;
  autoWdPauseOnLowGas: boolean;
  autoWdWhitelistOnly: boolean;
  autoDepositEnabled: boolean;
  depositMinConfirmations: number;
  depositMinUsd: number;
  autoSweepEnabled: boolean;
  autoSweepMinUsd: number;
  gasAutoTopupEnabled: boolean;
  updatedAt: string;
  updatedBy: string | null;
}

export interface ConsoleWithdrawalItem {
  id: string;
  userEmail: string;
  currency: string;
  network: string;
  destinationAddress: string;
  amount: number;
  usdValue: number;
  feeAmount: number;
  status: ConsoleWithdrawalStatus;
  whitelisted: boolean;
  txHash: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConsoleDepositItem {
  id: string;
  userEmail: string;
  currency: string;
  network: string;
  amount: number;
  usdValue: number;
  provider: string;
  externalTxId: string;
  confirmations: number;
  requiredConfirmations: number;
  status: ConsoleDepositStatus;
  sweepTxHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutoWithdrawDecision {
  decision: 'auto_approve' | 'manual_review' | 'blocked';
  reason: string;
}

export function createDefaultAutoOpsRules(): AutoOpsRules {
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
    updatedAt: new Date().toISOString(),
    updatedBy: null,
  };
}

export function validateAutoOpsRulesUpdate(
  existing: AutoOpsRules,
  body: Record<string, unknown>,
): { ok: true; next: AutoOpsRules } | { ok: false; error: string } {
  const num = (key: keyof AutoOpsRules, min: number, max: number): number | null => {
    if (body[key] === undefined) return existing[key] as number;
    const v = Number(body[key]);
    if (!Number.isFinite(v) || v < min || v > max) return null;
    return v;
  };
  const bool = (key: keyof AutoOpsRules): boolean =>
    typeof body[key] === 'boolean' ? (body[key] as boolean) : (existing[key] as boolean);

  const autoWdMaxUsdPerTx = num('autoWdMaxUsdPerTx', 0, 1_000_000);
  const autoWdMaxDailyUsd = num('autoWdMaxDailyUsd', 0, 10_000_000);
  const autoWdCooldownSec = num('autoWdCooldownSec', 0, 86_400);
  const depositMinConfirmations = num('depositMinConfirmations', 1, 100);
  const depositMinUsd = num('depositMinUsd', 0, 100_000);
  const autoSweepMinUsd = num('autoSweepMinUsd', 0, 1_000_000);

  if (
    autoWdMaxUsdPerTx === null ||
    autoWdMaxDailyUsd === null ||
    autoWdCooldownSec === null ||
    depositMinConfirmations === null ||
    depositMinUsd === null ||
    autoSweepMinUsd === null
  ) {
    return { ok: false, error: 'One or more numeric policy thresholds are out of range.' };
  }
  if (autoWdMaxUsdPerTx > autoWdMaxDailyUsd) {
    return { ok: false, error: 'Per-transaction auto-withdraw cap cannot exceed daily cap.' };
  }

  return {
    ok: true,
    next: {
      emergencyHalt: bool('emergencyHalt'),
      autoWdEnabled: bool('autoWdEnabled'),
      autoWdMaxUsdPerTx,
      autoWdMaxDailyUsd,
      autoWdCooldownSec: Math.floor(autoWdCooldownSec),
      autoWdPauseOnLowGas: bool('autoWdPauseOnLowGas'),
      autoWdWhitelistOnly: bool('autoWdWhitelistOnly'),
      autoDepositEnabled: bool('autoDepositEnabled'),
      depositMinConfirmations: Math.floor(depositMinConfirmations),
      depositMinUsd,
      autoSweepEnabled: bool('autoSweepEnabled'),
      autoSweepMinUsd,
      gasAutoTopupEnabled: bool('gasAutoTopupEnabled'),
      updatedAt: new Date().toISOString(),
      updatedBy: existing.updatedBy,
    },
  };
}

export function evaluateAutoWithdrawDecision(
  item: Pick<ConsoleWithdrawalItem, 'network' | 'destinationAddress' | 'usdValue' | 'whitelisted'>,
  rules: AutoOpsRules,
  context: { dailyAutoApprovedUsd: number; gasLow?: boolean },
): AutoWithdrawDecision {
  if (rules.emergencyHalt) {
    return { decision: 'blocked', reason: 'Emergency Halt is active.' };
  }
  if (!rules.autoWdEnabled) {
    return { decision: 'manual_review', reason: 'Auto-Withdraw is disabled.' };
  }
  const addrCheck = validateWithdrawalAddress(item.network, item.destinationAddress);
  if (!addrCheck.ok) {
    return { decision: 'blocked', reason: addrCheck.error };
  }
  if (rules.autoWdPauseOnLowGas && context.gasLow) {
    return { decision: 'manual_review', reason: 'Paused due to low Gas Wallet reserve.' };
  }
  if (rules.autoWdWhitelistOnly && !item.whitelisted) {
    return { decision: 'manual_review', reason: 'Destination address is not whitelisted.' };
  }
  if (item.usdValue > rules.autoWdMaxUsdPerTx) {
    return {
      decision: 'manual_review',
      reason: `Exceeds per-tx auto limit ($${rules.autoWdMaxUsdPerTx.toFixed(2)}).`,
    };
  }
  if (context.dailyAutoApprovedUsd + item.usdValue > rules.autoWdMaxDailyUsd) {
    return {
      decision: 'manual_review',
      reason: `Would exceed daily auto limit ($${rules.autoWdMaxDailyUsd.toFixed(2)}).`,
    };
  }
  return { decision: 'auto_approve', reason: 'Passed all automated safety policies.' };
}

export function isValidTxHash(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 16 || trimmed.length > 128) return null;
  if (!/^[A-Za-z0-9x_-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function evaluateDepositStatus(
  confirmations: number,
  usdValue: number,
  rules: AutoOpsRules,
): ConsoleDepositStatus {
  if (rules.emergencyHalt || !rules.autoDepositEnabled) return 'held';
  if (confirmations < rules.depositMinConfirmations) return 'confirming';
  if (usdValue < rules.depositMinUsd) return 'held';
  return 'credited';
}
