import React, { useState } from 'react';
import { Chart } from './Chart';
import { Panel, Legend, Empty, Arrows, Card, PL, Val } from './Common';
import { r2, fmt, total, has, qk, mL } from '../utils/formatters';
import { mlabel, CFY, FYS, fyR, MN, YEARS } from '../utils/dateUtils';

const WIN = 6;

export function Dashboard({ months: all = [], custs = [] }) {
  const [mode, setMode] = useState('month');
  const [selYm, setSel] = useState(null);
  const [fySel, setFySel] = useState('');
  const [offA, setOffA] = useState(0);
  const [offF, setOffF] = useState(0);
  const [rfm, setRfm] = useState('');
  const [rfy, setRfy] = useState('');
  const [rtm, setRtm] = useState('');
  const [rty, setRty] = useState('');

  if (!all.length) {
    return (
      <div className="space-y-5">
        <Empty text="No data yet. A Master Admin can add GGBS quantities in the GGBS Summary tab and the dashboard will light up here." />
      </div>
    );
  }

  const earliest = all[0].ym;
  const latest = all[all.length - 1].ym;
  const from = rfm && rfy ? `${rfy}-${rfm}` : earliest;
  const to = rtm && rty ? `${rty}-${rtm}` : latest;

  const isM = mode === 'month';
  let idx = all.findIndex((x) => x.ym === selYm);
  if (idx < 0) idx = all.length - 1;
  const curYm = isM ? all[idx].ym : '';

  const scope =
    mode === 'fy'
      ? all.filter((x) => x.ym >= fyR(fySel).f && x.ym <= fyR(fySel).t)
      : mode === 'range'
      ? all.filter((x) => x.ym >= from && x.ym <= to)
      : all;

  const offs = () => {
    setOffA(0);
    setOffF(0);
  };

  const clearR = () => {
    setRfm('');
    setRfy('');
    setRtm('');
    setRty('');
  };

  const pickMonth = (ym) => {
    setMode('month');
    setSel(ym);
    setFySel('');
    clearR();
    offs();
  };

  const pickFy = (x) => {
    if (!x) return;
    setMode('fy');
    setFySel(x);
    setSel(null);
    clearR();
    offs();
  };

  const rangeSet = (fn) => (v) => {
    fn(v);
    setMode('range');
    setFySel('');
    setSel(null);
    offs();
  };

  const goLife = () => {
    setMode('life');
    setSel(null);
    setFySel('');
    clearR();
    offs();
  };

  const goReset = () => {
    setMode('month');
    setSel(null);
    setFySel('');
    clearR();
    offs();
  };

  const yrs = [...new Set(all.map((x) => x.ym.slice(0, 4)))].sort().reverse();
  const mopts = isM
    ? all.filter((x) => x.ym.startsWith(curYm.slice(0, 4))).map((x) => x.ym.slice(5))
    : [...new Set(all.map((x) => x.ym.slice(5)))].sort();

  const onMon = (v) => {
    if (!v) return;
    const c = all.filter((x) => x.ym.slice(5) === v);
    pickMonth(
      isM && c.find((x) => x.ym.startsWith(curYm.slice(0, 4)))
        ? `${curYm.slice(0, 4)}-${v}`
        : c[c.length - 1].ym
    );
  };

  const onYr = (y) => {
    if (!y) return;
    const c = all.filter((x) => x.ym.startsWith(y));
    pickMonth(
      (isM && c.find((x) => x.ym.slice(5) === curYm.slice(5)))?.ym || c[c.length - 1].ym
    );
  };

  const sc =
    'px-3 py-2 bg-white border border-slate-300 rounded-lg font-medium text-slate-900 min-w-[7rem]';
  const lbl = 'text-sm text-slate-600 mb-1';
  const fromOk = Boolean(rfm && rfy);
  const toOk = Boolean(rtm && rty);

  const onF = (kind) => (v) => {
    const nm = kind === 'm' ? v : rfm;
    const ny = kind === 'y' ? v : rfy;
    setRfm(nm);
    setRfy(ny);
    if (nm && ny && rty && (+rty < +ny || (rtm && `${rty}-${rtm}` <= `${ny}-${nm}`))) {
      setRtm('');
      setRty('');
    }
    setMode('range');
    setFySel('');
    setSel(null);
    offs();
  };

  const allMon = MN.map((n, i) => [String(i + 1).padStart(2, '0'), n]);
  const fromMon = allMon.filter((o) => !(toOk && rfy === rty && o[0] >= rtm));
  const fromYrs = YEARS.filter(
    (y) => !toOk || y < +rty || (y === +rty && rtm > '01' && !(rfm && rfm >= rtm))
  );
  const toMon = allMon.filter((o) => !(fromOk && rty === rfy && o[0] <= rfm));
  const toYrs = YEARS.filter(
    (y) => !fromOk || y > +rfy || (y === +rfy && rfm < '12' && !(rtm && rtm <= rfm))
  );

  const rp = [
    ['From', rfm, onF('m'), rfy, onF('y'), fromMon, fromYrs],
    ['To', rtm, rangeSet(setRtm), rty, rangeSet(setRty), toMon, toYrs]
  ];

  const bar = (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-4">
        <div>
          <div className={lbl}>Month</div>
          <select value={isM ? curYm.slice(5) : ''} onChange={(e) => onMon(e.target.value)} className={sc}>
            <option value="">Select</option>
            {mopts.map((v) => (
              <option key={v} value={v}>
                {MN[+v - 1]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className={lbl}>Year</div>
          <select value={isM ? curYm.slice(0, 4) : ''} onChange={(e) => onYr(e.target.value)} className={sc}>
            <option value="">Select</option>
            {yrs.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <span className="hidden lg:block w-px h-10 bg-slate-200" />
        <div>
          <div className={lbl}>Financial Year</div>
          <select className={sc} value={mode === 'fy' ? fySel : ''} onChange={(e) => pickFy(e.target.value)}>
            <option value="">Select</option>
            {[...FYS].reverse().map((x) => (
              <option key={x} value={x}>
                {x}
                {x === CFY ? ' (Current)' : ''}
              </option>
            ))}
          </select>
        </div>
        {rp.map((r) => (
          <div key={r[0]}>
            <div className={lbl}>{r[0]}</div>
            <div className="flex gap-2">
              <select className={sc} value={r[1]} onChange={(e) => r[2](e.target.value)}>
                <option value="">Select</option>
                {r[5].map((o) => (
                  <option key={o[0]} value={o[0]}>
                    {o[1]}
                  </option>
                ))}
              </select>
              <select className={sc} value={r[3]} onChange={(e) => r[4](e.target.value)}>
                <option value="">Select</option>
                {r[6].map((v) => (
                  <option key={v} value={String(v)}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        <div className="flex items-center gap-4 ml-auto pb-2">
          <button
            type="button"
            onClick={goLife}
            className={`font-semibold cursor-pointer ${
              mode === 'life' ? 'text-slate-900 underline' : 'text-[#c81f14] hover:underline'
            }`}
          >
            Lifetime
          </button>
          <button
            type="button"
            onClick={goReset}
            className="font-semibold text-[#c81f14] hover:underline cursor-pointer"
          >
            Back to latest month
          </button>
        </div>
      </div>
    </div>
  );

  if (!scope.length) {
    return (
      <div className="space-y-5">
        {bar}
        <Empty text="No records for this selection. Pick another Financial Year or date range." />
      </div>
    );
  }

  const cm = mode === 'fy' || mode === 'range' ? scope : all;
  const dc = custs.filter((c) => !c.deleted || all.some((x) => x.q && x.q[c.id] !== undefined));
  const dcv = dc.filter((c) => cm.some((x) => ((x.q || {})[c.id] || 0) !== 0));
  const fin = cm.filter((x) => has(x.inc) && has(x.exp));
  const sum = (l, k) => r2(l.reduce((a, x) => a + (x[k] || 0), 0));
  const sfin = scope.filter((x) => has(x.inc) && has(x.exp));
  const sumQ = (l) => {
    const o = {};
    l.forEach((x) =>
      Object.keys(x.q || {}).forEach((k) => {
        o[k] = r2((o[k] || 0) + x.q[k]);
      })
    );
    return o;
  };

  const m = isM
    ? all[idx]
    : {
        q: sumQ(scope),
        inc: scope.some((x) => has(x.inc)) ? sum(scope, 'inc') : null,
        exp: scope.some((x) => has(x.exp)) ? sum(scope, 'exp') : null,
        pinc: sfin.length ? sum(sfin, 'inc') : null,
        pexp: sfin.length ? sum(sfin, 'exp') : null
      };

  const pinc = isM ? m.inc : m.pinc;
  const pexp = isM ? m.exp : m.pexp;

  const t = isM
    ? { l: 'Month / Year', v: mlabel(m.ym, true) }
    : mode === 'fy'
    ? { l: 'Financial Year', v: fySel }
    : mode === 'range'
    ? scope[0].ym === scope[scope.length - 1].ym
      ? { l: 'Month / Year', v: mlabel(scope[0].ym, true) }
      : { l: 'Date Range', v: `${mlabel(scope[0].ym)} – ${mlabel(scope[scope.length - 1].ym)}` }
    : { l: 'Period', v: 'Lifetime' };

  const win = (list, si, off) => {
    const mx = Math.max(0, list.length - WIN);
    const b = (si < 0 ? list.length - 1 : si) - 3;
    const st = Math.max(0, Math.min(mx, b + off));
    return { st, b, items: list.slice(st, st + WIN) };
  };

  const wA = win(cm, isM ? idx : -1, offA);
  const wF = win(fin, isM ? fin.findIndex((x) => x.ym === m.ym) : -1, offF);
  const lab = (l) => l.map((x) => ({ ym: x.ym, text: mlabel(x.ym) }));
  const sel = isM ? m.ym : null;

  const kp = [
    ['Income', <Val key="i" v={m.inc} money c="text-green-400" />],
    ['Expense', <Val key="e" v={m.exp} money c="text-red-400" />],
    [isM ? 'Profit / Loss' : 'Profit / Loss · months with both', <PL key="p" dark inc={pinc} exp={pexp} />]
  ];

  return (
    <div className="space-y-5">
      {bar}

      <section className="bg-[#151d2b] text-white rounded-2xl border-l-8 border-[#ee2a1e] overflow-hidden shadow-sm">
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-3 text-xs font-bold tracking-widest text-slate-300 uppercase">
            <span className="w-6 h-1 bg-[#ee2a1e]" />
            {t.l} · {t.v}
          </div>
          <h1 className="text-4xl sm:text-5xl font-black mt-3">Dashboard</h1>
          <p className="mt-2 text-slate-300">
            Total quantity {fmt(total(m))} MT ·{' '}
            {isM ? 'single month view' : `${scope.length} month${scope.length > 1 ? 's' : ''} in view`}.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-dashed border-slate-600">
          {kp.map((k, i) => (
            <div
              key={k[0]}
              className={`p-5 sm:p-6 ${i < 2 ? 'sm:border-r border-dashed border-slate-600' : ''}`}
            >
              <div className="text-xs font-bold tracking-widest text-slate-400 uppercase">{k[0]}</div>
              <div className="text-3xl font-black mt-2 break-words">{k[1]}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {dcv.map((c) => (
          <Card key={c.id} l={`${c.name} Qty (MT)`}>
            {fmt((m.q || {})[c.id] || 0)}
          </Card>
        ))}
        <Card l="Total Qty (MT)" dark>
          {fmt(total(m))}
        </Card>
      </div>

      <Panel
        title="Total GGBS Quantity (MT, in k)"
        right={<Arrows start={wA.st} len={cm.length} onShift={(d) => setOffA(wA.st - wA.b + d)} />}
      >
        <Chart
          f={qk}
          labels={lab(wA.items)}
          sel={sel}
          series={[{ name: 'Total', color: '#151d2b', vals: wA.items.map(total) }]}
        />
      </Panel>

      <Panel
        title="Customer Wise Breakdown (MT, in k)"
        right={<Arrows start={wA.st} len={cm.length} onShift={(d) => setOffA(wA.st - wA.b + d)} />}
      >
        <Legend items={dcv.map((c) => [c.name, c.color])} />
        <Chart
          f={qk}
          labels={lab(wA.items)}
          sel={sel}
          series={dcv.map((c) => ({
            name: c.name,
            color: c.color,
            vals: wA.items.map((x) => (x.q || {})[c.id] || 0)
          }))}
        />
      </Panel>

      <Panel
        title="Financial Overview (₹, in Lakh)"
        right={
          fin.length > 0 && (
            <Arrows start={wF.st} len={fin.length} onShift={(d) => setOffF(wF.st - wF.b + d)} />
          )
        }
      >
        {fin.length ? (
          <>
            <Legend
              items={[
                ['Income', '#16A34A'],
                ['Expense', '#DC2626']
              ]}
            />
            <Chart
              f={mL}
              money
              labels={lab(wF.items)}
              sel={sel}
              series={[
                { name: 'Income', color: '#16A34A', vals: wF.items.map((x) => x.inc) },
                { name: 'Expense', color: '#DC2626', vals: wF.items.map((x) => x.exp) }
              ]}
              extra={wF.items.map((x) => {
                const d = r2(x.inc - x.exp);
                return {
                  t: (d >= 0 ? '+' : '-') + '₹' + mL(Math.abs(d)),
                  c: d >= 0 ? '#16a34a' : '#dc2626'
                };
              })}
            />
          </>
        ) : (
          <Empty text="Income and expense not entered for any month yet. Add them in the Income / Expense tab to see this chart." />
        )}
      </Panel>
    </div>
  );
}
