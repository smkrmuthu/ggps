-- Run this ONCE in the Supabase SQL editor before deleting the project.
-- It returns a single cell of SQL for Cloudflare D1. Copy the cell into db/import.sql, then:
--   npx wrangler d1 execute ggps --remote --file=db/import.sql
-- Row ids are kept, so the customer ids inside each month's quantities still match.
-- Passwords cannot be moved (Supabase hashes them differently): recreate each user with
--   npm run user:create -- <email> <admin|master> --remote
-- The user list is printed at the top of the output as comments.

create or replace function pg_temp.sq(t text) returns text language sql immutable as $$
  select case when t is null then 'NULL' else '''' || replace(t, '''', '''''') || '''' end
$$;
create or replace function pg_temp.ts(t timestamptz) returns text language sql immutable as $$
  select pg_temp.sq(to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
$$;

select string_agg(stmt, E'\n' order by ord, id) as sql_for_d1
from (
  select 0 as ord, 0::bigint as id, '-- users to recreate with npm run user:create:' as stmt
  union all
  select 1, 0, '--   ' || u.email || '  ' || coalesce(p.role, 'admin')
    from auth.users u left join public.profiles p on p.id = u.id
  union all
  select 2, 0, 'DELETE FROM entry_log; DELETE FROM entries; DELETE FROM ie_entries; DELETE FROM options; DELETE FROM customers;'
  union all
  select 3, id, 'INSERT INTO customers (id, name, color, deleted, created_at) VALUES ('
    || id || ',' || pg_temp.sq(name) || ',' || pg_temp.sq(color) || ',' || (case when deleted then 1 else 0 end)
    || ',' || pg_temp.ts(created_at) || ');' from public.customers
  union all
  select 4, id, 'INSERT INTO options (id, kind, name, ask) VALUES ('
    || id || ',' || pg_temp.sq(kind) || ',' || pg_temp.sq(name) || ',' || (case when ask then 1 else 0 end) || ');'
    from public.options
  union all
  select 5, id, 'INSERT INTO entries (id, ym, q, created_at) VALUES ('
    || id || ',' || pg_temp.sq(ym) || ',' || pg_temp.sq(q::text) || ',' || pg_temp.ts(created_at) || ');'
    from public.entries
  union all
  select 6, id, 'INSERT INTO ie_entries (id, ym, type, descr, product, amount, remarks, created_at) VALUES ('
    || id || ',' || pg_temp.sq(ym) || ',' || pg_temp.sq(type) || ',' || pg_temp.sq(descr) || ',' || pg_temp.sq(product)
    || ',' || amount::text || ',' || pg_temp.sq(remarks) || ',' || pg_temp.ts(created_at) || ');'
    from public.ie_entries
  union all
  select 7, id, 'INSERT INTO entry_log (id, ts, by_user, action, ym, q, pv) VALUES ('
    || id || ',' || pg_temp.ts(ts) || ',' || pg_temp.sq(by_user) || ',' || pg_temp.sq(action) || ',' || pg_temp.sq(ym)
    || ',' || pg_temp.sq(q::text) || ',' || pg_temp.sq(pv::text) || ');'
    from public.entry_log
) s;
