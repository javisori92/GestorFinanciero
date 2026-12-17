class Recovery {
  constructor(a) {
    this.a = a;
  }
  static async inspect(raw, password, expected) {
    const digest = await Sync.hash(raw);
    if (expected != null && digest !== expected)
      throw Error('La huella de esta copia ha cambiado. Selecciona otra versión.');
    let decoded;
    try {
      decoded = await CryptoVaultEngine.decrypt(raw, password);
    } catch {
      throw Error('Contraseña incorrecta o copia dañada. No se ha restaurado nada.');
    }
    const origin = Schema.origin(decoded),
      steps = Schema.route(decoded).map((x) => x.label);
    const db = new VaultReader(new FinanceCore()).normalizeVaultData(decoded);
    const warnings = Integrity.check(db);
    return { db, origin, steps, warnings, digest, matched: expected != null };
  }
  static changes(before, after) {
    const left = new Map(before.map((t) => [t.id, t]));
    let added = 0,
      changed = 0;
    for (const t of after) {
      const old = left.get(t.id);
      if (!old) added++;
      else if (
        ['amount', 'category', 'date', 'type', 'concept', 'notes', 'recurrence'].some(
          (k) => (old[k] ?? '') !== (t[k] ?? ''),
        )
      )
        changed++;
      left.delete(t.id);
    }
    return { added, changed, removed: left.size };
  }
  static differences(before, after) {
    const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter(id => a[id] !== b[id]).length;
    return [
      ['Reglas', 'rules'], ['Cuentas asignadas', 'map'], ['Etiquetas', 'tags'],
      ['Conciliaciones', 'checked'], ['Estados pendientes', 'pending'],
      ['Cargos de suscripción', 'subCharges218'], ['Justificantes', 'receipts'],
    ].map(([label, key]) => [label, changed(before[key] || {}, after[key] || {})])
      .filter(([,n]) => n);
  }
  summary(result, active) {
    const { db, origin, steps, warnings, digest, matched } = result;
    let comparison = '';
    if (active) {
      const c = Recovery.changes(this.a.db.transactions, db.transactions);
      comparison =
        note(
          this.a.p.id === db.plus.id
            ? 'Misma bóveda.'
            : 'Identificador diferente o copia antigua. Se sustituirá toda la bóveda local.',
        ) +
        row('Movimientos nuevos', c.added) +
        row('Movimientos que desaparecerían', c.removed) +
        row('Movimientos modificados', c.changed) +
        Recovery.differences(this.a.p, db.plus)
          .map(([label,n]) => row(label + ' · diferencias', n)).join('') +
        note(
          'Las diferencias incluyen altas, bajas y modificaciones por identificador. Se sustituye toda la copia local, incluidos los datos que no aparecen en el resumen.',
        );
    }
    return (
      '<div class="summary210"><strong>' +
      esc(db.vaultName || 'Bóveda sin nombre') +
      '</strong>' +
      note(
        'Cifrado autenticado · revisión ' +
          db.revision +
          ' · esquema ' +
          origin +
          (steps.length ? ' → ' + Schema.version : ''),
      ) +
      steps.map((s) => note(esc(s))).join('') +
      row('Movimientos', db.transactions.length) +
      row('Cuentas', db.plus.accounts.length) +
      row('Préstamos', db.loans.length) +
      row('Reglas de clasificación', Object.keys(db.plus.rules).length) +
      row('Planes y suscripciones', db.plus.plans.length + ' · ' + db.plus.services.length) +
      comparison +
      (warnings.length
        ? '<strong>Avisos de revisión · ' +
          warnings.length +
          '</strong>' +
          warnings
            .slice(0, 5)
            .map((x) => note(esc(x)))
            .join('')
        : note('Sin avisos en las comprobaciones de integridad.')) +
      '<details><summary>SHA-256 · ' +
      (matched ? 'coincide con la huella guardada' : 'sin huella previa') +
      '</summary><code>' +
      digest +
      '</code></details>' +
      note(
        'Se archivará la copia local actual antes de sustituirla. El archivo externo quedará intacto. Para abrir la copia restaurada vuelve a introducir su contraseña original.',
      ) +
      '</div>'
    );
  }
  open(key) {
    const a = this.a;
    if (a.demo || a._locking || a !== app) return;
    a.registerActivity();
    const active = a.isVaultUnlocked(),
      local = key !== undefined;
    const d = a.work.dialog(
      'Verificar copia',
      '<form id="check210">' +
        (local
          ? note('Copia del ' + new Date(key).toLocaleString('es-ES'))
          : '<label>Archivo cifrado<input required type="file" id="file210"></label>') +
        '<label>Contraseña de la copia<input required autocomplete="off" type="password" id="pw210"></label><button class="act primary">Verificar y previsualizar</button></form><div id="preview210"></div><p role="status" id="status210"></p>',
    );
    const form = $('check210'),
      status = $('status210'),
      preview = $('preview210');
    const live = () =>
      a === app && !a._locking && d.open && $('check210') === form && active === a.isVaultUnlocked();
    const cancel = () => {
      if (d.open) return;
      d.replaceChildren();
      d.onclose = null;
    };
    d.onclose = cancel;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (form.inert || !live() || a.checkAutoLock()) return;
      form.inert = true;
      status.textContent = 'Verificando…';
      const pw = $('pw210').value;
      $('pw210').value = '';
      try {
        const v = local
          ? await Versions.get(key)
          : { data: await Access.readVault($('file210').files[0]) };
        if (!v?.data) throw Error('Copia vacía o no disponible.');
        const result = await Recovery.inspect(v.data, pw, v.digest);
        if (!live() || a.checkAutoLock()) return;
        if (active) await a.saveQueue;
        if (!live() || a.checkAutoLock()) return;
        const token = Sync.token(),
          rev = a.rev;
        form.hidden = true;
        status.textContent = '';
        preview.innerHTML =
          this.summary(result, active) +
          '<div class="actions28"><button type="button" class="act" id="cancel210">Cerrar sin cambios</button><button type="button" class="act" id="saveVerified223">Descargar sin restaurar</button><button type="button" class="act primary" id="restore210">Restaurar copia local</button></div>';
        $('cancel210').onclick = () => d.close();
        $('saveVerified223').onclick = () => {
          if (live() && !d.inert && !a.checkAutoLock())
            a.downloadStringAsFile(v.data, 'Copia_verificada_' + Date.now() + '.vault');
        };
        $('cancel210').focus();
        $('restore210').onclick = async () => {
          if (!live() || d.inert || a.checkAutoLock()) return;
          if (
            !confirm(
              '¿Sustituir la copia de este navegador? Se conservará una instantánea cifrada de la anterior.',
            )
          )
            return;
          if (!live() || a.checkAutoLock()) return;
          d.inert = true;
          d.oncancel = (e) => e.preventDefault();
          status.textContent = 'Protegiendo la versión actual…';
          const guard = () => {
            if (
              !live() ||
              Sync.token() !== token ||
              a.rev !== rev ||
              (active &&
                (a.dirty ||
                  a.sync.conflict ||
                  a.sync.base !== token ||
                  !token ||
                  a.localSaved === false))
            )
              throw Error(
                'La copia local ha cambiado o hay cambios sin guardar. Revisa el guardado y vuelve a verificar.',
              );
          };
          try {
            await Sync.exclusive(async () => {
              guard();
              const old = await Sync.read(token);
              if (old && old !== v.data) {
                const id = await a.archive(old);
                const saved = id && (await Versions.get(id));
                if (!saved || saved.data !== old || saved.digest !== (await Sync.hash(old)))
                  throw Error(
                    'No se pudo verificar el archivo de la versión actual. Restauración detenida.',
                  );
              }
              guard();
              if (old !== v.data) await Sync.store(v.data, token);
            });
            d.close();
            if (active) await a.closeVault();
            await app.access.local();
          } catch (err) {
            if (live()) status.textContent = err.message;
          } finally {
            d.inert = false;
            d.oncancel = null;
            if (live()) {
              if (preview.hidden) {
                d.close();
                d.replaceChildren();
              }
              a.checkAutoLock();
            }
          }
        };
      } catch (err) {
        if (live()) status.textContent = err.message || 'No se pudo comprobar la copia.';
      } finally {
        form.inert = false;
      }
    };
  }
}
