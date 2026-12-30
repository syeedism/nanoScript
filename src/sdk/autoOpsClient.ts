/**
 * Admin-only frontend client for Auto-Withdraw & Deposit Console (/api/custody/ops/*).
 */

import { getInMemoryToken } from './authClient';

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

export interface AutoOpsMetrics {
  pendingWithdrawalCount: number;
  pendingWithdrawalUsd: number;
  dailyAutoApprovedUsd: number;
  creditedDepositCount: number;
  creditedDepositUsd: number;
  readyToSweepCount: number;
  readyToSweepUsd: number;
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

export interface AutoOpsStateResponse {
  ok: boolean;
  supabaseConnected: boolean;
  rules: AutoOpsRules;
  metrics: AutoOpsMetrics;
  withdrawals: ConsoleWithdrawalItem[];
  deposits: ConsoleDepositItem[];
  error?: string;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getInMemoryToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchAutoOpsState(): Promise<AutoOpsStateResponse | null> {
  try {
    const res = await fetch('/api/custody/ops/state', { headers: authHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as AutoOpsStateResponse;
  } catch {
    return null;
  }
}

export async function updateAutoOpsRules(
  patch: Partial<AutoOpsRules>,
): Promise<{ ok: boolean; rules?: AutoOpsRules; metrics?: AutoOpsMetrics; error?: string }> {
  try {
    const res = await fetch('/api/custody/ops/rules', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Failed to update automation rules.' };
  }
}

export async function runAutoWithdrawPolicy(): Promise<{
  ok: boolean;
  summary?: { autoApproved: number; keptManual: number; blocked: number };
  metrics?: AutoOpsMetrics;
  withdrawals?: ConsoleWithdrawalItem[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/custody/ops/withdrawals/run-auto', {
      method: 'POST',
      headers: authHeaders(),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Failed to execute auto-withdraw policy.' };
  }
}

export async function actOnWithdrawal(
  id: string,
  action: 'approve' | 'broadcast' | 'complete' | 'reject',
  extra: { txHash?: string; reason?: string } = {},
): Promise<{
  ok: boolean;
  metrics?: AutoOpsMetrics;
  withdrawals?: ConsoleWithdrawalItem[];
  error?: string;
}> {
  try {
    const res = await fetch(`/api/custody/ops/withdrawals/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action, ...extra }),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Withdrawal action failed.' };
  }
}

export async function simulateDepositEvent(payload: {
  currency: string;
  network: string;
  amount: number;
  confirmations: number;
  userEmail?: string;
}): Promise<{
  ok: boolean;
  event?: ConsoleDepositItem;
  metrics?: AutoOpsMetrics;
  deposits?: ConsoleDepositItem[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/custody/ops/deposits/simulate', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Failed to simulate deposit event.' };
  }
}

export async function sweepDepositToMother(id: string): Promise<{
  ok: boolean;
  deposit?: ConsoleDepositItem;
  metrics?: AutoOpsMetrics;
  deposits?: ConsoleDepositItem[];
  error?: string;
}> {
  try {
    const res = await fetch(`/api/custody/ops/deposits/${encodeURIComponent(id)}/sweep`, {
      method: 'POST',
      headers: authHeaders(),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Failed to sweep deposit.' };
  }
}
