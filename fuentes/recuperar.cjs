const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.23.html')).href;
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
  const raw = await a.evaluate(() => Sync.read());
  const key = await a.evaluate(async () => {
    const id = await app.archive(await Sync.read());
    app.db.transactions.push({
      id: 'extra',
      amount: 3,
      date: today(),
      concept: 'Ejemplo',
      type: 'expense',
      recurrence: 'none',
      category: app.db.categories.find((c) => c.type === 'expense').id,
      notes: '',
    });
    app.commit();
    await app.saveQueue;
    app.switchTab('copies');
    return id;
  });
  const actual = await a.evaluate(() => Sync.read());
  assert.notEqual(raw, actual);
  const check = async (pw) => {
    await a.fill('#pw210', pw);
    await a.click('#check210 button');
  };
  await a.locator('#archives button').first().click();
  await check('otra');
  await a.waitForFunction(() => $('status210').textContent.includes('incorrecta'));
  await check(password);
  await a.waitForSelector('#restore210');
  assert.match(await a.innerText('#preview210'), /coincide con la huella/);
  const verified = a.waitForEvent('download');
  await a.click('#saveVerified223');
  const copy = await verified;
  assert.equal(require('node:fs').readFileSync(await copy.path(), 'utf8'),raw);
  await a.click('#cancel210');
  assert.equal(await a.evaluate(() => Sync.read()), actual);
  await a.evaluate((k) => app.recovery.open(k), key);
  await check(password);
  await a.waitForSelector('#restore210');
  await a.evaluate(() => {
    app.sync.conflict = 'otra sesión';
  });
  await a.click('#restore210');
  await a.waitForFunction(() => $('status210').textContent.includes('cambiado'));
  assert.equal(await a.evaluate(() => Sync.read()), actual);
  await a.evaluate(() => {
    app.sync.conflict = '';
  });
  await a.click('#cancel210');
  await a.getByText('Verificar archivo .vault', { exact: true }).click();
  await a.setInputFiles('#file210', {
    name: 'vieja.vault',
    mimeType: 'application/json',
    buffer: Buffer.from(raw),
  });
  await check(password);
  await a.waitForSelector('#restore210');
  assert.match(await a.innerText('#preview210'), /desaparecerían\s+1/);
  await a.click('#restore210');
  await a.waitForSelector('#vault-password-input');
  assert.equal(await a.evaluate(() => Sync.read()), raw);
  assert(
    await a.evaluate(
      async (s) => (await Versions.get((await Versions.list()).at(-1).key)).data === s,
      actual,
    ),
  );
  await a.fill('#vault-password-input', password);
  await a.click('#submit-entry');
  await a.waitForSelector('#nav-home');
  assert.equal(await a.evaluate(() => app.db.transactions.length), 0);
  await a.evaluate(() => app.closeVault());
  await a.getByText('Recuperar copia', { exact: true }).click();
  await a.locator('.recent-line button').first().click();
  await check(password);
  await a.waitForSelector('#restore210');
  await a.click('#cancel210');
  assert.equal(await a.evaluate(() => Sync.read()), raw);
  // Vista previa en la pantalla de acceso. Simula el paso del tiempo sin esperas reales.
  const preview = async () => {
    await a.evaluate((k) => app.recovery.open(k), key);
    await check(password);
    await a.waitForSelector('#restore210');
  };
  for (const minutes of [5, 10]) {
    await a.evaluate((m) => app.setAutoLockMinutes(m), minutes);
    await preview();
    await a.evaluate((m) => {
      app._lastActivity = Date.now() - m * 60000 - 1;
      window.dispatchEvent(new Event('focus'));
    }, minutes);
    assert.equal(await a.locator('#preview210').count(), 0);
    assert.equal(await a.evaluate(() => Sync.read()), raw);
  }
  await a.evaluate((k) => {
    app.recovery.open(k);
    const inspect = Recovery.inspect;
    Recovery.inspect = async (...args) => {
      const result = await inspect.apply(Recovery, args);
      app._lastActivity = Date.now() - 11 * 60000;
      Recovery.inspect = inspect;
      return result;
    };
  }, key);
  await check(password);
  await a.waitForSelector('#check210', { state: 'detached' });
  assert.equal(await a.locator('#restore210').count(), 0);
  await a.evaluate(() => app.access.local());
  await a.fill('#vault-password-input', password);
  await a.click('#submit-entry');
  await a.waitForSelector('#nav-home');
  await preview();
  await a.evaluate(() => {
    app._lastActivity = Date.now() - 11 * 60000;
    app.checkAutoLock();
  });
  await a.waitForFunction(() => app.access.source?.kind === 'resume');
  assert.equal(await a.locator('#preview210').count(), 0);
  assert.equal(await a.evaluate(() => Sync.read()), raw);
  console.log('OK caducidad con bóveda cerrada, abierta y verificación pendiente');
  assert.deepEqual(errors, []);
  console.log(
    'OK verificación, cancelación, conflicto, restauración local, archivo previo y acceso bloqueado',
  );
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
