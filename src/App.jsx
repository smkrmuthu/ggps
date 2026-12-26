import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { call } from './lib/api';
import { r2 } from './utils/formatters';
import { aggregate } from './utils/aggregate';
import { Login } from './components/Login';
import { Dashboard } from './components/Dashboard';
import { QtyTab } from './components/QtyTab';
import { IETab } from './components/IETab';
import { MasterTab } from './components/MasterTab';
import { FlyashIETab } from './components/FlyashIETab';
import { FlyashSummary } from './components/FlyashSummary';
import { fromFly, toFly } from './utils/flyash';
import { Brand } from './components/Common';
import { IC } from './components/Icons';

const TITLES = {
  dash: 'Dashboard',
  qty: 'GGBS Summary',
  ie: 'Income / Expense',
  flysum: 'Flyash Cash Summary',
  flyie: 'Flyash Income / Expense',
  master: 'Master'
};
// Pages each role can open; the first one is where they land after signing in.
const ALL_TABS = [
  ['dash', 'Dashboard', 'grid'],
  ['qty', 'GGBS Summary', 'list'],
  ['ie', 'Income / Expense', 'cash'],
  ['flysum', 'Flyash Cash Summary', 'list'],
  ['flyie', 'Flyash Income / Expense', 'cash'],
  ['master', 'Master', 'cog']
];
const ROLE_TABS = {
  master: ['dash', 'qty', 'ie', 'flysum', 'flyie', 'master'],
  admin: ['dash'],
  flyash: ['flysum', 'flyie']
};
const ROLE_LABEL = { master: 'Master Admin', admin: 'Admin', flyash: 'Flyash User' };

const toQ = (q) => {
  const o = {};
  Object.keys(q || {}).forEach((k) => {
    o[k] = r2(q[k]);
  });
  return o;
};

const fromEntry = (r) => ({ id: r.id, ym: r.ym, q: toQ(r.q), ts: Date.parse(r.created_at) || Date.now() });
const fromIe = (r) => ({
  id: r.id,
  ym: r.ym,
  type: r.type,
  desc: r.descr,
  product: r.product || '',
  amount: +r.amount,
  remarks: r.remarks || '',
  ts: Date.parse(r.created_at) || Date.now()
});
const fromLog = (r) => ({
  id: r.id,
  ts: Date.parse(r.ts) || Date.now(),
  by: r.by_user,
  action: r.action,
  ym: r.ym,
  q: toQ(r.q),
  pv: r.pv ? { q: toQ(r.pv) } : null
});

const toIeRow = (r) => ({
  ym: r.ym,
  type: r.type,
  descr: r.desc,
  product: r.product || '',
  amount: r.amount,
  remarks: r.remarks || ''
});

const POLL_MS = 20000;

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState('dash');
  const [entries, setEntries] = useState([]);
  const [ie, setIe] = useState([]);
  const [opts, setOpts] = useState([]);
  const [custs, setCusts] = useState([]);
  const [log, setLog] = useState([]);
  const [flyash, setFlyash] = useState([]);
  const [flyashOpening, setFlyashOpening] = useState(null);
  const [msg, setMsg] = useState('');

  const months = useMemo(() => aggregate(entries, ie), [entries, ie]);
  const qtyMonths = useMemo(() => months.filter((m) => m.n > 0), [months]);


  const clearData = () => {
    setEntries([]);
    setIe([]);
    setOpts([]);
    setCusts([]);
    setLog([]);
    setFlyash([]);
    setFlyashOpening(null);
  };

  const signedOut = () => {
    setUser(null);
    clearData();
  };

  const load = useCallback(async () => {
    const r = await call('GET', '/api/data');
    if (r.status === 401) {
      signedOut();
      return;
    }
    if (r.error) {
      setMsg('Could not load data: ' + r.error);
      return;
    }
    const d = r.data;
    // a Master may have changed this user's role: switch pages without making them sign in again
    if (d.role) setUser((u) => (u && u.role !== d.role ? { ...u, role: d.role } : u));
    setCusts(d.customers);
    setEntries(d.entries.map(fromEntry));
    setIe(d.ie.map(fromIe));
    setOpts(d.options);
    setLog(d.log.map(fromLog));
    setFlyash((d.flyash || []).map(fromFly));
    setFlyashOpening(d.flyashOpening || null);
  }, []);

  useEffect(() => {
    call('GET', '/api/me').then((r) => {
      if (r.data) setUser({ name: r.data.email, role: r.data.role });
      setReady(true);
    });
  }, []);

  // No realtime channel on D1: refresh on an interval and whenever the tab regains focus.
  useEffect(() => {
    if (!user) return;
    load();
    const tick = () => document.visibilityState === 'visible' && load();
    const t = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [user?.name, user?.role, load]);

  // Every write goes through here: returns '' on success, otherwise a message for the form to show.
  const run = async (req) => {
    const r = await req;
    if (r.error) {
      if (r.status === 401) {
        signedOut();
        return 'Your session expired. Please sign in again.';
      }
      return r.error;
    }
    setMsg('');
    await load();
    return '';
  };

  const api = {
    addEntry: (ym, q) => run(call('POST', '/api/entries', { ym, q: toQ(q) })),
    updateEntry: (id, ym, q) => run(call('PUT', `/api/entries/${id}`, { ym, q: toQ(q) })),
    deleteEntry: (id) => run(call('DELETE', `/api/entries/${id}`)),
    clearLog: () => run(call('DELETE', '/api/log')),

    addIe: (row) => run(call('POST', '/api/ie', toIeRow(row))),
    updateIe: (id, row) => run(call('PUT', `/api/ie/${id}`, toIeRow(row))),
    deleteIe: (id) => run(call('DELETE', `/api/ie/${id}`)),

    addCust: (name, color) => run(call('POST', '/api/customers', { name, color })),
    updateCust: (id, patch) => run(call('PUT', `/api/customers/${id}`, patch)),

    addOpt: (kind, name) => run(call('POST', '/api/options', { kind, name })),
    updateOpt: (id, patch) => run(call('PUT', `/api/options/${id}`, patch)),
    deleteOpt: (id) => run(call('DELETE', `/api/options/${id}`)),

    addFly: (row) => run(call('POST', '/api/flyash', toFly(row))),
    updateFly: (id, row) => run(call('PUT', `/api/flyash/${id}`, toFly(row))),
    setReceipts: (id, receipts) => run(call('PUT', `/api/flyash/${id}/receipts`, { receipts })),
    deleteFly: (id) => run(call('DELETE', `/api/flyash/${id}`)),
    setFlyashOpening: (amount, date) => run(call('PUT', '/api/settings/flyash-opening', { amount, date })),

    listUsers: () => call('GET', '/api/users'),
    addUser: (email, role, password) => run(call('POST', '/api/users', { email, role, password })),
    setRole: (id, role) => run(call('PUT', `/api/users/${id}/role`, { role })),
    setPassword: (id, password, current) =>
      run(call('PUT', `/api/users/${id}/password`, { password, current }))
  };

  const logout = async () => {
    await call('POST', '/api/logout');
    signedOut();
  };

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center font-bold text-slate-500 bg-[#f4f5f7]">
        Loading…
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={(u) => { setUser(u); setTab('dash'); }} />;
  }

  const allowed = ROLE_TABS[user.role] || [];
  const tabs = ALL_TABS.filter((x) => allowed.includes(x[0])).map(([k, l, i]) => [k, l, IC[i]]);
  const cur = allowed.includes(tab) ? tab : allowed[0];

  return (
    <div className="min-h-screen lg:flex bg-[#f4f5f7]">
      <aside className="lg:w-64 lg:fixed lg:inset-y-0 bg-[#151d2b] text-white shrink-0">
        <div className="px-5 py-5">
          <Brand />
        </div>
        <nav className="px-3 pb-3 flex lg:flex-col gap-2 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t[0]}
              type="button"
              onClick={() => setTab(t[0])}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg font-semibold text-left whitespace-nowrap cursor-pointer ${
                cur === t[0] ? 'bg-[#222c3d] text-white' : 'text-slate-300 hover:bg-[#1c2636]'
              }`}
            >
              {t[2]}
              {t[1]}
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex-1 lg:ml-64 min-w-0">
        <header
          className="bg-white border-b border-slate-200 h-16 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-40"
          style={{ top: 'env(safe-area-inset-top, 0px)' }}
        >
          <div className="font-semibold">{TITLES[cur] || ''}</div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#151d2b] text-white flex items-center justify-center font-bold text-sm">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="hidden sm:block leading-tight">
              <div className="font-bold text-sm">{user.name}</div>
              <div className="text-xs text-slate-500">{ROLE_LABEL[user.role] || user.role}</div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="ml-2 px-3 py-2 border border-slate-300 rounded-lg font-semibold text-sm flex items-center gap-2 hover:bg-slate-50 cursor-pointer"
            >
              {IC.out}
              Sign out
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-8 max-w-6xl">
          {msg && (
            <div className="mb-4 border border-red-300 rounded-lg bg-red-50 text-red-700 font-semibold p-3 flex justify-between">
              <span>⚠ {msg}</span>
              <button type="button" onClick={() => setMsg('')} className="cursor-pointer">
                ✕
              </button>
            </div>
          )}

          {cur === 'qty' ? (
            <QtyTab
              entries={entries}
              months={qtyMonths}
              allMonths={months}
              log={log}
              custs={custs}
              api={api}
            />
          ) : cur === 'ie' ? (
            <IETab ie={ie} opts={opts} api={api} />
          ) : cur === 'flysum' ? (
            <FlyashSummary records={flyash} openBalance={flyashOpening} />
          ) : cur === 'flyie' ? (
            <FlyashIETab records={flyash} opts={opts} api={api} />
          ) : cur === 'master' ? (
            <MasterTab opts={opts} custs={custs} api={api} me={user.name} flyashOpening={flyashOpening} />
          ) : cur === 'dash' ? (
            <Dashboard months={months} custs={custs} />
          ) : (
            <p className="font-semibold text-slate-600">This account has no pages yet. Ask a Master Admin for access.</p>
          )}
        </main>
      </div>
    </div>
  );
}
