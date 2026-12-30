import { useEffect, useState } from 'react';
import { X, Eye, EyeOff, ChevronRight } from 'lucide-react';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSignIn: (email: string, username?: string) => void;
}

export function LoginModal({ open, onClose, onSignIn }: LoginModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 4) {
      setError('Password must be at least 4 characters (demo local session).');
      return;
    }
    onSignIn(email, mode === 'signup' ? username : undefined);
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
        className="flex h-[100dvh] w-full flex-col bg-[#1e2024] sm:h-auto sm:max-w-[430px] sm:rounded-2xl overflow-hidden shadow-2xl border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Bright Green Hero Banner Header — Screenshot 9 */}
        <div
          className="relative px-6 pt-5 pb-7 overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #5cc60e 0%, #48ae0b 60%, #378f07 100%)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-white">
              <span className="font-display text-lg font-extrabold italic tracking-tight">
                NV
              </span>
              <span className="font-display text-xs font-bold tracking-wider uppercase">
                NanoVault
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

          <div className="mt-6 flex items-end justify-between gap-2 relative z-10">
            <h2
              id="login-modal-title"
              className="font-display text-2xl font-extrabold uppercase leading-[1.08] tracking-tight text-white max-w-[230px]"
            >
              Build the best demo wallet together
            </h2>

            {/* Clean inline vector coins/dice graphic */}
            <svg viewBox="0 0 110 90" className="h-24 w-28 shrink-0" aria-hidden="true">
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
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 p-6 space-y-4">
          {mode === 'signup' && (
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
              className="w-full rounded-xl bg-surface-sunken px-4 py-3.5 text-sm text-white placeholder:text-ink-muted border border-white/5 focus:border-[#7d36ee] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="auth-password" className="text-xs font-medium text-ink-secondary">
                Login Password
              </label>
              <span className="text-xs text-ink-muted">Demo local session</span>
            </div>
            <div className="relative">
              <input
                id="auth-password"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Login Password"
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

          {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}

          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              className="btn-ng-purple flex-1 rounded-full py-3.5 text-sm font-bold"
            >
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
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
          </div>

          <div className="pt-4 border-t border-white/5 text-center">
            <p className="text-xs text-ink-muted mb-3">Quick local demo login</p>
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
                  onClick={() => {
                    onSignIn(preset.email, preset.name);
                    onClose();
                  }}
                  aria-label={`Quick sign in as ${preset.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white hover:scale-105 transition-transform"
                  style={{ backgroundColor: preset.bg }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
