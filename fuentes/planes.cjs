const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.22.html')).href;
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
  await a.click('#nav-categories');
  await a.getByText('Planes de gasto', { exact: true }).first().click();
  const click = (label) => a.getByText(label, { exact: true }).first().click();
  const fill = (k, v) => a.fill('#form28 [name=' + k + ']', v);
  const save = async () => {
    await a.click('#form28 .primary');
    await a.evaluate(() => app.saveQueue);
  };
  await click('Nuevo plan');
  await fill('name', 'Escapada');
  await fill('value', '100.53');
  await a.selectOption('#form28 [name=period]', 'project');
  await fill('end', '2099-12-31');
  await save();
  assert.equal(await a.evaluate(() => app.p.plans[0].value), 10053);
  await a.click('#nav-services');
  await click('Añadir servicio');
  await fill('name', 'Vídeo');
  await fill('value', '12.99');
  await save();
  await a.check('.save28');
  assert.match(await a.innerText('#savings28'), /155,88/);
  await a.click('.health27 .act');
  await fill('value', '15');
  await save();
  assert.match(await a.innerText('#tab-plus'), /Subida de 2,01/);
  await click('Dar de baja');
  await a.click('#cancel218 .primary');
  assert.ok(await a.evaluate(() => app.p.services[0].cancelFrom));
  await a.evaluate(() => app.saveQueue);
  await a.click('#backEdit');
  await a.evaluate(() => app.saveQueue);
  assert.equal(await a.evaluate(() => app.p.services[0].cancelFrom), undefined);
  await a.evaluate(() => app.closeVault());
  await open(a);
  assert.deepEqual(
    await a.evaluate(() => [app.p.plans[0].name, app.p.services[0].value, app.db.transactions.length]),
    ['Escapada', 1500, 0],
  );
  const demo = await b.newPage();
  demo.setDefaultTimeout(4000);
  demo.on('pageerror', (e) => errors.push(e.message));
  await demo.goto(url);
  await demo.getByText('Explorar demo').click();
  await demo.click('#nav-services');
  await demo.getByText('Seguir', { exact: true }).first().click();
  await demo.click('#form28 .primary');
  assert(await demo.evaluate(() => !!app.p.services[0].source));
  await demo.setViewportSize({ width: 375, height: 812 });
  assert(await demo.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('OK planes, servicios, cambios de precio, simulación, deshacer y reapertura');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
