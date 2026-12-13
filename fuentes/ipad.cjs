const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const engine = process.env.WEBKIT ? webkit : chromium;
  const b = await engine.launch(
    engine === chromium && process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  );
  try {
    const p = await b.newPage({ hasTouch: true, viewport: { width: 820, height: 1180 } });
    p.setDefaultTimeout(5000);
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    });
    await p.route('https://localhost/**', (r) =>
      r.fulfill({ path: __dirname + '/Gestor_Financiero_2.13.2.html', contentType: 'text/html' }),
    );
    await p.goto('https://localhost/');
    const check = async (sel, top = 0) => {
      const box = await p.locator(sel).first().boundingBox();
      assert.ok(
        box && box.y >= top && box.y + box.height <= p.viewportSize().height + 1,
        sel + JSON.stringify(box),
      );
    };
    await check('#entry');
    await p.getByText('Explorar demo').click();
    await p.waitForSelector('#app-container:not(.hidden)');
    for (const [width, height] of [
      [820, 1180],
      [1180, 820],
      [1024, 768],
      [768, 1024],
      [640, 740],
    ]) {
      await p.setViewportSize({ width, height });
      const header = p.locator('#app-container > main > header');
      assert.equal((await header.boundingBox()).y, 0);
      await p.evaluate(() => document.documentElement.style.setProperty('--safe-top', '24px'));
      assert.equal((await header.boundingBox()).y, 24);
      await check('#app-container > main > header', 24);
      if (width > 720) await check('#brand', 24);
      else await check('#dock');
      await p.click(width > 720 ? '#quick-add-transaction-btn' : '#dock [data-key=add]');
      await p.waitForSelector('#tx-form');
      await check('#txTitle212', 24);
      await p.keyboard.press('Escape');
      await p.waitForSelector('#tx-form', { state: 'detached' });
      await p.evaluate(() => app.fileMenu());
      await check('#editor', 24);
      await p.keyboard.press('Escape');
      await p.evaluate(() => document.documentElement.style.removeProperty('--safe-top'));
      assert.equal((await header.boundingBox()).y, 0);
      console.log(width, height, 'OK');
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
