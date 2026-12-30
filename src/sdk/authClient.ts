/**
 * Client-side auth helper keeping Bearer session tokens strictly in JS memory
 * (never written to localStorage or sessionStorage).
 */

export interface AuthStatusResponse {
  ok: boolean;
  adminEmail: string;
  adminConfiguredByEnv: boolean;
  adminNeedsSetup: boolean;
}

export interface AuthenticatedUser {
  email: string;
  username: string;
  role: 'admin' | 'user';
}

export interface ServerAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  action: string;
  target: string;
  detail: string;
}

export interface AdminServerOverview {
  ok: boolean;
  adminEmail: string;
  authSource: 'env_secret' | 'first_run_hash';
  activeSessions: number;
  uptimeSeconds: number;
  serverAuditLog: ServerAuditEntry[];
}

let inMemoryBearerToken: string | null = null;

export function getInMemoryToken(): string | null {
  return inMemoryBearerToken;
}

export function clearInMemoryToken() {
  inMemoryBearerToken = null;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (inMemoryBearerToken) {
    headers.Authorization = `Bearer ${inMemoryBearerToken}`;
  }
  return headers;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse | null> {
  try {
    const res = await fetch('/api/auth/status');
    if (!res.ok) return null;
    return (await res.json()) as AuthStatusResponse;
  } catch {
    return null;
  }
}

export async function submitAdminSetup(
  email: string,
  password: string,
): Promise<{ ok: boolean; user?: AuthenticatedUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/admin-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Admin setup failed.' };
    }
    inMemoryBearerToken = data.token || null;
    return { ok: true, user: data.user as AuthenticatedUser };
  } catch {
    return { ok: false, error: 'Unable to reach auth server.' };
  }
}

export async function submitLogin(
  email: string,
  password: string,
  username?: string,
): Promise<{ ok: boolean; user?: AuthenticatedUser; needsSetup?: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, username }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        needsSetup: Boolean(data.needsSetup),
        error: data.error || 'Sign in failed.',
      };
    }
    inMemoryBearerToken = data.token || null;
    return { ok: true, user: data.user as AuthenticatedUser };
  } catch {
    return { ok: false, error: 'Unable to reach auth server.' };
  }
}

export async function submitLogout(): Promise<void> {
  const token = inMemoryBearerToken;
  inMemoryBearerToken = null;
  if (!token) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Ignore network failures on logout
  }
}

export async function fetchAdminOverview(): Promise<AdminServerOverview | null> {
  if (!inMemoryBearerToken) return null;
  try {
    const res = await fetch('/api/admin/overview', { headers: authHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as AdminServerOverview;
  } catch {
    return null;
  }
}

export async function recordAdminAudit(
  action: string,
  target: string,
  detail: string,
): Promise<ServerAuditEntry[] | null> {
  if (!inMemoryBearerToken) return null;
  try {
    const res = await fetch('/api/admin/audit', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action, target, detail }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.serverAuditLog) ? (data.serverAuditLog as ServerAuditEntry[]) : null;
  } catch {
    return null;
  }
}
