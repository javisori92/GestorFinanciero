class VaultReview {
  static compare(local, file) {
    if (!local) return { title: 'No se pudo verificar la copia local' };
    if (local.plus.id !== file.plus.id) return { title: 'Son bóvedas distintas' };
    const byId = (rows) => new Map(rows.map((t) => [t.id, JSON.stringify(t)]));
    const a = byId(local.transactions),
      b = byId(file.transactions);
    let extra = 0,
      changed = 0,
      missing = 0;
    for (const [id, value] of a) {
      if (!b.has(id)) missing++;
      else if (value !== b.get(id)) changed++;
    }
    for (const id of b.keys()) if (!a.has(id)) extra++;
    const rest = ({ transactions, vaultName, selectedMonth, ...data }) => JSON.stringify(data);
    if (!extra && !missing && !changed && rest(local) === rest(file)) return null;
    return {
      title:
        file.revision < local.revision
          ? 'El archivo tiene una revisión anterior'
          : file.revision === local.revision
            ? 'Misma revisión con cambios distintos'
            : 'El archivo tiene una revisión superior',
      extra,
      missing,
      changed,
    };
  }
  static async choose(app, local, file, raw) {
    const diff = this.compare(local, file);
    if (!diff) return 'file';
    const d = document.createElement('dialog');
    d.className = 'studio review214';
    d.setAttribute('aria-labelledby', 'title214');
    const summary = (name, db) =>
      '<div><strong>' +
      name +
      '</strong><br>Revisión ' +
      db.revision +
      '<br>' +
      db.transactions.length +
      ' movimientos</div>';
    d.innerHTML =
      '<h2 id="title214">' +
      diff.title +
      '</h2>' +
      (diff.extra === undefined
        ? '<p>La copia de este navegador y el archivo se tratarán por separado.</p>'
        : '<section>' +
          summary('Este navegador', local) +
          summary('Archivo .vault', file) +
          '</section>' +
          '<p>Solo en el navegador <b>' +
          diff.missing +
          '</b><br>Solo en el archivo <b>' +
          diff.extra +
          '</b><br>Movimientos modificados <b>' +
          diff.changed +
          '</b></p>' +
          '<p>La revisión cuenta cambios. Una cifra mayor no garantiza que incluya los del otro dispositivo.</p>') +
      '<p>Al usar el archivo, la copia local se guardará en el historial cifrado. Los datos no se mezclarán.</p>' +
      '<button type="button" class="act" id="backup214">Descargar copia local cifrada</button>' +
      '<form method="dialog"><button class="act" value="cancel" autofocus>Cancelar</button><button class="act" value="local">Volver a la copia local</button><button class="act primary" value="file">Archivar local y usar archivo</button></form>';
    document.body.append(d);
    d.querySelector('#backup214').onclick = () =>
      app.downloadStringAsFile(raw, 'Copia_local_' + Date.now() + '.vault');
    try {
      const answer = new Promise((resolve) => (d.onclose = () => resolve(d.returnValue || 'cancel')));
      d.showModal();
      return await answer;
    } finally {
      d.remove();
    }
  }
  static async check(app, manual = false) {
    const h = app.fileHandle,
      key = app.cryptoKey;
    if (!h || !key || app.demo || app._locking || app.sync.conflict) return;
    await app.saveQueue;
    const base = app.sync.file,
      queue = app.saveQueue;
    const valid = () =>
      app.fileHandle === h &&
      app.cryptoKey === key &&
      !app._locking &&
      app.sync.file === base &&
      app.saveQueue === queue &&
      !app.sync.conflict;
    if (!valid()) return;
    try {
      const hash = await Sync.fileHash(h);
      if (!valid()) return;
      if (hash !== base) app.showConflict('El archivo vinculado ha cambiado fuera de la aplicación.');
      else if (manual) app.showToast('El archivo coincide con la última versión vinculada.', 'success');
    } catch {
      if (valid() && manual)
        app.showToast('No se pudo leer el archivo vinculado. Comprueba el acceso.', 'error');
    }
  }
}
