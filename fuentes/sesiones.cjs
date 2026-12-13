const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.11.1.html')).href;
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
  const add = async (p, id) =>
    p.evaluate((id) => {
      app.db.transactions.push({
        id,
        amount: 10.01,
        category: 'cat_ocio',
        concept: 'Café',
        type: 'expense',
        date: today(),
        recurrence: 'none',
        notes: '',
      });
      return app.commit();
    }, id);
  assert.equal(await add(a, 'a'), true);
  await a.click('#backEdit');
  await a.evaluate(() => app.saveQueue);
  assert.equal(await a.evaluate(() => app.totalCash()), 0);
  await a.click('#nextEdit');
  await a.evaluate(() => app.saveQueue);
  assert.equal(await a.evaluate(() => app.totalCash()), -1001);
  await a.evaluate(() => {
    app.deleteTransaction('a');
    return app.saveQueue;
  });
  assert.equal(await a.evaluate(() => app.p.trash.length), 1);
  await a.keyboard.press('Control+z');
  await a.evaluate(() => app.saveQueue);
  assert.deepEqual(
    await a.evaluate(() => [app.p.trash.length, app.db.transactions.length, app.db.audit.length]),
    [0, 1, 5],
  );
  await a.evaluate(() => app.switchTab('history'));
  await a.waitForSelector('.record');
  console.log('OK: edición, papelera, deshacer, rehacer y registro');
  const c = await session();
  await open(c);
  assert.equal(await c.evaluate(() => app.db.audit.length), 5);
  assert(await add(a, 'b'));
  assert.equal(await add(c, 'c'), false);
  assert(await c.evaluate(() => !!app.sync.conflict));
  await c.evaluate(() => app.switchTab('history'));
  assert((await c.innerText('#tab-plus')).includes('Guardado en pausa'));
  const d = await session();
  await open(d);
  assert.deepEqual(await d.evaluate(() => app.db.transactions.map((t) => t.id)), ['a', 'b']);
  console.log('OK: conflicto entre dos pestañas sin sobrescribir');
  const scenario = await d.evaluate(async () => {
    let text = 'inicio',
      writes = 0;
    const handle = {
      getFile: async () => new File([text], 'prueba.vault'),
      createWritable: async () => {
        let buffer = '';
        return {
          write: async (data) => (buffer = data),
          close: async () => {
            text = buffer;
            writes++;
          },
          abort: async () => {},
        };
      },
    };
    app.fileHandle = handle;
    app.sync.file = await Sync.fileHash(handle);
    await app.saveData();
    const first = writes;
    text = 'edición externa';
    const ok = await app.saveData();
    return [first, writes, ok, text, !!app.sync.conflict];
  });
  assert.deepEqual(scenario, [1, 1, false, 'edición externa', true]);
  console.log('OK: archivo simulado modificado externamente');
  const e = await session();
  await open(e);
  const large = await e.evaluate(async () => {
    app.db.transactions.push(
      ...Array.from({ length: 12000 }, (_, i) => ({
        id: 'm' + i,
        date: today(),
        amount: 1,
        type: 'expense',
        concept: 'Prueba ' + i,
        notes: '',
        category: 'cat_ocio',
        recurrence: 'none',
      })),
    );
    app.beginJournal();
    return [await app.commit(), Sync.token().startsWith('idb:')];
  });
  assert.deepEqual(large, [true, true]);
  const f = await session();
  await open(f);
  assert.equal(await f.evaluate(() => app.db.transactions.length), 12002);
  console.log('OK: recuperar 12.002 movimientos en IndexedDB');
  assert.deepEqual(errors, []);
  await b.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
