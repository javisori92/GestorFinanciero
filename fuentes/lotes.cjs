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
    await p.waitForSelector('#app-container');
  };
  await a.getByText('Crear nueva bóveda').click();
  await a.fill('#new-name', 'Ejemplo');
  await a.fill('#vault-password-input', password);
  await a.fill('#pass-repeat', password);
  await a.click('#submit-entry');
  await a.waitForSelector('#app-container');
  await a.evaluate(() => app.saveQueue);
  await a.evaluate(() => app.switchTab('transactions'));
  const wait = () => a.evaluate(() => app.saveQueue);
  a.setDefaultTimeout(45000);
  await a.click('#import26');
  await a.setInputFiles('#ibFile', {
    name: 'lote.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Fecha;Concepto;Importe\n' +
        Array.from({ length: 10000 }, (_, i) => '01/01/2026;Compra ' + i + ';-1,01').join('\n'),
    ),
  });
  await a.click('#ibNext');
  assert.equal(await a.innerText('#ibNext'), 'Importar 10000');
  await a.click('#ibNext');
  await wait();
  assert.deepEqual(await a.evaluate(() => [app.totalCash(), app.db.transactions.length, app.dirty]), [
    -1010000,
    10000,
    false,
  ]);
  await a.click('#backEdit');
  await wait();
  assert.deepEqual(await a.evaluate(() => [app.totalCash(), app.db.transactions.length]), [0, 0]);
  assert.deepEqual(errors, []);
  console.log('OK lote de 10.000');
  await b.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
