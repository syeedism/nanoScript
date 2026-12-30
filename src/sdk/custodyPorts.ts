/**
 * Admin-only frontend client for Custody Wallet Integration Ports (/api/custody/*).
 * Sends Bearer auth token strictly from in-memory auth state.
 */

import { getInMemoryToken } from './authClient';

export type CustodyPortRole = 'mother' | 'gas' | 'seed';

export interface CustodyPortSnapshot {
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

export interface CustodyPortsResponse {
  ok: boolean;
  error?: string;
  supportedNetworks: string[];
  allowedEnvVars: Record<CustodyPortRole, string[]>;
  encryptionMode: 'env_key' | 'ephemeral_memory';
  persistedToSupabase: boolean;
  ports: Record<CustodyPortRole, CustodyPortSnapshot>;
}

export interface CustodyReadinessCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export interface CustodyReadinessResponse {
  ok: boolean;
  role: CustodyPortRole;
  ready: boolean;
  checks: CustodyReadinessCheck[];
  port?: CustodyPortSnapshot;
  error?: string;
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getInMemoryToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchCustodyPorts(): Promise<CustodyPortsResponse | null> {
  try {
    const res = await fetch('/api/custody/ports', { headers: buildHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as CustodyPortsResponse;
  } catch {
    return null;
  }
}

export async function updateCustodyPort(
  role: CustodyPortRole,
  patch: Partial<Pick<
    CustodyPortSnapshot,
    | 'enabled'
    | 'label'
    | 'network'
    | 'address'
    | 'xpub'
    | 'derivationPath'
    | 'startIndex'
    | 'autoSweepEnabled'
    | 'minSweepUsd'
    | 'minGasBalance'
    | 'gasTopupAmount'
    | 'secretEnvVar'
  >>,
): Promise<{ ok: boolean; port?: CustodyPortSnapshot; persistedToSupabase?: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/custody/ports/${role}`, {
      method: 'PUT',
      headers: buildHeaders(),
      body: JSON.stringify(patch),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Unable to reach custody API.' };
  }
}

export async function saveCustodyPortSecret(
  role: 'gas' | 'seed',
  secret: string,
): Promise<{ ok: boolean; port?: CustodyPortSnapshot; error?: string }> {
  try {
    const res = await fetch(`/api/custody/ports/${role}/secret`, {
      method: 'PUT',
      headers: buildHeaders(),
      body: JSON.stringify({ secret }),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Unable to save encrypted secret.' };
  }
}

export async function clearCustodyPortSecret(
  role: 'gas' | 'seed',
): Promise<{ ok: boolean; port?: CustodyPortSnapshot; error?: string }> {
  try {
    const res = await fetch(`/api/custody/ports/${role}/secret`, {
      method: 'DELETE',
      headers: buildHeaders(),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Unable to clear secret.' };
  }
}

export async function testCustodyPortReadiness(
  role: CustodyPortRole,
): Promise<CustodyReadinessResponse | null> {
  try {
    const res = await fetch(`/api/custody/ports/${role}/test`, {
      method: 'POST',
      headers: buildHeaders(),
    });
    return (await res.json()) as CustodyReadinessResponse;
  } catch {
    return null;
  }
}

export async function fetchCustodyExportSchema(): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch('/api/custody/export-schema', { headers: buildHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}
