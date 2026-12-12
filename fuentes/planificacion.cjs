const test = require('node:test'),
  a = require('node:assert/strict'),
  { Planning: P } = require('./nucleo.cjs');
const plan = {
  id: 'p',
  name: 'Viaje',
  start: '2024-01-31',
  end: '2024-03-30',
  period: 'month',
  roll: true,
  value: 10000,
  category: 'cat',
  tag: 'viaje',
};
const charge = (date, amount, id = 't') => ({ date, amount, id, type: 'expense', category: 'cat' });
function fixture(day, entries) {
  return { ledgerEngine: { index: () => ({ day, entries }) }, p: { tags: { t: 'Casa, Viaje' } } };
}
test('Anclaje de fin de mes y trimestre', () => {
  a.equal(P.move(plan.start, 1), '2024-02-29');
  a.equal(P.move(plan.start, 2), '2024-03-31');
  a.equal(P.index(plan.start, '2024-04-29', 'quarter'), 0);
  a.equal(P.index(plan.start, '2024-04-30', 'quarter'), 1);
  a.equal(P.move('2024-02-29', 12), '2025-02-28');
});
test('Acumulación, etiquetas, categoría y céntimos', () => {
  const c = fixture('2024-03-01', [
    charge('2024-02-28', 80.01),
    charge('2024-02-29', 10),
    charge('2024-03-01', 23, 'other'),
    { ...charge('2024-03-01', 100), category: 'otro' },
  ]);
  const b = P.budget(c, plan);
  a.deepEqual(
    [b.start, b.end, b.carry, b.left, b.spent, b.elapsed, b.days, b.fast],
    ['2024-02-29', '2024-03-30', 1999, 10999, 1000, 2, 31, true],
  );
  a.equal(P.budget(c, { ...plan, roll: false }).left, 9000);
});
test('Semanas sin arrastrar deuda y proyectos cerrados', () => {
  const c = fixture('2024-04-01', [charge('2024-03-26', 1000), charge('2024-03-31', 20)]);
  const b = P.budget(c, { ...plan, period: 'week' });
  a.equal(b.carry, 0);
  a.equal(b.left, 8000);
  const p = P.budget(c, { ...plan, period: 'project' });
  a.equal(p.daily, null);
  a.equal(p.spent, 100000);
});
test('Precio, renovación y equivalencia anual', () => {
  const s = { period: 'monthly', start: '2024-01-31', value: 900, previous: 0 };
  const b = P.subscription(s, '2024-02-29', [charge('2024-01-31', 9), charge('2024-02-29', 10.01)]);
  a.deepEqual([b.diff, b.next, b.annual], [101, '2024-03-31', 12012]);
  a.equal(P.subscription(s, '2024-02-29').days, 0);
  a.equal(P.subscription({ ...s, period: 'annual' }, '2024-02-29').annual, 900);
});
test('Se rechazan periodos, fechas e importes incorrectos', () => {
  a.ok(P.check(plan, true));
  for (const v of [{ period: 'other' }, { value: -1 }, { start: '2024-02-31' }, { end: '2023-12-31' }])
    a.ok(!P.check({ ...plan, ...v }, true));
});
