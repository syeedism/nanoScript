import type {
  CurrencyCode,
  CurrencyConfig,
  DepositNetwork,
  LedgerEntry,
  LedgerEntryType,
  SwapQuote,
  WalletBalances,
} from '../types/platform';

export const SWAP_FEE_RATE = 0.002;
export const DEFAULT_SLIPPAGE_TOLERANCE = 0.005;

export const CURRENCY_LIST: CurrencyConfig[] = [
  {
    code: 'NND',
    name: 'NanoDollar',
    network: 'Demo NND',
    networks: ['ERC20', 'BEP20', 'TRC20'],
    decimals: 6,
    usdRate: 1.0,
    accentColor: '#7c3aed',
    faucetPreset: 100,
    minSwapAmount: 0.1,
  },
  {
    code: 'USDT',
    name: 'Tether USD',
    network: 'ERC20',
    networks: ['ERC20', 'BEP20', 'TRC20'],
    decimals: 6,
    usdRate: 1.0,
    accentColor: '#26a17b',
    faucetPreset: 500,
    minSwapAmount: 10,
  },
  {
    code: 'CUB',
    name: 'CUB Token',
    network: 'Demo CUB',
    networks: ['BEP20', 'ERC20'],
    decimals: 3,
    usdRate: 0.0012,
    accentColor: '#1f2329',
    faucetPreset: 10000,
    minSwapAmount: 100,
  },
  {
    code: 'BTC',
    name: 'Bitcoin',
    network: 'BTC',
    networks: ['ERC20', 'BEP20'],
    decimals: 8,
    usdRate: 94200.0,
    accentColor: '#f7931a',
    faucetPreset: 0.005,
    minSwapAmount: 0.0001,
  },
  {
    code: 'NANO',
    name: 'Nano',
    network: 'XNO',
    networks: ['TRC20', 'BEP20'],
    decimals: 6,
    usdRate: 1.48,
    accentColor: '#209ce9',
    faucetPreset: 250,
    minSwapAmount: 0.5,
  },
  {
    code: 'ETH',
    name: 'Ethereum',
    network: 'ERC20',
    networks: ['ERC20', 'BEP20'],
    decimals: 8,
    usdRate: 3420.0,
    accentColor: '#627eea',
    faucetPreset: 0.15,
    minSwapAmount: 0.001,
  },
  {
    code: 'TRX',
    name: 'Tron',
    network: 'TRC20',
    networks: ['TRC20', 'BEP20'],
    decimals: 4,
    usdRate: 0.25,
    accentColor: '#ef0027',
    faucetPreset: 500,
    minSwapAmount: 10,
  },
  {
    code: 'DOGE',
    name: 'Dogecoin',
    network: 'DOGE',
    networks: ['BEP20', 'ERC20'],
    decimals: 4,
    usdRate: 0.34,
    accentColor: '#c2a633',
    faucetPreset: 1000,
    minSwapAmount: 10,
  },
  {
    code: 'LTC',
    name: 'Litecoin',
    network: 'LTC',
    networks: ['BEP20', 'ERC20'],
    decimals: 6,
    usdRate: 108.4,
    accentColor: '#cbd5e1',
    faucetPreset: 5,
    minSwapAmount: 0.01,
  },
  {
    code: 'BAN',
    name: 'Banano',
    network: 'BAN',
    networks: ['BEP20', 'ERC20'],
    decimals: 2,
    usdRate: 0.0054,
    accentColor: '#fbdd11',
    faucetPreset: 5000,
    minSwapAmount: 50,
  },
  {
    code: 'SOL',
    name: 'Solana',
    network: 'SPL',
    networks: ['ERC20', 'BEP20'],
    decimals: 5,
    usdRate: 214.5,
    accentColor: '#14f195',
    faucetPreset: 2.5,
    minSwapAmount: 0.01,
  },
];

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyConfig> = CURRENCY_LIST.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CurrencyCode, CurrencyConfig>,
);

export function getDemoDepositAddress(currency: CurrencyCode, network: DepositNetwork): string {
  const seed = `${currency}_${network}`;
  const hexMap: Record<string, string> = {
    ERC20: `0xD4ba0C915eaAc8fF7bE64417eB6D046d8f`,
    BEP20: `0x9B42c118fAe029d3b4E720a51C6f8D3d14`,
    TRC20: `T9xR8k2mNpL7vQ4sW1yZ6bF3dH5cG8jE2a`,
  };
  const suffix = Array.from(seed)
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) & 0xffffff, 7)
    .toString(16)
    .padStart(6, '0');
  if (network === 'TRC20') {
    return `${hexMap.TRC20.slice(0, 28)}${suffix}`;
  }
  return `${hexMap[network]}${suffix}`;
}

export function createInitialWalletBalances(): WalletBalances {
  return {
    NND: 0.00585,
    USDT: 1250.0,
    CUB: 110061,
    BTC: 0.0125,
    NANO: 420.0,
    ETH: 0.25,
    TRX: 850.0,
    DOGE: 1800.0,
    LTC: 4.0,
    BAN: 12500.0,
    SOL: 3.5,
  };
}

export function createInitialVaultBalances(): WalletBalances {
  return {
    NND: 0,
    USDT: 500.0,
    CUB: 0,
    BTC: 0.005,
    NANO: 150.0,
    ETH: 0,
    TRX: 0,
    DOGE: 0,
    LTC: 0,
    BAN: 0,
    SOL: 0,
  };
}

export function roundToDecimals(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function clampZero(value: number, decimals: number): number {
  const rounded = roundToDecimals(value, decimals);
  return rounded <= 1e-12 ? 0 : rounded;
}

export function formatCoinAmount(amount: number, currency: CurrencyCode, compact = false): string {
  const cfg = CURRENCY_MAP[currency];
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const maxDigits = compact ? Math.min(cfg.decimals, cfg.decimals >= 6 ? 6 : 2) : cfg.decimals;
  return safeAmount.toLocaleString('en-US', {
    minimumFractionDigits: compact ? 2 : Math.min(cfg.decimals, 4),
    maximumFractionDigits: maxDigits,
  });
}

/**
 * Splits a fixed-decimal balance into bright significant digits + dimmed trailing zeros
 * matching the nanogames.io balance display style (e.g. "0.019383" + "00").
 */
export function formatDimmedBalance(
  amount: number,
  currency: CurrencyCode,
): { main: string; muted: string } {
  const cfg = CURRENCY_MAP[currency];
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const displayDecimals = Math.min(Math.max(cfg.decimals, 3), 8);
  const fixed = safe.toFixed(displayDecimals);
  if (safe === 0) {
    const [intPart, decPart] = fixed.split('.');
    return { main: `${intPart}.`, muted: decPart || '' };
  }
  const match = fixed.match(/^(.*?)(\.?0+)$/);
  if (!match) {
    return { main: fixed, muted: '' };
  }
  if (match[2].startsWith('.')) {
    return { main: `${match[1]}.`, muted: match[2].slice(1) };
  }
  return { main: match[1], muted: match[2] };
}

export function formatUsdValue(usd: number): string {
  const safe = Number.isFinite(usd) ? usd : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}$${Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function coinToUsd(amount: number, currency: CurrencyCode): number {
  const cfg = CURRENCY_MAP[currency];
  return roundToDecimals(amount * cfg.usdRate, 2);
}

export function calculatePortfolioUsd(balances: WalletBalances): number {
  let total = 0;
  for (const cfg of CURRENCY_LIST) {
    total += (balances[cfg.code] || 0) * cfg.usdRate;
  }
  return roundToDecimals(total, 2);
}

export function createDeterministicTxHash(prefix = 'nv'): string {
  const chars = '0123456789abcdef';
  let body = '';
  const bytes = new Uint8Array(12);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  for (const b of bytes) {
    body += chars[b >> 4] + chars[b & 0x0f];
  }
  return `${prefix}_${body}`;
}

export function createEntryId(): string {
  return `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function buildSwapQuote(
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  rawAmount: number,
  availableBalance: number,
  feeRate: number = SWAP_FEE_RATE,
  slippageTolerance: number = DEFAULT_SLIPPAGE_TOLERANCE,
): SwapQuote {
  const fromCfg = CURRENCY_MAP[fromCurrency];
  const toCfg = CURRENCY_MAP[toCurrency];
  const exchangeRate = fromCfg.usdRate / toCfg.usdRate;

  const baseQuote: SwapQuote = {
    fromCurrency,
    toCurrency,
    fromAmount: Number.isFinite(rawAmount) ? rawAmount : 0,
    grossToAmount: 0,
    feeRate,
    feeAmountInTo: 0,
    feeAmountInUsd: 0,
    netToAmount: 0,
    exchangeRate,
    effectiveRate: exchangeRate * (1 - feeRate),
    minReceived: 0,
    fromUsdValue: 0,
    toUsdValue: 0,
  };

  if (fromCurrency === toCurrency) {
    return { ...baseQuote, error: 'Select two different currencies to swap.' };
  }
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
    return { ...baseQuote, error: 'Enter an amount greater than 0.' };
  }
  if (rawAmount < fromCfg.minSwapAmount) {
    return {
      ...baseQuote,
      error: `Minimum swap is ${fromCfg.minSwapAmount} ${fromCurrency}.`,
    };
  }
  if (rawAmount > availableBalance + 1e-12) {
    return {
      ...baseQuote,
      error: `Insufficient ${fromCurrency} balance (${formatCoinAmount(availableBalance, fromCurrency)} available).`,
    };
  }

  const fromUsdValue = rawAmount * fromCfg.usdRate;
  const grossToAmount = fromUsdValue / toCfg.usdRate;
  const feeAmountInTo = grossToAmount * feeRate;
  const netToAmount = roundToDecimals(grossToAmount - feeAmountInTo, toCfg.decimals);
  const feeAmountInUsd = roundToDecimals(feeAmountInTo * toCfg.usdRate, 6);
  const minReceived = roundToDecimals(netToAmount * (1 - slippageTolerance), toCfg.decimals);
  const toUsdValue = roundToDecimals(netToAmount * toCfg.usdRate, 2);

  if (netToAmount <= 0) {
    return {
      ...baseQuote,
      error: `Amount is too small to yield ${toCurrency} after rounding.`,
    };
  }

  return {
    ...baseQuote,
    grossToAmount: roundToDecimals(grossToAmount, toCfg.decimals),
    feeAmountInTo: roundToDecimals(feeAmountInTo, toCfg.decimals),
    feeAmountInUsd,
    netToAmount,
    minReceived,
    fromUsdValue: roundToDecimals(fromUsdValue, 2),
    toUsdValue,
  };
}

export interface WalletMutationResult {
  ok: boolean;
  error?: string;
  walletBalances: WalletBalances;
  vaultBalances: WalletBalances;
  entries: LedgerEntry[];
}

export function applyDeposit(
  walletBalances: WalletBalances,
  vaultBalances: WalletBalances,
  currency: CurrencyCode,
  amount: number,
  note = 'Demo credit faucet deposit',
  timestamp = new Date().toISOString(),
): WalletMutationResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Deposit amount must be greater than zero.', walletBalances, vaultBalances, entries: [] };
  }
  const cfg = CURRENCY_MAP[currency];
  const rounded = roundToDecimals(amount, cfg.decimals);
  const nextBalance = clampZero((walletBalances[currency] || 0) + rounded, cfg.decimals);

  return {
    ok: true,
    walletBalances: { ...walletBalances, [currency]: nextBalance },
    vaultBalances,
    entries: [
      {
        id: createEntryId(),
        timestamp,
        type: 'deposit',
        currency,
        amount: rounded,
        balanceAfter: nextBalance,
        usdValueAtTx: coinToUsd(rounded, currency),
        note,
        txHash: createDeterministicTxHash('dep'),
      },
    ],
  };
}

export function applyWithdraw(
  walletBalances: WalletBalances,
  vaultBalances: WalletBalances,
  currency: CurrencyCode,
  amount: number,
  destinationAddress: string,
  timestamp = new Date().toISOString(),
): WalletMutationResult {
  const cfg = CURRENCY_MAP[currency];
  const cleanAddr = destinationAddress.trim();
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Withdrawal amount must be greater than zero.', walletBalances, vaultBalances, entries: [] };
  }
  if (cleanAddr.length < 6) {
    return { ok: false, error: 'Enter a valid demo destination address (at least 6 characters).', walletBalances, vaultBalances, entries: [] };
  }
  const rounded = roundToDecimals(amount, cfg.decimals);
  const current = walletBalances[currency] || 0;
  if (rounded > current + 1e-12) {
    return {
      ok: false,
      error: `Insufficient ${currency} balance.`,
      walletBalances,
      vaultBalances,
      entries: [],
    };
  }
  const nextBalance = clampZero(current - rounded, cfg.decimals);
  const shortAddr = `${cleanAddr.slice(0, 8)}...${cleanAddr.slice(-4)}`;

  return {
    ok: true,
    walletBalances: { ...walletBalances, [currency]: nextBalance },
    vaultBalances,
    entries: [
      {
        id: createEntryId(),
        timestamp,
        type: 'withdraw',
        currency,
        amount: -rounded,
        balanceAfter: nextBalance,
        usdValueAtTx: coinToUsd(rounded, currency),
        note: `Demo payout to ${shortAddr}`,
        txHash: createDeterministicTxHash('wd'),
      },
    ],
  };
}

export function applyVaultTransfer(
  walletBalances: WalletBalances,
  vaultBalances: WalletBalances,
  currency: CurrencyCode,
  amount: number,
  direction: 'lock' | 'unlock',
  timestamp = new Date().toISOString(),
): WalletMutationResult {
  const cfg = CURRENCY_MAP[currency];
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Transfer amount must be greater than zero.', walletBalances, vaultBalances, entries: [] };
  }
  const rounded = roundToDecimals(amount, cfg.decimals);
  const source = direction === 'lock' ? walletBalances : vaultBalances;
  const currentSource = source[currency] || 0;
  if (rounded > currentSource + 1e-12) {
    return {
      ok: false,
      error: `Insufficient ${direction === 'lock' ? 'wallet' : 'vault'} ${currency} balance.`,
      walletBalances,
      vaultBalances,
      entries: [],
    };
  }

  const nextWallet = clampZero(
    direction === 'lock' ? walletBalances[currency] - rounded : walletBalances[currency] + rounded,
    cfg.decimals,
  );
  const nextVault = clampZero(
    direction === 'lock' ? vaultBalances[currency] + rounded : vaultBalances[currency] - rounded,
    cfg.decimals,
  );

  return {
    ok: true,
    walletBalances: { ...walletBalances, [currency]: nextWallet },
    vaultBalances: { ...vaultBalances, [currency]: nextVault },
    entries: [
      {
        id: createEntryId(),
        timestamp,
        type: direction === 'lock' ? 'vault_lock' : 'vault_unlock',
        currency,
        amount: direction === 'lock' ? -rounded : rounded,
        balanceAfter: nextWallet,
        usdValueAtTx: coinToUsd(rounded, currency),
        note: direction === 'lock' ? 'Transferred to Vault Pro (5% APR)' : 'Transferred out from Vault Pro',
        txHash: createDeterministicTxHash('vlt'),
      },
    ],
  };
}

export function applySwap(
  walletBalances: WalletBalances,
  vaultBalances: WalletBalances,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  fromAmount: number,
  feeRate: number = SWAP_FEE_RATE,
  timestamp = new Date().toISOString(),
): WalletMutationResult & { quote?: SwapQuote } {
  const quote = buildSwapQuote(
    fromCurrency,
    toCurrency,
    fromAmount,
    walletBalances[fromCurrency] || 0,
    feeRate,
  );
  if (quote.error) {
    return { ok: false, error: quote.error, walletBalances, vaultBalances, entries: [], quote };
  }

  const fromCfg = CURRENCY_MAP[fromCurrency];
  const toCfg = CURRENCY_MAP[toCurrency];
  const nextFrom = clampZero(walletBalances[fromCurrency] - fromAmount, fromCfg.decimals);
  const nextTo = clampZero(walletBalances[toCurrency] + quote.netToAmount, toCfg.decimals);
  const refId = `swp_${Date.now().toString(36)}`;
  const sharedHash = createDeterministicTxHash('swp');

  return {
    ok: true,
    quote,
    walletBalances: {
      ...walletBalances,
      [fromCurrency]: nextFrom,
      [toCurrency]: nextTo,
    },
    vaultBalances,
    entries: [
      {
        id: createEntryId(),
        timestamp,
        type: 'swap_in',
        currency: toCurrency,
        amount: quote.netToAmount,
        balanceAfter: nextTo,
        usdValueAtTx: quote.toUsdValue,
        note: `Swapped from ${formatCoinAmount(fromAmount, fromCurrency)} ${fromCurrency} (${(feeRate * 100).toFixed(2)}% fee)`,
        refId,
        txHash: sharedHash,
      },
      {
        id: createEntryId(),
        timestamp,
        type: 'swap_out',
        currency: fromCurrency,
        amount: -roundToDecimals(fromAmount, fromCfg.decimals),
        balanceAfter: nextFrom,
        usdValueAtTx: quote.fromUsdValue,
        note: `Swapped to ${formatCoinAmount(quote.netToAmount, toCurrency)} ${toCurrency}`,
        refId,
        txHash: sharedHash,
      },
    ],
  };
}

export function applyGameRoundSettlement(
  walletBalances: WalletBalances,
  vaultBalances: WalletBalances,
  currency: CurrencyCode,
  wagerAmount: number,
  payoutAmount: number,
  portId: string,
  noteLabel: string,
  timestamp = new Date().toISOString(),
): WalletMutationResult {
  const cfg = CURRENCY_MAP[currency];
  if (!Number.isFinite(wagerAmount) || wagerAmount <= 0) {
    return { ok: false, error: 'Wager amount must be greater than zero.', walletBalances, vaultBalances, entries: [] };
  }
  const safePayout = Number.isFinite(payoutAmount) && payoutAmount >= 0 ? roundToDecimals(payoutAmount, cfg.decimals) : 0;
  const roundedWager = roundToDecimals(wagerAmount, cfg.decimals);
  const current = walletBalances[currency] || 0;
  if (roundedWager > current + 1e-12) {
    return { ok: false, error: `Insufficient ${currency} balance for wager.`, walletBalances, vaultBalances, entries: [] };
  }

  const afterBet = clampZero(current - roundedWager, cfg.decimals);
  const afterPayout = clampZero(afterBet + safePayout, cfg.decimals);
  const refId = `rnd_${Date.now().toString(36)}`;

  const entries: LedgerEntry[] = [];
  if (safePayout > 0) {
    entries.push({
      id: createEntryId(),
      timestamp,
      type: 'win',
      currency,
      amount: safePayout,
      balanceAfter: afterPayout,
      usdValueAtTx: coinToUsd(safePayout, currency),
      note: `${noteLabel} payout`,
      refId,
      portId,
      txHash: createDeterministicTxHash('win'),
    });
  }
  entries.push({
    id: createEntryId(),
    timestamp,
    type: 'bet',
    currency,
    amount: -roundedWager,
    balanceAfter: afterBet,
    usdValueAtTx: coinToUsd(roundedWager, currency),
    note: `${noteLabel} wager`,
    refId,
    portId,
    txHash: createDeterministicTxHash('bet'),
  });

  return {
    ok: true,
    walletBalances: { ...walletBalances, [currency]: afterPayout },
    vaultBalances,
    entries,
  };
}

export function createSeedLedger(): LedgerEntry[] {
  const now = Date.now();
  const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();
  return [
    {
      id: 'tx_seed_1',
      timestamp: iso(12),
      type: 'vault_lock',
      currency: 'USDT',
      amount: -500,
      balanceAfter: 1250,
      usdValueAtTx: 500,
      note: 'Transferred to Vault Pro (5% APR)',
      txHash: 'vlt_8f4a20e1c9d4b73e12aa9012',
    },
    {
      id: 'tx_seed_2',
      timestamp: iso(45),
      type: 'swap_in',
      currency: 'NANO',
      amount: 420,
      balanceAfter: 420,
      usdValueAtTx: 621.6,
      note: 'Swapped from 622.85 USDT (0.20% fee)',
      refId: 'swp_seed_01',
      txHash: 'swp_2a1f9c04e881b56d74ac3190',
    },
    {
      id: 'tx_seed_3',
      timestamp: iso(45),
      type: 'swap_out',
      currency: 'USDT',
      amount: -622.85,
      balanceAfter: 1750,
      usdValueAtTx: 622.85,
      note: 'Swapped to 420.0000 NANO',
      refId: 'swp_seed_01',
      txHash: 'swp_2a1f9c04e881b56d74ac3190',
    },
    {
      id: 'tx_seed_4',
      timestamp: iso(180),
      type: 'deposit',
      currency: 'BTC',
      amount: 0.0125,
      balanceAfter: 0.0125,
      usdValueAtTx: 1177.5,
      note: 'Initial demo wallet allocation',
      txHash: 'dep_7c0d39a81f22e4b019c7e455',
    },
    {
      id: 'tx_seed_5',
      timestamp: iso(210),
      type: 'deposit',
      currency: 'USDT',
      amount: 2372.85,
      balanceAfter: 2372.85,
      usdValueAtTx: 2372.85,
      note: 'Initial demo wallet allocation',
      txHash: 'dep_4e11f50c2b93a80d66f10234',
    },
  ];
}

export function filterLedgerEntries(
  entries: LedgerEntry[],
  opts: {
    search?: string;
    type?: LedgerEntryType | 'all';
    currency?: CurrencyCode | 'all';
  },
): LedgerEntry[] {
  const query = (opts.search || '').trim().toLowerCase();
  return entries.filter((entry) => {
    if (opts.type && opts.type !== 'all' && entry.type !== opts.type) {
      return false;
    }
    if (opts.currency && opts.currency !== 'all' && entry.currency !== opts.currency) {
      return false;
    }
    if (query) {
      const hay = `${entry.note} ${entry.currency} ${entry.txHash} ${entry.portId || ''} ${entry.type}`.toLowerCase();
      if (!hay.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

export function exportLedgerToCsv(entries: LedgerEntry[]): string {
  const headers = ['Timestamp', 'Type', 'Currency', 'Amount', 'BalanceAfter', 'USDValue', 'PortId', 'Note', 'TxHash'];
  const escape = (val: string | number | undefined) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const rows = entries.map((e) =>
    [e.timestamp, e.type, e.currency, e.amount, e.balanceAfter, e.usdValueAtTx, e.portId || '', e.note, e.txHash]
      .map(escape)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}
