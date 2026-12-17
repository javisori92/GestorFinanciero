const test = require('node:test');
const assert = require('node:assert/strict');
const { FinanceCore, Insights } = require('./nucleo.cjs');
function fixture() {
  const c = new FinanceCore();
  c.localDateInputValue = () => '2026-03-15';
  c.plan = () => ({ a: [], cash: 0, closing: 0 });
  function add(date, amount, extra = {}) {
    c.ledgerEngine.clear();
    const t = { date, amount, concept: 'Café', category: 'cat_ocio', id: crypto.randomUUID(),
      type: 'expense', recurrence: 'none', ...extra };
    c.db.transactions.push(t);
    return t;
  }
  const analyze = (month = '2026-03') => Insights.analyze(c, month);
  return { c, add, analyze };
}
test('Compara días equivalentes, con cambio de año y un mes atípico', () => {
  const { add, analyze } = fixture();
  for (const k of ['2025-12','2026-01','2026-02']) {
    add(k + '-15', k === '2026-01' ? 1000 : 100);
    add(k + '-16', 600);
  }
  add('2026-03-15', 129.99);
  assert.equal(analyze().rises.length, 0);
  add('2026-03-15', 0.01);
  assert.equal(analyze().rises[0].typical, 10000);
  assert.equal(analyze().rises[0].delta, 3000);
});
test('Exige los dos umbrales, tres referencias y respeta exclusiones', () => {
  const { c, add, analyze } = fixture();
  for (const k of ['2025-12','2026-01','2026-02']) add(k+'-02', 20);
  add('2026-03-01',39.99);
  assert.equal(analyze().rises.length,0);
  add('2026-03-01',0.01);
  assert.equal(analyze().rises.length,1);
  c.p.review['2026-01']='skip';
  assert.equal(analyze().rises.length,0);
  c.p.review['2026-03']='skip';
  assert.equal(analyze().excluded,true);
});
test('Excluye préstamos, recurrentes, suscripciones, pendientes y futuros', () => {
  const { c, add, analyze } = fixture();
  for (const k of ['2025-12','2026-01','2026-02']) add(k+'-01',10);
  add('2026-03-02',90,{loanId:'loan',installment:1});
  add('2026-03-02',90,{recurrence:'monthly'});
  c.p.subCharges218[add('2026-03-03',90).id]='service';
  c.p.pending[add('2026-03-04',90).id]=true;
  add('2026-03-18',90);
  assert.equal(analyze().rises.length,0);
});
test('Simulación por concepto y categoría, sin alterar los datos', () => {
  const { c, add, analyze } = fixture();
  for (const k of ['2025-12','2026-01','2026-02']) {
    add(k+'-01',2.30);
    add(k+'-20',2.31,{concept:' CAFE '});
    add(k+'-20',100,{category:'cat_extra'});
  }
  const before = JSON.stringify(c.db);
  const a = analyze();
  assert.equal(a.options.length,1);
  assert.equal(a.options[0].typical,231);
  assert.equal(a.options[0].count,6);
  assert.equal(JSON.stringify(c.db),before);
});
test('El análisis histórico no usa meses posteriores', () => {
  const { add, analyze } = fixture();
  for (const k of ['2025-11','2025-12','2026-01']) add(k+'-20',50);
  add('2026-02-28',80);
  add('2026-03-02',900);
  const a = analyze('2026-02');
  assert.equal(a.rises[0].delta,3000);
  assert.equal(a.risk,null);
});
test('Detecta déficit temporal aunque el cierre sea positivo y agrupa por día', () => {
  const a = [
    {date:'2026-03-18',type:'income',amount:150},
    {date:'2026-03-14',type:'expense',amount:120},
    {date:'2026-03-15',type:'income',amount:5},
  ];
  const plan = {a, cash:10000,closing:13000};
  const r = Insights.liquidity(plan,'2026-03-15');
  assert.deepEqual(r.first,{date:'2026-03-15',balance:-1500});
  assert.equal(r.steps.length,2);
  assert.equal(r.closing,13000);
  assert.deepEqual(Insights.liquidity({...plan,a:[...a].reverse()},'2026-03-15'),r);
});
