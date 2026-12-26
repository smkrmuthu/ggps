# GGPS Statistics & Production System

Dashboard and management app for tracking Ground Granulated Blast-furnace Slag (GGBS) quantities per customer, income/expense, and profit/loss, plus a separate Flyash cash ledger.

## Tech Stack
- **Frontend**: React 18, Vite, Tailwind CSS 3 (compiled at build time)
- **Backend**: Cloudflare Worker ([worker/index.js](worker/index.js)) serving `/api/*` and the built site
- **Database**: Cloudflare D1 (SQLite), schema in [db/schema.sql](db/schema.sql)
- **Auth**: email + password (PBKDF2), HttpOnly session cookie, 30 days; 5 failed logins locks an email for 15 minutes

Roles are enforced in the Worker (each role is sent only its own data): **Master Admins** (`master`) can add/edit/delete everything; **Admins** (`admin`) get a read-only dashboard; **Flyash users** (`flyash`) get only the Flyash Cash Summary and Flyash Income / Expense pages, and can add, edit and delete Flyash entries and installments. The Flyash opening balance and dropdowns stay Master-only.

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
The route/custom domain is set in [wrangler.jsonc](wrangler.jsonc).

### Upgrading a database created before the `flyash` role
```bash
npm run db:migrate:roles:remote      # production D1 (run before deploying)
```
It rebuilds the users table to allow the new role, keeping every user, password and signed-in session. Safe to re-run.

### Upgrading a database created before the Flyash tabs
Run the migration once, **before** deploying the new code (it is safe to re-run):
```bash
npm run db:migrate:flyash:remote     # production D1
npm run db:migrate:flyash            # local D1
```
It adds the `flyash_entries` and `settings` tables, lets the options table hold the two Flyash lists (keeping every existing option and its id), and adds the default Flyash descriptions. Fresh databases created from `db/schema.sql` already include all of this. Add more users any time in **Master → User accounts** (Add user, Change role, Change password), or with `user:create` (role `master`, `admin` or `flyash`) (re-running it for an email resets that password and signs them out).

> Cloudflare Workers **Free** has a 10 ms CPU limit per request. PBKDF2 sign-in can exceed it on Free; if sign-in fails with error 1102, use the Paid plan. Only sign-in is affected, other requests are cheap.

## Moving data from Supabase
1. In the Supabase SQL editor, run [scripts/export-from-supabase.sql](scripts/export-from-supabase.sql). Copy the single result cell into `db/import.sql`.
2. `npm run db:init:remote`, then `npx wrangler d1 execute ggps --remote --file=db/import.sql` (it replaces the default customers/options with yours, keeping ids). Then `npm run db:migrate:flyash:remote` to add back the default Flyash descriptions the import removed.
3. Recreate each user listed at the top of the export with `npm run user:create -- <email> <role> --remote`. Passwords can't be copied across.
4. Sign in and check the dashboard totals against the old site **before** deleting the Supabase project.

## Tabs
- **Dashboard** (everyone): month / financial-year / date-range views, KPI hero, per-customer and finance charts.
- **GGBS Summary** (Master): one quantity entry per month, per customer. Income and expense are read-only here and come from the ledger. Edit History is written by the Worker in the same transaction as each change.
- **Income / Expense** (Master): ledger with filters, All Entries / Monthly views.
- **Flyash Cash Summary** (Master): month-by-month cash position from the Flyash opening balance: opening balance, income (billed), expense, pending, closing balance (COB) and profit/loss. Entries dated before the opening balance date are left out.
- **Flyash Income / Expense** (Master): dated ledger with optional quantity. Income can be fully or partially received; pending amounts are collected as installments (date, amount, remarks). Filters, All Entries / Monthly views, and Export to Excel of the filtered rows.
- **Master** (Master): user accounts (add, change role, change password; you can't change your own role, and there is always at least one Master Admin), customers (name, colour, remove/restore), the Flyash opening balance, GGBS dropdowns (Expense / Income / Product) and Flyash dropdowns (Income / Expense).

Data refreshes every 20 seconds and whenever the browser tab is shown again (D1 has no realtime push).

## Project Structure
```
GGPS/
├── index.html, vite.config.js, tailwind.config.js
├── wrangler.jsonc               # Worker, static assets, D1 binding, route
├── db/schema.sql                # D1 tables (safe to re-run)
├── db/migrate-flyash.sql        # one-off upgrade for pre-Flyash databases
├── db/migrate-roles.sql         # one-off upgrade allowing the flyash role
├── worker/index.js              # API: auth, validation, role checks, audit log
├── scripts/
│   ├── create-user.mjs          # Add a user / reset a password
│   └── export-from-supabase.sql # One-off data export from Supabase
├── public/                      # Logo, favicon, _headers (security headers)
└── src/
    ├── main.jsx, App.jsx        # Shell, data loading/polling, API calls
    ├── lib/api.js               # fetch wrapper
    ├── utils/                   # formatters, date helpers, monthly aggregation, flyash helpers
    └── components/              # Dashboard, QtyTab, IETab/IEForm, Flyash*, MasterTab, Login, Chart, ...
```
