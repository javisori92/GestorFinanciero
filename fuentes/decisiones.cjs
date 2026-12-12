const test = require('node:test'),
  a = require('node:assert/strict'),
  { Decision, FinanceMath } = require('./nucleo.cjs');
const x = {
  price: 1200000,
  down: 0,
  term: 12,
  rate: 0,
  fees: 15000,
  insurance: 36000,
  maintenance: 12000,
  fuel: 10000,
  other: 0,
  resale: 900000,
};
test('Venta anticipada y liquidación del préstamo sin duplicar principal', () => {
  const v = Decision.cost(x, 6);
  a.equal(v.debt, 600000);
  a.equal(v.interest, 0);
  a.equal(v.running, 84000);
  a.equal(v.total, 399000);
  a.equal(v.monthly, 66500);
  a.equal(v.initial + v.paid + v.debt + v.running - x.resale, v.total);
});
test('Financiación y última cuota con redondeo', () => {
  const v = Decision.cost({ ...x, rate: 12 }, 25);
  a.equal(v.debt, 0);
  a.equal(v.interest, FinanceMath.quote(x.price, '0.01', 12).total - x.price);
  a.equal(Decision.cost({ ...x, rate: 12 }, 1).interest, 12000);
});
test('Contado y validación de la entrada, los plazos y precios', () => {
  const v = Decision.cost({ ...x, down: x.price, rate: 5 }, 24);
  a.equal(v.interest, 0);
  a.equal(v.regular, 0);
  for (const invalid of [{ down: x.price + 1 }, { term: 0 }, { term: 1.5 }, { rate: 101 }, { fuel: -1 }])
    a.throws(() => Decision.cost({ ...x, ...invalid }, 24));
  a.throws(() => Decision.cost(x, 0));
});
const tx = (date, amount, type = 'expense') => ({ date, amount, type, category: 'cat' });
const c = {
  p: { review: {} },
  db: { categories: [] },
  ledgerEngine: {
    index: () => ({
      day: '2024-02-14',
      byMonth: new Map([
        ['2024-02', [tx('2024-02-14', 1.25), tx('2024-02-12', 2.5), tx('2024-02-05', 100, 'income')]],
        ['2023-02', [tx('2023-02-14', 20), tx('2023-02-15', 30)]],
      ]),
    }),
  },
};
test('Comparación hasta el mismo día y calendario bisiesto', () => {
  const d = Decision.report(c, '2024-02');
  a.equal(d.rows.length, 12);
  a.equal(d.days.length, 29);
  a.equal(d.previous.expense, 2000);
  a.equal(d.days[13].amount, 125);
  a.equal(d.current.net, 9625);
  a.equal(d.flows.find((x) => x.type === 'expense').amount, 375);
  a.equal(d.rows[0][0].known, false);
});
test('Mes cerrado completo y bloqueo de periodos futuros', () => {
  a.equal(Decision.report(c, '2023-02').current.expense, 5000);
  a.throws(() => Decision.report(c, '2024-03'));
});
