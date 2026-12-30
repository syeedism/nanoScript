/**
 * Admin-Only Auto-Withdraw & Deposit Console Express Routes (/api/custody/ops/*).
 *
 * Strictly protected by `requireAdmin`. Provides:
 *   • GET  /state                  — rules, withdrawal queue, deposit feed, daily metrics
 *   • PUT  /rules                  — validated policy & emergency halt updates
 *   • POST /withdrawals/run-auto   — executes deterministic auto-approve policy scan
 *   • POST /withdrawals/:id/action — approve | broadcast | complete | reject
 *   • POST /deposits/simulate      — preview/test helper to exercise deposit & sweep rules
 *   • POST /deposits/:id/sweep     — marks a credited deposit swept to Mother Wallet
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  createDefaultAutoOpsRules,
  evaluateAutoWithdrawDecision,
  evaluateDepositStatus,
  isValidTxHash,
  validateAutoOpsRulesUpdate,
  type AutoOpsRules,
  type ConsoleDepositItem,
  type ConsoleWithdrawalItem,
} from './autoOps.ts';
import { isSupabaseConfigured, listWithdrawalRequests } from './supabaseAdmin.ts';
import { normalizeCurrency, validatePositiveAmount } from './walletGuards.ts';

interface AdminSessionLike {
  email: string;
  username: string;
  role: 'admin' | 'user';
}

export interface AutoOpsRouterDeps {
  requireAdmin: (req: Request, res: Response, next: NextFunction) => Promise<void> | void;
  pushAudit: (actorEmail: string, action: string, target: string, detail: string) => void;
}

function seedDemoWithdrawals(): ConsoleWithdrawalItem[] {
  const now = Date.now();
  return [
    {
      id: 'wdr_demo_101',
      userEmail: 'alex.trader@example.com',
      currency: 'USDT',
      network: 'ERC20',
      destinationAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
      amount: 120,
      usdValue: 120,
      feeAmount: 2,
      status: 'pending_review',
      whitelisted: true,
      txHash: null,
      note: 'Demo withdrawal request (whitelisted ERC20)',
      createdAt: new Date(now - 1000 * 60 * 14).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 14).toISOString(),
    },
    {
      id: 'wdr_demo_102',
      userEmail: 'nova.vip@example.com',
      currency: 'USDT',
      network: 'TRC20',
      destinationAddress: 'TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL',
      amount: 640,
      usdValue: 640,
      feeAmount: 1,
      status: 'pending_review',
      whitelisted: true,
      txHash: null,
      note: 'Demo high-value withdrawal (above default $250 auto cap)',
      createdAt: new Date(now - 1000 * 60 * 28).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 28).toISOString(),
    },
    {
      id: 'wdr_demo_103',
      userEmail: 'kyle.spin@example.com',
      currency: 'BTC',
      network: 'BTC',
      destinationAddress: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
      amount: 0.002,
      usdValue: 190,
      feeAmount: 0.0001,
      status: 'pending_review',
      whitelisted: false,
      txHash: null,
      note: 'Demo unverified destination address',
      createdAt: new Date(now - 1000 * 60 * 42).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 42).toISOString(),
    },
  ];
}

function seedDemoDeposits(): ConsoleDepositItem[] {
  const now = Date.now();
  return [
    {
      id: 'dep_demo_201',
      userEmail: 'nova.vip@example.com',
      currency: 'USDT',
      network: 'ERC20',
      amount: 250,
      usdValue: 250,
      provider: 'webhook_demo',
      externalTxId: '0x9a4f7c2b1e8d3f6a0c5b9e2d7f1a4c8b3e6d9f2a1c5b8e7d4f0a3c6b9e2d5f8a',
      confirmations: 6,
      requiredConfirmations: 2,
      status: 'credited',
      sweepTxHash: null,
      createdAt: new Date(now - 1000 * 60 * 9).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 8).toISOString(),
    },
    {
      id: 'dep_demo_202',
      userEmail: 'alex.trader@example.com',
      currency: 'USDT',
      network: 'TRC20',
      amount: 75,
      usdValue: 75,
      provider: 'webhook_demo',
      externalTxId: 'trc_demo_tx_7e2d5b9a1c4f8e0a3b6d9c2f5a8e1b4d7c0f3a6e9b2d5c8f',
      confirmations: 1,
      requiredConfirmations: 2,
      status: 'confirming',
      sweepTxHash: null,
      createdAt: new Date(now - 1000 * 60 * 3).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 3).toISOString(),
    },
  ];
}

export function createAutoOpsRouter(deps: AutoOpsRouterDeps): express.Router {
  const router = express.Router();
  let rules: AutoOpsRules = createDefaultAutoOpsRules();
  const withdrawals: ConsoleWithdrawalItem[] = seedDemoWithdrawals();
  const deposits: ConsoleDepositItem[] = seedDemoDeposits();

  function computeMetrics() {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const dayMs = startOfDay.getTime();

    const pendingWd = withdrawals.filter((w) => w.status === 'pending_review');
    const dailyAutoUsd = withdrawals
      .filter(
        (w) =>
          (w.status === 'auto_approved' || w.status === 'broadcast' || w.status === 'completed') &&
          Date.parse(w.updatedAt) >= dayMs,
      )
      .reduce((acc, w) => acc + w.usdValue, 0);
    const creditedDeposits = deposits.filter((d) => d.status === 'credited');
    const readyToSweep = creditedDeposits.filter((d) => d.usdValue >= rules.autoSweepMinUsd);

    return {
      pendingWithdrawalCount: pendingWd.length,
      pendingWithdrawalUsd: Number(pendingWd.reduce((s, w) => s + w.usdValue, 0).toFixed(2)),
      dailyAutoApprovedUsd: Number(dailyAutoUsd.toFixed(2)),
      creditedDepositCount: creditedDeposits.length,
      creditedDepositUsd: Number(creditedDeposits.reduce((s, d) => s + d.usdValue, 0).toFixed(2)),
      readyToSweepCount: readyToSweep.length,
      readyToSweepUsd: Number(readyToSweep.reduce((s, d) => s + d.usdValue, 0).toFixed(2)),
    };
  }

  async function buildMergedWithdrawals(): Promise<ConsoleWithdrawalItem[]> {
    if (!isSupabaseConfigured()) return withdrawals;
    const dbRes = await listWithdrawalRequests({ limit: 100 });
    if (!dbRes.ok || dbRes.rows.length === 0) return withdrawals;
    return dbRes.rows.map((r) => ({
      id: r.id,
      userEmail: r.user_id,
      currency: r.currency,
      network: r.network,
      destinationAddress: r.destination_address,
      amount: Number(r.amount),
      usdValue: Number(r.amount),
      feeAmount: Number(r.fee_amount),
      status: r.status,
      whitelisted: false,
      txHash: r.tx_hash ?? null,
      note: r.rejection_reason ?? 'Queued via safe wallet API',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  router.use(deps.requireAdmin);

  router.get('/state', async (_req, res) => {
    const wdList = await buildMergedWithdrawals();
    res.json({
      ok: true,
      supabaseConnected: isSupabaseConfigured(),
      rules,
      metrics: computeMetrics(),
      withdrawals: wdList,
      deposits,
    });
  });

  router.put('/rules', (req: Request & { session?: AdminSessionLike }, res: Response) => {
    const checked = validateAutoOpsRulesUpdate(rules, req.body || {});
    if (!checked.ok) {
      res.status(400).json({ ok: false, error: checked.error });
      return;
    }
    const actor = req.session?.email || 'admin';
    rules = { ...checked.next, updatedBy: actor };
    deps.pushAudit(
      actor,
      rules.emergencyHalt ? 'AUTO_OPS_EMERGENCY_HALT' : 'AUTO_OPS_RULES_UPDATED',
      'custody:ops',
      `autoWd=${rules.autoWdEnabled} cap=$${rules.autoWdMaxUsdPerTx}/$${rules.autoWdMaxDailyUsd} minConf=${rules.depositMinConfirmations} autoSweep=${rules.autoSweepEnabled}`,
    );
    res.json({ ok: true, rules, metrics: computeMetrics() });
  });

  router.post('/withdrawals/run-auto', (req: Request & { session?: AdminSessionLike }, res: Response) => {
    const actor = req.session?.email || 'admin';
    let dailyAutoUsd = computeMetrics().dailyAutoApprovedUsd;
    const summary = { autoApproved: 0, keptManual: 0, blocked: 0, results: [] as Array<{ id: string; decision: string; reason: string }> };

    for (const item of withdrawals) {
      if (item.status !== 'pending_review') continue;
      const evalRes = evaluateAutoWithdrawDecision(item, rules, {
        dailyAutoApprovedUsd: dailyAutoUsd,
        gasLow: false,
      });
      summary.results.push({ id: item.id, decision: evalRes.decision, reason: evalRes.reason });
      if (evalRes.decision === 'auto_approve') {
        item.status = 'auto_approved';
        item.note = evalRes.reason;
        item.updatedAt = new Date().toISOString();
        dailyAutoUsd += item.usdValue;
        summary.autoApproved += 1;
      } else if (evalRes.decision === 'blocked') {
        item.note = evalRes.reason;
        summary.blocked += 1;
      } else {
        item.note = evalRes.reason;
        summary.keptManual += 1;
      }
    }

    deps.pushAudit(
      actor,
      'AUTO_WD_POLICY_RUN',
      'custody:ops',
      `approved=${summary.autoApproved} manual=${summary.keptManual} blocked=${summary.blocked}`,
    );

    res.json({ ok: true, summary, metrics: computeMetrics(), withdrawals });
  });

  router.post('/withdrawals/:id/action', (req: Request & { session?: AdminSessionLike }, res: Response) => {
    const id = String(req.params.id || '');
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const item = withdrawals.find((w) => w.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Withdrawal item not found.' });
      return;
    }

    const actor = req.session?.email || 'admin';
    if (action === 'approve') {
      if (rules.emergencyHalt) {
        res.status(409).json({ ok: false, error: 'Cannot approve while Emergency Halt is active.' });
        return;
      }
      item.status = 'approved';
      item.note = 'Manually approved by admin';
    } else if (action === 'broadcast') {
      const txHash = isValidTxHash(req.body?.txHash);
      if (!txHash) {
        res.status(400).json({ ok: false, error: 'Provide a valid transaction hash (16–128 chars).' });
        return;
      }
      item.status = 'broadcast';
      item.txHash = txHash;
      item.note = 'Broadcast to network';
    } else if (action === 'complete') {
      item.status = 'completed';
      item.note = 'Confirmed on-chain';
    } else if (action === 'reject') {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 160) : 'Rejected by admin';
      item.status = 'rejected';
      item.note = reason || 'Rejected by admin';
    } else {
      res.status(400).json({ ok: false, error: 'Unsupported withdrawal action.' });
      return;
    }

    item.updatedAt = new Date().toISOString();
    deps.pushAudit(actor, `WD_${action.toUpperCase()}`, item.id, `${item.amount} ${item.currency} (${item.note})`);
    res.json({ ok: true, item, metrics: computeMetrics(), withdrawals });
  });

  router.post('/deposits/simulate', (req: Request & { session?: AdminSessionLike }, res: Response) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency || 'USDT') || 'USDT';
    const network = typeof b.network === 'string' ? b.network.trim().toUpperCase().slice(0, 16) : 'ERC20';
    const amt = validatePositiveAmount(b.amount ?? 100);
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    const confirmations = Math.max(0, Math.min(100, Math.floor(Number(b.confirmations ?? rules.depositMinConfirmations))));
    const usdValue = Number(b.usdValue ?? amt.amount);
    const status = evaluateDepositStatus(confirmations, usdValue, rules);
    const txId = `0x${crypto.randomBytes(24).toString('hex')}`;
    const nowIso = new Date().toISOString();

    const event: ConsoleDepositItem = {
      id: `dep_${crypto.randomBytes(5).toString('hex')}`,
      userEmail: typeof b.userEmail === 'string' && b.userEmail.includes('@') ? b.userEmail.trim().slice(0, 120) : 'demo.player@example.com',
      currency,
      network,
      amount: amt.amount,
      usdValue: Number.isFinite(usdValue) && usdValue >= 0 ? usdValue : amt.amount,
      provider: 'console_test',
      externalTxId: txId,
      confirmations,
      requiredConfirmations: rules.depositMinConfirmations,
      status,
      sweepTxHash: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    deposits.unshift(event);
    if (deposits.length > 100) deposits.length = 100;

    const actor = req.session?.email || 'admin';
    deps.pushAudit(actor, 'DEPOSIT_EVENT_TEST', event.id, `${event.amount} ${currency} -> ${status} (${confirmations}/${rules.depositMinConfirmations} conf)`);
    res.status(201).json({ ok: true, event, metrics: computeMetrics(), deposits });
  });

  router.post('/deposits/:id/sweep', (req: Request & { session?: AdminSessionLike }, res: Response) => {
    const id = String(req.params.id || '');
    const dep = deposits.find((d) => d.id === id);
    if (!dep) {
      res.status(404).json({ ok: false, error: 'Deposit event not found.' });
      return;
    }
    if (rules.emergencyHalt) {
      res.status(409).json({ ok: false, error: 'Sweeps are paused while Emergency Halt is active.' });
      return;
    }
    if (dep.status !== 'credited') {
      res.status(409).json({ ok: false, error: 'Only credited deposits can be swept to Mother Wallet.' });
      return;
    }

    dep.status = 'swept';
    dep.sweepTxHash = isValidTxHash(req.body?.sweepTxHash) || `sweep_${crypto.randomBytes(12).toString('hex')}`;
    dep.updatedAt = new Date().toISOString();

    const actor = req.session?.email || 'admin';
    deps.pushAudit(actor, 'DEPOSIT_SWEPT', dep.id, `Swept ${dep.amount} ${dep.currency} (${dep.network}) -> Mother Wallet`);
    res.json({ ok: true, deposit: dep, metrics: computeMetrics(), deposits });
  });

  return router;
}
