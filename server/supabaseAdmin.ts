/**
 * Zero-dependency server-side Supabase PostgREST adapter.
 * Uses native Node fetch against SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 * Strictly server-only — NEVER import this file into frontend code under src/.
 * Falls back cleanly when env vars are unset so local/preview runs require no DB.
 */

export interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

export interface SupabaseGameRoundRow {
  id: string;
  user_id?: string | null;
  game_id: string;
  timestamp: string;
  currency: string;
  wager_amount: number;
  payout_amount: number;
  multiplier: number;
  won: boolean;
  hmac_hex: string;
  nonce: number;
  metadata?: Record<string, unknown>;
}

export interface SupabaseSiteSettingsRow {
  id: string;
  flags: Record<string, boolean>;
  announcement: { enabled: boolean; text: string; tone: 'info' | 'warning' | 'promo' };
  swap_fee_pct: number;
  vault_apr_pct: number;
  xp_multiplier: number;
  max_bet_usd: number;
  disabled_game_ids: string[];
  updated_at?: string;
  updated_by?: string | null;
}

export interface SupabaseAuditRow {
  id: string;
  timestamp: string;
  actor_email: string;
  action: string;
  target: string;
  detail: string;
}

export interface SupabaseSessionRow {
  token_hash: string;
  email: string;
  username: string;
  role: 'admin' | 'user';
  created_at: string;
  expires_at: string;
}

export interface SupabaseProfileRow {
  id: string;
  email: string;
  username: string;
  role: 'user' | 'moderator' | 'admin';
  status: 'active' | 'suspended' | 'banned';
  bio?: string;
  avatar_accent?: string;
  hide_stats?: boolean;
  vip_level: number;
  vip_xp: number;
  two_factor_enabled: boolean;
  total_wagered_usd: number;
  total_rounds: number;
  total_wins: number;
  ban_reason?: string | null;
  joined_at?: string;
  last_active_at?: string;
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceRoleKey) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return { url, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

async function supabaseFetch<T>(
  pathWithQuery: string,
  init: RequestInit = {},
  timeoutMs = 5000,
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { ok: false, status: 503, data: null, error: 'Supabase not configured.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${pathWithQuery}`, {
      ...init,
      signal: controller.signal,
      headers: {
        apikey: cfg.serviceRoleKey,
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, status: res.status, data: null, error: errText || `HTTP ${res.status}` };
    }
    if (res.status === 204) {
      return { ok: true, status: 204, data: null };
    }
    const text = await res.text();
    const data = text ? (JSON.parse(text) as T) : null;
    return { ok: true, status: res.status, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supabase request failed.';
    return { ok: false, status: 502, data: null, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkSupabaseHealth(): Promise<{
  configured: boolean;
  reachable: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, reachable: false };
  }
  const res = await supabaseFetch<unknown[]>('site_settings?select=id&limit=1', { method: 'GET' }, 3500);
  return {
    configured: true,
    reachable: res.ok,
    ...(res.ok ? {} : { error: res.error }),
  };
}

export async function persistAuditLog(row: SupabaseAuditRow): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const res = await supabaseFetch('admin_audit_log', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(row),
  });
  return res.ok;
}

export async function listAuditLogs(limit = 80): Promise<SupabaseAuditRow[] | null> {
  if (!isSupabaseConfigured()) return null;
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const res = await supabaseFetch<SupabaseAuditRow[]>(
    `admin_audit_log?select=*&order=timestamp.desc&limit=${safeLimit}`,
  );
  return res.ok && Array.isArray(res.data) ? res.data : null;
}

export async function saveDbSession(row: SupabaseSessionRow): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const res = await supabaseFetch('admin_sessions', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row),
  });
  return res.ok;
}

export async function findDbSession(tokenHash: string): Promise<SupabaseSessionRow | null> {
  if (!isSupabaseConfigured()) return null;
  const encoded = encodeURIComponent(tokenHash);
  const res = await supabaseFetch<SupabaseSessionRow[]>(
    `admin_sessions?token_hash=eq.${encoded}&limit=1`,
  );
  if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) return null;
  return res.data[0];
}

export async function removeDbSession(tokenHash: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const encoded = encodeURIComponent(tokenHash);
  const res = await supabaseFetch(`admin_sessions?token_hash=eq.${encoded}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
  return res.ok;
}

export async function saveGameRound(row: SupabaseGameRoundRow): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase not configured.' };
  const res = await supabaseFetch('game_rounds', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row),
  });
  return { ok: res.ok, error: res.error };
}

export async function listGameRounds(
  gameId?: string,
  limit = 50,
): Promise<{ ok: boolean; rows: SupabaseGameRoundRow[]; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: 'Supabase not configured.' };
  const safeLimit = Math.max(1, Math.min(250, Math.floor(limit)));
  const filter = gameId ? `game_id=eq.${encodeURIComponent(gameId)}&` : '';
  const res = await supabaseFetch<SupabaseGameRoundRow[]>(
    `game_rounds?select=*&${filter}order=timestamp.desc&limit=${safeLimit}`,
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error,
  };
}

export async function clearGameRounds(): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase not configured.' };
  const res = await supabaseFetch('game_rounds?id=neq.__none__', {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
  return { ok: res.ok, error: res.error };
}

export async function fetchSiteSettings(): Promise<{ ok: boolean; settings: SupabaseSiteSettingsRow | null }> {
  if (!isSupabaseConfigured()) return { ok: false, settings: null };
  const res = await supabaseFetch<SupabaseSiteSettingsRow[]>('site_settings?id=eq.global&limit=1');
  if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) {
    return { ok: false, settings: null };
  }
  return { ok: true, settings: res.data[0] };
}

export async function upsertSiteSettings(
  row: SupabaseSiteSettingsRow,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase not configured.' };
  const res = await supabaseFetch('site_settings', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ ...row, id: 'global', updated_at: new Date().toISOString() }),
  });
  return { ok: res.ok, error: res.error };
}

export async function listProfiles(limit = 200): Promise<{ ok: boolean; rows: SupabaseProfileRow[]; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: 'Supabase not configured.' };
  const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
  const res = await supabaseFetch<SupabaseProfileRow[]>(
    `profiles?select=*&order=last_active_at.desc&limit=${safeLimit}`,
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error,
  };
}

export async function upsertProfile(row: SupabaseProfileRow): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase not configured.' };
  const res = await supabaseFetch('profiles', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
  return { ok: res.ok, error: res.error };
}

export interface SupabaseWalletBalanceRow {
  user_id: string;
  currency: string;
  main_balance: number;
  vault_balance: number;
  updated_at?: string;
}

export interface SupabaseWithdrawalRow {
  id: string;
  user_id: string;
  currency: string;
  network: string;
  destination_address: string;
  amount: number;
  fee_amount: number;
  status: 'pending_review' | 'approved' | 'broadcast' | 'completed' | 'rejected';
  tx_hash?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Invokes a `service_role`-only PostgreSQL RPC function in Supabase.
 * Never call with user-controlled function names — always pass a static literal.
 */
export async function callSupabaseRpc<T>(
  fnName: string,
  args: Record<string, unknown>,
  timeoutMs = 6000,
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  if (!/^[a-z0-9_]+$/.test(fnName)) {
    return { ok: false, status: 400, data: null, error: 'Invalid RPC function name.' };
  }
  return supabaseFetch<T>(`rpc/${fnName}`, {
    method: 'POST',
    body: JSON.stringify(args),
  }, timeoutMs);
}

export async function listWalletBalances(
  userId: string,
): Promise<{ ok: boolean; rows: SupabaseWalletBalanceRow[]; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: 'Supabase not configured.' };
  const encoded = encodeURIComponent(userId);
  const res = await supabaseFetch<SupabaseWalletBalanceRow[]>(
    `wallet_balances?user_id=eq.${encoded}&select=user_id,currency,main_balance,vault_balance,updated_at`,
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error,
  };
}

export async function listWithdrawalRequests(options: {
  userId?: string;
  limit?: number;
} = {}): Promise<{ ok: boolean; rows: SupabaseWithdrawalRow[]; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: 'Supabase not configured.' };
  const safeLimit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 50)));
  const filter = options.userId ? `user_id=eq.${encodeURIComponent(options.userId)}&` : '';
  const res = await supabaseFetch<SupabaseWithdrawalRow[]>(
    `withdrawal_requests?${filter}select=*&order=created_at.desc&limit=${safeLimit}`,
  );
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error,
  };
}

export interface SupabaseCustodyPortRow {
  role: 'mother' | 'gas' | 'seed';
  enabled: boolean;
  label: string;
  network: string;
  address: string;
  xpub: string;
  derivation_path: string;
  start_index: number;
  auto_sweep_enabled: boolean;
  min_sweep_usd: number;
  min_gas_balance: number;
  gas_topup_amount: number;
  secret_env_var: string;
  encrypted_secret?: string | null;
  secret_iv?: string | null;
  secret_tag?: string | null;
  secret_fingerprint?: string | null;
  updated_by?: string | null;
  updated_at?: string;
}

export async function listCustodyPorts(): Promise<{
  ok: boolean;
  rows: SupabaseCustodyPortRow[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], error: 'Supabase not configured.' };
  const res = await supabaseFetch<SupabaseCustodyPortRow[]>('custody_wallet_ports?select=*');
  return {
    ok: res.ok,
    rows: res.ok && Array.isArray(res.data) ? res.data : [],
    error: res.error,
  };
}

export async function upsertCustodyPort(
  row: SupabaseCustodyPortRow,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase not configured.' };
  const res = await supabaseFetch('custody_wallet_ports', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
  return { ok: res.ok, error: res.error };
}


