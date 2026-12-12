const test = require('node:test'),
  assert = require('node:assert/strict');
const {
  Money: M,
  FinanceMath: F,
  LoanEngine,
  LedgerEngine,
  PeriodReport: P,
  CryptoVaultEngine: C,
  shift,
  FinanceCore,
  Journal,
  Integrity,
  Schema,
  VaultReader,
} = require('./nucleo.cjs');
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
  assert.equal(loan.resolveLoanAmounts(3, 0, 100, 0).lastInstallmentAmount, 33.34));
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
  assert.ok(Math.abs(F.computeAPR({ capital: 100, payments: [101] }) - 12.682503013197) < 1e-10));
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
  assert.equal(F.computeAPR({ capital: 100, fee: 100, payments: [110] }), null));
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
test('Saldo real sin gastos futuros ni pendientes', () => assert.equal(ledger().totalCash(), 100000));
test('Transferencia interna', () => assert.deepEqual([...ledger().balances().values()], [90000, 10000]));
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
test('El núcleo calcula previsiones sin navegador', () => {
  const c = new FinanceCore();
  assert.equal(c.plan().available, 0);
  assert.equal(c.getFinanceSnapshot().balance, 0);
  assert.equal(c.getRecurringSummary().expense, 0);
});
function sample() {
  const c = new FinanceCore();
  return new VaultReader(c).normalizeVaultData({
    transactions: [
      { id: 'one', amount: 3.4, date: '2025-02-01', type: 'expense', category: 'food', concept: 'Pan' },
    ],
    categories: [{ name: 'Comida', type: 'expense', id: 'food' }],
  });
}
test('Migrar de formato inicial a esquema 3', () => {
  let x = sample();
  assert.equal(x.schemaVersion, 3);
  assert.equal(x.plus.accounts[0].id, 'main');
  assert.equal(x.transactions[0].amount, 3.4);
});
test('Migrar desde 2.1 sin alterar cuentas ni importes', () => {
  const x = sample();
  delete x.schemaVersion;
  delete x.audit;
  delete x.revision;
  x.plus.accounts[0].opening = 600;
  const next = Schema.migrate(x);
  assert.deepEqual(next.plus, x.plus);
  assert.equal(next.revision, 0);
});
test('Rechazar esquema futuro sin modificar el original', () => {
  let x = sample();
  x.schemaVersion = 7;
  assert.throws(() => Schema.migrate(x), /incompatible/);
  assert.equal(x.schemaVersion, 7);
});
test('Detectar un error de categoría sin borrar el movimiento', () => {
  const db = sample();
  db.transactions[0].category = 'sin_categoria';
  assert.equal(Integrity.check(db).length, 1);
  assert.equal(db.transactions.length, 1);
});
test('Rechazar identificadores duplicados', () => {
  const db = sample();
  db.transactions.push({ ...db.transactions[0] });
  assert.throws(() => Integrity.check(db), /duplicado/);
});
test('Rechazar una fecha imposible', () => {
  let x = sample();
  x.transactions[0].date = '2026-02-29';
  assert.throws(() => Integrity.check(x));
});
test('Comprobar las cuentas de una transferencia', () => {
  let x = sample();
  x.plus.transfers.push({ id: 'm', from: 'main', to: 'unknown', date: '2025-01-01', value: 100 });
  assert.throws(() => Integrity.check(x), /Transferencia/);
});
test('Una operación compuesta se deshace por completo', () => {
  let x = sample(),
    j = new Journal(x);
  x.plus.trash.push(x.transactions.pop());
  j.capture(x);
  j.replay(x, false);
  assert.equal(x.plus.trash.length, 0);
  assert.equal(x.transactions[0].id, 'one');
  j.replay(x, true);
  assert.equal(x.transactions.length, 0);
  assert.equal(x.audit.length, 3);
});
test('Una nueva operación invalida rehacer', () => {
  let x = sample(),
    j = new Journal(x);
  x.transactions[0].amount = 5;
  j.capture(x);
  j.replay(x, false);
  x.transactions[0].amount = 8;
  j.capture(x);
  assert.equal(j.replay(x, true), false);
  assert.equal(x.transactions[0].amount, 8);
});
test('Límites de historial y registro', () => {
  let x = sample(),
    j = new Journal(x);
  for (let i = 1; i <= 280; i++) {
    x.transactions[0].amount = i;
    j.capture(x);
  }
  assert.equal(j.past.length, 50);
  assert.equal(x.audit.length, 250);
});
test('Guardar y reabrir el registro cifrado', async () => {
  let x = sample(),
    j = new Journal(x);
  x.transactions[0].amount = 8;
  j.capture(x);
  const key = 'frase ficticia de pruebas',
    data = await C.encrypt(x, key);
  assert(!data.includes('Pan'));
  const db = new VaultReader(new FinanceCore()).normalizeVaultData(await C.decrypt(data, key));
  assert.equal(db.audit[0].details[0].before, 340);
  assert.equal(db.audit[0].details[0].after, 800);
});
