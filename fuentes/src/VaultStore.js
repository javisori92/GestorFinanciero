class VaultStore {
  constructor(context) {
    this.ctx = context;
  }
  async archive(payload = null) {
    const old = payload || (await Sync.read());
    if (!old || this.ctx.demo) return;
    try {
      const payloadData = CryptoVaultEngine.compact(old) || { data: old };
      const digest = await Sync.hash(old);
      const key = await Versions.run('readwrite', (s, a) => {
        let k = Math.max(Date.now(), (a.at(-1)?.key || 0) + 1);

        const saved = s.put({ key: k, ...payloadData, digest });
        for (const v of a.slice(0, Math.max(0, a.length - 11))) s.delete(v.key);
        return saved;
      });
      this.ctx.archiveFail = false;
      return key;
    } catch {
      this.ctx.archiveFail = true;
    }
  }
  // Devuelve la promesa de la cola directamente para actualizar dirty antes del cierre.
  persist(options = {}) {
    if (!this.isVaultUnlocked()) {
      this.ctx.showToast('La bóveda está bloqueada o no tiene una clave activa.', 'error');
      return false;
    }
    let snapshot;
    try {
      snapshot = JSON.stringify(this.ctx.db);
    } catch {
      this.ctx.showToast('No se pudieron preparar los datos para guardar.', 'error');
      return false;
    }

    const activeKey = this.ctx.cryptoKey,
      activeSalt = this.ctx.vaultSalt,
      handle = this.ctx.fileHandle;
    // Solo se reemplaza una escritura aún sin iniciar con el mismo destino y clave.
    const queued = this.pending;
    if (
      queued &&
      queued.key === activeKey &&
      queued.salt === activeSalt &&
      queued.handle === handle &&
      queued.db === this.ctx.db &&
      queued.skip === !!options.skipFile
    ) {
      queued.json = snapshot;
      queued.silent = queued.silent && !!options.silent;
      return queued.done;
    }
    const job = (this.pending = {
      key: activeKey,
      salt: activeSalt,
      handle,
      db: this.ctx.db,
      skip: !!options.skipFile,
      json: snapshot,
      silent: !!options.silent,
    });
    const task = async () => {
      if (this.pending === job) this.pending = null;

      let encryptedStr;
      try {
        const encryption = CryptoVaultEngine.encryptJSON(job.json, null, {
          key: activeKey,
          salt: activeSalt,
          iterations: CryptoVaultEngine.ITERATIONS,
        });
        job.json = null;
        encryptedStr = await encryption;
      } catch (e) {
        this.ctx.showToast('Error al cifrar la bóveda: ' + e.message, 'error');
        return false;
      }

      const shouldWriteFile = Boolean(handle && !options.skipFile);
      const { local: localSaved, file: fileSaved } = await this.ctx.sync.write(
        encryptedStr,
        shouldWriteFile ? handle : null,
        (old) => (old === options.archived ? undefined : this.archive(old)),
      );
      this.ctx.localSaved = localSaved;
      if (localSaved) this.ctx.updateLocalVaultButton();
      if (!localSaved && !fileSaved) {
        if (!this.ctx.archiveFail) {
          this.ctx.showToast(
            'Copia de emergencia cifrada en el historial. Descárgala antes de salir.',
            'warning',
          );
        }
        this.ctx.showToast(
          'No se pudo guardar la bóveda. Exporta una copia y comprueba el espacio disponible.',
          'error',
        );
        return false;
      }
      if (shouldWriteFile && !fileSaved) {
        this.ctx.showToast(
          localSaved
            ? 'La copia local cifrada está actualizada, pero no se pudo escribir el archivo vinculado.'
            : 'No se pudo completar el guardado.',
          'error',
        );
        return false;
      }
      if (!localSaved && fileSaved) {
        this.ctx.showToast(
          'Archivo cifrado guardado. No se pudo actualizar la copia local del navegador.',
          'warning',
        );
        return true;
      }
      this.ctx.updateStorageStatus();
      if (!job.silent)
        this.ctx.showToast(
          this.ctx.fileHandle && !options.skipFile
            ? 'Guardado en archivo y copia local cifrada.'
            : 'Guardado local cifrado.',
          'success',
        );
      return true;
    };
    job.done = this.ctx.saveQueue = this.ctx.saveQueue.then(task, task);
    return this.ctx.saveQueue;
  }
  async saveData(options = {}) {
    if (!this.isVaultUnlocked()) return false;
    try {
      if (this.ctx.journal?.capture(this.ctx.db, options.action)) {
        this.ctx.logPage = 0;
        this.ctx.db.revision++;
        if (this.ctx.activeTab === 'history') this.ctx.renderAll();
      }
      HistoryUI.refresh(this.ctx);
      Integrity.check(this.ctx.db);
    } catch (error) {
      this.ctx.dirty = true;
      this.ctx.status('Guardado en pausa · ' + error.message, true);
      return false;
    }
    if (this.ctx.sync.conflict) {
      this.ctx.dirty = true;
      this.ctx.showConflict(this.ctx.sync.conflict);
      return false;
    }

    if (this.ctx.demo) {
      this.ctx.status('Demo temporal · los cambios se descartan al salir');
      return true;
    }
    const rev = (this.ctx.rev = (this.ctx.rev || 0) + 1);
    this.ctx.dirty = true;
    this.ctx.status('Guardando…');
    let saved = false;
    try {
      saved = await this.persist(options);
    } catch (err) {
      if (err instanceof Conflict) {
        this.ctx.showConflict(err.message);
        this.ctx.dirty = true;
        return false;
      }
      this.ctx.showToast(
        'Error al guardar. Comprueba el almacenamiento y conserva una copia externa.',
        'error',
      );
    }
    if (this.ctx.rev === rev) {
      this.ctx.dirty = !saved;
      if (saved)
        this.ctx.status(
          (this.ctx.fileHandle
            ? this.ctx.localSaved
              ? 'Archivo vinculado · '
              : 'Solo archivo · '
            : 'Copia local · ') +
            new Date().toLocaleTimeString('es-ES') +
            (this.ctx.archiveFail ? ' · historial no disponible' : ''),
          this.ctx.archiveFail,
        );
      else {
        this.ctx.status('Guardado incompleto · vuelve a guardar o exporta una copia', true);
        if (!options.retry && !this.ctx._locking)
          setTimeout(() => {
            if (this.ctx.dirty && this.ctx.rev === rev && this.isVaultUnlocked())
              this.saveData({ retry: true, silent: true });
          }, 2200);
      }
    }
    return saved;
  }
  normalizeVaultData(raw) {
    return new VaultReader(this.ctx).normalizeVaultData(raw);
  }
  async prepareEncryptionKey(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    let key;
    try {
      key = await CryptoVaultEngine.deriveKey(password, salt, CryptoVaultEngine.ITERATIONS);
    } finally {
      password = '';
    }
    this.ctx.vaultSalt = salt;
    this.ctx.cryptoKey = key;
  }
  isVaultUnlocked() {
    return Boolean(this.ctx.cryptoKey && this.ctx.vaultSalt);
  }
  validateNewPassword(password) {
    if (typeof password !== 'string' || password.length < 14) {
      return 'Usa una contraseña de al menos 14 caracteres.';
    }
    if (password.length > 1024 || /[\u0000-\u001f\u007f]/.test(password)) {
      return 'La contraseña contiene caracteres no admitidos o es demasiado larga.';
    }
    const normalized = password.toLocaleLowerCase('es-ES');
    const common = new Set([
      '12345678901234',
      'password123456',
      'contraseña1234',
      'qwertyuiop1234',
      'abcdefghijklmn',
    ]);
    if (
      common.has(normalized) ||
      /^(.)\1{13,}$/.test(password) ||
      /^(0123456789|1234567890|qwertyuiop|asdfghjklñ|abcdefghijklmn)$/i.test(password)
    ) {
      return 'Esa contraseña es demasiado predecible. Elige una frase larga y única.';
    }
    return null;
  }
}
