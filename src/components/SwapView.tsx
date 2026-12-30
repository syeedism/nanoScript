import type { CurrencyCode, LedgerEntry, WalletBalances } from '../types/platform';
import { CURRENCY_LIST, formatCoinAmount, formatUsdValue } from '../utils/wallet';
import { CurrencyIcon } from './CurrencyIcon';
import { SwapWidget } from './SwapWidget';

interface SwapViewProps {
  activeCurrency: CurrencyCode;
  walletBalances: WalletBalances;
  ledger: LedgerEntry[];
  onExecuteSwap: (from: CurrencyCode, to: CurrencyCode, amount: number) => { ok: boolean; error?: string };
}

export function SwapView({
  activeCurrency,
  walletBalances,
  ledger,
  onExecuteSwap,
}: SwapViewProps) {
  const recentSwaps = ledger.filter((e) => e.type === 'swap_in').slice(0, 6);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Instant Crypto Swap
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Convert between any supported demo currencies at deterministic local reference rates with a flat 0.20% swap fee.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-12 items-start">
        <section className="xl:col-span-5 rounded-xl border border-border-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ink-primary mb-4">Swap Desk</h2>
          <SwapWidget
            walletBalances={walletBalances}
            defaultFrom={activeCurrency}
            defaultTo={activeCurrency === 'USDT' ? 'NANO' : 'USDT'}
            onExecuteSwap={onExecuteSwap}
          />
        </section>

        <div className="xl:col-span-7 space-y-6">
          {/* Reference Rates Table */}
          <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="border-b border-border-subtle px-5 py-4">
              <h2 className="text-base font-semibold text-ink-primary">
                Local Reference Spot Rates
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Static USD reference values used for deterministic demo conversions (not live exchange feeds).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle text-xs font-medium text-ink-muted">
                    <th className="px-5 py-3">Coin</th>
                    <th className="px-5 py-3 text-right">Reference Price</th>
                    <th className="px-5 py-3 text-right">Your Balance</th>
                    <th className="px-5 py-3 text-right">Min Swap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-sm">
                  {CURRENCY_LIST.map((cfg) => (
                    <tr key={cfg.code} className="hover:bg-surface-hover/40 transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <CurrencyIcon code={cfg.code} size={22} />
                          <span className="font-medium text-ink-primary">{cfg.code}</span>
                          <span className="text-xs text-ink-muted hidden sm:inline">{cfg.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-ink-primary">
                        {cfg.usdRate < 0.05 ? `$${cfg.usdRate.toFixed(4)}` : formatUsdValue(cfg.usdRate)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-ink-secondary">
                        {formatCoinAmount(walletBalances[cfg.code] || 0, cfg.code, true)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-ink-muted">
                        {cfg.minSwapAmount} {cfg.code}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Recent Swaps */}
          <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="border-b border-border-subtle px-5 py-4">
              <h2 className="text-base font-semibold text-ink-primary">Recent Swaps</h2>
            </div>
            {recentSwaps.length === 0 ? (
              <p className="p-5 text-xs text-ink-muted">
                No swaps completed yet. Execute a conversion on the left to record it here.
              </p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {recentSwaps.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-ink-primary truncate">{entry.note}</p>
                      <p className="mt-0.5 font-mono text-ink-muted">
                        {new Date(entry.timestamp).toLocaleString()}
                      </p>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
                      +{formatCoinAmount(entry.amount, entry.currency, true)} {entry.currency}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
