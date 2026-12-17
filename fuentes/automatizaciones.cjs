const test = require('node:test');
const assert = require('node:assert/strict');
const { Automation, FinanceCore, VaultReader, CryptoVaultEngine } = require('./nucleo.cjs');
function fixture() {
  const c = new FinanceCore();
  const [a,b] = c.db.categories.filter(cat => cat.type === 'expense');
  const rule = {target:b.id,text:'Café central',mode:'starts',account:'main',min:100,max:500,paused:false};
  c.p.rules.classic = a.id + '\ncafé';
  c.p.rules.newRule = 'v222:' + JSON.stringify(rule);
  const t = {concept:' CAFÉ   central norte',amount:3,type:'expense',date:'2025-01-03',
    id:'test',category:a.id,recurrence:'none',notes:''};
  return {c,a,b,rule,t};
}
test('Reglas antiguas, prioridad, cuenta, importe inclusivo y tipo', () => {
  const {c,a,b,t} = fixture();
  const rules = Automation.compile(c);
  const match = (amount, account='main') => Automation.match(rules,{...t,amount},account)?.target;
  assert.equal(match(1),b.id);
  assert.equal(match(5),b.id);
  assert.equal(match(0.99),a.id);
  assert.equal(match(5.01),a.id);
  assert.equal(match(4,'other'),a.id);
  assert.equal(Automation.match(rules,{...t,type:'income'},'main'),undefined);
});
test('Coincidencia exacta, reglas pausadas, inactivas o inválidas', () => {
  const {c,b,t,rule} = fixture();
  const match = () => Automation.match(Automation.compile(c),t,'main');
  delete c.p.rules.classic;
  rule.mode='exact';
  c.p.rules.newRule='v222:'+JSON.stringify(rule);
  assert.equal(match(),undefined);
  t.concept='café central';
  assert.equal(match().target,b.id);
  c.p.rules.newRule='v222:'+JSON.stringify({...rule,paused:true});
  assert.equal(match(),undefined);
  c.p.rules.newRule='v222:'+JSON.stringify(rule);
  b.off215=true;
  c.p.rules.corrupt='v222:{';
  assert.equal(match(),undefined);
});
test('Vista previa sin mutaciones ni cambios a operaciones protegidas', () => {
  const {c,t} = fixture();
  c.db.transactions.push(t,{...t,id:'checked'},{...t,id:'sub'},{...t,id:'fixed',recurrence:'monthly'});
  c.p.checked.checked=true;
  c.p.subCharges218.sub='mark';
  const before=JSON.stringify(c.db);
  assert.deepEqual(Automation.changes(c).map(r=>r.id),['test']);
  assert.equal(JSON.stringify(c.db),before);
});
test('Series, fin de mes, bisiestos y duplicados por cuenta y fecha', () => {
  const {c,a,t}=fixture();
  const input={start:'2096-01-31',concept:'Café central norte',account:'main',target:a.id,
    amount:300,frequency:'month',count:3};
  c.db.transactions.push({...t,concept:input.concept,date:'2096-02-29'});
  const dates = x => Automation.schedule(c,{...input,...x});
  assert.deepEqual(dates({}).map(r=>r.date),['2096-01-31','2096-02-29','2096-03-31']);
  assert.deepEqual(dates({}).map(r=>r.duplicate),[false,true,false]);
  assert.equal(dates({frequency:'year',start:'2096-02-29'})[1].date,'2097-02-28');
  assert.equal(dates({frequency:'week'})[1].date,'2096-02-07');
  assert.throws(()=>dates({count:37}));
  assert.throws(()=>dates({amount:0}));
  assert.throws(()=>dates({start:'2020-01-01'}));
});
test('Ambos formatos de reglas sobreviven al cifrado y la reapertura',async()=>{
  const {c}=fixture();
  const raw=await CryptoVaultEngine.encrypt(c.db,'boveda de prueba 222');
  const db=new VaultReader(c).normalizeVaultData(await CryptoVaultEngine.decrypt(raw,'boveda de prueba 222'));
  assert.deepEqual(db.plus.rules,c.p.rules);
});
