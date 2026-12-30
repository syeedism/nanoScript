import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeposit,
  applyGameRoundSettlement,
  applySwap,
  applyVaultTransfer,
  applyWithdraw,
  buildSwapQuote,
  calculatePortfolioUsd,
  createInitialVaultBalances,
  createInitialWalletBalances,
  filterLedgerEntries,
} from './wallet';

test('buildSwapQuote calculates exchange rate, fee, and minReceived accurately', () => {
  const quote = buildSwapQuote('USDT', 'NANO', 148, 500, 0.002, 0.005);
  assert.equal(quote.error, undefined);
  assert.equal(quote.grossToAmount, 100); // 148 / 1.48
  assert.equal(quote.feeAmountInTo, 0.2); // 0.2% of 100
  assert.equal(quote.netToAmount, 99.8);
  assert.equal(quote.minReceived, 99.301);
});

test('buildSwapQuote rejects invalid swaps', () => {
  const sameCoin = buildSwapQuote('BTC', 'BTC', 1, 5);
  assert.ok(sameCoin.error);

  const zeroAmt = buildSwapQuote('USDT', 'BTC', 0, 500);
  assert.ok(zeroAmt.error);

  const insufficient = buildSwapQuote('USDT', 'BTC', 999, 100);
  assert.ok(insufficient.error);
});

test('applyDeposit and applyWithdraw mutate wallet balances and append ledger records', () => {
  const wallet = createInitialWalletBalances();
  const vault = createInitialVaultBalances();

  const dep = applyDeposit(wallet, vault, 'USDT', 250, 'Top up');
  assert.equal(dep.ok, true);
  assert.equal(dep.walletBalances.USDT, 1500);
  assert.equal(dep.entries[0].type, 'deposit');

  const wdBad = applyWithdraw(dep.walletBalances, vault, 'USDT', 100, 'abc');
  assert.equal(wdBad.ok, false);

  const wd = applyWithdraw(dep.walletBalances, vault, 'USDT', 300, 'T9xDemoAddress1234');
  assert.equal(wd.ok, true);
  assert.equal(wd.walletBalances.USDT, 1200);
  assert.equal(wd.entries[0].type, 'withdraw');
});

test('applySwap atomically debits source currency and credits target currency', () => {
  const wallet = createInitialWalletBalances();
  const vault = createInitialVaultBalances();
  const res = applySwap(wallet, vault, 'USDT', 'NANO', 148, 0.002);
  assert.equal(res.ok, true);
  assert.equal(res.walletBalances.USDT, 1102);
  assert.equal(res.walletBalances.NANO, 519.8);
  assert.equal(res.entries.length, 2);
  assert.equal(res.entries[0].type, 'swap_in');
  assert.equal(res.entries[1].type, 'swap_out');
});

test('applyVaultTransfer locks and unlocks balances cleanly', () => {
  const wallet = createInitialWalletBalances();
  const vault = createInitialVaultBalances();
  const locked = applyVaultTransfer(wallet, vault, 'USDT', 200, 'lock');
  assert.equal(locked.ok, true);
  assert.equal(locked.walletBalances.USDT, 1050);
  assert.equal(locked.vaultBalances.USDT, 700);

  const unlocked = applyVaultTransfer(locked.walletBalances, locked.vaultBalances, 'USDT', 150, 'unlock');
  assert.equal(unlocked.ok, true);
  assert.equal(unlocked.walletBalances.USDT, 1200);
  assert.equal(unlocked.vaultBalances.USDT, 550);
});

test('applyGameRoundSettlement settles wager and payout atomically', () => {
  const wallet = createInitialWalletBalances();
  const vault = createInitialVaultBalances();
  const winRound = applyGameRoundSettlement(wallet, vault, 'USDT', 25, 50, 'port-crash', 'Crash test');
  assert.equal(winRound.ok, true);
  assert.equal(winRound.walletBalances.USDT, 1275);
  assert.equal(winRound.entries.length, 2);

  const lossRound = applyGameRoundSettlement(winRound.walletBalances, vault, 'USDT', 25, 0, 'port-dice', 'Dice test');
  assert.equal(lossRound.ok, true);
  assert.equal(lossRound.walletBalances.USDT, 1250);
  assert.equal(lossRound.entries.length, 1);
});

test('portfolio valuation and ledger filtering work deterministically', () => {
  const wallet = createInitialWalletBalances();
  const total = calculatePortfolioUsd(wallet);
  assert.ok(total > 4000);

  const dep = applyDeposit(wallet, createInitialVaultBalances(), 'DOGE', 100, 'Doge faucet');
  const filtered = filterLedgerEntries(dep.entries, { search: 'faucet', currency: 'DOGE', type: 'deposit' });
  assert.equal(filtered.length, 1);
  assert.equal(filterLedgerEntries(dep.entries, { currency: 'BTC' }).length, 0);
});
