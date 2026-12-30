/**
 * Safe Wallet Integration Express Routes (/api/wallet/*).
 *
 * Safeguards:
 *  - Every user balance mutation requires a verified Bearer session (`requireAuth`).
 *  - Caller identity is derived strictly from the server session — never trusted from req.body.
 *  - Every mutating request enforces an idempotency key and executes inside a row-locked
 *    PostgreSQL RPC (`supabase/wallet_safe_patch.sql`).
 *  - External deposit webhooks require HMAC-SHA256 signature verification against the exact
 *    raw request body using `WALLET_WEBHOOK_SECRET` + replay protection via `external_tx_id`.
 *  - Falls back cleanly with HTTP 503 when Supabase is not configured (local preview mode).
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import {
  callSupabaseRpc,
  isSupabaseConfigured,
  listWalletBalances,
  listWithdrawalRequests,
} from './supabaseAdmin.ts';
import {
  DEFAULT_MIN_DEPOSIT_CONFIRMATIONS,
  deriveUserIdFromEmail,
  normalizeCurrency,
  validateIdempotencyKey,
  validatePositiveAmount,
  validateWithdrawalAddress,
  verifyWebhookSignature,
} from './walletGuards.ts';

export interface WalletSessionLike {
  email: string;
  username: string;
  role: 'admin' | 'user';
}

export interface WalletRouterDeps {
  getSession: (req: Request) => Promise<WalletSessionLike | null>;
  requireAdmin: (req: Request, res: Response, next: NextFunction) => Promise<void> | void;
  pushAudit: (actorEmail: string, action: string, target: string, detail: string) => void;
}

type RawBodyRequest = Request & { rawBody?: Buffer; session?: WalletSessionLike };

export function isWalletWebhookConfigured(): boolean {
  return (process.env.WALLET_WEBHOOK_SECRET || '').trim().length >= 16;
}

export function createWalletRouter(deps: WalletRouterDeps): express.Router {
  const router = express.Router();

  const requireAuth = async (req: RawBodyRequest, res: Response, next: NextFunction) => {
    const session = await deps.getSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    req.session = session;
    next();
  };

  const requireSupabase = (_req: Request, res: Response, next: NextFunction) => {
    if (!isSupabaseConfigured()) {
      res.status(503).json({
        ok: false,
        error: 'Safe server wallet requires Supabase configuration (run supabase/wallet_safe_patch.sql).',
      });
      return;
    }
    next();
  };

  // Safe public status (never reveals keys or secrets)
  router.get('/status', (_req, res) => {
    res.json({
      ok: true,
      safeWalletEnabled: isSupabaseConfigured(),
      webhookConfigured: isWalletWebhookConfigured(),
      minDepositConfirmations: Math.max(
        1,
        Math.floor(Number(process.env.WALLET_MIN_CONFIRMATIONS || DEFAULT_MIN_DEPOSIT_CONFIRMATIONS)),
      ),
    });
  });

  // Authenticated balances snapshot (user scoped strictly to server session)
  router.get('/balances', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const userId = deriveUserIdFromEmail(req.session!.email);
    const result = await listWalletBalances(userId);
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to read balances.' });
      return;
    }
    res.json({
      ok: true,
      userId,
      balances: result.rows.map((r) => ({
        currency: r.currency,
        main: Number(r.main_balance),
        vault: Number(r.vault_balance),
        updatedAt: r.updated_at,
      })),
    });
  });

  // Atomic debit for active rounds
  router.post('/debit', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers['idempotency-key']);
    if (!currency) {
      res.status(400).json({ ok: false, error: 'Unsupported currency.' });
      return;
    }
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: 'A valid idempotencyKey (8–128 chars) is required.' });
      return;
    }

    const userId = deriveUserIdFromEmail(req.session!.email);
    const rpc = await callSupabaseRpc<Record<string, unknown>>('wallet_debit', {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_game_id: typeof b.gameId === 'string' ? b.gameId.slice(0, 64) : 'unknown',
      p_note: typeof b.label === 'string' ? b.label.slice(0, 160) : 'Wager debit',
      p_idempotency_key: idempotencyKey,
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || 'Wallet debit RPC failed.' });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });

  // Atomic credit for round payouts
  router.post('/credit', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount, { allowZero: true });
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers['idempotency-key']);
    if (!currency) {
      res.status(400).json({ ok: false, error: 'Unsupported currency.' });
      return;
    }
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: 'A valid idempotencyKey (8–128 chars) is required.' });
      return;
    }

    const userId = deriveUserIdFromEmail(req.session!.email);
    const rpc = await callSupabaseRpc<Record<string, unknown>>('wallet_credit', {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_game_id: typeof b.gameId === 'string' ? b.gameId.slice(0, 64) : 'unknown',
      p_note: typeof b.label === 'string' ? b.label.slice(0, 160) : 'Round payout',
      p_idempotency_key: idempotencyKey,
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || 'Wallet credit RPC failed.' });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });

  // Atomic wager + payout settlement
  router.post('/settle', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const wager = validatePositiveAmount(b.wagerAmount);
    const payout = validatePositiveAmount(b.payoutAmount, { allowZero: true });
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers['idempotency-key']);
    if (!currency) {
      res.status(400).json({ ok: false, error: 'Unsupported currency.' });
      return;
    }
    if (!wager.ok) {
      res.status(400).json({ ok: false, error: `Wager: ${wager.error}` });
      return;
    }
    if (!payout.ok) {
      res.status(400).json({ ok: false, error: `Payout: ${payout.error}` });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: 'A valid idempotencyKey (8–128 chars) is required.' });
      return;
    }

    const userId = deriveUserIdFromEmail(req.session!.email);
    const rpc = await callSupabaseRpc<Record<string, unknown>>('wallet_settle_round', {
      p_user_id: userId,
      p_currency: currency,
      p_wager: wager.amount,
      p_payout: payout.amount,
      p_game_id: typeof b.gameId === 'string' ? b.gameId.slice(0, 64) : 'unknown',
      p_note: typeof b.label === 'string' ? b.label.slice(0, 160) : 'Round settlement',
      p_idempotency_key: idempotencyKey,
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || 'Wallet settlement RPC failed.' });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });

  // Atomic multi-currency swap
  router.post('/swap', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const b = req.body || {};
    const fromCurrency = normalizeCurrency(b.fromCurrency);
    const toCurrency = normalizeCurrency(b.toCurrency);
    const fromAmt = validatePositiveAmount(b.fromAmount);
    const toAmt = validatePositiveAmount(b.toAmount);
    const feeAmt = validatePositiveAmount(b.feeAmount ?? 0, { allowZero: true });
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers['idempotency-key']);

    if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) {
      res.status(400).json({ ok: false, error: 'Choose two different supported currencies.' });
      return;
    }
    if (!fromAmt.ok || !toAmt.ok || !feeAmt.ok) {
      res.status(400).json({ ok: false, error: 'Invalid swap amounts.' });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: 'A valid idempotencyKey (8–128 chars) is required.' });
      return;
    }

    const userId = deriveUserIdFromEmail(req.session!.email);
    const rpc = await callSupabaseRpc<Record<string, unknown>>('wallet_swap_atomic', {
      p_user_id: userId,
      p_from_currency: fromCurrency,
      p_from_amount: fromAmt.amount,
      p_to_currency: toCurrency,
      p_to_amount: toAmt.amount,
      p_fee_amount: feeAmt.amount,
      p_note: `Swap ${fromCurrency} -> ${toCurrency}`,
      p_idempotency_key: idempotencyKey,
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || 'Wallet swap RPC failed.' });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });

  // Atomic Vault Lock / Unlock
  router.post('/vault', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const direction = b.direction === 'lock' || b.direction === 'unlock' ? b.direction : null;
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers['idempotency-key']);
    if (!currency || !direction) {
      res.status(400).json({ ok: false, error: 'Valid currency and direction (lock|unlock) are required.' });
      return;
    }
    if (!amt.ok) {
      res.status(400).json({ ok: false, error: amt.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: 'A valid idempotencyKey (8–128 chars) is required.' });
      return;
    }

    const userId = deriveUserIdFromEmail(req.session!.email);
    const rpc = await callSupabaseRpc<Record<string, unknown>>('wallet_vault_transfer', {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_direction: direction,
      p_note: direction === 'lock' ? 'Vault Pro deposit' : 'Vault Pro withdraw',
      p_idempotency_key: idempotencyKey,
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || 'Vault transfer RPC failed.' });
      return;
    }
    res.status(rpc.data.ok ? 200 : 409).json(rpc.data);
  });

  // Queued Withdrawal Request (validates address, atomically reserves balance in pending_review)
  router.post('/withdraw', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const b = req.body || {};
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const feeAmt = validatePositiveAmount(b.feeAmount ?? 0, { allowZero: true });
    const addr = validateWithdrawalAddress(b.network, b.address);
    const idempotencyKey = validateIdempotencyKey(b.idempotencyKey || req.headers['idempotency-key']);

    if (!currency) {
      res.status(400).json({ ok: false, error: 'Unsupported withdrawal currency.' });
      return;
    }
    if (!amt.ok || !feeAmt.ok) {
      res.status(400).json({ ok: false, error: 'Invalid withdrawal amount or fee.' });
      return;
    }
    if (!addr.ok) {
      res.status(400).json({ ok: false, error: addr.error });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ ok: false, error: 'A valid idempotencyKey (8–128 chars) is required.' });
      return;
    }

    const userId = deriveUserIdFromEmail(req.session!.email);
    const rpc = await callSupabaseRpc<Record<string, unknown>>('wallet_request_withdrawal', {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_fee_amount: feeAmt.amount,
      p_network: addr.network,
      p_address: addr.address,
      p_idempotency_key: idempotencyKey,
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || 'Withdrawal request RPC failed.' });
      return;
    }
    if (rpc.data.ok) {
      deps.pushAudit(
        req.session!.email,
        'WITHDRAW_REQUESTED',
        String(rpc.data.withdrawalId || currency),
        `${amt.amount} ${currency} via ${addr.network}`,
      );
    }
    res.status(rpc.data.ok ? 201 : 409).json(rpc.data);
  });

  // Self-scoped withdrawal history
  router.get('/withdrawals', requireAuth, requireSupabase, async (req: RawBodyRequest, res) => {
    const userId = deriveUserIdFromEmail(req.session!.email);
    const result = await listWithdrawalRequests({ userId, limit: 50 });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to load withdrawals.' });
      return;
    }
    res.json({ ok: true, withdrawals: result.rows });
  });

  // Admin withdrawal review queue
  router.get('/admin/withdrawals', deps.requireAdmin, requireSupabase, async (_req, res) => {
    const result = await listWithdrawalRequests({ limit: 150 });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to load withdrawal queue.' });
      return;
    }
    res.json({ ok: true, withdrawals: result.rows });
  });

  // HMAC-SHA256 verified, replay-safe external deposit webhook
  router.post('/webhooks/deposit', requireSupabase, async (req: RawBodyRequest, res) => {
    const webhookSecret = (process.env.WALLET_WEBHOOK_SECRET || '').trim();
    if (webhookSecret.length < 16) {
      res.status(503).json({ ok: false, error: 'Deposit webhook secret is not configured.' });
      return;
    }
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}));
    const sig = req.headers['x-nanovault-signature'];
    if (!verifyWebhookSignature(rawBody, sig, webhookSecret)) {
      res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      return;
    }

    const b = req.body || {};
    const userId = typeof b.userId === 'string' && b.userId.trim()
      ? b.userId.trim().slice(0, 96)
      : typeof b.email === 'string' && b.email.includes('@')
        ? deriveUserIdFromEmail(b.email)
        : '';
    const currency = normalizeCurrency(b.currency);
    const amt = validatePositiveAmount(b.amount);
    const provider = typeof b.provider === 'string' ? b.provider.trim().slice(0, 48) : '';
    const externalTxId = typeof b.externalTxId === 'string' ? b.externalTxId.trim().slice(0, 128) : '';
    const confirmations = Math.max(0, Math.floor(Number(b.confirmations ?? 0)));
    const minConfirmations = Math.max(
      1,
      Math.floor(Number(process.env.WALLET_MIN_CONFIRMATIONS || DEFAULT_MIN_DEPOSIT_CONFIRMATIONS)),
    );

    if (!userId || !currency || !amt.ok || !provider || !externalTxId) {
      res.status(400).json({ ok: false, error: 'Incomplete or invalid deposit webhook payload.' });
      return;
    }
    if (confirmations < minConfirmations) {
      res.status(202).json({
        ok: true,
        credited: false,
        reason: `Waiting for confirmations (${confirmations}/${minConfirmations}).`,
      });
      return;
    }

    const rpc = await callSupabaseRpc<Record<string, unknown>>('wallet_credit_deposit_webhook', {
      p_user_id: userId,
      p_currency: currency,
      p_amount: amt.amount,
      p_provider: provider,
      p_external_tx_id: externalTxId,
      p_confirmations: confirmations,
    });
    if (!rpc.ok || !rpc.data) {
      res.status(502).json({ ok: false, error: rpc.error || 'Deposit credit RPC failed.' });
      return;
    }
    if (rpc.data.ok && !rpc.data.duplicate) {
      deps.pushAudit('webhook:' + provider, 'DEPOSIT_CREDITED', userId, `${amt.amount} ${currency} (${externalTxId})`);
    }
    res.json({ ok: true, credited: !rpc.data.duplicate, ...rpc.data });
  });

  return router;
}
