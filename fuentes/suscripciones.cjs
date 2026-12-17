const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 950 }, timezoneId: 'Europe/Madrid' });
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    const clock = (day) => p.clock.setFixedTime(new Date(day + 'T09:00:00Z'));
    const date = async (day) => {
      await clock(day);
      // El salto simula la consulta de otra fecha en una sesión activa.
      // seguridad.cjs verifica por separado el vencimiento sin actividad.
      await p.evaluate(() => {
        app.registerActivity();
        app.renderAll();
      });
    };
    const wait = () => p.evaluate(() => app.saveQueue);
    const go = (tab) => p.evaluate((t) => app.switchTab(t), tab);
    const tab = (name) => p.locator('#views216').getByRole('button', { name, exact: true }).click();
    const row = (n) => p.locator('#transactions-full-tbody tr').filter({ hasText: n });
    const pass = 'Pruebas de suscripciones, bóveda ficticia';
    await clock('2026-12-19');
    await p.addInitScript(() => {
      delete window.showSaveFilePicker;
      delete window.showOpenFilePicker;
    });
    await p.goto(pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.23.html')).href);
    await p.getByText('Crear nueva bóveda', { exact: true }).click();
    await p.fill('#new-name', 'Ejemplo de prueba');
    await p.fill('#vault-password-input', pass);
    await p.fill('#pass-repeat', pass);
    await p.click('#submit-entry');
    await p.waitForSelector('#nav-home');
    await wait();

    const manual = 'Suscripción ficticia';
    await go('services');
    await p.getByRole('button', { name: 'Añadir servicio', exact: true }).click();
    await p.fill('#form28 [name=name]', manual);
    await p.fill('#form28 [name=value]', '9.99');
    await p.fill('#form28 [name=start]', '2026-12-20');
    await p.click('#form28 .primary');
    await wait();
    await go('transactions');
    await tab('Realizados');
    assert.equal(await row(manual).count(), 0);
    await tab('Programados');
    assert.match(await row(manual).innerText(), /20\/12\/2026/);
    assert.deepEqual(
      await p.evaluate(() => [
        app.totalCash(),
        app.plan().closing,
        app.getMonthExpenseForecast('2026-12').fixedPending,
        new Outlook(app).project({ n: 3 }).rows[0].fixed,
      ]),
      [0, -999, 9.99, 999],
    );
    await go('calendar');
    assert.equal(
      await p
        .locator('#main-viewport')
        .getByText(manual, { exact: false })
        .filter({ visible: true })
        .count(),
      1,
    );
    await go('transactions');
    await date('2026-12-20');
    await tab('Pendientes');
    assert.match(await row(manual).innerText(), /Cuenta principal · Pendiente/);
    await date('2027-01-21');
    await tab('Pendientes');
    assert.equal(await row(manual).count(), 2);
    assert.ok((await row(manual).allTextContents()).every((t) => t.includes('Vencido')));
    await p.click('#options25');
    await p.selectOption('#state25', 'Vencido');
    assert.equal(await row(manual).count(), 2);
    assert.equal(await p.evaluate(() => app.db.transactions.length), 0);
    await p.click('#options25');
    const old = row(manual).filter({ hasText: '20/12/2026' });
    await old.getByRole('button', { name: 'Registrar', exact: true }).click();
    assert.equal(await p.inputValue('#tx-date'), '2026-12-20');
    await p.fill('#tx-date', '2026-12-21');
    await p.click('#tx-form button[type=submit]');
    await wait();
    await tab('Pendientes');
    assert.equal(await row(manual).count(), 1);
    assert.match(await row(manual).innerText(), /20\/01\/2027/);
    assert.deepEqual(await p.evaluate(() => [app.totalCash(), app.plan().closing]), [-999, -1998]);
    await p.evaluate(() => app.replay(false));
    await wait();
    assert.deepEqual(
      await p.evaluate(() => [
        Object.keys(app.p.subCharges218).length,
        app.totalCash(),
        app.plan().closing,
      ]),
      [0, 0, -1998],
    );
    await p.evaluate(() => app.replay(true));
    await wait();
    assert.deepEqual(
      await p.evaluate(() => [
        Object.keys(app.p.subCharges218).length,
        app.totalCash(),
        app.plan().closing,
      ]),
      [1, -999, -1998],
    );
    await go('services');
    const card = (n) => p.locator('.health27').filter({ hasText: n });
    const cancel = async (n, d) => {
      await card(n).getByRole('button', { name: 'Dar de baja', exact: true }).click();
      await p.fill('#cancel218 [name=date]', d);
      await p.getByRole('button', { name: 'Guardar baja', exact: true }).click();
      await wait();
    };
    await cancel(manual, '2027-02-20');
    assert.match(await card(manual).innerText(), /Baja programada/);
    await go('transactions');
    await tab('Programados');
    assert.equal(await row(manual).count(), 0);
    await tab('Pendientes');
    assert.equal(await row(manual).count(), 1);
    await tab('Realizados');
    await p.selectOption('#tx-filter-period', 'all');
    assert.match(await row(manual).innerText(), /21\/12\/2026/);

    const linked = 'Proveedor mensual de prueba';
    await p.evaluate(() => app.openTransactionModal());
    await p.fill('#tx-concept', linked);
    await p.fill('#tx-amount', '14.75');
    await p.selectOption('#tx-type', 'expense');
    await p.selectOption('#tx-category', 'cat_suscripciones');
    await p.fill('#tx-date', '2027-01-18');
    await p.selectOption('#tx-recurrence', 'monthly');
    await p.click('#tx-form button[type=submit]');
    await wait();
    await go('services');
    await p.getByRole('button', { name: 'Seguir', exact: true }).click();
    await p.click('#form28 .primary');
    await wait();
    await go('transactions');
    await tab('Programados');
    assert.equal(await row(linked).count(), 1);
    await go('services');
    assert.equal(await p.evaluate(() => new Outlook(app).project({ n: 3 }).rows[0].fixed), 1475);
    await cancel(linked, '2027-02-18');
    assert.equal(await p.evaluate(() => new Outlook(app).project({ n: 3 }).rows[0].fixed), 0);
    await go('transactions');
    await tab('Programados');
    assert.equal(await row(linked).count(), 0);
    assert.ok(
      await p.evaluate(
        (linked) => app.getRecurringDue(new Date(), 95).every((r) => r.tx.concept !== linked),
        linked,
      ),
    );
    assert.deepEqual(
      await p.evaluate(() => app.db.transactions.map((t) => [t.date, t.amount, t.recurrence])),
      [
        ['2026-12-21', 9.99, 'none'],
        ['2027-01-18', 14.75, 'monthly'],
      ],
    );

    await p.evaluate(() => app.closeVault());
    await p.click('#open-local-vault-btn');
    await p.fill('#vault-password-input', pass);
    await p.click('#submit-entry');
    await p.waitForSelector('#nav-home');
    await date('2027-03-22');
    await go('transactions');
    await tab('Pendientes');
    assert.match(await row(manual).innerText(), /20\/01\/2027/);
    assert.ok(
      await p.evaluate(
        () =>
          Object.keys(app.p.subCharges218).length === 1 &&
          app.p.services[0].cancelFrom === '2027-02-20' &&
          app.p.services[1].cancelFrom === '2027-02-18',
      ),
    );
    assert.equal(await row(linked).count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'OK renovación programada, vencimientos acumulados, fecha real de cobro, bajas inclusivas, historial y reapertura de la bóveda',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
