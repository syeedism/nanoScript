/**
 * Frontend DatabaseProvider plugin backed by the Express -> Supabase proxy API (/api/db/*).
 * Never exposes SUPABASE_SERVICE_ROLE_KEY to the browser.
 * Automatically attaches only when `/api/config/public` reports `supabaseEnabled: true`.
 */

import { getInMemoryToken } from './authClient';
import { pluginHost, type DatabaseProvider, type GameRoundRecord } from './pluginAdapters';

export interface PublicRuntimeConfig {
  ok: boolean;
  supabaseEnabled: boolean;
  safeWalletEnabled?: boolean;
  walletWebhookConfigured?: boolean;
  adminEmail: string;
  environment: string;
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getInMemoryToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function createSupabaseDatabaseProvider(basePath = '/api/db'): DatabaseProvider {
  return {
    id: 'supabase-rest-proxy',
    label: 'Supabase PostgreSQL (Server Proxy)',
    async saveRound(record: GameRoundRecord) {
      const res = await fetch(`${basePath}/rounds`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify(record),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || `Failed to save round (${res.status})`);
      }
    },
    async listRounds(gameId?: string, limit = 50): Promise<GameRoundRecord[]> {
      const qs = new URLSearchParams();
      if (gameId) qs.set('gameId', gameId);
      qs.set('limit', String(limit));
      const res = await fetch(`${basePath}/rounds?${qs.toString()}`, {
        method: 'GET',
        headers: buildHeaders(),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.rounds) ? (data.rounds as GameRoundRecord[]) : [];
    },
    async clearRounds() {
      await fetch(`${basePath}/rounds`, {
        method: 'DELETE',
        headers: buildHeaders(),
      });
    },
  };
}

export async function fetchPublicRuntimeConfig(): Promise<PublicRuntimeConfig | null> {
  try {
    const res = await fetch('/api/config/public');
    if (!res.ok) return null;
    return (await res.json()) as PublicRuntimeConfig;
  } catch {
    return null;
  }
}

/**
 * Checks if the server has Supabase configured; if so, hot-injects the
 * Supabase DatabaseProvider into the plugin registry without touching any game.
 */
export async function autoAttachSupabasePlugin(): Promise<boolean> {
  const cfg = await fetchPublicRuntimeConfig();
  if (!cfg?.supabaseEnabled) return false;
  pluginHost.injectDatabase(createSupabaseDatabaseProvider());
  return true;
}
