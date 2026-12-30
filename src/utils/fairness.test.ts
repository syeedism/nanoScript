import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveMinesPositions,
  floatToCrashPoint,
  floatToDice,
  floatToLimbo,
  hmacHexToFloat,
  hmacSha256Hex,
  sha256Hex,
  verifyProvablyFairRound,
} from './fairness';

test('sha256Hex matches standard SHA-256 test vector', async () => {
  const digest = await sha256Hex('hello');
  assert.equal(digest, '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
});

test('hmacSha256Hex produces deterministic 64-char hex digest', async () => {
  const sigA = await hmacSha256Hex('server-secret-1', 'client-seed:0');
  const sigB = await hmacSha256Hex('server-secret-1', 'client-seed:0');
  const sigC = await hmacSha256Hex('server-secret-1', 'client-seed:1');
  assert.equal(sigA.length, 64);
  assert.equal(sigA, sigB);
  assert.notEqual(sigA, sigC);
});

test('float derivation helpers stay within mathematical bounds', () => {
  assert.equal(hmacHexToFloat('00000000' + '0'.repeat(56)), 0);
  assert.equal(hmacHexToFloat('80000000' + '0'.repeat(56)), 0.5);

  assert.equal(floatToDice(0), 0);
  assert.equal(floatToDice(0.54321), 54.32);
  assert.equal(floatToDice(0.99999), 99.99);

  assert.equal(floatToCrashPoint(0.005, 0.01), 1.0); // within house edge instant crash
  assert.equal(floatToCrashPoint(0.5, 0.01), 1.98); // (1 - 0.01) / (1 - 0.5)
  assert.equal(floatToLimbo(0.75, 0.01), 3.96);
});

test('deriveMinesPositions returns unique sorted indices deterministically', async () => {
  const mines1 = await deriveMinesPositions('server-a', 'client-b', 7, 5, 25);
  const mines2 = await deriveMinesPositions('server-a', 'client-b', 7, 5, 25);
  assert.deepEqual(mines1, mines2);
  assert.equal(mines1.length, 5);
  assert.equal(new Set(mines1).size, 5);
  for (const idx of mines1) {
    assert.ok(idx >= 0 && idx < 25);
  }
});

test('verifyProvablyFairRound returns consistent hash, HMAC, and derived results', async () => {
  const res = await verifyProvablyFairRound({
    serverSeed: 'test-server-seed-hex',
    clientSeed: 'player-client-seed',
    nonce: 3,
    houseEdge: 0.01,
    mineCount: 4,
  });
  assert.equal(res.serverSeedHash.length, 64);
  assert.equal(res.hmacHex.length, 64);
  assert.equal(res.message, 'player-client-seed:3');
  assert.ok(res.diceResult >= 0 && res.diceResult <= 99.99);
  assert.ok(res.crashPoint >= 1.0);
  assert.equal(res.minesPositions.length, 4);
});
