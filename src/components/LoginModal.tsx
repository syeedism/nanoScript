import { useEffect, useState } from 'react';
import { X, Eye, EyeOff, ChevronRight, Shield, Lock } from 'lucide-react';
import {
  fetchAuthStatus,
  submitAdminSetup,
  submitLogin,
  type AuthStatusResponse,
} from '../sdk/authClient';

interface LoginModalProps {
  open: boolean;
  allowRegistrations?: boolean;
  onClose: () => void;
  onSignIn: (email: string, username?: string, role?: 'user' | 'admin') => void;
}

export function LoginModal({
  open,
  allowRegistrations = true,
  onClose,
  onSignIn,
}: LoginModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setBusy(false);
    setConfirmPassword('');
    let active = true;
    void fetchAuthStatus().then((status) => {
      if (active && status) setAuthStatus(status);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const adminEmail = (authStatus?.adminEmail || 'syeedly@gmail.com').toLowerCase();
  const isAdminEmail = email.trim().toLowerCase() === adminEmail;
  const isFirstRunSetup = Boolean(isAdminEmail && authStatus?.adminNeedsSetup);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    if (mode === 'signup' && !isAdminEmail && !allowRegistrations) {
      setError('New account registrations are currently paused by the administrator.');
      return;
    }

    if (isFirstRunSetup) {
      if (password.length < 6) {
        setError('Choose an admin password of at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Admin passwords do not match.');
        return;
      }
      setBusy(true);
      const res = await submitAdminSetup(cleanEmail, password);
      setBusy(false);
      if (!res.ok || !res.user) {
        setError(res.error || 'Could not claim admin password.');
        return;
      }
      onSignIn(res.user.email, res.user.username, res.user.role);
      setPassword('');
      setConfirmPassword('');
      onClose();
      return;
    }

    if (password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    setBusy(true);
    const res = await submitLogin(
      cleanEmail,
      password,
      mode === 'signup' ? username.trim() || undefined : undefined,
    );
    setBusy(false);

    if (!res.ok || !res.user) {
      if (res.needsSetup) {
        setAuthStatus((prev) =>
          prev
            ? { ...prev, adminNeedsSetup: true }
            : {
                ok: true,
                adminEmail,
                adminConfiguredByEnv: false,
                adminNeedsSetup: true,
              },
        );
        setError('First-run setup required: choose and confirm your admin password below.');
        return;
      }
      setError(res.error || 'Sign in failed.');
      return;
    }

    onSignIn(res.user.email, res.user.username, res.user.role);
    setPassword('');
    onClose();
  };

  const handleQuickDemo = async (presetEmail: string, presetName: string) => {
    setError('');
    setBusy(true);
    const res = await submitLogin(presetEmail, 'demo-local', presetName);
    setBusy(false);
    if (res.ok && res.user) {
      onSignIn(res.user.email, res.user.username, 'user');
    } else {
      onSignIn(presetEmail, presetName, 'user');
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[100dvh] w-full flex-col bg-[#1e2024] sm:h-auto sm:max-w-[440px] sm:rounded-2xl overflow-hidden shadow-2xl border border-white/10 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Bright Green Hero Banner Header */}
        <div
          className="relative px-6 pt-5 pb-6 overflow-hidden shrink-0"
          style={{
            background: isAdminEmail
              ? 'linear-gradient(135deg, #5b21b6 0%, #4c1d95 55%, #1e1b4b 100%)'
              : 'linear-gradient(135deg, #5cc60e 0%, #48ae0b 60%, #378f07 100%)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-white">
              <span className="font-display text-lg font-extrabold italic tracking-tight">
                NV
              </span>
              <span className="font-display text-xs font-bold tracking-wider uppercase">
                {isAdminEmail ? 'Admin Access' : 'NanoVault'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in dialog"
              className="rounded-full p-1 text-white/90 hover:bg-white/15 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 flex items-end justify-between gap-2 relative z-10">
            <h2
              id="login-modal-title"
              className="font-display text-2xl font-extrabold uppercase leading-[1.08] tracking-tight text-white max-w-[250px]"
            >
              {isFirstRunSetup
                ? 'Claim Admin Password'
                : isAdminEmail
                  ? 'Administrator Sign In'
                  : 'Build the best demo wallet together'}
            </h2>

            {isAdminEmail ? (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 border border-white/20">
                <Shield className="h-9 w-9 text-amber-300" />
              </div>
            ) : (
              <svg viewBox="0 0 110 90" className="h-20 w-24 shrink-0" aria-hidden="true">
                <circle cx="58" cy="40" r="30" fill="#a16207" stroke="#fde047" strokeWidth="4" />
                <circle cx="58" cy="40" r="20" fill="#78350f" />
                <circle cx="58" cy="40" r="6" fill="#fde047" />
                <ellipse cx="42" cy="76" rx="34" ry="8" fill="#facc15" />
                <rect x="70" y="54" width="22" height="22" rx="4" transform="rotate(14 81 65)" fill="#ffffff" />
                <circle cx="77" cy="61" r="2" fill="#18181b" />
                <circle cx="85" cy="68" r="2" fill="#18181b" />
                <rect x="20" y="52" width="20" height="28" rx="3" transform="rotate(-16 30 66)" fill="#ffffff" />
                <text x="30" y="68" textAnchor="middle" fill="#dc2626" fontSize="11" fontWeight="800" transform="rotate(-16 30 66)">Q</text>
              </svg>
            )}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 p-6 space-y-4">
          {isFirstRunSetup && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
              <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
              <p className="leading-relaxed">
                No <span className="font-mono">ADMIN_PASSWORD</span> environment secret is configured yet. Set a password now to claim the admin session for <span className="font-semibold text-white">{adminEmail}</span>.
              </p>
            </div>
          )}

          {mode === 'signup' && !isAdminEmail && !allowRegistrations && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              New account registrations are currently paused by the administrator.
            </div>
          )}

          {mode === 'signup' && !isFirstRunSetup && (
            <div>
              <label htmlFor="auth-username" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Display Name
              </label>
              <input
                id="auth-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Choose a username"
                className="w-full rounded-xl bg-surface-sunken px-4 py-3.5 text-sm text-white placeholder:text-ink-muted border border-white/5 focus:border-[#7d36ee] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-ink-secondary mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              autoComplete="email"
              className="w-full rounded-xl bg-surface-sunken px-4 py-3.5 text-sm text-white placeholder:text-ink-muted border border-white/5 focus:border-[#7d36ee] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="auth-password" className="text-xs font-medium text-ink-secondary">
                {isFirstRunSetup ? 'Set Admin Password' : 'Login Password'}
              </label>
              <span className="text-[11px] text-ink-muted">
                {isAdminEmail
                  ? authStatus?.adminConfiguredByEnv
                    ? 'Verified by server secret'
                    : isFirstRunSetup
                      ? 'Scrypt-hashed in server memory'
                      : 'Verified against server hash'
                  : 'Server session'}
              </span>
            </div>
            <div className="relative">
              <input
                id="auth-password"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isFirstRunSetup ? 'Min 6 characters' : 'Login Password'}
                autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
                className="w-full rounded-xl bg-surface-sunken px-4 py-3.5 pr-11 text-sm text-white placeholder:text-ink-muted border border-white/5 focus:border-[#7d36ee] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-white"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {isFirstRunSetup && (
            <div>
              <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Confirm Admin Password
              </label>
              <input
                id="auth-confirm-password"
                type={showPw ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter admin password"
                autoComplete="new-password"
                className="w-full rounded-xl bg-surface-sunken px-4 py-3.5 text-sm text-white placeholder:text-ink-muted border border-white/5 focus:border-[#7d36ee] focus:outline-none"
              />
            </div>
          )}

          {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}

          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="btn-ng-purple flex-1 rounded-full py-3.5 text-sm font-bold disabled:opacity-60"
            >
              {busy
                ? 'Please wait...'
                : isFirstRunSetup
                  ? 'Claim & Open Console'
                  : mode === 'signin'
                    ? isAdminEmail
                      ? 'Sign in as Admin'
                      : 'Sign in'
                    : 'Create account'}
            </button>
            {!isFirstRunSetup && (
              <button
                type="button"
                onClick={() => {
                  setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                  setError('');
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#2b2e36] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#363a44] transition-colors whitespace-nowrap shrink-0"
              >
                <span>{mode === 'signin' ? 'Sign up' : 'Sign in'}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-white/5 space-y-3">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setEmail(adminEmail);
                setPassword('');
                setConfirmPassword('');
                setError('');
              }}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 py-2.5 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-500/20 transition-colors"
            >
              <Shield className="h-3.5 w-3.5 text-amber-300" />
              <span>Admin Login ({adminEmail})</span>
            </button>

            <div className="text-center">
              <p className="text-xs text-ink-muted mb-2.5">Quick demo player login</p>
              <div className="inline-flex items-center gap-3 rounded-full bg-[#24272e] px-3 py-2">
                {[
                  { label: 'G', bg: '#ea4335', email: 'demo.player@nanovault.local', name: 'DemoPlayer' },
                  { label: 'F', bg: '#1877f2', email: 'builder@nanovault.local', name: 'PortBuilder' },
                  { label: 'T', bg: '#229ed9', email: 'tester@nanovault.local', name: 'FairTester' },
                  { label: 'W', bg: '#2563eb', email: 'wallet@nanovault.local', name: 'VaultUser' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleQuickDemo(preset.email, preset.name)}
                    aria-label={`Quick sign in as ${preset.name}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white hover:scale-105 transition-transform disabled:opacity-60"
                    style={{ backgroundColor: preset.bg }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
