import { r2 } from './formatters';

// Merge quantity entries and the income/expense ledger into one row per month.
// n counts quantity entries, so months that only have ledger rows have n = 0.
export function aggregate(entries, ie) {
  const map = {};
  const get = (ym) => map[ym] || (map[ym] = { ym, q: {}, inc: null, exp: null, n: 0 });

  entries.forEach((e) => {
    const m = get(e.ym);
    Object.keys(e.q || {}).forEach((k) => {
      m.q[k] = r2((m.q[k] || 0) + e.q[k]);
    });
    m.n++;
  });

  ie.forEach((r) => {
    const m = get(r.ym);
    const k = r.type === 'Income' ? 'inc' : 'exp';
    m[k] = r2((m[k] || 0) + r.amount);
  });

  return Object.values(map).sort((a, b) => a.ym.localeCompare(b.ym));
}
