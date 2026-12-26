import React from 'react';
import { inCls } from './MonthSel';
import { Field } from './FormFields';
import { today, FULL, PART } from '../utils/flyash';

const decimal = /^\d*\.?\d{0,2}$/;

// line = compact one-row layout for the "Add" panel; otherwise a roomier grid for the edit dialog.
export function FlyashIEForm({ f, setF, opts, line }) {
  const up = (p) => setF((x) => ({ ...x, ...p }));
  const many = (f.receipts || []).length > 1;
  const isInc = f.type === 'Income';
  const names = opts
    .filter((o) => o.kind === (isInc ? 'flyashIncome' : 'flyashExpense'))
    .map((o) => o.name);
  // keep a description that has since been removed from Master, so old entries still show it
  const descs = [...new Set([...names, f.desc].filter(Boolean))];
  const status = f.status || FULL;

  const money = (value, onChange, extra = {}) => (
    <input
      type="text"
      inputMode="decimal"
      placeholder="0.00"
      className={inCls}
      value={value}
      onChange={(e) => decimal.test(e.target.value) && onChange(e.target.value)}
      {...extra}
    />
  );

  const cls = line
    ? 'grid grid-cols-2 md:grid-cols-4 items-end gap-2 text-sm [&_input]:px-1.5 [&_select]:px-1 [&_input]:h-10 [&_select]:h-10 [&_button]:h-10 [&_input]:text-[13px] [&_select]:text-[13px] ' +
      (isInc ? 'lg:grid-cols-[1.4fr_1.4fr_1.1fr_.9fr_.9fr_.7fr_1.35fr_.9fr] [&_button]:text-xs' : 'lg:grid-cols-6')
    : 'grid sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-3xl';

  return (
    <div className={cls}>
      <Field l="Date" req>
        <input
          type="date"
          aria-label="Transaction date"
          className={`${inCls} cursor-pointer`}
          value={f.date || ''}
          max={today()}
          onChange={(e) => up({ date: e.target.value })}
        />
      </Field>

      {/* a div, not Field's <label>: a label would name and click the first button */}
      <div role="group" aria-label="Type">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Type<b className="text-red-600"> *</b>
        </span>
        <div className="mt-1 flex">
          {['Income', 'Expense'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => t !== f.type && up({ type: t, desc: t === 'Income' && names.includes('Sales') ? 'Sales' : '' })}
              className={`flex-1 py-2 font-bold border cursor-pointer ${t === 'Income' ? 'rounded-l-lg ' : 'rounded-r-lg '}${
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
      </div>

      <Field l="Description" req>
        <select className={inCls} value={f.desc} onChange={(e) => up({ desc: e.target.value })}>
          <option value="">Select</option>
          {descs.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>

      <Field l="Amount (₹)" req>
        {money(f.amount ?? '', (v) => up({ amount: v }))}
      </Field>

      <Field l="Remarks">
        <input className={inCls} value={f.remarks || ''} onChange={(e) => up({ remarks: e.target.value })} />
      </Field>

      <Field l={line ? 'Qty' : 'Quantity (optional)'}>
        <input
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          className={inCls}
          value={f.qty ?? ''}
          onChange={(e) => up({ qty: e.target.value })}
        />
      </Field>

      {isInc && (
        <Field l={line ? 'Status' : 'Receipt status'}>
          <select
            disabled={many}
            className={inCls}
            value={status}
            onChange={(e) =>
              up({ status: e.target.value, received: e.target.value === FULL ? f.amount : f.received || '' })
            }
          >
            <option>{FULL}</option>
            <option>{PART}</option>
          </select>
        </Field>
      )}

      {isInc && (
        <Field l={line ? 'Received ₹' : 'Received amount (₹)'} req>
          {money(
            !many && status === FULL ? f.amount || '' : f.received ?? '',
            (v) => up({ received: v, status: v !== '' && Number(v) === Number(f.amount) ? FULL : PART }),
            {
              'aria-label': 'Received amount',
              disabled: many,
              title: many ? 'Total of installments. Change them with Add amt / Installments.' : ''
            }
          )}
        </Field>
      )}
    </div>
  );
}
