const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, process.env.HTML || 'Gestor_Financiero_2.11.1.html')).href;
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
  const cdp = await context.newCDPSession(a);
  for (const n of process.env.N ? [Number(process.env.N)] : [10000, 50000, 100000]) {
    await a.evaluate(() => Versions.run('readwrite', (s) => s.clear()));
    await a.evaluate(async (n) => {
      const dates = Array.from({ length: 60 }, (_, i) => shift(month(), -1 - i) + '-05');
      app.db.transactions = Array.from({ length: n }, (_, i) => ({
        id: 'm' + i,
        date: dates[Math.floor(i / 10) % 60],
        type: i % 10 === 0 ? 'income' : 'expense',
        amount: i % 10 === 0 ? 100 : 10,
        concept: 'Operación ' + i,
        category: i % 10 === 0 ? 'cat_salario' : 'cat_ocio',
        recurrence: 'none',
        notes: '',
      }));
      app.beginJournal();
      if (!(await app.saveData())) throw Error('Preparación');
    }, n);
    for (let trial = 1; trial <= Number(process.env.TRIALS || 3); trial++) {
      await a.evaluate(() => Versions.run('readwrite', (s) => s.clear()));
      await cdp.send('HeapProfiler.collectGarbage');
      let peak = 0,
        reading = true;
      const sample = (async () => {
        while (reading) {
          const heap = await cdp.send('Runtime.getHeapUsage');
          peak = Math.max(peak, heap.usedSize + (heap.backingStorageSize || 0));
          await new Promise((ok) => setTimeout(ok, 35));
        }
      })();
      const r = await a.evaluate(
        async ({ trial, password }) => {
          const t = app.db.transactions[1];
          t.amount = 10 + trial;
          const start = performance.now();
          if (!(await app.saveData())) throw Error('Guardado');
          const save = Math.round(performance.now() - start);
          const raw = await Sync.read();
          const next = performance.now();
          const { db } = await Recovery.inspect(raw, password);
          if (
            db.transactions.length !== app.db.transactions.length ||
            db.transactions[1].amount !== t.amount
          )
            throw Error('Importes');
          const verify = Math.round(performance.now() - next);
          const key = (await Versions.list()).at(-1).key;
          const record = await Versions.run('readonly', (s) => s.get(key));
          const bytes = record.bytes
            ? record.bytes.byteLength + record.prefix.length + 2
            : record.data.length;
          return { save, verify, bytes };
        },
        { trial, password },
      );
      reading = false;
      await sample;
      console.log(JSON.stringify({ n, trial, ...r, peakMB: Math.round(peak / 1e6) }));
    }
  }
  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
