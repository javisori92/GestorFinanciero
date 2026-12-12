const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.10.1.html')).href;
  async function session() {
    let p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    p.setDefaultTimeout(5000);
    await p.addInitScript(() => {
      delete window.showSaveFilePicker;
      delete window.showOpenFilePicker;
    });
    await p.goto(url);
    return p;
  }
  let a = await session();
  const password = 'Prueba aislada con dos sesiones';
  const open = async (p) => {
    await p.click('#open-local-vault-btn');
    await p.fill('#vault-password-input', password);
    await p.click('#submit-entry');
    await p.waitForSelector('#nav-home');
  };
  await a.getByText('Crear nueva bóveda').click();
  await a.fill('#new-name', 'Ejemplo');
  await a.fill('#vault-password-input', password);
  await a.fill('#pass-repeat', password);
  await a.click('#submit-entry');
  await a.waitForSelector('#nav-home');
  await a.evaluate(() => app.saveQueue);
  await a.evaluate(() => app.switchTab('transactions'));
  const wait = () => a.evaluate(() => app.saveQueue);
  const check = (fn) => a.evaluate(fn).then((x) => assert(x));
  await a.click('#options25');
  await a.click('#rules25');
  await a.fill('#pattern25', 'Comida');
  const cat = await a.evaluate(() => app.db.categories.filter((c) => c.type === 'expense').at(-1).id);
  await a.selectOption('#target25', cat);
  await a.click('#newRule25');
  await a.keyboard.press('Escape');
  await a.click('#options25');
  await a.evaluate(() => app.openTransactionModal());
  await a.fill('#tx-concept', 'Prueba comida');
  assert.equal(await a.inputValue('#tx-category'), cat);
  await a.fill('#tx-amount', '10.01');
  await a.fill('#labels25', 'Casa');
  await a.check('#reconcile25');
  await a.click('#tx-form button[type=submit]');
  await wait();
  await check(
    () => app.db.transactions.length === 1 && app.state(app.db.transactions[0]) === 'Conciliado',
  );
  const menu = () => a.locator('#transactions-full-tbody [aria-label^="Opciones"]').first().click();
  await menu();
  await a.click('#file25');
  await a.setInputFiles('#upload25', {
    name: 'test.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  await a.click('#attach25');
  await a.waitForSelector('#editor', { state: 'hidden' });
  await wait();
  await menu();
  await a.click('#divide25');
  await a.fill('#share25', '3.46');
  await a.click('#do25');
  await wait();
  await check(
    () =>
      app.db.transactions.length === 2 &&
      app.totalCash() === -1001 &&
      app.db.transactions[1].amount === 6.55,
  );
  await a.click('#backEdit');
  await wait();
  await check(() => app.db.transactions.length === 1 && app.totalCash() === -1001);
  await a.click('#nextEdit');
  await wait();
  await a.check('#page25');
  await a.click('#batch25');
  await a.fill('#append25', 'Vacaciones');
  await a.click('#commit25');
  await wait();
  await check(() => app.db.transactions.every((t) => app.p.tags[t.id].includes('Vacaciones')));
  await a.check('#page25');
  await a.click('#del25');
  await wait();
  await check(() => app.totalCash() === 0 && app.p.trash.length === 2);
  await a.click('#backEdit');
  await wait();
  await check(() => app.totalCash() === -1001);
  await menu();
  await a.click('#copy25');
  await a.click('#tx-form button[type=submit]');
  await wait();
  await a.click('#options25');
  await a.check('#dupe25');
  await check(() => app.work.results.length === 2);
  await a.fill('#low25', '15');
  await check(() => app.work.results.length === 0);
  await a.click('#clear25');
  await check(() => app.work.results.length === 3);
  await a.keyboard.press('Control+k');
  await a.fill('#query25', 'Vacaciones');
  assert.equal(await a.locator('#matches25 button').count(), 3);
  await a.keyboard.press('Escape');
  await a.evaluate(() => app.switchTab('settings'));
  await a.selectOption('#start25', 'transactions');
  await a.selectOption('#primary25', 'balance');
  await a.click('#arrange25');
  await a.locator('#blocks25 input').first().uncheck();
  await a.click('#apply25');
  assert(!(await a.isVisible('#tab-plus .hero')));
  await check(() => app.charts.mainbalance.data.datasets[0].label === 'Balance');
  await a.click('#hide25');
  assert(!(await a.isVisible('#main-viewport')));
  await a.click('#hide25');
  await a.evaluate(() => app.closeVault());
  await open(a);
  await a.waitForFunction(() => app.activeTab === 'transactions');
  await check(
    () =>
      Object.keys(app.p.receipts).length === 1 &&
      app.db.transactions.length === 3 &&
      app.db.transactions.filter((t) => app.state(t) === 'Conciliado').length === 2,
  );
  assert.deepEqual(errors, []);
  console.log(
    'OK edición, conciliación, adjunto, división, deshacer, lotes, duplicados, búsqueda, privacidad, personalización y reapertura',
  );
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
