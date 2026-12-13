const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const engine = process.env.WEBKIT ? webkit : chromium;
(async () => {
  const b = await engine.launch(
    engine === chromium && process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  );
  const p = await b.newPage({ viewport: { width: 1370, height: 910 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (req) => {
    if (req.url().startsWith('http') && req.url() !== 'https://localhost/') errors.push(req.url());
  });
  p.setDefaultTimeout(4000);
  await p.route('https://localhost/**', (r) =>
    r.fulfill({ path: __dirname + '/Gestor_Financiero_2.13.1.html', contentType: 'text/html' }),
  );
  await p.goto('https://localhost/');
  await p.getByText('Explorar demo').click();
  const tab = (k) => p.evaluate((k) => app.switchTab(k), k);
  await p.locator('.gf-trend:visible').first().waitFor();
  const shot = async (label) => {
    if (process.env.REVIEW) {
      await p.waitForTimeout(330);
      await p.screenshot({ path: '/tmp/v212' + label + '.png' });
    }
  };
  for (const width of [1440, 1024, 844, 820, 721, 390, 340]) {
    await p.setViewportSize({ width, height: width === 844 ? 390 : 860 });
    await tab('home');
    console.log(width);
    await shot('home' + width);
    assert.equal(await p.isVisible('#dock [data-key=add]'), width <= 720);
    assert.equal(await p.isVisible('#sections button'), width > 720);
    if (width > 720) {
      const box = await p.locator('#sections').boundingBox();
      assert.ok(
        box.height > 100 && box.x + box.width <= (await p.locator('main').first().boundingBox()).x + 1,
      );
    }
    await p.locator('.data212 summary:visible').first().click();
    await p.locator('.data212 strong:visible').first().waitFor();
    await p.locator('.summary212 button:visible').first().click();
    assert.equal(await p.evaluate(() => app.activeTab), 'accounts');
    await tab('home');
    await p.locator('.month212:visible').first().click();
    assert.equal(await p.evaluate(() => app.activeTab), 'calendar');
    await tab('home');
    if (width === 820) await p.evaluate(() => app.toggleTheme());
    if (width < 721) {
      await p.click('#dock [data-key=add]');
      await shot('tx' + width);
      await p.waitForSelector('#tx-form [inputmode=decimal]');
      await p.keyboard.press('Tab');
      assert.ok(await p.evaluate(() => document.activeElement.closest('#modal-container') !== null));
      await p.keyboard.press('Escape');
      await p.waitForSelector('#tx-form', { state: 'detached' });
      await p.click('#dock [data-key=more]');
      await shot('menu' + width);
      await p.locator('.moregrid button').filter({ hasText: 'Calendario' }).click();
      assert.equal(await p.evaluate(() => app.activeTab), 'calendar');
      await tab('transactions');
      await shot('list' + width);
      await tab('compare');
      await p.click('#compare29 button');
      await shot('compare' + width);
      const cells = p.locator('.compare212 [role=cell]');
      assert.ok((await cells.count()) >= 18);
      assert.equal((await cells.nth(0).boundingBox()).y, (await cells.nth(1).boundingBox()).y);
    }
  }
  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
