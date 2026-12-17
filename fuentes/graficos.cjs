const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1370, height: 910 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (req) => {
    if (req.url().startsWith('http')) errors.push(req.url());
  });
  p.setDefaultTimeout(4000);
  await p.goto(pathToFileURL(__dirname + '/Gestor_Financiero_2.22.html').href);
  await p.getByText('Explorar demo').click();
  const tab = (k) => p.evaluate((k) => app.switchTab(k), k);
  const graph = p.locator('.gf-trend:visible').first();
  await graph.waitFor();
  for (const n of [12, 0, 6]) {
    const button = p.locator('.period220').getByText(n ? n + ' meses' : 'Todo', { exact: true });
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert(await p.evaluate((n) => {
      const expected = PeriodReport.summarize(app.months(n, false));
      return app.plotRows.length === app.months(n ? n + 1 : 0, true).length &&
        app.charts.overview.data.datasets.find(s => s.label === 'Media · Gastos').data[0] === expected.expense / 100 &&
        document.activeElement.matches('.period220 button[aria-pressed=true]');
    }, n));
  }
  assert.deepEqual(
    await p.evaluate(() =>
      Trends.mean([1, 2, 3, 4, 5, 6, 7], [true, true, true, false, true, true, true], 3),
    ),
    [null, null, 2, null, null, null, 6],
  );
  assert.deepEqual(
    await p.evaluate(() => Trends.mean([100, 0, 50, 900], [true, true, false, false], 0)),
    [50, 50, 50, 50],
  );
  assert.deepEqual(await p.evaluate(() => Trends.mean([0, -0.01], [true, true], 0)), [-0.01, -0.01]);
  assert(
    await p.evaluate(
      () =>
        app.charts.overview.data.datasets.find((s) => s.label === 'Media · Gastos').data[0] ===
        PeriodReport.summarize(app.months(6, false)).expense / 100,
    ),
  );
  await graph.locator('select').selectOption('12');
  assert(
    await p.evaluate(() =>
      app.charts.overview.data.datasets.some((d) => d.ref && d.data.some(Number.isFinite)),
    ),
  );
  for (const m of ['bar', 'line', 'area']) {
    await graph.locator('[data-mode=' + m + ']').click();
    await p.waitForTimeout(120);
    assert.equal(
      await p.evaluate(() => app.charts.overview.data.datasets[0].type),
      m === 'bar' ? 'bar' : 'line',
    );
  }
  await graph.locator('select').selectOption('3');
  await graph.locator('.trend-legend button').first().click();
  assert.equal(await p.evaluate(() => app.charts.overview.data.datasets.length), 2);
  await graph.locator('.expand').click();
  await p.waitForSelector('dialog.graph-dialog[open]');
  await graph.locator('[data-mode=bar]').click();
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog.graph-dialog', { state: 'detached' });
  await tab('averages');
  await p.locator('#tab-plus').getByText('Personalizado', { exact: true }).click();
  await p.evaluate(() => {
    const [a, b] = document.querySelectorAll('dialog.dates input');
    a.value = shift(month(), -4);
    b.value = shift(month(), -2);
  });
  await p.locator('dialog.dates button[type=submit]').click();
  assert.equal(await p.evaluate(() => app.charts.report.data.labels.length), 3);
  await tab('home');
  assert.equal(await graph.locator('select').inputValue(), '3');
  assert.equal(await graph.locator('[aria-pressed=true][data-mode]').getAttribute('data-mode'), 'bar');
  console.log('OK medias, filtros, leyenda, ampliación y preferencias');
  await tab('transactions');
  await p.check('#tx-group');
  assert((await p.locator('tr.day-head').count()) > 0);
  await p.evaluate(() => {
    app.p.history[month()] = 12345;
    app.p.history[shift(month(), -2)] = -20000;
  });
  await tab('wealth');
  assert.deepEqual(await p.evaluate(() => app.charts.netWorth.data.datasets[0].data), [
    -200,
    null,
    123.45,
  ]);
  for (const k of ['analysis', 'category-expenses', 'monthly-summary']) {
    await tab(k);
    for (const n of [3, 0, 12, -1]) {
      await p
        .locator('#tab-' + k + ' [data-range="' + n + '"]')
        .first()
        .click();
      if (n === -1) await p.locator('dialog.dates button[type=submit]').click();
    }
  }
  const tabs = await p.evaluate(() => menu.filter((r) => r[1]).map((r) => r[0]));
  for (const width of [1440, 820, 390, 340]) {
    await p.setViewportSize({ width, height: 830 });
    await p.evaluate(() => app.toggleTheme());
    for (const key of tabs) {
      await tab(key);
      await p.waitForTimeout(40);
      const dx = await p.evaluate(() => {
        const v = $('main-viewport');
        return v.scrollWidth - v.clientWidth;
      });
      const broken = await p.evaluate(() =>
        Array.from(document.querySelectorAll('button[onclick]'))
          .filter((b) => b.getClientRects().length)
          .flatMap((b) =>
            Array.from(b.getAttribute('onclick').matchAll(/\bapp\.([a-zA-Z0-9_.]+)\(/g), (m) => m[1]),
          )
          .filter((k) => typeof k.split('.').reduce((x, n) => x?.[n], app) !== 'function'),
      );
      if (broken.length) errors.push([width, key, broken]);
      if (dx > 2) errors.push([width, key, dx]);
      if (key === 'transactions') assert(await p.isVisible('#tx-group'));
      const main = p.locator('#main-viewport');
      assert.equal(
        await main.getByRole('button', { name: /^[\uE000-\uF8FF\s]*$/u }).count(),
        0,
        key + ' · ' + width,
      );
      if (key === 'transactions' || key === 'categories') {
        const actions =
          key === 'transactions' ? ['Editar movimiento', 'Eliminar movimiento'] : ['Editar categoría'];
        for (const label of actions) {
          const button = main.getByRole('button', { name: new RegExp('^' + label + ' · .+') }).first();
          await button.focus();
          assert(await button.evaluate((el) => document.activeElement === el));
        }
      }
    }
  }
  console.log('Vistas comprobadas por tamaño', tabs.length);
  await p.evaluate(() => {
    const k = app.localDateInputValue().slice(0,7);
    app.selectedMonth = k;
    for (let i=1;i<=6;i++) {
      for (const [concept,amount] of [['Café <b>prueba</b>',2],['Bus',3]]) {
        for (const d of ['01','02','03']) {
          app.db.transactions.push({id:crypto.randomUUID(),date:shift(k,-i)+'-'+d,
            type:'expense',category:'cat_ocio',concept,amount,recurrence:'none'});
        }
      }
    }
    app.db.transactions.push({id:crypto.randomUUID(),date:k+'-01',type:'expense',
      category:'cat_ocio',concept:'Prueba',amount:5000,recurrence:'none'});
    app.switchTab('insights');
  });
  assert(await p.locator('#signals221').getByText('Ver comparación').count() > 0);
  assert.equal(await p.locator('#choice221 b').count(),0);
  const oldScenario = await p.locator('#result221').innerText();
  await p.selectOption('#choice221','1');
  assert.notEqual(await p.locator('#result221').innerText(),oldScenario);
  assert(await p.locator('#signals221').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await tab('home');
  await graph.locator('.expand').click();
  await p.evaluate(() => app.closeVault());
  assert.equal(await p.locator('dialog.graph-dialog').count(), 0);
  assert.deepEqual(errors, []);
  console.log('OK navegación, tema, móvil, patrimonio y cierre');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
