import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { CurrencyCode, LedgerEntry, LedgerEntryType } from '../types/platform';
import {
  CURRENCY_LIST,
  exportLedgerToCsv,
  filterLedgerEntries,
  formatCoinAmount,
  formatUsdValue,
} from '../utils/wallet';

interface LedgerViewProps {
  ledger: LedgerEntry[];
}

const TYPE_LABELS: Record<LedgerEntryType, string> = {
  deposit: 'Deposit',
  withdraw: 'Withdraw',
  swap_in: 'Swap In',
  swap_out: 'Swap Out',
  vault_lock: 'Vault Lock',
  vault_unlock: 'Vault Unlock',
  bet: 'Port Wager',
  win: 'Port Payout',
};

export function LedgerView({ ledger }: LedgerViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<LedgerEntryType | 'all'>('all');
  const [coinFilter, setCoinFilter] = useState<CurrencyCode | 'all'>('all');

  const filtered = useMemo(
    () =>
      filterLedgerEntries(ledger, {
        search,
        type: typeFilter,
        currency: coinFilter,
      }),
    [ledger, search, typeFilter, coinFilter],
  );

  const handleExportCsv = () => {
    const csv = exportLedgerToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nanovault-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Transaction Ledger
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Every deposit, swap, vault transfer, withdrawal, and game port round recorded in your local demo wallet.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-4 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover disabled:opacity-45 transition-colors whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <label htmlFor="ledger-search" className="sr-only">
            Search transactions
          </label>
          <input
            id="ledger-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search note, hash, port ID..."
            className="w-full rounded-lg border border-border-subtle bg-surface py-2 pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <label htmlFor="ledger-type-filter" className="sr-only">
          Filter by transaction type
        </label>
        <select
          id="ledger-type-filter"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as LedgerEntryType | 'all')}
          className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
        >
          <option value="all">All types</option>
          {(Object.keys(TYPE_LABELS) as LedgerEntryType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </select>

        <label htmlFor="ledger-coin-filter" className="sr-only">
          Filter by currency
        </label>
        <select
          id="ledger-coin-filter"
          value={coinFilter}
          onChange={(e) => setCoinFilter(e.target.value as CurrencyCode | 'all')}
          className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
        >
          <option value="all">All coins</option>
          {CURRENCY_LIST.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-ink-primary">No matching transactions</p>
            <p className="mt-1 text-xs text-ink-muted">
              Try clearing your filters or run a deposit, swap, or port test.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-subtle text-xs font-medium text-ink-muted">
                  <th className="px-5 py-3.5">Time</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Details</th>
                  <th className="px-5 py-3.5 text-right">Amount</th>
                  <th className="px-5 py-3.5 text-right">USD Eq.</th>
                  <th className="px-5 py-3.5 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {filtered.map((entry) => {
                  const isCredit = entry.amount >= 0;
                  return (
                    <tr key={entry.id} className="hover:bg-surface-hover/40 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-ink-muted whitespace-nowrap">
                        {new Date(entry.timestamp).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-ink-primary whitespace-nowrap">
                        {TYPE_LABELS[entry.type]}
                      </td>
                      <td className="px-5 py-3.5 max-w-[300px]">
                        <p className="text-ink-primary truncate">{entry.note}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-muted truncate">
                          {entry.txHash}
                          {entry.portId ? ` · ${entry.portId}` : ''}
                        </p>
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          isCredit ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCoinAmount(Math.abs(entry.amount), entry.currency)} {entry.currency}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink-secondary whitespace-nowrap">
                        {formatUsdValue(entry.usdValueAtTx)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink-primary whitespace-nowrap">
                        {formatCoinAmount(entry.balanceAfter, entry.currency, true)} {entry.currency}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
