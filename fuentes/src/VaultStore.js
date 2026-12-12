class VaultStore {
  constructor(context) {
    this.ctx = context;
  }
  async archive(payload = null) {
    const old = payload || safeStorageGet('apple_vault_encrypted_v2');
    if (!old || this.ctx.demo) return;
    try {
      await Versions.run('readwrite', (s, a) => {
        let k = Math.max(Date.now(), (a.at(-1)?.key || 0) + 1);
        if (a.at(-1)?.data === old) return;
        s.put({ key: k, data: old });
        for (const v of a.slice(0, Math.max(0, a.length - 11))) s.delete(v.key);
      });
      this.ctx.archiveFail = false;
    } catch {
      this.ctx.archiveFail = true;
    }
  }
  async persist(options = {}) {
    if (!this.isVaultUnlocked()) {
      this.ctx.showToast('La bóveda está bloqueada o no tiene una clave activa.', 'error');
      return false;
    }
    let snapshot;
    try {
      snapshot = JSON.parse(JSON.stringify(this.ctx.db));
    } catch {
      this.ctx.showToast('No se pudieron preparar los datos para guardar.', 'error');
      return false;
    }

    const activeKey = this.ctx.cryptoKey,
      activeSalt = this.ctx.vaultSalt,
      handle = this.ctx.fileHandle;
    const task = async () => {
      let encryptedStr;
      try {
        encryptedStr = await CryptoVaultEngine.encrypt(snapshot, null, {
          key: activeKey,
          salt: activeSalt,
          iterations: CryptoVaultEngine.ITERATIONS,
        });
      } catch (e) {
        this.ctx.showToast('Error al cifrar la bóveda: ' + e.message, 'error');
        return false;
      }

      await this.archive();
      const localSaved = (this.ctx.localSaved = safeStorageSet(
        'apple_vault_encrypted_v2',
        encryptedStr,
      ));
      if (localSaved) this.ctx.updateLocalVaultButton();
      else console.warn('No se pudo guardar la copia local cifrada en el navegador.');

      let fileSaved = false;
      const shouldWriteFile = Boolean(handle && !options.skipFile);
      if (shouldWriteFile) {
        try {
          const writable = await handle.createWritable();
          await writable.write(encryptedStr);
          await writable.close();
          fileSaved = true;
        } catch (e) {
          fileSaved = false;
          console.error('Error al escribir archivo vinculado:', e);
        }
      }
      if (!localSaved && !fileSaved) {
        await this.archive(encryptedStr);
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
      if (!options.silent)
        this.ctx.showToast(
          this.ctx.fileHandle && !options.skipFile
            ? 'Guardado en archivo y copia local cifrada.'
            : 'Guardado local cifrado.',
          'success',
        );
      return true;
    };
    this.ctx.saveQueue = this.ctx.saveQueue.then(task, task);
    return this.ctx.saveQueue;
  }
  async saveData(options = {}) {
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
    } catch {}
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
    if (
      !raw ||
      typeof raw !== 'object' ||
      !Array.isArray(raw.transactions) ||
      !Array.isArray(raw.categories)
    ) {
      throw new Error('El archivo no contiene una bóveda financiera válida.');
    }
    const validId = (value) => /^[A-Za-z0-9_-]{1,100}$/.test(String(value ?? ''));
    const categoryIdMap = new Map();
    const usedCategoryIds = new Set();
    const categories = raw.categories.map((source, index) => {
      if (!source || typeof source !== 'object')
        throw new Error('Hay una categoría no válida en el archivo.');
      const originalId = String(source.id ?? '');
      let id =
        validId(originalId) && !usedCategoryIds.has(originalId) ? originalId : `cat_import_${index + 1}`;
      while (usedCategoryIds.has(id)) id = 'cat_' + uid();
      usedCategoryIds.add(id);
      if (originalId && !categoryIdMap.has(originalId)) categoryIdMap.set(originalId, id);
      const type = source.type === 'income' ? 'income' : 'expense';
      const groupCandidate = source.group || source.bucket;
      const group = ['needs', 'wants', 'savings'].includes(groupCandidate) ? groupCandidate : 'wants';
      const budgetValue = Number(source.budget ?? 0);
      return {
        id,
        name:
          String(source.name ?? 'Categoría')
            .trim()
            .slice(0, 100) || 'Categoría',
        type,
        icon: String(source.icon ?? '🏷️').slice(0, 32),
        color: /^#[0-9a-fA-F]{6}$/.test(String(source.color ?? '')) ? String(source.color) : '#0A84FF',
        budget: Number.isFinite(budgetValue) && budgetValue >= 0 ? Money.round(budgetValue) : 0,
        group,
      };
    });
    const usedTxIds = new Set();
    const transactions = raw.transactions.map((source, index) => {
      if (!source || typeof source !== 'object')
        throw new Error('Hay una transacción no válida en el archivo.');
      const amount = cents(source.amount) / 100;
      const date = String(source.date ?? '');
      if (!Number.isFinite(amount) || amount <= 0 || !isValidISODate(date)) {
        throw new Error(`La transacción ${index + 1} tiene un importe o una fecha no válidos.`);
      }
      const type = source.type === 'income' || source.type === 'expense' ? source.type : null;
      if (!type) throw new Error(`La transacción ${index + 1} tiene un tipo no válido.`);
      const originalId = String(source.id ?? '');
      let id = validId(originalId) && !usedTxIds.has(originalId) ? originalId : `tx_import_${index + 1}`;
      while (usedTxIds.has(id)) id = 'tx_' + uid();
      usedTxIds.add(id);
      const oldCategory = String(source.category ?? source.categoryId ?? '');
      const category = categoryIdMap.get(oldCategory) || '';
      const recurrenceSource = source.recurrence || (source.recurring ? 'monthly' : 'none');
      const recurrence = ['none', 'monthly', 'annual'].includes(recurrenceSource)
        ? recurrenceSource
        : 'none';
      return {
        id,
        concept: String(source.concept ?? source.description ?? '')
          .trim()
          .slice(0, 180),
        amount,
        type,
        category,
        date,
        recurrence,
        notes: String(source.notes ?? '').slice(0, 1000),
      };
    });
    const usedLoanIds = new Set();
    const loans = (Array.isArray(raw.loans) ? raw.loans : []).map((source, index) => {
      let clean;
      try {
        clean = this.ctx.sanitizeLoanRecord(source);
      } catch (error) {
        throw new Error(`El préstamo ${index + 1}: ${error.message}`);
      }
      let id = validId(clean.id) && !usedLoanIds.has(clean.id) ? clean.id : `loan_import_${index + 1}`;
      while (usedLoanIds.has(id)) id = 'loan_' + uid();
      usedLoanIds.add(id);
      return { ...clean, id, category: categoryIdMap.get(clean.category) || '' };
    });
    const selectedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(raw.selectedMonth ?? ''))
      ? raw.selectedMonth
      : this.ctx.monthKeyFromDate(new Date());
    const referenceRates = this.ctx.sanitizeReferenceRates(raw.settings && raw.settings.referenceRates);
    return {
      plus: Ledger.read(raw.plus),
      transactions,
      categories: categories.length ? categories : this.ctx.getEmptyDefaultDB().categories,
      loans,
      settings: referenceRates ? { currency: '€', referenceRates } : { currency: '€' },
      selectedMonth,
    };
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
