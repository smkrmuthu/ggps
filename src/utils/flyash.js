// Flyash ledger helpers. An entry is dated (YYYY-MM-DD), not monthly like GGBS.
// Income entries carry receipts (installments); received and status are derived from them.

export const c2 = (n) => Math.round(Number(n) * 100) / 100;

// Local date, not UTC, so "today" is right for users east of UTC after midnight.
export const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const dmy = (d) => (d ? d.split('-').reverse().join('/') : '');

export const totalOf = (list) => c2((list || []).reduce((a, x) => a + (Number(x.amount) || 0), 0));

export const receiptsOf = (r) => (r.type === 'Income' ? r.receipts || [] : []);

export const received = (r) => (r.type === 'Income' ? totalOf(r.receipts) : 0);

export const pending = (r) => (r.type === 'Income' ? c2((Number(r.amount) || 0) - received(r)) : 0);

export const FULL = 'Fully Received';
export const PART = 'Partially Received';

// API row -> app record
export const fromFly = (r) => {
  const receipts = (r.receipts || []).map((x) => ({
    date: x.date,
    amount: Number(x.amount),
    remarks: x.remarks || ''
  }));
  const amount = Number(r.amount);
  const got = r.type === 'Income' ? totalOf(receipts) : amount;
  return {
    id: r.id,
    date: r.date,
    type: r.type,
    desc: r.descr,
    amount,
    remarks: r.remarks || '',
    qty: r.qty === null || r.qty === undefined ? '' : Number(r.qty),
    receipts,
    received: got,
    status: got < amount ? PART : FULL
  };
};

// app record -> API body
export const toFly = (r) => ({
  date: r.date,
  type: r.type,
  descr: r.desc,
  amount: r.amount,
  remarks: r.remarks || '',
  qty: r.qty === '' || r.qty === null || r.qty === undefined ? null : Number(r.qty),
  receipts: r.type === 'Income' ? r.receipts || [] : []
});

// 'YYYY-YY' financial year (April to March) of a date or month
export const fyOfDate = (d) => {
  const [y, m] = d.split('-').map(Number);
  const s = m >= 4 ? y : y - 1;
  return s + '-' + String(s + 1).slice(-2);
};
