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
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    p.setDefaultTimeout(7500);
    await p.route('https://localhost/**', (r) =>
      r.fulfill({ path: __dirname + '/Gestor_Financiero_2.18.html', contentType: 'text/html' }),
    );
    await p.goto('https://localhost/');
    // Una bóveda sin la marca de creación conserva su catálogo y presupuesto personalizados.
    assert.ok(
      await p.evaluate(async () => {
        const db = app.generateDemoDataset();
        db.plus = Ledger.read();
        db.categories[1].name = 'Mi alquiler';
        db.categories[1].budget = 733.25;
        const pw = 'Bóveda de prueba 215';
        const original = await CryptoVaultEngine.encrypt(db, pw);
        if (!(await app.unlockVaultWithFile(original, pw))) return false;
        await app.saveQueue;
        const saved = await CryptoVaultEngine.decrypt(await Sync.read(), pw);
        return (
          !saved.plus.catalog215 &&
          saved.plus.accounts.length === 1 &&
          JSON.stringify(saved.categories) === JSON.stringify(db.categories) &&
          saved.transactions.length === db.transactions.length
        );
      }),
    );
    const snapshot = () =>
      p.evaluate(() => JSON.stringify([app.db.categories, app.db.transactions, app.p.accounts]));
    const original = await snapshot();
    await p.evaluate(() => app.switchTab('categories'));
    await p.click('#tools215 button');
    assert.equal(await p.locator('#import217 input:checked').count(), 0);
    assert.equal(await p.locator('#import217 [value=cat_vivienda]').count(), 0);
    assert.ok(await p.isDisabled('#import217 [type=submit]'));
    await p.check('#import217 [value=cat_viajes]');
    await p.click('#import217 [type=button]');
    assert.equal(await snapshot(), original);
    await p.evaluate(() => app.editCategoryModal('cat_vivienda'));
    assert.equal(await p.inputValue('#glyph215'), 'keep');
    await p.click('#cat-form button[type=submit]');
    await p.evaluate(() => app.saveQueue);
    assert.equal(await snapshot(), original);
    await p.click('[aria-label="Añadir a favoritas · Mi alquiler"]');
    await p.evaluate(() => app.saveQueue);
    await p.reload();
    await p.click('#open-local-vault-btn');
    await p.fill('#vault-password-input', 'Bóveda de prueba 215');
    await p.click('#submit-entry');
    await p.waitForSelector('#app-container:not(.hidden)');
    assert.ok(
      await p.evaluate(
        () =>
          !app.p.catalog215 && app.db.categories[1].star215 && app.db.categories[1].budget === 733.25,
      ),
    );
    await p.evaluate(() => app.openTransactionModal());
    assert.ok(await p.isVisible('.pick215 input'));
    await p.keyboard.press('Escape');
    await p.evaluate(() => app.switchTab('categories'));
    await p.click('#tools215 button');
    await p.check('#import217 [value=cat_facturas]');
    await p.click('#import217 [type=submit]');
    await p.evaluate(() => app.saveQueue);
    assert.deepEqual(
      await p.evaluate(() => [
        app.db.categories.length,
        app.p.accounts.length,
        app.db.categories.at(-1).name,
        app.db.transactions.length,
      ]),
      [8, 1, 'Facturas', 105],
    );
    await p.click('#tools215 button');
    assert.equal(await p.locator('#import217 [value=cat_facturas]').count(), 0);
    await p.keyboard.press('Escape');
    await p.evaluate(() => localStorage.removeItem(Sync.key));
    await p.reload();
    const shot = async (label) => {
      if (process.env.REVIEW) await p.screenshot({ path: '/tmp/cat215' + label + '.png' });
    };
    await p.evaluate(() => {
      window.showSaveFilePicker = undefined;
    });
    await p.getByText('Crear nueva bóveda').click();
    await p.click('.choose215 summary');
    assert.equal(await p.locator('.choose215 input:checked').count(), 37);
    await shot('wizard');
    await p.uncheck('input[value=cat_viajes]');
    await p.click('.choose215 summary');
    const pw = 'Mi ejemplo para probar 123';
    await p.fill('#new-name', 'Ejemplo');
    await p.fill('#vault-password-input', pw);
    await p.fill('#pass-repeat', pw);
    await p.click('#submit-entry');
    await p.waitForSelector('#app-container:not(.hidden)');
    const wait = async () => p.evaluate(() => app.saveQueue);
    await wait();
    assert.deepEqual(
      await p.evaluate(() => [
        app.db.categories.length,
        app.p.accounts.length,
        app.db.categories.every((c) => c.budget === 0),
        app.db.categories.some((c) => c.id === 'cat_viajes'),
      ]),
      [33, 4, true, false],
    );
    await p.evaluate(() => app.switchTab('categories'));
    await shot('grid');
    await p.click('#tools215 button');
    await p.check('#import217 [value=cat_viajes]');
    await p.click('#import217 [type=submit]');
    await wait();
    assert.deepEqual(
      await p.evaluate(() =>
        ['income', 'expense'].map((type) => app.db.categories.filter((c) => c.type === type).length),
      ),
      [8, 26],
    );
    await p.click('[aria-label="Añadir a favoritas · Facturas"]');
    await p.click('[aria-label="Desactivar · Viajes"]');
    await p.selectOption('#tools215 select', 'alpha');
    await p.evaluate(() => app.openCategoryModal());
    await p.fill('#cat-name', 'Electricidad');
    await p.selectOption('#parent215', 'cat_facturas');
    await p.click('#cat-form button[type=submit]');
    await wait();
    await p.evaluate(() => app.openTransactionModal());
    await shot('picker');
    assert.equal(await p.locator('#tx-category [value=cat_viajes]').count(), 0);
    await p.fill('.pick215 input', 'electricidad');
    await p.click('.pick215 button');
    assert.equal(await p.locator('#tx-category option:checked').innerText(), 'Facturas › Electricidad');
    await p.keyboard.press('Escape');
    await p.evaluate(() => app.switchTab('accounts'));
    await p.evaluate(() => app.edit('transfers'));
    await p.selectOption('#editor [name=to]', 'cat_ahorro');
    await p.fill('#editor [name=value]', '25');
    await p.click('#editor button.primary');
    await wait();
    assert.deepEqual(
      await p.evaluate(() => [app.totalCash(), app.db.transactions.length, app.p.transfers[0].value]),
      [0, 0, 2500],
    );
    await p.reload();
    await p.click('#open-local-vault-btn');
    await p.fill('#vault-password-input', pw);
    await p.click('#submit-entry');
    await p.waitForSelector('#app-container:not(.hidden)');
    assert.deepEqual(
      await p.evaluate(() => [
        app.p.catalog215,
        app.db.categories.find((c) => c.name === 'Electricidad').parent215,
        app.db.categories.find((c) => c.id === 'cat_facturas').star215,
        app.db.categories.find((c) => c.id === 'cat_viajes').off215,
      ]),
      ['alpha', 'cat_facturas', true, true],
    );
    assert.deepEqual(errors, []);
    console.log(
      'OK catálogo, selección, restauración, favoritas, subcategorías, transferencia y reapertura',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
