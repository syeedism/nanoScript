import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  createDefaultCustodyPorts,
  decryptCustodySecret,
  encryptCustodySecret,
  evaluateCustodyPortReadiness,
  sanitizeCustodyPort,
  validateCustodyPortUpdate,
  validateDerivationPath,
  validateSecretInput,
  validateXpub,
} from './custodyPorts.ts';

test('AES-256-GCM encryption round-trips cleanly and detects tampering', () => {
  const key = crypto.randomBytes(32);
  const original = '0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const blob = encryptCustodySecret(original, key);

  assert.notEqual(blob.ciphertext, original);
  assert.match(blob.fingerprint, /^sha256:••••[a-f0-9]{6}$/);
  assert.equal(decryptCustodySecret(blob, key), original);

  // Tamper ciphertext byte
  const badBytes = Buffer.from(blob.ciphertext, 'base64');
  badBytes[0] ^= 0xff;
  assert.throws(() => decryptCustodySecret({ ...blob, ciphertext: badBytes.toString('base64') }, key));
});

test('validateSecretInput strictly rejects private keys on mother wallet and validates gas/seed formats', () => {
  assert.equal(validateSecretInput('mother', '0x' + 'a'.repeat(64)).ok, false);
  assert.equal(validateSecretInput('gas', '0x' + 'a'.repeat(64)).ok, true);
  assert.equal(validateSecretInput('gas', 'not-a-private-key').ok, false);

  const mnemonic12 = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
  assert.equal(validateSecretInput('seed', mnemonic12).ok, true);
  assert.equal(validateSecretInput('seed', 'only three words').ok, false);
});

test('validateXpub rejects xprv private keys and validateDerivationPath enforces BIP format', () => {
  const fakeXprv = 'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi';
  assert.equal(validateXpub(fakeXprv).ok, false);

  const fakeXpub = 'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8';
  assert.equal(validateXpub(fakeXpub).ok, true);
  assert.equal(validateXpub('').ok, true);

  assert.equal(validateDerivationPath("m/44'/60'/0'/0/{index}"), "m/44'/60'/0'/0/{index}");
  assert.equal(validateDerivationPath("m/84'/0'/0'/0/{index}"), "m/84'/0'/0'/0/{index}");
  assert.equal(validateDerivationPath('invalid/path'), null);
});

test('sanitizeCustodyPort never exposes raw secrets or ciphertexts', () => {
  const key = crypto.randomBytes(32);
  const defaults = createDefaultCustodyPorts();
  const seedWithSecret = {
    ...defaults.seed,
    encryptedSecret: encryptCustodySecret('0x' + 'b'.repeat(64), key),
  };
  const sanitized = sanitizeCustodyPort(seedWithSecret);
  assert.equal(sanitized.secretConfigured, true);
  assert.equal(sanitized.secretSource, 'encrypted_vault');
  assert.equal('encryptedSecret' in sanitized, false);
  assert.equal(JSON.stringify(sanitized).includes('bbbbbbbb'), false);
});

test('validateCustodyPortUpdate and readiness check validate mother/gas/seed configs', () => {
  const defaults = createDefaultCustodyPorts();
  const validAddr = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';

  const motherBad = validateCustodyPortUpdate('mother', defaults.mother, {
    enabled: true,
    network: 'ERC20',
    address: 'bad',
  });
  assert.equal(motherBad.ok, false);

  const motherOk = validateCustodyPortUpdate('mother', defaults.mother, {
    enabled: true,
    network: 'ERC20',
    address: validAddr,
    autoSweepEnabled: true,
    minSweepUsd: 50,
  });
  assert.equal(motherOk.ok, true);
  if (motherOk.ok) {
    const ready = evaluateCustodyPortReadiness(motherOk.next);
    assert.equal(ready.ready, true);
  }
});
