import { useMemo, useState } from 'react';
import { ArrowUpDown, CheckCircle2 } from 'lucide-react';
import type { CurrencyCode, WalletBalances } from '../types/platform';
import {
  CURRENCY_LIST,
  SWAP_FEE_RATE,
  buildSwapQuote,
  formatCoinAmount,
  formatUsdValue,
  roundToDecimals,
  CURRENCY_MAP,
} from '../utils/wallet';
import { CurrencyIcon } from './CurrencyIcon';

interface SwapWidgetProps {
  walletBalances: WalletBalances;
  defaultFrom?: CurrencyCode;
  defaultTo?: CurrencyCode;
  compact?: boolean;
  onExecuteSwap: (from: CurrencyCode, to: CurrencyCode, amount: number) => { ok: boolean; error?: string };
}

export function SwapWidget({
  walletBalances,
  defaultFrom = 'USDT',
  defaultTo = 'NANO',
  compact = false,
  onExecuteSwap,
}: SwapWidgetProps) {
  const [fromCurrency, setFromCurrency] = useState<CurrencyCode>(defaultFrom);
  const [toCurrency, setToCurrency] = useState<CurrencyCode>(
    defaultTo === defaultFrom ? (defaultFrom === 'USDT' ? 'NANO' : 'USDT') : defaultTo,
  );
  const [amountStr, setAmountStr] = useState<string>('');
  const [touched, setTouched] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<{
    from: CurrencyCode;
    to: CurrencyCode;
    sent: number;
    received: number;
  } | null>(null);

  const available = walletBalances[fromCurrency] || 0;
  const parsedAmount = amountStr.trim() === '' ? NaN : Number(amountStr);

  const quote = useMemo(
    () => buildSwapQuote(fromCurrency, toCurrency, parsedAmount, available, SWAP_FEE_RATE),
    [fromCurrency, toCurrency, parsedAmount, available],
  );

  const handleFlip = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
    setAmountStr('');
    setTouched(false);
    setLastReceipt(null);
  };

  const applyFraction = (fraction: number) => {
    const cfg = CURRENCY_MAP[fromCurrency];
    const next = roundToDecimals(available * fraction, cfg.decimals);
    setAmountStr(next > 0 ? String(next) : '');
    setTouched(true);
    setLastReceipt(null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (quote.error || !Number.isFinite(parsedAmount)) {
      return;
    }
    const res = onExecuteSwap(fromCurrency, toCurrency, parsedAmount);
    if (res.ok) {
      setLastReceipt({
        from: fromCurrency,
        to: toCurrency,
        sent: parsedAmount,
        received: quote.netToAmount,
      });
      setAmountStr('');
      setTouched(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* You Pay */}
      <div className="rounded-xl border border-border-subtle bg-canvas p-3.5 sm:p-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-ink-secondary">
          <label htmlFor={`swap-from-input-${compact ? 'c' : 'f'}`} className="font-medium">
            From
          </label>
          <span className="font-mono tabular-nums truncate">
            Available: {formatCoinAmount(available, fromCurrency)} {fromCurrency}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-2 sm:gap-3 min-w-0">
          <input
            id={`swap-from-input-${compact ? 'c' : 'f'}`}
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            placeholder="0.00"
            value={amountStr}
            onChange={(e) => {
              setAmountStr(e.target.value);
              setTouched(true);
              setLastReceipt(null);
            }}
            className="w-full min-w-0 flex-1 bg-transparent font-mono text-xl sm:text-2xl font-medium tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />

          <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-2 shrink-0">
            <CurrencyIcon code={fromCurrency} size={20} />
            <label htmlFor={`swap-from-select-${compact ? 'c' : 'f'}`} className="sr-only">
              Source currency
            </label>
            <select
              id={`swap-from-select-${compact ? 'c' : 'f'}`}
              value={fromCurrency}
              onChange={(e) => {
                const next = e.target.value as CurrencyCode;
                if (next === toCurrency) setToCurrency(fromCurrency);
                setFromCurrency(next);
                setLastReceipt(null);
              }}
              className="bg-transparent text-sm font-semibold text-ink-primary focus:outline-none cursor-pointer"
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code} className="bg-surface text-ink-primary">
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="font-mono text-xs tabular-nums text-ink-muted">
            {Number.isFinite(parsedAmount) && parsedAmount > 0
              ? `≈ ${formatUsdValue(quote.fromUsdValue || parsedAmount * CURRENCY_MAP[fromCurrency].usdRate)}`
              : '≈ $0.00'}
          </span>
          <div className="flex items-center gap-1.5">
            {[
              { label: '25%', frac: 0.25 },
              { label: '50%', frac: 0.5 },
              { label: 'Max', frac: 1 },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => applyFraction(item.frac)}
                className="rounded border border-border-subtle px-2 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Flip Direction */}
      <div className="flex justify-center -my-2 relative z-10">
        <button
          type="button"
          onClick={handleFlip}
          aria-label="Flip swap direction"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-surface-elevated text-ink-secondary hover:border-accent hover:text-emerald-400 transition-colors"
        >
          <ArrowUpDown className="h-4 w-4" />
        </button>
      </div>

      {/* You Receive */}
      <div className="rounded-xl border border-border-subtle bg-canvas p-3.5 sm:p-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-ink-secondary">
          <span className="font-medium">To (estimated)</span>
          <span className="font-mono tabular-nums truncate">
            Balance: {formatCoinAmount(walletBalances[toCurrency] || 0, toCurrency)} {toCurrency}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-2 sm:gap-3 min-w-0">
          <div
            data-testid="swap-output-value"
            className="min-w-0 flex-1 font-mono text-xl sm:text-2xl font-medium tabular-nums text-ink-primary truncate"
          >
            {quote.netToAmount > 0 ? formatCoinAmount(quote.netToAmount, toCurrency) : '0.00'}
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-2 shrink-0">
            <CurrencyIcon code={toCurrency} size={20} />
            <label htmlFor={`swap-to-select-${compact ? 'c' : 'f'}`} className="sr-only">
              Target currency
            </label>
            <select
              id={`swap-to-select-${compact ? 'c' : 'f'}`}
              value={toCurrency}
              onChange={(e) => {
                const next = e.target.value as CurrencyCode;
                if (next === fromCurrency) setFromCurrency(toCurrency);
                setToCurrency(next);
                setLastReceipt(null);
              }}
              className="bg-transparent text-sm font-semibold text-ink-primary focus:outline-none cursor-pointer"
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code} className="bg-surface text-ink-primary">
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 text-xs font-mono tabular-nums text-ink-muted">
          {quote.netToAmount > 0 ? `≈ ${formatUsdValue(quote.toUsdValue)}` : '≈ $0.00'}
        </div>
      </div>

      {/* Rate & Fee Breakdown */}
      <dl className="space-y-2 border-t border-border-subtle pt-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-ink-muted">Reference rate</dt>
          <dd className="font-mono tabular-nums text-ink-primary">
            1 {fromCurrency} = {formatCoinAmount(quote.exchangeRate, toCurrency)} {toCurrency}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-ink-muted">Swap fee ({(SWAP_FEE_RATE * 100).toFixed(2)}%)</dt>
          <dd className="font-mono tabular-nums text-ink-secondary">
            {quote.feeAmountInTo > 0
              ? `${formatCoinAmount(quote.feeAmountInTo, toCurrency)} ${toCurrency} (${formatUsdValue(quote.feeAmountInUsd)})`
              : `0.00 ${toCurrency}`}
          </dd>
        </div>
        {!compact && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">Minimum received (0.50% slippage)</dt>
            <dd className="font-mono tabular-nums text-ink-secondary">
              {quote.minReceived > 0 ? `${formatCoinAmount(quote.minReceived, toCurrency)} ${toCurrency}` : '—'}
            </dd>
          </div>
        )}
      </dl>

      {/* Inline validation error */}
      {touched && quote.error && (
        <p role="alert" className="text-xs font-medium text-rose-400">
          {quote.error}
        </p>
      )}

      {/* Confirmation receipt */}
      {lastReceipt && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="font-mono tabular-nums">
            Swapped {formatCoinAmount(lastReceipt.sent, lastReceipt.from)} {lastReceipt.from} →{' '}
            {formatCoinAmount(lastReceipt.received, lastReceipt.to)} {lastReceipt.to}
          </span>
        </div>
      )}

      <button
        type="submit"
        disabled={Boolean(amountStr.trim() && quote.error)}
        className="w-full rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45 transition-colors whitespace-nowrap"
      >
        Swap {fromCurrency} to {toCurrency}
      </button>
    </form>
  );
}
