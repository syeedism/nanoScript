import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, HelpCircle, X } from 'lucide-react';
import type { CurrencyCode, WalletBalances } from '../types/platform';
import {
  CURRENCY_LIST,
  CURRENCY_MAP,
  formatDimmedBalance,
  formatUsdValue,
} from '../utils/wallet';
import { CurrencyIcon } from './CurrencyIcon';

interface CurrencyPickerOverlayProps {
  open: boolean;
  activeCurrency: CurrencyCode;
  displayInUsd: boolean;
  hiddenCurrencies: CurrencyCode[];
  walletBalances: WalletBalances;
  onSelect: (code: CurrencyCode) => void;
  onToggleUsd: () => void;
  onToggleHidden: (code: CurrencyCode) => void;
  onClose: () => void;
}

export function CurrencyPickerOverlay({
  open,
  activeCurrency,
  displayInUsd,
  hiddenCurrencies,
  walletBalances,
  onSelect,
  onToggleUsd,
  onToggleHidden,
  onClose,
}: CurrencyPickerOverlayProps) {
  const [search, setSearch] = useState('');
  const [manageMode, setManageMode] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setManageMode(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = search.trim().toLowerCase();
  const list = CURRENCY_LIST.filter((c) => {
    if (!manageMode && hiddenCurrencies.includes(c.code) && c.code !== activeCurrency) return false;
    if (!q) return true;
    return c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
  });

  const activeCfg = CURRENCY_MAP[activeCurrency];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-center sm:items-start sm:pt-16"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Select currency"
    >
      <div
        className="flex h-auto max-h-[82vh] w-full max-w-[440px] flex-col bg-[#1d1f24] sm:rounded-2xl border-b sm:border border-border-subtle shadow-2xl overflow-hidden mt-14 sm:mt-0 self-start"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search bar */}
        <div className="p-3.5 pb-2.5 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search currency..."
              aria-label="Search currency"
              className="w-full rounded-xl bg-surface-sunken py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-ink-muted border border-white/5 focus:border-[#56b915] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => (manageMode ? setManageMode(false) : onClose())}
            aria-label={manageMode ? 'Done managing coins' : 'Close currency picker'}
            className="rounded-xl p-2.5 text-ink-secondary hover:bg-surface-hover hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Coin list */}
        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
          {list.map((cfg) => {
            const bal = walletBalances[cfg.code] || 0;
            const split = formatDimmedBalance(bal, cfg.code);
            const selected = cfg.code === activeCurrency;
            const isHidden = hiddenCurrencies.includes(cfg.code);

            return (
              <button
                key={cfg.code}
                type="button"
                onClick={() => {
                  if (manageMode) {
                    onToggleHidden(cfg.code);
                  } else {
                    onSelect(cfg.code);
                    onClose();
                  }
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left transition-colors ${
                  selected && !manageMode
                    ? 'border border-[#56b915] bg-[#212921]'
                    : 'border border-transparent hover:bg-surface-hover/70'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <CurrencyIcon code={cfg.code} size={28} />
                  <span className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                    {cfg.code}
                    {cfg.code === 'NND' && <HelpCircle className="h-3.5 w-3.5 text-[#56b915]" />}
                  </span>
                </span>

                {manageMode ? (
                  <span className={`text-xs font-semibold ${isHidden ? 'text-ink-muted' : 'text-[#5ec916]'}`}>
                    {cfg.code === activeCurrency ? 'Active' : isHidden ? 'Hidden' : 'Visible'}
                  </span>
                ) : displayInUsd ? (
                  <span className="font-mono text-sm font-semibold tabular-nums text-white">
                    {formatUsdValue(bal * cfg.usdRate)}
                  </span>
                ) : (
                  <span className="font-mono text-sm tabular-nums">
                    <span className="font-semibold text-white">{split.main}</span>
                    <span className="text-ink-muted/70">{split.muted}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Sticky Bar — Screenshot 7 */}
        <div className="shrink-0 flex items-center justify-between gap-3 bg-[#17191d] px-4 py-3.5 border-t border-white/5">
          <button
            type="button"
            onClick={() => setManageMode((m) => !m)}
            className="btn-ng-purple inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{manageMode ? 'Done' : 'Manage List'}</span>
          </button>

          <div className="text-right text-[11px] space-y-1">
            <p className="text-ink-secondary font-mono tabular-nums">
              {activeCfg.code} Price: <span className="text-[#5ec916] font-semibold">${activeCfg.usdRate.toFixed(activeCfg.usdRate < 0.05 ? 4 : 6)}</span>
            </p>
            <label className="inline-flex items-center gap-2 text-ink-secondary cursor-pointer">
              <span>View in USD</span>
              <button
                type="button"
                role="switch"
                aria-checked={displayInUsd}
                onClick={onToggleUsd}
                className={`relative h-5 w-9 rounded-full transition-colors ${
                  displayInUsd ? 'bg-[#56b915]' : 'bg-[#363a43]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                    displayInUsd ? 'left-[18px]' : 'left-0.5'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
