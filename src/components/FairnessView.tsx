import { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Copy, Check, Eye, EyeOff } from 'lucide-react';
import type { FairnessRoll, SeedPair } from '../types/platform';
import {
  generateRandomClientSeed,
  maskHash,
  verifyProvablyFairRound,
  type RoundVerificationResult,
} from '../utils/fairness';

interface FairnessViewProps {
  activeSeedPair: SeedPair;
  revealedSeedPairs: SeedPair[];
  rollHistory: FairnessRoll[];
  onUpdateClientSeed: (clientSeed: string) => boolean;
  onRotateSeedPair: (nextClientSeed?: string) => Promise<{ revealed: SeedPair; nextPair: SeedPair }>;
}

type FairnessTab = 'seeds' | 'verifier' | 'history';

export function FairnessView({
  activeSeedPair,
  revealedSeedPairs,
  rollHistory,
  onUpdateClientSeed,
  onRotateSeedPair,
}: FairnessViewProps) {
  const [tab, setTab] = useState<FairnessTab>('seeds');
  const [clientSeedDraft, setClientSeedDraft] = useState(activeSeedPair.clientSeed);
  const [nextClientSeed, setNextClientSeed] = useState(() => generateRandomClientSeed());
  const [showLocalSecret, setShowLocalSecret] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [rotating, setRotating] = useState(false);

  // Verifier state
  const [vServerSeed, setVServerSeed] = useState(activeSeedPair.serverSeed);
  const [vClientSeed, setVClientSeed] = useState(activeSeedPair.clientSeed);
  const [vNonce, setVNonce] = useState('0');
  const [vEdgePct, setVEdgePct] = useState('1');
  const [vMines, setVMines] = useState('5');
  const [verification, setVerification] = useState<RoundVerificationResult | null>(null);

  useEffect(() => {
    setClientSeedDraft(activeSeedPair.clientSeed);
  }, [activeSeedPair.clientSeed]);

  // Live verify calculation whenever verifier fields change
  useEffect(() => {
    let cancelled = false;
    if (!vServerSeed.trim() || !vClientSeed.trim()) {
      setVerification(null);
      return;
    }
    const edge = Math.max(0, Math.min(25, Number(vEdgePct) || 0)) / 100;
    const mines = Math.max(1, Math.min(24, Number(vMines) || 5));
    const nonce = Math.max(0, Math.floor(Number(vNonce) || 0));

    verifyProvablyFairRound({
      serverSeed: vServerSeed,
      clientSeed: vClientSeed,
      nonce,
      houseEdge: edge,
      mineCount: mines,
    }).then((result) => {
      if (!cancelled) setVerification(result);
    });
    return () => {
      cancelled = true;
    };
  }, [vServerSeed, vClientSeed, vNonce, vEdgePct, vMines]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1600);
    } catch {
      setCopiedKey('');
    }
  };

  const handleRotate = async () => {
    setRotating(true);
    try {
      const { revealed } = await onRotateSeedPair(nextClientSeed);
      setNextClientSeed(generateRandomClientSeed());
      setVServerSeed(revealed.serverSeed);
      setVClientSeed(revealed.clientSeed);
      setVNonce(String(Math.max(0, revealed.nonce - 1)));
      setShowLocalSecret(false);
    } finally {
      setRotating(false);
    }
  };

  const loadIntoVerifier = (serverSeed: string, clientSeed: string, nonce: number, houseEdge = 0.01) => {
    setVServerSeed(serverSeed);
    setVClientSeed(clientSeed);
    setVNonce(String(nonce));
    setVEdgePct(String(houseEdge * 100));
    setTab('verifier');
  };

  const mineSet = new Set(verification?.minesPositions || []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Local Provably Fair Engine
          </h1>
          <p className="mt-1 text-sm text-ink-secondary max-w-2xl">
            Every demo round executed by integrated game ports uses Web Crypto HMAC-SHA256 with your client seed, an incrementing nonce, and a pre-committed SHA-256 server seed hash.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border-subtle bg-surface p-1">
          {([
            { id: 'seeds', label: 'Active Seeds' },
            { id: 'verifier', label: 'Verifier' },
            { id: 'history', label: `History (${revealedSeedPairs.length})` },
          ] as Array<{ id: FairnessTab; label: string }>).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-surface-elevated text-ink-primary'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Active Seeds & Rotation */}
      {tab === 'seeds' && (
        <div className="grid gap-6 xl:grid-cols-12 items-start">
          <section className="xl:col-span-7 rounded-xl border border-border-subtle bg-surface p-6 space-y-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-semibold text-ink-primary">Active Seed Pair</h2>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="active-server-hash" className="text-xs font-medium text-ink-secondary">
                  Server Seed Hash (SHA-256 commitment)
                </label>
                <button
                  type="button"
                  onClick={() => handleCopy('hash', activeSeedPair.serverSeedHash)}
                  className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300"
                >
                  {copiedKey === 'hash' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'hash' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <input
                id="active-server-hash"
                type="text"
                readOnly
                value={activeSeedPair.serverSeedHash}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 font-mono text-xs text-ink-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="active-client-seed" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Active Client Seed
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="active-client-seed"
                  type="text"
                  value={clientSeedDraft}
                  onChange={(e) => setClientSeedDraft(e.target.value)}
                  className="flex-1 rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 font-mono text-xs text-ink-primary focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setClientSeedDraft(generateRandomClientSeed())}
                  className="rounded-lg border border-border-subtle px-3.5 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors whitespace-nowrap"
                >
                  Randomize
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateClientSeed(clientSeedDraft)}
                  className="rounded-lg bg-surface-elevated border border-border-strong px-4 py-2 text-xs font-semibold text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
                >
                  Save Seed
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                <p className="text-xs text-ink-muted">Current Nonce</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink-primary">
                  {activeSeedPair.nonce}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                <p className="text-xs text-ink-muted">Seed Created</p>
                <p className="mt-1 font-mono text-xs text-ink-primary">
                  {new Date(activeSeedPair.createdAt).toLocaleString()}
                </p>
              </div>
            </div>

            {/* Optional local demo secret peek */}
            <div className="border-t border-border-subtle pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-ink-muted">
                  Local Demo Engine Server Seed (rotate to unhash publicly)
                </span>
                <button
                  type="button"
                  onClick={() => setShowLocalSecret((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary whitespace-nowrap"
                >
                  {showLocalSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showLocalSecret ? 'Hide' : 'Inspect'}
                </button>
              </div>
              {showLocalSecret && (
                <div className="mt-2 rounded-lg border border-border-subtle bg-canvas p-3 font-mono text-xs text-amber-300 break-all">
                  {activeSeedPair.serverSeed}
                </div>
              )}
            </div>
          </section>

          {/* Rotate card */}
          <section className="xl:col-span-5 rounded-xl border border-border-subtle bg-surface p-6 space-y-4">
            <h2 className="text-base font-semibold text-ink-primary">Rotate & Reveal Seed Pair</h2>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Rotating replaces the current active server seed with a fresh CSPRNG secret and reveals the previous unhashed server seed in History so you can independently verify past game port rounds.
            </p>
            <div>
              <label htmlFor="next-client-seed" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Next Client Seed
              </label>
              <div className="flex gap-2">
                <input
                  id="next-client-seed"
                  type="text"
                  value={nextClientSeed}
                  onChange={(e) => setNextClientSeed(e.target.value)}
                  className="flex-1 rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 font-mono text-xs text-ink-primary focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setNextClientSeed(generateRandomClientSeed())}
                  aria-label="Generate next client seed"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors shrink-0"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRotate}
              disabled={rotating}
              className="w-full rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {rotating ? 'Rotating...' : 'Rotate Seed Pair & Reveal Old Seed'}
            </button>
          </section>
        </div>
      )}

      {/* Tab 2: Independent Verifier */}
      {tab === 'verifier' && (
        <div className="grid gap-6 xl:grid-cols-12 items-start">
          <section className="xl:col-span-5 rounded-xl border border-border-subtle bg-surface p-6 space-y-4">
            <h2 className="text-base font-semibold text-ink-primary">Round Parameters</h2>
            <div>
              <label htmlFor="v-server-seed" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Unhashed Server Seed
              </label>
              <textarea
                id="v-server-seed"
                rows={2}
                value={vServerSeed}
                onChange={(e) => setVServerSeed(e.target.value)}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-xs leading-relaxed break-all text-ink-primary focus:border-accent focus:outline-none resize-none"
              />
            </div>

            <div>
              <label htmlFor="v-client-seed" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Client Seed
              </label>
              <input
                id="v-client-seed"
                type="text"
                value={vClientSeed}
                onChange={(e) => setVClientSeed(e.target.value)}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-xs text-ink-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="v-nonce" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Nonce
                </label>
                <input
                  id="v-nonce"
                  type="number"
                  min="0"
                  value={vNonce}
                  onChange={(e) => setVNonce(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm tabular-nums text-ink-primary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="v-edge" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Edge (%)
                </label>
                <input
                  id="v-edge"
                  type="number"
                  step="0.1"
                  min="0"
                  max="25"
                  value={vEdgePct}
                  onChange={(e) => setVEdgePct(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm tabular-nums text-ink-primary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="v-mines" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Mines (1–24)
                </label>
                <input
                  id="v-mines"
                  type="number"
                  min="1"
                  max="24"
                  value={vMines}
                  onChange={(e) => setVMines(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm tabular-nums text-ink-primary focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          </section>

          <section className="xl:col-span-7 rounded-xl border border-border-subtle bg-surface p-6 space-y-5">
            <h2 className="text-base font-semibold text-ink-primary">Cryptographic Derivation</h2>
            {!verification ? (
              <p className="text-sm text-ink-muted">
                Enter both a server seed and client seed to compute the SHA-256 commitment and HMAC-SHA256 outcomes.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                    <p className="text-xs text-ink-muted">Uniform Float</p>
                    <p data-testid="verifier-float" className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                      {verification.floatValue.toFixed(6)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                    <p className="text-xs text-ink-muted">Dice Roll</p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-400">
                      {verification.diceResult.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                    <p className="text-xs text-ink-muted">Crash Point</p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                      {verification.crashPoint.toFixed(2)}x
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
                    <p className="text-xs text-ink-muted">Limbo Result</p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                      {verification.limboResult.toFixed(2)}x
                    </p>
                  </div>
                </div>

                <dl className="space-y-3 text-xs border-t border-border-subtle pt-4">
                  <div>
                    <dt className="text-ink-muted">SHA-256(serverSeed)</dt>
                    <dd className="mt-1 font-mono text-ink-primary break-all bg-canvas border border-border-subtle rounded-lg px-3 py-2">
                      {verification.serverSeedHash}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">
                      HMAC-SHA256(serverSeed, &quot;{verification.message}&quot;)
                    </dt>
                    <dd className="mt-1 font-mono text-ink-primary break-all bg-canvas border border-border-subtle rounded-lg px-3 py-2">
                      <span className="text-emerald-400 font-semibold">{verification.firstFourBytesHex}</span>
                      {verification.hmacHex.slice(8)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap gap-6 text-ink-secondary font-mono tabular-nums pt-1">
                    <span>uint32: {verification.uint32Value.toLocaleString()}</span>
                    <span>divisor: 4,294,967,296</span>
                    <span>mines indices: [{verification.minesPositions.join(', ')}]</span>
                  </div>
                </dl>

                {/* Deterministic 5x5 Mines verification grid */}
                <div className="border-t border-border-subtle pt-4">
                  <p className="text-xs font-medium text-ink-secondary mb-3">
                    Derived 5×5 Mines Layout (for port-mines verification)
                  </p>
                  <div className="grid grid-cols-5 gap-2 max-w-[260px]">
                    {Array.from({ length: 25 }).map((_, idx) => {
                      const isMine = mineSet.has(idx);
                      return (
                        <div
                          key={idx}
                          className={`flex h-10 items-center justify-center rounded-md border font-mono text-xs tabular-nums ${
                            isMine
                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300 font-semibold'
                              : 'border-border-subtle bg-canvas text-ink-muted'
                          }`}
                        >
                          {isMine ? 'M' : idx}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Tab 3: Audit History */}
      {tab === 'history' && (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="border-b border-border-subtle px-5 py-4">
              <h2 className="text-base font-semibold text-ink-primary">Revealed Server Seeds</h2>
            </div>
            {revealedSeedPairs.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">
                No rotated seeds yet. Rotate your active seed pair to reveal its server seed here for verification.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs font-medium text-ink-muted">
                      <th className="px-5 py-3">Revealed</th>
                      <th className="px-5 py-3">Server Seed</th>
                      <th className="px-5 py-3">Client Seed</th>
                      <th className="px-5 py-3 text-right">Rounds</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-xs">
                    {revealedSeedPairs.map((pair) => (
                      <tr key={pair.id} className="hover:bg-surface-hover/40">
                        <td className="px-5 py-3 text-ink-secondary whitespace-nowrap">
                          {pair.revealedAt ? new Date(pair.revealedAt).toLocaleString() : '—'}
                        </td>
                        <td className="px-5 py-3 font-mono text-ink-primary">
                          {maskHash(pair.serverSeed, 10, 8)}
                        </td>
                        <td className="px-5 py-3 font-mono text-ink-secondary">
                          {pair.clientSeed}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-ink-primary">
                          {pair.nonce}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => loadIntoVerifier(pair.serverSeed, pair.clientSeed, Math.max(0, pair.nonce - 1))}
                            className="font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
                          >
                            Verify
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="border-b border-border-subtle px-5 py-4">
              <h2 className="text-base font-semibold text-ink-primary">Logged Port Rounds ({rollHistory.length})</h2>
            </div>
            {rollHistory.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">
                No port rounds logged yet. Use the Bridge Protocol Tester inside any game port to record verifiable rounds.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs font-medium text-ink-muted">
                      <th className="px-5 py-3">Port</th>
                      <th className="px-5 py-3">Nonce</th>
                      <th className="px-5 py-3 text-right">Dice</th>
                      <th className="px-5 py-3 text-right">Crash</th>
                      <th className="px-5 py-3 text-right">Wager</th>
                      <th className="px-5 py-3 text-right">Payout</th>
                      <th className="px-5 py-3 text-right">Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-xs font-mono tabular-nums">
                    {rollHistory.map((roll) => {
                      const revealedPair = revealedSeedPairs.find((p) => p.id === roll.seedPairId);
                      return (
                        <tr key={roll.id} className="hover:bg-surface-hover/40">
                          <td className="px-5 py-3 font-sans text-ink-primary whitespace-nowrap">
                            {roll.label}
                          </td>
                          <td className="px-5 py-3 text-ink-secondary">#{roll.nonce}</td>
                          <td className="px-5 py-3 text-right text-ink-primary">{roll.diceResult.toFixed(2)}</td>
                          <td className="px-5 py-3 text-right text-ink-primary">{roll.crashPoint.toFixed(2)}x</td>
                          <td className="px-5 py-3 text-right text-ink-secondary">
                            {roll.wagerAmount} {roll.currency}
                          </td>
                          <td className={`px-5 py-3 text-right ${roll.payoutAmount > 0 ? 'text-emerald-400' : 'text-ink-muted'}`}>
                            {roll.payoutAmount} {roll.currency}
                          </td>
                          <td className="px-5 py-3 text-right font-sans">
                            {revealedPair ? (
                              <button
                                type="button"
                                onClick={() => loadIntoVerifier(revealedPair.serverSeed, roll.clientSeed, roll.nonce, roll.houseEdge)}
                                className="font-medium text-emerald-400 hover:text-emerald-300"
                              >
                                Verify
                              </button>
                            ) : (
                              <span className="text-ink-muted">Rotate seed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
