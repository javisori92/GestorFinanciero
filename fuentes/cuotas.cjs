const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const engine = process.env.WEBKIT ? webkit : chromium;
  const b = await engine.launch(
    engine === chromium && process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  );
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on('dialog', (d) => d.accept());
    p.setDefaultTimeout(7500);
    await p.route('https://localhost/**', (r) =>
      r.fulfill({ path: __dirname + '/Gestor_Financiero_2.18.html', contentType: 'text/html' }),
    );
    await p.goto('https://localhost/');
    const day = await p.evaluate(async () => {
      const db = app.getEmptyDefaultDB();
      db.plus = Ledger.read();
      db.plus.auto = false;
      const start = today();
      db.loans = [
        {
          ...app.generateDemoDataset().loans[0],
          id: 'coche',
          startDate: start,
          firstPaymentDate: start,
          installments: 15,
          principal: 3000,
          totalAmount: 3675,
        },
      ];
      const pw = 'Prueba-cuotas-216';
      const ok = await app.unlockVaultWithFile(await CryptoVaultEngine.encrypt(db, pw), pw);
      if (!ok) throw Error('Apertura');
      app.switchTab('transactions');
      return start;
    });
    const view = async (i) => p.locator('#views216 button').nth(i).click();
    const count = () => p.evaluate(() => app.work.results.length);
    const wait = () => p.evaluate(() => app.saveQueue);
    assert.equal(await count(), 0);
    assert.equal(await p.locator('#tx-filter-period option[value^="month:"]').count(), 0);
    await view(1);
    assert.equal(await count(), 1);
    await view(2);
    assert.equal(await count(), 14);
    if (process.env.REVIEW) await p.screenshot({ path: '/tmp/v216.png' });
    await p.locator('.act216').first().click();
    await wait();
    assert.equal(await count(), 13);
    assert.equal(await p.evaluate(() => app.totalCash()), -24500);
    await view(0);
    assert.equal(await count(), 1);
    await p.reload();
    await p.click('#open-local-vault-btn');
    await p.fill('#vault-password-input', 'Prueba-cuotas-216');
    await p.click('#submit-entry');
    await p.waitForSelector('#app-container:not(.hidden)');
    await p.evaluate(() => app.switchTab('transactions'));
    assert.equal(await count(), 1);
    assert.equal(await p.evaluate(() => app.getLoanStats(app.db.loans[0]).paid.length), 1);
    await p.evaluate(() => app.mark('coche', 2));
    await wait();
    assert.equal(await count(), 0);
    await p.setViewportSize({ width: 1280, height: 840 });
    await p.click('#import26');
    await p.setInputFiles('#ibFile', {
      name: 'Banco.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'Fecha;Concepto;Importe\n' + day.split('-').reverse().join('/') + ';RECIBO FINANCIERA;-245,00\n',
      ),
    });
    await p.waitForSelector('#ibSource');
    await p.click('#ibNext');
    assert.equal(await p.isChecked('[data-index="0"]'), false);
    await p.selectOption('[data-link="0"]', 'loan_coche_1');
    await p.click('#ibNext');
    await wait();
    assert.deepEqual(
      await p.evaluate(() => [
        app.totalCash(),
        app.db.transactions.length,
        app.state(app.getLoanTransactions()[0]),
      ]),
      [-24500, 0, 'Conciliado'],
    );
    await p.click('#backEdit');
    await wait();
    assert.equal(await p.evaluate(() => app.totalCash()), 0);
    await p.evaluate(() => {
      app.p.auto = true;
      app.renderAll();
    });
    assert.equal(await count(), 1);
    await view(2);
    assert.equal(await count(), 14);
    await p.evaluate(() => {
      app.db.transactions.push({
        id: 'recurrente',
        date: today(),
        type: 'expense',
        amount: 20,
        category: 'cat_ocio',
        concept: 'Piscina',
        notes: '',
        recurrence: 'monthly',
      });
      app.p.services.push({
        id: 'tv',
        name: 'Televisión',
        active: true,
        start: Planning.offset(today(), 2),
        period: 'monthly',
        value: 900,
        previous: 0,
      });
      app.renderAll();
    });
    assert.ok(
      await p.evaluate(
        () =>
          app.work.results.some((t) => t.concept === 'Piscina' && t.estimate) &&
          app.work.results.some((t) => t.concept === 'Televisión' && t.preview216) &&
          app.work.manual.length === 0,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      'OK 14 cuotas futuras, confirmación manual y automática, anticipo, reapertura, conciliación y deshacer',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
