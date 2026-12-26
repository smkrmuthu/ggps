import React, { useState } from 'react';
import { Panel, Empty, PL, Modal } from './Common';
import { IEForm } from './IEForm';
import { inCls } from './MonthSel';
import { inr, r2 } from '../utils/formatters';
import { mlabel, CUR, CM, CY, FYS, CFY, fyR, MN, YEARS } from '../utils/dateUtils';

const blank = { ym: '', type: 'Expense', desc: '', product: '', amount: '', remarks: '' };
const th = 'text-left px-3 py-2 text-xs uppercase tracking-wider';
const td = 'px-3 py-2 whitespace-nowrap font-semibold';

const SV = {
  ym: (m) => m.ym,
  inc: (m) => m.inc,
  exp: (m) => m.exp,
  pl: (m) => m.inc - m.exp,
  n: (m) => m.n
};
const SVE = {
  ym: (r) => r.ym,
  type: (r) => r.type,
  desc: (r) => r.desc.toLowerCase(),
  prod: (r) => (r.product || r.remarks || '').toLowerCase(),
  amount: (r) => r.amount
};
const EO = [
  ['ym', 'Month'],
  ['type', 'Type'],
  ['desc', 'Description'],
  ['prod', 'Remarks'],
  ['amount', 'Amount']
];

const sumOf = (rows, type) => r2(rows.filter((r) => r.type === type).reduce((a, r) => a + r.amount, 0));

const TypeTag = ({ r }) => (
  <span
    className={`px-2 py-0.5 rounded text-xs font-bold ${
      r.type === 'Income' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
    }`}
  >
    {r.type}
  </span>
);

export function IETab({ ie = [], opts = [], api }) {
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const [ed, setEd] = useState(null);
  const [eerr, setEerr] = useState('');
  const [conf, setConf] = useState(null);
  const [view, setView] = useState('all');
  const [openM, setOpenM] = useState({});
  const [sk, setSk] = useState('ym');
  const [ek, setEk] = useState('ym');
  const [sd, setSd] = useState('desc');
  const [ft, setFt] = useState('All');
  const [fd, setFd] = useState('All');
  const [fp, setFp] = useState('All');
  const [rfm, setRfm] = useState('');
  const [rfy, setRfy] = useState('');
  const [rtm, setRtm] = useState('');
  const [rty, setRty] = useState('');

  const yms = [...new Set(ie.map((r) => r.ym))].sort();
  const earliest = yms[0] || CUR;
  const latest = yms[yms.length - 1] || CUR;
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
  };
  const reset = () => {
    lifetime();
    setFt('All');
    setFd('All');
    setFp('All');
  };

  const sm0 = from === to ? from.slice(5) : '';
  const sy0 = from === to ? from.slice(0, 4) : '';
  const pickM = (m, y) => {
    if (!m && !y) {
      lifetime();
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

  const match = (r) =>
    r.ym >= from &&
    r.ym <= to &&
    (ft === 'All' || r.type === ft) &&
    (fd === 'All' || r.desc === fd) &&
    (fp === 'All' || r.product === fp);
  const list = ie.filter(match);

  // which of Income / Expense the current filters can show
  const descKind = (() => {
    if (fd === 'All') return 'All';
    const hit = ie.find((r) => r.desc === fd);
    if (hit) return hit.type;
    const o = opts.find((x) => x.kind !== 'product' && x.name === fd);
    return o && o.kind === 'income' ? 'Income' : 'Expense';
  })();
  const et = ft !== 'All' ? ft : fp !== 'All' ? 'Income' : descKind;
  const showInc = et !== 'Expense';
  const showExp = et !== 'Income';
  const both = showInc && showExp;

  const SO = [
    ['ym', 'Month'],
    ...(showInc ? [['inc', 'Income']] : []),
    ...(showExp ? [['exp', 'Expense']] : []),
    ...(both ? [['pl', 'Profit / Loss']] : []),
    ['n', 'Entries']
  ];
  const skE = SO.some((o) => o[0] === sk) ? sk : 'ym';
  const ekE = EO.some((o) => o[0] === ek) ? ek : 'ym';

  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  const sorted = [...list].sort((a, b) => {
    const c = cmp(SVE[ekE](a), SVE[ekE](b));
    return sd === 'asc' ? c : -c;
  });

  const sy = f.ym || CUR;
  const sm = ie.filter((r) => r.ym === sy);
  const sI = sumOf(sm, 'Income');
  const sE = sumOf(sm, 'Expense');
  const hasI = sm.some((r) => r.type === 'Income');
  const hasE = sm.some((r) => r.type === 'Expense');
  const tI = sumOf(list, 'Income');
  const tE = sumOf(list, 'Expense');

  const mm = {};
  list.forEach((r) => {
    const m = mm[r.ym] || (mm[r.ym] = { ym: r.ym, inc: 0, exp: 0, n: 0 });
    const k = r.type === 'Income' ? 'inc' : 'exp';
    m[k] = r2(m[k] + r.amount);
    m.n++;
  });
  const mlist = Object.values(mm).sort((a, b) => {
    const c = cmp(SV[skE](a), SV[skE](b));
    return sd === 'asc' ? c : -c;
  });

  const descGroup = (k) => {
    const T = k === 'income' ? 'Income' : 'Expense';
    return [
      ...new Set([
        ...opts.filter((o) => o.kind === k).map((o) => o.name),
        ...ie.filter((r) => r.type === T).map((r) => r.desc)
      ])
    ].sort();
  };
  const pickD = (v) => {
    if (!v) {
      setFd('All');
      return;
    }
    const i = v.indexOf('|');
    const k = v.slice(0, i);
    const n = v.slice(i + 1);
    const t = k === 'income' ? 'Income' : 'Expense';
    if (ft !== t) setFp('All');
    setFt(t);
    setFd(n);
  };
  const allP = [
    ...new Set([
      ...opts.filter((o) => o.kind === 'product').map((o) => o.name),
      ...ie.map((r) => r.product).filter(Boolean)
    ])
  ];

  const askFor = (ff) => {
    const k = ff.type === 'Income' ? 'income' : 'expense';
    return opts.find((x) => x.kind === k && x.name === ff.desc);
  };
  const check = (ff) => {
    const o = askFor(ff);
    if (!ff.ym) return 'Select a month.';
    if (ff.ym > CUR) return 'Future months are not allowed.';
    if (!ff.desc) return 'Select a description.';
    if (ff.desc === 'Other' && !(ff.remarks || '').trim()) return 'Remarks are required when Other is selected.';
    if (o && o.ask && !ff.product) return 'Select a product.';
    if (!(parseFloat(ff.amount) > 0)) return 'Enter an amount greater than 0.';
    return '';
  };
  const mk = (ff) => {
    const o = askFor(ff);
    return {
      ym: ff.ym,
      type: ff.type,
      desc: ff.desc,
      product: (o ? o.ask : Boolean(ff.product)) ? ff.product : '',
      amount: r2(parseFloat(ff.amount)),
      remarks: (ff.remarks || '').trim()
    };
  };

  const submit = async () => {
    const ff = { ...f, ym: f.ym || CUR };
    const e = check(ff);
    setErr(e);
    setOk('');
    if (e) return;
    setBusy(true);
    const bad = await api.addIe(mk(ff));
    setBusy(false);
    if (bad) {
      setErr(bad);
      return;
    }
    setOk(`Saved ${ff.type.toLowerCase()} for ${mlabel(ff.ym, true)}. Dashboard and GGBS Summary updated.`);
    setF({ ...f, desc: '', product: '', amount: '', remarks: '' });
  };

  const saveEdit = async () => {
    const e = check(ed);
    setEerr(e);
    if (e) return;
    setBusy(true);
    const bad = await api.updateIe(ed.id, mk(ed));
    setBusy(false);
    if (bad) {
      setEerr(bad);
      return;
    }
    setEd(null);
  };

  const remove = (r) =>
    setConf({
      msg: `Delete this ${r.type.toLowerCase()} entry (${r.desc}, ${inr(r.amount)})?`,
      fn: async () => {
        const bad = await api.deleteIe(r.id);
        if (bad) setErr(bad);
      }
    });

  const editBtns = (r) => (
    <>
      <button
        type="button"
        onClick={() => {
          setEerr('');
          setEd({
            id: r.id,
            ym: r.ym,
            type: r.type,
            desc: r.desc,
            product: r.product || '',
            amount: r.amount.toFixed(2),
            remarks: r.remarks || ''
          });
        }}
        className="rounded-lg px-3 py-1 bg-[#ee2a1e] text-white font-bold mr-2 hover:bg-[#c81f14] cursor-pointer"
      >
        Edit
      </button>
      <button
        type="button"
        onClick={() => remove(r)}
        className="rounded-lg px-3 py-1 bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer"
      >
        Delete
      </button>
    </>
  );

  const sc = `${inCls} mt-0 w-auto`;
  const isA = view === 'all';
  const OPT = isA ? EO : SO;
  const ck = isA ? ekE : skE;
  const setK = isA ? setEk : setSk;

  const H = (k, l) => (
    <th
      key={k}
      className={`${th} cursor-pointer select-none`}
      onClick={() => {
        if (ck === k) setSd(sd === 'asc' ? 'desc' : 'asc');
        else {
          setK(k);
          setSd('desc');
        }
      }}
    >
      {l}
      {ck === k ? (sd === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );

  const rangeRow = (r) => {
    const isTo = r[0] === 'To';
    const fy0 = from.slice(0, 4);
    const fm0 = from.slice(5);
    const fy1 = to.slice(0, 4);
    const fm1 = to.slice(5);
    const cy = r[1].slice(0, 4);
    const mons = MN.map((n, i) => [String(i + 1).padStart(2, '0'), n]).filter(
      (o) =>
        o[0] === r[1].slice(5) ||
        !((isTo && cy === fy0 && o[0] < fm0) || (!isTo && cy === fy1 && o[0] > fm1))
    );
    const yrs = YEARS.filter((y) => String(y) === cy || (isTo ? y >= +fy0 : y <= +fy1));
    return (
      <div key={r[0]} className="flex items-center gap-2">
        <span className="text-xs font-black uppercase w-10">{r[0]}</span>
        <select
          className={`${inCls} mt-0`}
          value={r[1].slice(5)}
          onChange={(e) => r[2](`${cy}-${e.target.value}`)}
        >
          {mons.map((o) => (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ))}
        </select>
        <select
          className={`${inCls} mt-0`}
          value={cy}
          onChange={(e) => {
            const ny = e.target.value;
            let nm = r[1].slice(5);
            if (isTo && ny === fy0 && nm < fm0) nm = fm0;
            if (!isTo && ny === fy1 && nm > fm1) nm = fm1;
            r[2](`${ny}-${nm}`);
          }}
        >
          {yrs.map((v) => (
            <option key={v} value={String(v)}>
              {v}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const summaryCards = [
    ['Income', inr(tI), 'text-green-600'],
    ['Expense', inr(tE), 'text-red-600'],
    ['Net', null, '']
  ].filter((c) => (c[0] === 'Net' ? both : c[0] === 'Income' ? showInc : showExp));

  const allTable = (
    <div className="overflow-x-auto border border-slate-300 rounded-lg">
      <table className="w-full text-sm">
        <thead className="bg-[#151d2b] text-white">
          <tr>
            {H('ym', 'Month')}
            {H('type', 'Type')}
            {H('desc', 'Description')}
            {H('prod', 'Remarks')}
            {H('amount', 'Amount')}
            <th className={th}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id} className="border-t border-slate-200 odd:bg-slate-50">
              <td className={td}>{mlabel(r.ym)}</td>
              <td className={td}>
                <TypeTag r={r} />
              </td>
              <td className={td}>{r.desc}</td>
              <td className={td}>{r.product || r.remarks || '-'}</td>
              <td className={`${td} font-black ${r.type === 'Income' ? 'text-green-600' : 'text-red-600'}`}>{inr(r.amount)}</td>
              <td className={td}>{editBtns(r)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-100 border-t-2 border-slate-400">
          <tr>
            <td colSpan="4" className={`${td} font-black`}>
              Total ({list.length})
            </td>
            <td className={`${td} font-black`}>
              {both ? (
                <PL inc={tI} exp={tE} />
              ) : (
                <span className={showInc ? 'text-green-600' : 'text-red-600'}>{inr(showInc ? tI : tE)}</span>
              )}
            </td>
            <td className={td} />
          </tr>
        </tfoot>
      </table>
    </div>
  );

  const monthlyTable = (
    <div className="overflow-x-auto border border-slate-300 rounded-lg">
      <table className="w-full text-sm">
        <thead className="bg-[#151d2b] text-white">
          <tr>
            {H('ym', 'Month (entries)')}
            {showInc && H('inc', 'Income')}
            {showExp && H('exp', 'Expense')}
            {both && H('pl', 'Profit / Loss')}
          </tr>
        </thead>
        <tbody>
          {mlist.map((m) => {
            const op = Boolean(openM[m.ym]);
            const rows = list
              .filter((r) => r.ym === m.ym)
              .sort((a, b) => a.type.localeCompare(b.type) || b.amount - a.amount);
            return (
              <React.Fragment key={m.ym}>
                <tr
                  onClick={() => setOpenM({ ...openM, [m.ym]: !op })}
                  className="border-t border-slate-200 odd:bg-slate-50 cursor-pointer hover:bg-slate-100"
                >
                  <td className={td}>
                    {op ? '▾ ' : '▸ '}
                    {mlabel(m.ym)} ({m.n})
                  </td>
                  {showInc && <td className={`${td} text-green-600`}>{m.inc ? inr(m.inc) : '-'}</td>}
                  {showExp && <td className={`${td} text-red-600`}>{m.exp ? inr(m.exp) : '-'}</td>}
                  {both && (
                    <td className={td}>
                      <PL inc={m.inc} exp={m.exp} />
                    </td>
                  )}
                </tr>
                {op && (
                  <tr className="border-t border-slate-200 bg-white">
                    <td colSpan={1 + (showInc ? 1 : 0) + (showExp ? 1 : 0) + (both ? 1 : 0)} className="p-3">
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-sm">
                          <thead className="bg-slate-100 text-slate-700">
                            <tr>
                              {['Type', 'Description', 'Remarks', 'Amount', 'Actions'].map((h) => (
                                <th key={h} className={th}>
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r) => (
                              <tr key={r.id} className="border-t border-slate-200">
                                <td className={td}>
                                  <TypeTag r={r} />
                                </td>
                                <td className={td}>{r.desc}</td>
                                <td className={td}>{r.product || r.remarks || '-'}</td>
                                <td className={`${td} font-black ${r.type === 'Income' ? 'text-green-600' : 'text-red-600'}`}>{inr(r.amount)}</td>
                                <td className={td}>{editBtns(r)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
        <tfoot className="bg-slate-100 border-t-2 border-slate-400">
          <tr>
            <td className={`${td} font-black`}>Total ({list.length})</td>
            {showInc && <td className={`${td} font-black text-green-600`}>{inr(tI)}</td>}
            {showExp && <td className={`${td} font-black text-red-600`}>{inr(tE)}</td>}
            {both && (
              <td className={td}>
                <PL inc={tI} exp={tE} />
              </td>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  );

  return (
    <div className="space-y-5">
      <Panel title="Add Income / Expense Entry">
        <IEForm f={f} setF={setF} opts={opts} defYm={CUR} />
        <div className="mt-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Month summary · {mlabel(sy, true)}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-8 gap-y-1 text-base font-semibold">
            <div className="text-green-600">
              <span className="text-xs uppercase mr-2">Income</span>
              {inr(sI)}
            </div>
            <div className="text-red-600">
              <span className="text-xs uppercase mr-2">Expense</span>
              {inr(sE)}
            </div>
            <div>
              <span className="text-xs uppercase mr-2 text-slate-600">Profit / Loss</span>
              <PL inc={hasI && hasE ? sI : null} exp={hasI && hasE ? sE : null} />
            </div>
          </div>
        </div>
        {err && <p className="mt-3 text-sm font-bold text-red-600">⚠ {err}</p>}
        {ok && <p className="mt-3 text-sm font-bold text-green-600">✔ {ok}</p>}
        <button
          type="button"
          disabled={busy}
          onClick={submit}
          className="mt-4 rounded-lg px-6 py-3 bg-[#151d2b] text-white font-black hover:bg-[#c81f14] disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'Saving…' : 'Add Entry'}
        </button>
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
            onClick={reset}
            className="rounded-lg px-3 py-2 border-2 border-red-600 text-red-600 font-bold text-sm hover:bg-red-50 cursor-pointer"
          >
            ↺ Reset
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end gap-3 mb-4 border border-slate-300 rounded-lg p-3 bg-slate-50">
          {rangeRow(['From', from, setFrom])}
          {rangeRow(['To', to, setTo])}
          {isA && (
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

        <div className={`grid grid-cols-1 gap-3 mb-4 ${both ? 'sm:grid-cols-3' : 'sm:grid-cols-1 max-w-sm'}`}>
          {summaryCards.map((c) => (
            <div key={c[0]} className="border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {c[0]} (filtered)
              </div>
              <div className={`text-xl font-black ${c[2]}`}>{c[1] || <PL inc={tI} exp={tE} />}</div>
            </div>
          ))}
        </div>

        <div className="flex gap-2 mb-3">
          {[
            ['all', 'All Entries'],
            ['monthly', 'Monthly']
          ].map((v) => (
            <button
              key={v[0]}
              type="button"
              onClick={() => setView(v[0])}
              className={`rounded-lg px-4 py-2 font-bold text-sm border cursor-pointer ${
                view === v[0]
                  ? 'bg-[#151d2b] text-white border-[#151d2b]'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {v[1]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-3 mb-3 [&>select]:min-w-0 [&>span]:whitespace-nowrap">
          <select
            className={sc}
            value={ft}
            onChange={(e) => {
              setFt(e.target.value);
              setFp('All');
              setFd('All');
            }}
          >
            <option value="All">All types</option>
            <option>Income</option>
            <option>Expense</option>
          </select>
          <select
            className={sc}
            value={fd === 'All' ? '' : `${ft === 'Income' ? 'income' : 'expense'}|${fd}`}
            onChange={(e) => pickD(e.target.value)}
          >
            <option value="">All descriptions</option>
            {[
              ['expense', 'Expense'],
              ['income', 'Income']
            ]
              .filter((g) => ft === 'All' || g[1] === ft)
              .map((g) => (
                <optgroup key={g[0]} label={g[1]}>
                  {descGroup(g[0]).map((n) => (
                    <option key={n} value={`${g[0]}|${n}`}>
                      {n}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
          {ft === 'Income' && (
            <select className={sc} value={fp} onChange={(e) => setFp(e.target.value)}>
              <option value="All">All products</option>
              {allP.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
          {!isA && (
            <>
              <span className="text-sm text-slate-600">Sort by</span>
              <select className={sc} value={ck} onChange={(e) => setK(e.target.value)}>
                {OPT.map((o) => (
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
            </>
          )}
          <span className="text-xs text-slate-500">
            {list.length} entr{list.length === 1 ? 'y' : 'ies'}
          </span>
        </div>

        {list.length === 0 ? (
          <Empty
            text={
              ie.length
                ? 'No records match your filters.'
                : 'No income or expense entries yet. Add your first one above.'
            }
          />
        ) : isA ? (
          allTable
        ) : (
          monthlyTable
        )}
      </Panel>

      {ed && (
        <Modal wide>
          <h3 className="font-black text-lg mb-3">Edit entry</h3>
          <IEForm f={ed} setF={setEd} opts={opts} defYm={ed.ym} />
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
    </div>
  );
}
