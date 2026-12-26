export const r2 = (x) => Math.round((Number(x || 0) + Number.EPSILON) * 100) / 100;

export const fmt = (n) => {
  if (n === null || n === undefined || isNaN(n)) return '0.00';
  return Number(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

export const inr = (n) => '₹' + fmt(n);

export const has = (v) => v !== null && v !== undefined;

export const qk = (v) => (Number(v || 0) / 1000).toFixed(2) + 'k';

export const mL = (v) => (Number(v || 0) / 1e5).toFixed(2) + 'L';

// Quantities are keyed by customer id: m.q = { [customerId]: MT }
export const total = (m) => r2(Object.values(m.q || {}).reduce((a, v) => a + (Number(v) || 0), 0));

export const PAL = ['#151d2b', '#ee2a1e', '#94A3B8', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#be185d', '#65a30d'];
