import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { BRIDGE_PROTOCOL } from '../sdk/gamePortBridge';
import type { GamePort, PortBridgeEventLog } from '../types/platform';

interface SdkDocsViewProps {
  gamePorts: GamePort[];
  bridgeLogs: PortBridgeEventLog[];
  onOpenPort: (portId: string) => void;
}

const ENDPOINTS = [
  {
    type: 'PORT_INIT',
    desc: 'Initializes the embedded game session and returns active currency, all demo balances, serverSeedHash, clientSeed, and current nonce.',
    payload: '{}',
  },
  {
    type: 'GET_BALANCE',
    desc: 'Queries the live balance for a specific currency (or active currency when omitted).',
    payload: '{ "currency": "USDT" }',
  },
  {
    type: 'GET_FAIRNESS_SEED',
    desc: 'Returns the pre-committed SHA-256 serverSeedHash, active clientSeed, and current nonce.',
    payload: '{}',
  },
  {
    type: 'REQUEST_ROUND',
    desc: 'Atomically debits wagerAmount, computes a local HMAC-SHA256 outcome, increments nonce, logs the roll, and credits payoutAmount.',
    payload: '{ "currency": "USDT", "wagerAmount": 10, "targetMultiplier": 2.0, "houseEdge": 0.01 }',
  },
  {
    type: 'PLACE_BET',
    desc: 'Debits an exact wager from the active demo wallet (for multi-step games such as Mines or Blackjack).',
    payload: '{ "currency": "NANO", "wagerAmount": 5, "label": "Mines" }',
  },
  {
    type: 'SETTLE_BET',
    desc: 'Credits a completed round payout back to the active demo wallet and logs a Win record.',
    payload: '{ "currency": "NANO", "payoutAmount": 12.5, "label": "Mines" }',
  },
];

const STARTER_HTML = `<!doctype html>
<html>
  <body style="background:#0d1117;color:#f1f5f9;font-family:monospace;padding:24px;">
    <button id="play">Run Verified Round</button>
    <pre id="out">Waiting for NanoVault bridge...</pre>
    <script>
      const PROTOCOL = '${BRIDGE_PROTOCOL}';
      const PORT_ID = 'port-crash';

      function send(type, payload = {}) {
        return new Promise((resolve, reject) => {
          const requestId = crypto.randomUUID();
          const handler = (e) => {
            if (!e.data || e.data.protocol !== PROTOCOL || e.data.requestId !== requestId) return;
            window.removeEventListener('message', handler);
            e.data.ok ? resolve(e.data.data) : reject(new Error(e.data.error));
          };
          window.addEventListener('message', handler);
          window.parent.postMessage({ protocol: PROTOCOL, type, requestId, portId: PORT_ID, payload }, '*');
        });
      }

      document.getElementById('play').onclick = async () => {
        const res = await send('REQUEST_ROUND', { wagerAmount: 5, targetMultiplier: 2.0 });
        document.getElementById('out').textContent = JSON.stringify(res, null, 2);
      };
    </script>
  </body>
</html>`;

export function SdkDocsView({ gamePorts, bridgeLogs, onOpenPort }: SdkDocsViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(STARTER_HTML);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Game Port Integration SDK
        </h1>
        <p className="mt-1 text-sm text-ink-secondary max-w-2xl">
          Any game you build or import communicates with NanoVault via <span className="font-mono text-ink-primary">window.postMessage</span> using protocol <span className="font-mono text-emerald-400">{BRIDGE_PROTOCOL}</span>, or directly on same-origin builds via <span className="font-mono text-ink-primary">window.NanoVaultSDK</span>.
        </p>
      </div>

      {/* Protocol Actions Reference */}
      <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
        <div className="border-b border-border-subtle px-5 py-4">
          <h2 className="text-base font-semibold text-ink-primary">Bridge Message Contract</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border-subtle text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">Action Type</th>
                <th className="px-5 py-3">Behavior</th>
                <th className="px-5 py-3">Sample Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {ENDPOINTS.map((item) => (
                <tr key={item.type} className="align-top hover:bg-surface-hover/40">
                  <td className="px-5 py-3.5 font-mono font-semibold text-emerald-400 whitespace-nowrap">
                    {item.type}
                  </td>
                  <td className="px-5 py-3.5 text-ink-secondary leading-relaxed max-w-md">
                    {item.desc}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-[11px] text-ink-primary whitespace-nowrap">
                    {item.payload}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-12 items-start">
        {/* Starter Template */}
        <section className="xl:col-span-8 overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Minimal HTML5 Game Client Template
              </h2>
              <p className="text-xs text-ink-muted">
                Host this file anywhere (or under <span className="font-mono">/public/games/</span>) and mount its URL in any open port.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Template'}
            </button>
          </div>
          <pre className="overflow-x-auto bg-[#0a0e13] p-5 font-mono text-xs leading-relaxed text-slate-300">
            <code>{STARTER_HTML}</code>
          </pre>
        </section>

        {/* Quick Port Links + Global Bridge Log */}
        <aside className="xl:col-span-4 space-y-6">
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="text-sm font-semibold text-ink-primary">Registered Port Endpoints</h2>
            <div className="mt-3 divide-y divide-border-subtle">
              {gamePorts.slice(0, 6).map((port) => (
                <button
                  key={port.id}
                  type="button"
                  onClick={() => onOpenPort(port.id)}
                  className="flex w-full items-center justify-between py-2.5 text-left text-xs hover:text-emerald-400 transition-colors"
                >
                  <span className="font-medium text-ink-primary">{port.name}</span>
                  <span className="font-mono text-ink-muted">{port.id}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="text-sm font-semibold text-ink-primary">Recent Bridge Activity</h2>
            {bridgeLogs.length === 0 ? (
              <p className="mt-2 text-xs text-ink-muted">
                No postMessage or SDK calls recorded during this session.
              </p>
            ) : (
              <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                {bridgeLogs.slice(0, 8).map((log) => (
                  <div key={log.id} className="rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span className="text-ink-primary truncate">{log.action}</span>
                      <span className="text-ink-muted shrink-0">{log.portId}</span>
                    </div>
                    <p className="mt-0.5 text-ink-secondary truncate">{log.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
