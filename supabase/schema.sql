-- NanoVault — Supabase PostgreSQL Schema
-- Paste and execute this entire file inside Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent CREATE TABLE IF NOT EXISTS / CREATE POLICY checks).

create extension if not exists "pgcrypto";

-- 1. User Profiles & VIP State
create table if not exists public.profiles (
  id text primary key,
  email text not null unique,
  username text not null,
  role text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  bio text not null default '',
  avatar_accent text not null default 'from-violet-500 to-indigo-700',
  hide_stats boolean not null default false,
  vip_level integer not null default 0 check (vip_level between 0 and 9),
  vip_xp numeric(18, 2) not null default 0,
  two_factor_enabled boolean not null default false,
  total_wagered_usd numeric(20, 4) not null default 0,
  total_rounds integer not null default 0,
  total_wins integer not null default 0,
  claimed_vip_tiers integer[] not null default '{}',
  claimed_rakeback_usd numeric(20, 4) not null default 0,
  ban_reason text,
  joined_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_email on public.profiles (lower(email));
create index if not exists idx_profiles_role on public.profiles (role);

-- 2. Multi-Currency Wallet & Vault Balances
create table if not exists public.wallet_balances (
  user_id text not null references public.profiles(id) on delete cascade,
  currency text not null,
  main_balance numeric(24, 8) not null default 0 check (main_balance >= 0),
  vault_balance numeric(24, 8) not null default 0 check (vault_balance >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, currency)
);

-- 3. Immutable Financial & Activity Ledger
create table if not exists public.ledger_entries (
  id text primary key,
  user_id text references public.profiles(id) on delete set null,
  timestamp timestamptz not null default now(),
  type text not null,
  currency text not null,
  amount numeric(24, 8) not null,
  counter_currency text,
  counter_amount numeric(24, 8),
  port_id text,
  note text not null default '',
  tx_hash text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists idx_ledger_user_time on public.ledger_entries (user_id, timestamp desc);
create index if not exists idx_ledger_type_time on public.ledger_entries (type, timestamp desc);

-- 4. Provably Fair Game Rounds (Matches DatabaseProvider.GameRoundRecord)
create table if not exists public.game_rounds (
  id text primary key,
  user_id text references public.profiles(id) on delete set null,
  game_id text not null,
  timestamp timestamptz not null default now(),
  currency text not null,
  wager_amount numeric(24, 8) not null,
  payout_amount numeric(24, 8) not null,
  multiplier numeric(18, 6) not null,
  won boolean not null,
  hmac_hex text not null,
  nonce integer not null,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists idx_rounds_game_time on public.game_rounds (game_id, timestamp desc);
create index if not exists idx_rounds_time on public.game_rounds (timestamp desc);

-- 5. Singleton Site Settings (Admin Console Feature Flags & Economy)
create table if not exists public.site_settings (
  id text primary key default 'global',
  flags jsonb not null default '{
    "maintenanceMode": false,
    "allowRegistrations": true,
    "enableChat": true,
    "enableSwap": true,
    "enableVault": true,
    "enableDeposits": true,
    "enableWithdrawals": true,
    "enableVipRewards": true,
    "pauseAllBetting": false
  }'::jsonb,
  announcement jsonb not null default '{
    "enabled": false,
    "text": "Double VIP XP weekend is live across all 17 originals.",
    "tone": "promo"
  }'::jsonb,
  swap_fee_pct numeric(8, 4) not null default 0.2,
  vault_apr_pct numeric(8, 4) not null default 5.0,
  xp_multiplier numeric(8, 4) not null default 1.0,
  max_bet_usd numeric(20, 4) not null default 5000.0,
  disabled_game_ids text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.site_settings (id)
values ('global')
on conflict (id) do nothing;

-- 6. Lobby Chat Messages
create table if not exists public.chat_messages (
  id text primary key,
  channel text not null default 'global',
  author text not null,
  user_id text references public.profiles(id) on delete set null,
  vip_level integer not null default 0,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_channel_time on public.chat_messages (channel, created_at desc);

-- 7. Server-Side Admin Audit Log
create table if not exists public.admin_audit_log (
  id text primary key,
  timestamp timestamptz not null default now(),
  actor_email text not null,
  action text not null,
  target text not null,
  detail text not null default ''
);

create index if not exists idx_audit_time on public.admin_audit_log (timestamp desc);

-- 8. Persistent Server Sessions (Survives Render restarts/redeploys)
create table if not exists public.admin_sessions (
  token_hash text primary key,
  email text not null,
  username text not null,
  role text not null check (role in ('admin', 'user')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_sessions_expires on public.admin_sessions (expires_at);

-- =========================================================================
-- Row Level Security (RLS)
-- All writes go strictly through the Express backend using SUPABASE_SERVICE_ROLE_KEY,
-- which bypasses RLS safely on the server. Clients can never forge balances or roles.
-- =========================================================================

alter table public.profiles enable row level security;
alter table public.wallet_balances enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.game_rounds enable row level security;
alter table public.site_settings enable row level security;
alter table public.chat_messages enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.admin_sessions enable row level security;

-- Drop old policies cleanly when re-running
drop policy if exists "site_settings_public_read" on public.site_settings;
drop policy if exists "chat_messages_public_read" on public.chat_messages;
drop policy if exists "profiles_self_read" on public.profiles;
drop policy if exists "wallet_balances_self_read" on public.wallet_balances;
drop policy if exists "ledger_entries_self_read" on public.ledger_entries;
drop policy if exists "game_rounds_self_read" on public.game_rounds;

-- Non-sensitive global config and lobby chat can be read safely
create policy "site_settings_public_read"
  on public.site_settings for select
  using (true);

create policy "chat_messages_public_read"
  on public.chat_messages for select
  using (true);

-- Authenticated Supabase Auth users (if later linked) may only read their own records
create policy "profiles_self_read"
  on public.profiles for select
  using (auth.uid()::text = id);

create policy "wallet_balances_self_read"
  on public.wallet_balances for select
  using (auth.uid()::text = user_id);

create policy "ledger_entries_self_read"
  on public.ledger_entries for select
  using (auth.uid()::text = user_id);

create policy "game_rounds_self_read"
  on public.game_rounds for select
  using (auth.uid()::text = user_id);

-- No public/anon INSERT, UPDATE, or DELETE policies on any table.
-- Server-side Express API handles all mutations with SUPABASE_SERVICE_ROLE_KEY.
