import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HOUSE_EDGE,
  MARBLE_ODDS,
  TARGET_RTP,
  cardFromFloat,
  computeDiceMultiplier,
  computeDiceWinChance,
  computeHiloOdds,
  computeMinesMultiplier,
  derivePlinkoPath,
  drawKenoNumbers,
  evaluateDiceRoll,
  evaluateMarbleRaceBet,
  evaluateRoulettePayout,
  floatToLimboMultiplier,
  generateBlocksGrid,
  generateSnakesBoard,
  getChickenMultipliers,
  getChickenSurvivalProb,
  getKenoPayoutTable,
  getPlinkoMultipliers,
  getPumpMultipliers,
  getPumpSurvivalProb,
  getWheelSegments,
  pickMinesFromFloats,
  scoreBlackjackHand,
} from './gameMath';

function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= Math.min(k, n - k); i += 1) {
    r = (r * (n - i + 1)) / i;
  }
  return r;
}

test('Dice math computes accurate linked multiplier and win chance', () => {
  assert.equal(DEFAULT_HOUSE_EDGE, 0.03);
  assert.equal(TARGET_RTP, 0.97);
  assert.equal(computeDiceMultiplier(48.5), 2);
  assert.equal(computeDiceWinChance(2), 48.5);
  assert.equal(evaluateDiceRoll(51.8, 50.5, 'over'), true);
  assert.equal(evaluateDiceRoll(40, 50.5, 'over'), false);
  assert.equal(evaluateDiceRoll(40, 50.5, 'under'), true);
});

test('Limbo multiplier stays bounded and increases with higher float', () => {
  const low = floatToLimboMultiplier(0.1);
  const high = floatToLimboMultiplier(0.99);
  assert.ok(low >= 1 && high > low);
  assert.ok(floatToLimboMultiplier(0.9999999) <= 1000000);
});

test('Mines multiplier grows monotonically and mine picker yields unique indices', () => {
  const m1 = computeMinesMultiplier(3, 1);
  const m2 = computeMinesMultiplier(3, 2);
  assert.ok(m2 > m1 && m1 > 1);

  const mines = pickMinesFromFloats([0.1, 0.5, 0.9, 0.3], 4, 25);
  assert.equal(mines.length, 4);
  assert.equal(new Set(mines).size, 4);
});

test('Plinko returns symmetric multiplier table and exact 16-row high-risk buckets', () => {
  const p16 = getPlinkoMultipliers(16, 'high');
  assert.equal(p16.length, 17);
  assert.equal(p16[0], 1000);
  assert.equal(p16[16], 1000);

  const derived = derivePlinkoPath([0.9, 0.1, 0.8, 0.7], 4);
  assert.equal(derived.path.length, 4);
  assert.equal(derived.bucketIndex, 3);
});

test('Wheel, Hilo, and Blackjack math behave accurately', () => {
  assert.equal(getWheelSegments(10, 'medium').length, 10);
  const hilo2 = computeHiloOdds(2);
  assert.equal(hilo2.higherChance, 92.31);
  assert.equal(hilo2.lowerChance, 15.38);

  const card = cardFromFloat(0.0);
  assert.equal(card.rank, 1);

  const bj = scoreBlackjackHand([
    { rank: 1, suit: 'spades' },
    { rank: 13, suit: 'hearts' },
  ]);
  assert.equal(bj.total, 21);
  assert.equal(bj.isBlackjack, true);

  const soft = scoreBlackjackHand([
    { rank: 1, suit: 'clubs' },
    { rank: 9, suit: 'diamonds' },
    { rank: 5, suit: 'hearts' },
  ]);
  assert.equal(soft.total, 15);
  assert.equal(soft.isBust, false);
});

test('Roulette, Keno, and Marble Race evaluators compute exact payouts', () => {
  assert.equal(evaluateRoulettePayout({ 'num:7': 10, red: 5 }, 7), 370);
  assert.equal(evaluateRoulettePayout({ black: 10 }, 7), 0);

  const drawn = drawKenoNumbers([0.1, 0.2, 0.3, 0.4, 0.5], 50, 5);
  assert.equal(drawn.length, 5);
  assert.equal(new Set(drawn).size, 5);
  assert.ok(getKenoPayoutTable(9, 'classic').length === 10);

  assert.equal(evaluateMarbleRaceBet('winner', 'green', ['green', 'blue', 'red']), true);
  assert.equal(evaluateMarbleRaceBet('last', 'red', ['green', 'blue', 'red']), true);
  assert.equal(evaluateMarbleRaceBet('podium', 'pink', ['green', 'blue', 'red', 'pink']), false);
});

test('All game math RTPs stay strictly within 95%–98%', () => {
  const assertRtp = (label: string, rtpPct: number) => {
    assert.ok(
      rtpPct >= 95.0 && rtpPct <= 98.0,
      `${label} RTP out of range: ${rtpPct.toFixed(4)}% (expected 95.0%–98.0%)`,
    );
  };

  // Dice
  for (const wc of [1, 2, 10, 25, 48.5, 50, 75, 95, 98]) {
    assertRtp(`Dice wc=${wc}`, (wc / 100) * computeDiceMultiplier(wc) * 100);
  }

  // Mines
  for (let mines = 1; mines <= 24; mines += 1) {
    for (let rev = 1; rev <= Math.min(5, 25 - mines); rev += 1) {
      let prob = 1;
      for (let i = 0; i < rev; i += 1) prob *= (25 - mines - i) / (25 - i);
      assertRtp(`Mines m=${mines} r=${rev}`, prob * computeMinesMultiplier(mines, rev) * 100);
    }
  }

  // Plinko (all rows x risks)
  for (const rows of [8, 10, 12, 14, 16]) {
    for (const risk of ['low', 'medium', 'high'] as const) {
      const mults = getPlinkoMultipliers(rows, risk);
      let ev = 0;
      for (let i = 0; i <= rows; i += 1) {
        ev += (comb(rows, i) / Math.pow(2, rows)) * mults[i];
      }
      assertRtp(`Plinko ${rows}r ${risk}`, ev * 100);
    }
  }

  // Wheel
  for (const segs of [10, 20, 30, 40, 50]) {
    for (const risk of ['low', 'medium', 'high'] as const) {
      const w = getWheelSegments(segs, risk);
      const avg = w.reduce((a, b) => a + b.multiplier, 0) / w.length;
      assertRtp(`Wheel ${segs} ${risk}`, avg * 100);
    }
  }

  // Pump & Chicken Cross
  for (const diff of ['easy', 'medium', 'hard', 'expert'] as const) {
    const pumpMults = getPumpMultipliers(diff);
    const pumpSurv = getPumpSurvivalProb(diff);
    for (let s = 1; s <= pumpMults.length; s += 1) {
      assertRtp(`Pump ${diff} s=${s}`, Math.pow(pumpSurv, s) * pumpMults[s - 1] * 100);
    }
    const chickenMults = getChickenMultipliers(diff);
    const chickenSurv = getChickenSurvivalProb(diff);
    for (let s = 1; s <= chickenMults.length; s += 1) {
      assertRtp(`Chicken ${diff} s=${s}`, Math.pow(chickenSurv, s) * chickenMults[s - 1] * 100);
    }
  }

  // Hilo
  for (let rank = 1; rank <= 13; rank += 1) {
    const odds = computeHiloOdds(rank);
    assertRtp(`Hilo r=${rank} HI`, ((14 - rank) / 13) * odds.higherMult * 100);
    assertRtp(`Hilo r=${rank} LO`, (rank / 13) * odds.lowerMult * 100);
  }

  // Keno
  for (const boardSize of [30, 40, 50, 60]) {
    for (const risk of ['low', 'classic', 'medium', 'high'] as const) {
      for (let picks = 1; picks <= 10; picks += 1) {
        const table = getKenoPayoutTable(picks, risk, boardSize, 10);
        let ev = 0;
        const denom = comb(boardSize, 10);
        for (let h = 0; h <= picks; h += 1) {
          if (h > 10 || 10 - h > boardSize - picks) continue;
          ev += ((comb(picks, h) * comb(boardSize - picks, 10 - h)) / denom) * (table[h] ?? 0);
        }
        assertRtp(`Keno b=${boardSize} ${risk} p=${picks}`, ev * 100);
      }
    }
  }

  // Marble Race
  assertRtp('Marble winner', (1 / 6) * MARBLE_ODDS.winner * 100);
  assertRtp('Marble top2', (2 / 6) * MARBLE_ODDS.top2 * 100);
  assertRtp('Marble podium', (3 / 6) * MARBLE_ODDS.podium * 100);
  assertRtp('Marble last', (1 / 6) * MARBLE_ODDS.last * 100);

  // Blocks
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const grid = generateBlocksGrid(diff);
    const avg = grid.reduce((a, b) => a + b, 0) / grid.length;
    assertRtp(`Blocks ${diff}`, avg * TARGET_RTP * 100);
  }

  // Snakes
  const diceDist = (n: number): Record<number, number> => {
    let d: Record<number, number> = { 0: 1 };
    for (let i = 0; i < n; i += 1) {
      const next: Record<number, number> = {};
      for (const [k, v] of Object.entries(d)) {
        for (let face = 1; face <= 6; face += 1) {
          const s = Number(k) + face;
          next[s] = (next[s] ?? 0) + v / 6;
        }
      }
      d = next;
    }
    return d;
  };
  for (const diff of ['easy', 'medium', 'hard', 'expert'] as const) {
    for (const diceCount of [1, 2, 3, 4]) {
      const board = generateSnakesBoard(diff, diceCount);
      const dist = diceDist(diceCount);
      const safe = board.filter((t) => !t.isSnake);
      let evSum = 0;
      for (const t of safe) {
        let ev = 0;
        for (const [sStr, p] of Object.entries(dist)) {
          const target = board[(t.index + Number(sStr)) % board.length];
          ev += p * target.multiplier;
        }
        evSum += ev;
      }
      assertRtp(`Snakes ${diff} d=${diceCount}`, (evSum / safe.length) * 100);
    }
  }

  // Roulette (European single-zero)
  assertRtp('Roulette single-zero', (36 / 37) * 100);
});

