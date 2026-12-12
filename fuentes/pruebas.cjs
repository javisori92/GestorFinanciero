const fs = require('node:fs'),
  vm = require('node:vm'),
  test = require('node:test'),
  assert = require('node:assert/strict');
process.chdir(__dirname);
const names = ['Money', 'LoanEngine', 'CryptoVaultEngine', 'LedgerEngine'];
const code = names
  .map((n) => fs.readFileSync('src/' + n + '.js', 'utf8'))
  .join('\n');
const {
  Money: M,
  FinanceMath: F,
  LoanEngine,
  LedgerEngine,
  PeriodReport: P,
  CryptoVaultEngine: C,
  shift,
} = vm.compileFunction(
  code +
    ';return {Money,FinanceMath,LoanEngine,LedgerEngine,PeriodReport,CryptoVaultEngine,shift}',
  ['Decimal'],
)(require('./vendor/decimal.js'));
const loan = new LoanEngine({ formatCurrency: String });
test('Importes con empate a medio céntimo', () => {
  assert.equal(M.cents(1.005), 101);
  assert.equal(M.cents(-1.005), -101);
  assert.equal(M.cents('2.675'), 268);
});
test('Suma repetida de céntimos', () =>
  assert.equal(
    M.total(Array(10000).fill(0.01), (x) => x),
    100,
  ));
test('Suma y resta sin residuo', () => assert.equal(M.add(0.1, 0.2, -0.3), 0));
test('Prorratear antes de redondear', () =>
  assert.equal(
    M.total([100, 100, 100], (x) => M.monthly(x, 0, 3)),
    100,
  ));
test('El balance medio se calcula antes del redondeo', () =>
  assert.deepEqual(
    P.summarize([
      { i: 1, e: 2, used: true },
      { i: 0, e: 0, used: true },
      { i: 900, e: 0, used: false },
    ]),
    { income: 1, expense: 1, balance: -1, count: 2 },
  ));
test('Periodo sin registros', () => assert.equal(P.summarize([]).count, 0));
test('Cambio de año', () => assert.equal(shift('2026-01', -1), '2025-12'));
test('Cien euros repartidos en tres cuotas', () => {
  const q = F.quote(10000, 0, 3);
  assert.deepEqual(q, { regular: 3333, last: 3334, total: 10000, count: 3 });
});
test('Ajuste de última cuota en el formulario', () =>
  assert.equal(
    loan.resolveLoanAmounts(3, 0, 100, 0).lastInstallmentAmount,
    33.34,
  ));
test('Calendarios sin intereses de 1 a 600 cuotas', () => {
  for (const n of [1, 2, 3, 7, 12, 24, 36, 60, 120, 360, 600])
    assert.equal(F.quote(987654, 0, n).total, 987654);
});
test('Préstamo con intereses mensuales', () => {
  const q = F.quote(100000, 0.01, 2);
  assert.equal(q.regular, 50751);
  assert.equal(q.total, 101502);
});
test('TAE anual con comisión', () =>
  assert.equal(
    F.computeAPR({
      capital: 1010,
      fee: 10,
      payments: [1100],
      periodsPerYear: 1,
    }),
    10,
  ));
test('TAE mensual anualizada', () =>
  assert.ok(
    Math.abs(
      F.computeAPR({ capital: 100, payments: [101] }) - 12.682503013197,
    ) < 1e-10,
  ));
test('TAE con cuotas irregulares', () =>
  assert.ok(
    Math.abs(
      F.computeAPR({
        capital: 100,
        payments: [22, 36.3, 66.55],
        periodsPerYear: 1,
      }) - 10,
    ) < 1e-8,
  ));
test('Capital neto no válido', () =>
  assert.equal(
    F.computeAPR({ capital: 100, fee: 100, payments: [110] }),
    null,
  ));
test('Tipo periódico implícito', () =>
  assert.ok(Math.abs(F.impliedPeriodicRate(100, 101, 1) - 0.01) < 1e-12));
function ledger() {
  const p = {
    pending: { c: true },
    map: {},
    accounts: [
      { id: 'main', opening: 0 },
      { id: 'save', opening: 0 },
    ],
    transfers: [{ from: 'main', to: 'save', date: '2026-12-01', value: 10000 }],
    review: {},
  };
  const ctx = {
    p,
    db: {
      plus: p,
      transactions: [
        { id: 'a', type: 'income', amount: 1000, date: '2026-12-01' },
        { id: 'b', type: 'expense', amount: 120, date: '2026-12-29' },
        { id: 'c', type: 'expense', amount: 80, date: '2026-12-06' },
      ],
    },
    getLoanTransactions: () => [],
    localDateInputValue: () => '2026-12-12',
  };
  return new LedgerEngine(ctx);
}
test('Saldo real sin gastos futuros ni pendientes', () =>
  assert.equal(ledger().totalCash(), 100000));
test('Transferencia interna', () =>
  assert.deepEqual([...ledger().balances().values()], [90000, 10000]));
test('Actualizar índice al cambiar el día', () => {
  let l = ledger();
  l.totalCash();
  l.ctx.localDateInputValue = () => '2026-12-30';
  assert.equal(l.totalCash(), 88000);
});
test('Medias de 6, 12 y todos los meses', () => {
  let l = ledger();
  for (let i = 1; i <= 13; i++)
    l.ctx.db.transactions.push({
      id: 'm' + i,
      date: shift('2026-12', -i) + '-01',
      type: 'expense',
      amount: i,
    });
  assert.deepEqual(
    [6, 12, 0].map((n) => P.summarize(l.months(n, false)).expense),
    [350, 650, 700],
  );
});
for (const iterations of [100000, 600000])
  test('Bóveda de ' + iterations + ' iteraciones', async () => {
    let raw = { transactions: [], categories: [], plus: { version: 2 } },
      pw = 'Prueba local sin datos personales';
    const encrypted = JSON.parse(await C.encrypt(raw, pw, { iterations }));
    if (iterations === 100000) delete encrypted.iterations;
    assert.deepEqual(await C.decrypt(JSON.stringify(encrypted), pw), raw);
  });
