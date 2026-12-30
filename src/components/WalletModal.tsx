import { useEffect, useMemo, useState } from 'react';
import {
  X,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Wallet as WalletIcon,
  ArrowLeftRight,
  Landmark,
  ReceiptText,
  HelpCircle,
  ShieldCheck,
  CircleDollarSign,
} from 'lucide-react';
import type { CurrencyCode, DepositNetwork, WalletBalances } from '../types/platform';
import {
  CURRENCY_LIST,
  CURRENCY_MAP,
  SWAP_FEE_RATE,
  buildSwapQuote,
  formatCoinAmount,
  getDemoDepositAddress,
  roundToDecimals,
} from '../utils/wallet';
import { CurrencyIcon } from './CurrencyIcon';
import { QrCodeBox } from './QrCodeBox';

export type WalletTab = 'deposit' | 'withdraw' | 'swap' | 'vault';

interface WalletModalProps {
  open: boolean;
  initialTab?: WalletTab;
  activeCurrency: CurrencyCode;
  walletBalances: WalletBalances;
  vaultBalances: WalletBalances;
  twoFactorEnabled: boolean;
  onClose: () => void;
  onOpenTransactions: () => void;
  onToggleTwoFactor: () => void;
  onDeposit: (currency: CurrencyCode, amount: number, note?: string) => { ok: boolean; error?: string };
  onWithdraw: (currency: CurrencyCode, amount: number, address: string) => { ok: boolean; error?: string };
  onTransferVault: (currency: CurrencyCode, amount: number, dir: 'lock' | 'unlock') => { ok: boolean; error?: string };
  onSwap: (from: CurrencyCode, to: CurrencyCode, amount: number) => { ok: boolean; error?: string };
}

export function WalletModal({
  open,
  initialTab = 'deposit',
  activeCurrency,
  walletBalances,
  vaultBalances,
  twoFactorEnabled,
  onClose,
  onOpenTransactions,
  onToggleTwoFactor,
  onDeposit,
  onWithdraw,
  onTransferVault,
  onSwap,
}: WalletModalProps) {
  const [tab, setTab] = useState<WalletTab>(initialTab);

  // Deposit state
  const [depositCoin, setDepositCoin] = useState<CurrencyCode>(activeCurrency);
  const [network, setNetwork] = useState<DepositNetwork>('ERC20');
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [faucetAmount, setFaucetAmount] = useState('');

  // Withdraw state
  const [withdrawCoin, setWithdrawCoin] = useState<CurrencyCode>(activeCurrency);
  const [withdrawAddr, setWithdrawAddr] = useState('');
  const [withdrawAmt, setWithdrawAmt] = useState('');

  // Swap state
  const [swapMode, setSwapMode] = useState<'swap' | 'altcoin'>('swap');
  const [fromCoin, setFromCoin] = useState<CurrencyCode>(activeCurrency);
  const [toCoin, setToCoin] = useState<CurrencyCode>(activeCurrency === 'BTC' ? 'USDT' : 'BTC');
  const [swapAmtStr, setSwapAmtStr] = useState('');

  // Vault state
  const [vaultMode, setVaultMode] = useState<'in' | 'out'>('in');
  const [vaultCoin, setVaultCoin] = useState<CurrencyCode>(activeCurrency);
  const [vaultAmtStr, setVaultAmtStr] = useState('');
  const [showRules, setShowRules] = useState(false);

  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setDepositCoin(activeCurrency);
    setWithdrawCoin(activeCurrency);
    setFromCoin(activeCurrency);
    setToCoin(activeCurrency === 'BTC' ? 'USDT' : 'BTC');
    setVaultCoin(activeCurrency);
    setNetwork(CURRENCY_MAP[activeCurrency].networks[0] || 'ERC20');
    setError('');
    setShowRules(false);
  }, [open, initialTab, activeCurrency]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const depositCfg = CURRENCY_MAP[depositCoin];
  const activeNetwork = depositCfg.networks.includes(network) ? network : depositCfg.networks[0];
  const depositAddress = getDemoDepositAddress(depositCoin, activeNetwork);
  const shortAddress = `${depositAddress.slice(0, 4)}...${depositAddress.slice(-5)}`;

  const fromBal = walletBalances[fromCoin] || 0;
  const parsedSwap = swapAmtStr.trim() === '' ? NaN : Number(swapAmtStr);
  const swapQuote = useMemo(
    () => buildSwapQuote(fromCoin, toCoin, parsedSwap, fromBal, SWAP_FEE_RATE),
    [fromCoin, toCoin, parsedSwap, fromBal],
  );

  if (!open) return null;

  const handleCopyAddr = async () => {
    try {
      await navigator.clipboard.writeText(depositAddress);
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 1600);
    } catch {
      setCopiedAddr(false);
    }
  };

  const handleDepositCredit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = faucetAmount.trim() ? Number(faucetAmount) : depositCfg.faucetPreset;
    const res = onDeposit(depositCoin, num, `Demo ${activeNetwork} deposit credit`);
    if (!res.ok) setError(res.error || 'Deposit failed.');
    else {
      setError('');
      setFaucetAmount('');
    }
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onWithdraw(withdrawCoin, Number(withdrawAmt), withdrawAddr);
    if (!res.ok) setError(res.error || 'Withdrawal failed.');
    else {
      setError('');
      setWithdrawAmt('');
      setWithdrawAddr('');
    }
  };

  const handleSwapSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (swapQuote.error) {
      setError(swapQuote.error);
      return;
    }
    const res = onSwap(fromCoin, toCoin, parsedSwap);
    if (!res.ok) setError(res.error || 'Swap failed.');
    else {
      setError('');
      setSwapAmtStr('');
    }
  };

  const handleVaultSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dir = vaultMode === 'in' ? 'lock' : 'unlock';
    const res = onTransferVault(vaultCoin, Number(vaultAmtStr), dir);
    if (!res.ok) setError(res.error || 'Transfer failed.');
    else {
      setError('');
      setVaultAmtStr('');
    }
  };

  const vaultSourceBal =
    vaultMode === 'in' ? walletBalances[vaultCoin] || 0 : vaultBalances[vaultCoin] || 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ng-wallet-title"
      onClick={onClose}
    >
      <div
        className="flex h-[100dvh] w-full flex-col bg-[#1a1c20] text-ink-primary sm:h-auto sm:max-h-[92vh] sm:max-w-[440px] sm:rounded-2xl sm:border sm:border-border-subtle shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Wallet Header (matching Screenshots 1, 2, 3) */}
        <div className="flex h-14 shrink-0 items-center justify-between px-4 bg-[#202227] border-b border-white/5">
          <h2 id="ng-wallet-title" className="font-display text-lg font-bold text-white">
            Wallet
          </h2>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTransactions();
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-white transition-colors whitespace-nowrap"
            >
              <ReceiptText className="h-4 w-4" />
              <span>Transactions</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close wallet"
              className="rounded-lg p-1 text-ink-secondary hover:bg-surface-hover hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
          {/* DEPOSIT TAB — Screenshot 2 */}
          {tab === 'deposit' && (
            <div className="rounded-2xl bg-[#22252b] p-4 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-ink-secondary">Deposit Currency</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTransactions();
                    }}
                    className="text-ink-secondary hover:text-white"
                  >
                    Record
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-surface-sunken px-3.5 py-3 border border-white/5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CurrencyIcon code={depositCoin} size={28} />
                    <label htmlFor="dep-coin-sel" className="sr-only">Deposit currency</label>
                    <select
                      id="dep-coin-sel"
                      value={depositCoin}
                      onChange={(e) => {
                        const c = e.target.value as CurrencyCode;
                        setDepositCoin(c);
                        setNetwork(CURRENCY_MAP[c].networks[0]);
                      }}
                      className="bg-transparent text-base font-bold text-white focus:outline-none cursor-pointer"
                    >
                      {CURRENCY_LIST.map((c) => (
                        <option key={c.code} value={c.code} className="bg-[#22252b] text-white">
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs">
                    <span className="block text-ink-muted font-sans">Balance :</span>
                    <span className="block text-sm font-semibold text-white">
                      {formatCoinAmount(walletBalances[depositCoin] || 0, depositCoin)}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs text-ink-secondary mb-2">Choose Network</p>
                <div className="flex flex-wrap gap-2">
                  {depositCfg.networks.map((net) => {
                    const active = net === activeNetwork;
                    return (
                      <button
                        key={net}
                        type="button"
                        onClick={() => setNetwork(net)}
                        className={`rounded-full px-5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'border border-[#56b915] bg-[#243222] text-white'
                            : 'border border-white/5 bg-[#1b1d22] text-ink-secondary hover:text-white'
                        }`}
                      >
                        {net}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-ink-secondary">Deposit Address</span>
                  <span className="font-mono text-ink-muted">{shortAddress}</span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-sunken px-3.5 py-3 border border-white/5">
                  <span className="font-mono text-xs text-white truncate select-all">
                    {depositAddress}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAddr}
                    aria-label="Copy deposit address"
                    className="shrink-0 rounded-lg p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-white transition-colors"
                  >
                    {copiedAddr ? <Check className="h-4 w-4 text-lime-400" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="py-2 flex justify-center">
                <QrCodeBox value={depositAddress} size={156} />
              </div>

              {/* Demo notice + Faucet top-up */}
              <form onSubmit={handleDepositCredit} className="rounded-xl bg-[#1a1c21] border border-white/5 p-3.5 space-y-3">
                <p className="text-[11px] leading-relaxed text-ink-secondary">
                  <span className="font-semibold text-[#5ec916]">NOTICE:</span> Demo wallet mode. Top up local {depositCoin} credits below to test Swap, Vault Pro, and Game Ports.
                </p>
                <div className="flex items-center gap-2">
                  <label htmlFor="wm-dep-amt" className="sr-only">Deposit demo amount</label>
                  <input
                    id="wm-dep-amt"
                    type="number"
                    step="any"
                    min="0"
                    placeholder={`+${depositCfg.faucetPreset}`}
                    value={faucetAmount}
                    onChange={(e) => setFaucetAmount(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg bg-[#14161a] px-3 py-2 font-mono text-sm tabular-nums text-white placeholder:text-ink-muted border border-white/5 focus:border-[#56b915] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="btn-ng-green rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    Deposit Demo {depositCoin}
                  </button>
                </div>
                {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
              </form>
            </div>
          )}

          {/* WITHDRAW TAB */}
          {tab === 'withdraw' && (
            <form onSubmit={handleWithdrawSubmit} className="rounded-2xl bg-[#22252b] p-4 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-ink-secondary">Withdraw Currency</span>
                  <span className="font-mono text-ink-muted">
                    Balance: {formatCoinAmount(walletBalances[withdrawCoin] || 0, withdrawCoin)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-surface-sunken px-3.5 py-3 border border-white/5">
                  <div className="flex items-center gap-2.5">
                    <CurrencyIcon code={withdrawCoin} size={26} />
                    <label htmlFor="wd-coin-sel" className="sr-only">Withdraw currency</label>
                    <select
                      id="wd-coin-sel"
                      value={withdrawCoin}
                      onChange={(e) => setWithdrawCoin(e.target.value as CurrencyCode)}
                      className="bg-transparent text-base font-bold text-white focus:outline-none cursor-pointer"
                    >
                      {CURRENCY_LIST.map((c) => (
                        <option key={c.code} value={c.code} className="bg-[#22252b] text-white">
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <ChevronRight className="h-4 w-4 text-ink-muted" />
                </div>
              </div>

              <div>
                <label htmlFor="wm-wd-addr" className="block text-xs text-ink-secondary mb-2">
                  Withdrawal Address (simulated)
                </label>
                <input
                  id="wm-wd-addr"
                  type="text"
                  placeholder="Enter demo wallet address..."
                  value={withdrawAddr}
                  onChange={(e) => setWithdrawAddr(e.target.value)}
                  className="w-full rounded-xl bg-surface-sunken px-3.5 py-3 font-mono text-xs text-white placeholder:text-ink-muted border border-white/5 focus:border-[#56b915] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="wm-wd-amt" className="text-ink-secondary">Withdraw Amount</label>
                  <button
                    type="button"
                    onClick={() => setWithdrawAmt(String(walletBalances[withdrawCoin] || 0))}
                    className="text-lime-400 hover:underline font-mono"
                  >
                    Max: {formatCoinAmount(walletBalances[withdrawCoin] || 0, withdrawCoin)}
                  </button>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-surface-sunken px-3.5 py-2.5 border border-white/5">
                  <input
                    id="wm-wd-amt"
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0.00"
                    value={withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    className="min-w-0 flex-1 bg-transparent font-mono text-lg tabular-nums text-white placeholder:text-ink-muted focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setWithdrawAmt(String(walletBalances[withdrawCoin] || 0))}
                    className="rounded-lg bg-[#2c3038] px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-white"
                  >
                    Max
                  </button>
                </div>
              </div>

              {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}

              <button
                type="submit"
                className="btn-ng-green w-full rounded-full py-3.5 text-sm font-bold"
              >
                Confirm Withdraw
              </button>
            </form>
          )}

          {/* NGSWAP TAB — Screenshot 1 */}
          {tab === 'swap' && (
            <form onSubmit={handleSwapSubmit} className="rounded-2xl bg-[#22252b] p-4 space-y-4">
              {/* Swap / From Altcoin segmented pill */}
              <div className="mx-auto flex w-full max-w-[290px] rounded-full bg-[#30343c] p-1">
                <button
                  type="button"
                  onClick={() => setSwapMode('swap')}
                  className={`flex-1 rounded-full py-2 text-xs font-bold transition-all ${
                    swapMode === 'swap' ? 'tab-ng-green-active' : 'text-ink-secondary hover:text-white'
                  }`}
                >
                  Swap
                </button>
                <button
                  type="button"
                  onClick={() => setSwapMode('altcoin')}
                  className={`flex-1 rounded-full py-2 text-xs font-bold transition-all ${
                    swapMode === 'altcoin' ? 'tab-ng-green-active' : 'text-ink-secondary hover:text-white'
                  }`}
                >
                  From Altcoin
                </button>
              </div>

              {/* You Send */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2 gap-2">
                  <span className="text-ink-secondary">You Send</span>
                  <span className="font-mono text-[11px] tabular-nums truncate">
                    <span className="text-ink-muted">Min: {CURRENCY_MAP[fromCoin].minSwapAmount}</span>
                    <span className="ml-2 text-ink-muted">Balance: </span>
                    <span className={fromBal < CURRENCY_MAP[fromCoin].minSwapAmount ? 'text-rose-400' : 'text-ink-primary'}>
                      {formatCoinAmount(fromBal, fromCoin)}
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-surface-sunken px-3 py-2.5 border border-white/5">
                  <label htmlFor="ng-swap-send" className="sr-only">Amount to send</label>
                  <input
                    id="ng-swap-send"
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0.00"
                    value={swapAmtStr}
                    onChange={(e) => {
                      setSwapAmtStr(e.target.value);
                      setError('');
                    }}
                    className="min-w-0 flex-1 bg-transparent font-mono text-base font-medium tabular-nums text-white placeholder:text-ink-muted focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSwapAmtStr(String(roundToDecimals(fromBal, CURRENCY_MAP[fromCoin].decimals)));
                      setError('');
                    }}
                    className="rounded-lg bg-[#2c3038] px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-white shrink-0"
                  >
                    Max
                  </button>
                  <span className="h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <CurrencyIcon code={fromCoin} size={22} />
                    <label htmlFor="ng-swap-from-cur" className="sr-only">Source currency</label>
                    <select
                      id="ng-swap-from-cur"
                      value={fromCoin}
                      onChange={(e) => {
                        const c = e.target.value as CurrencyCode;
                        if (c === toCoin) setToCoin(fromCoin);
                        setFromCoin(c);
                      }}
                      className="bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer"
                    >
                      {CURRENCY_LIST.map((c) => (
                        <option key={c.code} value={c.code} className="bg-[#22252b] text-white">
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="mt-1.5 font-mono text-[11px] tabular-nums text-ink-muted">
                  1 {fromCoin} ≈ {swapQuote.exchangeRate < 0.001 ? swapQuote.exchangeRate.toFixed(8) : formatCoinAmount(swapQuote.exchangeRate, toCoin)} {toCoin}
                </p>
              </div>

              {/* Flip Button */}
              <div className="flex justify-center -my-1">
                <button
                  type="button"
                  onClick={() => {
                    setFromCoin(toCoin);
                    setToCoin(fromCoin);
                    setSwapAmtStr('');
                    setError('');
                  }}
                  aria-label="Flip swap direction"
                  className="rounded-full p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-white transition-colors"
                >
                  <ChevronDown className="h-5 w-5" />
                </button>
              </div>

              {/* You get Approximately */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                    You get Approximately
                    <span className="h-3 w-3 rounded-full border-2 border-[#56b915]" aria-hidden="true" />
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTransactions();
                    }}
                    className="text-ink-secondary hover:text-white"
                  >
                    Record
                  </button>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-surface-sunken px-3 py-3 border border-white/5">
                  <div className="min-w-0 flex-1 font-mono text-base font-medium tabular-nums text-white truncate">
                    {swapQuote.netToAmount > 0 ? swapQuote.netToAmount : '0.00'}
                  </div>
                  <span className="h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <CurrencyIcon code={toCoin} size={22} />
                    <label htmlFor="ng-swap-to-cur" className="sr-only">Target currency</label>
                    <select
                      id="ng-swap-to-cur"
                      value={toCoin}
                      onChange={(e) => {
                        const c = e.target.value as CurrencyCode;
                        if (c === fromCoin) setFromCoin(toCoin);
                        setToCoin(c);
                      }}
                      className="bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer"
                    >
                      {CURRENCY_LIST.map((c) => (
                        <option key={c.code} value={c.code} className="bg-[#22252b] text-white">
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Estimated Time + Fee Box */}
              <div className="rounded-xl border border-white/8 bg-[#1e2025] px-4 py-3 text-xs space-y-1.5">
                <p>
                  <span className="text-ink-muted">Estimated Time* </span>
                  <span className="font-semibold text-white">Seconds</span>
                </p>
                <p className="font-mono tabular-nums">
                  <span className="font-sans text-ink-muted">Swap fee: </span>
                  <span className="text-white">
                    {swapQuote.feeAmountInUsd > 0 ? swapQuote.feeAmountInUsd.toFixed(6) : '0.00'}
                  </span>
                  <span className="text-ink-muted"> USD (0.20%)</span>
                </p>
              </div>

              {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}

              <button
                type="submit"
                className="btn-ng-green w-full rounded-full py-3.5 text-sm font-bold"
              >
                Swap Now
              </button>
            </form>
          )}

          {/* VAULT PRO TAB — Screenshot 3 */}
          {tab === 'vault' && (
            <form onSubmit={handleVaultSubmit} className="space-y-4">
              <div className="flex items-center justify-between px-1 text-xs">
                <span className="font-semibold text-white">
                  Annual Percentage Rate <span className="text-[#5ec916] font-bold ml-1">5%</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowRules((r) => !r)}
                  className="inline-flex items-center gap-1 text-ink-secondary hover:text-white"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[#5ec916]" />
                  <span>Security Rules</span>
                </button>
              </div>

              {showRules && (
                <div className="rounded-xl border border-white/8 bg-[#22252b] p-3.5 text-xs text-ink-secondary leading-relaxed">
                  Credits transferred into Vault Pro are separated from your active wagering wallet balance so connected game ports cannot debit them. Demo APR is informational only.
                </div>
              )}

              <div className="rounded-2xl bg-[#22252b] p-4 space-y-5">
                <div className="mx-auto flex w-full max-w-[290px] rounded-full bg-[#30343c] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setVaultMode('in');
                      setError('');
                    }}
                    className={`flex-1 rounded-full py-2 text-xs font-bold transition-all ${
                      vaultMode === 'in' ? 'tab-ng-green-active' : 'text-ink-secondary hover:text-white'
                    }`}
                  >
                    Transfer In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVaultMode('out');
                      setError('');
                    }}
                    className={`flex-1 rounded-full py-2 text-xs font-bold transition-all ${
                      vaultMode === 'out' ? 'tab-ng-green-active' : 'text-ink-secondary hover:text-white'
                    }`}
                  >
                    Transfer Out
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="text-ink-secondary">You Send</span>
                    <span className="font-mono tabular-nums text-ink-muted">
                      {vaultMode === 'in' ? 'Wallet Balance: ' : 'Vault Balance: '}
                      <span className="text-white">{formatCoinAmount(vaultSourceBal, vaultCoin)}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-surface-sunken px-3 py-2.5 border border-white/5">
                    <label htmlFor="ng-vault-amt" className="sr-only">Vault transfer amount</label>
                    <input
                      id="ng-vault-amt"
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0"
                      value={vaultAmtStr}
                      onChange={(e) => {
                        setVaultAmtStr(e.target.value);
                        setError('');
                      }}
                      className="min-w-0 flex-1 bg-transparent font-mono text-base font-medium tabular-nums text-white placeholder:text-ink-muted focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setVaultAmtStr(String(vaultSourceBal))}
                      className="rounded-lg bg-[#2c3038] px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-white shrink-0"
                    >
                      Max
                    </button>
                    <span className="h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <CurrencyIcon code={vaultCoin} size={22} />
                      <label htmlFor="ng-vault-cur" className="sr-only">Vault currency</label>
                      <select
                        id="ng-vault-cur"
                        value={vaultCoin}
                        onChange={(e) => setVaultCoin(e.target.value as CurrencyCode)}
                        className="bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer"
                      >
                        {CURRENCY_LIST.map((c) => (
                          <option key={c.code} value={c.code} className="bg-[#22252b] text-white">
                            {c.code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}

                <button
                  type="submit"
                  className="btn-ng-green w-full rounded-full py-3.5 text-sm font-bold"
                >
                  {vaultMode === 'in' ? 'Transfer to Vault Pro' : 'Transfer Out from Vault Pro'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 2FA Strip pinned above bottom bar (Screenshots 1, 2, 3) */}
        <div className="shrink-0 bg-[#1a1c20] px-3.5 pt-2 pb-2">
          <div className="flex items-center justify-between gap-3 rounded-full bg-[#22252b] pl-5 pr-1 py-1">
            <span className="text-xs leading-tight text-ink-secondary flex items-center gap-2">
              {twoFactorEnabled && <ShieldCheck className="h-4 w-4 text-[#5ec916] shrink-0" />}
              <span>
                Your 2FA currently is{' '}
                <strong className={twoFactorEnabled ? 'text-[#5ec916]' : 'text-ink-primary'}>
                  {twoFactorEnabled ? 'Enabled' : 'Disabled'}
                </strong>
              </span>
            </span>
            <button
              type="button"
              onClick={onToggleTwoFactor}
              className="btn-ng-purple rounded-full px-5 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
            >
              {twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
            </button>
          </div>
        </div>

        {/* Bottom 4-Tab Bar (Screenshots 1, 2, 3) */}
        <nav aria-label="Wallet tabs" className="shrink-0 grid grid-cols-4 gap-1 bg-[#22252b] px-2 py-2 border-t border-white/5">
          {([
            { id: 'deposit', label: 'Deposit', icon: WalletIcon },
            { id: 'withdraw', label: 'Withdraw', icon: CircleDollarSign },
            { id: 'swap', label: 'NGSwap', icon: ArrowLeftRight },
            { id: 'vault', label: 'Vault Pro', icon: Landmark },
          ] as Array<{ id: WalletTab; label: string; icon: typeof WalletIcon }>).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError('');
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition-all ${
                  active ? 'nav-ng-green-tile' : 'text-ink-muted hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
