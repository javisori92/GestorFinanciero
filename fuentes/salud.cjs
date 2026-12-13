const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.13.1.html')).href;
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
  await a.click('#nav-forecast');
  await a.click('[aria-label="24 meses"]');
  await a.getByText('Simular', { exact: true }).click();
  await a.fill('#form27 input[name=spread]', '22');
  await a.fill('#form27 input[name=shock]', '101.99');
  await a.click('#form27 .primary');
  await a.click('[data-case=low]');
  assert.deepEqual(
    await a.evaluate(() => [
      app.outlook.params.spread,
      app.outlook.data.rows.length,
      app.outlook.data.rows[0].low.unexpected,
    ]),
    [22, 24, 10199],
  );
  await a.click('.chart27 .expand');
  await a.keyboard.press('Escape');
  await a.evaluate(() => app.switchTab('health'));
  for (const v of ['runway', 'fixed', 'debt', 'wealth', 'saving'])
    await a.selectOption('#indicator27', v);
  await a.getByText('Mis objetivos', { exact: true }).click();
  await a.fill('#form27 input[name=saving]', '33');
  await a.click('#form27 .primary');
  const saving = () => a.evaluate(() => app.p.targets.saving);
  await a.evaluate(() => app.saveQueue);
  assert.equal(await saving(), 33);
  await a.click('#backEdit');
  assert.notEqual(await saving(), 33);
  await a.click('#nextEdit');
  await a.evaluate(() => app.saveQueue);
  assert.equal(await saving(), 33);
  await a.evaluate(() => app.closeVault());
  await open(a);
  await a.waitForFunction(() => !app.access.busy);
  assert.equal(await saving(), 33);
  assert.equal(await a.evaluate(() => app.outlook.params.shock), 0);
  assert.deepEqual(errors, []);
  console.log('OK escenarios, gráficos, objetivos, deshacer, rehacer y reapertura');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
