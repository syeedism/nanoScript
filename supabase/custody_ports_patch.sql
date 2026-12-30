-- NanoVault — Custody Wallet Ports SQL Patch (Mother / Gas / Seed)
-- Run in Supabase Dashboard -> SQL Editor AFTER supabase/schema.sql.
-- Safe to re-run (idempotent table, checks, and strict RLS).
--
-- Security model:
--   • Stores public configuration for Mother (watch-only sweep destination),
--     Gas (sweep fee sponsor), and Seed (HD deposit address derivation) ports.
--   • Optional write-only secrets are stored exclusively as AES-256-GCM ciphertext
--     (encrypted server-side using CUSTODY_ENCRYPTION_KEY).
--   • RLS is enabled with ZERO public/anon/authenticated policies — strictly
--     accessible by the Express backend using SUPABASE_SERVICE_ROLE_KEY.

create table if not exists public.custody_wallet_ports (
  role text primary key check (role in ('mother', 'gas', 'seed')),
  enabled boolean not null default false,
  label text not null default '',
  network text not null default 'ERC20',
  address text not null default '',
  xpub text not null default '',
  derivation_path text not null default 'm/44''/60''/0''/0/{index}',
  start_index integer not null default 0 check (start_index >= 0),
  auto_sweep_enabled boolean not null default false,
  min_sweep_usd numeric(20, 4) not null default 25 check (min_sweep_usd >= 0),
  min_gas_balance numeric(24, 8) not null default 0.05 check (min_gas_balance >= 0),
  gas_topup_amount numeric(24, 8) not null default 0.01 check (gas_topup_amount >= 0),
  secret_env_var text not null default '',
  encrypted_secret text,
  secret_iv text,
  secret_tag text,
  secret_fingerprint text,
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.custody_wallet_ports enable row level security;

-- Seed default empty port slots safely
insert into public.custody_wallet_ports (role, label, network, secret_env_var)
values
  ('mother', 'Mother Treasury Wallet', 'ERC20', ''),
  ('gas', 'Gas Funder Wallet', 'ERC20', 'GAS_WALLET_PRIVATE_KEY'),
  ('seed', 'HD Deposit Seed Wallet', 'ERC20', 'SEED_WALLET_MNEMONIC')
on conflict (role) do nothing;

-- Zero public/anon/authenticated policies: only server service_role can read/write.
