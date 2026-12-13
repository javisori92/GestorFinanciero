const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.13.2.html')).href;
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
  const result = await a.evaluate(async (password) => {
    const raw = await Sync.read();
    const key = await app.archive(raw);
    const record = await Versions.run('readonly', (s) => s.get(key));
    const same = (await Versions.get(key)).data === raw;
    const legacy = await Versions.run('readwrite', (s) => s.put({ key: key - 1, data: raw }));
    const legacyOK = (await Versions.get(legacy)).data === raw;
    record.bytes[0] ^= 1;
    await Versions.run('readwrite', (s) => s.put(record));
    let rejected = false;
    try {
      await Versions.get(key);
    } catch (e) {
      rejected = e.message.includes('huella');
    }
    const writes = [];
    const original = app.sync.write.bind(app.sync);
    let unblock, started;
    const gate = new Promise((r) => (unblock = r)),
      ready = new Promise((r) => (started = r));
    app.sync.write = async (...args) => {
      writes.push(args[0]);
      started();
      await gate;
      return original(...args);
    };
    const edit = (n) => {
      app.db.vaultName = 'Revisión ' + n;
      return app.saveData({ silent: true });
    };
    const first = edit(1);
    await ready;
    const rest = Array.from({ length: 10 }, (_, i) => edit(i + 2));
    const lock = app.closeVault();
    unblock();
    const saved = await Promise.all([first, ...rest]);
    await lock;
    const names = await Promise.all(
      writes.map(async (raw) => (await CryptoVaultEngine.decrypt(raw, password)).vaultName),
    );
    const last = (await CryptoVaultEngine.decrypt(await Sync.read(), password)).vaultName;
    return {
      same,
      legacyOK,
      rejected,
      smaller: record.bytes.byteLength < raw.length / 2,
      ok: saved.every(Boolean),
      names,
      last,
    };
  }, password);
  assert.deepEqual(result, {
    same: true,
    legacyOK: true,
    rejected: true,
    smaller: true,
    ok: true,
    names: ['Revisión 1', 'Revisión 11'],
    last: 'Revisión 11',
  });
  await open(a);
  assert.equal(await a.evaluate(() => app.db.vaultName), 'Revisión 11');
  assert.deepEqual(errors, []);
  console.log('OK archivo compacto, compatibilidad, integridad, cola y cierre');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
