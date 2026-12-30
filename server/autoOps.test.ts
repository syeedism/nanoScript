import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultAutoOpsRules,
  evaluateAutoWithdrawDecision,
  evaluateDepositStatus,
  isValidTxHash,
  validateAutoOpsRulesUpdate,
} from './autoOps.ts';

test('validateAutoOpsRulesUpdate enforces numeric bounds and cap hierarchy', () => {
  const base = createDefaultAutoOpsRules();
  assert.equal(base.autoWdEnabled, false); // fail-safe default

  const badCap = validateAutoOpsRulesUpdate(base, {
    autoWdMaxUsdPerTx: 5000,
    autoWdMaxDailyUsd: 1000,
  });
  assert.equal(badCap.ok, false);

  const badConf = validateAutoOpsRulesUpdate(base, { depositMinConfirmations: 0 });
  assert.equal(badConf.ok, false);

  const ok = validateAutoOpsRulesUpdate(base, {
    autoWdEnabled: true,
    autoWdMaxUsdPerTx: 200,
    autoWdMaxDailyUsd: 1000,
    autoSweepEnabled: true,
    autoSweepMinUsd: 50,
  });
  assert.equal(ok.ok, true);
});

test('evaluateAutoWithdrawDecision enforces emergency halt, caps, gas, and whitelist gates', () => {
  const addr = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
  const base = { ...createDefaultAutoOpsRules(), autoWdEnabled: true };

  // Emergency halt always blocks
  assert.equal(
    evaluateAutoWithdrawDecision(
      { network: 'ERC20', destinationAddress: addr, usdValue: 50, whitelisted: true },
      { ...base, emergencyHalt: true },
      { dailyAutoApprovedUsd: 0 },
    ).decision,
    'blocked',
  );

  // Disabled returns manual_review
  assert.equal(
    evaluateAutoWithdrawDecision(
      { network: 'ERC20', destinationAddress: addr, usdValue: 50, whitelisted: true },
      { ...base, autoWdEnabled: false },
      { dailyAutoApprovedUsd: 0 },
    ).decision,
    'manual_review',
  );

  // Low gas pauses auto-wd
  assert.equal(
    evaluateAutoWithdrawDecision(
      { network: 'ERC20', destinationAddress: addr, usdValue: 50, whitelisted: true },
      base,
      { dailyAutoApprovedUsd: 0, gasLow: true },
    ).decision,
    'manual_review',
  );

  // Unwhitelisted address goes to manual review
  assert.equal(
    evaluateAutoWithdrawDecision(
      { network: 'ERC20', destinationAddress: addr, usdValue: 50, whitelisted: false },
      base,
      { dailyAutoApprovedUsd: 0 },
    ).decision,
    'manual_review',
  );

  // Exceeds per-tx cap
  assert.equal(
    evaluateAutoWithdrawDecision(
      { network: 'ERC20', destinationAddress: addr, usdValue: 300, whitelisted: true },
      base,
      { dailyAutoApprovedUsd: 0 },
    ).decision,
    'manual_review',
  );

  // Exceeds daily cap
  assert.equal(
    evaluateAutoWithdrawDecision(
      { network: 'ERC20', destinationAddress: addr, usdValue: 100, whitelisted: true },
      base,
      { dailyAutoApprovedUsd: 2450 },
    ).decision,
    'manual_review',
  );

  // Passes all checks
  assert.equal(
    evaluateAutoWithdrawDecision(
      { network: 'ERC20', destinationAddress: addr, usdValue: 100, whitelisted: true },
      base,
      { dailyAutoApprovedUsd: 0 },
    ).decision,
    'auto_approve',
  );
});

test('evaluateDepositStatus and isValidTxHash enforce confirmation and format checks', () => {
  const rules = createDefaultAutoOpsRules();
  assert.equal(evaluateDepositStatus(1, 100, rules), 'confirming');
  assert.equal(evaluateDepositStatus(2, 100, rules), 'credited');
  assert.equal(evaluateDepositStatus(5, 1, rules), 'held');
  assert.equal(evaluateDepositStatus(5, 100, { ...rules, emergencyHalt: true }), 'held');

  assert.equal(isValidTxHash('0x1234567890abcdef12345678'), '0x1234567890abcdef12345678');
  assert.equal(isValidTxHash('too-short'), null);
  assert.equal(isValidTxHash('bad hash with spaces'), null);
});
