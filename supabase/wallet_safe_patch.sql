-- NanoVault — Safe Wallet Integration SQL Patch
-- Run this in Supabase Dashboard -> SQL Editor AFTER supabase/schema.sql.
-- Safe to re-run (idempotent tables, indexes, RLS policies, and RPC functions).
--
-- Security model:
--   • All balance mutations execute inside atomic PL/pgSQL transactions with FOR UPDATE row locks.
--   • Every operation requires a unique idempotency key to prevent double-spends/replay credits.
--   • Execute privileges on mutating RPCs are revoked from public/anon/authenticated and granted
--     strictly to `service_role` (called only by the Express backend proxy).

-- 1. Idempotency Key Store (prevents double-debit/double-credit on retries)
create table if not exists public.wallet_idempotency_keys (
  idempotency_key text primary key,
  user_id text not null references public.profiles(id) on delete cascade,
  op_type text not null,
  status text not null default 'completed' check (status in ('completed', 'rejected')),
  response_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_idem_user_time
  on public.wallet_idempotency_keys (user_id, created_at desc);

-- 2. Withdrawal Requests Queue (balances held atomically while pending review)
create table if not exists public.withdrawal_requests (
  id text primary key,
  user_id text not null references public.profiles(id) on delete cascade,
  currency text not null,
  network text not null,
  destination_address text not null,
  amount numeric(24, 8) not null check (amount > 0),
  fee_amount numeric(24, 8) not null default 0 check (fee_amount >= 0),
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'broadcast', 'completed', 'rejected')),
  idempotency_key text not null unique,
  tx_hash text,
  rejection_reason text,
  reviewed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_withdrawals_user_time
  on public.withdrawal_requests (user_id, created_at desc);
create index if not exists idx_withdrawals_status_time
  on public.withdrawal_requests (status, created_at desc);

-- 3. Verified External Deposit Events (replay-safe via unique provider + external_tx_id)
create table if not exists public.deposit_events (
  id text primary key,
  user_id text not null references public.profiles(id) on delete cascade,
  provider text not null,
  external_tx_id text not null,
  currency text not null,
  amount numeric(24, 8) not null check (amount > 0),
  confirmations integer not null default 0 check (confirmations >= 0),
  credited_at timestamptz not null default now(),
  unique (provider, external_tx_id)
);

create index if not exists idx_deposit_events_user_time
  on public.deposit_events (user_id, credited_at desc);

-- Enable RLS (no public write policies — server service_role only)
alter table public.wallet_idempotency_keys enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.deposit_events enable row level security;

drop policy if exists "withdrawals_self_read" on public.withdrawal_requests;
create policy "withdrawals_self_read"
  on public.withdrawal_requests for select
  using (auth.uid()::text = user_id);

drop policy if exists "deposits_self_read" on public.deposit_events;
create policy "deposits_self_read"
  on public.deposit_events for select
  using (auth.uid()::text = user_id);

-- =========================================================================
-- Atomic Wallet RPCs (strictly service_role executable)
-- =========================================================================

create or replace function public.wallet_ensure_balance_row(
  p_user_id text,
  p_currency text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.wallet_balances (user_id, currency, main_balance, vault_balance)
  values (p_user_id, p_currency, 0, 0)
  on conflict (user_id, currency) do nothing;
end;
$$;

-- Atomic Debit (for active rounds / wagers)
create or replace function public.wallet_debit(
  p_user_id text,
  p_currency text,
  p_amount numeric,
  p_game_id text,
  p_note text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cached jsonb;
  v_bal numeric(24, 8);
  v_new_bal numeric(24, 8);
  v_ledger_id text;
  v_payload jsonb;
begin
  if p_amount is null or p_amount <= 0 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  end if;

  select response_payload into v_cached
  from public.wallet_idempotency_keys
  where idempotency_key = p_idempotency_key;
  if found then
    return v_cached || jsonb_build_object('idempotentReplay', true);
  end if;

  perform public.wallet_ensure_balance_row(p_user_id, p_currency);

  select main_balance into v_bal
  from public.wallet_balances
  where user_id = p_user_id and currency = p_currency
  for update;

  if v_bal < p_amount then
    v_payload := jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE', 'balanceAfter', v_bal);
    insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
    values (p_idempotency_key, p_user_id, 'debit', 'rejected', v_payload)
    on conflict (idempotency_key) do nothing;
    return v_payload;
  end if;

  v_new_bal := v_bal - p_amount;
  update public.wallet_balances
  set main_balance = v_new_bal, updated_at = now()
  where user_id = p_user_id and currency = p_currency;

  v_ledger_id := 'ldg_' || encode(gen_random_bytes(8), 'hex');
  insert into public.ledger_entries (id, user_id, type, currency, amount, port_id, note, metadata)
  values (
    v_ledger_id, p_user_id, 'game_wager', p_currency, -p_amount, p_game_id, coalesce(p_note, 'Wager debit'),
    jsonb_build_object('idempotencyKey', p_idempotency_key)
  );

  v_payload := jsonb_build_object('ok', true, 'balanceAfter', v_new_bal, 'ledgerId', v_ledger_id);
  insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
  values (p_idempotency_key, p_user_id, 'debit', 'completed', v_payload);

  return v_payload;
end;
$$;

-- Atomic Credit (payouts / bonuses)
create or replace function public.wallet_credit(
  p_user_id text,
  p_currency text,
  p_amount numeric,
  p_game_id text,
  p_note text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cached jsonb;
  v_bal numeric(24, 8);
  v_new_bal numeric(24, 8);
  v_ledger_id text;
  v_payload jsonb;
begin
  if p_amount is null or p_amount < 0 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  end if;

  select response_payload into v_cached
  from public.wallet_idempotency_keys
  where idempotency_key = p_idempotency_key;
  if found then
    return v_cached || jsonb_build_object('idempotentReplay', true);
  end if;

  perform public.wallet_ensure_balance_row(p_user_id, p_currency);

  select main_balance into v_bal
  from public.wallet_balances
  where user_id = p_user_id and currency = p_currency
  for update;

  v_new_bal := v_bal + p_amount;
  update public.wallet_balances
  set main_balance = v_new_bal, updated_at = now()
  where user_id = p_user_id and currency = p_currency;

  v_ledger_id := 'ldg_' || encode(gen_random_bytes(8), 'hex');
  if p_amount > 0 then
    insert into public.ledger_entries (id, user_id, type, currency, amount, port_id, note, metadata)
    values (
      v_ledger_id, p_user_id, 'game_payout', p_currency, p_amount, p_game_id, coalesce(p_note, 'Round payout'),
      jsonb_build_object('idempotencyKey', p_idempotency_key)
    );
  end if;

  v_payload := jsonb_build_object('ok', true, 'balanceAfter', v_new_bal, 'ledgerId', v_ledger_id);
  insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
  values (p_idempotency_key, p_user_id, 'credit', 'completed', v_payload);

  return v_payload;
end;
$$;

-- Atomic Round Settlement (single transaction wager + payout)
create or replace function public.wallet_settle_round(
  p_user_id text,
  p_currency text,
  p_wager numeric,
  p_payout numeric,
  p_game_id text,
  p_note text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cached jsonb;
  v_bal numeric(24, 8);
  v_new_bal numeric(24, 8);
  v_ledger_id text;
  v_payload jsonb;
begin
  if p_wager is null or p_wager <= 0 or p_payout is null or p_payout < 0 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  end if;

  select response_payload into v_cached
  from public.wallet_idempotency_keys
  where idempotency_key = p_idempotency_key;
  if found then
    return v_cached || jsonb_build_object('idempotentReplay', true);
  end if;

  perform public.wallet_ensure_balance_row(p_user_id, p_currency);

  select main_balance into v_bal
  from public.wallet_balances
  where user_id = p_user_id and currency = p_currency
  for update;

  if v_bal < p_wager then
    v_payload := jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE', 'balanceAfter', v_bal);
    insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
    values (p_idempotency_key, p_user_id, 'settle', 'rejected', v_payload)
    on conflict (idempotency_key) do nothing;
    return v_payload;
  end if;

  v_new_bal := v_bal - p_wager + p_payout;
  update public.wallet_balances
  set main_balance = v_new_bal, updated_at = now()
  where user_id = p_user_id and currency = p_currency;

  v_ledger_id := 'ldg_' || encode(gen_random_bytes(8), 'hex');
  insert into public.ledger_entries (id, user_id, type, currency, amount, port_id, note, metadata)
  values (
    v_ledger_id, p_user_id, 'game_settlement', p_currency, (p_payout - p_wager), p_game_id,
    coalesce(p_note, 'Round settlement'),
    jsonb_build_object('wager', p_wager, 'payout', p_payout, 'idempotencyKey', p_idempotency_key)
  );

  v_payload := jsonb_build_object('ok', true, 'balanceAfter', v_new_bal, 'ledgerId', v_ledger_id);
  insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
  values (p_idempotency_key, p_user_id, 'settle', 'completed', v_payload);

  return v_payload;
end;
$$;

-- Atomic Multi-Currency Swap (locks both rows in deterministic currency order to prevent deadlocks)
create or replace function public.wallet_swap_atomic(
  p_user_id text,
  p_from_currency text,
  p_from_amount numeric,
  p_to_currency text,
  p_to_amount numeric,
  p_fee_amount numeric,
  p_note text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cached jsonb;
  v_first text;
  v_second text;
  v_from_bal numeric(24, 8);
  v_to_bal numeric(24, 8);
  v_ledger_id text;
  v_payload jsonb;
begin
  if p_from_currency = p_to_currency or p_from_amount <= 0 or p_to_amount <= 0 or p_fee_amount < 0 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SWAP');
  end if;

  select response_payload into v_cached
  from public.wallet_idempotency_keys
  where idempotency_key = p_idempotency_key;
  if found then
    return v_cached || jsonb_build_object('idempotentReplay', true);
  end if;

  perform public.wallet_ensure_balance_row(p_user_id, p_from_currency);
  perform public.wallet_ensure_balance_row(p_user_id, p_to_currency);

  -- Lock rows in alphabetical order to prevent deadlocks across concurrent reverse swaps
  v_first := least(p_from_currency, p_to_currency);
  v_second := greatest(p_from_currency, p_to_currency);
  perform 1 from public.wallet_balances where user_id = p_user_id and currency = v_first for update;
  perform 1 from public.wallet_balances where user_id = p_user_id and currency = v_second for update;

  select main_balance into v_from_bal from public.wallet_balances where user_id = p_user_id and currency = p_from_currency;
  select main_balance into v_to_bal from public.wallet_balances where user_id = p_user_id and currency = p_to_currency;

  if v_from_bal < p_from_amount then
    v_payload := jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE', 'fromBalanceAfter', v_from_bal);
    insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
    values (p_idempotency_key, p_user_id, 'swap', 'rejected', v_payload)
    on conflict (idempotency_key) do nothing;
    return v_payload;
  end if;

  v_from_bal := v_from_bal - p_from_amount;
  v_to_bal := v_to_bal + p_to_amount;

  update public.wallet_balances set main_balance = v_from_bal, updated_at = now()
  where user_id = p_user_id and currency = p_from_currency;
  update public.wallet_balances set main_balance = v_to_bal, updated_at = now()
  where user_id = p_user_id and currency = p_to_currency;

  v_ledger_id := 'ldg_' || encode(gen_random_bytes(8), 'hex');
  insert into public.ledger_entries (
    id, user_id, type, currency, amount, counter_currency, counter_amount, note, metadata
  ) values (
    v_ledger_id, p_user_id, 'swap', p_from_currency, -p_from_amount, p_to_currency, p_to_amount,
    coalesce(p_note, 'Atomic swap'),
    jsonb_build_object('feeAmount', p_fee_amount, 'idempotencyKey', p_idempotency_key)
  );

  v_payload := jsonb_build_object(
    'ok', true,
    'fromBalanceAfter', v_from_bal,
    'toBalanceAfter', v_to_bal,
    'ledgerId', v_ledger_id
  );
  insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
  values (p_idempotency_key, p_user_id, 'swap', 'completed', v_payload);

  return v_payload;
end;
$$;

-- Atomic Vault Transfer ('lock' moves main -> vault; 'unlock' moves vault -> main)
create or replace function public.wallet_vault_transfer(
  p_user_id text,
  p_currency text,
  p_amount numeric,
  p_direction text,
  p_note text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cached jsonb;
  v_main numeric(24, 8);
  v_vault numeric(24, 8);
  v_ledger_id text;
  v_payload jsonb;
begin
  if p_amount is null or p_amount <= 0 or p_direction not in ('lock', 'unlock') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TRANSFER');
  end if;

  select response_payload into v_cached
  from public.wallet_idempotency_keys
  where idempotency_key = p_idempotency_key;
  if found then
    return v_cached || jsonb_build_object('idempotentReplay', true);
  end if;

  perform public.wallet_ensure_balance_row(p_user_id, p_currency);

  select main_balance, vault_balance into v_main, v_vault
  from public.wallet_balances
  where user_id = p_user_id and currency = p_currency
  for update;

  if p_direction = 'lock' then
    if v_main < p_amount then
      return jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE', 'mainBalanceAfter', v_main, 'vaultBalanceAfter', v_vault);
    end if;
    v_main := v_main - p_amount;
    v_vault := v_vault + p_amount;
  else
    if v_vault < p_amount then
      return jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_VAULT_BALANCE', 'mainBalanceAfter', v_main, 'vaultBalanceAfter', v_vault);
    end if;
    v_vault := v_vault - p_amount;
    v_main := v_main + p_amount;
  end if;

  update public.wallet_balances
  set main_balance = v_main, vault_balance = v_vault, updated_at = now()
  where user_id = p_user_id and currency = p_currency;

  v_ledger_id := 'ldg_' || encode(gen_random_bytes(8), 'hex');
  insert into public.ledger_entries (id, user_id, type, currency, amount, note, metadata)
  values (
    v_ledger_id, p_user_id,
    case when p_direction = 'lock' then 'vault_deposit' else 'vault_withdraw' end,
    p_currency, p_amount, coalesce(p_note, 'Vault transfer'),
    jsonb_build_object('direction', p_direction, 'idempotencyKey', p_idempotency_key)
  );

  v_payload := jsonb_build_object(
    'ok', true,
    'mainBalanceAfter', v_main,
    'vaultBalanceAfter', v_vault,
    'ledgerId', v_ledger_id
  );
  insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
  values (p_idempotency_key, p_user_id, 'vault', 'completed', v_payload);

  return v_payload;
end;
$$;

-- Atomic Withdrawal Request (reserves funds immediately in pending_review status)
create or replace function public.wallet_request_withdrawal(
  p_user_id text,
  p_currency text,
  p_amount numeric,
  p_fee_amount numeric,
  p_network text,
  p_address text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cached jsonb;
  v_main numeric(24, 8);
  v_total numeric(24, 8);
  v_req_id text;
  v_ledger_id text;
  v_payload jsonb;
begin
  v_total := p_amount + coalesce(p_fee_amount, 0);
  if p_amount is null or p_amount <= 0 or coalesce(p_fee_amount, 0) < 0 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  end if;

  select response_payload into v_cached
  from public.wallet_idempotency_keys
  where idempotency_key = p_idempotency_key;
  if found then
    return v_cached || jsonb_build_object('idempotentReplay', true);
  end if;

  perform public.wallet_ensure_balance_row(p_user_id, p_currency);

  select main_balance into v_main
  from public.wallet_balances
  where user_id = p_user_id and currency = p_currency
  for update;

  if v_main < v_total then
    v_payload := jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE', 'balanceAfter', v_main);
    insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
    values (p_idempotency_key, p_user_id, 'withdraw', 'rejected', v_payload)
    on conflict (idempotency_key) do nothing;
    return v_payload;
  end if;

  v_main := v_main - v_total;
  update public.wallet_balances
  set main_balance = v_main, updated_at = now()
  where user_id = p_user_id and currency = p_currency;

  v_req_id := 'wdr_' || encode(gen_random_bytes(8), 'hex');
  insert into public.withdrawal_requests (
    id, user_id, currency, network, destination_address, amount, fee_amount, status, idempotency_key
  ) values (
    v_req_id, p_user_id, p_currency, p_network, p_address, p_amount, coalesce(p_fee_amount, 0),
    'pending_review', p_idempotency_key
  );

  v_ledger_id := 'ldg_' || encode(gen_random_bytes(8), 'hex');
  insert into public.ledger_entries (id, user_id, type, currency, amount, note, metadata)
  values (
    v_ledger_id, p_user_id, 'withdraw_hold', p_currency, -v_total,
    'Withdrawal queued (' || p_network || ')',
    jsonb_build_object('withdrawalId', v_req_id, 'network', p_network, 'idempotencyKey', p_idempotency_key)
  );

  v_payload := jsonb_build_object(
    'ok', true,
    'withdrawalId', v_req_id,
    'status', 'pending_review',
    'balanceAfter', v_main,
    'ledgerId', v_ledger_id
  );
  insert into public.wallet_idempotency_keys (idempotency_key, user_id, op_type, status, response_payload)
  values (p_idempotency_key, p_user_id, 'withdraw', 'completed', v_payload);

  return v_payload;
end;
$$;

-- Replay-Safe Deposit Webhook Credit
create or replace function public.wallet_credit_deposit_webhook(
  p_user_id text,
  p_currency text,
  p_amount numeric,
  p_provider text,
  p_external_tx_id text,
  p_confirmations integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_id text;
  v_bal numeric(24, 8);
  v_dep_id text;
  v_ledger_id text;
begin
  if p_amount is null or p_amount <= 0 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  end if;

  select id into v_existing_id
  from public.deposit_events
  where provider = p_provider and external_tx_id = p_external_tx_id;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'depositId', v_existing_id);
  end if;

  perform public.wallet_ensure_balance_row(p_user_id, p_currency);

  select main_balance into v_bal
  from public.wallet_balances
  where user_id = p_user_id and currency = p_currency
  for update;

  v_dep_id := 'dep_' || encode(gen_random_bytes(8), 'hex');
  insert into public.deposit_events (
    id, user_id, provider, external_tx_id, currency, amount, confirmations
  ) values (
    v_dep_id, p_user_id, p_provider, p_external_tx_id, p_currency, p_amount, coalesce(p_confirmations, 0)
  );

  v_bal := v_bal + p_amount;
  update public.wallet_balances
  set main_balance = v_bal, updated_at = now()
  where user_id = p_user_id and currency = p_currency;

  v_ledger_id := 'ldg_' || encode(gen_random_bytes(8), 'hex');
  insert into public.ledger_entries (id, user_id, type, currency, amount, tx_hash, note, metadata)
  values (
    v_ledger_id, p_user_id, 'deposit', p_currency, p_amount, p_external_tx_id,
    'Verified deposit (' || p_provider || ')',
    jsonb_build_object('depositId', v_dep_id, 'confirmations', coalesce(p_confirmations, 0))
  );

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'depositId', v_dep_id,
    'balanceAfter', v_bal,
    'ledgerId', v_ledger_id
  );
end;
$$;

-- Restrict RPC execution strictly to server service_role
revoke execute on function public.wallet_ensure_balance_row(text, text) from public, anon, authenticated;
revoke execute on function public.wallet_debit(text, text, numeric, text, text, text) from public, anon, authenticated;
revoke execute on function public.wallet_credit(text, text, numeric, text, text, text) from public, anon, authenticated;
revoke execute on function public.wallet_settle_round(text, text, numeric, numeric, text, text, text) from public, anon, authenticated;
revoke execute on function public.wallet_swap_atomic(text, text, numeric, text, numeric, numeric, text, text) from public, anon, authenticated;
revoke execute on function public.wallet_vault_transfer(text, text, numeric, text, text, text) from public, anon, authenticated;
revoke execute on function public.wallet_request_withdrawal(text, text, numeric, numeric, text, text, text) from public, anon, authenticated;
revoke execute on function public.wallet_credit_deposit_webhook(text, text, numeric, text, text, integer) from public, anon, authenticated;

grant execute on function public.wallet_ensure_balance_row(text, text) to service_role;
grant execute on function public.wallet_debit(text, text, numeric, text, text, text) to service_role;
grant execute on function public.wallet_credit(text, text, numeric, text, text, text) to service_role;
grant execute on function public.wallet_settle_round(text, text, numeric, numeric, text, text, text) to service_role;
grant execute on function public.wallet_swap_atomic(text, text, numeric, text, numeric, numeric, text, text) to service_role;
grant execute on function public.wallet_vault_transfer(text, text, numeric, text, text, text) to service_role;
grant execute on function public.wallet_request_withdrawal(text, text, numeric, numeric, text, text, text) to service_role;
grant execute on function public.wallet_credit_deposit_webhook(text, text, numeric, text, text, integer) to service_role;
