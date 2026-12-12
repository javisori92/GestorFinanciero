const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.10.2.html')).href;
  const p = await context.newPage();
  p.setDefaultTimeout(4500);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('https://localhost/**', (r) =>
    r.fulfill({ path: path.resolve(__dirname, 'Gestor_Financiero_2.10.2.html'), contentType: 'text/html' }),
  );
  await p.goto('https://localhost/');
  assert.equal(await p.locator('#vault-password-input').count(), 0);
  await p.evaluate(async () => {
    const h = await (
      await navigator.storage.getDirectory()
    ).getFileHandle('Ejemplo.vault', { create: true });
    window.showSaveFilePicker = async () => h;
    window.showOpenFilePicker = async () => [h];
    localStorage.setItem('gf.showRecent', '1');
  });
  const pw = 'Mi ejemplo para probar 123';
  const enter = async (v = pw) => {
    await p.fill('#vault-password-input', v);
    await p.keyboard.press('Enter');
  };
  const inside = async () => {
    await p.waitForSelector('#nav-home');
    await p.waitForFunction(() => !app.access.busy);
  };
  await p.getByText('Crear nueva bóveda').click();
  await p.fill('#new-name', 'Ejemplo');
  await p.fill('#pass-repeat', pw);
  await enter();
  await inside();
  assert.equal(await p.evaluate(() => app.fileHandle.name), 'Ejemplo.vault');
  await p.evaluate(() => app.closeVault());
  await p.getByText('Abrir archivo .vault').click();
  await p.waitForSelector('#link-vault');
  await enter('incorrecta');
  await p.waitForSelector('#entry-error:not(:empty)');
  await enter();
  await inside();
  console.log('OK archivo, contraseña incorrecta y reintento');
  for (const reason of ['manual', 'inactivity']) {
    await p.evaluate(async (reason) => {
      app.switchTab('transactions');
      await app.lockVault({ reason });
    }, reason);
    assert(await p.evaluate(() => !app.cryptoKey && app.access.source.kind === 'resume'));
    await enter();
    await inside();
    assert.equal(await p.evaluate(() => app.activeTab), 'transactions');
  }
  await p.evaluate(() => app.closeVault());
  assert.equal(await p.evaluate(async () => (await RecentVaults.list()).length), 1);
  await p.getByText('Explorar demo').click();
  await inside();
  await p.evaluate(() => app.closeVault());
  await p.click('#open-local-vault-btn');
  await enter();
  await inside();
  assert.equal(await p.evaluate(() => app.vaultName), 'Ejemplo.vault');
  const raw = await p.evaluate(() => Sync.read(Sync.token()));
  await p.goto(url);
  await p.evaluate(() => {
    delete window.showOpenFilePicker;
    delete window.showSaveFilePicker;
  });
  const chooser = p.waitForEvent('filechooser');
  await p.getByText('Abrir archivo .vault').click();
  await (
    await chooser
  ).setFiles({ name: 'Copia.vault', mimeType: 'application/json', buffer: Buffer.from(raw) });
  await p.waitForSelector('#vault-password-input');
  assert.equal(await p.locator('#link-vault').count(), 0);
  await enter();
  await inside();
  assert.equal(await p.evaluate(() => app.fileHandle), null);
  await p.evaluate(async () => {
    await app.access.select(new File([await Sync.read(Sync.token())], 'Otra.vault'), null, true);
  });
  await enter();
  await inside();
  assert.equal(await p.evaluate(() => app.vaultName), 'Otra.vault');
  console.log('OK apertura sin vincular y cambio de archivo');
  assert.deepEqual(errors, []);
  console.log('OK bloqueo manual y automático, recientes, demo y copia local');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
