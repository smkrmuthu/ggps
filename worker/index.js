// GGPS API on Cloudflare Workers + D1. Replaces Supabase Auth, RLS and the audit trigger.
// Static files are served by the assets binding; only /api/* runs this code.

const COOKIE = 'ggps_session';
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100000; // Workers' WebCrypto maximum
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 15 * 60 * 1000;

const enc = new TextEncoder();

// ---------- helpers ----------

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }
  });

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const bad = (msg) => new HttpError(400, msg);

const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

const sha256 = async (s) => toHex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

// Stored as pbkdf2$<iterations>$<salt b64>$<hash b64>. scripts/create-user.mjs writes the same format.
async function verifyPassword(password, stored) {
  const [alg, iter, salt, hash] = String(stored).split('$');
  if (alg !== 'pbkdf2' || !hash) return false;
  const got = new Uint8Array(await derive(password, fromB64(salt), +iter));
  const want = fromB64(hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toB64(salt)}$${toB64(hash)}`;
}

const DUMMY_HASH = `pbkdf2$${PBKDF2_ITERATIONS}$${toB64(new Uint8Array(16))}$${toB64(new Uint8Array(32))}`;

const r2 = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;

function cookieOf(request, name) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}

async function currentUser(request, env) {
  const token = cookieOf(request, COOKIE);
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(await sha256(token), Date.now())
    .first();
  return row || null;
}

async function requireUser(request, env) {
  const u = await currentUser(request, env);
  if (!u) throw new HttpError(401, 'Not signed in.');
  return u;
}

async function requireMaster(request, env) {
  const u = await requireUser(request, env);
  if (u.role !== 'master') throw new HttpError(403, 'Master Admin access required.');
  return u;
}

// Flyash pages: Master Admins, plus 'flyash' users who see nothing else.
async function requireFlyash(request, env) {
  const u = await requireUser(request, env);
  if (u.role !== 'master' && u.role !== 'flyash') throw new HttpError(403, 'Flyash access required.');
  return u;
}

async function body(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    throw bad('Expected a JSON body.');
  }
  try {
    const b = await request.json();
    if (!b || typeof b !== 'object') throw 0;
    return b;
  } catch {
    throw bad('Invalid JSON body.');
  }
}

// ---------- validation ----------

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

function ymOf(v) {
  if (typeof v !== 'string' || !YM.test(v)) throw bad('Invalid month.');
  // allow up to 14h ahead of UTC so users east of UTC can enter the month that just started
  const t = new Date(Date.now() + 14 * 3600 * 1000);
  const cur = t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0');
  if (v > cur) throw bad('Future months are not allowed.');
  return v;
}

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// A real calendar date, not in the future (same 14h allowance as ymOf).
function dateOf(v, label = 'Date') {
  if (typeof v !== 'string' || !DATE.test(v)) throw bad(`${label} is invalid.`);
  const d = new Date(v + 'T00:00:00Z');
  if (d.toISOString().slice(0, 10) !== v) throw bad(`${label} is invalid.`);
  if (v > new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 10)) {
    throw bad(`${label} can't be in the future.`);
  }
  return v;
}

function text(v, label, max, required = true) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw bad(`${label} is required.`);
  if (s.length > max) throw bad(`${label} is too long.`);
  return s;
}

async function qOf(env, v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad('Invalid quantities.');
  const ids = new Set((await env.DB.prepare('SELECT id FROM customers').all()).results.map((r) => String(r.id)));
  const out = {};
  for (const k of Object.keys(v)) {
    if (!ids.has(k)) throw bad('Unknown customer.');
    const n = Number(v[k]);
    if (!Number.isFinite(n) || n < 0 || n > 1e9) throw bad('Quantities must be numbers of 0 or more.');
    out[k] = r2(n);
  }
  return out;
}

function ieOf(b) {
  if (b.type !== 'Income' && b.type !== 'Expense') throw bad('Invalid type.');
  const amount = r2(b.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e13) throw bad('Amount must be greater than 0.');
  const row = {
    ym: ymOf(b.ym),
    type: b.type,
    descr: text(b.descr, 'Description', 100),
    product: text(b.product, 'Product', 100, false),
    amount,
    remarks: text(b.remarks, 'Remarks', 500, false)
  };
  if (row.descr === 'Other' && !row.remarks) throw bad('Remarks are required when Other is selected.');
  return row;
}

// Installments received against a Flyash income entry. Their total can't exceed the amount.
function receiptsOf(v, amount) {
  if (!Array.isArray(v) || v.length > 500) throw bad('Invalid installments.');
  const out = v.map((x) => {
    if (!x || typeof x !== 'object') throw bad('Invalid installments.');
    const a = r2(x.amount);
    if (!Number.isFinite(a) || a <= 0) throw bad('Each installment must be greater than 0.');
    return { date: dateOf(x.date, 'Installment date'), amount: a, remarks: text(x.remarks, 'Remarks', 200, false) };
  });
  if (r2(out.reduce((s, x) => s + x.amount, 0)) > amount) {
    throw bad('Installments received are more than the amount.');
  }
  return out;
}

function flyashOf(b) {
  if (b.type !== 'Income' && b.type !== 'Expense') throw bad('Invalid type.');
  const amount = r2(b.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e13) throw bad('Amount must be greater than 0.');
  let qty = null;
  if (b.qty !== null && b.qty !== undefined && b.qty !== '') {
    qty = Number(b.qty);
    if (!Number.isFinite(qty) || qty < 0 || qty > 1e9) throw bad('Quantity must be 0 or more, or blank.');
  }
  return {
    date: dateOf(b.date),
    type: b.type,
    descr: text(b.descr, 'Description', 100),
    amount,
    remarks: text(b.remarks, 'Remarks', 500, false),
    qty,
    receipts: b.type === 'Income' ? receiptsOf(b.receipts || [], amount) : []
  };
}

// Run a D1 batch (one transaction) and turn constraint failures into friendly 409s.
async function batch(env, stmts, dupMsg = 'That already exists.') {
  try {
    return await env.DB.batch(stmts);
  } catch (e) {
    if (/UNIQUE constraint/i.test(String(e.message))) throw new HttpError(409, dupMsg);
    throw e;
  }
}

const logStmt = (env, who, action, ym, q, pv = null) =>
  env.DB.prepare('INSERT INTO entry_log (by_user, action, ym, q, pv) VALUES (?, ?, ?, ?, ?)').bind(
    who,
    action,
    ym,
    JSON.stringify(q),
    pv === null ? null : JSON.stringify(pv)
  );

// ---------- routes ----------

const routes = [];
const route = (method, path, handler) =>
  routes.push([method, new RegExp('^' + path.replace(/:id/g, '(\\d+)') + '$'), handler]);

route('POST', '/api/login', async (request, env) => {
  const b = await body(request);
  const email = text(b.email, 'Email', 254).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  if (!password || password.length > 256) throw bad('Enter your email and password.');

  const since = Date.now() - FAIL_WINDOW_MS;
  const fails = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE email = ? AND ts > ?')
    .bind(email, since)
    .first();
  if (fails.n >= MAX_FAILS) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');

  const user = await env.DB.prepare('SELECT id, email, role, password_hash FROM users WHERE email = ?')
    .bind(email)
    .first();
  // verify against a dummy hash when the user is unknown so timing doesn't reveal which emails exist
  const ok = await verifyPassword(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO login_attempts (email, ts) VALUES (?, ?)').bind(email, Date.now()),
      env.DB.prepare('DELETE FROM login_attempts WHERE ts < ?').bind(since)
    ]);
    throw new HttpError(401, 'Invalid email or password.');
  }

  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_attempts WHERE email = ? OR ts < ?').bind(email, since),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(
      await sha256(token),
      user.id,
      now + SESSION_DAYS * 86400000
    )
  ]);

  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return json({ email: user.email, role: user.role }, 200, {
    'set-cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`
  });
});

route('POST', '/api/logout', async (request, env) => {
  const token = cookieOf(request, COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
});

route('GET', '/api/me', async (request, env) => {
  const u = await currentUser(request, env);
  return json(u ? { email: u.email, role: u.role } : null);
});

const flyashStmts = (env) => [
  env.DB.prepare('SELECT id, date, type, descr, amount, remarks, qty, receipts, created_at FROM flyash_entries ORDER BY date, id'),
  env.DB.prepare("SELECT value FROM settings WHERE key = 'flyash_opening'")
];
const flyashOut = (f, s) => ({
  flyash: f ? f.results.map((r) => ({ ...r, receipts: JSON.parse(r.receipts) })) : [],
  flyashOpening: s && s.results[0] ? JSON.parse(s.results[0].value) : null
});

// Each role gets only what its pages show: Admin = GGBS dashboard data, Flyash user = Flyash only,
// Master = everything.
route('GET', '/api/data', async (request, env) => {
  const u = await requireUser(request, env);
  const empty = { role: u.role, customers: [], entries: [], ie: [], options: [], log: [], flyash: [], flyashOpening: null };

  if (u.role === 'flyash') {
    const [o, f, s] = await env.DB.batch([
      env.DB.prepare("SELECT id, kind, name, ask FROM options WHERE kind IN ('flyashIncome','flyashExpense') ORDER BY id"),
      ...flyashStmts(env)
    ]);
    return json({ ...empty, options: o.results.map((r) => ({ ...r, ask: !!r.ask })), ...flyashOut(f, s) });
  }

  const stmts = [
    env.DB.prepare('SELECT id, name, color, deleted FROM customers ORDER BY id'),
    env.DB.prepare('SELECT id, ym, q, created_at FROM entries ORDER BY ym'),
    env.DB.prepare('SELECT id, ym, type, descr, product, amount, remarks, created_at FROM ie_entries ORDER BY ym, id'),
    env.DB.prepare('SELECT id, kind, name, ask FROM options ORDER BY id')
  ];
  if (u.role === 'master') {
    stmts.push(
      env.DB.prepare('SELECT id, ts, by_user, action, ym, q, pv FROM entry_log ORDER BY id DESC LIMIT 500'),
      ...flyashStmts(env)
    );
  }
  const [c, e, i, o, l, f, s] = await env.DB.batch(stmts);
  return json({
    ...empty,
    customers: c.results.map((r) => ({ ...r, deleted: !!r.deleted })),
    entries: e.results.map((r) => ({ ...r, q: JSON.parse(r.q) })),
    ie: i.results,
    options: o.results.map((r) => ({ ...r, ask: !!r.ask })),
    log: l ? l.results.map((r) => ({ ...r, q: JSON.parse(r.q), pv: r.pv ? JSON.parse(r.pv) : null })) : [],
    ...flyashOut(f, s)
  });
});

// --- GGBS quantity entries (+ audit log, written in the same transaction) ---

route('POST', '/api/entries', async (request, env) => {
  const u = await requireMaster(request, env);
  const b = await body(request);
  const ym = ymOf(b.ym);
  const q = await qOf(env, b.q);
  await batch(
    env,
    [
      env.DB.prepare('INSERT INTO entries (ym, q) VALUES (?, ?)').bind(ym, JSON.stringify(q)),
      logStmt(env, u.email, 'Added', ym, q)
    ],
    `An entry for ${ym} already exists. Edit that month instead.`
  );
  return json({ ok: true });
});

route('PUT', '/api/entries/:id', async (request, env, id) => {
  const u = await requireMaster(request, env);
  const b = await body(request);
  const ym = ymOf(b.ym);
  const q = await qOf(env, b.q);
  const old = await env.DB.prepare('SELECT ym, q FROM entries WHERE id = ?').bind(id).first();
  if (!old) throw new HttpError(404, 'This entry no longer exists.');
  const oldQ = JSON.parse(old.q);

  const stmts = [env.DB.prepare('UPDATE entries SET ym = ?, q = ? WHERE id = ?').bind(ym, JSON.stringify(q), id)];
  if (ym !== old.ym) {
    stmts.push(logStmt(env, u.email, 'Deleted', old.ym, oldQ), logStmt(env, u.email, 'Added', ym, q));
  } else if (JSON.stringify(q) !== JSON.stringify(oldQ)) {
    stmts.push(logStmt(env, u.email, 'Edited', ym, q, oldQ));
  }
  await batch(env, stmts, `An entry for ${ym} already exists. Edit that month instead.`);
  return json({ ok: true });
});

route('DELETE', '/api/entries/:id', async (request, env, id) => {
  const u = await requireMaster(request, env);
  const old = await env.DB.prepare('SELECT ym, q FROM entries WHERE id = ?').bind(id).first();
  if (!old) return json({ ok: true });
  await batch(env, [
    env.DB.prepare('DELETE FROM entries WHERE id = ?').bind(id),
    logStmt(env, u.email, 'Deleted', old.ym, JSON.parse(old.q))
  ]);
  return json({ ok: true });
});

route('DELETE', '/api/log', async (request, env) => {
  await requireMaster(request, env);
  await env.DB.prepare('DELETE FROM entry_log').run();
  return json({ ok: true });
});

// --- Income / expense ledger ---

route('POST', '/api/ie', async (request, env) => {
  await requireMaster(request, env);
  const r = ieOf(await body(request));
  await env.DB.prepare('INSERT INTO ie_entries (ym, type, descr, product, amount, remarks) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(r.ym, r.type, r.descr, r.product, r.amount, r.remarks)
    .run();
  return json({ ok: true });
});

route('PUT', '/api/ie/:id', async (request, env, id) => {
  await requireMaster(request, env);
  const r = ieOf(await body(request));
  const res = await env.DB.prepare(
    'UPDATE ie_entries SET ym = ?, type = ?, descr = ?, product = ?, amount = ?, remarks = ? WHERE id = ?'
  )
    .bind(r.ym, r.type, r.descr, r.product, r.amount, r.remarks, id)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'This entry no longer exists.');
  return json({ ok: true });
});

route('DELETE', '/api/ie/:id', async (request, env, id) => {
  await requireMaster(request, env);
  await env.DB.prepare('DELETE FROM ie_entries WHERE id = ?').bind(id).run();
  return json({ ok: true });
});

// --- Flyash ledger (Master or Flyash users; the opening balance below is Master-only) ---

route('POST', '/api/flyash', async (request, env) => {
  await requireFlyash(request, env);
  const r = flyashOf(await body(request));
  await env.DB.prepare(
    'INSERT INTO flyash_entries (date, type, descr, amount, remarks, qty, receipts) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(r.date, r.type, r.descr, r.amount, r.remarks, r.qty, JSON.stringify(r.receipts))
    .run();
  return json({ ok: true });
});

route('PUT', '/api/flyash/:id', async (request, env, id) => {
  await requireFlyash(request, env);
  const r = flyashOf(await body(request));
  const res = await env.DB.prepare(
    'UPDATE flyash_entries SET date = ?, type = ?, descr = ?, amount = ?, remarks = ?, qty = ?, receipts = ? WHERE id = ?'
  )
    .bind(r.date, r.type, r.descr, r.amount, r.remarks, r.qty, JSON.stringify(r.receipts), id)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'This entry no longer exists.');
  return json({ ok: true });
});

// Installments only, checked against the amount stored on the server.
route('PUT', '/api/flyash/:id/receipts', async (request, env, id) => {
  await requireFlyash(request, env);
  const b = await body(request);
  const row = await env.DB.prepare('SELECT type, amount FROM flyash_entries WHERE id = ?').bind(id).first();
  if (!row) throw new HttpError(404, 'This entry no longer exists.');
  if (row.type !== 'Income') throw bad('Only income entries have installments.');
  const list = receiptsOf(b.receipts, r2(row.amount));
  await env.DB.prepare('UPDATE flyash_entries SET receipts = ? WHERE id = ?').bind(JSON.stringify(list), id).run();
  return json({ ok: true });
});

route('DELETE', '/api/flyash/:id', async (request, env, id) => {
  await requireFlyash(request, env);
  await env.DB.prepare('DELETE FROM flyash_entries WHERE id = ?').bind(id).run();
  return json({ ok: true });
});

route('PUT', '/api/settings/flyash-opening', async (request, env) => {
  await requireMaster(request, env);
  const b = await body(request);
  const amount = r2(b.amount);
  if (b.amount === '' || b.amount === null || !Number.isFinite(amount) || amount < 0 || amount > 1e13) {
    throw bad('Enter a valid Flyash opening balance.');
  }
  const value = JSON.stringify({ amount, date: dateOf(b.date) });
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('flyash_opening', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  )
    .bind(value)
    .run();
  return json({ ok: true });
});

// --- Customers (soft delete only) ---

const COLOR = /^#[0-9a-fA-F]{6}$/;

route('POST', '/api/customers', async (request, env) => {
  await requireMaster(request, env);
  const b = await body(request);
  const color = COLOR.test(b.color) ? b.color : '#94A3B8';
  await batch(
    env,
    [env.DB.prepare('INSERT INTO customers (name, color) VALUES (?, ?)').bind(text(b.name, 'Name', 60), color)],
    'A customer with that name already exists.'
  );
  return json({ ok: true });
});

route('PUT', '/api/customers/:id', async (request, env, id) => {
  await requireMaster(request, env);
  const b = await body(request);
  const sets = [];
  const vals = [];
  if ('name' in b) {
    sets.push('name = ?');
    vals.push(text(b.name, 'Name', 60));
  }
  if ('color' in b) {
    if (!COLOR.test(b.color)) throw bad('Invalid colour.');
    sets.push('color = ?');
    vals.push(b.color);
  }
  if ('deleted' in b) {
    sets.push('deleted = ?');
    vals.push(b.deleted ? 1 : 0);
  }
  if (!sets.length) throw bad('Nothing to update.');
  await batch(
    env,
    [env.DB.prepare(`UPDATE customers SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id)],
    'A customer with that name already exists.'
  );
  return json({ ok: true });
});

// --- Dropdown options ---

const KINDS = ['expense', 'income', 'product', 'flyashIncome', 'flyashExpense'];

route('POST', '/api/options', async (request, env) => {
  await requireMaster(request, env);
  const b = await body(request);
  if (!KINDS.includes(b.kind)) throw bad('Invalid list.');
  await batch(
    env,
    [env.DB.prepare('INSERT INTO options (kind, name, ask) VALUES (?, ?, 0)').bind(b.kind, text(b.name, 'Name', 60))],
    'That option already exists in this list.'
  );
  return json({ ok: true });
});

route('PUT', '/api/options/:id', async (request, env, id) => {
  await requireMaster(request, env);
  const b = await body(request);
  if (typeof b.ask !== 'boolean') throw bad('Nothing to update.');
  await env.DB.prepare('UPDATE options SET ask = ? WHERE id = ?').bind(b.ask ? 1 : 0, id).run();
  return json({ ok: true });
});

route('DELETE', '/api/options/:id', async (request, env, id) => {
  await requireMaster(request, env);
  await env.DB.prepare('DELETE FROM options WHERE id = ?').bind(id).run();
  return json({ ok: true });
});

// --- User accounts (Master only) ---

route('GET', '/api/users', async (request, env) => {
  await requireMaster(request, env);
  const { results } = await env.DB.prepare(
    "SELECT id, email, role FROM users ORDER BY CASE role WHEN 'master' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, email"
  ).all();
  return json(results);
});

const ROLES = ['master', 'admin', 'flyash'];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

route('POST', '/api/users', async (request, env) => {
  await requireMaster(request, env);
  const b = await body(request);
  const email = text(b.email, 'Email', 254).toLowerCase();
  if (!EMAIL.test(email)) throw bad('Enter a valid email address.');
  if (!ROLES.includes(b.role)) throw bad('Choose a role.');
  const password = typeof b.password === 'string' ? b.password : '';
  if (password.length < 10) throw bad('Password must be at least 10 characters.');
  if (password.length > 256) throw bad('Password is too long.');
  await batch(
    env,
    [env.DB.prepare('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)').bind(email, await hashPassword(password), b.role)],
    'A user with that email already exists.'
  );
  return json({ ok: true });
});

// The role is read on every request, so a change applies at once without signing the user out.
route('PUT', '/api/users/:id/role', async (request, env, id) => {
  const me = await requireMaster(request, env);
  const b = await body(request);
  if (!ROLES.includes(b.role)) throw bad('Choose a role.');
  if (id === me.id) throw bad("You can't change your own role. Ask another Master Admin.");
  const target = await env.DB.prepare('SELECT role FROM users WHERE id = ?').bind(id).first();
  if (!target) throw new HttpError(404, 'User not found.');
  // Only one statement, and the guard is inside it, so two simultaneous demotions can't remove every Master.
  const res = await env.DB.prepare(
    `UPDATE users SET role = ? WHERE id = ?
       AND (? = 'master' OR role != 'master' OR (SELECT COUNT(*) FROM users WHERE role = 'master') > 1)`
  )
    .bind(b.role, id, b.role)
    .run();
  if (!res.meta.changes) throw bad('At least one Master Admin is needed.');
  return json({ ok: true });
});

// Changing someone else's password signs them out. Changing your own needs the current password
// and keeps this browser signed in (other devices are signed out).
route('PUT', '/api/users/:id/password', async (request, env, id) => {
  const me = await requireMaster(request, env);
  const b = await body(request);
  const password = typeof b.password === 'string' ? b.password : '';
  if (password.length < 10) throw bad('Password must be at least 10 characters.');
  if (password.length > 256) throw bad('Password is too long.');

  const target = await env.DB.prepare('SELECT id, email FROM users WHERE id = ?').bind(id).first();
  if (!target) throw new HttpError(404, 'User not found.');

  if (target.id === me.id) {
    const since = Date.now() - FAIL_WINDOW_MS;
    const fails = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE email = ? AND ts > ?')
      .bind(me.email, since)
      .first();
    if (fails.n >= MAX_FAILS) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');
    const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(me.id).first();
    const current = typeof b.current === 'string' ? b.current : '';
    // 400 rather than 401, so the app doesn't mistake it for an expired session
    if (!current || !(await verifyPassword(current, row.password_hash))) {
      await env.DB.prepare('INSERT INTO login_attempts (email, ts) VALUES (?, ?)').bind(me.email, Date.now()).run();
      throw bad('Current password is incorrect.');
    }
  }

  const keep = target.id === me.id ? await sha256(cookieOf(request, COOKIE)) : '';
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(password), id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(id, keep),
    env.DB.prepare('DELETE FROM login_attempts WHERE email = ?').bind(target.email)
  ]);
  return json({ ok: true });
});

// ---------- entry ----------

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    try {
      // Cookies are SameSite=Strict already; this also rejects cross-site writes from older browsers.
      if (request.method !== 'GET') {
        const origin = request.headers.get('origin');
        if (origin) {
          const h = new URL(origin).host;
          if (h !== url.host && h !== request.headers.get('host')) throw new HttpError(403, 'Cross-site request blocked.');
        }
      }

      for (const [method, re, handler] of routes) {
        const m = url.pathname.match(re);
        if (m && method === request.method) {
          return await handler(request, env, ...m.slice(1).map(Number));
        }
      }
      throw new HttpError(404, 'Not found.');
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Server error.' }, 500);
    }
  }
};
