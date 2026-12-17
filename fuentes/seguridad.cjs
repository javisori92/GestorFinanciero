const { chromium, webkit } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await (process.env.WEBKIT ? webkit : chromium).launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    context = await b.newContext();
  const errors = [],
    url = pathToFileURL(path.resolve(__dirname, 'Gestor_Financiero_2.23.html')).href;
  async function session() {
    let p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    p.setDefaultTimeout(15000);
    await p.addInitScript(() => {
      delete window.showSaveFilePicker;
      delete window.showOpenFilePicker;
    });
    await p.goto(url);
    return p;
  }
  let a = await session();
  const password = 'Prueba aislada con dos sesiones';
  await a.getByText('Crear nueva bóveda').click();
  await a.fill('#new-name', 'Ejemplo');
  await a.fill('#vault-password-input', password);
  await a.fill('#pass-repeat', password);
  await a.click('#submit-entry');
  await a.waitForSelector('#nav-home');
  await a.evaluate(() => app.saveQueue);
  const raw = await a.evaluate(() => Sync.read());
  assert.deepEqual(await a.evaluate(() => Recovery.differences(
    { rules: {r:'A'}, tags: {a:'compras'}, pending: {a:true} },
    { rules: {r:'B',s:'C'}, tags: {a:'compras'}, pending: {a:false} }
  )), [['Reglas',2],['Estados pendientes',1]]);
  const next = 'Otra frase de prueba 223';
  await a.evaluate(() => {
    window.downloads223 = [];
    app.downloadStringAsFile = (data, name) => downloads223.push({data,name});
    app.switchTab('settings');
  });
  const auth = async (pw, value, repeat = value) => {
    await a.fill('#current223',pw);
    if (value) {
      await a.fill('#new-pass-input',value);
      await a.fill('#repeat223',repeat);
    }
    await a.click('#secure223 button');
  };
  const error = part => a.waitForFunction(part => $('secureStatus223')?.textContent.includes(part), part);
  await a.evaluate(() => app.exportDecryptedJSON());
  await auth('clave inválida');
  await error('incorrecta');
  assert.equal(await a.evaluate(() => downloads223.length),0);
  await auth(password);
  await a.waitForFunction(() => downloads223.length === 1);
  await a.evaluate(() => app.verifiedBackup());
  await auth(password);
  await a.click('#download223');
  assert(await a.evaluate(async pw => {
    const {name,data} = downloads223[1];
    const r = await Recovery.inspect(data,pw);
    return name.endsWith('.vault') && r.db.plus.id === app.p.id;
  },password));
  assert.equal(await a.evaluate(() => Sync.read()),raw);
  await a.evaluate(() => app.changePasswordModal());
  await auth(password,next,'distinta');
  await error('no coinciden');
  await auth('otra clave',next);
  await error('incorrecta');
  assert.equal(await a.evaluate(() => Sync.read()),raw);
  await a.evaluate(() => {
    const save = app.saveData;
    app.saveData = async () => {app.saveData = save; return false;};
  });
  await auth(password,next);
  await error('No se confirmó');
  assert(await a.evaluate(pw => SecurityUI.verify(app,pw),password));
  await auth(password,next);
  await a.waitForFunction(() => !$('editor').open);
  assert(await a.evaluate(async ([pw,next]) => {
    const raw = await Sync.read();
    const current = await Recovery.inspect(raw,next);
    const old = await Versions.get((await Versions.list()).at(-1).key);
    const previous = await Recovery.inspect(old.data,pw,old.digest);
    return previous.db.plus.id === current.db.plus.id && !await SecurityUI.verify(app,pw);
  },[password,next]));
  await a.evaluate(() => {
    app.setAutoLockMinutes(1);
    app._lastActivity = Date.now() - 61000;
    document.dispatchEvent(new Event('pointerdown',{bubbles:true}));
  });
  await a.waitForFunction(() => app.access.source?.kind === 'resume');
  await a.fill('#vault-password-input',next);
  await a.click('#submit-entry');
  await a.waitForFunction(() => app.isVaultUnlocked() && !app.access.busy);
  await a.evaluate(() => {
    const background = $('background223');
    background.checked = true;
    background.onchange();
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await a.waitForFunction(() => app.access.source?.kind === 'resume');
  assert(await a.evaluate(() => {
    const covered = document.documentElement.classList.contains('covered223');
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
    return covered && !app.cryptoKey && !$('current223') && $('background223').checked &&
      !document.documentElement.classList.contains('covered223');
  }));
  assert.deepEqual(errors,[]);
  console.log('OK sesión, identidad, copia verificada, rotación y bloqueo');
  await b.close();
})().catch(err=>{console.error(err);process.exit(1)});
