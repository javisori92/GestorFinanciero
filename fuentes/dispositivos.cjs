const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const engine = process.env.WEBKIT ? webkit : chromium;
  const b = await engine.launch(
    engine === chromium && process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  );
  try {
    const p = await b.newPage({ viewport: { width: 340, height: 670 } });
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('https://localhost/**', (r) =>
      r.fulfill({ path: __dirname + '/Gestor_Financiero_2.17.html', contentType: 'text/html' }),
    );
    await p.goto('https://localhost/');
    await p.evaluate(async () => {
      const db = app.generateDemoDataset();
      db.plus = Ledger.read();
      db.revision = 7;
      window.pw = 'Prueba-sin-datos';
      window.original = await CryptoVaultEngine.encrypt(db, pw);
      await Sync.store(original, null);
      db.transactions.pop();
      db.transactions[0].concept = 'Cambio en tableta';
      db.revision = 8;
      window.external = await CryptoVaultEngine.encrypt(db, pw);
      const delta = VaultReview.compare(db, db);
      if (delta !== null) throw Error('Iguales');
      for (const revision of [6, 7, 8]) {
        const other = structuredClone(db);
        other.transactions.pop();
        other.revision = revision;
        if (VaultReview.compare(db, other).missing !== 1) throw Error('Revisión');
      }
    });
    const review = async () => {
      await p.evaluate(() =>
        app.access.unlock({ raw: external, token: Sync.token(), kind: 'file', name: 'tableta.vault' }),
      );
      await p.fill('#vault-password-input', 'Prueba-sin-datos');
      await p.click('#submit-entry');
      await p.waitForSelector('.review214');
      assert.match(await p.innerText('.review214'), /revisión superior/);
      assert.deepEqual(await p.locator('.review214 p b').allTextContents(), ['1', '0', '1']);
      assert.ok(
        await p.evaluate(() => {
          const d = document.querySelector('.review214');
          return d.scrollWidth <= d.clientWidth + 1;
        }),
      );
    };
    await review();
    await p.keyboard.press('Escape');
    await p.waitForSelector('.review214', { state: 'detached' });
    assert.ok(await p.evaluate(() => Sync.token() === original));
    await review();
    await p.click('.review214 [value=local]');
    await p.waitForFunction(() => app.access.source?.kind === 'local' && !app.access.busy);
    assert.ok(await p.evaluate(() => Sync.token() === original));
    await review();
    await p.evaluate(() => localStorage.setItem(Sync.key, external));
    await p.click('.review214 [value=file]');
    await p.waitForFunction(() => !app.access.busy);
    assert.ok(await p.evaluate(() => !app.isVaultUnlocked() && Sync.token() === external));
    await p.evaluate(() => localStorage.setItem(Sync.key, original));
    await review();
    await p.click('.review214 [value=file]');
    await p.waitForFunction(() => !app.access.busy && app.isVaultUnlocked());
    assert.ok(
      await p.evaluate(async () => {
        const list = await Versions.list();
        return (
          list.length === 1 &&
          app.db.transactions.length === 104 &&
          app.db.revision === 8 &&
          (await Versions.get(list[0].key)).data === original
        );
      }),
    );
    await p.evaluate(async () => {
      app.fileHandle = { getFile: async () => new File(['distinto'], 'a.vault') };
      app.sync.file = await Sync.hash('antes');
      await app.checkLinked();
    });
    assert.match(await p.evaluate(() => app.sync.conflict), /fuera/);
    assert.deepEqual(errors, []);
    console.log(
      'OK comparación, cancelación, copia local, conflicto, archivo previo y detección externa',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
