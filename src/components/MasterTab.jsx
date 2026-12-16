import React, { useState, useEffect, useRef } from 'react';
import { Panel, Modal } from './Common';
import { inCls } from './MonthSel';
import { PAL } from '../utils/formatters';

const SECTIONS = [
  ['expense', 'Expense descriptions'],
  ['income', 'Income descriptions'],
  ['product', 'Products']
];

// Edits stay local until blur (name) or a short pause (colour), so each keystroke or
// colour-picker drag is not a database write.
function CustRow({ c, api, onRemove }) {
  const [name, setName] = useState(c.name);
  const [color, setColor] = useState(c.color);
  const timer = useRef(null);

  useEffect(() => setName(c.name), [c.name]);
  useEffect(() => setColor(c.color), [c.color]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pickColor = (v) => {
    setColor(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => api.updateCust(c.id, { color: v }), 400);
  };

  const commitName = async () => {
    const n = name.trim() || 'Customer';
    setName(n);
    if (n === c.name) return;
    const bad = await api.updateCust(c.id, { name: n });
    if (bad) setName(c.name);
  };

  return (
    <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2">
      <input
        type="color"
        value={color}
        onChange={(e) => pickColor(e.target.value)}
        className="w-9 h-9 p-0 border-0 bg-transparent cursor-pointer shrink-0"
      />
      <input
        className={`${inCls} mt-0 flex-1`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commitName}
      />
      <button type="button" onClick={onRemove} className="text-red-600 font-bold px-2 cursor-pointer">
        ✕
      </button>
    </div>
  );
}

const MIN_PW = 10;

function UsersPanel({ api, me }) {
  const [users, setUsers] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const [target, setTarget] = useState(null);
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listUsers().then((r) => (r.error ? setLoadErr(r.error) : setUsers(r.data)));
  }, []);

  const isMe = (u) => u.email.toLowerCase() === String(me).toLowerCase();

  const open = (u) => {
    setTarget(u);
    setCur('');
    setPw('');
    setPw2('');
    setErr('');
    setOk('');
  };

  const save = async () => {
    if (isMe(target) && !cur) return setErr('Enter your current password.');
    if (pw.length < MIN_PW) return setErr(`New password must be at least ${MIN_PW} characters.`);
    if (pw !== pw2) return setErr('The two new passwords do not match.');
    setBusy(true);
    const bad = await api.setPassword(target.id, pw, cur);
    setBusy(false);
    if (bad) return setErr(bad);
    setOk(`Password updated for ${target.email}.`);
    setTarget(null);
  };

  const pwInput = (label, value, set, auto) => (
    <label className="block mt-3">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{label}</span>
      <input
        type="password"
        autoComplete={auto}
        className={inCls}
        value={value}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
    </label>
  );

  return (
    <Panel title="User accounts">
      <p className="text-sm text-slate-600 mb-3">
        Change the password for any user. Changing someone else's password signs them out on all devices.
      </p>
      {loadErr && <p className="text-sm font-bold text-red-600">⚠ {loadErr}</p>}
      {ok && <p className="mb-3 text-sm font-bold text-green-600">✔ {ok}</p>}
      <div className="space-y-2">
        {(users || []).map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-2 border border-slate-200 rounded-lg px-3 py-2">
            <span className="font-semibold break-all">{u.email}</span>
            {isMe(u) && <span className="text-xs font-bold text-slate-500">(you)</span>}
            <span
              className={`px-2 py-0.5 rounded text-xs font-bold ${
                u.role === 'master' ? 'bg-[#151d2b] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {u.role === 'master' ? 'Master Admin' : 'Admin'}
            </span>
            <button
              type="button"
              onClick={() => open(u)}
              className="ml-auto rounded-lg px-3 py-1 bg-[#ee2a1e] text-white font-bold text-sm hover:bg-[#c81f14] cursor-pointer"
            >
              Change password
            </button>
          </div>
        ))}
      </div>

      {target && (
        <Modal onBackdrop={() => setTarget(null)}>
          <h3 className="font-black text-lg">Change password</h3>
          <p className="text-sm text-slate-600 break-all">{target.email}</p>
          {isMe(target) && pwInput('Current password', cur, setCur, 'current-password')}
          {pwInput(`New password (min ${MIN_PW} characters)`, pw, setPw, 'new-password')}
          {pwInput('Confirm new password', pw2, setPw2, 'new-password')}
          {err && <p className="mt-3 text-sm font-bold text-red-600">⚠ {err}</p>}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={save}
              className="rounded-lg px-5 py-2 bg-[#151d2b] text-white font-black disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setTarget(null)}
              className="rounded-lg px-5 py-2 border border-slate-300 font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </Panel>
  );
}

export function MasterTab({ opts = [], custs = [], api, me }) {
  const [nv, setNv] = useState({});
  const [nc, setNc] = useState('');
  const [conf, setConf] = useState(null);
  const [err, setErr] = useState('');

  const act = custs.filter((c) => !c.deleted);
  const gone = custs.filter((c) => c.deleted);

  const addC = async () => {
    const n = nc.trim();
    if (!n) return;
    if (act.some((c) => c.name.toLowerCase() === n.toLowerCase())) {
      setErr(`“${n}” already exists.`);
      return;
    }
    const used = act.map((c) => c.color);
    const color = PAL.find((x) => !used.includes(x)) || PAL[custs.length % PAL.length];
    const bad = await api.addCust(n, color);
    setErr(bad);
    if (!bad) setNc('');
  };

  const restore = async (c) => setErr(await api.updateCust(c.id, { deleted: false }));

  const add = async (k) => {
    const n = (nv[k] || '').trim();
    if (!n) return;
    if (opts.some((o) => o.kind === k && o.name.toLowerCase() === n.toLowerCase())) {
      setErr(`“${n}” already exists in this list.`);
      return;
    }
    const bad = await api.addOpt(k, n);
    setErr(bad);
    if (!bad) setNv({ ...nv, [k]: '' });
  };

  return (
    <div className="space-y-5">
      {err && <p className="text-sm font-bold text-red-600">⚠ {err}</p>}

      <UsersPanel api={api} me={me} />

      <Panel title="Customer database">
        <p className="text-sm text-slate-600 mb-3">
          Names and colours here update everywhere, including the dashboard graphs. Removing a customer
          only takes them off new entries. Their existing records stay.
        </p>
        <div className="space-y-2">
          {act.map((c) => (
            <CustRow
              key={c.id}
              c={c}
              api={api}
              onRemove={() =>
                setConf({
                  msg: `Remove “${c.name}” from new entries? Existing records keep it.`,
                  fn: () => api.updateCust(c.id, { deleted: true })
                })
              }
            />
          ))}
        </div>
        {act.length === 0 && <p className="text-sm text-slate-500">No active customers. Add one below.</p>}
        <div className="flex gap-2 mt-3 max-w-md">
          <input
            className={`${inCls} mt-0`}
            placeholder="Add new customer"
            value={nc}
            onChange={(e) => setNc(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addC()}
          />
          <button
            type="button"
            onClick={addC}
            className="rounded-lg px-4 py-2 bg-[#ee2a1e] text-white font-bold hover:bg-[#c81f14] cursor-pointer"
          >
            Add
          </button>
        </div>
        {gone.length > 0 && (
          <div className="mt-4">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
              Removed customers (records kept)
            </div>
            <div className="space-y-2">
              {gone.map((c) => (
                <div key={c.id} className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2">
                  <span className="inline-block w-4 h-4 rounded" style={{ background: c.color }} />
                  <span className="font-semibold flex-1 line-through text-slate-500">{c.name}</span>
                  <button
                    type="button"
                    onClick={() => restore(c)}
                    className="rounded-lg px-3 py-1 border border-slate-300 font-bold text-sm cursor-pointer"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      <p className="text-sm text-slate-600">
        Edit the dropdown options used in the Income / Expense tab. Removing an option never changes
        records that already used it. Tick “Ask product” to show the product dropdown when that
        description is chosen.
      </p>

      <div className="grid lg:grid-cols-3 gap-5">
        {SECTIONS.map(([kind, title]) => (
          <Panel key={kind} title={title}>
            <div className="space-y-2">
              {opts
                .filter((o) => o.kind === kind)
                .map((o) => (
                  <div key={o.id} className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2">
                    <span className="font-semibold flex-1 break-words">{o.name}</span>
                    {kind !== 'product' && (
                      <label className="text-xs text-slate-600 flex items-center gap-1 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={o.ask}
                          onChange={async () => setErr(await api.updateOpt(o.id, { ask: !o.ask }))}
                        />
                        Ask product
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setConf({
                          msg: `Remove “${o.name}”? Existing records keep it.`,
                          fn: () => api.deleteOpt(o.id)
                        })
                      }
                      className="text-red-600 font-bold px-2 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                ))}
            </div>
            <div className="flex gap-2 mt-3">
              <input
                className={`${inCls} mt-0`}
                placeholder="Add new option"
                value={nv[kind] || ''}
                onChange={(e) => setNv({ ...nv, [kind]: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && add(kind)}
              />
              <button
                type="button"
                onClick={() => add(kind)}
                className="rounded-lg px-4 py-2 bg-[#ee2a1e] text-white font-bold hover:bg-[#c81f14] cursor-pointer"
              >
                Add
              </button>
            </div>
          </Panel>
        ))}
      </div>

      {conf && (
        <Modal onBackdrop={() => setConf(null)}>
          <p className="font-black mb-4">{conf.msg}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                const c = conf;
                setConf(null);
                setErr(await c.fn());
              }}
              className="rounded-lg px-5 py-2 bg-red-600 text-white font-black cursor-pointer"
            >
              Remove
            </button>
            <button
              type="button"
              onClick={() => setConf(null)}
              className="rounded-lg px-5 py-2 border border-slate-300 font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
