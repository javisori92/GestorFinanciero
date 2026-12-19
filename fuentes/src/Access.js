// Se guarda el acceso al archivo únicamente cuando el usuario activa Recientes.
class RecentVaults {
  static enabled() {
    return safeStorageGet('gf.showRecent') === '1';
  }
  static async run(mode, fn) {
    return BrowserPlatform.transaction('recent', mode, fn);
  }
  static async list() {
    if (!this.enabled()) return [];
    return (await this.run('readonly', (s) => s.getAll())).sort((a, b) => b.time - a.time);
  }
  static async remember(a) {
    if (!this.enabled() || a.demo || !a.fileHandle || !a.isVaultUnlocked()) return;
    try {
      const h = a.fileHandle,
        items = await this.list();
      let key = uid();
      for (const it of items)
        if (await BrowserPlatform.same(h, it.handle)) {
          key = it.key;
          break;
        }
      if (!this.enabled()) return;
      await this.run('readwrite', (s) => {
        for (const it of items.filter((x) => x.key !== key).slice(4)) s.delete(it.key);
        return s.put({ handle: h, key, name: h.name, time: Date.now() });
      });
    } catch {
      a.showToast(
        'Este navegador no ha podido recordar el acceso. Puedes volver a seleccionar el archivo.',
        'info',
      );
    }
  }
}
const icon = (k) => '<i aria-hidden="true" class="fa-solid fa-' + k + '"></i>';
const logo =
  '<img class="gf-logo" src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDI0IiBoZWlnaHQ9IjEwMjQiIHZpZXdCb3g9IjAgMCAxNjAgMTYwIiByb2xlPSJpbWciIGFyaWEtbGFiZWxsZWRieT0idGl0bGUiPjx0aXRsZSBpZD0idGl0bGUiPkdlc3RvciBGaW5hbmNpZXJvPC90aXRsZT48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9ImJnNSIgeDI9Ijg1JSIgeTI9IjEwMCUiPjxzdG9wIHN0b3AtY29sb3I9IiM0ODUyNjYiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMyMDI2MzciLz48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0iaW5rMyIgeDI9IjgwJSIgeTI9IjEwMCUiPjxzdG9wIHN0b3AtY29sb3I9IiNGRkU2QUEiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiNFOEE0NDkiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0iMTYwIiBoZWlnaHQ9IjE2MCIgcng9IjM2IiBmaWxsPSJ1cmwoI2JnNSkiLz48cmVjdCB4PSIxIiB5PSIxIiB3aWR0aD0iMTU4IiBoZWlnaHQ9IjE1OCIgcng9IjM1IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmYiIG9wYWNpdHk9Ii4xNyIgc3Ryb2tlLXdpZHRoPSIyIi8+PGNpcmNsZSBjeD0iODAiIGN5PSI4MyIgcj0iNDQiIGZpbGw9IiNBODYwMjkiLz48Y2lyY2xlIGN4PSI4MCIgY3k9Ijc3IiByPSI0NCIgZmlsbD0idXJsKCNpbmszKSIvPjxjaXJjbGUgY3g9IjgwIiBjeT0iNzciIHI9IjM2IiBmaWxsPSJub25lIiBzdHJva2U9IiM5RDVFMkYiIG9wYWNpdHk9Ii41OCIgc3Ryb2tlLXdpZHRoPSIxLjUiLz48cGF0aCBkPSJNOTYgNjJjLTQtNC04LTYtMTQtNi0xMSAwLTE4IDktMTggMjFzNyAyMSAxOCAyMWM2IDAgMTEtMiAxNS02TTU5IDczaDI3TTU5IDgxaDIzIiBzdHJva2U9IiM2RDNCMjUiIHN0cm9rZS13aWR0aD0iNS42IiBzdHJva2UtbGluZWNhcD0icm91bmQiIGZpbGw9Im5vbmUiLz48L3N2Zz4=" width="160" height="160" alt="" aria-hidden="true">';
const accessButton = (text, i, action, cls = '') =>
  '<button type="button" class="access-btn ' +
  cls +
  '" onclick="app.access.' +
  action +
  '">' +
  icon(i) +
  '<span>' +
  text +
  '</span></button>';
function passInput(id, label, auto) {
  return (
    '<label for="' +
    id +
    '">' +
    label +
    '</label><div class="pass"><input required type="password" maxlength="1024" id="' +
    id +
    '" autocomplete="' +
    auto +
    '" onkeydown="app.access.caps(event)" onkeyup="app.access.caps(event)" oninput="app.access.strength()" placeholder="Escribe tu contraseña"><button type="button" aria-label="Mostrar contraseña" onclick="app.togglePasswordVisibility(\'' +
    id +
    "',this);this.setAttribute('aria-label',this.previousElementSibling.type==='password'?'Mostrar contraseña':'Ocultar contraseña')\">" +
    icon('eye') +
    '</button></div>'
  );
}
class VaultFormatError extends Error {
  constructor() {
    super('El archivo seleccionado no parece una bóveda cifrada. Elige tu archivo .vault.');
  }
}
class Access {
  constructor(a) {
    this.a = a;
  }
  get native() {
    return BrowserPlatform.canOpen;
  }
  screen(html, focus) {
    const root = $('entry');
    root.innerHTML =
      '<div class="entry-step">' + html + '<div role="alert" id="entry-error"></div></div>';
    root.closest('#lock-screen').scrollTop = 0;
    if (focus) $(focus)?.focus({ preventScroll: true });
  }
  error(t) {
    if ($('entry-error')) $('entry-error').textContent = t;
  }
  welcome() {
    this.source = null;
    this.screen(
      '<div class="identity">' +
        logo +
        '<h1>Gestor Financiero</h1><p>Tus finanzas personales en un solo lugar.</p></div><div class="entry-actions">' +
        accessButton('Abrir archivo .vault', 'folder-open', 'choose()', 'blue') +
        accessButton('Crear nueva bóveda', 'plus', 'create()') +
        accessButton('Explorar demo', 'wand-magic-sparkles', 'demo()', 'light') +
        '</div><div id="recent-zone"></div>' +
        (Sync.token()
          ? '<button type="button" id="open-local-vault-btn" class="localcopy" onclick="app.access.local()">' +
            icon('hard-drive') +
            '<span>Continuar con la copia local<small>Último guardado de este navegador</small></span>' +
            icon('chevron-right') +
            '</button>'
          : '') +
        '<div class="entry-foot">' +
        accessButton('Recuperar copia', 'clock-rotate-left', 'backups()', 'link') +
        accessButton('Ajustes', 'gear', 'preferences()', 'link') +
        '</div>',
    );
    this.recentList();
  }
  async recentList() {
    const root = $('recent-zone');
    try {
      const items = await RecentVaults.list();
      if (!root || !root.isConnected || !items.length) return;
      this.items = items;
      root.innerHTML =
        '<div class="overline">Recientes</div>' +
        items
          .map(
            (it, i) =>
              '<div class="recent-line"><button onclick="app.access.recent(' +
              i +
              ')">' +
              icon('file-shield') +
              '<span>' +
              esc(it.name) +
              '<small>' +
              new Date(it.time).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }) +
              '</small></span></button><button aria-label="Quitar de recientes" onclick="app.access.forget(' +
              i +
              ')">' +
              icon('xmark') +
              '</button></div>',
          )
          .join('');
    } catch {
      this.error('No se puede consultar la lista de recientes. Abre el archivo directamente.');
    }
  }
  async forget(i) {
    await RecentVaults.run('readwrite', (s) => s.delete(this.items[i].key));
    this.welcome();
  }
  async recent(i) {
    const h = this.items[i].handle;
    try {
      if ((await BrowserPlatform.permission(h, 'read')) !== 'granted') throw Error();
      await this.select(await BrowserPlatform.file(h), h);
    } catch {
      this.error('No hay acceso al archivo. Vuelve a seleccionarlo con «Abrir archivo».');
    }
  }
  async choose(switching = false, forceInput = false) {
    if (this.busy) return;
    const fail = (e) => {
      if (e.name !== 'AbortError') {
        const text =
          e instanceof VaultFormatError
            ? e.message
            : 'No se pudo leer el archivo. Vuelve a seleccionarlo.';
        if (switching) this.a.showToast(text, 'error');
        else this.error(text);
      }
    };
    try {
      const token = Sync.token();
      if (this.native && !forceInput) {
        let handle;
        try {
          [handle] = await BrowserPlatform.open();
        } catch (e) {
          if (e.name === 'AbortError') return;
          return this.choose(switching, true);
        }
        await this.select(await BrowserPlatform.file(handle), handle, switching, token);
      } else {
        BrowserPlatform.choose((file) => this.select(file, null, switching, token).catch(fail));
      }
    } catch (e) {
      fail(e);
    }
  }
  static async readVault(file) {
    const header = (await file.slice(0, 4096).text()).trimStart();
    if (header && !header.startsWith('{')) throw new VaultFormatError();
    const raw = await file.text();
    if (
      !raw.trimStart().startsWith('{') ||
      !/"(ciphertext|data)"\s*:\s*\[/.test(raw) ||
      !/"salt"\s*:\s*\[/.test(raw) ||
      !/"iv"\s*:\s*\[/.test(raw)
    )
      throw new VaultFormatError();
    return raw;
  }
  async select(file, handle, switching = false, token = Sync.token()) {
    const raw = await Access.readVault(file);
    const source = { raw, handle, name: file.name, token, kind: 'file' };
    if (switching) {
      if (!this.a.isVaultUnlocked() || this.a !== app) return;
      if (handle && this.a.fileHandle && (await BrowserPlatform.same(handle, this.a.fileHandle))) {
        this.a.showToast('Ya tienes abierta esta bóveda.', 'info');
        return;
      }
      return this.a.lockVault({ reason: 'switch', destination: source });
    }
    if (this.a === app) this.unlock(source);
  }
  async local() {
    try {
      const token = Sync.token(),
        raw = await Sync.read(token);
      if (!raw) throw Error();
      this.unlock({ raw, name: 'Copia de este navegador', kind: 'local', token });
    } catch {
      this.error('No se encuentra la copia local. Prueba con «Recuperar copia».');
    }
  }
  async backups() {
    try {
      const items = await Versions.list();
      this.screen(
        this.back() +
          '<h2>Recuperar copia</h2><p>Elige una versión y utiliza la contraseña que tenía en esa fecha.</p>' +
          accessButton('Verificar archivo .vault', 'shield-halved', 'backup()', 'link') +
          (!items.length
            ? '<p class="neutral">Aún no hay versiones anteriores en este navegador.</p>'
            : '') +
          items
            .reverse()
            .map(
              (x) =>
                '<div class="recent-line"><button onclick="app.access.backup(' +
                x.key +
                ')">' +
                icon('clock-rotate-left') +
                new Date(x.key).toLocaleString('es-ES') +
                '</button><button title="Descargar copia cifrada" aria-label="Descargar copia" onclick="app.recover(' +
                x.key +
                ')">' +
                icon('download') +
                '</button></div>',
            )
            .join(''),
      );
    } catch {
      this.error('El navegador no permite consultar las copias anteriores.');
    }
  }
  backup(k) {
    this.a.recovery.open(k);
  }
  back() {
    return accessButton('Volver', 'arrow-left', 'welcome()', 'link back');
  }
  preferences() {
    this.screen(
      this.back() + '<h2>Preferencias</h2><p>Se aplican a este navegador.</p>' + this.prefControls(),
    );
  }
  prefControls() {
    return (
      '<div class="prefs-row"><label for="pref-theme">Apariencia</label><select id="pref-theme" onchange="app.work.theme(this.value)">' +
      [
        ['light', 'Clara'],
        ['dark', 'Oscura'],
        ['system', 'Sistema'],
      ]
        .map(([v, n]) => opt(v, n, safeStorageGet('apple_vault_theme') || 'light'))
        .join('') +
      '</select></div>' +
      (this.native
        ? '<label class="tick"><input type="checkbox" ' +
          (RecentVaults.enabled() ? 'checked' : '') +
          ' onchange="app.access.opt(this)"><span>Mostrar archivos recientes<small>Guarda hasta cinco nombres, fechas y accesos en este dispositivo. Se verán antes de desbloquear. Al desactivarlo se borra la lista.</small></span></label>'
        : '<p>Este navegador requiere que selecciones el archivo en cada apertura. Puedes continuar con la copia local.</p>') +
      '<div class="prefs-row"><label for="pref-time">Bloqueo automático</label><select id="pref-time" onchange="app.setAutoLockMinutes(this.value);document.getElementById(\'autolock-select\').value=this.value">' +
      [1, 5, 10, 15, 30, 0]
        .map((n) => opt(n, n ? n + ' min' : 'Nunca', this.a.getAutoLockMinutes()))
        .join('') +
      '</select></div>'
    );
  }
  async opt(input) {
    try {
      if (!input.checked) await RecentVaults.run('readwrite', (s) => s.clear());
      if (!safeStorageSet('gf.showRecent', input.checked ? '1' : '0')) throw Error();
      if (input.checked) await RecentVaults.remember(this.a);
    } catch {
      input.checked = RecentVaults.enabled();
      this.a.showToast('No se pudo actualizar la preferencia.', 'error');
    }
  }
  create() {
    this.source = { kind: 'new', token: Sync.token() };
    this.screen(
      this.back() +
        '<h2>Crear bóveda</h2><p>Elige un nombre y una contraseña única.</p><form onsubmit="event.preventDefault();app.access.submit()"><label for="new-name">Nombre de la bóveda</label><input id="new-name" maxlength="75" required placeholder="Finanzas personales">' +
        passInput('vault-password-input', 'Contraseña', 'new-password') +
        '<div id="meter"><i></i></div><small id="strength">Mínimo 14 caracteres. Prueba con una frase larga.</small>' +
        passInput('pass-repeat', 'Confirmar contraseña', 'new-password') +
        Catalog.wizard() +
        this.tail('Crear y guardar bóveda', 'Si pierdes la contraseña, no podrás recuperar tus datos.') +
        '</form>',
      'new-name',
    );
  }
  unlock(source) {
    this.source = source;
    const resume = source.kind === 'resume';
    const sub = resume
      ? 'Sesión bloqueada'
      : source.kind === 'file'
        ? 'Archivo seleccionado'
        : source.kind === 'local'
          ? 'Copia local'
          : 'Recuperación';
    this.screen(
      this.back() +
        '<div class="key-icon">' +
        icon('lock') +
        '</div><div class="overline">' +
        sub +
        '</div><h2>' +
        esc(source.name) +
        '</h2><p>Introduce tu contraseña para continuar.</p><form onsubmit="event.preventDefault();app.access.submit()">' +
        passInput('vault-password-input', 'Contraseña', 'current-password') +
        (source.handle && !resume
          ? '<label class="tick"><input type="checkbox" id="link-vault" checked><span>Guardar cambios en este archivo<small>Desmárcalo para trabajar solo con una copia local.</small></span></label>'
          : '') +
        this.tail(
          'Desbloquear',
          resume
            ? ''
            : source.kind === 'local'
              ? 'Los cambios se guardarán en este navegador.'
              : source.handle
                ? 'Se mantendrá una copia de recuperación en el navegador.'
                : 'Trabajarás con una copia local. Guarda un .vault para llevarte los cambios.',
        ) +
        '</form>',
      'vault-password-input',
    );
  }
  tail(label, info) {
    return (
      '<small id="caps" hidden>Bloq Mayús está activado.</small>' +
      (info ? '<p class="quiet">' + info + '</p>' : '') +
      '<button class="access-btn blue" id="submit-entry">' +
      icon('lock-open') +
      label +
      '</button>'
    );
  }
  caps(e) {
    if ($('caps')) $('caps').hidden = !e.getModifierState('CapsLock');
  }
  strength() {
    if (!$('strength')) return;
    const v = $('vault-password-input').value,
      ok = !this.a.validateNewPassword(v),
      score = ok ? (v.length >= 22 && new Set(v).size >= 10 ? 3 : 2) : 1;
    $('strength').textContent = !v
      ? 'Mínimo 14 caracteres.'
      : !ok
        ? 'Débil · ' + this.a.validateNewPassword(v)
        : score === 2
          ? 'Aceptable · más longitud mejora la resistencia.'
          : 'Larga y variada · evita frases conocidas.';
    $('meter').firstElementChild.style.cssText =
      'width:' +
      (v ? (score * 100) / 3 : 0) +
      '%;background:' +
      ['', '#cf4956', '#df9217', '#089870'][score];
  }
  async submit() {
    if (this.busy) return;
    const a = this.a,
      x = this.source,
      create = x.kind === 'new',
      resume = x.kind === 'resume';
    let pw = $('vault-password-input').value;
    if (!pw) return;
    this.error('');
    if (create) {
      const name = $('new-name')
        .value.trim()
        .replace(/\.vault$/i, '')
        .trim();
      if (!name || /[\\/:*?"<>|]/.test(name)) return this.error('Escribe un nombre de archivo válido.');
      x.selection = Catalog.selection();
      if (
        !['income', 'expense'].every((type) =>
          Catalog.items.some((c) => c.type === type && x.selection.has(c.id)),
        )
      )
        return this.error('Elige al menos una categoría de ingreso y otra de gasto.');
      x.name = name + '.vault';
      const err = a.validateNewPassword(pw);
      if (err) return this.error(err);
      if (pw !== $('pass-repeat').value) return this.error('Las contraseñas no coinciden.');
    }
    const submit = $('submit-entry'),
      original = submit.innerHTML;
    this.busy = true;
    $('entry').inert = true;
    submit.innerHTML = icon('circle-notch fa-spin') + (create ? 'Creando…' : 'Desbloqueando…');
    try {
      let handle = x.handle,
        hash = null;
      if (
        create &&
        x.token &&
        !confirm(
          'La copia local actual se archivará y la nueva bóveda pasará a ser la copia activa. ¿Continuar?',
        )
      )
        return;
      if (create && BrowserPlatform.canSave) {
        try {
          handle = await BrowserPlatform.save(x.name);
        } catch (e) {
          if (e.name === 'AbortError') return;
          if (e.name !== 'SecurityError') throw e;
        }
        if (handle) {
          const file = await BrowserPlatform.file(handle);
          if (file.size) throw Error('Para crear la bóveda, elige un nombre de archivo nuevo.');
          hash = await Sync.hash('');
          x.name = handle.name;
        }
      }
      if (!create && !resume && handle) {
        if (!$('link-vault').checked) handle = null;
        else {
          if ((await BrowserPlatform.permission(handle, 'readwrite')) !== 'granted')
            throw Error(
              'No hay permiso de escritura. Desmarca la opción de guardar en el archivo para abrir una copia.',
            );
          hash = await Sync.hash(x.raw);
          if ((await Sync.fileHash(handle)) !== hash)
            throw Error('El archivo ha cambiado. Vuelve a seleccionarlo.');
        }
      }
      if (create) {
        if (x.token) {
          await a.archive(await Sync.read(x.token));
          if (a.archiveFail)
            throw Error('No se pudo archivar la copia local. Guárdala antes de continuar.');
        }
        if (x.token !== Sync.token()) throw Error('La copia local ha cambiado. Vuelve al inicio.');
        a.sync.reset();
        a.fileHandle = handle || null;
        a.sync.file = hash;
        a.db = a.getEmptyDefaultDB();
        Catalog.install(a.db, x.selection);
        a.db.vaultName = x.name;
        a.beginJournal();
        await a.prepareEncryptionKey(pw);
        a.vaultName = x.name;
        const saved = await a.saveData({ silent: true });
        if (!handle || !saved) await a.downloadCurrent(x.name);
        if (!saved && handle) {
          a.fileHandle = null;
          a.sync.file = null;
          a.rev++;
        }
        $('lock-screen').classList.add('hidden');
        $('app-container').classList.remove('hidden');
      } else {
        if (!(await a.unlockVaultWithFile(x.raw, pw, resume || x.kind === 'local', x.token))) return;
        if (resume) {
          a.sync.file = x.hash;
          a.fileHandle = handle || null;
          if (x.conflict || Sync.token() !== x.token)
            a.showConflict(x.conflict || 'La copia local cambió durante el bloqueo.');
          else if (handle) {
            try {
              if ((await Sync.fileHash(handle)) !== x.hash)
                a.showConflict('El archivo cambió durante el bloqueo.');
            } catch {
              a.showConflict('Se ha perdido el acceso al archivo.');
            }
          }
        } else {
          a.fileHandle = handle || null;
          a.sync.file = hash;
        }
        a.vaultName = resume ? x.name : x.kind === 'local' ? a.db.vaultName || 'Copia local' : x.name;
      }
      a.registerActivity();
      a.updateStorageStatus();
      if (!a.dirty && !a.sync.conflict)
        a.status(
          a.fileHandle
            ? 'Archivo vinculado · guardado automático'
            : 'Copia local · guarda un archivo para trasladarla',
        );
      a.switchTab(resume ? x.tab : a.work.start());
      this.source = null;
      this.items = [];
      $('entry').replaceChildren();
      await RecentVaults.remember(a);
    } catch (e) {
      if (e.name !== 'AbortError') this.error(e.message || 'No se pudo abrir la bóveda.');
    } finally {
      pw = '';
      this.busy = false;
      if (this.a === app) this.a.backgroundLock();
      $('entry').inert = false;
      submit.innerHTML = original;
      if ($('vault-password-input')) $('vault-password-input').focus();
    }
  }
  async demo() {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.a.loadDemoData();
      this.a.vaultName = 'Demostración';
      this.a.updateStorageStatus();
      $('entry').replaceChildren();
      this.source = null;
      this.a.registerActivity();
    } finally {
      this.busy = false;
      if (this.a === app) this.a.backgroundLock();
    }
  }
}
