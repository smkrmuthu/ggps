import React from 'react';
import { inr, fmt, has, r2 } from '../utils/formatters';

export function PL({ inc, exp, dark }) {
  if (!has(inc) || !has(exp)) {
    return <span className="text-slate-400 font-bold">-</span>;
  }
  const d = r2(inc - exp);
  return d >= 0 ? (
    <span className={`font-extrabold ${dark ? 'text-green-400' : 'text-green-600'}`}>+{inr(d)}</span>
  ) : (
    <span className={`font-extrabold ${dark ? 'text-red-400' : 'text-red-600'}`}>-{inr(Math.abs(d))}</span>
  );
}

export function Val({ v, money, c }) {
  return has(v) ? <span className={c || ''}>{money ? inr(v) : fmt(v)}</span> : '-';
}

export function Legend({ items }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs font-bold text-slate-600 mb-2">
      {items.map(([name, color]) => (
        <span key={name} className="flex items-center gap-1.5">
          <i className="inline-block w-3 h-3" style={{ background: color }} />
          {name}
        </span>
      ))}
    </div>
  );
}

export function Panel({ title, children, right }) {
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3 gap-2">
        <h2 className="font-bold text-slate-900 text-lg">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Empty({ text }) {
  return (
    <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-500 font-medium">
      📭 {text}
    </div>
  );
}

export function Arrows({ start, len, onShift, winSize = 6 }) {
  const b = "px-3 py-1 bg-[#151d2b] text-white font-black rounded-md disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed";
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className={b}
        disabled={start <= 0}
        onClick={() => onShift(-1)}
      >
        ◀
      </button>
      <button
        type="button"
        className={b}
        disabled={start + winSize >= len}
        onClick={() => onShift(1)}
      >
        ▶
      </button>
    </div>
  );
}

export function Card({ l, children, dark }) {
  return (
    <div
      className={`rounded-xl p-4 shadow-sm border ${
        dark ? 'bg-[#151d2b] text-white border-[#151d2b]' : 'bg-white border-slate-200'
      }`}
    >
      <div
        className={`text-[11px] font-bold uppercase tracking-wider ${
          dark ? 'text-slate-400' : 'text-slate-500'
        }`}
      >
        {l}
      </div>
      <div className="text-2xl font-black mt-1 break-words">{children}</div>
    </div>
  );
}

export function Modal({ children, wide, onBackdrop }) {
  return (
    <div
      className="fixed inset-0 bg-[#151d2b]/70 flex items-center justify-center p-4 z-50"
      onClick={onBackdrop}
    >
      <div
        className={`bg-white border border-slate-300 rounded-lg p-5 w-full max-h-full overflow-auto ${
          wide ? 'max-w-3xl' : 'max-w-sm'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img src="/logo.png" alt="MTPL" className="h-16 w-auto shrink-0" />
      <div>
        <div className="font-black tracking-wide text-lg leading-tight">GGBS STATISTICS</div>
        <div className="text-xs text-slate-400">Quantity and finance summary</div>
      </div>
    </div>
  );
}
