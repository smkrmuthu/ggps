import React, { useState } from 'react';
import { Panel, Empty, PL, Val, Modal } from './Common';
import { FormFields, blank, validate, toEntry } from './FormFields';
import { inCls } from './MonthSel';
import { fmt, inr, total, has, r2 } from '../utils/formatters';
import { mlabel, nextYm, CUR, CM, CY, FYS, CFY, fyR, MN, YEARS } from '../utils/dateUtils';

const th = 'text-left px-3 py-2 text-xs uppercase tracking-wider';
const td = 'px-3 py-2 whitespace-nowrap font-semibold';
const fs = (v) => (has(v) ? v.toFixed(2) : '');

const SV = {
  ym: (m) => m.ym,
  tot: total,
  inc: (m) => m.inc,
  exp: (m) => m.exp,
  pl: (m) => (has(m.inc) && has(m.exp) ? m.inc - m.exp : null)
};
const gv = (k, m) => (k.indexOf('c:') === 0 ? (m.q || {})[k.slice(2)] || 0 : SV[k](m));

const actionCls = {
  Added: 'bg-green-100 text-green-700',
  Edited: 'bg-amber-100 text-amber-800',
  Deleted: 'bg-red-100 text-red-700'
};

export function QtyTab({ entries = [], months = [], allMonths = [], log = [], custs = [], api }) {
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const [rfm, setRfm] = useState('');
  const [rfy, setRfy] = useState('');
  const [rtm, setRtm] = useState('');
  const [rty, setRty] = useState('');
  const [view, setView] = useState('monthly');
  const [sk, setSk] = useState('ym');
  const [sd, setSd] = useState('desc');
  const [ed, setEd] = useState(null);
  const [conf, setConf] = useState(null);
  const [dup, setDup] = useState(null);
  const [eerr, setEerr] = useState('');

  const act = custs.filter((c) => !c.deleted);
  const usedIds = new Set([
    ...entries.flatMap((e) => Object.keys(e.q || {})),
    ...log.flatMap((l) => [...Object.keys(l.q || {}), ...Object.keys((l.pv || {}).q || {})])
  ]);
  const qc = custs.filter((c) => !c.deleted || usedIds.has(String(c.id)));

  const qStr = (m) => {
    const o = {};
    act.forEach((c) => {
      o[c.id] = '0.00';
    });
    Object.keys(m.q || {}).forEach((k) => {
      o[k] = m.q[k].toFixed(2);
    });
    return o;
  };

  const nx = months.length ? nextYm(months[months.length - 1].ym) : CUR;
  const defYm = nx > CUR ? CUR : nx;
  const effYm = f.ym || defYm;
  const existingM = months.find((x) => x.ym === effYm);
  const fin = allMonths.find((x) => x.ym === effYm) || {};
  const shown = existingM
    ? { ym: effYm, q: qStr(existingM), inc: fs(fin.inc), exp: fs(fin.exp) }
    : { ...f, inc: fs(fin.inc), exp: fs(fin.exp) };

  const openEdit = (m) => {
    setEerr('');
    setEd({ orig: m.ym, ym: m.ym, q: qStr(m), inc: fs(m.inc), exp: fs(m.exp) });
  };

  const submit = async () => {
    const ff = { ...f, ym: f.ym || defYm };
    const e = validate(ff, act);
    setErr(e);
    setOk('');
    if (e || months.find((x) => x.ym === ff.ym)) return;

    setBusy(true);
    const bad = await api.addEntry(ff.ym, toEntry(ff).q);
    setBusy(false);
    if (bad) {
      setErr(bad);
      return;
    }
    setOk(`Saved for ${mlabel(ff.ym, true)}. Dashboard updated.`);
    setF(blank);
  };

  const saveEdit = async () => {
    const e =
      validate(ed, act) ||
      (ed.ym !== ed.orig && months.find((x) => x.ym === ed.ym)
        ? `An entry for ${mlabel(ed.ym, true)} already exists. Edit that month instead.`
        : '');
    setEerr(e);
    if (e) return;

    const row = entries.find((x) => x.ym === ed.orig);
    if (!row) {
      setEerr('This entry no longer exists.');
      return;
    }
    setBusy(true);
    const bad = await api.updateEntry(row.id, ed.ym, toEntry(ed).q);
    setBusy(false);
    if (bad) {
      setEerr(bad);
      return;
    }
    setEd(null);
  };

  const earliest = months.length ? months[0].ym : CUR;
  const latest = months.length ? months[months.length - 1].ym : CUR;
  const from = rfm && rfy ? `${rfy}-${rfm}` : earliest;
  const to = rtm && rty ? `${rty}-${rtm}` : latest;
  const fyVal =
    FYS.find((x) => {
      const r = fyR(x);
      return r.f === from && r.t === to;
    }) || '';

  const setFrom = (ym) => {
    setRfm(ym.slice(5));
    setRfy(ym.slice(0, 4));
    if (ym > to) {
      setRtm(ym.slice(5));
      setRty(ym.slice(0, 4));
    }
  };
  const setTo = (ym) => {
    setRtm(ym.slice(5));
    setRty(ym.slice(0, 4));
  };
  const pickFy = (x) => {
    if (!x) return;
    const r = fyR(x);
    setFrom(r.f);
    setTo(r.t);
  };
  const lifetime = () => {
    setRfm('');
    setRfy('');
    setRtm('');
    setRty('');
    setView('monthly');
  };

  const match = (ym) => ym >= from && ym <= to;
  const sm0 = from === to ? from.slice(5) : '';
  const sy0 = from === to ? from.slice(0, 4) : '';
  const pickM = (m, y) => {
    if (!m && !y) {
      setRfm('');
      setRfy('');
      setRtm('');
      setRty('');
      return;
    }
    m = m || sm0 || latest.slice(5);
    y = y || sy0 || latest.slice(0, 4);
    if (+y === CY && +m > CM) m = String(CM).padStart(2, '0');
    setRfm(m);
    setRfy(y);
    setRtm(m);
    setRty(y);
  };

  const lg = log.filter((l) => match(l.ym)).sort((a, b) => b.ts - a.ts);
  const fm = months
    .filter((m) => match(m.ym))
    .sort((a, b) => {
      const x = gv(sk, a);
      const y = gv(sk, b);
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      const c = x < y ? -1 : x > y ? 1 : 0;
      return sd === 'asc' ? c : -c;
    });

  const nz = (c, x) => ((x.q || {})[c.id] || 0) !== 0;
  const qcM = qc.filter((c) => fm.some((x) => nz(c, x)));
  const qcL = qc.filter((c) => lg.some((l) => nz(c, l) || nz(c, l.pv || {})));
  const SO = [
    ['ym', 'Date'],
    ...qcM.map((c) => ['c:' + c.id, c.name]),
    ['tot', 'Total Qty'],
    ['inc', 'Income'],
    ['exp', 'Expense'],
    ['pl', 'Profit / Loss']
  ];

  const H = (k, l) => (
    <th
      key={k}
      className={`${th} cursor-pointer select-none`}
      onClick={() => {
        if (sk === k) setSd(sd === 'asc' ? 'desc' : 'asc');
        else {
          setSk(k);
          setSd('desc');
        }
      }}
    >
      {l}
      {sk === k ? (sd === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );

  const sq = (k) => r2(fm.reduce((a, x) => a + (x[k] || 0), 0));
  const sc2 = (id) => r2(fm.reduce((a, x) => a + ((x.q || {})[id] || 0), 0));
  const fb = fm.filter((x) => has(x.inc) && has(x.exp));

  const remove = (m) =>
    setConf({
      msg: `Delete the entry for ${mlabel(m.ym, true)}?`,
      fn: async () => {
        const row = entries.find((x) => x.ym === m.ym);
        const bad = row ? await api.deleteEntry(row.id) : '';
        if (bad) setErr(bad);
      }
    });

  const yearOpts = (isTo, cur) => {
    const fy0 = from.slice(0, 4);
    const fy1 = to.slice(0, 4);
    return YEARS.filter((y) => String(y) === cur.slice(0, 4) || (isTo ? y >= +fy0 : y <= +fy1));
  };

  const monthly = (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <span className="text-sm text-slate-600">Sort by</span>
        <select className={`${inCls} mt-0 w-auto`} value={sk} onChange={(e) => setSk(e.target.value)}>
          {SO.map((o) => (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setSd(sd === 'asc' ? 'desc' : 'asc')}
          className="rounded-lg px-3 py-2 border border-slate-300 bg-white font-semibold text-sm cursor-pointer"
        >
          {sd === 'asc' ? '▲ Ascending' : '▼ Descending'}
        </button>
        <span className="text-xs text-slate-500">
          {fm.length} month{fm.length === 1 ? '' : 's'}
        </span>
      </div>

      {fm.length === 0 ? (
        <Empty
          text={
            entries.length
              ? 'No records match your filters.'
              : 'No entries yet. Use the form above to add your first GGBS record.'
          }
        />
      ) : (
        <div className="overflow-x-auto border border-slate-300 rounded-lg">
          <table className="w-full text-sm">
            <thead className="bg-[#151d2b] text-white">
              <tr>
                {H('ym', 'Date')}
                {qcM.map((c) => H('c:' + c.id, c.name))}
                {H('tot', 'Total')}
                {H('inc', 'Income')}
                {H('exp', 'Expense')}
                {H('pl', 'P/L')}
                <th className={th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {fm.map((m) => (
                <tr key={m.ym} className="border-t border-slate-200 odd:bg-slate-50">
                  <td className={td}>{mlabel(m.ym)}</td>
                  {qcM.map((c) => (
                    <td key={c.id} className={td}>
                      {fmt((m.q || {})[c.id] || 0)}
                    </td>
                  ))}
                  <td className={`${td} font-black`}>{fmt(total(m))}</td>
                  <td className={td}>
                    <Val v={m.inc} money />
                  </td>
                  <td className={td}>
                    <Val v={m.exp} money />
                  </td>
                  <td className={td}>
                    <PL inc={m.inc} exp={m.exp} />
                  </td>
                  <td className={td}>
                    <button
                      type="button"
                      onClick={() => openEdit(m)}
                      className="rounded-lg px-3 py-1 bg-[#ee2a1e] text-white font-bold mr-2 hover:bg-[#c81f14] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(m)}
                      className="rounded-lg px-3 py-1 bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-400">
              <tr>
                <td className={`${td} font-black`}>Total ({fm.length})</td>
                {qcM.map((c) => (
                  <td key={c.id} className={`${td} font-black`}>
                    {fmt(sc2(c.id))}
                  </td>
                ))}
                <td className={`${td} font-black`}>{fmt(r2(fm.reduce((a, x) => a + total(x), 0)))}</td>
                <td className={`${td} font-black`}>{fm.some((x) => has(x.inc)) ? inr(sq('inc')) : '-'}</td>
                <td className={`${td} font-black`}>{fm.some((x) => has(x.exp)) ? inr(sq('exp')) : '-'}</td>
                <td className={td}>
                  <PL
                    inc={fb.length ? r2(fb.reduce((a, x) => a + x.inc, 0)) : null}
                    exp={fb.length ? r2(fb.reduce((a, x) => a + x.exp, 0)) : null}
                  />
                </td>
                <td className={td} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );

  const nm = (v) => (has(v) ? fmt(v) : '-');
  const history = (
    <div>
      {lg.length === 0 ? (
        <Empty text="No edits recorded yet. Every add, edit and delete will appear here with who made it and when." />
      ) : (
        <div className="overflow-x-auto border border-slate-300 rounded-lg">
          <table className="w-full text-sm">
            <thead className="bg-[#151d2b] text-white">
              <tr>
                {['Edited on', 'Edited by', 'Action', 'Month', ...qcL.map((c) => c.name), 'Total'].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lg.map((l) => {
                const E = l.action === 'Edited' && l.pv;
                const pv = l.pv || {};
                const ot = E ? total(pv) : null;
                const cell = (key, ch, now, old) => (
                  <td key={key} className={td + (ch ? ' bg-amber-100 text-amber-900' : '')}>
                    {now}
                    {ch && <div className="text-[11px] font-medium text-slate-500 line-through">{old}</div>}
                  </td>
                );
                return (
                  <tr key={l.id} className="border-t border-slate-200 odd:bg-slate-50">
                    <td className={td}>
                      {new Date(l.ts).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                    <td className={td}>{l.by}</td>
                    <td className={td}>
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${actionCls[l.action]}`}>
                        {l.action}
                      </span>
                    </td>
                    <td className={td}>{mlabel(l.ym)}</td>
                    {qcL.map((c) => {
                      const nv = (l.q || {})[c.id] || 0;
                      const ov = (pv.q || {})[c.id] || 0;
                      return cell(c.id, E && nv !== ov, fmt(nv), nm(ov));
                    })}
                    {cell('tot', E && ot !== total(l), <b>{fmt(total(l))}</b>, nm(ot))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <Panel title="Add GGBS Entry">
        <FormFields
          custs={custs.filter((c) => !c.deleted || (existingM && existingM.q && existingM.q[c.id] !== undefined))}
          f={shown}
          setF={setF}
          defYm={defYm}
          locked={Boolean(existingM)}
          onYm={(v) => months.find((x) => x.ym === v) && setDup(v)}
        />
        {err && <p className="mt-3 text-sm font-bold text-red-600">⚠ {err}</p>}
        {ok && <p className="mt-3 text-sm font-bold text-green-600">✔ {ok}</p>}
        <p className="mt-2 text-xs text-slate-500">
          One entry per month. To change an existing month's values, use Edit in the table below.
        </p>
        {existingM && (
          <p className="mt-3 text-sm font-bold text-red-600">
            🔒 {mlabel(effYm, true)} is already submitted. Values are locked, so use Edit Entry to change them.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {existingM ? (
            <button
              type="button"
              onClick={() => openEdit(existingM)}
              className="rounded-lg px-6 py-3 bg-[#ee2a1e] text-white font-black hover:bg-[#c81f14] cursor-pointer"
            >
              Edit Entry
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={submit}
              className="rounded-lg px-6 py-3 bg-[#151d2b] text-white font-black hover:bg-[#c81f14] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving…' : 'Submit Entry'}
            </button>
          )}
        </div>
      </Panel>

      <Panel title="Filter & Manage Data">
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <label className="flex items-center gap-2 border border-slate-300 rounded-lg bg-white px-2 py-1">
            <span className="text-xs font-black uppercase">Financial Year</span>
            <select
              className="font-bold bg-white px-2 py-1 focus:outline-none"
              value={fyVal}
              onChange={(e) => pickFy(e.target.value)}
            >
              <option value="">Select FY</option>
              {[...FYS].reverse().map((x) => (
                <option key={x} value={x}>
                  {x}
                  {x === CFY ? ' (Current)' : ''}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={lifetime}
            className={`rounded-lg px-4 py-2 border border-[#ee2a1e] font-black text-sm cursor-pointer ${
              from === earliest && to === latest ? 'bg-[#ee2a1e] text-white' : 'bg-white text-[#ee2a1e]'
            }`}
          >
            Lifetime
          </button>
          <button
            type="button"
            onClick={lifetime}
            className="rounded-lg px-3 py-2 border-2 border-red-600 text-red-600 font-bold text-sm hover:bg-red-50 cursor-pointer"
          >
            ↺ Reset
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end gap-3 mb-3 border border-slate-300 rounded-lg p-3 bg-slate-50">
          {[
            ['From', from, setFrom],
            ['To', to, setTo]
          ].map((r) => {
            const isTo = r[0] === 'To';
            const fy0 = from.slice(0, 4);
            const fm0 = from.slice(5);
            const fy1 = to.slice(0, 4);
            const fm1 = to.slice(5);
            const mons = MN.map((n, i) => [String(i + 1).padStart(2, '0'), n]).filter(
              (o) =>
                o[0] === r[1].slice(5) ||
                !((isTo && r[1].slice(0, 4) === fy0 && o[0] < fm0) ||
                  (!isTo && r[1].slice(0, 4) === fy1 && o[0] > fm1))
            );
            return (
              <div key={r[0]} className="flex items-center gap-2">
                <span className="text-xs font-black uppercase w-10">{r[0]}</span>
                <select
                  className={`${inCls} mt-0`}
                  value={r[1].slice(5)}
                  onChange={(e) => r[2](`${r[1].slice(0, 4)}-${e.target.value}`)}
                >
                  {mons.map((o) => (
                    <option key={o[0]} value={o[0]}>
                      {o[1]}
                    </option>
                  ))}
                </select>
                <select
                  className={`${inCls} mt-0`}
                  value={r[1].slice(0, 4)}
                  onChange={(e) => {
                    const ny = e.target.value;
                    let n = r[1].slice(5);
                    if (isTo && ny === fy0 && n < fm0) n = fm0;
                    if (!isTo && ny === fy1 && n > fm1) n = fm1;
                    r[2](`${ny}-${n}`);
                  }}
                >
                  {yearOpts(isTo, r[1]).map((v) => (
                    <option key={v} value={String(v)}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
          {view === 'all' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase">Month</span>
              <select className={`${inCls} mt-0`} value={sm0} onChange={(e) => pickM(e.target.value, '')}>
                <option value="">Select</option>
                {MN.map((n, i) => (
                  <option key={n} value={String(i + 1).padStart(2, '0')}>
                    {n}
                  </option>
                ))}
              </select>
              <select className={`${inCls} mt-0`} value={sy0} onChange={(e) => pickM('', e.target.value)}>
                <option value="">Select</option>
                {YEARS.map((v) => (
                  <option key={v} value={String(v)}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          )}
          <span className="text-[11px] text-slate-500 font-semibold">
            Showing {mlabel(from)} → {mlabel(to)}
          </span>
        </div>

        <div className="flex gap-2 mb-3">
          {[
            ['monthly', 'Monthly'],
            ['all', 'Edit History']
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setView(val)}
              className={`rounded-lg px-4 py-2 font-bold text-sm border cursor-pointer ${
                view === val
                  ? 'bg-[#151d2b] text-white border-[#151d2b]'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
          {view === 'all' && log.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setConf({
                  msg: 'Clear the entire edit history? This cannot be undone.',
                  fn: async () => {
                    const bad = await api.clearLog();
                    if (bad) setErr(bad);
                  }
                })
              }
              className="ml-auto rounded-lg px-4 py-2 font-bold text-sm border border-red-600 text-red-600 hover:bg-red-50 cursor-pointer"
            >
              Clear Edit History
            </button>
          )}
        </div>

        {view === 'monthly' ? monthly : history}
      </Panel>

      {dup && (
        <Modal onBackdrop={() => setDup(null)}>
          <div className="text-2xl mb-1">⚠️</div>
          <p className="font-black mb-1">{mlabel(dup, true)} already has an entry</p>
          <p className="text-sm text-slate-600 mb-4">
            Only one entry is allowed per month. Please change its values in the Edit window instead.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const mm = months.find((x) => x.ym === dup);
                setDup(null);
                if (mm) openEdit(mm);
              }}
              className="rounded-lg px-5 py-2 bg-[#ee2a1e] text-white font-black cursor-pointer"
            >
              Go to Edit
            </button>
            <button
              type="button"
              onClick={() => setDup(null)}
              className="rounded-lg px-5 py-2 border border-slate-300 font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </Modal>
      )}

      {conf && (
        <Modal onBackdrop={() => setConf(null)}>
          <p className="font-black mb-4">{conf.msg}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                conf.fn();
                setConf(null);
              }}
              className="rounded-lg px-5 py-2 bg-red-600 text-white font-black cursor-pointer"
            >
              Delete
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

      {ed && (
        <Modal wide>
          <h3 className="font-black text-lg mb-3">Edit {mlabel(ed.orig, true)}</h3>
          <FormFields
            custs={custs.filter((c) => !c.deleted || (ed.q && ed.q[c.id] !== undefined))}
            f={ed}
            setF={setEd}
          />
          {eerr && <p className="mt-3 text-sm font-bold text-red-600">⚠ {eerr}</p>}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={saveEdit}
              className="rounded-lg px-5 py-2 bg-[#151d2b] text-white font-black disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setEd(null)}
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
