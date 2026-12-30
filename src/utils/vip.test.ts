import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIP_TIERS,
  computeClaimableRakebackUsd,
  computeXpFromWager,
  getNextVipTier,
  getVipProgress,
  getVipTierByLevel,
  getVipTierByXp,
} from './vip';

test('VIP_TIERS are strictly ascending from level 0 to 9', () => {
  assert.equal(VIP_TIERS.length, 10);
  for (let i = 1; i < VIP_TIERS.length; i += 1) {
    assert.equal(VIP_TIERS[i].level, i);
    assert.ok(VIP_TIERS[i].minXp > VIP_TIERS[i - 1].minXp);
  }
});

test('getVipTierByXp and getVipProgress compute accurate tier boundaries', () => {
  assert.equal(getVipTierByXp(0).level, 0);
  assert.equal(getVipTierByXp(99).level, 0);
  assert.equal(getVipTierByXp(100).level, 1);
  assert.equal(getVipTierByXp(300).level, 2);
  assert.equal(getVipTierByXp(50000).level, 9);
  assert.equal(getVipTierByXp(999999).level, 9);

  const prog = getVipProgress(200);
  assert.equal(prog.currentTier.level, 1);
  assert.equal(prog.nextTier?.level, 2);
  assert.equal(prog.xpInTier, 100);
  assert.equal(prog.xpRemaining, 100);
  assert.equal(prog.percent, 50);
  assert.equal(prog.isMaxTier, false);

  const maxProg = getVipProgress(60000);
  assert.equal(maxProg.isMaxTier, true);
  assert.equal(maxProg.percent, 100);
  assert.equal(getNextVipTier(9), null);
});

test('computeXpFromWager scales cleanly with admin XP multiplier', () => {
  assert.ok(computeXpFromWager(10, 1) >= 6);
  assert.equal(computeXpFromWager(100, 2), computeXpFromWager(100, 1) * 2);
  assert.equal(computeXpFromWager(0, 1), 2);
});

test('computeClaimableRakebackUsd calculates net unclaimed VIP rakeback accurately', () => {
  assert.equal(computeClaimableRakebackUsd(1000, 0, 0), 0);
  // Bronze I: 2% of (10000 * 0.01 = 100) = 2.00
  assert.equal(computeClaimableRakebackUsd(10000, 1, 0), 2);
  assert.equal(computeClaimableRakebackUsd(10000, 1, 0.75), 1.25);
  assert.equal(computeClaimableRakebackUsd(10000, 1, 5), 0);
  assert.equal(getVipTierByLevel(9).rakebackPct, 20);
});
