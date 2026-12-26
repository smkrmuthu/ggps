import React, { useState, useMemo } from 'react';
import { Panel } from './Common';
import { inCls } from './MonthSel';
import { inr } from '../utils/formatters';
import { MN, CUR } from '../utils/dateUtils';
import { dmy, received, fyOfDate } from '../utils/flyash';

const monthLabel = (ym) => MN[Number(ym.slice(5)) - 1] + ' ' + ym.slice(0, 4);

// Month-by-month cash position, starting from the Flyash opening balance set in Master.
// Records dated before the opening balance date are left out (they are already in that balance).
// Income = everything billed in the month (received + pending); COB = opening + received - expense.
function buildRows(records, ob) {
  const baseDate = ob?.date || '';
  const baseYm = baseDate.slice(0, 7);
  if (!baseYm) return { rows: [], months: [] };

  const map = {};
  records.forEach((r) => {
    if (!r.date || r.date < baseDate) return;
    const ym = r.date.slice(0, 7);
    const m = map[ym] || (map[ym] = { ym, inc: 0, exp: 0, pending: 0, count: 0 });
    const a = Number(r.amount) || 0;
    if (r.type === 'Income') {
      const got = received(r);
      m.inc += got;
      m.pending += a - got;
    } else m.exp += a;
    m.count++;
  });

  const endYm = [Object.keys(map).sort().pop(), CUR, baseYm].filter(Boolean).sort().pop();
  const months = [];
  let [y, mo] = baseYm.split('-').map(Number);
  const [ey, em] = endYm.split('-').map(Number);
  while (y < ey || (y === ey && mo <= em)) {
    months.push(y + '-' + String(mo).padStart(2, '0'));
    mo++;
    if (mo > 12) {
      mo = 1;
      y++;
    }
  }

  let balance = Number(ob.amount) || 0;
  const rows = months.map((ym) => {
    const m = map[ym] || { ym, inc: 0, exp: 0, pending: 0, count: 0 };
    const sales = m.inc + m.pending;
    const opening = balance;
    const coh = opening + m.inc - m.exp;
    balance = coh;
    return { ...m, opening, sales, coh, pl: sales - m.exp };
  });
  return { rows, months };
}

export function FlyashSummary({ records = [], openBalance }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedFY, setSelectedFY] = useState('All');
  const [selectedMonth, setSelectedMonth] = useState('All');
  const [sortKey, setSortKey] = useState('ym');
  const [sortDir, setSortDir] = useState('desc');

  const { rows: allRows, months } = useMemo(() => buildRows(records, openBalance), [records, openBalance]);
  const baseDate = openBalance?.date || '';
  const fys = [...new Set(months.map((ym) => fyOfDate(ym + '-01')))].sort().reverse();
  const earliest = months[0] || '';
  const latest = months[months.length - 1] || '';

  const filtered = allRows.filter(
    (r) =>
      (!from || r.ym >= from) &&
      (!to || r.ym <= to) &&
      (selectedFY === 'All' || fyOfDate(r.ym + '-01') === selectedFY) &&
      (selectedMonth === 'All' || r.ym === selectedMonth)
  );
  const sorted = filtered.slice().sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    const c = typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv));
    return c * (sortDir === 'asc' ? 1 : -1);
  });
  const byMonth = filtered; // already oldest first
  const sum = (k) => filtered.reduce((a, r) => a + (Number(r[k]) || 0), 0);

  const lifetime = () => {
    setFrom('');
    setTo('');
    setSelectedFY('All');
    setSelectedMonth('All');
  };
  const reset = () => {
    lifetime();
    setSortKey('ym');
    setSortDir('desc');
  };
  const pickFY = (v) => {
    setSelectedFY(v);
    setSelectedMonth('All');
    const inFy = months.filter((m) => fyOfDate(m + '-01') === v);
    if (v !== 'All' && inFy.length) {
      setFrom(inFy[0]);
      setTo(inFy[inFy.length - 1]);
    } else {
      setFrom('');
      setTo('');
    }
  };

  const sortHeader = (key, label) => (
    <th
      className="text-left px-2 py-2 cursor-pointer select-none hover:bg-slate-700 whitespace-nowrap"
      onClick={() => {
        if (sortKey === key) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
        else {
          setSortKey(key);
          setSortDir(key === 'ym' ? 'desc' : 'asc');
        }
      }}
    >
      {label}
      {sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );
  const cell = 'px-2 py-2 whitespace-nowrap';
  const plCls = (v) => (v < 0 ? 'text-red-600' : 'text-green-600');

  return (
    <div className="space-y-5">
      <Panel title="Flyash Opening Balance">
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-xs uppercase text-slate-500">Opening Balance</div>
            <div className="text-xl font-black">{inr(openBalance?.amount || 0)}</div>
            <div className="text-xs text-slate-500 mt-1">Last updated: {baseDate ? dmy(baseDate) : 'Not set'}</div>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 flex flex-col justify-center">
            <div className="text-xs uppercase text-slate-500">Managed in Master</div>
            <p className="text-sm text-slate-600 mt-1">The opening balance and its date can only be changed by a Master Admin, in the Master tab.</p>
          </div>
        </div>
      </Panel>

      <Panel title="Filter & Manage Data">
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <label className="flex items-center gap-2 border border-slate-300 rounded-lg bg-white px-2 py-1">
            <span className="text-xs font-black uppercase">Financial Year</span>
            <select className="font-bold bg-white px-2 py-1 focus:outline-none" value={selectedFY} onChange={(e) => pickFY(e.target.value)}>
              <option value="All">All Financial Years</option>
              {fys.map((fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={lifetime}
            className={`rounded-lg px-4 py-2 border border-[#ee2a1e] font-black text-sm cursor-pointer ${
              !from && !to && selectedFY === 'All' && selectedMonth === 'All' ? 'bg-[#ee2a1e] text-white' : 'bg-white text-[#ee2a1e]'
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

        <div className="flex flex-wrap items-end gap-3 mb-4 border border-slate-300 rounded-lg p-3 bg-slate-50">
          <label className="text-xs font-black uppercase">
            From
            <input
              type="month"
              className={`${inCls} mt-1`}
              value={from}
              min={earliest || undefined}
              max={to || latest || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setSelectedFY('All');
                setSelectedMonth('All');
              }}
            />
          </label>
          <label className="text-xs font-black uppercase">
            To
            <input
              type="month"
              className={`${inCls} mt-1`}
              value={to}
              min={from || earliest || undefined}
              max={latest || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setSelectedFY('All');
                setSelectedMonth('All');
              }}
            />
          </label>
          <label className="text-xs font-black uppercase">
            Month
            <select className={`${inCls} mt-1`} value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>
              <option value="All">All Months</option>
              {months
                .slice()
                .reverse()
                .map((ym) => (
                  <option key={ym} value={ym}>
                    {monthLabel(ym)}
                  </option>
                ))}
            </select>
          </label>
          <span className="text-[11px] text-slate-500 font-semibold">
            Showing {from ? monthLabel(from) : 'Beginning'} → {to ? monthLabel(to) : 'Latest'}
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 mb-5">
          {[
            ['Income', sum('sales'), 'text-green-600'],
            ['Expense', sum('exp'), 'text-red-600'],
            ['Pending', sum('pending'), '']
          ].map((x) => (
            <div key={x[0]} className="border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{x[0]} (filtered)</div>
              <div className={`text-xl font-black ${x[2]}`}>{inr(x[1])}</div>
            </div>
          ))}
        </div>

        {baseDate ? (
          <div className="overflow-x-auto border border-slate-300 rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-[#151d2b] text-white">
                <tr>
                  {sortHeader('ym', 'Month')}
                  {sortHeader('opening', 'Opening Balance')}
                  {sortHeader('sales', 'Income')}
                  {sortHeader('exp', 'Expense')}
                  {sortHeader('pending', 'Pending')}
                  {sortHeader('coh', 'COB')}
                  {sortHeader('pl', 'Profit / Loss')}
                </tr>
              </thead>
              <tbody>
                {sorted.length ? (
                  sorted.map((r) => (
                    <tr key={r.ym} className="border-t odd:bg-slate-50">
                      <td className={`${cell} font-semibold`}>
                        {monthLabel(r.ym)} ({r.count})
                      </td>
                      <td className={cell}>{inr(r.opening)}</td>
                      <td className={`${cell} text-green-600 font-semibold`}>{inr(r.sales)}</td>
                      <td className={`${cell} text-red-600 font-semibold`}>{inr(r.exp)}</td>
                      <td className={cell}>{inr(r.pending)}</td>
                      <td className={cell}>{inr(r.coh)}</td>
                      <td className={`${cell} font-black ${plCls(r.pl)}`}>{inr(r.pl)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="px-3 py-6 text-center text-slate-500">
                      No Flyash records for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
              {byMonth.length > 0 && (
                <tfoot className="bg-slate-100 font-black border-t-2 border-slate-400">
                  <tr>
                    <td className={cell}>Total ({sum('count')})</td>
                    <td className={cell}>{inr(byMonth[0].opening)}</td>
                    <td className={`${cell} text-green-600`}>{inr(sum('sales'))}</td>
                    <td className={`${cell} text-red-600`}>{inr(sum('exp'))}</td>
                    <td className={cell}>{inr(sum('pending'))}</td>
                    <td className={cell}>{inr(byMonth[byMonth.length - 1].coh)}</td>
                    <td className={`${cell} ${plCls(sum('pl'))}`}>{inr(sum('pl'))}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Set the Flyash opening balance and its last-updated date in the Master tab to start the monthly balance calculation.
          </p>
        )}
      </Panel>
    </div>
  );
}
