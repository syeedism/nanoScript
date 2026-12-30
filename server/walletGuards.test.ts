import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWebhookSignature,
  deriveUserIdFromEmail,
  normalizeCryptoAmount,
  normalizeCurrency,
  validateIdempotencyKey,
  validatePositiveAmount,
  validateWithdrawalAddress,
  verifyWebhookSignature,
} from './walletGuards.ts';

test('normalizeCurrency accepts allowlisted codes and rejects unknown symbols', () => {
  assert.equal(normalizeCurrency('usdt'), 'USDT');
  assert.equal(normalizeCurrency(' BTC '), 'BTC');
  assert.equal(normalizeCurrency('SCAM'), null);
  assert.equal(normalizeCurrency(123), null);
});

test('normalizeCryptoAmount floors to 8 decimals and validatePositiveAmount blocks bad values', () => {
  assert.equal(normalizeCryptoAmount('1.123456789'), 1.12345678);
  assert.equal(normalizeCryptoAmount(NaN), null);
  assert.equal(normalizeCryptoAmount(Infinity), null);

  assert.deepEqual(validatePositiveAmount(25.5), { ok: true, amount: 25.5 });
  assert.equal(validatePositiveAmount(0).ok, false);
  assert.equal(validatePositiveAmount(0, { allowZero: true }).ok, true);
  assert.equal(validatePositiveAmount(-5).ok, false);
  assert.equal(validatePositiveAmount(2_000_000).ok, false);
});

test('validateIdempotencyKey accepts safe tokens and rejects malformed keys', () => {
  assert.equal(validateIdempotencyKey('deb_1234567890abcdef'), 'deb_1234567890abcdef');
  assert.equal(validateIdempotencyKey('short'), null);
  assert.equal(validateIdempotencyKey('bad key with spaces'), null);
  assert.equal(validateIdempotencyKey('drop;table'), null);
});

test('validateWithdrawalAddress checks network-specific formats cleanly', () => {
  assert.equal(
    validateWithdrawalAddress('erc20', '0x71C7656EC7ab88b098defB751B7401B5f6d8976F').ok,
    true,
  );
  assert.equal(validateWithdrawalAddress('erc20', '0xinvalid').ok, false);
  assert.equal(
    validateWithdrawalAddress('trc20', 'TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL').ok,
    true,
  );
  assert.equal(
    validateWithdrawalAddress('btc', 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4').ok,
    true,
  );
  assert.equal(validateWithdrawalAddress('unknownnet', '12345678901234567890').ok, false);
  assert.equal(validateWithdrawalAddress('erc20', '0x71C7656EC7ab88b098defB751B7401B5f6d8976F extra').ok, false);
});

test('verifyWebhookSignature verifies exact HMAC-SHA256 digests and rejects tampering', () => {
  const secret = 'test_webhook_secret_at_least_16_chars';
  const payload = JSON.stringify({ email: 'a@b.com', currency: 'USDT', amount: 100 });
  const sig = computeWebhookSignature(payload, secret);

  assert.equal(verifyWebhookSignature(payload, sig, secret), true);
  assert.equal(verifyWebhookSignature(payload, `sha256=${sig}`, secret), true);
  assert.equal(verifyWebhookSignature(payload + ' ', sig, secret), false);
  assert.equal(verifyWebhookSignature(payload, sig, 'wrong_secret_value'), false);
  assert.equal(verifyWebhookSignature(payload, 'not-hex', secret), false);
});

test('deriveUserIdFromEmail is deterministic and case-insensitive', () => {
  const a = deriveUserIdFromEmail('Player@Example.com');
  const b = deriveUserIdFromEmail('  player@example.com ');
  assert.equal(a, b);
  assert.match(a, /^usr_[a-f0-9]{20}$/);
});
