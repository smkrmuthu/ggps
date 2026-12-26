import React, { useState } from 'react';
import { Panel, Empty, Modal } from './Common';
import { Field } from './FormFields';
import { inCls } from './MonthSel';
import { FlyashIEForm } from './FlyashIEForm';
import { inr } from '../utils/formatters';
import { MN } from '../utils/dateUtils';
import { c2, today, dmy, totalOf, receiptsOf, pending, fyOfDate, FULL, PART } from '../utils/flyash';

const th = 'text-left px-3 py-2 text-xs uppercase';
const td = 'px-3 py-2 whitespace-nowrap';
const COLS = [
  ['date', 'Date'],
  ['type', 'Type'],
  ['desc', 'Description'],
  ['amount', 'Income / Expense'],
  ['pending', 'Pending'],
  ['status', 'Status']
];
const NUMERIC = ['amount', 'pending', 'qty'];

const sumOf = (arr, k) => c2(arr.reduce((a, r) => a + (Number(r[k]) || 0), 0));

// Validates the form; '' when it is fine.
function check(ff) {
  const amount = Number(ff.amount);
  const rec = Number(ff.received);
  if (!ff.date || !ff.amount || !Number.isFinite(amount) || amount <= 0) return 'Enter a date and valid amount.';
  if (ff.date > today()) return "The date can't be in the future.";
  if (!ff.desc) return 'Select a description.';
  if (ff.qty !== '' && ff.qty !== null && ff.qty !== undefined && (!Number.isFinite(Number(ff.qty)) || Number(ff.qty) < 0)) {
    return 'Enter a valid non-negative quantity or leave it blank.';
  }
  const many = (ff.receipts || []).length > 1;
  if (ff.type === 'Income' && many && totalOf(ff.receipts) > c2(amount)) {
    return 'Amount cannot be less than the installments already received.';
  }
  if (
    ff.type === 'Income' &&
    !many &&
    ff.status === PART &&
    (ff.received === '' || !Number.isFinite(rec) || rec < 0 || rec > amount)
  ) {
    return 'Enter a valid received amount not greater than the amount.';
  }
  return '';
}

// Form -> record. A single "received" figure becomes installment 1 (on the entry date, or the date it already had).
function mk(ff) {
  const amount = c2(ff.amount);
  const old = ff.receipts || [];
  let receipts = [];
  if (ff.type === 'Income') {
    if (old.length > 1) receipts = old;
    else {
      const got = ff.status === PART ? c2(ff.received) : amount;
      receipts = got > 0 ? [{ remarks: '', ...old[0], date: old[0]?.date || ff.date, amount: got }] : [];
    }
  }
  return { date: ff.date, type: ff.type, desc: ff.desc, amount, remarks: (ff.remarks || '').trim(), qty: ff.qty ?? '', receipts };
}

export function FlyashIETab({ records = [], opts = [], api }) {
  const blank = () => ({ date: today(), type: 'Expense', desc: '', amount: '', remarks: '', qty: '', status: FULL, received: '' });
  const [f, setF] = useState(blank);
  const [ed, setEd] = useState(null);
  const [err, setErr] = useState('');
  const [eerr, setEerr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const [ft, setFt] = useState('All');
  const [fd, setFd] = useState('All');
  const [fs, setFs] = useState('All');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [fy, setFy] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [view, setView] = useState('all');
  const [sortKey, setSortKey] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [expanded, setExpanded] = useState({});
  const [pay, setPay] = useState(null);
  const [conf, setConf] = useState(null);

  const ex = opts.filter((o) => o.kind === 'flyashExpense').map((o) => o.name);
  const dates = records.map((r) => r.date).filter(Boolean).sort();
  const fyList = [...new Set(dates.map(fyOfDate))].sort().reverse();
  const years = [...new Set(dates.map((d) => d.slice(0, 4)))].sort().reverse();

  const save = async () => {
    const e = check(f);
    setErr(e);
    setOk('');
    if (e) return;
    setBusy(true);
    const bad = await api.addFly(mk(f));
    setBusy(false);
    if (bad) return setErr(bad);
    setOk('Flyash entry saved.');
    setF(blank());
  };

  const startEdit = (r) => {
    setEd({
      ...r,
      amount: String(r.amount),
      received: String(r.received ?? r.amount),
      receipts: receiptsOf(r),
      qty: r.qty === '' ? '' : String(r.qty)
    });
    setEerr('');
    setErr('');
    setOk('');
  };

  const saveEdit = async () => {
    const e = check(ed);
    setEerr(e);
    if (e) return;
    setBusy(true);
    const bad = await api.updateFly(ed.id, mk(ed));
    setBusy(false);
    if (bad) return setEerr(bad);
    setEd(null);
    setOk('Flyash entry updated.');
  };

  // --- installments ---
  const payRec = pay && records.find((r) => r.id === pay.id);
  const openPay = (r) => setPay({ id: r.id, date: today(), amount: '', remarks: '', err: '' });
  const applyReceipts = async (list, next) => {
    setBusy(true);
    const bad = await api.setReceipts(pay.id, list);
    setBusy(false);
    if (bad) setPay({ ...pay, err: bad });
    else setPay(next);
  };
  const addPay = () => {
    const a = c2(pay.amount);
    const list = receiptsOf(payRec);
    const editing = pay.idx != null;
    const due = c2(payRec.amount - totalOf(list) + (editing ? list[pay.idx].amount : 0));
    const e =
      !pay.date || pay.date > today()
        ? 'Select a date that is not in the future.'
        : !(a > 0)
          ? 'Enter an amount.'
          : a > due
            ? 'Amount is more than the pending ' + inr(due) + '.'
            : '';
    if (e) return setPay({ ...pay, err: e });
    const x = { date: pay.date, amount: a, remarks: (pay.remarks || '').trim() };
    applyReceipts(
      editing ? list.map((y, i) => (i === pay.idx ? x : y)) : [...list, x],
      editing ? { id: pay.id, date: today(), amount: '', remarks: '', err: '' } : null
    );
  };

  // --- filters ---
  const reset = () => {
    setFs('All');
    setFt('All');
    setFd('All');
    lifetime();
    setView('all');
    setSortKey('date');
    setSortDir('desc');
  };
  const lifetime = () => {
    setFrom('');
    setTo('');
    setFy('');
    setMonth('');
    setYear('');
  };
  const pickFY = (v) => {
    setFy(v);
    setMonth('');
    setYear('');
    if (v) {
      const s = +v.slice(0, 4);
      setFrom(s + '-04-01');
      setTo(s + 1 + '-03-31');
    } else {
      setFrom('');
      setTo('');
    }
  };
  const pickMonthYear = (m, y) => {
    setMonth(m);
    setYear(y);
    setFy('');
    if (m && y) {
      const last = new Date(Number(y), Number(m), 0).getDate();
      setFrom(y + '-' + m + '-01');
      setTo(y + '-' + m + '-' + String(last).padStart(2, '0'));
    }
  };

  const filtered = records.filter(
    (r) =>
      (!from || r.date >= from) &&
      (!to || r.date <= to) &&
      (ft === 'All' || r.type === ft) &&
      (fd === 'All' || r.desc === fd) &&
      (fs === 'All' || (r.type === 'Income' && r.status === fs))
  );
  const val = (r, k) => (k === 'pending' ? pending(r) : k === 'qty' ? Number(r.qty) || 0 : r[k]);
  const sorted = filtered.slice().sort((a, b) => {
    const av = val(a, sortKey);
    const bv = val(b, sortKey);
    const c = NUMERIC.includes(sortKey) ? Number(av) - Number(bv) : String(av ?? '').localeCompare(String(bv ?? ''));
    return (c || a.id - b.id) * (sortDir === 'asc' ? 1 : -1);
  });
  const inc = sumOf(filtered.filter((r) => r.type === 'Income'), 'amount');
  const exp = sumOf(filtered.filter((r) => r.type === 'Expense'), 'amount');
  const pend = c2(filtered.reduce((a, r) => a + pending(r), 0));
  const qtySum = sumOf(filtered, 'qty');
  const monthGroups = [...new Set(sorted.map((r) => r.date.slice(0, 7)))].sort().reverse();

  const sortBy = (k) => {
    if (sortKey === k) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(k);
      setSortDir('asc');
    }
  };
  const arrow = (k) => (sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');

  // Excel export: the filtered entries, in the order shown. The library is loaded on first use.
  const exportExcel = async () => {
    let XLSX;
    try {
      XLSX = await import('xlsx');
    } catch {
      setErr('Could not load the Excel exporter. Check your connection and try again.');
      return;
    }
    const serial = (d) => {
      const [y, m, day] = d.split('-').map(Number);
      return (Date.UTC(y, m - 1, day) - Date.UTC(1899, 11, 30)) / 86400000;
    };
    const head = ['Date', 'Type', 'Description', 'Income / Expense (₹)', 'Pending (₹)', 'Status', 'Installments', 'Remarks', 'Quantity'];
    const body = sorted.map((r) => [
      serial(r.date),
      r.type,
      r.desc,
      Number(r.amount),
      r.type === 'Income' ? pending(r) : '',
      r.type === 'Income' ? r.status : '',
      receiptsOf(r)
        .map((x, i) => 'Inst. ' + (i + 1) + ': ' + x.amount + ' on ' + dmy(x.date) + (x.remarks ? ' (' + x.remarks + ')' : ''))
        .join('; '),
      r.remarks || '',
      r.qty === '' ? '' : Number(r.qty)
    ]);
    const total = ['Total', '', 'Net (Income - Expense)', c2(inc - exp), pend, '', '', '', qtySum];
    const ws = XLSX.utils.aoa_to_sheet([head, ...body, total]);
    body.forEach((_, i) => {
      ws['A' + (i + 2)].z = 'dd/mm/yyyy';
    });
    for (let i = 2; i <= body.length + 2; i++) {
      ['D', 'E'].forEach((c) => {
        const x = ws[c + i];
        if (x && x.t === 'n') x.z = '#,##0.00';
      });
    }
    ws['!cols'] = [12, 10, 22, 20, 14, 18, 50, 30, 10].map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Flyash Income Expense');
    XLSX.writeFile(wb, 'flyash-income-expense-' + today() + '.xlsx');
  };

  const head = (
    <thead className="bg-[#151d2b] text-white">
      <tr>
        {COLS.map(([k, x]) => (
          <th key={k} className={`${th} cursor-pointer select-none whitespace-nowrap hover:bg-slate-700`} onClick={() => sortBy(k)}>
            {x}
            {arrow(k)}
          </th>
        ))}
        <th className={th}>Remarks</th>
        <th className={`${th} cursor-pointer select-none`} onClick={() => sortBy('qty')}>
          Quantity{arrow('qty')}
        </th>
        <th className={th}>Actions</th>
      </tr>
    </thead>
  );

  const rowsOf = (arr) =>
    arr.map((r) => {
      const rc = receiptsOf(r);
      const p = pending(r);
      return (
        <tr key={r.id} className="border-t odd:bg-slate-50">
          <td className={td}>{dmy(r.date)}</td>
          <td className={`${td} font-bold ${r.type === 'Income' ? 'text-green-600' : 'text-red-600'}`}>{r.type}</td>
          <td className={td}>{r.desc}</td>
          <td className={`${td} font-bold ${r.type === 'Income' ? 'text-green-600' : 'text-red-600'}`}>
            {inr(r.amount)}
            {(r.status === PART || rc.length > 1) && rc.length > 0 && (
              <details className="text-[11px] font-medium text-slate-500">
                <summary className="cursor-pointer select-none">
                  {rc.length} installment{rc.length > 1 ? 's' : ''}
                </summary>
                {rc.map((x, i) => (
                  <div key={i}>
                    Inst. {i + 1}: {inr(x.amount)} · {dmy(x.date)}
                    {x.remarks ? ' · ' + x.remarks : ''}
                  </div>
                ))}
              </details>
            )}
          </td>
          <td className={td}>{r.type === 'Income' ? inr(p) : '-'}</td>
          <td className={td}>
            {r.type === 'Income' ? r.status : '-'}
            {r.type === 'Income' && (p > 0 || rc.length > 1) && (
              <div>
                <button
                  type="button"
                  onClick={() => openPay(r)}
                  className="mt-1 rounded border border-blue-700 text-blue-700 text-xs font-bold px-2 py-0.5 cursor-pointer"
                >
                  {p > 0 ? '+ Add amt' : 'Installments'}
                </button>
              </div>
            )}
          </td>
          <td className={td}>{r.remarks || '-'}</td>
          <td className={td}>{r.qty === '' ? '-' : r.qty}</td>
          <td className={td}>
            <button type="button" onClick={() => startEdit(r)} className="text-blue-700 font-bold mr-2 cursor-pointer">
              Edit
            </button>
            <button
              type="button"
              onClick={() =>
                setConf({
                  msg: `Delete this ${r.type.toLowerCase()} entry (${r.desc}, ${inr(r.amount)} on ${dmy(r.date)})?`,
                  fn: () => api.deleteFly(r.id)
                })
              }
              className="text-red-600 font-bold cursor-pointer"
            >
              Delete
            </button>
          </td>
        </tr>
      );
    });

  const descOpts =
    ft === 'Income'
      ? [...new Set(records.filter((r) => r.type === 'Income').map((r) => r.desc))].sort()
      : ft === 'Expense'
        ? ex
        : [...new Set(records.map((r) => r.desc))].sort();

  const dateLbl = (d, alt) => (d ? dmy(d) : alt);

  return (
    <div className="space-y-5">
      <Panel title="Add Flyash Entry">
        <FlyashIEForm f={f} setF={setF} opts={opts} line />
        {err && <p className="mt-3 text-sm font-bold text-red-600">⚠ {err}</p>}
        {ok && <p className="mt-3 text-sm font-bold text-green-600">✔ {ok}</p>}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="rounded-lg px-6 py-3 bg-[#151d2b] text-white font-black hover:bg-[#c81f14] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Saving…' : 'Add Entry'}
          </button>
        </div>
      </Panel>

      <Panel title="Filter & Manage Flyash Data">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <label className="flex items-center gap-2 border border-slate-300 rounded-lg bg-white px-2 py-1">
            <span className="text-xs font-black uppercase">Financial Year</span>
            <select className="font-bold bg-white px-2 py-1 focus:outline-none" value={fy} onChange={(e) => pickFY(e.target.value)}>
              <option value="">Select FY</option>
              {fyList.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={lifetime}
            className={`rounded-lg px-4 py-2 border border-[#ee2a1e] font-black text-sm cursor-pointer ${
              !from && !to ? 'bg-[#ee2a1e] text-white' : 'bg-white text-[#ee2a1e]'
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
              type="date"
              className={`${inCls} mt-1`}
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setFy('');
                setMonth('');
                setYear('');
              }}
            />
          </label>
          <label className="text-xs font-black uppercase">
            To
            <input
              type="date"
              className={`${inCls} mt-1`}
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setFy('');
                setMonth('');
                setYear('');
              }}
            />
          </label>
          <label className="text-xs font-black uppercase">
            Month
            <select className={`${inCls} mt-1`} value={month} onChange={(e) => pickMonthYear(e.target.value, year)}>
              <option value="">Select month</option>
              {MN.map((n, i) => (
                <option key={n} value={String(i + 1).padStart(2, '0')}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-black uppercase">
            Year
            <select className={`${inCls} mt-1`} value={year} onChange={(e) => pickMonthYear(month, e.target.value)}>
              <option value="">Select year</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <span className="text-[11px] text-slate-500 font-semibold">
            Showing {dateLbl(from, 'Beginning')} → {dateLbl(to, 'Latest')}
          </span>
        </div>

        <div className="grid sm:grid-cols-4 gap-3 mb-4">
          {[
            ['Income', inr(inc), 'text-green-600'],
            ['Expense', inr(exp), 'text-red-600'],
            ['Net', inr(c2(inc - exp)), inc - exp < 0 ? 'text-red-600' : ''],
            ['Quantity', qtySum.toLocaleString('en-IN'), '']
          ].map((x) => (
            <div key={x[0]} className="border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{x[0]} (filtered)</div>
              <div className={`text-xl font-black ${x[2]}`}>{x[1]}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          {[
            ['all', 'All Entries'],
            ['monthly', 'Monthly']
          ].map((v) => (
            <button
              key={v[0]}
              type="button"
              onClick={() => setView(v[0])}
              className={`rounded-lg px-4 py-2 font-bold text-sm border cursor-pointer ${
                view === v[0] ? 'bg-[#151d2b] text-white border-[#151d2b]' : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {v[1]}
            </button>
          ))}
          <button
            type="button"
            onClick={exportExcel}
            disabled={!sorted.length}
            className="ml-auto rounded-lg px-4 py-2 font-bold text-sm border border-green-700 text-green-700 hover:bg-green-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Export to Excel
          </button>
        </div>

        <div className="flex flex-nowrap items-center gap-2 mb-3 overflow-x-auto">
          <select
            aria-label="Filter by type"
            className={`${inCls} mt-0 w-28 min-w-0 py-1.5 text-sm`}
            value={ft}
            onChange={(e) => {
              setFt(e.target.value);
              setFd('All');
              if (e.target.value === 'Expense') setFs('All');
            }}
          >
            <option value="All">All types</option>
            <option>Income</option>
            <option>Expense</option>
          </select>
          <select
            aria-label="Filter by description"
            className={`${inCls} mt-0 w-40 min-w-0 py-1.5 text-sm`}
            value={fd}
            onChange={(e) => setFd(e.target.value)}
          >
            <option value="All">All descriptions</option>
            {descOpts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            className={`${inCls} mt-0 w-44 min-w-0 py-1.5 text-sm`}
            value={fs}
            disabled={ft === 'Expense'}
            onChange={(e) => setFs(e.target.value)}
          >
            <option value="All">All statuses</option>
            <option>{FULL}</option>
            <option>{PART}</option>
          </select>
          <span className="text-xs text-slate-500 whitespace-nowrap">{filtered.length} entries</span>
        </div>

        {!sorted.length ? (
          <Empty text={records.length ? 'No Flyash records match your filters.' : 'No Flyash entries yet. Add your first one above.'} />
        ) : view === 'all' ? (
          <div className="overflow-x-auto border border-slate-300 rounded-lg">
            <table className="w-full text-sm">
              {head}
              <tbody>{rowsOf(sorted)}</tbody>
              <tfoot className="bg-slate-100 font-black border-t-2 border-slate-400">
                <tr>
                  <td className={td} colSpan="3">
                    Total ({filtered.length})
                  </td>
                  <td className={`${td} ${inc - exp < 0 ? 'text-red-600' : 'text-green-600'}`}>Net {inr(c2(inc - exp))}</td>
                  <td className={td}>{inr(pend)}</td>
                  <td colSpan="2" />
                  <td className={td}>{qtySum.toLocaleString('en-IN')}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="space-y-2">
            {monthGroups.map((m) => {
              const rows = sorted.filter((r) => r.date.slice(0, 7) === m);
              const open = Boolean(expanded[m]);
              return (
                <div key={m} className="border border-slate-300 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpanded((o) => ({ ...o, [m]: !open }))}
                    className="w-full flex flex-wrap gap-2 justify-between items-center p-3 bg-slate-50 font-bold cursor-pointer hover:bg-slate-100"
                  >
                    <span>
                      {open ? '▾ ' : '▸ '}
                      {MN[Number(m.slice(5)) - 1]} {m.slice(0, 4)} ({rows.length})
                    </span>
                    <span>
                      <span className="text-green-600">Income {inr(sumOf(rows.filter((r) => r.type === 'Income'), 'amount'))}</span>
                      {' · '}
                      <span className="text-red-600">Expense {inr(sumOf(rows.filter((r) => r.type === 'Expense'), 'amount'))}</span>
                    </span>
                  </button>
                  {open && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        {head}
                        <tbody>{rowsOf(rows)}</tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {payRec && (
        <Modal onBackdrop={() => setPay(null)}>
          <h3 className="font-black text-lg">
            {payRec.desc} · {dmy(payRec.date)}
          </h3>
          <p className="text-sm mb-3">
            Amount {inr(payRec.amount)} · Pending <b>{inr(pending(payRec))}</b>
          </p>
          {receiptsOf(payRec).map((x, i) => (
            <div key={i} className="flex justify-between gap-3 text-sm border-t py-1">
              <span>
                Inst. {i + 1}: {inr(x.amount)} · {dmy(x.date)}
                {x.remarks && <span className="block text-xs text-slate-500">{x.remarks}</span>}
              </span>
              <span className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setPay({ id: pay.id, idx: i, date: x.date, amount: String(x.amount), remarks: x.remarks || '', err: '' })}
                  className="text-blue-700 font-bold cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    applyReceipts(
                      receiptsOf(payRec).filter((_, j) => j !== i),
                      { id: pay.id, date: today(), amount: '', remarks: '', err: '' }
                    )
                  }
                  className="text-red-600 font-bold cursor-pointer disabled:opacity-50"
                >
                  Remove
                </button>
              </span>
            </div>
          ))}
          {pay.idx != null && <p className="mt-3 text-sm font-bold">Editing installment {pay.idx + 1}</p>}
          {(pending(payRec) > 0 || pay.idx != null) && (
            <div className="grid grid-cols-2 gap-3 mt-3">
              <Field l="Date">
                <input
                  type="date"
                  aria-label="Installment date"
                  className={inCls}
                  value={pay.date}
                  max={today()}
                  onChange={(e) => setPay({ ...pay, date: e.target.value })}
                />
              </Field>
              <Field l="Amount (₹)">
                <input
                  inputMode="decimal"
                  aria-label="Installment amount"
                  className={inCls}
                  placeholder="0.00"
                  value={pay.amount}
                  onChange={(e) => /^\d*\.?\d{0,2}$/.test(e.target.value) && setPay({ ...pay, amount: e.target.value })}
                />
              </Field>
              <div className="col-span-2">
                <Field l="Remarks">
                  <input
                    aria-label="Installment remarks"
                    className={inCls}
                    placeholder="Optional"
                    value={pay.remarks || ''}
                    onChange={(e) => setPay({ ...pay, remarks: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          )}
          {pay.err && <p className="mt-2 text-sm font-bold text-red-600">⚠ {pay.err}</p>}
          <div className="mt-4 flex gap-2">
            {(pending(payRec) > 0 || pay.idx != null) && (
              <button
                type="button"
                disabled={busy}
                onClick={addPay}
                className="rounded-lg px-5 py-2 bg-[#151d2b] text-white font-black disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving…' : pay.idx != null ? 'Save installment' : 'Add amt'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPay(null)}
              className="rounded-lg px-5 py-2 border border-slate-300 font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </Modal>
      )}

      {ed && (
        <Modal wide>
          <h3 className="font-black text-lg mb-3">Edit Flyash entry</h3>
          <FlyashIEForm f={ed} setF={setEd} opts={opts} />
          {eerr && <p className="mt-3 text-sm font-bold text-red-600">⚠ {eerr}</p>}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={saveEdit}
              className="rounded-lg px-5 py-2 bg-[#151d2b] text-white font-black disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving…' : 'Save Changes'}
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
              onClick={async () => {
                const c = conf;
                setConf(null);
                setErr(await c.fn());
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
