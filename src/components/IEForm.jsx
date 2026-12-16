import React from 'react';
import { MonthSel, inCls } from './MonthSel';
import { Field } from './FormFields';
import { r2 } from '../utils/formatters';

export function IEForm({ f, setF, opts, defYm }) {
  const kind = f.type === 'Income' ? 'income' : 'expense';
  const dopts = opts.filter((o) => o.kind === kind);
  const sel = dopts.find((o) => o.name === f.desc);

  // keep a value that was since removed from Master selectable, so old records can still be edited
  const names = dopts.map((o) => o.name);
  if (f.desc && !names.includes(f.desc)) names.push(f.desc);
  const prods = opts.filter((o) => o.kind === 'product').map((o) => o.name);
  if (f.product && !prods.includes(f.product)) prods.push(f.product);

  const needs = sel ? sel.ask : Boolean(f.product);
  const up = (p) => setF((x) => ({ ...x, ...p }));

  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap gap-3 items-end [&>label]:flex-1 [&>label]:min-w-[7rem] lg:[&>label]:min-w-0">
      <Field l="Month-Year" req>
        <MonthSel value={f.ym || defYm} onChange={(v) => up({ ym: v })} />
      </Field>

      <Field l="Type" req>
        <div className="mt-1 flex">
          {['Income', 'Expense'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => up({ type: t, desc: '', product: '' })}
              className={`flex-1 py-2 font-bold border cursor-pointer ${
                t === 'Income' ? 'rounded-l-lg ' : 'rounded-r-lg '
              }${
                f.type === t
                  ? t === 'Income'
                    ? 'bg-green-600 border-green-600 text-white'
                    : 'bg-red-600 border-red-600 text-white'
                  : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </Field>

      <Field l="Description" req>
        <select
          className={inCls}
          value={f.desc}
          onChange={(e) => {
            const v = e.target.value;
            const o = dopts.find((x) => x.name === v);
            up({ desc: v, product: o && o.ask ? f.product : '' });
          }}
        >
          <option value="">Select</option>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </Field>

      {needs && (
        <Field l="Product" req>
          <select className={inCls} value={f.product} onChange={(e) => up({ product: e.target.value })}>
            <option value="">Select</option>
            {prods.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field l="Remarks" req={f.desc === 'Other'}>
        <input
          type="text"
          className={inCls}
          placeholder={f.desc === 'Other' ? 'Required for Other' : 'Optional'}
          value={f.remarks || ''}
          onChange={(e) => up({ remarks: e.target.value })}
        />
      </Field>

      <Field l="Amount (₹)" req>
        <input
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          className={inCls}
          value={f.amount}
          onChange={(e) => {
            const v = e.target.value;
            if (/^\d*\.?\d{0,2}$/.test(v)) up({ amount: v });
          }}
          onBlur={() => {
            if (f.amount !== '' && f.amount !== '.') up({ amount: r2(parseFloat(f.amount) || 0).toFixed(2) });
          }}
        />
      </Field>
    </div>
  );
}
