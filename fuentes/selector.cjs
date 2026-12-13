const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const engine = process.env.WEBKIT ? webkit : chromium;
  const b = await engine.launch(
    engine === chromium && process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  );
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    delete window.showOpenFilePicker;
    delete window.showSaveFilePicker;
  });
  await p.route('https://localhost/**', (r) =>
    r.fulfill({
      path: path.resolve(__dirname, 'Gestor_Financiero_2.11.1.html'),
      contentType: 'text/html',
    }),
  );
  await p.goto('https://localhost/');
  const pw = 'Ensayo de selector móvil';
  const raw = await p.evaluate(
    (password) => CryptoVaultEngine.encrypt(app.getEmptyDefaultDB(), password),
    pw,
  );
  async function choose(name, data) {
    const event = p.waitForEvent('filechooser');
    await p.getByText('Abrir archivo .vault', { exact: true }).click();
    const f = await event;
    assert.equal(await f.element().evaluate((el) => el.hasAttribute('accept')), false);
    await f.setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) });
  }
  await choose('incorrecto.vault', '{"data":[]}');
  await p.waitForSelector('#entry-error:not(:empty)');
  assert.equal(await p.locator('#vault-password-input').count(), 0);
  await choose('Finanzas.vault', raw);
  await p.fill('#vault-password-input', pw);
  await p.click('#submit-entry');
  await p.waitForSelector('#app-container');
  await p.evaluate(() => app.switchTab('copies'));
  await p.getByText('Verificar archivo .vault', { exact: true }).click();
  assert.equal(await p.locator('#file210').getAttribute('accept'), null);
  await p.setInputFiles('#file210', {
    name: 'Finanzas.vault',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(raw),
  });
  await p.fill('#pw210', pw);
  await p.click('#check210 button');
  await p.waitForSelector('#restore210');
  assert.deepEqual(errors, []);
  console.log('OK selector móvil, rechazo, apertura y recuperación', engine.name());
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
