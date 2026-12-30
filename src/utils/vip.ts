export interface VipTierConfig {
  level: number;
  name: string;
  metal: 'starter' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'svip';
  minXp: number;
  rakebackPct: number;
  cashbackPct: number;
  swapFeeDiscountPct: number;
  vaultAprBonusPct: number;
  levelUpBonusUsd: number;
  accentHex: string;
  ringClass: string;
  badgeBgClass: string;
  perks: string[];
}

export const VIP_TIERS: VipTierConfig[] = [
  {
    level: 0,
    name: 'Newcomer',
    metal: 'starter',
    minXp: 0,
    rakebackPct: 0,
    cashbackPct: 0,
    swapFeeDiscountPct: 0,
    vaultAprBonusPct: 0,
    levelUpBonusUsd: 0,
    accentHex: '#94a3b8',
    ringClass: 'ring-slate-500/60',
    badgeBgClass: 'bg-slate-600/25 text-slate-200 border-slate-500/40',
    perks: ['Access to all 17 originals', 'Local HMAC-SHA256 verification', 'Daily demo faucet'],
  },
  {
    level: 1,
    name: 'Bronze I',
    metal: 'bronze',
    minXp: 100,
    rakebackPct: 2,
    cashbackPct: 0.05,
    swapFeeDiscountPct: 5,
    vaultAprBonusPct: 0.25,
    levelUpBonusUsd: 10,
    accentHex: '#cd7f32',
    ringClass: 'ring-amber-700/80',
    badgeBgClass: 'bg-amber-800/30 text-amber-300 border-amber-700/50',
    perks: ['2% Rakeback on wager volume', '0.05% Cashback boost', '10 USDT level-up bonus'],
  },
  {
    level: 2,
    name: 'Bronze II',
    metal: 'bronze',
    minXp: 300,
    rakebackPct: 3,
    cashbackPct: 0.1,
    swapFeeDiscountPct: 10,
    vaultAprBonusPct: 0.5,
    levelUpBonusUsd: 25,
    accentHex: '#e08f45',
    ringClass: 'ring-amber-600/80',
    badgeBgClass: 'bg-amber-700/30 text-amber-200 border-amber-600/50',
    perks: ['3% Rakeback on wager volume', '10% Swap fee discount', '25 USDT level-up bonus'],
  },
  {
    level: 3,
    name: 'Silver I',
    metal: 'silver',
    minXp: 750,
    rakebackPct: 5,
    cashbackPct: 0.15,
    swapFeeDiscountPct: 15,
    vaultAprBonusPct: 0.75,
    levelUpBonusUsd: 50,
    accentHex: '#cbd5e1',
    ringClass: 'ring-slate-300/80',
    badgeBgClass: 'bg-slate-400/20 text-slate-100 border-slate-300/40',
    perks: ['5% Rakeback', '+0.75% Vault Pro APR', '50 USDT level-up bonus'],
  },
  {
    level: 4,
    name: 'Silver II',
    metal: 'silver',
    minXp: 1500,
    rakebackPct: 7,
    cashbackPct: 0.2,
    swapFeeDiscountPct: 20,
    vaultAprBonusPct: 1.0,
    levelUpBonusUsd: 100,
    accentHex: '#e2e8f0',
    ringClass: 'ring-slate-200/90',
    badgeBgClass: 'bg-slate-300/20 text-white border-slate-200/50',
    perks: ['7% Rakeback', '20% Swap fee discount', '100 USDT level-up bonus'],
  },
  {
    level: 5,
    name: 'Gold I',
    metal: 'gold',
    minXp: 3000,
    rakebackPct: 9,
    cashbackPct: 0.3,
    swapFeeDiscountPct: 25,
    vaultAprBonusPct: 1.5,
    levelUpBonusUsd: 200,
    accentHex: '#facc15',
    ringClass: 'ring-yellow-400/85',
    badgeBgClass: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/50',
    perks: ['9% Rakeback', '+1.5% Vault Pro APR', '200 USDT level-up bonus'],
  },
  {
    level: 6,
    name: 'Gold II',
    metal: 'gold',
    minXp: 6000,
    rakebackPct: 11,
    cashbackPct: 0.4,
    swapFeeDiscountPct: 30,
    vaultAprBonusPct: 2.0,
    levelUpBonusUsd: 350,
    accentHex: '#eab308',
    ringClass: 'ring-amber-400/90',
    badgeBgClass: 'bg-amber-500/25 text-amber-100 border-amber-400/50',
    perks: ['11% Rakeback', '30% Swap fee discount', '350 USDT level-up bonus'],
  },
  {
    level: 7,
    name: 'Platinum',
    metal: 'platinum',
    minXp: 12000,
    rakebackPct: 13,
    cashbackPct: 0.5,
    swapFeeDiscountPct: 40,
    vaultAprBonusPct: 2.5,
    levelUpBonusUsd: 600,
    accentHex: '#38bdf8',
    ringClass: 'ring-sky-400/90',
    badgeBgClass: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
    perks: ['13% Rakeback', '40% Swap fee discount', '600 USDT level-up bonus'],
  },
  {
    level: 8,
    name: 'Diamond',
    metal: 'diamond',
    minXp: 25000,
    rakebackPct: 15,
    cashbackPct: 0.75,
    swapFeeDiscountPct: 50,
    vaultAprBonusPct: 3.0,
    levelUpBonusUsd: 1200,
    accentHex: '#a78bfa',
    ringClass: 'ring-violet-400/95',
    badgeBgClass: 'bg-violet-500/25 text-violet-100 border-violet-400/60',
    perks: ['15% Rakeback', '50% Swap fee discount', '1,200 USDT level-up bonus'],
  },
  {
    level: 9,
    name: 'SVIP Apex',
    metal: 'svip',
    minXp: 50000,
    rakebackPct: 20,
    cashbackPct: 1.0,
    swapFeeDiscountPct: 75,
    vaultAprBonusPct: 5.0,
    levelUpBonusUsd: 2500,
    accentHex: '#2fe382',
    ringClass: 'ring-[#2fe382]',
    badgeBgClass: 'bg-emerald-500/25 text-emerald-200 border-[#2fe382]/60',
    perks: ['20% Rakeback', '+5.0% Vault Pro APR', '2,500 USDT level-up bonus'],
  },
];

export function getVipTierByXp(xp: number): VipTierConfig {
  const safeXp = Math.max(0, Number.isFinite(xp) ? xp : 0);
  let active = VIP_TIERS[0];
  for (const tier of VIP_TIERS) {
    if (safeXp >= tier.minXp) active = tier;
    else break;
  }
  return active;
}

export function getVipTierByLevel(level: number): VipTierConfig {
  const clamped = Math.max(0, Math.min(VIP_TIERS.length - 1, Math.floor(level)));
  return VIP_TIERS[clamped] || VIP_TIERS[0];
}

export function getNextVipTier(level: number): VipTierConfig | null {
  const nextIdx = Math.floor(level) + 1;
  return nextIdx < VIP_TIERS.length ? VIP_TIERS[nextIdx] : null;
}

export interface VipProgressSnapshot {
  currentTier: VipTierConfig;
  nextTier: VipTierConfig | null;
  xpInTier: number;
  xpRequiredForNext: number;
  xpRemaining: number;
  percent: number;
  isMaxTier: boolean;
}

export function getVipProgress(xp: number): VipProgressSnapshot {
  const safeXp = Math.max(0, Number.isFinite(xp) ? xp : 0);
  const currentTier = getVipTierByXp(safeXp);
  const nextTier = getNextVipTier(currentTier.level);
  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      xpInTier: safeXp - currentTier.minXp,
      xpRequiredForNext: 0,
      xpRemaining: 0,
      percent: 100,
      isMaxTier: true,
    };
  }
  const span = Math.max(1, nextTier.minXp - currentTier.minXp);
  const xpInTier = Math.max(0, safeXp - currentTier.minXp);
  const xpRemaining = Math.max(0, nextTier.minXp - safeXp);
  const percent = Math.min(100, Math.round((xpInTier / span) * 100));
  return {
    currentTier,
    nextTier,
    xpInTier,
    xpRequiredForNext: span,
    xpRemaining,
    percent,
    isMaxTier: false,
  };
}

/**
 * Calculates XP awarded for a wagered round, scaled by the Admin-configurable XP multiplier.
 * Minimum 2 XP per wager so demo rounds visibly advance the bar.
 */
export function computeXpFromWager(wagerUsd: number, xpMultiplier = 1): number {
  const safeUsd = Math.max(0, Number.isFinite(wagerUsd) ? wagerUsd : 0);
  const mult = Math.max(0.1, Math.min(20, Number.isFinite(xpMultiplier) ? xpMultiplier : 1));
  return Math.max(1, Math.round((Math.max(2, safeUsd * 0.6)) * mult));
}

/**
 * Estimates claimable rakeback (in USD / USDT) based on a 1% baseline house edge
 * multiplied by total wagered volume and the user's VIP rakeback percentage.
 */
export function computeClaimableRakebackUsd(
  totalWageredUsd: number,
  vipLevel: number,
  alreadyClaimedUsd: number,
  baselineEdge = 0.01,
): number {
  const tier = getVipTierByLevel(vipLevel);
  if (tier.rakebackPct <= 0 || totalWageredUsd <= 0) return 0;
  const lifetimeEarned = totalWageredUsd * baselineEdge * (tier.rakebackPct / 100);
  return Math.max(0, Number((lifetimeEarned - Math.max(0, alreadyClaimedUsd)).toFixed(4)));
}
