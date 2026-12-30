import { useState } from 'react';
import {
  ArrowLeft,
  Settings2,
  Trash2,
  Copy,
  Check,
  PlugZap,
  Play,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Plug,
  AlertTriangle,
} from 'lucide-react';
import type {
  CurrencyCode,
  FairnessRoll,
  GamePort,
  PortBridgeEventLog,
  SeedPair,
  WalletBalances,
} from '../types/platform';
import {
  BRIDGE_PROTOCOL,
  buildSandboxAttribute,
  generateIntegrationSnippet,
  type PortInboundMessage,
  type PortOutboundMessage,
} from '../sdk/gamePortBridge';
import { formatCoinAmount } from '../utils/wallet';
import { maskHash } from '../utils/fairness';
import type { GameEngineContext } from '../sdk/pluginAdapters';
import { GAME_BY_PORT_ID } from './games';
import { GameShellEmbedContext } from './games/GameShell';

interface PortWorkspaceViewProps {
  port: GamePort;
  engine: GameEngineContext;
  activeCurrency: CurrencyCode;
  walletBalances: WalletBalances;
  activeSeedPair: SeedPair;
  bridgeLogs: PortBridgeEventLog[];
  isPaused?: boolean;
  pauseReason?: string;
  onBack: () => void;
  onEditPort: (port: GamePort) => void;
  onDeletePort: (portId: string) => void;
  onSendBridgeMessage: (msg: PortInboundMessage) => Promise<PortOutboundMessage>;
  onClearLogs: () => void;
  onOpenFairness: () => void;
}

export function PortWorkspaceView({
  port,
  engine,
  activeCurrency,
  walletBalances,
  activeSeedPair,
  bridgeLogs,
  isPaused = false,
  pauseReason,
  onBack,
  onEditPort,
  onDeletePort,
  onSendBridgeMessage,
  onClearLogs,
  onOpenFairness,
}: PortWorkspaceViewProps) {
  const playable = GAME_BY_PORT_ID.get(port.id);
  const [workspaceMode, setWorkspaceMode] = useState<'play' | 'bridge'>(
    playable && !port.mountUrl ? 'play' : 'bridge',
  );
  const [showPlugins, setShowPlugins] = useState(false);
  const [copied, setCopied] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [testWager, setTestWager] = useState('10');
  const [testTarget, setTestTarget] = useState('2.0');
  const [isTesting, setIsTesting] = useState(false);
  const [testError, setTestError] = useState('');
  const [lastRound, setLastRound] = useState<FairnessRoll | null>(null);

  const snippet = generateIntegrationSnippet(port);
  const portLogs = bridgeLogs.filter((l) => l.portId === port.id).slice(0, 14);
  const activeBalance = walletBalances[activeCurrency] || 0;
  const showPlayable = Boolean(playable && workspaceMode === 'play' && !port.mountUrl);
  const PlayableComponent = playable?.component;

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleHandshakeTest = async () => {
    setTestError('');
    setIsTesting(true);
    try {
      await onSendBridgeMessage({
        protocol: BRIDGE_PROTOCOL,
        type: 'PORT_INIT',
        requestId: `init_${Date.now().toString(36)}`,
        portId: port.id,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleRoundDryRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestError('');
    const wager = Number(testWager);
    const target = Number(testTarget);
    if (!Number.isFinite(wager) || wager <= 0) {
      setTestError('Enter a wager amount greater than 0.');
      return;
    }
    if (!Number.isFinite(target) || target < 1.01) {
      setTestError('Target multiplier must be at least 1.01x.');
      return;
    }

    setIsTesting(true);
    try {
      const res = await onSendBridgeMessage({
        protocol: BRIDGE_PROTOCOL,
        type: 'REQUEST_ROUND',
        requestId: `rnd_${Date.now().toString(36)}`,
        portId: port.id,
        payload: {
          currency: activeCurrency,
          wagerAmount: wager,
          targetMultiplier: target,
          houseEdge: port.defaultHouseEdge,
          label: `${port.name} port test`,
        },
      });
      if (!res.ok) {
        setTestError(res.error || 'Round test failed.');
      } else if (res.data) {
        setLastRound(res.data as unknown as FairnessRoll);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const aspectClass =
    port.aspectRatio === '4/3'
      ? 'aspect-[4/3]'
      : port.aspectRatio === '16/10'
        ? 'aspect-[16/10]'
        : 'aspect-video';

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to game ports"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink-primary truncate">
              {port.name}
            </h1>
            <p className="text-xs text-ink-muted font-mono truncate">
              {port.id} · {port.status === 'mounted' ? 'Mounted' : 'Open slot'} · {port.adapter} · {(port.defaultHouseEdge * 100).toFixed(1)}% edge
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {showPlayable && (
            <button
              type="button"
              onClick={() => setShowPlugins((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showPlugins
                  ? 'border-[#2fe382]/60 bg-[#2fe382]/10 text-white'
                  : 'border-border-subtle bg-surface text-ink-secondary hover:text-ink-primary hover:bg-surface-hover'
              }`}
            >
              <Plug className="h-3.5 w-3.5 text-[#2fe382]" />
              <span>Plugins</span>
            </button>
          )}
          {playable && !port.mountUrl && (
            <div className="inline-flex items-center rounded-lg border border-border-subtle bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setWorkspaceMode('play')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  workspaceMode === 'play'
                    ? 'bg-[#2fe382] text-[#0c1a12]'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Play
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('bridge')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  workspaceMode === 'bridge'
                    ? 'bg-surface-elevated text-ink-primary'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Port &amp; SDK
              </button>
            </div>
          )}
          {port.mountUrl && (
            <button
              type="button"
              onClick={() => setIframeKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload Frame
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditPort(port)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {port.mountUrl ? 'Configure Port' : 'Mount URL'}
          </button>
          {!port.isBuiltInSlot && (
            <button
              type="button"
              onClick={() => onDeletePort(port.id)}
              aria-label={`Delete ${port.name} port`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {isPaused && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
          <span>
            {pauseReason || `${port.name} is temporarily paused by the administrator.`}
          </span>
        </div>
      )}

      {/* Playable Game Mode */}
      {showPlayable && PlayableComponent ? (
        <GameShellEmbedContext.Provider
          value={{ embedded: true, showPlugins, togglePlugins: () => setShowPlugins((s) => !s) }}
        >
          <PlayableComponent engine={engine} onBack={onBack} />
        </GameShellEmbedContext.Provider>
      ) : (
      /* Main Split: Host Viewport + Bridge Tester */
      <div className="grid gap-6 xl:grid-cols-12 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* Open Viewport / Mounted Iframe */}
          <div className={`relative w-full overflow-hidden rounded-xl border border-border-subtle bg-[#0a0e13] ${aspectClass} max-h-[540px]`}>
            {port.mountUrl ? (
              <iframe
                key={iframeKey}
                src={port.mountUrl}
                title={`${port.name} integrated game`}
                sandbox={buildSandboxAttribute(port)}
                className="h-full w-full border-0"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-border-strong bg-surface text-emerald-400">
                  <PlugZap className="h-6 w-6" />
                </span>
                <h2 className="mt-4 font-display text-xl font-semibold text-ink-primary">
                  Open Integration Port Ready
                </h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
                  No game bundle is mounted to{' '}
                  <span className="mx-0.5 rounded bg-white/5 px-1.5 py-0.5 font-mono text-xs text-ink-primary">
                    {port.id}
                  </span>{' '}
                  yet. Import your HTML5, React, or Canvas game URL to connect directly to your active wallet and local provably fair seeds.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onEditPort(port)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Mount Game URL
                  </button>
                  <button
                    type="button"
                    onClick={handleHandshakeTest}
                    disabled={isTesting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover transition-colors disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Test PORT_INIT Handshake
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Copyable Bridge Boilerplate */}
          <section className="rounded-xl border border-border-subtle bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-ink-primary">
                  Game Bridge Contract ({port.id})
                </h2>
                <p className="text-xs text-ink-muted">
                  Add this snippet to your imported game to access wallet balances and local HMAC-SHA256 rolls.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <pre className="overflow-x-auto bg-[#0a0e13] p-5 font-mono text-xs leading-relaxed text-slate-300">
              <code>{snippet}</code>
            </pre>
          </section>
        </div>

        {/* Right Side: Dry-Run Protocol Tester & Live Event Feed */}
        <aside className="xl:col-span-4 space-y-6">
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="text-base font-semibold text-ink-primary">
              Bridge Protocol Tester
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Send a real <span className="font-mono text-ink-primary">REQUEST_ROUND</span> call through this port to verify wallet settlement and local fairness seed advancement before importing a game.
            </p>

            <form onSubmit={handleRoundDryRun} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="test-wager" className="block text-xs font-medium text-ink-secondary mb-1">
                    Wager ({activeCurrency})
                  </label>
                  <input
                    id="test-wager"
                    type="number"
                    step="any"
                    min="0"
                    value={testWager}
                    onChange={(e) => setTestWager(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm tabular-nums text-ink-primary focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="test-target" className="block text-xs font-medium text-ink-secondary mb-1">
                    Target (x)
                  </label>
                  <input
                    id="test-target"
                    type="number"
                    step="0.01"
                    min="1.01"
                    value={testTarget}
                    onChange={(e) => setTestTarget(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm tabular-nums text-ink-primary focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Available balance</span>
                <span className="font-mono tabular-nums text-ink-primary">
                  {formatCoinAmount(activeBalance, activeCurrency)} {activeCurrency}
                </span>
              </div>

              {testError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {testError}
                </p>
              )}

              <button
                type="submit"
                disabled={isTesting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-surface-elevated border border-border-strong px-4 py-2.5 text-sm font-medium text-ink-primary hover:bg-surface-hover disabled:opacity-50 transition-colors"
              >
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                Run Dry-Run Round
              </button>
            </form>

            {lastRound && (
              <div className="mt-4 rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink-secondary">Round Nonce #{lastRound.nonce}</span>
                  <span className={lastRound.payoutAmount > 0 ? 'font-semibold text-emerald-400' : 'font-semibold text-ink-muted'}>
                    {lastRound.payoutAmount > 0 ? `Payout +${formatCoinAmount(lastRound.payoutAmount, lastRound.currency)}` : '0.00 payout'}
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 pt-2 border-t border-border-subtle font-mono tabular-nums">
                  <div>
                    <dt className="text-[11px] font-sans text-ink-muted">Dice</dt>
                    <dd className="text-ink-primary">{lastRound.diceResult.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-sans text-ink-muted">Crash</dt>
                    <dd className="text-ink-primary">{lastRound.crashPoint.toFixed(2)}x</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-sans text-ink-muted">Float</dt>
                    <dd className="text-ink-primary">{lastRound.floatValue.toFixed(4)}</dd>
                  </div>
                </dl>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-border-subtle flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-ink-muted font-mono truncate">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                {maskHash(activeSeedPair.serverSeedHash, 8, 6)} · #{activeSeedPair.nonce}
              </span>
              <button
                type="button"
                onClick={onOpenFairness}
                className="font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap shrink-0"
              >
                Verify
              </button>
            </div>
          </section>

          {/* Port Bridge Message Log */}
          <section className="rounded-xl border border-border-subtle bg-surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink-primary">Bridge Events</h2>
              {portLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="text-xs text-ink-muted hover:text-ink-primary"
                >
                  Clear
                </button>
              )}
            </div>
            {portLogs.length === 0 ? (
              <p className="p-5 text-xs text-ink-muted">
                No bridge messages recorded for {port.id} yet. Run a handshake or dry-run round to inspect payloads.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-border-subtle">
                {portLogs.map((log) => (
                  <div key={log.id} className="px-4 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-ink-primary truncate">
                        {log.direction === 'inbound' ? '→ ' : '← '}
                        {log.action}
                      </span>
                      <span className={log.status === 'ok' ? 'text-emerald-400 shrink-0' : 'text-rose-400 shrink-0'}>
                        {log.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-ink-muted truncate">{log.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
      )}
    </div>
  );
}
