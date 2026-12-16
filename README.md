# GGPS Statistics & Production System

Dashboard and management app for tracking Ground Granulated Blast-furnace Slag (GGBS) quantities per customer, income/expense, and profit/loss.

## Tech Stack
- **Frontend**: React 18, Vite, Tailwind CSS 3 (compiled at build time)
- **Backend**: Cloudflare Worker ([worker/index.js](worker/index.js)) serving `/api/*` and the built site
- **Database**: Cloudflare D1 (SQLite), schema in [db/schema.sql](db/schema.sql)
- **Auth**: email + password (PBKDF2), HttpOnly session cookie, 30 days; 5 failed logins locks an email for 15 minutes

Roles are enforced in the Worker: **Master Admins** can add/edit/delete everything; **Admins** get a read-only dashboard.

## Local development
```bash
npm install
npm run db:init                                   # create tables in local D1
npm run user:create -- you@company.com master     # prompts for a password (min 10 chars)
npm run dev:api                                   # Worker + local D1 on :8787 (terminal 1)
npm run dev                                       # Vite on :3000, proxies /api (terminal 2)
```

## Deploying to mtpl.oneuptech.co
```bash
npx wrangler login
npx wrangler d1 create ggps          # paste the printed database_id into wrangler.jsonc
npm run db:init:remote               # create tables + default customers/options
npm run user:create -- you@company.com master --remote
npm run deploy                       # builds, then deploys the Worker + static files
```
The route/custom domain is set in [wrangler.jsonc](wrangler.jsonc). Add more users any time with `user:create` (re-running it for an email resets that password and signs them out).

> Cloudflare Workers **Free** has a 10 ms CPU limit per request. PBKDF2 sign-in can exceed it on Free; if sign-in fails with error 1102, use the Paid plan. Only sign-in is affected, other requests are cheap.

## Moving data from Supabase
1. In the Supabase SQL editor, run [scripts/export-from-supabase.sql](scripts/export-from-supabase.sql). Copy the single result cell into `db/import.sql`.
2. `npm run db:init:remote`, then `npx wrangler d1 execute ggps --remote --file=db/import.sql` (it replaces the default customers/options with yours, keeping ids).
3. Recreate each user listed at the top of the export with `npm run user:create -- <email> <role> --remote`. Passwords can't be copied across.
4. Sign in and check the dashboard totals against the old site **before** deleting the Supabase project.

## Tabs
- **Dashboard** (everyone): month / financial-year / date-range views, KPI hero, per-customer and finance charts.
- **GGBS Summary** (Master): one quantity entry per month, per customer. Income and expense are read-only here and come from the ledger. Edit History is written by the Worker in the same transaction as each change.
- **Income / Expense** (Master): ledger with filters, All Entries / Monthly views.
- **Master** (Master): customers (name, colour, remove/restore) and the Expense / Income / Product dropdown options.

Data refreshes every 20 seconds and whenever the browser tab is shown again (D1 has no realtime push).

## Project Structure
```
GGPS/
├── index.html, vite.config.js, tailwind.config.js
├── wrangler.jsonc               # Worker, static assets, D1 binding, route
├── db/schema.sql                # D1 tables (safe to re-run)
├── worker/index.js              # API: auth, validation, role checks, audit log
├── scripts/
│   ├── create-user.mjs          # Add a user / reset a password
│   └── export-from-supabase.sql # One-off data export from Supabase
├── public/                      # Logo, favicon, _headers (security headers)
└── src/
    ├── main.jsx, App.jsx        # Shell, data loading/polling, API calls
    ├── lib/api.js               # fetch wrapper
    ├── utils/                   # formatters, date helpers, monthly aggregation
    └── components/              # Dashboard, QtyTab, IETab/IEForm, MasterTab, Login, Chart, ...
```
