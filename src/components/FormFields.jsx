import React from 'react';
import { MonthSel, inCls } from './MonthSel';
import { PL } from './Common';
import { fmt, r2 } from '../utils/formatters';
import { CUR } from '../utils/dateUtils';

// q holds the typed quantity per customer id; inc / exp are display-only (summed from the ledger)
export const blank = { ym: '', q: {}, inc: '', exp: '' };

export const Field = ({ l, req, children }) => (
  <label className="block">
    <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
      {l}
      {req && <b className="text-red-600"> *</b>}
    </span>
    {children}
  </label>
);

const lockSt = { background: '#e2e8f0', color: '#475569', cursor: 'not-allowed' };
const decimal = /^\d*\.?\d{0,2}$/;

export function FormFields({ f, setF, defYm, locked, onYm, custs = [] }) {
  const q = f.q || {};
  const live = r2(Object.values(q).reduce((a, v) => a + (parseFloat(v) || 0), 0));
  const both = f.inc !== '' && f.exp !== '';
  const num = (v) => (v === '' ? 0 : parseFloat(v) || 0);

  const qin = (c) => (
    <input
      type="text"
      inputMode="decimal"
      placeholder="0.00"
      className={inCls}
      disabled={Boolean(locked)}
      style={locked ? lockSt : undefined}
      value={q[c.id] ?? ''}
      onChange={(e) => {
        const v = e.target.value;
        if (decimal.test(v)) setF({ ...f, q: { ...q, [c.id]: v } });
      }}
      onBlur={() => {
        const v = q[c.id];
        if (v !== undefined && v !== '' && v !== '.') {
          setF({ ...f, q: { ...q, [c.id]: r2(parseFloat(v) || 0).toFixed(2) } });
        }
      }}
    />
  );

  const fin = (k) => (
    <input
      type="text"
      disabled
      style={lockSt}
      className={inCls}
      placeholder="0.00"
      value={f[k] ?? ''}
      readOnly
    />
  );

  return (
    <div className="space-y-3">
      <div className="max-w-sm">
        <Field l="Month-Year" req>
          <MonthSel
            value={f.ym || defYm}
            onChange={(v) => {
              setF((p) => ({ ...p, ym: v }));
              if (onYm) onYm(v);
            }}
          />
        </Field>
      </div>

      {custs.length === 0 && (
        <p className="text-sm font-bold text-red-600">
          ⚠ No customers available. Add a customer in the Master tab first.
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {custs.map((c) => (
          <Field key={c.id} l={`${c.name}${c.deleted ? ' (removed)' : ''} Qty (MT)`} req={!c.deleted}>
            {qin(c)}
          </Field>
        ))}
        <div>
          <span className="text-xs font-bold uppercase tracking-wide text-slate-600">Total Qty (MT)</span>
          <div className="mt-1 w-full border border-slate-300 rounded-lg bg-[#151d2b] text-white px-3 py-2 font-black">
            {fmt(live)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Field l="Income (₹)">{fin('inc')}</Field>
        <Field l="Expense (₹)">{fin('exp')}</Field>
        <div>
          <span className="text-xs font-bold uppercase tracking-wide text-slate-600">Profit / Loss</span>
          <div className="mt-1 w-full border border-slate-300 rounded-lg bg-white px-3 py-2 text-base">
            <PL inc={both ? num(f.inc) : null} exp={both ? num(f.exp) : null} />
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-500">
        🔒 Income and expense are taken from the Income / Expense tab and can't be edited here.
      </p>
    </div>
  );
}

export function validate(f, cs) {
  if (!f.ym) return 'Select a month.';
  if (f.ym > CUR) return 'Future months are not allowed.';
  if (!cs.length) return 'Add a customer in the Master tab first.';
  const q = f.q || {};
  if (cs.some((c) => q[c.id] === undefined || q[c.id] === '')) {
    return 'Enter a quantity for every customer (0 is fine).';
  }
  return '';
}

export const toEntry = (f) => {
  const q = {};
  Object.keys(f.q || {}).forEach((k) => {
    if (f.q[k] !== '' && f.q[k] !== undefined) q[k] = r2(parseFloat(f.q[k]) || 0);
  });
  return { ym: f.ym, q };
};
