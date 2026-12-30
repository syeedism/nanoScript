import { useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Lock, Download, Upload, RotateCcw } from 'lucide-react';
import type { CurrencyCode, WalletBalances } from '../types/platform';
import {
  CURRENCY_LIST,
  calculatePortfolioUsd,
  coinToUsd,
  formatCoinAmount,
  formatUsdValue,
} from '../utils/wallet';
import { CurrencyIcon } from './CurrencyIcon';
import type { WalletTab } from './WalletModal';

interface WalletViewProps {
  activeCurrency: CurrencyCode;
  walletBalances: WalletBalances;
  vaultBalances: WalletBalances;
  onSelectCurrency: (currency: CurrencyCode) => void;
  onOpenWalletModal: (tab: WalletTab) => void;
  onExportJson: () => string;
  onImportJson: (raw: string) => { ok: boolean; error?: string };
  onRequestReset: () => void;
}

export function WalletView({
  activeCurrency,
  walletBalances,
  vaultBalances,
  onSelectCurrency,
  onOpenWalletModal,
  onExportJson,
  onImportJson,
  onRequestReset,
}: WalletViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState('');

  const walletTotalUsd = calculatePortfolioUsd(walletBalances);
  const vaultTotalUsd = calculatePortfolioUsd(vaultBalances);
  const combinedUsd = walletTotalUsd + vaultTotalUsd;

  const handleDownloadBackup = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nanovault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportJson(String(reader.result || ''));
      setImportError(res.ok ? '' : res.error || 'Import failed.');
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Multi-Currency Wallet
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage demo balances across 8 supported currencies, lock funds in the Vault, or back up your local ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenWalletModal('deposit')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
          >
            <ArrowDownToLine className="h-4 w-4" />
            Deposit
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('swap')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-sm font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Swap
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('withdraw')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-sm font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
          >
            <ArrowUpFromLine className="h-4 w-4" />
            Withdraw
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('vault')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-sm font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
          >
            <Lock className="h-4 w-4" />
            Vault
          </button>
        </div>
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle rounded-xl border border-border-subtle bg-surface">
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Combined Demo Value</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
            {formatUsdValue(combinedUsd)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Available Wallet</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
            {formatUsdValue(walletTotalUsd)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Vault Savings</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
            {formatUsdValue(vaultTotalUsd)}
          </p>
        </div>
      </div>

      {/* Balances table */}
      <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border-subtle text-xs font-medium text-ink-muted">
                <th className="px-5 py-3.5">Asset</th>
                <th className="px-5 py-3.5 text-right">Spot Rate (USD)</th>
                <th className="px-5 py-3.5 text-right">Wallet Balance</th>
                <th className="px-5 py-3.5 text-right">Vault Locked</th>
                <th className="px-5 py-3.5 text-right">Total Value</th>
                <th className="px-5 py-3.5 text-right">Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-sm">
              {CURRENCY_LIST.map((cfg) => {
                const bal = walletBalances[cfg.code] || 0;
                const vBal = vaultBalances[cfg.code] || 0;
                const totalUsd = coinToUsd(bal + vBal, cfg.code);
                const isSelected = activeCurrency === cfg.code;

                return (
                  <tr
                    key={cfg.code}
                    className={`transition-colors ${
                      isSelected ? 'bg-accent-muted/40' : 'hover:bg-surface-hover/50'
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <CurrencyIcon code={cfg.code} size={28} />
                        <div>
                          <div className="font-medium text-ink-primary">{cfg.code}</div>
                          <div className="text-xs text-ink-muted">
                            {cfg.name} · {cfg.network}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-ink-secondary">
                      {cfg.usdRate < 0.05 ? `$${cfg.usdRate.toFixed(4)}` : formatUsdValue(cfg.usdRate)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs sm:text-sm tabular-nums text-ink-primary">
                      {formatCoinAmount(bal, cfg.code)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs sm:text-sm tabular-nums text-ink-secondary">
                      {formatCoinAmount(vBal, cfg.code)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs sm:text-sm tabular-nums text-ink-primary">
                      {formatUsdValue(totalUsd)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectCurrency(cfg.code)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-accent text-accent-ink'
                            : 'border border-border-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Use'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Backup & Reset */}
      <section className="rounded-xl border border-border-subtle bg-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">Local State Backup</h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Export your demo wallet balances, swap history, fairness seeds, and custom game ports as JSON or reset to default allocations.
          </p>
          {importError && <p className="mt-2 text-xs text-rose-400">{importError}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={onRequestReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3.5 py-2 text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>
        </div>
      </section>
    </div>
  );
}
