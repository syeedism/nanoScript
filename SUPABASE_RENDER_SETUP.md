# Supabase + Render Integration Patch Guide

This repository is pre-wired for **Supabase PostgreSQL** and **Render** deployment while keeping full zero-backend fallback in local preview.

## 1. Set Up Supabase
1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** → paste the entire contents of `supabase/schema.sql` → click **Run**.
   - Creates `profiles`, `wallet_balances`, `ledger_entries`, `game_rounds`, `site_settings`, `chat_messages`, `admin_audit_log`, and `admin_sessions`.
   - Enables Row Level Security (RLS) on every table so only the server using `SUPABASE_SERVICE_ROLE_KEY` can mutate data.
3. Open **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY` *(server-only — never expose in client code)*
   - **anon public key** → `SUPABASE_ANON_KEY` *(optional, for future client auth)*

## 2. Deploy on Render
1. Push this repo to GitHub.
2. In Render Dashboard, click **New → Blueprint** and select the repo (`render.yaml` is detected automatically).
   - Build command: `npm ci && npm run build` (builds Vite frontend `dist/` + bundled server `dist-server/server.mjs`)
   - Start command: `npm run start:prod`
   - Health check path: `/api/health`
3. Set these Environment Variables in Render:
   - `ADMIN_EMAIL` (defaults to `syeedly@gmail.com`)
   - `ADMIN_PASSWORD` (your real private admin password)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_ANON_KEY` *(optional)*
   - `ALLOWED_ORIGIN` *(optional — only needed if hosting frontend on a separate domain)*

## 3. Verify After Deploy
- `GET https://<your-render-url>/api/health` should return:
  `{ "ok": true, "supabase": { "configured": true, "reachable": true } }`
- `GET https://<your-render-url>/api/config/public` should return `supabaseEnabled: true`.
- The app automatically hot-attaches the Supabase `DatabaseProvider` plugin (`src/sdk/supabasePlugin.ts`) on startup whenever the server detects valid Supabase env vars, persists admin sessions across Render restarts, and writes game rounds and audit logs to Postgres.
