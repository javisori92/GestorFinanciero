class HistoryUI {
  static records(app) {
    const labels = {
      amount: 'Importe',
      date: 'Fecha',
      name: 'Nombre',
      concept: 'Concepto',
      notes: 'Notas',
      category: 'Categoría',
      type: 'Tipo',
      budget: 'Presupuesto',
      opening: 'Saldo inicial',
      target: 'Objetivo',
      value: 'Valor',
      recurrence: 'Periodicidad',
      monthly: 'Aportación',
      installments: 'Cuotas',
      installmentAmount: 'Importe por cuota',
      from: 'Origen',
      to: 'Destino',
    };
    const page = app.logPage || 0,
      items = app.db.audit.slice(page * 15, page * 15 + 15);
    return box(
      'Registro de cambios',
      note(
        'Se conservan las últimas 250 operaciones en la bóveda cifrada. Puedes deshacer hasta 50 operaciones de esta sesión. El registro recoge campos modificados e importes, sin guardar el texto de las notas.',
      ) +
        items
          .map(
            (event) =>
              '<details class="record"><summary>' +
              esc(event.action === 'Editar' ? event.details[0]?.op : event.action) +
              ' · ' +
              esc(event.details[0]?.label) +
              ' · ' +
              esc(event.details[0]?.title) +
              '<small>' +
              esc(new Date(event.time).toLocaleString('es-ES')) +
              '</small></summary>' +
              event.details
                .map((d) =>
                  row(
                    esc(d.op + ' · ' + d.label + ' · ' + d.title) +
                      '<small>' +
                      esc(d.fields.map((k) => labels[k] || k).join(', ')) +
                      '</small>',
                    [d.before, d.after].map((x) => (Number.isSafeInteger(x) ? amt(x) : '—')).join(' → '),
                  ),
                )
                .join('') +
              '</details>',
          )
          .join('') +
        (!items.length ? empty('Sin operaciones registradas.') : '') +
        (page ? btn('Más recientes', 'logPage--;app.renderAll()') : '') +
        ((page + 1) * 15 < app.db.audit.length ? btn('Anteriores', 'logPage++;app.renderAll()') : ''),
    );
  }
  static view(app) {
    let issues = [];
    const sync = app.sync;
    try {
      issues = Integrity.check(app.db);
    } catch (error) {
      issues = [error.message];
    }
    const b = app.balances(),
      cash = sum([...b.values()], (x) => x);
    const net = sum(app.p.accounts, (a) => a.opening) + sum(app.getBalanceTransactions(), signed);
    if (cash !== net) issues.push('Los saldos de las cuentas no coinciden con los movimientos.');
    return (
      (sync.conflict ? this.conflict(app) : '') +
      box(
        'Integridad de la bóveda',
        note(
          'Revisión ' +
            app.db.revision +
            ' · ' +
            app.db.transactions.length +
            (app.db.transactions.length === 1 ? ' movimiento manual · ' : ' movimientos manuales · ') +
            app.p.accounts.length +
            (app.p.accounts.length === 1
              ? ' cuenta · formato de datos '
              : ' cuentas · formato de datos ') +
            app.db.schemaVersion,
        ) +
          (issues.length
            ? '<p class="minus">' +
              issues.length +
              ' avisos</p>' +
              issues
                .slice(0, 30)
                .map((i) => note(esc(i)))
                .join('')
            : note(
                'Sin incidencias en las comprobaciones de importes, cuentas, transferencias, categorías y préstamos.',
              )),
        btn('Comprobar', 'renderAll()'),
      ) +
      this.records(app)
    );
  }
  static conflict(app) {
    return box(
      'Guardado en pausa',
      note(
        esc(app.sync.conflict) +
          ' Se ha detenido la escritura. Descarga una copia de tus cambios con otro nombre y vuelve a abrir la versión que quieras conservar. No se combinan versiones automáticamente.',
      ) +
        btn('Descargar mis cambios', 'exportBranch()', 'primary') +
        btn('Cerrar y volver al inicio', 'closeVault()'),
    );
  }
  static install(app) {
    $('persistence').insertAdjacentHTML(
      'beforebegin',
      '<div id="journalControls"><button id="backEdit" onclick="app.replay(false)" title="Deshacer (Ctrl o ⌘ Z)">↶ Deshacer</button><button id="nextEdit" onclick="app.replay(true)" title="Rehacer (Ctrl o ⌘ Mayús Z)">↷ Rehacer</button><button onclick="app.switchTab(\'history\')">Historial</button></div>',
    );
    $('journalControls').prepend($('persistence'));
    this.refresh(app);
    app.listen(document, 'keydown', (e) => {
      if (
        !app.isVaultUnlocked() ||
        e.altKey ||
        !(e.metaKey || e.ctrlKey) ||
        e.target.closest('input,textarea,select,[contenteditable]') ||
        document.querySelector('dialog[open]') ||
        !$('modal-container').classList.contains('hidden')
      )
        return;
      if (!['z', 'y'].includes(e.key.toLowerCase())) return;
      e.preventDefault();
      app.replay(e.shiftKey || e.key.toLowerCase() === 'y');
    });
  }
  static refresh(app) {
    $('backEdit').disabled = !app.journal?.past.length;
    $('nextEdit').disabled = !app.journal?.future.length;
  }
}
Object.assign(FinanceApp.prototype, {
  view_history() {
    return HistoryUI.view(this);
  },
  beginJournal() {
    this.setupPlus();
    Schema.init(this.db);
    this.journal = new Journal(this.db);
    this.logPage = 0;
    HistoryUI.refresh(this);
  },
  replay(redo) {
    if (!this.isVaultUnlocked() || this._locking || !this.journal?.replay(this.db, redo)) return;
    this.db.revision++;
    this.loansVersion = (this.loansVersion || 0) + 1;
    this._loanTxCache = null;
    this.logPage = 0;
    this._lastValuation = null;
    this._categoryTrendSignature = null;
    $('tx-filter-category').innerHTML = '<option value="all">Todas las categorías</option>';
    this.commit();
  },
  async exportBranch() {
    if (!this.isVaultUnlocked() || this.demo) return;
    try {
      const data = await CryptoVaultEngine.encrypt(this.db, null, {
        key: this.cryptoKey,
        salt: this.vaultSalt,
      });
      this.downloadStringAsFile(data, 'Finanzas_copia_' + Date.now() + '.vault');
      this.showToast('Copia cifrada preparada. Comprueba la descarga antes de salir.', 'info');
    } catch {
      this.showToast('No se pudo crear la copia.', 'error');
    }
  },
  showConflict(message) {
    this.sync.conflict = message;
    this.status('Guardado en pausa · Ver conflicto', true);
    if (['history', 'copies'].includes(this.activeTab)) this.renderAll();
  },
  txGo(i) {
    this.txPage = i;
    this.renderTransactionsTable();
    document.querySelector('.transactions-table-scroll').scrollTop = 0;
    $('main-viewport').scrollTop = 0;
  },
});
