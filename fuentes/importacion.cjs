const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.11.1.html')).href;
  let rejectNext = false;
  const confirmations = [];
  async function session() {
    let p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => {
      confirmations.push(d.message());
      if (rejectNext) { rejectNext = false; return d.dismiss(); }
      return d.accept();
    });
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
    await p.waitForSelector('#app-container');
  };
  await a.getByText('Crear nueva bóveda').click();
  await a.fill('#new-name', 'Ejemplo');
  await a.fill('#vault-password-input', password);
  await a.fill('#pass-repeat', password);
  await a.click('#submit-entry');
  await a.waitForSelector('#app-container');
  await a.evaluate(() => app.saveQueue);
  await a.evaluate(() => app.switchTab('transactions'));
  const wait = () => a.evaluate(() => app.saveQueue);
  const makeBook = () => {
    const { deflateRawSync, crc32 } = require('node:zlib');
    const files = {
      'xl/workbook.xml':
        '<workbook xmlns:r="urn:relationships"><sheets><sheet name="Portada" r:id="r1"/><sheet name="Diciembre" r:id="r2"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>Café</t></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><row><c t="inlineStr"><is><t>Prueba</t></is></c></row></worksheet>',
      'xl/worksheets/sheet2.xml':
        '<worksheet><row r="2">' +
        ['Fecha operación', 'Descripción', 'Debe', 'Haber', 'Divisa']
          .map((s) => '<c t="inlineStr"><is><t>' + s + '</t></is></c>')
          .join('') +
        '</row><row r="3"><c><v>46023</v></c><c t="s"><v>0</v></c><c><v>1.25</v></c><c r="E3" t="str"><v>EUR</v></c></row><row r="4"><c><v>46024</v></c><c t="str"><v>Nómina</v></c><c r="D4"><v>2000</v></c></row><row r="5"><c><v>46025</v></c><c t="str"><v>Otra</v></c><c><f>A1</f><v>120</v></c></row></worksheet>',
    };
    const chunks = [],
      dirs = [];
    let offset = 0;
    for (const [name, xml] of Object.entries(files)) {
      const b = Buffer.from(xml),
        z = deflateRawSync(b),
        n = Buffer.from(name),
        head = Buffer.alloc(30),
        dir = Buffer.alloc(46);
      head.writeUInt32LE(0x04034b50);
      head.writeUInt16LE(20, 4);
      head.writeUInt16LE(8, 8);
      head.writeUInt32LE(crc32(b), 14);
      head.writeUInt32LE(z.length, 18);
      head.writeUInt32LE(b.length, 22);
      head.writeUInt16LE(n.length, 26);
      dir.writeUInt32LE(0x02014b50);
      head.copy(dir, 6, 4);
      dir.writeUInt32LE(offset, 42);
      dirs.push(dir, n);
      chunks.push(head, n, z);
      offset += 30 + n.length + z.length;
    }
    const end = Buffer.alloc(22),
      central = Buffer.concat(dirs);
    end.writeUInt32LE(0x06054b50);
    end.writeUInt16LE(dirs.length / 2, 8);
    end.writeUInt16LE(dirs.length / 2, 10);
    end.writeUInt32LE(central.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...chunks, central, end]);
  };
  assert.deepEqual(
    await a.evaluate(() => [
      Statement.amount('1.234,56 €'),
      Statement.amount('1,234.56'),
      Statement.amount('(0,07)'),
      Statement.amount('15,40-'),
      Statement.date('02/03/2026', 'md'),
      Statement.date(0, 'dm', true),
      Statement.date(46023, 'dm', false),
    ]),
    [123456, 123456, -7, -1540, '2026-02-03', '1904-01-01', '2026-01-01'],
  );
  const file = {
    name: 'cuenta.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Mi banco\r\nFecha;Concepto;Importe;Moneda;Notas\r\n01/02/2026;"Café; Mercado";-12,31;EUR;"Cena ""con""\namigos"\r\n02/02/2026;Ingreso;1.202,01;EUR;\r\n02/02/2026;Ingreso;1.202,01;EUR;\r\n31/02/2026;Error;25;EUR;\r\n01/03/2026;Otro;-22;USD;\r\n01/03/2026;Otro;1.500;EUR;\r\n',
    ),
  };
  const start = async (f) => {
    await a.click('#import26');
    await a.setInputFiles('#ibFile', f);
    await a.waitForSelector('#ibSource');
  };
  const next = () => a.click('#ibNext');
  const n = () => a.evaluate(() => [app.db.transactions.length, app.totalCash()]);
  await a.evaluate(() => {
    app.p.rules.demo = app.db.categories.find((c) => c.type === 'expense').id + '\nCafé';
    return app.commit();
  });
  await start(file);
  await next();
  assert.equal(await a.locator('#ibList input:checked').count(), 2);
  assert.equal(await a.locator('.bad26').count(), 3);
  assert.equal(await a.locator('.flag26').count(), 1);
  assert.equal(
    await a.locator('#ibList select').first().inputValue(),
    await a.evaluate(() => app.db.categories.find((c) => c.type === 'expense').id),
  );
  assert.deepEqual(await n(), [0, 0]);
  await a.click('#ibBack');
  await next();
  await a.click('#ibClose');
  assert.deepEqual(await n(), [0, 0]);
  await start(file);
  await next();
  await a.check('#ibChecked');
  await next();
  await wait();
  assert.deepEqual(await n(), [2, 118970]);
  assert(await a.evaluate(() => app.db.audit[0].action.startsWith('Importación')));
  assert(await a.evaluate(() => app.db.transactions.every((t) => app.state(t) === 'Conciliado')));
  await a.click('#backEdit');
  await wait();
  assert.deepEqual(await n(), [0, 0]);
  await a.click('#nextEdit');
  await wait();
  assert.deepEqual(await n(), [2, 118970]);
  await start(file);
  await next();
  assert(await a.isDisabled('#ibNext'));
  await a.click('#ibClose');
  console.log('OK CSV, reglas, revisión, cancelación, importes, duplicados, deshacer y rehacer');
  await a.setViewportSize({ width: 375, height: 812 });
  await start(
    process.env.BOOK || {
      name: 'prueba.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: makeBook(),
    },
  );
  await a.selectOption('#ibSource', '1');
  await a.waitForFunction(() => document.querySelector('#ibNext')?.disabled === false);
  await next();
  assert.equal(await a.locator('#ibList input:checked').count(), 2);
  assert.equal(await a.locator('.bad26').count(), 1);
  assert(
    await a.evaluate(
      () =>
        document.querySelector('.bank26').scrollWidth <=
        document.querySelector('.bank26').clientWidth + 1,
    ),
  );
  await next();
  await wait();
  assert.deepEqual(await n(), [4, 318845]);
  await a.evaluate(() => app.closeVault());
  await open(a);
  await a.waitForFunction(() => !app.access.busy);
  assert.deepEqual(await n(), [4, 318845]);
  await a.evaluate(() => app.switchTab('transactions'));
  await start({
    name: 'texto.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('07/05/2026;Café;25,70', 'latin1'),
  });
  await a.selectOption('#col-date', '0');
  await a.selectOption('#col-concept', '1');
  await a.selectOption('#col-amount', '2');
  await a.selectOption('#ibMode', 'reverse');
  await next();
  assert.equal(await a.inputValue('[data-concept="0"]'), 'Café');
  assert((await a.innerText('#ibList')).includes('-25,70'));
  await a.click('#ibClose');
  const merchant = 'PAGO MOVIL EN MERCADONA AVDA,';
  const csv = (lines) => ({
    name: 'supermercado.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['Fecha;Concepto;Importe', ...lines].join('\n')),
  });
  const historical = csv(['01/06/2026;' + merchant + ';-8,20']);
  await start(historical);
  await next();
  await next();
  await wait();
  const grouped = csv([
    '02/06/2026;' + merchant + ';-9,20',
    '03/06/2026;pago  movil EN MERCADONA AVDA,;-10,20',
    '04/06/2026;' + merchant + ';10,20',
    '05/06/2026;' + merchant + ' 2;-10,20',
  ]);
  await start(grouped);
  await next();
  const expense = await a.evaluate(() => app.db.categories.find((x) => x.type === 'expense').id);
  await a.selectOption('[data-category="0"]', expense);
  assert.match(await a.innerText('#ibNotice'), /2 filas/);
  assert.equal(await a.inputValue('[data-category="1"]'), expense);
  assert.notEqual(await a.inputValue('[data-category="2"]'), expense);
  assert.notEqual(await a.inputValue('[data-category="3"]'), expense);
  await a.fill('[data-concept="0"]', 'MERCADONA');
  await a.press('[data-concept="0"]', 'Enter');
  assert.match(await a.innerText('#ibNotice'), /3 filas/);
  assert.deepEqual(await a.locator('[data-concept]').evaluateAll((els) => els.map((el) => el.value)),
    ['MERCADONA', 'MERCADONA', 'MERCADONA', merchant + ' 2']);
  rejectNext = true;
  await next();
  assert.match(confirmations.at(-1), /1 movimientos ya guardados/);
  assert(await a.evaluate((m) =>
    app.db.transactions.some((t) => t.concept === m) && app.p.importNames.length === 0, merchant));
  await next();
  await wait();
  assert.equal(await a.evaluate(() => app.db.transactions.filter((t) => t.concept === 'MERCADONA').length), 4);
  assert.equal(await a.evaluate(() => app.p.importNames[0].name), 'MERCADONA');
  await a.click('#backEdit');
  await wait();
  assert(await a.evaluate((m) =>
    app.db.transactions.some((t) => t.concept === m) && app.p.importNames.length === 0, merchant));
  await a.click('#nextEdit');
  await wait();
  await a.evaluate(() => app.closeVault());
  await open(a);
  await a.waitForFunction(() => !app.access.busy);
  await a.evaluate(() => app.switchTab('transactions'));
  await start(csv(['01/06/2026;' + merchant + ';-8,20', '06/06/2026;' + merchant + ';-13,10']));
  await next();
  assert.equal(await a.locator('.flag26').count(), 1);
  assert.equal(await a.inputValue('[data-concept="1"]'), 'MERCADONA');
  assert.match(await a.locator('.original26').last().innerText(), /PAGO MOVIL/);
  await a.locator('summary').filter({ hasText: 'Nombres recordados' }).click();
  await a.uncheck('#ibUseNames');
  assert.equal(await a.inputValue('[data-concept="1"]'), merchant);
  await a.check('#ibUseNames');
  assert.equal(await a.inputValue('[data-concept="1"]'), 'MERCADONA');
  await next();
  await wait();
  assert.match(confirmations.at(-1), /nombres recordados a 1/);
  assert.equal(await a.evaluate(() => app.db.transactions.filter((t) => t.concept === 'MERCADONA').length), 5);
  console.log('OK categorías y renombres en grupo, exclusión de coincidencias parciales, confirmación, deshacer, persistencia y duplicados');
  await start(historical);
  await next();
  await a.evaluate(() => app.lockVault({ reason: 'inactivity' }));
  assert.equal(await a.locator('.bank26').count(), 0);
  assert.deepEqual(errors, []);
  console.log('OK Excel, hojas, cargos y abonos, fórmulas, móvil y reapertura cifrada');
  await b.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
