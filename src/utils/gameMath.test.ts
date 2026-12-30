import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
  getKenoPayoutTable,
  getPlinkoMultipliers,
  getWheelSegments,
  pickMinesFromFloats,
  scoreBlackjackHand,
} from './gameMath';

test('Dice math computes accurate linked multiplier and win chance', () => {
  assert.equal(computeDiceMultiplier(49.5), 2);
  assert.equal(computeDiceWinChance(2), 49.5);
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
