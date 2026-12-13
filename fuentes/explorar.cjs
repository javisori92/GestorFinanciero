const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1370, height: 910 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (req) => {
    if (req.url().startsWith('http')) errors.push(req.url());
  });
  p.setDefaultTimeout(4000);
  await p.goto(pathToFileURL(__dirname + '/Gestor_Financiero_2.13.1.html').href);
  await p.getByText('Explorar demo').click();
  const tab = (k) => p.evaluate((k) => app.switchTab(k), k);
  await p.locator('.gf-trend:visible').first().waitFor();
  await tab('buy');
  await p.click('#purchase button[type=button]');
  await p.waitForSelector('#compare29');
  assert.equal(await p.inputValue('[name=price0]'), '9500');
  await p.click('#compare29 button');
  assert.match(await p.innerText('#result29'), /Coste neto/);
  if (process.env.REVIEW29) await p.screenshot({ path: '/tmp/result29.png' });
  await p.fill('[name=down0]', '11000');
  await p.click('#compare29 button');
  assert.match(await p.innerText('#result29'), /Revisa/);
  await tab('explore');
  await p.selectOption('#metric29', 'net');
  for (const cls of ['bar29', 'day29', 'flow29']) {
    await p
      .locator('.' + cls)
      .last()
      .click();
    await p.waitForSelector('#editor[open]');
    await p.keyboard.press('Escape');
  }
  const download = p.waitForEvent('download');
  await p.getByText('Descargar PDF', { exact: true }).click();
  const file = await download;
  assert.match(file.suggestedFilename(), /Informe-.*pdf/);
  const fs = require('node:fs');
  assert.equal(
    fs
      .readFileSync(await file.path())
      .subarray(0, 5)
      .toString(),
    '%PDF-',
  );
  if (process.env.REVIEW29) {
    await file.saveAs('/tmp/informe29.pdf');
    await p.evaluate(() => (document.querySelector('#main-viewport').scrollTop = 0));
    await p.screenshot({ path: '/tmp/review29.png' });
  }
  await p.setViewportSize({ width: 375, height: 810 });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('OK compra, comparación, detalles, PDF local y móvil');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
