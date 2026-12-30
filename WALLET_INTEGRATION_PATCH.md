# Safe Wallet Integration Patch Guide

This patch upgrades NanoVault's wallet layer to a **server-verified, idempotent, row-locked custody & settlement architecture** without altering local preview fallback.

## 1. Apply the Database Patch
1. Open **Supabase Dashboard → SQL Editor**.
2. First run `supabase/schema.sql` (if not already applied).
3. Next paste and run **`supabase/wallet_safe_patch.sql`**.
   - Adds `wallet_idempotency_keys`, `withdrawal_requests`, and `deposit_events` tables with RLS enabled.
   - Creates atomic `FOR UPDATE` row-locked RPCs (`wallet_debit`, `wallet_credit`, `wallet_settle_round`, `wallet_swap_atomic`, `wallet_vault_transfer`, `wallet_request_withdrawal`, `wallet_credit_deposit_webhook`).
   - Revokes public/anon execution so only the server's `SUPABASE_SERVICE_ROLE_KEY` can mutate balances.

## 2. Configure Server Secrets (Render / `.env`)
- `SUPABASE_URL` — your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — server-only service key
- `WALLET_WEBHOOK_SECRET` — random 32+ byte secret shared with your deposit provider (used to verify HMAC-SHA256 signatures on `POST /api/wallet/webhooks/deposit`)
- `WALLET_MIN_CONFIRMATIONS` — minimum on-chain confirmations before crediting deposits (defaults to `2`)

## 3. Server API Endpoints
- `GET  /api/wallet/status` — public safe status (`safeWalletEnabled`, `webhookConfigured`, `minDepositConfirmations`)
- `GET  /api/wallet/balances` — authenticated balance snapshot scoped strictly to the signed-in session
- `POST /api/wallet/debit` — atomic wager debit (`idempotencyKey` required)
- `POST /api/wallet/credit` — atomic payout credit (`idempotencyKey` required)
- `POST /api/wallet/settle` — atomic wager + payout settlement (`idempotencyKey` required)
- `POST /api/wallet/swap` — deadlock-safe atomic multi-currency swap (`idempotencyKey` required)
- `POST /api/wallet/vault` — atomic lock/unlock transfer (`direction: "lock" | "unlock"`)
- `POST /api/wallet/withdraw` — validates network address format, holds funds atomically, queues `pending_review` withdrawal
- `GET  /api/wallet/withdrawals` — caller's own withdrawal history
- `GET  /api/wallet/admin/withdrawals` — admin-only review queue
- `POST /api/wallet/webhooks/deposit` — HMAC-SHA256 signed (`x-nanovault-signature` header against exact raw body) + replay-safe via `(provider, externalTxId)`

## 4. Attach the Frontend Plugin
Once signed in, call `attachSafeWalletPlugin(() => activeCurrency)` from `src/sdk/safeWalletPlugin.ts` (or inject manually via `window.__NANOVAULT_PLUGINS__.injectWallet(client.provider)`). It uses the in-memory Bearer session token, attaches unique idempotency keys, and reconciles balances with the server automatically.

## 5. Signing Deposit Webhooks (Provider Side)
Compute `hex = HMAC-SHA256(rawJsonBody, WALLET_WEBHOOK_SECRET)` and send header `x-nanovault-signature: sha256=<hex>` with payload:
```json
{
  "email": "player@example.com",
  "currency": "USDT",
  "amount": 100,
  "provider": "your_processor",
  "externalTxId": "0x...",
  "confirmations": 6
}
```

## 6. Custody Wallet Integration Ports (Mother / Gas / Seed)
Run **`supabase/custody_ports_patch.sql`** in Supabase SQL Editor, then open **Admin Console → Custody Ports** (protected by server-verified admin sign-in):
- **Mother Wallet**: Watch-only sweep destination (`MOTHER_WALLET_ADDRESS`). Rejects private keys.
- **Gas Wallet**: Gas fee sponsor for token sweeps (`GAS_WALLET_ADDRESS`, `GAS_WALLET_PRIVATE_KEY`).
- **Seed Wallet**: HD deposit address derivation port (`SEED_WALLET_XPUB`, `SEED_WALLET_MNEMONIC`, derivation path `m/44'/60'/0'/0/{index}`).
- Optional write-only secret inputs encrypt values server-side with **AES-256-GCM** using `CUSTODY_ENCRYPTION_KEY` and never return plaintext keys or mnemonics to the browser.

