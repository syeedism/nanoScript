import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Fuel,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  clearCustodyPortSecret,
  fetchCustodyExportSchema,
  fetchCustodyPorts,
  saveCustodyPortSecret,
  testCustodyPortReadiness,
  updateCustodyPort,
  type CustodyPortRole,
  type CustodyPortSnapshot,
  type CustodyReadinessCheck,
} from '../sdk/custodyPorts';

const ROLE_META: Record<
  CustodyPortRole,
  { title: string; subtitle: string; icon: typeof Landmark; accent: string }
> = {
  mother: {
    title: 'Mother Wallet',
    subtitle: 'Watch-only treasury destination for swept deposits (never stores a hot key).',
    icon: Landmark,
    accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
  },
  gas: {
    title: 'Gas Wallet',
    subtitle: 'Funds network gas fees when sweeping user deposit addresses to the Mother Wallet.',
    icon: Fuel,
    accent: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
  },
  seed: {
    title: 'Seed Wallet',
    subtitle: 'HD wallet derivation port (public xPub or encrypted seed) for per-user deposit addresses.',
    icon: KeyRound,
    accent: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
  },
};

export function CustodyPortsPanel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [networks, setNetworks] = useState<string[]>([
    'ERC20',
    'BEP20',
    'ARBITRUM',
    'POLYGON',
    'TRC20',
    'SOL',
    'BTC',
    'LTC',
    'TON',
    'NANO',
  ]);
  const [allowedEnvVars, setAllowedEnvVars] = useState<Record<CustodyPortRole, string[]>>({
    mother: [],
    gas: ['GAS_WALLET_PRIVATE_KEY', 'CUSTODY_GAS_KEY'],
    seed: ['SEED_WALLET_MNEMONIC', 'SEED_WALLET_XPRV', 'CUSTODY_SEED_PHRASE'],
  });
  const [encryptionMode, setEncryptionMode] = useState<'env_key' | 'ephemeral_memory'>('ephemeral_memory');
  const [persisted, setPersisted] = useState(false);
  const [ports, setPorts] = useState<Record<CustodyPortRole, CustodyPortSnapshot> | null>(null);
  const [drafts, setDrafts] = useState<Record<CustodyPortRole, Partial<CustodyPortSnapshot>>>({
    mother: {},
    gas: {},
    seed: {},
  });
  const [secretInputs, setSecretInputs] = useState<{ gas: string; seed: string }>({ gas: '', seed: '' });
  const [busyRole, setBusyRole] = useState<CustodyPortRole | null>(null);
  const [readiness, setReadiness] = useState<
    Partial<Record<CustodyPortRole, { ready: boolean; checks: CustodyReadinessCheck[] }>>
  >({});

  const loadPorts = async () => {
    setLoading(true);
    setError('');
    const data = await fetchCustodyPorts();
    if (!data?.ok) {
      setError('Unable to load custody ports. Ensure your administrator session is active.');
      setLoading(false);
      return;
    }
    setNetworks(data.supportedNetworks);
    setAllowedEnvVars(data.allowedEnvVars);
    setEncryptionMode(data.encryptionMode);
    setPersisted(data.persistedToSupabase);
    setPorts(data.ports);
    setDrafts({
      mother: { ...data.ports.mother },
      gas: { ...data.ports.gas },
      seed: { ...data.ports.seed },
    });
    setLoading(false);
  };

  useEffect(() => {
    void loadPorts();
  }, []);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice((cur) => (cur === msg ? '' : cur)), 3500);
  };

  const handleSavePort = async (role: CustodyPortRole) => {
    setBusyRole(role);
    setError('');
    const draft = drafts[role];
    const res = await updateCustodyPort(role, {
      enabled: draft.enabled,
      label: draft.label,
      network: draft.network,
      address: draft.address,
      xpub: draft.xpub,
      derivationPath: draft.derivationPath,
      startIndex: draft.startIndex,
      autoSweepEnabled: draft.autoSweepEnabled,
      minSweepUsd: draft.minSweepUsd,
      minGasBalance: draft.minGasBalance,
      gasTopupAmount: draft.gasTopupAmount,
      secretEnvVar: draft.secretEnvVar,
    });
    setBusyRole(null);
    if (!res.ok || !res.port) {
      setError(res.error || `Failed to save ${role} wallet port.`);
      return;
    }
    setPorts((prev) => (prev ? { ...prev, [role]: res.port! } : prev));
    setDrafts((prev) => ({ ...prev, [role]: { ...res.port! } }));
    if (typeof res.persistedToSupabase === 'boolean') setPersisted(res.persistedToSupabase);
    flashNotice(`${ROLE_META[role].title} configuration saved.`);
  };

  const handleSaveSecret = async (role: 'gas' | 'seed') => {
    const val = secretInputs[role].trim();
    if (!val) {
      setError(`Paste a valid ${role === 'gas' ? 'private key' : 'seed phrase / xprv'} first.`);
      return;
    }
    setBusyRole(role);
    setError('');
    const res = await saveCustodyPortSecret(role, val);
    // Clear input immediately regardless of outcome so plaintext never lingers in React state
    setSecretInputs((prev) => ({ ...prev, [role]: '' }));
    setBusyRole(null);
    if (!res.ok || !res.port) {
      setError(res.error || `Failed to encrypt ${role} secret.`);
      return;
    }
    setPorts((prev) => (prev ? { ...prev, [role]: res.port! } : prev));
    flashNotice(`${ROLE_META[role].title} secret encrypted and vaulted (${res.port.secretFingerprint}).`);
  };

  const handleClearSecret = async (role: 'gas' | 'seed') => {
    setBusyRole(role);
    const res = await clearCustodyPortSecret(role);
    setBusyRole(null);
    if (!res.ok || !res.port) {
      setError(res.error || 'Failed to clear secret.');
      return;
    }
    setPorts((prev) => (prev ? { ...prev, [role]: res.port! } : prev));
    flashNotice(`${ROLE_META[role].title} encrypted secret cleared.`);
  };

  const handleTestPort = async (role: CustodyPortRole) => {
    setBusyRole(role);
    const res = await testCustodyPortReadiness(role);
    setBusyRole(null);
    if (!res?.ok) {
      setError(res?.error || 'Readiness check failed.');
      return;
    }
    setReadiness((prev) => ({ ...prev, [role]: { ready: res.ready, checks: res.checks } }));
  };

  const handleExportSchema = async () => {
    const schema = await fetchCustodyExportSchema();
    if (!schema) {
      setError('Unable to export custody schema.');
      return;
    }
    const blob = new Blob([JSON.stringify(schema, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nanovault-custody-ports-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-white/5 bg-[#1b1f27] py-16 text-sm text-ink-secondary">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2fe382]" />
        Loading custody wallet ports...
      </div>
    );
  }

  if (!ports) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error || 'Custody ports unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Status & Safety Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#13161c] border border-white/10 px-2.5 py-1.5 font-semibold text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2fe382]" />
            AES-256-GCM Vault:{' '}
            <span className={encryptionMode === 'env_key' ? 'text-[#2fe382]' : 'text-amber-300'}>
              {encryptionMode === 'env_key' ? 'Persistent Env Key' : 'Ephemeral Preview Key'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#13161c] border border-white/10 px-2.5 py-1.5 font-semibold text-white">
            DB Storage:{' '}
            <span className={persisted ? 'text-[#2fe382]' : 'text-amber-300'}>
              {persisted ? 'Supabase Connected' : 'Server Memory (Preview)'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPorts()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#232833] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2d3442]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportSchema()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#232833] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2d3442]"
          >
            <Download className="h-3.5 w-3.5 text-[#2fe382]" />
            <span>Export Port Config</span>
          </button>
        </div>
      </div>

      {encryptionMode === 'ephemeral_memory' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
          <p>
            Set <span className="font-mono font-semibold">CUSTODY_ENCRYPTION_KEY</span> in server environment variables before storing production secrets so encrypted values persist safely across restarts. For best security, prefer setting <span className="font-mono font-semibold">GAS_WALLET_PRIVATE_KEY</span> and <span className="font-mono font-semibold">SEED_WALLET_MNEMONIC</span> directly in your host secrets.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {notice}
        </div>
      )}

      {/* 3 Custody Wallet Port Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {(['mother', 'gas', 'seed'] as CustodyPortRole[]).map((role) => {
          const meta = ROLE_META[role];
          const Icon = meta.icon;
          const snap = ports[role];
          const draft = drafts[role];
          const isBusy = busyRole === role;
          const check = readiness[role];

          return (
            <section
              key={role}
              className="flex flex-col rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-4"
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-white">{meta.title}</h2>
                    <p className="text-[11px] text-ink-secondary leading-relaxed">{meta.subtitle}</p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 pt-0.5">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.enabled)}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [role]: { ...prev[role], enabled: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-[#2fe382]"
                    aria-label={`Enable ${meta.title}`}
                  />
                  <span className="text-[11px] font-semibold text-white">On</span>
                </label>
              </div>

              {/* Public Config Fields */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-ink-secondary">Network</span>
                    <select
                      value={draft.network || snap.network}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [role]: { ...prev[role], network: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 text-xs font-semibold text-white"
                    >
                      {networks.map((net) => (
                        <option key={net} value={net}>
                          {net}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-ink-secondary">Port Label</span>
                    <input
                      type="text"
                      value={draft.label ?? ''}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [role]: { ...prev[role], label: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 text-xs text-white"
                    />
                  </label>
                </div>

                {/* Mother & Gas Address */}
                {(role === 'mother' || role === 'gas') && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-ink-secondary">
                      {role === 'mother' ? 'Treasury Destination Address' : 'Gas Funder Address'}
                    </span>
                    <input
                      type="text"
                      value={draft.address ?? ''}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [role]: { ...prev[role], address: e.target.value },
                        }))
                      }
                      placeholder={
                        draft.network === 'TRC20'
                          ? 'T...'
                          : draft.network === 'BTC'
                            ? 'bc1...'
                            : '0x...'
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#13161c] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600"
                    />
                  </label>
                )}

                {/* Mother-only Sweep Settings */}
                {role === 'mother' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[11px] font-medium text-ink-secondary">Min Sweep (USD)</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={draft.minSweepUsd ?? 25}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            mother: { ...prev.mother, minSweepUsd: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="flex items-end pb-2 gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.autoSweepEnabled)}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            mother: { ...prev.mother, autoSweepEnabled: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 accent-[#2fe382]"
                      />
                      <span className="text-xs font-medium text-white">Auto-Sweep</span>
                    </label>
                  </div>
                )}

                {/* Gas-only Thresholds */}
                {role === 'gas' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[11px] font-medium text-ink-secondary">Min Gas Reserve</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={draft.minGasBalance ?? 0.05}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            gas: { ...prev.gas, minGasBalance: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-medium text-ink-secondary">Top-Up Per Sweep</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={draft.gasTopupAmount ?? 0.01}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            gas: { ...prev.gas, gasTopupAmount: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </label>
                  </div>
                )}

                {/* Seed-only HD Derivation Fields */}
                {role === 'seed' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-ink-secondary">
                        Public Extended Key (xPub / yPub / zPub)
                      </span>
                      <input
                        type="text"
                        value={draft.xpub ?? ''}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            seed: { ...prev.seed, xpub: e.target.value },
                          }))
                        }
                        placeholder="xpub6..."
                        className="w-full rounded-xl border border-white/10 bg-[#13161c] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600"
                      />
                    </label>
                    <div className="grid grid-cols-3 gap-2.5">
                      <label className="col-span-2 space-y-1">
                        <span className="text-[11px] font-medium text-ink-secondary">Derivation Path</span>
                        <input
                          type="text"
                          value={draft.derivationPath ?? "m/44'/60'/0'/0/{index}"}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              seed: { ...prev.seed, derivationPath: e.target.value },
                            }))
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-ink-secondary">Start Index</span>
                        <input
                          type="number"
                          min={0}
                          value={draft.startIndex ?? 0}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              seed: { ...prev.seed, startIndex: Math.max(0, Number(e.target.value) || 0) },
                            }))
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
                        />
                      </label>
                    </div>
                  </>
                )}

                {/* Save & Test Config Row */}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSavePort(role)}
                    className="flex-1 rounded-xl bg-[#2fe382] py-2 text-xs font-bold text-[#091c12] hover:bg-[#49ec95] disabled:opacity-50"
                  >
                    {isBusy ? 'Saving...' : 'Save Port'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleTestPort(role)}
                    className="rounded-xl border border-white/10 bg-[#232833] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2d3442] disabled:opacity-50"
                  >
                    Verify
                  </button>
                </div>
              </div>

              {/* Secret Binding Block */}
              {role === 'mother' ? (
                <div className="mt-auto rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 flex items-center gap-2 text-[11px] text-emerald-200">
                  <Lock className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span>Watch-only safety lock: Mother Wallet accepts no private key or seed input.</span>
                </div>
              ) : (
                <div className="mt-auto rounded-xl border border-white/10 bg-[#13161c] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-white">Signer Secret (Write-Only)</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        snap.secretConfigured
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-ink-secondary'
                      }`}
                    >
                      {snap.secretSource === 'env'
                        ? 'Env Var Active'
                        : snap.secretSource === 'encrypted_vault'
                          ? snap.secretFingerprint || 'Vaulted'
                          : 'Unset'}
                    </span>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-ink-secondary">Recommended Server Env Var</span>
                    <select
                      value={draft.secretEnvVar || snap.secretEnvVar}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [role]: { ...prev[role], secretEnvVar: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#1b1f27] px-2.5 py-1.5 font-mono text-[11px] text-white"
                    >
                      {allowedEnvVars[role].map((envName) => (
                        <option key={envName} value={envName}>
                          {envName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex gap-1.5">
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      value={secretInputs[role]}
                      onChange={(e) =>
                        setSecretInputs((prev) => ({ ...prev, [role]: e.target.value }))
                      }
                      placeholder={
                        role === 'gas'
                          ? 'Paste private key (encrypted, never shown again)'
                          : 'Paste 12/24-word seed or xprv (encrypted)'
                      }
                      className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#1b1f27] px-2.5 py-1.5 font-mono text-[11px] text-white placeholder:text-slate-600"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !secretInputs[role].trim()}
                      onClick={() => void handleSaveSecret(role)}
                      className="rounded-lg bg-violet-500/25 border border-violet-400/40 px-2.5 py-1.5 text-[11px] font-bold text-violet-200 hover:bg-violet-500/35 disabled:opacity-40 shrink-0"
                    >
                      Encrypt
                    </button>
                    {snap.secretSource === 'encrypted_vault' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleClearSecret(role)}
                        aria-label={`Clear ${role} encrypted secret`}
                        className="rounded-lg border border-rose-400/30 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Readiness Verification Result */}
              {check && (
                <div className="rounded-xl border border-white/10 bg-[#13161c] p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-white">Port Readiness</span>
                    <span className={check.ready ? 'text-[#2fe382]' : 'text-amber-300'}>
                      {check.ready ? 'READY' : 'INCOMPLETE'}
                    </span>
                  </div>
                  {check.checks.map((c) => (
                    <div key={c.label} className="flex items-start gap-2 text-[11px]">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                          c.ok ? 'text-[#2fe382]' : 'text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <span className="font-semibold text-white">{c.label}:</span>{' '}
                        <span className="text-ink-secondary">{c.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
