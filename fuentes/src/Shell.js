const sections = [
  ['Actividad'],
  ['home', 'Inicio', 'house', ['home', 'dashboard', 'insights']],
  ['transactions', 'Movimientos', 'arrow-right-arrow-left'],
  ['calendar', 'Calendario', 'calendar-days'],
  ['accounts', 'Cuentas', 'wallet'],
  ['Planificación'],
  ['categories', 'Presupuestos', 'layer-group', ['categories', 'plans']],
  ['services', 'Suscripciones', 'calendar-days'],
  ['goals', 'Objetivos', 'bullseye'],
  ['loans', 'Financiación', 'landmark', ['loans', 'loan-valuator', 'buy', 'compare']],
  ['Análisis'],
  ['forecast', 'Previsión y salud', 'chart-line', ['forecast', 'health']],
  [
    'averages',
    'Informes',
    'chart-column',
    ['averages', 'explore', 'monthly-summary', 'category-expenses', 'analysis'],
  ],
  ['wealth', 'Patrimonio', 'gem'],
  ['Sistema'],
  ['copies', 'Mi bóveda', 'shield-halved', ['copies', 'history']],
  ['settings', 'Ajustes', 'gear'],
];
const shortLabels = {
  compare: 'Comparar compras',
  explore: 'Explorar datos',
  categories: 'Por categoría',
  plans: 'Planes de gasto',
  forecast: 'Previsión de saldo',
  health: 'Salud financiera',
  home: 'Vista general',
  dashboard: 'Resumen mensual',
  insights: 'Asistente',
  loans: 'Préstamos',
  'loan-valuator': 'Valorar oferta',
  buy: 'Simular compra',
  averages: 'Medias y tendencias',
  'monthly-summary': 'Mes a mes',
  'category-expenses': 'Por categoría',
  analysis: 'Comparativas',
  copies: 'Copias y papelera',
  history: 'Historial y revisión',
};
class Shell {
  static nav(a) {
    $('sections').innerHTML = sections
      .map(([key, title, glyph]) =>
        !title
          ? '<small>' + key + '</small>'
          : '<button id="nav-' +
            key +
            '" class="nav-btn" onclick="app.switchTab(\'' +
            key +
            '\')">' +
            icon(glyph) +
            '<span>' +
            title +
            '</span>' +
            '</button>',
      )
      .join('');
    $('brand').innerHTML = logo + '<span>Gestor Financiero</span>';
    $('dock').innerHTML = ['home', 'transactions', 'add', 'averages', 'more']
      .map((k) => {
        if (k === 'add')
          return (
            '<button data-key="add" onclick="app.openTransactionModal()" aria-label="Añadir movimiento">' +
            icon('plus') +
            '<span>Añadir</span></button>'
          );
        const [, title, glyph] = sections.find((r) => r[0] === k) || ['more', 'Más', 'bars'];
        return (
          '<button data-key="' +
          k +
          '" onclick="app.' +
          (k === 'more' ? 'more()' : "switchTab('" + k + "')") +
          '">' +
          icon(glyph) +
          '<span>' +
          title +
          '</span></button>'
        );
      })
      .join('');
  }
  static active(a) {
    const key = a.activeTab,
      [parent, title, , tabs] = sections.find((r) => r[0] === key || r[3]?.includes(key)) || [
        key,
        PAGES[key],
      ];
    const on = $('nav-' + parent);
    document.querySelectorAll('#sections .nav-btn').forEach((el) => {
      el.classList.toggle('shadow-md', el === on);
      if (el === on) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    $('page-title').textContent = title;
    $('main-viewport').dataset.page = key;
    const strip = $('subnav');
    strip.innerHTML = tabs
      ? tabs
          .map(
            (k) =>
              '<button aria-pressed="' +
              (k === key) +
              '" onclick="app.switchTab(\'' +
              k +
              '\')">' +
              shortLabels[k] +
              '</button>',
          )
          .join('')
      : '';
    const current = strip.querySelector('[aria-pressed=true]');
    if (current)
      strip.scrollLeft = Math.max(0, current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2);
    const dockKey = ['home', 'transactions', 'averages'].includes(parent) ? parent : 'more';
    document.querySelectorAll('#dock button').forEach((el) => {
      const active = el.dataset.key === dockKey;
      el.classList.toggle('on', active);
      if (active) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    if (key === 'settings')
      $('inside-prefs').innerHTML = a.access
        .prefControls()
        .split('<div class="prefs-row"><label for="pref-time">')[0];
    if (key === 'settings') a.work.settings();
    a.updateStorageStatus();
  }
  static file(a) {
    const name = a.fileHandle?.name || a.vaultName || 'Mi bóveda';
    $('vault-title').textContent = name;
    $('vault-title').title = name;
    $('sidebar-file-status').textContent = a.demo
      ? 'Demo temporal'
      : a.fileHandle
        ? 'Archivo vinculado'
        : 'Copia local';
    $('sync-text').textContent = a.demo
      ? 'Sin guardado'
      : a.fileHandle
        ? 'Guardado en archivo'
        : 'Guardado en navegador';
    $('lock-access').title = a.demo ? 'Salir de la demo' : 'Bloquear bóveda';
    $('lock-access').setAttribute('aria-label', $('lock-access').title);
    $('lock-access').innerHTML = icon(a.demo ? 'right-from-bracket' : 'lock');
  }
}
let appTemplate;
Object.assign(FinanceApp.prototype, {
  listen(target, type, callback, opts = {}) {
    target.addEventListener(type, callback, { ...opts, signal: this.events.signal });
  },
  more() {
    const d = $('editor');
    d.onclose = null;
    d.innerHTML =
      '<div class="cap"><h3>Secciones</h3><button aria-label="Cerrar" onclick="this.closest(\'dialog\').close()">' +
      icon('xmark') +
      '</button></div><div class="moregrid">' +
      '<button class="search212" onclick="app.work.search()">' +
      icon('magnifying-glass') +
      'Buscar movimientos y secciones</button>' +
      sections
        .map(([k, t, i]) =>
          !t
            ? '<small>' + k + '</small>'
            : "<button onclick=\"this.closest('dialog').close();app.switchTab('" +
              k +
              '\')">' +
              icon(i) +
              t +
              '</button>',
        )
        .join('') +
      '</div>';
    d.showModal();
  },
  fileMenu() {
    const d = $('editor');
    d.onclose = null;
    const action = (label, i, fn) =>
      '<button class="file-action" onclick="this.closest(\'dialog\').close();app.' +
      fn +
      '">' +
      icon(i) +
      label +
      '</button>';
    d.innerHTML =
      '<div class="cap"><h3>' +
      esc($('vault-title').textContent) +
      '</h3><button aria-label="Cerrar" onclick="this.closest(\'dialog\').close()">' +
      icon('xmark') +
      '</button></div>' +
      note(
        this.demo
          ? 'Tus cambios se descartarán cuando salgas de la demo.'
          : this.fileHandle
            ? 'Los cambios se escriben en el archivo vinculado.'
            : 'Los cambios se guardan en este navegador. Guarda una copia externa para abrirla en otro equipo.',
      ) +
      (this.demo
        ? ''
        : action('Guardar archivo como…', 'floppy-disk', 'saveVaultToFileSavePicker()') +
          action('Copias y recuperación', 'clock-rotate-left', 'switchTab(&quot;copies&quot;)') +
          action('Bloquear', 'lock', 'lockVault()')) +
      action('Cambiar de bóveda', 'folder-open', 'access.choose(true)') +
      action(this.demo ? 'Salir de la demo' : 'Cerrar bóveda', 'right-from-bracket', 'closeVault()');
    d.showModal();
  },
  closeVault() {
    return this.lockVault({ reason: 'close' });
  },
  async downloadCurrent(name) {
    const data = await CryptoVaultEngine.encrypt(this.db, null, {
      key: this.cryptoKey,
      salt: this.vaultSalt,
    });
    this.downloadStringAsFile(data, name);
  },
  async lockVault({ reason = 'manual', destination = null } = {}) {
    if (this._locking || !this.isVaultUnlocked()) return;
    this._locking = true;
    const resume = !this.demo && ['manual', 'inactivity'].includes(reason);
    $('app-container').inert = true;
    if (reason === 'inactivity') {
      document.body.style.visibility = 'hidden';
      $('editor').close();
    }
    try {
      if (this.rotation223) await this.rotation223.catch(() => {});
      await this.saveQueue.catch(() => {});
      if (this.dirty && !this.demo) {
        const ok = await this.saveData({ silent: true });
        if (
          !ok &&
          reason !== 'inactivity' &&
          !confirm(
            'Hay cambios sin guardar. Si sales se descartarán. Pulsa Cancelar para descargar una copia antes. ¿Salir de todos modos?',
          )
        )
          return;
        if (!ok && reason === 'inactivity') {
          try {
            await this.archive(
              await CryptoVaultEngine.encrypt(this.db, null, {
                key: this.cryptoKey,
                salt: this.vaultSalt,
              }),
            );
          } catch {}
        }
      }
      if (resume) {
        let raw;
        try {
          raw = await CryptoVaultEngine.encrypt(this.db, null, {
            key: this.cryptoKey,
            salt: this.vaultSalt,
          });
        } catch {}
        if (raw)
          destination = {
            kind: 'resume',
            raw,
            handle: this.fileHandle,
            hash: this.sync.file,
            token: this.sync.base,
            conflict: this.sync.conflict,
            name: this.fileHandle?.name || this.vaultName || 'Copia local',
            tab: this.activeTab,
          };
      }
      if (reason === 'switch' && destination) destination.token = Sync.token();
      this.events.abort();
      document.body.classList.remove('private25');
      clearInterval(this._autoLockTimer);
      clearInterval(this.dayTimer);
      this.dirty = false;
      this.cryptoKey = null;
      this.vaultSalt = null;
      this.fileHandle = null;
      this.p = null;
      this.journal = null;
      this.ledgerEngine.clear();
      this.db = this.getEmptyDefaultDB();
      this._lastValuation = null;
      this._loanTxCache = null;
      this.categoryExpenseRows = [];
      this.recurringDueItems = [];
      Object.values(this.charts).forEach((c) => {
        try {
          c.destroy();
        } catch {}
      });
      this.charts = {};
      $('editor').close();
      $('editor').replaceChildren();
      $('editor').onclose = null;
      $('toast-container').replaceChildren();
      this.closeModal();
      $('app-container').replaceWith(appTemplate.cloneNode(true));
      $('lock-screen').classList.remove('hidden');
      app = new FinanceApp();
      app.init(destination);
      if (reason === 'demo') await app.access.demo();
    } finally {
      this._locking = false;
      $('app-container').inert = false;
      document.body.style.visibility = '';
    }
  },
});
