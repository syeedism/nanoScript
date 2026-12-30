export type RiskLevel = 'low' | 'medium' | 'high';
export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'expert';

/* -------------------- DICE -------------------- */
export function computeDiceMultiplier(winChance: number, houseEdge = 0.01): number {
  const clamped = Math.max(0.01, Math.min(98, winChance));
  return Number((((1 - houseEdge) * 100) / clamped).toFixed(4));
}

export function computeDiceWinChance(multiplier: number, houseEdge = 0.01): number {
  const clamped = Math.max(1.0102, Math.min(9900, multiplier));
  return Number((((1 - houseEdge) * 100) / clamped).toFixed(4));
}

export function evaluateDiceRoll(
  roll: number,
  target: number,
  direction: 'over' | 'under',
): boolean {
  return direction === 'over' ? roll > target : roll < target;
}

/* -------------------- LIMBO -------------------- */
export function floatToLimboMultiplier(float: number, houseEdge = 0.01): number {
  const clamped = Math.max(0.0000001, Math.min(0.9999999, float));
  const raw = ((1 - houseEdge) * 1) / (1 - clamped);
  return Math.max(1, Math.min(1000000, Math.floor(raw * 100) / 100));
}

/* -------------------- MINES -------------------- */
export function computeMinesMultiplier(
  mines: number,
  gemsRevealed: number,
  houseEdge = 0.01,
  totalTiles = 25,
): number {
  if (gemsRevealed <= 0) return 1;
  const safeMines = Math.max(1, Math.min(totalTiles - 1, mines));
  const safeGems = Math.min(totalTiles - safeMines, gemsRevealed);
  let prob = 1;
  for (let i = 0; i < safeGems; i += 1) {
    prob *= (totalTiles - safeMines - i) / (totalTiles - i);
  }
  if (prob <= 0) return 1;
  return Number(((1 - houseEdge) / prob).toFixed(4));
}

export function pickMinesFromFloats(floats: number[], mineCount: number, totalTiles = 25): number[] {
  const pool = Array.from({ length: totalTiles }, (_, i) => i);
  const chosen: number[] = [];
  const count = Math.max(1, Math.min(totalTiles - 1, mineCount));
  for (let i = 0; i < count; i += 1) {
    const f = floats[i % floats.length] ?? 0;
    const idx = Math.floor(f * pool.length) % pool.length;
    chosen.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return chosen.sort((a, b) => a - b);
}

/* -------------------- PLINKO -------------------- */
export function getPlinkoMultipliers(rows: number, risk: RiskLevel): number[] {
  const safeRows = Math.max(8, Math.min(16, rows));
  const bucketCount = safeRows + 1;
  const center = safeRows / 2;

  // Symmetric bell-shaped multiplier curves calibrated by risk & row count
  const presets: Record<RiskLevel, { edgeMax: number; centerMin: number; power: number }> = {
    low: { edgeMax: safeRows <= 10 ? 5.6 : safeRows <= 12 ? 10 : 16, centerMin: 0.5, power: 2.3 },
    medium: { edgeMax: safeRows <= 10 ? 22 : safeRows <= 12 ? 33 : 110, centerMin: 0.3, power: 3.1 },
    high: { edgeMax: safeRows <= 10 ? 76 : safeRows <= 12 ? 170 : 1000, centerMin: 0.2, power: 4.1 },
  };
  const cfg = presets[risk];
  const result: number[] = [];

  for (let i = 0; i < bucketCount; i += 1) {
    const norm = Math.abs(i - center) / center; // 0 at center, 1 at edge
    const raw = cfg.centerMin + (cfg.edgeMax - cfg.centerMin) * Math.pow(norm, cfg.power);
    if (raw >= 100) result.push(Math.round(raw));
    else if (raw >= 10) result.push(Number(raw.toFixed(0)));
    else if (raw >= 2) result.push(Number(raw.toFixed(1)));
    else result.push(Number(raw.toFixed(1)));
  }
  // Exact 1k× aesthetic for 16 rows high risk matching screenshot
  if (safeRows === 16 && risk === 'high') {
    return [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000];
  }
  return result;
}

export function derivePlinkoPath(floats: number[], rows: number): { path: Array<0 | 1>; bucketIndex: number } {
  const path: Array<0 | 1> = [];
  let rights = 0;
  for (let i = 0; i < rows; i += 1) {
    const bit: 0 | 1 = (floats[i] ?? 0.5) >= 0.5 ? 1 : 0;
    path.push(bit);
    rights += bit;
  }
  return { path, bucketIndex: rights };
}

/* -------------------- WHEEL -------------------- */
export interface WheelSegment {
  multiplier: number;
  color: string;
}

export function getWheelSegments(segments: number, risk: RiskLevel): WheelSegment[] {
  const palette: Record<number, string> = {
    0: '#4b5563',
    1.2: '#22c55e',
    1.5: '#2dd49a',
    1.7: '#f59e0b',
    1.8: '#ec4899',
    2: '#facc15',
    3: '#a855f7',
    4: '#f97316',
    5: '#ef4444',
    9.9: '#c084fc',
  };

  if (risk === 'low') {
    const pattern = [1.5, 1.2, 1.2, 1.2, 0, 1.2, 1.2, 1.2, 1.2, 1.5];
    return Array.from({ length: segments }, (_, i) => {
      const m = pattern[i % pattern.length];
      return { multiplier: m, color: palette[m] || '#22c55e' };
    });
  }
  if (risk === 'high') {
    const mTop = segments >= 30 ? 9.9 : segments >= 20 ? 5 : 9.9;
    return Array.from({ length: segments }, (_, i) => {
      const isWin = i === 0;
      const m = isWin ? mTop : 0;
      return { multiplier: m, color: isWin ? '#c084fc' : '#4b5563' };
    });
  }
  // Medium matching screenshot (`0.00x`, `1.50x`, `1.80x`, `2.00x`, `3.00x`)
  const pattern = [0, 1.8, 0, 1.5, 0, 2, 0, 1.5, 0, 3];
  return Array.from({ length: segments }, (_, i) => {
    const m = pattern[i % pattern.length];
    return { multiplier: m, color: palette[m] || '#2dd49a' };
  });
}

/* -------------------- PUMP -------------------- */
export function getPumpMultipliers(difficulty: DifficultyLevel, steps = 12): number[] {
  const stepEdge: Record<DifficultyLevel, number> = {
    easy: 0.92,
    medium: 0.85,
    hard: 0.76,
    expert: 0.65,
  };
  const survival = stepEdge[difficulty];
  const arr: number[] = [];
  let prob = 1;
  for (let i = 1; i <= steps; i += 1) {
    prob *= survival;
    arr.push(Number((0.98 / prob).toFixed(2)));
  }
  return arr;
}

export function getPumpSurvivalProb(difficulty: DifficultyLevel): number {
  return difficulty === 'easy' ? 0.92 : difficulty === 'medium' ? 0.85 : difficulty === 'hard' ? 0.76 : 0.65;
}

/* -------------------- CHICKEN CROSS -------------------- */
export function getChickenMultipliers(difficulty: DifficultyLevel, lanes = 14): number[] {
  const surv = difficulty === 'easy' ? 0.94 : difficulty === 'medium' ? 0.87 : difficulty === 'hard' ? 0.78 : 0.66;
  const mults: number[] = [];
  let p = 1;
  for (let i = 1; i <= lanes; i += 1) {
    p *= surv;
    mults.push(Number((0.98 / p).toFixed(2)));
  }
  return mults;
}

/* -------------------- HILO -------------------- */
export interface PlayingCard {
  rank: number; // 1 (Ace) .. 13 (King)
  suit: 'hearts' | 'diamonds' | 'clubs' | 'spades';
}

const SUITS: PlayingCard['suit'][] = ['hearts', 'diamonds', 'clubs', 'spades'];

export function cardFromFloat(float: number): PlayingCard {
  const idx = Math.floor(Math.max(0, Math.min(0.999999, float)) * 52);
  return {
    rank: (idx % 13) + 1,
    suit: SUITS[Math.floor(idx / 13) % 4],
  };
}

export function rankLabel(rank: number): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export function computeHiloOdds(currentRank: number, houseEdge = 0.01) {
  const higherOrSameCount = 14 - currentRank; // e.g. rank 2 => 12/13 = 92.31%
  const lowerOrSameCount = currentRank; // e.g. rank 2 => 2/13 = 15.38%
  const hiProb = higherOrSameCount / 13;
  const loProb = lowerOrSameCount / 13;
  return {
    higherChance: Number((hiProb * 100).toFixed(2)),
    lowerChance: Number((loProb * 100).toFixed(2)),
    higherMult: Number(((1 - houseEdge) / hiProb).toFixed(2)),
    lowerMult: Number(((1 - houseEdge) / loProb).toFixed(2)),
  };
}

/* -------------------- BLACKJACK -------------------- */
export function scoreBlackjackHand(cards: PlayingCard[]): { total: number; isSoft: boolean; isBust: boolean; isBlackjack: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 1) {
      total += 11;
      aces += 1;
    } else if (c.rank >= 10) {
      total += 10;
    } else {
      total += c.rank;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return {
    total,
    isSoft: aces > 0,
    isBust: total > 21,
    isBlackjack: cards.length === 2 && total === 21,
  };
}

/* -------------------- ROULETTE -------------------- */
export const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export type RouletteBetKey =
  | `num:${number}`
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low'
  | 'high'
  | 'dozen:1'
  | 'dozen:2'
  | 'dozen:3'
  | 'col:1'
  | 'col:2'
  | 'col:3';

export function evaluateRoulettePayout(bets: Partial<Record<RouletteBetKey, number>>, winningNum: number): number {
  let payout = 0;
  const isRed = RED_NUMBERS.has(winningNum);
  const isBlack = winningNum > 0 && !isRed;

  for (const [key, amount] of Object.entries(bets) as Array<[RouletteBetKey, number]>) {
    if (!amount || amount <= 0) continue;
    if (key.startsWith('num:')) {
      if (Number(key.slice(4)) === winningNum) payout += amount * 36;
    } else if (key === 'red' && isRed) payout += amount * 2;
    else if (key === 'black' && isBlack) payout += amount * 2;
    else if (key === 'even' && winningNum > 0 && winningNum % 2 === 0) payout += amount * 2;
    else if (key === 'odd' && winningNum % 2 === 1) payout += amount * 2;
    else if (key === 'low' && winningNum >= 1 && winningNum <= 18) payout += amount * 2;
    else if (key === 'high' && winningNum >= 19 && winningNum <= 36) payout += amount * 2;
    else if (key === 'dozen:1' && winningNum >= 1 && winningNum <= 12) payout += amount * 3;
    else if (key === 'dozen:2' && winningNum >= 13 && winningNum <= 24) payout += amount * 3;
    else if (key === 'dozen:3' && winningNum >= 25 && winningNum <= 36) payout += amount * 3;
    else if (key === 'col:1' && winningNum > 0 && winningNum % 3 === 1) payout += amount * 3;
    else if (key === 'col:2' && winningNum > 0 && winningNum % 3 === 2) payout += amount * 3;
    else if (key === 'col:3' && winningNum > 0 && winningNum % 3 === 0) payout += amount * 3;
  }
  return Number(payout.toFixed(6));
}

/* -------------------- KENO -------------------- */
export function getKenoPayoutTable(picks: number, risk: 'classic' | RiskLevel): number[] {
  const safePicks = Math.max(1, Math.min(10, picks));
  if (risk === 'high') {
    const base = [0, 0, 0, 3.5, 12, 35, 90, 220, 420, 780, 1000];
    return Array.from({ length: safePicks + 1 }, (_, h) => {
      if (h === safePicks && safePicks >= 5) return Number((base[safePicks] * 1.1).toFixed(1));
      if (h < Math.ceil(safePicks * 0.45)) return 0;
      return base[h] ?? 0;
    });
  }
  if (risk === 'low') {
    return Array.from({ length: safePicks + 1 }, (_, h) => {
      if (h === 0) return 0.7;
      return Number((Math.pow(h / Math.max(1, safePicks * 0.4), 2.1) * 3.5).toFixed(2));
    });
  }
  // Classic / medium balanced curve
  const tables: Record<number, number[]> = {
    1: [0, 3.96],
    2: [0, 1.8, 5.1],
    3: [0, 0, 2.8, 45],
    4: [0, 0, 1.7, 10, 90],
    5: [0, 0, 1.4, 4, 14, 150],
    6: [0, 0, 0, 3, 9, 60, 250],
    7: [0, 0, 0, 2, 7, 30, 120, 400],
    8: [0, 0, 0, 2, 4, 16, 65, 210, 500],
    9: [0, 0, 0, 2.2, 5.94, 22.01, 56.5, 225, 412, 779],
    10: [0, 0, 0, 1.5, 4, 12, 40, 130, 300, 600, 1000],
  };
  return tables[safePicks] ?? tables[9];
}

export function drawKenoNumbers(floats: number[], boardSize: number, drawCount = 10): number[] {
  const pool = Array.from({ length: boardSize }, (_, i) => i + 1);
  const picked: number[] = [];
  const count = Math.min(drawCount, boardSize);
  for (let i = 0; i < count; i += 1) {
    const f = floats[i % floats.length] ?? 0;
    const idx = Math.floor(f * pool.length) % pool.length;
    picked.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return picked.sort((a, b) => a - b);
}

/* -------------------- MARBLE RACE -------------------- */
export const MARBLE_COLORS = [
  { id: 'green', name: 'Green', hex: '#22c55e' },
  { id: 'blue', name: 'Blue', hex: '#38bdf8' },
  { id: 'purple', name: 'Purple', hex: '#a855f7' },
  { id: 'yellow', name: 'Yellow', hex: '#facc15' },
  { id: 'pink', name: 'Pink', hex: '#f472b6' },
  { id: 'red', name: 'Red', hex: '#f97316' },
] as const;

export type MarbleBetMode = 'winner' | 'top2' | 'podium' | 'last';

export const MARBLE_ODDS: Record<MarbleBetMode, number> = {
  winner: 5.88,
  top2: 2.94,
  podium: 1.96,
  last: 5.88,
};

export function evaluateMarbleRaceBet(mode: MarbleBetMode, chosenId: string, ranking: string[]): boolean {
  const idx = ranking.indexOf(chosenId);
  if (idx === -1) return false;
  if (mode === 'winner') return idx === 0;
  if (mode === 'top2') return idx <= 1;
  if (mode === 'podium') return idx <= 2;
  return idx === ranking.length - 1;
}

/* -------------------- BLOCKS (8x7 Multiplier Grid) -------------------- */
export function generateBlocksGrid(difficulty: DifficultyLevel): number[] {
  const baseValues =
    difficulty === 'easy'
      ? [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.5, 2.0, 3.0, 5.0, 6.0]
      : difficulty === 'medium'
        ? [0.2, 0.3, 0.45, 0.6, 0.7, 0.8, 0.95, 1.0, 1.5, 2.5, 4.0, 6.0, 8.0, 12.0]
        : [0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1.2, 2.0, 3.5, 6.0, 10.0, 15.0, 25.0, 50.0];

  // Deterministic well-distributed 8x7 = 56 tiles
  return Array.from({ length: 56 }, (_, i) => baseValues[(i * 7 + (i % 5) * 3) % baseValues.length]);
}

/* -------------------- SNAKES -------------------- */
export interface SnakeTile {
  index: number;
  isSnake: boolean;
  multiplier: number;
}

export function generateSnakesBoard(difficulty: DifficultyLevel): SnakeTile[] {
  const baseMults: Record<DifficultyLevel, number[]> = {
    easy: [1.08, 1.15, 1.28, 1.45, 1.65, 1.9, 2.3, 2.8, 3.5],
    medium: [1.11, 1.42, 2.43, 4.06, 1.11, 1.42, 2.43, 4.06],
    hard: [1.35, 1.85, 3.2, 5.8, 9.4],
    expert: [1.9, 3.4, 6.5, 14.0],
  };
  const snakePositions: Record<DifficultyLevel, number[]> = {
    easy: [10, 11],
    medium: [9, 10, 11],
    hard: [5, 7, 9, 10, 11],
    expert: [3, 5, 6, 7, 8, 9, 10, 11],
  };
  const snakes = new Set(snakePositions[difficulty]);
  const mults = baseMults[difficulty];
  return Array.from({ length: 12 }, (_, idx) => ({
    index: idx,
    isSnake: snakes.has(idx),
    multiplier: snakes.has(idx) ? 0 : mults[idx % mults.length],
  }));
}
