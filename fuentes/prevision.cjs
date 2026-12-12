const test = require('node:test'),
  a = require('node:assert/strict'),
  { FinanceCore, Outlook, shift } = require('./nucleo.cjs');
function fixture() {
  const c = new FinanceCore(),
    now = c.localDateInputValue().slice(0, 7);
  function tx(i, amount, recurrence = 'none', type = 'expense', concept = 'Compra') {
    const t = {
      id: crypto.randomUUID(),
      date: shift(now, i) + '-01',
      amount,
      type,
      recurrence,
      concept,
      category: 'cat_ocio',
      notes: '',
    };
    c.db.transactions.push(t);
    return t;
  }
  return { c, now, tx };
}
test('Importes conocidos, cuotas y renovaciones sin duplicados', () => {
  const { c, tx } = fixture();
  for (let i = -6; i < 0; i++) tx(i, 100.01);
  tx(-1, 12, 'monthly');
  tx(2, 17, 'monthly');
  tx(-11, 50, 'annual');
  tx(1, 40);
  const loan = { ...tx(1, 245), loanId: 'L', installment: 1 };
  c.db.transactions.pop();
  c.getLoanTransactions = () => [loan];
  c.p.goals.push({ target: 30000, value: 10000, monthly: 12000 });
  const f = new Outlook(c).project({ n: 24, shock: 5000, shockAt: 2, extraIncome: 100000 });
  a.equal(f.base.closing, c.plan().closing);
  const [x, y, z] = f.rows;
  a.deepEqual([x.fixed, y.fixed, z.fixed, f.rows[12].fixed], [6200, 1700, 1700, 6700]);
  a.equal(x.loans, 24500);
  a.equal(y.loans, 0);
  a.equal(x.mid.estimate, 6001);
  a.equal(x.low.estimate, 6901);
  a.equal(x.mid.expense, 40701);
  a.equal(x.mid.balance, f.base.closing + 59299);
  a.equal(x.mid.free, x.mid.balance - 22000);
  a.equal(y.reserve, 30000);
  a.equal(y.low.unexpected, 5000);
  a.equal(z.low.unexpected, 0);
});
test('Ratios sobre totales, meses excluidos, patrimonio y alertas', () => {
  const { c, now, tx } = fixture();
  for (let i = -4; i < 0; i++) {
    tx(i, 1000, 'monthly', 'income');
    tx(i, 200, 'monthly');
    tx(i, 100);
  }
  c.p.review[shift(now, -4)] = 'skip';
  tx(-4, 5000);
  tx(0, 450);
  c.p.history[now] = 150000;
  c.p.history[shift(now, -12)] = 100000;
  const m = new Outlook(c),
    h = m.health();
  a.deepEqual([h.count, h.saving, h.fixed, h.debt, h.growth], [3, 70, 20, 0, 50]);
  a.equal(m.anomalies().items[0].diff, 15000);
  a.equal(m.autonomy(6).at(-1), 0);
});
test('Sin histórico y sin denominadores', () => {
  const { c, tx } = fixture();
  tx(1, 99);
  const m = new Outlook(c);
  a.equal(m.health().saving, null);
  a.equal(m.health().runway, null);
  a.equal(m.project().rows[0].high.expense, 9900);
  a.equal(m.anomalies().items.length, 0);
  a.throws(() => m.project({ spread: 101 }));
});
