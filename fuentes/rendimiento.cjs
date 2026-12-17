const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    page = await b.newPage();
  const session = await page.context().newCDPSession(page);
  console.log('Chromium', b.version());
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.goto(
    pathToFileURL(path.resolve(__dirname, process.env.HTML || 'Gestor_Financiero_2.23.html')).href,
  );
  await page.evaluate(() => app.loadDemoData());
  for (const n of [10000, 50000, 100000]) {
    const result = await page.evaluate(async (n) => {
      const t0 = () => performance.now();
      const db = app.getEmptyDefaultDB();
      const dates = Array.from({ length: 60 }, (_, i) => shift(month(), -1 - i) + '-05');
      db.transactions = Array.from({ length: n }, (_, i) => ({
        id: 'm' + i,
        date: dates[Math.floor(i / 10) % 60],
        type: i % 10 === 0 ? 'income' : 'expense',
        amount: i % 10 === 0 ? 100 : 10,
        concept: 'Operación ' + i,
        category: i % 10 === 0 ? 'cat_salario' : 'cat_ocio',
        recurrence: 'none',
        notes: '',
      }));
      app.db = db;
      app.beginJournal();
      const times = {};
      function timed(k, fn) {
        let a = [];
        for (let i = 0; i < 3; i++) {
          let start = t0();
          fn();
          a.push(t0() - start);
        }
        times[k] = +a.sort((a, b) => a - b)[1].toFixed(2);
      }
      timed('index', () => {
        app.ledgerEngine.clear();
        app.totalCash();
      });
      timed('reports', () => {
        for (const r of [6, 12, 0]) PeriodReport.summarize(app.months(r, false));
      });
      timed('validation', () => Integrity.check(db));
      timed('home', () => {
        app.switchTab('home');
        void document.body.offsetHeight;
      });
      app.selectedMonth = dates[0].slice(0, 7);
      timed('calendar', () => {
        app.switchTab('calendar');
        void document.body.offsetHeight;
      });
      $('tx-filter-period').value = 'all';
      timed('list', () => {
        app.switchTab('transactions');
        void document.body.offsetHeight;
      });
      timed('search', () => {
        $('tx-search-input').value = 'operación 15';
        app.renderTransactionsTable();
      });
      $('tx-search-input').value = '';
      app.renderTransactionsTable();
      const rows = $('transactions-full-tbody').children.length;
      const start = t0();
      const raw = await CryptoVaultEngine.encrypt(db, null, { key: app.cryptoKey, salt: app.vaultSalt });
      const encrypt = Math.round(t0() - start),
        mb = +(raw.length / 1e6).toFixed(2);
      return { n, ...times, encrypt, mb, rows, balance: app.totalCash() };
    }, n);
    await session.send('HeapProfiler.collectGarbage');
    result.heapMB = +((await session.send('Runtime.getHeapUsage')).usedSize / 1e6).toFixed(1);
    console.log(JSON.stringify(result));
    assert.equal(result.rows, 100);
    assert.equal(result.balance, n * 100);
  }
  await b.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
