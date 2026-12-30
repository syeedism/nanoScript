-- NanoVault — Auto-Withdraw & Deposit Console SQL Patch
-- Run in Supabase Dashboard -> SQL Editor AFTER supabase/schema.sql and wallet_safe_patch.sql.
-- Safe to re-run (idempotent tables, checks, and strict RLS).

-- 1. Singleton Automation Policy Rules
create table if not exists public.custody_automation_rules (
  id text primary key default 'global',
  emergency_halt boolean not null default false,
  auto_wd_enabled boolean not null default false,
  auto_wd_max_usd_per_tx numeric(20, 4) not null default 250 check (auto_wd_max_usd_per_tx >= 0),
  auto_wd_max_daily_usd numeric(20, 4) not null default 2500 check (auto_wd_max_daily_usd >= 0),
  auto_wd_cooldown_sec integer not null default 60 check (auto_wd_cooldown_sec >= 0),
  auto_wd_pause_on_low_gas boolean not null default true,
  auto_wd_whitelist_only boolean not null default true,
  auto_deposit_enabled boolean not null default true,
  deposit_min_confirmations integer not null default 2 check (deposit_min_confirmations >= 1),
  deposit_min_usd numeric(20, 4) not null default 5 check (deposit_min_usd >= 0),
  auto_sweep_enabled boolean not null default false,
  auto_sweep_min_usd numeric(20, 4) not null default 25 check (auto_sweep_min_usd >= 0),
  gas_auto_topup_enabled boolean not null default false,
  updated_by text,
  updated_at timestamptz not null default now()
);

insert into public.custody_automation_rules (id)
values ('global')
on conflict (id) do nothing;

-- 2. Deposit Pipeline & Sweep Events Console
create table if not exists public.deposit_console_events (
  id text primary key,
  user_email text not null,
  network text not null,
  currency text not null,
  amount numeric(24, 8) not null check (amount > 0),
  usd_value numeric(20, 4) not null default 0 check (usd_value >= 0),
  provider text not null default 'webhook',
  external_tx_id text not null unique,
  confirmations integer not null default 0 check (confirmations >= 0),
  required_confirmations integer not null default 2 check (required_confirmations >= 1),
  status text not null default 'confirming' check (status in ('confirming', 'credited', 'swept', 'held')),
  sweep_tx_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_dep_console_status_time
  on public.deposit_console_events (status, created_at desc);

alter table public.custody_automation_rules enable row level security;
alter table public.deposit_console_events enable row level security;

-- Zero public/anon policies: strictly server-side service_role access only.
